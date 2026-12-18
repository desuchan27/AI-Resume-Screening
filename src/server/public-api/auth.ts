import { PORTAL_HEADERS, verifyRequest } from "@/lib/portal-signature";
import { PublicApiError } from "@/server/public-api/errors";
import { env } from "@/env";

export type ApplicantContext = {
  ip: string | null;
  sessionId: string | null;
};

// During a rotation the admin accepts both values until the portal is redeployed with the new one.
function portalSecrets(): string[] {
  return [env.PORTAL_API_SECRET, env.PORTAL_API_SECRET_PREVIOUS].filter(
    (secret): secret is string => Boolean(secret),
  );
}

export function verifyPortalRequest(
  req: Request,
  body: string,
  secrets: string[] = portalSecrets(),
): ApplicantContext {
  const url = new URL(req.url);
  const applicant: ApplicantContext = {
    ip: req.headers.get(PORTAL_HEADERS.applicantIp),
    sessionId: req.headers.get(PORTAL_HEADERS.applicantSession),
  };

  const signed = {
    method: req.method,
    path: url.pathname + url.search,
    body,
    applicantIp: applicant.ip,
    applicantSession: applicant.sessionId,
    timestamp: req.headers.get(PORTAL_HEADERS.timestamp),
    signature: req.headers.get(PORTAL_HEADERS.signature),
  };

  if (!secrets.some((secret) => verifyRequest(signed, secret))) {
    throw new PublicApiError("UNAUTHORIZED");
  }
  return applicant;
}
