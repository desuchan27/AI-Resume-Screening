"use client";

import { requestPasswordReset } from "@/server/actions/password-reset";
import { PASSWORD_RESET_LINK_MINUTES } from "@/lib/password-policy";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, Suspense } from "react";

function ResetPasswordContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [isRedirecting, setIsRedirecting] = useState(false);

  // Check if there's a token in the URL - if so, redirect to the token page
  useEffect(() => {
    const token = searchParams.get("token");
    if (token) {
      setIsRedirecting(true);
      router.replace(`/reset-password/${token}`);
    }
  }, [searchParams, router]);

  // Don't render the form if we're redirecting
  if (isRedirecting) {
    return null;
  }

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
      const result = await requestPasswordReset(email);

      if (result.success) {
        setSuccess(true);
        setEmail("");
      } else {
        setError(result.error || "Failed to send reset email");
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
          Forgot Your Password?
        </h2>

        {!success ? (
          <>
            <p className="text-slate-600 text-sm text-center">
              Enter your email address and we&apos;ll send you a link to reset
              your password. The link will expire in {PASSWORD_RESET_LINK_MINUTES} minutes.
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
                  className="px-[1.5rem] py-[0.5rem] border-[0.5px] border-slate-300 rounded-md"
                  placeholder="enter your email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              {error && <p className="text-sm text-red-800">{error}</p>}

              <button
                type="submit"
                disabled={loading}
                className="mt-[1rem] group relative w-full flex justify-center px-[1.5rem] py-[0.5rem] text-slate-50 font-semibold rounded-full bg-accent hover:bg-accent/75 focus:ring-2 focus:ring-offset-2 focus:ring-slate-950 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-all"
              >
                {loading ? "Sending..." : "Send Reset Link"}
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
                Reset Link Sent!
              </p>
              <p className="text-slate-600 text-sm">
                If an account exists with that email, you&apos;ll receive a
                password reset link shortly. Please check your inbox.
              </p>
              <p className="text-slate-500 text-xs mt-[0.5rem]">
                The link will expire in {PASSWORD_RESET_LINK_MINUTES} minutes.
              </p>
            </div>

            <Link
              href="/login"
              className="font-medium text-accent hover:underline"
            >
              Return to Login
            </Link>
          </div>
        )}
      </form>
    </div>
  );
}

export default function ResetPassword() {
  return (
    <Suspense fallback={<div className="w-full text-center py-8">Loading...</div>}>
      <ResetPasswordContent />
    </Suspense>
  );
}