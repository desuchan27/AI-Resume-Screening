import { notFound } from "next/navigation";
import { ApplicantProfileCard } from "@/components/cards/applicant-profile-card";
import { ApplicantDetailsTabs } from "@/components/applicant/applicant-details-tabs";
import { getApplicantHistory, listEmailsTo } from "@/server/data/applicants";

export default async function ApplicantDetailsPage({
  params,
}: {
  params: Promise<{ email: string }>;
}) {
  const { email } = await params;
  const decodedEmail = decodeURIComponent(email);

  const [history, emailLogs] = await Promise.all([
    getApplicantHistory(decodedEmail),
    listEmailsTo(decodedEmail),
  ]);
  if (!history) notFound();

  const [latest] = history.applications;
  const profile = {
    ...history.profile,
    latestStatus: latest?.status,
    latestGrade: latest?.grade,
    latestSubmittedAt: latest?.submittedAt,
  };

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <ApplicantProfileCard profile={profile} />
        </div>
        <div className="lg:col-span-2">
          <ApplicantDetailsTabs
            applications={history.applications}
            profile={{ email: history.profile.email, name: history.profile.name }}
            emailLogs={emailLogs}
          />
        </div>
      </div>
    </div>
  );
}
