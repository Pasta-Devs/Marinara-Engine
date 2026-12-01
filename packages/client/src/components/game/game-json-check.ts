import { findMissingGameSetupFields } from "@marinara-engine/shared";
import type { JsonRepairKind } from "../../lib/api-client";

export function extractJsonCandidate(raw: string): string {
  let cleaned = raw
    .trim()
    .replace(/^```(?:json|markdown)?\s*\n?/i, "")
    .replace(/\n?```\s*$/i, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) cleaned = cleaned.slice(start, end + 1);
  return cleaned.trim();
}

export type JsonCheck =
  | { valid: true; parsed: unknown }
  | { valid: false; error: string; parsed?: undefined; missing?: undefined }
  | { valid: false; parsed: unknown; missing: string[]; error?: undefined };

/**
 * Parses the draft and, for a game setup, checks the fields the server requires, so the dialog says what is
 * missing straight away instead of "JSON is valid" for a reply it then rejects (phone panel p8-09).
 */
export function validateJson(raw: string, kind?: JsonRepairKind): JsonCheck {
  let parsed: unknown;
  try {
    parsed = JSON.parse(extractJsonCandidate(raw));
  } catch (error) {
    return { valid: false, error: error instanceof Error ? error.message : "Invalid JSON" };
  }
  if (kind === "game_setup") {
    const missing = findMissingGameSetupFields(parsed);
    if (missing.length) return { valid: false, parsed, missing };
  }
  return { valid: true, parsed };
}
