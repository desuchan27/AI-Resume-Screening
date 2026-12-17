import { test } from "node:test";
import assert from "node:assert/strict";
import type { Schema } from "@google/genai";
import { z } from "zod";
import { AiOutputError, generateValidated } from "@/lib/ai-output";
import { screeningResponseSchema, screeningResult } from "@/schemas/ai-screening";

function zodKeys(schema: z.ZodType): unknown {
  if (schema instanceof z.ZodObject) {
    return Object.fromEntries(
      Object.entries(schema.shape).map(([key, value]) => [key, zodKeys(value as z.ZodType)]),
    );
  }
  if (schema instanceof z.ZodArray) return [zodKeys(schema.element as z.ZodType)];
  return true;
}

function geminiKeys(schema: Schema): unknown {
  if (schema.properties) {
    assert.deepEqual(
      [...(schema.required ?? [])].sort(),
      Object.keys(schema.properties).sort(),
      "all fields required",
    );
    return Object.fromEntries(
      Object.entries(schema.properties).map(([key, value]) => [key, geminiKeys(value)]),
    );
  }
  if (schema.items) return [geminiKeys(schema.items)];
  return true;
}

test("the Gemini response schema has the same fields as the zod schema", () => {
  assert.deepEqual(geminiKeys(screeningResponseSchema), zodKeys(screeningResult));
});

const valid = {
  qualificationScores: [{ qualificationId: "q1", score: 80, evidence: "Built two React apps." }],
  documentChecks: [
    { requirementName: "Resume", present: true, authenticity: "LIKELY_AUTHENTIC", notes: "" },
  ],
  redFlags: [],
  summary: "Solid frontend experience.",
  injectionSuspected: false,
};

test("valid output passes on the first try", async () => {
  let calls = 0;
  const result = await generateValidated(
    async () => (calls++, JSON.stringify(valid)),
    screeningResult,
  );
  assert.equal(calls, 1);
  assert.equal(result.qualificationScores[0].score, 80);
});

test("invalid output is retried once, then refused without echoing it", async () => {
  const outputs = [
    "not json at all",
    JSON.stringify({
      ...valid,
      qualificationScores: [
        { qualificationId: "q1", score: 140, evidence: "secret applicant text" },
      ],
    }),
  ];
  let calls = 0;
  await assert.rejects(
    generateValidated(async () => outputs[calls++], screeningResult),
    (error: unknown) =>
      error instanceof AiOutputError &&
      error.message.includes("qualificationScores.0.score") &&
      !error.message.includes("secret"),
  );
  assert.equal(calls, 2);
});

test("a bad first answer and a good second one succeeds", async () => {
  const outputs = ["{}", JSON.stringify(valid)];
  let calls = 0;
  const result = await generateValidated(async () => outputs[calls++], screeningResult);
  assert.equal(calls, 2);
  assert.equal(result.summary, valid.summary);
});
