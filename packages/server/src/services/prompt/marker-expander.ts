// Marker Expander — Resolves special marker
// sections into actual content at assembly time.
import { renderChatSummaryLayout, type ChatSummaryPromptLayout } from "./chat-summary-layout.js";
import type { DB } from "../../db/connection.js";
import type { CapabilityLorebookContext } from "../capability-packages/capability-lorebook-claims.service.js";
import { logger } from "../../lib/logger.js";
import {
  activeWardrobeOutfitText,
  formatRpgStatsForPrompt,
  isExternallyImportedAgent,
  publicAgentOutput,
  resolveMacros,
  steppedCutIndex,
} from "@marinara-engine/shared";
import type {
  CharacterMacroProfile,
  MarkerConfig,
  ChatMLMessage,
  CharacterData,
  WrapFormat,
  RPGStatsConfig,
  LorebookEntryTimingState,
  MacroContext,
  ResolveMacroOptions,
} from "@marinara-engine/shared";
import { characterHasLivePools } from "../agents/agent-tracker-context.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import type { SwipeOverride } from "../storage/lorebook-provenance.js";
import type { ActiveEntriesRead } from "../storage/lorebooks.storage.js";
import { getCustomAgentImportPolicy } from "../agents/custom-agent-import-policy.service.js";
import {
  processLorebooks,
  type LorebookDecisionResolver,
  type LorebookFinalContentResolver,
  type LorebookScanResult,
} from "../lorebook/index.js";
import { COMMITTED_TRACKER_AGENT_TYPES } from "../generation/committed-tracker-context.js";
import { cardPromptText, impersonatePublicFaceText, recordCardText, type PromptCardTexts } from "./card-text.js";
import { wrapContent } from "./format-engine.js";
import { advancedMemoryMarkerContent, type AdvancedMemoryPromptParts } from "./advanced-memory-prompt.js";
import { sanitizeExampleDialoguePromptLeaf, sanitizePromptLeaf } from "./prompt-escaping.js";
import { currentWardrobeText, resolveChatSummaryMacros } from "./macro-context.js";

/** World-info positions a lorebook marker can place: position 0 (before) and position 1 (after). */
export type LorebookMarkerPosition = "before" | "after";

export interface MarkerContext {
  db: DB;
  chatId: string;
  /** The card whose system prompt is sent as the preset's Main prompt (card-main-prompt.ts), so not in its card. */
  cardSystemPromptAsMain?: string | null;
  agentHistoryMessageId?: string;
  characterIds: string[];
  /** The whole active cast for the Current Wardrobe marker (an Individual turn scopes `characterIds` to the speaker). */
  wardrobeCharacterIds?: string[];
  /** Character scope used only for lorebook matching. */
  lorebookCharacterIds?: string[];
  personaId?: string | null;
  personaName: string;
  personaDescription: string;
  personaFields?: {
    example?: string;
    personality?: string;
    scenario?: string;
    backstory?: string;
    appearance?: string;
    publicFace?: string;
  };
  /** #10252: the Persona marker sends the persona's Public Face, when it has one, in place of its card fields. */
  sendPersonaPublicFace?: boolean;
  /** Raw personaStats JSON (for rpgStats injection) */
  personaStats?: any;
  personaPoolsLive?: boolean;
  liveCharacterPoolKeys?: ReadonlySet<string>;
  chatMessages: ChatMLMessage[];
  /** Chat setting "Drop in steps of": Chat History's Max messages lets old messages go this many at once. */
  historyDropStep?: number;
  /** A caching connection keeps Past Events as its own system message (see `summaryCacheSegment`). */
  separateSummaryForCache?: boolean;
  /** Optional scan-only messages for lorebook matching. */
  lorebookScanMessages?: ChatMLMessage[];
  chatSummary: string | null;
  /** Characters a merged group reply may voice; the Chat Summary marks who knows what (#7252). */
  chatSummaryReaders?: readonly CharacterMacroProfile[];
  /** The summary as headed entries or older/recent buckets; null keeps the one compiled `chatSummary` text. */
  chatSummaryLayout?: ChatSummaryPromptLayout | null;
  /** The recalled older summaries, when the Older Summaries marker takes them from Chat Summary. */
  olderSummariesLayout?: ChatSummaryPromptLayout | null;
  advancedMemory?: AdvancedMemoryPromptParts;
  wrapFormat: WrapFormat;
  /** When false, agent_data markers expand to empty strings */
  enableAgents: boolean;
  /** Per-chat list of active agent type IDs (empty = no active agents, marker expansion suppressed) */
  activeAgentIds: string[];
  /** Per-chat list of manually activated lorebook IDs from chat settings */
  activeLorebookIds: string[];
  /** Entries attached to the exact current hierarchical location. */
  forcedLorebookEntryIds?: string[];
  /** Lorebook IDs that should be excluded even if otherwise scoped to the chat. */
  excludedLorebookIds?: string[];
  capabilityLorebookContext?: CapabilityLorebookContext;
  presetOutletNames?: string[];
  /** Source agent IDs whose generated lorebooks should be excluded from scanning. */
  excludedLorebookSourceAgentIds?: string[];
  /** #9999: a regenerate's swipe override for the lorebook scan (see SwipeOverride). */
  swipeOverride?: SwipeOverride;
  /** The active entries this request has already read, for the lorebook scan. */
  activeEntriesRead?: ActiveEntriesRead;
  /** When true, lorebook markers expand to empty content without scanning global or scoped lorebooks. */
  disableLorebooks?: boolean;
  /** Pre-computed embedding of the chat context for semantic lorebook matching. */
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
  /** Generation trigger labels used by per-entry lorebook include/exclude filters. */
  generationTriggers?: string[];
  /** Preview/debug expansion: lorebook markers should not consume timing or ephemeral state. */
  previewOnly?: boolean;
  /** Resolves prompt macros for final included lorebook entries. May apply macro side effects. */
  resolveLorebookContent?: LorebookFinalContentResolver;
  /** Answers entries' decision statements (#6570); omitted, decision entries read as no. */
  resolveLorebookDecisions?: LorebookDecisionResolver;
  /** Standard prompt macro context used before escaping marker leaf text. */
  macroCtx: MacroContext;
  /** Collector for lorebook depth entries — populated during expansion, consumed by the assembler. */
  lorebookDepthEntries?: Array<{ content: string; role: "system" | "user" | "assistant"; depth: number }>;
  /** Collector for updated entry state overrides after ephemeral processing — saved to chat metadata by caller. */
  updatedEntryStateOverrides?: Record<string, { ephemeral?: number | null; enabled?: boolean }>;
  /** Collector for updated sticky/cooldown/delay timing state — saved to chat metadata by caller. */
  updatedEntryTimingStates?: Record<string, LorebookEntryTimingState>;
  /** Cached lorebook scan for all lorebook marker sections in this prompt build. */
  lorebookScanResult?: LorebookScanResult;
  /**
   * World-info positions already emitted by a lorebook marker in this prompt build.
   * Each position (before / after) is inserted at most once, so a preset with several
   * lorebook markers cannot duplicate the same entries across placeholders.
   */
  lorebookPositionsEmitted?: Set<LorebookMarkerPosition>;
  /** Adds context for character-ID macros found only after lorebook activation. */
  onLorebookScan?: (result: LorebookScanResult) => Promise<void>;
  /** True once the activated lorebook callback has completed. */
  lorebookScanCallbackApplied?: boolean;
  /** True once cached lorebook state/depth side effects have been applied to this marker context. */
  lorebookScanResultApplied?: boolean;
  /** When set, replaces all individual character scenario fields with this shared group scenario. */
  groupScenarioOverrideText?: string | null;
  /** Include card example dialogue in Character Info when the preset has no dedicated marker for it. */
  includeExampleDialogueInCharacterMarker?: boolean;
  /** #9427: an impersonated turn with the Public Faces switch on, so cards with one send only it. */
  impersonatePublicFaces?: boolean;
  /** Collects the text each character's card adds, for Individual group turns (#9904). */
  cardTexts?: PromptCardTexts;
}

export interface ExpandedMarker {
  /** Content to be inserted as the section body */
  content: string;
  /** If the marker produces multiple messages (e.g. chat_history), they go here */
  messages?: ChatMLMessage[];
}

function resolveSanitizedPromptLeaf(
  value: string,
  ctx: MarkerContext,
  macroCtx: MacroContext = ctx.macroCtx,
  macroOptions?: ResolveMacroOptions,
): string {
  return sanitizePromptLeaf(resolveMacros(value, macroCtx, macroOptions), ctx.wrapFormat);
}

const DEFAULT_CHARACTER_MARKER_FIELDS = [
  "description",
  "personality",
  "backstory",
  "appearance",
  "scenario",
  "system_prompt",
];

const CHARACTER_CARD_FIELD_ORDER = new Map(
  ["description", "personality", "backstory", "appearance", "scenario", "mes_example", "example_dialogue"].map(
    (field, index) => [field, index],
  ),
);

/** Keep selected card sections in the same order as the Character editor. */
export function orderCharacterMarkerFields(fields: readonly string[]): string[] {
  return fields
    .map((field, index) => ({ field, index }))
    .sort((left, right) => {
      const leftOrder = CHARACTER_CARD_FIELD_ORDER.get(left.field) ?? Number.POSITIVE_INFINITY;
      const rightOrder = CHARACTER_CARD_FIELD_ORDER.get(right.field) ?? Number.POSITIVE_INFINITY;
      return leftOrder - rightOrder || left.index - right.index;
    })
    .map(({ field }) => field);
}

/** Resolve only the card fields explicitly owned by the Character Info marker. */
export function resolveCharacterMarkerFields(configuredFields: readonly string[] | undefined): string[] {
  return orderCharacterMarkerFields(configuredFields ?? DEFAULT_CHARACTER_MARKER_FIELDS);
}

/**
 * Expand a marker section into actual content based on its type and config.
 */
export async function expandMarker(
  config: MarkerConfig,
  ctx: MarkerContext,
  macroOptions?: ResolveMacroOptions,
): Promise<ExpandedMarker> {
  switch (config.type) {
    case "character":
      return expandCharacter(config, ctx, macroOptions);
    case "persona":
      return expandPersona(config, ctx, macroOptions);
    case "lorebook":
    case "world_info_before":
    case "world_info_after":
      return expandLorebook(config, ctx);
    case "chat_history":
    case "recent_history":
      // The assembler decides how a preset with Recent History splits the history; on its own, either sends all.
      return expandChatHistory(config, ctx);
    case "chat_summary":
      if (ctx.advancedMemory) return { content: advancedMemoryMarkerContent(config.type, ctx.advancedMemory) };
      return expandChatSummary(ctx, macroOptions);
    case "older_summaries":
      return { content: renderSummaryLayout(ctx.olderSummariesLayout, ctx, macroOptions) };
    case "current_scene_summary":
    case "recalled_scenes":
    case "recalled_messages":
      return { content: ctx.advancedMemory ? advancedMemoryMarkerContent(config.type, ctx.advancedMemory) : "" };
    case "dialogue_examples":
      return expandDialogueExamples(config, ctx);
    case "agent_data":
      return expandAgentData(config, ctx);
    case "current_wardrobe":
      return {
        content: await currentWardrobeText(
          ctx.db,
          ctx.wardrobeCharacterIds ?? ctx.characterIds,
          ctx.macroCtx,
          ctx.wrapFormat,
          ctx.lorebookScanMessages ?? ctx.chatMessages,
        ),
      };
    default:
      return { content: "" };
  }
}

// Character

async function expandCharacter(
  config: MarkerConfig,
  ctx: MarkerContext,
  macroOptions?: ResolveMacroOptions,
): Promise<ExpandedMarker> {
  const charStorage = createCharactersStorage(ctx.db);
  const parts: string[] = [];
  for (const charId of ctx.characterIds) {
    const row = await charStorage.getById(charId, ctx.chatId);
    if (!row) continue;
    const data = JSON.parse(row.data) as CharacterData;
    const poolsLive = characterHasLivePools(ctx.liveCharacterPoolKeys, charId, data.name);
    const profile = characterMacroProfileFromData(data);
    const characterMacroContext = macroContextForCharacterProfile(ctx.macroCtx, profile);

    const publicFace = impersonatePublicFaceText(data, ctx.impersonatePublicFaces);
    if (publicFace) {
      const leaf = sanitizePromptLeaf(resolveMacros(publicFace, characterMacroContext), ctx.wrapFormat).trim();
      // "none" drops wrapper labels, so name each face as #9425's block does.
      if (leaf) {
        const faceBlock =
          ctx.wrapFormat === "none"
            ? `${data.name}: ${leaf}`
            : wrapContent(wrapContent(leaf, "public_face", ctx.wrapFormat, 2), data.name, ctx.wrapFormat, 1);
        parts.push(faceBlock);
        recordCardText(ctx.cardTexts?.cards, charId, faceBlock);
      }
      continue;
    }

    let fields = resolveCharacterMarkerFields(config.characterFields);
    if (
      ctx.includeExampleDialogueInCharacterMarker === true &&
      config.characterFields === undefined &&
      !fields.includes("mes_example") &&
      !fields.includes("example_dialogue")
    ) {
      fields = orderCharacterMarkerFields([...fields, "mes_example"]);
    }

    const charParts: string[] = [];
    for (const field of fields) {
      if (field === "name") continue; // Name is used as the parent tag, not a child field
      if (field === "post_history_instructions") continue; // Injected after chat history by the assembler.
      if (field === "system_prompt" && ctx.cardSystemPromptAsMain === charId) continue; // Sent as Main instead.
      // Skip per-character scenario when a group scenario override is active
      if (field === "scenario" && ctx.groupScenarioOverrideText) continue;
      const value = cardPromptText(getCharacterField(data, field, poolsLive));
      if (value) {
        const resolved = resolveMacros(
          value,
          characterMacroContext,
          macroOptions?.onPersonaExampleResolved
            ? { onPersonaExampleResolved: macroOptions.onPersonaExampleResolved }
            : undefined,
        );
        charParts.push(
          wrapContent(
            field === "mes_example" || field === "example_dialogue"
              ? sanitizeExampleDialoguePromptLeaf(resolved, ctx.wrapFormat)
              : sanitizePromptLeaf(resolved, ctx.wrapFormat),
            field,
            ctx.wrapFormat,
            2,
          ),
        );
      }
    }

    // Auto-include RPG attributes if enabled and not already in fields
    if (!fields.includes("stats") && !fields.includes("rpg_attributes")) {
      const statsText = formatRpgStatsForPrompt(data.extensions?.rpgStats as RPGStatsConfig | undefined, {
        pools: !poolsLive,
      });
      if (statsText) {
        charParts.push(wrapContent(resolveSanitizedPromptLeaf(statsText, ctx), "rpg_attributes", ctx.wrapFormat, 2));
      }
    }

    // Always wrap in a character-name parent tag
    const charBlock = charParts.filter(Boolean).join("\n");
    if (charBlock) {
      const wrapped = wrapContent(charBlock, data.name, ctx.wrapFormat, 1);
      parts.push(wrapped);
      recordCardText(ctx.cardTexts?.cards, charId, wrapped);
    }
  }

  // Append group scenario override (replaces individual character scenarios)
  const groupScenarioOverrideText = cardPromptText(ctx.groupScenarioOverrideText);
  if (groupScenarioOverrideText) {
    parts.push(wrapContent(resolveSanitizedPromptLeaf(groupScenarioOverrideText, ctx), "scenario", ctx.wrapFormat, 1));
  }

  return { content: parts.join("\n") };
}

function macroContextForCharacterProfile(base: MacroContext, profile: CharacterMacroProfile): MacroContext {
  return {
    ...base,
    char: profile.name,
    characterFields: {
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
    },
  };
}

/** Exported for the wardrobe regression; `data` is the card as read for the chat (already dressed). */
export function characterMacroProfileFromData(data: CharacterData): CharacterMacroProfile {
  return {
    name: data.name ?? "Character",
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

function getCharacterField(data: CharacterData, field: string, poolsLive = false): string {
  switch (field) {
    case "name":
      return data.name;
    case "description":
      return data.description;
    case "personality":
      return data.personality;
    case "scenario":
      return data.scenario;
    case "first_mes":
      return data.first_mes;
    case "system_prompt":
      return data.system_prompt;
    case "post_history_instructions":
      return data.post_history_instructions;
    case "mes_example":
    case "example_dialogue":
      return data.mes_example;
    case "backstory":
      return data.extensions?.backstory ?? "";
    case "appearance":
      return data.extensions?.appearance ?? "";
    case "stats":
      return formatRpgStatsForPrompt(data.extensions?.rpgStats as RPGStatsConfig | undefined, { pools: !poolsLive });
    default:
      return "";
  }
}

// Persona

async function expandPersona(
  _config: MarkerConfig,
  ctx: MarkerContext,
  macroOptions?: ResolveMacroOptions,
): Promise<ExpandedMarker> {
  const parts: string[] = [];
  const pName = ctx.personaName || "User";

  const publicFace = ctx.sendPersonaPublicFace === true ? cardPromptText(ctx.personaFields?.publicFace) : "";
  const publicFaceLeaf = publicFace ? resolveSanitizedPromptLeaf(publicFace, ctx).trim() : "";
  if (publicFaceLeaf) {
    // "none" drops wrapper labels, so name the face as the Character marker does.
    parts.push(
      ctx.wrapFormat === "none"
        ? `${pName}: ${publicFaceLeaf}`
        : wrapContent(publicFaceLeaf, "public_face", ctx.wrapFormat, 2),
    );
  } else {
    parts.push(...personaCardFieldParts(ctx, macroOptions));
  }

  if (ctx.personaStats?.rpgStats?.enabled) {
    const rpg = ctx.personaStats.rpgStats as RPGStatsConfig;
    const statsText = formatRpgStatsForPrompt(rpg, { pools: !ctx.personaPoolsLive });
    if (statsText) {
      parts.push(wrapContent(resolveSanitizedPromptLeaf(statsText, ctx), "rpg_attributes", ctx.wrapFormat, 2));
    }
  }

  if (parts.length === 0) return { content: "" };

  return {
    content: wrapContent(parts.join("\n"), pName, ctx.wrapFormat, 1),
  };
}

function personaCardFieldParts(ctx: MarkerContext, macroOptions?: ResolveMacroOptions): string[] {
  const parts: string[] = [];
  const personaDescription = cardPromptText(ctx.personaDescription);
  const personaPersonality = cardPromptText(ctx.personaFields?.personality);
  const personaBackstory = cardPromptText(ctx.personaFields?.backstory);
  const personaAppearance = cardPromptText(ctx.personaFields?.appearance);
  const personaScenario = cardPromptText(ctx.personaFields?.scenario);

  if (personaDescription) {
    parts.push(wrapContent(resolveSanitizedPromptLeaf(personaDescription, ctx), "description", ctx.wrapFormat, 2));
  }
  if (personaPersonality) {
    parts.push(wrapContent(resolveSanitizedPromptLeaf(personaPersonality, ctx), "personality", ctx.wrapFormat, 2));
  }
  if (personaBackstory) {
    parts.push(wrapContent(resolveSanitizedPromptLeaf(personaBackstory, ctx), "backstory", ctx.wrapFormat, 2));
  }
  if (personaAppearance) {
    parts.push(wrapContent(resolveSanitizedPromptLeaf(personaAppearance, ctx), "appearance", ctx.wrapFormat, 2));
  }
  if (personaScenario) {
    parts.push(wrapContent(resolveSanitizedPromptLeaf(personaScenario, ctx), "scenario", ctx.wrapFormat, 2));
  }

  const personaExample = cardPromptText(ctx.personaFields?.example);
  if (personaExample) {
    const resolvedExample = sanitizeExampleDialoguePromptLeaf(
      resolveMacros(personaExample, ctx.macroCtx),
      ctx.wrapFormat,
    );
    macroOptions?.onPersonaExampleResolved?.(resolvedExample);
    parts.push(wrapContent(resolvedExample, "example_dialogue", ctx.wrapFormat, 2));
  }
  return parts;
}

// Lorebook / World Info

export async function ensureLorebookScan(ctx: MarkerContext): Promise<LorebookScanResult | null> {
  if (ctx.disableLorebooks === true) {
    ctx.macroCtx.outlets = {};
    return null;
  }
  const result =
    ctx.lorebookScanResult ??
    (ctx.lorebookScanResult = await processLorebooks(
      ctx.db,
      ctx.lorebookScanMessages ?? ctx.chatMessages,
      ctx.gameState ?? null,
      {
        chatId: ctx.chatId,
        characterIds: ctx.lorebookCharacterIds ?? ctx.characterIds,
        personaId: ctx.personaId ?? null,
        activeLorebookIds: ctx.activeLorebookIds,
        forcedEntryIds: ctx.forcedLorebookEntryIds,
        excludedLorebookIds: ctx.excludedLorebookIds,
        excludedSourceAgentIds: ctx.excludedLorebookSourceAgentIds,
        wrapFormat: ctx.wrapFormat,
        ...(ctx.capabilityLorebookContext
          ? {
              capabilityProvider: {
                ...ctx.capabilityLorebookContext,
                presetOutletNames: ctx.presetOutletNames,
              },
            }
          : {}),
        swipeOverride: ctx.swipeOverride,
        activeEntriesRead: ctx.activeEntriesRead,
        tokenBudget: ctx.lorebookTokenBudget,
        chatEmbedding: ctx.chatEmbedding ?? null,
        semanticEmbeddingsByLorebookId: ctx.semanticEmbeddingsByLorebookId,
        semanticEmbeddingSpaceId: ctx.semanticEmbeddingSpaceId,
        semanticSimilarityBaseline: ctx.semanticSimilarityBaseline,
        entryStateOverrides: ctx.entryStateOverrides,
        entryTimingStates: ctx.entryTimingStates,
        generationTriggers: ctx.generationTriggers ?? ["chat"],
        previewOnly: ctx.previewOnly === true,
        resolveContent: ctx.resolveLorebookContent,
        resolveDecisions: ctx.resolveLorebookDecisions,
      },
    ));

  if (ctx.lorebookScanCallbackApplied !== true && ctx.onLorebookScan) {
    await ctx.onLorebookScan(result);
    ctx.lorebookScanCallbackApplied = true;
  }

  ctx.macroCtx.outlets = result.outlets;

  if (ctx.lorebookScanResultApplied !== true) {
    ctx.lorebookScanResultApplied = true;

    // Collect updated per-chat entry state overrides for the caller to persist.
    if (result.updatedEntryStateOverrides) {
      ctx.updatedEntryStateOverrides = result.updatedEntryStateOverrides;
      ctx.entryStateOverrides = result.updatedEntryStateOverrides;
    }
    if (result.updatedEntryTimingStates !== undefined) {
      ctx.updatedEntryTimingStates = result.updatedEntryTimingStates;
      ctx.entryTimingStates = result.updatedEntryTimingStates;
    }

    // Collect depth entries for the assembler to inject later.
    if (result.depthEntries.length > 0) {
      ctx.lorebookDepthEntries ??= [];
      for (const de of result.depthEntries) {
        ctx.lorebookDepthEntries.push({
          content: de.content,
          role: de.role,
          depth: de.depth,
        });
      }
    }
  }

  return result;
}

/**
 * Expand a lorebook marker into the activated world-info content for its position(s).
 * A combined marker covers both positions; "before" and "after" markers cover one each.
 */
async function expandLorebook(config: MarkerConfig, ctx: MarkerContext): Promise<ExpandedMarker> {
  const result = await ensureLorebookScan(ctx);
  if (!result) return { content: "" };

  // Each world-info position is owned by the first lorebook marker that asks for it,
  // in preset section order (the assembler's resolve order, which also covers
  // depth-injected markers). A later marker covering the same position (a second
  // "All" marker, or an "All" marker following a "Before" marker) expands without
  // it, so entries are never inserted twice in one prompt.
  const emitted = (ctx.lorebookPositionsEmitted ??= new Set<LorebookMarkerPosition>());
  const claim = (position: LorebookMarkerPosition, content: string): string => {
    if (emitted.has(position)) return "";
    emitted.add(position);
    return content;
  };

  switch (config.type) {
    case "world_info_before":
      return { content: claim("before", result.worldInfoBefore) };
    case "world_info_after":
      return { content: claim("after", result.worldInfoAfter) };
    case "lorebook":
    default: {
      // Combined lorebook — all world info not already placed by an earlier marker
      const combined = [claim("before", result.worldInfoBefore), claim("after", result.worldInfoAfter)]
        .filter(Boolean)
        .join("\n\n");
      return { content: combined };
    }
  }
}

// Chat History

/**
 * Which part of the chat history a history marker sends. A preset with Recent History splits the history: Chat
 * History sends the older messages ("past") and Recent History the newest `recentMessages` ("recent").
 */
export type ChatHistoryPart = { kind: "all" } | { kind: "past" | "recent"; recentMessages: number };

/** History wrapper labels, in the order a split history sends them. */
const HISTORY_WRAPPERS = {
  past: { xml: "chat_history", markdown: "## Chat History" },
  recent: { xml: "recent_history", markdown: "## Recent History" },
} as const;

/** Wrap one run of history messages; `lastMessage` gives its final message the Last Message wrapper. */
function wrapHistoryRun(
  messages: ChatMLMessage[],
  wrapper: (typeof HISTORY_WRAPPERS)[keyof typeof HISTORY_WRAPPERS],
  wrapFormat: WrapFormat,
  lastMessage: boolean,
): ChatMLMessage[] {
  if (messages.length === 0 || wrapFormat === "none") return messages;
  const out = [...messages];
  const lastMessageIdx = out.length - 1;
  const historyEnd = lastMessage ? lastMessageIdx : out.length;
  if (wrapFormat === "xml") {
    if (historyEnd > 0) {
      out[0] = { ...out[0]!, content: `<${wrapper.xml}>\n${out[0]!.content}` };
      out[historyEnd - 1] = { ...out[historyEnd - 1]!, content: `${out[historyEnd - 1]!.content}\n</${wrapper.xml}>` };
    }
    if (lastMessage) {
      out[lastMessageIdx] = {
        ...out[lastMessageIdx]!,
        content: `<last_message>\n${out[lastMessageIdx]!.content}\n</last_message>`,
      };
    }
  } else {
    if (historyEnd > 0) out[0] = { ...out[0]!, content: `${wrapper.markdown}\n${out[0]!.content}` };
    if (lastMessage) {
      out[lastMessageIdx] = { ...out[lastMessageIdx]!, content: `## Last Message\n${out[lastMessageIdx]!.content}` };
    }
  }
  return out;
}

export async function expandChatHistory(
  config: MarkerConfig,
  ctx: MarkerContext,
  part: ChatHistoryPart = { kind: "all" },
): Promise<ExpandedMarker> {
  const opts = config.chatHistoryOptions ?? {};
  let messages = [...ctx.chatMessages];

  if (opts.includeSystemMessages === false) {
    messages = messages.filter((m) => m.role !== "system");
  }

  // Limit messages if configured. The limit counts the whole history, before Recent History takes its share.
  // With "Drop in steps of", old messages leave a whole step at a time so the start stays put between steps.
  if (opts.maxMessages && opts.maxMessages > 0) {
    const drop = steppedCutIndex(messages, opts.maxMessages, ctx.historyDropStep ?? 1);
    if (drop > 0) messages = messages.slice(drop);
  }

  // Count from the newest message, so the older part only ever grows at its end and stays a cacheable prefix.
  if (part.kind !== "all") {
    const recentStart = Math.max(0, messages.length - Math.max(1, Math.floor(part.recentMessages)));
    messages = part.kind === "past" ? messages.slice(0, recentStart) : messages.slice(recentStart);
  }

  messages = messages.map((message) => {
    const resolved = resolveMacros(message.content, ctx.macroCtx);
    return {
      ...message,
      content: ctx.wrapFormat === "none" ? resolved : sanitizePromptLeaf(resolved, ctx.wrapFormat),
    };
  });

  // Everything before the final chat turn is "chat history"; the final turn gets "last_message" wrapping,
  // regardless of whether it is user or assistant. A split history wraps each part on its own: the older part
  // is all chat history, the newest part is recent history ending on the last message.
  if (part.kind === "past") {
    messages = wrapHistoryRun(messages, HISTORY_WRAPPERS.past, ctx.wrapFormat, false);
  } else {
    messages = wrapHistoryRun(
      messages,
      part.kind === "recent" ? HISTORY_WRAPPERS.recent : HISTORY_WRAPPERS.past,
      ctx.wrapFormat,
      true,
    );
  }

  // Chat history is special — it returns multiple messages to be inserted directly,
  // not a single content block. The assembler handles this.
  return {
    content: "",
    messages: messages.map((message) => ({
      ...message,
      contextKind: "history" as const,
      ...(part.kind === "all" ? {} : { historyPart: part.kind }),
    })),
  };
}

// Dialogue Examples

async function expandDialogueExamples(_config: MarkerConfig, ctx: MarkerContext): Promise<ExpandedMarker> {
  const charStorage = createCharactersStorage(ctx.db);
  const parts: string[] = [];

  for (const charId of ctx.characterIds) {
    const row = await charStorage.getById(charId, ctx.chatId);
    if (!row) continue;
    const data = JSON.parse(row.data) as CharacterData;
    if (impersonatePublicFaceText(data, ctx.impersonatePublicFaces)) continue;

    const example = cardPromptText(data.mes_example);
    if (example) {
      const resolved = resolveMacros(
        example,
        macroContextForCharacterProfile(ctx.macroCtx, characterMacroProfileFromData(data)),
      );
      const examples = sanitizeExampleDialoguePromptLeaf(resolved, ctx.wrapFormat);
      parts.push(examples);
      recordCardText(ctx.cardTexts?.cards, charId, examples);
    }
  }

  return { content: parts.join("\n\n") };
}

// Chat Summary

function renderSummaryLayout(
  layout: ChatSummaryPromptLayout | null | undefined,
  ctx: MarkerContext,
  macroOptions?: ResolveMacroOptions,
): string {
  return layout
    ? renderChatSummaryLayout(layout, ctx.macroCtx, macroOptions, ctx.chatSummaryReaders, ctx.wrapFormat)
    : "";
}

function expandChatSummary(ctx: MarkerContext, macroOptions?: ResolveMacroOptions): ExpandedMarker {
  if (ctx.chatSummaryLayout) return { content: renderSummaryLayout(ctx.chatSummaryLayout, ctx, macroOptions) };
  const summary = resolveChatSummaryMacros(ctx.chatSummary ?? "", ctx.macroCtx, macroOptions, ctx.chatSummaryReaders);
  return { content: sanitizePromptLeaf(summary, ctx.wrapFormat) };
}

// Agent Data

async function expandAgentData(config: MarkerConfig, ctx: MarkerContext): Promise<ExpandedMarker> {
  if (!ctx.enableAgents) return { content: "" };
  const agentType = config.agentType;
  if (!agentType) return { content: "" };

  // Generation supplies committed tracker state through runtimeAgentData.
  // Never fall back to a raw agent run, which can belong to a discarded swipe.
  if (COMMITTED_TRACKER_AGENT_TYPES.has(agentType)) return { content: "" };

  // Generation only runs agents explicitly added to the chat. If none are active,
  // prompt sections must not keep replaying the last saved output forever.
  if (ctx.activeAgentIds.length === 0 || !ctx.activeAgentIds.includes(agentType)) {
    return { content: "" };
  }

  // Generic: find latest successful agent run for this chat
  const agentsStorage = createAgentsStorage(ctx.db);
  const agentConfig = await agentsStorage.getByType(agentType);
  if (!agentConfig) return { content: "" };
  if (
    isExternallyImportedAgent(agentConfig.type, agentConfig.settings) &&
    !(await getCustomAgentImportPolicy(ctx.db)).enabled
  ) {
    logger.debug(
      "[prompt] Skipping externally imported Agent data for %s because custom imports are disabled",
      agentType,
    );
    return { content: "" };
  }

  const resultData = await agentsStorage.getPreviousOutput(
    agentConfig.id,
    ctx.chatId,
    ctx.agentHistoryMessageId,
    ctx.agentHistoryMessageId,
  );

  // Format result data as readable text
  return { content: sanitizePromptLeaf(formatAgentResult(publicAgentOutput(resultData)), ctx.wrapFormat) };
}

function formatAgentResult(data: unknown): string {
  if (typeof data === "string") return data;
  if (data == null) return "";
  if (typeof data === "object") {
    const memoryNag = data as { nags_needed?: unknown; nags?: unknown };
    if (memoryNag.nags_needed === false) return "";
    if (Array.isArray(memoryNag.nags)) {
      return memoryNag.nags
        .filter((nag): nag is string => typeof nag === "string" && nag.trim().length > 0)
        .map((nag) => `- ${nag.trim()}`)
        .join("\n");
    }
    // For objects, produce a readable key-value format
    const entries = Object.entries(data as Record<string, unknown>);
    return entries
      .filter(([, v]) => v != null && v !== "")
      .map(([k, v]) => {
        const label = k
          .replace(/([A-Z])/g, " $1")
          .replace(/[_-]/g, " ")
          .trim();
        const capitalLabel = label.charAt(0).toUpperCase() + label.slice(1);
        if (Array.isArray(v)) {
          return `${capitalLabel}:\n${v.map((item) => `- ${typeof item === "string" ? item : JSON.stringify(item)}`).join("\n")}`;
        }
        if (typeof v === "object") return `${capitalLabel}: ${JSON.stringify(v)}`;
        return `${capitalLabel}: ${v}`;
      })
      .join("\n");
  }
  return String(data);
}
