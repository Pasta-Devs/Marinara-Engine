import { rollParsedDice } from "./dice-notation.js";
import { escapeRegExp } from "./escape-regexp.js";
import { MAX_DECISION_CLIPS, MAX_DECISION_MEDIA_WITHIN, MAX_DECISION_PICTURES } from "../constants/agent-activation.js";

export interface MacroContext {
  user: string;
  userPhonetic?: string;
  char: string;
  charPhonetic?: string;
  /** Full chat character roster, including inactive members (used by {{characters}}). */
  characters: string[];
  /** Full active chat character roster (used by {{group}} when the prompt is scoped to one responder) */
  groupCharacters?: string[];
  /** Full per-character card fields for grouped macro expansion */
  characterProfiles?: Array<{
    name: string;
    phoneticName?: string;
    description?: string;
    personality?: string;
    backstory?: string;
    appearance?: string;
    outfit?: string;
    publicFace?: string;
    scenario?: string;
    example?: string;
    systemPrompt?: string;
    postHistoryInstructions?: string;
  }>;
  /** Custom variables from prompt toggle groups */
  variables: Record<string, string>;
  /** SillyTavern-compatible local variables persisted in the current chat. */
  localVariables?: Record<string, string>;
  /**
   * Names a preset variable will define later in this request.
   *
   * History is resolved before the assembler merges preset values into
   * `variables`, so without this the chat's own value would be baked into a
   * message while prompt sections got the preset's — one request, two names.
   * Listing the name here leaves the tag for the provider-boundary pass, which
   * runs after that merge and so sees the preset value.
   */
  deferredPresetVariableNames?: ReadonlySet<string>;
  /** Last user input message (for {{input}}) */
  lastInput?: string;
  /** Chat ID (for {{chatId}}) */
  chatId?: string;
  /** Model name (for {{model}}) */
  model?: string;
  /**
   * Reasoning level this request runs with (for {{reasoning}}): `low` to `max`, or `off` when thinking stays off.
   * `off` reads as false in `{{#if reasoning}}`, so a block can follow whether the model thinks at all.
   */
  reasoning?: string;
  /** Generation trigger/type label (for {{lastGenerationType}}) */
  lastGenerationType?: string;
  /** Human-readable time since the last chat activity before this generation (for {{idle_duration}}) */
  idleDuration?: string;
  /** IANA timezone name from the active browser/session, used by time macros */
  timeZone?: string;
  /** Scene clock tracked by World State; values may use a fictional calendar. */
  worldState?: { date?: unknown; time?: unknown; worldCustomFields?: unknown } | null;
  /** Agent data keyed by agent type (for {{agent::TYPE}}) */
  agentData?: Record<string, string>;
  /** Referenced character names keyed by exact card ID (for {{CHARACTER_ID}}) */
  characterReferences?: Record<string, string>;
  /** Referenced character card fields keyed by exact card ID (for {{CHARACTER_ID.field}}) */
  characterReferenceProfiles?: Record<string, NonNullable<MacroContext["characterProfiles"]>[number]>;
  /** Referenced persona names keyed by exact card ID (for {{persona-PERSONA_ID}}) */
  personaReferences?: Record<string, string>;
  /** Referenced persona card fields keyed by exact card ID (for {{persona-PERSONA_ID.field}}) */
  personaReferenceProfiles?: Record<string, NonNullable<MacroContext["characterProfiles"]>[number]>;
  /** Activated lorebook Outlet content keyed by its exact, case-sensitive name */
  outlets?: Record<string, string>;
  /**
   * Decision-model answers for `decision:"..."` condition operands, keyed by the
   * statement after its macros are resolved (see `resolveDecisionQuestionText`).
   * A statement with no entry reads as false, so a prompt behaves the same with no
   * Decision model as with one that did not answer.
   */
  decisions?: MacroDecisionAnswers;
  /** Per-lorebook total entry counts, keyed by lorebook ID (for {{lorebooksize::ID}}) */
  lorebookEntryCounts?: Record<string, number>;
  /** Lorebooks `{{include::...}}` reads from; loaded only when a prompt uses it (see `expandLorebookIncludes`). */
  lorebookIncludes?: LorebookIncludeSource;
  /** Current character card fields used by macros like {{description}} */
  characterFields?: {
    phoneticName?: string;
    description?: string;
    personality?: string;
    backstory?: string;
    appearance?: string;
    outfit?: string;
    publicFace?: string;
    scenario?: string;
    example?: string;
    systemPrompt?: string;
    postHistoryInstructions?: string;
  };
  /** Active persona card fields used by {{persona}} */
  personaFields?: {
    example?: string;
    phoneticName?: string;
    description?: string;
    personality?: string;
    backstory?: string;
    appearance?: string;
    outfit?: string;
    publicFace?: string;
    scenario?: string;
    /** The persona's `<current_wardrobe>` lines (#10097), injected after the chat history; not a macro. */
    currentWardrobe?: string;
    /**
     * The persona's outfits with keyword tags (#10176) as JSON (`WardrobeTriggerCandidate[]`), matched against recent
     * messages for `<current_wardrobe>`; a string like every persona field. Not a macro.
     */
    wardrobeTriggers?: string;
  };
  /** Conversation-mode-only fields for {{convo_display}}/{{char_about}}/{{persona_about}}/{{convo_behavior}}.
   *  Populated ONLY by the conversation prompt branch, so these macros resolve to ""
   *  in Roleplay/Game — even if placed in a shared surface those modes render. */
  convoFields?: {
    charDisplayName?: string;
    charAbout?: string;
    personaAbout?: string;
    convoBehavior?: string;
  };
}

/**
 * What `{{include::ENTRY}}` and `{{include::BOOK::ENTRY}}` can read (#6912): every
 * lorebook and entry, whether or not the chat uses it and whether or not it is enabled.
 */
export interface LorebookIncludeSource {
  books: ReadonlyArray<{ id: string; name: string }>;
  entries: ReadonlyArray<{ id: string; lorebookId: string; name: string; content: string }>;
  /** Where the short form looks for an entry name: the lorebooks the chat uses. */
  currentBookIds: readonly string[];
}

export interface MacroDecisionAnswers {
  answers?: ReadonlyMap<string, boolean>;
  /** The chosen option for each `decision_choice:"..."` statement, by the same key. */
  choices?: ReadonlyMap<string, string>;
  /** Statements evaluated without an answer, for logging and Peek Prompt. */
  unanswered?: Set<string>;
  /**
   * Set only by a planning pass (`planDecisionStatements`). Every statement the pass
   * could reach, both as written and as resolved, so a turn asks only what can matter.
   */
  planned?: Set<string>;
  /** A planning pass that keeps only branches already settled (see `planDecisionStatements`). */
  plannedSettledOnly?: boolean;
}

export interface ResolveMacroOptions {
  trimResult?: boolean;
  /** Agent XML templates interpolate escaped fields but store and compare raw chat variables. */
  interpolatedValues?: { encode: (text: string) => string; decode: (text: string) => string };
  /** Observe resolved Persona example leaves without changing macro evaluation. */
  onPersonaExampleResolved?: (text: string) => void;
  /**
   * Preserve character macros as internal tokens for a later known-speaker pass.
   * "names" delays {{char}}/{{charName}} and {{group}}; "all" also delays character field macros.
   */
  deferCharacterMacros?: "names" | "all";
  /**
   * Opt-in hook to defer a {{#if}} block whose condition references an operand
   * whose value isn't known during macro resolution (e.g. conversation
   * relocation macros the route fills in afterward). When the predicate returns
   * true for a condition operand, the block is encoded as a deferred token
   * instead of being evaluated; the caller decodes it later against the real
   * value (see DEFERRED_RELOCATION_CONDITIONAL_TOKEN_RE + selectConditionalPayloadBranch).
   * The engine stays mode-agnostic — it never hardcodes which operands defer.
   */
  deferConditionalOperand?: (operand: string) => boolean;
  /** Internal guard for recursive character/persona field macro expansion. */
  fieldResolutionDepth?: number;
  /** Stable seed used to resolve random/dice macros consistently for one message. */
  randomSeed?: string;
  /** Shared budget used internally to stop runaway recursive expansion. */
  macroBudget?: MacroResolutionBudget;
  /** Internal recursion depth for nested macro expansion. */
  macroDepth?: number;
  /** Maximum nested resolveMacros calls before expansion stops. */
  maxMacroDepth?: number;
  /** Maximum macro replacement operations in one resolution tree. */
  maxMacroExpansions?: number;
  /** Absolute output cap; defaults to the input length plus 200,000 characters of expansion. */
  maxMacroOutputLength?: number;
}

export interface SupportedMacroDefinition {
  category: string;
  syntax: string;
  description: string;
  descriptionKey?: string;
}

// Group 1 is the card ID, group 2 an optional `.selector` (#9907); see parseReferenceSelector.
export const CHARACTER_REFERENCE_ID_PATTERN = /\{\{([A-Za-z0-9_-]{21})(?:\.([A-Za-z_]+))?\}\}/g;
export const PERSONA_REFERENCE_ID_PATTERN = /\{\{persona-([A-Za-z0-9_-]{21})(?:\.([A-Za-z_]+))?\}\}/gi;

type ReferenceField =
  "description" | "personality" | "backstory" | "appearance" | "scenario" | "publicFace" | "example";
/** The card fields `{{<ID>.field}}` reads, by lowercase selector. `example_dialogue` is how the referenced card labels it. */
const REFERENCE_FIELD_SELECTORS: ReadonlyMap<string, ReferenceField> = new Map<string, ReferenceField>([
  ["description", "description"],
  ["personality", "personality"],
  ["backstory", "backstory"],
  ["appearance", "appearance"],
  ["scenario", "scenario"],
  ["publicface", "publicFace"],
  ["example", "example"],
  ["example_dialogue", "example"],
]);

/**
 * What a card ID macro asks for (#9907). `card` is the bare macro: the name, plus the card's profile fields
 * in a prompt that adds cards. `all` is the name plus every field. `name` is the name only, and a field
 * selector is that one field's text. Null is a selector Marinara does not know, so the macro stays as typed.
 */
export type ReferenceSelector = "card" | "name" | "all" | ReferenceField;

export function parseReferenceSelector(selector: string | undefined): ReferenceSelector | null {
  if (selector === undefined) return "card";
  const key = selector.toLowerCase();
  if (key === "name" || key === "all") return key;
  return REFERENCE_FIELD_SELECTORS.get(key) ?? null;
}

const CHARACTER_MACRO_NAMES = new Set([
  "appearance",
  "outfit",
  "backstory",
  "char",
  "char_about",
  "charname",
  "charnamephonetic",
  "charphonetic",
  "charposthistory",
  "charsysinfo",
  "convo_behavior",
  "convo_display",
  "description",
  "example",
  "group",
  "personality",
  "publicface",
  "scenario",
]);
const CHARACTER_CONDITIONAL_OPERAND_NAMES = new Set([
  ...CHARACTER_MACRO_NAMES,
  "character",
  "characterphonetic",
  "speaker",
  "speakerphonetic",
]);
const MAX_CHARACTER_FIELD_RESOLUTION_DEPTH = 4;
const MAX_DICE_COUNT = 1000;
const MAX_DICE_SIDES = 1_000_000;
const MAX_MACRO_RESOLUTION_DEPTH = 16;
const MAX_MACRO_EXPANSIONS = 2_000;
const MAX_MACRO_OUTPUT_LENGTH = 200_000;
// Private placeholders used while character macros are deferred.
// Internal-only and should be resolved before provider requests.
const DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX = "\x1eMARINARA_DEFERRED_CHARACTER_";
const DEFERRED_CHARACTER_CONDITIONAL_TOKEN_PREFIX = "\x1eMARINARA_DEFERRED_CHARACTER_IF:";
const DEFERRED_CHARACTER_CONDITIONAL_TOKEN_RE = new RegExp(
  `${DEFERRED_CHARACTER_CONDITIONAL_TOKEN_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\x1f]+)\\x1f`,
  "g",
);
// Placeholder for a {{#if}} block whose condition depends on a caller-deferred
// operand (e.g. a conversation relocation macro whose value is injected later).
// The prefix deliberately does NOT contain "DEFERRED_CHARACTER_", so the
// per-character decode and hasDeferredCharacterMacros never touch it.
const DEFERRED_RELOCATION_CONDITIONAL_TOKEN_PREFIX = "\x1eMARINARA_DEFERRED_RELOCATION_IF:";
export const DEFERRED_RELOCATION_CONDITIONAL_TOKEN_RE = new RegExp(
  `${DEFERRED_RELOCATION_CONDITIONAL_TOKEN_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\x1f]+)\\x1f`,
  "g",
);
const DEFERRED_CHARACTER_MACRO_TOKENS = {
  char: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}CHAR\x1f`,
  charPhonetic: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}CHAR_PHONETIC\x1f`,
  group: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}GROUP\x1f`,
  description: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}DESCRIPTION\x1f`,
  personality: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}PERSONALITY\x1f`,
  backstory: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}BACKSTORY\x1f`,
  appearance: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}APPEARANCE\x1f`,
  outfit: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}OUTFIT\x1f`,
  publicFace: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}PUBLIC_FACE\x1f`,
  scenario: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}SCENARIO\x1f`,
  example: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}EXAMPLE\x1f`,
  systemPrompt: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}SYSTEM_PROMPT\x1f`,
  postHistoryInstructions: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}POST_HISTORY\x1f`,
  convoDisplay: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}CONVO_DISPLAY\x1f`,
  charAbout: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}CHAR_ABOUT\x1f`,
  convoBehavior: `${DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX}CONVO_BEHAVIOR\x1f`,
} as const;

export type CharacterMacroProfile = NonNullable<MacroContext["characterProfiles"]>[number];
type CharacterFieldMacroName = Exclude<
  keyof typeof DEFERRED_CHARACTER_MACRO_TOKENS,
  "char" | "charPhonetic" | "group" | "convoDisplay" | "charAbout" | "convoBehavior"
>;
type ConditionalBlockPayload = {
  condition: string;
  truthy: string;
  falsy: string;
  branches?: never;
};
type ConditionalBranchPayload = {
  condition: string | null;
  content: string;
};
type ConditionalChainPayload = {
  branches: ConditionalBranchPayload[];
  condition?: never;
  truthy?: never;
  falsy?: never;
};
type DeferredConditionalPayload = ConditionalBlockPayload | ConditionalChainPayload;

export type MacroResolutionBudget = {
  expansions: number;
  exceeded?: boolean;
};

export function stripMacroComments(template: string): string {
  let result = "";
  let cursor = 0;
  while (cursor < template.length) {
    const start = template.indexOf("{{//", cursor);
    if (start < 0) break;
    const firstClose = template.indexOf("}}", start + 4);
    if (firstClose < 0) break;
    result += template.slice(cursor, start);
    cursor = firstClose + 2;
  }
  return result + template.slice(cursor);
}

function getMacroBudget(options: ResolveMacroOptions): MacroResolutionBudget {
  if (options.macroBudget) return options.macroBudget;
  const budget: MacroResolutionBudget = { expansions: 0 };
  options.macroBudget = budget;
  return budget;
}

function macroLimit(
  options: ResolveMacroOptions,
  key: "maxMacroDepth" | "maxMacroExpansions" | "maxMacroOutputLength",
) {
  switch (key) {
    case "maxMacroDepth":
      return options.maxMacroDepth ?? MAX_MACRO_RESOLUTION_DEPTH;
    case "maxMacroExpansions":
      return options.maxMacroExpansions ?? MAX_MACRO_EXPANSIONS;
    case "maxMacroOutputLength":
      return options.maxMacroOutputLength ?? MAX_MACRO_OUTPUT_LENGTH;
  }
}

function consumeMacroExpansion(options: ResolveMacroOptions): boolean {
  const budget = getMacroBudget(options);
  budget.expansions += 1;
  if (budget.expansions > macroLimit(options, "maxMacroExpansions")) {
    budget.exceeded = true;
    return false;
  }
  return true;
}

function nestedMacroOptions(options: ResolveMacroOptions): ResolveMacroOptions {
  return {
    ...options,
    macroBudget: getMacroBudget(options),
    macroDepth: (options.macroDepth ?? 0) + 1,
  };
}

function macroOperandOptions(options: ResolveMacroOptions): ResolveMacroOptions {
  return { ...nestedMacroOptions(options), trimResult: false };
}

/**
 * Read a named value from a macro variable map.
 *
 * Own properties only: a bare `{{constructor}}` or `{{toString}}` must never
 * reach `Object.prototype` and render native-code source text into a prompt.
 * The string check keeps a malformed stored map from injecting a non-string.
 */
function readMacroVariable(map: Record<string, string> | undefined, name: string): string | undefined {
  if (!map || !Object.prototype.hasOwnProperty.call(map, name)) return undefined;
  const value = map[name];
  return typeof value === "string" ? value : undefined;
}

function worldStateWeekday(state: MacroContext["worldState"]): string {
  let customFields = state?.worldCustomFields;
  if (typeof customFields === "string") {
    try {
      customFields = JSON.parse(customFields);
    } catch {
      customFields = [];
    }
  }
  if (Array.isArray(customFields)) {
    const weekday = customFields.find(
      (field) =>
        field &&
        typeof field.name === "string" &&
        ["weekday", "dayofweek"].includes(field.name.toLowerCase().replace(/[\s_-]/gu, "")),
    );
    if (typeof weekday?.value === "string" && weekday.value.trim()) return weekday.value;
  }
  if (typeof state?.date !== "string") return "";
  const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const named = state.date.match(/\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\b/iu);
  if (named) return weekdays.find((day) => day.toLowerCase() === named[1]!.toLowerCase())!;
  const date = state.date.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(date)) return "";
  const parsed = new Date(`${date}T00:00:00Z`);
  // A fictional or invalid date has no Gregorian weekday. Never borrow the real clock.
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date
    ? weekdays[parsed.getUTCDay()]!
    : "";
}

/**
 * `{{reasoning}}`, or undefined when a preset or chat variable of that name owns it. Presets made before the macro
 * existed may define their own `reasoning` variable, so the variable keeps the name. `name` is the spelling as
 * written: the macro matches any case, but variables match exactly, as in the catch-all pass.
 */
function readReasoningMacro(ctx: MacroContext, name: string): string | undefined {
  if (
    readMacroVariable(ctx.variables, name) !== undefined ||
    ctx.deferredPresetVariableNames?.has(name) ||
    readMacroVariable(ctx.localVariables, name) !== undefined
  ) {
    return undefined;
  }
  return ctx.reasoning ?? "";
}

function clampMacroOutput(value: string, options: ResolveMacroOptions): string {
  const maxLength = macroLimit(options, "maxMacroOutputLength");
  if (value.length <= maxLength) return value;
  getMacroBudget(options).exceeded = true;
  return value.slice(0, maxLength);
}

function hashStringToUint32(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function seededUnitRandom(seed: string): number {
  let state = hashStringToUint32(seed) || 0x9e3779b9;
  state ^= state << 13;
  state ^= state >>> 17;
  state ^= state << 5;
  return (state >>> 0) / 0x100000000;
}

function randomUnit(options: ResolveMacroOptions, original: string): number {
  return options.randomSeed ? seededUnitRandom(`${options.randomSeed}:${original}`) : Math.random();
}

function randomInteger(options: ResolveMacroOptions, original: string, min: number, max: number): number {
  return Math.floor(randomUnit(options, original) * (max - min + 1)) + min;
}

export function hasDeferredCharacterMacros(template: string): boolean {
  return (
    template.includes(DEFERRED_CHARACTER_MACRO_TOKEN_PREFIX) ||
    template.includes(DEFERRED_CHARACTER_CONDITIONAL_TOKEN_PREFIX)
  );
}

/** True if a character condition is left for the responder, so the text may still resolve empty. */
export function hasDeferredCharacterConditionals(template: string): boolean {
  return template.includes(DEFERRED_CHARACTER_CONDITIONAL_TOKEN_PREFIX);
}

/** True if any deferred relocation conditional token is still unresolved. */
export function hasDeferredRelocationConditionals(template: string): boolean {
  return template.includes(DEFERRED_RELOCATION_CONDITIONAL_TOKEN_PREFIX);
}

/**
 * Extract the condition operands (left/right of each branch) from every deferred
 * relocation conditional token in `text`. Lets the caller decide which of its
 * slots the deferred blocks actually reference using the SAME parse the deferral
 * used — so slot detection can never disagree with the defer decision (#3449).
 */
export function collectDeferredRelocationConditionOperands(text: string): string[] {
  if (!text.includes(DEFERRED_RELOCATION_CONDITIONAL_TOKEN_PREFIX)) return [];
  const operands: string[] = [];
  for (const match of text.matchAll(DEFERRED_RELOCATION_CONDITIONAL_TOKEN_RE)) {
    const payload = parseDeferredConditionalPayload(match[1]!);
    if (!payload) continue;
    const chainBranches = (payload as ConditionalChainPayload).branches;
    const branches = Array.isArray(chainBranches)
      ? chainBranches
      : [{ condition: (payload as ConditionalBlockPayload).condition, content: "" }];
    for (const branch of branches) {
      if (branch.condition === null) continue;
      for (const parsed of parseConditionComparisons(branch.condition)) {
        operands.push(parsed.left);
        if (parsed.right !== undefined) operands.push(parsed.right);
      }
    }
  }
  return operands;
}

export const SUPPORTED_MACROS: readonly SupportedMacroDefinition[] = [
  { category: "Identity", syntax: "{{user}}", description: "Current user or persona name" },
  { category: "Identity", syntax: "{{userName}}", description: "Alias for {{user}}" },
  {
    category: "Identity",
    syntax: "{{userNamePhonetic}}",
    description: "Active persona phonetic name, or {{user}} when none is configured",
  },
  {
    category: "Identity",
    syntax: "{{persona}}",
    description: "Active persona description, personality, backstory, appearance, and scenario joined by new lines",
  },
  { category: "Identity", syntax: "{{personaDescription}}", description: "Active persona description" },
  { category: "Identity", syntax: "{{personaPersonality}}", description: "Active persona personality" },
  { category: "Identity", syntax: "{{personaBackstory}}", description: "Active persona backstory" },
  { category: "Identity", syntax: "{{personaAppearance}}", description: "Active persona appearance" },
  {
    category: "Identity",
    syntax: "{{personaOutfit}}",
    description: "Active persona's outfit from the chat's wardrobe",
  },
  {
    category: "Identity",
    syntax: "{{personaPublicFace}}",
    description: "Active persona Public Face: what others may know about them. Not part of {{persona}}",
  },
  { category: "Identity", syntax: "{{personaScenario}}", description: "Active persona scenario" },
  { category: "Identity", syntax: "{{char}}", description: "Current character name" },
  { category: "Identity", syntax: "{{charName}}", description: "Alias for {{char}}" },
  {
    category: "Identity",
    syntax: "{{21-character-card-ID}}",
    description:
      "Name of another character, by its exact 21-character ID. In Roleplay with a prompt preset, also adds the card's description, personality, backstory, appearance, scenario and example dialogue",
    descriptionKey: "macros.references.character",
  },
  {
    category: "Identity",
    syntax: "{{21-character-card-ID.name}}",
    description: "Name of another character, without adding the card",
    descriptionKey: "macros.references.characterName",
  },
  {
    category: "Identity",
    syntax: "{{21-character-card-ID.FIELD}}",
    description:
      "One field of another character's card: description, personality, backstory, appearance, scenario, publicFace or example",
    descriptionKey: "macros.references.characterField",
  },
  {
    category: "Identity",
    syntax: "{{21-character-card-ID.all}}",
    description:
      "Name of another character. In Roleplay with a prompt preset, also adds every field of the card, its instructions included",
    descriptionKey: "macros.references.characterAll",
  },
  {
    category: "Identity",
    syntax: "{{persona-21-character-card-ID}}",
    description:
      "Name of another persona, by its exact 21-character ID. In Roleplay with a prompt preset, also adds the card's description, personality, backstory, appearance and scenario",
    descriptionKey: "macros.references.persona",
  },
  {
    category: "Identity",
    syntax: "{{persona-21-character-card-ID.name}}",
    description: "Name of another persona, without adding the card",
    descriptionKey: "macros.references.personaName",
  },
  {
    category: "Identity",
    syntax: "{{persona-21-character-card-ID.FIELD}}",
    description:
      "One field of another persona's card: description, personality, backstory, appearance, scenario, publicFace or example",
    descriptionKey: "macros.references.personaField",
  },
  {
    category: "Identity",
    syntax: "{{persona-21-character-card-ID.all}}",
    description: "Name of another persona. In Roleplay with a prompt preset, also adds every field of the card",
    descriptionKey: "macros.references.personaAll",
  },
  {
    category: "Identity",
    syntax: "{{charNamePhonetic}}",
    description: "Current character phonetic name, or {{char}} when none is configured",
  },
  { category: "Identity", syntax: "{{characters}}", description: "All character names, comma-separated" },
  {
    category: "Identity",
    syntax: "{{group}}",
    description: "Other active chat characters, excluding the current responder",
  },
  { category: "Character", syntax: "{{description}}", description: "Current character description" },
  { category: "Character", syntax: "{{personality}}", description: "Current character personality" },
  { category: "Character", syntax: "{{backstory}}", description: "Current character backstory" },
  { category: "Character", syntax: "{{appearance}}", description: "Current character appearance" },
  {
    category: "Character",
    syntax: "{{outfit}}",
    description: "Current character's outfit from the chat's wardrobe",
  },
  {
    category: "Character",
    syntax: "{{publicFace}}",
    description: "Current character Public Face: what others may know about them",
  },
  { category: "Character", syntax: "{{scenario}}", description: "Current character scenario" },
  { category: "Character", syntax: "{{example}}", description: "Current character example dialogue" },
  { category: "Character", syntax: "{{charSysInfo}}", description: "Current character system prompt" },
  {
    category: "Character",
    syntax: "{{charPostHistory}}",
    description: "Current character post-history instructions",
  },
  {
    category: "Conversation",
    syntax: "{{convo_display}}",
    description: "Convo display name (Conversation mode only)",
  },
  { category: "Conversation", syntax: "{{char_about}}", description: "Character about-me (Conversation mode only)" },
  { category: "Conversation", syntax: "{{persona_about}}", description: "Persona about-me (Conversation mode only)" },
  {
    category: "Conversation",
    syntax: "{{convo_behavior}}",
    description: "Character convo behavior directive (Conversation mode only)",
  },
  {
    category: "Conversation",
    syntax: "{{context}} / {{status}}",
    description: "Place the context/status block here and skip its auto insertion (Conversation mode)",
  },
  {
    category: "Conversation",
    syntax: "{{commands}}",
    description: "Place the commands reminder here and skip its auto insertion (Conversation mode)",
  },
  {
    category: "Conversation",
    syntax: "{{reactRules}}",
    description: "Legacy placeholder; reaction syntax is now included in {{commands}} (Conversation mode)",
  },
  {
    category: "Conversation",
    syntax: "{{replyRules}}",
    description: "Place the custom-emoji/sticker reply rules here and skip their auto insertion (Conversation mode)",
  },
  {
    category: "Conversation",
    syntax: "{{memories}}",
    description: "Place the memory-recall block here and skip its auto insertion (Conversation mode)",
  },
  {
    category: "Conversation",
    syntax: "{{lorebook}}",
    description: "Place lorebook injections here and skip their auto insertion (Conversation mode)",
  },
  { category: "Context", syntax: "{{input}}", description: "Most recent user message" },
  { category: "Context", syntax: "{{model}}", description: "Current model name" },
  {
    category: "Context",
    syntax: "{{reasoning}}",
    description: "Current reasoning level (low, medium, high, xhigh, max), or off; off is false in {{#if reasoning}}",
  },
  { category: "Context", syntax: "{{chatId}}", description: "Current chat ID" },
  { category: "Context", syntax: "{{lastGenerationType}}", description: "Current generation type label" },
  { category: "Context", syntax: "{{idle_duration}}", description: "Time since the last chat activity" },
  { category: "Context", syntax: "{{agent::TYPE}}", description: "Cached output for an agent or tracker type" },
  {
    category: "Lorebooks",
    syntax: "{{outlet::name}}",
    description: "Activated lorebook entries assigned to the exact, case-sensitive Outlet name",
  },
  {
    category: "Lorebooks",
    syntax: "{{lorebooksize::ID}}",
    description:
      "Deprecated. Counts entries in the lorebook with this ID. For automatic ordering, choose Growing in Lorebook Writer.",
    descriptionKey: "macros.lorebooks.lorebookSizeDeprecated",
  },
  {
    category: "Lorebooks",
    syntax: "{{include::ENTRY}}",
    description:
      "Text of a lorebook entry, by ID or name. Inside an entry, a name is looked up in that entry's lorebook; elsewhere, in the chat's lorebooks",
  },
  {
    category: "Lorebooks",
    syntax: "{{include::BOOK::ENTRY}}",
    description: "Text of an entry from the lorebook with this ID or name, even one the chat does not use",
  },
  {
    category: "Game",
    syntax: "{{gameStoryboardKeyframeCount}}",
    description: "Current Game Mode Keyframes per Turn target (1-200, default 3)",
  },
  { category: "Time", syntax: "{{date}}", description: "Current real date in the user's timezone" },
  { category: "Time", syntax: "{{time}}", description: "Current real time in the user's timezone" },
  { category: "Time", syntax: "{{datetime}} / {{isotime}}", description: "Current timestamp in the user's timezone" },
  { category: "Time", syntax: "{{weekday}}", description: "Current weekday name in the user's timezone" },
  { category: "Time", syntax: "{{timezone}}", description: "Current user/browser timezone" },
  {
    category: "Time",
    syntax: "{{date.world_state}}",
    description: "Current date tracked by World State",
    descriptionKey: "macros.worldState.date",
  },
  {
    category: "Time",
    syntax: "{{time.world_state}}",
    description: "Current time tracked by World State",
    descriptionKey: "macros.worldState.time",
  },
  {
    category: "Time",
    syntax: "{{weekday.world_state}}",
    description: "Weekday of the tracked world date, when known",
    descriptionKey: "macros.worldState.weekday",
  },
  { category: "Random", syntax: "{{random}}", description: "Random number from 0 to 100" },
  { category: "Random", syntax: "{{random:X:Y}}", description: "Random number between X and Y" },
  { category: "Random", syntax: "{{random::A::B::C}}", description: "Randomly choose one of the provided options" },
  {
    category: "Random",
    syntax: "{{random:A,B,C}}",
    description: "Randomly choose one of the comma-separated options (SillyTavern style)",
  },
  {
    category: "Random",
    syntax: "{{pick::A::B::C}}",
    description: "Choose one option and keep the same choice for the whole chat",
  },
  {
    category: "Random",
    syntax: "{{random::A@2::B@0.5}}",
    description: "Weighted random choice; weights are relative and may be decimals",
  },
  { category: "Random", syntax: "{{roll:XdY}}", description: "Dice roll total such as 2d6, d20 or 1d8+3" },
  { category: "Variables", syntax: "{{getvar::name}}", description: "Read a dynamic variable" },
  { category: "Variables", syntax: "{{setvar::name::value}}", description: "Set a dynamic variable" },
  { category: "Variables", syntax: "{{addvar::name::value}}", description: "Append to a dynamic variable" },
  { category: "Variables", syntax: "{{addnumvar::name::value}}", description: "Add to a numeric variable" },
  {
    category: "Variables",
    syntax: "{{incvar::name}} / {{decvar::name}}",
    description: "Increment or decrement a numeric variable",
  },
  { category: "Variables", syntax: "{{NAME}}", description: "Resolve a preset variable named NAME" },
  { category: "Formatting", syntax: "{{newline}} / {{\\n}}", description: "Insert a literal newline" },
  { category: "Formatting", syntax: "{{trim}}", description: "Trim the final output" },
  {
    category: "Formatting",
    syntax: "{{trimStart}} / {{trimEnd}}",
    description: "Trim whitespace at one edge of the output",
  },
  {
    category: "Formatting",
    syntax: "{{uppercase}}...{{/uppercase}}",
    description: "Uppercase a wrapped block",
  },
  {
    category: "Formatting",
    syntax: "{{lowercase}}...{{/lowercase}}",
    description: "Lowercase a wrapped block",
  },
  {
    category: "Formatting",
    syntax: '{{#if char == "Name" || "Other"}}...{{else}}...{{/if}}',
    description: "Conditional block with ||, &&, parentheses, else branches, and straight or typographic quotes",
  },
  {
    category: "Formatting",
    syntax: '{{#if character != "Maukie"}}...{{/if}}',
    description: 'Negated comparison; "is not", "not contains", and "not includes" are also supported',
  },
  {
    category: "Formatting",
    syntax: '{{#if decision:"The latest message moves the scene to a new place"}}...{{/if}}',
    description:
      "True when the Decision model says the statement is true of the recent messages; false with no Decision model or no answer",
  },
  {
    category: "Formatting",
    syntax:
      '{{#if decision_choice:"Kaelen\'s mood in the latest message" == "angry"}}...{{else if decision_choice:"Kaelen\'s mood in the latest message" == "sad"}}...{{/if}}',
    description:
      "The Decision model picks one of the options this statement is compared with, or none; every comparison is false with no Decision model or no answer",
  },
  {
    category: "Formatting",
    syntax: '{{#if decision:"The latest message starts a fight" sticky:3 cooldown:5}}...{{/if}}',
    description:
      "After a yes, stays yes for 3 turns without being asked, then reads as no for 5; held turns take no statement slot",
  },
  {
    category: "Formatting",
    syntax:
      '{{#if decision:"A fight starts in the latest message" until:"The fight ends in the latest message"}}...{{/if}}',
    description:
      'After a yes, stays on and asks the until statement each turn instead, turning off once it is true. while:"..." turns off once its statement is false. With sticky, :and stops at whichever ends first, :or at whichever ends last',
  },
  {
    category: "Formatting",
    syntax: '{{#if decision:"The weather changes in the latest message" every:3}}...{{/if}}',
    description: "Asked only every 3 turns; reads as no between checks and takes no statement slot then",
  },
  {
    category: "Formatting",
    syntax: '{{#if decision:"The picture shows the character at the beach" pictures:1}}...{{/if}}',
    description:
      "Also shows the decision model the chat's newest picture (up to 3 with pictures:3; clips:1 for the newest clip), when the model reads them. Without it, only the text is sent",
  },
  {
    category: "Formatting",
    syntax: '{{#if decision:"The picture shows the character at the beach" pictures:1 media_within:3}}...{{/if}}',
    description:
      "Asked only when one of the newest 3 messages has a picture (or a clip, with clips:); reads as no otherwise, without being asked",
  },
  {
    category: "Formatting",
    syntax: '{{#if decision:"In the latest message, a character is badly hurt" priority:high}}...{{/if}}',
    description:
      "When a turn has more statements than its limit, priority:high is asked first and priority:low dropped first; unset is medium",
  },
  { category: "Formatting", syntax: "{{noop}}", description: "No-op placeholder removed from output" },
  { category: "Formatting", syntax: "{{// comment}}", description: "Inline author comment removed from output" },
  {
    category: "Formatting",
    syntax: '{{banned "text"}}',
    description: "Accepted with straight or typographic quotes, but currently stripped from output",
  },
];

function normalizeMacroIdentity(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function resolveGroupCharacters(ctx: Pick<MacroContext, "characters" | "groupCharacters" | "char">): string {
  const responderName = normalizeMacroIdentity(ctx.char ?? "");
  return (ctx.groupCharacters ?? ctx.characters ?? [])
    .map((name) => name.trim())
    .filter((name) => name.length > 0 && normalizeMacroIdentity(name) !== responderName)
    .join(", ");
}

/**
 * Put a list macro's value in, and when it is empty take one list comma with it, so "the other players, {{group}},
 * and {{user}}" in a one-on-one chat reads "the other players, and User" rather than "the other players, , and User".
 */
function replaceListMacro(text: string, pattern: RegExp, resolveValue: () => string): string {
  // Resolve only when the macro is there: some callers pass a context without the character lists.
  if (text.search(pattern) < 0) return text;
  const value = resolveValue();
  if (value) return text.replace(pattern, () => value);
  const source = pattern.source;
  return text
    .replace(new RegExp(`,[ \\t]*(?:${source})(?=[ \\t]*,)`, "gi"), "")
    .replace(new RegExp(`(?:${source})[ \\t]*,[ \\t]*`, "gi"), "")
    .replace(new RegExp(`,[ \\t]*(?:${source})`, "gi"), "")
    .replace(new RegExp(source, "gi"), "");
}

function getCharacterFieldValue(profile: CharacterMacroProfile, field: CharacterFieldMacroName): string {
  return stripMacroComments(profile[field] ?? "");
}

function resolveCharacterFieldValue(
  profile: CharacterMacroProfile,
  field: CharacterFieldMacroName,
  depth: number,
  baseContext?: MacroContext,
  options: ResolveMacroOptions = {},
): string {
  const value = getCharacterFieldValue(profile, field);
  if (!value) return "";
  if (depth >= MAX_CHARACTER_FIELD_RESOLUTION_DEPTH) return "";
  return resolveCharacterScopedMacros(value, profile, depth + 1, baseContext, options);
}

function macroContextForCharacterProfile(profile: CharacterMacroProfile, base?: MacroContext): MacroContext {
  return {
    user: base?.user ?? "User",
    userPhonetic: base?.userPhonetic,
    char: profile.name,
    charPhonetic: profile.phoneticName ?? profile.name,
    characters: base?.characters ?? [profile.name],
    groupCharacters: base?.groupCharacters,
    characterProfiles: base?.characterProfiles ?? [profile],
    variables: base?.variables ?? {},
    localVariables: base?.localVariables,
    deferredPresetVariableNames: base?.deferredPresetVariableNames,
    lastInput: base?.lastInput,
    chatId: base?.chatId,
    model: base?.model,
    reasoning: base?.reasoning,
    lastGenerationType: base?.lastGenerationType,
    idleDuration: base?.idleDuration,
    timeZone: base?.timeZone,
    agentData: base?.agentData,
    personaReferences: base?.personaReferences,
    personaFields: base?.personaFields,
    convoFields: base?.convoFields,
    decisions: base?.decisions,
    characterFields: {
      phoneticName: profile.phoneticName ?? "",
      description: profile.description ?? "",
      personality: profile.personality ?? "",
      backstory: profile.backstory ?? "",
      appearance: profile.appearance ?? "",
      outfit: profile.outfit ?? "",
      publicFace: profile.publicFace ?? "",
      scenario: profile.scenario ?? "",
      example: profile.example ?? "",
      systemPrompt: profile.systemPrompt ?? "",
      postHistoryInstructions: profile.postHistoryInstructions ?? "",
    },
  };
}

export function resolveCharacterScopedMacros(
  template: string,
  profile: CharacterMacroProfile,
  depth = 0,
  baseContext?: MacroContext,
  options: ResolveMacroOptions = {},
): string {
  const scopedContext = macroContextForCharacterProfile(profile, baseContext);
  // This block already belongs to one profile, even when the surrounding prompt awaits a speaker.
  const scopedOptions = options.deferCharacterMacros ? { ...options, deferCharacterMacros: undefined } : options;
  const scoped = resolveConditionalBlocks(stripMacroComments(template), scopedContext, scopedOptions);
  const field = (name: CharacterFieldMacroName) =>
    resolveCharacterFieldValue(profile, name, depth, baseContext, scopedOptions);
  return scoped
    .replace(/\{\{\s*original\s*\}\}/gi, "")
    .replace(/\{\{\s*char(?:Name)?\s*\}\}/gi, () => profile.name)
    .replace(/\{\{\s*char(?:Name)?Phonetic\s*\}\}/gi, () => profile.phoneticName ?? profile.name)
    .replace(/\{\{\s*group\s*\}\}/gi, () => resolveGroupCharacters(scopedContext))
    .replace(/\{\{\s*description\s*\}\}/gi, () => field("description"))
    .replace(/\{\{\s*personality\s*\}\}/gi, () => field("personality"))
    .replace(/\{\{\s*backstory\s*\}\}/gi, () => field("backstory"))
    .replace(/\{\{\s*appearance\s*\}\}/gi, () => field("appearance"))
    .replace(/\{\{\s*outfit\s*\}\}/gi, () => field("outfit"))
    .replace(/\{\{\s*publicFace\s*\}\}/gi, () => field("publicFace"))
    .replace(/\{\{\s*scenario\s*\}\}/gi, () => field("scenario"))
    .replace(/\{\{\s*example\s*\}\}/gi, () => field("example"))
    .replace(/\{\{\s*charSysInfo\s*\}\}/gi, () => field("systemPrompt"))
    .replace(/\{\{\s*charPostHistory\s*\}\}/gi, () => field("postHistoryInstructions"));
}

export function resolveDeferredCharacterMacros(
  template: string,
  profile: CharacterMacroProfile,
  baseContext?: MacroContext,
): string {
  if (!hasDeferredCharacterMacros(template)) return template;
  const scopedContext = macroContextForCharacterProfile(profile, baseContext);
  let result = resolveDeferredCharacterConditionals(template, scopedContext);
  result = result.split(DEFERRED_CHARACTER_MACRO_TOKENS.char).join(profile.name);
  result = result.split(DEFERRED_CHARACTER_MACRO_TOKENS.charPhonetic).join(profile.phoneticName ?? profile.name);
  result = replaceListMacro(result, new RegExp(escapeRegExp(DEFERRED_CHARACTER_MACRO_TOKENS.group), "g"), () =>
    resolveGroupCharacters(scopedContext),
  );
  for (const field of [
    "description",
    "personality",
    "backstory",
    "appearance",
    "outfit",
    "publicFace",
    "scenario",
    "example",
    "systemPrompt",
    "postHistoryInstructions",
  ] as const) {
    const token = DEFERRED_CHARACTER_MACRO_TOKENS[field];
    // Unused fields can contain random rolls and variable writes; never evaluate them.
    if (result.includes(token))
      result = result.split(token).join(resolveCharacterFieldValue(profile, field, 0, baseContext));
  }
  result = result
    .split(DEFERRED_CHARACTER_MACRO_TOKENS.convoDisplay)
    .join(scopedContext.convoFields?.charDisplayName ?? "");
  result = result.split(DEFERRED_CHARACTER_MACRO_TOKENS.charAbout).join(scopedContext.convoFields?.charAbout ?? "");
  result = result
    .split(DEFERRED_CHARACTER_MACRO_TOKENS.convoBehavior)
    .join(scopedContext.convoFields?.convoBehavior ?? "");
  return result;
}

export function parseDeferredConditionalPayload(encoded: string): DeferredConditionalPayload | null {
  try {
    const parsed = JSON.parse(decodeURIComponent(encoded)) as Partial<DeferredConditionalPayload>;
    const branches = (parsed as Partial<ConditionalChainPayload>).branches;
    if (Array.isArray(branches)) {
      if (
        branches.every(
          (branch) =>
            !!branch &&
            typeof branch === "object" &&
            (typeof branch.condition === "string" || branch.condition === null) &&
            typeof branch.content === "string",
        )
      ) {
        return { branches };
      }
      return null;
    }
    const block = parsed as Partial<ConditionalBlockPayload>;
    if (typeof block.condition !== "string" || typeof block.truthy !== "string" || typeof block.falsy !== "string") {
      return null;
    }
    return { condition: block.condition, truthy: block.truthy, falsy: block.falsy };
  } catch {
    return null;
  }
}

function resolveDeferredCharacterConditionals(template: string, ctx: MacroContext): string {
  return template.replace(DEFERRED_CHARACTER_CONDITIONAL_TOKEN_RE, (match, encoded: string) => {
    const payload = parseDeferredConditionalPayload(encoded);
    if (!payload) return match;
    const selected = selectConditionalPayloadBranch(payload, ctx, { trimResult: false });
    return resolveMacros(selected, ctx, { trimResult: false });
  });
}

function hasCharacterConditionalOperandCandidate(condition: string): boolean {
  let quote: "single" | "double" | null = null;
  let escaped = false;

  for (let index = 0; index < condition.length; index++) {
    const character = condition[index]!;
    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (quoteKind(character) === quote) quote = null;
      continue;
    }

    const nextQuote = quoteKind(character);
    if (nextQuote) {
      quote = nextQuote;
      continue;
    }

    const candidateStart = character === "@" ? index + 1 : index;
    let candidateEnd = candidateStart;
    while (candidateEnd < condition.length) {
      const code = condition.charCodeAt(candidateEnd);
      const isIdentifierCharacter =
        (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || code === 95 || (code >= 97 && code <= 122);
      if (!isIdentifierCharacter) break;
      candidateEnd++;
    }
    if (candidateEnd === candidateStart) continue;
    if (CHARACTER_CONDITIONAL_OPERAND_NAMES.has(condition.slice(candidateStart, candidateEnd).toLowerCase())) {
      return true;
    }
    index = candidateEnd - 1;
  }
  return false;
}

function hasCharacterMacro(template: string): boolean {
  const lowerTemplate = template.toLowerCase();
  for (const name of CHARACTER_MACRO_NAMES) {
    if (lowerTemplate.includes(`{{${name}}}`)) return true;
  }

  let searchIndex = 0;
  while (searchIndex < template.length) {
    const start = template.indexOf("{{", searchIndex);
    if (start === -1) return false;
    let bodyStart = start + 2;
    while (bodyStart < template.length && /\s/u.test(template[bodyStart]!)) bodyStart++;
    let nameEnd = bodyStart;
    while (nameEnd < template.length && /[A-Za-z_]/u.test(template[nameEnd]!)) nameEnd++;
    const name = template.slice(bodyStart, nameEnd).toLowerCase();
    let directEnd = nameEnd;
    while (directEnd < template.length && /\s/u.test(template[directEnd]!)) directEnd++;
    if (template.startsWith("}}", directEnd) && CHARACTER_MACRO_NAMES.has(name)) return true;

    const ifEnd = bodyStart + 3;
    const elseIfEnd = directEnd + 2;
    const isIf =
      template.slice(bodyStart, ifEnd).toLowerCase() === "#if" &&
      (template.startsWith("}}", ifEnd) || (ifEnd < template.length && /\s/u.test(template[ifEnd]!)));
    const isElseIf =
      name === "else" &&
      directEnd > nameEnd &&
      template.slice(directEnd, elseIfEnd).toLowerCase() === "if" &&
      (template.startsWith("}}", elseIfEnd) || (elseIfEnd < template.length && /\s/u.test(template[elseIfEnd]!)));
    if (!isIf && !isElseIf) {
      searchIndex = Math.max(start + 2, nameEnd);
      continue;
    }

    const end = findBalancedMacroEnd(template, start);
    if (end === -1) {
      return hasCharacterConditionalOperandCandidate(template.slice(bodyStart));
    }
    const body = template.slice(start + 2, end - 2).trim();
    const condition = parseIfCondition(body) ?? parseElseIfCondition(body);
    if (
      condition !== null &&
      hasCharacterConditionalOperandCandidate(condition) &&
      (conditionDependsOnCharacter(condition) || conditionHasLegacyAdjacentCharacterReference(condition))
    ) {
      return true;
    }
    searchIndex = end;
  }
  return false;
}

function expandBracketedCharacterBlocks(template: string, ctx: MacroContext, options: ResolveMacroOptions): string {
  const profiles = ctx.characterProfiles ?? [];
  if (profiles.length <= 1 || !hasCharacterMacro(template)) {
    return template;
  }

  const lines = template.split(/\r?\n/);
  const expandedLines: string[] = [];
  let changed = false;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!;
    if (line.trim() !== "[") {
      expandedLines.push(line);
      continue;
    }

    let endIndex = index + 1;
    while (endIndex < lines.length && lines[endIndex]!.trim() !== "]") {
      endIndex += 1;
    }

    if (endIndex >= lines.length) {
      expandedLines.push(line);
      continue;
    }

    const block = lines.slice(index, endIndex + 1).join("\n");
    if (!hasCharacterMacro(block)) {
      expandedLines.push(...lines.slice(index, endIndex + 1));
      index = endIndex;
      continue;
    }

    changed = true;
    expandedLines.push(
      ...profiles
        .map((profile) => resolveCharacterScopedMacros(block, profile, 0, ctx, options))
        .join("\n")
        .split("\n"),
    );
    index = endIndex;
  }

  return changed ? expandedLines.join("\n") : template;
}

function findBalancedMacroEnd(input: string, start: number): number {
  let depth = 0;

  for (let index = start; index < input.length - 1; index++) {
    if (input[index] === "{" && input[index + 1] === "{") {
      depth += 1;
      index += 1;
      continue;
    }

    if (input[index] === "}" && input[index + 1] === "}") {
      depth -= 1;
      index += 1;
      if (depth === 0) return index + 1;
    }
  }

  return -1;
}

function replaceBalancedMacros(
  input: string,
  replacer: (body: string, original: string) => string | undefined,
): string {
  let result = "";
  let index = 0;

  while (index < input.length) {
    const start = input.indexOf("{{", index);
    if (start === -1) {
      result += input.slice(index);
      break;
    }

    result += input.slice(index, start);

    const end = findBalancedMacroEnd(input, start);
    if (end === -1) {
      result += input.slice(start);
      break;
    }

    const original = input.slice(start, end);
    const body = input.slice(start + 2, end - 2);
    const replacement = replacer(body, original);

    if (replacement !== undefined) {
      result += replacement;
      index = end;
    } else {
      result += "{{";
      index = start + 2;
    }
  }

  return result;
}

function encodeDeferredConditional(
  payload: DeferredConditionalPayload,
  prefix: string = DEFERRED_CHARACTER_CONDITIONAL_TOKEN_PREFIX,
): string {
  return `${prefix}${encodeURIComponent(JSON.stringify(payload))}\x1f`;
}

function quoteKind(value?: string): "single" | "double" | null {
  if (!value) return null;
  if (/["\u201c\u201d\u201e\u201f]/u.test(value)) return "double";
  if (/['\u2018\u2019\u201a\u201b]/u.test(value)) return "single";
  return null;
}

function stripOuterQuotes(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length < 2) return null;
  const openingKind = quoteKind(trimmed[0]);
  if (!openingKind || quoteKind(trimmed[trimmed.length - 1]) !== openingKind) return null;
  return trimmed
    .slice(1, -1)
    .replace(/\\(["'\u2018\u2019\u201a\u201b\u201c\u201d\u201e\u201f\\])/g, "$1")
    .replace(/\\n/g, "\n");
}

const DECISION_OPERAND_PREFIX_RE = /^decision\s*:/iu;
const DECISION_CHOICE_OPERAND_PREFIX_RE = /^decision_choice\s*:/iu;

/**
 * Modifiers an author writes after a statement: `decision:"..." sticky:3 cooldown:5
 * every:2 priority:high`. After a yes the statement stays yes for `sticky` turns, then
 * reads as no for `cooldown` turns, without being asked. `every` asks it only every N
 * turns, reading as no between checks. `priority` decides which statements are asked
 * when a turn has more than its limit; medium when unset.
 */
export interface DecisionStatementModifiers {
  sticky?: number;
  cooldown?: number;
  every?: number;
  priority?: DecisionStatementPriority;
  lasts?: DecisionStatementLifetime;
  /**
   * `pictures:2 clips:1`: how many of the chat's newest pictures and clips a decision
   * model that reads them looks at for this statement. None when unset.
   */
  pictures?: number;
  clips?: number;
  /**
   * `media_within:5`: asked only when one of the newest 5 messages has a picture or clip
   * (of the kind `pictures:` or `clips:` asks for, any when neither); reads as no
   * otherwise, without being asked.
   */
  mediaWithin?: number;
}

/**
 * `until:"..."` or `while:"..."` after a `decision:` statement (#6922). After a yes the
 * block stays on without the statement being asked; this one is asked each turn instead.
 */
export interface DecisionStatementLifetime {
  /** As written, before its macros are resolved. */
  statement: string;
  /** `until` turns the block off when this is true, `while` when it is false. */
  kind: "until" | "while";
  /**
   * With sticky: `and` (or `restrict`) turns the block off at whichever ends first, `or`
   * (or `extend`) at whichever ends last. Until defaults to `and`, while to `or`. Without
   * sticky, this statement alone decides.
   */
  mode: "and" | "or";
}

export type DecisionStatementPriority = "high" | "low";

/** The most turns a timing modifier holds for. */
export const MAX_DECISION_TIMING_TURNS = 1000;

// A quoted statement followed only by `name:value` modifiers. Greedy, so a quote inside
// the statement is part of it: the closing quote is the last one before the modifiers.
const DECISION_STATEMENT_WITH_MODIFIERS_RE =
  /^(["\u201c\u201d\u201e\u201f]|['\u2018\u2019\u201a\u201b])([\s\S]*)(["\u201c\u201d\u201e\u201f]|['\u2018\u2019\u201a\u201b])((?:\s+[a-z_]+\s*:\s*\S+)*)\s*$/iu;

// `until:"..."` or `while:"..."`, then an optional `:and`, `:or`, `:restrict` or `:extend`.
// Its value is a whole statement with spaces, so it is taken out before the other modifiers.
const DECISION_LIFETIME_RE =
  /\s+(until|while)\s*:\s*(?:["\u201c\u201d\u201e\u201f]([^"\u201c\u201d\u201e\u201f]*)["\u201c\u201d\u201e\u201f]|['\u2018\u2019\u201a\u201b]([^'\u2018\u2019\u201a\u201b]*)['\u2018\u2019\u201a\u201b])(?::([a-z]+))?(?=\s|$)/giu;

function lifetimeModifier(kind: string, statement: string, mode = ""): DecisionStatementLifetime | undefined {
  if (!statement.trim()) return undefined;
  const until = kind.toLowerCase() === "until";
  const set = mode.toLowerCase();
  const and = set === "and" || set === "restrict" ? true : set === "or" || set === "extend" ? false : until;
  return { statement: statement.trim(), kind: until ? "until" : "while", mode: and ? "and" : "or" };
}

function statementAfterPrefix(
  raw: string,
  prefix: RegExp,
): { question: string; timing: DecisionStatementModifiers } | null {
  const token = raw.trim();
  if (!prefix.test(token)) return null;
  const timing: DecisionStatementModifiers = {};
  const rest = token
    .replace(prefix, "")
    .replace(DECISION_LIFETIME_RE, (_match, kind: string, double?: string, single?: string, mode?: string) => {
      // Until and while are the same condition turned around, so only the first counts.
      const lasts = timing.lasts ?? lifetimeModifier(kind, double ?? single ?? "", mode);
      if (lasts) timing.lasts = lasts;
      return "";
    })
    .trim();
  const quoted = DECISION_STATEMENT_WITH_MODIFIERS_RE.exec(rest);
  if (quoted && quoteKind(quoted[1]) === quoteKind(quoted[3]) && quoted[4]!.trim()) {
    const question = stripOuterQuotes(`${quoted[1]}${quoted[2]}${quoted[3]}`) ?? quoted[2]!;
    if (!question.trim()) return null;
    for (const modifier of quoted[4]!.trim().split(/\s+(?=[a-z_]+\s*:)/iu)) {
      const [name, value] = modifier.split(":").map((part) => part.trim().toLowerCase());
      const turns = /^\d+$/u.test(value ?? "") ? Math.min(MAX_DECISION_TIMING_TURNS, Number(value)) : NaN;
      // Unknown modifiers are ignored, so a later one does not break an older build.
      if ((name === "sticky" || name === "cooldown" || name === "every") && turns > 0) timing[name] = turns;
      // Medium is the default, so it is not stored.
      else if (name === "priority" && (value === "high" || value === "low")) timing.priority = value;
      else if (name === "pictures" && turns > 0) timing.pictures = Math.min(MAX_DECISION_PICTURES, turns);
      else if (name === "clips" && turns > 0) timing.clips = Math.min(MAX_DECISION_CLIPS, turns);
      else if (name === "media_within" && turns > 0) timing.mediaWithin = Math.min(MAX_DECISION_MEDIA_WITHIN, turns);
    }
    return { question, timing };
  }
  const question = stripOuterQuotes(rest) ?? rest;
  return question.trim() ? { question, timing } : null;
}

/** The statement inside a `decision:"..."` operand, as written, or null for any other operand. */
function decisionQuestionFromOperand(raw: string): string | null {
  return statementAfterPrefix(raw, DECISION_OPERAND_PREFIX_RE)?.question ?? null;
}

/** The statement inside a `decision_choice:"..."` operand, or null for any other operand. */
function decisionChoiceQuestionFromOperand(raw: string): string | null {
  return statementAfterPrefix(raw, DECISION_CHOICE_OPERAND_PREFIX_RE)?.question ?? null;
}

/** The modifiers written after a decision operand's statement. */
function decisionOperandTiming(raw: string): DecisionStatementModifiers {
  return (
    (
      statementAfterPrefix(raw, DECISION_OPERAND_PREFIX_RE) ??
      statementAfterPrefix(raw, DECISION_CHOICE_OPERAND_PREFIX_RE)
    )?.timing ?? {}
  );
}

/** Comparisons that name one option. `contains` and the numeric operators do not. */
const DECISION_CHOICE_OPERATORS = new Set(["==", "=", "is", "!=", "is not"]);

/**
 * An option written with criteria (#7791): `"angry":"Kaelen shouts or threatens someone"`.
 * The criteria tell the Decision model what the option means; the option alone is what
 * is chosen and compared. Both parts use the same kind of quote and escape like any
 * other quoted value. Null for anything else, which keeps its old meaning.
 */
function splitChoiceCriteria(raw: string): { option: string; optionRaw: string; criteria: string } | null {
  const trimmed = raw.trim();
  if (stripOuterQuotes(trimmed) === null) return null;
  const kind = quoteKind(trimmed[0]);
  let escaped = false;
  for (let index = 1; index < trimmed.length - 1; index += 1) {
    const character = trimmed[index]!;
    if (escaped) escaped = false;
    else if (character === "\\") escaped = true;
    else if (quoteKind(character) === kind) {
      // The option's closing quote: criteria follow only after a colon and a new quote.
      const separator = /^\s*:\s*/u.exec(trimmed.slice(index + 1));
      const rest = separator ? trimmed.slice(index + 1 + separator[0].length) : "";
      const criteria = quoteKind(rest[0]) === kind ? stripOuterQuotes(rest) : null;
      if (criteria === null) return null;
      const optionRaw = trimmed.slice(0, index + 1);
      return { option: stripOuterQuotes(optionRaw)!, optionRaw, criteria };
    }
  }
  return null;
}

/** A comparison with a Choice statement compares the option alone, never its criteria. */
function withoutChoiceCriteria(parsed: ParsedConditionExpression): ParsedConditionExpression {
  if (parsed.right === undefined || !DECISION_CHOICE_OPERATORS.has(parsed.operator)) return parsed;
  if (decisionChoiceQuestionFromOperand(parsed.left) !== null) {
    const right = splitChoiceCriteria(parsed.right)?.optionRaw;
    return right ? { ...parsed, right } : parsed;
  }
  if (decisionChoiceQuestionFromOperand(parsed.right) !== null) {
    const left = splitChoiceCriteria(parsed.left)?.optionRaw;
    return left ? { ...parsed, left } : parsed;
  }
  return parsed;
}

/** Adds an option a Choice statement is compared with, and its criteria if it has any. */
function addChoiceOption(question: CollectedDecisionQuestion, raw: string): void {
  const withCriteria = splitChoiceCriteria(raw);
  const option = (withCriteria?.option ?? stripOuterQuotes(raw))?.trim();
  if (!option) return;
  const criteria = withCriteria?.criteria.trim() ?? "";
  if (criteria && !question.criteria) question.criteria = question.options.map(() => "");
  question.criteria?.push(criteria);
  question.options.push(option);
}

/** Whitespace-normalized, so a line break inside a statement does not change its key. */
export function normalizeDecisionQuestion(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

/**
 * A statement's text once its own macros are resolved in `ctx`: the key an answer is
 * stored and looked up under. Collection and evaluation both go through here, so the
 * two can never disagree about what was asked.
 */
export function resolveDecisionQuestionText(
  question: string,
  ctx: MacroContext,
  options?: ResolveMacroOptions,
): string {
  const resolved = resolveMacros(question, { ...ctx, decisions: undefined }, { trimResult: true });
  // Answers are keyed by the original question even when an XML template interpolated some of it.
  return normalizeDecisionQuestion(options?.interpolatedValues?.decode(resolved) ?? resolved);
}

export interface CollectedDecisionQuestion extends DecisionStatementModifiers {
  kind: "noul" | "choice";
  /** As written, before its macros are resolved. */
  question: string;
  /** For a Choice statement: the literals it is compared with, as written. */
  options: string[];
  /** Each option's criteria, by the same index ("" for none). Only set when an option has some. */
  criteria?: string[];
}

/**
 * Every decision statement in a template, as written, in order of appearance: each
 * `decision:"..."`, and each `decision_choice:"..."` with the options it is compared
 * against (`decision_choice:"..." == "angry"` offers "angry").
 *
 * Read with the same tag and condition parsers the engine evaluates with, so a
 * statement is found exactly when a condition would ask it. The same Choice statement
 * compared in several places is returned once per place; the caller merges options.
 */
export function collectDecisionQuestions(template: string): CollectedDecisionQuestion[] {
  const questions: CollectedDecisionQuestion[] = [];
  if (!/decision(?:_choice)?\s*:/iu.test(template)) return questions;
  const text = stripMacroComments(template);
  let index = 0;
  while (index < text.length) {
    const tag = readNextMacroTag(text, index);
    if (!tag) break;
    const condition = parseIfCondition(tag.body) ?? parseElseIfCondition(tag.body);
    if (condition) {
      // `decision_choice:"q" == "rain" || "snow"`: the shorthand's later literals
      // parse as bare atoms, and belong to the Choice statement before them.
      let lastChoice: CollectedDecisionQuestion | null = null;
      for (const parsed of parseConditionComparisons(condition)) {
        if (parsed.right === undefined && stripOuterQuotes(parsed.left) !== null) {
          if (lastChoice) addChoiceOption(lastChoice, parsed.left);
          continue;
        }
        for (const [operand, other] of [
          [parsed.left, parsed.right],
          [parsed.right, parsed.left],
        ] as const) {
          if (operand === undefined) continue;
          const question = decisionQuestionFromOperand(operand);
          if (question) {
            questions.push({ kind: "noul", question, options: [], ...decisionOperandTiming(operand) });
            continue;
          }
          const choice = decisionChoiceQuestionFromOperand(operand);
          if (!choice) continue;
          lastChoice = { kind: "choice", question: choice, options: [], ...decisionOperandTiming(operand) };
          if (other !== undefined && DECISION_CHOICE_OPERATORS.has(parsed.operator.toLowerCase()))
            addChoiceOption(lastChoice, other);
          questions.push(lastChoice);
        }
      }
    }
    index = tag.end;
  }
  return questions;
}

/**
 * Whether parsed import data uses decisions: prompt statements, lorebook activation,
 * or agent activation questions. Walks parsed data rather than raw JSON text, whose
 * escaped quotes the condition parser should never see.
 */
export function containsDecisionStatements(value: unknown, depth = 0): boolean {
  if (depth > 12) return false;
  if (typeof value === "string")
    return /decision(?:_choice)?\s*:/iu.test(value) && collectDecisionQuestions(value).length > 0;
  if (Array.isArray(value)) return value.some((item) => containsDecisionStatements(item, depth + 1));
  if (value && typeof value === "object") {
    // A lorebook entry activated by a decision (#6570), wherever the file keeps it.
    const record = value as Record<string, unknown>;
    if (typeof record.activationQuestion === "string" && record.activationQuestion.trim()) return true;
    if (
      (record.decisionMode === "require" || record.decisionMode === "trigger") &&
      typeof record.decisionStatement === "string" &&
      record.decisionStatement.trim()
    )
      return true;
    return Object.values(value).some((item) => containsDecisionStatements(item, depth + 1));
  }
  return false;
}

/**
 * The resolved statements a template can ask in this context: one for the context
 * itself, plus one per character when the statement names `{{char}}` or another
 * character macro, because a group block or a per-responder pass asks it once per
 * character. Each comes with the context it was resolved in, so a Choice option's
 * criteria name the same character as their statement.
 */
export function resolveDecisionQuestionVariants(question: string, ctx: MacroContext): Map<string, MacroContext> {
  const variants = new Map<string, MacroContext>();
  const contexts = [ctx];
  if (hasCharacterMacro(question))
    for (const profile of ctx.characterProfiles ?? []) contexts.push(macroContextForCharacterProfile(profile, ctx));
  for (const context of contexts) {
    const key = resolveDecisionQuestionText(question, context);
    if (key && !variants.has(key)) variants.set(key, context);
  }
  return variants;
}

function normalizeConditionKey(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase();
}

function resolvePersonaText(ctx: MacroContext): string {
  return [
    ctx.personaFields?.description,
    ctx.personaFields?.personality,
    ctx.personaFields?.backstory,
    ctx.personaFields?.appearance,
    ctx.personaFields?.scenario,
    ctx.personaFields?.example,
  ]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join("\n");
}

function resolveConditionalOperand(raw: string, ctx: MacroContext, options: ResolveMacroOptions): string {
  const quoted = stripOuterQuotes(raw);
  if (quoted !== null) return quoted;

  // A decision is true only when an answer says so. Before this branch existed the
  // operand fell through to its own literal text, which is non-empty and so read as
  // true on every turn.
  const decisionQuestion = decisionQuestionFromOperand(raw);
  if (decisionQuestion !== null) {
    const key = resolveDecisionQuestionText(decisionQuestion, ctx, options);
    const answer = ctx.decisions?.answers?.get(key);
    if (answer === undefined && key) ctx.decisions?.unanswered?.add(key);
    return answer === true ? "true" : "";
  }
  // The chosen option, compared like any other value. No answer compares equal to
  // nothing an author would write, so every branch that names an option is false.
  const choiceQuestion = decisionChoiceQuestionFromOperand(raw);
  if (choiceQuestion !== null) {
    const key = resolveDecisionQuestionText(choiceQuestion, ctx, options);
    const choice = ctx.decisions?.choices?.get(key);
    if (choice === undefined && key) ctx.decisions?.unanswered?.add(key);
    return choice ?? "";
  }

  const token = raw.trim();
  const normalized = normalizeConditionKey(token);
  switch (normalized) {
    case "char":
    case "charname":
    case "character":
    case "speaker":
      return ctx.char;
    case "charphonetic":
    case "charnamephonetic":
    case "characterphonetic":
    case "speakerphonetic":
      return ctx.charPhonetic || ctx.characterFields?.phoneticName || ctx.char;
    case "user":
    case "username":
      return ctx.user;
    case "userphonetic":
    case "usernamephonetic":
      return ctx.userPhonetic || ctx.personaFields?.phoneticName || ctx.user;
    case "persona":
      return resolvePersonaText(ctx);
    case "personadescription":
      return ctx.personaFields?.description ?? "";
    case "personapersonality":
      return ctx.personaFields?.personality ?? "";
    case "personabackstory":
      return ctx.personaFields?.backstory ?? "";
    case "personaappearance":
      return ctx.personaFields?.appearance ?? "";
    case "personaoutfit":
      return ctx.personaFields?.outfit ?? "";
    case "personapublicface":
      return ctx.personaFields?.publicFace ?? "";
    case "personascenario":
      return ctx.personaFields?.scenario ?? "";
    case "characters":
      return ctx.characters.join(", ");
    case "group":
      return resolveGroupCharacters(ctx);
    case "input":
      return ctx.lastInput ?? "";
    case "model":
      return ctx.model ?? "";
    case "reasoning": {
      const name = token.replace(/^@/, "");
      const reasoning = readReasoningMacro(ctx, name);
      if (reasoning !== undefined) return reasoning;
      return readMacroVariable(ctx.variables, name) ?? readMacroVariable(ctx.localVariables, name) ?? "";
    }
    case "chatid":
      return ctx.chatId ?? "";
    case "description":
      return ctx.characterFields?.description ?? "";
    case "personality":
      return ctx.characterFields?.personality ?? "";
    case "backstory":
      return ctx.characterFields?.backstory ?? "";
    case "appearance":
      return ctx.characterFields?.appearance ?? "";
    case "outfit":
      return ctx.characterFields?.outfit ?? "";
    case "publicface":
      return ctx.characterFields?.publicFace ?? "";
    case "scenario":
      return ctx.characterFields?.scenario ?? "";
    case "example":
      return ctx.characterFields?.example ?? "";
    case "charsysinfo":
      return ctx.characterFields?.systemPrompt ?? "";
    case "charposthistory":
      return ctx.characterFields?.postHistoryInstructions ?? "";
    default:
      if (/^var[:.]/i.test(token)) {
        const name = token.replace(/^var[:.]/i, "").trim();
        return readMacroVariable(ctx.variables, name) ?? readMacroVariable(ctx.localVariables, name) ?? "";
      }
      // Resolve any other bare operand through the same flat pass used for
      // {{token}}, so every read macro valid in {{...}} is also testable bare in
      // {{#if}} — conversation macros ({{char_about}} …), {{date}}/{{time}},
      // {{agent::TYPE}}, {{lastGenerationType}}, etc. — instead of drifting out
      // of sync with a hand-maintained switch (#3435). Guards:
      //   • never run a variable-WRITE macro (side effect) as an operand;
      //   • unknown tokens stay literal (the flat pass leaves them as-is), so a
      //     plain word or number still compares as itself — unchanged behavior;
      //   • force concrete resolution (deferCharacterMacros off) so a group chat
      //     compares the real value, not a deferred per-character placeholder.
      if (!/^(setvar|addvar|addnumvar|incvar|decvar)\b/i.test(token)) {
        const braced = `{{${token}}}`;
        const resolved = resolveMacros(braced, ctx, {
          ...macroOperandOptions(options),
          deferCharacterMacros: undefined,
        });
        if (resolved !== braced) return resolved;
      }
      return readMacroVariable(ctx.variables, token) ?? readMacroVariable(ctx.localVariables, token) ?? token;
  }
}

function isCharacterConditionalOperand(raw: string): boolean {
  // A decision about `{{char}}` asks something different for each character, so it
  // takes the per-character path like any other character condition.
  const decisionQuestion = decisionQuestionFromOperand(raw) ?? decisionChoiceQuestionFromOperand(raw);
  if (decisionQuestion !== null) return hasCharacterMacro(decisionQuestion);
  return CHARACTER_CONDITIONAL_OPERAND_NAMES.has(normalizeConditionKey(raw));
}

type ParsedConditionExpression = { left: string; operator: string; right?: string };
const CONDITION_WORD_OPERATOR_RE = /(?:is\s+not|not\s+contains|not\s+includes|contains|includes|is)(?=\s|$)/iuy;

function parseConditionExpression(condition: string): ParsedConditionExpression {
  const symbolicOperators = [">=", "<=", "==", "!=", ">", "<", "="] as const;
  let quote: "single" | "double" | null = null;
  let escaped = false;
  let macroDepth = 0;

  for (let index = 0; index < condition.length; index += 1) {
    const character = condition[index]!;
    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (quoteKind(character) === quote) quote = null;
      continue;
    }
    if (macroDepth > 0) {
      if (character === "{" && condition[index + 1] === "{") {
        macroDepth += 1;
        index += 1;
      } else if (character === "}" && condition[index + 1] === "}") {
        macroDepth -= 1;
        index += 1;
      }
      continue;
    }
    const nextQuote = quoteKind(character);
    if (nextQuote) {
      quote = nextQuote;
      continue;
    }
    if (character === "{" && condition[index + 1] === "{") {
      macroDepth = 1;
      index += 1;
      continue;
    }

    const symbolicOperator = symbolicOperators.find((operator) => condition.startsWith(operator, index));
    if (symbolicOperator) {
      const left = condition.slice(0, index).trim();
      const right = condition.slice(index + symbolicOperator.length).trim();
      if (left && right) return { left, operator: symbolicOperator, right };
    }

    if (index === 0 || /\s/u.test(condition[index - 1]!)) {
      CONDITION_WORD_OPERATOR_RE.lastIndex = index;
      const wordMatch = CONDITION_WORD_OPERATOR_RE.exec(condition);
      if (wordMatch?.[0]) {
        const left = condition.slice(0, index).trim();
        const right = condition.slice(index + wordMatch[0].length).trim();
        if (left && right) {
          return { left, operator: wordMatch[0].toLowerCase().replace(/\s+/g, " "), right };
        }
      }
    }
  }

  return { left: condition.trim(), operator: "truthy" };
}

type ConditionSyntaxNode =
  | { kind: "atom"; value: string }
  | { kind: "and" | "or"; children: ConditionSyntaxNode[] }
  | { kind: "group"; child: ConditionSyntaxNode }
  | { kind: "adjacent"; children: ConditionSyntaxNode[] };

type ConditionSyntaxFrame = {
  atomStart: number;
  andChildren: ConditionSyntaxNode[];
  orChildren: ConditionSyntaxNode[];
  expectsOperand: boolean;
  literalParenthesisDepth: number;
};

function createConditionSyntaxFrame(atomStart: number): ConditionSyntaxFrame {
  return {
    atomStart,
    andChildren: [],
    orChildren: [],
    expectsOperand: true,
    literalParenthesisDepth: 0,
  };
}

function appendConditionSyntaxNode(frame: ConditionSyntaxFrame, node: ConditionSyntaxNode): void {
  if (!frame.expectsOperand) {
    const previous = frame.andChildren.pop()!;
    if (previous.kind === "adjacent") {
      previous.children.push(node);
      frame.andChildren.push(previous);
    } else {
      frame.andChildren.push({ kind: "adjacent", children: [previous, node] });
    }
    frame.expectsOperand = false;
    return;
  }
  frame.andChildren.push(node);
  frame.expectsOperand = false;
}

function conditionSyntaxNodeText(node: ConditionSyntaxNode): string {
  const parts: string[] = [];
  const pending: Array<ConditionSyntaxNode | string> = [node];
  while (pending.length > 0) {
    const part = pending.pop()!;
    if (typeof part === "string") {
      parts.push(part);
    } else if (part.kind === "atom") {
      parts.push(part.value);
    } else if (part.kind === "group") {
      pending.push(")", part.child, "(");
    } else {
      const separator = part.kind === "and" ? " && " : part.kind === "or" ? " || " : "";
      for (let index = part.children.length - 1; index >= 0; index -= 1) {
        pending.push(part.children[index]!);
        if (index > 0 && separator) pending.push(separator);
      }
    }
  }
  return parts.join("");
}

function appendConditionAtom(frame: ConditionSyntaxFrame, condition: string, end: number, forceEmpty: boolean): void {
  const value = condition.slice(frame.atomStart, end).trim();
  frame.atomStart = end;
  if (!value && !(forceEmpty && frame.expectsOperand)) return;
  appendConditionSyntaxNode(frame, { kind: "atom", value });
}

function combineConditionNodes(kind: "and" | "or", children: ConditionSyntaxNode[]): ConditionSyntaxNode {
  return children.length === 1 ? children[0]! : { kind, children };
}

function finishConditionSyntaxFrame(frame: ConditionSyntaxFrame): ConditionSyntaxNode {
  const andNode = combineConditionNodes("and", frame.andChildren);
  if (frame.orChildren.length === 0) return andNode;
  return combineConditionNodes("or", [...frame.orChildren, andNode]);
}

/** Parse the supported boolean grammar in one quote- and macro-aware pass. */
function parseConditionSyntax(condition: string): ConditionSyntaxNode {
  const frames = [createConditionSyntaxFrame(0)];
  let quote: "single" | "double" | null = null;
  let escaped = false;
  let macroDepth = 0;

  for (let index = 0; index < condition.length; index += 1) {
    const character = condition[index]!;
    const frame = frames[frames.length - 1]!;

    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (quoteKind(character) === quote) quote = null;
      continue;
    }
    if (macroDepth > 0) {
      if (character === "{" && condition[index + 1] === "{") {
        macroDepth += 1;
        index += 1;
      } else if (character === "}" && condition[index + 1] === "}") {
        macroDepth -= 1;
        index += 1;
      }
      continue;
    }

    const nextQuote = quoteKind(character);
    if (nextQuote) {
      quote = nextQuote;
      continue;
    }
    if (character === "{" && condition[index + 1] === "{") {
      macroDepth = 1;
      index += 1;
      continue;
    }

    if (character === "(") {
      const prefix = condition.slice(frame.atomStart, index);
      if (frame.literalParenthesisDepth === 0 && frame.expectsOperand && prefix.trim().length === 0) {
        frames.push(createConditionSyntaxFrame(index + 1));
      } else {
        frame.literalParenthesisDepth += 1;
      }
      continue;
    }

    if (character === ")") {
      if (frame.literalParenthesisDepth > 0) {
        frame.literalParenthesisDepth -= 1;
        continue;
      }
      if (frames.length === 1) {
        if (frame.andChildren.length > 0) {
          appendConditionSyntaxNode(frame, { kind: "atom", value: ")" });
          frame.atomStart = index + 1;
        }
        continue;
      }

      appendConditionAtom(frame, condition, index, true);
      const groupedNode = finishConditionSyntaxFrame(frame);
      frames.pop();
      const parent = frames[frames.length - 1]!;
      appendConditionSyntaxNode(parent, { kind: "group", child: groupedNode });
      parent.atomStart = index + 1;
      continue;
    }

    const operator = frame.literalParenthesisDepth === 0 ? condition.slice(index, index + 2) : "";
    if (operator !== "&&" && operator !== "||") continue;

    appendConditionAtom(frame, condition, index, true);
    if (operator === "||") {
      frame.orChildren.push(combineConditionNodes("and", frame.andChildren));
      frame.andChildren = [];
    }
    frame.expectsOperand = true;
    frame.atomStart = index + 2;
    index += 1;
  }

  // An unmatched opening parenthesis makes every operator after it nested in
  // the legacy grammar. Treat that suffix as one atom without rescanning it.
  const root = frames[0]!;
  appendConditionAtom(root, condition, condition.length, true);
  return finishConditionSyntaxFrame(root);
}

function parseConditionComparisons(condition: string): ParsedConditionExpression[] {
  const comparisons: ParsedConditionExpression[] = [];
  const pending = [parseConditionSyntax(condition)];
  while (pending.length > 0) {
    const node = pending.pop()!;
    if (node.kind === "atom") {
      comparisons.push(parseConditionExpression(node.value));
    } else if (node.kind === "group") {
      pending.push(node.child);
    } else if (node.kind === "adjacent") {
      comparisons.push(parseConditionExpression(conditionSyntaxNodeText(node)));
    } else {
      for (let index = node.children.length - 1; index >= 0; index -= 1) pending.push(node.children[index]!);
    }
  }
  return comparisons;
}

// Bracket expansion historically recognized character operands even in
// malformed adjacent groups such as `(char)()`. Keep that compatibility local
// while comparison/deferred-operand consumers match the atom actually evaluated.
function conditionHasLegacyAdjacentCharacterReference(condition: string): boolean {
  const pending: Array<{ node: ConditionSyntaxNode; insideAdjacent: boolean }> = [
    { node: parseConditionSyntax(condition), insideAdjacent: false },
  ];
  while (pending.length > 0) {
    const { node, insideAdjacent } = pending.pop()!;
    if (node.kind === "atom") {
      if (!insideAdjacent) continue;
      const parsed = parseConditionExpression(node.value);
      if (
        isCharacterConditionalOperand(parsed.left) ||
        (parsed.right ? isCharacterConditionalOperand(parsed.right) : false)
      ) {
        return true;
      }
    } else if (node.kind === "group") {
      pending.push({ node: node.child, insideAdjacent });
    } else {
      const childInsideAdjacent = insideAdjacent || node.kind === "adjacent";
      for (const child of node.children) pending.push({ node: child, insideAdjacent: childInsideAdjacent });
    }
  }
  return false;
}

function conditionDependsOnCharacter(condition: string): boolean {
  return parseConditionComparisons(condition).some(
    (parsed) =>
      isCharacterConditionalOperand(parsed.left) ||
      (parsed.right ? isCharacterConditionalOperand(parsed.right) : false),
  );
}

function parseConditionNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function compareConditionValues(left: string, operator: string, right: string): boolean {
  const leftNormalized = left.trim().toLowerCase();
  const rightNormalized = right.trim().toLowerCase();
  const leftNumber = parseConditionNumber(left);
  const rightNumber = parseConditionNumber(right);
  const bothNumeric = leftNumber !== null && rightNumber !== null;
  switch (operator) {
    case "=":
    case "==":
    case "is":
      if (bothNumeric) return leftNumber === rightNumber;
      return leftNormalized === rightNormalized;
    case "!=":
    case "is not":
      if (bothNumeric) return leftNumber !== rightNumber;
      return leftNormalized !== rightNormalized;
    case ">":
      return bothNumeric ? leftNumber > rightNumber : false;
    case "<":
      return bothNumeric ? leftNumber < rightNumber : false;
    case ">=":
      return bothNumeric ? leftNumber >= rightNumber : false;
    case "<=":
      return bothNumeric ? leftNumber <= rightNumber : false;
    case "contains":
    case "includes":
      return leftNormalized.includes(rightNormalized);
    case "not contains":
    case "not includes":
      return !leftNormalized.includes(rightNormalized);
    default:
      return false;
  }
}

function resolveConditionMacros(condition: string, ctx: MacroContext, options: ResolveMacroOptions): string {
  if (!condition.includes("{{")) return condition;
  return resolveMacros(condition, ctx, macroOperandOptions(options));
}

function evaluateParsedCondition(
  written: ParsedConditionExpression,
  ctx: MacroContext,
  options: ResolveMacroOptions,
): boolean {
  const parsed = withoutChoiceCriteria(written);
  const operand = (raw: string) => {
    const value = resolveConditionalOperand(raw, ctx, options);
    return options.interpolatedValues?.decode(value) ?? value;
  };
  const left = operand(parsed.left);
  if (parsed.operator === "truthy") return left.trim().length > 0 && !/^(false|0|no|off|null|undefined)$/i.test(left);
  const right = operand(parsed.right ?? "");
  // No answer means no, whatever the comparison: without this, `decision_choice:"mood"
  // != "calm"` would compare "" with "calm" and read as true on every turn for a user
  // with no Decision model. Checked after both sides resolve, so both are recorded.
  if (
    isUnansweredDecisionOperand(parsed.left, ctx, options) ||
    isUnansweredDecisionOperand(parsed.right ?? "", ctx, options)
  )
    return false;
  return compareConditionValues(left, parsed.operator, right);
}

/** A `decision:` or `decision_choice:` operand that has no answer this turn. */
function isUnansweredDecisionOperand(raw: string, ctx: MacroContext, options: ResolveMacroOptions): boolean {
  const question = decisionQuestionFromOperand(raw);
  if (question !== null)
    return ctx.decisions?.answers?.get(resolveDecisionQuestionText(question, ctx, options)) === undefined;
  const choiceQuestion = decisionChoiceQuestionFromOperand(raw);
  if (choiceQuestion !== null)
    return ctx.decisions?.choices?.get(resolveDecisionQuestionText(choiceQuestion, ctx, options)) === undefined;
  return false;
}

type EqualityShorthand = Pick<ParsedConditionExpression, "left" | "operator">;

type ConditionEvaluationFrame =
  | { kind: "group" }
  | { kind: "and"; children: ConditionSyntaxNode[]; index: number }
  | {
      kind: "or";
      children: ConditionSyntaxNode[];
      index: number;
      equalityShorthand: EqualityShorthand | null;
    };

function parseResolvedConditionAtom(
  atom: string,
  ctx: MacroContext,
  options: ResolveMacroOptions,
): ParsedConditionExpression {
  return parseConditionExpression(resolveConditionMacros(atom, ctx, options));
}

function conditionSyntaxAtomValue(node: ConditionSyntaxNode): string | null {
  if (node.kind === "atom") return node.value;
  return node.kind === "adjacent" ? conditionSyntaxNodeText(node) : null;
}

function evaluateOrConditionAtom(
  atom: string,
  equalityShorthand: EqualityShorthand | null,
  ctx: MacroContext,
  options: ResolveMacroOptions,
): { matches: boolean; equalityShorthand: EqualityShorthand | null } {
  const parsed = parseResolvedConditionAtom(atom, ctx, options);
  let effective = parsed;
  let nextShorthand = equalityShorthand;
  if (["=", "==", "is"].includes(parsed.operator) && parsed.right !== undefined) {
    nextShorthand = { left: parsed.left, operator: parsed.operator };
  } else if (equalityShorthand && parsed.operator === "truthy" && stripOuterQuotes(parsed.left) !== null) {
    effective = { ...equalityShorthand, right: parsed.left };
  }
  return { matches: evaluateParsedCondition(effective, ctx, options), equalityShorthand: nextShorthand };
}

function evaluateConditionExpression(condition: string, ctx: MacroContext, options: ResolveMacroOptions): boolean {
  const frames: ConditionEvaluationFrame[] = [];
  let current: ConditionSyntaxNode | null = parseConditionSyntax(condition);
  let result = false;

  while (true) {
    if (current) {
      if (current.kind === "atom" || current.kind === "adjacent") {
        result = evaluateParsedCondition(
          parseResolvedConditionAtom(conditionSyntaxAtomValue(current)!, ctx, options),
          ctx,
          options,
        );
        current = null;
      } else if (current.kind === "group") {
        frames.push({ kind: "group" });
        current = current.child;
        continue;
      } else if (current.kind === "and") {
        frames.push({ kind: "and", children: current.children, index: 0 });
        current = current.children[0]!;
        continue;
      } else {
        const frame: ConditionEvaluationFrame = {
          kind: "or",
          children: current.children,
          index: 0,
          equalityShorthand: null,
        };
        frames.push(frame);
        const child: ConditionSyntaxNode = current.children[0]!;
        if (child.kind === "atom" || child.kind === "adjacent") {
          const evaluated = evaluateOrConditionAtom(
            conditionSyntaxAtomValue(child)!,
            frame.equalityShorthand,
            ctx,
            options,
          );
          frame.equalityShorthand = evaluated.equalityShorthand;
          result = evaluated.matches;
          current = null;
        } else {
          current = child;
        }
        continue;
      }
    }

    const frame = frames[frames.length - 1];
    if (!frame) return result;
    if (frame.kind === "group") {
      frames.pop();
      continue;
    }
    if (frame.kind === "and") {
      if (!result) {
        frames.pop();
        continue;
      }
      frame.index += 1;
      if (frame.index >= frame.children.length) {
        frames.pop();
        result = true;
      } else {
        current = frame.children[frame.index]!;
      }
      continue;
    }

    if (result) {
      frames.pop();
      continue;
    }
    frame.index += 1;
    if (frame.index >= frame.children.length) {
      frames.pop();
      result = false;
      continue;
    }
    const child = frame.children[frame.index]!;
    if (child.kind === "atom" || child.kind === "adjacent") {
      const evaluated = evaluateOrConditionAtom(
        conditionSyntaxAtomValue(child)!,
        frame.equalityShorthand,
        ctx,
        options,
      );
      frame.equalityShorthand = evaluated.equalityShorthand;
      result = evaluated.matches;
    } else {
      current = child;
    }
  }
}

function evaluateCondition(condition: string, ctx: MacroContext, options: ResolveMacroOptions = {}): boolean {
  return evaluateConditionExpression(condition, ctx, options);
}

type MacroTag = {
  start: number;
  end: number;
  body: string;
};

type ConditionalStartTag = MacroTag & {
  condition: string;
};

type ConditionalBranch = {
  condition: string | null;
  contentStart: number;
  contentEnd: number;
};

function readNextMacroTag(input: string, fromIndex: number): MacroTag | null {
  let searchIndex = fromIndex;
  while (searchIndex < input.length) {
    const start = input.indexOf("{{", searchIndex);
    if (start === -1) return null;
    const end = findBalancedMacroEnd(input, start);
    if (end === -1) return null;
    return { start, end, body: input.slice(start + 2, end - 2).trim() };
  }
  return null;
}

function parseIfCondition(body: string): string | null {
  const match = body.match(/^#if(?:\s+([\s\S]*))?$/i);
  return match ? (match[1] ?? "").trim() : null;
}

function parseElseIfCondition(body: string): string | null {
  const match = body.match(/^else\s+if(?:\s+([\s\S]*))?$/i);
  return match ? (match[1] ?? "").trim() : null;
}

/** Detect authored field references without treating comments or literal prose as macros. */
export function templateReferencesAnyMacro(template: string, names: readonly string[]): boolean {
  const aliases = new Set(names.map((name) => name.toLowerCase()));
  for (const [, body] of stripMacroComments(template).matchAll(/\{\{([^{}]*?)\}\}/g)) {
    if (aliases.has(body!.toLowerCase())) return true;
    const condition = parseIfCondition(body!.trim()) ?? parseElseIfCondition(body!.trim());
    if (condition === null) continue;
    if (
      parseConditionComparisons(condition).some(({ left, right }) =>
        [left, right].some(
          (operand) =>
            operand !== undefined && stripOuterQuotes(operand) === null && aliases.has(normalizeConditionKey(operand)),
        ),
      )
    )
      return true;
  }
  return false;
}

function findConditionalStart(input: string, fromIndex: number): ConditionalStartTag | null {
  let searchIndex = fromIndex;
  while (searchIndex < input.length) {
    const tag = readNextMacroTag(input, searchIndex);
    if (!tag) return null;
    const condition = parseIfCondition(tag.body);
    if (condition !== null) return { ...tag, condition };
    searchIndex = tag.end;
  }
  return null;
}

function findConditionalBranches(
  input: string,
  contentStart: number,
  initialCondition: string,
): { branches: ConditionalBranch[]; endStart: number; endEnd: number } | null {
  let depth = 1;
  let currentBranch: Omit<ConditionalBranch, "contentEnd"> = {
    condition: initialCondition,
    contentStart,
  };
  const branches: ConditionalBranch[] = [];
  let searchIndex = contentStart;

  while (searchIndex < input.length) {
    const tag = readNextMacroTag(input, searchIndex);
    if (!tag) return null;
    const body = tag.body;
    const normalized = body.toLowerCase();

    if (parseIfCondition(body) !== null) {
      depth += 1;
      searchIndex = tag.end;
      continue;
    }

    if (normalized === "/if") {
      depth -= 1;
      if (depth === 0) {
        branches.push({ ...currentBranch, contentEnd: tag.start });
        return { branches, endStart: tag.start, endEnd: tag.end };
      }
      searchIndex = tag.end;
      continue;
    }

    if (depth === 1) {
      const elseIfCondition = parseElseIfCondition(body);
      if (normalized === "else" || elseIfCondition !== null) {
        branches.push({ ...currentBranch, contentEnd: tag.start });
        currentBranch = {
          condition: normalized === "else" ? null : (elseIfCondition ?? ""),
          contentStart: tag.end,
        };
        searchIndex = tag.end;
        continue;
      }
    }

    searchIndex = tag.end;
  }

  return null;
}

function branchDependsOnCharacter(branches: ConditionalBranchPayload[]): boolean {
  return branches.some((branch) => branch.condition !== null && conditionDependsOnCharacter(branch.condition));
}

function conditionDependsOnDeferredOperand(condition: string, predicate: (operand: string) => boolean): boolean {
  return parseConditionComparisons(condition).some(
    (parsed) => predicate(parsed.left) || (parsed.right ? predicate(parsed.right) : false),
  );
}

/**
 * Whether a `{{#if}}` operand names a preset variable whose value is still
 * pending, so the block must be deferred rather than decided from the chat's
 * value. Accepts the `var:`/`var.` spellings as well as the bare name.
 */
function isDeferredPresetOperand(operand: string, ctx: MacroContext): boolean {
  const claimed = ctx.deferredPresetVariableNames;
  if (!claimed?.size) return false;
  const unwrap = (value: string) =>
    value
      .trim()
      .replace(/^var[:.]/i, "")
      .trim();
  if (claimed.has(unwrap(operand))) return true;
  // An operand may also name the variable inside braces — `{{char1}} == "Anna"`
  // on either side of the comparison — which is not the whole operand string.
  for (const match of operand.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)) {
    if (claimed.has(unwrap(match[1]!))) return true;
  }
  return false;
}

function branchDependsOnDeferredOperand(
  branches: ConditionalBranchPayload[],
  predicate: (operand: string) => boolean,
): boolean {
  return branches.some(
    (branch) => branch.condition !== null && conditionDependsOnDeferredOperand(branch.condition, predicate),
  );
}

/**
 * Bake the standalone-block whitespace trim into a deferred block's branch
 * contents so the later-filled value collapses onto the surrounding lines the
 * same way an evaluated block would. Each branch's content starts right after
 * its governing tag ({{#if}}/{{else}}/{{else if}}), so under a standalone
 * opening the leading newline of WHICHEVER branch is later selected must be
 * dropped — matching the evaluate-now path, which strips the selected branch's
 * leading newline regardless of which one it is (#3449). The trailing {{/if}}
 * indent trim applies only to the last branch (only its line's standalone-ness
 * was measured).
 */
function trimDeferredStandaloneBranches(
  branches: ConditionalBranchPayload[],
  openStandalone: boolean,
  closeStandalone: boolean,
): ConditionalBranchPayload[] {
  if (!openStandalone && !closeStandalone) return branches;
  return branches.map((branch, index) => {
    let content = branch.content;
    if (openStandalone) content = content.replace(/^[ \t]*\n/, "");
    if (closeStandalone && index === branches.length - 1) content = content.replace(/\n[ \t]*$/, "\n");
    return { condition: branch.condition, content };
  });
}

export function selectConditionalPayloadBranch(
  payload: DeferredConditionalPayload,
  ctx: MacroContext,
  options: ResolveMacroOptions,
): string {
  const chainBranches = (payload as ConditionalChainPayload).branches;
  const branches: ConditionalBranchPayload[] = Array.isArray(chainBranches)
    ? chainBranches
    : [
        {
          condition: (payload as ConditionalBlockPayload).condition,
          content: (payload as ConditionalBlockPayload).truthy,
        },
        { condition: null, content: (payload as ConditionalBlockPayload).falsy },
      ];

  if (ctx.decisions?.planned) return planConditionalBranches(branches, ctx.decisions.planned, ctx, options);
  for (const branch of branches) {
    if (branch.condition === null || evaluateCondition(branch.condition, ctx, options)) {
      return branch.content;
    }
  }
  return "";
}

// Planning which decision statements a turn can reach
//
// A normal pass reads a decision with no answer as false, and stops an `&&` at the
// first false, so it cannot tell which statements matter before they are answered.
// A planning pass reads every decision as unknown instead, keeps every branch that
// could be taken, and records a statement only where its answer could change the
// result. Values fixed for the turn (the character, the persona, the model, a card
// field, a literal) still decide conditions, so a block they rule out is not asked
// about. Anything that can change while the prompt is built, such as a variable
// written by an earlier section, reads as unknown, so nothing that matters is missed.

type PlanTruth = boolean | "unknown";
type PlanResult = { value: PlanTruth; statements: string[] };

/**
 * Operands a planning pass can read now: fixed for the turn, whatever the prompt does.
 * Conversation fields (`char_about` and the rest) are filled in after planning, so
 * they are not here and read as unknown.
 */
const PLAN_LATE_OPERAND_NAMES = new Set(["char_about", "convo_display", "convo_behavior"]);
const PLAN_FIXED_OPERAND_NAMES = new Set([
  ...[...CHARACTER_CONDITIONAL_OPERAND_NAMES].filter((name) => !PLAN_LATE_OPERAND_NAMES.has(name)),
  "user",
  "username",
  "userphonetic",
  "usernamephonetic",
  "persona",
  "personadescription",
  "personapersonality",
  "personabackstory",
  "personaappearance",
  "personaoutfit",
  "personapublicface",
  "personascenario",
  "characters",
  "group",
  "input",
  "model",
  "reasoning",
  "chatid",
  "description",
  "personality",
  "backstory",
  "appearance",
  "outfit",
  "publicface",
  "scenario",
  "example",
  "charsysinfo",
  "charposthistory",
]);

/** Operands that differ between the characters of a group chat. */
const PLAN_PER_CHARACTER_OPERAND_NAMES = new Set([
  ...CHARACTER_CONDITIONAL_OPERAND_NAMES,
  "description",
  "personality",
  "backstory",
  "appearance",
  "outfit",
  "publicface",
  "scenario",
  "example",
  "charsysinfo",
  "charposthistory",
]);

/** An operand's value in a planning pass, or null when it is unknown. Decisions are recorded. */
function planConditionOperand(
  raw: string,
  statements: string[],
  ctx: MacroContext,
  options: ResolveMacroOptions,
): string | null {
  const quoted = stripOuterQuotes(raw);
  if (quoted !== null) return quoted;
  const noulQuestion = decisionQuestionFromOperand(raw);
  const question = noulQuestion ?? decisionChoiceQuestionFromOperand(raw);
  if (question !== null) {
    // Both forms: as written, so every character's variant of a `{{char}}` statement
    // is kept, and as resolved, for a pass that resolved the macro before this point.
    const written = normalizeDecisionQuestion(question);
    if (written) statements.push(written);
    const resolved = resolveDecisionQuestionText(question, ctx, options);
    if (resolved && resolved !== written) statements.push(resolved);
    // An answer this turn already has settles the operand; anything else is unknown.
    if (noulQuestion !== null) {
      const answer = ctx.decisions?.answers?.get(resolved);
      return answer === undefined ? null : answer ? "true" : "";
    }
    return ctx.decisions?.choices?.get(resolved) ?? null;
  }
  // A settled-only pass follows the branch the real pass takes once decisions are
  // answered, so every operand that is not a decision reads its current value.
  if (ctx.decisions?.plannedSettledOnly) return resolveConditionalOperand(raw, ctx, options);
  const token = raw.trim();
  if (/^-?\d+(?:\.\d+)?$/u.test(token)) return token;
  const key = normalizeConditionKey(token);
  if (!PLAN_FIXED_OPERAND_NAMES.has(key)) return null;
  const group = (ctx.characterProfiles?.length ?? ctx.characters.length) > 1;
  if (group && PLAN_PER_CHARACTER_OPERAND_NAMES.has(key)) return null;
  return resolveConditionalOperand(raw, ctx, options);
}

function planConditionAtom(
  atom: string,
  equalityShorthand: EqualityShorthand | null,
  ctx: MacroContext,
  options: ResolveMacroOptions,
): PlanResult & { equalityShorthand: EqualityShorthand | null } {
  // A settled-only pass reads macros in the atom (`{{getvar::mode}}`) as the real pass does.
  const parsed = ctx.decisions?.plannedSettledOnly
    ? parseResolvedConditionAtom(atom, ctx, options)
    : parseConditionExpression(atom);
  let effective = parsed;
  let nextShorthand = equalityShorthand;
  if (["=", "==", "is"].includes(parsed.operator) && parsed.right !== undefined) {
    nextShorthand = { left: parsed.left, operator: parsed.operator };
  } else if (equalityShorthand && parsed.operator === "truthy" && stripOuterQuotes(parsed.left) !== null) {
    effective = { ...equalityShorthand, right: parsed.left };
  }
  effective = withoutChoiceCriteria(effective);
  const statements: string[] = [];
  const left = planConditionOperand(effective.left, statements, ctx, options);
  const right =
    effective.operator === "truthy" ? "" : planConditionOperand(effective.right ?? "", statements, ctx, options);
  let value: PlanTruth;
  if (left === null || right === null) value = "unknown";
  else if (effective.operator === "truthy")
    value = left.trim().length > 0 && !/^(false|0|no|off|null|undefined)$/i.test(left);
  else value = compareConditionValues(left, effective.operator, right);
  return { value, statements, equalityShorthand: nextShorthand };
}

/**
 * A condition's value with decisions unknown, and the statements whose answers could
 * change it. A statement behind a part that already settles the result is dropped:
 * `char == "Dottore" && decision:"..."` asks nothing while the character is Mira.
 */
function planCondition(node: ConditionSyntaxNode, ctx: MacroContext, options: ResolveMacroOptions): PlanResult {
  if (node.kind === "atom" || node.kind === "adjacent")
    return planConditionAtom(conditionSyntaxAtomValue(node)!, null, ctx, options);
  if (node.kind === "group") return planCondition(node.child, ctx, options);
  const settles = node.kind === "and" ? false : true;
  const statements: string[] = [];
  let unknown = false;
  let equalityShorthand: EqualityShorthand | null = null;
  for (const child of node.children) {
    let result: PlanResult;
    if (node.kind === "or" && (child.kind === "atom" || child.kind === "adjacent")) {
      const atom = planConditionAtom(conditionSyntaxAtomValue(child)!, equalityShorthand, ctx, options);
      equalityShorthand = atom.equalityShorthand;
      result = atom;
    } else {
      result = planCondition(child, ctx, options);
    }
    if (result.value === settles) return { value: settles, statements: [] };
    if (result.value === "unknown") unknown = true;
    statements.push(...result.statements);
  }
  return { value: unknown ? "unknown" : !settles, statements };
}

/** Every branch a planning pass could take, joined, recording the statements that decide between them. */
function planConditionalBranches(
  branches: ConditionalBranchPayload[],
  planned: Set<string>,
  ctx: MacroContext,
  options: ResolveMacroOptions,
): string {
  const reached: string[] = [];
  for (const branch of branches) {
    if (branch.condition === null) {
      reached.push(branch.content);
      break;
    }
    const result = planCondition(parseConditionSyntax(branch.condition), ctx, options);
    for (const statement of result.statements) planned.add(statement);
    if (result.value === false) continue;
    // Settled only: an undecided branch, and every branch after it, is left out.
    if (result.value === "unknown" && ctx.decisions?.plannedSettledOnly) break;
    reached.push(branch.content);
    if (result.value === true) break;
  }
  return reached.join("\n");
}

/**
 * The decision statements `template` can reach this turn, with every other value in
 * `ctx` as it is. Answers the turn already has count; any other decision is unknown.
 * Nothing is written back: variables are copied, and nothing is asked.
 *
 * `text` is the template with every branch that could be taken, or with `settledOnly`,
 * only the branches already settled, for a lorebook scan that must not follow a branch
 * before its decision is answered.
 */
export function planDecisionStatements(
  template: string,
  ctx: MacroContext,
  options: { settledOnly?: boolean } = {},
): { text: string; statements: Set<string> } {
  const planned = new Set<string>();
  const text = resolveMacros(
    template,
    {
      ...ctx,
      variables: { ...ctx.variables },
      ...(ctx.localVariables ? { localVariables: { ...ctx.localVariables } } : {}),
      decisions: {
        answers: ctx.decisions?.answers ?? new Map(),
        choices: ctx.decisions?.choices ?? new Map(),
        unanswered: new Set(),
        planned,
        ...(options.settledOnly ? { plannedSettledOnly: true } : {}),
      },
    },
    { trimResult: false },
  );
  return { text, statements: planned };
}

function resolveVariableOperationMacros(input: string, ctx: MacroContext, options: ResolveMacroOptions): string {
  return replaceBalancedMacros(input, (body, original) => {
    const readMatch = body.match(/^(getvar|incvar|decvar)::([\w.-]+)$/i);
    const writeMatch = body.match(/^(setvar|addvar|addnumvar)::([\w.-]+)::([\s\S]*)$/i);
    const op = String(readMatch?.[1] ?? writeMatch?.[1] ?? "").toLowerCase();
    const name = readMatch?.[2] ?? writeMatch?.[2];
    if (!op || !name) return undefined;
    if (!consumeMacroExpansion(options)) return original;
    // Older internal callers provide only `variables`; retain that in-memory
    // fallback while production prompt contexts supply a distinct chat-local map.
    const localVariables = (ctx.localVariables ??= ctx.variables);
    const readLocalVariable = () =>
      Object.prototype.hasOwnProperty.call(localVariables, name) ? localVariables[name] : undefined;
    const writeLocalVariable = (value: string) => {
      Object.defineProperty(localVariables, name, {
        value,
        enumerable: true,
        configurable: true,
        writable: true,
      });
      return value;
    };

    const writeOperand = () => {
      // A write can mix character fields, settings and chat values. Store their original text.
      const text = resolveMacros(writeMatch?.[3] ?? "", ctx, macroOperandOptions(options));
      return options.interpolatedValues?.decode(text) ?? text;
    };

    switch (op) {
      case "getvar": {
        const value = readLocalVariable() ?? "";
        return options.interpolatedValues?.encode(value) ?? value;
      }
      case "setvar":
        writeLocalVariable(writeOperand());
        return "";
      case "addvar": {
        const current = readLocalVariable() ?? "";
        const added = writeOperand();
        const currentNumber = Number(current);
        const addedNumber = Number(added);
        writeLocalVariable(
          current.trim() && added.trim() && Number.isFinite(currentNumber) && Number.isFinite(addedNumber)
            ? String(currentNumber + addedNumber)
            : current + added,
        );
        return "";
      }
      case "addnumvar": {
        const currentValue = Number(readLocalVariable() ?? "0");
        const addedValue = Number(writeOperand());
        const currentNumber = Number.isFinite(currentValue) ? currentValue : 0;
        const addedNumber = Number.isFinite(addedValue) ? addedValue : 0;
        const sum = currentNumber + addedNumber;
        writeLocalVariable(String(Number.isFinite(sum) ? sum : currentNumber));
        return "";
      }
      case "incvar": {
        const current = Number(readLocalVariable() ?? "0");
        const next = (Number.isFinite(current) ? current : 0) + 1;
        return writeLocalVariable(String(next));
      }
      case "decvar": {
        const current = Number(readLocalVariable() ?? "0");
        const next = (Number.isFinite(current) ? current : 0) - 1;
        return writeLocalVariable(String(next));
      }
      default:
        return "";
    }
  });
}

function resolveConditionalBlocks(input: string, ctx: MacroContext, options: ResolveMacroOptions): string {
  let result = "";
  let index = 0;

  while (index < input.length) {
    const startMatch = findConditionalStart(input, index);
    if (!startMatch) {
      result += resolveVariableOperationMacros(input.slice(index), ctx, options);
      break;
    }

    const blockStart = startMatch.start;
    const condition = startMatch.condition;
    const contentStart = startMatch.end;
    const blockEnd = findConditionalBranches(input, contentStart, condition);
    if (!blockEnd) {
      result += resolveVariableOperationMacros(input.slice(index), ctx, options);
      break;
    }

    const branches = blockEnd.branches.map((branch) => ({
      condition: branch.condition,
      content: input.slice(branch.contentStart, branch.contentEnd),
    }));

    const preTag = input.slice(index, blockStart);
    // Resolve the pre-tag text first so its side effects (e.g. {{setvar}}) are
    // applied before the condition is evaluated — preserves original ordering.
    const resolvedPreTag = resolveVariableOperationMacros(preTag, ctx, options);

    // Standalone-block whitespace control (Jinja trim_blocks / lstrip_blocks):
    // when the {{#if}} and/or {{/if}} tag occupies its own line, collapse that
    // tag line so a block — whether removed, rendered, or deferred — never
    // leaves a stray blank line (#3435). Judged from the raw layout; each side
    // is decided independently, so inline tags stay exactly as authored.
    const openLineStart = /(^|\n)[ \t]*$/.test(preTag);
    const openLineEnd = /^[ \t]*\n/.test(input.slice(contentStart));
    const openStandalone = openLineStart && openLineEnd;
    const closeLineIndentStart = input.lastIndexOf("\n", blockEnd.endStart - 1) + 1;
    const closeLineStart = /^[ \t]*$/.test(input.slice(closeLineIndentStart, blockEnd.endStart));
    const closeTrailing = input.slice(blockEnd.endEnd).match(/^[ \t]*\n/);
    const closeStandalone = closeLineStart && closeTrailing !== null;

    const deferCharacter = Boolean(options.deferCharacterMacros) && branchDependsOnCharacter(branches);
    // A pending preset variable defers a block for the same reason a relocation
    // operand does: its value is not knowable yet, and deciding the branch from
    // the chat's value would contradict the bare {{name}} in the same message.
    const deferOperand =
      options.deferConditionalOperand !== undefined || ctx.deferredPresetVariableNames?.size
        ? (operand: string) =>
            options.deferConditionalOperand?.(operand) === true || isDeferredPresetOperand(operand, ctx)
        : undefined;
    const deferRelocation =
      !deferCharacter && deferOperand !== undefined && branchDependsOnDeferredOperand(branches, deferOperand);

    if (deferCharacter) {
      // Per-character deferral keeps its original (untrimmed) behavior.
      result += resolvedPreTag;
      result += encodeDeferredConditional({ branches });
      index = blockEnd.endEnd;
    } else if (deferRelocation) {
      // The operand's value isn't known during macro resolution; encode the
      // block — with the standalone trim baked into the stored branches — for
      // the caller to evaluate later against the real value.
      result += openStandalone ? resolvedPreTag.replace(/[ \t]*$/, "") : resolvedPreTag;
      result += encodeDeferredConditional(
        { branches: trimDeferredStandaloneBranches(branches, openStandalone, closeStandalone) },
        DEFERRED_RELOCATION_CONDITIONAL_TOKEN_PREFIX,
      );
      index = closeStandalone && closeTrailing ? blockEnd.endEnd + closeTrailing[0].length : blockEnd.endEnd;
    } else {
      const selected = selectConditionalPayloadBranch({ branches }, ctx, options);
      const resolvedBlock = resolveConditionalBlocks(selected, ctx, options);
      let emittedPre = resolvedPreTag;
      let emittedBlock = resolvedBlock;
      let nextIndex = blockEnd.endEnd;
      if (openStandalone) {
        emittedPre = emittedPre.replace(/[ \t]*$/, ""); // lstrip {{#if}} indent
        emittedBlock = emittedBlock.replace(/^[ \t]*\n/, ""); // trim newline after {{#if}}
      }
      if (closeStandalone) {
        emittedBlock = emittedBlock.replace(/[ \t]*$/, ""); // lstrip {{/if}} indent
        nextIndex = blockEnd.endEnd + closeTrailing![0].length; // trim newline after {{/if}}
      }
      result += emittedPre + emittedBlock;
      index = nextIndex;
    }
  }

  return result;
}

const AGENT_CONDITIONAL_ENTITY_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/&quot;|&#34;|&#x22;/gi, '"'],
  [/&apos;|&#39;|&#x27;/gi, "'"],
  [/&lt;|&#60;|&#x3c;/gi, "<"],
  [/&gt;|&#62;|&#x3e;/gi, ">"],
  [/&amp;|&#38;|&#x26;/gi, "&"],
];

/** Decode one layer of XML protocol escaping, not authored prompt/content leaves. */
export function decodeAgentXmlEntities(input: string): string {
  return AGENT_CONDITIONAL_ENTITY_REPLACEMENTS.reduce(
    (value, [pattern, replacement]) => value.replace(pattern, replacement),
    input,
  );
}

function decodeAgentConditionalEntities(input: string): string {
  return replaceBalancedMacros(input, (body) => {
    if (parseIfCondition(body) === null && parseElseIfCondition(body) === null) return undefined;
    return `{{${decodeAgentXmlEntities(body)}}}`;
  });
}

/**
 * Remove conditional control syntax from agent-bound text while keeping every
 * authored branch. Agent calls need the prose as context, not the main prompt's
 * character-specific control flow.
 */
export function flattenAgentConditionalMacros(input: string): string {
  return flattenAgentConditionalMacrosInner(input, false);
}

function flattenAgentConditionalMacrosInner(input: string, decodeTextEntities: boolean): string {
  const normalized = decodeAgentConditionalEntities(decodeTextEntities ? decodeAgentXmlEntities(input) : input);
  let result = "";
  let index = 0;

  while (index < normalized.length) {
    const start = findConditionalStart(normalized, index);
    if (!start) return result + normalized.slice(index);
    const block = findConditionalBranches(normalized, start.end, start.condition);
    if (!block) return result + normalized.slice(index);

    result += normalized.slice(index, start.start);
    result += block.branches
      .map((branch) =>
        flattenAgentConditionalMacrosInner(normalized.slice(branch.contentStart, branch.contentEnd), true),
      )
      .join("");
    index = block.endEnd;
  }

  return result;
}

/** A condition, or `null` for an {{else}}, that compares only the character name and literals. */
function characterOnlyCondition(condition: string | null): boolean {
  return (
    condition === null ||
    (!condition.includes("{{") &&
      parseConditionComparisons(condition).every(({ left, right }) =>
        [left, right].every(
          (operand) =>
            operand === undefined ||
            ["char", "charname", "character", "speaker"].includes(normalizeConditionKey(operand)) ||
            stripOuterQuotes(operand) !== null,
        ),
      ))
  );
}

/** The one character a condition such as `char == "Maukie"` names, or `null`. */
function namedCharacter(condition: string | null): string | null {
  const comparisons = condition === null ? [] : parseConditionComparisons(condition);
  if (comparisons.length !== 1) return null;
  const { left, operator, right } = comparisons[0]!;
  if (!["=", "==", "is"].includes(operator) || right === undefined) return null;
  const isCharacter = (operand: string) =>
    ["char", "charname", "character", "speaker"].includes(normalizeConditionKey(operand));
  const name = isCharacter(left) ? stripOuterQuotes(right) : isCharacter(right) ? stripOuterQuotes(left) : null;
  return name && !name.includes("{{") ? name : null;
}

/**
 * Keep the text of every branch of each character-only condition, once and without its tags, for a reader
 * who knows every character's part. With `nameReaders`, `{{char}}` in a branch for one character becomes that
 * character's name, and a condition whose branch still names its reader another way stays as it is, like a
 * condition on anything else, with its parts flattened inside. Branches no reader got together are joined
 * with a space.
 */
export function flattenCharacterConditions(input: string, nameReaders = true, depth = 0): string {
  if (depth >= MAX_MACRO_RESOLUTION_DEPTH) return input;
  let result = "";
  let cursor = 0;
  let joined = false;
  while (cursor < input.length) {
    const start = findConditionalStart(input, cursor);
    const block = start && findConditionalBranches(input, start.end, start.condition);
    if (!start || !block) return result + input.slice(cursor);
    if (start.start > cursor) joined = false;
    result += input.slice(cursor, start.start);
    const contents = block.branches.map(({ condition, contentStart, contentEnd }) => {
      const name = nameReaders ? namedCharacter(condition) : null;
      const content = input.slice(contentStart, contentEnd);
      return name === null ? content : content.replace(/\{\{char(?:Name)?\}\}/giu, () => name);
    });
    const characterOnly = block.branches.every(
      ({ condition }, index) =>
        characterOnlyCondition(condition) &&
        (!nameReaders ||
          ![...CHARACTER_MACRO_NAMES].some((name) => contents[index]!.toLowerCase().includes(`{{${name}}}`))),
    );
    let tag = start.start;
    for (const [index, branch] of block.branches.entries()) {
      if (!characterOnly) result += input.slice(tag, branch.contentStart);
      const text = flattenCharacterConditions(
        characterOnly ? contents[index]! : input.slice(branch.contentStart, branch.contentEnd),
        nameReaders,
        depth + 1,
      );
      if (characterOnly && joined && text && !/\s$/u.test(result) && !/^\s/u.test(text)) result += " ";
      result += text;
      joined ||= characterOnly && !!text;
      tag = branch.contentEnd;
    }
    if (!characterOnly) {
      result += input.slice(tag, block.endEnd);
      joined = false;
    }
    cursor = block.endEnd;
  }
  return result;
}

/**
 * `input` without the parts of character-only conditions, at any depth, for text every reader may see, such as
 * a summary's embedding. A condition on anything else keeps its tags, its branches stripped the same way.
 */
export function stripCharacterConditions(input: string, depth = 0): string {
  // Past the limit, nothing: this text is for everyone, so what can't be checked stays out.
  if (depth >= MAX_MACRO_RESOLUTION_DEPTH) return "";
  let result = "";
  let cursor = 0;
  while (cursor < input.length) {
    const start = findConditionalStart(input, cursor);
    const block = start && findConditionalBranches(input, start.end, start.condition);
    if (!start || !block) return result + input.slice(cursor);
    result += input.slice(cursor, start.start);
    if (!block.branches.every(({ condition }) => characterOnlyCondition(condition))) {
      // In a chain that also asks about the character, its character branches (an `else` after one included)
      // lose their text; the other branches keep theirs.
      const asksCharacter = block.branches.some(
        ({ condition }) => condition !== null && characterOnlyCondition(condition),
      );
      let tag = start.start;
      for (const branch of block.branches) {
        result += input.slice(tag, branch.contentStart);
        if (!asksCharacter || !characterOnlyCondition(branch.condition))
          result += stripCharacterConditions(input.slice(branch.contentStart, branch.contentEnd), depth + 1);
        tag = branch.contentEnd;
      }
      result += input.slice(tag, block.endEnd);
    }
    cursor = block.endEnd;
  }
  return result;
}

/**
 * Keep generated summaries inside their readers' scope without nesting duplicate character guards.
 * With `mark`, each part goes to `mark(text, itsReaders, depth)` instead of a character guard, and parts no
 * reader knows are dropped, e.g. to note who knows what when one prompt serves several characters.
 * `depth` counts the character conditions around the part; 0 is the top level.
 */
export function scopeCharacterSummary(
  input: string,
  characterNames: readonly string[],
  depth = 0,
  mark?: (text: string, readers: readonly string[], depth: number) => string,
): string {
  const names = [...new Set(characterNames)];
  if (!names.length) return "";
  if (!mark && names.some((name) => name.includes("{{") || name.includes("}}")))
    throw new Error("Cannot scope a summary: character names must not contain macro delimiters ({{ or }}).");
  const wrap = (text: string) => {
    if (!text.trim()) return text;
    if (mark) return mark(text, names, depth);
    const condition = names
      .map((name) => `"${name.replace(/\\/gu, "\\\\").replace(/["\u201c\u201d\u201e\u201f]/gu, "\\$&")}"`)
      .join(" || ");
    return `{{#if char == ${condition}}}${text}{{/if}}`;
  };
  if (depth >= MAX_MACRO_RESOLUTION_DEPTH) return wrap(input);
  let result = "";
  let cursor = 0;
  while (cursor < input.length) {
    const start = findConditionalStart(input, cursor);
    if (!start) return result + wrap(input.slice(cursor));
    const block = findConditionalBranches(input, start.end, start.condition);
    if (!block) return result + wrap(input.slice(cursor));
    result += wrap(input.slice(cursor, start.start));
    // Only character/literal conditions can be simplified now. Keep authored
    // variable conditions intact so changing a variable still changes visibility.
    const characterOnly = block.branches.every(({ condition }) => characterOnlyCondition(condition));
    if (!characterOnly) result += wrap(input.slice(start.start, block.endEnd));
    else {
      let remaining = names;
      for (const branch of block.branches) {
        const readers = remaining.filter(
          (name) =>
            branch.condition === null ||
            evaluateCondition(branch.condition, { user: "", char: name, characters: [name], variables: {} }),
        );
        result += scopeCharacterSummary(input.slice(branch.contentStart, branch.contentEnd), readers, depth + 1, mark);
        remaining = remaining.filter((name) => !readers.includes(name));
      }
    }
    cursor = block.endEnd;
  }
  return result;
}

/**
 * The names the character-only conditions in `input` compare the character with, as `scopeCharacterSummary`
 * reads them, e.g. to keep the part of a character who left the chat.
 */
export function characterConditionNames(input: string, depth = 0): string[] {
  const names = new Set<string>();
  let cursor = 0;
  while (depth < MAX_MACRO_RESOLUTION_DEPTH) {
    const start = findConditionalStart(input, cursor);
    const block = start && findConditionalBranches(input, start.end, start.condition);
    if (!start || !block) break;
    if (block.branches.every(({ condition }) => characterOnlyCondition(condition)))
      for (const { condition, contentStart, contentEnd } of block.branches) {
        for (const { left, right } of condition === null ? [] : parseConditionComparisons(condition))
          for (const operand of [left, right]) {
            const name = operand === undefined ? null : stripOuterQuotes(operand);
            if (name) names.add(name);
          }
        for (const name of characterConditionNames(input.slice(contentStart, contentEnd), depth + 1)) names.add(name);
      }
    cursor = block.endEnd;
  }
  return [...names];
}

/**
 * Render text once per reader of a shared prompt and mark each version not everyone gets,
 * e.g. `[Known only to Maukie: …]` (#7237). `everyone` is how many readers the prompt has.
 */
export function markReaderVersions(
  readers: readonly string[],
  everyone: number,
  render: (reader: string) => string,
): string {
  const readersByText = new Map<string, string[]>();
  for (const reader of readers) {
    const output = render(reader);
    readersByText.set(output, [...(readersByText.get(output) ?? []), reader]);
  }
  return [...readersByText]
    .map(([output, who]) => {
      if (who.length === everyone || !output.trim()) return output;
      const start = output.length - output.trimStart().length;
      const end = output.trimEnd().length;
      return `${output.slice(0, start)}[Known only to ${who.join(", ")}: ${output.slice(start, end)}]${output.slice(end)}`;
    })
    .join("");
}

/**
 * A line next to the text being rewritten: text, blank, the end of the whole summary (whose trailing space is
 * trimmed), or text that carries on past the edge, on the same line.
 */
type SectionNeighbour = "text" | "blank" | "end" | "mid";

const onlySpacesAndTabs = (text: string) => /^[ \t]*$/u.test(text);

/** Whether `text` has a line break at `from`, after any spaces and tabs. */
function startsWithLineBreak(text: string, from = 0): boolean {
  while (text[from] === " " || text[from] === "\t") from++;
  return text[from] === "\n";
}

/** Whether `text` ends with a line break, then only spaces and tabs. */
function endsWithLineBreak(text: string): boolean {
  const lastBreak = text.lastIndexOf("\n");
  return lastBreak >= 0 && onlySpacesAndTabs(text.slice(lastBreak + 1));
}

/**
 * Let each `{{#if}}` section that fills whole lines of a summary carry its own line breaks, so a section that
 * renders nothing leaves no empty line however the summary is read: evaluated now, deferred per character,
 * split per reader by `scopeCharacterSummary`, or flattened for the narrator. A section that renders reads as
 * before. A section after a line of text leads with the line break before it, so the line after it keeps its
 * own start; one that is a paragraph of its own also takes the blank lines before it, so a hidden one leaves
 * one separator. A section with nothing but sections before it ends with the line break after it instead, and
 * the blank lines after it when it starts a paragraph. Sections nested in a branch are rewritten with the line
 * breaks that branch carries. Sections that share a line with other text stay as written, and so do a group
 * block's `[` and `]` lines. Line endings become `\n` and comments go first, as reading drops them anyway.
 * ponytail: a paragraph made only of several sections keeps one extra blank line when all of them hide, until
 * the request, Peek Prompt and Advanced Memory collapse runs of blank lines into one. A summary made only of
 * sections can keep a line break at its end in Individual mode. There, a section with no text before it also
 * carries the next line's start inside its deferred token, so the Markdown heading guard and the XML indent
 * miss that line. Each needs a separator that knows its neighbours if it matters.
 */
export function attachConditionalLineBreaks(input: string): string {
  const lines = stripMacroComments(input.replace(/\r\n?/gu, "\n")).split("\n");
  const rewritten: string[] = [];
  for (let from = 0; from < lines.length;) {
    let to = from;
    while (to < lines.length && !["[", "]"].includes(lines[to]!.trim())) to++;
    if (to > from)
      rewritten.push(
        attachSectionLineBreaks(
          lines.slice(from, to).join("\n"),
          from ? "text" : "blank",
          to < lines.length ? "text" : "end",
          0,
        ),
      );
    if (to < lines.length) rewritten.push(lines[to]!);
    from = to + 1;
  }
  return rewritten.join("\n");
}

function attachSectionLineBreaks(
  input: string,
  before: SectionNeighbour,
  after: SectionNeighbour,
  depth: number,
): string {
  if (depth >= MAX_MACRO_RESOLUTION_DEPTH) return input;
  // Where the line holding `at` starts, and whether the line [from, to) reads as text.
  const lineFrom = (at: number) => (at > 0 ? input.lastIndexOf("\n", at - 1) + 1 : 0);
  const kindOf = (from: number, to: number): "text" | "blank" =>
    (from === 0 && before === "mid") ||
    (to === input.length && after === "mid") ||
    !onlySpacesAndTabs(input.slice(from, to))
      ? "text"
      : "blank";
  const textStart = input.length - input.trimStart().length;
  const textEnd = input.trimEnd().length;
  let result = "";
  let cursor = 0;
  let afterSection = 0; // where the text after the last section starts in `result`
  while (cursor < input.length) {
    const start = findConditionalStart(input, cursor);
    const block = start && findConditionalBranches(input, start.end, start.condition);
    if (!start || !block) break;
    const { branches } = block;
    // The tag before each branch, then {{/if}}.
    const tags = [start.start, ...branches.map((branch) => branch.contentEnd)].map((from, index) =>
      input.slice(from, branches[index]?.contentStart ?? block.endEnd),
    );
    const contents = branches.map((branch) => input.slice(branch.contentStart, branch.contentEnd));
    const lineStart = lineFrom(start.start);
    let lineEnd = block.endEnd;
    while (input[lineEnd] === " " || input[lineEnd] === "\t") lineEnd++;
    const indent = input.slice(lineStart, start.start);
    const wholeLine =
      onlySpacesAndTabs(indent) &&
      (lineStart > 0 || before !== "mid") &&
      (lineEnd === input.length ? after !== "mid" : input[lineEnd] === "\n");
    // A section leads with the line break before it when a line of text precedes it, else it ends with the
    // one after it, unless that only leads to the end of the summary.
    const leads = wholeLine && lineStart > cursor && (before === "mid" || textStart < lineStart);
    const trails = wholeLine && !leads && input[lineEnd] === "\n" && (after !== "end" || lineEnd < textEnd);
    // A section with no line break to take stays as written, as one alone between a group block's brackets,
    // which reading trims (#3435); at the end of the summary its branches still end their line, so a merged
    // reply puts each version on a line of its own, and the final trim drops the last one.
    if (!wholeLine || (!leads && !trails && after !== "end")) {
      result += input.slice(cursor, start.start);
      contents.forEach(
        (content, index) => (result += tags[index] + attachSectionLineBreaks(content, "mid", "mid", depth + 1)),
      );
      result += tags.at(-1);
      cursor = block.endEnd;
      afterSection = result.length;
      continue;
    }
    const nextLineEnd = input.indexOf("\n", lineEnd + 1);
    const previous = lineStart === 0 ? before : kindOf(lineFrom(lineStart - 1), lineStart - 1);
    const next =
      lineEnd === input.length ? after : kindOf(lineEnd + 1, nextLineEnd === -1 ? input.length : nextLineEnd);
    const firstBreak = input.indexOf("\n", start.end);
    // Each branch's own lines, without the section's line breaks. Text on the {{#if}}'s line keeps its indent.
    const lines = contents.map((content, index) => {
      const onTagLine =
        (firstBreak === -1 || firstBreak >= branches[index]!.contentStart) && !startsWithLineBreak(content);
      let text = startsWithLineBreak(content) ? content.slice(content.indexOf("\n") + 1) : content;
      if (endsWithLineBreak(text)) text = text.slice(0, text.lastIndexOf("\n"));
      return !text.trim() ? "" : onTagLine ? indent + text : text;
    });
    // The section's lines with the line breaks it takes along: [from, to). Sections inside a branch are
    // rewritten with those line breaks, so one that fills the branch takes them along when it hides.
    let from = lineStart;
    let to = lineEnd;
    let texts: string[];
    if (leads) {
      from = lineStart - 1;
      // A paragraph of its own also takes the blank lines before it, back to the last line of text.
      if (previous === "blank" && next !== "text")
        for (let at = from; ;) {
          const blankStart = lineFrom(at);
          if (kindOf(blankStart, at) === "text") {
            from = at;
            break;
          }
          if (blankStart === 0 || blankStart - 1 < cursor) break;
          at = blankStart - 1;
        }
      texts = lines.map(
        (text) => text && attachSectionLineBreaks(input.slice(from, lineStart) + text, "mid", next, depth + 1),
      );
    } else if (trails) {
      to = lineEnd + 1;
      // A section that starts a paragraph also takes the blank lines after it.
      if (previous === "blank")
        for (let blankEnd = input.indexOf("\n", to); blankEnd !== -1; blankEnd = input.indexOf("\n", to)) {
          if (!onlySpacesAndTabs(input.slice(to, blankEnd))) break;
          to = blankEnd + 1;
        }
      // The branch's last, empty line carries on into the line after the section.
      const toLineEnd = input.indexOf("\n", to);
      const carriesOn =
        to === input.length
          ? after
          : kindOf(to, toLineEnd === -1 ? input.length : toLineEnd) === "text"
            ? "mid"
            : "blank";
      texts = lines.map(
        (text) => text && attachSectionLineBreaks(text + input.slice(lineEnd, to), previous, carriesOn, depth + 1),
      );
    } else texts = lines.map((text) => text && attachSectionLineBreaks(`${text}\n`, previous, "blank", depth + 1));
    result += input.slice(cursor, from);
    // `{{noop}}` keeps the section off a line of its own, so reading it does not trim a line break it carries,
    // also where a merged reply reads the section apart from the text before it.
    const lead = result.slice(afterSection);
    if (onlySpacesAndTabs(lead.slice(lead.lastIndexOf("\n") + 1))) result += "{{noop}}";
    if (startsWithLineBreak(texts[0]!)) texts[0] = `{{noop}}${texts[0]}`;
    result += texts.map((text, index) => tags[index] + text).join("") + tags.at(-1);
    cursor = to;
    let rest = cursor;
    while (input[rest] === " " || input[rest] === "\t") rest++;
    if (endsWithLineBreak(texts.at(-1)!) && (rest === input.length || input[rest] === "\n")) result += "{{noop}}";
    afterSection = result.length;
  }
  return result + input.slice(cursor);
}

function splitTopLevelDoubleColon(input: string): string[] {
  return splitTopLevel(input, "::");
}

/** Splits on a separator outside nested `{{...}}`; with "," a backslash-comma stays a literal comma, as SillyTavern reads it. */
function splitTopLevel(input: string, separator: "::" | ","): string[] {
  const parts: string[] = [];
  let current = "";
  let depth = 0;

  for (let index = 0; index < input.length; index++) {
    if (separator === "," && depth === 0 && input[index] === "\\" && input[index + 1] === ",") {
      current += ",";
      index += 1;
      continue;
    }

    if (input[index] === "{" && input[index + 1] === "{") {
      depth += 1;
      current += "{{";
      index += 1;
      continue;
    }

    if (input[index] === "}" && input[index + 1] === "}" && depth > 0) {
      depth -= 1;
      current += "}}";
      index += 1;
      continue;
    }

    if (depth === 0 && input.startsWith(separator, index)) {
      parts.push(current);
      current = "";
      index += separator.length - 1;
      continue;
    }

    current += input[index];
  }

  parts.push(current);
  return parts;
}

function findTopLevelWeightMarker(input: string): number {
  let depth = 0;
  let markerIndex = -1;

  for (let index = 0; index < input.length; index++) {
    if (input[index] === "{" && input[index + 1] === "{") {
      depth += 1;
      index += 1;
      continue;
    }

    if (input[index] === "}" && input[index + 1] === "}" && depth > 0) {
      depth -= 1;
      index += 1;
      continue;
    }

    if (depth === 0 && input[index] === "@") {
      markerIndex = index;
    }
  }

  return markerIndex;
}

function parseWeightedRandomChoice(choice: string): { text: string; weight: number } {
  const markerIndex = findTopLevelWeightMarker(choice);
  if (markerIndex === -1) return { text: choice, weight: 1 };

  const weightText = choice.slice(markerIndex + 1).trim();
  if (!/^(?:\d+|\d*\.\d+)$/.test(weightText)) {
    return { text: choice, weight: 1 };
  }

  const weight = Number(weightText);
  if (!Number.isFinite(weight) || weight < 0) {
    return { text: choice, weight: 1 };
  }

  return { text: choice.slice(0, markerIndex).trim(), weight };
}

function pickWeightedRandomChoice(choices: string[], options: ResolveMacroOptions, original: string): string {
  const weightedChoices = choices.map(parseWeightedRandomChoice).filter((choice) => choice.text.length > 0);
  const totalWeight = weightedChoices.reduce((total, choice) => total + choice.weight, 0);

  if (totalWeight <= 0) return "";

  let roll = randomUnit(options, original) * totalWeight;
  for (const choice of weightedChoices) {
    roll -= choice.weight;
    if (roll < 0) return choice.text;
  }

  return weightedChoices[weightedChoices.length - 1]?.text ?? "";
}

type MacroDateTimeParts = {
  date: string;
  time: string;
  datetime: string;
  isoTime: string;
  weekday: string;
  timeZone: string;
};

function shortOffsetToIsoSuffix(value: string | undefined): string {
  if (!value || value === "GMT" || value === "UTC") return "Z";
  const match = value.match(/^(?:GMT|UTC)([+-])(\d{1,2})(?::?(\d{2}))?$/u);
  if (!match) return "";
  const sign = match[1];
  const hours = match[2];
  const minutes = match[3] ?? "00";
  if (!sign || !hours) return "";
  return `${sign}${hours.padStart(2, "0")}:${minutes.padStart(2, "0")}`;
}

function formatMacroDateTime(now: Date, requestedTimeZone?: string): MacroDateTimeParts {
  const preferredTimeZone =
    typeof requestedTimeZone === "string" && requestedTimeZone.trim() ? requestedTimeZone.trim() : undefined;
  const build = (timeZone?: string): MacroDateTimeParts => {
    const formatter = new Intl.DateTimeFormat("en-US", {
      ...(timeZone ? { timeZone } : {}),
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      weekday: "long",
      timeZoneName: "shortOffset",
    });
    const parts = new Map(formatter.formatToParts(now).map((part) => [part.type, part.value]));
    const year = parts.get("year") ?? String(now.getFullYear()).padStart(4, "0");
    const month = parts.get("month") ?? String(now.getMonth() + 1).padStart(2, "0");
    const day = parts.get("day") ?? String(now.getDate()).padStart(2, "0");
    const hour = parts.get("hour") ?? String(now.getHours()).padStart(2, "0");
    const minute = parts.get("minute") ?? String(now.getMinutes()).padStart(2, "0");
    const second = parts.get("second") ?? String(now.getSeconds()).padStart(2, "0");
    const date = `${year}-${month}-${day}`;
    const time = `${hour}:${minute}`;
    const offset = shortOffsetToIsoSuffix(parts.get("timeZoneName"));
    const datetime = `${date}T${time}:${second}${offset}`;
    return {
      date,
      time,
      datetime,
      isoTime: datetime,
      weekday: parts.get("weekday") ?? now.toLocaleDateString("en-US", { weekday: "long" }),
      timeZone: timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
    };
  };

  try {
    return build(preferredTimeZone);
  } catch {
    return build();
  }
}

const LOREBOOK_INCLUDE_RE = /\{\{\s*include::/iu;

/** Whether text uses `{{include::...}}`, so a caller loads lorebooks only when it must. */
export function usesLorebookIncludes(text: string): boolean {
  return LOREBOOK_INCLUDE_RE.test(text);
}

function findIncludedEntry(source: LorebookIncludeSource, currentBookIds: readonly string[], parts: string[]) {
  const named = (name: string) => (item: { name: string }) => item.name.trim().toLowerCase() === name.toLowerCase();
  const entryRef = parts.at(-1) ?? "";
  if (!entryRef || parts.length > 2) return undefined;
  let bookIds = currentBookIds;
  if (parts.length === 2) {
    const book = source.books.find((item) => item.id === parts[0]) ?? source.books.find(named(parts[0]!));
    if (!book) return undefined;
    bookIds = [book.id];
  } else {
    // An ID names one entry wherever it is; only a name needs the current lorebooks.
    const byId = source.entries.find((entry) => entry.id === entryRef);
    if (byId) return byId;
  }
  const inBooks = source.entries.filter((entry) => bookIds.includes(entry.lorebookId));
  return inBooks.find((entry) => entry.id === entryRef) ?? inBooks.find(named(entryRef));
}

/**
 * Replace `{{include::ENTRY}}` and `{{include::BOOK::ENTRY}}` with that lorebook entry's
 * content (#6912). Books and entries are found by ID first, then by name, ignoring case;
 * the short form looks for a name in `currentBookIds`. No match reads as empty.
 *
 * Included text can include more, and its own short form looks in its own lorebook. An
 * entry already included on the way here reads as empty, so `A -> B -> A` stops.
 */
export function expandLorebookIncludes(
  text: string,
  source: LorebookIncludeSource,
  scope: { currentBookIds?: readonly string[]; seen?: ReadonlySet<string> } = {},
  options: ResolveMacroOptions = {},
): string {
  if (!usesLorebookIncludes(text)) return text;
  return replaceBalancedMacros(text, (body, original) => {
    const match = /^\s*include::([\s\S]*)$/iu.exec(body);
    if (!match) return undefined;
    if (!consumeMacroExpansion(options)) return original;
    const parts = splitTopLevelDoubleColon(match[1]!).map((part) => part.trim());
    const entry = findIncludedEntry(source, scope.currentBookIds ?? source.currentBookIds, parts);
    if (!entry || scope.seen?.has(entry.id)) return "";
    return expandLorebookIncludes(
      stripMacroComments(entry.content),
      source,
      { currentBookIds: [entry.lorebookId], seen: new Set([...(scope.seen ?? []), entry.id]) },
      options,
    );
  });
}

/**
 * Replace macros in a prompt string with their values.
 *
 * Supported macros (SillyTavern-compatible):
 *  - {{user}} — user's display name
 *  - {{persona}} — active persona description, personality, backstory, appearance, and scenario joined by new lines
 *  - {{char}} — current character name
 *  - {{CHARACTER_ID}} — name of another character card referenced by its exact ID
 *  - {{persona-PERSONA_ID}} — name of another persona card referenced by its exact ID
 *  - {{CHARACTER_ID.name}} / {{CHARACTER_ID.all}} — that name; {{CHARACTER_ID.description}} etc. — one card field
 *  - {{characters}} — comma-separated list of all character names
 *  - {{group}} — comma-separated list of other active chat characters
 *  - {{description}} / {{personality}} / {{backstory}} / {{appearance}} / {{scenario}} / {{example}} — current character card fields
 *  - {{charSysInfo}} / {{charPostHistory}} — current character instruction fields
 *  - {{date}} — current real date in the user's timezone (YYYY-MM-DD)
 *  - {{time}} — current real time in the user's timezone (HH:MM)
 *  - {{datetime}} — current datetime in the user's timezone
 *  - {{weekday}} — current day name in the user's timezone (Monday, etc.)
 *  - {{isotime}} — timestamp in the user's timezone
 *  - {{timezone}} — current user/browser timezone
 *  - {{random}} — random number 0-100
 *  - {{random:X:Y}} — random number X-Y
 *  - {{random::A::B::C}} — random choice from A, B, C
 *  - {{random:A,B,C}} — SillyTavern's comma form of the same
 *  - {{pick::A::B}} / {{pick:A,B}} — a choice that stays the same for the whole chat
 *  - {{random::A@2::B@0.5}} — weighted random choice; weights are relative
 *  - {{roll:XdY}} — dice roll (e.g. {{roll:2d6}}, {{roll:d20}}, {{roll:1d8+3}})
 *  - {{getvar::name}} — read a dynamic variable
 *  - {{setvar::name::value}} — set a variable
 *  - {{addvar::name::value}} — append to a variable
 *  - {{addnumvar::name::value}} — add to a numeric variable
 *  - {{incvar::name}} — increment numeric variable by 1
 *  - {{decvar::name}} — decrement numeric variable by 1
 *  - {{input}} — last user message
 *  - {{model}} — current model name
 *  - {{reasoning}} — current reasoning level, or "off"
 *  - {{chatId}} — current chat ID
 *  - {{lastGenerationType}} — current generation type label
 *  - {{idle_duration}} — time since the last chat activity
 *  - {{outlet::name}} — activated lorebook entries assigned to a named Outlet
 *  - {{lorebooksize::ID}} — total number of entries in the lorebook with the given ID
 *  - {{include::ENTRY}} / {{include::BOOK::ENTRY}} — content of a lorebook entry (see expandLorebookIncludes)
 *  - {{gameStoryboardKeyframeCount}} — current Game Mode Keyframes per Turn target
 *  - {{// comment}} — removed (author comments)
 *  - {{trim}} — remove surrounding whitespace
 *  - {{trimStart}} / {{trimEnd}} — directional trim markers
 *  - {{newline}} / {{\n}} — literal newline
 *  - {{noop}} — no operation, removed
 *  - {{banned "text"}} — content filter (removed for now)
 *  - {{uppercase}}...{{/uppercase}} — convert to uppercase
 *  - {{lowercase}}...{{/lowercase}} — convert to lowercase
 *  - {{#if char == "Name" || "Other"}}...{{else}}...{{/if}} — conditional block with OR/AND logic
 */
export function resolveMacros(template: string, ctx: MacroContext, options: ResolveMacroOptions = {}): string {
  // Keep authored text intact. Bound additional expansion once per resolution tree,
  // and share that limit with nested calls without pinning it on reused caller options.
  options = {
    ...options,
    macroBudget: getMacroBudget(options),
    maxMacroOutputLength: options.maxMacroOutputLength ?? template.length + MAX_MACRO_OUTPUT_LENGTH,
  };
  const macroDepth = options.macroDepth ?? 0;
  if (macroDepth > macroLimit(options, "maxMacroDepth")) {
    getMacroBudget(options).exceeded = true;
    return clampMacroOutput(template, options);
  }
  // #3104: content with no macro syntax has nothing to resolve. Every step below
  // is triggered by "{{" (live macros), the "\x1e" deferred-character token
  // sentinel, or the "\x00" trim-marker sentinel, so a template containing none
  // of them is returned unchanged — skipping the comment strip,
  // bracket/conditional expansion, the global substitution passes, and the
  // persona-field build. Output is identical.
  if (!template.includes("{{") && !template.includes("\x1e") && !template.includes("\x00")) {
    const passthrough = options.trimResult !== false ? template.trim() : template;
    return clampMacroOutput(passthrough, options);
  }
  let result = template;
  const fieldResolutionDepth = options.fieldResolutionDepth ?? 0;
  const resolveNestedFieldMacros = (value: string): string => {
    const stripped = stripMacroComments(value);
    if (!stripped.includes("{{")) return stripped;
    if (fieldResolutionDepth >= MAX_CHARACTER_FIELD_RESOLUTION_DEPTH) return "";
    return resolveMacros(stripped, ctx, {
      ...nestedMacroOptions(options),
      trimResult: false,
      fieldResolutionDepth: fieldResolutionDepth + 1,
    });
  };
  const deferCharacterMacros = options.deferCharacterMacros;
  const characterReplacement = (field: keyof typeof DEFERRED_CHARACTER_MACRO_TOKENS): string => {
    const isNameField = field === "char" || field === "charPhonetic" || field === "group";
    if (deferCharacterMacros === "all" || (deferCharacterMacros === "names" && isNameField)) {
      return DEFERRED_CHARACTER_MACRO_TOKENS[field];
    }
    if (field === "char") return ctx.char;
    if (field === "charPhonetic") return ctx.charPhonetic || ctx.characterFields?.phoneticName || ctx.char;
    if (field === "group") return resolveGroupCharacters(ctx);
    return resolveNestedFieldMacros(ctx.characterFields?.[field as CharacterFieldMacroName] ?? "");
  };
  const conversationCharacterReplacement = (
    field: "convoDisplay" | "charAbout" | "convoBehavior",
    value: string | undefined,
  ): string => (deferCharacterMacros === "all" ? DEFERRED_CHARACTER_MACRO_TOKENS[field] : (value ?? ""));

  // Comments — strip first so they don't interfere
  result = stripMacroComments(result);

  // Lorebook includes — before everything else, so included text goes through every pass below.
  if (ctx.lorebookIncludes) result = expandLorebookIncludes(result, ctx.lorebookIncludes, {}, options);

  // #3104: resolve the persona fields lazily — only when {{persona}} can appear
  // in the output — instead of unconditionally on every call (the root cause of
  // the freeze). The gated build stays at the original eager build's pipeline
  // position, before the conditional/variable-op passes, so persona-field side
  // effects such as {{setvar::…}} still land before conditions that read them.
  let personaText: string | null = null;
  const buildPersonaText = (): string => {
    const parts = [
      ctx.personaFields?.description,
      ctx.personaFields?.personality,
      ctx.personaFields?.backstory,
      ctx.personaFields?.appearance,
      ctx.personaFields?.scenario,
      ctx.personaFields?.example,
    ].map((part) => (typeof part === "string" ? resolveNestedFieldMacros(part) : part));
    const example = parts[5];
    if (typeof example === "string") options.onPersonaExampleResolved?.(example);
    return parts.filter((part): part is string => typeof part === "string" && part.trim().length > 0).join("\n");
  };
  if (/\{\{persona\}\}/i.test(result)) personaText = buildPersonaText();

  // Multi-character bracket blocks — expand before global substitutions
  result = expandBracketedCharacterBlocks(result, ctx, options);

  // Conditional blocks — choose a branch before resolving branch-local macros.
  result = resolveConditionalBlocks(result, ctx, options);

  // No-op & banned
  // SillyTavern's original instruction has no counterpart in preset-owned prompts.
  result = result.replace(/\{\{\s*(?:noop|original)\s*\}\}/gi, "");
  result = replaceBalancedMacros(result, (body) => (/^banned(?:\s+[\s\S]*)?$/i.test(body.trim()) ? "" : undefined));

  // Static substitutions
  result = result.replace(/\{\{user(?:Name)?\}\}/gi, ctx.user);
  result = result.replace(
    /\{\{user(?:Name)?Phonetic\}\}/gi,
    ctx.userPhonetic || ctx.personaFields?.phoneticName || ctx.user,
  );
  // The gated build above can be skipped when {{persona}} only materializes
  // mid-pipeline (e.g. substituted in by an earlier pass), so fall back to
  // building here. String form is kept so $-sequences in persona text
  // substitute exactly as before.
  if (/\{\{persona\}\}/i.test(result)) {
    result = result.replace(/\{\{persona\}\}/gi, (personaText ??= buildPersonaText()));
  }
  result = result.replace(/\{\{personaDescription\}\}/gi, () =>
    resolveNestedFieldMacros(ctx.personaFields?.description ?? ""),
  );
  result = result.replace(/\{\{personaPersonality\}\}/gi, () =>
    resolveNestedFieldMacros(ctx.personaFields?.personality ?? ""),
  );
  result = result.replace(/\{\{personaBackstory\}\}/gi, () =>
    resolveNestedFieldMacros(ctx.personaFields?.backstory ?? ""),
  );
  result = result.replace(/\{\{personaAppearance\}\}/gi, () =>
    resolveNestedFieldMacros(ctx.personaFields?.appearance ?? ""),
  );
  result = result.replace(/\{\{personaOutfit\}\}/gi, () => resolveNestedFieldMacros(ctx.personaFields?.outfit ?? ""));
  result = result.replace(/\{\{personaPublicFace\}\}/gi, () =>
    resolveNestedFieldMacros(ctx.personaFields?.publicFace ?? ""),
  );
  result = result.replace(/\{\{personaScenario\}\}/gi, () =>
    resolveNestedFieldMacros(ctx.personaFields?.scenario ?? ""),
  );
  result = result.replace(/\{\{char(?:Name)?\}\}/gi, () => characterReplacement("char"));
  result = result.replace(/\{\{char(?:Name)?Phonetic\}\}/gi, () => characterReplacement("charPhonetic"));
  result = result.replace(/\{\{characters\}\}/gi, () => ctx.characters.join(", "));
  result = replaceListMacro(result, /\{\{group\}\}/gi, () => characterReplacement("group"));
  result = result.replace(/\{\{description\}\}/gi, () => characterReplacement("description"));
  result = result.replace(/\{\{personality\}\}/gi, () => characterReplacement("personality"));
  result = result.replace(/\{\{backstory\}\}/gi, () => characterReplacement("backstory"));
  result = result.replace(/\{\{appearance\}\}/gi, () => characterReplacement("appearance"));
  result = result.replace(/\{\{outfit\}\}/gi, () => characterReplacement("outfit"));
  result = result.replace(/\{\{publicFace\}\}/gi, () => characterReplacement("publicFace"));
  result = result.replace(/\{\{scenario\}\}/gi, () => characterReplacement("scenario"));
  result = result.replace(/\{\{example\}\}/gi, () => characterReplacement("example"));
  result = result.replace(/\{\{charSysInfo\}\}/gi, () => characterReplacement("systemPrompt"));
  result = result.replace(/\{\{charPostHistory\}\}/gi, () => characterReplacement("postHistoryInstructions"));
  // Conversation-mode-only macros. `convoFields` is set only by the convo prompt
  // branch, so these are "" in every other mode.
  result = result.replace(/\{\{convo_display\}\}/gi, () =>
    conversationCharacterReplacement("convoDisplay", ctx.convoFields?.charDisplayName),
  );
  result = result.replace(/\{\{char_about\}\}/gi, () =>
    conversationCharacterReplacement("charAbout", ctx.convoFields?.charAbout),
  );
  result = result.replace(/\{\{persona_about\}\}/gi, () => ctx.convoFields?.personaAbout ?? "");
  result = result.replace(/\{\{convo_behavior\}\}/gi, () =>
    conversationCharacterReplacement("convoBehavior", ctx.convoFields?.convoBehavior),
  );
  result = result.replace(/\{\{input\}\}/gi, ctx.lastInput ?? "");
  result = result.replace(/\{\{model\}\}/gi, ctx.model ?? "");
  result = result.replace(/\{\{(reasoning)\}\}/gi, (match, name: string) => readReasoningMacro(ctx, name) ?? match);
  result = result.replace(/\{\{chatId\}\}/gi, ctx.chatId ?? "");
  result = result.replace(/\{\{lastGenerationType\}\}/gi, ctx.lastGenerationType ?? "");
  result = result.replace(/\{\{idle_duration\}\}/gi, ctx.idleDuration ?? "");
  // A card ID macro is the card's name, or with a field selector that field, its macros read as that card (#9907).
  const referenceText = (
    id: string,
    selector: string | undefined,
    names: Record<string, string> | undefined,
    profiles: MacroContext["characterReferenceProfiles"],
    scope: (profile: CharacterMacroProfile) => MacroContext,
  ): string | undefined => {
    const parsed = parseReferenceSelector(selector);
    if (parsed === null) return undefined;
    if (parsed === "card" || parsed === "name" || parsed === "all") return names?.[id];
    const profile = profiles && Object.hasOwn(profiles, id) ? profiles[id] : undefined;
    if (!profile) return undefined;
    const value = stripMacroComments(profile[parsed] ?? "");
    if (!value.includes("{{")) return value;
    if (fieldResolutionDepth >= MAX_CHARACTER_FIELD_RESOLUTION_DEPTH) return "";
    return resolveMacros(value, scope(profile), {
      ...nestedMacroOptions(options),
      trimResult: false,
      fieldResolutionDepth: fieldResolutionDepth + 1,
      deferCharacterMacros: undefined,
    });
  };
  result = result.replace(
    PERSONA_REFERENCE_ID_PATTERN,
    (match, personaId: string, selector?: string) =>
      referenceText(personaId, selector, ctx.personaReferences, ctx.personaReferenceProfiles, (profile) => ({
        ...ctx,
        user: profile.name,
        userPhonetic: profile.phoneticName || profile.name,
        personaFields: { ...profile },
      })) ?? match,
  );
  const unresolvedCharacterReferences = new Set<string>();
  result = result.replace(CHARACTER_REFERENCE_ID_PATTERN, (match, characterId: string, selector?: string) => {
    const reference = referenceText(
      characterId,
      selector,
      ctx.characterReferences,
      ctx.characterReferenceProfiles,
      // A bracketed group block in the field repeats for this card alone; `{{group}}` still reads the roster.
      (profile) => ({
        ...ctx,
        char: profile.name,
        charPhonetic: profile.phoneticName || profile.name,
        characterFields: { ...profile },
        characterProfiles: [profile],
      }),
    );
    if (reference !== undefined) return reference;
    if (selector === undefined) unresolvedCharacterReferences.add(characterId);
    return match;
  });

  // Date/time
  // #3164: formatting the date/time parts constructs Intl.DateTimeFormat — a
  // large share of the pipeline's fixed cost — so build them only when a
  // date/time macro is actually present. `now` is still captured once per
  // invocation so all six macros agree on the instant. (Function replacers
  // are output-identical here: date strings never contain "$" sequences.)
  const now = new Date();
  let macroDateTime: ReturnType<typeof formatMacroDateTime> | null = null;
  const getMacroDateTime = () => (macroDateTime ??= formatMacroDateTime(now, ctx.timeZone));
  result = result.replace(/\{\{date\}\}/gi, () => getMacroDateTime().date);
  result = result.replace(/\{\{time\}\}/gi, () => getMacroDateTime().time);
  result = result.replace(/\{\{datetime\}\}/gi, () => getMacroDateTime().datetime);
  result = result.replace(/\{\{isotime\}\}/gi, () => getMacroDateTime().isoTime);
  result = result.replace(/\{\{weekday\}\}/gi, () => getMacroDateTime().weekday);
  result = result.replace(/\{\{timezone\}\}/gi, () => getMacroDateTime().timeZone);

  // Random values
  result = result.replace(/\{\{random\}\}/gi, (original) => {
    if (!consumeMacroExpansion(options)) return original;
    return String(randomInteger(options, original, 0, 100));
  });
  result = result.replace(/\{\{random:(\d+):(\d+)\}\}/gi, (original, min, max) => {
    if (!consumeMacroExpansion(options)) return original;
    const first = parseInt(min, 10);
    const second = parseInt(max, 10);
    const lo = Math.min(first, second);
    const hi = Math.max(first, second);
    return String(randomInteger(options, original, lo, hi));
  });
  // {{random::A::B}} splits on "::"; SillyTavern's {{random:A,B,C}} splits on commas (`\,` keeps one).
  // {{pick}} reads the same lists but keeps its choice for the whole chat, as in SillyTavern.
  result = replaceBalancedMacros(result, (body, original) => {
    const match = body.match(/^(random|pick)(::?)([\s\S]*)$/i);
    if (!match) return undefined;
    if (!consumeMacroExpansion(options)) return original;

    const list = match[3] ?? "";
    const choices = splitTopLevel(list, match[2] === "::" ? "::" : ",")
      .map((choice) => choice.trim())
      .filter(Boolean);
    if (choices.length === 0) return "";
    const isPick = match[1]!.toLowerCase() === "pick";
    const pickOptions = isPick && ctx.chatId ? { ...options, randomSeed: `pick:${ctx.chatId}` } : options;
    const choice = pickWeightedRandomChoice(choices, pickOptions, original);
    return resolveMacros(choice, ctx, { ...nestedMacroOptions(options), trimResult: false });
  });

  // Dice rolls: {{roll:2d6}}, {{roll:d20}}, {{roll:1d8+3}}: the shared NdM grammar, the macro's own (looser) limits
  result = result.replace(/\{\{roll:(\d*)d(\d+)([+-]\d+)?\}\}/gi, (original, count, sides, modifierText) => {
    if (!consumeMacroExpansion(options)) return original;
    const n = Math.min(parseInt(count || "1", 10), MAX_DICE_COUNT);
    const s = Math.min(parseInt(sides, 10), MAX_DICE_SIDES);
    if (n < 1 || s < 1) return "0";
    const modifier = modifierText ? parseInt(modifierText, 10) : 0;
    // Printed only when every total the dice can make is exact, as parseDiceNotation holds them;
    // dice only add, so the high end is the one that can leave the safe integers.
    if (!Number.isSafeInteger(modifier) || !Number.isSafeInteger(modifier + n * s)) return original;
    // Each die keeps its own seed key, so a seeded chat rolls the same faces it always did.
    let die = 0;
    const roll = (faces: number) => randomInteger(options, `${original}:${die++}`, 1, faces);
    return String(rollParsedDice({ notation: original, dice: `${n}d${s}`, count: n, sides: s, modifier }, roll).total);
  });

  // Variable operations — resolve left-to-right so lorebook entries can set values for later entries.
  result = resolveVariableOperationMacros(result, ctx, options);

  // Case transforms
  result = result.replace(/\{\{uppercase\}\}([\s\S]*?)\{\{\/uppercase\}\}/gi, (_, inner) =>
    (inner as string).toUpperCase(),
  );
  result = result.replace(/\{\{lowercase\}\}([\s\S]*?)\{\{\/lowercase\}\}/gi, (_, inner) =>
    (inner as string).toLowerCase(),
  );

  // Newlines
  result = result.replace(/\{\{newline\}\}/gi, "\n");
  result = result.replace(/\{\{\\n\}\}/g, "\n");

  // Trim markers (processed last)
  result = result.replace(/\{\{trimStart\}\}/gi, "\x00TRIM_START\x00");
  result = result.replace(/\{\{trimEnd\}\}/gi, "\x00TRIM_END\x00");
  result = result.replace(/\{\{trim\}\}/gi, "");

  // Apply directional trims
  if (result.includes("\x00TRIM_START\x00")) {
    result = result.replace(/\x00TRIM_START\x00\s*/g, "");
  }
  if (result.includes("\x00TRIM_END\x00")) {
    result = result.replace(/\s*\x00TRIM_END\x00/g, "");
  }

  // Catch-all: resolve any remaining {{name}} from variables
  // Preset variables like {{POV}} resolve directly, then the chat's own
  // variables, so a name defined in Chat Settings works anywhere macros do —
  // including a message the user typed. Preset values win on a name clash,
  // matching the post-assembly merge in generate.routes.ts.
  result = result.replace(/\{\{(\w+)\}\}/g, (match, name) => {
    if (unresolvedCharacterReferences.has(name)) return match;
    const presetValue = readMacroVariable(ctx.variables, name);
    if (presetValue !== undefined) return presetValue;
    // A preset owns this name but its value has not been merged yet: leave the
    // tag for the later pass rather than letting the chat value win the race.
    if (ctx.deferredPresetVariableNames?.has(name)) return match;
    const chatValue = readMacroVariable(ctx.localVariables, name);
    if (chatValue === undefined) return match;
    return options.interpolatedValues?.encode(chatValue) ?? chatValue;
  });

  // Agent data
  // Agent/tracker output is model-generated text. Insert it only after every
  // executable macro pass has finished so `{{agent::TYPE}}` cannot smuggle
  // dice rolls, variable writes, or other macros back into this resolution.
  result = result.replace(/\{\{agent::([\w-]+)\}\}/gi, (_, type) => {
    return ctx.agentData?.[type] ?? "";
  });

  // Outlet content has already passed through lorebook macro resolution before
  // it is collected. Insert it after every executable macro pass so Outlet
  // content cannot recursively invoke another Outlet or introduce side effects.
  result = replaceBalancedMacros(result, (body) => {
    const match = body.match(/^outlet::([\s\S]*)$/i);
    if (!match) return undefined;
    const name = (match[1] ?? "").trim();
    return name && ctx.outlets && Object.prototype.hasOwnProperty.call(ctx.outlets, name) ? ctx.outlets[name]! : "";
  });

  // Lorebook entry count
  // Resolves {{lorebooksize::ID}} to the total number of entries in the
  // referenced lorebook. Unknown IDs resolve to 0.
  result = result.replace(/\{\{lorebooksize::([\w-]+)\}\}/gi, (_, id) => {
    const counts = ctx.lorebookEntryCounts;
    return counts && Object.prototype.hasOwnProperty.call(counts, id) ? String(counts[id]) : "0";
  });

  // Tracked values are model-authored data, not another macro template, including late read macros.
  result = result.replace(/\{\{(date|time|weekday)\.world_state\}\}/gi, (_, field: string) => {
    if (field.toLowerCase() === "weekday") return worldStateWeekday(ctx.worldState);
    const value = ctx.worldState?.[field.toLowerCase() as "date" | "time"];
    return typeof value === "string" ? value : "";
  });

  if (options.trimResult !== false) {
    result = result.trim();
  }

  return clampMacroOutput(result, options);
}
