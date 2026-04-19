"use client";

import { createJob, getJobBySlug, updateJob, deleteJob } from "@/server/job";
import { useEffect, useMemo, useRef, useState } from "react";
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
import Separator from "../layout/separator";
import { Switch } from "../buttons/switch";
import {
  ANALYSIS_PROMPT_TEMPLATE_PLACEHOLDER_LABELS,
  autocorrectAnalysisPromptTemplatePlaceholdersDetailed,
  type AnalysisPromptPlaceholderCorrection,
  DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
  DEFAULT_ANALYSIS_PROMPT_TEMPLATE_NAME,
  DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
  ensureAnalysisPromptTemplateSet,
  organizeAnalysisPromptTemplate,
  type AnalysisPromptTemplateItem,
  normalizeAnalysisPromptTemplate,
} from "@/lib/analysis-prompt-template";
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

type PromptTemplateInput = AnalysisPromptTemplateItem;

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

type FetchedJob = {
  passingScore?: number | null;
  aiPromptTemplate?: string | null;
  aiPromptTemplateDraft?: string | null;
  aiPromptTemplates?: PromptTemplateInput[] | null;
  activeAiPromptTemplateId?: string | null;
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
    analysisPromptTemplate: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
    analysisPromptTemplateDraft: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
    analysisPromptTemplates: [
      {
        id: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
        name: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_NAME,
        template: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
      },
    ] as PromptTemplateInput[],
    activeAnalysisPromptTemplateId: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
    selectedAnalysisPromptTemplateId: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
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
  const [isAiPromptTemplatesCollapsed, setIsAiPromptTemplatesCollapsed] = useState(true);
  const [placeholderSuggestions, setPlaceholderSuggestions] = useState<string[]>([]);
  const [isPlaceholderSuggestionOpen, setIsPlaceholderSuggestionOpen] = useState(false);
  const [activePlaceholderSuggestionIndex, setActivePlaceholderSuggestionIndex] = useState(0);
  const [placeholderSuggestionRange, setPlaceholderSuggestionRange] = useState<{
    start: number;
    end: number;
  } | null>(null);

  const templateEditorTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const templateEditorHighlightRef = useRef<HTMLDivElement | null>(null);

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

          const promptSet = ensureAnalysisPromptTemplateSet({
            templates: fetchedJob.aiPromptTemplates,
            activeTemplateId: fetchedJob.activeAiPromptTemplateId,
            fallbackTemplate: fetchedJob.aiPromptTemplate,
          });

          const selectedPromptTemplateId =
            promptSet.activeTemplateId || DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID;
          const selectedPromptTemplate =
            promptSet.templates.find(
              (template) => template.id === selectedPromptTemplateId,
            ) || promptSet.templates[0];

          const mappedData = {
            title: result.job.title || "",
            description: result.job.description || "",
            analysisPromptTemplate: promptSet.activeTemplate,
            analysisPromptTemplateDraft: selectedPromptTemplate?.template || promptSet.activeTemplate,
            analysisPromptTemplates: promptSet.templates,
            activeAnalysisPromptTemplateId: promptSet.activeTemplateId,
            selectedAnalysisPromptTemplateId: selectedPromptTemplateId,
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

  const syncTemplateEditorScroll = () => {
    if (!templateEditorTextareaRef.current || !templateEditorHighlightRef.current) {
      return;
    }

    templateEditorHighlightRef.current.scrollTop =
      templateEditorTextareaRef.current.scrollTop;
    templateEditorHighlightRef.current.scrollLeft =
      templateEditorTextareaRef.current.scrollLeft;
  };

  const closePlaceholderSuggestions = () => {
    setIsPlaceholderSuggestionOpen(false);
    setPlaceholderSuggestions([]);
    setActivePlaceholderSuggestionIndex(0);
    setPlaceholderSuggestionRange(null);
  };

  const updateSelectedPromptTemplateContent = (content: string) => {
    setFormData((prev) => {
      const selectedId = prev.selectedAnalysisPromptTemplateId;
      const nextTemplates = prev.analysisPromptTemplates.map((template) =>
        template.id === selectedId
          ? {
              ...template,
              template: content,
            }
          : template,
      );

      const next = {
        ...prev,
        analysisPromptTemplateDraft: content,
        analysisPromptTemplates: nextTemplates,
      };

      if (selectedId === prev.activeAnalysisPromptTemplateId) {
        next.analysisPromptTemplate = content;
      }

      return next;
    });
  };

  const updatePlaceholderSuggestions = (content: string, cursorPosition: number) => {
    const beforeCursor = content.slice(0, cursorPosition);
    const partial = beforeCursor.match(/\{\{[a-zA-Z0-9_]*$/);

    if (!partial) {
      closePlaceholderSuggestions();
      return;
    }

    const typed = partial[0].slice(2).toLowerCase();
    const filtered = ANALYSIS_PROMPT_TEMPLATE_PLACEHOLDER_LABELS.filter((token) =>
      token.slice(2, -2).toLowerCase().startsWith(typed),
    );

    if (filtered.length === 0) {
      closePlaceholderSuggestions();
      return;
    }

    setPlaceholderSuggestions(filtered);
    setActivePlaceholderSuggestionIndex(0);
    setIsPlaceholderSuggestionOpen(true);
    setPlaceholderSuggestionRange({
      start: cursorPosition - partial[0].length,
      end: cursorPosition,
    });
  };

  const adjustCursorForPlaceholderCorrections = (
    cursorPosition: number,
    corrections: AnalysisPromptPlaceholderCorrection[],
  ) => {
    let adjustedCursor = cursorPosition;

    for (const correction of corrections) {
      const originalLength = correction.end - correction.start;
      const delta = correction.replacement.length - originalLength;

      if (correction.end <= adjustedCursor) {
        adjustedCursor += delta;
        continue;
      }

      if (correction.start < adjustedCursor) {
        adjustedCursor = correction.start + correction.replacement.length;
      }
    }

    return Math.max(0, adjustedCursor);
  };

  const applyPlaceholderSuggestion = (token: string) => {
    if (!placeholderSuggestionRange) return;

    const current = formData.analysisPromptTemplateDraft;
    const nextValue =
      current.slice(0, placeholderSuggestionRange.start) +
      token +
      current.slice(placeholderSuggestionRange.end);

    updateSelectedPromptTemplateContent(nextValue);
    closePlaceholderSuggestions();

    const nextCursor = placeholderSuggestionRange.start + token.length;
    requestAnimationFrame(() => {
      if (!templateEditorTextareaRef.current) return;
      templateEditorTextareaRef.current.focus();
      templateEditorTextareaRef.current.setSelectionRange(nextCursor, nextCursor);
      updatePlaceholderSuggestions(nextValue, nextCursor);
    });
  };

  const handleTemplateEditorKeyDown = (
    event: React.KeyboardEvent<HTMLTextAreaElement>,
  ) => {
    if (!isPlaceholderSuggestionOpen || placeholderSuggestions.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActivePlaceholderSuggestionIndex((prev) =>
        prev + 1 >= placeholderSuggestions.length ? 0 : prev + 1,
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActivePlaceholderSuggestionIndex((prev) =>
        prev - 1 < 0 ? placeholderSuggestions.length - 1 : prev - 1,
      );
      return;
    }

    if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      applyPlaceholderSuggestion(
        placeholderSuggestions[
          Math.max(0, Math.min(activePlaceholderSuggestionIndex, placeholderSuggestions.length - 1))
        ],
      );
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      closePlaceholderSuggestions();
    }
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

    if (name === "analysisPromptTemplateDraft") {
      const textarea = e.target as HTMLTextAreaElement;
      const cursorPosition = textarea.selectionStart ?? value.length;
      const { template: correctedTemplate, corrections } =
        autocorrectAnalysisPromptTemplatePlaceholdersDetailed(value);
      const nextCursorPosition = adjustCursorForPlaceholderCorrections(
        cursorPosition,
        corrections,
      );

      updateSelectedPromptTemplateContent(correctedTemplate);
      updatePlaceholderSuggestions(correctedTemplate, nextCursorPosition);

      if (correctedTemplate !== value) {
        requestAnimationFrame(() => {
          if (!templateEditorTextareaRef.current) return;
          templateEditorTextareaRef.current.setSelectionRange(
            nextCursorPosition,
            nextCursorPosition,
          );
        });
      }

      syncTemplateEditorScroll();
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
    isQualificationWeightValid;

  const selectedPromptTemplate = useMemo(
    () =>
      formData.analysisPromptTemplates.find(
        (template) => template.id === formData.selectedAnalysisPromptTemplateId,
      ) || formData.analysisPromptTemplates[0],
    [formData.analysisPromptTemplates, formData.selectedAnalysisPromptTemplateId],
  );

  const activePromptTemplate = useMemo(
    () =>
      formData.analysisPromptTemplates.find(
        (template) => template.id === formData.activeAnalysisPromptTemplateId,
      ) || formData.analysisPromptTemplates[0],
    [formData.analysisPromptTemplates, formData.activeAnalysisPromptTemplateId],
  );

  const highlightedPromptTemplateMarkup = useMemo(
    () => buildPromptTemplateHighlightedHtml(formData.analysisPromptTemplateDraft),
    [formData.analysisPromptTemplateDraft],
  );

  const isUsingDefaultSelectedPromptTemplate =
    normalizeAnalysisPromptTemplate(selectedPromptTemplate?.template) ===
    DEFAULT_ANALYSIS_PROMPT_TEMPLATE;

  const isUsingDefaultActivePromptTemplate =
    normalizeAnalysisPromptTemplate(activePromptTemplate?.template) ===
      DEFAULT_ANALYSIS_PROMPT_TEMPLATE &&
    (activePromptTemplate?.id || "") === DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID;

  const hasUnsavedChanges = isEditMode
    ? JSON.stringify(formData) !== JSON.stringify(originalData)
    : formData.title !== "" ||
      formData.description !== "" ||
      formData.activeAnalysisPromptTemplateId !==
        DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID ||
      formData.analysisPromptTemplates.length > 1 ||
      formData.analysisPromptTemplates.some((template) => {
        if (template.id !== DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID) {
          return true;
        }

        return (
          normalizeAnalysisPromptTemplate(template.template) !==
            DEFAULT_ANALYSIS_PROMPT_TEMPLATE ||
          template.name.trim() !== DEFAULT_ANALYSIS_PROMPT_TEMPLATE_NAME
        );
      }) ||
      formData.qualifications.length > 0 ||
      formData.postingRequirements.length > 0;

  useEffect(() => {
    closePlaceholderSuggestions();
  }, [formData.selectedAnalysisPromptTemplateId, isAiPromptTemplatesCollapsed]);

  useEffect(() => {
    syncTemplateEditorScroll();
  }, [formData.analysisPromptTemplateDraft]);

  const handleSelectPromptTemplate = (templateId: string) => {
    setFormData((prev) => ({
      ...prev,
      selectedAnalysisPromptTemplateId: templateId,
      analysisPromptTemplateDraft:
        prev.analysisPromptTemplates.find((template) => template.id === templateId)
          ?.template || prev.analysisPromptTemplateDraft,
    }));
    closePlaceholderSuggestions();
  };

  const handleUpdateSelectedPromptTemplateName = (value: string) => {
    setFormData((prev) => ({
      ...prev,
      analysisPromptTemplates: prev.analysisPromptTemplates.map((template) =>
        template.id === prev.selectedAnalysisPromptTemplateId
          ? {
              ...template,
              name: value,
            }
          : template,
      ),
    }));
  };

  const handleSetActivePromptTemplate = (templateId: string) => {
    setFormData((prev) => ({
      ...prev,
      activeAnalysisPromptTemplateId: templateId,
      analysisPromptTemplate:
        prev.analysisPromptTemplates.find((template) => template.id === templateId)
          ?.template || prev.analysisPromptTemplate,
    }));
  };

  const handleAddPromptTemplate = () => {
    const id = crypto.randomUUID();
    const nextTemplate: PromptTemplateInput = {
      id,
      name: `Template ${formData.analysisPromptTemplates.length + 1}`,
      template: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
    };

    setFormData((prev) => ({
      ...prev,
      analysisPromptTemplates: [...prev.analysisPromptTemplates, nextTemplate],
      selectedAnalysisPromptTemplateId: id,
      analysisPromptTemplateDraft: nextTemplate.template,
    }));
    closePlaceholderSuggestions();
  };

  const handleDeletePromptTemplate = (templateId: string) => {
    if (templateId === DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID) {
      setError("Default template cannot be deleted.");
      return;
    }

    setFormData((prev) => {
      const nextTemplates = prev.analysisPromptTemplates.filter(
        (template) => template.id !== templateId,
      );

      if (nextTemplates.length === 0) {
        return prev;
      }

      const nextActiveTemplateId =
        prev.activeAnalysisPromptTemplateId === templateId
          ? (nextTemplates.find(
              (template) => template.id === DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
            )?.id || nextTemplates[0].id)
          : prev.activeAnalysisPromptTemplateId;

      const nextSelectedTemplateId =
        prev.selectedAnalysisPromptTemplateId === templateId
          ? nextActiveTemplateId
          : prev.selectedAnalysisPromptTemplateId;

      const nextActiveTemplate =
        nextTemplates.find((template) => template.id === nextActiveTemplateId) ||
        nextTemplates[0];
      const nextSelectedTemplate =
        nextTemplates.find((template) => template.id === nextSelectedTemplateId) ||
        nextActiveTemplate;

      return {
        ...prev,
        analysisPromptTemplates: nextTemplates,
        activeAnalysisPromptTemplateId: nextActiveTemplate.id,
        selectedAnalysisPromptTemplateId: nextSelectedTemplate.id,
        analysisPromptTemplate: nextActiveTemplate.template,
        analysisPromptTemplateDraft: nextSelectedTemplate.template,
      };
    });
    closePlaceholderSuggestions();
  };

  const handleResetSelectedPromptTemplate = () => {
    setFormData((prev) => {
      const selectedId = prev.selectedAnalysisPromptTemplateId;
      const nextTemplates = prev.analysisPromptTemplates.map((template) => {
        if (template.id !== selectedId) return template;

        return {
          ...template,
          name:
            template.id === DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID
              ? DEFAULT_ANALYSIS_PROMPT_TEMPLATE_NAME
              : template.name,
          template: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
        };
      });

      return {
        ...prev,
        analysisPromptTemplates: nextTemplates,
        analysisPromptTemplateDraft: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
        analysisPromptTemplate:
          selectedId === prev.activeAnalysisPromptTemplateId
            ? DEFAULT_ANALYSIS_PROMPT_TEMPLATE
            : prev.analysisPromptTemplate,
      };
    });
    closePlaceholderSuggestions();
  };

  const handleOrganizeSelectedPromptTemplate = () => {
    const organized = organizeAnalysisPromptTemplate(
      formData.analysisPromptTemplateDraft,
    );

    if (organized !== formData.analysisPromptTemplateDraft) {
      updateSelectedPromptTemplateContent(organized);
    }
  };

  const handleResetActivePromptTemplate = () => {
    setFormData((prev) => {
      let hasDefaultTemplate = false;

      const nextTemplates = prev.analysisPromptTemplates.map((template) => {
        if (template.id !== DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID) return template;

        hasDefaultTemplate = true;
        return {
          id: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
          name: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_NAME,
          template: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
        };
      });

      const withDefault = hasDefaultTemplate
        ? nextTemplates
        : [
            {
              id: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
              name: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_NAME,
              template: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
            },
            ...nextTemplates,
          ];

      return {
        ...prev,
        analysisPromptTemplates: withDefault,
        activeAnalysisPromptTemplateId: DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
        analysisPromptTemplate: DEFAULT_ANALYSIS_PROMPT_TEMPLATE,
        selectedAnalysisPromptTemplateId:
          prev.selectedAnalysisPromptTemplateId || DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID,
        analysisPromptTemplateDraft:
          prev.selectedAnalysisPromptTemplateId === DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID
            ? DEFAULT_ANALYSIS_PROMPT_TEMPLATE
            : prev.analysisPromptTemplateDraft,
      };
    });
  };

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
        formData.analysisPromptTemplate,
        formData.analysisPromptTemplateDraft,
        formData.analysisPromptTemplates.map((template) => ({
          id: template.id,
          name: template.name,
          template: template.template,
        })),
        formData.activeAnalysisPromptTemplateId,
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
        postingRequirements: buildPostingRequirementsPayload(),
        applicationFormSchema: buildApplicationFormSchemaPayload(),
        analysisPromptTemplate: formData.analysisPromptTemplate,
        analysisPromptTemplateDraft: formData.analysisPromptTemplateDraft,
        analysisPromptTemplates: formData.analysisPromptTemplates.map((template) => ({
          id: template.id,
          name: template.name,
          template: template.template,
        })),
        activeAnalysisPromptTemplateId: formData.activeAnalysisPromptTemplateId,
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
        <button
          type="button"
          className="w-full flex items-start gap-2 rounded-lg px-2 py-2 text-left hover:bg-slate-50 transition-colors"
          aria-label={isQualificationsCollapsed ? "Expand qualifications" : "Collapse qualifications"}
          onClick={() => setIsQualificationsCollapsed((prev) => !prev)}
        >
          <span className="text-slate-500 mt-1">
            {isQualificationsCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
          <div>
            <h3 className="text-lg font-semibold">Qualifications (Scoring Traits)</h3>
            <p className="text-sm text-gray-600">
              Weighted traits used for SAW ranking. Keep this separate from document submission requirements.
            </p>
          </div>
        </button>

        {!isQualificationsCollapsed && (
          <>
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
          </>
        )}
      </div>

      <Separator />

      <div className="flex flex-col gap-4">
        <button
          type="button"
          className="w-full flex items-start gap-2 rounded-lg px-2 py-2 text-left hover:bg-slate-50 transition-colors"
          aria-label={isRequirementsCollapsed ? "Expand requirements" : "Collapse requirements"}
          onClick={() => setIsRequirementsCollapsed((prev) => !prev)}
        >
          <span className="text-slate-500 mt-1">
            {isRequirementsCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
          <div>
            <h3 className="text-lg font-semibold">Job Requirements</h3>
            <p className="text-sm text-gray-600">
              Add role-specific submission requirements with description.
            </p>
          </div>
        </button>

        {!isRequirementsCollapsed && (
          <>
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
          </>
        )}
      </div>

      <Separator />

      <div className="flex flex-col gap-4">
        <button
          type="button"
          className="w-full flex items-start gap-2 rounded-lg px-2 py-2 text-left hover:bg-slate-50 transition-colors"
          aria-label={isApplicationBuilderCollapsed ? "Expand application form builder" : "Collapse application form builder"}
          onClick={() => setIsApplicationBuilderCollapsed((prev) => !prev)}
        >
          <span className="text-slate-500 mt-1">
            {isApplicationBuilderCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
          <div>
            <h3 className="text-lg font-semibold">Application Form Builder</h3>
            <p className="text-sm text-gray-600">
              Define dynamic groups (pages) and fields for applicants.
            </p>
          </div>
        </button>

        {!isApplicationBuilderCollapsed && (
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
        )}
      </div>

      {hasInvalidApplicationFormGroups && (
        <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium">
          Application Form Builder must contain at least one valid group with form items.
        </div>
      )}

      <div className="flex flex-col gap-3">
        <button
          type="button"
          className="w-full flex items-start gap-2 rounded-lg border border-slate-700 bg-black px-4 py-3 text-left transition-colors hover:bg-slate-950"
          aria-label={isAiPromptTemplatesCollapsed ? "Expand AI prompt templates" : "Collapse AI prompt templates"}
          onClick={() => setIsAiPromptTemplatesCollapsed((prev) => !prev)}
        >
          <span className="text-slate-300 mt-1">
            {isAiPromptTemplatesCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
          <div>
            <h3 className="text-lg font-semibold text-slate-100">AI Analysis Prompt Template</h3>
            <p className="text-sm text-slate-300">
              Similar to email templates: edit selected template on the left, choose active template on the right.
            </p>
          </div>
        </button>

        {!isAiPromptTemplatesCollapsed && (
          <div className="flex flex-col gap-3 rounded-lg border border-slate-700 p-4 bg-black">
            <div className="flex items-center justify-end">
              <Button
                type="button"
                variant="outlined"
                size="sm"
                onClick={handleResetActivePromptTemplate}
                disabled={isUsingDefaultActivePromptTemplate}
              >
                Reset Active To Default
              </Button>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[2fr_1fr] gap-3">
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-200">Template Editor</span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outlined"
                      size="sm"
                      onClick={handleOrganizeSelectedPromptTemplate}
                    >
                      Organize
                    </Button>
                    <Button
                      type="button"
                      variant="outlined"
                      size="sm"
                      onClick={handleResetSelectedPromptTemplate}
                      disabled={isUsingDefaultSelectedPromptTemplate}
                    >
                      Reset Selected
                    </Button>
                  </div>
                </div>

                <Input
                  label="Template Name"
                  value={selectedPromptTemplate?.name || ""}
                  onChange={(event) =>
                    handleUpdateSelectedPromptTemplateName(event.target.value)
                  }
                  className="w-full"
                />

                <div className="relative">
                  <div
                    ref={templateEditorHighlightRef}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 overflow-auto rounded-lg border border-slate-700 bg-slate-950 px-3 py-3 font-mono text-xs leading-6 text-slate-100 whitespace-pre-wrap break-words"
                  >
                    <div
                      dangerouslySetInnerHTML={{
                        __html: highlightedPromptTemplateMarkup,
                      }}
                    />
                  </div>

                  <textarea
                    ref={templateEditorTextareaRef}
                    id="analysisPromptTemplateDraft"
                    name="analysisPromptTemplateDraft"
                    rows={18}
                    value={formData.analysisPromptTemplateDraft}
                    onChange={handleInputChange}
                    onKeyDown={handleTemplateEditorKeyDown}
                    onKeyUp={(event) => {
                      if (["ArrowUp", "ArrowDown", "Enter", "Tab", "Escape"].includes(event.key)) {
                        return;
                      }

                      const cursorPosition =
                        event.currentTarget.selectionStart ??
                        event.currentTarget.value.length;
                      updatePlaceholderSuggestions(
                        event.currentTarget.value,
                        cursorPosition,
                      );
                    }}
                    onSelect={(event) => {
                      const cursorPosition =
                        event.currentTarget.selectionStart ??
                        event.currentTarget.value.length;
                      updatePlaceholderSuggestions(
                        event.currentTarget.value,
                        cursorPosition,
                      );
                    }}
                    onClick={(event) => {
                      const cursorPosition =
                        event.currentTarget.selectionStart ??
                        event.currentTarget.value.length;
                      updatePlaceholderSuggestions(
                        event.currentTarget.value,
                        cursorPosition,
                      );
                    }}
                    onBlur={() => {
                      handleOrganizeSelectedPromptTemplate();

                      setTimeout(() => {
                        closePlaceholderSuggestions();
                      }, 100);
                    }}
                    onScroll={syncTemplateEditorScroll}
                    spellCheck={false}
                    className="relative z-10 w-full rounded-lg border border-slate-700 bg-transparent px-3 py-3 font-mono text-xs leading-6 text-transparent caret-slate-100 selection:bg-cyan-500/30 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  />

                  {isPlaceholderSuggestionOpen &&
                    placeholderSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded-lg border border-slate-700 bg-slate-900 shadow-xl">
                        <p className="border-b border-slate-700 px-3 py-2 text-[11px] uppercase tracking-wide text-slate-400">
                          Placeholder Suggestions (Enter to insert)
                        </p>
                        <div className="max-h-44 overflow-y-auto p-1">
                          {placeholderSuggestions.map((token, index) => {
                            const isActive =
                              index === activePlaceholderSuggestionIndex;

                            return (
                              <button
                                key={token}
                                type="button"
                                onMouseDown={(event) => event.preventDefault()}
                                onClick={() => applyPlaceholderSuggestion(token)}
                                className={`flex w-full items-center justify-between rounded-md px-2 py-2 text-left text-xs ${
                                  isActive
                                    ? "bg-cyan-500/20 text-cyan-200"
                                    : "text-slate-200 hover:bg-slate-800"
                                }`}
                              >
                                <span className="font-mono">{token}</span>
                                <span className="text-[10px] text-slate-400">
                                  Placeholder
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                </div>

                <p className="text-[11px] text-slate-400">
                  Type <span className="font-mono text-cyan-300">{"{{job"}</span> to trigger autocomplete. Placeholder typos auto-correct while typing, and Organize formats the JSON block.
                </p>
              </div>

              <div className="flex flex-col gap-2 rounded-lg border border-slate-700 bg-slate-950 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-300">
                    Select Template
                  </p>
                  <Button
                    type="button"
                    variant="outlined"
                    size="sm"
                    onClick={handleAddPromptTemplate}
                  >
                    Add
                  </Button>
                </div>

                <div className="max-h-[30rem] overflow-y-auto space-y-2 pr-1">
                  {formData.analysisPromptTemplates.map((template) => {
                    const isSelected =
                      template.id === formData.selectedAnalysisPromptTemplateId;
                    const isActive =
                      template.id === formData.activeAnalysisPromptTemplateId;

                    return (
                      <div
                        key={template.id}
                        className={`rounded-md border px-3 py-2 ${
                          isSelected
                            ? "border-cyan-500 bg-slate-900"
                            : "border-slate-700 bg-slate-950"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectPromptTemplate(template.id)}
                            className="text-left flex-1"
                          >
                            <p className="text-sm font-semibold text-slate-100">
                              {template.name || "Untitled Template"}
                            </p>
                            <p className="mt-1 text-xs text-slate-400 line-clamp-2">
                              {template.template.split("\n")[0] || "No prompt content"}
                            </p>
                          </button>

                          <Button
                            type="button"
                            variant="outlined"
                            size="sm"
                            onClick={() => handleSetActivePromptTemplate(template.id)}
                            disabled={isActive}
                          >
                            {isActive ? "Active" : "Set Active"}
                          </Button>

                          <Button
                            type="button"
                            variant="outlined"
                            size="sm"
                            onClick={() => handleDeletePromptTemplate(template.id)}
                            disabled={template.id === DEFAULT_ANALYSIS_PROMPT_TEMPLATE_ID}
                            className="text-red-600 border-red-200 hover:bg-red-50 disabled:text-slate-400 disabled:border-slate-200"
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-950 p-3">
              <p className="text-[11px] uppercase tracking-wide text-slate-400">
                Placeholders
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {ANALYSIS_PROMPT_TEMPLATE_PLACEHOLDER_LABELS.map((token) => (
                  <PromptTokenPill key={token} token={token} />
                ))}
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                Braces are highlighted separately for easier scanning.
              </p>
            </div>

            <p className="text-[11px] text-slate-400">
              Note: OCR prompt in extractTextFromURL remains static by design. Analysis prompt above is dynamic.
            </p>
          </div>
        )}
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

function escapePromptEditorHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function buildPromptTemplateHighlightedHtml(template: string) {
  if (!template) {
    return "&nbsp;";
  }

  const pattern = /\{\{([a-zA-Z0-9_]+)\}\}/g;
  let result = "";
  let cursor = 0;
  let match = pattern.exec(template);

  while (match) {
    if (match.index > cursor) {
      result += escapePromptEditorHtml(template.slice(cursor, match.index));
    }

    result += `<span class="text-violet-400">{{</span><span class="text-cyan-300">${escapePromptEditorHtml(match[1])}</span><span class="text-violet-400">}}</span>`;

    cursor = match.index + match[0].length;
    match = pattern.exec(template);
  }

  if (cursor < template.length) {
    result += escapePromptEditorHtml(template.slice(cursor));
  }

  return result;
}

function PromptTokenPill({ token }: { token: string }) {
  const trimmed = token.trim();
  const hasBraces = trimmed.startsWith("{{") && trimmed.endsWith("}}");
  const inner = hasBraces ? trimmed.slice(2, -2) : trimmed;

  return (
    <span className="inline-flex items-center rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px]">
      <span className="text-violet-400">{"{{"}</span>
      <span className="text-cyan-300">{inner}</span>
      <span className="text-violet-400">{"}}"}</span>
    </span>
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
