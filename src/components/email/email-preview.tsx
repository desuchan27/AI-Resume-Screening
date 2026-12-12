import { renderApplicantEmail } from "@/lib/email/render-message";

// A sandbox still lets a link navigate the frame itself, which replaces the preview (and most sites refuse to be
// framed). Links stay visible but don't respond; the sent email is unaffected.
const PREVIEW_STYLE = "<style>a { pointer-events: none; cursor: default; }</style>";

// sandbox="" gives the frame an opaque origin with scripts off, so even markup that slipped past escaping couldn't
// reach the admin's session.
export function EmailPreview({ subject, message }: { subject: string; message: string }) {
  const html = renderApplicantEmail({
    subject: subject.trim() || "No subject",
    message: message.trim() || "Your message will appear here...",
  }).replace("</head>", `${PREVIEW_STYLE}</head>`);

  return (
    <iframe
      title="Email preview"
      sandbox=""
      srcDoc={html}
      className="w-full h-full min-h-[400px] rounded-lg border border-slate-200 bg-white"
    />
  );
}
