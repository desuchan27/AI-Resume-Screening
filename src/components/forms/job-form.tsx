"use client";

import { createJob, getJobBySlug, updateJob, deleteJob } from "@/server/job";
import { analyzeReferenceFile } from "@/server/ai";
import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "./input";
import { Button } from "../buttons/button";
import {
  ArrowRight,
  Check,
  FileIcon,
  FileText,
  Image as ImageIcon,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { ConfirmationModal } from "@/components/ui/confirmation-modal";
import { FileAnalysisModal } from "@/components/ui/file-analysis-modal";
import { StatusDropdown } from "@/components/ui/status-dropdown";
import Separator from "../layout/separator";
import { Switch } from "../buttons/switch";
import { useUploadThing } from "@/lib/uploadthing";
import Link from "next/link";

type JobFormProps = {
  type: "add" | "edit";
  slug?: string;
};

type ReferenceFile = {
  url: string;
  name: string;
  type: "image" | "pdf";
  analysis?: any;
};

type RequirementInput = {
  localId: string;
  name: string;
  description: string;
  isMandatory: boolean;
  acceptsMultiple: boolean;
  fileType: "image" | "pdf";
  referenceFiles: ReferenceFile[];
};

type QualificationInput = {
  localId: string;
  name: string;
  description: string;
  weight: number;
};

const createEmptyQualification = (): QualificationInput => ({
  localId: crypto.randomUUID(),
  name: "",
  description: "",
  weight: 0,
});

const createEmptyRequirement = (): RequirementInput => ({
  localId: crypto.randomUUID(),
  name: "",
  description: "",
  isMandatory: true,
  acceptsMultiple: false,
  fileType: "pdf",
  referenceFiles: [],
});

export function JobForm({ type, slug }: JobFormProps) {
  const isEditMode = type === "edit";

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    qualifications: [] as QualificationInput[],
    postingRequirements: [] as RequirementInput[],
    status: "DRAFT" as "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED",
    deadline: "",
  });

  const [originalData, setOriginalData] = useState<typeof formData | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [loading, setLoading] = useState(isEditMode);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const [showCloseConfirmation, setShowCloseConfirmation] = useState(false);
  const [closeConfirmationSlug, setCloseConfirmationSlug] = useState("");
  const [pendingStatus, setPendingStatus] = useState<
    "DRAFT" | "ACTIVE" | "CLOSED" | null
  >(null);
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false);
  const [deleteConfirmationSlug, setDeleteConfirmationSlug] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);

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
            qualifications:
              result.job.qualifications?.map((q: any) => ({
                localId: q.id || crypto.randomUUID(),
                name: q.name || "",
                description: q.description || "",
                weight: Number(q.weight || 0),
              })) || [],
            postingRequirements:
              result.job.postingRequirements?.map((r: any) => ({
                localId: r.id || crypto.randomUUID(),
                name: r.name || "",
                description: r.description || "",
                isMandatory: r.isMandatory ?? true,
                acceptsMultiple: r.acceptsMultiple ?? false,
                fileType: (r.fileType || "pdf") as "image" | "pdf",
                referenceFiles: r.referenceFiles || [],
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
  }, [isEditMode, slug]);

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const updateRequirement = (
    localId: string,
    updates: Partial<RequirementInput>,
  ) => {
    setFormData((prev) => ({
      ...prev,
      postingRequirements: prev.postingRequirements.map((req) =>
        req.localId === localId ? { ...req, ...updates } : req,
      ),
    }));
  };

  const removeRequirement = (localId: string) => {
    setFormData((prev) => ({
      ...prev,
      postingRequirements: prev.postingRequirements.filter(
        (req) => req.localId !== localId,
      ),
    }));
  };

  const addRequirement = () => {
    setFormData((prev) => ({
      ...prev,
      postingRequirements: [...prev.postingRequirements, createEmptyRequirement()],
    }));
  };

  const updateQualification = (
    localId: string,
    updates: Partial<QualificationInput>,
  ) => {
    setFormData((prev) => ({
      ...prev,
      qualifications: prev.qualifications.map((q) =>
        q.localId === localId ? { ...q, ...updates } : q,
      ),
    }));
  };

  const removeQualification = (localId: string) => {
    setFormData((prev) => ({
      ...prev,
      qualifications: prev.qualifications.filter((q) => q.localId !== localId),
    }));
  };

  const addQualification = () => {
    setFormData((prev) => ({
      ...prev,
      qualifications: [...prev.qualifications, createEmptyQualification()],
    }));
  };

  const totalQualificationWeight = useMemo(
    () =>
      formData.qualifications.reduce(
        (sum, q) => sum + (Number.isFinite(q.weight) ? Number(q.weight) : 0),
        0,
      ),
    [formData.qualifications],
  );

  const hasInvalidQualificationFields = useMemo(
    () =>
      formData.qualifications.some(
        (q) =>
          !q.name.trim() ||
          !q.description.trim() ||
          !Number.isFinite(q.weight) ||
          q.weight < 0 ||
          q.weight > 100,
      ),
    [formData.qualifications],
  );

  const hasInvalidRequirementFields = useMemo(
    () =>
      formData.postingRequirements.some(
        (req) =>
          !req.name.trim() ||
          !req.description.trim(),
      ),
    [formData.postingRequirements],
  );

  const isQualificationWeightValid = totalQualificationWeight === 100;

  const isFormValid =
    formData.title.trim() !== "" &&
    formData.description.trim() !== "" &&
    formData.deadline !== "" &&
    formData.qualifications.length > 0 &&
    formData.postingRequirements.length > 0 &&
    !hasInvalidQualificationFields &&
    !hasInvalidRequirementFields &&
    isQualificationWeightValid;

  const hasUnsavedChanges = isEditMode
    ? JSON.stringify(formData) !== JSON.stringify(originalData)
    : formData.title !== "" ||
      formData.description !== "" ||
      formData.qualifications.length > 0 ||
      formData.postingRequirements.length > 0;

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

  const buildPostingRequirementsPayload = () =>
    formData.postingRequirements.map((req) => ({
      name: req.name.trim(),
      description: req.description.trim(),
      isMandatory: req.isMandatory,
      acceptsMultiple: req.acceptsMultiple,
      fileType: req.fileType,
      referenceFiles: req.referenceFiles,
    }));

  const buildQualificationsPayload = () =>
    formData.qualifications.map((q) => ({
      name: q.name.trim(),
      description: q.description.trim(),
      weight: Number(q.weight),
    }));

  const handleSubmitNew = async (
    e: React.FormEvent | null,
    forceDraft = false,
  ) => {
    if (e) e.preventDefault();

    if (!isQualificationWeightValid) {
      setError("Qualification weights must total exactly 100.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const result = await createJob(
        formData.title,
        formData.description || "Draft",
        buildQualificationsPayload(),
        buildPostingRequirementsPayload(),
        formData.deadline ? new Date(formData.deadline) : null,
        forceDraft ? "DRAFT" : formData.status,
      );

      if (result.success) {
        setSuccess(true);
        setSuccessMessage(
          forceDraft ? "Draft saved! Redirecting..." : "Job posted! Redirecting...",
        );
        const redirectUrl = result.job?.slug
          ? `/recruitment/${result.job.slug}`
          : "/recruitment";
        setTimeout(() => (window.location.href = redirectUrl), 1200);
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

    if (!isQualificationWeightValid) {
      setError("Qualification weights must total exactly 100.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const result = await updateJob(jobId, {
        title: formData.title,
        description: formData.description,
        qualifications: buildQualificationsPayload(),
        postingRequirements: buildPostingRequirementsPayload(),
        deadline: formData.deadline ? new Date(formData.deadline) : null,
        status: formData.status,
      });

      if (result.success) {
        setSuccessMessage("Changes saved successfully!");
        setOriginalData(formData);
        setTimeout(() => setSuccessMessage(""), 2500);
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
      className="w-full flex flex-col gap-10"
    >
      {successMessage && (
        <div className="px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm font-medium">
          {successMessage}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm font-medium">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-4">
        <h3 className="text-lg font-semibold">Job Information</h3>
        <div className="w-full flex flex-col md:flex-row gap-3">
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
      </div>

      <Separator />

      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">Qualifications (Scoring Traits)</h3>
            <p className="text-sm text-gray-600">
              Weighted traits used for SAW ranking. Keep this separate from document submission requirements.
            </p>
          </div>
          <Button
            type="button"
            variant="outlined"
            onClick={addQualification}
            rightIcon={<Plus className="w-4 h-4" />}
          >
            Add Qualification
          </Button>
        </div>

        <div className="rounded-lg border border-slate-200 p-3 bg-slate-50 text-sm">
          <span className="font-medium">Total Qualification Weight:</span> {totalQualificationWeight} / 100
          {!isQualificationWeightValid && (
            <span className="text-red-600 ml-2">
              Qualification weights must total exactly 100.
            </span>
          )}
        </div>

        {formData.qualifications.length === 0 && (
          <div className="text-sm text-gray-500 italic border border-dashed border-slate-300 rounded-lg p-6 text-center">
            No qualifications yet. Add at least one weighted qualification.
          </div>
        )}

        <div className="flex flex-col gap-4">
          {formData.qualifications.map((q, idx) => (
            <QualificationCard
              key={q.localId}
              index={idx}
              qualification={q}
              onChange={(updates) => updateQualification(q.localId, updates)}
              onRemove={() => removeQualification(q.localId)}
            />
          ))}
        </div>
      </div>

      <Separator />

      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold">Job Requirements</h3>
            <p className="text-sm text-gray-600">
              Add role-specific requirements with description and SAW weight.
            </p>
          </div>
          <Button
            type="button"
            variant="outlined"
            onClick={addRequirement}
            rightIcon={<Plus className="w-4 h-4" />}
          >
            Add Requirement
          </Button>
        </div>

        <div className="rounded-lg border border-slate-200 p-3 bg-slate-50 text-sm">
          <span className="font-medium">Document Requirements:</span> Used for submission checks and document analysis context.
        </div>

        {formData.postingRequirements.length === 0 && (
          <div className="text-sm text-gray-500 italic border border-dashed border-slate-300 rounded-lg p-6 text-center">
            No requirements yet. Add at least one requirement.
          </div>
        )}

        <div className="flex flex-col gap-5">
          {formData.postingRequirements.map((req, idx) => (
            <RequirementCard
              key={req.localId}
              index={idx}
              requirement={req}
              onChange={(updates) => updateRequirement(req.localId, updates)}
              onRemove={() => removeRequirement(req.localId)}
            />
          ))}
        </div>
      </div>

      <Separator />

      {isEditMode ? (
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
              <label className="text-sm font-medium text-gray-700">Status:</label>
              <StatusDropdown
                value={formData.status as "DRAFT" | "ACTIVE" | "CLOSED"}
                onChange={(newStatus: any) => {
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
                disabled={!hasUnsavedChanges || isSaving || !isQualificationWeightValid}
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
        <div className="flex flex-row gap-6 justify-between items-center">
          <div className="flex flex-row gap-4 items-start">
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
              <p className="text-base font-semibold">Set Status to "Open"</p>
              <p className="text-sm text-gray-600">
                The job will be visible on the public job board and resume screening will run for applicants.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outlined"
              type="button"
              onClick={() => handleSubmitNew(null, true)}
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
            title={pendingStatus === "DRAFT" ? "Set to Draft?" : "Close Job Posting?"}
            description={
              pendingStatus === "DRAFT"
                ? "This will remove the job from the public hiring page and stop accepting new applications."
                : "This will remove the job from the public hiring page and stop accepting new applications."
            }
            confirmText={pendingStatus === "DRAFT" ? "Set to Draft" : "Close Job"}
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
            description="This action cannot be undone."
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

function RequirementCard({
  index,
  requirement,
  onChange,
  onRemove,
}: {
  index: number;
  requirement: RequirementInput;
  onChange: (updates: Partial<RequirementInput>) => void;
  onRemove: () => void;
}) {
  const { startUpload: startPdfUpload, isUploading: isPdfUploading } =
    useUploadThing("pdfUploader");
  const { startUpload: startImageUpload, isUploading: isImageUploading } =
    useUploadThing("imageUploader");

  const [isAnalyzingPdf, setIsAnalyzingPdf] = useState(false);
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const [viewingFile, setViewingFile] = useState<ReferenceFile | null>(null);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (files: File[], type: "pdf" | "image") => {
    if (!files.length) return;

    if (type === "pdf") setIsAnalyzingPdf(true);
    else setIsAnalyzingImage(true);

    try {
      const uploader = type === "pdf" ? startPdfUpload : startImageUpload;
      const uploaded = await uploader(files);
      if (!uploaded || uploaded.length === 0) return;

      const newFiles: ReferenceFile[] = await Promise.all(
        uploaded.map(async (f: any) => {
          const analysisResult = await analyzeReferenceFile(f.url, type);
          return {
            url: f.url,
            name: f.name || (type === "pdf" ? "Reference PDF" : "Reference Image"),
            type,
            analysis: analysisResult.success
              ? analysisResult.analysis
              : {
                  traits: ["Pending analysis..."],
                  summary: "Could not generate analysis.",
                },
          };
        }),
      );

      onChange({ referenceFiles: [...requirement.referenceFiles, ...newFiles] });
    } catch (uploadError) {
      console.error("Upload failed:", uploadError);
      alert("Upload failed");
    } finally {
      if (type === "pdf") setIsAnalyzingPdf(false);
      else setIsAnalyzingImage(false);
    }
  };

  const removeFile = (url: string) => {
    onChange({
      referenceFiles: requirement.referenceFiles.filter((file) => file.url !== url),
    });
  };

  const pdfFiles = requirement.referenceFiles.filter((f) => f.type === "pdf");
  const imageFiles = requirement.referenceFiles.filter((f) => f.type === "image");

  return (
    <div className="border border-slate-200 rounded-lg p-4 bg-white flex flex-col gap-4">
      <div className="flex justify-between items-center">
        <h4 className="font-semibold text-base">Requirement #{index + 1}</h4>
        <Button
          type="button"
          variant="ghost"
          iconOnly
          onClick={onRemove}
          rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-3">
        <Input
          label="Requirement Name"
          value={requirement.name}
          onChange={(e) => onChange({ name: e.target.value })}
          isMandatory
        />
      </div>

      <Input
        label="Requirement Description"
        variant="textarea"
        rows={4}
        value={requirement.description}
        onChange={(e) => onChange({ description: e.target.value })}
        isMandatory
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={requirement.isMandatory}
            onChange={(e) => onChange({ isMandatory: e.target.checked })}
          />
          Mandatory
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={requirement.acceptsMultiple}
            onChange={(e) => onChange({ acceptsMultiple: e.target.checked })}
          />
          Accepts multiple files
        </label>
        <label className="flex items-center gap-2">
          File type
          <select
            value={requirement.fileType}
            onChange={(e) => onChange({ fileType: e.target.value as "image" | "pdf" })}
            className="border border-slate-300 rounded px-2 py-1"
          >
            <option value="pdf">PDF</option>
            <option value="image">Image</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="border border-slate-200 rounded-lg">
          <div className="px-3 py-2 border-b border-slate-200 text-sm font-medium flex items-center gap-2">
            <FileIcon className="w-4 h-4" /> PDF References
          </div>
          <div className="p-3 space-y-2">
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
            <Button
              type="button"
              variant="outlined"
              onClick={() => pdfInputRef.current?.click()}
              disabled={isPdfUploading}
              rightIcon={
                isPdfUploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )
              }
              className="w-full"
            >
              {isPdfUploading ? "Uploading..." : "Upload PDF"}
            </Button>

            {pdfFiles.map((file) => (
              <div key={file.url} className="flex items-center justify-between text-sm">
                <Link href={file.url} target="_blank" className="truncate max-w-[60%] hover:underline">
                  {file.name}
                </Link>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setViewingFile(file)}
                  >
                    AI
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    iconOnly
                    onClick={() => removeFile(file.url)}
                    rightIcon={<Trash2 className="w-3 h-3 text-red-500" />}
                  />
                </div>
              </div>
            ))}
            {pdfFiles.length === 0 && !isPdfUploading && !isAnalyzingPdf && (
              <p className="text-xs text-gray-400 italic">No PDF references</p>
            )}
          </div>
        </div>

        <div className="border border-slate-200 rounded-lg">
          <div className="px-3 py-2 border-b border-slate-200 text-sm font-medium flex items-center gap-2">
            <ImageIcon className="w-4 h-4" /> Image References
          </div>
          <div className="p-3 space-y-2">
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
            <Button
              type="button"
              variant="outlined"
              onClick={() => imageInputRef.current?.click()}
              disabled={isImageUploading}
              rightIcon={
                isImageUploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Upload className="w-4 h-4" />
                )
              }
              className="w-full"
            >
              {isImageUploading ? "Uploading..." : "Upload Image"}
            </Button>

            {imageFiles.map((file) => (
              <div key={file.url} className="flex items-center justify-between text-sm">
                <Link href={file.url} target="_blank" className="truncate max-w-[60%] hover:underline">
                  {file.name}
                </Link>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setViewingFile(file)}
                  >
                    AI
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    iconOnly
                    onClick={() => removeFile(file.url)}
                    rightIcon={<Trash2 className="w-3 h-3 text-red-500" />}
                  />
                </div>
              </div>
            ))}
            {imageFiles.length === 0 && !isImageUploading && !isAnalyzingImage && (
              <p className="text-xs text-gray-400 italic">No image references</p>
            )}
          </div>
        </div>
      </div>

      <FileAnalysisModal
        isOpen={!!viewingFile}
        onClose={() => setViewingFile(null)}
        fileName={viewingFile?.name || ""}
        fileType={viewingFile?.type || "pdf"}
        analysis={viewingFile?.analysis}
      />
    </div>
  );
}

function QualificationCard({
  index,
  qualification,
  onChange,
  onRemove,
}: {
  index: number;
  qualification: QualificationInput;
  onChange: (updates: Partial<QualificationInput>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="border border-slate-200 rounded-lg p-4 bg-white flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-base">Qualification #{index + 1}</h4>
        <Button
          type="button"
          variant="ghost"
          iconOnly
          onClick={onRemove}
          rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
        />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Input
          label="Qualification"
          value={qualification.name}
          onChange={(e) => onChange({ name: e.target.value })}
          isMandatory
        />
        <Input
          label="Weight (%)"
          type="text"
          value={String(qualification.weight)}
          onChange={(e) => {
            const next = Number(e.target.value);
            onChange({ weight: Number.isNaN(next) ? 0 : next });
          }}
          isMandatory
        />
      </div>
      <Input
        label="Description"
        variant="textarea"
        rows={3}
        value={qualification.description}
        onChange={(e) => onChange({ description: e.target.value })}
        isMandatory
      />
    </div>
  );
}
