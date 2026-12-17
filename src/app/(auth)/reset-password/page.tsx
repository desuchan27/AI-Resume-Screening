import { redirect } from "next/navigation";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

// Older reset emails linked to /reset-password?token=…; send those to the token page.
export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[] }>;
}) {
  const { token } = await searchParams;
  if (typeof token === "string" && token) redirect(`/reset-password/${encodeURIComponent(token)}`);
  return <ForgotPasswordForm />;
}
