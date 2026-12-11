"use client";

import { useState, useEffect } from "react";
import { Input } from "./input";
import { Button } from "../buttons/button";
import { updateMyAccount, changeMyPassword } from "@/server/my-account";
import { useRouter } from "next/navigation";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

type MyAccountFormProps = {
  user: {
    firstName: string;
    middleInitial: string | null;
    lastName: string;
    email: string;
    role: string;
  };
};

export function MyAccountForm({ user }: MyAccountFormProps) {
  const router = useRouter();
  const [formData, setFormData] = useState({
    firstName: user.firstName,
    middleInitial: user.middleInitial || "",
    lastName: user.lastName,
    email: user.email,
  });
  const [initialData] = useState({
    firstName: user.firstName,
    middleInitial: user.middleInitial || "",
    lastName: user.lastName,
    email: user.email,
  });
  const [passwordData, setPasswordData] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  // Check if account info has changes
  const hasAccountChanges =
    formData.firstName !== initialData.firstName ||
    formData.middleInitial !== initialData.middleInitial ||
    formData.lastName !== initialData.lastName ||
    formData.email !== initialData.email;

  // Check if password fields are filled
  const hasPasswordData =
    passwordData.currentPassword !== "" &&
    passwordData.newPassword !== "" &&
    passwordData.confirmPassword !== "";

  const handleUpdateInfo = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setIsSubmitting(true);

    try {
      const result = await updateMyAccount({
        firstName: formData.firstName,
        middleInitial: formData.middleInitial || undefined,
        lastName: formData.lastName,
        email: formData.email,
      });

      if (result.success) {
        setSuccess("Account information updated successfully!");
        router.refresh();
        setTimeout(() => setSuccess(""), 3000);
      } else {
        setError(result.message || "Failed to update account");
      }
    } catch (err) {
      setError("An error occurred. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");

    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setPasswordError("New passwords do not match");
      return;
    }

    if (passwordData.newPassword.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      return;
    }

    setIsChangingPassword(true);

    try {
      const result = await changeMyPassword(
        passwordData.currentPassword,
        passwordData.newPassword
      );

      if (result.success) {
        setPasswordSuccess("Password changed successfully!");
        setPasswordData({
          currentPassword: "",
          newPassword: "",
          confirmPassword: "",
        });
        setTimeout(() => setPasswordSuccess(""), 3000);
      } else {
        setPasswordError(result.message || "Failed to change password");
      }
    } catch (err) {
      setPasswordError("An error occurred. Please try again.");
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Account Information */}
      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h2 className="text-xl font-semibold mb-4">Account Information</h2>
        <form onSubmit={handleUpdateInfo} className="space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {error}
            </div>
          )}
          {success && (
            <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
              {success}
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

          <div className="flex items-center gap-4 pt-2">
            <div className="text-sm text-slate-600">
              <span className="font-medium">Role:</span> {user.role}
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-200">
            <Button type="submit" variant="primary" disabled={isSubmitting || !hasAccountChanges}>
              {isSubmitting ? "Updating..." : "Update Information"}
            </Button>
          </div>
        </form>
      </div>

      {/* Change Password */}
      <div className="bg-white rounded-lg border border-slate-200 p-6">
        <h2 className="text-xl font-semibold mb-4">Change Password</h2>
        <form onSubmit={handleChangePassword} className="space-y-4">
          {passwordError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
              {passwordError}
            </div>
          )}
          {passwordSuccess && (
            <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-green-700 text-sm">
              {passwordSuccess}
            </div>
          )}

          <Input
            type="password"
            label="Current Password"
            value={passwordData.currentPassword}
            onChange={(e) =>
              setPasswordData({
                ...passwordData,
                currentPassword: e.target.value,
              })
            }
            isMandatory
          />

          <Input
            type="password"
            label="New Password"
            value={passwordData.newPassword}
            onChange={(e) =>
              setPasswordData({ ...passwordData, newPassword: e.target.value })
            }
            isMandatory
          />

          <Input
            type="password"
            label="Confirm New Password"
            value={passwordData.confirmPassword}
            onChange={(e) =>
              setPasswordData({
                ...passwordData,
                confirmPassword: e.target.value,
              })
            }
            isMandatory
          />

          <div className="flex justify-end pt-4 border-t border-slate-200">
            <Button
              type="submit"
              variant="primary"
              disabled={isChangingPassword || !hasPasswordData}
            >
              {isChangingPassword ? "Changing..." : "Change Password"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
