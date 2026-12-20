import { sniffMimeType, StorageError, type AllowedMimeType } from "@/lib/uploaded-files";

// No "server-only" import: that guard only resolves inside Next's bundler, and node:test loads this file
// directly. It holds no secrets; storage.ts is the server-only entry point that calls it.

export const MAX_DOWNLOAD_BYTES = 8 * 1024 * 1024;

// Reads chunk by chunk and stops past the limit, so a missing or false Content-Length can't make the
// server buffer an arbitrarily large body.
export async function readWithLimit(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
): Promise<Buffer> {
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
    res = await fetchImpl(url, {
      redirect: "error",
      signal: AbortSignal.timeout(options.timeoutMs),
      cache: "no-store",
    });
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
