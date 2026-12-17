import { PORTAL_HEADERS, verifyRequest } from "@/lib/portal-signature";
import { PublicApiError } from "@/server/public-api/errors";

export type ApplicantContext = {
  ip: string | null;
  sessionId: string | null;
};

const MIN_SECRET_LENGTH = 32;

function portalSecret(): string {
  const secret = process.env.PORTAL_API_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`PORTAL_API_SECRET must be set to at least ${MIN_SECRET_LENGTH} characters.`);
  }
  return secret;
}

export function verifyPortalRequest(req: Request, body: string): ApplicantContext {
  const url = new URL(req.url);
  const applicant: ApplicantContext = {
    ip: req.headers.get(PORTAL_HEADERS.applicantIp),
    sessionId: req.headers.get(PORTAL_HEADERS.applicantSession),
  };

  const valid = verifyRequest(
    {
      method: req.method,
      path: url.pathname + url.search,
      body,
      applicantIp: applicant.ip,
      applicantSession: applicant.sessionId,
      timestamp: req.headers.get(PORTAL_HEADERS.timestamp),
      signature: req.headers.get(PORTAL_HEADERS.signature),
    },
    portalSecret(),
  );

  if (!valid) throw new PublicApiError("UNAUTHORIZED");
  return applicant;
}
