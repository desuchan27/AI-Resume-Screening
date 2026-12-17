import "server-only";
import { GoogleGenAI } from "@google/genai";

export class GeminiNotConfiguredError extends Error {
  constructor() {
    super("AI analysis is not configured (GEMINI_API_KEY is not set)");
    this.name = "GeminiNotConfiguredError";
  }
}

let client: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

// Created on first use so the app runs without GEMINI_API_KEY; applications are then saved without an analysis.
export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new GeminiNotConfiguredError();
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

// Model names live in env so switching models is a config change, not a code change.
export function analysisModel(): string {
  return process.env.GEMINI_ANALYSIS_MODEL?.trim() || "gemini-2.5-pro";
}

export function extractionModel(): string {
  return process.env.GEMINI_EXTRACTION_MODEL?.trim() || "gemini-2.5-flash";
}

export function isGeminiRegionUnsupportedError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const lowered = message.toLowerCase();
  return (
    lowered.includes("user location is not supported") || lowered.includes("failed_precondition")
  );
}
