import { getJobBySlug } from "@/server/job";
import { notFound } from "next/navigation";
import { Title } from "@/components/typography/title";
import Separator from "@/components/layout/separator";
import { Qualifications } from "@/components/forms/job-forms";

type PageProps = {
  params: {
    slug: string;
  };
};

export default async function JobDetailPage({ params }: PageProps) {
  const { slug } = params;
  const result = await getJobBySlug(slug);

  if (!result.success || !result.job) {
    notFound();
  }

  const { job } = result;

  return (
    <div className="w-full flex flex-col gap-[1.5rem]">
      <Title title={job.title} />
      <Separator />

      {/* Job Description */}
      <div className="flex flex-col gap-[1rem]">
        <h2 className="text-[1.125rem] font-semibold">Job Description</h2>
        <p className="text-[1rem] text-gray-700 whitespace-pre-wrap">
          {job.description}
        </p>
      </div>

      <Separator />

      {/* Qualifications */}
      <Qualifications />

      <Separator />

      {/* Mandatory Criteria */}
      <div className="flex flex-col gap-[1rem]">
        <h2 className="text-[1.125rem] font-semibold">Mandatory Criteria</h2>
        <div className="flex flex-wrap gap-[0.5rem]">
          {job.mandatoryCriteria.map((criteria, index) => (
            <span
              key={index}
              className="px-3 py-1.5 bg-slate-100 text-black rounded-full text-sm"
            >
              {criteria}
            </span>
          ))}
        </div>
      </div>

      <Separator />

      {/* Soft Skills */}
      <div className="flex flex-col gap-[1rem]">
        <h2 className="text-[1.125rem] font-semibold">Soft Skills</h2>
        <div className="flex flex-wrap gap-[0.5rem]">
          {job.softSkills.map((skill, index) => (
            <span
              key={index}
              className="px-3 py-1.5 bg-slate-100 text-black rounded-full text-sm"
            >
              {skill}
            </span>
          ))}
        </div>
      </div>

      {/* Deadline */}
      {job.deadline && (
        <>
          <Separator />
          <div className="flex flex-col gap-[0.5rem]">
            <h2 className="text-[1.125rem] font-semibold">
              Application Deadline
            </h2>
            <p className="text-[1rem] text-gray-700">
              {new Date(job.deadline).toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>
        </>
      )}

      {/* Apply Button */}
      <div className="flex justify-center mt-[2rem]">
        <button className="px-8 py-3 bg-accent text-white font-semibold rounded-lg hover:bg-accent/90 transition-colors">
          Apply Now
        </button>
      </div>
    </div>
  );
}
