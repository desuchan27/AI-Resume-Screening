"use client";

import { useState, useEffect } from "react";
import { Input } from "./input";
import { Button } from "../buttons/button";
import { X } from "lucide-react";
import { createAdmin, updateAdmin } from "@/server/admin";
import { useRouter } from "next/navigation";

type AdminFormProps = {
  admin?: {
    id: string;
    firstName: string;
    middleInitial: string | null;
    lastName: string;
    email: string;
    role: "ADMIN" | "SUPERADMIN";
  } | null;
  onClose: () => void;
};

export function AdminForm({ admin, onClose }: AdminFormProps) {
  const router = useRouter();
  const [formData, setFormData] = useState({
    firstName: "",
    middleInitial: "",
    lastName: "",
    email: "",
    password: "",
    role: "ADMIN" as "ADMIN" | "SUPERADMIN",
  });
  const [initialData, setInitialData] = useState({
    firstName: "",
    middleInitial: "",
    lastName: "",
    email: "",
    role: "ADMIN" as "ADMIN" | "SUPERADMIN",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (admin) {
      const data = {
        firstName: admin.firstName,
        middleInitial: admin.middleInitial || "",
        lastName: admin.lastName,
        email: admin.email,
        role: admin.role,
      };
      setFormData({ ...data, password: "" });
      setInitialData(data);
    }
  }, [admin]);

  // Check if form has changes
  const hasChanges = admin
    ? formData.firstName !== initialData.firstName ||
      formData.middleInitial !== initialData.middleInitial ||
      formData.lastName !== initialData.lastName ||
      formData.email !== initialData.email ||
      formData.role !== initialData.role ||
      formData.password !== ""
    : true; // Always allow submit for new admin

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      if (admin) {
        // Update existing admin
        const updateData: {
          firstName: string;
          middleInitial?: string;
          lastName: string;
          email: string;
          role: "ADMIN" | "SUPERADMIN";
          password?: string;
        } = {
          firstName: formData.firstName,
          middleInitial: formData.middleInitial || undefined,
          lastName: formData.lastName,
          email: formData.email,
          role: formData.role,
        };

        // Only include password if it's provided
        if (formData.password) {
          updateData.password = formData.password;
        }

        const result = await updateAdmin(admin.id, updateData);

        if (result.success) {
          router.refresh();
          onClose();
        } else {
          setError(result.message || "Failed to update admin");
        }
      } else {
        // Create new admin
        if (!formData.password) {
          setError("Password is required for new admins");
          setIsSubmitting(false);
          return;
        }

        const result = await createAdmin(
          formData.email,
          formData.password,
          formData.firstName,
          formData.middleInitial,
          formData.lastName
        );

        if (result?.success) {
          router.refresh();
          onClose();
        } else {
          setError(result?.message || "Failed to create admin");
        }
      }
    } catch (err) {
      setError("An error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-200 sticky top-0 bg-white">
          <h2 className="text-xl font-semibold">
            {admin ? "Edit Admin" : "Add New Admin"}
          </h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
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
              label="Middle Name"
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

          <Input
            type="password"
            label={admin ? "New Password (leave blank to keep current)" : "Password"}
            value={formData.password}
            onChange={(e) =>
              setFormData({ ...formData, password: e.target.value })
            }
            isMandatory={!admin}
          />

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-gray-700">
              Role <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.role}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  role: e.target.value as "ADMIN" | "SUPERADMIN",
                })
              }
              className="px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            >
              <option value="ADMIN">Admin</option>
              <option value="SUPERADMIN">Super Admin</option>
            </select>
          </div>

          {/* Actions */}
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
                : "Create Admin"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
