"use client";

import { createJob } from "@/server/job";
import { generateJobDescription, polishJobDescription } from "@/server/ai";
import { useState, useEffect, useRef } from "react";
import { Input } from "./input";
import { Button } from "../buttons/button";
import {
  Plus,
  ArrowRight,
  Trash2,
  X,
  AlertCircle,
  Sparkles,
  Loader2,
  Wand2,
  Pencil,
  Check,
  PlusIcon,
  FileText,
  Upload,
  Image as ImageIcon,
  Eye,
  CheckCircle,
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
import { getJobBySlug, updateJob, deleteJob } from "@/server/job";
import { AIDescriptionModal } from "@/components/ui/ai-description-modal";
import {
  generateCriteriaFromQualifications,
  generateRedFlags,
  enhanceItem,
  analyzeReferenceFile,
} from "@/server/ai";
import { getAllRequirements } from "@/server/requirement";
import { useUploadThing } from "@/lib/uploadthing";
import Link from "next/link";

export function NewJobForm() {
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

  const [availableRequirements, setAvailableRequirements] = useState<any[]>([]);

  useEffect(() => {
    const fetchRequirements = async () => {
      const result = await getAllRequirements();
      if (result.success && result.requirements) {
        setAvailableRequirements(result.requirements);
      }
    };
    fetchRequirements();
  }, []);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isGeneratingDescription, setIsGeneratingDescription] = useState(false);
  const [isPolishingDescription, setIsPolishingDescription] = useState(false);
  const [isSyncingCriteria, setIsSyncingCriteria] = useState(false);
  const [isGeneratingRedFlags, setIsGeneratingRedFlags] = useState(false);
  const [enhancingQualificationIndex, setEnhancingQualificationIndex] =
    useState<number | null>(null);
  const [enhancingRedFlagIndex, setEnhancingRedFlagIndex] = useState<
    number | null
  >(null);

  // AI Modal state
  const [showAIModal, setShowAIModal] = useState(false);
  const [aiModalMode, setAIModalMode] = useState<"generate" | "polish">(
    "generate",
  );
  const [aiGeneratedDescription, setAIGeneratedDescription] = useState<
    string | null
  >(null);

  // Track if form has any data (unsaved changes)
  useEffect(() => {
    const hasData =
      formData.title.trim() !== "" ||
      formData.description.trim() !== "" ||
      formData.qualifications.length > 0 ||
      formData.mandatoryCriteria.length > 0 ||
      formData.softSkills.length > 0 ||
      formData.redFlagTraits.length > 0 ||
      formData.deadline !== "";

    setHasUnsavedChanges(hasData && !success);
  }, [formData, success]);

  // Warn user before leaving page with unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = ""; // Chrome requires returnValue to be set
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [hasUnsavedChanges]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const [qualificationInput, setQualificationInput] = useState("");

  const handleAddQualification = () => {
    if (qualificationInput.trim()) {
      setFormData((prev) => ({
        ...prev,
        qualifications: [...prev.qualifications, qualificationInput.trim()],
      }));
      setQualificationInput("");
    }
  };

  const [editingQualificationIndex, setEditingQualificationIndex] = useState<
    number | null
  >(null);
  const [editingQualificationValue, setEditingQualificationValue] =
    useState("");

  const handleEditQualification = (index: number) => {
    setEditingQualificationIndex(index);
    setEditingQualificationValue(formData.qualifications[index]);
  };

  const handleSaveQualification = (index: number) => {
    if (editingQualificationValue.trim()) {
      setFormData((prev) => ({
        ...prev,
        qualifications: prev.qualifications.map((qual, i) =>
          i === index ? editingQualificationValue.trim() : qual,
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

  const handleGenerateAI = async () => {
    if (!formData.title.trim()) {
      setError("Please enter a job title first to generate a description");
      setTimeout(() => setError(""), 3000);
      return;
    }

    setAIModalMode("generate");
    setShowAIModal(true);
    setIsGeneratingDescription(true);
    setAIGeneratedDescription(null);
    setError("");

    try {
      const result = await generateJobDescription(formData.title);

      if (result.success && result.description) {
        setAIGeneratedDescription(result.description);
      } else {
        setError(result.message || "Failed to generate job description");
        setTimeout(() => setError(""), 5000);
        setShowAIModal(false);
      }
    } catch {
      setError("An error occurred while generating the description");
      setTimeout(() => setError(""), 5000);
      setShowAIModal(false);
    } finally {
      setIsGeneratingDescription(false);
    }
  };

  const handlePolishAI = async () => {
    if (!formData.description.trim()) {
      setError("Please enter a job description first to polish it");
      setTimeout(() => setError(""), 3000);
      return;
    }

    setAIModalMode("polish");
    setShowAIModal(true);
    setIsPolishingDescription(true);
    setAIGeneratedDescription(null);
    setError("");

    try {
      const result = await polishJobDescription(
        formData.description,
        formData.title,
      );

      if (result.success && result.description) {
        setAIGeneratedDescription(result.description);
      } else {
        setError(result.message || "Failed to polish job description");
        setTimeout(() => setError(""), 5000);
        setShowAIModal(false);
      }
    } catch {
      setError("An error occurred while polishing the description");
      setTimeout(() => setError(""), 5000);
      setShowAIModal(false);
    } finally {
      setIsPolishingDescription(false);
    }
  };

  const handleApplyAIDescription = (description: string) => {
    setFormData((prev) => ({
      ...prev,
      description: description,
    }));
    setShowAIModal(false);
    setAIGeneratedDescription(null);
  };

  const handleCloseAIModal = () => {
    setShowAIModal(false);
    setAIGeneratedDescription(null);
  };

  const handleImproveAI = async (editedText?: string) => {
    const textToImprove = editedText || aiGeneratedDescription;
    if (!textToImprove) return;

    setIsPolishingDescription(true);
    setError("");

    try {
      const result = await polishJobDescription(textToImprove, formData.title);

      if (result.success && result.description) {
        setAIGeneratedDescription(result.description);
      } else {
        setError(result.message || "Failed to improve description");
        setTimeout(() => setError(""), 5000);
      }
    } catch {
      setError("An error occurred while improving the description");
      setTimeout(() => setError(""), 5000);
    } finally {
      setIsPolishingDescription(false);
    }
  };

  const handleSyncCriteriaAI = async () => {
    if (formData.qualifications.length === 0) {
      setError("Please add some Qualifications first to sync criteria");
      setTimeout(() => setError(""), 3000);
      return;
    }

    setIsSyncingCriteria(true);
    setError("");

    try {
      const result = await generateCriteriaFromQualifications(
        formData.qualifications,
        formData.title,
      );

      if (result.success) {
        setFormData((prev) => ({
          ...prev,
          mandatoryCriteria: [
            ...new Set([
              ...prev.mandatoryCriteria,
              ...result.mandatoryCriteria,
            ]),
          ],
          softSkills: [...new Set([...prev.softSkills, ...result.softSkills])],
        }));
        setSuccessMessage("Criteria and Soft Skills generated successfully!");
        setTimeout(() => setSuccessMessage(""), 3000);
      } else {
        setError(result.message || "Failed to generate criteria");
        setTimeout(() => setError(""), 5000);
      }
    } catch {
      setError("An error occurred while generating criteria");
      setTimeout(() => setError(""), 5000);
    } finally {
      setIsSyncingCriteria(false);
    }
  };

  const handleGenerateRedFlagsAI = async () => {
    if (formData.qualifications.length === 0) {
      setError("Please add Qualifications first to generate red flags");
      setTimeout(() => setError(""), 3000);
      return;
    }

    setIsGeneratingRedFlags(true);
    setError("");

    try {
      const result = await generateRedFlags(
        formData.qualifications,
        formData.redFlagTraits,
        formData.title,
      );

      if (result.success && result.redFlags) {
        setFormData((prev) => ({
          ...prev,
          redFlagTraits: [
            ...new Set([...prev.redFlagTraits, ...result.redFlags]),
          ],
        }));
        setSuccessMessage("Red flags generated successfully!");
        setTimeout(() => setSuccessMessage(""), 3000);
      } else {
        setError(result.message || "Failed to generate red flags");
        setTimeout(() => setError(""), 5000);
      }
    } catch {
      setError("An error occurred while generating red flags");
      setTimeout(() => setError(""), 5000);
    } finally {
      setIsGeneratingRedFlags(false);
    }
  };

  const handleEnhanceQualification = async (index: number) => {
    setEnhancingQualificationIndex(index);
    try {
      const result = await enhanceItem(
        formData.qualifications[index],
        "qualification",
      );
      if (result.success && result.text) {
        setFormData((prev) => {
          const newQuals = [...prev.qualifications];
          newQuals[index] = result.text!;
          return { ...prev, qualifications: newQuals };
        });
        setSuccessMessage("Enhanced successfully!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to enhance qualification");
        setTimeout(() => setError(""), 3000);
      }
    } catch {
      setError("Error enhancing qualification");
      setTimeout(() => setError(""), 3000);
    } finally {
      setEnhancingQualificationIndex(null);
    }
  };

  const handleEnhanceRedFlag = async (index: number) => {
    setEnhancingRedFlagIndex(index);
    try {
      const result = await enhanceItem(
        formData.redFlagTraits[index],
        "redFlag",
      );
      if (result.success && result.text) {
        setFormData((prev) => {
          const newFlags = [...prev.redFlagTraits];
          newFlags[index] = result.text!;
          return { ...prev, redFlagTraits: newFlags };
        });
        setSuccessMessage("Enhanced successfully!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to enhance red flag");
        setTimeout(() => setError(""), 3000);
      }
    } catch {
      setError("Error enhancing red flag");
      setTimeout(() => setError(""), 3000);
    } finally {
      setEnhancingRedFlagIndex(null);
    }
  };

  const [mandatoryCriteriaInput, setMandatoryCriteriaInput] = useState("");

  const handleAddMandatoryCriteria = () => {
    if (mandatoryCriteriaInput.trim()) {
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

  const handleRemoveMandatoryCriteria = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      mandatoryCriteria: prev.mandatoryCriteria.filter((_, i) => i !== index),
    }));
  };

  const [softSkillInput, setSoftSkillInput] = useState("");

  const handleAddSoftSkill = () => {
    if (softSkillInput.trim()) {
      setFormData((prev) => ({
        ...prev,
        softSkills: [...prev.softSkills, softSkillInput.trim()],
      }));
      setSoftSkillInput("");
    }
  };

  const handleRemoveSoftSkill = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      softSkills: prev.softSkills.filter((_, i) => i !== index),
    }));
  };

  // Edit state for mandatory criteria tags
  const [editingCriteriaIndex, setEditingCriteriaIndex] = useState<
    number | null
  >(null);
  const [editingCriteriaValue, setEditingCriteriaValue] = useState("");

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

  // Edit state for soft skills tags
  const [editingSkillIndex, setEditingSkillIndex] = useState<number | null>(
    null,
  );
  const [editingSkillValue, setEditingSkillValue] = useState("");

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

  // Red flag traits handlers
  const [redFlagInput, setRedFlagInput] = useState("");

  const handleAddRedFlag = () => {
    if (redFlagInput.trim()) {
      setFormData((prev) => ({
        ...prev,
        redFlagTraits: [...prev.redFlagTraits, redFlagInput.trim()],
      }));
      setRedFlagInput("");
    }
  };

  const handleRemoveRedFlag = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      redFlagTraits: prev.redFlagTraits.filter((_, i) => i !== index),
    }));
  };

  // Edit state for red flag traits tags
  const [editingRedFlagIndex, setEditingRedFlagIndex] = useState<number | null>(
    null,
  );
  const [editingRedFlagValue, setEditingRedFlagValue] = useState("");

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

  const getRequirementState = (reqId: string) => {
    return (
      formData.postingRequirements.find((p) => p.requirementId === reqId) || {
        requirementId: reqId,
        mustHave: [],
        mustAvoid: [],
        referenceFiles: [],
      }
    );
  };

  const handleUpdateRequirement = (
    reqId: string,
    updates: Partial<{
      mustHave: string[];
      mustAvoid: string[];
      referenceFiles: {
        url: string;
        name: string;
        type: "image" | "pdf";
        analysis?: any;
      }[];
    }>,
  ) => {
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

      if (existingIndex >= 0) {
        newReqs[existingIndex] = updated;
      } else {
        newReqs.push(updated);
      }
      return { ...prev, postingRequirements: newReqs };
    });
  };

  // Check if all required fields are filled
  const isFormValid =
    formData.title.trim() !== "" &&
    formData.description.trim() !== "" &&
    formData.deadline !== "" &&
    formData.qualifications.length > 0 &&
    formData.mandatoryCriteria.length > 0 &&
    formData.softSkills.length > 0 &&
    formData.redFlagTraits.length > 0;

  const handleSaveAsDraft = async () => {
    setError("");
    setSuccess(false);
    setLoading(true);

    const {
      title,
      description,
      qualifications,
      mandatoryCriteria,
      softSkills,
      redFlagTraits,
      postingRequirements,
      deadline,
    } = formData;

    // For draft, only title is required
    if (!title.trim()) {
      setError("Job title is required to save as draft");
      setLoading(false);
      return;
    }

    try {
      const result = await createJob(
        title,
        description || "Draft - No description yet",
        qualifications,
        mandatoryCriteria,
        softSkills,
        redFlagTraits,
        postingRequirements,
        deadline ? new Date(deadline) : null,
        "DRAFT", // Force status to DRAFT
      );

      if (result.success) {
        setSuccess(true);
        setSuccessMessage("Draft saved successfully! Redirecting...");
        setHasUnsavedChanges(false); // Clear unsaved changes flag
        // Reset form
        setFormData({
          title: "",
          description: "",
          qualifications: [],
          mandatoryCriteria: [],
          softSkills: [],
          redFlagTraits: [],
          postingRequirements: [],
          status: "DRAFT",
          deadline: "",
        });
        // Redirect to jobs page after short delay
        setTimeout(() => {
          window.location.href = "/";
        }, 1500);
      } else {
        setError(result.message || "Failed to save draft");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);
    setLoading(true);

    const {
      title,
      description,
      qualifications,
      mandatoryCriteria,
      softSkills,
      redFlagTraits,
      postingRequirements,
      status,
      deadline,
    } = formData;

    if (
      !title ||
      !description ||
      !qualifications.length ||
      !mandatoryCriteria.length ||
      !softSkills.length ||
      !redFlagTraits.length ||
      !deadline
    ) {
      setError("Please fill in all required fields");
      setLoading(false);
      return;
    }

    try {
      const result = await createJob(
        title,
        description,
        qualifications,
        mandatoryCriteria,
        softSkills,
        redFlagTraits,
        postingRequirements,
        deadline ? new Date(deadline) : null,
        status,
      );

      if (result.success) {
        setSuccess(true);
        setSuccessMessage("Job posted successfully! Redirecting...");
        // Reset form
        setFormData({
          title: "",
          description: "",
          qualifications: [],
          mandatoryCriteria: [],
          softSkills: [],
          redFlagTraits: [],
          postingRequirements: [],
          status: "DRAFT",
          deadline: "",
        });
        // Redirect to jobs page after short delay
        setTimeout(() => {
          window.location.href = "/";
        }, 1500);
      } else {
        setError(result.message || "Failed to create job posting");
      }
    } catch (error) {
      setError(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full flex flex-col gap-[3rem]">
      {/* Success/Error Messages */}
      {success && (
        <div className="px-4 py-3 rounded-lg bg-green-50 border border-green-200">
          <p className="text-[0.875rem] text-green-800 font-medium">
            ✓ {successMessage}
          </p>
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200">
          <p className="text-[0.875rem] text-red-800 font-medium">✗ {error}</p>
        </div>
      )}

      {/* job information form */}
      <div className="flex flex-col gap-[1rem]">
        <h3 className="text-[1.125rem] font-semibold">Job Information</h3>
        <div className="w-full flex flex-row gap-[0.5rem]">
          <Input
            label="Job Title"
            name="title"
            type="text"
            placeholder="Enter job title"
            isMandatory
            value={formData.title}
            onChange={handleInputChange}
            className="flex-1"
          />
          <Input
            label="Deadline"
            name="deadline"
            type="date"
            isMandatory
            value={formData.deadline}
            onChange={handleInputChange}
            className="flex-1"
          />
        </div>
        <span className="w-full flex flex-col items-end gap-[0.5rem]">
          <Input
            label="Job Description"
            name="description"
            variant="textarea"
            placeholder="Enter job description"
            className="w-full"
            isMandatory
            value={formData.description}
            onChange={handleInputChange}
            rows={6}
          />
          <div className="flex gap-[0.5rem]">
            <Button
              variant="primary"
              type="button"
              onClick={handleGenerateAI}
              disabled={
                isGeneratingDescription ||
                isPolishingDescription ||
                !formData.title.trim()
              }
              className="w-fit"
              rightIcon={
                isGeneratingDescription ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )
              }
            >
              {isGeneratingDescription ? "Generating..." : "Generate with AI"}
            </Button>
            <Button
              variant="outlined"
              type="button"
              onClick={handlePolishAI}
              disabled={
                isPolishingDescription ||
                isGeneratingDescription ||
                !formData.description.trim()
              }
              className="w-fit"
              rightIcon={
                isPolishingDescription ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )
              }
            >
              {isPolishingDescription ? "Polishing..." : "Polish with AI"}
            </Button>
          </div>
        </span>
      </div>

      <div className="w-full flex flex-col xl:flex-row gap-[1rem] xl:gap-[1.5rem]">
        {/* job requirements form */}
        <div className="w-full xl:w-1/2 flex flex-col gap-[1rem]">
          <div className="flex flex-col gap-[0.5rem]">
            <h3 className="text-[1.125rem] font-semibold">Job Requirements</h3>
            <p className="text-[0.875rem] text-muted-foreground w-full break-words">
              Define the specific skills, qualifications, and attributes
              required for this role.
            </p>
            <p className="text-[0.875rem] text-gray-600">
              Define the core requirements for this position by entering them
              below. Once you&apos;ve added your criteria, use the &quot;Sync
              with AI&quot; feature to automatically format and categorize them
              into smart tags. This structured data allows our system to
              precisely filter and rank candidates, ensuring you focus on the
              applicants who best match your specific needs.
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
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddQualification();
                    }
                  }}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleAddQualification}
                  rightIcon={<Plus className="w-4 h-4" />}
                >
                  Add
                </Button>
              </TableSection>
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
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveQualification(index);
                          }
                        }}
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
                          onClick={() => handleEnhanceQualification(index)}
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
                <p className="text-sm text-gray-400 italic w-full text-center py-4">
                  No items yet
                </p>
              )}
              <TableSection>
                <Button
                  variant="primary"
                  type="button"
                  onClick={handleSyncCriteriaAI}
                  disabled={
                    isSyncingCriteria || formData.qualifications.length === 0
                  }
                  className="w-full mt-2"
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
              </TableSection>
            </TableBody>
          </TableContainer>
        </div>
        <div className="w-full xl:w-1/2 flex flex-col gap-[1rem]">
          <div className="flex flex-col gap-[0.5rem]">
            <h3 className="text-[1.125rem] font-semibold">
              AI Screening Criteria
            </h3>
            <p className="text-[0.875rem] text-gray-600">
              Help your AI assistant find the right fit! Define the
              &apos;must-have&apos; qualifications here. The AI will prioritize
              candidates who check every one of these boxes, ensuring you only
              spend time on applicants who meet your baseline requirements.
            </p>
          </div>
          <TableContainer>
            <TableHeader className="flex flex-col gap-[0.125rem]">
              <h4 className="text-sm font-medium text-gray-700">
                Mandatory Criteria <span className="text-red-500">*</span>
              </h4>
            </TableHeader>
            <TableBody>
              <div className="flex flex-col gap-[1rem]">
                {/* Add Input */}
                <div className="flex gap-[0.5rem]">
                  <Input
                    type="text"
                    placeholder="Ex: [Education] B.S. Medical Technology, [License] Registered Medical Technologist (RMT)..."
                    value={mandatoryCriteriaInput}
                    onChange={(e) => setMandatoryCriteriaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddMandatoryCriteria();
                      }
                    }}
                    className="flex-1 text-sm"
                  />
                  <Button
                    type="button"
                    variant="outlined"
                    onClick={handleAddMandatoryCriteria}
                    rightIcon={<Plus className="w-4 h-4" />}
                  >
                    Add
                  </Button>
                </div>

                {/* Tags Display */}
                <div className="flex flex-wrap gap-[0.5rem]">
                  {formData.mandatoryCriteria.map((criteria, index) =>
                    editingCriteriaIndex === index ? (
                      <div
                        key={index}
                        className="inline-flex items-center gap-[0.5rem]"
                      >
                        <Input
                          type="text"
                          value={editingCriteriaValue}
                          onChange={(e) =>
                            setEditingCriteriaValue(e.target.value)
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSaveCriteria();
                            }
                          }}
                          onBlur={handleSaveCriteria}
                          className="flex-1 text-sm"
                          autoFocus
                        />
                      </div>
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
                  <p className="text-sm text-gray-400 italic w-full text-center py-4">
                    No items yet
                  </p>
                )}
              </div>
            </TableBody>
          </TableContainer>
          <TableContainer>
            <TableHeader className="flex flex-col gap-[0.125rem]">
              <h4 className="text-sm font-medium text-gray-700">
                Soft Skill Tags (For more AI Analysis){" "}
                <span className="text-red-500">*</span>
              </h4>
            </TableHeader>
            <TableBody>
              <div className="flex flex-col gap-[1rem]">
                {/* Add Input */}
                <div className="flex gap-[0.5rem]">
                  <Input
                    type="text"
                    placeholder="Ex: [Skill] Computer Literate, [Trait] Attention to Detail..."
                    value={softSkillInput}
                    onChange={(e) => setSoftSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddSoftSkill();
                      }
                    }}
                    className="flex-1 text-sm"
                  />
                  <Button
                    type="button"
                    variant="outlined"
                    onClick={handleAddSoftSkill}
                    rightIcon={<Plus className="w-4 h-4" />}
                  >
                    Add
                  </Button>
                </div>

                {/* Tags Display */}
                <div className="flex flex-wrap gap-[0.5rem]">
                  {formData.softSkills.map((skill, index) =>
                    editingSkillIndex === index ? (
                      <div
                        key={index}
                        className="inline-flex items-center gap-[0.5rem]"
                      >
                        <Input
                          type="text"
                          value={editingSkillValue}
                          onChange={(e) => setEditingSkillValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleSaveSkill();
                            }
                          }}
                          onBlur={handleSaveSkill}
                          className="flex-1 text-sm"
                          autoFocus
                        />
                      </div>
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
                </div>
                {formData.softSkills.length === 0 && (
                  <p className="text-sm text-gray-400 italic w-full text-center py-4">
                    No items yet
                  </p>
                )}
              </div>
            </TableBody>
          </TableContainer>
        </div>
      </div>
      {/* Red Flag Traits Section */}
      <div className="flex flex-col w-full xl:w-1/2 gap-[0.5rem]">
        <h3 className="text-[1.125rem] font-semibold">Red Flag Traits</h3>
        <p className="text-[0.875rem] text-gray-600">
          Define negative indicators in clear, human-readable descriptions.
          These serve as prompt information for the AI to identify concerning
          patterns in candidate profiles.
        </p>

        {/* Red Flag Traits List */}
        {/* Red Flag Traits List */}
        <TableContainer>
          <TableHeader className="flex flex-col gap-[0.5rem]">
            <label className="text-sm font-medium text-gray-700">
              Red Flag Traits <span className="text-red-500">*</span>
            </label>
          </TableHeader>
          {/* Add Red Flag Input */}
          <TableBody className="flex flex-col gap-[0.5rem !p-0">
            <TableSection className="flex flex-row gap-[0.5rem]">
              <Input
                type="text"
                placeholder="Ex: Frequent job hopping with less than 1 year at each position, Employment gaps longer than 6 months..."
                value={redFlagInput}
                onChange={(e) => setRedFlagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddRedFlag();
                  }
                }}
                className="flex-1"
              />
              <Button
                type="button"
                variant="primary"
                onClick={handleAddRedFlag}
                rightIcon={<Plus className="w-4 h-4" />}
              >
                Add
              </Button>
            </TableSection>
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
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveRedFlag();
                        }
                      }}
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
                        onClick={() => handleEnhanceRedFlag(index)}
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
              <TableSection>
                <p className="text-sm text-gray-400 italic w-full text-center py-4">
                  No items yet
                </p>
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

      {/* Document Requirement Preferences */}
      <div className="flex flex-col gap-[2rem]">
        <div className="flex flex-col gap-[0.5rem]">
          <h3 className="text-[1.125rem] font-semibold">
            Checking & Screening Requirements
          </h3>
          <p className="text-[0.875rem] text-gray-600">
            Customize how the AI screens specific documents. Add &quot;Must
            Have&quot; items that the document needs to contain, &quot;Must
            Avoid&quot; items to flag negative traits, and upload reference
            files (like a sample form) for comparison.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6">
          {availableRequirements.map((req) => (
            <RequirementPreferenceItem
              key={req.id}
              req={req}
              state={getRequirementState(req.id)}
              onUpdate={(updates) => handleUpdateRequirement(req.id, updates)}
            />
          ))}
          {availableRequirements.length === 0 && (
            <p className="text-sm text-gray-500 italic">
              No global requirements defined. Go to Admin Settings to add
              requirements.
            </p>
          )}
        </div>
      </div>

      <Separator />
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
            <p className="text-[1rem] font-semibold">
              Set Status to &quot;Open&quot;
            </p>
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
            onClick={handleSaveAsDraft}
            disabled={!formData.title.trim() || loading}
          >
            Save as Draft
          </Button>
          <Button
            variant="accent"
            type="submit"
            disabled={!isFormValid || loading}
            rightIcon={<ArrowRight className="w-4 h-4" />}
          >
            Submit
          </Button>
        </div>
      </div>

      {/* AI Description Modal */}
      <AIDescriptionModal
        isOpen={showAIModal}
        onClose={handleCloseAIModal}
        onApply={handleApplyAIDescription}
        onRegenerate={
          aiModalMode === "generate" ? handleGenerateAI : handlePolishAI
        }
        onImprove={handleImproveAI}
        currentDescription={formData.description}
        mode={aiModalMode}
        isLoading={isGeneratingDescription || isPolishingDescription}
        generatedDescription={aiGeneratedDescription}
      />
    </form>
  );
}

type JobDetailsEditorProps = {
  slug: string;
};

// Extracted component to avoid hook limit inside loops
function RequirementPreferenceItem({
  req,
  state,
  onUpdate,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onUpdate: (updates: any) => void;
}) {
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
  
  // State for AI Analysis loading
  const [isAnalyzingPdf, setIsAnalyzingPdf] = useState(false);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);

  // Ref to track latest state for async callbacks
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

  const handleAddMustHave = () => {
    if (!mustHaveInput.trim()) return;
    onUpdate({ mustHave: [...state.mustHave, mustHaveInput.trim()] });
    setMustHaveInput("");
  };

  const handleEditMustHave = (index: number) => {
    setEditingMustHaveIndex(index);
    setEditingMustHaveValue(state.mustHave[index]);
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

  const handleRemoveMustHave = (index: number) => {
    onUpdate({
      mustHave: state.mustHave.filter((_, i) => i !== index),
    });
  };

  const handleAddMustAvoid = () => {
    if (!mustAvoidInput.trim()) return;
    onUpdate({ mustAvoid: [...state.mustAvoid, mustAvoidInput.trim()] });
    setMustAvoidInput("");
  };

  const handleEditMustAvoid = (index: number) => {
    setEditingMustAvoidIndex(index);
    setEditingMustAvoidValue(state.mustAvoid[index]);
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

  const handleRemoveMustAvoid = (index: number) => {
    onUpdate({
      mustAvoid: state.mustAvoid.filter((_, i) => i !== index),
    });
  };

  const handleFileUpload = async (files: File[], type: "pdf" | "image") => {
    if (!files.length) return;
    
    // Set analyzing state
    if (type === "pdf") setIsAnalyzingPdf(true);
    else setIsAnalyzingImage(true);

    try {
      const uploader = type === "pdf" ? startPdfUpload : startImageUpload;
      const uploaded = await uploader(files);
      if (uploaded && uploaded.length > 0) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const newFiles = await Promise.all(
          uploaded.map(async (f: any) => {
            // Calls Server Action for analysis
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
          referenceFiles: [...(latestState.current.referenceFiles || []), ...newFiles],
        });
      }
    } catch (e) {
      console.error("Upload failed", e);
      alert("Upload failed");
    } finally {
      // Clear analyzing state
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
          {/* Must Have */}
          <TableContainer className="bg-slate-50/50 h-fit w-full">
            <TableHeader className="flex flex-row gap-2 items-center bg-white rounded-t-[0.5rem]">
              <CheckCircle2 className="w-4 h-4 text-green-600" />
              <label className="text-sm font-medium text-gray-700 mt-1">
                Must Have (Positive Indicators)
              </label>
            </TableHeader>
            <TableBody className="flex flex-col !p-0">
              <TableSection className="flex flex-row gap-[0.5rem]">
                <Input
                  type="text"
                  className="flex-1"
                  placeholder="Add must have..."
                  value={mustHaveInput}
                  onChange={(e) => setMustHaveInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddMustHave();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleAddMustHave}
                  rightIcon={<Plus className="w-4 h-4" />}
                >
                  Add
                </Button>
              </TableSection>
              {state.mustHave.map((item, i) => (
                <TableSection className="flex flex-row gap-[0.5rem]" key={i}>
                  {editingMustHaveIndex === i ? (
                    <span className="flex flex-row gap-[0.5rem] flex-1">
                      <Input
                        type="text"
                        value={editingMustHaveValue}
                        onChange={(e) => setEditingMustHaveValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveMustHave();
                          }
                        }}
                        className="flex-1"
                        size="sm"
                        autoFocus
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => handleSaveMustHave()}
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
                          onClick={() => handleEditMustHave(i)}
                          rightIcon={<Pencil className="w-4 h-4 text-gray-600" />}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() => handleRemoveMustHave(i)}
                          rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
                        />
                      </div>
                    </>
                  )}
                </TableSection>
              ))}
              {state.mustHave.length === 0 && (
                <TableSection className="text-xs text-gray-400 italic px-2 !border-b-0">
                  No items yet
                </TableSection>
              )}
              {/* Must Avoid */}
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
                  className="flex-1"
                  placeholder="Add must avoid..."
                  value={mustAvoidInput}
                  onChange={(e) => setMustAvoidInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddMustAvoid();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="primary"
                  onClick={handleAddMustAvoid}
                  rightIcon={<Plus className="w-4 h-4" />}
                >
                  Add
                </Button>
              </TableSection>
              {state.mustAvoid.map((item, i) => (
                <TableSection className="flex flex-row gap-[0.5rem]" key={i}>
                  {editingMustAvoidIndex === i ? (
                    <span className="flex flex-row gap-[0.5rem] flex-1">
                      <Input
                        type="text"
                        value={editingMustAvoidValue}
                        onChange={(e) => setEditingMustAvoidValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveMustAvoid();
                          }
                        }}
                        className="flex-1"
                        size="sm"
                        autoFocus
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        iconOnly
                        onClick={() => handleSaveMustAvoid()}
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
                          onClick={() => handleEditMustAvoid(i)}
                          rightIcon={<Pencil className="w-4 h-4 text-gray-600" />}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          iconOnly
                          onClick={() => handleRemoveMustAvoid(i)}
                          rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
                        />
                      </div>
                    </>
                  )}
                </TableSection>
              ))}
              {state.mustAvoid.length === 0 && (
                <TableSection className="text-xs text-gray-400 italic px-2 !border-b-0">
                  No items yet
                </TableSection>
              )}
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
        {/* Reference PDFs */}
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
                  if (e.target.files) {
                    handleFileUpload(Array.from(e.target.files), "pdf");
                  }
                }}
              />

              <label
                onClick={() => !isPdfUploading && pdfInputRef.current?.click()}
                className={`flex flex-col items-center justify-center w-full p-6 border-2 border-dashed rounded-lg cursor-pointer transition-colors bg-white ${
                  isPdfUploading
                    ? "border-gray-300 bg-gray-50 cursor-not-allowed"
                    : "border-slate-200 hover:border-gray-500 hover:bg-gray-50"
                }`}
              >
                {isPdfUploading ? (
                  <>
                    <div className="w-8 h-8 border-3 border-gray-600 border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="text-sm font-medium text-gray-700">
                      Uploading PDF...
                    </p>
                  </>
                ) : (
                  <>
                    <Upload className="w-8 h-8 text-slate-400 mb-2" />
                    <p className="text-sm font-semibold text-slate-700">
                      Click to upload reference PDFs
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      PDF files (Max 4MB)
                    </p>
                  </>
                )}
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
            {(isPdfUploading || isAnalyzingPdf) && (
              <TableSection className="bg-slate-50 flex items-center justify-between text-sm animate-pulse">
                <div className="flex items-center gap-2 max-w-[60%]">
                  <div className="w-4 h-4 rounded bg-slate-200" />
                  <div className="h-4 w-32 bg-slate-200 rounded" />
                </div>
                <div className="flex items-center gap-2">
                   <div className="h-6 w-20 bg-slate-200 rounded" />
                   <div className="h-8 w-8 bg-slate-200 rounded" />
                </div>
              </TableSection>
            )}
            {pdfFiles.length === 0 && (
              <TableSection className="text-xs text-gray-400 italic !border-b-0">
                No reference PDFs uploaded
              </TableSection>
            )}
          </TableBody>
        </TableContainer>
        {/* Reference Images */}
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
                  if (e.target.files) {
                    handleFileUpload(Array.from(e.target.files), "image");
                  }
                }}
              />

              <label
                onClick={() =>
                  !isImageUploading && imageInputRef.current?.click()
                }
                className={`flex flex-col items-center justify-center w-full p-6 border-2 border-dashed rounded-lg cursor-pointer transition-colors bg-white ${
                  isImageUploading
                    ? "border-gray-300 bg-gray-50 cursor-not-allowed"
                    : "border-slate-200 hover:border-gray-500 hover:bg-gray-50"
                }`}
              >
                {isImageUploading ? (
                  <>
                    <div className="w-8 h-8 border-3 border-gray-600 border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="text-sm font-medium text-gray-700">
                      Uploading Images...
                    </p>
                  </>
                ) : (
                  <>
                    <Upload className="w-8 h-8 text-slate-400 mb-2" />
                    <p className="text-sm font-semibold text-slate-700">
                      Click to upload reference Images
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      PNG, JPG, JPEG (Max 4MB)
                    </p>
                  </>
                )}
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
            {(isImageUploading || isAnalyzingImage) && (
              <TableSection className="bg-slate-50 flex items-center justify-between text-sm animate-pulse">
                <div className="flex items-center gap-2 max-w-[60%]">
                  <div className="w-4 h-4 rounded bg-slate-200" />
                  <div className="h-4 w-32 bg-slate-200 rounded" />
                </div>
                <div className="flex items-center gap-2">
                   <div className="h-6 w-20 bg-slate-200 rounded" />
                   <div className="h-8 w-8 bg-slate-200 rounded" />
                </div>
              </TableSection>
            )}
            {imageFiles.length === 0 && (
              <TableSection className="text-xs text-gray-400 italic !border-b-0">
                No reference images uploaded
              </TableSection>
            )}
          </TableBody>
        </TableContainer>
      </div>
    </div>
  );
}

export function JobDetailsEditor({ slug }: JobDetailsEditorProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [job, setJob] = useState<any>(null);
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [qualifications, setQualifications] = useState<string[]>([]);
  const [mandatoryCriteria, setMandatoryCriteria] = useState<string[]>([]);
  const [softSkills, setSoftSkills] = useState<string[]>([]);
  const [redFlagTraits, setRedFlagTraits] = useState<string[]>([]);
  const [deadline, setDeadline] = useState<string>("");
  const [status, setStatus] = useState<"DRAFT" | "ACTIVE" | "CLOSED">("DRAFT");
  const [postingRequirements, setPostingRequirements] = useState<
    {
      requirementId: string;
      mustHave: string[];
      mustAvoid: string[];
      referenceFiles: {
        url: string;
        name: string;
        type: "image" | "pdf";
        analysis?: any;
      }[];
    }[]
  >([]);
  const [availableRequirements, setAvailableRequirements] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [hasChanges, setHasChanges] = useState(false);

  // Confirmation modal for closing job
  const [showCloseConfirmation, setShowCloseConfirmation] = useState(false);
  const [closeConfirmationSlug, setCloseConfirmationSlug] = useState("");
  const [pendingStatus, setPendingStatus] = useState<
    "DRAFT" | "ACTIVE" | "CLOSED" | null
  >(null);

  // Confirmation modal for deleting job
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmationSlug, setDeleteConfirmationSlug] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [isSyncingCriteria, setIsSyncingCriteria] = useState(false);
  const [isGeneratingRedFlags, setIsGeneratingRedFlags] = useState(false);

  const [enhancingQualificationIndex, setEnhancingQualificationIndex] =
    useState<number | null>(null);
  const [enhancingRedFlagIndex, setEnhancingRedFlagIndex] = useState<
    number | null
  >(null);

  const handleEnhanceQualification = async (index: number) => {
    setEnhancingQualificationIndex(index);
    try {
      const result = await enhanceItem(qualifications[index], "qualification");
      if (result.success && result.text) {
        const newQuals = [...qualifications];
        newQuals[index] = result.text!;
        setQualifications(newQuals);
        setHasChanges(true);
        setSuccessMessage("Enhanced successfully!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to enhance qualification");
        setTimeout(() => setError(""), 3000);
      }
    } catch {
      setError("Error enhancing qualification");
      setTimeout(() => setError(""), 3000);
    } finally {
      setEnhancingQualificationIndex(null);
    }
  };

  const handleEnhanceRedFlag = async (index: number) => {
    setEnhancingRedFlagIndex(index);
    try {
      const result = await enhanceItem(redFlagTraits[index], "redFlag");
      if (result.success && result.text) {
        const newFlags = [...redFlagTraits];
        newFlags[index] = result.text!;
        setRedFlagTraits(newFlags);
        setHasChanges(true);
        setSuccessMessage("Enhanced successfully!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to enhance red flag");
        setTimeout(() => setError(""), 3000);
      }
    } catch {
      setError("Error enhancing red flag");
      setTimeout(() => setError(""), 3000);
    } finally {
      setEnhancingRedFlagIndex(null);
    }
  };

  // Fetch job data
  useEffect(() => {
    const fetchJob = async () => {
      if (!slug) return;
      try {
        const result = await getJobBySlug(slug);
        if (result.success && result.job) {
          setJob(result.job);
          setTitle(result.job.title || "");
          setDescription(result.job.description || "");
          setQualifications(result.job.qualifications || []);
          setMandatoryCriteria(result.job.mandatoryCriteria || []);
          setSoftSkills(result.job.softSkills || []);
          setRedFlagTraits(result.job.redFlagTraits || []);
          setPostingRequirements(
            result.job.postingRequirements?.map((r) => ({
              ...r,
              mustHave: r.mustHave || [],
              mustAvoid: r.mustAvoid || [],
            })) || [],
          );
          // Filter out ARCHIVED status, default to DRAFT
          const jobStatus =
            result.job.status === "ARCHIVED"
              ? "DRAFT"
              : result.job.status || "DRAFT";
          setStatus(jobStatus as "DRAFT" | "ACTIVE" | "CLOSED");
          setDeadline(
            result.job.deadline
              ? new Date(result.job.deadline).toISOString().split("T")[0]
              : "",
          );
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
  }, [slug]);

  useEffect(() => {
    const fetchRequirements = async () => {
      const result = await getAllRequirements();
      if (result.success && result.requirements) {
        setAvailableRequirements(result.requirements);
      }
    };
    fetchRequirements();
  }, []);

  // Track changes
  useEffect(() => {
    if (!job) return;
    const originalDeadline = job.deadline
      ? new Date(job.deadline).toISOString().split("T")[0]
      : "";

    const changed =
      title !== (job.title || "") ||
      description !== (job.description || "") ||
      JSON.stringify(qualifications) !== JSON.stringify(job.qualifications) ||
      JSON.stringify(mandatoryCriteria) !==
        JSON.stringify(job.mandatoryCriteria) ||
      JSON.stringify(softSkills) !== JSON.stringify(job.softSkills) ||
      JSON.stringify(redFlagTraits) !==
        JSON.stringify(job.redFlagTraits || []) ||
      JSON.stringify(postingRequirements) !==
        JSON.stringify(job.postingRequirements || []) ||
      deadline !== originalDeadline ||
      status !== (job.status || "DRAFT");

    setHasChanges(changed);
  }, [
    title,
    description,
    qualifications,
    mandatoryCriteria,
    softSkills,
    redFlagTraits,
    deadline,
    status,
    job,
  ]);

  // Save all changes
  const handleSave = async () => {
    if (!job || !hasChanges) return;

    setIsSaving(true);
    setError("");
    setSuccessMessage("");

    try {
      const result = await updateJob(job.id, {
        title,
        description,
        qualifications,
        mandatoryCriteria,
        softSkills,
        redFlagTraits,
        postingRequirements,
        deadline: deadline ? new Date(deadline) : null,
        status,
      });

      if (result.success) {
        setSuccessMessage("Changes saved successfully!");
        // Update job state with current form values since updateJob only returns the base record
        setJob({
          ...result.job,
          qualifications,
          mandatoryCriteria,
          softSkills,
          redFlagTraits,
        });
        setTimeout(() => setSuccessMessage(""), 3000);
      } else {
        setError(result.message || "Failed to save changes");
      }
    } catch {
      setError("An error occurred while saving");
    } finally {
      setIsSaving(false);
    }
  };

  // Cancel changes with confirmation
  const handleCancel = () => {
    if (!hasChanges) return;

    const confirmed = window.confirm(
      "Are you sure you want to cancel? All unsaved changes will be lost.",
    );

    if (confirmed && job) {
      // Revert to original values
      setTitle(job.title || "");
      setDescription(job.description || "");
      setQualifications(job.qualifications || []);
      setMandatoryCriteria(job.mandatoryCriteria || []);
      setSoftSkills(job.softSkills || []);
      setStatus(job.status || "DRAFT");
      setDeadline(
        job.deadline ? new Date(job.deadline).toISOString().split("T")[0] : "",
      );
      setError("");
      setSuccessMessage("");
    }
  };

  const handleSyncCriteriaAI = async () => {
    if (qualifications.length === 0) return;

    setIsSyncingCriteria(true);
    setError("");

    try {
      const result = await generateCriteriaFromQualifications(
        qualifications,
        title,
      );

      if (result.success && result.mandatoryCriteria && result.softSkills) {
        setMandatoryCriteria((prev) =>
          Array.from(new Set([...prev, ...result.mandatoryCriteria!])).slice(
            0,
            10,
          ),
        );
        setSoftSkills((prev) =>
          Array.from(new Set([...prev, ...result.softSkills!])).slice(0, 10),
        );
        setSuccessMessage("Criteria synced with AI!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to generate criteria");
        setTimeout(() => setError(""), 3000);
      }
    } catch {
      setError("Error syncing criteria");
      setTimeout(() => setError(""), 3000);
    } finally {
      setIsSyncingCriteria(false);
    }
  };

  const handleGenerateRedFlagsAI = async () => {
    if (qualifications.length === 0) return;

    setIsGeneratingRedFlags(true);
    setError("");

    try {
      const result = await generateRedFlags(
        qualifications,
        redFlagTraits,
        title,
      );

      if (result.success && result.redFlags) {
        setRedFlagTraits((prev) =>
          Array.from(new Set([...prev, ...result.redFlags!])),
        );
        setSuccessMessage("Red flags generated!");
        setTimeout(() => setSuccessMessage(""), 2000);
      } else {
        setError(result.message || "Failed to generate red flags");
        setTimeout(() => setError(""), 3000);
      }
    } catch {
      setError("Error generating red flags");
      setTimeout(() => setError(""), 3000);
    } finally {
      setIsGeneratingRedFlags(false);
    }
  };

  // Handle status change with confirmation for CLOSED and DRAFT
  const handleStatusChange = (newStatus: "DRAFT" | "ACTIVE" | "CLOSED") => {
    // Show confirmation for DRAFT or CLOSED (but not when already in that status)
    if (
      (newStatus === "CLOSED" && status !== "CLOSED") ||
      (newStatus === "DRAFT" && status !== "DRAFT")
    ) {
      setPendingStatus(newStatus);
      setShowCloseConfirmation(true);
      setCloseConfirmationSlug("");
    } else {
      // Direct change for OPEN or same status
      setStatus(newStatus);
    }
  };

  // Confirm status change
  const handleConfirmClose = () => {
    if (!job || !pendingStatus) return;

    if (closeConfirmationSlug === job.slug) {
      setStatus(pendingStatus);
      setShowCloseConfirmation(false);
      setCloseConfirmationSlug("");
      setPendingStatus(null);
    } else {
      setError("Incorrect job slug. Please try again.");
      setTimeout(() => setError(""), 3000);
    }
  };

  // Cancel status change
  const handleCancelClose = () => {
    setShowCloseConfirmation(false);
    setCloseConfirmationSlug("");
    setPendingStatus(null);
  };

  // Handle delete job
  const handleDeleteJob = () => {
    setShowDeleteConfirmation(true);
    setDeleteConfirmationSlug("");
  };

  // Confirm delete job
  const handleConfirmDelete = async () => {
    if (!job) return;

    if (deleteConfirmationSlug === job.slug) {
      setIsDeleting(true);
      try {
        const result = await deleteJob(job.id);
        if (result.success) {
          // Redirect to recruitment page after successful deletion
          window.location.href = "/recruitment";
        } else {
          setError(result.message || "Failed to delete job");
          setIsDeleting(false);
          setShowDeleteConfirmation(false);
          setDeleteConfirmationSlug("");
        }
      } catch {
        setError("Failed to delete job");
        setIsDeleting(false);
        setShowDeleteConfirmation(false);
        setDeleteConfirmationSlug("");
      }
    } else {
      setError("Incorrect job slug. Please try again.");
      setTimeout(() => setError(""), 3000);
    }
  };

  // Cancel delete job
  const handleCancelDelete = () => {
    setShowDeleteConfirmation(false);
    setDeleteConfirmationSlug("");
  };

  // Add/Remove/Edit handlers for qualifications
  const [addingQual, setAddingQual] = useState(false);
  const [qualInput, setQualInput] = useState("");
  const [editingQualIndex, setEditingQualIndex] = useState<number | null>(null);
  const [editingQualValue, setEditingQualValue] = useState("");

  const handleAddQualification = () => {
    if (qualInput.trim()) {
      setQualifications([...qualifications, qualInput.trim()]);
      setQualInput("");
      setAddingQual(false);
    }
  };

  const handleEditQualification = (index: number) => {
    setEditingQualIndex(index);
    setEditingQualValue(qualifications[index]);
  };

  const handleSaveQualification = () => {
    if (editingQualValue.trim() && editingQualIndex !== null) {
      const newQuals = [...qualifications];
      newQuals[editingQualIndex] = editingQualValue.trim();
      setQualifications(newQuals);
      setEditingQualIndex(null);
      setEditingQualValue("");
    }
  };

  const handleRemoveQualification = (index: number) => {
    setQualifications(qualifications.filter((_, i) => i !== index));
  };

  // Add/Remove/Edit handlers for mandatory criteria
  const [addingCriteria, setAddingCriteria] = useState(false);
  const [criteriaInput, setCriteriaInput] = useState("");
  const [editingCriteriaIndex, setEditingCriteriaIndex] = useState<
    number | null
  >(null);
  const [editingCriteriaValue, setEditingCriteriaValue] = useState("");

  const handleAddCriteria = () => {
    if (criteriaInput.trim()) {
      setMandatoryCriteria([...mandatoryCriteria, criteriaInput.trim()]);
      setCriteriaInput("");
      setAddingCriteria(false);
    }
  };

  const handleEditCriteria = (index: number) => {
    setEditingCriteriaIndex(index);
    setEditingCriteriaValue(mandatoryCriteria[index]);
  };

  const handleSaveCriteria = () => {
    if (editingCriteriaValue.trim() && editingCriteriaIndex !== null) {
      const newCriteria = [...mandatoryCriteria];
      newCriteria[editingCriteriaIndex] = editingCriteriaValue.trim();
      setMandatoryCriteria(newCriteria);
      setEditingCriteriaIndex(null);
      setEditingCriteriaValue("");
    }
  };

  const handleRemoveCriteria = (index: number) => {
    setMandatoryCriteria(mandatoryCriteria.filter((_, i) => i !== index));
  };

  // Add/Remove/Edit handlers for soft skills
  const [addingSkill, setAddingSkill] = useState(false);
  const [skillInput, setSkillInput] = useState("");
  const [editingSkillIndex, setEditingSkillIndex] = useState<number | null>(
    null,
  );
  const [editingSkillValue, setEditingSkillValue] = useState("");

  const handleAddSkill = () => {
    if (skillInput.trim()) {
      setSoftSkills([...softSkills, skillInput.trim()]);
      setSkillInput("");
      setAddingSkill(false);
    }
  };

  const handleEditSkill = (index: number) => {
    setEditingSkillIndex(index);
    setEditingSkillValue(softSkills[index]);
  };

  const handleSaveSkill = () => {
    if (editingSkillValue.trim() && editingSkillIndex !== null) {
      const newSkills = [...softSkills];
      newSkills[editingSkillIndex] = editingSkillValue.trim();
      setSoftSkills(newSkills);
      setEditingSkillIndex(null);
      setEditingSkillValue("");
    }
  };

  const handleRemoveSkill = (index: number) => {
    setSoftSkills(softSkills.filter((_, i) => i !== index));
  };

  // Add/Remove/Edit handlers for Red Flags
  const [addingRedFlag, setAddingRedFlag] = useState(false);
  const [redFlagInput, setRedFlagInput] = useState("");
  const [editingRedFlagIndex, setEditingRedFlagIndex] = useState<number | null>(
    null,
  );
  const [editingRedFlagValue, setEditingRedFlagValue] = useState("");

  const handleAddRedFlag = () => {
    if (redFlagInput.trim()) {
      setRedFlagTraits([...redFlagTraits, redFlagInput.trim()]);
      setRedFlagInput("");
      setAddingRedFlag(false);
    }
  };

  const handleEditRedFlag = (index: number) => {
    setEditingRedFlagIndex(index);
    setEditingRedFlagValue(redFlagTraits[index]);
  };

  const handleSaveRedFlag = () => {
    if (editingRedFlagValue.trim() && editingRedFlagIndex !== null) {
      const newFlags = [...redFlagTraits];
      newFlags[editingRedFlagIndex] = editingRedFlagValue.trim();
      setRedFlagTraits(newFlags);
      setEditingRedFlagIndex(null);
      setEditingRedFlagValue("");
    }
  };

  const handleRemoveRedFlag = (index: number) => {
    setRedFlagTraits(redFlagTraits.filter((_, i) => i !== index));
  };

  const getRequirementState = (reqId: string) => {
    return (
      postingRequirements.find((p) => p.requirementId === reqId) || {
        requirementId: reqId,
        mustHave: [],
        mustAvoid: [],
        referenceFiles: [],
      }
    );
  };

  const handleUpdateRequirement = (
    reqId: string,
    updates: Partial<{
      mustHave: string[];
      mustAvoid: string[];
      referenceFiles: {
        url: string;
        name: string;
        type: "image" | "pdf";
        analysis?: any;
      }[];
    }>,
  ) => {
    setPostingRequirements((prev) => {
      const existingIndex = prev.findIndex((p) => p.requirementId === reqId);
      const newReqs = [...prev];
      const existing = newReqs[existingIndex] || {
        requirementId: reqId,
        mustHave: [],
        mustAvoid: [],
        referenceFiles: [],
      };
      const updated = { ...existing, ...updates };

      if (existingIndex >= 0) {
        newReqs[existingIndex] = updated;
      } else {
        newReqs.push(updated);
      }
      return newReqs;
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Loader2 className="w-8 h-8 animate-spin text-gray-400" />
      </div>
    );
  }

  if (!job) return null;

  return (
    <div className="flex flex-col gap-6 w-full">
      {/* Success/Error Messages */}
      {successMessage && (
        <div className="px-4 py-3 rounded-lg bg-green-50 border border-green-200">
          <p className="text-sm text-green-800 font-medium">
            ✓ {successMessage}
          </p>
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200">
          <p className="text-sm text-red-800 font-medium">✗ {error}</p>
        </div>
      )}
      <div className="flex flex-col xl:flex-row gap-[1rem] xl:gap-[1.5rem]">
        {/* Qualifications Section */}
        <div className="w-full xl:w-1/2 flex flex-col gap-[1rem]">
          <h3 className="text-[1.125rem] font-semibold">Qualifications</h3>
          <Button
            type="button"
            className="w-full"
            onClick={handleSyncCriteriaAI}
            disabled={isSyncingCriteria || qualifications.length === 0}
            rightIcon={
              isSyncingCriteria ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )
            }
          >
            {isSyncingCriteria ? "Syncing..." : "Sync With AI"}
          </Button>
          <TableContainer>
            <TableHeader className="flex flex-row justify-between items-center">
              <h2 className="text-[1rem] font-semibold">Qualifications</h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                iconOnly
                onClick={() => setAddingQual(true)}
                rightIcon={<Plus className="w-4 h-4" />}
              />
            </TableHeader>
            {qualifications.map((qual, index) => (
              <TableBody key={index} className="border-b border-slate-200">
                {editingQualIndex === index ? (
                  <div className="flex flex-row justify-between gap-[0.5rem] items-center">
                    <Input
                      type="text"
                      value={editingQualValue}
                      onChange={(e) => setEditingQualValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveQualification();
                        } else if (e.key === "Escape") {
                          setEditingQualIndex(null);
                          setEditingQualValue("");
                        }
                      }}
                      autoFocus
                      size="sm"
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      iconOnly
                      onClick={handleSaveQualification}
                      rightIcon={<Check className="w-4 h-4" />}
                    />
                    <Button
                      type="button"
                      variant="outlined"
                      size="sm"
                      iconOnly
                      onClick={() => {
                        setEditingQualIndex(null);
                        setEditingQualValue("");
                      }}
                      rightIcon={<X className="w-4 h-4" />}
                    />
                  </div>
                ) : (
                  <div className="flex flex-row gap-[0.5rem]">
                    <span className="flex-1 text-sm">{qual}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      iconOnly
                      title="Enhance with AI"
                      onClick={() => handleEnhanceQualification(index)}
                      disabled={enhancingQualificationIndex === index}
                      rightIcon={
                        enhancingQualificationIndex === index ? (
                          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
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
                      title="Edit"
                      onClick={() => handleEditQualification(index)}
                      rightIcon={<Pencil className="w-4 h-4" />}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      iconOnly
                      title="Delete"
                      onClick={() => handleRemoveQualification(index)}
                      rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
                    />
                  </div>
                )}
              </TableBody>
            ))}
            {addingQual && (
              <TableBody className="flex flex-col gap-[0.5rem] border-t border-slate-200">
                <Input
                  type="text"
                  placeholder="Enter qualification..."
                  value={qualInput}
                  onChange={(e) => setQualInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddQualification();
                    }
                  }}
                  size="sm"
                  className="flex-1"
                />
                <div className="flex flex-row justify-end gap-[0.5rem]">
                  <Button
                    type="button"
                    variant="outlined"
                    size="sm"
                    onClick={() => {
                      setAddingQual(false);
                      setQualInput("");
                    }}
                    rightIcon={<X className="w-4 h-4" />}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleAddQualification}
                    rightIcon={<PlusIcon className="w-4 h-4" />}
                  >
                    Add
                  </Button>
                </div>
              </TableBody>
            )}
            {qualifications.length === 0 && !addingQual && (
              <p className="text-sm text-gray-400 italic text-center py-4">
                No items yet
              </p>
            )}
          </TableContainer>
        </div>
        <div className="w-full xl:w-1/2 flex flex-col gap-[1rem]">
          <h3 className="text-[1.125rem] font-semibold">
            AI Screening Criteria
          </h3>
          {/* Mandatory Criteria Section */}
          <TableContainer>
            <TableHeader className="flex flex-row justify-between items-center">
              <h2 className="text-[1.125rem] font-semibold">
                Mandatory Criteria
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                iconOnly
                onClick={() => setAddingCriteria(true)}
                rightIcon={<Plus className="w-4 h-4" />}
              />
            </TableHeader>
            <TableBody className="flex flex-wrap gap-[0.5rem]">
              {mandatoryCriteria.map((criteria, index) =>
                editingCriteriaIndex === index ? (
                  <div
                    key={index}
                    className="inline-flex items-center gap-[0.5rem]"
                  >
                    <Input
                      type="text"
                      value={editingCriteriaValue}
                      onChange={(e) => setEditingCriteriaValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveCriteria();
                        } else if (e.key === "Escape") {
                          setEditingCriteriaIndex(null);
                          setEditingCriteriaValue("");
                        }
                      }}
                      autoFocus
                      size="sm"
                      className="rounded-full text-sm"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      iconOnly
                      onClick={handleSaveCriteria}
                      rightIcon={<Check className="w-4 h-4" />}
                    />
                    <Button
                      type="button"
                      variant="outlined"
                      size="sm"
                      iconOnly
                      onClick={() => {
                        setEditingCriteriaIndex(null);
                        setEditingCriteriaValue("");
                      }}
                      rightIcon={<X className="w-4 h-4" />}
                    />
                  </div>
                ) : (
                  <Tag
                    key={index}
                    onClick={() => handleEditCriteria(index)}
                    onRemove={() => handleRemoveCriteria(index)}
                  >
                    {criteria}
                  </Tag>
                ),
              )}
              {mandatoryCriteria.length === 0 && !addingCriteria && (
                <p className="text-sm text-gray-400 italic w-full text-center py-4">
                  No items yet
                </p>
              )}
            </TableBody>
            {addingCriteria && (
              <TableBody className="flex flex-col gap-[0.5rem] border-t border-slate-200">
                <Input
                  type="text"
                  placeholder="Enter criteria..."
                  value={criteriaInput}
                  onChange={(e) => setCriteriaInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCriteria();
                    }
                  }}
                  size="sm"
                  className="flex-1"
                />
                <div className="flex flex-row justify-end gap-[0.5rem]">
                  <Button
                    type="button"
                    variant="outlined"
                    size="sm"
                    onClick={() => {
                      setAddingCriteria(false);
                      setCriteriaInput("");
                    }}
                    rightIcon={<X className="w-4 h-4" />}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleAddCriteria}
                    rightIcon={<PlusIcon className="w-4 h-4" />}
                  >
                    Add
                  </Button>
                </div>
              </TableBody>
            )}
          </TableContainer>
          {/* Soft Skills Section */}
          <TableContainer>
            <TableHeader className="flex flex-row justify-between items-center">
              <h2 className="text-[1.125rem] font-semibold">Soft Skills</h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                iconOnly
                onClick={() => setAddingSkill(true)}
                rightIcon={<Plus className="w-4 h-4" />}
              />
            </TableHeader>
            <TableBody className="flex flex-wrap gap-2">
              {softSkills.map((skill, index) =>
                editingSkillIndex === index ? (
                  <div
                    key={index}
                    className="inline-flex items-center gap-[0.5rem]"
                  >
                    <Input
                      type="text"
                      value={editingSkillValue}
                      onChange={(e) => setEditingSkillValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveSkill();
                        } else if (e.key === "Escape") {
                          setEditingSkillIndex(null);
                          setEditingSkillValue("");
                        }
                      }}
                      autoFocus
                      size="sm"
                      className="rounded-full text-sm"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      iconOnly
                      onClick={handleSaveSkill}
                      rightIcon={<Check className="w-4 h-4" />}
                    />
                    <Button
                      type="button"
                      variant="outlined"
                      size="sm"
                      iconOnly
                      onClick={() => {
                        setEditingSkillIndex(null);
                        setEditingSkillValue("");
                      }}
                      rightIcon={<X className="w-4 h-4" />}
                    />
                  </div>
                ) : (
                  <Tag
                    key={index}
                    onClick={() => handleEditSkill(index)}
                    onRemove={() => handleRemoveSkill(index)}
                  >
                    {skill}
                  </Tag>
                ),
              )}
              {softSkills.length === 0 && !addingSkill && (
                <p className="text-sm text-gray-400 italic w-full text-center py-4">
                  No items yet
                </p>
              )}
            </TableBody>
            {addingSkill && (
              <TableBody className="flex flex-col gap-[0.5rem] border-t border-slate-200">
                <Input
                  type="text"
                  placeholder="Enter soft skill..."
                  value={skillInput}
                  onChange={(e) => setSkillInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddSkill();
                    }
                  }}
                  size="sm"
                  className="flex-1"
                />
                <div className="flex flex-row justify-end gap-[0.5rem]">
                  <Button
                    type="button"
                    variant="outlined"
                    size="sm"
                    onClick={() => {
                      setAddingSkill(false);
                      setSkillInput("");
                    }}
                    rightIcon={<X className="w-4 h-4" />}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleAddSkill}
                    rightIcon={<Check className="w-4 h-4" />}
                  >
                    Add
                  </Button>
                </div>
              </TableBody>
            )}
          </TableContainer>

          {/* Red Flag Traits Section */}
          <TableContainer>
            <TableHeader className="flex flex-row justify-between items-center bg-red-50/50">
              <h2 className="text-[1rem] font-semibold text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4" /> Red Flag Traits
              </h2>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                iconOnly
                onClick={() => setAddingRedFlag(true)}
                rightIcon={<Plus className="w-4 h-4 text-red-600" />}
              />
            </TableHeader>
            <TableBody className="flex flex-col gap-2">
              {redFlagTraits.map((flag, index) =>
                editingRedFlagIndex === index ? (
                  <div
                    key={index}
                    className="flex flex-row justify-between gap-[0.5rem] items-center"
                  >
                    <Input
                      type="text"
                      value={editingRedFlagValue}
                      onChange={(e) => setEditingRedFlagValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSaveRedFlag();
                        } else if (e.key === "Escape") {
                          setEditingRedFlagIndex(null);
                          setEditingRedFlagValue("");
                        }
                      }}
                      autoFocus
                      size="sm"
                      className="flex-1"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      iconOnly
                      onClick={handleSaveRedFlag}
                      rightIcon={<Check className="w-4 h-4" />}
                    />
                    <Button
                      type="button"
                      variant="outlined"
                      size="sm"
                      iconOnly
                      onClick={() => {
                        setEditingRedFlagIndex(null);
                        setEditingRedFlagValue("");
                      }}
                      rightIcon={<X className="w-4 h-4" />}
                    />
                  </div>
                ) : (
                  <div key={index} className="flex flex-row gap-[0.5rem]">
                    <span className="flex-1 text-sm">{flag}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      iconOnly
                      title="Enhance with AI"
                      onClick={() => handleEnhanceRedFlag(index)}
                      disabled={enhancingRedFlagIndex === index}
                      rightIcon={
                        enhancingRedFlagIndex === index ? (
                          <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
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
                      title="Edit"
                      onClick={() => handleEditRedFlag(index)}
                      rightIcon={<Pencil className="w-4 h-4" />}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      iconOnly
                      title="Delete"
                      onClick={() => handleRemoveRedFlag(index)}
                      rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
                    />
                  </div>
                ),
              )}
              {addingRedFlag && (
                <div className="flex flex-col gap-[0.5rem] pt-2 border-t border-slate-200">
                  <Input
                    type="text"
                    placeholder="Enter red flag..."
                    value={redFlagInput}
                    onChange={(e) => setRedFlagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddRedFlag();
                      }
                    }}
                    size="sm"
                    className="flex-1"
                  />
                  <div className="flex flex-row justify-end gap-[0.5rem]">
                    <Button
                      type="button"
                      variant="outlined"
                      size="sm"
                      onClick={() => {
                        setAddingRedFlag(false);
                        setRedFlagInput("");
                      }}
                      rightIcon={<X className="w-4 h-4" />}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={handleAddRedFlag}
                      rightIcon={<PlusIcon className="w-4 h-4" />}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              )}
              {redFlagTraits.length === 0 && !addingRedFlag && (
                <p className="text-sm text-gray-400 italic w-full text-center py-4">
                  No items yet
                </p>
              )}
            </TableBody>
            <div className="p-2 border-t border-slate-200">
              <Button
                type="button"
                variant="primary"
                className="w-full"
                onClick={handleGenerateRedFlagsAI}
                disabled={isGeneratingRedFlags || qualifications.length === 0}
                rightIcon={
                  isGeneratingRedFlags ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Wand2 className="w-4 h-4" />
                  )
                }
              >
                {isGeneratingRedFlags ? "Generating..." : "Generate with AI"}
              </Button>
            </div>
          </TableContainer>
        </div>
      </div>
      {/* Document Requirement Preferences */}
      <div className="flex flex-col gap-[1rem] py-6 border-t border-slate-200">
        <div className="flex flex-col gap-[0.5rem]">
          <h3 className="text-[1.125rem] font-semibold">
            Checking & Screening Requirements
          </h3>
          <p className="text-[0.875rem] text-gray-600">
            Customize how the AI screens specific documents.
          </p>
        </div>

        <div className="flex flex-col gap-[3rem]">
          {availableRequirements.map((req) => (
            <RequirementPreferenceItem
              key={req.id}
              req={req}
              state={getRequirementState(req.id)}
              onUpdate={(updates) => handleUpdateRequirement(req.id, updates)}
            />
          ))}
          {availableRequirements.length === 0 && (
            <p className="text-sm text-gray-500 italic">
              No global requirements defined.
            </p>
          )}
        </div>
      </div>
      {/* Job Details Section */}
      <div className="flex flex-col gap-[1rem]">
        <h2 className="text-[1.125rem] font-semibold">Job Details</h2>

        <div className="flex flex-row gap-[0.5rem]">
          {/* Job Title */}
          <Input
            label="Job Title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Enter job title..."
            className="w-full"
          />
          {/* Application Deadline */}
          <Input
            type="date"
            label="Application Deadline"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            className="w-full"
          />
        </div>

        {/* Job Description */}
        <Input
          label="Description"
          variant="textarea"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Enter job description..."
          rows={6}
        />
      </div>
      <Separator />
      {/* Save/Cancel Buttons */}
      <div className="flex justify-between items-center">
        {/* Left side: Delete button */}
        <Button
          type="button"
          variant="destructive"
          onClick={handleDeleteJob}
          disabled={isSaving || isDeleting}
          rightIcon={<Trash2 className="w-4 h-4" />}
        >
          Delete Job
        </Button>

        {/* Right side: Status and action buttons */}
        <div className="flex items-center gap-4">
          {/* Status Switcher */}
          <div className="flex items-center gap-3">
            <label className="text-sm font-medium text-gray-700">Status:</label>
            <StatusDropdown
              value={status}
              onChange={handleStatusChange}
              disabled={isSaving}
            />
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outlined"
              onClick={handleCancel}
              disabled={!hasChanges || isSaving}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="accent"
              onClick={handleSave}
              disabled={!hasChanges || isSaving}
              isLoading={isSaving}
              rightIcon={!isSaving && <Check className="w-5 h-5" />}
            >
              {isSaving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </div>
      </div>
      {/* Status Change Confirmation Modal */}
      <ConfirmationModal
        isOpen={showCloseConfirmation}
        onClose={handleCancelClose}
        onConfirm={handleConfirmClose}
        title={
          pendingStatus === "DRAFT" ? "Set to Draft?" : "Close Job Posting?"
        }
        description={
          pendingStatus === "DRAFT"
            ? "This will remove the job from the public hiring page and stop accepting new applications. The job will be saved as a draft."
            : "This will remove the job from the public hiring page and stop accepting new applications. This action can be reversed by changing the status back to Open."
        }
        confirmText={pendingStatus === "DRAFT" ? "Set to Draft" : "Close Job"}
        variant="warning"
        requireSlugConfirmation
        slug={job?.slug}
        slugValue={closeConfirmationSlug}
        onSlugChange={setCloseConfirmationSlug}
      />
      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteConfirmation}
        onClose={handleCancelDelete}
        onConfirm={handleConfirmDelete}
        title="Delete Job Permanently?"
        description="This action cannot be undone. This will permanently delete the job posting, all associated applications, and remove it from all systems."
        confirmText="Delete Permanently"
        variant="destructive"
        requireSlugConfirmation
        slug={job?.slug}
        slugValue={deleteConfirmationSlug}
        onSlugChange={setDeleteConfirmationSlug}
        isLoading={isDeleting}
      />
    </div>
  );
}
