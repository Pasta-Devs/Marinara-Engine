import { applyCardMainPromptOverride } from "./card-main-prompt.js";
import { parseChoiceOptions, resolveChoiceVariableValue } from "@marinara-engine/shared";
export { resolveChoiceVariableValue } from "@marinara-engine/shared";
// Prompt Assembler — Orchestrator
// Builds the final ChatML message array from a
// preset, character info, chat history, lorebooks,
// persona, and per-chat choice selections.
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import type {
  CharacterMacroProfile,
  ChatMLMessage,
  MarkerConfig,
  WrapFormat,
  GenerationParameters,
  LorebookEntryTimingState,
  MacroContext,
  MacroDecisionAnswers,
  ResolveMacroOptions,
} from "@marinara-engine/shared";
import {
  DEFAULT_GENERATION_PARAMS,
  generationParametersSchema,
  resolveMacros,
  withoutPresetTokenLimits,
  isStockMarinaraUniversalPreset,
  RECENT_HISTORY_DEFAULT_MESSAGES,
  RECENT_HISTORY_MAX_MESSAGES,
} from "@marinara-engine/shared";
import { wrapContent, wrapGroup } from "./format-engine.js";
import { sanitizePromptLeaf } from "./prompt-escaping.js";
import {
  renderChatSummaryLayout,
  type ChatSummaryPromptLayout,
  type RecalledSummaryLayouts,
} from "./chat-summary-layout.js";
import {
  createPromptCardTexts,
  joinReaders,
  recordReferencedCard,
  type PromptCardTexts,
  type PromptReaders,
} from "./card-text.js";
import {
  ensureLorebookScan,
  expandChatHistory,
  expandMarker,
  type ChatHistoryPart,
  type MarkerContext,
} from "./marker-expander.js";
import {
  endBeforeSummaryCacheSegment,
  hasSamePromptAudience,
  mergeAdjacentMessages,
  squashLeadingSystemMessages,
  startsSummaryCacheSegment,
} from "./merger.js";
import type { SwipeOverride } from "../storage/lorebook-provenance.js";
import type { ActiveEntriesRead } from "../storage/lorebooks.storage.js";
import { injectAtDepth } from "../lorebook/prompt-injector.js";
import { memoryRecallSlot, otherPublicFacesSlot, type PromptSlot } from "./prompt-slot.js";
import {
  ADVANCED_MEMORY_MARKER_TYPES,
  createAdvancedMemoryPlacement,
  guardAdvancedMemoryGroup,
  isAdvancedMemoryMarker,
  resolveAdvancedMemoryPrompt,
  type AdvancedMemoryPlacement,
  type AdvancedMemoryPromptParts,
} from "./advanced-memory-prompt.js";
import {
  keepLorebookRescan,
  scopeLorebookScanResultToCharacter,
  type LorebookDecisionResolver,
  type LorebookScanResult,
} from "../lorebook/index.js";
import {
  buildReferencedCharacterContext,
  buildReferencedPersonaContext,
  buildPromptMacroContext,
  collectCharacterAdvancedPromptEntries,
  memberCardSources,
  MAX_REFERENCED_CHARACTERS,
  MAX_REFERENCED_PERSONAS,
  nameReferencedCards,
  personaScanValues,
  type CardSource,
  type IndividualCardTurns,
  type ReferencedCardBlock,
  resolveChatSummaryMacros,
  resolveMacrosForPreview,
  resolveMacrosWithVariableSnapshot,
  setLorebookEntryCounts,
} from "./macro-context.js";

interface RuntimeAgentData {
  text: string;
  startToken?: string;
  endToken?: string;
}

// Public Interface

/** Everything the assembler needs to produce a prompt. */
export interface AssemblerInput {
  /** Resolved model for this request, including connection overrides. */
  model?: string;
  /** Reasoning level for {{reasoning}}: `low` to `max`, or `off`. */
  reasoning?: string;
  /** Generation routes format messages after audience filtering and context fitting. */
  deferMessagePostProcessing?: boolean;
  db: DB;
  /** The prompt preset to use */
  preset: {
    id: string;
    name: string;
    sectionOrder: string; // JSON string of string[]
    groupOrder: string; // JSON string of string[]
    wrapFormat: string; // "xml" | "markdown"
    parameters: string; // JSON string of GenerationParameters
    systemKey?: string;
    variableGroups: string;
    variableValues: string;
  };
  /** All sections belonging to this preset (raw DB rows) */
  sections: Array<{
    id: string;
    presetId: string;
    identifier: string;
    name: string;
    content: string;
    role: string;
    enabled: string; // "true" / "false"
    isMarker: string; // "true" / "false"
    groupId: string | null;
    markerConfig: string | null; // JSON string
    injectionPosition: string;
    injectionDepth: number;
    injectionOrder: number;
    forbidOverrides: string;
    /** "true" sends a prompt block without the preset wrapper; ignored for markers; missing means wrapped */
    skipWrap?: string;
  }>;
  groups: Array<{
    id: string;
    presetId: string;
    name: string;
    parentGroupId: string | null;
    order: number;
    enabled: string;
    createdAt: string;
  }>;
  /** Choice blocks (preset variables) with their options */
  choiceBlocks: Array<{
    id: string;
    presetId: string;
    variableName: string;
    question: string;
    options: string; // JSON string of ChoiceOption[]
    multiSelect: string; // "true" | "false"
    separator: string;
    randomPick: string; // "true" | "false"
    createdAt: string;
  }>;
  /** Per-chat variable selections: { [variableName]: value | value[] } */
  chatChoices: Record<string, string | string[]>;
  /** SillyTavern-compatible local variables persisted in this chat. */
  localVariables?: Record<string, string>;
  /** Reuse the injected instructions in derived character profiles without rerunning their macros. */
  onCharacterPostHistoryResolved?: (characterId: string, content: string) => void;
  /** Chat context */
  chatId: string;
  characterIds: string[];
  /** Character IDs used only for lorebook matching, including a character-backed user identity. */
  lorebookCharacterIds?: string[];
  /** Full active roster when characterIds is narrowed to one generation target. */
  groupCharacterIds?: string[];
  /**
   * An Individual group chat: each responder's turn keeps only its own card, so a `{{<ID>}}` reference to
   * another member adds that member's card (#9905).
   */
  individualGroupTurns?: boolean;
  /** Collects the text each character's card adds; see AssemblerOutput.cardTexts. */
  cardTexts?: PromptCardTexts;
  /**
   * Text the caller adds to every turn after assembly, such as the Author's Note. Its `{{<ID>}}` macros add
   * cards as the preset's sections do; resolve it with AssemblerOutput.referenceMacros.
   */
  sharedReferenceSources?: readonly string[];
  personaId?: string | null;
  personaName: string;
  personaPhoneticName?: string;
  personaDescription: string;
  personaFields?: {
    example?: string;
    phoneticName?: string;
    personality?: string;
    scenario?: string;
    backstory?: string;
    appearance?: string;
    publicFace?: string;
  };
  /** #10252: the Persona marker sends the persona's Public Face, when it has one, in place of its card fields. */
  sendPersonaPublicFace?: boolean;
  /** Raw personaStats data (for rpgStats injection) */
  personaStats?: any;
  personaPoolsLive?: boolean;
  liveCharacterPoolKeys?: ReadonlySet<string>;
  /** Chat messages from the DB (user + assistant + narrator etc.) */
  chatMessages: ChatMLMessage[];
  /** Regeneration must not use the output of the message being replaced or later messages. */
  agentHistoryMessageId?: string;
  /** Optional scan-only messages for lorebook matching. Keeps synthetic guidance out of chat history. */
  lorebookScanMessages?: ChatMLMessage[];
  chatSummary?: string | null;
  /** Chat setting "Drop in steps of" (`historyDropStep`), for Chat History's Max messages. */
  historyDropStep?: number;
  /**
   * The connection caches prompts: keep Past Events (the Chat Summary marker, or the fallback summary) as its own
   * leading system message, so a new summary leaves the fixed system prompt before it cached.
   */
  separateSummaryForCache?: boolean;
  /** Characters a merged group reply may voice; the Chat Summary marks who knows what (#7252). */
  chatSummaryReaders?: readonly CharacterMacroProfile[];
  /** The summary as headed entries or older/recent buckets; omitted or null keeps the compiled text. */
  chatSummaryLayout?: ChatSummaryPromptLayout | null;
  /** The same summary as recalled older and recent parts; only an active Older Summaries marker uses it. */
  recalledSummaries?: RecalledSummaryLayouts | null;
  /** Presence enables advanced memory placement; values must already be audience-scoped. */
  advancedMemory?: AdvancedMemoryPromptParts;
  /** Leave opaque slots for per-responder finalization without repeating lorebook/macro side effects. */
  deferAdvancedMemory?: boolean;
  /** Generation fills the Memory Recall marker's slot itself; otherwise the assembler drops it. */
  deferMemoryRecall?: boolean;
  /**
   * #10253: this turn sends Others' Public Faces, so an Others' Public Faces marker leaves a slot that generation fills
   * per responder. Otherwise the marker sends nothing.
   */
  sendOtherPublicFaces?: boolean;
  /**
   * #10335: without an Others' Public Faces marker, also leave the slot in the default place, right after the first
   * system message, when the prompt has one before depth sections go in. Peek's live preview merges messages here,
   * before it can add the block, so the slot keeps its spot.
   */
  otherPublicFacesDefaultSlot?: boolean;
  /** Whether agents are enabled for this chat */
  enableAgents?: boolean;
  /** Per-chat list of active agent type IDs (empty = use global enabled state) */
  activeAgentIds?: string[];
  /** Per-chat list of manually activated lorebook IDs from chat settings */
  activeLorebookIds?: string[];
  /** Entries attached to the exact current hierarchical location. */
  forcedLorebookEntryIds?: string[];
  /** Lorebook IDs that should be excluded even if otherwise scoped to the chat. */
  excludedLorebookIds?: string[];
  capabilityLorebookContext?: MarkerContext["capabilityLorebookContext"];
  /** Source agent IDs whose generated lorebooks should be excluded from scanning. */
  excludedLorebookSourceAgentIds?: string[];
  /** #9999: a regenerate's swipe override for every lorebook read (see SwipeOverride). */
  swipeOverride?: SwipeOverride;
  /** The active entries this request has already read, for the lorebook scan. */
  activeEntriesRead?: ActiveEntriesRead;
  /** When true, lorebook markers expand to empty content without scanning global or scoped lorebooks. */
  disableLorebooks?: boolean;
  /** Pre-computed embedding of chat context for semantic lorebook matching. */
  chatEmbedding?: number[] | null;
  /** Per-lorebook pre-computed embeddings for semantic lorebook matching. */
  semanticEmbeddingsByLorebookId?: ReadonlyMap<string, number[] | number[][] | null>;
  /** Provider/model/profile identity used to create semantic query vectors. */
  semanticEmbeddingSpaceId?: string | null;
  /** Unrelated-text cosine floor used to calibrate clustered embedding models. */
  semanticSimilarityBaseline?: number;
  /** Per-chat ephemeral state overrides for lorebook entries (from chat metadata). */
  entryStateOverrides?: Record<string, { ephemeral?: number | null; enabled?: boolean }>;
  /** Per-chat sticky/cooldown/delay timing state for lorebook entries. */
  entryTimingStates?: Record<string, LorebookEntryTimingState>;
  /** Global lorebook token budget for this chat/generation. */
  lorebookTokenBudget?: number;
  /** Current game state for lorebook conditions and schedules. */
  gameState?: Record<string, unknown> | null;
  /** Same selected scene clock used by the route and agent prompts. */
  worldState?: MacroContext["worldState"];
  /** Generation trigger labels used by per-entry lorebook include/exclude filters. */
  generationTriggers?: string[];
  /** Preview/debug assembly: lorebook markers should not consume timing or ephemeral state. */
  previewOnly?: boolean;
  /** When set, replaces individual character scenario fields with this group scenario. */
  groupScenarioOverrideText?: string | null;
  /** Per-generation agent data keyed by agent type. Used when an agent section must consume fresh output. */
  runtimeAgentData?: Record<string, string | RuntimeAgentData>;
  /** Current generation type label for {{lastGenerationType}}. */
  lastGenerationType?: string;
  /** Human-readable idle duration for {{idle_duration}}. */
  idleDuration?: string;
  /** IANA timezone used by date/time macros. */
  timeZone?: string;
  /** Skip regular preset instructions that would conflict with user impersonation. */
  impersonate?: boolean;
  /** Preserve normal preset sections for a dedicated impersonation preset. */
  preserveImpersonatePresetSections?: boolean;
  /** #9427: on an impersonated turn, a card with a Public Face sends only its name and Public Face. */
  impersonatePublicFaces?: boolean;
  /** Preserve character-scoped macros for a later known-speaker finalization pass. */
  deferCharacterMacros?: boolean;
  /** This turn's answers for `decision:` and `decision_choice:` conditions (#6569). */
  decisions?: MacroDecisionAnswers;
  /** Answers lorebook entries' decision statements for activation (#6570). */
  lorebookDecisions?: LorebookDecisionResolver;
}

export interface AssemblerOutput {
  /** Final ChatML messages ready for the LLM */
  messages: ChatMLMessage[];
  /** Parsed generation parameters */
  parameters: Partial<Omit<GenerationParameters, "maxTokens" | "maxContext" | "useMaxContext">>;
  /** Final preset and choice-variable values available after section macro processing. */
  macroVariables: Record<string, string>;
  /** Agent outputs made available to {{agent::TYPE}} while assembling sections. */
  macroAgentData: Record<string, string>;
  /** Resolved Persona examples observed during assembly; callers must still check the emitted messages. */
  resolvedPersonaExamples: string[];
  /** Valid character cards discovered through exact ID macros, including activated lorebook entries. */
  referencedCharacterIds: string[];
  /** The text each character's card added, for scoping an Individual group turn (#9904). */
  cardTexts: PromptCardTexts;
  /** The names and card fields this prompt's `{{<ID>}}` macros resolve to, for text resolved after assembly. */
  referenceMacros: Pick<
    MacroContext,
    "characterReferences" | "characterReferenceProfiles" | "personaReferences" | "personaReferenceProfiles"
  >;
  /** Any lorebook depth entries that were queued (already injected into messages) */
  lorebookDepthEntriesCount: number;
  /** Updated per-chat entry state overrides after ephemeral processing. Caller should persist to chat metadata. */
  updatedEntryStateOverrides?: Record<string, { ephemeral?: number | null; enabled?: boolean }>;
  /** Updated per-chat sticky/cooldown/delay timing state. Caller should persist to chat metadata. */
  updatedEntryTimingStates?: Record<string, LorebookEntryTimingState>;
  /** Lorebook entries activated while expanding lorebook markers. */
  lorebookActivatedEntries?: LorebookScanResult["activatedEntries"];
  /** Lorebook entries matched but excluded by token budgets while expanding lorebook markers. */
  lorebookBudgetSkippedEntries?: LorebookScanResult["budgetSkippedEntries"];
  /** Full lorebook scan used to replace shared group lore with responder-scoped lore. */
  lorebookScanResult?: LorebookScanResult;
  /** Agent types whose runtime data was consumed by enabled agent_data sections. */
  runtimeAgentTypesUsed?: string[];
  advancedMemoryPlacements?: AdvancedMemoryPlacement[];
}

export function parsePresetParameters(
  raw: string,
): Omit<GenerationParameters, "maxTokens" | "maxContext" | "useMaxContext"> {
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    // Malformed legacy rows should not leave generation parameters undefined.
  }
  const merged =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? { ...DEFAULT_GENERATION_PARAMS, ...(parsed as Partial<GenerationParameters>) }
      : { ...DEFAULT_GENERATION_PARAMS };
  const result = generationParametersSchema.safeParse(merged);
  if (result.success) return withoutPresetTokenLimits(result.data);

  const out: GenerationParameters = { ...DEFAULT_GENERATION_PARAMS };
  const source = merged as Record<string, unknown>;
  for (const key of Object.keys(generationParametersSchema.shape) as Array<keyof GenerationParameters>) {
    const fieldSchema = generationParametersSchema.shape[key];
    const field = fieldSchema.safeParse(source[key]);
    if (field.success) {
      (out as Record<keyof GenerationParameters, unknown>)[key] = field.data;
    }
  }
  return withoutPresetTokenLimits(out);
}

// Main Assembler

/** The bundled preset supplies prompt text only; connection/chat settings own generation controls. */
export function getPresetGenerationParameters(
  preset: { parameters: string; systemKey?: unknown } | null | undefined,
): AssemblerOutput["parameters"] {
  return preset && isStockMarinaraUniversalPreset(preset) ? {} : parsePresetParameters(preset?.parameters ?? "{}");
}

/** Outlet names are trimmed, exact and case-sensitive, like macro lookup. */
export function extractPresetOutletNames(sections: Array<{ enabled?: boolean; content?: string | null }>): string[] {
  const names = new Set<string>();
  for (const section of sections) {
    if (section.enabled === false) continue;
    for (const match of (section.content ?? "").matchAll(/\{\{outlet::([^{}]+?)\}\}/gi)) {
      const name = match[1]!.trim();
      if (name) names.add(name);
    }
  }
  return [...names];
}

export async function assemblePrompt(input: AssemblerInput): Promise<AssemblerOutput> {
  const wrapFormat = (input.preset.wrapFormat || "xml") as WrapFormat;
  const chatSummary = input.advancedMemory ? null : (input.chatSummary ?? null);
  const advancedMemoryPlacements: AdvancedMemoryPlacement[] = [];
  const parameters = getPresetGenerationParameters(input.preset);
  const formatting = { ...DEFAULT_GENERATION_PARAMS, ...parameters };
  const sectionOrder = JSON.parse(input.preset.sectionOrder) as string[];
  const variableValues = JSON.parse(input.preset.variableValues) as Record<string, string>;
  // Preset text can safely delay all character macros until the responder is known.
  // Lorebook content only delays names so field macros keep the same budgeting behavior.
  const resolvedPersonaExamples = new Set<string>();
  // Each root gets a new options object; nested resolutions still share its budget.
  const deferAllMacroOptions = (): ResolveMacroOptions => ({
    onPersonaExampleResolved: (text) => resolvedPersonaExamples.add(text),
    ...(input.deferCharacterMacros ? { deferCharacterMacros: "all" } : {}),
  });
  const deferNameMacroOptions = (): ResolveMacroOptions => ({
    ...deferAllMacroOptions(),
    ...(input.deferCharacterMacros ? { deferCharacterMacros: "names" } : {}),
  });

  // A card system prompt with {{original}} stands in for the preset's Main prompt, as in SillyTavern.
  const cardMainOverride = await applyCardMainPromptOverride({
    db: input.db,
    chatId: input.chatId,
    characterIds: input.characterIds,
    sections: input.sections,
    impersonate: input.impersonate,
  });

  // Build lookup maps
  const sectionMap = new Map(cardMainOverride.sections.map((s) => [s.id, s]));
  const groupMap = new Map(input.groups.map((g) => [g.id, g]));
  const hasDialogueExamplesMarker = sectionOrder.some((sectionId) => {
    const section = sectionMap.get(sectionId);
    if (section?.isMarker !== "true" || !section.markerConfig) return false;
    try {
      return (JSON.parse(section.markerConfig) as MarkerConfig).type === "dialogue_examples";
    } catch {
      return false;
    }
  });

  // The first active Older Summaries marker takes the recalled summaries, and Chat Summary keeps the others. Without
  // one, or with nothing recalled (retrieval off, or it couldn't choose), Chat Summary sends them all (#11149).
  const olderSummariesSectionId = sectionOrder.find((sectionId) => {
    const section = sectionMap.get(sectionId);
    if (section?.enabled !== "true" || section.isMarker !== "true") return false;
    if (section.groupId && (groupMap.get(section.groupId)?.enabled ?? "true") !== "true") return false;
    return markerTypeOf(section) === "older_summaries";
  });
  const recalledSummaries = olderSummariesSectionId && !input.advancedMemory ? (input.recalledSummaries ?? null) : null;
  // Not tied to `chatSummary`: entries of private notes alone add no compiled text but still have a layout.
  const chatSummaryLayout = recalledSummaries
    ? recalledSummaries.recent
    : input.advancedMemory
      ? null
      : (input.chatSummaryLayout ?? null);

  // Any Current Wardrobe marker takes `<current_wardrobe>` from its default slot after the history: a visible one
  // places it, and a hidden one (or one in a hidden group) leaves it out (#10283).
  const hasCurrentWardrobeMarker = sectionOrder.some((sectionId) => {
    const section = sectionMap.get(sectionId);
    return section?.isMarker === "true" && markerTypeOf(section) === "current_wardrobe";
  });

  // Inject choice variable values into variableValues
  // chatChoices is { variableName: value | value[] } — resolve and merge into variables so {{varName}} resolves
  for (const cb of input.choiceBlocks) {
    const opts = parseChoiceOptions(cb.options);
    variableValues[cb.variableName] = resolveChoiceVariableValue({
      selected: input.chatChoices[cb.variableName],
      options: opts,
      multiSelect: cb.multiSelect,
      randomPick: cb.randomPick,
      separator: cb.separator,
    });
  }
  const enabledSectionContents = sectionOrder.flatMap((sectionId) => {
    const section = sectionMap.get(sectionId);
    if (!section || section.enabled !== "true") return [];
    if (input.impersonate === true && input.preserveImpersonatePresetSections !== true && section.isMarker !== "true") {
      return [];
    }
    if (section.groupId) {
      const group = groupMap.get(section.groupId);
      if (group && group.enabled !== "true") return [];
    }
    return [section.content];
  });

  const presetOutletNames = extractPresetOutletNames(enabledSectionContents.map((content) => ({ content })));

  // Build macro context (character names and primary card fields resolved from IDs)
  const macroCtx = await buildPromptMacroContext({
    db: input.db,
    worldState: input.worldState === undefined ? input.gameState : input.worldState,
    model: input.model,
    reasoning: input.reasoning,
    characterIds: input.characterIds,
    groupCharacterIds: input.groupCharacterIds,
    personaName: input.personaName,
    personaPhoneticName: input.personaPhoneticName,
    personaDescription: input.personaDescription,
    personaFields: input.personaFields,
    variables: variableValues,
    localVariables: input.localVariables,
    groupScenarioOverrideText: input.groupScenarioOverrideText,
    lastInput: [...input.chatMessages].reverse().find((message) => message.role === "user")?.content,
    chatId: input.chatId,
    lastGenerationType: input.lastGenerationType,
    idleDuration: input.idleDuration,
    timeZone: input.timeZone,
    macroSources: [
      ...enabledSectionContents,
      chatSummary ?? "",
      ...input.chatMessages.map((message) => message.content),
    ],
    swipeOverride: input.swipeOverride,
  });
  // Answered before assembly by the route; every context derived from this one,
  // including each character's in a group block, carries them.
  if (input.decisions) macroCtx.decisions = input.decisions;
  const personaReferenceSources = personaScanValues(input.personaFields).filter(
    (value): value is string => typeof value === "string",
  );
  const activeCharacterReferenceSources = (macroCtx.characterProfiles ?? []).flatMap((profile) =>
    Object.values(profile).filter((value): value is string => typeof value === "string"),
  );
  // Text every reader of this prompt keeps: everything but the characters' own cards.
  const sharedReferenceSources = [
    ...enabledSectionContents,
    ...Object.values(variableValues),
    chatSummary ?? "",
    input.personaDescription,
    ...personaReferenceSources,
    ...(input.sharedReferenceSources ?? []),
  ];
  const cardReferenceSources = [...sharedReferenceSources, ...activeCharacterReferenceSources];
  const referenceScanMessages = input.lorebookScanMessages ?? input.chatMessages;
  const cardTexts = input.cardTexts ?? createPromptCardTexts();
  const chatMemberIds = input.groupCharacterIds ?? input.characterIds;
  // An Individual turn has only its own card, so a member's `{{<ID>}}` adds theirs; scoping drops a responder's own.
  const cardHolderIds = input.individualGroupTurns ? [] : chatMemberIds;
  // In an Individual group a reference adds its card to the turns that read its text, and scoping leaves the
  // card out of the rest (#9905). A chat message reaches every member but the ones it is hidden from and, as each
  // turn's filterPromptMessagesForCharacterAudience keeps it, the ones whose conversation starts after it.
  const messageReaders = new Map<string, PromptReaders>();
  if (input.individualGroupTurns) {
    const conversationStarts = chatMemberIds.map((id) =>
      input.chatMessages
        .map((message) => message.contextKind === "history" && !!message.conversationStartForCharacterIds?.includes(id))
        .lastIndexOf(true),
    );
    input.chatMessages.forEach((message, index) => {
      const readers = chatMemberIds.filter(
        (id, member) =>
          !message.hiddenFromAICharacterIds?.includes(id) &&
          !(
            message.contextKind === "history" &&
            conversationStarts[member]! > 0 &&
            index < conversationStarts[member]!
          ),
      );
      const own = readers.length === chatMemberIds.length ? null : readers;
      const other = messageReaders.get(message.content);
      messageReaders.set(message.content, other === undefined ? own : joinReaders(other, own));
    });
  }
  const cardTurns = (sources: readonly CardSource[]): IndividualCardTurns | undefined =>
    input.individualGroupTurns
      ? {
          turnIds: chatMemberIds,
          sources: [
            ...sources,
            ...referenceScanMessages.map((message) => ({
              text: message.content,
              readers: messageReaders.get(message.content) ?? null,
            })),
          ],
          added: cardTexts.references,
        }
      : undefined;
  const sharedCardTurns = cardTurns([
    ...sharedReferenceSources.map((text) => ({ text, readers: null })),
    ...(input.individualGroupTurns ? await memberCardSources(input.db, chatMemberIds, input.chatId) : []),
  ]);
  // Several sources can reference one card: each turn gets one copy, so a copy already in the prompt only gains turns.
  const recordReferencedCards = (blocks: readonly ReferencedCardBlock[], ids: Set<string>, group: string) => {
    const added = blocks.filter((block) => {
      ids.add(block.id);
      return recordReferencedCard(cardTexts.references, block.id, block.content, block.readers, block.profile);
    });
    return wrapContent(added.map((block) => block.content).join("\n"), group, wrapFormat);
  };
  const addedCharacterCardIds = new Set<string>();
  const referencedCharacterContext = await buildReferencedCharacterContext({
    db: input.db,
    liveCharacterPoolKeys: input.liveCharacterPoolKeys,
    activeCharacterIds: chatMemberIds,
    cardHolderIds,
    cardTurns: sharedCardTurns,
    sources: cardReferenceSources,
    chatMessages: referenceScanMessages,
    macroCtx,
    wrapFormat,
    chatId: input.chatId,
    gameState: input.gameState,
    generationTriggers: input.generationTriggers,
    includeLorebooks: input.disableLorebooks !== true,
    excludedLorebookIds: input.excludedLorebookIds,
    excludedLorebookSourceAgentIds: input.excludedLorebookSourceAgentIds,
    swipeOverride: input.swipeOverride,
  });
  macroCtx.characterReferences = referencedCharacterContext.references;
  macroCtx.characterReferenceProfiles = referencedCharacterContext.profiles;
  const referencedCharacterContent = recordReferencedCards(
    referencedCharacterContext.blocks,
    addedCharacterCardIds,
    "referenced_characters",
  );
  const referencedPersonaContext = await buildReferencedPersonaContext({
    db: input.db,
    activePersonaId: input.personaId,
    sources: cardReferenceSources,
    cardTurns: sharedCardTurns,
    chatMessages: referenceScanMessages,
    macroCtx,
    wrapFormat,
    chatId: input.chatId,
    gameState: input.gameState,
    generationTriggers: input.generationTriggers,
    includeLorebooks: input.disableLorebooks !== true,
    excludedLorebookIds: input.excludedLorebookIds,
    excludedLorebookSourceAgentIds: input.excludedLorebookSourceAgentIds,
    swipeOverride: input.swipeOverride,
  });
  macroCtx.personaReferences = referencedPersonaContext.references;
  macroCtx.personaReferenceProfiles = referencedPersonaContext.profiles;
  const addedPersonaCardIds = new Set<string>();
  const referencedCardContextBlocks = [
    referencedCharacterContent,
    recordReferencedCards(referencedPersonaContext.blocks, addedPersonaCardIds, "referenced_personas"),
  ].filter(Boolean);

  // Resolve macros inside variable values themselves (e.g. {{user}} in a choice value)
  for (const key of Object.keys(variableValues)) {
    variableValues[key] = resolveMacros(variableValues[key]!, macroCtx, deferAllMacroOptions());
  }

  // An Individual group's entries keep the card IDs they resolved to (resolveLorebookContent), so each entry adds
  // the cards its own text references to the turns that read it.
  type ActivatedLoreEntry = LorebookScanResult["activatedEntries"][number];
  const entryReferenceText = (entry: ActivatedLoreEntry) => entry.referenceContent ?? entry.content;
  // The members whose turns keep each limited entry that may reference a card, by the scoping each turn gives them.
  const limitedEntryReaders = async (
    result: LorebookScanResult,
    entries: readonly ActivatedLoreEntry[],
  ): Promise<Map<string, string[]>> => {
    const limited = entries.filter((entry) => entry.characterFiltered && entryReferenceText(entry).includes("{{"));
    if (!input.individualGroupTurns || limited.length === 0) return new Map();
    const scans = await Promise.all(
      chatMemberIds.map((id) => scopeLorebookScanResultToCharacter(input.db, result, id, input.generationTriggers)),
    );
    return new Map(
      limited.map((entry) => [
        entry.id,
        chatMemberIds.filter((_, member) => scans[member]!.activatedEntries.some((kept) => kept.id === entry.id)),
      ]),
    );
  };

  const addActivatedLorebookCardReferences = async (result: LorebookScanResult) => {
    let discoveredReferences = false;
    const entries = result.activatedEntries;
    const entrySources = entries.map(entryReferenceText);
    // An entry limited to some characters is meant for their turns only (#9905).
    const entryReaders = await limitedEntryReaders(result, entries);
    const entryCardTurns = cardTurns(
      entries.map((entry) => ({
        text: entryReferenceText(entry),
        readers: entry.characterFiltered ? (entryReaders.get(entry.id) ?? []) : null,
      })),
    );
    const existingReferenceIds = Object.keys(macroCtx.characterReferences ?? {});
    // Only added cards take a slot; a name alone does not, so names resolve with no slot left. In an Individual
    // group, a card added already can still gain the turns that read an entry.
    const remainingReferenceSlots = Math.max(0, MAX_REFERENCED_CHARACTERS - addedCharacterCardIds.size);
    const extraContext = await buildReferencedCharacterContext({
      db: input.db,
      liveCharacterPoolKeys: input.liveCharacterPoolKeys,
      activeCharacterIds: [...chatMemberIds, ...existingReferenceIds],
      cardHolderIds: entryCardTurns ? [] : [...cardHolderIds, ...addedCharacterCardIds],
      cardTurns: entryCardTurns,
      sources: entrySources,
      chatMessages: referenceScanMessages,
      macroCtx,
      wrapFormat,
      chatId: input.chatId,
      gameState: input.gameState,
      generationTriggers: input.generationTriggers,
      includeLorebooks: input.disableLorebooks !== true,
      excludedLorebookIds: input.excludedLorebookIds,
      excludedLorebookSourceAgentIds: input.excludedLorebookSourceAgentIds,
      swipeOverride: input.swipeOverride,
      maxReferences: remainingReferenceSlots,
    });
    if (Object.keys(extraContext.references).length > 0) {
      macroCtx.characterReferences = {
        ...(macroCtx.characterReferences ?? {}),
        ...extraContext.references,
      };
      macroCtx.characterReferenceProfiles = {
        ...(macroCtx.characterReferenceProfiles ?? {}),
        ...extraContext.profiles,
      };
      const content = recordReferencedCards(extraContext.blocks, addedCharacterCardIds, "referenced_characters");
      if (content) referencedCardContextBlocks.push(content);
      discoveredReferences = true;
    }

    const remainingPersonaReferenceSlots = Math.max(0, MAX_REFERENCED_PERSONAS - addedPersonaCardIds.size);
    const extraPersonaContext = await buildReferencedPersonaContext({
      db: input.db,
      activePersonaId: input.personaId,
      sources: entrySources,
      cardTurns: entryCardTurns,
      chatMessages: referenceScanMessages,
      macroCtx,
      wrapFormat,
      chatId: input.chatId,
      gameState: input.gameState,
      generationTriggers: input.generationTriggers,
      includeLorebooks: input.disableLorebooks !== true,
      excludedLorebookIds: input.excludedLorebookIds,
      excludedLorebookSourceAgentIds: input.excludedLorebookSourceAgentIds,
      swipeOverride: input.swipeOverride,
      knownPersonaIds: entryCardTurns ? [] : [...addedPersonaCardIds],
      maxReferences: remainingPersonaReferenceSlots,
    });
    if (Object.keys(extraPersonaContext.references).length > 0) {
      macroCtx.personaReferences = {
        ...(macroCtx.personaReferences ?? {}),
        ...extraPersonaContext.references,
      };
      macroCtx.personaReferenceProfiles = {
        ...(macroCtx.personaReferenceProfiles ?? {}),
        ...extraPersonaContext.profiles,
      };
      const content = recordReferencedCards(extraPersonaContext.blocks, addedPersonaCardIds, "referenced_personas");
      if (content) referencedCardContextBlocks.push(content);
      discoveredReferences = true;
    }

    // Dropped once both lookups succeed, so a later marker that retries this scan still reads the card IDs, and the
    // scan a message stores keeps no second copy of the text.
    result.activatedEntries = entries.map(({ referenceContent: _referenceContent, ...entry }) => entry);
    if (!discoveredReferences) return;

    const resolveReferenceMacros = (value: string) => resolveMacrosForPreview(value, macroCtx, deferNameMacroOptions());
    result.worldInfoBefore = resolveReferenceMacros(result.worldInfoBefore);
    result.worldInfoAfter = resolveReferenceMacros(result.worldInfoAfter);
    result.depthEntries = result.depthEntries.map((entry) => ({
      ...entry,
      content: resolveReferenceMacros(entry.content),
    }));
    if (result.imageEntries)
      result.imageEntries = result.imageEntries.map((entry) => ({
        ...entry,
        content: resolveReferenceMacros(entry.content),
      }));
    result.outlets = Object.fromEntries(
      Object.entries(result.outlets).map(([name, content]) => [name, resolveReferenceMacros(content)]),
    );
    result.activatedEntries = result.activatedEntries.map((entry) => ({
      ...entry,
      content: resolveReferenceMacros(entry.content),
    }));
  };

  const markerCtx: MarkerContext = {
    db: input.db,
    chatId: input.chatId,
    cardSystemPromptAsMain: cardMainOverride.cardSystemPromptAsMain,
    agentHistoryMessageId: input.agentHistoryMessageId,
    characterIds: input.characterIds,
    lorebookCharacterIds: input.lorebookCharacterIds,
    wardrobeCharacterIds: input.groupCharacterIds ?? input.characterIds,
    personaId: input.personaId ?? null,
    personaName: input.personaName,
    personaDescription: input.personaDescription,
    personaFields: input.personaFields,
    sendPersonaPublicFace: input.sendPersonaPublicFace === true,
    personaStats: input.personaStats,
    personaPoolsLive: input.personaPoolsLive,
    liveCharacterPoolKeys: input.liveCharacterPoolKeys,
    chatMessages: input.chatMessages,
    historyDropStep: input.historyDropStep,
    separateSummaryForCache: input.separateSummaryForCache,
    lorebookScanMessages: input.lorebookScanMessages,
    // The compiled text holds the recalled summaries too, so it never stands in for the recent ones.
    chatSummary: recalledSummaries ? null : chatSummary,
    chatSummaryReaders: input.chatSummaryReaders,
    chatSummaryLayout,
    olderSummariesLayout: recalledSummaries?.older ?? null,
    advancedMemory: input.advancedMemory,
    wrapFormat,
    enableAgents: input.enableAgents ?? true,
    activeAgentIds: input.activeAgentIds ?? [],
    activeLorebookIds: input.activeLorebookIds ?? [],
    forcedLorebookEntryIds: input.forcedLorebookEntryIds ?? [],
    excludedLorebookIds: input.excludedLorebookIds ?? [],
    capabilityLorebookContext: input.capabilityLorebookContext,
    presetOutletNames,
    excludedLorebookSourceAgentIds: input.excludedLorebookSourceAgentIds ?? [],
    swipeOverride: input.swipeOverride,
    activeEntriesRead: input.activeEntriesRead,
    disableLorebooks: input.disableLorebooks === true,
    chatEmbedding: input.chatEmbedding ?? null,
    semanticEmbeddingsByLorebookId: input.semanticEmbeddingsByLorebookId,
    semanticEmbeddingSpaceId: input.semanticEmbeddingSpaceId,
    semanticSimilarityBaseline: input.semanticSimilarityBaseline,
    entryStateOverrides: input.entryStateOverrides,
    entryTimingStates: input.entryTimingStates,
    lorebookTokenBudget: input.lorebookTokenBudget,
    gameState: input.gameState ?? null,
    generationTriggers: input.generationTriggers ?? ["chat"],
    previewOnly: input.previewOnly === true,
    resolveLorebookContent: (value, lorebookEntryCounts) => {
      setLorebookEntryCounts(macroCtx, lorebookEntryCounts);
      if (!value.includes("{{")) return resolveMacrosWithVariableSnapshot(value, macroCtx, deferNameMacroOptions());
      // The entry resolves once with the card IDs it may still add a card for as written, keeping the ones a
      // {{random}} picked, so the card lookup reads them; only then do the IDs already named become names. In an
      // Individual group that is every ID, as an entry adds its cards to the turns that read it. Elsewhere it is
      // every ID whose card the prompt lacks, such as one the preset only named with `.name`.
      // ponytail: a condition, variable or case macro around such an ID reads the macro, as one around an
      // ID no earlier pass named already does; have the macro engine report the IDs it names if that matters.
      const { characterReferences, personaReferences } = macroCtx;
      const cardedOnly = (names: Record<string, string> | undefined, carded: Iterable<string | null | undefined>) => {
        const kept = new Set(input.individualGroupTurns ? [] : carded);
        return Object.fromEntries(Object.entries(names ?? {}).filter(([id]) => kept.has(id)));
      };
      macroCtx.characterReferences = cardedOnly(characterReferences, [...cardHolderIds, ...addedCharacterCardIds]);
      macroCtx.personaReferences = cardedOnly(personaReferences, [input.personaId, ...addedPersonaCardIds]);
      let resolved: ReturnType<typeof resolveMacrosWithVariableSnapshot>;
      try {
        resolved = resolveMacrosWithVariableSnapshot(value, macroCtx, deferNameMacroOptions());
      } finally {
        macroCtx.characterReferences = characterReferences;
        macroCtx.personaReferences = personaReferences;
      }
      const content = nameReferencedCards(resolved.content, macroCtx);
      return content === resolved.content ? resolved : { ...resolved, content, referenceContent: resolved.content };
    },
    resolveLorebookDecisions: input.lorebookDecisions,
    onLorebookScan: addActivatedLorebookCardReferences,
    groupScenarioOverrideText: input.groupScenarioOverrideText ?? null,
    includeExampleDialogueInCharacterMarker: !hasDialogueExamplesMarker,
    impersonatePublicFaces: input.impersonate === true && input.impersonatePublicFaces === true,
    cardTexts,
    macroCtx,
  };

  const historySplit = planHistorySplit(sectionOrder, sectionMap, groupMap);

  // Phase 1: Resolve sections in preset order
  // Separate ordered sections from depth-injected ones
  const orderedSections: ResolvedSection[] = [];
  const depthSections: ResolvedSection[] = [];
  let lorebookDepthEntriesCount = 0;
  let hasChatSummaryMarker = false;
  let outletScanAttempted = false;
  const usedImageOutlets = new Set<string>();
  let idMacroCardMarkerSection: ResolvedSection | null = null;
  const placedSlots = new Set<PromptSlot>();
  let currentWardrobeMarkerPlaced = false;
  const runtimeAgentTypesUsed = new Set<string>();

  for (const sectionId of sectionOrder) {
    const section = sectionMap.get(sectionId);
    if (!section) continue;
    if (section.enabled !== "true") continue;
    if (input.impersonate === true && input.preserveImpersonatePresetSections !== true && section.isMarker !== "true") {
      continue;
    }

    // Check if group is enabled
    if (section.groupId) {
      const group = groupMap.get(section.groupId);
      if (group && group.enabled !== "true") continue;
    }

    if (input.advancedMemory && section.isMarker === "true" && section.markerConfig) {
      let markerType: MarkerConfig["type"] | undefined;
      try {
        markerType = (JSON.parse(section.markerConfig) as MarkerConfig).type;
      } catch {
        // Invalid sections follow the ordinary expansion error path below.
      }
      if (markerType && isAdvancedMemoryMarker(markerType)) {
        if (advancedMemoryPlacements.some((placement) => placement.markerType === markerType)) continue;
        const placement = createAdvancedMemoryPlacement(markerType, wrapFormat, section);
        advancedMemoryPlacements.push(placement);
        const resolved: ResolvedSection = {
          id: section.id,
          groupId: section.groupId,
          role: placement.role,
          depth: section.injectionDepth,
          messages: [{ role: placement.role, content: placement.token, contextKind: "prompt" }],
        };
        (section.injectionPosition === "depth" && section.injectionDepth >= 0 ? depthSections : orderedSections).push(
          resolved,
        );
        continue;
      }
    }

    // Memory Recall and Others' Public Faces markers: slots generation fills. Only the first of each counts.
    const slotMarkerType = section.isMarker === "true" && section.markerConfig ? markerTypeOf(section) : undefined;
    if (slotMarkerType === "memory_recall" || slotMarkerType === "other_public_faces") {
      const slot = slotMarkerType === "memory_recall" ? memoryRecallSlot : otherPublicFacesSlot;
      if (placedSlots.has(slot) || (slot === otherPublicFacesSlot && !input.sendOtherPublicFaces)) continue;
      placedSlots.add(slot);
      const role = (section.role || "system") as ResolvedSection["role"];
      const resolved: ResolvedSection = {
        id: section.id,
        // Like any section, it stays inside its group's container.
        groupId: section.groupId,
        role,
        depth: section.injectionDepth,
        messages: [{ role, content: slot.token, contextKind: "prompt" }],
      };
      (section.injectionPosition === "depth" && section.injectionDepth >= 0 ? depthSections : orderedSections).push(
        resolved,
      );
      continue;
    }

    // Only the first active Older Summaries marker holds the recalled summaries.
    if (section.id !== olderSummariesSectionId && section.isMarker === "true") {
      if (markerTypeOf(section) === "older_summaries") continue;
    }

    // Current Wardrobe marker: only the first visible one holds the block.
    if (section.isMarker === "true" && markerTypeOf(section) === "current_wardrobe") {
      if (currentWardrobeMarkerPlaced) continue;
      currentWardrobeMarkerPlaced = true;
    }

    // Outlet macros can appear before a lorebook marker, or without one. Scan
    // immediately before the first eligible Outlet-bearing section so excluded
    // impersonation sections and disabled groups cannot consume lorebook timing
    // state or move scan side effects ahead of earlier prompt sections.
    if (!outletScanAttempted && /\{\{\s*outlet\s*::/i.test(section.content)) {
      outletScanAttempted = true;
      try {
        await ensureLorebookScan(markerCtx);
      } catch (err) {
        macroCtx.outlets = {};
        logger.warn(err, "[prompt] Outlet lorebook scan failed");
      }
    }

    // Track whether a chat_summary marker is present in the preset
    if (section.isMarker === "true" && section.markerConfig) {
      try {
        const mc = JSON.parse(section.markerConfig) as MarkerConfig;
        if (mc.type === "chat_summary") hasChatSummaryMarker = true;
      } catch {
        /* ignore */
      }
    }

    let resolved: ResolvedSection | null;
    try {
      resolved = await resolveSection(section, {
        macroCtx,
        markerCtx,
        macroOptions: deferAllMacroOptions(),
        wrapFormat,
        runtimeAgentData: input.runtimeAgentData ?? {},
        runtimeAgentTypesUsed,
        usedImageOutlets,
        historySplit,
      });
    } catch (err) {
      logger.warn(err, "[prompt] Skipping section %s after marker expansion failed", section.id);
      continue;
    }

    if (!resolved) continue;
    if (resolved.isIdMacroCards && !idMacroCardMarkerSection) {
      idMacroCardMarkerSection = resolved;
    }

    if (!resolved.isChatHistory && section.injectionPosition === "depth" && section.injectionDepth >= 0) {
      depthSections.push(resolved);
    } else {
      orderedSections.push(resolved);
    }
  }

  const referencedCardContent = referencedCardContextBlocks.join("\n");
  if (referencedCardContent && idMacroCardMarkerSection) {
    idMacroCardMarkerSection.messages = [
      { role: idMacroCardMarkerSection.role, content: referencedCardContent, contextKind: "prompt" },
    ];
  }

  // Phase 2: Group wrapping
  // Build ordered messages, wrapping grouped sections
  const messages: ChatMLMessage[] = [];
  const processedSections = new Set<string>();

  // Process in section order, grouping adjacent sections in the same group
  for (let i = 0; i < orderedSections.length; i++) {
    const section = orderedSections[i]!;
    if (processedSections.has(section.id)) continue;

    if (section.groupId && !section.isChatHistory) {
      // Collect all consecutive sections in the same group
      const groupSections: ResolvedSection[] = [section];
      processedSections.add(section.id);

      for (let j = i + 1; j < orderedSections.length; j++) {
        const next = orderedSections[j]!;
        if (next.isChatHistory || next.groupId !== section.groupId) break;
        groupSections.push(next);
        processedSections.add(next.id);
      }

      const group = groupMap.get(section.groupId);
      if (group) {
        let groupMessages = buildGroupMessages(groupSections, group, wrapFormat);
        // A group with nothing but one slot marker goes whole when its slot stays empty.
        for (const slot of placedSlots) {
          const onlySlot = groupSections.every((member) =>
            member.messages.every((message) => {
              const text = message.content.trim();
              return text === "" || text === slot.token;
            }),
          );
          if (!onlySlot) continue;
          groupMessages = groupMessages.map((message) =>
            message.content.includes(slot.token)
              ? { ...message, content: slot.markOnlyGroup(message.content) }
              : message,
          );
        }
        messages.push(
          ...(input.advancedMemory ? guardAdvancedMemoryGroup(groupMessages, advancedMemoryPlacements) : groupMessages),
        );
      } else {
        // Group not found — just add sections directly
        for (const gs of groupSections) {
          messages.push(...gs.messages);
        }
      }
    } else {
      processedSections.add(section.id);
      if (section.isChatHistory) {
        messages.push(...section.messages);
      } else {
        messages.push(...section.messages.map((message) => ({ ...message, contextKind: "prompt" as const })));
      }
    }
  }
  if (historySplit.kind === "split") tagSectionsBetweenHistoryParts(messages);
  if (referencedCardContent && !idMacroCardMarkerSection) {
    messages.unshift({
      role: "system",
      content: referencedCardContent,
      contextKind: "prompt",
    });
  }

  if (input.advancedMemory) {
    const fallbackMessages = ADVANCED_MEMORY_MARKER_TYPES.filter(
      (type) => !advancedMemoryPlacements.some((placement) => placement.markerType === type),
    ).map((type) => {
      const placement = createAdvancedMemoryPlacement(type, wrapFormat);
      advancedMemoryPlacements.push(placement);
      return { role: placement.role, content: placement.token, contextKind: "prompt" as const };
    });
    // Place fallbacks while history is still distinct: strict roles can merge it with an authored user section.
    const historyIndex = messages.findIndex((message) => message.contextKind === "history");
    messages.splice(historyIndex >= 0 ? historyIndex : messages.length, 0, ...fallbackMessages);
  }

  // Only after an existing system message: without one, the first may be a depth section added in Phase 5, so the
  // caller places the block after assembly instead.
  const firstSystem = messages.findIndex((message) => message.role === "system");
  if (
    input.sendOtherPublicFaces &&
    input.otherPublicFacesDefaultSlot &&
    !placedSlots.has(otherPublicFacesSlot) &&
    firstSystem >= 0
  ) {
    messages.splice(firstSystem + 1, 0, { role: "system", content: otherPublicFacesSlot.token, contextKind: "prompt" });
  }

  // Phase 3: Adjacent same-role merging
  let finalMessages =
    input.deferMessagePostProcessing || !formatting.strictRoleFormatting ? messages : mergeAdjacentMessages(messages);

  // Phase 4: Squash leading system messages if enabled
  if (formatting.squashSystemMessages && !input.deferMessagePostProcessing) {
    finalMessages = squashLeadingSystemMessages(finalMessages);
  }

  // Phase 5: Inject depth-based sections
  // Includes both preset sections with depth injection AND lorebook depth entries
  const allDepthEntries: Array<{ content: string; role: string; depth: number }>[] = [];

  if (depthSections.length > 0) {
    allDepthEntries.push(
      depthSections.flatMap((s) =>
        s.messages
          .filter((m) => m.content?.trim())
          .map((m) => ({
            content: m.content,
            role: m.role as "system" | "user" | "assistant",
            depth: s.depth,
          })),
      ),
    );
  }

  if (markerCtx.lorebookDepthEntries && markerCtx.lorebookDepthEntries.length > 0) {
    allDepthEntries.push(markerCtx.lorebookDepthEntries);
  }

  const characterAdvancedPromptEntries = await collectCharacterAdvancedPromptEntries(
    input.db,
    input.characterIds,
    macroCtx,
    wrapFormat,
    input.onCharacterPostHistoryResolved,
    markerCtx.impersonatePublicFaces,
    cardTexts,
    hasCurrentWardrobeMarker ? null : (input.groupCharacterIds ?? input.characterIds),
    input.lorebookScanMessages ?? input.chatMessages,
  );
  if (characterAdvancedPromptEntries.length > 0) {
    allDepthEntries.push(characterAdvancedPromptEntries);
  }

  const combinedDepthEntries = allDepthEntries.flat();
  if (combinedDepthEntries.length > 0) {
    const historyBounds = findHistoryBounds(finalMessages);
    finalMessages = injectAtDepth(
      finalMessages,
      combinedDepthEntries as Array<{ content: string; role: "system" | "user" | "assistant"; depth: number }>,
      historyBounds
        ? {
            minIndex: historyBounds.start,
            anchorIndex: historyBounds.end,
            // A split history has blocks between its parts: depth counts chat messages only.
            ...(historySplit.kind === "split" ? { historyIndexes: historyMessageIndexes(finalMessages) } : {}),
          }
        : undefined,
    );
    lorebookDepthEntriesCount = combinedDepthEntries.length;
  }

  // Phase 6: Strict role formatting
  // Keeps explicit section roles while folding system blocks to the front and
  // merging adjacent same-role messages.
  if (formatting.strictRoleFormatting && !input.deferMessagePostProcessing) {
    finalMessages = enforceStrictRoles(finalMessages);
  }

  // Phase 7: Fallback chat summary injection
  // A chat_summary marker owns placement when present. Without one, enabled
  // summaries belong at the end of the system prompt block, before history.
  if (input.advancedMemory) {
    if (!input.deferAdvancedMemory) {
      finalMessages = resolveAdvancedMemoryPrompt(finalMessages, advancedMemoryPlacements, input.advancedMemory);
    }
  } else if (!hasChatSummaryMarker) {
    finalMessages = appendFallbackChatSummaryToSystemPrompt(
      finalMessages,
      markerCtx.chatSummary,
      wrapFormat,
      macroCtx,
      deferAllMacroOptions(),
      input.chatSummaryReaders,
      chatSummaryLayout,
      input.separateSummaryForCache === true,
    );
  }

  if (markerCtx.lorebookScanResult?.imageEntries) {
    markerCtx.lorebookScanResult = keepLorebookRescan(markerCtx.lorebookScanResult, {
      ...markerCtx.lorebookScanResult,
      imageEntries: markerCtx.lorebookScanResult.imageEntries
        .filter((entry) =>
          entry.position === 7
            ? usedImageOutlets.has(entry.outletName ?? "")
            : entry.position === 2 ||
              (entry.position <= 1 &&
                markerCtx.lorebookPositionsEmitted?.has(entry.position <= 0 ? "before" : "after")),
        )
        .map((entry) => (entry.position === 7 ? { ...entry, outletUsed: true } : entry)),
    });
  }

  // Phase 8: Single user message mode
  // Collapses entire prompt into one user message.
  if (formatting.singleUserMessage && !input.deferMessagePostProcessing) {
    const combined = finalMessages
      .map((m) => {
        if (m.role !== "user") return `[${m.role.toUpperCase()}]\n${m.content}`;
        return m.content;
      })
      .join("\n\n");
    finalMessages = [{ role: "user", content: combined }];
  }

  // Final: Drop messages with no text, keeping a turn that is only images or files (#9765)
  if (!input.deferMemoryRecall) finalMessages = memoryRecallSlot.strip(finalMessages);
  finalMessages = finalMessages.filter((m) => m.content?.trim() || m.images?.length || m.files?.length);

  return {
    messages: finalMessages,
    parameters,
    macroVariables: { ...macroCtx.variables },
    macroAgentData: { ...(macroCtx.agentData ?? {}) },
    resolvedPersonaExamples: [...resolvedPersonaExamples],
    referencedCharacterIds: Object.keys(macroCtx.characterReferences ?? {}),
    cardTexts,
    referenceMacros: {
      characterReferences: macroCtx.characterReferences,
      characterReferenceProfiles: macroCtx.characterReferenceProfiles,
      personaReferences: macroCtx.personaReferences,
      personaReferenceProfiles: macroCtx.personaReferenceProfiles,
    },
    lorebookDepthEntriesCount,
    ...(markerCtx.updatedEntryStateOverrides
      ? { updatedEntryStateOverrides: markerCtx.updatedEntryStateOverrides }
      : {}),
    ...(markerCtx.updatedEntryTimingStates !== undefined
      ? { updatedEntryTimingStates: markerCtx.updatedEntryTimingStates }
      : {}),
    ...(markerCtx.lorebookScanResult
      ? {
          lorebookScanResult: markerCtx.lorebookScanResult,
          lorebookActivatedEntries: markerCtx.lorebookScanResult.activatedEntries,
          lorebookBudgetSkippedEntries: markerCtx.lorebookScanResult.budgetSkippedEntries,
        }
      : {}),
    ...(runtimeAgentTypesUsed.size > 0 ? { runtimeAgentTypesUsed: Array.from(runtimeAgentTypesUsed) } : {}),
    ...(input.advancedMemory ? { advancedMemoryPlacements } : {}),
  };
}

// Internal Types

interface ResolvedSection {
  id: string;
  groupId: string | null;
  role: "system" | "user" | "assistant";
  messages: ChatMLMessage[];
  depth: number;
  isChatHistory?: boolean;
  /** Placement placeholder for dynamically discovered character-ID macro cards. */
  isIdMacroCards?: boolean;
}

function markerTypeOf(section: { markerConfig?: string | null }): MarkerConfig["type"] | undefined {
  if (!section.markerConfig) return undefined;
  try {
    return (JSON.parse(section.markerConfig) as MarkerConfig).type;
  } catch {
    return undefined;
  }
}

/**
 * How a preset's history markers send the chat history. With an enabled Recent History after an enabled Chat History,
 * the history is split: Chat History sends the older messages and the first Recent History the newest ones.
 * A Recent History with no Chat History sends the whole history; one above Chat History, or a second one, sends nothing.
 */
type HistorySplit =
  | { kind: "none"; recentSectionId?: undefined; chatHistoryConfig?: undefined; recentMessages?: undefined }
  | { kind: "standalone"; recentSectionId: string; chatHistoryConfig?: undefined; recentMessages?: undefined }
  | { kind: "ignored"; recentSectionId?: undefined; chatHistoryConfig?: undefined; recentMessages?: undefined }
  | { kind: "split"; recentSectionId: string; chatHistoryConfig: MarkerConfig; recentMessages: number };

function planHistorySplit(
  sectionOrder: readonly string[],
  sectionMap: ReadonlyMap<string, AssemblerInput["sections"][number]>,
  groupMap: ReadonlyMap<string, AssemblerInput["groups"][number]>,
): HistorySplit {
  const markers = sectionOrder.flatMap((sectionId) => {
    const section = sectionMap.get(sectionId);
    if (!section || section.enabled !== "true" || section.isMarker !== "true" || !section.markerConfig) return [];
    const group = section.groupId ? groupMap.get(section.groupId) : undefined;
    if (group && group.enabled !== "true") return [];
    try {
      const config = JSON.parse(section.markerConfig) as MarkerConfig;
      return config?.type === "chat_history" || config?.type === "recent_history" ? [{ section, config }] : [];
    } catch {
      return [];
    }
  });
  const recentIndex = markers.findIndex((marker) => marker.config.type === "recent_history");
  if (recentIndex < 0) return { kind: "none" };
  const recent = markers[recentIndex]!;
  const chatIndex = markers.findIndex((marker) => marker.config.type === "chat_history");
  if (chatIndex < 0) return { kind: "standalone", recentSectionId: recent.section.id };
  if (chatIndex > recentIndex) return { kind: "ignored" };
  const requested = recent.config.recentHistoryOptions?.recentMessages;
  const recentMessages = Math.min(
    RECENT_HISTORY_MAX_MESSAGES,
    Math.max(
      1,
      Math.floor(typeof requested === "number" && requested > 0 ? requested : RECENT_HISTORY_DEFAULT_MESSAGES),
    ),
  );
  return {
    kind: "split",
    recentSectionId: recent.section.id,
    chatHistoryConfig: markers[chatIndex]!.config,
    recentMessages,
  };
}

/** What a history marker sends under the preset's split: a part of the history, or nothing (null). */
function historyPartForSection(
  sectionId: string,
  type: "chat_history" | "recent_history",
  split: HistorySplit,
): ChatHistoryPart | null {
  if (type === "chat_history") {
    return split.kind === "split" ? { kind: "past", recentMessages: split.recentMessages } : { kind: "all" };
  }
  if (sectionId !== split.recentSectionId) return null;
  return split.kind === "split" ? { kind: "recent", recentMessages: split.recentMessages } : { kind: "all" };
}

/**
 * Preset blocks between the two history parts sit inside the conversation, like depth injections: tag them the same,
 * so strict-role formatting gives a system block its own turn there instead of merging it into a chat message.
 */
function tagSectionsBetweenHistoryParts(messages: ChatMLMessage[]): void {
  let lastPast = -1;
  for (let index = 0; index < messages.length; index++) if (messages[index]!.historyPart === "past") lastPast = index;
  const firstRecent = messages.findIndex((message) => message.historyPart === "recent");
  // The history cache breakpoint goes on the newest older message whose text stays the same next turn. With XML the
  // last one ends on </chat_history>, which moves to a newer message next turn, so the one before it is marked.
  const closesPart = lastPast >= 0 && /<\/chat_history>\s*$/iu.test(messages[lastPast]!.content);
  const anchor = closesPart ? lastPast - 1 : lastPast;
  if (anchor >= 0 && messages[anchor]!.historyPart === "past") {
    messages[anchor] = { ...messages[anchor]!, historyCacheBreakpoint: true };
  }
  if (lastPast < 0 || firstRecent < 0) return;
  for (let index = lastPast + 1; index < firstRecent; index++) {
    const message = messages[index]!;
    if (message.contextKind !== "history") messages[index] = { ...message, contextKind: "injection" };
  }
}

function historyMessageIndexes(messages: ChatMLMessage[]): number[] {
  return messages.flatMap((message, index) => (message.contextKind === "history" ? [index] : []));
}

interface ResolveSectionCtx {
  macroCtx: MacroContext;
  markerCtx: MarkerContext;
  macroOptions?: ResolveMacroOptions;
  wrapFormat: WrapFormat;
  runtimeAgentData: Record<string, string | RuntimeAgentData>;
  runtimeAgentTypesUsed: Set<string>;
  usedImageOutlets: Set<string>;
  historySplit: HistorySplit;
}

// Section Resolution

async function resolveSection(
  section: AssemblerInput["sections"][number],
  ctx: ResolveSectionCtx,
): Promise<ResolvedSection | null> {
  const role = section.role as "system" | "user" | "assistant";

  let content = section.content;
  let contentMacrosResolved = false;
  let macroOptions = ctx.macroOptions;
  let runtimeAgentText = "";
  let runtimeAgentStartToken: string | undefined;
  let runtimeAgentEndToken: string | undefined;
  let summaryCacheSegment = false;
  const wrapperName = section.name;

  // Handle marker sections
  if (section.isMarker === "true" && section.markerConfig) {
    const markerConfig = JSON.parse(section.markerConfig) as MarkerConfig;
    summaryCacheSegment =
      markerConfig.type === "chat_summary" &&
      role === "system" &&
      ctx.markerCtx.separateSummaryForCache === true &&
      !ctx.markerCtx.advancedMemory;
    if (markerConfig.type === "id_macro_cards") {
      return {
        id: section.id,
        groupId: section.groupId,
        role,
        messages: [],
        depth: section.injectionDepth,
        isIdMacroCards: true,
      };
    }
    const runtimeAgentType =
      markerConfig.type === "agent_data" && markerConfig.agentType ? markerConfig.agentType : null;
    const runtimeAgentData = runtimeAgentType !== null ? ctx.runtimeAgentData[runtimeAgentType] : undefined;
    const normalizedRuntimeAgentData: RuntimeAgentData =
      typeof runtimeAgentData === "string"
        ? { text: runtimeAgentData }
        : {
            text: runtimeAgentData?.text ?? "",
            startToken: runtimeAgentData?.startToken,
            endToken: runtimeAgentData?.endToken,
          };
    runtimeAgentText = sanitizePromptLeaf(normalizedRuntimeAgentData.text, ctx.wrapFormat);
    runtimeAgentStartToken = normalizedRuntimeAgentData.startToken;
    runtimeAgentEndToken = normalizedRuntimeAgentData.endToken;
    const hasRuntimeAgentData =
      runtimeAgentType !== null && Object.prototype.hasOwnProperty.call(ctx.runtimeAgentData, runtimeAgentType);
    const historyPart =
      markerConfig.type === "chat_history" || markerConfig.type === "recent_history"
        ? historyPartForSection(section.id, markerConfig.type, ctx.historySplit)
        : undefined;
    if (historyPart === null) return null;
    const expanded = hasRuntimeAgentData
      ? { content: runtimeAgentText }
      : historyPart
        ? await expandChatHistory(
            historyPart.kind === "all" ? markerConfig : ctx.historySplit.chatHistoryConfig!,
            ctx.markerCtx,
            historyPart,
          )
        : await expandMarker(markerConfig, ctx.markerCtx, ctx.macroOptions);

    // Chat history marker returns multiple messages
    if ((markerConfig.type === "chat_history" || markerConfig.type === "recent_history") && expanded.messages) {
      return {
        id: section.id,
        groupId: section.groupId,
        role,
        messages: expanded.messages,
        depth: section.injectionDepth,
        isChatHistory: true,
      };
    }

    // Agent data markers: if section has editable content with {{agent::TYPE}} macro,
    // inject expanded data via the macro context so the user's template is preserved
    if (markerConfig.type === "agent_data" && section.content && section.content.trim()) {
      const agentType = markerConfig.agentType ?? "";
      ctx.macroCtx.agentData = {
        ...ctx.macroCtx.agentData,
        [agentType]: hasRuntimeAgentData ? runtimeAgentText : expanded.content,
      };
      if (hasRuntimeAgentData) {
        ctx.runtimeAgentTypesUsed.add(agentType);
      }
      content = section.content;
    } else {
      // Other markers return content to be wrapped
      content = expanded.content;
      contentMacrosResolved =
        markerConfig.type === "character" ||
        markerConfig.type === "persona" ||
        markerConfig.type === "chat_summary" ||
        markerConfig.type === "older_summaries" ||
        markerConfig.type === "dialogue_examples" ||
        markerConfig.type === "agent_data" ||
        markerConfig.type === "world_info_before" ||
        markerConfig.type === "world_info_after" ||
        markerConfig.type === "lorebook" ||
        markerConfig.type === "current_wardrobe";
      if (contentMacrosResolved) {
        macroOptions = undefined;
      }
      if (!content.trim()) return null;
    }
  }

  // Track only outlets that macro resolution actually reads, so conditionals that drop one also drop its images.
  const imageOutlets = new Set<string>();
  const outlets = ctx.macroCtx.outlets;
  const macroCtx = outlets
    ? {
        ...ctx.macroCtx,
        outlets: new Proxy(outlets, {
          get(target, key, receiver) {
            if (typeof key === "string" && Object.hasOwn(target, key)) imageOutlets.add(key);
            return Reflect.get(target, key, receiver);
          },
        }),
      }
    : ctx.macroCtx;

  content = contentMacrosResolved ? content : resolveMacros(content, macroCtx, macroOptions);
  // An image-only Outlet resolves to empty text but still claims its images.
  for (const name of imageOutlets) ctx.usedImageOutlets.add(name);
  if (!content.trim()) return null;
  const shouldWrapRuntimeAgentSection = Boolean(
    runtimeAgentStartToken &&
    runtimeAgentEndToken &&
    runtimeAgentText.trim().length > 0 &&
    content.includes(runtimeAgentText),
  );

  // Auto-wrap in the preset's format unless this prompt block opts out (markers always keep their wrapper)
  const skipWrap = section.skipWrap === "true" && section.isMarker !== "true";
  const wrapped = wrapContent(content, wrapperName, skipWrap ? "none" : ctx.wrapFormat);
  const messageContent = shouldWrapRuntimeAgentSection
    ? `${runtimeAgentStartToken}${wrapped || content}${runtimeAgentEndToken}`
    : wrapped || content;

  return {
    id: section.id,
    groupId: section.groupId,
    role,
    messages: [
      { role, content: messageContent, contextKind: "prompt", ...(summaryCacheSegment ? { summaryCacheSegment } : {}) },
    ],
    depth: section.injectionDepth,
  };
}

// Group Building

/**
 * Build messages for a group of sections.
 * If all sections share the same role, wrap them in a group tag.
 * If roles differ, create separate messages per role (no group wrapping across roles).
 */
/**
 * A group holding Past Events on a caching connection (`summaryCacheSegment`): the group's text splits into two system
 * messages at the line where Past Events starts, so the fixed part before it can stay cached when a summary changes.
 * Joined, the two read exactly as the whole group. Anything that cannot be split cleanly stays one message.
 */
function splitGroupAtSummaryCacheSegment(
  sections: ResolvedSection[],
  groupName: string,
  wrapFormat: WrapFormat,
  content: string,
): ChatMLMessage[] {
  const whole: ChatMLMessage[] = [{ role: sections[0]!.role, content, contextKind: "prompt" }];
  const parts = sections.flatMap((section) => section.messages);
  const segmentIndex = parts.findIndex((message) => message.summaryCacheSegment === true);
  if (segmentIndex <= 0 || sections[0]!.role !== "system") return whole;
  // Wrap again with a one-line stand-in for Past Events onward, to find where that line starts in the group's text.
  const marker = `\u0000past-events-${Date.now().toString(36)}\u0000`;
  const probeInner = [...parts.slice(0, segmentIndex).map((message) => message.content), marker].join("\n\n");
  const probe = wrapGroup(probeInner, groupName, wrapFormat) || probeInner;
  const markerAt = probe.indexOf(marker);
  if (markerAt < 0) return whole;
  const cut = probe.lastIndexOf("\n", markerAt) + 1;
  if (cut <= 0 || probe.slice(0, cut) !== content.slice(0, cut)) return whole;
  return [
    { role: "system", content: content.slice(0, cut), contextKind: "prompt" },
    { role: "system", content: content.slice(cut), contextKind: "prompt", summaryCacheSegment: true },
  ];
}

function buildGroupMessages(
  sections: ResolvedSection[],
  group: { name: string },
  wrapFormat: WrapFormat,
): ChatMLMessage[] {
  // Check if all sections share the same role
  const roles = new Set(sections.map((s) => s.role));

  if (roles.size === 1) {
    // All same role — combine content and wrap in group
    const innerContent = sections.flatMap((s) => s.messages.map((m) => m.content)).join("\n\n");
    const wrapped = wrapGroup(innerContent, group.name, wrapFormat);
    return splitGroupAtSummaryCacheSegment(sections, group.name, wrapFormat, wrapped || innerContent);
  }

  // Mixed roles — group consecutive same-role sections and wrap each group
  const result: ChatMLMessage[] = [];
  let currentRole: string | null = null;
  let currentParts: string[] = [];

  const flush = () => {
    if (currentRole && currentParts.length > 0) {
      const combined = currentParts.join("\n\n");
      // When roles are mixed, don't apply group wrapping (it would lose the role split)
      result.push({
        role: currentRole as "system" | "user" | "assistant",
        content: combined,
        contextKind: "prompt",
      });
    }
    currentParts = [];
  };

  for (const section of sections) {
    if (section.role !== currentRole) {
      flush();
      currentRole = section.role;
    }
    for (const msg of section.messages) {
      currentParts.push(msg.content);
    }
  }
  flush();

  return result;
}

// Helpers

/**
 * Enforce strict role formatting:
 * 1. System messages are kept as system and merged into the leading system block.
 * 2. User/assistant sections keep their configured role.
 * 3. Adjacent same-role user/assistant messages are merged instead of coercing roles.
 */
function findHistoryBounds(messages: ChatMLMessage[]): { start: number; end: number } | null {
  let start = -1;
  let end = -1;
  for (let i = 0; i < messages.length; i++) {
    if (messages[i]!.contextKind === "history") {
      if (start === -1) start = i;
      end = i + 1;
    }
  }
  return start >= 0 ? { start, end } : null;
}

export function appendFallbackChatSummaryToSystemPrompt(
  messages: ChatMLMessage[],
  chatSummary: string | null,
  wrapFormat: WrapFormat,
  macroCtx: MacroContext,
  macroOptions?: ResolveMacroOptions,
  readers?: readonly CharacterMacroProfile[],
  layout?: ChatSummaryPromptLayout | null,
  /** A caching connection: Past Events becomes its own system message after the system prompt. */
  separateForCache = false,
): ChatMLMessage[] {
  const summary = (
    layout
      ? renderChatSummaryLayout(layout, macroCtx, macroOptions, readers, wrapFormat)
      : sanitizePromptLeaf(resolveChatSummaryMacros(chatSummary ?? "", macroCtx, macroOptions, readers), wrapFormat)
  ).trim();
  if (!summary) return messages;

  const wrapped = wrapContent(summary, "Chat Summary", wrapFormat).trim();
  if (!wrapped) return messages;

  const next = messages.map((message) => ({ ...message }));
  let lastLeadingSystemIdx = -1;
  for (let i = 0; i < next.length; i++) {
    const message = next[i]!;
    if (message.role !== "system" || message.contextKind === "history") break;
    lastLeadingSystemIdx = i;
  }

  if (lastLeadingSystemIdx >= 0 && separateForCache) {
    const target = next[lastLeadingSystemIdx]!;
    next[lastLeadingSystemIdx] = { ...target, content: endBeforeSummaryCacheSegment(target.content) };
    next.splice(lastLeadingSystemIdx + 1, 0, {
      role: "system",
      content: wrapped,
      contextKind: "prompt",
      summaryCacheSegment: true,
    });
    return next;
  }
  if (lastLeadingSystemIdx >= 0) {
    const target = next[lastLeadingSystemIdx]!;
    next[lastLeadingSystemIdx] = {
      ...target,
      content: `${target.content}\n\n${wrapped}`,
      contextKind: target.contextKind ?? "prompt",
    };
    return next;
  }

  return [{ role: "system", content: wrapped, contextKind: "prompt" }, ...next];
}

function enforceStrictRoles(messages: ChatMLMessage[]): ChatMLMessage[] {
  if (messages.length === 0) return messages;

  const mergeInto = (target: ChatMLMessage, source: ChatMLMessage) => {
    target.content += "\n\n" + source.content;
    if (target.contextKind !== source.contextKind) {
      delete target.contextKind;
    }
    if (source.images?.length) {
      target.images = [...(target.images ?? []), ...source.images];
    }
    if (source.files?.length) {
      target.files = [...(target.files ?? []), ...source.files];
    }
    if (source.providerMetadata) {
      target.providerMetadata = source.providerMetadata;
    }
  };

  // Step 1: Collect leading system block.
  const result: ChatMLMessage[] = [];
  let idx = 0;
  while (idx < messages.length && messages[idx]!.role === "system") {
    const msg = messages[idx]!;
    const leadingSystem = result[result.length - 1];
    if (leadingSystem && startsSummaryCacheSegment(leadingSystem, msg)) {
      leadingSystem.content = endBeforeSummaryCacheSegment(leadingSystem.content);
      result.push({ ...msg });
    } else if (leadingSystem?.role === "system" && hasSamePromptAudience(leadingSystem, msg)) {
      mergeInto(leadingSystem, msg);
    } else {
      result.push({ ...msg });
    }
    idx++;
  }

  for (; idx < messages.length; idx++) {
    const msg = messages[idx]!;

    if (msg.role === "system") {
      const prev = result[result.length - 1];
      if (prev?.role === "system" && hasSamePromptAudience(prev, msg)) mergeInto(prev, msg);
      else result.push({ ...msg });
      continue;
    }

    const prev = result[result.length - 1];
    const sameCharacter = (prev?.characterId ?? null) === (msg.characterId ?? null);
    if (
      prev &&
      prev.role === msg.role &&
      sameCharacter &&
      hasSamePromptAudience(prev, msg) &&
      !(msg.role === "assistant" && (prev.providerMetadata || msg.providerMetadata))
    ) {
      mergeInto(prev, msg);
    } else {
      result.push({ ...msg });
    }
  }

  return result;
}
