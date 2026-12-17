"use client";

import { normalizeFieldKey, toCanonicalFieldKey } from "@/lib/form-fields";
import { Button } from "@/components/buttons/button";
import { Switch } from "@/components/buttons/switch";
import { ApplicationFormBuilder } from "@/components/application-form-builder/builder";
import { Input } from "@/components/forms/input";
import { ConfirmationModal } from "@/components/ui/confirmation-modal";
import { StatusDropdown } from "@/components/ui/status-dropdown";
import { DEFAULT_BARS_SCORING_BANDS } from "@/lib/scoring-bands";
import { createJob,deleteJob,updateJob } from "@/server/actions/jobs";
import {
DndContext,
PointerSensor,
closestCenter,
useSensor,
useSensors,
type DragEndEvent,
} from "@dnd-kit/core";
import {
SortableContext,
arrayMove,
verticalListSortingStrategy
} from "@dnd-kit/sortable";
import {
ArrowRight,
Check,
ChevronDown,
ChevronRight,
Loader2,
Plus,
Trash2
} from "lucide-react";
import { useEffect,useMemo,useState } from "react";

import { BandCard } from "@/components/job/job-form/cards/band-card";
import { SortableQualificationCard } from "@/components/job/job-form/cards/qualification-card";
import { SortableRequirementCard } from "@/components/job/job-form/cards/requirement-card";
import { LOCKED_NAME_FIELD_KEY_SET, ensureApplicationFormSchema } from "@/components/job/job-form/form-field-schema";
import { clampPercentage,createEmptyQualification,createEmptyRequirement,formStateFromJob,getMaxWeightForQualification,safeWeight } from "@/components/job/job-form/form-values";
import { JobFormProps,QualificationInput,RequirementInput,ScoringBandInput } from "@/components/job/job-form/job-form-types";
export function JobForm({ type, slug, job: initialJob }: JobFormProps) {
  const isEditMode = type === "edit";

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const [formData, setFormData] = useState(() => initialJob ? formStateFromJob(initialJob) : {
    title: "",
    description: "",
    scoringBands: DEFAULT_BARS_SCORING_BANDS.map((b) => ({ ...b, localId: crypto.randomUUID() })) as ScoringBandInput[],
    passingScore: "75",
    qualifications: [] as QualificationInput[],
    postingRequirements: [] as RequirementInput[],
    applicationFormSchema: ensureApplicationFormSchema([], []),
    status: "DRAFT" as "DRAFT" | "ACTIVE" | "CLOSED" | "ARCHIVED",
    deadline: "",
  });

  const [originalData, setOriginalData] = useState<typeof formData | null>(() => (initialJob ? formData : null));
  const jobId = initialJob?.id ?? null;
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
  const [isQualificationsCollapsed, setIsQualificationsCollapsed] = useState(false);
  const [isRequirementsCollapsed, setIsRequirementsCollapsed] = useState(false);
  const [isApplicationBuilderCollapsed, setIsApplicationBuilderCollapsed] = useState(false);
  const [isBarsCollapsed, setIsBarsCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState("section-job-info");

  const updateScoringBand = (localId: string, updates: Partial<ScoringBandInput>) => {
    setFormData((prev) => ({
      ...prev,
      scoringBands: prev.scoringBands.map((band) =>
        band.localId === localId ? { ...band, ...updates } : band,
      ),
    }));
  };

  const addScoringBand = () => {
    setFormData((prev) => ({
      ...prev,
      scoringBands: [
        ...prev.scoringBands,
        { localId: crypto.randomUUID(), minScore: 0, maxScore: 0, label: "", description: "" },
      ],
    }));
  };

  const removeScoringBand = (localId: string) => {
    setFormData((prev) => ({
      ...prev,
      scoringBands: prev.scoringBands.filter((b) => b.localId !== localId),
    }));
  };

  const resetScoringBands = () => {
    setFormData((prev) => ({
      ...prev,
      scoringBands: DEFAULT_BARS_SCORING_BANDS.map((b) => ({ ...b, localId: crypto.randomUUID() })),
    }));
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target;
    if (name === "passingScore") {
      if (value === "") {
        setFormData((prev) => ({ ...prev, passingScore: "" }));
        return;
      }
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) return;
      setFormData((prev) => ({
        ...prev,
        passingScore: String(clampPercentage(parsed)),
      }));
      return;
    }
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
        q.localId === localId
          ? {
              ...q,
              ...updates,
              ...(updates.weight !== undefined
                ? {
                    weight: Math.min(
                      getMaxWeightForQualification(prev.qualifications, localId),
                      safeWeight(Number(updates.weight)),
                    ),
                  }
                : {}),
            }
          : q,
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

  const handleQualificationDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setFormData((prev) => {
      const oldIndex = prev.qualifications.findIndex((q) => q.localId === active.id);
      const newIndex = prev.qualifications.findIndex((q) => q.localId === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;

      return {
        ...prev,
        qualifications: arrayMove(prev.qualifications, oldIndex, newIndex),
      };
    });
  };

  const handleRequirementDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    setFormData((prev) => {
      const oldIndex = prev.postingRequirements.findIndex((r) => r.localId === active.id);
      const newIndex = prev.postingRequirements.findIndex((r) => r.localId === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;

      return {
        ...prev,
        postingRequirements: arrayMove(prev.postingRequirements, oldIndex, newIndex),
      };
    });
  };

  const totalQualificationWeight = useMemo(
    () =>
      formData.qualifications.reduce(
        (sum, q) => sum + (Number.isFinite(q.weight) ? Number(q.weight) : 0),
        0,
      ),
    [formData.qualifications],
  );

  const remainingQualificationWeight = Math.max(0, 100 - totalQualificationWeight);

  const requirementNameOptions = useMemo(
    () =>
      Array.from(
        new Set(
          formData.postingRequirements
            .map((requirement) => requirement.name.trim())
            .filter(Boolean),
        ),
      ),
    [formData.postingRequirements],
  );

  useEffect(() => {
    setFormData((prev) => {
      const ensuredSchema = ensureApplicationFormSchema(
        prev.applicationFormSchema,
        requirementNameOptions,
      );

      if (JSON.stringify(ensuredSchema) === JSON.stringify(prev.applicationFormSchema)) {
        return prev;
      }

      return {
        ...prev,
        applicationFormSchema: ensuredSchema,
      };
    });
  }, [requirementNameOptions]);

  const hasInvalidQualificationFields = useMemo(
    () =>
      formData.qualifications.some(
        (q) =>
          !q.name.trim() ||
          !Number.isFinite(q.weight) ||
          q.weight < 0 ||
          q.weight > 100,
      ),
    [formData.qualifications],
  );

  const hasInvalidRequirementFields = useMemo(
    () =>
      formData.postingRequirements.some(
        (req) => !req.name.trim() || req.fileTypes.length === 0,
      ),
    [formData.postingRequirements],
  );

  const hasInvalidBandFields = useMemo(
    () =>
      formData.scoringBands.some(
        (b) => !b.label.trim() || b.minScore < 0 || b.maxScore > 100 || b.minScore >= b.maxScore,
      ),
    [formData.scoringBands],
  );

  const hasBandOverlaps = useMemo(() => {
    const sorted = [...formData.scoringBands].sort((a, b) => a.minScore - b.minScore);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].minScore <= sorted[i - 1].maxScore) return true;
    }
    return false;
  }, [formData.scoringBands]);

  const hasInvalidAutoFillRequirementMappings = useMemo(
    () =>
      formData.applicationFormSchema.some((group) =>
        group.items.some(
          (item) =>
            item.isEnabled !== false &&
            item.type !== "consent" &&
            Boolean(item.autoFillEnabled) &&
            !(item.autoFillRequirementName || "").trim(),
        ),
      ),
    [formData.applicationFormSchema],
  );

  const isQualificationWeightValid = totalQualificationWeight === 100;
  const numericPassingScore = Number(formData.passingScore);
  const isPassingScoreValid =
    Number.isFinite(numericPassingScore) &&
    numericPassingScore >= 0 &&
    numericPassingScore <= 100;

  const hasInvalidApplicationFormGroups = useMemo(
    () => {
      const validGroups = formData.applicationFormSchema
        .map((group) => ({
          title: String(group.title || "").trim(),
          items: (group.items || []).filter((item) => {
            const label = String(item.label || "").trim();
            const fieldKey = normalizeFieldKey(String(item.fieldKey || item.label || ""));
            return Boolean(label && fieldKey);
          }),
        }))
        .filter((group) => group.title && group.items.length > 0);

      return validGroups.length === 0;
    },
    [formData.applicationFormSchema],
  );

  const buildScoringBandsPayload = () =>
    formData.scoringBands.map(({ minScore, maxScore, label, description }) => ({
      minScore,
      maxScore,
      label: label.trim(),
      description: description.trim(),
    }));

  const isFormValid =
    formData.title.trim() !== "" &&
    formData.description.trim() !== "" &&
    formData.deadline !== "" &&
    isPassingScoreValid &&
    formData.qualifications.length > 0 &&
    formData.postingRequirements.length > 0 &&
    !hasInvalidQualificationFields &&
    !hasInvalidRequirementFields &&
    !hasInvalidApplicationFormGroups &&
    !hasInvalidAutoFillRequirementMappings &&
    !hasInvalidBandFields &&
    !hasBandOverlaps &&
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

  useEffect(() => {
    const ids = [
      "section-job-info",
      "section-qualifications",
      "section-bars",
      "section-requirements",
      "section-form-builder",
    ];

    const handleScroll = () => {
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 160) current = id;
      }
      setActiveSection(current);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const buildPostingRequirementsPayload = () =>
    formData.postingRequirements.map((req) => ({
      name: req.name.trim(),
      description: req.description.trim(),
      isMandatory: req.isMandatory,
      acceptsMultiple: req.acceptsMultiple,
      fileTypes: req.fileTypes,
      fileType: req.fileTypes[0] || "pdf",
    }));

  const buildQualificationsPayload = () =>
    formData.qualifications.map((q) => ({
      name: q.name.trim(),
      description: q.description.trim(),
      weight: Number(q.weight),
    }));

  const buildApplicationFormSchemaPayload = () =>
    formData.applicationFormSchema
      .map((group, index) => ({
        id: group.id || crypto.randomUUID(),
        title: group.title.trim(),
        description: (group.description || "").trim(),
        pageTitle: (group.pageTitle || "").trim(),
        order: index,
        items: (group.items || [])
          .map((item) => ({
            id: item.id || crypto.randomUUID(),
            label: item.label.trim(),
            fieldKey: toCanonicalFieldKey(item.fieldKey || item.label),
            type: item.type,
            isEnabled:
              LOCKED_NAME_FIELD_KEY_SET.has(
                toCanonicalFieldKey(item.fieldKey || item.label),
              )
                ? true
                : item.isEnabled === undefined
                  ? true
                  : Boolean(item.isEnabled),
            isMandatory: Boolean(item.isMandatory),
            description: (item.description || "").trim(),
            placeholder: (item.placeholder || "").trim(),
            aiIndicators: (item.aiIndicators || []).map((indicator) => indicator.trim()).filter(Boolean),
            options: (item.options || []).map((option) => option.trim()).filter(Boolean),
            allowOther: Boolean(item.allowOther),
            autoFillEnabled:
              item.autoFillEnabled === undefined
                ? undefined
                : Boolean(item.autoFillEnabled),
            autoFillRequirementName: item.autoFillEnabled
              ? (item.autoFillRequirementName || "").trim()
              : "",
          }))
          .filter((item) => item.label && item.fieldKey),
      }))
      .filter((group) => group.title && group.items.length > 0);

  const handleSubmitNew = async (
    e: React.FormEvent | null,
    forceDraft = false,
  ) => {
    if (e) e.preventDefault();

    if (!isQualificationWeightValid) {
      setError("Qualification weights must total exactly 100.");
      return;
    }

    if (!isPassingScoreValid) {
      setError("Passing score must be a number between 0 and 100.");
      return;
    }

    if (hasInvalidAutoFillRequirementMappings) {
      setError("Each auto-fill enabled field must have a Source Requirement.");
      return;
    }

    if (hasInvalidApplicationFormGroups) {
      setError("At least one valid Application Form group with items is required.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const result = await createJob({
        title: formData.title,
        description: formData.description || "Draft",
        qualifications: buildQualificationsPayload(),
        postingRequirements: buildPostingRequirementsPayload(),
        applicationFormSchema: buildApplicationFormSchemaPayload(),
        passingScore: Number(formData.passingScore),
        deadline: formData.deadline ? new Date(formData.deadline) : null,
        status: forceDraft ? "DRAFT" : formData.status,
        scoringBands: buildScoringBandsPayload(),
      });

      if (result.ok) {
        setSuccess(true);
        setSuccessMessage(
          forceDraft ? "Draft saved! Redirecting..." : "Job posted! Redirecting...",
        );
        const redirectUrl = `/recruitment/${result.data.slug}`;
        setTimeout(() => (window.location.href = redirectUrl), 1200);
      } else {
        setError(result.message);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Error creating job");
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

    if (!isPassingScoreValid) {
      setError("Passing score must be a number between 0 and 100.");
      return;
    }

    if (hasInvalidAutoFillRequirementMappings) {
      setError("Each auto-fill enabled field must have a Source Requirement.");
      return;
    }

    if (hasInvalidApplicationFormGroups) {
      setError("At least one valid Application Form group with items is required.");
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const result = await updateJob({
        jobId,
        title: formData.title,
        description: formData.description,
        qualifications: buildQualificationsPayload(),
        scoringBands: buildScoringBandsPayload(),
        postingRequirements: buildPostingRequirementsPayload(),
        applicationFormSchema: buildApplicationFormSchemaPayload(),
        passingScore: Number(formData.passingScore),
        deadline: formData.deadline ? new Date(formData.deadline) : null,
        status: formData.status,
      });

      if (result.ok) {
        setSuccessMessage("Changes saved successfully!");
        setOriginalData(formData);
        setTimeout(() => setSuccessMessage(""), 2500);
      } else {
        setError(result.message);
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
        const result = await deleteJob({ jobId });
        if (!result.ok) throw new Error(result.message);
        window.location.href = "/recruitment";
      }
    } catch {
      setError("Failed to delete job");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex gap-6 items-start w-full">
    <form
      onSubmit={(e) => !isEditMode && handleSubmitNew(e)}
      className={`flex-1 min-w-0 flex flex-col gap-6${isEditMode ? " pb-28" : " pb-10"}`}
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

      {/* Job Information */}
      <div id="section-job-info" className="border border-slate-200 rounded-xl bg-white overflow-hidden shadow-sm">
        <div className="flex items-center gap-3 px-5 py-4 bg-blue-50 border-b border-blue-100">
          <div className="w-1 h-5 rounded-full bg-blue-400 flex-shrink-0" />
          <h3 className="text-lg font-semibold text-blue-900">Job Information</h3>
        </div>
        <div className="px-5 py-5 flex flex-col gap-4">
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
      </div>

      {/* Qualifications */}
      <div id="section-qualifications" className="border border-slate-200 rounded-xl bg-white overflow-hidden shadow-sm">
        <button
          type="button"
          className="w-full flex items-center gap-3 px-5 py-4 text-left bg-violet-50 hover:bg-violet-100 transition-colors border-b border-violet-100"
          aria-label={isQualificationsCollapsed ? "Expand qualifications" : "Collapse qualifications"}
          onClick={() => setIsQualificationsCollapsed((prev) => !prev)}
        >
          <div className="w-1 h-5 rounded-full bg-violet-500 flex-shrink-0" />
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-violet-900">Qualifications (Scoring Traits)</h3>
            <p className="text-sm text-violet-700">
              Weighted traits used for SAW ranking. Keep this separate from document submission requirements.
            </p>
          </div>
          <span className="text-violet-500 ml-2">
            {isQualificationsCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </span>
        </button>

        {!isQualificationsCollapsed && (
          <div className="px-5 py-5 flex flex-col gap-4">
            <div className="w-full md:w-1/3">
              <Input
                label="Passing Score (%)"
                name="passingScore"
                type="number"
                value={formData.passingScore}
                onChange={handleInputChange}
                isMandatory
                min={0}
                max={100}
              />
            </div>

            <div className="rounded-lg border border-slate-200 p-3 bg-slate-50 text-sm">
              <span className="font-medium">Total Qualification Weight:</span> {totalQualificationWeight} / 100
              <span className="ml-3">
                <span className="font-medium">Remaining:</span> {remainingQualificationWeight}%
              </span>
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

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleQualificationDragEnd}
            >
              <SortableContext
                items={formData.qualifications.map((q) => q.localId)}
                strategy={verticalListSortingStrategy}
              >
                <div className="flex flex-col gap-4">
                  {formData.qualifications.map((q, idx) => (
                    <SortableQualificationCard
                      key={q.localId}
                      index={idx}
                      qualification={q}
                      maxWeight={getMaxWeightForQualification(formData.qualifications, q.localId)}
                      onChange={(updates) => updateQualification(q.localId, updates)}
                      onRemove={() => removeQualification(q.localId)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            <div className="flex justify-end">
              <Button
                type="button"
                variant="outlined"
                onClick={addQualification}
                rightIcon={<Plus className="w-4 h-4" />}
              >
                Add Qualification
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* BARS Rubric */}
      <div id="section-bars" className="border border-slate-200 rounded-xl bg-white overflow-hidden shadow-sm">
        <button
          type="button"
          className="w-full flex items-center gap-3 px-5 py-4 text-left bg-amber-50 hover:bg-amber-100 transition-colors border-b border-amber-100"
          aria-label={isBarsCollapsed ? "Expand scoring rubric" : "Collapse scoring rubric"}
          onClick={() => setIsBarsCollapsed((prev) => !prev)}
        >
          <div className="w-1 h-5 rounded-full bg-amber-500 flex-shrink-0" />
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-amber-900">Qualification Scoring Rubric (BARS)</h3>
            <p className="text-sm text-amber-700">
              Customize scoring bands used by AI to evaluate each qualification. Ranges must be within 0–100 and must not overlap.
            </p>
          </div>
          <span className="text-amber-500 ml-2">
            {isBarsCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </span>
        </button>

        {!isBarsCollapsed && (
          <div className="px-5 py-5 flex flex-col gap-4">
            {(hasInvalidBandFields || hasBandOverlaps) && (
              <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium">
                {hasInvalidBandFields && <span>Some bands have an invalid range (min must be &lt; max, both within 0–100) or an empty label. </span>}
                {hasBandOverlaps && <span>Bands must not overlap.</span>}
              </div>
            )}

            {formData.scoringBands.length === 0 && (
              <div className="text-sm text-gray-500 italic border border-dashed border-slate-300 rounded-lg p-6 text-center">
                No scoring bands yet. Add at least one band.
              </div>
            )}

            <div className="flex flex-col gap-4">
              {formData.scoringBands.map((band, idx) => (
                <BandCard
                  key={band.localId}
                  index={idx}
                  band={band}
                  onChange={(updates) => updateScoringBand(band.localId, updates)}
                  onRemove={() => removeScoringBand(band.localId)}
                />
              ))}
            </div>

            <div className="flex justify-between">
              <Button
                type="button"
                variant="outlined"
                size="sm"
                onClick={resetScoringBands}
              >
                Reset to Default
              </Button>
              <Button
                type="button"
                variant="outlined"
                onClick={addScoringBand}
                rightIcon={<Plus className="w-4 h-4" />}
              >
                Add Band
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Job Requirements */}
      <div id="section-requirements" className="border border-slate-200 rounded-xl bg-white overflow-hidden shadow-sm">
        <button
          type="button"
          className="w-full flex items-center gap-3 px-5 py-4 text-left bg-emerald-50 hover:bg-emerald-100 transition-colors border-b border-emerald-100"
          aria-label={isRequirementsCollapsed ? "Expand requirements" : "Collapse requirements"}
          onClick={() => setIsRequirementsCollapsed((prev) => !prev)}
        >
          <div className="w-1 h-5 rounded-full bg-emerald-500 flex-shrink-0" />
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-emerald-900">Job Requirements</h3>
            <p className="text-sm text-emerald-700">
              Add role-specific submission requirements with description.
            </p>
          </div>
          <span className="text-emerald-500 ml-2">
            {isRequirementsCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </span>
        </button>

        {!isRequirementsCollapsed && (
          <div className="px-5 py-5 flex flex-col gap-4">
            <div className="rounded-lg border border-slate-200 p-3 bg-slate-50 text-sm">
              <span className="font-medium">Document Requirements:</span> Used for submission checks and document analysis context.
            </div>

            {formData.postingRequirements.length === 0 && (
              <div className="text-sm text-gray-500 italic border border-dashed border-slate-300 rounded-lg p-6 text-center">
                No requirements yet. Add at least one requirement.
              </div>
            )}

            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleRequirementDragEnd}
            >
              <SortableContext
                items={formData.postingRequirements.map((r) => r.localId)}
                strategy={verticalListSortingStrategy}
              >
                <div className="flex flex-col gap-5">
                  {formData.postingRequirements.map((req, idx) => (
                    <SortableRequirementCard
                      key={req.localId}
                      index={idx}
                      requirement={req}
                      onChange={(updates) => updateRequirement(req.localId, updates)}
                      onRemove={() => removeRequirement(req.localId)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>

            <div className="flex justify-end">
              <Button
                type="button"
                variant="outlined"
                onClick={addRequirement}
                rightIcon={<Plus className="w-4 h-4" />}
              >
                Add Requirement
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Application Form Builder */}
      <div id="section-form-builder" className="border border-slate-200 rounded-xl bg-white overflow-hidden shadow-sm">
        <button
          type="button"
          className="w-full flex items-center gap-3 px-5 py-4 text-left bg-indigo-50 hover:bg-indigo-100 transition-colors border-b border-indigo-100"
          aria-label={isApplicationBuilderCollapsed ? "Expand application form builder" : "Collapse application form builder"}
          onClick={() => setIsApplicationBuilderCollapsed((prev) => !prev)}
        >
          <div className="w-1 h-5 rounded-full bg-indigo-500 flex-shrink-0" />
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-indigo-900">Application Form Builder</h3>
            <p className="text-sm text-indigo-700">
              Define dynamic groups (pages) and fields for applicants.
            </p>
          </div>
          <span className="text-indigo-500 ml-2">
            {isApplicationBuilderCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </span>
        </button>

        {!isApplicationBuilderCollapsed && (
          <div className="px-5 py-5">
            <ApplicationFormBuilder
              groups={formData.applicationFormSchema}
              requirementOptions={requirementNameOptions}
              onChange={(groups) =>
                setFormData((prev) => ({
                  ...prev,
                  applicationFormSchema: ensureApplicationFormSchema(
                    groups,
                    requirementNameOptions,
                  ),
                }))
              }
            />
          </div>
        )}
      </div>

      {hasInvalidApplicationFormGroups && (
        <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium">
          Application Form Builder must contain at least one valid group with form items.
        </div>
      )}

      {/* Add mode bottom actions (in-page) */}
      {!isEditMode && (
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
              <p className="text-base font-semibold">Set Status to Open</p>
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
              disabled={
                !formData.title.trim() ||
                isSaving ||
                hasInvalidApplicationFormGroups ||
                hasInvalidAutoFillRequirementMappings
              }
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

      {/* Edit mode sticky bottom bar */}
      {isEditMode && (
        <div className="fixed bottom-0 left-48 xl:left-64 right-0 z-40 bg-white border-t border-slate-200 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
          <div className="px-6 py-3 flex items-center justify-between gap-4">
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
                  onChange={(newStatus: "DRAFT" | "ACTIVE" | "CLOSED") => {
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
                  upward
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
                  disabled={
                    !hasUnsavedChanges ||
                    isSaving ||
                    !isQualificationWeightValid ||
                    hasInvalidApplicationFormGroups ||
                    hasInvalidAutoFillRequirementMappings
                  }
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

    {/* Quick-access section nav */}
    <div className="sticky top-6 w-44 flex-shrink-0 self-start flex flex-col bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <p className="px-3 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Sections</p>
      {(
        [
          { id: "section-job-info", label: "Job Info", dot: "bg-blue-400", expand: null },
          { id: "section-qualifications", label: "Qualifications", dot: "bg-violet-500", expand: () => setIsQualificationsCollapsed(false) },
          { id: "section-bars", label: "BARS", dot: "bg-amber-500", expand: () => setIsBarsCollapsed(false) },
          { id: "section-requirements", label: "Requirements", dot: "bg-emerald-500", expand: () => setIsRequirementsCollapsed(false) },
          { id: "section-form-builder", label: "Form Builder", dot: "bg-indigo-500", expand: () => setIsApplicationBuilderCollapsed(false) },
        ] as { id: string; label: string; dot: string; expand: (() => void) | null }[]
      ).map(({ id, label, dot, expand }) => (
        <button
          key={id}
          type="button"
          className={`flex items-center gap-2.5 px-3 py-2.5 text-left text-sm transition-colors border-t border-slate-100 ${activeSection === id ? "bg-gray-100 text-slate-900 font-medium" : "text-slate-700 hover:bg-slate-50"}`}
          onClick={() => {
            expand?.();
            setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
          }}
        >
          <div className={`w-2 h-2 rounded-full flex-shrink-0 ${dot}`} />
          {label}
        </button>
      ))}
    </div>
    </div>
  );
}

