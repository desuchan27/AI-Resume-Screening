import type { ZodType } from "zod";

export class AiOutputError extends Error {
  constructor(readonly issues: string) {
    super(`AI output did not match the expected shape: ${issues}`);
    this.name = "AiOutputError";
  }
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}

// Model output is untrusted too: it is parsed and validated before anything uses it, retried once,
// and a failure reports only the failing paths, never the output itself (it can contain applicant data).
export async function generateValidated<T>(
  generate: () => Promise<string>,
  schema: ZodType<T>,
  attempts = 2,
): Promise<T> {
  let issues = "no attempts";
  for (let attempt = 0; attempt < attempts; attempt++) {
    const json = parseJson(await generate());
    if (!json.ok) {
      issues = "response was not JSON";
      continue;
    }
    const result = schema.safeParse(json.value);
    if (result.success) return result.data;
    issues = result.error.issues
      .slice(0, 5)
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.code}`)
      .join("; ");
  }
  throw new AiOutputError(issues);
}
