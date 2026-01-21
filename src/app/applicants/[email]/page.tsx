import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getApplicantDetails } from "@/server/applicant";
import { ApplicantProfileCard } from "@/components/cards/applicant-profile-card";
import { ApplicantApplicationsTable } from "@/components/tables/applicant-applications-table";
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

  const result = await getApplicantDetails(decodedEmail);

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

        {/* Right: Applications Table (2 cols) */}
        <div className="lg:col-span-2 flex flex-col gap-[1.5rem]">
           <div className="bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold mb-4">Application History</h2>
                <div className="text-sm text-slate-600 mb-6">
                    History of all job positions applied for by this candidate.
                </div>
                 <ApplicantApplicationsTable 
                    applications={result.applications || []} 
                />
           </div>
        </div>
      </div>
    </div>
  );
}
