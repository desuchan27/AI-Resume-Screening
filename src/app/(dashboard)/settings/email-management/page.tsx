import { EmailManagementForm } from "@/components/forms/email-management-form";
import Separator from "@/components/layout/separator";
import { getEmailTemplatesForAdmin } from "@/server/data/email-templates";

export const metadata = {
  title: "Email Management | AI Resume Screening",
  description: "Manage email templates for the recruitment process.",
};

export default async function EmailManagementPage() {
  const templates = await getEmailTemplatesForAdmin();
  return (
    <>
      <Separator />
      <EmailManagementForm initialTemplates={templates} />
    </>
  );
}
