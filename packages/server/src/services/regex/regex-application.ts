import {
  applyRegexScriptReplacement,
  isPatternSafe,
  isRegexApplyMode,
  resolveRegexPatternLiteralMacros,
  type RegexApplyMode,
  finiteNumberOrNull,
  isTrueFlag,
} from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { regexReplaceFinishes, SLOW_PATTERN_STOPS } from "../lorebook/regex-timeout.js";

type RegexPlacement = "ai_output" | "user_input";
type RegexScriptLike = {
  id?: unknown;
  name?: unknown;
  enabled?: unknown;
  pausedByFolder?: boolean;
  findRegex?: unknown;
  flags?: unknown;
  replaceString?: unknown;
  trimStrings?: unknown;
  trimScope?: unknown;
  placement?: unknown;
  promptOnly?: unknown;
  applyMode?: unknown;
  targetCharacterIds?: unknown;
  targetPromptPresetIds?: unknown;
  minDepth?: unknown;
  maxDepth?: unknown;
};

const warnedInvalidPlacementScripts = new Set<string>();

export type RegexMessageLike = {
  id?: string | null;
  role: string;
  content: string;
};

type RegexMacroResolver = (value: string, randomSeed?: string) => string;

type ApplyRegexScriptOptions = {
  resolveMacros?: RegexMacroResolver;
  randomSeed?: string;
  targetCharacterId?: string | null;
  targetPromptPresetId?: string | null;
  targetedOnly?: boolean;
};

function getApplyMode(script: RegexScriptLike): RegexApplyMode {
  return isRegexApplyMode(script.applyMode) ? script.applyMode : isTrueFlag(script.promptOnly) ? "prompt" : "display";
}

function parsePlacement(value: unknown): RegexPlacement[] {
  if (Array.isArray(value)) {
    return value.filter((entry): entry is RegexPlacement => entry === "ai_output" || entry === "user_input");
  }
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return parsePlacement(parsed);
  } catch {
    return value === "ai_output" || value === "user_input" ? [value] : [];
  }
}

function parseTrimStrings(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === "string");
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

function parseStringArray(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === "string" && entry !== "");
  if (typeof value !== "string") return [];
  try {
    const parsed = JSON.parse(value) as unknown;
    return parseStringArray(parsed);
  } catch {
    return [];
  }
}

function resolveScriptString(value: string, options: ApplyRegexScriptOptions | undefined): string {
  return options?.resolveMacros ? options.resolveMacros(value, options.randomSeed) : value;
}

function resolveFindPattern(value: string, options: ApplyRegexScriptOptions | undefined): string {
  return options?.resolveMacros
    ? resolveRegexPatternLiteralMacros(value, (macro) => options.resolveMacros!(macro, options.randomSeed))
    : value;
}

function warnInvalidPlacement(script: RegexScriptLike): void {
  const key =
    typeof script.id === "string"
      ? script.id
      : typeof script.name === "string"
        ? script.name
        : typeof script.findRegex === "string"
          ? script.findRegex
          : "unknown";
  if (warnedInvalidPlacementScripts.has(key)) return;
  warnedInvalidPlacementScripts.add(key);
  logger.warn(
    "[regex] Skipping enabled prompt regex script with empty or invalid placement: %s",
    typeof script.name === "string" ? script.name : key,
  );
}

/** What a script needs before any message is known. */
type PromptScript = {
  findRegex: string;
  flags: string;
  replacement: string;
  trimStrings: string[];
  trimScope: unknown;
  placements: RegexPlacement[];
  minDepth: number | null;
  maxDepth: number | null;
  /** Messages of this prompt on which the pattern ran out of time, counted when isPatternSafe refuses it. */
  stops: number;
  /** Messages it still reaches after this one, where they come oldest first. */
  toCome: number;
};

/** The scripts that run in this prompt, in order. */
function preparePromptScripts(
  scripts: RegexScriptLike[],
  options: ApplyRegexScriptOptions | undefined,
  modes: RegexApplyMode[] = ["prompt", "both"],
): PromptScript[] {
  const prepared: PromptScript[] = [];
  for (const script of scripts) {
    if (!isTrueFlag(script.enabled)) continue;
    if (!modes.includes(getApplyMode(script))) continue;
    const placements = parsePlacement(script.placement);
    if (placements.length === 0) {
      warnInvalidPlacement(script);
      continue;
    }

    const targetCharacterIds = parseStringArray(script.targetCharacterIds);
    if (script.pausedByFolder && targetCharacterIds.length === 0) continue;
    if (options?.targetedOnly && targetCharacterIds.length === 0) continue;
    if (targetCharacterIds.length > 0) {
      const targetCharacterId = options?.targetCharacterId;
      if (!targetCharacterId || !targetCharacterIds.includes(targetCharacterId)) continue;
    }
    const targetPromptPresetIds = parseStringArray(script.targetPromptPresetIds);
    if (targetPromptPresetIds.length > 0) {
      const targetPromptPresetId = options?.targetPromptPresetId;
      if (!targetPromptPresetId || !targetPromptPresetIds.includes(targetPromptPresetId)) continue;
    }

    if (typeof script.findRegex !== "string" || !script.findRegex) continue;
    prepared.push({
      findRegex: script.findRegex,
      flags: typeof script.flags === "string" ? script.flags : "",
      replacement: typeof script.replaceString === "string" ? script.replaceString : "",
      trimStrings: parseTrimStrings(script.trimStrings),
      trimScope: script.trimScope,
      placements,
      minDepth: finiteNumberOrNull(script.minDepth),
      maxDepth: finiteNumberOrNull(script.maxDepth),
      stops: 0,
      toCome: 0,
    });
  }
  return prepared;
}

function scriptApplies(script: PromptScript, placement: RegexPlacement, depth: number): boolean {
  if (!script.placements.includes(placement)) return false;
  if (script.minDepth != null && depth < script.minDepth) return false;
  return script.maxDepth == null || depth <= script.maxDepth;
}

/** The pattern, or null when it is empty or invalid. The timed guard runs it on every message before it is used. */
function compileFindPattern(findRegex: string, flags: string): RegExp | null {
  if (!findRegex) return null;
  try {
    return new RegExp(findRegex, flags);
  } catch {
    return null;
  }
}

/** The script's replacement in one text the guard has passed. */
function replaceWithScript(
  text: string,
  re: RegExp,
  script: PromptScript,
  options: ApplyRegexScriptOptions | undefined,
): string {
  // A sticky pattern used on another text before would start from its last match there.
  re.lastIndex = 0;
  try {
    return applyRegexScriptReplacement(text, re, script.replacement, {
      trimStrings: script.trimStrings,
      trimScope: script.trimScope,
      resolve: (value) => resolveScriptString(value, options),
    });
  } catch {
    return text;
  }
}

function applyPromptScriptsToText(
  text: string,
  scripts: PromptScript[],
  placement: RegexPlacement,
  depth: number,
  options: ApplyRegexScriptOptions | undefined,
): string {
  let result = text;
  for (const script of scripts) {
    if (!scriptApplies(script, placement, depth)) continue;
    script.toCome -= 1;
    const source = resolveFindPattern(script.findRegex, options);
    const re = compileFindPattern(source, script.flags);
    if (!re) continue;
    const slow = isPatternSafe(source) ? undefined : script;
    // The messages come oldest first here, so after one stop the newest ones get the tries that are left.
    if (slow && slow.stops > 0 && slow.toCome >= SLOW_PATTERN_STOPS) continue;
    if (regexReplaceFinishes(re, [result], slow)[0]) result = replaceWithScript(result, re, script, options);
  }
  return result;
}

export function applyRegexScriptsToPromptText(
  text: string,
  scripts: RegexScriptLike[],
  placement: RegexPlacement,
  depth: number,
  options?: ApplyRegexScriptOptions,
): string {
  return applyPromptScriptsToText(text, preparePromptScripts(scripts, options), placement, depth, options);
}

/**
 * Rewrites a new message as it is saved, with the scripts set to change the saved message. They run
 * once, on new messages only, like SillyTavern's scripts that alter neither display nor prompt.
 */
export function applyRegexScriptsToSavedMessage(
  text: string,
  scripts: RegexScriptLike[],
  placement: RegexPlacement,
  options?: ApplyRegexScriptOptions,
): string {
  return applyPromptScriptsToText(text, preparePromptScripts(scripts, options, ["message"]), placement, 0, options);
}

/**
 * Whether the script holds a macro that may read or write a chat variable. {{user}} and {{char}} count, since a name
 * can hold such a macro itself. {{match}} does not: the matched text goes back in as it is.
 */
function mayUseVariables(script: PromptScript): boolean {
  return [script.findRegex, script.replacement, ...script.trimStrings].some((value) =>
    value.replace(/\{\{match\}\}/gi, "").includes("{{"),
  );
}

/**
 * The scripts in the order they run, each in a group of its own. Two scripts can pass a value on through a chat
 * variable ({{incvar::n}} in one, {{getvar::n}} in the other), and what is read then depends on every script reaching
 * one message before the next message starts, so the first to the last of those share a group.
 */
function groupPromptScripts(scripts: PromptScript[], options: ApplyRegexScriptOptions | undefined): PromptScript[][] {
  const using = options?.resolveMacros ? scripts.filter(mayUseVariables) : [];
  if (using.length < 2) return scripts.map((script) => [script]);
  const start = scripts.indexOf(using[0]!);
  const end = scripts.indexOf(using.at(-1)!) + 1;
  return [
    ...scripts.slice(0, start).map((script) => [script]),
    scripts.slice(start, end),
    ...scripts.slice(end).map((script) => [script]),
  ];
}

export function applyRegexScriptsToPromptMessages<T extends RegexMessageLike>(
  messages: T[],
  scripts: RegexScriptLike[],
  options?: ApplyRegexScriptOptions,
): void {
  if (scripts.length === 0 || messages.length === 0) return;
  // The seed holds the message as it was before any script.
  const targets = messages.map((message, index) => ({
    message,
    placement: (message.role === "user" ? "user_input" : "ai_output") as RegexPlacement,
    depth: messages.length - 1 - index,
    options: {
      ...options,
      randomSeed:
        "id" in message && typeof message.id === "string" && message.id
          ? `${message.id}:${message.content}`
          : options?.randomSeed,
    },
  }));

  for (const group of groupPromptScripts(preparePromptScripts(scripts, options), options)) {
    const script = group[0]!;
    // A macro in the pattern is resolved with each message's own seed, so every message has a pattern of its own.
    if (group.length > 1 || (options?.resolveMacros && script.findRegex.includes("{{"))) {
      for (const member of group) {
        member.toCome = targets.filter(({ placement, depth }) => scriptApplies(member, placement, depth)).length;
      }
      for (const { message, placement, depth, options: own } of targets) {
        message.content = applyPromptScriptsToText(message.content, group, placement, depth, own);
      }
      continue;
    }
    const re = compileFindPattern(script.findRegex, script.flags);
    if (!re) continue;
    const reached = targets.filter(({ placement, depth }) => scriptApplies(script, placement, depth));
    const texts = reached.map(({ message }) => message.content);
    // A pattern that may be slow starts with the newest messages, so they are the ones that get it.
    const finishes = isPatternSafe(script.findRegex)
      ? regexReplaceFinishes(re, texts)
      : regexReplaceFinishes(re, texts.reverse(), script).reverse();
    reached.forEach(({ message, options: own }, index) => {
      if (finishes[index]) message.content = replaceWithScript(message.content, re, script, own);
    });
  }
}
