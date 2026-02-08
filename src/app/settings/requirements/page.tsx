import { getAllRequirements } from "@/server/requirement";
import Separator from "@/components/layout/separator";
import { RequirementsManager } from "./requirements-manager";

export const dynamic = "force-dynamic";

async function RequirementsPage() {
  const result = await getAllRequirements();
  const requirements =
    result.success && result.requirements ? result.requirements : [];

  return (
    <>
      <Separator />
      <RequirementsManager initialRequirements={requirements} />
    </>
  );
}

export default RequirementsPage;
