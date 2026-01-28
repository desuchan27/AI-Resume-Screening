"use client";

import { useState } from "react";
import { Button } from "@/components/buttons/button";
import { Switch } from "@/components/buttons/switch";
import {
  TableContainer,
  TableHeader,
  TableBody,
} from "@/components/container/table-container";
import { PlusIcon, Pencil, Check, Trash2, GripVertical } from "lucide-react";
import {
  createRequirement,
  updateRequirement,
  deleteRequirement,
  updateRequirementsOrder,
} from "@/server/requirement";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

type Requirement = {
  id: string;
  name: string;
  isMandatory: boolean | null;
  acceptsMultiple: boolean | null;
  fileType: "image" | "pdf";
  order: number;
  createdAt: Date;
  updatedAt: Date;
};

type RequirementsManagerProps = {
  initialRequirements: Requirement[];
};

// Sortable Item Component
function SortableRequirementItem({
  requirement,
  isEditing,
  editingValue,
  editingFileType,
  loading,
  onEdit,
  onSave,
  onToggleMandatory,
  onToggleMultiple,
  onDelete,
  onEditValueChange,
  onEditFileTypeChange,
  onUpdateFileType,
}: {
  requirement: Requirement;
  isEditing: boolean;
  editingValue: string;
  editingFileType: "image" | "pdf";
  loading: string | null;
  onEdit: () => void;
  onSave: () => void;
  onToggleMandatory: () => void;
  onToggleMultiple: () => void;
  onDelete: () => void;
  onEditValueChange: (value: string) => void;
  onEditFileTypeChange: (fileType: "image" | "pdf") => void;
  onUpdateFileType: (fileType: "image" | "pdf") => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: requirement.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-[0.5rem] px-4 py-3 border border-slate-200 rounded-lg bg-white"
    >
      {/* Drag Handle */}
      <button
        {...attributes}
        {...listeners}
        className="cursor-grab active:cursor-grabbing p-1 hover:bg-slate-100 rounded transition-colors"
        disabled={loading === requirement.id}
      >
        <GripVertical className="w-4 h-4 text-slate-400" />
      </button>

      {isEditing ? (
        <>
          <input
            type="text"
            value={editingValue}
            onChange={(e) => onEditValueChange(e.target.value)}
            onKeyPress={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onSave();
              }
            }}
            className="flex-1 px-2 py-1 border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-[0.875rem]"
            autoFocus
            disabled={loading === requirement.id}
          />
          <select
            value={editingFileType}
            onChange={(e) => onEditFileTypeChange(e.target.value as "image" | "pdf")}
            className="px-2 py-1 border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-[0.875rem]"
            disabled={loading === requirement.id}
          >
            <option value="pdf">PDF</option>
            <option value="image">Image</option>
          </select>
          <button
            type="button"
            onClick={onSave}
            className="p-2 hover:bg-green-50 rounded-lg transition-colors"
            disabled={loading === requirement.id}
          >
            <Check className="w-4 h-4 text-green-600" />
          </button>
        </>
      ) : (
        <>
          <span className="flex-1 text-[0.875rem] font-medium">
            {requirement.name}
          </span>
          <select
            value={requirement.fileType}
            onChange={(e) => onUpdateFileType(e.target.value as "image" | "pdf")}
            className="text-xs text-slate-500 px-2 py-1 bg-slate-100 rounded border-none focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            disabled={loading === requirement.id}
          >
            <option value="pdf">PDF</option>
            <option value="image">Image</option>
          </select>
          <div className="flex items-center gap-[0.5rem]">
            <div className="flex flex-col gap-[0.25rem]">
              <div className="flex items-center gap-[0.25rem]">
                <span className="text-xs text-slate-500">
                  {requirement.isMandatory ? "Mandatory" : "Optional"}
                </span>
                <Switch
                  checked={requirement.isMandatory ?? true}
                  onChange={onToggleMandatory}
                  disabled={loading === requirement.id}
                />
              </div>
              <div className="flex items-center gap-[0.25rem]">
                <span className="text-xs text-slate-500">Multiple files</span>
                <Switch
                  checked={requirement.acceptsMultiple ?? false}
                  onChange={onToggleMultiple}
                  disabled={loading === requirement.id}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={onEdit}
              className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
              disabled={loading === requirement.id}
            >
              <Pencil className="w-4 h-4 text-gray-600" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              className="p-2 hover:bg-red-50 rounded-lg transition-colors"
              disabled={loading === requirement.id}
            >
              <Trash2 className="w-4 h-4 text-red-500" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function RequirementsManager({
  initialRequirements,
}: RequirementsManagerProps) {
  const [requirements, setRequirements] = useState(initialRequirements);
  const [newRequirementName, setNewRequirementName] = useState("");
  const [newRequirementMandatory, setNewRequirementMandatory] = useState(true);
  const [newRequirementMultiple, setNewRequirementMultiple] = useState(false);
  const [newRequirementFileType, setNewRequirementFileType] = useState<"image" | "pdf">("pdf");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [editingFileType, setEditingFileType] = useState<"image" | "pdf">("pdf");
  const [loading, setLoading] = useState<string | null>(null);
  const [isReordering, setIsReordering] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle drag end
  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = requirements.findIndex((r) => r.id === active.id);
      const newIndex = requirements.findIndex((r) => r.id === over.id);

      const newRequirements = arrayMove(requirements, oldIndex, newIndex);
      setRequirements(newRequirements);

      // Show loading state
      setIsReordering(true);

      // Update order in database
      const requirementIds = newRequirements.map((r) => r.id);
      const result = await updateRequirementsOrder(requirementIds);

      setIsReordering(false);

      // Optional: Show error if update failed
      if (!result.success) {
        // Revert to original order on error
        const originalRequirements = arrayMove(
          newRequirements,
          newIndex,
          oldIndex
        );
        setRequirements(originalRequirements);
      }
    }
  };

  // Add new requirement
  const handleAddRequirement = async () => {
    const name = newRequirementName.trim();
    if (!name) return;

    setLoading("add");
    const result = await createRequirement(
      name,
      newRequirementMandatory,
      newRequirementMultiple,
      newRequirementFileType
    );

    if (result.success && result.requirement) {
      setRequirements((prev) => [...prev, result.requirement]);
      setNewRequirementName("");
      setNewRequirementMandatory(true); // Reset to default
      setNewRequirementMultiple(false); // Reset to default
      setNewRequirementFileType("pdf"); // Reset to default
    }
    setLoading(null);
  };

  // Start editing
  const handleEditRequirement = (requirement: Requirement) => {
    setEditingId(requirement.id);
    setEditingValue(requirement.name);
    setEditingFileType(requirement.fileType);
  };

  // Save edited requirement
  const handleSaveRequirement = async (requirement: Requirement) => {
    if (!editingValue.trim()) return;

    setLoading(requirement.id);
    const result = await updateRequirement(
      requirement.id,
      editingValue.trim(),
      requirement.isMandatory ?? true,
      requirement.acceptsMultiple ?? false,
      editingFileType
    );

    if (result.success && result.requirement) {
      setRequirements((prev) =>
        prev.map((req) =>
          req.id === requirement.id ? result.requirement : req
        )
      );
      setEditingId(null);
      setEditingValue("");
    }
    setLoading(null);
  };

  // Toggle mandatory status
  const handleToggleMandatory = async (requirement: Requirement) => {
    setLoading(requirement.id);
    const result = await updateRequirement(
      requirement.id,
      requirement.name,
      !(requirement.isMandatory ?? true),
      requirement.acceptsMultiple ?? false
    );

    if (result.success && result.requirement) {
      setRequirements((prev) =>
        prev.map((req) =>
          req.id === requirement.id ? result.requirement : req
        )
      );
    }
    setLoading(null);
  };

  // Toggle accepts multiple status
  const handleToggleMultiple = async (requirement: Requirement) => {
    setLoading(requirement.id);
    const result = await updateRequirement(
      requirement.id,
      requirement.name,
      requirement.isMandatory ?? true,
      !(requirement.acceptsMultiple ?? false)
    );

    if (result.success && result.requirement) {
      setRequirements((prev) =>
        prev.map((req) =>
          req.id === requirement.id ? result.requirement : req
        )
      );
    }
    setLoading(null);
  };

  // Update file type (inline)
  const handleUpdateFileType = async (requirement: Requirement, fileType: "image" | "pdf") => {
    setLoading(requirement.id);
    const result = await updateRequirement(
      requirement.id,
      requirement.name,
      requirement.isMandatory ?? true,
      requirement.acceptsMultiple ?? false,
      fileType
    );

    if (result.success && result.requirement) {
      setRequirements((prev) =>
        prev.map((req) =>
          req.id === requirement.id ? result.requirement : req
        )
      );
    }
    setLoading(null);
  };

  // Delete requirement
  const handleDeleteRequirement = async (requirementId: string) => {
    if (!confirm("Are you sure you want to delete this requirement?")) return;

    setLoading(requirementId);
    const result = await deleteRequirement(requirementId);

    if (result.success) {
      setRequirements((prev) => prev.filter((req) => req.id !== requirementId));
    }
    setLoading(null);
  };

  return (
    <TableContainer>
      <TableHeader>
        <div className="flex items-center justify-between">
          <h3 className="text-[1.125rem] font-semibold">
            Document Requirements
          </h3>
          {isReordering && (
            <div className="flex items-center gap-[0.5rem] text-sm text-blue-600">
              <div className="animate-spin h-4 w-4 border-2 border-blue-600 border-t-transparent rounded-full"></div>
              <span>Saving order...</span>
            </div>
          )}
        </div>
      </TableHeader>
      <TableBody>
        <div className="flex flex-col gap-[1rem]">
          {/* Requirements List with Drag and Drop */}
          {requirements.length > 0 ? (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={requirements.map((r) => r.id)}
                strategy={verticalListSortingStrategy}
              >
                <div className="flex flex-col gap-[0.5rem]">
                  {requirements.map((requirement) => (
                    <SortableRequirementItem
                      key={requirement.id}
                      requirement={requirement}
                      isEditing={editingId === requirement.id}
                      editingValue={editingValue}
                      editingFileType={editingFileType}
                      loading={loading}
                      onEdit={() => handleEditRequirement(requirement)}
                      onSave={() => handleSaveRequirement(requirement)}
                      onToggleMandatory={() =>
                        handleToggleMandatory(requirement)
                      }
                      onToggleMultiple={() => handleToggleMultiple(requirement)}
                      onDelete={() => handleDeleteRequirement(requirement.id)}
                      onEditValueChange={setEditingValue}
                      onEditFileTypeChange={setEditingFileType}
                      onUpdateFileType={(fileType) => handleUpdateFileType(requirement, fileType)}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          ) : (
            <p className="text-sm text-slate-500 italic">
              No requirements added yet.
            </p>
          )}

          {/* Add New Requirement */}
          <div className="flex flex-col gap-[0.5rem]">
            <div className="flex gap-[0.5rem]">
              <input
                type="text"
                placeholder="Ex: Resume, Cover Letter, Diploma..."
                value={newRequirementName}
                onChange={(e) => setNewRequirementName(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddRequirement();
                  }
                }}
                className="flex-1 px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                disabled={loading === "add"}
              />
              <Button
                type="button"
                variant="primary"
                onClick={handleAddRequirement}
                rightIcon={<PlusIcon className="w-4 h-4" />}
                disabled={!newRequirementName.trim() || loading === "add"}
              >
                Add Requirement
              </Button>
            </div>
            <div className="flex items-center gap-[0.5rem] px-2">
              <input
                type="checkbox"
                id="new-requirement-mandatory"
                checked={newRequirementMandatory}
                onChange={(e) => setNewRequirementMandatory(e.target.checked)}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <label
                htmlFor="new-requirement-mandatory"
                className="text-sm text-slate-600 cursor-pointer"
              >
                Mandatory requirement
              </label>
            </div>
            <div className="flex items-center gap-[0.5rem] px-2">
              <input
                type="checkbox"
                id="new-requirement-multiple"
                checked={newRequirementMultiple}
                onChange={(e) => setNewRequirementMultiple(e.target.checked)}
                className="w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
              />
              <label
                htmlFor="new-requirement-multiple"
                className="text-sm text-slate-600 cursor-pointer"
              >
                Accepts multiple files
              </label>
            </div>
            <div className="flex items-center gap-[0.5rem] px-2">
              <label className="text-sm text-slate-600">
                File type:
              </label>
              <select
                value={newRequirementFileType}
                onChange={(e) => setNewRequirementFileType(e.target.value as "image" | "pdf")}
                className="px-2 py-1 border border-slate-200 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 text-[0.875rem]"
              >
                <option value="pdf">PDF</option>
                <option value="image">Image</option>
              </select>
            </div>
          </div>
        </div>
      </TableBody>
    </TableContainer>
  );
}
