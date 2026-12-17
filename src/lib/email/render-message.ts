import { escapeHtml, html, raw, type SafeHtml } from "@/lib/email/html";

export const MESSAGE_PLACEHOLDERS = [
  "name",
  "jobTitle",
  "date",
  "time",
  "location",
  "notes",
] as const;

const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;
const PARAGRAPH_STYLE = "margin: 0 0 16px; font-size: 16px; line-height: 24px; color: #3f3f46;";

export function findUnknownPlaceholders(text: string): string[] {
  const known = new Set<string>(MESSAGE_PLACEHOLDERS);
  const names = [...text.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]);
  return [...new Set(names.filter((name) => !known.has(name)))];
}

// Runs on already-escaped text, so a URL can't carry markup; it stops at an escaped quote or angle bracket.
function linkify(escaped: string): string {
  return escaped.replace(/https:\/\/(?:(?!&quot;|&#39;|&lt;|&gt;)\S)+/g, (match) => {
    const trailing = match.match(/[.,;:!?)]+$/)?.[0] ?? "";
    const url = match.slice(0, match.length - trailing.length);
    return `<a href="${url}" style="color: #6d7d17;">${url}</a>${trailing}`;
  });
}

// Plain text in, HTML out: each paragraph is escaped first, so the only markup is the links and
// line breaks added here.
export function renderMessageHtml(message: string): SafeHtml {
  const paragraphs = message
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => raw(linkify(escapeHtml(paragraph)).replace(/\n/g, "<br>")));
  return html`${paragraphs.map((paragraph) => html`<p style="${PARAGRAPH_STYLE}">${paragraph}</p>`)}`;
}
