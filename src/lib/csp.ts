// The portal keeps an identical copy (see shared-files.md in architecture-docs); each app passes the
// origins it needs through `allow`.

type ExtendableDirective = "script-src" | "img-src" | "connect-src" | "frame-src";

export interface CspOptions {
  nonce: string;
  isDev: boolean;
  allow?: Partial<Record<ExtendableDirective, string[]>>;
}

// Report-only until both apps have run a week with no legitimate violations; enforcing is this one change.
export const CSP_HEADER = "Content-Security-Policy-Report-Only";
export const CSP_REPORT_PATH = "/api/csp-report";

export function createNonce(): string {
  return btoa(crypto.randomUUID());
}

export function buildContentSecurityPolicy({ nonce, isDev, allow = {} }: CspOptions): string {
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    [
      "script-src",
      [
        "'self'",
        `'nonce-${nonce}'`,
        "'strict-dynamic'",
        // React rebuilds server error stacks with eval in development only.
        ...(isDev ? ["'unsafe-eval'"] : []),
        ...(allow["script-src"] ?? []),
      ],
    ],
    // React style props and Tailwind need inline styles; an injected style can't run code.
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", ...(allow["img-src"] ?? [])]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'", ...(allow["connect-src"] ?? [])]],
    ["frame-src", ["'self'", ...(allow["frame-src"] ?? [])]],
    ["frame-ancestors", ["'none'"]],
    ["form-action", ["'self'"]],
    ["base-uri", ["'self'"]],
    ["object-src", ["'none'"]],
    ["report-uri", [CSP_REPORT_PATH]],
  ];
  const policy = directives.map(([name, sources]) => `${name} ${sources.join(" ")}`);
  // Development runs on http://localhost, which upgrading to https would break.
  if (!isDev) policy.push("upgrade-insecure-requests");
  return policy.join("; ");
}
