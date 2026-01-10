import { getApplicationById } from "@/server/application";
import { getJobBySlug } from "@/server/job";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  ChevronLeft,
  User,
  Mail,
  Phone,
  MapPin,
  Calendar,
  FileText,
} from "lucide-react";
import { Button } from "@/components/buttons/button";
import { SetBreadcrumb } from "@/components/ui/set-breadcrumb";
import { ApplicantStatusControls } from "@/components/applicant/applicant-status-controls";
import { ApplicationStatusBadge } from "@/components/ui/application-status-badge";
import { ScoreCircle } from "@/components/ui/score-circle";
import Separator from "@/components/layout/separator";

export default async function ApplicantDetailPage({
  params,
}: {
  params: Promise<{ slug: string; applicantId: string }>;
}) {
  const { slug, applicantId } = await params;

  // Fetch job and application data
  const [jobResult, applicationResult] = await Promise.all([
    getJobBySlug(slug),
    getApplicationById(applicantId),
  ]);

  if (!jobResult.success || !jobResult.job) {
    notFound();
  }

  if (!applicationResult.success || !applicationResult.application) {
    notFound();
  }

  const job = jobResult.job;
  const app = applicationResult.application;

  // Format date
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  // Extended breadcrumb with applicant name
  const breadcrumbItems = [
    { label: "Recruitment", href: "/recruitment" },
    { label: job.title, href: `/recruitment/${slug}` },
    { label: app.name },
  ];

  return (
    <>
      <SetBreadcrumb items={breadcrumbItems} />
      {/* Main Content */}
      <div className="min-h-screen">
        {/* Back Button */}

        {/* Main Content */}
        <div className="max-w-7xl mx-auto px-8 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-[2rem]">
            {/* Left Column - Applicant Info */}
            <div className="lg:col-span-1">
              <div className="sticky top-8 flex flex-col gap-[2rem] max-h-[calc(100vh-4rem)] overflow-y-auto bg-white rounded-lg border border-slate-200 p-[2rem]">
                <Link
                  href={`/recruitment/${slug}`}
                  className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 transition-colors w-fit hover:border-b"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back to Applicants
                </Link>
                <div className="flex flex-col gap-[0.5rem]">
                  {/* Avatar */}
                  <div className="flex justify-center">
                    {app.image ? (
                      <img
                        src={app.image}
                        alt={app.name}
                        className="w-32 h-32 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-32 h-32 rounded-full bg-slate-200 flex items-center justify-center">
                        <User className="w-16 h-16 text-slate-500" />
                      </div>
                    )}
                  </div>
                  {/* Name */}
                  <h1 className="text-2xl font-bold text-center text-slate-900">
                    {app.name}
                  </h1>
                  {/* Status Badge */}
                  <div className="flex justify-center">
                    <ApplicationStatusBadge
                      status={app.status}
                      variant="profile"
                    />
                  </div>
                </div>

                {/* Contact Info */}
                <div className="flex flex-col gap-[1rem]">
                  <div className="flex items-center gap-3 text-slate-600">
                    <Mail className="w-5 h-5 flex-shrink-0" />
                    <a
                      href={`mailto:${app.email}`}
                      className="hover:text-slate-900 break-all"
                    >
                      {app.email}
                    </a>
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <Phone className="w-5 h-5 flex-shrink-0" />
                    <a
                      href={`tel:${app.phone}`}
                      className="hover:text-slate-900"
                    >
                      {app.phone}
                    </a>
                  </div>
                  <div className="flex items-center gap-3 text-slate-600">
                    <Calendar className="w-5 h-5 flex-shrink-0" />
                    <span>Applied {formatDate(app.submittedAt)}</span>
                  </div>
                </div>

                <Separator />

                {/* AI Score */}
                {app.grade !== null && (
                  <div className="flex flex-col gap-[1rem]">
                    <h3 className="text-sm font-medium text-slate-600 mb-4 text-center">
                      AI Assessment
                    </h3>
                    <div className="flex justify-center">
                      <ScoreCircle score={app.grade} label={app.gradeLabel} />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column - Details */}
            <div className="lg:col-span-2 space-y-6">
              {/* Personal Information */}
              <div className="bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold text-slate-900 mb-4">
                  Personal Information
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      First Name
                    </label>
                    <p className="text-slate-900 mt-1">{app.firstName}</p>
                  </div>
                  {app.middleInitial && (
                    <div>
                      <label className="text-sm font-medium text-slate-600">
                        Middle Initial
                      </label>
                      <p className="text-slate-900 mt-1">{app.middleInitial}</p>
                    </div>
                  )}
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Last Name
                    </label>
                    <p className="text-slate-900 mt-1">{app.lastName}</p>
                  </div>
                </div>
              </div>

              {/* Application Responses */}
              <div className="bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold text-slate-900 mb-4">
                  Application Responses
                </h2>
                <div className="space-y-4">
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Willing to be assigned in Butuan?
                    </label>
                    <p className="text-slate-900 mt-1">
                      {app.willingToBeAssignedInButuan}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Willing to start ASAP?
                    </label>
                    <p className="text-slate-900 mt-1">
                      {app.willingToStartASAP}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-slate-600">
                      Why should we hire you?
                    </label>
                    <p className="text-slate-900 mt-1 whitespace-pre-wrap">
                      {app.whyShouldWeHireYou}
                    </p>
                  </div>
                </div>
              </div>

              {/* AI Analysis */}
              <div className="bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold text-slate-900 mb-4">
                  AI Analysis
                </h2>
                <div className="prose prose-slate max-w-none">
                  <p className="text-slate-700 whitespace-pre-wrap">
                    {app.analysis}
                  </p>
                </div>
              </div>

              {/* Documents */}
              <div className="bg-white rounded-lg border border-slate-200 p-[2rem]">
                <h2 className="text-xl font-bold text-slate-900 mb-4">
                  Documents
                </h2>
                {app.attachments && app.attachments.length > 0 ? (
                  <div className="space-y-3">
                    {app.attachments.map((attachment) => (
                      <div
                        key={attachment.id}
                        className="flex items-center justify-between p-3 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
                      >
                        <div className="flex items-center gap-3 flex-1">
                          <FileText className="w-5 h-5 text-slate-400 flex-shrink-0" />
                          <div className="flex-1">
                            <p className="font-medium text-slate-900">
                              {attachment.requirementName}
                            </p>
                            {attachment.fileName &&
                              attachment.fileName !== "Unnamed Document" && (
                                <p className="text-sm text-slate-500 mt-1">
                                  {attachment.fileName}
                                </p>
                              )}
                          </div>
                        </div>
                        <a
                          href={attachment.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 hover:underline"
                        >
                          View
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                            />
                          </svg>
                        </a>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-500">No documents uploaded</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Status Controls - Fixed at bottom */}
        <div className="mt-8">
          <ApplicantStatusControls
            applicationId={applicantId}
            initialStatus={app.status}
          />
        </div>
      </div>
    </>
  );
}
