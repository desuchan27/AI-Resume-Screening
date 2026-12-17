import { buildApplicantMessageEmail } from "@/emails/applicant-message";

// Preview only: tighter spacing to fit the panel, and inert links, since a click would navigate the frame away.
const PREVIEW_STYLE = `<style>
  body { background-color: #ffffff !important; }
  .email-outer { padding: 0 !important; }
  .email-card { max-width: none !important; border-radius: 0 !important; box-shadow: none !important; }
  .email-header { padding: 20px 24px 16px !important; border-radius: 0 !important; }
  .email-header h1 { font-size: 18px !important; }
  .email-content { padding: 24px !important; }
  .email-footer { padding: 16px 24px !important; border-radius: 0 !important; }
  a { pointer-events: none; cursor: default; }
</style>`;

// An empty sandbox turns scripts off and isolates the frame, so markup that slipped past escaping can't reach the admin's session.
export function EmailPreview({ subject, message }: { subject: string; message: string }) {
  const { html } = buildApplicantMessageEmail({
    subject: subject.trim() || "No subject",
    message: message.trim() || "Your message will appear here...",
  });
  const previewHtml = html.replace("</head>", `${PREVIEW_STYLE}</head>`);

  return (
    <iframe
      title="Email preview"
      sandbox=""
      srcDoc={previewHtml}
      className="block w-full h-full min-h-[520px] bg-white"
    />
  );
}
