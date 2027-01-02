import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { useRegexScripts, type RegexScriptRow } from "./use-regex-scripts";
import {
  applyRegexScriptReplacement,
  formatTextQuotes,
  isPatternSafe,
  isRegexApplyMode,
  resolveRegexPatternLiteralMacros,
  resolveScopedRegexMode,
  type RegexPlacement,
  type ScopedRegexMode,
  type RegexApplyMode,
} from "@marinara-engine/shared";
import { useUIStore } from "../stores/ui.store";
import { useChatStore } from "../stores/chat.store";
import { usePresets } from "./use-presets";
import {
  expectSlowRegexes,
  RegexDrawings,
  runWithoutSlowRegexes,
  type RegexDrawing,
  type RegexSteps,
} from "../lib/slow-regex";

function getApplyMode(row: RegexScriptRow): RegexApplyMode {
  return isRegexApplyMode(row.applyMode) ? row.applyMode : row.promptOnly === "true" ? "prompt" : "display";
}

/**
 * Parses a RegexScriptRow from DB into a usable form.
 */
export function parseScript(row: RegexScriptRow) {
  const placements: RegexPlacement[] = (() => {
    try {
      const parsed = JSON.parse(row.placement) as unknown;
      if (!Array.isArray(parsed)) return ["ai_output"];
      return parsed.filter(
        (placement): placement is RegexPlacement => placement === "ai_output" || placement === "user_input",
      );
    } catch {
      return ["ai_output"];
    }
  })();
  const trimStrings: string[] = (() => {
    try {
      const parsed = JSON.parse(row.trimStrings) as unknown;
      return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
    } catch {
      return [];
    }
  })();
  const targetCharacterIds: string[] = (() => {
    try {
      const parsed = JSON.parse(row.targetCharacterIds);
      return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
    } catch {
      return [];
    }
  })();
  const targetPromptPresetIds: string[] = (() => {
    try {
      const parsed = JSON.parse(row.targetPromptPresetIds);
      return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
    } catch {
      return [];
    }
  })();
  return {
    ...row,
    enabledBool: row.enabled === "true" && (!row.pausedByFolder || targetCharacterIds.length > 0),
    applyMode: getApplyMode(row),
    placements,
    trimStrings,
    targetCharacterIds,
    targetPromptPresetIds,
  };
}

type ParsedRegexScript = ReturnType<typeof parseScript>;

// Every message row asks for the scripts and gets the same fetched list, so the list is parsed once per fetch.
const parsedScriptLists = new WeakMap<readonly RegexScriptRow[], ParsedRegexScript[]>();
const NO_SCRIPTS: ParsedRegexScript[] = [];

/** The fetched scripts, parsed. The same list gives back the same parsed array, however many rows ask. */
export function parseScripts(rows: readonly RegexScriptRow[]): ParsedRegexScript[] {
  let parsed = parsedScriptLists.get(rows);
  if (!parsed) {
    parsed = rows.map(parseScript);
    parsedScriptLists.set(rows, parsed);
    expectSlowRegexes(parsed.some((script) => script.enabledBool && drawsText(script) && isSlow(script)));
  }
  return parsed;
}

// Each script's pattern is checked and compiled once, not once per message it touches. Patterns with
// macros resolve to a different source per speaker, so the key is the resolved source and its flags.
const COMPILED_PATTERN_LIMIT = 500;
const compiledPatterns = new Map<string, RegExp | "slow" | null>();

/** The compiled pattern, "slow" for one the safety check refuses (lib/slow-regex.ts runs it), or null for an invalid one. */
export function compileRegexScriptPattern(source: string, flags: string): RegExp | "slow" | null {
  const key = `${flags}\u0000${source}`;
  if (compiledPatterns.has(key)) return compiledPatterns.get(key)!;
  let compiled: RegExp | "slow" | null = null;
  try {
    compiled = new RegExp(source, flags);
    if (!isPatternSafe(source)) compiled = "slow";
  } catch {
    // A syntax error: the script does nothing.
  }
  if (compiledPatterns.size >= COMPILED_PATTERN_LIMIT) {
    const oldest = compiledPatterns.keys().next().value;
    if (oldest !== undefined) compiledPatterns.delete(oldest);
  }
  compiledPatterns.set(key, compiled);
  return compiled;
}

/** Only Prompt scripts, and those that change the saved message, never change how a message is drawn. */
const drawsText = ({ applyMode }: ParsedRegexScript) => applyMode === "display" || applyMode === "both";

/** Macros are resolved per message, so a letter stands in for them. */
const isSlow = ({ findRegex, flags }: ParsedRegexScript) =>
  compileRegexScriptPattern(findRegex.replace(/\{\{[^}]*\}\}/g, "x"), flags) === "slow";

/** Whether a user message is saved as typed, so Only Display and Both scripts apply as it is drawn. */
export function userMessageTakesDisplayRegex(extra: unknown): boolean {
  let record = extra;
  if (typeof record === "string") {
    try {
      record = JSON.parse(record) as unknown;
    } catch {
      return false;
    }
  }
  return (
    !!record &&
    typeof record === "object" &&
    (record as { displayRegexAtRender?: unknown }).displayRegexAtRender === true
  );
}

type ApplyScriptsOptions = {
  promptOnly?: boolean;
  depth?: number;
  resolveMacros?: (value: string) => string;
  targetCharacterId?: string | null;
  targetedOnly?: boolean;
  scopedMode?: ScopedRegexMode | null;
  characterId?: string | null;
  promptPresetId?: string | null;
  /** An edited message being saved: only scripts that change the saved message run. */
  savedMessage?: boolean;
  /** The user's message as it is sent and saved: only scripts that change the saved message run. */
  sending?: boolean;
};

/** One script's replacement. A pattern the safety check refuses is handed out, and its matches come back. */
export function* regexReplacementSteps(
  text: string,
  script: Pick<ParsedRegexScript, "name" | "findRegex" | "flags" | "replaceString" | "trimStrings"> & {
    trimScope?: unknown;
  },
  resolveMacros?: (value: string) => string,
): RegexSteps {
  try {
    const source = resolveMacros ? resolveRegexPatternLiteralMacros(script.findRegex, resolveMacros) : script.findRegex;
    const pattern = source ? compileRegexScriptPattern(source, script.flags) : null;
    const found = pattern === "slow" ? yield { script, source, text } : pattern;
    if (!found) return text;
    // A shared sticky pattern resumes from its last match, so every use starts at the beginning.
    if (found instanceof RegExp) found.lastIndex = 0;
    return applyRegexScriptReplacement(text, found, script.replaceString, {
      trimStrings: script.trimStrings,
      trimScope: script.trimScope,
      resolve: resolveMacros,
    });
  } catch {
    return text;
  }
}

/**
 * Applies all enabled regex scripts for a given placement to the input text, without the patterns the safety check
 * refuses: those need useRegexDrawings.
 * @param depth — message depth (0 = latest message, 1 = one before, etc.). When
 *   undefined, depth range filtering is skipped (all scripts apply).
 */
export function applyScripts(
  text: string,
  scripts: ReturnType<typeof parseScript>[],
  placement: RegexPlacement,
  options?: ApplyScriptsOptions,
): string {
  return runWithoutSlowRegexes(applyScriptsSteps(text, scripts, placement, options));
}

function* applyScriptsSteps(
  text: string,
  scripts: ReturnType<typeof parseScript>[],
  placement: RegexPlacement,
  options?: ApplyScriptsOptions,
): RegexSteps {
  let result = text;
  for (const script of scripts) {
    if (!script.enabledBool) continue;
    if (!script.placements.includes(placement)) continue;
    // Prompt context is opt-in. Display context runs visual scripts only, on AI replies and the user's own
    // messages alike, as SillyTavern does. Scripts that rewrite the saved message run as the user's message is
    // sent, and again when a message is edited; the server rewrites new AI replies.
    if (options?.savedMessage || options?.sending) {
      if (script.applyMode !== "message") continue;
    } else if (options?.promptOnly) {
      if (script.applyMode !== "prompt" && script.applyMode !== "both") continue;
    } else if (script.applyMode !== "display" && script.applyMode !== "both") {
      continue;
    }

    if (options?.targetedOnly && script.targetCharacterIds.length === 0) continue;
    if (script.targetCharacterIds.length > 0) {
      if (options?.savedMessage) {
        // An edited message: match the character who wrote it.
        if (!options.characterId || !script.targetCharacterIds.includes(options.characterId)) continue;
      } else if (options?.promptOnly) {
        // Prompt context: match the character whose prompt is being assembled.
        if (!options.targetCharacterId || !script.targetCharacterIds.includes(options.targetCharacterId)) continue;
      } else {
        // Display context: gate the scoped script by the chat's tri-state mode —
        // disabled → off; exclusive → only on a target character's own messages;
        // chat → on every message.
        const rawMode = options?.scopedMode;
        const mode: ScopedRegexMode = rawMode === "exclusive" || rawMode === "chat" ? rawMode : "disabled";
        if (mode === "disabled") continue;
        if (mode === "exclusive") {
          const charId = options?.characterId;
          if (!charId || !script.targetCharacterIds.includes(charId)) continue;
        }
      }
    }
    if (script.targetPromptPresetIds.length > 0) {
      if (!options?.promptPresetId || !script.targetPromptPresetIds.includes(options.promptPresetId)) continue;
    }

    if (options?.depth != null) {
      if (script.minDepth != null && options.depth < script.minDepth) continue;
      if (script.maxDepth != null && options.depth > script.maxDepth) continue;
    }

    result = yield* regexReplacementSteps(result, script, options?.resolveMacros);
  }
  return result;
}

/** Draws texts with regex scripts for one component, and redraws it when the worker has run the slow patterns. */
export function useRegexDrawings() {
  const [round, redraw] = useReducer((count: number) => count + 1, 0);
  const [drawings] = useState(() => new RegexDrawings(redraw));
  useEffect(() => drawings.open(), [drawings]);
  return useMemo(
    // A new round is a new function, so the memos that call it ask again.
    () => ({
      round,
      show: drawings.show,
      showBeforeScripts: drawings.showBeforeScripts,
      isWaiting: drawings.isWaiting,
      isHeld: drawings.isHeld,
    }),
    [drawings, round],
  );
}

type DrawOptions = {
  depth?: number;
  resolveMacros?: (value: string) => string;
  scopedMode?: ScopedRegexMode | null;
  characterId?: string | null;
  /** Which of the component's texts this is, when it draws more than one. */
  place?: string;
} & Pick<RegexDrawing, "live" | "raw">;

/**
 * Hook that provides functions to apply regex transformations.
 *
 * Usage:
 *   const { applyToAIOutput, applyToUserInput } = useApplyRegex();
 *   const displayText = applyToAIOutput(message.content);
 */
export function useApplyRegex() {
  const { data: regexScripts } = useRegexScripts();
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const activePromptPresetId = useChatStore((s) => s.activeChat?.promptPresetId ?? null);
  const chatId = useChatStore((s) => s.activeChatId);
  const { data: presets } = usePresets();
  const presetScopedRegexMode = presets?.find((preset) => preset.id === activePromptPresetId)?.scopedRegexMode;
  const drawings = useRegexDrawings();

  // Parsed once per fetch (sorted by order, which is done server-side)
  const parsedScripts = regexScripts ? parseScripts(regexScripts) : NO_SCRIPTS;
  const scriptsPending = !regexScripts;

  // Depth counts back from the newest message, so a new message changes it for every older one. Callers
  // that keep finished text per message only need to rebuild on a new message when some script uses it.
  // Scripts for the prompt or the saved message draw nothing.
  const usesDepthRange = useMemo(
    () =>
      parsedScripts.some(
        (script) => script.enabledBool && drawsText(script) && (script.minDepth != null || script.maxDepth != null),
      ),
    [parsedScripts],
  );

  const draw = useCallback(
    (text: string, placement: RegexPlacement, { place = "text", live, raw, ...options }: DrawOptions = {}) => {
      const { depth, resolveMacros, characterId } = options;
      const scopedMode = resolveScopedRegexMode(options.scopedMode, presetScopedRegexMode);
      const inputs = [
        parsedScripts,
        placement,
        usesDepthRange ? depth : null,
        scopedMode,
        characterId,
        activePromptPresetId,
      ];
      const drawing = { place, text, order: depth ?? 0, live, raw, chatId, inputs, resolveMacros };
      if (scriptsPending) return drawings.showBeforeScripts(drawing);
      return drawings.show(drawing, (resolveMacros) =>
        applyScriptsSteps(text, parsedScripts, placement, {
          ...options,
          resolveMacros,
          scopedMode,
          promptPresetId: activePromptPresetId,
        }),
      );
    },
    [activePromptPresetId, chatId, drawings, parsedScripts, presetScopedRegexMode, scriptsPending, usesDepthRange],
  );

  const applyToAIOutput = useCallback(
    (text: string, options?: DrawOptions) => formatTextQuotes(draw(text, "ai_output", options), quoteFormat),
    [draw, quoteFormat],
  );

  // The user's message as it is sent: only the scripts that change the saved message. Only Display and Both
  // scripts run as the message is drawn (applyToUserDisplay), so the saved text stays as typed.
  const applyToUserInput = useCallback(
    (
      text: string,
      options?: { depth?: number; resolveMacros?: (value: string) => string; scopedMode?: ScopedRegexMode | null },
    ) =>
      formatTextQuotes(
        applyScripts(text, parsedScripts, "user_input", {
          ...options,
          sending: true,
          scopedMode: resolveScopedRegexMode(options?.scopedMode, presetScopedRegexMode),
          promptPresetId: activePromptPresetId,
        }),
        quoteFormat,
      ),
    [activePromptPresetId, parsedScripts, presetScopedRegexMode, quoteFormat],
  );

  // The user's own message as it is drawn: Only Display and Both scripts, like AI replies. A message sent before
  // these ran at draw time already holds their rewrite, so it is left as saved (see userMessageTakesDisplayRegex).
  const applyToUserDisplay = useCallback(
    (text: string, extra: unknown, options?: DrawOptions) =>
      userMessageTakesDisplayRegex(extra) ? draw(text, "user_input", options) : text,
    [draw],
  );

  // An edited message, as it is saved: only the scripts that change the saved message, no quote formatting.
  const applyToSavedMessage = useCallback(
    (
      text: string,
      placement: RegexPlacement,
      options?: { resolveMacros?: (value: string) => string; characterId?: string | null },
    ) =>
      applyScripts(text, parsedScripts, placement, {
        ...options,
        savedMessage: true,
        promptPresetId: activePromptPresetId,
      }),
    [activePromptPresetId, parsedScripts],
  );
  const hasSavedMessageScripts = useMemo(
    () => parsedScripts.some((script) => script.enabledBool && script.applyMode === "message"),
    [parsedScripts],
  );

  return {
    applyToAIOutput,
    applyToUserInput,
    applyToUserDisplay,
    applyToSavedMessage,
    hasSavedMessageScripts,
    usesDepthRange,
    isWaitingForRegex: drawings.isWaiting,
    isHeldForRegex: drawings.isHeld,
  };
}
