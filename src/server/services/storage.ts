import "server-only";
import { UTApi } from "uploadthing/server";
import {
  fileUrlFromKey as buildFileUrl,
  keyFromFileUrl as parseFileUrl,
  StorageError,
  type AllowedMimeType,
} from "@/lib/uploaded-files";
import { downloadWithLimits, MAX_DOWNLOAD_BYTES } from "@/server/services/file-download";

const DOWNLOAD_TIMEOUT_MS = 15_000;
const APP_ID_PATTERN = /^[a-z0-9]+$/i;

function appIdFromToken(): string | undefined {
  const token = process.env.UPLOADTHING_TOKEN?.trim();
  if (!token) return undefined;
  try {
    const appId: unknown = JSON.parse(Buffer.from(token, "base64").toString("utf8")).appId;
    return typeof appId === "string" ? appId : undefined;
  } catch {
    return undefined;
  }
}

// UPLOADTHING_APP_ID must be the app the portal uploads into; without it, the ID inside UPLOADTHING_TOKEN
// is used. Either way it becomes part of every download host, so anything but letters and digits is refused.
function uploadThingAppId(): string {
  const appId = process.env.UPLOADTHING_APP_ID?.trim() || appIdFromToken();
  if (!appId || !APP_ID_PATTERN.test(appId)) throw new StorageError("NOT_CONFIGURED");
  return appId;
}

export function fileUrlFromKey(key: string): string {
  return buildFileUrl(uploadThingAppId(), key);
}

export function keyFromFileUrl(url: string): string | null {
  return parseFileUrl(url, uploadThingAppId());
}

export function downloadUploadedFile(
  key: string,
): Promise<{ bytes: Buffer; mimeType: AllowedMimeType }> {
  return downloadWithLimits(fileUrlFromKey(key), {
    maxBytes: MAX_DOWNLOAD_BYTES,
    timeoutMs: DOWNLOAD_TIMEOUT_MS,
  });
}

let utapi: UTApi | null = null;

export async function deleteStoredFiles(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  const token = process.env.UPLOADTHING_TOKEN?.trim();
  if (!token) throw new StorageError("NOT_CONFIGURED");
  utapi ??= new UTApi({ token });
  const result = await utapi.deleteFiles(keys);
  if (!result.success) throw new StorageError("FETCH_FAILED");
}
