"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateEmailTemplate } from "@/server/actions/email-templates";
import { Save, Edit2 } from "lucide-react";
import { EmailPreview } from "@/components/email/email-preview";
import { MESSAGE_PLACEHOLDERS } from "@/lib/email/render-message";
import type { ApplicationStatus } from "@/types/job";

type Template = {
  id: string;
  status: ApplicationStatus;
  subject: string;
  message: string;
  updatedAt: Date;
};

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  PENDING: "Pending Application",
  QUALIFIED: "Qualified",
  UNQUALIFIED: "Unqualified",
  WAITLISTED: "Waitlisted",
  INTERVIEW: "Interview Invitation",
};

export function EmailManagementForm({ initialTemplates }: { initialTemplates: Template[] }) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [selectedStatus, setSelectedStatus] = useState<ApplicationStatus>(
    initialTemplates[0]?.status || "QUALIFIED",
  );
  const [savingStatus, setSavingStatus] = useState<ApplicationStatus | null>(null);
  const [formState, setFormState] = useState({
    subject: initialTemplates[0]?.subject ?? "",
    message: initialTemplates[0]?.message ?? "",
  });

  const selectStatus = (status: ApplicationStatus) => {
    setSelectedStatus(status);
    const tmpl = templates.find((t) => t.status === status);
    setFormState({ subject: tmpl?.subject ?? "", message: tmpl?.message ?? "" });
  };

  const handleInputChange = (field: "subject" | "message", value: string) => {
    setFormState((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = async () => {
    setSavingStatus(selectedStatus);
    try {
      const result = await updateEmailTemplate({
        status: selectedStatus,
        subject: formState.subject,
        message: formState.message,
      });

      if (result.ok) {
        setTemplates((prev) =>
          prev.map((t) =>
            t.status === selectedStatus
              ? { ...t, subject: formState.subject, message: formState.message }
              : t,
          ),
        );
      } else {
        alert(result.message);
      }
    } catch {
      alert("An error occurred");
    } finally {
      setSavingStatus(null);
    }
  };

  const handleCancel = () => {
    const tmpl = templates.find((t) => t.status === selectedStatus);
    if (tmpl) {
      setFormState({ subject: tmpl.subject, message: tmpl.message });
    }
  };

  return (
    <div className="flex h-[calc(100vh-140px)] flex-col items-start gap-8 xl:flex-row">
      <div className="flex h-full w-full flex-col gap-6 xl:col-span-4">
        <div className="flex h-full flex-col gap-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-1 flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-slate-500">Subject Line</label>
              <Input
                label=""
                value={formState.subject}
                onChange={(e) => handleInputChange("subject", e.target.value)}
                isMandatory
                placeholder="Enter email subject..."
              />
            </div>

            <div className="flex flex-1 flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-slate-700">
                  Message Body <span className="text-red-500">*</span>
                </label>
                <span className="text-xs text-slate-400">Supports simple text</span>
              </div>

              <textarea
                className="w-full flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-sm leading-relaxed transition-all focus:border-transparent focus:ring-2 focus:ring-blue-500 focus:outline-none"
                value={formState.message}
                onChange={(e) => handleInputChange("message", e.target.value)}
                placeholder="Type your email message here..."
              />
              <p className="mt-1 text-xs text-slate-500">
                Plain text: a blank line starts a paragraph, and https links become clickable.
                Variables:{" "}
                <strong>{MESSAGE_PLACEHOLDERS.map((name) => `{${name}}`).join(", ")}</strong>
                {selectedStatus !== "INTERVIEW" &&
                  " (date, time, location and notes apply to interview emails)"}
                .
              </p>
            </div>
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button variant="outlined" onClick={handleCancel}>
              Cancel
            </Button>
            <Button
              variant="accent"
              onClick={handleSave}
              isLoading={savingStatus === selectedStatus}
              rightIcon={<Save className="h-4 w-4" />}
            >
              Save Template
            </Button>
          </div>
        </div>
      </div>
      <div className="flex h-full w-full flex-col gap-6 xl:col-span-4">
        <div className="mb-[-1rem] flex items-center gap-2">
          <span className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Live Preview
          </span>
        </div>
        <div className="h-full overflow-hidden rounded-xl shadow-sm ring-1 ring-slate-200">
          <EmailPreview
            subject={formState.subject}
            message={formState.message
              .replace(/{name}/g, "John Doe")
              .replace(/{date}/g, "Monday, January 1st, 2026")
              .replace(/{time}/g, "10:00 AM")
              .replace(/{location}/g, "Online Meeting")
              .replace(/{notes}/g, "Note: Please bring your portfolio.")}
          />
        </div>
      </div>
      <div className="flex h-full flex-col gap-6 xl:col-span-4">
        <div className="flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-slate-50 p-4">
            <h3 className="font-semibold text-slate-900">Select Template</h3>
          </div>
          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {templates.map((template) => {
              const isSelected = selectedStatus === template.status;
              const label = STATUS_LABELS[template.status] || template.status;

              return (
                <button
                  key={template.status}
                  onClick={() => selectStatus(template.status)}
                  className={`flex w-full items-center justify-between p-4 text-left transition-colors hover:bg-slate-50 ${
                    isSelected ? "bg-blue-50/50" : ""
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`h-8 w-1 rounded-full transition-colors ${
                        isSelected ? "bg-accent" : "bg-transparent"
                      }`}
                    />

                    <div className="flex w-full flex-col">
                      <p
                        className={`text-sm font-medium ${
                          isSelected ? "text-accent font-semibold" : "text-slate-700"
                        }`}
                      >
                        {label}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-400">{template.subject}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div
                      className={`rounded-lg p-2 ${
                        isSelected
                          ? "bg-white text-blue-600 shadow-sm"
                          : "bg-slate-100 text-slate-400"
                      }`}
                    >
                      <Edit2 className="h-4 w-4" />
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
