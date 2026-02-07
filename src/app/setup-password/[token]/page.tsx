import { getInvitation } from "@/server/admin";
import { PasswordSetupForm } from "./password-setup-form";
import { LinkButton } from "@/components/buttons/link-button";

export default async function SetupPasswordPage({
  params,
}: {
  params: { token: string };
}) {
  const { token } = await params;
  const result = await getInvitation(token);

  if (!result.success || !result.invitation) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="bg-white rounded-[1rem] border border-slate-200 p-[1.5rem] xl:p-[2rem] max-w-md w-full text-center">
          <h1 className="text-[1rem] lg:text-[2rem] font-bold text-slate-900 mb-2">
            Invalid or Expired Invitation
          </h1>
          <p className="text-[0.875rem] text-slate-600 mb-6">{result.message}</p>
          <LinkButton
            href="/login"
          >
            Go to Login
          </LinkButton>
        </div>
      </div>
    );
  }

  const { invitation } = result;

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="bg-white rounded-[1rem] border border-slate-200 p-[1.5rem] xl:p-[2rem] max-w-md w-full text-center">
        <div className="text-center mb-8">
          <h1 className="text-[1rem] lg:text-[2rem] font-bold text-slate-900 mb-2">
            Welcome to MJHS
          </h1>
          <p className="text-[0.875rem] text-slate-600">
            Set your password to complete your admin account setup
          </p>
        </div>

        <div className="mb-6 p-4 bg-slate-50 rounded-lg text-left">
          <p className="text-[0.875rem] text-slate-600 mb-1">Setting up account for:</p>
          <p className="font-semibold text-slate-900">
            {invitation.firstName} {invitation.middleInitial ? invitation.middleInitial + "." : ""} {invitation.lastName}
          </p>
          <p className="text-[0.875rem] text-slate-600">{invitation.email}</p>
          <p className="text-[0.75rem] text-slate-500">
            Role: <span className="font-medium">{invitation.role}</span>
          </p>
        </div>

        <PasswordSetupForm token={token} />
      </div>
    </div>
  );
}
