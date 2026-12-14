import { test } from "node:test";
import assert from "node:assert/strict";
import {
  downloadWithLimits,
  fileUrlFromKey,
  keyFromFileUrl,
  readWithLimit,
  sniffMimeType,
  StorageError,
} from "./uploaded-files";

const APP_ID = "abc123";

test("keys map to this app's UploadThing URL", () => {
  assert.equal(fileUrlFromKey(APP_ID, "Ezs8NjB7pTRl.pdf"), "https://abc123.ufs.sh/f/Ezs8NjB7pTRl.pdf");
});

test("keys that could change the URL are refused", () => {
  for (const key of ["", "..", "../x", "a/b", "a?b", "a#b", "%2e%2e", ".hidden", "a b"]) {
    assert.throws(() => fileUrlFromKey(APP_ID, key), StorageError, key);
  }
});

test("only URLs on our hosts map back to a key", () => {
  assert.equal(keyFromFileUrl("https://abc123.ufs.sh/f/Ezs8NjB7", APP_ID), "Ezs8NjB7");
  assert.equal(keyFromFileUrl("https://utfs.io/f/2e0fdb64-9957-6g9lx5.pdf", APP_ID), "2e0fdb64-9957-6g9lx5.pdf");
  for (const url of [
    "https://other.ufs.sh/f/Ezs8NjB7",
    "http://abc123.ufs.sh/f/Ezs8NjB7",
    "https://abc123.ufs.sh/x/Ezs8NjB7",
    "https://abc123.ufs.sh/f/a/b",
    "https://abc123.ufs.sh.evil.example/f/Ezs8NjB7",
    "http://169.254.169.254/latest/meta-data",
    "not a url",
  ]) {
    assert.equal(keyFromFileUrl(url, APP_ID), null, url);
  }
});

test("file types come from magic bytes", () => {
  const bytes = (...values: number[]) => Uint8Array.from(values);
  assert.equal(sniffMimeType(new TextEncoder().encode("%PDF-1.7\n")), "application/pdf");
  assert.equal(sniffMimeType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0)), "image/png");
  assert.equal(sniffMimeType(bytes(0xff, 0xd8, 0xff, 0xe0)), "image/jpeg");
  assert.equal(sniffMimeType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  assert.equal(sniffMimeType(new TextEncoder().encode("<html><body>resume.pdf</body></html>")), null);
  assert.equal(sniffMimeType(new Uint8Array()), null);
});

function streamOf(chunks: number[]): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      for (const size of chunks) controller.enqueue(new Uint8Array(size));
      controller.close();
    },
  });
}

test("reading stops past the byte limit", async () => {
  assert.equal((await readWithLimit(streamOf([4, 4]), 8)).byteLength, 8);
  await assert.rejects(readWithLimit(streamOf([4, 4, 1]), 8), (error: unknown) => {
    return error instanceof StorageError && error.code === "TOO_LARGE";
  });
});

const LIMITS = { maxBytes: 16, timeoutMs: 1_000 };
const PDF = new TextEncoder().encode("%PDF-1.7\n");

function fakeFetch(response: Response | Error, seen: RequestInit[] = []): typeof fetch {
  return async (_input, init) => {
    seen.push(init ?? {});
    if (response instanceof Error) throw response;
    return response;
  };
}

async function rejectsWith(promise: Promise<unknown>, code: string) {
  await assert.rejects(promise, (error: unknown) => error instanceof StorageError && error.code === code);
}

test("downloads refuse redirects and return the sniffed type", async () => {
  const seen: RequestInit[] = [];
  const file = await downloadWithLimits("https://abc123.ufs.sh/f/k", LIMITS, fakeFetch(new Response(PDF), seen));
  assert.equal(file.mimeType, "application/pdf");
  assert.equal(seen[0].redirect, "error");
});

test("a redirect or network error is FETCH_FAILED", async () => {
  await rejectsWith(downloadWithLimits("https://x", LIMITS, fakeFetch(new TypeError("redirect"))), "FETCH_FAILED");
  await rejectsWith(downloadWithLimits("https://x", LIMITS, fakeFetch(new Response("no", { status: 404 }))), "FETCH_FAILED");
});

test("an oversized body is refused by header or by stream", async () => {
  const declared = new Response(PDF, { headers: { "content-length": "9999" } });
  await rejectsWith(downloadWithLimits("https://x", LIMITS, fakeFetch(declared)), "TOO_LARGE");
  const undeclared = new Response(streamOf([10, 10]));
  await rejectsWith(downloadWithLimits("https://x", LIMITS, fakeFetch(undeclared)), "TOO_LARGE");
});

test("an HTML page named like a PDF is refused", async () => {
  const html = new Response("<html>resume.pdf</html>", { headers: { "content-type": "application/pdf" } });
  await rejectsWith(downloadWithLimits("https://x", { ...LIMITS, maxBytes: 1024 }, fakeFetch(html)), "UNSUPPORTED_TYPE");
});
