import { EmailManagementForm } from "@/components/forms/email-management-form";
import Separator from "@/components/layout/separator";
import { getAllEmailTemplates } from "@/server/actions/email-templates";

export const metadata = {
    title: "Email Management | AI Resume Screening",
    description: "Manage email templates for the recruitment process.",
};

export default async function EmailManagementPage() {
    const result = await getAllEmailTemplates();

    return (
        <>
        <Separator />
            {!result.ok ? (
                <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200">
                    Error loading templates: {result.message}
                </div>
            ) : (
                <EmailManagementForm initialTemplates={result.data} />
            )}
        </>
    );
}