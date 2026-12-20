import "server-only";
import { GoogleGenAI } from "@google/genai";
import { env } from "@/env";

export class GeminiNotConfiguredError extends Error {
  constructor() {
    super("AI analysis is not configured (GEMINI_API_KEY is not set)");
    this.name = "GeminiNotConfiguredError";
  }
}

let client: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(env.GEMINI_API_KEY);
}

// Created on first use so the app runs without GEMINI_API_KEY; applications are then saved without an analysis.
export function getGeminiClient(): GoogleGenAI {
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) throw new GeminiNotConfiguredError();
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

// Model names live in env so switching models is a config change, not a code change.
export function analysisModel(): string {
  return env.GEMINI_ANALYSIS_MODEL;
}

export function extractionModel(): string {
  return env.GEMINI_EXTRACTION_MODEL;
}

export function isGeminiRegionUnsupportedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const lowered = message.toLowerCase();
  return (
    lowered.includes("user location is not supported") || lowered.includes("failed_precondition")
  );
}
