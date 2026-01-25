"use client";

import { Button } from "@/components/buttons/button";
import { X, FileText, Image as ImageIcon } from "lucide-react";

type FileAnalysisModalProps = {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  fileType: "image" | "pdf";
  analysis: any;
};

export function FileAnalysisModal({
  isOpen,
  onClose,
  fileName,
  fileType,
  analysis,
}: FileAnalysisModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 flex flex-col max-h-[90vh]">
        <div className="flex justify-between items-center p-4 border-b">
          <div className="flex items-center gap-2">
            {fileType === "pdf" ? <FileText className="w-5 h-5 text-blue-500" /> : <ImageIcon className="w-5 h-5 text-purple-500" />}
            <h3 className="font-semibold text-gray-900 truncate max-w-md">{fileName}</h3>
          </div>
          <Button variant="ghost" size="sm" iconOnly onClick={onClose} rightIcon={<X className="w-4 h-4" />} />
        </div>
        
        <div className="p-4 overflow-y-auto flex-1">
          <h4 className="text-sm font-medium text-gray-700 mb-2">AI Analysis Data</h4>
          <div className="bg-slate-50 p-4 rounded-md border border-slate-200">
            <pre className="text-xs text-gray-700 whitespace-pre-wrap font-mono">
              {analysis ? JSON.stringify(analysis, null, 2) : "No analysis available yet."}
            </pre>
          </div>
        </div>

        <div className="p-4 border-t flex justify-end">
          <Button variant="outlined" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  );
}
