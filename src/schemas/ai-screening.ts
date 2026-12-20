import { Type, type Schema } from "@google/genai";
import { z } from "zod";

export const DOCUMENT_AUTHENTICITY = ["LIKELY_AUTHENTIC", "UNCERTAIN", "SUSPICIOUS"] as const;

// There is deliberately no total score, band or decision here: those come from our own SAW code.
export const screeningResult = z.object({
  qualificationScores: z
    .array(
      z.object({
        qualificationId: z.string().max(100),
        score: z.number().int().min(0).max(100),
        evidence: z.string().max(1_000),
      }),
    )
    .max(50),
  documentChecks: z
    .array(
      z.object({
        requirementName: z.string().max(200),
        present: z.boolean(),
        authenticity: z.enum(DOCUMENT_AUTHENTICITY),
        notes: z.string().max(500),
      }),
    )
    .max(50),
  redFlags: z.array(z.string().max(300)).max(20),
  summary: z.string().max(2_000),
  injectionSuspected: z.boolean(),
});

export type ScreeningResult = z.infer<typeof screeningResult>;

// Gemini's own schema format; screening-schema.test.ts checks it lists the same fields as the zod schema.
export const screeningResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    qualificationScores: {
      type: Type.ARRAY,
      maxItems: "50",
      items: {
        type: Type.OBJECT,
        properties: {
          qualificationId: { type: Type.STRING },
          score: { type: Type.INTEGER, minimum: 0, maximum: 100 },
          evidence: { type: Type.STRING },
        },
        required: ["qualificationId", "score", "evidence"],
      },
    },
    documentChecks: {
      type: Type.ARRAY,
      maxItems: "50",
      items: {
        type: Type.OBJECT,
        properties: {
          requirementName: { type: Type.STRING },
          present: { type: Type.BOOLEAN },
          authenticity: { type: Type.STRING, enum: [...DOCUMENT_AUTHENTICITY] },
          notes: { type: Type.STRING },
        },
        required: ["requirementName", "present", "authenticity", "notes"],
      },
    },
    redFlags: { type: Type.ARRAY, maxItems: "20", items: { type: Type.STRING } },
    summary: { type: Type.STRING },
    injectionSuspected: { type: Type.BOOLEAN },
  },
  required: ["qualificationScores", "documentChecks", "redFlags", "summary", "injectionSuspected"],
  propertyOrdering: [
    "qualificationScores",
    "documentChecks",
    "redFlags",
    "summary",
    "injectionSuspected",
  ],
};

export function prefillValuesResult(allowedKeys: [string, ...string[]]) {
  return z.object({
    values: z
      .array(z.object({ fieldKey: z.enum(allowedKeys), value: z.string().max(1_000) }))
      .max(100),
  });
}

export function prefillResponseSchema(allowedKeys: string[]): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      values: {
        type: Type.ARRAY,
        maxItems: "100",
        items: {
          type: Type.OBJECT,
          properties: {
            fieldKey: { type: Type.STRING, enum: allowedKeys },
            value: { type: Type.STRING },
          },
          required: ["fieldKey", "value"],
        },
      },
    },
    required: ["values"],
  };
}
