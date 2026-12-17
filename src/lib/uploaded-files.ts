export const FILE_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;

export type AllowedMimeType = "application/pdf" | "image/png" | "image/jpeg" | "image/webp";

export type StorageErrorCode =
  "INVALID_KEY" | "NOT_CONFIGURED" | "FETCH_FAILED" | "TOO_LARGE" | "UNSUPPORTED_TYPE";

export class StorageError extends Error {
  constructor(readonly code: StorageErrorCode) {
    super(`Uploaded file could not be used: ${code}`);
    this.name = "StorageError";
  }
}

const LEGACY_HOST = "utfs.io";

function appHost(appId: string): string {
  return `${appId}.ufs.sh`;
}

export function fileUrlFromKey(appId: string, key: string): string {
  if (!FILE_KEY_PATTERN.test(key)) throw new StorageError("INVALID_KEY");
  return `https://${appHost(appId)}/f/${encodeURIComponent(key)}`;
}

// Older rows and the current portal store full URLs. Only URLs on this app's UploadThing host (or the
// legacy shared host) map back to a key; anything else is treated as not ours.
export function keyFromFileUrl(value: string, appId: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.hostname !== appHost(appId) && url.hostname !== LEGACY_HOST) return null;

  const match = url.pathname.match(/^\/f\/([^/]+)$/);
  if (!match) return null;
  let key: string;
  try {
    key = decodeURIComponent(match[1]);
  } catch {
    return null;
  }
  return FILE_KEY_PATTERN.test(key) ? key : null;
}

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

// The file's own bytes decide its type; a Content-Type header or a file extension can say anything.
export function sniffMimeType(bytes: Uint8Array): AllowedMimeType | null {
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8))
    return "image/webp";
  return null;
}
