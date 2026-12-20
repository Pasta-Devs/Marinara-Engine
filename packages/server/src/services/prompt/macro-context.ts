// Prompt Macro Context Helpers
// Shared helpers for routes that assemble prompts outside the preset
// assembler. Keeps card macros and depth prompts consistent everywhere.

import {
  attachConditionalLineBreaks,
  CHARACTER_REFERENCE_ID_PATTERN,
  DEFERRED_RELOCATION_CONDITIONAL_TOKEN_RE,
  hasDeferredRelocationConditionals,
  parseDeferredConditionalPayload,
  selectConditionalPayloadBranch,
  CHAT_VARIABLE_STORED_NAME_RE,
  expandLorebookIncludes,
  MAX_CHAT_VARIABLES,
  PERSONA_REFERENCE_ID_PATTERN,
  formatRpgStatsForPrompt,
  parseReferenceSelector,
  markReaderVersions,
  resolveMacros,
  scopeCharacterSummary,
  stripMacroComments,
  usesLorebookIncludes,
  type CharacterMacroProfile,
  type CharacterData,
  type LorebookIncludeSource,
  type MacroContext,
  type RPGStatsConfig,
  type ResolveMacroOptions,
  type WrapFormat,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { loadLorebookIncludes, processLorebooks, type LorebookScanResult } from "../lorebook/index.js";
import { characterHasLivePools } from "../agents/agent-tracker-context.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import type { SwipeOverride } from "../storage/lorebook-provenance.js";
import { createChatsStorage, parseCharacterIds } from "../storage/chats.storage.js";
import { createGameStateStorage } from "../storage/game-state.storage.js";
import { wrapContent } from "./format-engine.js";
import { sanitizePromptLeaf } from "./prompt-escaping.js";
import {
  impersonatePublicFaceText,
  joinReaders,
  readersBeyond,
  recordCardText,
  referencedCardReaders,
  type PromptCardTexts,
  type PromptReaders,
  type ReferencedCardText,
} from "./card-text.js";
import { logger } from "../../lib/logger.js";
import {
  activeWardrobeOutfitText,
  CURRENT_WARDROBE_HEADER,
  currentWardrobeLines,
  matchWardrobeTriggers,
  wardrobeHintBlock,
  wardrobeTriggerCandidates,
  type WardrobeTriggerCandidate,
  readPersonaFields,
  type PersonaFields as StoredPersonaFields,
} from "@marinara-engine/shared";

/** A persona card row read as its fields (null when missing). */
const personaFieldsOrNull = <T extends Parameters<typeof readPersonaFields>[0]>(row: T | null) =>
  row ? readPersonaFields(row) : null;

type PersonaFields = NonNullable<MacroContext["personaFields"]>;

/**
 * The persona's field texts for reference and macro scans. Leaves out `wardrobeTriggers` (#10176): it carries every
 * keyword outfit as data, and only the ones a message names reach the prompt, so the rest must not pull cards in.
 */
export function personaScanValues<T>(fields: Record<string, T> | undefined): T[] {
  if (!fields) return [];
  const { wardrobeTriggers: _candidates, ...scanned } = fields;
  return Object.values(scanned);
}

export interface BuildPromptMacroContextInput {
  db: DB;
  characterIds: string[];
  /** Full active roster when characterIds is narrowed to one generation target. */
  groupCharacterIds?: string[];
  personaName: string;
  personaPhoneticName?: string;
  personaDescription?: string;
  personaFields?: PersonaFields;
  variables?: Record<string, string>;
  localVariables?: Record<string, string>;
  groupScenarioOverrideText?: string | null;
  lastInput?: string;
  chatId?: string;
  model?: string;
  reasoning?: string;
  lastGenerationType?: string;
  idleDuration?: string;
  timeZone?: string;
  /** The generation's selected snapshot; explicit null means there is no scene clock. */
  worldState?: MacroContext["worldState"];
  /** Extra prompt templates that may contain macros outside card/persona fields. */
  macroSources?: readonly string[];
  /** #9999: a regenerate's swipe override for `{{include::...}}` (see SwipeOverride). */
  swipeOverride?: SwipeOverride;
  /**
   * Name the `{{<card ID>}}` macros found in these sources. For prompts the preset
   * assembler does not build: it names them itself, as it pulls their cards in (#6956).
   */
  nameCharacterReferences?: boolean;
}

export interface CharacterMacroData {
  names: string[];
  phoneticNames: string[];
  profiles: NonNullable<MacroContext["characterProfiles"]>;
  profilesById: Map<string, CharacterMacroProfile>;
  /** Cards that exist but cannot be read: they have no profile here, yet still reply. */
  unreadableIds: Set<string>;
  primaryFields?: NonNullable<MacroContext["characterFields"]>;
}

export type PromptMacroMessage = {
  id?: string | null;
  content: string;
  characterId?: string | null;
};

export type PromptMacroActivityMessage = {
  id?: string | null;
  role?: string | null;
  createdAt?: string | Date | null;
  updatedAt?: string | Date | null;
};

export interface MacroResolutionTransaction {
  content: string;
  commit: () => void;
  rollback: () => void;
}

export const MAX_REFERENCED_CHARACTERS = 8;
export const MAX_REFERENCED_PERSONAS = 8;
const MAX_REFERENCED_FIELD_CHARS = 8_000;
const MAX_REFERENCED_LOREBOOK_CHARS = 8_000;

export function normalizeChatMacroVariables(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const entries: Array<[string, string]> = [];
  for (const [name, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!CHAT_VARIABLE_STORED_NAME_RE.test(name) || typeof entry !== "string") continue;
    entries.push([name, entry]);
    if (entries.length >= MAX_CHAT_VARIABLES) break;
  }
  return Object.fromEntries(entries);
}

/** Persist generation writes only while the saved value still matches its starting snapshot. */
export function mergeGeneratedChatMacroVariables(
  current: unknown,
  previous: Record<string, string>,
  generated: Record<string, string>,
): Record<string, string> {
  const merged = normalizeChatMacroVariables(current);
  for (const [name, value] of Object.entries(generated)) {
    const before = Object.hasOwn(previous, name) ? previous[name] : undefined;
    const saved = Object.hasOwn(merged, name) ? merged[name] : undefined;
    // A newer editor change (including removal/rename) wins over this request.
    if (value !== before && saved === before) {
      Object.defineProperty(merged, name, { value, enumerable: true, writable: true, configurable: true });
    }
  }
  // A regeneration starts by undoing its reply, which removes what that reply created.
  for (const [name, before] of Object.entries(previous)) {
    if (!Object.hasOwn(generated, name) && Object.hasOwn(merged, name) && merged[name] === before) delete merged[name];
  }
  return normalizeChatMacroVariables(merged);
}

/**
 * Names a preset defines through its stored variable values.
 *
 * Only the names matter to callers that need to know which names a preset owns
 * before the assembler has resolved their values.
 */
export function parsePresetVariableNames(rawVariableValues: unknown): string[] {
  if (typeof rawVariableValues !== "string" || !rawVariableValues.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(rawVariableValues);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
    return Object.keys(parsed as Record<string, unknown>);
  } catch {
    return [];
  }
}

/**
 * Evaluate `{{#if}}` blocks that were deferred because a preset owned their
 * operand, now that the assembler has merged the real values in.
 *
 * Deferral keeps a conditional from being decided off the chat's value while the
 * preset's is still pending; this is the other half of it. Uses the same token
 * as the conversation relocation deferral, which never overlaps: preset
 * variables do not apply in Conversation mode. Mutates the messages in place.
 */
export function decodeDeferredPresetConditionals(messages: Array<{ content: string }>, macroCtx: MacroContext): void {
  for (const message of messages) {
    if (!hasDeferredRelocationConditionals(message.content)) continue;
    message.content = message.content.replace(DEFERRED_RELOCATION_CONDITIONAL_TOKEN_RE, (_match, encoded: string) => {
      const payload = parseDeferredConditionalPayload(encoded);
      if (!payload) {
        logger.error("[prompt] Malformed deferred preset conditional token; dropping block");
        return "";
      }
      const selected = selectConditionalPayloadBranch(payload, macroCtx, { trimResult: false });
      return resolveMacros(selected, macroCtx, { trimResult: false });
    });
  }
}

/** Clone mutable macro maps for preview-only resolution that must discard variable writes. */
export function cloneMacroContextForPreview(macroCtx: MacroContext): MacroContext {
  return {
    ...macroCtx,
    variables: { ...macroCtx.variables },
    localVariables: { ...macroCtx.localVariables },
  };
}

/** Apply counts discovered while scanning lorebook content before resolving its macros. */
export function setLorebookEntryCounts(
  macroCtx: MacroContext,
  counts: Readonly<Record<string, number>> | undefined,
): void {
  macroCtx.lorebookEntryCounts = counts ? { ...counts } : {};
}

/** Resolve macros while discarding variable writes made by preview and scan-only paths. */
export function resolveMacrosForPreview(
  template: string,
  macroCtx: MacroContext,
  options?: ResolveMacroOptions,
): string {
  return resolveMacros(template, cloneMacroContextForPreview(macroCtx), options);
}

/**
 * `text` with each card ID macro that stands for a name (`{{<ID>}}`, `.name`, `.all`) replaced by the name
 * `macroCtx` has for that card. Nothing else is resolved.
 */
export function nameReferencedCards(text: string, macroCtx: MacroContext): string {
  const name = (names: Record<string, string> | undefined) => (match: string, id: string, selector?: string) => {
    const parsed = parseReferenceSelector(selector);
    const named = parsed === "card" || parsed === "name" || parsed === "all";
    return named && names && Object.hasOwn(names, id) ? names[id]! : match;
  };
  return text
    .replace(PERSONA_REFERENCE_ID_PATTERN, name(macroCtx.personaReferences))
    .replace(CHARACTER_REFERENCE_ID_PATTERN, name(macroCtx.characterReferences));
}

/** What a card ID's macros ask a prompt to add (#9907): every field, the profile fields, or no card (`.name`, `.field`). */
type ReferencedCardRequest = "all" | "card" | null;

/** Each card ID referenced by `pattern`'s macros, in first-mention order. A selector Marinara does not know is no reference. */
function collectReferenceMentions(sources: readonly string[], pattern: RegExp): Map<string, ReferencedCardRequest> {
  const mentions = new Map<string, ReferencedCardRequest>();
  for (const source of sources) {
    for (const match of source.matchAll(pattern)) {
      const selector = parseReferenceSelector(match[2]);
      if (selector === null) continue;
      const id = match[1]!;
      const asked = selector === "all" || selector === "card" ? selector : null;
      const previous = mentions.get(id) ?? null;
      mentions.set(id, previous === "all" || asked === "all" ? "all" : (previous ?? asked));
    }
  }
  return mentions;
}

/** A text whose `{{<ID>}}` macros add cards in an Individual group, with the responders whose turns read it. */
export type CardSource = { text: string; readers: PromptReaders };

/** How an Individual group's references add cards: each turn gets the cards its own text references (#9905). */
export type IndividualCardTurns = {
  /** The group's members, one turn each. */
  turnIds: readonly string[];
  sources: readonly CardSource[];
  /** The cards added so far, so a turn one already reaches gets no second copy. */
  added: ReadonlyMap<string, readonly ReferencedCardText[]>;
};

type CardCopy = { all: boolean; readers: PromptReaders };

/**
 * The copies of each referenced card that an Individual group's turns need: every field for the turns whose
 * text asks for `.all`, the profile fields for the other turns whose text references the card, and none for a
 * turn an added card already reaches or for a member's own turn, which has the card. A turn gets one copy at most.
 * ponytail: a turn that has a card's profile fields from an earlier pass keeps them when a later lorebook entry
 * asks for `.all`, as a Merged group does. Record each copy's fields and narrow its readers if that matters.
 */
function planIndividualCards(turns: IndividualCardTurns, pattern: RegExp): Map<string, CardCopy[]> {
  const asked = new Map<string, { all?: PromptReaders; card?: PromptReaders }>();
  for (const source of turns.sources) {
    for (const [id, request] of collectReferenceMentions([source.text], pattern)) {
      if (!request) continue;
      const requests = asked.get(id) ?? {};
      const previous = requests[request];
      requests[request] = previous === undefined ? source.readers : joinReaders(previous, source.readers);
      asked.set(id, requests);
    }
  }
  const plans = new Map<string, CardCopy[]>();
  for (const [id, { all = [], card = [] }] of asked) {
    const covered = referencedCardReaders(turns.added, id);
    const reach = (readers: PromptReaders) =>
      readersBeyond(readers, covered, turns.turnIds)?.filter((reader) => reader !== id) ?? null;
    const copies = [
      { all: true, readers: reach(all) },
      { all: false, readers: reach(readersBeyond(card, all, turns.turnIds)) },
    ].filter((copy) => copy.readers === null || copy.readers.length > 0);
    if (copies.length > 0) plans.set(id, copies);
  }
  return plans;
}

/** The copies of a referenced card to add: an Individual group's plan, or one copy every reader keeps. */
function cardCopies(
  id: string,
  mentions: ReadonlyMap<string, ReferencedCardRequest>,
  plans: ReadonlyMap<string, CardCopy[]> | null,
): CardCopy[] {
  if (plans) return plans.get(id) ?? [];
  const request = mentions.get(id);
  return request ? [{ all: request === "all", readers: null }] : [];
}

/** A `{{<ID>}}` card's block, with the Individual turns it is for. */
export type ReferencedCardBlock = {
  id: string;
  content: string;
  readers: PromptReaders;
  profile: CharacterMacroProfile;
};

/** One block per text: copies that come out the same, such as a card with no `.all` fields, reach their turns as one. */
function referencedCardBlocks(
  id: string,
  profile: CharacterMacroProfile,
  copies: readonly CardCopy[],
  build: (all: boolean) => string,
): ReferencedCardBlock[] {
  const blocks: ReferencedCardBlock[] = [];
  for (const copy of copies) {
    const content = build(copy.all);
    const same = blocks.find((block) => block.content === content);
    if (same) same.readers = joinReaders(same.readers, copy.readers);
    else blocks.push({ id, content, readers: copy.readers, profile });
  }
  return blocks;
}

/** Each member's own card text, which only that member's Individual turn reads (#9905). */
export async function memberCardSources(db: DB, memberIds: readonly string[], chatId: string): Promise<CardSource[]> {
  const characters = createCharactersStorage(db);
  const rows = await Promise.all(memberIds.map((id) => characters.getById(id, chatId)));
  return memberIds.flatMap((id, index) => {
    const data = parseCharacterData(rows[index]?.data);
    if (!data) return [];
    const texts = [...referencedCharacterSourceFields(data), ...Object.values(referencedCharacterProfile(data))];
    return texts.filter((text) => text.includes("{{")).map((text) => ({ text, readers: [id] }));
  });
}

export function extractPersonaReferenceIds(sources: readonly string[], excludeIds?: ReadonlySet<string>): string[] {
  return [...collectReferenceMentions(sources, PERSONA_REFERENCE_ID_PATTERN).keys()]
    .filter((id) => !excludeIds?.has(id))
    .slice(0, MAX_REFERENCED_PERSONAS);
}

function referencedCharacterSourceFields(data: CharacterData): string[] {
  const depthPrompt = data.extensions?.depth_prompt?.prompt;
  const convoBehavior = data.extensions?.convoBehavior?.instruction;
  return [
    data.description,
    data.personality,
    data.scenario,
    data.system_prompt,
    data.post_history_instructions,
    data.extensions?.backstory,
    data.extensions?.appearance,
    data.extensions?.publicFace,
    depthPrompt,
    data.extensions?.aboutMe,
    convoBehavior,
  ].filter((value): value is string => typeof value === "string" && value.length > 0);
}

function referencedCharacterProfile(data: CharacterData): CharacterMacroProfile {
  return {
    name: data.name || "Character",
    phoneticName: data.extensions?.phoneticName ?? "",
    description: data.description ?? "",
    personality: data.personality ?? "",
    backstory: data.extensions?.backstory ?? "",
    appearance: data.extensions?.appearance ?? "",
    outfit: activeWardrobeOutfitText(data),
    publicFace: data.extensions?.publicFace ?? "",
    scenario: data.scenario ?? "",
    example: data.mes_example ?? "",
    systemPrompt: data.system_prompt ?? "",
    postHistoryInstructions: data.post_history_instructions ?? "",
  };
}

/**
 * A referenced card's macros read as that card, and a bracketed group block repeats for it alone, as for a field
 * selector. `{{group}}` still lists the roster.
 */
function referencedCharacterMacroContext(macroCtx: MacroContext, data: CharacterData): MacroContext {
  const profile = referencedCharacterProfile(data);
  return { ...scopePromptMacroContextToCharacter(macroCtx, profile), characterProfiles: [profile] };
}

function clipReferencedText(value: string, limit: number): string {
  return value.length <= limit ? value : value.slice(0, limit);
}

function referencedLorebookBlock(lorebookScan: LorebookScanResult | null, wrapFormat: WrapFormat): string[] {
  const content = clipReferencedText(
    (lorebookScan?.activatedEntries ?? [])
      .map((entry) => entry.content.trim())
      .filter(Boolean)
      .join("\n\n"),
    MAX_REFERENCED_LOREBOOK_CHARS,
  );
  return content
    ? [wrapContent(sanitizePromptLeaf(content, wrapFormat), "attached_lorebook_context", wrapFormat, 2)]
    : [];
}

function resolveReferencedField(value: string, macroCtx: MacroContext, wrapFormat: WrapFormat): string {
  const resolved = resolveMacrosForPreview(
    clipReferencedText(stripMacroComments(value), MAX_REFERENCED_FIELD_CHARS),
    macroCtx,
    { trimResult: false },
  ).trim();
  return resolved ? sanitizePromptLeaf(resolved, wrapFormat) : "";
}

/** The fields only `{{<ID>.all}}` adds: the card's instructions, Conversation fields and metadata (#9906). */
function allReferencedCharacterFields(
  data: CharacterData,
  poolsLive = false,
): Array<{ label: string; value: string | undefined }> {
  const trackerDefaults = Array.isArray(data.extensions?.trackerCustomFieldDefaults)
    ? data.extensions.trackerCustomFieldDefaults
        .filter((field) => field?.name?.trim() && field?.value?.trim())
        .map((field) => `${field.name}: ${field.value}`)
        .join("\n")
    : "";
  return [
    { label: "creator", value: data.creator },
    { label: "character_version", value: data.character_version },
    { label: "system_prompt", value: data.system_prompt },
    { label: "post_history_instructions", value: data.post_history_instructions },
    { label: "depth_prompt", value: data.extensions?.depth_prompt?.prompt },
    { label: "about_me", value: data.extensions?.aboutMe },
    { label: "conversation_behavior", value: data.extensions?.convoBehavior?.instruction ?? "" },
    { label: "tags", value: data.tags?.join(", ") },
    {
      label: "rpg_attributes",
      // The Character Tracker's live pool values replace the card's, so a stale HP never sits next to them (#10480).
      value: formatRpgStatsForPrompt(data.extensions?.rpgStats as RPGStatsConfig | undefined, { pools: !poolsLive }),
    },
    { label: "tracker_defaults", value: trackerDefaults },
  ];
}

function buildReferencedCharacterFields(
  id: string,
  data: CharacterData,
  macroCtx: MacroContext,
  wrapFormat: WrapFormat,
  lorebookScan: LorebookScanResult | null,
  all: boolean,
  liveCharacterPoolKeys?: ReadonlySet<string>,
): string {
  const scopedContext = referencedCharacterMacroContext(macroCtx, data);
  // A bare reference adds the profile fields the docs list; the rest are for running the card, not knowing it.
  const fields = [
    { label: "character_id", value: id },
    { label: "name", value: data.name },
    { label: "description", value: data.description },
    { label: "personality", value: data.personality },
    { label: "backstory", value: data.extensions?.backstory },
    { label: "appearance", value: data.extensions?.appearance },
    { label: "scenario", value: data.scenario },
    { label: "example_dialogue", value: data.mes_example },
    ...(all ? allReferencedCharacterFields(data, characterHasLivePools(liveCharacterPoolKeys, id, data.name)) : []),
  ].flatMap(({ label, value }) => {
    if (typeof value !== "string" || !value.trim()) return [];
    const content = resolveReferencedField(value, scopedContext, wrapFormat);
    return content ? [wrapContent(content, label, wrapFormat, 2)] : [];
  });

  fields.push(...referencedLorebookBlock(lorebookScan, wrapFormat));

  return wrapContent(fields.join("\n"), "referenced_character", wrapFormat, 1);
}

function referencedPersonaProfile(persona: StoredPersonaFields): CharacterMacroProfile {
  return {
    name: persona.name || "User",
    phoneticName: persona.phoneticName ?? "",
    description: persona.description ?? "",
    personality: persona.personality ?? "",
    backstory: persona.backstory ?? "",
    appearance: persona.appearance ?? "",
    publicFace: persona.publicFace ?? "",
    scenario: persona.scenario ?? "",
    example: persona.mesExample ?? "",
  };
}

function referencedPersonaMacroContext(macroCtx: MacroContext, persona: StoredPersonaFields): MacroContext {
  const { name, ...personaFields } = referencedPersonaProfile(persona);
  return { ...macroCtx, user: name, userPhonetic: persona.phoneticName || name, personaFields };
}

function buildReferencedPersonaFields(
  id: string,
  persona: StoredPersonaFields,
  macroCtx: MacroContext,
  wrapFormat: WrapFormat,
  lorebookScan: LorebookScanResult | null,
  all: boolean,
): string {
  const scopedContext = referencedPersonaMacroContext(macroCtx, persona);
  const fields = [
    { label: "persona_id", value: id },
    { label: "name", value: persona.name },
    { label: "description", value: persona.description },
    { label: "personality", value: persona.personality },
    { label: "backstory", value: persona.backstory },
    { label: "appearance", value: persona.appearance },
    { label: "scenario", value: persona.scenario },
    // Only `{{persona-<ID>.all}}` adds these (#9906).
    ...(all
      ? [
          { label: "example_dialogue", value: persona.mesExample },
          { label: "creator", value: persona.creator },
          // The flat row read a missing version as "1.0"; keep that for the macro.
          { label: "persona_version", value: persona.version || "1.0" },
          { label: "about_me", value: persona.aboutMe },
        ]
      : []),
  ].flatMap(({ label, value }) => {
    if (typeof value !== "string" || !value.trim()) return [];
    const content = resolveReferencedField(value, scopedContext, wrapFormat);
    return content ? [wrapContent(content, label, wrapFormat, 2)] : [];
  });

  fields.push(...referencedLorebookBlock(lorebookScan, wrapFormat));

  return wrapContent(fields.join("\n"), "referenced_persona", wrapFormat, 1);
}

export async function buildReferencedPersonaContext(input: {
  db: DB;
  activePersonaId?: string | null;
  sources: readonly string[];
  chatMessages: Array<{ role: string; content: string }>;
  macroCtx: MacroContext;
  wrapFormat: WrapFormat;
  chatId: string;
  gameState?: Record<string, unknown> | null;
  generationTriggers?: string[];
  includeLorebooks?: boolean;
  excludedLorebookIds?: string[];
  excludedLorebookSourceAgentIds?: string[];
  /** #9999: a regenerate's swipe override (see SwipeOverride). */
  swipeOverride?: SwipeOverride;
  knownPersonaIds?: string[];
  maxReferences?: number;
  /** In an Individual group, which texts add a card to which turns; see buildReferencedCharacterContext. */
  cardTurns?: IndividualCardTurns;
}): Promise<{
  content: string;
  references: Record<string, string>;
  profiles: Record<string, CharacterMacroProfile>;
  /** Each added card's own block, by persona ID. */
  blocks: ReferencedCardBlock[];
}> {
  const characters = createCharactersStorage(input.db);
  const sources = [...input.sources, ...input.chatMessages.map((message) => message.content)];

  const knownPersonaIds = new Set(input.knownPersonaIds ?? []);
  const mentions = collectReferenceMentions(sources, PERSONA_REFERENCE_ID_PATTERN);
  // Every referenced persona gets its name and fields; the cap only limits which cards are added, as for characters.
  const candidateIds = [...mentions.keys()].filter((id) => !knownPersonaIds.has(id));
  const referencedIds = candidateIds.filter((id) => id !== input.activePersonaId);
  const referencedRows = await Promise.all(
    referencedIds.map((id) => characters.getPersona(id, input.chatId).then(personaFieldsOrNull)),
  );
  const referenced = referencedIds.flatMap((id, index) => {
    const persona = referencedRows[index];
    return persona ? [{ id, persona }] : [];
  });
  const activeReferenced = !!input.activePersonaId && candidateIds.includes(input.activePersonaId);
  const references = Object.fromEntries([
    ...(activeReferenced ? [[input.activePersonaId!, input.macroCtx.user] as const] : []),
    ...referenced.map(({ id, persona }) => [id, persona.name || "User"] as const),
  ]);
  // `{{persona-<ID>.field}}` reads these; the active persona's are the ones this chat uses.
  const profiles: Record<string, CharacterMacroProfile> = Object.fromEntries([
    ...(activeReferenced
      ? [
          [
            input.activePersonaId!,
            { ...input.macroCtx.personaFields, name: input.macroCtx.user, phoneticName: input.macroCtx.userPhonetic },
          ] as const,
        ]
      : []),
    ...referenced.map(({ id, persona }) => [id, referencedPersonaProfile(persona)] as const),
  ]);
  const plans = input.cardTurns ? planIndividualCards(input.cardTurns, PERSONA_REFERENCE_ID_PATTERN) : null;
  // Only a new card takes a slot; more turns for a card an earlier pass added take none.
  let slots = Math.max(0, input.maxReferences ?? MAX_REFERENCED_PERSONAS);
  const carded = referenced.filter(
    ({ id }) => cardCopies(id, mentions, plans).length > 0 && (input.cardTurns?.added.has(id) || slots-- > 0),
  );
  if (carded.length === 0) return { content: "", references, profiles, blocks: [] };

  const macroCtx = {
    ...input.macroCtx,
    personaReferences: {
      ...(input.macroCtx.personaReferences ?? {}),
      ...references,
    },
    personaReferenceProfiles: { ...(input.macroCtx.personaReferenceProfiles ?? {}), ...profiles },
  };
  const lorebooks = createLorebooksStorage(input.db);
  if (carded.some(({ persona }) => /\{\{\s*lorebooksize::/iu.test(JSON.stringify(persona) ?? ""))) {
    try {
      setLorebookEntryCounts(macroCtx, await lorebooks.countAllEntriesByLorebook());
    } catch (err) {
      logger.warn(err, "Failed to load lorebook entry counts for referenced personas; using empty counts");
      setLorebookEntryCounts(macroCtx, undefined);
    }
  }
  const allLorebooks = (await lorebooks.list()) as unknown as Array<{
    id: string;
    personaId?: string | null;
    personaIds?: string[];
  }>;
  const excludedByRequest = new Set(input.excludedLorebookIds ?? []);
  const scanMessages = input.chatMessages.map((message) => ({
    ...message,
    content: resolveMacrosForPreview(message.content, macroCtx, { trimResult: false }),
  }));
  const blocks: ReferencedCardBlock[] = [];

  for (const { id, persona } of carded) {
    const attachedIds = new Set(
      allLorebooks.filter((book) => book.personaId === id || book.personaIds?.includes(id)).map((book) => book.id),
    );
    const excludedLorebookIds = allLorebooks
      .filter((book) => !attachedIds.has(book.id) || excludedByRequest.has(book.id))
      .map((book) => book.id);
    const scopedContext = referencedPersonaMacroContext(macroCtx, persona);
    const lorebookScan =
      input.includeLorebooks !== false && attachedIds.size > 0
        ? await processLorebooks(input.db, scanMessages, input.gameState, {
            chatId: input.chatId,
            characterIds: [],
            personaId: id,
            activeLorebookIds: [],
            excludedLorebookIds,
            excludedSourceAgentIds: input.excludedLorebookSourceAgentIds,
            swipeOverride: input.swipeOverride,
            previewOnly: true,
            generationTriggers: input.generationTriggers,
            resolveContent: (value, lorebookEntryCounts) => {
              setLorebookEntryCounts(scopedContext, lorebookEntryCounts);
              return resolveMacrosForPreview(value, scopedContext);
            },
          })
        : null;
    blocks.push(
      ...referencedCardBlocks(id, referencedPersonaProfile(persona), cardCopies(id, mentions, plans), (all) =>
        buildReferencedPersonaFields(id, persona, macroCtx, input.wrapFormat, lorebookScan, all),
      ),
    );
  }

  return {
    content: wrapContent(blocks.map((block) => block.content).join("\n"), "referenced_personas", input.wrapFormat),
    references,
    profiles,
    blocks,
  };
}

export async function buildReferencedCharacterContext(input: {
  db: DB;
  activeCharacterIds: string[];
  /**
   * Characters whose card every reader of this prompt already has, so they get no second copy (#6924).
   * Defaults to `activeCharacterIds`. An Individual group turn has only its own card, so it passes none (#9905).
   */
  cardHolderIds?: readonly string[];
  /**
   * In an Individual group, which texts add a card to which members' turns (#9905). A reference adds the card,
   * a member's or an outside character's, to exactly the turns that read its text and chooses its fields there:
   * a member's own card adds it to that member's turn, a lorebook entry limited to some characters to theirs, a
   * message hidden from some characters to the others', and shared text to every turn. Each block names its
   * readers, so scoping leaves it out of the other turns.
   */
  cardTurns?: IndividualCardTurns;
  sources: readonly string[];
  chatMessages: Array<{ role: string; content: string }>;
  macroCtx: MacroContext;
  wrapFormat: WrapFormat;
  chatId: string;
  gameState?: Record<string, unknown> | null;
  generationTriggers?: string[];
  includeLorebooks?: boolean;
  excludedLorebookIds?: string[];
  excludedLorebookSourceAgentIds?: string[];
  /** #9999: a regenerate's swipe override (see SwipeOverride). */
  swipeOverride?: SwipeOverride;
  maxReferences?: number;
  /** Only the names: no card text and no lorebook scan. */
  namesOnly?: boolean;
  /** Characters the Character Tracker holds live pool values for (#10480). */
  liveCharacterPoolKeys?: ReadonlySet<string>;
}): Promise<{
  content: string;
  references: Record<string, string>;
  profiles: Record<string, CharacterMacroProfile>;
  /** Each added card's own block, so a prompt can tell whose card it is. */
  blocks: ReferencedCardBlock[];
}> {
  const characters = createCharactersStorage(input.db);
  const activeIds = new Set(input.activeCharacterIds);
  const cardHolderIds = new Set(input.cardHolderIds ?? input.activeCharacterIds);
  const sources = [...input.sources, ...input.chatMessages.map((message) => message.content)];

  const activeCards = new Map<string, CharacterData>();
  const activeRows = await Promise.all([...activeIds].map((id) => characters.getById(id, input.chatId)));
  [...activeIds].forEach((id, index) => {
    const data = parseCharacterData(activeRows[index]?.data);
    if (!data) return;
    activeCards.set(id, data);
    sources.push(...referencedCharacterSourceFields(data));
  });

  // Every referenced ID gets a name in every mode; the cap only limits which cards are added (#6956).
  const mentions = collectReferenceMentions(sources, CHARACTER_REFERENCE_ID_PATTERN);
  const outsideIds = [...mentions.keys()].filter((id) => !activeIds.has(id));
  const outsideRows = await Promise.all(outsideIds.map((id) => characters.getById(id, input.chatId)));
  const outsideCards = new Map(
    outsideIds.flatMap((id, index) => {
      const data = parseCharacterData(outsideRows[index]?.data);
      return data ? [[id, data] as const] : [];
    }),
  );
  const mentioned = [...mentions.keys()].flatMap((id) => {
    const data = activeCards.get(id) ?? outsideCards.get(id);
    return data ? [{ id, data }] : [];
  });
  const plans = input.cardTurns ? planIndividualCards(input.cardTurns, CHARACTER_REFERENCE_ID_PATTERN) : null;
  // A character whose card is already in the prompt still resolves to its name, with no second copy (#6924).
  const copiesOf = (id: string) => (cardHolderIds.has(id) ? [] : cardCopies(id, mentions, plans));
  // Only a new card takes a slot; more turns for a card an earlier pass added take none.
  let slots = input.namesOnly ? 0 : Math.max(0, input.maxReferences ?? MAX_REFERENCED_CHARACTERS);
  const referenced = mentioned.filter(
    ({ id }) => copiesOf(id).length > 0 && (input.cardTurns?.added.has(id) || slots-- > 0),
  );
  const references = Object.fromEntries([
    ...mentioned.filter(({ id }) => activeCards.has(id)).map(({ id, data }) => [id, data.name || "Character"] as const),
    ...mentioned
      .filter(({ id }) => !activeCards.has(id))
      .map(({ id, data }) => [id, data.name || "Character"] as const),
  ]);
  const profiles = Object.fromEntries(mentioned.map(({ id, data }) => [id, referencedCharacterProfile(data)] as const));
  if (referenced.length === 0 || input.namesOnly) return { content: "", references, profiles, blocks: [] };

  const macroCtx = {
    ...input.macroCtx,
    characterReferences: {
      ...Object.fromEntries([...activeCards].map(([id, data]) => [id, data.name || "Character"])),
      ...references,
    },
    characterReferenceProfiles: {
      ...Object.fromEntries([...activeCards].map(([id, data]) => [id, referencedCharacterProfile(data)])),
      ...profiles,
    },
  };
  const lorebooks = createLorebooksStorage(input.db);
  if (referenced.some(({ data }) => /\{\{\s*lorebooksize::/iu.test(JSON.stringify(data) ?? ""))) {
    try {
      setLorebookEntryCounts(macroCtx, await lorebooks.countAllEntriesByLorebook());
    } catch (err) {
      logger.warn(err, "Failed to load lorebook entry counts for referenced characters; using empty counts");
      setLorebookEntryCounts(macroCtx, undefined);
    }
  }
  const allLorebooks = (await lorebooks.list()) as unknown as Array<{
    id: string;
    characterId?: string | null;
    characterIds?: string[];
  }>;
  const excludedByRequest = new Set(input.excludedLorebookIds ?? []);
  const scanMessages = input.chatMessages.map((message) => ({
    ...message,
    content: resolveMacrosForPreview(message.content, macroCtx, { trimResult: false }),
  }));
  const blocks: ReferencedCardBlock[] = [];

  for (const { id, data } of referenced) {
    const attachedIds = new Set(
      allLorebooks.filter((book) => book.characterId === id || book.characterIds?.includes(id)).map((book) => book.id),
    );
    const excludedLorebookIds = allLorebooks
      .filter((book) => !attachedIds.has(book.id) || excludedByRequest.has(book.id))
      .map((book) => book.id);
    const scopedContext = referencedCharacterMacroContext(macroCtx, data);
    const lorebookScan =
      input.includeLorebooks !== false && attachedIds.size > 0
        ? await processLorebooks(input.db, scanMessages, input.gameState, {
            chatId: input.chatId,
            characterIds: [id],
            activeLorebookIds: [],
            excludedLorebookIds,
            excludedSourceAgentIds: input.excludedLorebookSourceAgentIds,
            swipeOverride: input.swipeOverride,
            previewOnly: true,
            generationTriggers: input.generationTriggers,
            resolveContent: (value, lorebookEntryCounts) => {
              setLorebookEntryCounts(scopedContext, lorebookEntryCounts);
              return resolveMacrosForPreview(value, scopedContext);
            },
          })
        : null;
    blocks.push(
      ...referencedCardBlocks(id, referencedCharacterProfile(data), copiesOf(id), (all) =>
        buildReferencedCharacterFields(
          id,
          data,
          macroCtx,
          input.wrapFormat,
          lorebookScan,
          all,
          input.liveCharacterPoolKeys,
        ),
      ),
    );
  }

  return {
    content: wrapContent(blocks.map((block) => block.content).join("\n"), "referenced_characters", input.wrapFormat),
    references,
    profiles,
    blocks,
  };
}

export function resolveMacrosWithVariableSnapshot(
  template: string,
  macroCtx: MacroContext,
  options?: ResolveMacroOptions,
): MacroResolutionTransaction {
  const before = { ...macroCtx.variables };
  const localBefore = { ...macroCtx.localVariables };
  const content = resolveMacros(template, macroCtx, options);
  let settled = false;

  const rollback = () => {
    if (settled) return;
    macroCtx.variables = before;
    const localVariables = (macroCtx.localVariables ??= {});
    for (const key of Object.keys(localVariables)) delete localVariables[key];
    Object.assign(localVariables, localBefore);
    settled = true;
  };

  const commit = () => {
    settled = true;
  };

  return { content, commit, rollback };
}

function timestampToMillis(value: string | Date | null | undefined): number | null {
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isFinite(time) ? time : null;
  }
  if (typeof value !== "string" || !value.trim()) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function formatDurationPart(value: number, unit: string): string {
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

export function formatPromptIdleDuration(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  if (totalSeconds < 60) return formatDurationPart(totalSeconds, "second");

  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) return formatDurationPart(totalMinutes, "minute");

  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (totalHours < 24) {
    return minutes > 0
      ? `${formatDurationPart(totalHours, "hour")} ${formatDurationPart(minutes, "minute")}`
      : formatDurationPart(totalHours, "hour");
  }

  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  return hours > 0
    ? `${formatDurationPart(days, "day")} ${formatDurationPart(hours, "hour")}`
    : formatDurationPart(days, "day");
}

export function resolvePromptIdleDuration(
  messages: readonly PromptMacroActivityMessage[],
  options: { excludeMessageId?: string | null; now?: Date } = {},
): string {
  const excludeMessageId = options.excludeMessageId?.trim() || null;
  let latestTimestamp: number | null = null;

  for (const message of messages) {
    if (excludeMessageId && message.id === excludeMessageId) continue;
    const createdAt = timestampToMillis(message.createdAt);
    const updatedAt = timestampToMillis(message.updatedAt);
    const timestamp =
      createdAt !== null && updatedAt !== null ? Math.max(createdAt, updatedAt) : (createdAt ?? updatedAt);
    if (timestamp === null) continue;
    if (latestTimestamp === null || timestamp > latestTimestamp) latestTimestamp = timestamp;
  }

  if (latestTimestamp === null) return formatPromptIdleDuration(0);
  return formatPromptIdleDuration((options.now ?? new Date()).getTime() - latestTimestamp);
}

export function resolvePromptLastGenerationType(input: {
  autonomous?: unknown;
  attachments?: unknown;
  generationGuide?: unknown;
  generationGuideSource?: unknown;
  impersonate?: unknown;
  regenerateMessageId?: unknown;
  turnGameBots?: unknown;
  userMessage?: unknown;
}): string {
  if (input.impersonate === true) return "impersonate";
  if (typeof input.regenerateMessageId === "string" && input.regenerateMessageId.trim()) return "regenerate";
  if (input.turnGameBots === true) return "turn_game";
  if (input.autonomous === true) return "autonomous";
  if (typeof input.generationGuide === "string" && input.generationGuide.trim()) {
    const source =
      typeof input.generationGuideSource === "string" && input.generationGuideSource.trim()
        ? input.generationGuideSource.trim()
        : "guided";
    return source === "narrator" ? "guided" : source;
  }

  const hasUserMessage = typeof input.userMessage === "string" && input.userMessage.trim().length > 0;
  const hasAttachments = Array.isArray(input.attachments) && input.attachments.length > 0;
  return hasUserMessage || hasAttachments ? "normal" : "continue";
}

export type PromptDepthEntry = {
  content: string;
  role: "system" | "user" | "assistant";
  depth: number;
};

function parseCharacterData(raw: unknown): CharacterData | null {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      return JSON.parse(raw) as CharacterData;
    } catch {
      return null;
    }
  }
  if (typeof raw === "object") return raw as CharacterData;
  return null;
}

export async function resolveCharacterMacroData(
  db: DB,
  characterIds: string[],
  chatId?: string,
): Promise<CharacterMacroData> {
  if (characterIds.length === 0)
    return { names: [], phoneticNames: [], profiles: [], profilesById: new Map(), unreadableIds: new Set() };

  const chars = createCharactersStorage(db);
  const names: string[] = [];
  const phoneticNames: string[] = [];
  const profiles: CharacterMacroData["profiles"] = [];
  const profilesById = new Map<string, CharacterMacroProfile>();
  const unreadableIds = new Set<string>();
  let primaryFields: CharacterMacroData["primaryFields"] | undefined;

  for (const id of characterIds) {
    const row = await chars.getById(id, chatId);
    const data = parseCharacterData(row?.data);
    if (!data) {
      if (row) unreadableIds.add(id);
      continue;
    }

    if (data.name) names.push(data.name);
    const phoneticName =
      typeof data.extensions?.phoneticName === "string" && data.extensions.phoneticName.trim()
        ? data.extensions.phoneticName.trim()
        : "";
    phoneticNames.push(phoneticName || data.name || "Character");

    const description = data.description ?? "";
    const profile = {
      name: data.name ?? "Character",
      phoneticName,
      description,
      personality: data.personality ?? "",
      backstory: data.extensions?.backstory ?? "",
      appearance: data.extensions?.appearance ?? "",
      outfit: activeWardrobeOutfitText(data),
      publicFace: data.extensions?.publicFace ?? "",
      scenario: data.scenario ?? "",
      example: data.mes_example ?? "",
      systemPrompt: data.system_prompt ?? "",
      postHistoryInstructions: data.post_history_instructions ?? "",
    };

    profiles.push(profile);
    profilesById.set(id, profile);

    if (!primaryFields) {
      primaryFields = {
        phoneticName: profile.phoneticName,
        description: profile.description,
        personality: profile.personality,
        backstory: profile.backstory,
        appearance: profile.appearance,
        outfit: profile.outfit,
        publicFace: profile.publicFace,
        scenario: profile.scenario,
        example: profile.example,
        systemPrompt: profile.systemPrompt,
        postHistoryInstructions: profile.postHistoryInstructions,
      };
    }
  }

  return { names, phoneticNames, profiles, profilesById, unreadableIds, primaryFields };
}

/** What `{{include::...}}` reads (#6912), loaded only when one of `sources` uses it. */
export async function loadLorebookIncludesFor(
  db: DB,
  chatId: string | undefined,
  sources: readonly string[],
  swipeOverride?: SwipeOverride,
): Promise<LorebookIncludeSource | undefined> {
  if (!sources.some(usesLorebookIncludes)) return undefined;
  try {
    return await loadLorebookIncludes(db, chatId, {
      expand: (source) => sources.forEach((text) => expandLorebookIncludes(text, source)),
      swipeOverride,
    });
  } catch (err) {
    logger.warn(err, "Failed to load lorebooks for include macros; leaving them as written");
    return undefined;
  }
}

export async function buildPromptMacroContext(input: BuildPromptMacroContextInput): Promise<MacroContext> {
  const characterMacroData = await resolveCharacterMacroData(input.db, input.characterIds, input.chatId);
  const groupCharacterMacroData = input.groupCharacterIds
    ? await resolveCharacterMacroData(input.db, input.groupCharacterIds, input.chatId)
    : characterMacroData;
  const chat = input.chatId && input.db ? await createChatsStorage(input.db).getById(input.chatId) : null;
  // Only the names cross into the full roster: inactive profiles must not enter
  // grouped card expansion, reference discovery, or lorebook macro sources.
  // Game callers supply the party scope, including legacy sessions whose chat row was not mirrored.
  const rosterIds =
    chat?.mode === "game"
      ? (input.groupCharacterIds ?? input.characterIds)
      : chat?.characterIds !== undefined
        ? parseCharacterIds(chat.characterIds)
        : input.characterIds;
  const rosterNames =
    rosterIds.length === input.characterIds.length && rosterIds.every((id, index) => id === input.characterIds[index])
      ? characterMacroData.names
      : (await resolveCharacterMacroData(input.db, rosterIds, input.chatId)).names;
  const variables = input.variables ?? {};

  let lorebookEntryCounts: Record<string, number> = {};
  const macroSources = [
    ...(input.macroSources ?? []),
    ...Object.values(variables),
    ...personaScanValues(input.personaFields),
    ...characterMacroData.profiles.flatMap((profile) => Object.values(profile)),
    ...groupCharacterMacroData.profiles.flatMap((profile) => Object.values(profile)),
    input.personaDescription ?? "",
    input.groupScenarioOverrideText ?? "",
    input.lastInput ?? "",
  ];
  if (macroSources.some((source) => /\{\{\s*lorebooksize::/iu.test(source))) {
    try {
      lorebookEntryCounts = await createLorebooksStorage(input.db).countAllEntriesByLorebook();
    } catch (err) {
      logger.warn(err, "Failed to load lorebook entry counts; using empty counts");
      // If the count fails, continue with empty counts — {{lorebooksize::ID}} resolves to 0.
    }
  }
  const lorebookIncludes = await loadLorebookIncludesFor(input.db, input.chatId, macroSources, input.swipeOverride);

  const macroCtx: MacroContext = {
    user: input.personaName || "User",
    userPhonetic: input.personaPhoneticName || input.personaFields?.phoneticName || input.personaName || "User",
    char: characterMacroData.names[0] || "Character",
    charPhonetic: characterMacroData.phoneticNames[0] || characterMacroData.names[0] || "Character",
    characters: rosterNames,
    groupCharacters: groupCharacterMacroData.names,
    characterProfiles: characterMacroData.profiles,
    variables,
    localVariables: input.localVariables,
    lastInput: input.lastInput,
    chatId: input.chatId,
    model: input.model,
    reasoning: input.reasoning,
    lastGenerationType: input.lastGenerationType,
    idleDuration: input.idleDuration,
    timeZone: input.timeZone,
    worldState:
      input.worldState !== undefined
        ? input.worldState
        : input.chatId && input.db
          ? await createGameStateStorage(input.db).getForGeneration(input.chatId)
          : null,
    lorebookEntryCounts,
    ...(lorebookIncludes ? { lorebookIncludes } : {}),
    characterFields: {
      ...(characterMacroData.primaryFields ?? {}),
      ...(input.groupScenarioOverrideText ? { scenario: input.groupScenarioOverrideText } : {}),
    },
    personaFields: {
      description: input.personaDescription ?? "",
      ...(input.personaFields ?? {}),
    },
  };
  if (input.nameCharacterReferences) {
    const named = await buildReferencedCharacterContext({
      db: input.db,
      activeCharacterIds: input.groupCharacterIds ?? input.characterIds,
      sources: macroSources,
      chatMessages: [],
      macroCtx,
      wrapFormat: "none",
      chatId: input.chatId ?? "",
      namesOnly: true,
    });
    macroCtx.characterReferences = named.references;
    macroCtx.characterReferenceProfiles = named.profiles;
  }
  return macroCtx;
}

function characterFieldsFromProfile(profile: CharacterMacroProfile): NonNullable<MacroContext["characterFields"]> {
  return {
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
  };
}

/**
 * Scope otherwise shared prompt macros to the character whose provider request
 * is about to run. This is used by the final prompt pass so late injections
 * resolve {{char}} and card-field macros against the actual responder.
 */
export function scopePromptMacroContextToCharacter(
  macroCtx: MacroContext,
  profile: CharacterMacroProfile,
): MacroContext {
  return {
    ...macroCtx,
    char: profile.name,
    charPhonetic: profile.phoneticName || profile.name,
    characterFields: characterFieldsFromProfile(profile),
  };
}

/**
 * Resolve the Chat Summary. A merged group reply may voice any of `readers` (#7252), so a section that
 * depends on the character is resolved for each reader who gets it and marked with who knows it, as
 * Advanced Memory does. Text outside every condition resolves once, as before, `{{char}}` included.
 * Sections no reader gets, such as narrator-only ones, are left out.
 */
export function resolveChatSummaryMacros(
  summary: string,
  macroCtx: MacroContext,
  options?: ResolveMacroOptions,
  readers?: readonly CharacterMacroProfile[],
): string {
  // A section for someone who is not replying leaves no empty line: its line breaks go with it.
  summary = attachConditionalLineBreaks(summary);
  // ponytail: splitting a group block (`[` … `]`) at a condition would undo its per-character repeat, so a
  // summary with one keeps the single reading. Expand group blocks before scoping if that ever matters.
  if (!readers?.length || /^[ \t]*\[[ \t]*\r?$/mu.test(summary)) return resolveMacros(summary, macroCtx, options);
  const profiles = new Map(readers.map((profile) => [profile.name, profile]));
  const partOptions = { ...options, trimResult: false };
  // A top-level part with a condition is one scoping kept whole, such as a name mixed with a variable.
  const resolved = scopeCharacterSummary(summary, [...profiles.keys()], 0, (part, known, depth) => {
    if (depth === 0 && !/\{\{\s*#if\b/iu.test(part)) return resolveMacros(part, macroCtx, partOptions);
    const render = (name: string) =>
      resolveMacros(part, scopePromptMacroContextToCharacter(macroCtx, profiles.get(name)!), partOptions);
    const versions = known.map(render);
    // A part that already says who knows it, such as a private note's block (#10960), keeps that one label.
    const labelled = versions.filter((version) => version.trim());
    if (labelled.length > 0 && labelled.every(isKnownOnlyBlock)) return [...new Set(labelled)].join("");
    return markReaderVersions(known, profiles.size, (name) => versions[known.indexOf(name)]!);
  });
  return options?.trimResult === false ? resolved : resolved.trim();
}

/** Whether text is one `[Known only to …: …]` block and nothing else. */
function isKnownOnlyBlock(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.startsWith("[Known only to ") && trimmed.endsWith("]");
}

function macroContextForMessage(
  message: PromptMacroMessage,
  macroCtx: MacroContext,
  profilesById?: ReadonlyMap<string, CharacterMacroProfile>,
): MacroContext {
  const profile = message.characterId ? profilesById?.get(message.characterId) : undefined;
  if (!profile) return macroCtx;
  return scopePromptMacroContextToCharacter(macroCtx, profile);
}

export function resolvePromptMessageMacros<T extends PromptMacroMessage>(
  messages: T[],
  macroCtx: MacroContext,
  profilesById?: ReadonlyMap<string, CharacterMacroProfile>,
  options: ResolveMacroOptions = { trimResult: false },
): T[] {
  return messages.map((message) => {
    if (!message.content.includes("{{")) return message;

    const messageMacroCtx = macroContextForMessage(message, macroCtx, profilesById);
    const content = resolveMacros(
      message.content,
      {
        ...messageMacroCtx,
        variables: { ...messageMacroCtx.variables },
      },
      {
        trimResult: false,
        ...options,
        randomSeed: message.id ? `${message.id}:${message.content}` : options.randomSeed,
      },
    );
    return content === message.content ? message : { ...message, content };
  });
}

function normalizeDepthPrompt(
  value: unknown,
): { prompt: string; depth: number; role: PromptDepthEntry["role"] } | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const prompt = typeof raw.prompt === "string" ? raw.prompt.trim() : "";
  if (!prompt) return null;

  const rawDepth = Number(raw.depth ?? 4);
  const depth = Number.isFinite(rawDepth) ? Math.max(0, Math.floor(rawDepth)) : 4;
  const role = raw.role === "user" || raw.role === "assistant" || raw.role === "system" ? raw.role : "system";

  return { prompt, depth, role };
}

export async function collectCharacterDepthPromptEntries(
  db: DB,
  characterIds: string[],
  macroCtx: MacroContext,
  impersonatePublicFaces?: boolean,
  cardTexts?: PromptCardTexts,
): Promise<PromptDepthEntry[]> {
  if (characterIds.length === 0) return [];

  const chars = createCharactersStorage(db);
  const entries: PromptDepthEntry[] = [];

  for (const id of characterIds) {
    const row = await chars.getById(id, macroCtx.chatId);
    const data = parseCharacterData(row?.data);
    if (impersonatePublicFaceText(data, impersonatePublicFaces)) continue;
    const depthPrompt = normalizeDepthPrompt(data?.extensions?.depth_prompt);
    if (!depthPrompt) continue;

    const content = resolveMacros(depthPrompt.prompt, {
      ...macroCtx,
      char: data?.name ?? macroCtx.char,
      charPhonetic: data?.extensions?.phoneticName ?? macroCtx.charPhonetic,
      characterFields: {
        phoneticName: data?.extensions?.phoneticName ?? "",
        description: data?.description ?? "",
        personality: data?.personality ?? "",
        backstory: data?.extensions?.backstory ?? "",
        appearance: data?.extensions?.appearance ?? "",
        outfit: activeWardrobeOutfitText(data),
        publicFace: data?.extensions?.publicFace ?? "",
        scenario: data?.scenario ?? "",
        example: data?.mes_example ?? "",
        systemPrompt: data?.system_prompt ?? "",
        postHistoryInstructions: data?.post_history_instructions ?? "",
      },
    });

    if (content.trim()) {
      entries.push({ content, role: depthPrompt.role, depth: depthPrompt.depth });
      recordCardText(cardTexts?.injections, id, content);
      cardTexts?.depthPrompts.push({ characterId: id, content, depth: depthPrompt.depth });
    }
  }

  return entries;
}

export async function collectCharacterPostHistoryEntries(
  db: DB,
  characterIds: string[],
  macroCtx: MacroContext,
  wrapFormat: WrapFormat,
  onResolved?: (characterId: string, content: string) => void,
  impersonatePublicFaces?: boolean,
  cardTexts?: PromptCardTexts,
): Promise<PromptDepthEntry[]> {
  if (characterIds.length === 0) return [];

  const chars = createCharactersStorage(db);
  const entries: PromptDepthEntry[] = [];
  const multiCharacter = characterIds.length > 1;

  for (const id of characterIds) {
    const row = await chars.getById(id, macroCtx.chatId);
    const data = parseCharacterData(row?.data);
    const raw = stripMacroComments(data?.post_history_instructions ?? "").trim();
    if (!data || !raw || impersonatePublicFaceText(data, impersonatePublicFaces)) continue;

    const content = resolveMacros(raw, {
      ...macroCtx,
      char: data.name ?? macroCtx.char,
      charPhonetic: data.extensions?.phoneticName ?? macroCtx.charPhonetic,
      characterFields: {
        phoneticName: data.extensions?.phoneticName ?? "",
        description: data.description ?? "",
        personality: data.personality ?? "",
        backstory: data.extensions?.backstory ?? "",
        appearance: data.extensions?.appearance ?? "",
        outfit: activeWardrobeOutfitText(data),
        publicFace: data.extensions?.publicFace ?? "",
        scenario: data.scenario ?? "",
        example: data.mes_example ?? "",
        systemPrompt: data.system_prompt ?? "",
        postHistoryInstructions: data.post_history_instructions ?? "",
      },
    }).trim();

    onResolved?.(id, content);
    if (content) {
      const label = multiCharacter
        ? `${data.name ?? "Character"} post-history instructions`
        : "post-history instructions";
      const wrapped = wrapContent(sanitizePromptLeaf(content, wrapFormat), label, wrapFormat);
      entries.push({ content: wrapped, role: "user", depth: 0 });
      recordCardText(cardTexts?.injections, id, wrapped);
    }
  }

  return entries;
}

export async function collectCharacterAdvancedPromptEntries(
  db: DB,
  characterIds: string[],
  macroCtx: MacroContext,
  wrapFormat: WrapFormat,
  onPostHistoryResolved?: (characterId: string, content: string) => void,
  /** #9427: leave out the depth prompt and post-history instructions of a card that sends its Public Face. */
  impersonatePublicFaces?: boolean,
  cardTexts?: PromptCardTexts,
  /**
   * The whole active cast for `<current_wardrobe>` (an Individual turn scopes `characterIds` to the speaker).
   * `null` leaves the block out: the preset's Current Wardrobe marker places it, or hides it (#10283).
   */
  wardrobeCharacterIds: string[] | null = characterIds,
  /** The messages the lorebook scan reads; their last 2 bring up keyword-tagged outfits (#10176). */
  wardrobeScanMessages: ReadonlyArray<{ role: string; content: string }> = [],
): Promise<PromptDepthEntry[]> {
  const [depthEntries, postHistoryEntries, wardrobeEntries] = await Promise.all([
    collectCharacterDepthPromptEntries(db, characterIds, macroCtx, impersonatePublicFaces, cardTexts),
    collectCharacterPostHistoryEntries(
      db,
      characterIds,
      macroCtx,
      wrapFormat,
      onPostHistoryResolved,
      impersonatePublicFaces,
      cardTexts,
    ),
    wardrobeCharacterIds
      ? collectCurrentWardrobeEntries(db, wardrobeCharacterIds, macroCtx, wrapFormat, wardrobeScanMessages)
      : [],
  ]);
  return [...depthEntries, ...postHistoryEntries, ...wardrobeEntries];
}

/** `personaFields.wardrobeTriggers` back into candidates; anything malformed gives none. */
function parseTriggerCandidates(json: string | undefined): WardrobeTriggerCandidate[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is WardrobeTriggerCandidate =>
        !!entry &&
        typeof entry.name === "string" &&
        typeof entry.description === "string" &&
        Array.isArray(entry.keys) &&
        entry.keys.every((key: unknown) => typeof key === "string"),
    );
  } catch {
    return [];
  }
}

/**
 * `<current_wardrobe>` after the chat history (#10097): what this chat has each character and the user wear, so the
 * narrator doesn't keep describing the clothing an older Appearance line or reply mentions. Nothing when nothing is
 * worn. Cards come wardrobe-projected (`getById` with the chat), the user's lines from `personaFields`.
 * Built from the whole active cast and not recorded as card text, on purpose: what someone wears is visible to
 * everyone in the scene, so a character's Individual turn sees what the others wear too.
 * Outfits with keyword tags (#10176) that the last 2 scanned messages name follow as one group per person; with no
 * worn lines the block holds only those groups.
 */
export async function collectCurrentWardrobeEntries(
  db: DB,
  characterIds: string[],
  macroCtx: MacroContext,
  wrapFormat: WrapFormat,
  scanMessages: ReadonlyArray<{ role: string; content: string }> = [],
): Promise<PromptDepthEntry[]> {
  const content = wrapContent(
    await currentWardrobeText(db, characterIds, macroCtx, wrapFormat, scanMessages),
    "current wardrobe",
    wrapFormat,
  );
  return content ? [{ content, role: "system", depth: 0 }] : [];
}

/** The `<current_wardrobe>` body, unwrapped and escaped; also what the preset's Current Wardrobe marker holds (#10283). */
export async function currentWardrobeText(
  db: DB,
  characterIds: string[],
  macroCtx: MacroContext,
  wrapFormat: WrapFormat,
  scanMessages: ReadonlyArray<{ role: string; content: string }> = [],
): Promise<string> {
  if (!macroCtx.chatId) return "";
  const chars = createCharactersStorage(db);
  const lines = new Set<string>();
  // Groups, not lines: two people can own outfits with the same name and description (a Set of lines would drop one).
  const hints = new Set<string>();
  const scanText = scanMessages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-2)
    .map((message) => message.content)
    .join("\n");
  // The rotation seed: the chat's message count moves every turn, unlike a history cut to the context window.
  let seed: number | null = null;
  const triggerSeed = async () => (seed ??= await createChatsStorage(db).countMessages(macroCtx.chatId!));
  const hintFor = async (name: string, candidates: WardrobeTriggerCandidate[] | undefined, ctx: MacroContext) => {
    if (!scanText.trim() || !candidates?.length) return;
    const block = wardrobeHintBlock(name, matchWardrobeTriggers(candidates, scanText, await triggerSeed()));
    if (block) hints.add(resolveMacros(block, ctx).trim());
  };
  for (const id of characterIds) {
    const row = await chars.getById(id, macroCtx.chatId);
    const data = parseCharacterData(row?.data);
    if (!data) continue;
    // Wardrobe prose may use {{char}} or field macros: resolve them as this card, like its depth prompt.
    const cardCtx: MacroContext = {
      ...macroCtx,
      char: data.name ?? macroCtx.char,
      charPhonetic: data.extensions?.phoneticName ?? macroCtx.charPhonetic,
      characterFields: {
        phoneticName: data.extensions?.phoneticName ?? "",
        description: data.description ?? "",
        personality: data.personality ?? "",
        backstory: data.extensions?.backstory ?? "",
        appearance: data.extensions?.appearance ?? "",
        outfit: activeWardrobeOutfitText(data),
        publicFace: data.extensions?.publicFace ?? "",
        scenario: data.scenario ?? "",
        example: data.mes_example ?? "",
        systemPrompt: data.system_prompt ?? "",
        postHistoryInstructions: data.post_history_instructions ?? "",
      },
    };
    for (const line of currentWardrobeLines(data.name ?? "", data)) lines.add(resolveMacros(line, cardCtx).trim());
    await hintFor(data.name ?? "", wardrobeTriggerCandidates(data), cardCtx);
  }
  // The persona's lines resolve as the persona, with its own fields. A character played as the persona that is also
  // in the cast resolves to the same text as its card's lines, so the Set keeps it once; a namesake keeps its own.
  const persona = macroCtx.personaFields;
  const personaCtx: MacroContext = {
    ...macroCtx,
    char: macroCtx.user,
    charPhonetic: macroCtx.userPhonetic,
    characterFields: {
      phoneticName: persona?.phoneticName ?? "",
      description: persona?.description ?? "",
      personality: persona?.personality ?? "",
      backstory: persona?.backstory ?? "",
      appearance: persona?.appearance ?? "",
      outfit: persona?.outfit ?? "",
      publicFace: persona?.publicFace ?? "",
      scenario: persona?.scenario ?? "",
      example: persona?.example ?? "",
      systemPrompt: "",
      postHistoryInstructions: "",
    },
  };
  for (const line of (persona?.currentWardrobe ?? "").split("\n")) {
    if (line.trim()) lines.add(resolveMacros(line, personaCtx).trim());
  }
  await hintFor(macroCtx.user ?? "", parseTriggerCandidates(persona?.wardrobeTriggers), personaCtx);
  // The replace rule once for everyone, not after each line (#10170).
  const worn = lines.size > 0 ? [CURRENT_WARDROBE_HEADER, ...lines].join("\n") : "";
  const body = [worn, ...hints].filter(Boolean).join("\n\n");
  return body ? sanitizePromptLeaf(body, wrapFormat) : "";
}

export function resolveCharacterAdvancedPromptIds(
  characterIds: string[],
  chatMode: string,
  chatMetadata: Record<string, unknown>,
): string[] {
  const resolved = new Set(characterIds.filter((id) => id && !id.startsWith("npc:")));
  if (chatMode !== "game") return [...resolved];

  const partyIds = Array.isArray(chatMetadata.gamePartyCharacterIds) ? chatMetadata.gamePartyCharacterIds : [];
  for (const id of partyIds) {
    if (typeof id === "string" && id && !id.startsWith("npc:")) resolved.add(id);
  }
  const gmCharacterId = chatMetadata.gameGmCharacterId;
  if (typeof gmCharacterId === "string" && gmCharacterId) resolved.add(gmCharacterId);
  return [...resolved];
}
