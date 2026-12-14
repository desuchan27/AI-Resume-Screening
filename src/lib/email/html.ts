const RAW = Symbol("raw");

export type SafeHtml = { readonly [RAW]: string; toString(): string };

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Marks a string as already-safe HTML. Only for markup built by code, never for user input. */
export function raw(value: string): SafeHtml {
  return { [RAW]: value, toString: () => value };
}

function isSafeHtml(value: unknown): value is SafeHtml {
  return typeof value === "object" && value !== null && RAW in value;
}

function render(value: unknown): string {
  if (value === null || value === undefined || value === false) return "";
  if (Array.isArray(value)) return value.map(render).join("");
  if (isSafeHtml(value)) return value[RAW];
  return escapeHtml(String(value));
}

// Every interpolated value is escaped unless it is itself the result of html`` or raw(), so nesting
// templates works and nothing reaches the markup unescaped by accident.
export function html(strings: TemplateStringsArray, ...values: unknown[]): SafeHtml {
  let out = strings[0];
  values.forEach((value, index) => {
    out += render(value) + strings[index + 1];
  });
  return raw(out);
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

// Links in emails must be https (or mailto). Plain http is allowed only for localhost, where
// development setup and reset links point.
export function safeUrl(value: string): string {
  const url = new URL(value);
  const allowed =
    url.protocol === "https:" ||
    url.protocol === "mailto:" ||
    (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname));
  if (!allowed) throw new Error(`Refusing to put a ${url.protocol} URL in an email.`);
  return url.toString();
}
