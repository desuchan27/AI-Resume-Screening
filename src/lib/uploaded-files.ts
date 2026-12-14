export const MAX_DOWNLOAD_BYTES = 8 * 1024 * 1024;

export const FILE_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/;

export type AllowedMimeType = "application/pdf" | "image/png" | "image/jpeg" | "image/webp";

export type StorageErrorCode = "INVALID_KEY" | "NOT_CONFIGURED" | "FETCH_FAILED" | "TOO_LARGE" | "UNSUPPORTED_TYPE";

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
  const key = decodeURIComponent(match[1]);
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
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

// Reads chunk by chunk and stops past the limit, so a missing or false Content-Length can't make the
// server buffer an arbitrarily large body.
export async function readWithLimit(body: ReadableStream<Uint8Array>, maxBytes: number): Promise<Buffer> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new StorageError("TOO_LARGE");
    }
    chunks.push(value);
  }

  return Buffer.concat(chunks);
}

export async function downloadWithLimits(
  url: string,
  options: { maxBytes: number; timeoutMs: number },
  fetchImpl: typeof fetch = fetch,
): Promise<{ bytes: Buffer; mimeType: AllowedMimeType }> {
  let res: Response;
  try {
    // redirect: "error" keeps an allowed host from bouncing the request to an internal address.
    res = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(options.timeoutMs), cache: "no-store" });
  } catch {
    throw new StorageError("FETCH_FAILED");
  }
  if (!res.ok || !res.body) throw new StorageError("FETCH_FAILED");

  if (Number(res.headers.get("content-length") ?? 0) > options.maxBytes) {
    await res.body.cancel();
    throw new StorageError("TOO_LARGE");
  }

  const bytes = await readWithLimit(res.body, options.maxBytes);
  const mimeType = sniffMimeType(bytes);
  if (!mimeType) throw new StorageError("UNSUPPORTED_TYPE");
  return { bytes, mimeType };
}
