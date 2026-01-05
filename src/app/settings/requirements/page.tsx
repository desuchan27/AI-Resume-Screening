import { getAllRequirements } from "@/server/requirement";
import Separator from "@/components/layout/separator";
import { RequirementsManager } from "./requirements-manager";

async function RequirementsPage() {
  const result = await getAllRequirements();
  const requirements =
    result.success && result.requirements ? result.requirements : [];

  return (
    <div className="flex flex-col gap-[3rem]">
      <div className="flex flex-col gap-[1.5rem]">
        <div className="flex flex-row justify-between items-start">
          <div className="flex flex-col gap-[0.5rem]">
            <h1 className="text-[2rem] font-bold">Requirement Management</h1>
            <p className="text-[1rem] text-slate-600">
              Manage document requirements for job applications. Define which
              documents applicants must submit.
            </p>
          </div>
        </div>
      </div>
      <Separator />
      <RequirementsManager initialRequirements={requirements} />
    </div>
  );
}

export default RequirementsPage;
