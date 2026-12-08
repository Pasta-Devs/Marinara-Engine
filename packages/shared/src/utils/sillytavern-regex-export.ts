// ──────────────────────────────────────────────
// SillyTavern regex script export
// ──────────────────────────────────────────────
import { isRegexApplyMode, type RegexApplyMode } from "../types/regex.js";

/** A regex script as SillyTavern's Regex extension saves and imports it. */
export interface SillyTavernRegexScript {
  id: string;
  scriptName: string;
  findRegex: string;
  replaceString: string;
  trimStrings: string[];
  /** 1 = user input, 2 = AI output. */
  placement: number[];
  disabled: boolean;
  /** "Alter Chat Display". */
  markdownOnly: boolean;
  /** "Alter Outgoing Prompt". */
  promptOnly: boolean;
  runOnEdit: boolean;
  substituteRegex: number;
  minDepth: number | null;
  maxDepth: number | null;
}

/** The fields a Marinara regex script needs for the export, from a stored row or an exported script. */
export interface RegexScriptForSillyTavern {
  id?: string;
  name: string;
  enabled: boolean | string;
  findRegex: string;
  replaceString: string;
  trimStrings: string[] | string;
  placement: string[] | string;
  flags: string;
  promptOnly?: boolean | string;
  applyMode?: string | null;
  minDepth?: number | null;
  maxDepth?: number | null;
}

function readList(value: string[] | string): string[] {
  if (Array.isArray(value)) return value.filter((entry): entry is string => typeof entry === "string");
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
  } catch {
    return [];
  }
}

function readFlag(value: unknown): boolean {
  return value === true || value === "true";
}

function stableId(seed: string): string {
  // SillyTavern keys scripts by a UUID; a stable one keeps a re-export from adding a second copy there.
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let index = 0; index < seed.length; index++) {
    const code = seed.charCodeAt(index);
    a = Math.imul(a ^ code, 0x01000193) >>> 0;
    b = Math.imul(b ^ code, 0x5bd1e995) >>> 0;
  }
  const hex = (a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0")).repeat(2);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * One Marinara regex script as a SillyTavern regex script. Where it applies maps to SillyTavern's two switches:
 * prompt only = "Alter Outgoing Prompt", display only = "Alter Chat Display", both = both on, and a script that
 * rewrites the saved message = both off. Which characters or presets a script is limited to has no place in a
 * SillyTavern script file, so that stays home.
 */
export function toSillyTavernRegexScript(script: RegexScriptForSillyTavern): SillyTavernRegexScript {
  const applyMode: RegexApplyMode = isRegexApplyMode(script.applyMode)
    ? script.applyMode
    : readFlag(script.promptOnly)
      ? "prompt"
      : "both";
  const placement: number[] = [];
  for (const entry of readList(script.placement)) {
    if (entry === "user_input" && !placement.includes(1)) placement.push(1);
    if (entry === "ai_output" && !placement.includes(2)) placement.push(2);
  }
  placement.sort((left, right) => left - right);
  const flags = Array.from(new Set((script.flags ?? "").replace(/[^dgimsuy]/g, ""))).join("");
  return {
    id: stableId(script.id ?? `${script.name}\u0000${script.findRegex}`),
    scriptName: script.name,
    findRegex: `/${script.findRegex}/${flags}`,
    replaceString: script.replaceString ?? "",
    trimStrings: readList(script.trimStrings),
    placement: placement.length ? placement : [2],
    disabled: !readFlag(script.enabled),
    markdownOnly: applyMode === "display" || applyMode === "both",
    promptOnly: applyMode === "prompt" || applyMode === "both",
    runOnEdit: true,
    substituteRegex: 0,
    minDepth: typeof script.minDepth === "number" ? script.minDepth : null,
    maxDepth: typeof script.maxDepth === "number" ? script.maxDepth : null,
  };
}
