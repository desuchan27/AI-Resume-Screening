"use client";

import { Button } from "@/components/buttons/button";
import { Input } from "@/components/forms/input";
import { RequirementInput } from "@/components/job/job-form/job-form-types";
import {
useSortable
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
GripVertical,
Trash2
} from "lucide-react";

export function RequirementCard({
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


export function SortableRequirementCard({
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
