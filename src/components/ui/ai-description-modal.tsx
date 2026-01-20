"use client";

import { useState, useEffect } from "react";
import { Button } from "../buttons/button";
import { Input } from "../forms/input";
import { X, Loader2, RotateCw, Wand2 } from "lucide-react";

type AIDescriptionModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onApply: (description: string) => void;
  onRegenerate: () => void;
  onImprove: (editedText: string) => void;
  currentDescription: string;
  mode: "generate" | "polish";
  isLoading: boolean;
  generatedDescription: string | null;
};

export function AIDescriptionModal({
  isOpen,
  onClose,
  onApply,
  onRegenerate,
  onImprove,
  currentDescription,
  mode,
  isLoading,
  generatedDescription,
}: AIDescriptionModalProps) {
  const [editedDescription, setEditedDescription] = useState("");
  const [hasUserEdited, setHasUserEdited] = useState(false);

  useEffect(() => {
    if (generatedDescription) {
      setEditedDescription(generatedDescription);
      setHasUserEdited(false); // Reset when new content is generated
    }
  }, [generatedDescription]);

  const handleDescriptionChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setEditedDescription(e.target.value);
    setHasUserEdited(true);
  };

  if (!isOpen) return null;

  const handleApply = () => {
    onApply(editedDescription);
    onClose();
  };

  const handleCancel = () => {
    setEditedDescription("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl h-[85vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 className="text-xl font-semibold text-slate-900">
            {mode === "generate"
              ? "Generate Job Description with AI"
              : "Polish Job Description with AI"}
          </h2>
          <button
            onClick={handleCancel}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5 text-slate-500" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 h-full">
            {/* Current Description */}
            {currentDescription && (
              <div className="flex flex-col gap-2 h-full">
                <label className="text-sm font-medium text-slate-700">
                  Current Description
                </label>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex-1 overflow-y-auto text-sm text-slate-600">
                  {currentDescription || "No description yet"}
                </div>
              </div>
            )}

            {/* AI Generated/Polished Description */}
            <div
              className={`flex flex-col gap-2 h-full ${
                !currentDescription ? "md:col-span-2" : ""
              }`}
            >
              <label className="text-sm font-medium text-slate-700">
                {mode === "generate" ? "AI Generated" : "AI Polished"}{" "}
                Description
              </label>
              {isLoading ? (
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg min-h-[200px] flex flex-col items-center justify-center gap-3">
                  <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
                  <div className="text-center">
                    <p className="text-sm font-medium text-blue-700">
                      {mode === "generate" ? "Generating" : "Polishing"}{" "}
                      description...
                    </p>
                    <p className="text-xs text-blue-600 mt-1">
                      AI is crafting the perfect description
                    </p>
                  </div>
                  {/* Animated scribble effect */}
                  <div className="w-full max-w-md space-y-2 mt-4">
                    <div
                      className="h-2 bg-blue-200 rounded animate-pulse"
                      style={{ width: "80%" }}
                    ></div>
                    <div
                      className="h-2 bg-blue-200 rounded animate-pulse"
                      style={{ width: "95%", animationDelay: "0.1s" }}
                    ></div>
                    <div
                      className="h-2 bg-blue-200 rounded animate-pulse"
                      style={{ width: "70%", animationDelay: "0.2s" }}
                    ></div>
                    <div
                      className="h-2 bg-blue-200 rounded animate-pulse"
                      style={{ width: "85%", animationDelay: "0.3s" }}
                    ></div>
                  </div>
                </div>
              ) : generatedDescription ? (
                <textarea
                  value={editedDescription}
                  onChange={handleDescriptionChange}
                  className="flex-1 px-[1rem] py-[0.5rem] border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none text-sm"
                  placeholder="AI generated description will appear here..."
                />
              ) : (
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg min-h-[200px] flex items-center justify-center text-sm text-slate-400">
                  Waiting for AI to generate...
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-200 bg-slate-50">
          <div className="flex items-center gap-2">
            <Button
              variant="outlined"
              onClick={onRegenerate}
              disabled={isLoading}
              rightIcon={
                isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RotateCw className="w-4 h-4" />
                )
              }
            >
              Regenerate
            </Button>
            {mode === "generate" && generatedDescription && (
              <Button
                variant="outlined"
                onClick={() => onImprove(editedDescription)}
                disabled={isLoading || !hasUserEdited}
                rightIcon={
                  isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Wand2 className="w-4 h-4" />
                  )
                }
              >
                Improve
              </Button>
            )}
            {mode === "polish" && generatedDescription && hasUserEdited && (
              <Button
                variant="outlined"
                onClick={() => onImprove(editedDescription)}
                disabled={isLoading}
                rightIcon={
                  isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Wand2 className="w-4 h-4" />
                  )
                }
              >
                Improve
              </Button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outlined"
              onClick={handleCancel}
              disabled={isLoading}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleApply}
              disabled={isLoading || !editedDescription.trim()}
            >
              Apply
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
