import { EmailManagementForm } from "@/components/forms/email-management-form";
import Separator from "@/components/layout/separator";
import { getAllEmailTemplates } from "@/server/actions/email-templates";

export const metadata = {
    title: "Email Management | AI Resume Screening",
    description: "Manage email templates for the recruitment process.",
};

export default async function EmailManagementPage() {
    const { templates, error } = await getAllEmailTemplates();

    return (
        <>
        <Separator />
            {error ? (
                <div className="p-4 bg-red-50 text-red-700 rounded-lg border border-red-200">
                    Error loading templates: {error}
                </div>
            ) : (
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                <EmailManagementForm initialTemplates={templates as any[]} />
            )}
        </>
    );
}