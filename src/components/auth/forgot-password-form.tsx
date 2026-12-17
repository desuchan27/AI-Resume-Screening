"use client";

import Link from "next/link";
import { useState } from "react";
import { PASSWORD_RESET_LINK_MINUTES } from "@/lib/password-policy";
import { requestPasswordReset } from "@/server/actions/password-reset";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess(false);
    setLoading(true);

    if (!email) {
      setError("Email is required!");
      setLoading(false);
      return;
    }

    try {
      const result = await requestPasswordReset({ email });

      if (result.ok) {
        setSuccess(true);
        setEmail("");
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
          Forgot Your Password?
        </h2>

        {!success ? (
          <>
            <p className="text-center text-sm text-slate-600">
              Enter your email address and we&apos;ll send you a link to reset your password. The
              link will expire in {PASSWORD_RESET_LINK_MINUTES} minutes.
            </p>

            <div className="flex flex-col gap-[1rem]">
              <div className="flex flex-col gap-[0.5rem]">
                <label htmlFor="email">Email Address</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  className="rounded-md border-[0.5px] border-slate-300 px-[1.5rem] py-[0.5rem]"
                  placeholder="enter your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {error && <p className="text-sm text-red-800">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="group bg-accent hover:bg-accent/75 relative mt-[1rem] flex w-full cursor-pointer justify-center rounded-full px-[1.5rem] py-[0.5rem] font-semibold text-slate-50 transition-all focus:ring-2 focus:ring-slate-950 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Sending..." : "Send Reset Link"}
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
              <p className="mb-[0.5rem] font-medium text-green-800">Reset Link Sent!</p>
              <p className="text-sm text-slate-600">
                If an account exists with that email, you&apos;ll receive a password reset link
                shortly. Please check your inbox.
              </p>
              <p className="mt-[0.5rem] text-xs text-slate-500">
                The link will expire in {PASSWORD_RESET_LINK_MINUTES} minutes.
              </p>
            </div>

            <Link href="/login" className="text-accent font-medium hover:underline">
              Return to Login
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}
