"use client";

import { resetPassword } from "@/server/actions/password-reset";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [formData, setFormData] = useState({
    password: "",
    confirmPassword: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    if (!formData.password) {
      setError("Password is required!");
      setLoading(false);
      return;
    }

    if (!formData.confirmPassword) {
      setError("Please confirm your password!");
      setLoading(false);
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError("Passwords do not match!");
      setLoading(false);
      return;
    }

    if (formData.password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long!`);
      setLoading(false);
      return;
    }

    try {
      const result = await resetPassword({ token, newPassword: formData.password });

      if (result.ok) {
        setSuccess(true);
        setTimeout(() => {
          router.push("/login");
        }, 3000);
      } else {
        setError(result.message);
      }
    } catch (error) {
      setError("An unexpected error occurred");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex w-full flex-col gap-[1rem] md:max-w-2xl md:py-[2rem] xl:max-w-7xl">
      <form
        onSubmit={handleSubmit}
        className="mx-auto flex w-full max-w-2xl flex-col gap-[1.5rem] rounded-[1.5rem] border border-slate-200 bg-white px-[2rem] py-[1.5rem]"
      >
        <h2 className="pb-[0.5rem] text-center text-[1.185rem] font-semibold md:text-[1.5rem]">
          Reset Your Password
        </h2>

        {!success ? (
          <>
            <p className="text-center text-sm text-slate-600">Enter your new password below</p>

            <div className="flex flex-col gap-[1rem]">
              <div className="flex flex-col gap-[0.5rem]">
                <label htmlFor="password">New Password</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
                  placeholder="enter your new password"
                  value={formData.password}
                  onChange={handleInputChange}
                />
              </div>

              <div className="flex flex-col gap-[0.5rem]">
                <label htmlFor="confirmPassword">Confirm New Password</label>
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
                  placeholder="confirm your new password"
                  value={formData.confirmPassword}
                  onChange={handleInputChange}
                />
              </div>

              <p className="text-xs text-slate-500">
                Password must be at least {MIN_PASSWORD_LENGTH} characters long
              </p>

              {error && <p className="text-sm text-red-800">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="group bg-accent hover:bg-accent/75 relative mt-[1rem] flex w-full cursor-pointer justify-center rounded-full px-[1.5rem] py-[0.5rem] font-semibold text-slate-50 transition-all focus:ring-2 focus:ring-slate-950 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Resetting..." : "Reset Password"}
              </button>

              <Link
                href="/login"
                className="text-center font-medium text-slate-500 hover:underline"
              >
                Back to Login
              </Link>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-[1.5rem] text-center">
            <div className="rounded-md border border-green-200 bg-green-50 p-[1.5rem]">
              <p className="mb-[0.5rem] font-medium text-green-800">Password Reset Successful!</p>
              <p className="text-sm text-slate-600">
                Your password has been reset successfully. Redirecting to login...
              </p>
            </div>

            <Link href="/login" className="text-accent font-medium hover:underline">
              Go to Login Now
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}
