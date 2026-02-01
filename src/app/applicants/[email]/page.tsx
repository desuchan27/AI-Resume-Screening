import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getApplicantDetails } from "@/server/applicant";
import { getApplicantEmails } from "@/server/actions/email";
import { ApplicantProfileCard } from "@/components/cards/applicant-profile-card";
import { ApplicantApplicationsTable } from "@/components/tables/applicant-applications-table";
import { ApplicantDetailsTabs } from "@/components/applicant/applicant-details-tabs";
import Separator from "@/components/layout/separator";

export default async function ApplicantDetailsPage({
  params,
}: {
  params: Promise<{ email: string }>;
}) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session) {
    redirect("/login");
  }

  // Await params per Next 15
  const { email } = await params;
  const decodedEmail = decodeURIComponent(email);

  // Fetch applicant details and email logs in parallel
  const [result, emailLogsResult] = await Promise.all([
    getApplicantDetails(decodedEmail),
    getApplicantEmails(decodedEmail)
  ]);

  if (!result.success || !result.profile) {
    notFound();
  }

  // Enrich profile with latest stats from applications if available
  const profile = {
    ...result.profile,
    latestStatus: result.applications?.length > 0 ? result.applications[0].status : undefined,
    latestGrade: result.applications?.length > 0 ? result.applications[0].grade : undefined,
    latestSubmittedAt: result.applications?.length > 0 ? result.applications[0].submittedAt : undefined,
  };

  return (
    <div className="flex flex-col gap-[3rem]">
        {/* Header - simple, or maybe none since profile card has details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Profile Card (1 col) */}
        <div className="lg:col-span-1">
            <ApplicantProfileCard profile={profile} />
        </div>

        {/* Right: Tabs (2 cols) */}
        <div className="lg:col-span-2">
           <ApplicantDetailsTabs 
             applications={result.applications || []} 
             profile={{ email: result.profile.email, name: result.profile.name }}
             emailLogs={emailLogsResult.logs || []}
           />
        </div>
      </div>
    </div>
  );
}
