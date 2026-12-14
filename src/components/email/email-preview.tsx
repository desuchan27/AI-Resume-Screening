import { buildApplicantMessageEmail } from "@/emails/applicant-message";

// Preview only: tighter spacing so the email fits the panel; the text and its formatting are what gets sent.
// Links don't respond: a sandbox still lets a link navigate the frame itself, which would replace the preview.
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

// sandbox="" gives the frame an opaque origin with scripts off, so even markup that slipped past escaping couldn't
// reach the admin's session.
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
