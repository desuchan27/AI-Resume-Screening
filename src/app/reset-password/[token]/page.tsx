"use client";

import { resetPassword } from "@/server/actions/password-reset";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MIN_PASSWORD_LENGTH } from "@/lib/password-policy";

export default function ResetPasswordWithToken({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const router = useRouter();
  const [token, setToken] = useState<string>("");
  const [formData, setFormData] = useState({
    password: "",
    confirmPassword: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    const unwrapParams = async () => {
      const unwrappedParams = await params;
      setToken(unwrappedParams.token);
    };

    unwrapParams();
  }, [params]);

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
      const result = await resetPassword(token, formData.password);

      if (result.success) {
        setSuccess(true);
        setTimeout(() => {
          router.push("/login");
        }, 3000);
      } else {
        setError(result.error || "Failed to reset password. The link may be invalid or expired.");
      }
    } catch (error) {
      setError("An unexpected error occurred");
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full md:max-w-2xl xl:max-w-7xl mx-auto flex flex-col gap-[1rem] md:py-[2rem]">
      <form
        onSubmit={handleSubmit}
        className="flex flex-col bg-white border border-slate-200 py-[1.5rem] px-[2rem] w-full max-w-2xl mx-auto rounded-[1.5rem] gap-[1.5rem]"
      >
        <h2 className="text-[1.185rem] md:text-[1.5rem] font-semibold text-center pb-[0.5rem]">
          Reset Your Password
        </h2>

        {!success ? (
          <>
            <p className="text-slate-600 text-sm text-center">
              Enter your new password below
            </p>

            <div className="flex flex-col gap-[1rem]">
              <div className="flex flex-col gap-[0.5rem]">
                <label htmlFor="password">New Password</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  className="px-[1.5rem] py-[0.5rem] border-[0.5px] border-slate-300 rounded-md"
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
                  className="px-[1.5rem] py-[0.5rem] border-[0.5px] border-slate-300 rounded-md"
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
                className="mt-[1rem] group relative w-full flex justify-center px-[1.5rem] py-[0.5rem] text-slate-50 font-semibold rounded-full bg-accent hover:bg-accent/75 focus:ring-2 focus:ring-offset-2 focus:ring-slate-950 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all"
              >
                {loading ? "Resetting..." : "Reset Password"}
              </button>

              <Link
                href="/login"
                className="font-medium text-slate-500 hover:underline text-center"
              >
                Back to Login
              </Link>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-[1.5rem] text-center">
            <div className="bg-green-50 border border-green-200 rounded-md p-[1.5rem]">
              <p className="text-green-800 font-medium mb-[0.5rem]">
                Password Reset Successful!
              </p>
              <p className="text-slate-600 text-sm">
                Your password has been reset successfully. Redirecting to
                login...
              </p>
            </div>

            <Link
              href="/login"
              className="font-medium text-accent hover:underline"
            >
              Go to Login Now
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}
