import { getFolderImportEntries, isJsonRecord, isRegexApplyMode, type RegexApplyMode } from "@marinara-engine/shared";
import type { RegexScriptRow } from "../hooks/use-regex-scripts";
import { translate } from "../localization/i18n";
import { parseBooleanValue } from "./custom-tool-transfer";

export function parseStringArray(value: unknown): string[] {
  const parsed = (() => {
    if (Array.isArray(value)) return value;
    if (typeof value !== "string") return [];
    try {
      const json = JSON.parse(value);
      return Array.isArray(json) ? json : [];
    } catch {
      return [];
    }
  })();

  return parsed.filter((item): item is string => typeof item === "string");
}

function parseNullableNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function looksLikeSillyTavernRegex(entry: Record<string, unknown>): boolean {
  return (
    typeof entry.scriptName === "string" ||
    (Array.isArray(entry.placement) && entry.placement.some((placement) => typeof placement === "number")) ||
    "markdownOnly" in entry ||
    "markdown_only" in entry ||
    "onlyFormatDisplay" in entry
  );
}

function readRegexApplyMode(entry: Record<string, unknown>): RegexApplyMode {
  if (isRegexApplyMode(entry.applyMode)) return entry.applyMode;
  const promptOnly =
    parseBooleanValue(entry.promptOnly, false) ||
    parseBooleanValue(entry.prompt_only, false) ||
    parseBooleanValue(entry.onlyFormatPrompt, false);
  const markdownOnly =
    parseBooleanValue(entry.markdownOnly, false) ||
    parseBooleanValue(entry.markdown_only, false) ||
    parseBooleanValue(entry.onlyFormatDisplay, false);
  if (promptOnly && !markdownOnly) return "prompt";
  if (markdownOnly && !promptOnly) return "display";
  // SillyTavern: both switches off edits the chat message itself, which is Change the saved message here.
  if (looksLikeSillyTavernRegex(entry)) return promptOnly && markdownOnly ? "both" : "message";
  return promptOnly ? "prompt" : "display";
}

export function serializeRegexScript(script: RegexScriptRow, withCharacterIds = true) {
  return {
    name: script.name,
    enabled: parseBooleanValue(script.enabled),
    findRegex: script.findRegex,
    replaceString: script.replaceString,
    trimStrings: parseStringArray(script.trimStrings),
    trimScope: script.trimScope === "match" ? ("match" as const) : ("result" as const),
    placement: parseStringArray(script.placement),
    flags: script.flags,
    promptOnly: parseBooleanValue(script.promptOnly, false),
    applyMode: isRegexApplyMode(script.applyMode)
      ? script.applyMode
      : readRegexApplyMode(script as unknown as Record<string, unknown>),
    ...(withCharacterIds ? { targetCharacterIds: parseStringArray(script.targetCharacterIds) } : {}),
    targetPromptPresetIds: parseStringArray(script.targetPromptPresetIds),
    order: script.order,
    minDepth: script.minDepth,
    maxDepth: script.maxDepth,
  };
}

/**
 * The regex export file. A character's export leaves out targetCharacterIds, since importing it scopes the scripts to
 * the character it lands on.
 */
export function createRegexScriptExport(scripts: RegexScriptRow[], { withCharacterIds = true } = {}) {
  return {
    kind: "marinara.regex-scripts",
    version: 1,
    exportedAt: new Date().toISOString(),
    regexScripts: scripts.map((script) => serializeRegexScript(script, withCharacterIds)),
  };
}

/** The scripts in an imported file: a Marinara export, a bare list, or one script on its own. */
export function getRegexImportEntries(parsed: unknown): unknown[] {
  return getFolderImportEntries(parsed, ["regexScripts", "regexes", "scripts"]);
}

/** What the server answers for one script: its new ID, or what is wrong with it. */
export type RegexImportResult = { id: string } | { details: unknown };

/** What is wrong with a script the server didn't import, from its result. */
export function describeImportProblem(result: { details: unknown }): string {
  const [issue] = Array.isArray(result.details) ? result.details : [];
  if (!isJsonRecord(issue) || typeof issue.message !== "string") return translate("ui.regex.failedToImport");
  return issue.path ? `${issue.path}: ${issue.message}` : issue.message;
}

export function getNextRegexOrderBase(regexScripts: RegexScriptRow[] | undefined) {
  return (regexScripts ?? []).reduce((maxOrder, script) => Math.max(maxOrder, script.order), -1) + 1;
}

/** Why a SillyTavern script can't be imported: it runs only where regex scripts here don't. */
export function regexImportSkipReason(entry: unknown): string | null {
  if (!isJsonRecord(entry) || !Array.isArray(entry.placement) || entry.placement.length === 0) return null;
  const runsHere = entry.placement.some(
    (placement) =>
      placement === 0 || placement === 1 || placement === 2 || placement === "ai_output" || placement === "user_input",
  );
  return runsHere ? null : translate("ui.regex.importSkippedPlacement");
}

export function getUnsupportedStRegexPlacements(entry: unknown): number[] {
  if (!isJsonRecord(entry) || !Array.isArray(entry.placement)) return [];
  return entry.placement.filter(
    (placement): placement is number =>
      typeof placement === "number" && placement !== 0 && placement !== 1 && placement !== 2,
  );
}

export function normalizeRegexImportEntry(entry: unknown, fallbackOrder: number) {
  if (!isJsonRecord(entry)) return null;
  const name =
    typeof entry.name === "string" ? entry.name : typeof entry.scriptName === "string" ? entry.scriptName : "";
  let findRegex = typeof entry.findRegex === "string" ? entry.findRegex : "";
  let flags = typeof entry.flags === "string" ? entry.flags : "gi";
  const delimited = findRegex.match(/^\/(.+)\/([dgimsuy]*)$/s);
  if (delimited) {
    findRegex = delimited[1] ?? "";
    flags = delimited[2] || "g";
  }
  if (!name || !findRegex) return null;

  const stPlacementMap: Record<number, string> = { 0: "ai_output", 1: "user_input", 2: "ai_output" };
  const rawPlacement = Array.isArray(entry.placement) ? entry.placement : [];
  const mappedPlacement = rawPlacement
    .map((placementValue) => (typeof placementValue === "number" ? stPlacementMap[placementValue] : placementValue))
    .filter(
      (placementValue): placementValue is string => placementValue === "ai_output" || placementValue === "user_input",
    );
  // A SillyTavern script that runs only on slash commands, World Info or reasoning has nothing to run on here.
  if (rawPlacement.length > 0 && mappedPlacement.length === 0) return null;

  // SillyTavern trims only the matched text; Marinara's own exports say which rule they use.
  const trimScope =
    entry.trimScope === "match" || entry.trimScope === "result"
      ? entry.trimScope
      : looksLikeSillyTavernRegex(entry) || !("promptOnly" in entry || "applyMode" in entry)
        ? "match"
        : "result";
  return {
    name,
    enabled: parseBooleanValue(entry.enabled, entry.disabled === undefined ? true : !parseBooleanValue(entry.disabled)),
    findRegex,
    replaceString: typeof entry.replaceString === "string" ? entry.replaceString : "",
    trimStrings: parseStringArray(entry.trimStrings),
    trimScope,
    placement: mappedPlacement.length > 0 ? mappedPlacement : ["ai_output"],
    flags,
    promptOnly: readRegexApplyMode(entry) === "prompt",
    applyMode: readRegexApplyMode(entry),
    targetCharacterIds: parseStringArray(entry.targetCharacterIds),
    targetPromptPresetIds: parseStringArray(entry.targetPromptPresetIds),
    order: typeof entry.order === "number" ? fallbackOrder + entry.order : fallbackOrder,
    minDepth: parseNullableNumber(entry.minDepth),
    maxDepth: parseNullableNumber(entry.maxDepth),
  };
}

/**
 * What came of an imported file. `scripts` holds what each entry was made into, null for one that was not sent.
 * `results` holds the server's answers for the others, in order.
 */
export function summarizeRegexImport(
  entries: readonly unknown[],
  scripts: readonly ({ name: string } | null | undefined)[],
  results: readonly RegexImportResult[],
) {
  let imported = 0;
  let answered = 0;
  const failed: string[] = [];
  const warnings: string[] = [];
  for (const [index, entry] of entries.entries()) {
    const number = index + 1;
    const script = scripts[index];
    if (!script) {
      const reason = regexImportSkipReason(entry) ?? translate("ui.regex.importEntryMissingFields");
      failed.push(translate("ui.regex.importEntryRejected", { number, reason }));
      continue;
    }
    const result = results[answered++]!;
    if ("details" in result) {
      const reason = describeImportProblem(result);
      failed.push(
        translate("ui.characters.characterregexsection.importEntryFailed", { number, name: script.name, reason }),
      );
      continue;
    }
    imported++;
    const unsupportedPlacements = getUnsupportedStRegexPlacements(entry);
    if (unsupportedPlacements.length > 0) {
      warnings.push(
        translate("ui.panels.presetspanel.ignoredUnsupportedRegexPlacements", {
          count: unsupportedPlacements.length,
          value1: number,
          value2: unsupportedPlacements.join(", "),
        }),
      );
    }
  }
  return { imported, failed, warnings };
}
