"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/buttons/button";
import { Input } from "@/components/forms/input";
import { updateEmailTemplate } from "@/server/actions/email-templates";
import { Save, Trash2, Edit2, Mail, Check, AlignLeft } from "lucide-react";
import { ApplicationStatusBadge } from "@/components/ui/application-status-badge";

type Template = {
  id: string;
  status: string;
  subject: string;
  message: string;
  updatedAt: Date;
};

// Map status to a nice description
const STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending Application",
  QUALIFIED: "Qualified",
  UNQUALIFIED: "Unqualified",
  WAITLISTED: "Waitlisted",
  INTERVIEW: "Interview Invitation",
};

export function EmailManagementForm({ initialTemplates }: { initialTemplates: Template[] }) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [selectedStatus, setSelectedStatus] = useState<string>(initialTemplates[0]?.status || "QUALIFIED");
  const [savingStatus, setSavingStatus] = useState<string | null>(null);
  
  // Local state for the form to allow editing before saving
  const [formState, setFormState] = useState<{ subject: string; message: string }>({ 
      subject: "", 
      message: "" 
  });
  
  // Update form state when selection changes
  useEffect(() => {
    const tmpl = templates.find(t => t.status === selectedStatus);
    if (tmpl) {
        setFormState({ subject: tmpl.subject, message: tmpl.message });
    }
  }, [selectedStatus, templates]);

  const handleInputChange = (field: "subject" | "message", value: string) => {
      setFormState(prev => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    setSavingStatus(selectedStatus);
    try {
      const result = await updateEmailTemplate(selectedStatus as any, formState.subject, formState.message);
      
      if (result.success) {
        // Update local source of truth
        setTemplates(prev => prev.map(t => 
            t.status === selectedStatus 
                ? { ...t, subject: formState.subject, message: formState.message } 
                : t
        ));
        // Simple success feedback could go here
      } else {
        alert("Failed to save template");
      }
    } catch (error) {
      alert("An error occurred");
    } finally {
      setSavingStatus(null);
    }
  };
  
  const handleCancel = () => {
      // Revert to saved state
      const tmpl = templates.find(t => t.status === selectedStatus);
      if (tmpl) {
        setFormState({ subject: tmpl.subject, message: tmpl.message });
      }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Column: Editor (spans 7 cols) */}
      <div className="lg:col-span-7 flex flex-col gap-6">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col gap-6 min-h-[600px]">
            {/* Quasi-header for the email preview */}
            <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-medium text-slate-500">To</label>
                    <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-400 text-sm font-mono select-none">
                        applicant@example.com
                    </div>
                </div>

                <Input
                    label="Subject"
                    value={formState.subject}
                    onChange={(e) => handleInputChange("subject", e.target.value)}
                    isMandatory
                    placeholder="Enter email subject..."
                />
                
                <div className="flex flex-col gap-1.5 flex-1">
                    <label className="text-sm font-medium text-slate-700">
                        Message <span className="text-red-500">*</span>
                    </label>
                    <textarea
                        className="w-full h-full min-h-[400px] p-4 text-base border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none"
                        value={formState.message}
                        onChange={(e) => handleInputChange("message", e.target.value)}
                        placeholder="Type your email message here..."
                    />
                    <p className="text-xs text-slate-500 mt-1">
                        Use <strong>{`{name}`}</strong> to insert the applicant's name automatically.
                    </p>
                </div>
            </div>

            {/* Footer Actions */}
            <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
                <Button variant="outlined" onClick={handleCancel}>
                    Cancel
                </Button>
                <Button 
                    variant="accent" // Greenish usually defined as accent or success
                    onClick={handleSave}
                    isLoading={savingStatus === selectedStatus}
                    rightIcon={<Save className="w-4 h-4" />}
                >
                    Save Changes
                </Button>
            </div>
        </div>
      </div>

      {/* Right Column: Status List (spans 5 cols) */}
      <div className="lg:col-span-5 flex flex-col gap-4">
         <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
             <div className="p-4 border-b border-slate-200 bg-slate-50">
                 <h3 className="font-semibold text-slate-900">Status</h3>
             </div>
             <div className="divide-y divide-slate-100">
                 {templates.map((template) => {
                     const isSelected = selectedStatus === template.status;
                     const label = STATUS_LABELS[template.status] || template.status;
                     
                     return (
                         <button
                            key={template.status}
                            onClick={() => setSelectedStatus(template.status)}
                            className={`w-full text-left p-4 flex items-center justify-between transition-colors hover:bg-slate-50 ${
                                isSelected ? "bg-blue-50/50" : ""
                            }`}
                         >
                            <div className="flex items-center gap-3">
                                {/* Only show active indicator if selected */}
                                <div className={`w-1 h-8 rounded-full transition-colors ${
                                    isSelected ? "bg-blue-500" : "bg-transparent"
                                }`} />
                                
                                <div>
                                    <p className={`text-sm font-medium ${
                                        isSelected ? "text-blue-700" : "text-slate-700"
                                    }`}>
                                        {label}
                                    </p>
                                    <p className="text-xs text-slate-400 mt-0.5 truncate max-w-[200px]">
                                        {template.subject}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                {/* Edit Icon visual only since clicking the row selects it */}
                                <div className={`p-2 rounded-lg ${
                                    isSelected ? "bg-white text-blue-600 shadow-sm" : "bg-slate-100 text-slate-400"
                                }`}>
                                    <Edit2 className="w-4 h-4" />
                                </div>
                            </div>
                         </button>
                     );
                 })}
             </div>
         </div>
         
         <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
             <div className="flex items-start gap-3">
                 <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                     <Check className="w-5 h-5" />
                 </div>
                 <div>
                     <h4 className="text-sm font-semibold text-blue-900">Pro Tip</h4>
                     <p className="text-sm text-blue-700 mt-1 leading-relaxed">
                         Customize these templates to match your brand's voice. Ensuring a personal touch can significantly improve candidate experience.
                     </p>
                 </div>
             </div>
         </div>
      </div>
    </div>
  );
}
