import "server-only";
import {
  downloadWithLimits,
  fileUrlFromKey as buildFileUrl,
  keyFromFileUrl as parseFileUrl,
  MAX_DOWNLOAD_BYTES,
  StorageError,
  type AllowedMimeType,
} from "@/lib/uploaded-files";

const DOWNLOAD_TIMEOUT_MS = 15_000;

// UPLOADTHING_APP_ID must be the app the portal uploads into. Without it, the app ID inside
// UPLOADTHING_TOKEN (base64 JSON) is used, so one key is enough when both apps share an UploadThing app.
function uploadThingAppId(): string {
  const explicit = process.env.UPLOADTHING_APP_ID?.trim();
  if (explicit) return explicit;

  const token = process.env.UPLOADTHING_TOKEN?.trim();
  if (token) {
    try {
      const appId: unknown = JSON.parse(Buffer.from(token, "base64").toString("utf8")).appId;
      if (typeof appId === "string" && /^[a-z0-9]+$/i.test(appId)) return appId;
    } catch {
      // Not a v7 token; fall through to the configuration error.
    }
  }
  throw new StorageError("NOT_CONFIGURED");
}

export function fileUrlFromKey(key: string): string {
  return buildFileUrl(uploadThingAppId(), key);
}

export function keyFromFileUrl(url: string): string | null {
  return parseFileUrl(url, uploadThingAppId());
}

export function downloadUploadedFile(key: string): Promise<{ bytes: Buffer; mimeType: AllowedMimeType }> {
  return downloadWithLimits(fileUrlFromKey(key), { maxBytes: MAX_DOWNLOAD_BYTES, timeoutMs: DOWNLOAD_TIMEOUT_MS });
}
