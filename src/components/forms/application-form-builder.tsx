"use client";

import { closestCenter, DndContext, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/buttons/button";
import { Input } from "@/components/forms/input";
import type {
  ApplicationFormFieldType,
  ApplicationFormGroup,
  ApplicationFormItem,
} from "@/types/application-form";
import { ChevronDown, ChevronRight, Copy, GripVertical, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

type ApplicationFormBuilderProps = {
  groups: ApplicationFormGroup[];
  onChange: (groups: ApplicationFormGroup[]) => void;
  requirementOptions?: string[];
};

const LOCKED_NAME_FIELD_KEYS = new Set(["first_name", "middle_initial", "last_name"]);
const PRIMARY_CONTACT_FIELDS = [
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone Number" },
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
    isMandatory: true,
    description: "",
    placeholder: "",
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

function createPrimaryContactItem(
  fieldKey: "email" | "phone",
  label: string,
  requirementOptions: string[],
): ApplicationFormItem {
  const fallbackRequirement = requirementOptions[0] || "";
  return {
    id: crypto.randomUUID(),
    label,
    fieldKey,
    type: "text",
    isMandatory: true,
    description: "",
    placeholder: "",
    options: [],
    allowOther: false,
    autoFillEnabled: Boolean(fallbackRequirement),
    autoFillRequirementName: fallbackRequirement,
  };
}

function getVisibleOptions(item: ApplicationFormItem): string[] {
  return item.options && item.options.length > 0 ? item.options : ["", ""];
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
  const [hasAppliedPrimaryContactDefaults, setHasAppliedPrimaryContactDefaults] =
    useState(false);

  const availableRequirementOptions = Array.from(
    new Set(
      requirementOptions
        .map((option) => option.trim())
        .filter(Boolean),
    ),
  );

  const setGroups = (next: ApplicationFormGroup[]) => {
    onChange(next.map((g, idx) => ({ ...g, order: idx })));
  };

  useEffect(() => {
    if (hasAppliedPrimaryContactDefaults) return;
    const firstGroup = groups[0];
    if (!firstGroup) return;

    const hasEmail = firstGroup.items.some((item) => getItemFieldKey(item) === "email");
    const hasPhone = firstGroup.items.some((item) => getItemFieldKey(item) === "phone");

    if (hasEmail && hasPhone) {
      setHasAppliedPrimaryContactDefaults(true);
      return;
    }

    setGroups(
      groups.map((group, index) => {
        if (index !== 0) return group;

        const nextItems = [...group.items];
        if (!hasEmail) {
          nextItems.push(
            createPrimaryContactItem("email", "Email", availableRequirementOptions),
          );
        }
        if (!hasPhone) {
          nextItems.push(
            createPrimaryContactItem("phone", "Phone Number", availableRequirementOptions),
          );
        }

        return {
          ...group,
          items: nextItems,
        };
      }),
    );

    setHasAppliedPrimaryContactDefaults(true);
  }, [
    availableRequirementOptions,
    groups,
    hasAppliedPrimaryContactDefaults,
  ]);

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

    if (groupIndex === 0 && LOCKED_NAME_FIELD_KEYS.has(itemKey)) {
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

  const togglePrimaryContactField = (
    groupId: string,
    groupIndex: number,
    fieldKey: "email" | "phone",
    label: string,
    enabled: boolean,
  ) => {
    if (groupIndex !== 0) return;

    setGroups(
      groups.map((group) => {
        if (group.id !== groupId) return group;

        const existingIndex = group.items.findIndex(
          (item) => canonicalizePrimaryContactFieldKey(item.fieldKey || item.label || "") === fieldKey,
        );

        if (enabled) {
          if (existingIndex >= 0) {
            const existing = group.items[existingIndex];
            const fallbackRequirement = availableRequirementOptions[0] || "";

            const updatedItems = [...group.items];
            updatedItems[existingIndex] = {
              ...existing,
              label,
              fieldKey,
              type: "text",
              isMandatory: true,
              autoFillEnabled:
                existing.autoFillEnabled === undefined
                  ? Boolean(fallbackRequirement)
                  : Boolean(existing.autoFillEnabled),
              autoFillRequirementName:
                (existing.autoFillEnabled ?? Boolean(fallbackRequirement)) &&
                !(existing.autoFillRequirementName || "").trim()
                  ? fallbackRequirement
                  : String(existing.autoFillRequirementName || "").trim(),
            };

            return {
              ...group,
              items: updatedItems,
            };
          }

          return {
            ...group,
            items: [
              ...group.items,
              createPrimaryContactItem(fieldKey, label, availableRequirementOptions),
            ],
          };
        }

        if (existingIndex < 0) return group;

        return {
          ...group,
          items: group.items.filter(
            (item) =>
              canonicalizePrimaryContactFieldKey(item.fieldKey || item.label || "") !== fieldKey,
          ),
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
          Group #1 keeps Name fields protected and non-deletable. Email and Phone can be toggled on or off.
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

                          {groupIndex === 0 && (
                            <div className="rounded-md border border-slate-200 p-3 bg-slate-50">
                              <p className="text-sm font-medium text-slate-700">Basic Details Controls</p>
                              <p className="text-xs text-slate-500 mt-1 mb-2">
                                Name fields are required and cannot be removed. Contact fields can be toggled.
                              </p>
                              <div className="flex flex-wrap gap-6 text-sm">
                                {PRIMARY_CONTACT_FIELDS.map((contactField) => {
                                  const isEnabled = group.items.some(
                                    (item) => getItemFieldKey(item) === contactField.key,
                                  );

                                  return (
                                    <label key={contactField.key} className="flex items-center gap-2">
                                      <input
                                        type="checkbox"
                                        checked={isEnabled}
                                        onChange={(e) =>
                                          togglePrimaryContactField(
                                            group.id,
                                            groupIndex,
                                            contactField.key,
                                            contactField.label,
                                            e.target.checked,
                                          )
                                        }
                                      />
                                      Include {contactField.label}
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}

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
                                    PRIMARY_CONTACT_FIELDS.some((contactField) => contactField.key === itemFieldKey);
                                  const isProtectedPrimaryField =
                                    isLockedNameField || isPrimaryContactField;

                                  const visibleOptions = getVisibleOptions(item);
                                  const optionIds = visibleOptions.map((_, optionIndex) => `${item.id}-option-${optionIndex}`);

                                  return (
                                    <SortableContainer key={item.id} id={item.id}>
                                      {(itemDragHandleProps) => (
                                        <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 flex flex-col gap-3">
                                          <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                              <button
                                                type="button"
                                                className="text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing"
                                                aria-label="Drag item"
                                                {...itemDragHandleProps}
                                              >
                                                <GripVertical className="w-4 h-4" />
                                              </button>
                                              <p className="text-sm font-semibold">Item #{itemIndex + 1}</p>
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
                                              This Name field is protected in Group #1 and cannot be deleted.
                                            </p>
                                          )}
                                          {isPrimaryContactField && (
                                            <p className="text-xs text-slate-600">
                                              Use Basic Details Controls above to toggle this contact field on or off.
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
