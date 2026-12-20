"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { type QualificationInput } from "@/components/job/job-form/job-form-types";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Trash2 } from "lucide-react";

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
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="cursor-grab text-slate-400 hover:text-slate-600 active:cursor-grabbing"
            aria-label="Drag qualification"
            {...dragHandleProps}
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <h4 className="text-base font-semibold">Qualification #{index + 1}</h4>
        </div>
        <Button
          type="button"
          variant="ghost"
          iconOnly
          onClick={onRemove}
          rightIcon={<Trash2 className="h-4 w-4 text-red-500" />}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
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
        Description is optional. Use it to explain what evidence AI should look for when scoring
        this qualification.
      </p>
    </div>
  );
}

export function SortableQualificationCard({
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
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: qualification.localId,
  });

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
