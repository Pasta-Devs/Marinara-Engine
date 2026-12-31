import { findMissingGameSetupFields } from "@marinara-engine/shared";
import type { JsonRepairKind } from "../../lib/api-client";
import { translate } from "../../localization/i18n";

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

/**
 * Straightens typographic quotes. iOS Smart Punctuation turns a typed `"` into `“` or `”` even with spell check off,
 * so JSON typed on an iPhone or iPad never parses (touch panel 4, #13). Curly quotes inside game text are rare and
 * read the same straight.
 */
export function straightenQuotes(raw: string): string {
  return raw.replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"').replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'");
}

/** The words a game setup field is called in the repair dialog, by its key (startingNpcs[2].name included). */
export type MissingSetupField = { key: string; index?: number } | { key: null; raw: string };

export function describeMissingSetupField(field: string): MissingSetupField {
  const npcName = /^startingNpcs\[(\d+)\]\.name$/.exec(field);
  if (npcName) return { key: "game.setup.repair.field.startingNpcName", index: Number(npcName[1]) + 1 };
  if (field === "storyArc" || field === "worldOverview" || field === "plotTwists" || field === "startingNpcs") {
    return { key: `game.setup.repair.field.${field}` };
  }
  return { key: null, raw: field };
}

/** The repair dialog's title, by what was being made: the server's own title is kept only as a fallback. */
export function jsonRepairTitleKey(kind: JsonRepairKind | undefined): string | null {
  if (!kind) return null;
  return kind === "game_setup" ? "game.setup.repair.title" : "game.repair.title";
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
    parsed = JSON.parse(extractJsonCandidate(straightenQuotes(raw)));
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : translate("ui.stateEditor.sections.invalid"),
    };
  }
  if (kind === "game_setup") {
    const missing = findMissingGameSetupFields(parsed);
    if (missing.length) return { valid: false, parsed, missing };
  }
  return { valid: true, parsed };
}

/** What Apply sends: the request's own fields and the edited reply, its curly quotes straightened (panel 4, #13). */
export function repairApplyBody(
  applyBody: Record<string, unknown> | undefined,
  draft: string,
): Record<string, unknown> {
  return { ...(applyBody ?? {}), rawJson: straightenQuotes(draft) };
}
