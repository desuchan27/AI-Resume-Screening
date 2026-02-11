"use client";

import { createJob, getJobBySlug, updateJob, deleteJob } from "@/server/job";
import {
  generateJobDescription,
  polishJobDescription,
  generateCriteriaFromQualifications,
  generateRedFlags,
  enhanceItem,
  analyzeReferenceFile,
  checkBiasInText,
  generateQualifications,
} from "@/server/ai";
import { useState, useEffect, useRef } from "react";
import { Input } from "./input";
import { Button } from "../buttons/button";
import {
  Plus,
  ArrowRight,
  Trash2,
  X,
  Sparkles,
  Loader2,
  Wand2,
  Pencil,
  Check,
  FileText,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  XCircle,
  FileIcon,
} from "lucide-react";
import { FileAnalysisModal } from "@/components/ui/file-analysis-modal";
import {
  TableBody,
  TableContainer,
  TableHeader,
  TableSection,
} from "@/components/container/table-container";
import { Tag } from "@/components/ui/tag";
import { StatusDropdown } from "@/components/ui/status-dropdown";
import { ConfirmationModal } from "@/components/ui/confirmation-modal";
import Separator from "../layout/separator";
import { Switch } from "../buttons/switch";
import { AIDescriptionModal } from "@/components/ui/ai-description-modal";
import { getAllRequirements } from "@/server/requirement";
import { useUploadThing } from "@/lib/uploadthing";
import Link from "next/link";

type JobFormProps = {
  type: "add" | "edit";
  slug?: string;
};

export function JobForm({ type, slug }: JobFormProps) {
  const isEditMode = type === "edit";

  // --- Unified State Management ---
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    qualifications: [] as string[],
    mandatoryCriteria: [] as string[],
    softSkills: [] as string[],
    redFlagTraits: [] as string[],
    postingRequirements: [] as {
      requirementId: string;
      mustHave: string[];
      mustAvoid: string[];
      referenceFiles: {
        url: string;
        name: string;
        type: "image" | "pdf";
        analysis?: any;
      }[];
    }[],
    status: "DRAFT" as "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED",
    deadline: "",
  });

  // Local Input States (Restored for exact UI behavior)
  const [qualificationInput, setQualificationInput] = useState("");
  const [mandatoryCriteriaInput, setMandatoryCriteriaInput] = useState("");
  const [softSkillInput, setSoftSkillInput] = useState("");
  const [redFlagInput, setRedFlagInput] = useState("");

  // Local Edit States
  const [editingQualificationIndex, setEditingQualificationIndex] = useState<
    number | null
  >(null);
  const [editingQualificationValue, setEditingQualificationValue] =
    useState("");
  const [editingCriteriaIndex, setEditingCriteriaIndex] = useState<
    number | null
  >(null);
  const [editingCriteriaValue, setEditingCriteriaValue] = useState("");
  const [editingSkillIndex, setEditingSkillIndex] = useState<number | null>(
    null,
  );
  const [editingSkillValue, setEditingSkillValue] = useState("");
  const [editingRedFlagIndex, setEditingRedFlagIndex] = useState<number | null>(
    null,
  );
  const [editingRedFlagValue, setEditingRedFlagValue] = useState("");

  // Store original data for "Edit Mode" dirty checking
  const [originalData, setOriginalData] = useState<typeof formData | null>(
    null,
  );
  const [jobId, setJobId] = useState<string | null>(null);

  const [availableRequirements, setAvailableRequirements] = useState<any[]>([]);
  const [loading, setLoading] = useState(isEditMode);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  // AI States
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const [isPolishingDescription, setIsPolishingDescription] = useState(false);
  const [isGeneratingQualifications, setIsGeneratingQualifications] = useState(false);
  const [isSyncingCriteria, setIsSyncingCriteria] = useState(false);
  const [isGeneratingRedFlags, setIsGeneratingRedFlags] = useState(false);
  const [enhancingQualificationIndex, setEnhancingQualificationIndex] =
    useState<number | null>(null);
  const [enhancingRedFlagIndex, setEnhancingRedFlagIndex] = useState<
    number | null
  >(null);

  // Bias Detection States
  const [biasError, setBiasError] = useState<{
    field: "qualification" | "criteria" | "softSkill" | "redFlag" | "mustHave" | "mustAvoid" | null;
    message: string;
    severity: "LOW" | "MEDIUM" | "HIGH";
    suggestion?: string;
  } | null>(null);
  const [showBiasModal, setShowBiasModal] = useState(false);
  const [checkingBiasField, setCheckingBiasField] = useState<"qualification" | "criteria" | "softSkill" | "redFlag" | "mustHave" | "mustAvoid" | null>(null);
  const [shakeField, setShakeField] = useState<string | null>(null);

  // Modals
  const [showAIModal, setShowAIModal] = useState(false);
  const [aiModalMode, setAIModalMode] = useState<"generate" | "polish">(
    "generate",
  );
  const [aiGeneratedDescription, setAIGeneratedDescription] = useState<
    string | null
  >(null);

  // Confirmation Modals (Edit Mode Only)
  const [showCloseConfirmation, setShowCloseConfirmation] = useState(false);
  const [closeConfirmationSlug, setCloseConfirmationSlug] = useState("");
  const [pendingStatus, setPendingStatus] = useState<
    "DRAFT" | "ACTIVE" | "CLOSED" | null
  >(null);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmationSlug, setDeleteConfirmationSlug] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

  // --- Initialization ---

  // 1. Fetch Global Requirements
  useEffect(() => {
    const fetchRequirements = async () => {
      const result = await getAllRequirements();
      if (result.success && result.requirements) {
        setAvailableRequirements(result.requirements);
      }
    };
    fetchRequirements();
  }, []);

  // 2. Fetch Job Data if Edit Mode
  useEffect(() => {
    const fetchJob = async () => {
      if (!isEditMode || !slug) return;

      try {
        const result = await getJobBySlug(slug);
        if (result.success && result.job) {
          setJobId(result.job.id);
          const mappedData = {
            title: result.job.title || "",
            description: result.job.description || "",
            qualifications: result.job.qualifications || [],
            mandatoryCriteria: result.job.mandatoryCriteria || [],
            softSkills: result.job.softSkills || [],
            redFlagTraits: result.job.redFlagTraits || [],
            postingRequirements:
              result.job.postingRequirements?.map((r: any) => ({
                ...r,
                mustHave: r.mustHave || [],
                mustAvoid: r.mustAvoid || [],
              })) || [],
            status: (result.job.status === "ARCHIVED"
              ? "DRAFT"
              : result.job.status || "DRAFT") as any,
            deadline: result.job.deadline
              ? new Date(result.job.deadline).toISOString().split("T")[0]
              : "",
          };

          setFormData(mappedData);
          setOriginalData(mappedData);
        } else {
          setError(result.message || "Failed to load job");
        }
      } catch {
        setError("An error occurred while loading");
      } finally {
        setLoading(false);
      }
    };

    fetchJob();
  }, [slug, isEditMode]);

  // --- Bias Detection Helper ---
  const checkForBias = async (
    text: string,
    fieldType: "qualification" | "criteria" | "softSkill" | "redFlag" | "mustHave" | "mustAvoid"
  ): Promise<boolean> => {
    setCheckingBiasField(fieldType);
    setBiasError(null);

    try {
      const result = await checkBiasInText(text, formData.title);
      
      if (result.success && result.hasBias) {
        setBiasError({
          field: fieldType,
          message: result.explanation || "This text contains potentially biased language.",
          severity: result.severity || "MEDIUM",
          suggestion: result.suggestion,
        });
        setShowBiasModal(true);
        
        // Trigger shake animation
        setShakeField(fieldType);
        setTimeout(() => setShakeField(null), 500);
        
        return true; // Has bias
      }
      
      return false; // No bias
    } catch (error) {
      console.error("Error checking bias:", error);
      return false; // Continue if check fails
    } finally {
      setCheckingBiasField(null);
    }
  };

  // --- Handlers (Restored to match original logic) ---

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  // Qualifications Handlers
  const handleAddQualification = async () => {
    if (qualificationInput.trim()) {
      const hasBias = await checkForBias(qualificationInput.trim(), "qualification");
      if (hasBias) return; // Don't add if biased
      
      setFormData((prev) => ({
        ...prev,
        qualifications: [...prev.qualifications, qualificationInput.trim()],
      }));
      setQualificationInput("");
    }
  };
  const handleEditQualification = (index: number) => {
    setEditingQualificationIndex(index);
    setEditingQualificationValue(formData.qualifications[index]);
  };
  const handleSaveQualification = (index: number) => {
    if (editingQualificationValue.trim()) {
      setFormData((prev) => ({
        ...prev,
        qualifications: prev.qualifications.map((q, i) =>
          i === index ? editingQualificationValue.trim() : q,
        ),
      }));
    }
    setEditingQualificationIndex(null);
    setEditingQualificationValue("");
  };
  const handleRemoveQualification = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      qualifications: prev.qualifications.filter((_, i) => i !== index),
    }));
  };

  // Mandatory Criteria Handlers
  const handleAddMandatoryCriteria = async () => {
    if (mandatoryCriteriaInput.trim()) {
      const hasBias = await checkForBias(mandatoryCriteriaInput.trim(), "criteria");
      if (hasBias) return; // Don't add if biased
      
      setFormData((prev) => ({
        ...prev,
        mandatoryCriteria: [
          ...prev.mandatoryCriteria,
          mandatoryCriteriaInput.trim(),
        ],
      }));
      setMandatoryCriteriaInput("");
    }
  };
  const handleEditCriteria = (index: number) => {
    setEditingCriteriaIndex(index);
    setEditingCriteriaValue(formData.mandatoryCriteria[index]);
  };
  const handleSaveCriteria = () => {
    if (editingCriteriaValue.trim() && editingCriteriaIndex !== null) {
      setFormData((prev) => ({
        ...prev,
        mandatoryCriteria: prev.mandatoryCriteria.map((c, i) =>
          i === editingCriteriaIndex ? editingCriteriaValue.trim() : c,
        ),
      }));
    }
    setEditingCriteriaIndex(null);
    setEditingCriteriaValue("");
  };
  const handleRemoveMandatoryCriteria = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      mandatoryCriteria: prev.mandatoryCriteria.filter((_, i) => i !== index),
    }));
  };

  // Soft Skills Handlers
  const handleAddSoftSkill = async () => {
    if (softSkillInput.trim()) {
      const hasBias = await checkForBias(softSkillInput.trim(), "softSkill");
      if (hasBias) return; // Don't add if biased
      
      setFormData((prev) => ({
        ...prev,
        softSkills: [...prev.softSkills, softSkillInput.trim()],
      }));
      setSoftSkillInput("");
    }
  };
  const handleEditSkill = (index: number) => {
    setEditingSkillIndex(index);
    setEditingSkillValue(formData.softSkills[index]);
  };
  const handleSaveSkill = () => {
    if (editingSkillValue.trim() && editingSkillIndex !== null) {
      setFormData((prev) => ({
        ...prev,
        softSkills: prev.softSkills.map((s, i) =>
          i === editingSkillIndex ? editingSkillValue.trim() : s,
        ),
      }));
    }
    setEditingSkillIndex(null);
    setEditingSkillValue("");
  };
  const handleRemoveSoftSkill = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      softSkills: prev.softSkills.filter((_, i) => i !== index),
    }));
  };

  // Red Flags Handlers
  const handleAddRedFlag = async () => {
    if (redFlagInput.trim()) {
      const hasBias = await checkForBias(redFlagInput.trim(), "redFlag");
      if (hasBias) return; // Don't add if biased
      
      setFormData((prev) => ({
        ...prev,
        redFlagTraits: [...prev.redFlagTraits, redFlagInput.trim()],
      }));
      setRedFlagInput("");
    }
  };
  const handleEditRedFlag = (index: number) => {
    setEditingRedFlagIndex(index);
    setEditingRedFlagValue(formData.redFlagTraits[index]);
  };
  const handleSaveRedFlag = () => {
    if (editingRedFlagValue.trim() && editingRedFlagIndex !== null) {
      setFormData((prev) => ({
        ...prev,
        redFlagTraits: prev.redFlagTraits.map((r, i) =>
          i === editingRedFlagIndex ? editingRedFlagValue.trim() : r,
        ),
      }));
    }
    setEditingRedFlagIndex(null);
    setEditingRedFlagValue("");
  };
  const handleRemoveRedFlag = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      redFlagTraits: prev.redFlagTraits.filter((_, i) => i !== index),
    }));
  };

  // --- AI Handlers ---
  const handleGenerateAI = async () => {
    if (!formData.title.trim()) {
      setError("Please enter a job title first to generate a description");
      setTimeout(() => setError(""), 3000);
      return;
    }
    setAIModalMode("generate");
    setShowAIModal(true);
    setIsGeneratingDescription(true);
    try {
      const result = await generateJobDescription(formData.title);
      if (result.success && result.description)
        setAIGeneratedDescription(result.description);
      else setError("Failed to generate description");
    } finally {
      setIsGeneratingDescription(false);
    }
  };

  const handlePolishAI = async () => {
    if (!formData.description.trim()) return;
    setAIModalMode("polish");
    setShowAIModal(true);
    setIsPolishingDescription(true);
    try {
      const result = await polishJobDescription(
        formData.description,
        formData.title,
      );
      if (result.success && result.description)
        setAIGeneratedDescription(result.description);
    } finally {
      setIsPolishingDescription(false);
    }
  };

  const handleApplyAIDescription = (desc: string) => {
    setFormData((prev) => ({ ...prev, description: desc }));
    setShowAIModal(false);
  };

  const handleGenerateQualificationsAI = async () => {
    if (!formData.title.trim()) {
      setError("Please enter a job title first.");
      setTimeout(() => setError(""), 3000);
      return;
    }
    setIsGeneratingQualifications(true);
    try {
      const result = await generateQualifications(
        formData.title,
        formData.description || undefined,
      );
      if (result.success && result.qualifications) {
        // AI-generated content bypasses bias detection
        setFormData((prev) => ({
          ...prev,
          qualifications: [
            ...new Set([...prev.qualifications, ...result.qualifications!]),
          ],
        }));
        setSuccessMessage("Qualifications generated successfully!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to generate qualifications");
        setTimeout(() => setError(""), 3000);
      }
    } catch (error) {
      console.error("Error generating qualifications:", error);
      setError("An error occurred while generating qualifications");
      setTimeout(() => setError(""), 3000);
    } finally {
      setIsGeneratingQualifications(false);
    }
  };

  const handleSyncCriteriaAI = async () => {
    if (formData.qualifications.length === 0) {
      setError("Please add at least one qualification first.");
      setTimeout(() => setError(""), 3000);
      return;
    }
    setIsSyncingCriteria(true);
    try {
      const result = await generateCriteriaFromQualifications(
        formData.qualifications,
        formData.title,
      );
      if (result.success) {
        // AI-generated content bypasses bias detection
        setFormData((prev) => ({
          ...prev,
          mandatoryCriteria: [
            ...new Set([
              ...prev.mandatoryCriteria,
              ...result.mandatoryCriteria!,
            ]),
          ],
          softSkills: [...new Set([...prev.softSkills, ...result.softSkills!])],
        }));
        setSuccessMessage("Criteria and Soft Skills generated successfully!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to generate criteria");
        setTimeout(() => setError(""), 3000);
      }
    } catch (error) {
      console.error("Error generating criteria:", error);
      setError("An error occurred while generating criteria");
      setTimeout(() => setError(""), 3000);
    } finally {
      setIsSyncingCriteria(false);
    }
  };

  const handleGenerateRedFlagsAI = async () => {
    if (formData.qualifications.length === 0) {
      setError("Please add at least one qualification first.");
      setTimeout(() => setError(""), 3000);
      return;
    }
    setIsGeneratingRedFlags(true);
    try {
      const result = await generateRedFlags(
        formData.qualifications,
        formData.redFlagTraits,
        formData.title,
      );
      if (result.success && result.redFlags) {
        // AI-generated content bypasses bias detection
        setFormData((prev) => ({
          ...prev,
          redFlagTraits: [
            ...new Set([...prev.redFlagTraits, ...result.redFlags]),
          ],
        }));
        setSuccessMessage("Red flags generated successfully!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to generate red flags");
        setTimeout(() => setError(""), 3000);
      }
    } catch (error) {
      console.error("Error generating red flags:", error);
      setError("An error occurred while generating red flags");
      setTimeout(() => setError(""), 3000);
    } finally {
      setIsGeneratingRedFlags(false);
    }
  };

  const handleEnhanceItem = async (
    index: number,
    type: "qualification" | "redFlag",
  ) => {
    const setIndex =
      type === "qualification"
        ? setEnhancingQualificationIndex
        : setEnhancingRedFlagIndex;
    const array =
      type === "qualification"
        ? formData.qualifications
        : formData.redFlagTraits;

    setIndex(index);
    try {
      const result = await enhanceItem(array[index], type);
      if (result.success && result.text) {
        // AI-generated content bypasses bias detection
        setFormData((prev) => {
          const newArray =
            type === "qualification"
              ? [...prev.qualifications]
              : [...prev.redFlagTraits];
          newArray[index] = result.text!;
          return {
            ...prev,
            [type === "qualification" ? "qualifications" : "redFlagTraits"]:
              newArray,
          };
        });
        setSuccessMessage("Enhanced successfully!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to enhance item");
        setTimeout(() => setError(""), 3000);
      }
    } catch (error) {
      console.error("Error enhancing item:", error);
      setError("An error occurred while enhancing");
      setTimeout(() => setError(""), 3000);
    } finally {
      setIndex(null);
    }
  };

  const handleUpdateRequirement = (reqId: string, updates: any) => {
    setFormData((prev) => {
      const existingIndex = prev.postingRequirements.findIndex(
        (p) => p.requirementId === reqId,
      );
      const newReqs = [...prev.postingRequirements];
      const existing = newReqs[existingIndex] || {
        requirementId: reqId,
        mustHave: [],
        mustAvoid: [],
        referenceFiles: [],
      };
      const updated = { ...existing, ...updates };

      if (existingIndex >= 0) newReqs[existingIndex] = updated;
      else newReqs.push(updated);

      return { ...prev, postingRequirements: newReqs };
    });
  };

  const getRequirementState = (reqId: string) =>
    formData.postingRequirements.find((p) => p.requirementId === reqId) || {
      requirementId: reqId,
      mustHave: [],
      mustAvoid: [],
      referenceFiles: [],
    };

  // --- Submission & Status Handlers ---

  const isFormValid =
    formData.title.trim() !== "" &&
    formData.description.trim() !== "" &&
    formData.deadline !== "" &&
    formData.qualifications.length > 0;

  const hasUnsavedChanges = isEditMode
    ? JSON.stringify(formData) !== JSON.stringify(originalData)
    : formData.title !== "" ||
      formData.description !== "" ||
      formData.qualifications.length > 0;

  // Warn before leaving
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges && !success) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [hasUnsavedChanges, success]);

  const handleSubmitNew = async (
    e: React.FormEvent | null,
    forceDraft = false,
  ) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    setError("");

    try {
      const result = await createJob(
        formData.title,
        formData.description || "Draft",
        formData.qualifications,
        formData.mandatoryCriteria,
        formData.softSkills,
        formData.redFlagTraits,
        formData.postingRequirements,
        formData.deadline ? new Date(formData.deadline) : null,
        forceDraft ? "DRAFT" : formData.status,
      );

      if (result.success) {
        setSuccess(true);
        setSuccessMessage(
          forceDraft
            ? "Draft saved! Redirecting..."
            : "Job posted! Redirecting...",
        );
        setFormData({ ...formData, title: "" });
        const redirectUrl = result.job?.slug
          ? `/recruitment/${result.job.slug}`
          : "/recruitment";
        setTimeout(() => (window.location.href = redirectUrl), 1500);
      } else {
        setError(result.message || "Failed to create job");
      }
    } catch (err: any) {
      setError(err.message || "Error creating job");
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdateExisting = async () => {
    if (!jobId) return;
    setIsSaving(true);
    setError("");

    try {
      const result = await updateJob(jobId, {
        ...formData,
        deadline: formData.deadline ? new Date(formData.deadline) : null,
      });

      if (result.success) {
        setSuccessMessage("Changes saved successfully!");
        setOriginalData(formData);
        setTimeout(() => setSuccessMessage(""), 3000);
      } else {
        setError(result.message || "Failed to update job");
      }
    } catch {
      setError("An error occurred while saving");
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEdit = () => {
    if (window.confirm("Discard unsaved changes?")) {
      if (originalData) setFormData(originalData);
    }
  };

  const handleDeleteJob = async () => {
    if (deleteConfirmationSlug !== slug) {
      setError("Slug mismatch. Please try again.");
      return;
    }
    setIsDeleting(true);
    try {
      if (jobId) {
        await deleteJob(jobId);
        window.location.href = "/recruitment";
      }
    } catch {
      setError("Failed to delete job");
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => !isEditMode && handleSubmitNew(e)}
      className="w-full flex flex-col gap-[3rem]"
    >
      {/* Messages */}
      {successMessage && (
        <div className="px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm font-medium">
          ✓ {successMessage}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium">
          ✗ {error}
        </div>
      )}

      {/* --- Section 1: Job Information --- */}
      <div className="flex flex-col gap-[1rem]">
        <h3 className="text-[1.125rem] font-semibold">Job Information</h3>
        <div className="w-full flex flex-row gap-[0.5rem]">
          <Input
            label="Job Title"
            name="title"
            value={formData.title}
            onChange={handleInputChange}
            isMandatory
            className="flex-1"
          />
          <Input
            label="Deadline"
            name="deadline"
            type="date"
            value={formData.deadline}
            onChange={handleInputChange}
            isMandatory
            className="flex-1"
          />
        </div>
        <div className="w-full flex flex-col items-end gap-[0.5rem]">
          <Input
            label="Job Description"
            name="description"
            variant="textarea"
            rows={6}
            value={formData.description}
            onChange={handleInputChange}
            isMandatory
            className="w-full"
          />
          <div className="flex gap-[0.5rem]">
            <Button
              type="button"
              variant="primary"
              onClick={handleGenerateAI}
              disabled={isGeneratingDescription || !formData.title.trim()}
              rightIcon={
                isGeneratingDescription ? (
                  <Loader2 className="animate-spin w-4 h-4" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )
              }
            >
              {isGeneratingDescription ? "Generating..." : "Generate with AI"}
            </Button>
            <Button
              type="button"
              variant="outlined"
              onClick={handlePolishAI}
              disabled={isPolishingDescription || !formData.description.trim()}
              rightIcon={
                isPolishingDescription ? (
                  <Loader2 className="animate-spin w-4 h-4" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )
              }
            >
              {isPolishingDescription ? "Polishing..." : "Polish with AI"}
            </Button>
          </div>
        </div>
      </div>

      {/* --- Section 2: Requirements (Split View) --- */}
      <div className="w-full flex flex-col xl:flex-row gap-[1rem] xl:gap-[1.5rem]">
        {/* Left: Qualifications (RESTORED UI) */}
        <div className="w-full xl:w-1/2 flex flex-col gap-[1rem]">
          <div className="flex flex-col gap-[0.5rem]">
            <h3 className="text-[1.125rem] font-semibold">Job Requirements</h3>
            <p className="text-[0.875rem] text-muted-foreground w-full break-words">
              Define the specific skills, qualifications, and attributes
              required for this role.
            </p>
          </div>
          <TableContainer>
            <TableHeader className="flex flex-col gap-[0.5rem]">
              <label className="text-sm font-medium text-gray-700">
                Qualifications <span className="text-red-500">*</span>
              </label>
            </TableHeader>
            <TableBody className="flex flex-col gap-[0.5rem !p-0">
              <TableSection className="flex flex-row gap-[0.5rem]">
                <Input
                  type="text"
                  placeholder="Ex: Graduate of Bachelor of Science..."
                  value={qualificationInput}
                  onChange={(e) => setQualificationInput(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === "Enter" &&
                    (e.preventDefault(), handleAddQualification())
                  }
                  className={`flex-1 ${
                    biasError?.field === "qualification"
                      ? "border-red-500 border-2"
                      : ""
                  } ${shakeField === "qualification" ? "animate-shake" : ""}`}
                />
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleAddQualification}
                  rightIcon={<Plus className="w-4 h-4" />}
                  disabled={checkingBiasField === "qualification"}
                />
              </TableSection>
              {checkingBiasField === "qualification" && (
                <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>AI is analyzing for bias...</span>
                </div>
              )}
              {formData.qualifications.map((qual, index) => (
                <TableSection
                  key={index}
                  className="flex items-center gap-[0.5rem]"
                >
                  {editingQualificationIndex === index ? (
                    <>
                      <Input
                        type="text"
                        value={editingQualificationValue}
                        onChange={(e) =>
                          setEditingQualificationValue(e.target.value)
                        }
                        onKeyDown={(e) =>
                          e.key === "Enter" &&
                          (e.preventDefault(), handleSaveQualification(index))
                        }
                        className="flex-1"
                        autoFocus
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => handleSaveQualification(index)}
                        className="aspect-square"
                        rightIcon={<Check className="w-4 h-4" />}
                      />
                    </>
                  ) : (
                    <>
                      <span className="flex-1 text-[0.875rem]">{qual}</span>
                      <div className="flex items-center gap-[0.5rem]">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() =>
                            handleEnhanceItem(index, "qualification")
                          }
                          disabled={enhancingQualificationIndex === index}
                          title="Enhance with AI"
                          className="hover:bg-blue-50"
                          rightIcon={
                            enhancingQualificationIndex === index ? (
                              <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                            ) : (
                              <Wand2 className="w-4 h-4 text-blue-600" />
                            )
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() => handleEditQualification(index)}
                          title="Edit"
                          className="hover:bg-slate-100"
                          rightIcon={
                            <Pencil className="w-4 h-4 text-gray-600" />
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() => handleRemoveQualification(index)}
                          title="Delete"
                          className="hover:bg-red-50"
                          rightIcon={
                            <Trash2 className="w-4 h-4 text-red-500" />
                          }
                        />
                      </div>
                    </>
                  )}
                </TableSection>
              ))}
              {formData.qualifications.length === 0 && (
                <TableSection className="text-sm text-gray-400 italic w-full text-center">
                  No items yet
                </TableSection>
              )}
              <TableSection>
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleGenerateQualificationsAI}
                  disabled={isGeneratingQualifications || !formData.title.trim()}
                  className="w-full"
                  rightIcon={
                    isGeneratingQualifications ? (
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                    ) : (
                      <Wand2 className="w-4 h-4 text-white" />
                    )
                  }
                >
                  {isGeneratingQualifications ? "Generating..." : "Generate with AI"}
                </Button>
              </TableSection>
            </TableBody>
          </TableContainer>
        </div>

        {/* Right: AI Criteria (RESTORED UI) */}
        <div className="w-full xl:w-1/2 flex flex-col gap-[1rem]">
          <div className="flex flex-col gap-[0.5rem]">
            <div className="flex items-start justify-between gap-[0.5rem]">
              <div className="flex flex-col gap-[0.5rem]">
                <h3 className="text-[1.125rem] font-semibold">
                  AI Screening Criteria
                </h3>
                <p className="text-[0.875rem] text-gray-600">
                  Help your AI assistant find the right fit! Define the 'must-have'
                  qualifications here.
                </p>
              </div>
              <Button
                variant="primary"
                type="button"
                onClick={handleSyncCriteriaAI}
                disabled={
                  isSyncingCriteria || formData.qualifications.length === 0
                }
                className="flex-shrink-0"
                rightIcon={
                  isSyncingCriteria ? (
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-white" />
                  )
                }
              >
                {isSyncingCriteria ? "Syncing..." : "Sync With AI"}
              </Button>
            </div>
          </div>
          {/* Mandatory Criteria */}
          <TableContainer>
            <TableHeader className="flex flex-col gap-[0.125rem]">
              <h4 className="text-sm font-medium text-gray-700">
                Mandatory Criteria <span className="text-red-500">*</span>
              </h4>
            </TableHeader>
            <TableBody className="!p-0 flex flex-col">
              <TableSection className="flex gap-[0.5rem]">
                <Input
                  type="text"
                  placeholder="Ex: B.S. Medical Technology..."
                  value={mandatoryCriteriaInput}
                  onChange={(e) => setMandatoryCriteriaInput(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === "Enter" &&
                    (e.preventDefault(), handleAddMandatoryCriteria())
                  }
                  className={`flex-1 text-sm ${
                    biasError?.field === "criteria"
                      ? "border-red-500 border-2"
                      : ""
                  } ${shakeField === "criteria" ? "animate-shake" : ""}`}
                />
                <Button
                  type="button"
                  variant="outlined"
                  onClick={handleAddMandatoryCriteria}
                  rightIcon={<Plus className="w-4 h-4" />}
                  disabled={checkingBiasField === "criteria"}
                />
              </TableSection>
              {checkingBiasField === "criteria" && (
                <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>AI is analyzing for bias...</span>
                </div>
              )}
              <div className="flex flex-wrap gap-[0.5rem] p-[1rem]">
                {formData.mandatoryCriteria.map((criteria, index) =>
                  editingCriteriaIndex === index ? (
                    <TableSection
                      key={index}
                      className="inline-flex items-center gap-[0.5rem]"
                    >
                      <Input
                        type="text"
                        value={editingCriteriaValue}
                        onChange={(e) => setEditingCriteriaValue(e.target.value)}
                        onKeyDown={(e) =>
                          e.key === "Enter" &&
                          (e.preventDefault(), handleSaveCriteria())
                        }
                        onBlur={handleSaveCriteria}
                        className="flex-1 text-sm"
                        autoFocus
                      />
                    </TableSection>
                  ) : (
                    <Tag
                      key={index}
                      onClick={() => handleEditCriteria(index)}
                      onRemove={() => handleRemoveMandatoryCriteria(index)}
                    >
                      {criteria}
                    </Tag>
                  ),
                )}
              </div>
              {formData.mandatoryCriteria.length === 0 && (
                <TableSection className="text-sm text-gray-400 italic w-full text-center !border-b-0">
                  No items yet
                </TableSection>
              )}
            </TableBody>
          </TableContainer>
          {/* Soft Skills */}
          <TableContainer>
            <TableHeader className="flex flex-col gap-[0.125rem]">
              <h4 className="text-sm font-medium text-gray-700">
                Soft Skill Tags (For more AI Analysis){" "}
                <span className="text-red-500">*</span>
              </h4>
            </TableHeader>
            <TableBody className="!p-0 flex flex-col">
              <TableSection className="flex gap-[0.5rem]">
                <Input
                  type="text"
                  placeholder="Ex: Computer Literate..."
                  value={softSkillInput}
                  onChange={(e) => setSoftSkillInput(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === "Enter" &&
                    (e.preventDefault(), handleAddSoftSkill())
                  }
                  className={`flex-1 text-sm ${
                    biasError?.field === "softSkill"
                      ? "border-red-500 border-2"
                      : ""
                  } ${shakeField === "softSkill" ? "animate-shake" : ""}`}
                />
                <Button
                  type="button"
                  variant="outlined"
                  onClick={handleAddSoftSkill}
                  rightIcon={<Plus className="w-4 h-4" />}
                  disabled={checkingBiasField === "softSkill"}
                />
              </TableSection>
              {checkingBiasField === "softSkill" && (
                <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>AI is analyzing for bias...</span>
                </div>
              )}
              <div className="flex flex-wrap gap-[0.5rem] p-[1rem]">
                {formData.softSkills.map((skill, index) =>
                  editingSkillIndex === index ? (
                    <TableSection
                      key={index}
                      className="inline-flex items-center gap-[0.5rem]"
                    >
                      <Input
                        type="text"
                        value={editingSkillValue}
                        onChange={(e) => setEditingSkillValue(e.target.value)}
                        onKeyDown={(e) =>
                          e.key === "Enter" &&
                          (e.preventDefault(), handleSaveSkill())
                        }
                        onBlur={handleSaveSkill}
                        className="flex-1 text-sm"
                        autoFocus
                      />
                    </TableSection>
                  ) : (
                    <Tag
                      key={index}
                      onClick={() => handleEditSkill(index)}
                      onRemove={() => handleRemoveSoftSkill(index)}
                    >
                      {skill}
                    </Tag>
                  ),
                )}
                {formData.softSkills.length === 0 && (
                  <TableSection className="text-sm text-gray-400 italic w-full text-center !border-b-0">
                    No items yet
                  </TableSection>
                )}
              </div>
            </TableBody>
          </TableContainer>
        </div>
      </div>

      {/* --- Section 3: Red Flags (RESTORED UI) --- */}
      <div className="flex flex-col w-full xl:w-1/2 gap-[0.5rem]">
        <h3 className="text-[1.125rem] font-semibold">Red Flag Traits</h3>
        <p className="text-[0.875rem] text-gray-600">
          Define negative indicators in clear, human-readable descriptions.
        </p>
        <TableContainer>
          <TableHeader className="flex flex-col gap-[0.5rem]">
            <label className="text-sm font-medium text-gray-700">
              Red Flag Traits <span className="text-red-500">*</span>
            </label>
          </TableHeader>
          <TableBody className="flex flex-col gap-[0.5rem !p-0">
            <TableSection className="flex flex-row gap-[0.5rem]">
              <Input
                type="text"
                placeholder="Ex: Frequent job hopping with less than 1 year at each position..."
                value={redFlagInput}
                onChange={(e) => setRedFlagInput(e.target.value)}
                onKeyDown={(e) =>
                  e.key === "Enter" && (e.preventDefault(), handleAddRedFlag())
                }
                className={`flex-1 ${
                  biasError?.field === "redFlag"
                    ? "border-red-500 border-2"
                    : ""
                } ${shakeField === "redFlag" ? "animate-shake" : ""}`}
              />
              <Button
                type="button"
                variant="primary"
                onClick={handleAddRedFlag}
                rightIcon={<Plus className="w-4 h-4" />}
                disabled={checkingBiasField === "redFlag"}
              />
            </TableSection>
            {checkingBiasField === "redFlag" && (
              <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>AI is analyzing for bias...</span>
              </div>
            )}
            {formData.redFlagTraits.map((trait, index) => (
              <TableSection
                key={index}
                className="flex items-center gap-[0.5rem]"
              >
                {editingRedFlagIndex === index ? (
                  <>
                    <Input
                      type="text"
                      value={editingRedFlagValue}
                      onChange={(e) => setEditingRedFlagValue(e.target.value)}
                      onKeyDown={(e) =>
                        e.key === "Enter" &&
                        (e.preventDefault(), handleSaveRedFlag())
                      }
                      className="flex-1"
                      autoFocus
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      iconOnly
                      onClick={() => handleSaveRedFlag()}
                      className="aspect-square"
                      rightIcon={<Check className="w-4 h-4" />}
                    />
                  </>
                ) : (
                  <>
                    <span className="flex-1 text-[0.875rem]">{trait}</span>
                    <div className="flex items-center gap-[0.5rem]">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => handleEnhanceItem(index, "redFlag")}
                        disabled={enhancingRedFlagIndex === index}
                        title="Enhance with AI"
                        className="hover:bg-blue-50"
                        rightIcon={
                          enhancingRedFlagIndex === index ? (
                            <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
                          ) : (
                            <Wand2 className="w-4 h-4 text-blue-600" />
                          )
                        }
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => handleEditRedFlag(index)}
                        title="Edit"
                        className="hover:bg-slate-100"
                        rightIcon={<Pencil className="w-4 h-4 text-gray-600" />}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => handleRemoveRedFlag(index)}
                        title="Delete"
                        className="hover:bg-red-50"
                        rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
                      />
                    </div>
                  </>
                )}
              </TableSection>
            ))}
            {formData.redFlagTraits.length === 0 && (
              <TableSection className="text-sm text-gray-400 italic w-full text-center">
                No items yet
              </TableSection>
            )}
            <TableSection>
              <Button
                variant="primary"
                type="button"
                onClick={handleGenerateRedFlagsAI}
                disabled={
                  isGeneratingRedFlags || formData.qualifications.length === 0
                }
                className="w-full"
                rightIcon={
                  isGeneratingRedFlags ? (
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                  ) : (
                    <Wand2 className="w-4 h-4 text-white" />
                  )
                }
              >
                {isGeneratingRedFlags ? "Generating..." : "Generate with AI"}
              </Button>
            </TableSection>
          </TableBody>
        </TableContainer>
      </div>

      <Separator />

      {/* --- Section 4: Document Requirements --- */}
      <div className="flex flex-col gap-[2rem]">
        <div className="flex flex-col gap-[0.5rem]">
          <h3 className="text-[1.125rem] font-semibold">
            Checking & Screening Requirements{" "}
            {type === "add" && (
              <span className="text-[0.875rem] text-gray-400">
                You can skip and manage this later
              </span>
            )}
          </h3>
          <p className="text-[0.875rem] text-gray-600">
            Customize how the AI screens specific documents.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-6">
          {availableRequirements.map((req) => (
            <RequirementPreferenceItem
              key={req.id}
              req={req}
              state={getRequirementState(req.id)}
              onUpdate={(updates: any) =>
                handleUpdateRequirement(req.id, updates)
              }
              jobTitle={formData.title}
              jobDescription={formData.description}
              checkBias={checkForBias}
              biasError={biasError}
              shakeField={shakeField}
              checkingBiasField={checkingBiasField}
            />
          ))}
          {availableRequirements.length === 0 && (
            <p className="text-sm text-gray-500 italic">
              No global requirements defined.
            </p>
          )}
        </div>
      </div>

      <Separator />

      {/* --- Section 5: Footer Actions --- */}
      {isEditMode ? (
        // EDIT MODE ACTIONS
        <div className="flex justify-between items-center">
          <Button
            type="button"
            variant="destructive"
            onClick={() => setShowDeleteConfirmation(true)}
            rightIcon={<Trash2 className="w-4 h-4" />}
            disabled={isSaving}
          >
            Delete Job
          </Button>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-gray-700">
                Status:
              </label>
              <StatusDropdown
                value={formData.status as "DRAFT" | "ACTIVE" | "CLOSED"}
                onChange={(newStatus: any) => {
                  // If moving to DRAFT or CLOSED, show warning first
                  if (
                    (newStatus === "CLOSED" && formData.status !== "CLOSED") ||
                    (newStatus === "DRAFT" && formData.status !== "DRAFT")
                  ) {
                    setPendingStatus(newStatus);
                    setShowCloseConfirmation(true);
                  } else {
                    setFormData({ ...formData, status: newStatus });
                  }
                }}
                disabled={isSaving}
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outlined"
                onClick={handleCancelEdit}
                disabled={!hasUnsavedChanges || isSaving}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="accent"
                onClick={handleUpdateExisting}
                disabled={!hasUnsavedChanges || isSaving}
                rightIcon={
                  isSaving ? (
                    <Loader2 className="animate-spin w-4 h-4" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )
                }
              >
                {isSaving ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        // NEW JOB ACTIONS
        <div className="flex flex-row gap-[1.5rem] justify-between items-center">
          <div className="flex flex-row gap-[1.5rem] items-start">
            <Switch
              checked={formData.status === "ACTIVE"}
              onChange={(checked) =>
                setFormData((prev) => ({
                  ...prev,
                  status: checked ? "ACTIVE" : "DRAFT",
                }))
              }
            />
            <div className="flex flex-col gap-0">
              <p className="text-[1rem] font-semibold">Set Status to "Open"</p>
              <p className="text-[0.875rem] text-gray-600">
                The job will be visible on the public job board and the AI will
                start screening resumes immediately
              </p>
            </div>
          </div>
          <div className="flex gap-[0.5rem]">
            <Button
              variant="outlined"
              type="button"
              onClick={(e) => handleSubmitNew(null, true)}
              disabled={!formData.title.trim() || isSaving}
            >
              Save as Draft
            </Button>
            <Button
              variant="accent"
              type="submit"
              disabled={!isFormValid || isSaving}
              rightIcon={
                isSaving ? (
                  <Loader2 className="animate-spin w-4 h-4" />
                ) : (
                  <ArrowRight className="w-4 h-4" />
                )
              }
            >
              {isSaving ? "Submitting..." : "Submit"}
            </Button>
          </div>
        </div>
      )}

      {/* --- Modals --- */}
      <AIDescriptionModal
        isOpen={showAIModal}
        onClose={() => setShowAIModal(false)}
        onApply={handleApplyAIDescription}
        onRegenerate={
          aiModalMode === "generate" ? handleGenerateAI : handlePolishAI
        }
        onImprove={(text) => {
          /* logic */
        }}
        currentDescription={formData.description}
        mode={aiModalMode}
        isLoading={isGeneratingDescription || isPolishingDescription}
        generatedDescription={aiGeneratedDescription}
      />

      {/* Bias Warning Modal */}
      {showBiasModal && biasError && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
            <div className="flex items-start gap-4">
              <div className="flex-shrink-0 w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                <svg
                  className="w-6 h-6 text-red-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                  />
                </svg>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  Bias Detected: Anti-Discrimination Warning
                </h3>
                <p className="text-sm text-gray-600 mb-3">
                  {biasError.message}
                </p>
                {biasError.suggestion && (
                  <div className="bg-blue-50 border border-blue-200 rounded p-3 mb-3">
                    <p className="text-xs font-semibold text-blue-900 mb-1">
                      Suggested Alternative:
                    </p>
                    <p className="text-sm text-blue-800">
                      {biasError.suggestion}
                    </p>
                  </div>
                )}
                <div className="bg-yellow-50 border border-yellow-200 rounded p-3">
                  <p className="text-xs text-yellow-800">
                    <strong>Note:</strong> This system helps ensure fair and
                    inclusive hiring practices. All job requirements should be
                    based on legitimate job qualifications and skills, not
                    personal attributes or protected characteristics.
                  </p>
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end">
              <Button
                type="button"
                variant="primary"
                onClick={() => {
                  setShowBiasModal(false);
                  setBiasError(null);
                }}
              >
                I Understand
              </Button>
            </div>
          </div>
        </div>
      )}

      {isEditMode && (
        <>
          <ConfirmationModal
            isOpen={showCloseConfirmation}
            onClose={() => setShowCloseConfirmation(false)}
            onConfirm={() => {
              if (closeConfirmationSlug === slug && pendingStatus) {
                setFormData((prev) => ({ ...prev, status: pendingStatus }));
                setShowCloseConfirmation(false);
                setCloseConfirmationSlug("");
              } else {
                setError("Incorrect job slug. Please try again.");
              }
            }}
            title={
              pendingStatus === "DRAFT" ? "Set to Draft?" : "Close Job Posting?"
            }
            description={
              pendingStatus === "DRAFT"
                ? "This will remove the job from the public hiring page and stop accepting new applications. The job will be saved as a draft."
                : "This will remove the job from the public hiring page and stop accepting new applications. This action can be reversed by changing the status back to Open."
            }
            confirmText={
              pendingStatus === "DRAFT" ? "Set to Draft" : "Close Job"
            }
            variant="warning"
            requireSlugConfirmation
            slug={slug}
            slugValue={closeConfirmationSlug}
            onSlugChange={setCloseConfirmationSlug}
          />
          <ConfirmationModal
            isOpen={showDeleteConfirmation}
            onClose={() => setShowDeleteConfirmation(false)}
            onConfirm={handleDeleteJob}
            title="Delete Job Permanently?"
            description="This action cannot be undone. This will permanently delete the job posting, all associated applications, and remove it from all systems."
            confirmText="Delete Permanently"
            variant="destructive"
            requireSlugConfirmation
            slug={slug}
            slugValue={deleteConfirmationSlug}
            onSlugChange={setDeleteConfirmationSlug}
            isLoading={isDeleting}
          />
        </>
      )}
    </form>
  );
}

// --- Helper Components ---

function RequirementPreferenceItem({
  req,
  state,
  onUpdate,
  jobTitle,
  jobDescription,
  checkBias,
  biasError,
  shakeField,
  checkingBiasField,
}: {
  req: any;
  state: {
    mustHave: string[];
    mustAvoid: string[];
    referenceFiles: {
      url: string;
      name: string;
      type: "image" | "pdf";
      analysis?: any;
    }[];
  };
  onUpdate: (updates: any) => void;
  jobTitle: string;
  jobDescription: string;
  checkBias: (
    text: string,
    fieldType: "qualification" | "criteria" | "softSkill" | "redFlag" | "mustHave" | "mustAvoid"
  ) => Promise<boolean>;
  biasError: {
    field: "qualification" | "criteria" | "softSkill" | "redFlag" | "mustHave" | "mustAvoid" | null;
    message: string;
    severity: "LOW" | "MEDIUM" | "HIGH";
    suggestion?: string;
  } | null;
  shakeField: string | null;
  checkingBiasField: "qualification" | "criteria" | "softSkill" | "redFlag" | "mustHave" | "mustAvoid" | null;
}) {
  const [isGeneratingMustHave, setIsGeneratingMustHave] = useState(false);
  const [isGeneratingMustAvoid, setIsGeneratingMustAvoid] = useState(false);
  const { startUpload: startPdfUpload, isUploading: isPdfUploading } =
    useUploadThing("pdfUploader");
  const { startUpload: startImageUpload, isUploading: isImageUploading } =
    useUploadThing("imageUploader");

  const [mustHaveInput, setMustHaveInput] = useState("");
  const [mustAvoidInput, setMustAvoidInput] = useState("");
  const [viewingFile, setViewingFile] = useState<{
    url: string;
    name: string;
    type: "image" | "pdf";
    analysis?: any;
  } | null>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const [isAnalyzingPdf, setIsAnalyzingPdf] = useState(false);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);

  const latestState = useRef(state);
  useEffect(() => {
    latestState.current = state;
  }, [state]);

  const [editingMustHaveIndex, setEditingMustHaveIndex] = useState<
    number | null
  >(null);
  const [editingMustHaveValue, setEditingMustHaveValue] = useState("");
  const [editingMustAvoidIndex, setEditingMustAvoidIndex] = useState<
    number | null
  >(null);
  const [editingMustAvoidValue, setEditingMustAvoidValue] = useState("");

  const handleAddMustHave = async () => {
    if (!mustHaveInput.trim()) return;
    const hasBias = await checkBias(mustHaveInput.trim(), "mustHave");
    if (hasBias) return; // Don't add if biased
    
    onUpdate({ mustHave: [...state.mustHave, mustHaveInput.trim()] });
    setMustHaveInput("");
  };

  const handleSaveMustHave = () => {
    if (editingMustHaveValue.trim() && editingMustHaveIndex !== null) {
      const newMustHave = [...state.mustHave];
      newMustHave[editingMustHaveIndex] = editingMustHaveValue.trim();
      onUpdate({ mustHave: newMustHave });
    }
    setEditingMustHaveIndex(null);
    setEditingMustHaveValue("");
  };

  const handleAddMustAvoid = async () => {
    if (!mustAvoidInput.trim()) return;
    const hasBias = await checkBias(mustAvoidInput.trim(), "mustAvoid");
    if (hasBias) return; // Don't add if biased
    
    onUpdate({ mustAvoid: [...state.mustAvoid, mustAvoidInput.trim()] });
    setMustAvoidInput("");
  };

  const handleSaveMustAvoid = () => {
    if (editingMustAvoidValue.trim() && editingMustAvoidIndex !== null) {
      const newMustAvoid = [...state.mustAvoid];
      newMustAvoid[editingMustAvoidIndex] = editingMustAvoidValue.trim();
      onUpdate({ mustAvoid: newMustAvoid });
    }
    setEditingMustAvoidIndex(null);
    setEditingMustAvoidValue("");
  };

  const handleFileUpload = async (files: File[], type: "pdf" | "image") => {
    if (!files.length) return;
    if (type === "pdf") setIsAnalyzingPdf(true);
    else setIsAnalyzingImage(true);

    try {
      const uploader = type === "pdf" ? startPdfUpload : startImageUpload;
      const uploaded = await uploader(files);
      if (uploaded && uploaded.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const newFiles = await Promise.all(
          uploaded.map(async (f: any) => {
            const analysisResult = await analyzeReferenceFile(f.url, type);
            return {
              url: f.url,
              name:
                f.name ||
                (type === "pdf" ? "Reference PDF" : "Reference Image"),
              type: type,
              analysis: analysisResult.success
                ? analysisResult.analysis
                : {
                    traits: ["Pending analysis..."],
                    summary: "Could not generate analysis.",
                  },
            };
          }),
        );
        onUpdate({
          referenceFiles: [
            ...(latestState.current.referenceFiles || []),
            ...newFiles,
          ],
        });
      }
    } catch (e) {
      console.error("Upload failed", e);
      alert("Upload failed");
    } finally {
      if (type === "pdf") setIsAnalyzingPdf(false);
      else setIsAnalyzingImage(false);
    }
  };

  const handleRemoveFile = (urlToRemove: string) => {
    onUpdate({
      referenceFiles: state.referenceFiles.filter((f) => f.url !== urlToRemove),
    });
  };

  const pdfFiles = state.referenceFiles?.filter((f) => f.type === "pdf") || [];
  const imageFiles =
    state.referenceFiles?.filter((f) => f.type === "image") || [];

  const handleGenerateMustHave = async () => {
    if (isGeneratingMustHave) return;
    if (!jobTitle) {
      alert("Please enter a Job Title first.");
      return;
    }

    setIsGeneratingMustHave(true);
    try {
      const { generateRequirementSuggestions } = await import("@/server/ai");
      const result = await generateRequirementSuggestions(
        req.name,
        jobTitle,
        jobDescription,
        "mustHave",
      );

      if (result.success && result.mustHave) {
        // AI-generated content bypasses bias detection
        onUpdate({
          mustHave: [...state.mustHave, ...result.mustHave],
        });
      } else {
        alert(result.message || "Failed to generate suggestions.");
      }
    } catch (err) {
      console.error("Error generating must-have:", err);
      alert("An error occurred generating suggestions.");
    } finally {
      setIsGeneratingMustHave(false);
    }
  };

  const handleGenerateMustAvoid = async () => {
    if (isGeneratingMustAvoid) return;
    if (!jobTitle) {
      alert("Please enter a Job Title first.");
      return;
    }

    setIsGeneratingMustAvoid(true);
    try {
      const { generateRequirementSuggestions } = await import("@/server/ai");
      const result = await generateRequirementSuggestions(
        req.name,
        jobTitle,
        jobDescription,
        "mustAvoid",
        state.mustHave, // Pass existing must-haves for context
      );

      if (result.success && result.mustAvoid) {
        // AI-generated content bypasses bias detection
        onUpdate({
          mustAvoid: [...state.mustAvoid, ...result.mustAvoid],
        });
      } else {
        alert(result.message || "Failed to generate suggestions.");
      }
    } catch (err) {
      console.error(err);
      alert("An error occurred generating suggestions.");
    } finally {
      setIsGeneratingMustAvoid(false);
    }
  };

  return (
    <div className="w-full flex flex-col gap-[1rem]">
      <div className="flex flex-col gap-[1rem]">
        <div className="flex flex-row gap-[0.5rem] items-center">
          <FileText className="w-4 h-4 text-gray-600" />
          <h4 className="font-semibold text-[1rem] mt-1">
            {req.name}{" "}
            {req.isMandatory && <span className="text-red-500">*</span>}
          </h4>
        </div>
        <div className="flex flex-col md:flex-row gap-[1rem]">
          <TableContainer className="bg-slate-50/50 h-fit w-full">
            <TableHeader className="flex flex-row gap-2 items-center bg-white rounded-t-[0.5rem]">
              <CheckCircle2 className="w-4 h-4 text-green-600" />
              <label className="text-sm font-medium text-gray-700 mt-1">
                Must Have (Required Indicators)
              </label>
            </TableHeader>
            <TableBody className="flex flex-col !p-0">
              <TableSection className="flex flex-row gap-[0.5rem]">
                <Input
                  type="text"
                  className={`flex-1 ${
                    biasError?.field === "mustHave"
                      ? "border-red-500 border-2"
                      : ""
                  } ${shakeField === "mustHave" ? "animate-shake" : ""}`}
                  placeholder="Add must have..."
                  value={mustHaveInput}
                  onChange={(e) => setMustHaveInput(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === "Enter" &&
                    (e.preventDefault(), handleAddMustHave())
                  }
                />
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleAddMustHave}
                  rightIcon={<Plus className="w-4 h-4" />}
                />
              </TableSection>
              {checkingBiasField === "mustHave" && (
                <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>AI is analyzing for bias...</span>
                </div>
              )}
              {state.mustHave.map((item, i) => (
                <TableSection className="flex flex-row gap-[0.5rem]" key={i}>
                  {editingMustHaveIndex === i ? (
                    <span className="flex flex-row gap-[0.5rem] flex-1">
                      <Input
                        type="text"
                        value={editingMustHaveValue}
                        onChange={(e) =>
                          setEditingMustHaveValue(e.target.value)
                        }
                        onKeyDown={(e) =>
                          e.key === "Enter" &&
                          (e.preventDefault(), handleSaveMustHave())
                        }
                        className="flex-1"
                        size="sm"
                        autoFocus
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={handleSaveMustHave}
                        className="aspect-square"
                        rightIcon={<Check className="w-4 h-4" />}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => {
                          setEditingMustHaveIndex(null);
                          setEditingMustHaveValue("");
                        }}
                        className="hover:bg-slate-100"
                        rightIcon={<X className="w-4 h-4 text-gray-600" />}
                      />
                    </span>
                  ) : (
                    <>
                      <span className="text-green-800 flex-1">{item}</span>
                      <div className="flex items-center gap-[0.5rem]">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() => {
                            setEditingMustHaveIndex(i);
                            setEditingMustHaveValue(item);
                          }}
                          rightIcon={
                            <Pencil className="w-4 h-4 text-gray-600" />
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() =>
                            onUpdate({
                              mustHave: state.mustHave.filter(
                                (_, idx) => idx !== i,
                              ),
                            })
                          }
                          rightIcon={
                            <Trash2 className="w-4 h-4 text-red-500" />
                          }
                        />
                      </div>
                    </>
                  )}
                </TableSection>
              ))}
              {state.mustHave.length === 0 && (
                <TableSection className="text-sm text-gray-400 italic w-full text-center">
                  No items yet
                </TableSection>
              )}
              <TableSection>
                <Button
                  variant="primary"
                  type="button"
                  onClick={handleGenerateMustHave}
                  disabled={isGeneratingMustHave || !jobTitle}
                  className="w-full"
                  rightIcon={
                    isGeneratingMustHave ? (
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                    ) : (
                      <Wand2 className="w-4 h-4 text-white" />
                    )
                  }
                >
                  {isGeneratingMustHave ? "Generating..." : "Generate with AI"}
                </Button>
              </TableSection>
            </TableBody>
          </TableContainer>
          <TableContainer className="bg-slate-50/50 h-fit w-full">
            <TableHeader className="flex flex-row gap-2 items-center bg-white rounded-t-[0.5rem]">
              <XCircle className="w-4 h-4 text-red-600" />
              <label className="text-sm font-medium text-gray-700 mt-1">
                Must Avoid (Negative Indicators)
              </label>
            </TableHeader>
            <TableBody className="flex flex-col !p-0">
              <TableSection className="flex flex-row gap-[0.5rem]">
                <Input
                  type="text"
                  className={`flex-1 ${
                    biasError?.field === "mustAvoid"
                      ? "border-red-500 border-2"
                      : ""
                  } ${shakeField === "mustAvoid" ? "animate-shake" : ""}`}
                  placeholder="Add must avoid..."
                  value={mustAvoidInput}
                  onChange={(e) => setMustAvoidInput(e.target.value)}
                  onKeyDown={(e) =>
                    e.key === "Enter" &&
                    (e.preventDefault(), handleAddMustAvoid())
                  }
                />
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleAddMustAvoid}
                  rightIcon={<Plus className="w-4 h-4" />}
                />
              </TableSection>
              {checkingBiasField === "mustAvoid" && (
                <div className="flex items-center gap-2 px-3 py-2 text-sm text-gray-400">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>AI is analyzing for bias...</span>
                </div>
              )}
              {state.mustAvoid.map((item, i) => (
                <TableSection className="flex flex-row gap-[0.5rem]" key={i}>
                  {editingMustAvoidIndex === i ? (
                    <span className="flex flex-row gap-[0.5rem] flex-1">
                      <Input
                        type="text"
                        value={editingMustAvoidValue}
                        onChange={(e) =>
                          setEditingMustAvoidValue(e.target.value)
                        }
                        onKeyDown={(e) =>
                          e.key === "Enter" &&
                          (e.preventDefault(), handleSaveMustAvoid())
                        }
                        className="flex-1"
                        size="sm"
                        autoFocus
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={handleSaveMustAvoid}
                        className="aspect-square"
                        rightIcon={<Check className="w-4 h-4" />}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => {
                          setEditingMustAvoidIndex(null);
                          setEditingMustAvoidValue("");
                        }}
                        className="hover:bg-slate-100"
                        rightIcon={<X className="w-4 h-4 text-gray-600" />}
                      />
                    </span>
                  ) : (
                    <>
                      <span className="text-red-800 flex-1">{item}</span>
                      <div className="flex items-center gap-[0.5rem]">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() => {
                            setEditingMustAvoidIndex(i);
                            setEditingMustAvoidValue(item);
                          }}
                          rightIcon={
                            <Pencil className="w-4 h-4 text-gray-600" />
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() =>
                            onUpdate({
                              mustAvoid: state.mustAvoid.filter(
                                (_, idx) => idx !== i,
                              ),
                            })
                          }
                          rightIcon={
                            <Trash2 className="w-4 h-4 text-red-500" />
                          }
                        />
                      </div>
                    </>
                  )}
                </TableSection>
              ))}
              {state.mustAvoid.length === 0 && (
                <TableSection className="text-sm text-gray-400 italic w-full text-center">
                  No items yet
                </TableSection>
              )}
              <TableSection>
                <Button
                  variant="primary"
                  type="button"
                  onClick={handleGenerateMustAvoid}
                  disabled={isGeneratingMustAvoid || !jobTitle}
                  className="w-full"
                  rightIcon={
                    isGeneratingMustAvoid ? (
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                    ) : (
                      <Wand2 className="w-4 h-4 text-white" />
                    )
                  }
                >
                  {isGeneratingMustAvoid ? "Generating..." : "Generate with AI"}
                </Button>
              </TableSection>
            </TableBody>
          </TableContainer>
        </div>
      </div>

      <FileAnalysisModal
        isOpen={!!viewingFile}
        onClose={() => setViewingFile(null)}
        fileName={viewingFile?.name || ""}
        fileType={viewingFile?.type || "pdf"}
        analysis={viewingFile?.analysis}
      />

      <div className="flex flex-col md:flex-row gap-[1rem] w-full">
        <TableContainer className="bg-slate-50/50 w-full !h-fit">
          <TableHeader className="flex flex-row gap-2 items-center bg-white rounded-t-[0.5rem]">
            <FileIcon className="w-4 h-4 text-gray-600" />
            <label className="text-sm font-medium text-gray-700 mt-1">
              Reference Files (PDF)
              {isPdfUploading && (
                <span className="text-gray-500 animate-pulse text-xs flex items-center gap-[0.5rem] font-normal">
                  <Loader2 className="w-3 h-3 animate-spin" /> Uploading...
                </span>
              )}
            </label>
          </TableHeader>
          <TableBody className="!p-0 !h-fit">
            <TableSection className="flex flex-col items-center gap-2 border-slate-200">
              <input
                ref={pdfInputRef}
                type="file"
                className="hidden"
                accept=".pdf"
                multiple
                onChange={(e) => {
                  if (e.target.files)
                    handleFileUpload(Array.from(e.target.files), "pdf");
                }}
              />
              <label
                onClick={() => !isPdfUploading && pdfInputRef.current?.click()}
                className={`flex flex-col items-center justify-center w-full p-6 border-2 border-dashed rounded-lg cursor-pointer transition-colors bg-white ${isPdfUploading ? "border-gray-300 bg-gray-50 cursor-not-allowed" : "border-slate-200 hover:border-gray-500 hover:bg-gray-50"}`}
              >
                {isPdfUploading ? (
                  <div className="w-8 h-8 border-3 border-gray-600 border-t-transparent rounded-full animate-spin mb-2" />
                ) : (
                  <Upload className="w-8 h-8 text-slate-400 mb-2" />
                )}
                <p className="text-sm font-semibold text-slate-700">
                  {isPdfUploading
                    ? "Uploading PDF..."
                    : "Click to upload reference PDFs"}
                </p>
              </label>
            </TableSection>
            {pdfFiles.map((file, i) => (
              <TableSection
                key={i}
                className="bg-white flex justify-between items-center text-sm"
              >
                <Link
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-gray-700 truncate hover:underline max-w-[60%] flex items-center gap-2"
                >
                  <FileText className="w-3 h-3" /> {file.name}
                </Link>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setViewingFile(file)}
                    leftIcon={<Sparkles className="w-3 h-3" />}
                    className="text-xs text-gray-600 hover:text-gray-900"
                  >
                    AI Analysis
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    iconOnly
                    onClick={() => handleRemoveFile(file.url)}
                    rightIcon={<Trash2 className="w-3 h-3 text-red-500" />}
                  />
                </div>
              </TableSection>
            ))}
            {pdfFiles.length === 0 && !isPdfUploading && (
              <TableSection className="text-sm text-gray-400 italic w-full text-center">
                No items yet
              </TableSection>
            )}
            {(isPdfUploading || isAnalyzingPdf) && (
              <TableSection className="bg-slate-50 flex items-center justify-between text-sm animate-pulse">
                <div className="h-4 w-32 bg-slate-200 rounded" />
                <div className="h-6 w-20 bg-slate-200 rounded" />
              </TableSection>
            )}
          </TableBody>
        </TableContainer>
        <TableContainer className="bg-slate-50/50 w-full">
          <TableHeader className="flex flex-row gap-2 items-center bg-white rounded-t-[0.5rem]">
            <ImageIcon className="w-4 h-4 text-gray-600" />
            <label className="text-sm font-medium text-gray-700 mt-1">
              Reference Files (Images)
              {isImageUploading && (
                <span className="text-blue-500 animate-pulse text-xs flex items-center gap-[0.5rem] font-normal">
                  <Loader2 className="w-3 h-3 animate-spin" /> Uploading...
                </span>
              )}
            </label>
          </TableHeader>
          <TableBody className="!p-0 !h-fit">
            <TableSection className="flex flex-col items-center gap-2 border-slate-200">
              <input
                ref={imageInputRef}
                type="file"
                className="hidden"
                accept=".png,.jpg,.jpeg"
                multiple
                onChange={(e) => {
                  if (e.target.files)
                    handleFileUpload(Array.from(e.target.files), "image");
                }}
              />
              <label
                onClick={() =>
                  !isImageUploading && imageInputRef.current?.click()
                }
                className={`flex flex-col items-center justify-center w-full p-6 border-2 border-dashed rounded-lg cursor-pointer transition-colors bg-white ${isImageUploading ? "border-gray-300 bg-gray-50 cursor-not-allowed" : "border-slate-200 hover:border-gray-500 hover:bg-gray-50"}`}
              >
                {isImageUploading ? (
                  <div className="w-8 h-8 border-3 border-gray-600 border-t-transparent rounded-full animate-spin mb-2" />
                ) : (
                  <Upload className="w-8 h-8 text-slate-400 mb-2" />
                )}
                <p className="text-sm font-semibold text-slate-700">
                  {isImageUploading
                    ? "Uploading Images..."
                    : "Click to upload reference Images"}
                </p>
              </label>
            </TableSection>
            {imageFiles.map((file, i) => (
              <TableSection
                key={i}
                className="bg-white flex justify-between items-center text-sm"
              >
                <Link
                  href={file.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-gray-700 truncate hover:underline max-w-[60%] flex items-center gap-2"
                >
                  <ImageIcon className="w-3 h-3" /> {file.name}
                </Link>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setViewingFile(file)}
                    leftIcon={<Sparkles className="w-3 h-3" />}
                    className="text-xs text-gray-600 hover:text-gray-900"
                  >
                    AI Analysis
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    iconOnly
                    onClick={() => handleRemoveFile(file.url)}
                    rightIcon={<Trash2 className="w-3 h-3 text-red-500" />}
                  />
                </div>
              </TableSection>
            ))}
            {imageFiles.length === 0 && !isImageUploading && (
              <TableSection className="text-sm text-gray-400 italic w-full text-center">
                No items yet
              </TableSection>
            )}
            {(isImageUploading || isAnalyzingImage) && (
              <TableSection className="bg-slate-50 flex items-center justify-between text-sm animate-pulse">
                <div className="h-4 w-32 bg-slate-200 rounded" />
                <div className="h-6 w-20 bg-slate-200 rounded" />
              </TableSection>
            )}
          </TableBody>
        </TableContainer>
      </div>
    </div>
  );
}
