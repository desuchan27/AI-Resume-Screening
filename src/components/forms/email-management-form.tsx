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

// Local component to render the preview safely
function EmailPreview({ subject, message }: { subject: string; message: string }) {
  // We need to import the generator logic or duplicate it slightly for client-side preview.
  // Since the template generator is pure string manipulation, we can replicate specific parts or 
  // ideally imports should be shared. However, importing server actions/lib in client component might be tricky if they have node dependencies.
  // Let's implement a client-safe version of the layout here for preview purposes to ensure instant feedback.
  
  const formattedMessage = message.includes("<")
    ? message
    : message
        .split("\n")
        .map((line) => `<p style="margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46;">${line}</p>`)
        .join("");

  const html = `
    <div style="margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; background-color: #ffffff; height: 100%; border-radius: 8px;">
      <table role="presentation" style="width: 100%; height: 100%; border-collapse: collapse;">
        <tr>
          <td align="center" valign="top" style="padding: 0;">
            <table role="presentation" style="width: 100%; height: 100%; max-width: 100%; background-color: #ffffff; border-radius: 8px; overflow: hidden;">
              <!-- Header -->
              <tr>
                <td style="padding: 30px 30px 20px; text-align: center; background: linear-gradient(135deg, #8fa31e 0%, #6d7d17 100%); height: 80px;">
                  <h1 style="margin: 0; color: #ffffff; font-size: 20px; font-weight: 600; line-height: 1.2;">
                    ${subject || "No Subject"}
                  </h1>
                </td>
              </tr>
              
              <!-- Body -->
              <tr>
                <td style="padding: 30px; vertical-align: top;">
                  <div style="font-size: 14px; line-height: 22px; color: #3f3f46;">
                    ${formattedMessage || "<span style='color: #9ca3af; font-style: italic;'>Your message will appear here...</span>"}
                  </div>
                  
                  <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #e4e4e7;">
                    <p style="margin: 0; font-size: 11px; line-height: 16px; color: #a1a1aa;">
                      You received this email because you applied for a position at MJHS.
                    </p>
                  </div>
                </td>
              </tr>
              
              <!-- Footer -->
              <tr>
                <td style="padding: 16px 30px; background-color: #f4f4f5; height: 50px;">
                  <p style="margin: 0; font-size: 11px; line-height: 16px; color: #71717a; text-align: center;">
                    © ${new Date().getFullYear()} MJHS Recruitment Team. All rights reserved.
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
  `;

  return (
    <div 
        className="w-full h-full rounded-lg overflow-hidden"
        dangerouslySetInnerHTML={{ __html: html }} 
    />
  );
}

export function EmailManagementForm({
  initialTemplates,
}: {
  initialTemplates: Template[];
}) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [selectedStatus, setSelectedStatus] = useState<string>(
    initialTemplates[0]?.status || "QUALIFIED",
  );
  const [savingStatus, setSavingStatus] = useState<string | null>(null);

  // Local state for the form to allow editing before saving
  const [formState, setFormState] = useState<{
    subject: string;
    message: string;
  }>({
    subject: "",
    message: "",
  });

  // Update form state when selection changes
  useEffect(() => {
    const tmpl = templates.find((t) => t.status === selectedStatus);
    if (tmpl) {
      setFormState({ subject: tmpl.subject, message: tmpl.message });
    }
  }, [selectedStatus, templates]);

  const handleInputChange = (field: "subject" | "message", value: string) => {
    setFormState((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    setSavingStatus(selectedStatus);
    try {
      const result = await updateEmailTemplate(
        selectedStatus as any,
        formState.subject,
        formState.message,
      );

      if (result.success) {
        // Update local source of truth
        setTemplates((prev) =>
          prev.map((t) =>
            t.status === selectedStatus
              ? { ...t, subject: formState.subject, message: formState.message }
              : t,
          ),
        );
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
    const tmpl = templates.find((t) => t.status === selectedStatus);
    if (tmpl) {
      setFormState({ subject: tmpl.subject, message: tmpl.message });
    }
  };

  return (
    <div className="flex flex-col xl:flex-row gap-8 items-start h-[calc(100vh-140px)]">

       {/* Middle Column: Editor (spans 4 cols on XL) */}
       <div className="xl:col-span-4 flex flex-col gap-6 w-full h-full">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-6 flex flex-col gap-6 h-full">
          <div className="flex flex-col gap-4 flex-1">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-500">Subject Line</label>
              <Input
                label="" // Hidden label
                value={formState.subject}
                onChange={(e) => handleInputChange("subject", e.target.value)}
                isMandatory
                placeholder="Enter email subject..."
              />
            </div>

            <div className="flex flex-col gap-1.5 flex-1">
              <div className="flex items-center justify-between">
                 <label className="text-sm font-medium text-slate-700">
                    Message Body <span className="text-red-500">*</span>
                 </label>
                 <span className="text-xs text-slate-400">Supports simple text</span>
              </div>
              
              <textarea
                className="w-full flex-1 p-4 text-sm font-mono leading-relaxed border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none bg-slate-50"
                value={formState.message}
                onChange={(e) => handleInputChange("message", e.target.value)}
                placeholder="Type your email message here..."
              />
              <p className="text-xs text-slate-500 mt-1">
                Variable: <strong>{`{name}`}</strong> will be replaced with the applicant's name.
              </p>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
            <Button variant="outlined" onClick={handleCancel}>
              Cancel
            </Button>
            <Button
              variant="accent"
              onClick={handleSave}
              isLoading={savingStatus === selectedStatus}
              rightIcon={<Save className="w-4 h-4" />}
            >
              Save Template
            </Button>
          </div>
        </div>
      </div>

      {/* Right Column: Live Preview (spans 4 cols on XL) */}
      <div className="xl:col-span-4 flex flex-col gap-6 w-full h-full">
         <div className="flex items-center gap-2 mb-[-1rem]">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Live Preview</span>
         </div>
         <div className="h-full rounded-xl overflow-hidden shadow-sm ring-1 ring-slate-200">
            <EmailPreview 
                subject={formState.subject} 
                message={formState.message.replace(/{name}/g, "John Doe")} 
            />
         </div>
      </div>

            {/* Left Column: Editor (spans 4 cols on XL) */}
      <div className="xl:col-span-4 flex flex-col gap-6 h-full">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col h-full">
            <div className="p-4 border-b border-slate-200 bg-slate-50">
                <h3 className="font-semibold text-slate-900">Select Template</h3>
            </div>
          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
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
                    <div
                      className={`w-1 h-8 rounded-full transition-colors ${
                        isSelected ? "bg-accent" : "bg-transparent"
                      }`}
                    />

                    <div className="w-full flex flex-col">
                      <p
                        className={`text-sm font-medium ${
                          isSelected
                            ? "text-accent font-semibold"
                            : "text-slate-700"
                        }`}
                      >
                        {label}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5 truncate ">
                        {template.subject}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Edit Icon visual only since clicking the row selects it */}
                    <div
                      className={`p-2 rounded-lg ${
                        isSelected
                          ? "bg-white text-blue-600 shadow-sm"
                          : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      <Edit2 className="w-4 h-4" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
