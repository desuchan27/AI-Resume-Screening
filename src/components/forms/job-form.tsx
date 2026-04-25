"use client";

import { createJob, getJobBySlug, updateJob, deleteJob } from "@/server/job";
import { useEffect, useMemo, useState } from "react";
import { Input } from "./input";
import { ApplicationFormBuilder } from "./application-form-builder";
import { Button } from "../buttons/button";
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
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  GripVertical,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { ConfirmationModal } from "@/components/ui/confirmation-modal";
import { StatusDropdown } from "@/components/ui/status-dropdown";
import { Switch } from "../buttons/switch";
import { DEFAULT_BARS_SCORING_BANDS } from "@/lib/analysis-prompt-template";
import type {
  ApplicationFormGroup,
  ApplicationFormItem,
} from "@/types/application-form";

type JobFormProps = {
  type: "add" | "edit";
  slug?: string;
};

type RequirementInput = {
  localId: string;
  name: string;
  description: string;
  isMandatory: boolean;
  acceptsMultiple: boolean;
  fileTypes: ("image" | "pdf")[];
};

type QualificationInput = {
  localId: string;
  name: string;
  description: string;
  weight: number;
};

type ScoringBandInput = {
  localId: string;
  minScore: number;
  maxScore: number;
  label: string;
  description: string;
};

type EditableStatus = "DRAFT" | "ACTIVE" | "CLOSED";

type FetchedQualification = {
  id?: string;
  name?: string;
  description?: string | null;
  weight?: number | null;
};

type FetchedRequirement = {
  id?: string;
  name?: string;
  description?: string | null;
  isMandatory?: boolean | null;
  acceptsMultiple?: boolean | null;
  fileTypes?: ("image" | "pdf")[] | null;
  fileType?: "image" | "pdf" | null;
};

type FetchedScoringBand = {
  minScore: number;
  maxScore: number;
  label: string;
  description: string;
};

type FetchedJob = {
  passingScore?: number | null;
  scoringBands?: FetchedScoringBand[] | null;
};

type FetchedApplicationFormItem = Partial<ApplicationFormItem>;

type FetchedApplicationFormGroup = Partial<ApplicationFormGroup> & {
  items?: FetchedApplicationFormItem[];
};

const normalizeFieldKey = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");

type BasicPersonalFieldDefinition = {
  fieldKey: string;
  label: string;
  isMandatory: boolean;
};

const LOCKED_NAME_FIELDS: BasicPersonalFieldDefinition[] = [
  { fieldKey: "first_name", label: "First Name", isMandatory: true },
  { fieldKey: "middle_initial", label: "Middle Initial", isMandatory: false },
  { fieldKey: "last_name", label: "Last Name", isMandatory: true },
];

const TOGGLEABLE_CONTACT_FIELDS: BasicPersonalFieldDefinition[] = [
  { fieldKey: "email", label: "Email", isMandatory: true },
  { fieldKey: "phone", label: "Phone Number", isMandatory: true },
];

const FIRST_GROUP_FIXED_FIELD_ORDER = [
  "first_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
] as const;

const LOCKED_NAME_FIELD_KEY_SET = new Set(LOCKED_NAME_FIELDS.map((field) => field.fieldKey));

const DEFAULT_AI_INDICATORS_BY_FIELD_KEY: Record<string, string[]> = {
  email: ["contains @ symbol", "contains valid email domain like gmail.com"],
  phone: ["starts with 09", "has exactly 11 digits"],
};

const getDefaultAiIndicators = (fieldKey: string): string[] =>
  DEFAULT_AI_INDICATORS_BY_FIELD_KEY[fieldKey]
    ? [...DEFAULT_AI_INDICATORS_BY_FIELD_KEY[fieldKey]]
    : [];

const CONTACT_FIELD_CANONICAL_MAP: Record<string, "email" | "phone"> = {
  email: "email",
  email_address: "email",
  e_mail: "email",
  phone: "phone",
  phone_number: "phone",
  mobile: "phone",
  mobile_number: "phone",
  contact: "phone",
  contact_number: "phone",
};

const toCanonicalFieldKey = (value: string) => {
  const normalized = normalizeFieldKey(value);
  return CONTACT_FIELD_CANONICAL_MAP[normalized] || normalized;
};

const createSystemFieldItem = (
  field: BasicPersonalFieldDefinition,
  requirementNameOptions: string[],
): ApplicationFormItem => {
  const fallbackRequirement = requirementNameOptions[0] || "";

  return {
    id: crypto.randomUUID(),
    label: field.label,
    fieldKey: field.fieldKey,
    type: "text",
    isEnabled: true,
    isMandatory: field.isMandatory,
    description: "",
    placeholder: "",
    aiIndicators: getDefaultAiIndicators(field.fieldKey),
    options: [],
    allowOther: false,
    autoFillEnabled: Boolean(fallbackRequirement),
    autoFillRequirementName: fallbackRequirement,
  };
};

const ensureApplicationFormSchema = (
  schema: ApplicationFormGroup[],
  requirementNameOptions: string[],
): ApplicationFormGroup[] => {
  const source = Array.isArray(schema) ? schema : [];

  const next: ApplicationFormGroup[] = source.map((group, index) => ({
    ...group,
    id: group.id || crypto.randomUUID(),
    title: String(group.title || "").trim(),
    description: String(group.description || "").trim(),
    pageTitle: String(group.pageTitle || "").trim(),
    order: Number.isFinite(group.order) ? Number(group.order) : index,
    items: Array.isArray(group.items)
      ? group.items.map((item) => ({
          ...item,
          id: item.id || crypto.randomUUID(),
          label: String(item.label || "").trim(),
          fieldKey: toCanonicalFieldKey(String(item.fieldKey || item.label || "")),
          isEnabled: item.isEnabled === undefined ? true : Boolean(item.isEnabled),
          description: String(item.description || "").trim(),
          placeholder: String(item.placeholder || "").trim(),
          aiIndicators: Array.isArray(item.aiIndicators)
            ? item.aiIndicators.map((indicator) => String(indicator || "").trim()).filter(Boolean)
            : getDefaultAiIndicators(toCanonicalFieldKey(String(item.fieldKey || item.label || ""))),
          options: Array.isArray(item.options)
            ? item.options.map((option) => String(option || "").trim()).filter(Boolean)
            : [],
          autoFillRequirementName: String(item.autoFillRequirementName || "").trim(),
        } as ApplicationFormItem))
      : [],
  }));

  if (next.length === 0) {
    next.push({
      id: crypto.randomUUID(),
      title: "Personal Details",
      description: "",
      pageTitle: "Personal Details",
      order: 0,
      items: [],
    });
  }

  const firstGroup = next[0];
  firstGroup.title = firstGroup.title || "Personal Details";
  firstGroup.pageTitle = firstGroup.pageTitle || "Personal Details";

  const systemFieldDefinitions = new Map(
    [...LOCKED_NAME_FIELDS, ...TOGGLEABLE_CONTACT_FIELDS].map((field) => [
      field.fieldKey,
      field,
    ]),
  );

  const dedupedFirstGroupItems: ApplicationFormItem[] = [];
  const seenSystemKeys = new Set<string>();

  for (const item of firstGroup.items || []) {
    const normalizedKey = toCanonicalFieldKey(item.fieldKey || item.label || "");
    const systemField = systemFieldDefinitions.get(normalizedKey);

    if (!systemField) {
      dedupedFirstGroupItems.push(item);
      continue;
    }

    if (seenSystemKeys.has(systemField.fieldKey)) {
      continue;
    }

    seenSystemKeys.add(systemField.fieldKey);
    dedupedFirstGroupItems.push({
      ...item,
      label: item.label || systemField.label,
      fieldKey: systemField.fieldKey,
      type: "text",
      isEnabled:
        systemField.fieldKey === "first_name" ||
        systemField.fieldKey === "middle_initial" ||
        systemField.fieldKey === "last_name"
          ? true
          : item.isEnabled === undefined
            ? true
            : Boolean(item.isEnabled),
      isMandatory: systemField.isMandatory,
    });
  }

  firstGroup.items = dedupedFirstGroupItems;

  const upsertField = (field: BasicPersonalFieldDefinition) => {
    const existingIndex = firstGroup.items.findIndex(
      (item) => normalizeFieldKey(item.fieldKey || item.label || "") === field.fieldKey,
    );

    if (existingIndex < 0) {
      firstGroup.items.push(createSystemFieldItem(field, requirementNameOptions));
      return;
    }

    const existing = firstGroup.items[existingIndex];
    const nextAutoFillEnabled =
      existing.autoFillEnabled === undefined
        ? Boolean(requirementNameOptions[0])
        : Boolean(existing.autoFillEnabled);

    firstGroup.items[existingIndex] = {
      ...existing,
      label: existing.label || field.label,
      fieldKey: field.fieldKey,
      type: "text",
      isEnabled:
        field.fieldKey === "first_name" ||
        field.fieldKey === "middle_initial" ||
        field.fieldKey === "last_name"
          ? true
          : existing.isEnabled === undefined
            ? true
            : Boolean(existing.isEnabled),
      isMandatory: field.isMandatory,
      aiIndicators:
        Array.isArray(existing.aiIndicators) && existing.aiIndicators.length > 0
          ? existing.aiIndicators
          : getDefaultAiIndicators(field.fieldKey),
      autoFillEnabled: nextAutoFillEnabled,
      autoFillRequirementName:
        nextAutoFillEnabled && !existing.autoFillRequirementName
          ? requirementNameOptions[0] || ""
          : String(existing.autoFillRequirementName || "").trim(),
    };
  };

  for (const field of LOCKED_NAME_FIELDS) {
    upsertField(field);
  }

  for (const field of TOGGLEABLE_CONTACT_FIELDS) {
    upsertField(field);
  }

  const fixedFieldOrder: Map<string, number> = new Map(
    FIRST_GROUP_FIXED_FIELD_ORDER.map((fieldKey, index) => [fieldKey, index]),
  );
  firstGroup.items = [...(firstGroup.items || [])].sort((a, b) => {
    const aKey = normalizeFieldKey(a.fieldKey || a.label || "");
    const bKey = normalizeFieldKey(b.fieldKey || b.label || "");
    const aOrder = fixedFieldOrder.get(aKey);
    const bOrder = fixedFieldOrder.get(bKey);

    if (aOrder === undefined && bOrder === undefined) return 0;
    if (aOrder === undefined) return 1;
    if (bOrder === undefined) return -1;
    return aOrder - bOrder;
  });

  return next.map((group, index) => ({
    ...group,
    order: index,
    items: (group.items || []).filter((item) => Boolean(item.label && item.fieldKey)),
  }));
};

const normalizeApplicationFormSchema = (
  value: unknown,
): ApplicationFormGroup[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((group, groupIndex) => {
      const parsed = group as FetchedApplicationFormGroup;
      const items = Array.isArray(parsed.items)
        ? parsed.items
            .map((item) => {
              const parsedItem = item as FetchedApplicationFormItem;
              const label = String(parsedItem.label || "").trim();
              const fieldKey = normalizeFieldKey(
                String(parsedItem.fieldKey || parsedItem.label || ""),
              );

              if (!label || !fieldKey) return null;

              const type =
                parsedItem.type === "textarea" ||
                parsedItem.type === "radio" ||
                parsedItem.type === "consent" ||
                parsedItem.type === "multiCheckbox"
                  ? parsedItem.type
                  : "text";

              const options = Array.isArray(parsedItem.options)
                ? parsedItem.options
                    .map((option) => String(option || "").trim())
                    .filter(Boolean)
                : [];

              return {
                id: String(parsedItem.id || crypto.randomUUID()),
                label,
                fieldKey: toCanonicalFieldKey(fieldKey),
                type,
                isEnabled:
                  parsedItem.isEnabled === undefined
                    ? true
                    : Boolean(parsedItem.isEnabled),
                isMandatory: Boolean(parsedItem.isMandatory),
                description: String(parsedItem.description || "").trim(),
                placeholder: String(parsedItem.placeholder || "").trim(),
                aiIndicators: Array.isArray(parsedItem.aiIndicators)
                  ? parsedItem.aiIndicators
                      .map((indicator) => String(indicator || "").trim())
                      .filter(Boolean)
                  : getDefaultAiIndicators(fieldKey),
                options,
                allowOther: Boolean(parsedItem.allowOther),
                autoFillEnabled:
                  parsedItem.autoFillEnabled === undefined
                    ? undefined
                    : Boolean(parsedItem.autoFillEnabled),
                autoFillRequirementName: String(
                  parsedItem.autoFillRequirementName || "",
                ).trim(),
              } as ApplicationFormItem;
            })
            .filter((item): item is ApplicationFormItem => Boolean(item))
        : [];

      if (items.length === 0) return null;

      return {
        id: String(parsed.id || crypto.randomUUID()),
        title: String(parsed.title || `Group ${groupIndex + 1}`).trim(),
        description: String(parsed.description || "").trim(),
        pageTitle: String(parsed.pageTitle || "").trim(),
        order: Number.isFinite(parsed.order) ? Number(parsed.order) : groupIndex,
        items,
      } as ApplicationFormGroup;
    })
    .filter((group): group is ApplicationFormGroup => Boolean(group));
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
  fileTypes: ["pdf"],
});

const safeWeight = (value: number) =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

const clampPercentage = (value: number) =>
  Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;

const getMaxWeightForQualification = (
  qualifications: QualificationInput[],
  localId: string,
) => {
  const othersTotal = qualifications.reduce(
    (sum, q) => (q.localId === localId ? sum : sum + safeWeight(q.weight)),
    0,
  );
  return Math.max(0, 100 - othersTotal);
};

export function JobForm({ type, slug }: JobFormProps) {
  const isEditMode = type === "edit";

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const [formData, setFormData] = useState({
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
  const [isQualificationsCollapsed, setIsQualificationsCollapsed] = useState(false);
  const [isRequirementsCollapsed, setIsRequirementsCollapsed] = useState(false);
  const [isApplicationBuilderCollapsed, setIsApplicationBuilderCollapsed] = useState(false);
  const [isBarsCollapsed, setIsBarsCollapsed] = useState(false);
  const [activeSection, setActiveSection] = useState("section-job-info");

  useEffect(() => {
    const fetchJob = async () => {
      if (!isEditMode || !slug) return;

      try {
        const result = await getJobBySlug(slug);
        if (result.success && result.job) {
          setJobId(result.job.id);

          const fetchedJob = result.job as FetchedJob;
          const fetchedPassingScore =
            typeof fetchedJob.passingScore === "number"
              ? fetchedJob.passingScore
              : 75;

          const mappedRequirements =
            result.job.postingRequirements?.map((r: FetchedRequirement) => ({
              localId: r.id || crypto.randomUUID(),
              name: r.name || "",
              description: r.description || "",
              isMandatory: r.isMandatory ?? true,
              acceptsMultiple: r.acceptsMultiple ?? false,
              fileTypes:
                Array.isArray(r.fileTypes) && r.fileTypes.length > 0
                  ? r.fileTypes
                  : [((r.fileType || "pdf") as "image" | "pdf")],
            })) || [];

          const mappedRequirementNameOptions = Array.from(
            new Set(
              mappedRequirements
                .map((requirement) => requirement.name.trim())
                .filter(Boolean),
            ),
          );

          const mappedData = {
            title: result.job.title || "",
            description: result.job.description || "",
            scoringBands: (fetchedJob.scoringBands && fetchedJob.scoringBands.length > 0)
              ? fetchedJob.scoringBands.map((b) => ({ ...b, localId: crypto.randomUUID() }))
              : DEFAULT_BARS_SCORING_BANDS.map((b) => ({ ...b, localId: crypto.randomUUID() })),
            passingScore: String(
              clampPercentage(fetchedPassingScore),
            ),
            qualifications:
              result.job.qualifications?.map((q: FetchedQualification) => ({
                localId: q.id || crypto.randomUUID(),
                name: q.name || "",
                description: q.description || "",
                weight: Number(q.weight || 0),
              })) || [],
            postingRequirements: mappedRequirements,
            applicationFormSchema: ensureApplicationFormSchema(
              normalizeApplicationFormSchema(result.job.applicationFormSchema),
              mappedRequirementNameOptions,
            ),
            status: ((result.job.status === "ACTIVE" || result.job.status === "CLOSED")
              ? result.job.status
              : "DRAFT") as EditableStatus,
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
      const result = await createJob(
        formData.title,
        formData.description || "Draft",
        buildQualificationsPayload(),
        buildPostingRequirementsPayload(),
        buildApplicationFormSchemaPayload(),
        Number(formData.passingScore),
        formData.deadline ? new Date(formData.deadline) : null,
        forceDraft ? "DRAFT" : formData.status,
        buildScoringBandsPayload(),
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
      const result = await updateJob(jobId, {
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

function RequirementCard({
  index,
  requirement,
  onChange,
  onRemove,
  dragHandleProps,
}: {
  index: number;
  requirement: RequirementInput;
  onChange: (updates: Partial<RequirementInput>) => void;
  onRemove: () => void;
  dragHandleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  return (
    <div className="border border-slate-200 rounded-lg p-4 bg-white flex flex-col gap-4">
      <div className="flex justify-between items-center">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing"
            aria-label="Drag requirement"
            {...dragHandleProps}
          >
            <GripVertical className="w-4 h-4" />
          </button>
          <h4 className="font-semibold text-base">Requirement #{index + 1}</h4>
        </div>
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
        label="Requirement Description (Optional)"
        variant="textarea"
        rows={4}
        value={requirement.description}
        onChange={(e) => onChange({ description: e.target.value })}
        placeholder="Optional details to guide applicants (e.g., accepted proof, validity period, issuing body, or format expectations)."
      />
      <p className="text-xs text-gray-500">
        Tips: Be specific about what counts as valid evidence, include acceptable alternatives, and mention any date or quality requirements.
      </p>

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
        <div className="flex items-center gap-4">
          <span>File types</span>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={requirement.fileTypes.includes("pdf")}
              onChange={(e) => {
                const selected = new Set(requirement.fileTypes);
                if (e.target.checked) {
                  selected.add("pdf");
                } else {
                  selected.delete("pdf");
                }
                onChange({
                  fileTypes: selected.size > 0 ? Array.from(selected) as ("image" | "pdf")[] : ["pdf"],
                });
              }}
            />
            PDF
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={requirement.fileTypes.includes("image")}
              onChange={(e) => {
                const selected = new Set(requirement.fileTypes);
                if (e.target.checked) {
                  selected.add("image");
                } else {
                  selected.delete("image");
                }
                onChange({
                  fileTypes: selected.size > 0 ? Array.from(selected) as ("image" | "pdf")[] : ["pdf"],
                });
              }}
            />
            Image
          </label>
        </div>
      </div>
    </div>
  );
}

function QualificationCard({
  index,
  qualification,
  maxWeight,
  onChange,
  onRemove,
  dragHandleProps,
}: {
  index: number;
  qualification: QualificationInput;
  maxWeight: number;
  onChange: (updates: Partial<QualificationInput>) => void;
  onRemove: () => void;
  dragHandleProps?: React.ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  return (
    <div className="border border-slate-200 rounded-lg p-4 bg-white flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing"
            aria-label="Drag qualification"
            {...dragHandleProps}
          >
            <GripVertical className="w-4 h-4" />
          </button>
          <h4 className="font-semibold text-base">Qualification #{index + 1}</h4>
        </div>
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
          label={`Weight (%) - Max ${maxWeight}`}
          type="text"
          value={String(qualification.weight)}
          onChange={(e) => {
            const next = Number(e.target.value);
            const normalized = Number.isNaN(next) ? 0 : next;
            onChange({ weight: Math.min(Math.max(0, normalized), maxWeight) });
          }}
          isMandatory
        />
      </div>
      <Input
        label="Description (Optional)"
        variant="textarea"
        rows={3}
        value={qualification.description}
        onChange={(e) => onChange({ description: e.target.value })}
        placeholder="Optional guidance for AI scoring (e.g., specific tools, certifications, or behaviors to look for)."
      />
      <p className="text-xs text-gray-500">
        Description is optional. Use it to explain what evidence AI should look for when scoring this qualification.
      </p>
    </div>
  );
}

function SortableRequirementCard({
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
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: requirement.localId });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "opacity-80" : ""}
    >
      <RequirementCard
        index={index}
        requirement={requirement}
        onChange={onChange}
        onRemove={onRemove}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}

function BandCard({
  index,
  band,
  onChange,
  onRemove,
}: {
  index: number;
  band: ScoringBandInput;
  onChange: (updates: Partial<ScoringBandInput>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="border border-slate-200 rounded-lg p-4 bg-white flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold text-base">Band #{index + 1}</h4>
        <Button
          type="button"
          variant="ghost"
          iconOnly
          onClick={onRemove}
          rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Min Score (0–100)"
          type="number"
          value={String(band.minScore)}
          onChange={(e) => {
            const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
            onChange({ minScore: v });
          }}
          isMandatory
          min={0}
          max={100}
        />
        <Input
          label="Max Score (0–100)"
          type="number"
          value={String(band.maxScore)}
          onChange={(e) => {
            const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
            onChange({ maxScore: v });
          }}
          isMandatory
          min={0}
          max={100}
        />
      </div>
      <Input
        label="Label"
        value={band.label}
        onChange={(e) => onChange({ label: e.target.value })}
        isMandatory
        placeholder="e.g., Meets Requirement"
      />
      <Input
        label="Description (Optional)"
        variant="textarea"
        rows={2}
        value={band.description}
        onChange={(e) => onChange({ description: e.target.value })}
        placeholder="Describe what evidence characterizes this score band."
      />
    </div>
  );
}

function SortableQualificationCard({
  index,
  qualification,
  maxWeight,
  onChange,
  onRemove,
}: {
  index: number;
  qualification: QualificationInput;
  maxWeight: number;
  onChange: (updates: Partial<QualificationInput>) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: qualification.localId });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={isDragging ? "opacity-80" : ""}
    >
      <QualificationCard
        index={index}
        qualification={qualification}
        maxWeight={maxWeight}
        onChange={onChange}
        onRemove={onRemove}
        dragHandleProps={{ ...attributes, ...listeners }}
      />
    </div>
  );
}
