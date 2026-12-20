import { test } from "node:test";
import assert from "node:assert/strict";
import { StorageError } from "@/lib/uploaded-files";
import { downloadWithLimits, readWithLimit } from "@/server/services/file-download";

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
  await assert.rejects(
    promise,
    (error: unknown) => error instanceof StorageError && error.code === code,
  );
}

test("downloads refuse redirects and return the sniffed type", async () => {
  const seen: RequestInit[] = [];
  const file = await downloadWithLimits(
    "https://abc123.ufs.sh/f/k",
    LIMITS,
    fakeFetch(new Response(PDF), seen),
  );
  assert.equal(file.mimeType, "application/pdf");
  assert.equal(seen[0].redirect, "error");
});

test("a redirect or network error is FETCH_FAILED", async () => {
  await rejectsWith(
    downloadWithLimits("https://x", LIMITS, fakeFetch(new TypeError("redirect"))),
    "FETCH_FAILED",
  );
  await rejectsWith(
    downloadWithLimits("https://x", LIMITS, fakeFetch(new Response("no", { status: 404 }))),
    "FETCH_FAILED",
  );
});

test("an oversized body is refused by header or by stream", async () => {
  const declared = new Response(PDF, { headers: { "content-length": "9999" } });
  await rejectsWith(downloadWithLimits("https://x", LIMITS, fakeFetch(declared)), "TOO_LARGE");
  const undeclared = new Response(streamOf([10, 10]));
  await rejectsWith(downloadWithLimits("https://x", LIMITS, fakeFetch(undeclared)), "TOO_LARGE");
});

test("an HTML page named like a PDF is refused", async () => {
  const html = new Response("<html>resume.pdf</html>", {
    headers: { "content-type": "application/pdf" },
  });
  await rejectsWith(
    downloadWithLimits("https://x", { ...LIMITS, maxBytes: 1024 }, fakeFetch(html)),
    "UNSUPPORTED_TYPE",
  );
});
