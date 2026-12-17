"use client";

import { Button } from "@/components/buttons/button";
import { Input } from "@/components/forms/input";
import { ScoringBandInput } from "@/components/job/job-form/job-form-types";
import {
Trash2
} from "lucide-react";

export function BandCard({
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
