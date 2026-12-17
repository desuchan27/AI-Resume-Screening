import { JobForm} from "@/components/job/job-form/job-form";
import Separator from "@/components/layout/separator";

import { Title } from "@/components/typography/title";

export default function AddJobPage() {
  return (
    <div className="flex flex-col gap-[1.5rem]">
      <Title
        title="Post a New Job"
        subtitle="Fill in the job information to start accepting and screening applicants."
        textAlign="left"
      />
      <Separator />
      <JobForm type="add" />
    </div>
  );
}
