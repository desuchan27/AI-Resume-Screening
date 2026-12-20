"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { createAdmin, updateAdmin } from "@/server/actions/admins";
import { useRouter } from "next/navigation";
import { ROLE_LABELS, type Role } from "@/lib/roles";

type AdminFormProps = {
  admin?: {
    id: string;
    firstName: string;
    middleInitial: string | null;
    lastName: string;
    email: string;
    role: Role;
  } | null;
  assignableRoles: Role[];
  onClose: () => void;
};

export function AdminForm({ admin, assignableRoles, onClose }: AdminFormProps) {
  const router = useRouter();
  const initialData = {
    firstName: admin?.firstName ?? "",
    middleInitial: admin?.middleInitial ?? "",
    lastName: admin?.lastName ?? "",
    email: admin?.email ?? "",
    role: admin?.role ?? assignableRoles[assignableRoles.length - 1] ?? "ADMIN",
  };
  const [formData, setFormData] = useState(initialData);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const hasChanges = admin
    ? (Object.keys(initialData) as (keyof typeof initialData)[]).some(
        (key) => formData[key] !== initialData[key],
      )
    : true;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const input = {
        firstName: formData.firstName,
        middleInitial: formData.middleInitial || null,
        lastName: formData.lastName,
        email: formData.email,
        role: formData.role,
      };

      if (admin) {
        const result = await updateAdmin({ id: admin.id, ...input });
        if (!result.ok) {
          setError(result.message);
          return;
        }
      } else {
        const result = await createAdmin(input);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        alert(
          result.data.emailSent
            ? `Account created. A setup link was emailed to ${input.email}.`
            : "Account created, but the setup email didn't send. Use \"Resend link\" in the list to try again.",
        );
      }
      router.refresh();
      onClose();
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-6 border-b border-slate-200 sticky top-0 bg-white">
          <h2 className="text-xl font-semibold">
            {admin ? "Edit Admin" : "Add Admin"}
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              type="text"
              label="First Name"
              value={formData.firstName}
              onChange={(e) =>
                setFormData({ ...formData, firstName: e.target.value })
              }
              isMandatory
            />
            <Input
              type="text"
              label="Middle Initial"
              value={formData.middleInitial}
              onChange={(e) =>
                setFormData({ ...formData, middleInitial: e.target.value })
              }
            />
          </div>

          <Input
            type="text"
            label="Last Name"
            value={formData.lastName}
            onChange={(e) =>
              setFormData({ ...formData, lastName: e.target.value })
            }
            isMandatory
          />

          <Input
            type="email"
            label="Email"
            value={formData.email}
            onChange={(e) =>
              setFormData({ ...formData, email: e.target.value })
            }
            isMandatory
          />

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-gray-700">
              Role <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.role}
              onChange={(e) =>
                setFormData({ ...formData, role: e.target.value as Role })
              }
              className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              {assignableRoles.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </div>

          {!admin && (
            <p className="text-sm text-slate-500">
              The new admin gets an email with a one-time link to set their own password.
            </p>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <Button
              type="button"
              variant="outlined"
              onClick={onClose}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={isSubmitting || !hasChanges}
            >
              {isSubmitting
                ? admin
                  ? "Updating..."
                  : "Creating..."
                : admin
                ? "Update Admin"
                : "Create Account"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
