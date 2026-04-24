"use client";

import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/buttons/button";
import { Switch } from "@/components/buttons/switch";
import { Input } from "@/components/forms/input";
import type {
  ApplicationFormFieldType,
  ApplicationFormGroup,
  ApplicationFormItem,
} from "@/types/application-form";
import { ChevronDown, ChevronRight, Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

type ApplicationFormBuilderProps = {
  groups: ApplicationFormGroup[];
  onChange: (groups: ApplicationFormGroup[]) => void;
  requirementOptions?: string[];
};

const LOCKED_NAME_FIELD_KEYS = new Set(["first_name", "middle_initial", "last_name"]);
const PRIMARY_CONTACT_FIELD_KEYS = new Set(["email", "phone"]);
const PROTECTED_PRIMARY_FIELD_KEYS = new Set([
  "first_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
]);
const FIRST_GROUP_FIXED_FIELD_ORDER = [
  "first_name",
  "middle_initial",
  "last_name",
  "email",
  "phone",
] as const;

const PRIMARY_CONTACT_ALIAS_MAP: Record<string, "email" | "phone"> = {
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

const FIELD_TYPE_OPTIONS: { value: ApplicationFormFieldType; label: string }[] = [
  { value: "text", label: "Short Answer" },
  { value: "textarea", label: "Long Answer" },
  { value: "radio", label: "Single Choice" },
  { value: "consent", label: "Consent Checkbox" },
  { value: "multiCheckbox", label: "Multiple Choice" },
];

function createEmptyItem(): ApplicationFormItem {
  return {
    id: crypto.randomUUID(),
    label: "",
    fieldKey: "",
    type: "text",
    isEnabled: true,
    isMandatory: true,
    description: "",
    placeholder: "",
    aiIndicators: [],
    options: [],
    allowOther: false,
    autoFillEnabled: false,
    autoFillRequirementName: "",
  };
}

function createEmptyGroup(order: number): ApplicationFormGroup {
  return {
    id: crypto.randomUUID(),
    title: "",
    description: "",
    pageTitle: "",
    order,
    items: [createEmptyItem()],
  };
}

function normalizeFieldKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\s-]/g, "")
    .replace(/[\s-]+/g, "_");
}

function canonicalizePrimaryContactFieldKey(value: string): string {
  const normalized = normalizeFieldKey(value);
  return PRIMARY_CONTACT_ALIAS_MAP[normalized] || normalized;
}

function getItemFieldKey(item: ApplicationFormItem): string {
  return canonicalizePrimaryContactFieldKey(item.fieldKey || item.label || "");
}

function getVisibleOptions(item: ApplicationFormItem): string[] {
  return item.options && item.options.length > 0 ? item.options : ["", ""];
}

function reorderFirstGroupPrimaryFields(items: ApplicationFormItem[]): ApplicationFormItem[] {
  const fixedOrder: Map<string, number> = new Map(
    FIRST_GROUP_FIXED_FIELD_ORDER.map((fieldKey, index) => [fieldKey, index]),
  );

  return [...items].sort((a, b) => {
    const aKey = canonicalizePrimaryContactFieldKey(a.fieldKey || a.label || "");
    const bKey = canonicalizePrimaryContactFieldKey(b.fieldKey || b.label || "");
    const aOrder = fixedOrder.get(aKey);
    const bOrder = fixedOrder.get(bKey);

    if (aOrder === undefined && bOrder === undefined) return 0;
    if (aOrder === undefined) return 1;
    if (bOrder === undefined) return -1;
    return aOrder - bOrder;
  });
}

function parseOptionIndex(optionId: string | number): number {
  const marker = "-option-";
  const value = String(optionId);
  const markerIndex = value.lastIndexOf(marker);
  if (markerIndex < 0) return -1;

  const parsed = Number(value.slice(markerIndex + marker.length));
  return Number.isFinite(parsed) ? parsed : -1;
}

function SortableContainer({
  id,
  children,
}: {
  id: string;
  children: (dragHandleProps: React.ButtonHTMLAttributes<HTMLButtonElement>) => React.ReactNode;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.7 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      {children({
        ...attributes,
        ...listeners,
      })}
    </div>
  );
}

export function ApplicationFormBuilder({ groups, onChange, requirementOptions = [] }: ApplicationFormBuilderProps) {
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<string[]>([]);
  const [indicatorDraftByItemId, setIndicatorDraftByItemId] = useState<Record<string, string>>({});

  const availableRequirementOptions = Array.from(
    new Set(
      requirementOptions
        .map((option) => option.trim())
        .filter(Boolean),
    ),
  );

  const setGroups = (next: ApplicationFormGroup[]) => {
    const nextWithOrder = next.map((group, index) => {
      if (index !== 0) {
        return { ...group, order: index };
      }

      return {
        ...group,
        order: index,
        items: reorderFirstGroupPrimaryFields(group.items || []),
      };
    });

    onChange(nextWithOrder);
  };

  const addGroup = () => {
    setGroups([...groups, createEmptyGroup(groups.length)]);
  };

  const removeGroup = (groupId: string) => {
    if (groups.length <= 1) return;
    setCollapsedGroupIds((prev) => prev.filter((id) => id !== groupId));
    setGroups(groups.filter((group) => group.id !== groupId));
  };

  const updateGroup = (groupId: string, patch: Partial<ApplicationFormGroup>) => {
    setGroups(
      groups.map((group) =>
        group.id === groupId
          ? {
              ...group,
              ...patch,
            }
          : group,
      ),
    );
  };

  const addItem = (groupId: string) => {
    setGroups(
      groups.map((group) =>
        group.id === groupId
          ? {
              ...group,
              items: [...group.items, createEmptyItem()],
            }
          : group,
      ),
    );
  };

  const removeItem = (groupId: string, itemId: string, groupIndex: number) => {
    const group = groups.find((entry) => entry.id === groupId);
    const item = group?.items.find((entry) => entry.id === itemId);
    const itemKey = item ? getItemFieldKey(item) : "";

    if (groupIndex === 0 && PROTECTED_PRIMARY_FIELD_KEYS.has(itemKey)) {
      return;
    }

    setGroups(
      groups.map((group) => {
        if (group.id !== groupId) return group;
        const remaining = group.items.filter((item) => item.id !== itemId);
        return {
          ...group,
          items: remaining.length > 0 ? remaining : [createEmptyItem()],
        };
      }),
    );
  };

  const cloneItem = (groupId: string, itemId: string) => {
    setGroups(
      groups.map((group) => {
        if (group.id !== groupId) return group;

        const sourceIndex = group.items.findIndex((item) => item.id === itemId);
        if (sourceIndex < 0) return group;

        const sourceItem = group.items[sourceIndex];
        const clonedItem: ApplicationFormItem = {
          ...sourceItem,
          id: crypto.randomUUID(),
          fieldKey: sourceItem.fieldKey ? `${sourceItem.fieldKey}_copy` : "",
          options: sourceItem.options ? [...sourceItem.options] : [],
        };

        const nextItems = [...group.items];
        nextItems.splice(sourceIndex + 1, 0, clonedItem);

        return {
          ...group,
          items: nextItems,
        };
      }),
    );
  };

  const updateItem = (groupId: string, itemId: string, patch: Partial<ApplicationFormItem>) => {
    setGroups(
      groups.map((group) => {
        if (group.id !== groupId) return group;
        return {
          ...group,
          items: group.items.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  ...patch,
                }
              : item,
          ),
        };
      }),
    );
  };

  const addAiIndicator = (groupId: string, itemId: string) => {
    const draft = (indicatorDraftByItemId[itemId] || "").trim();
    if (!draft) return;

    const group = groups.find((entry) => entry.id === groupId);
    const item = group?.items.find((entry) => entry.id === itemId);
    const existingIndicators = Array.isArray(item?.aiIndicators) ? item.aiIndicators : [];

    if (existingIndicators.some((indicator) => indicator.toLowerCase() === draft.toLowerCase())) {
      setIndicatorDraftByItemId((prev) => ({ ...prev, [itemId]: "" }));
      return;
    }

    updateItem(groupId, itemId, {
      aiIndicators: [...existingIndicators, draft],
    });

    setIndicatorDraftByItemId((prev) => ({ ...prev, [itemId]: "" }));
  };

  const removeAiIndicator = (
    groupId: string,
    itemId: string,
    indicatorIndex: number,
  ) => {
    const group = groups.find((entry) => entry.id === groupId);
    const item = group?.items.find((entry) => entry.id === itemId);
    const existingIndicators = Array.isArray(item?.aiIndicators) ? item.aiIndicators : [];

    updateItem(groupId, itemId, {
      aiIndicators: existingIndicators.filter((_, index) => index !== indicatorIndex),
    });
  };

  const isGroupCollapsed = (groupId: string) => collapsedGroupIds.includes(groupId);

  const toggleGroupCollapse = (groupId: string) => {
    setCollapsedGroupIds((prev) =>
      prev.includes(groupId) ? prev.filter((id) => id !== groupId) : [...prev, groupId],
    );
  };

  const handleGroupDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;

    const oldIndex = groups.findIndex((group) => group.id === active.id);
    const newIndex = groups.findIndex((group) => group.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    setGroups(arrayMove(groups, oldIndex, newIndex));
  };

  const handleItemDragEnd = (groupId: string, { active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;

    const groupIndex = groups.findIndex((group) => group.id === groupId);
    const group = groups[groupIndex];
    if (!group) return;

    if (groupIndex === 0) {
      const activeItem = group.items.find((item) => item.id === active.id);
      const overItem = group.items.find((item) => item.id === over.id);
      const activeKey = activeItem ? getItemFieldKey(activeItem) : "";
      const overKey = overItem ? getItemFieldKey(overItem) : "";
      if (
        PROTECTED_PRIMARY_FIELD_KEYS.has(activeKey) ||
        PROTECTED_PRIMARY_FIELD_KEYS.has(overKey)
      ) {
        return;
      }
    }

    setGroups(
      groups.map((group) => {
        if (group.id !== groupId) return group;

        const oldIndex = group.items.findIndex((item) => item.id === active.id);
        const newIndex = group.items.findIndex((item) => item.id === over.id);
        if (oldIndex < 0 || newIndex < 0) return group;

        return {
          ...group,
          items: arrayMove(group.items, oldIndex, newIndex),
        };
      }),
    );
  };

  const handleOptionDragEnd = (groupId: string, itemId: string, { active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;

    setGroups(
      groups.map((group) => {
        if (group.id !== groupId) return group;

        return {
          ...group,
          items: group.items.map((item) => {
            if (item.id !== itemId) return item;

            const visibleOptions = getVisibleOptions(item);
            const oldIndex = parseOptionIndex(active.id);
            const newIndex = parseOptionIndex(over.id);
            if (oldIndex < 0 || newIndex < 0) return item;

            return {
              ...item,
              options: arrayMove(visibleOptions, oldIndex, newIndex),
            };
          }),
        };
      }),
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-lg font-semibold">Application Form Builder</h3>
        <p className="text-sm text-gray-600">
          Define dynamic groups (pages) and fields for applicants. Each field supports a required flag.
        </p>
        <p className="text-xs text-slate-500 mt-1">
          Group #1 keeps basic identity fields fixed in order. Names are always enabled.
        </p>
      </div>

      {groups.length === 0 && (
        <div className="text-sm text-gray-500 italic border border-dashed border-slate-300 rounded-lg p-6 text-center">
          No form groups yet. Add at least one group for dynamic applicant pages.
        </div>
      )}

      <DndContext collisionDetection={closestCenter} onDragEnd={handleGroupDragEnd}>
        <SortableContext items={groups.map((group) => group.id)} strategy={verticalListSortingStrategy}>
          <div className="flex flex-col gap-5">
            {groups.map((group, groupIndex) => {
              const collapsed = isGroupCollapsed(group.id);
              const groupTitle = group.title.trim() || "Untitled Group";
              const groupDescription = (group.description || "").trim();

              return (
                <SortableContainer key={group.id} id={group.id}>
                  {(groupDragHandleProps) => (
                    <div className="border border-slate-200 rounded-lg p-4 bg-white flex flex-col gap-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 flex-1">
                          <button
                            type="button"
                            className="text-slate-400 hover:text-slate-600 mt-1 cursor-grab active:cursor-grabbing"
                            aria-label="Drag group"
                            {...groupDragHandleProps}
                          >
                            <GripVertical className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            className="text-slate-500 hover:text-slate-700 mt-0.5"
                            aria-label={collapsed ? "Expand group" : "Collapse group"}
                            onClick={() => toggleGroupCollapse(group.id)}
                          >
                            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </button>

                          <div className="min-w-0">
                            <h4 className="font-semibold text-base">Group #{groupIndex + 1}: {groupTitle}</h4>
                            {collapsed && (
                              <p className="text-sm text-gray-600 mt-1">
                                {groupDescription || "No description"}
                              </p>
                            )}
                          </div>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          iconOnly
                          onClick={() => removeGroup(group.id)}
                          rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
                        />
                      </div>

                      {!collapsed && (
                        <>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <Input
                              label="Group Title"
                              value={group.title}
                              onChange={(e) => updateGroup(group.id, { title: e.target.value })}
                              isMandatory
                            />
                            <Input
                              label="Page Title (Optional)"
                              value={group.pageTitle || ""}
                              onChange={(e) => updateGroup(group.id, { pageTitle: e.target.value })}
                            />
                          </div>

                          <Input
                            label="Group Description (Optional)"
                            variant="textarea"
                            rows={2}
                            value={group.description || ""}
                            onChange={(e) => updateGroup(group.id, { description: e.target.value })}
                          />

                          <p className="text-sm font-medium">Form Items</p>

                          <DndContext
                            collisionDetection={closestCenter}
                            onDragEnd={(event) => handleItemDragEnd(group.id, event)}
                          >
                            <SortableContext
                              items={group.items.map((item) => item.id)}
                              strategy={verticalListSortingStrategy}
                            >
                              <div className="flex flex-col gap-4">
                                {group.items.map((item, itemIndex) => {
                                  const itemFieldKey = getItemFieldKey(item);
                                  const isLockedNameField =
                                    groupIndex === 0 && LOCKED_NAME_FIELD_KEYS.has(itemFieldKey);
                                  const isPrimaryContactField =
                                    groupIndex === 0 &&
                                    PRIMARY_CONTACT_FIELD_KEYS.has(itemFieldKey);
                                  const isProtectedPrimaryField =
                                    isLockedNameField || isPrimaryContactField;
                                  const isItemEnabled = item.isEnabled !== false;
                                  const aiIndicators = Array.isArray(item.aiIndicators)
                                    ? item.aiIndicators
                                    : [];

                                  const visibleOptions = getVisibleOptions(item);
                                  const optionIds = visibleOptions.map((_, optionIndex) => `${item.id}-option-${optionIndex}`);

                                  return (
                                    <SortableContainer key={item.id} id={item.id}>
                                      {(itemDragHandleProps) => (
                                        <div className={`border rounded-lg p-3 flex flex-col gap-3 ${
                                          isItemEnabled
                                            ? "border-slate-200 bg-slate-50"
                                            : "border-slate-300 bg-slate-100"
                                        }`}>
                                          <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                              <button
                                                type="button"
                                                className={`text-slate-400 hover:text-slate-600 ${
                                                  isProtectedPrimaryField
                                                    ? "cursor-not-allowed opacity-50"
                                                    : "cursor-grab active:cursor-grabbing"
                                                }`}
                                                aria-label="Drag item"
                                                {...(isProtectedPrimaryField ? {} : itemDragHandleProps)}
                                                disabled={isProtectedPrimaryField}
                                              >
                                                <GripVertical className="w-4 h-4" />
                                              </button>
                                              <p className="text-sm font-semibold">Item #{itemIndex + 1}</p>
                                            </div>
                                            <div className="flex items-center gap-3">
                                              <div className="flex items-center gap-2">
                                                <span className="text-xs font-medium text-slate-600">
                                                  {isLockedNameField ? "Always On" : (isItemEnabled ? "Enabled" : "Disabled")}
                                                </span>
                                                <Switch
                                                  checked={isLockedNameField ? true : isItemEnabled}
                                                  disabled={isLockedNameField}
                                                  onChange={(checked) =>
                                                    updateItem(group.id, item.id, {
                                                      isEnabled: checked,
                                                    })
                                                  }
                                                />
                                              </div>

                                              <div className="flex items-center gap-1">
                                              <Button
                                                type="button"
                                                variant="ghost"
                                                onClick={() => cloneItem(group.id, item.id)}
                                                rightIcon={<Copy className="w-4 h-4" />}
                                                disabled={isProtectedPrimaryField}
                                              >
                                                Clone
                                              </Button>
                                              <Button
                                                type="button"
                                                variant="ghost"
                                                iconOnly
                                                onClick={() => removeItem(group.id, item.id, groupIndex)}
                                                rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
                                                disabled={isProtectedPrimaryField}
                                              />
                                              </div>
                                            </div>
                                          </div>

                                          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                            <Input
                                              label={item.type === "consent" ? "Consent Label" : "Label"}
                                              value={item.label}
                                              onChange={(e) => updateItem(group.id, item.id, { label: e.target.value })}
                                              isMandatory
                                            />
                                            <Input
                                              label="Field Key (Internal)"
                                              value={item.fieldKey}
                                              onChange={(e) => updateItem(group.id, item.id, { fieldKey: e.target.value })}
                                              disabled={isProtectedPrimaryField}
                                            />
                                            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
                                              Type
                                              <select
                                                value={item.type}
                                                onChange={(e) => {
                                                  const nextType = e.target.value as ApplicationFormFieldType;
                                                  const needsOptions = nextType === "radio" || nextType === "multiCheckbox";
                                                  updateItem(group.id, item.id, {
                                                    type: nextType,
                                                    options: needsOptions
                                                      ? item.options && item.options.length > 0
                                                        ? item.options
                                                        : ["", ""]
                                                      : item.options,
                                                    allowOther: needsOptions ? Boolean(item.allowOther) : false,
                                                    autoFillEnabled:
                                                      nextType === "consent"
                                                        ? false
                                                        : Boolean(item.autoFillEnabled),
                                                    autoFillRequirementName:
                                                      nextType === "consent"
                                                        ? undefined
                                                        : item.autoFillRequirementName || "",
                                                  });
                                                }}
                                                className="border border-slate-300 rounded px-3 py-2"
                                                disabled={isProtectedPrimaryField}
                                              >
                                                {FIELD_TYPE_OPTIONS.map((option) => (
                                                  <option key={option.value} value={option.value}>
                                                    {option.label}
                                                  </option>
                                                ))}
                                              </select>
                                            </label>
                                          </div>

                                          <p className="text-xs text-gray-500">
                                            Field key is an internal identifier used by the system and API; applicants do not see it. If left blank, it will be auto-generated from the label.
                                          </p>

                                          {isLockedNameField && (
                                            <p className="text-xs text-amber-700">
                                              This Name field is protected in Group #1. It is always enabled and cannot be deleted.
                                            </p>
                                          )}
                                          {isPrimaryContactField && (
                                            <p className="text-xs text-slate-600">
                                              Contact fields stay in the fixed order and can be toggled using the switch on this card.
                                            </p>
                                          )}

                                          {item.type !== "consent" && (
                                            <div className="flex flex-col gap-2 rounded-md border border-slate-200 p-3 bg-white">
                                              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                                                <input
                                                  type="checkbox"
                                                  checked={Boolean(item.autoFillEnabled)}
                                                  onChange={(e) =>
                                                    updateItem(group.id, item.id, {
                                                      autoFillEnabled: e.target.checked,
                                                    })
                                                  }
                                                />
                                                Auto-fill from extracted document data
                                              </label>

                                              {item.autoFillEnabled && (
                                                <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
                                                  Source Requirement (Required)
                                                  <select
                                                    value={item.autoFillRequirementName || ""}
                                                    onChange={(e) =>
                                                      updateItem(group.id, item.id, {
                                                        autoFillRequirementName: e.target.value,
                                                      })
                                                    }
                                                    className="border border-slate-300 rounded px-3 py-2"
                                                    required
                                                  >
                                                    <option value="" disabled>
                                                      Select source requirement
                                                    </option>
                                                    {availableRequirementOptions.map((option) => (
                                                      <option key={option} value={option}>
                                                        {option}
                                                      </option>
                                                    ))}
                                                  </select>
                                                </label>
                                              )}
                                            </div>
                                          )}

                                          {item.type === "consent" && (
                                            <Input
                                              label="Consent Description (Optional)"
                                              variant="textarea"
                                              rows={4}
                                              value={item.description || ""}
                                              onChange={(e) => updateItem(group.id, item.id, { description: e.target.value })}
                                            />
                                          )}

                                          {(item.type === "text" || item.type === "textarea") && (
                                            <Input
                                              label="Placeholder (Optional)"
                                              value={item.placeholder || ""}
                                              onChange={(e) => updateItem(group.id, item.id, { placeholder: e.target.value })}
                                            />
                                          )}

                                          {item.type !== "consent" && (
                                            <div className="flex flex-col gap-2 rounded-md border border-slate-200 p-3 bg-white">
                                              <p className="text-sm font-medium text-slate-700">AI Indicators (Optional)</p>
                                              <p className="text-xs text-slate-500">
                                                Add extraction hints for this field (for example: starts with 09, has 11 digits, contains @).
                                              </p>

                                              {aiIndicators.length > 0 && (
                                                <div className="flex flex-wrap gap-2">
                                                  {aiIndicators.map((indicator, indicatorIndex) => (
                                                    <span
                                                      key={`${item.id}-indicator-${indicatorIndex}`}
                                                      className="inline-flex items-center gap-2 px-2 py-1 rounded-md bg-slate-100 text-xs text-slate-700"
                                                    >
                                                      {indicator}
                                                      <button
                                                        type="button"
                                                        className="text-slate-500 hover:text-red-600"
                                                        onClick={() => removeAiIndicator(group.id, item.id, indicatorIndex)}
                                                        aria-label="Remove AI indicator"
                                                      >
                                                        ×
                                                      </button>
                                                    </span>
                                                  ))}
                                                </div>
                                              )}

                                              <div className="flex gap-2 items-end">
                                                <div className="flex-1">
                                                  <Input
                                                    label="Add Indicator"
                                                    value={indicatorDraftByItemId[item.id] || ""}
                                                    onChange={(e) =>
                                                      setIndicatorDraftByItemId((prev) => ({
                                                        ...prev,
                                                        [item.id]: e.target.value,
                                                      }))
                                                    }
                                                    placeholder="e.g. starts with 09"
                                                  />
                                                </div>
                                                <Button
                                                  type="button"
                                                  variant="outlined"
                                                  onClick={() => addAiIndicator(group.id, item.id)}
                                                >
                                                  Add
                                                </Button>
                                              </div>
                                            </div>
                                          )}

                                          {(item.type === "radio" || item.type === "multiCheckbox") && (
                                            <div className="flex flex-col gap-2">
                                              <p className="text-sm font-medium text-slate-700">Options</p>

                                              <DndContext
                                                collisionDetection={closestCenter}
                                                onDragEnd={(event) => handleOptionDragEnd(group.id, item.id, event)}
                                              >
                                                <SortableContext items={optionIds} strategy={verticalListSortingStrategy}>
                                                  <div className="flex flex-col gap-2">
                                                    {visibleOptions.map((option, optionIndex) => (
                                                      <SortableContainer
                                                        key={`${item.id}-option-${optionIndex}`}
                                                        id={`${item.id}-option-${optionIndex}`}
                                                      >
                                                        {(optionDragHandleProps) => (
                                                          <div className="flex items-end gap-2">
                                                            <button
                                                              type="button"
                                                              className="text-slate-400 hover:text-slate-600 mb-3 cursor-grab active:cursor-grabbing"
                                                              aria-label="Drag option"
                                                              {...optionDragHandleProps}
                                                            >
                                                              <GripVertical className="w-4 h-4" />
                                                            </button>

                                                            <div className="flex-1">
                                                              <Input
                                                                label={`Option ${optionIndex + 1}`}
                                                                value={option}
                                                                onChange={(e) => {
                                                                  const nextOptions = [...visibleOptions];
                                                                  nextOptions[optionIndex] = e.target.value;
                                                                  updateItem(group.id, item.id, { options: nextOptions });
                                                                }}
                                                                isMandatory
                                                              />
                                                            </div>

                                                            <Button
                                                              type="button"
                                                              variant="ghost"
                                                              iconOnly
                                                              onClick={() => {
                                                                const nextOptions = visibleOptions.filter((_, idx) => idx !== optionIndex);
                                                                updateItem(group.id, item.id, {
                                                                  options: nextOptions.length > 0 ? nextOptions : [""],
                                                                });
                                                              }}
                                                              rightIcon={<Trash2 className="w-4 h-4 text-red-500" />}
                                                            />
                                                          </div>
                                                        )}
                                                      </SortableContainer>
                                                    ))}
                                                  </div>
                                                </SortableContext>
                                              </DndContext>

                                              <div>
                                                <Button
                                                  type="button"
                                                  variant="outlined"
                                                  onClick={() =>
                                                    updateItem(group.id, item.id, {
                                                      options: [...visibleOptions, ""],
                                                    })
                                                  }
                                                  rightIcon={<Plus className="w-4 h-4" />}
                                                >
                                                  Add More Option
                                                </Button>
                                              </div>
                                            </div>
                                          )}

                                          <div className="flex flex-wrap gap-6 text-sm">
                                            <label className="flex items-center gap-2">
                                              <input
                                                type="checkbox"
                                                checked={item.isMandatory}
                                                onChange={(e) => updateItem(group.id, item.id, { isMandatory: e.target.checked })}
                                                disabled={isProtectedPrimaryField}
                                              />
                                              Mandatory
                                            </label>

                                            {(item.type === "radio" || item.type === "multiCheckbox") && (
                                              <label className="flex items-center gap-2">
                                                <input
                                                  type="checkbox"
                                                  checked={Boolean(item.allowOther)}
                                                  onChange={(e) => updateItem(group.id, item.id, { allowOther: e.target.checked })}
                                                />
                                                Allow &quot;Other (please specify)&quot;
                                              </label>
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </SortableContainer>
                                  );
                                })}
                              </div>
                            </SortableContext>
                          </DndContext>

                          <div className="flex justify-end">
                            <Button
                              type="button"
                              variant="outlined"
                              onClick={() => addItem(group.id)}
                              rightIcon={<Plus className="w-4 h-4" />}
                            >
                              Add Item
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </SortableContainer>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>

      <div className="flex justify-end">
        <Button
          type="button"
          variant="outlined"
          onClick={addGroup}
          rightIcon={<Plus className="w-4 h-4" />}
        >
          Add Group
        </Button>
      </div>
    </div>
  );
}
