import {
  User,
  Mail,
  Phone as PhoneIcon,
  Calendar,
  ChevronLeft,
} from "lucide-react";
import Link from "next/link";
import { Separator } from "@/components/ui/separator";
import { ApplicationStatusBadge } from "@/components/application/application-status-badge";
import { ScoreCircle } from "@/components/screening/score-circle";

type ApplicantProfile = {
    name: string;
    email: string;
    phone: string;
    image: string | null;
    // We might want aggregate stats or latest grade here, but schema has it on application.
    // The user snippet showed grade/status, but those are per-application.
    // We will show the LATEST application's status/grade if available, or just generic info.
    // Based on the server action getApplicantDetails, we return `profile` and `applications`.
    // The profile object we created has basics. 
    // We should probably rely on the applications table for grading info, OR show the "Best" or "Latest" grade.
    // User snippet showed: status and grade. I'll make them optional.
    latestStatus?: string;
    latestGrade?: number | null;
    latestGradeLabel?: string;
    latestSubmittedAt?: Date;
};

export function ApplicantProfileCard({ profile }: { profile: ApplicantProfile }) {
    
  // Format date
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <div className="sticky top-8 flex flex-col gap-[2rem] max-h-[calc(100vh-4rem)] overflow-y-auto bg-white rounded-lg border border-slate-200 p-[2rem]">
      <Link
        href="/applicants"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 transition-colors w-fit hover:border-b"
      >
        <ChevronLeft className="w-4 h-4" />
        Back to Applicants
      </Link>
      <div className="flex flex-col gap-[0.5rem]">
        {/* Avatar */}
        <div className="flex justify-center">
          {profile.image ? (
            <img
              src={profile.image}
              alt={profile.name}
              className="w-32 h-32 rounded-full object-cover"
            />
          ) : (
            <div className="w-32 h-32 rounded-full bg-slate-200 flex items-center justify-center">
              <User className="w-16 h-16 text-slate-500" />
            </div>
          )}
        </div>
        {/* Name */}
        <h1 className="text-2xl font-bold text-center text-slate-900 break-words">
          {profile.name}
        </h1>

      </div>

      {/* Contact Info */}
      <div className="flex flex-col gap-[1rem]">
        <div className="flex items-center gap-3 text-slate-600">
          <Mail className="w-5 h-5 flex-shrink-0" />
          <a
            href={`mailto:${profile.email}`}
            className="hover:text-slate-900 break-all"
          >
            {profile.email}
          </a>
        </div>
        <div className="flex items-center gap-3 text-slate-600">
          <PhoneIcon className="w-5 h-5 flex-shrink-0" />
          <a
            href={`tel:${profile.phone}`}
            className="hover:text-slate-900"
          >
            {profile.phone}
          </a>
        </div>
        {profile.latestSubmittedAt && (
             <div className="flex items-center gap-3 text-slate-600">
                <Calendar className="w-5 h-5 flex-shrink-0" />
                <span>Last Applied {formatDate(profile.latestSubmittedAt)}</span>
            </div>
        )}
       
      </div>

      <Separator />

      {/* AI Score - Latest */}
      {profile.latestGrade !== undefined && profile.latestGrade !== null && (
        <div className="flex flex-col gap-[1rem]">
          <h3 className="text-sm font-medium text-slate-600 mb-4 text-center">
            Latest AI Assessment
          </h3>
          <div className="flex justify-center">
            <ScoreCircle score={profile.latestGrade} label={profile.latestGradeLabel || ""} />
          </div>
        </div>
      )}
    </div>
  );
}
