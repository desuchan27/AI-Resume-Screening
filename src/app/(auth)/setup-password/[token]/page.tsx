import { readSetupLink } from "@/server/data/admin-accounts";
import { ROLE_LABELS } from "@/lib/roles";
import { PasswordSetupForm } from "@/components/auth/password-setup-form";
import { LinkButton } from "@/components/ui/link-button";

export default async function SetupPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const result = await readSetupLink(token);

  if (!result.ok) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="w-full max-w-md rounded-[1rem] border border-slate-200 bg-white p-[1.5rem] text-center xl:p-[2rem]">
          <h1 className="mb-2 text-[1rem] font-bold text-slate-900 lg:text-[2rem]">
            Invalid or Expired Link
          </h1>
          <p className="mb-6 text-[0.875rem] text-slate-600">{result.message}</p>
          <LinkButton href="/login">Go to Login</LinkButton>
        </div>
      </div>
    );
  }

  const account = result.account;

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="w-full max-w-md rounded-[1rem] border border-slate-200 bg-white p-[1.5rem] text-center xl:p-[2rem]">
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-[1rem] font-bold text-slate-900 lg:text-[2rem]">Welcome</h1>
          <p className="text-[0.875rem] text-slate-600">
            Set your password to complete your admin account setup
          </p>
        </div>

        <div className="mb-6 rounded-lg bg-slate-50 p-4 text-left">
          <p className="mb-1 text-[0.875rem] text-slate-600">Setting up account for:</p>
          <p className="font-semibold text-slate-900">
            {account.firstName} {account.middleInitial ? account.middleInitial + "." : ""}{" "}
            {account.lastName}
          </p>
          <p className="text-[0.875rem] text-slate-600">{account.email}</p>
          <p className="text-[0.75rem] text-slate-500">
            Role: <span className="font-medium">{ROLE_LABELS[account.role]}</span>
          </p>
        </div>

        <PasswordSetupForm token={token} />
      </div>
    </div>
  );
}
