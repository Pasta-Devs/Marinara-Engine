import { BUILT_IN_AGENT_MANIFESTS, replaceBuiltInAgentManifestRegistry } from "../features/agents/agent-registry.js";
import type { BuiltInAgentManifest } from "../features/agents/agent-manifest.types.js";
import type { AgentToolConfig, ToolDefinition } from "../features/function-calls/tool-definitions.js";
import { AVATAR_2D_AGENT_ID, AVATAR_PROMPT_TEMPLATE_SETTINGS_KEY } from "./avatars.js";
import type { ChatMode } from "./chat.js";
import type { WrapFormat } from "./prompt.js";
import type { WardrobeSpriteLink } from "../utils/wardrobe-sprites.js";
import type { WardrobeOutfitChoice } from "../utils/wardrobe.js";

/** The player's Wardrobe as Persona Stats sees it (#10465). Absent when the card has no outfit or Form. */
export interface PersonaWardrobeChoices {
  /** The card the user plays: a persona, or a character card used as the persona. */
  id: string;
  kind: "persona" | "character";
  outfits: WardrobeOutfitChoice[];
  outfitId: string | null;
  /** The worn outfit is the card's soft default (#10170), not this chat's pick. */
  outfitIsDefault: boolean;
  forms: WardrobeOutfitChoice[];
  formId: string | null;
}
import type { LorebookIncludeSource, MacroDecisionAnswers } from "../utils/macro-engine.js";
import { isJsonRecord } from "../utils/json-record.js";

/** When in the generation pipeline an agent runs. */
export type AgentPhase =
  /** Before the main generation (can modify prompt context) */
  | "pre_generation"
  /** Fires alongside the main generation (does not receive mainResponse) */
  | "parallel"
  /** After the main response is complete (can modify it) */
  | "post_processing";

const AGENT_PHASE_VALUES = new Set<AgentPhase>(["pre_generation", "parallel", "post_processing"]);

export function normalizeAgentPhaseValue(value: unknown, fallback: AgentPhase = "post_processing"): AgentPhase {
  return typeof value === "string" && AGENT_PHASE_VALUES.has(value as AgentPhase) ? (value as AgentPhase) : fallback;
}

export function normalizeAgentPhaseForType(
  _agentType: string,
  configuredPhase: unknown,
  fallback: AgentPhase = "post_processing",
): AgentPhase {
  // Keep the historical helper name for call-site compatibility, but do not
  // coerce built-ins by type. If the agent editor lets a user choose a phase,
  // that valid phase must survive storage, UI hydration, and runtime resolution.
  return normalizeAgentPhaseValue(configuredPhase, fallback);
}

/** Ordered vocabulary of result types that agents can produce. */
export const AGENT_RESULT_TYPE_VALUES = [
  "game_state_update",
  "text_rewrite",
  "sprite_change",
  "echo_message",
  "quest_update",
  "image_prompt",
  "context_injection",
  "continuity_check",
  "director_event",
  "lorebook_update",
  "character_card_update",
  "character_card_create",
  "background_change",
  "character_tracker_update",
  "persona_stats_update",
  "custom_tracker_update",
  "inventory_tracker_update",
  "spotify_control",
  "youtube_control",
  "local_music_control",
  "haptic_command",
  "cyoa_choices",
  "secret_plot",
  "game_master_narration",
  "party_action",
  "game_map_update",
  "game_state_transition",
  "prompt_patch",
  "character_activity_update",
  "frontend_theme_update",
  "about_me_update",
  "memory_nag",
] as const;

/** The result type an agent can produce. */
export type AgentResultType = (typeof AGENT_RESULT_TYPE_VALUES)[number];

/** Configuration for a single agent. */
export interface AgentConfig {
  id: string;
  /** Agent type identifier (e.g. "world-state", "prose-guardian") */
  type: string;
  /** Display name */
  name: string;
  description: string;
  /** When this agent runs in the pipeline */
  phase: AgentPhase;
  /** Whether globally enabled */
  enabled: boolean;
  /** Override: use a different connection/model for this agent */
  connectionId: string | null;
  /** Agent-specific prompt template */
  promptTemplate: string;
  /** Agent-specific settings */
  settings: Record<string, unknown>;
  /** Function/tool definitions this agent can use */
  tools: ToolDefinition[];
  /** Tool calling configuration */
  toolConfig: AgentToolConfig | null;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_AGENT_AUTHOR = "Pasta Devs";
export const DEFAULT_AGENT_PROMPT_TEMPLATE_ID = "default";

/** A named prompt variant that can be selected per chat for an agent. */
export interface AgentPromptTemplateOption {
  id: string;
  name: string;
  promptTemplate: string;
  description?: string;
}

export function parseAgentSettingsRecord(value: unknown): Record<string, unknown> {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return isJsonRecord(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return isJsonRecord(value) ? value : {};
}

export const AGENT_CONFIG_DELETED_SETTING_KEY = "deletedFromLibrary";

export function isAgentConfigDeleted(settings: unknown): boolean {
  return parseAgentSettingsRecord(settings)[AGENT_CONFIG_DELETED_SETTING_KEY] === true;
}

export function markAgentConfigDeletedSettings(settings: unknown): Record<string, unknown> {
  return {
    ...parseAgentSettingsRecord(settings),
    [AGENT_CONFIG_DELETED_SETTING_KEY]: true,
  };
}

function normalizePromptTemplateId(value: unknown, fallback: string): string {
  const raw = typeof value === "string" ? value.trim() : "";
  const normalized = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return normalized || fallback;
}

function normalizePromptTemplateName(value: unknown, fallback: string): string {
  const raw = typeof value === "string" ? value.trim() : "";
  return raw || fallback;
}

function getUniquePromptTemplateId(id: string, usedIds: Set<string>): string {
  let candidate = id;
  let attempt = 2;
  while (usedIds.has(candidate) || candidate === DEFAULT_AGENT_PROMPT_TEMPLATE_ID) {
    candidate = `${id}-${attempt}`;
    attempt++;
  }
  usedIds.add(candidate);
  return candidate;
}

export function normalizeAgentPromptTemplateOptions(value: unknown): AgentPromptTemplateOption[] {
  const entries = Array.isArray(value)
    ? value
    : isJsonRecord(value)
      ? Object.entries(value).map(([id, entry]) => (isJsonRecord(entry) ? { ...entry, id } : entry))
      : [];
  const usedIds = new Set<string>();
  const options: AgentPromptTemplateOption[] = [];

  for (const [index, entry] of entries.entries()) {
    if (!isJsonRecord(entry)) continue;
    const promptTemplate =
      typeof entry.promptTemplate === "string"
        ? entry.promptTemplate
        : typeof entry.prompt === "string"
          ? entry.prompt
          : "";
    if (!promptTemplate.trim()) continue;
    const name = normalizePromptTemplateName(entry.name ?? entry.label, `Option ${index + 1}`);
    const id = getUniquePromptTemplateId(normalizePromptTemplateId(entry.id, `option-${index + 1}`), usedIds);
    const description = typeof entry.description === "string" ? entry.description.trim() : "";
    options.push({
      id,
      name,
      promptTemplate,
      ...(description ? { description } : {}),
    });
  }

  return options;
}

export function getAgentPromptTemplateOptions(input: {
  promptTemplate?: string | null;
  fallbackPromptTemplate?: string | null;
  settings?: unknown;
}): AgentPromptTemplateOption[] {
  const settings = parseAgentSettingsRecord(input.settings);
  const basePromptTemplate = input.promptTemplate?.trim() ? input.promptTemplate : (input.fallbackPromptTemplate ?? "");
  const defaultName = normalizePromptTemplateName(settings.defaultPromptTemplateName, "Default");
  const defaultDescription =
    typeof settings.defaultPromptTemplateDescription === "string"
      ? settings.defaultPromptTemplateDescription.trim()
      : "";
  return [
    {
      id: DEFAULT_AGENT_PROMPT_TEMPLATE_ID,
      name: defaultName,
      promptTemplate: basePromptTemplate,
      ...(defaultDescription ? { description: defaultDescription } : {}),
    },
    ...normalizeAgentPromptTemplateOptions(settings.promptTemplates),
  ];
}

export function resolveDefaultAgentPromptTemplateId(settingsValue: unknown): string {
  const settings = parseAgentSettingsRecord(settingsValue);
  const configuredId = normalizePromptTemplateId(settings.defaultPromptTemplateId, DEFAULT_AGENT_PROMPT_TEMPLATE_ID);
  if (configuredId === DEFAULT_AGENT_PROMPT_TEMPLATE_ID) return configuredId;
  return normalizeAgentPromptTemplateOptions(settings.promptTemplates).some((option) => option.id === configuredId)
    ? configuredId
    : DEFAULT_AGENT_PROMPT_TEMPLATE_ID;
}

export function normalizeAgentPromptTemplateSelectionMap(value: unknown): Record<string, string> {
  if (!isJsonRecord(value)) return {};
  const selections: Record<string, string> = {};
  for (const [agentType, promptTemplateId] of Object.entries(value)) {
    if (typeof promptTemplateId !== "string") continue;
    const cleanedType = agentType.trim();
    const cleanedId = normalizePromptTemplateId(promptTemplateId, "");
    if (!cleanedType || !cleanedId) continue;
    selections[cleanedType] = cleanedId;
  }
  return selections;
}

export function resolveAgentPromptTemplate(input: {
  promptTemplate?: string | null;
  fallbackPromptTemplate?: string | null;
  settings?: unknown;
  selectedPromptTemplateId?: string | null;
}): string {
  const explicitSelectedId = normalizePromptTemplateId(input.selectedPromptTemplateId, "");
  const selectedId = explicitSelectedId || resolveDefaultAgentPromptTemplateId(input.settings);
  if (selectedId === DEFAULT_AGENT_PROMPT_TEMPLATE_ID) {
    return input.promptTemplate?.trim() ? input.promptTemplate : (input.fallbackPromptTemplate ?? "");
  }
  const option = getAgentPromptTemplateOptions(input).find((entry) => entry.id === selectedId);
  return (
    option?.promptTemplate ??
    (input.promptTemplate?.trim() ? input.promptTemplate : (input.fallbackPromptTemplate ?? ""))
  );
}

/** Result produced by an agent after execution. */
export interface AgentResult {
  agentId: string;
  agentType: string;
  type: AgentResultType;
  /** The result payload (varies by type) */
  data: unknown;
  /** Token usage */
  tokensUsed: number;
  /** How long the agent took */
  durationMs: number;
  /** Whether the agent succeeded */
  success: boolean;
  error: string | null;
  /** The message the result belongs to, when the server anchored it to one. */
  messageId?: string | null;
}

export type AgentWriteApprovalKind = "character_card_create" | "lorebook_update" | "summary_update";

export interface AgentWriteApprovalProposal {
  kind: AgentWriteApprovalKind;
  chatId: string;
  agentType: string | null;
  agentName: string;
  title: string;
  text: string;
  payload?: Record<string, unknown>;
  canRegenerate?: boolean;
  createdAt?: string;
}

export interface AgentWriteApprovalEnvelope {
  requiresApproval: true;
  approval: AgentWriteApprovalProposal;
}

export interface AgentCallDebugMessage {
  role: string;
  content: string;
  name?: string;
}

export interface AgentCallDebugEvent {
  stage: "request" | "response" | "retry_request" | "retry_response" | "error";
  agentId: string;
  agentType: string;
  agentName: string;
  phase: string;
  model: string;
  /** Effective sampling value sent to the provider; omitted when connection/model policy suppresses it. */
  temperature?: number;
  maxTokens: number;
  messageCount: number;
  messages?: AgentCallDebugMessage[];
  tools?: string[];
  round?: number;
  /** The part of a run that makes several narrow calls which this one is, such as a Beholder lane. */
  lane?: string;
  /** The error is of a retry; an answered retry says so by its stage. */
  retry?: boolean;
  promptTokens?: number;
  completionTokens?: number;
  reasoningTokens?: number;
  totalTokens?: number;
  /** Duration of this provider request. */
  durationMs?: number;
  /** Cumulative elapsed time for a multi-round agent run. */
  elapsedMs?: number;
  finishReason?: string | null;
  response?: string;
  responsePreview?: string;
  /** What the model thought before its answer, bounded; also on the error of a call that failed after thinking. */
  thinking?: string;
  error?: string;
  batchedAgentTypes?: string[];
}

/** Content-free progress for the normal Agents menu, independent of prompt/debug logging. */
export interface AgentTaskProgress {
  callId: string;
  agents: Array<{ id: string; type: string; name: string; phase: string }>;
  stage: "waiting" | "streaming" | "received" | "error" | "stopped";
  receivedChunks: number;
  receivedCharacters: number;
  /** First received text or reasoning chunk; unavailable for non-streaming calls. */
  ttftMs?: number;
  elapsedMs: number;
  promptTokens?: number;
  completionTokens?: number;
}

/** Shared context passed to every agent. */
export interface AgentContext {
  /** Serialize model calls for Game chats sharing limited GPU memory. */
  sequentialExecution?: boolean;
  /**
   * This turn's answers for `decision:` and `decision_choice:` conditions in the
   * agent's prompt template (#6569). Absent means none were asked, which reads as no.
   */
  decisions?: MacroDecisionAnswers;
  /**
   * Prose to read instead of the recent messages.
   *
   * Set when the operator types a correction directly — "her sword is broken" — rather
   * than waiting for the story to say it. The extractor runs on that sentence with the
   * current state as context, so an unnamed subject still attaches to whoever is
   * actually holding the sword.
   */
  narrationOverride?: string;
  /** The messages are one stretch of the story, read in full, and not the history of one reply (a tracker backfill). */
  isStoryStretch?: boolean;
  chatId: string;
  chatMode: string;
  /** Prompt wrapper format selected for this generation. */
  wrapFormat?: WrapFormat;
  /** Time since the last chat activity, as the main prompt reads it (for `{{idle_duration}}`). */
  idleDuration?: string;
  /** The main prompt's time zone: time macros and Conversation send times read it. */
  timeZone?: string;
  /** Recent chat history (last N messages) */
  recentMessages: Array<{
    id?: string;
    role: string;
    content: string;
    /** Null when the Narrator said it (`messageSpeakerId`). */
    characterId?: string | null;
    /** Speaker label for agent history; set only when the message has exactly one speaker. */
    speakerName?: string;
    /** Tracker state snapshot for this message (if any). */
    gameState?: import("./game-state.js").GameState | null;
    /** When the message was sent; Conversation history shows it as the main prompt's `[DD.MM HH:MM]`. */
    createdAt?: string;
  }>;
  /**
   * The reply a re-run is for, which `recentMessages` leaves out: agents read it as `mainResponse`, and those that may
   * edit messages get its ID from here.
   */
  retriedReply?: AgentContext["recentMessages"][number];
  /** The main response text (available for post-processing agents) */
  mainResponse: string | null;
  /** Speaker-attributed response segments when Roleplay Name Prefix is enabled. */
  mainResponseSegments?: Array<{
    characterId?: string;
    characterName: string;
    content: string;
  }>;
  /** Current game state (if any) */
  gameState: import("./game-state.js").GameState | null;
  /**
   * The Roleplay Maps location the story is in: breadcrumb path and public description.
   * Image agents read it under the "Tracker data" Context Source (#8251).
   */
  currentLocation?: { path: string; description: string } | null;
  /**
   * Active characters in the chat. The base shape (id/name/description) is
   * always populated. Richer card fields are optional — they're present in
   * practice, but agents should not rely on them unless needed. The Card
   * Evolution Auditor agent uses them to emit exact-match oldText edits.
   */
  characters: Array<{
    id: string;
    name: string;
    /** Other names the card goes by (`extensions.nameAliases`). */
    nameAliases?: string[];
    /** Persisted character-card world name, when configured. */
    world?: string;
    description: string;
    personality?: string;
    scenario?: string;
    systemPrompt?: string;
    backstory?: string;
    appearance?: string;
    /** The outfit this chat's wardrobe puts on the character ("Outfit (name): …"), for `{{outfit}}`. */
    outfit?: string;
    /** The outfit's segment at the end of the image tags, labelled for the prompt writer only. */
    wardrobeOutfitTags?: { name: string; tags: string } | null;
    /** The sprite folder the worn Form or Outfit links (#10076); the Expression Engine picks from it first, only from it for a Form. */
    wardrobeSpriteLink?: WardrobeSpriteLink | null;
    /** Every sprite folder the wardrobe links, worn or not (#10095): unworn ones stay out of a plain roll. */
    wardrobeSpriteFolderIds?: string[];
    /** The card's Outfits and Forms and the worn ones' ids, for a tracker that changes them (#10134, #10153). */
    wardrobeOutfits?: WardrobeOutfitChoice[];
    wardrobeOutfitId?: string | null;
    /** The worn outfit is the card's soft default (#10170), not this chat's pick. */
    wardrobeOutfitIsDefault?: boolean;
    wardrobeForms?: WardrobeOutfitChoice[];
    wardrobeFormId?: string | null;
    /** Sent instead of the card when the agent's Characters source is set to Public Face. */
    publicFace?: string;
    mesExample?: string;
    firstMes?: string;
    postHistoryInstructions?: string;
    avatarPath?: string | null;
    avatarCrop?: unknown;
    rpgStats?: import("./character.js").RPGStatsConfig;
  }>;
  /** Full names-only chat roster for macros and activity routing; card fields stay in active characters. */
  chatCharacters?: Array<{
    id: string;
    name: string;
    active: boolean;
  }>;
  /** Latest known tracker entries, including recurring characters that are currently absent. */
  characterTrackerHistory?: import("./game-state.js").PresentCharacter[];
  /** Character Tracker fields switched off when this run started, for filtering tracker previous output (#10266). */
  characterTrackerFieldsOff?: readonly import("../features/agents/tracker-character-fields.js").CharacterTrackerField[];
  personaStatsFieldSettings?: import("../features/agents/tracker-persona-fields.js").PersonaStatsFieldSettings;
  /** Persona Stats is active and supplies live pools for this chat. */
  personaPoolsLive?: boolean;
  liveCharacterPoolKeys?: ReadonlySet<string>;
  /** User persona info */
  persona: {
    name: string;
    /** Other names the persona goes by (`nameAliases`), so a named illustrate cast can pick it by nickname. */
    nameAliases?: string[];
    description: string;
    personality?: string;
    backstory?: string;
    appearance?: string;
    /** The persona's outfit from this chat's wardrobe, for `{{personaOutfit}}`. */
    outfit?: string;
    /** The outfit's segment at the end of the persona's image tags, labelled for the prompt writer only. */
    wardrobeOutfitTags?: { name: string; tags: string } | null;
    scenario?: string;
    /** Sent instead of the card when the agent's Persona source is set to Public Face. */
    publicFace?: string;
    personaStats?: { enabled: boolean; bars: import("./persona.js").PersonaStatBar[] };
    /** The persona card's tracker custom fields, with the notes only Persona Stats gets (#11940). */
    customFields?: import("./character.js").CharacterTrackerCustomFieldDefault[];
    /** The persona's Wardrobe outfits and Forms and the worn ones, for Persona Stats changing them (#10465). */
    wardrobe?: PersonaWardrobeChoices;
    rpgStats?: {
      enabled: boolean;
      attributes: Array<{ name: string; value: number }>;
      hp: { value: number; max: number };
      pools?: import("./character.js").RPGStatPool[];
    };
  } | null;
  /** The agent's own persistent memory (key-value) */
  memory: Record<string, unknown>;
  /** Host resolves only this agent's output on the visible message history. */
  loadPreviousOutput?: (agentConfigId: string) => Promise<unknown>;
  previousOutput?: { agentType: string; text: string };
  /**
   * Each active tracker's saved state, by agent type: a preset's Agent Data text without the narrator's
   * Markdown note. `{{agent::TYPE}}` in agent prompts reads it; the executor drops the agent's own type (#9658).
   */
  trackerMacroData?: Record<string, string>;
  /** Chat variables available to agent templates. Each rendering gets its own working copy. */
  chatMacroVariables?: Readonly<Record<string, string>>;
  /** All lorebook IDs the agent can write to */
  writableLorebookIds: string[] | null;
  /** Chat summary text (if any) — helps agents avoid duplicating summarized info */
  chatSummary: string | null;
  /** Resolved Author's Notes for custom agents that explicitly opt into them. */
  authorNotes?: string | null;
  /** The chat's Author's Notes depth: how many history messages from the end they go (default 4). */
  authorNotesDepth?: number | null;
  /** Lorebook entries activated for the main generation on this turn. */
  activatedLorebookEntries?: Array<{
    id: string;
    name?: string;
    content: string;
  }>;
  /** Per-lorebook total entry counts (for {{lorebooksize::ID}} macro in agent prompts). */
  lorebookEntryCounts?: Record<string, number>;
  /** Lorebooks `{{include::...}}` reads in agent prompts; set only when one uses it (#7212). */
  lorebookIncludes?: LorebookIncludeSource;
  /**
   * Semantic source material resolved for custom agents that opt into vector access.
   * The runtime keeps this out of ordinary agent prompts and injects it only for
   * agents with the `access_vectors` capability.
   */
  vectorContext?: {
    recalledMemories: string[];
    semanticLorebookEntries: Array<{
      id: string;
      content: string;
      semanticScore?: number;
    }>;
  };
  /** Keyword/semantic lorebook matches resolved from each custom agent's own context window. */
  triggeredLorebookEntriesByAgentId?: Record<
    string,
    Array<{
      id: string;
      name?: string;
      content: string;
      matchedKeys: string[];
      activationSources: string[];
      semanticScore?: number;
    }>
  >;
  /** Current-turn pre-generation injections, only present for agents that opt in */
  preGenInjections?: Array<{ agentType: string; agentName?: string; text: string }>;
  /** Current-turn parallel-phase results, only present for agents that opt in */
  parallelResults?: AgentResult[];
  /** Whether internal agent LLM calls should use transport streaming. */
  streaming?: boolean;
  /** Emits full agent call diagnostics for the client debug console. */
  agentDebug?: (event: AgentCallDebugEvent) => void;
  /** Lightweight provider progress; never includes prompts, reasoning, or response content. */
  agentProgress?: (event: AgentTaskProgress) => void;
  /** Request-local scene check shared by tracker calls; only the first eligible call claims it. */
  sceneCheck?: {
    trackerAgentIds: string[];
    prompt: string;
    claimed: boolean;
    result?: unknown;
  };
  /** Abort signal — when triggered, agent execution should stop. Typed as `any` to avoid DOM/Node lib dependency. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  signal?: any;
}

/** Built-in agent type identifiers. */
export const BUILT_IN_AGENT_IDS = {
  WORLD_STATE: "world-state",
  PROSE_GUARDIAN: "prose-guardian",
  CONTINUITY: "continuity",
  EXPRESSION: "expression",
  ECHO_CHAMBER: "echo-chamber",
  DIRECTOR: "director",
  QUEST: "quest",
  ILLUSTRATOR: "illustrator",
  LOREBOOK_KEEPER: "lorebook-keeper",
  CARD_EVOLUTION_AUDITOR: "card-evolution-auditor",
  COMBAT: "combat",
  BACKGROUND: "background",
  CHARACTER_TRACKER: "character-tracker",
  PERSONA_STATS: "persona-stats",
  HTML: "html",
  SPOTIFY: "spotify",
  KNOWLEDGE_RETRIEVAL: "knowledge-retrieval",
  KNOWLEDGE_ROUTER: "knowledge-router",
  CUSTOM_TRACKER: "custom-tracker",
  HAPTIC: "haptic",
  CYOA: "cyoa",
} as const;

export const RETIRED_BUILT_IN_AGENT_IDS = [
  "about-me-keeper",
  "prompt-reviewer",
  "response-orchestrator",
  "schedule-planner",
  "chat-summary",
  "autonomous-messenger",
  "youtube",
  "secret-plot-driver",
] as const;

const RETIRED_BUILT_IN_AGENT_ID_SET = new Set<string>(RETIRED_BUILT_IN_AGENT_IDS);

export function isRetiredBuiltInAgentId(agentId: string): boolean {
  return RETIRED_BUILT_IN_AGENT_ID_SET.has(agentId);
}

export type AgentCategory = "writer" | "tracker" | "misc";

export interface BuiltInAgentMeta {
  id: string;
  name: string;
  description: string;
  author: string;
  phase: AgentPhase;
  enabledByDefault: boolean;
  /** Whether "Add as Prompt Section" should default to on when first created */
  defaultInjectAsSection?: boolean;
  category: AgentCategory;
  /** Hide this built-in from public agent library and chat agent pickers. */
  libraryHidden?: boolean;
  /** Keep legacy configs recognized, but never run this built-in in generation pipelines. */
  runtimeDisabled?: boolean;
  modeAllowlist?: readonly ChatMode[];
  promptTemplates?: AgentPromptTemplateOption[];
  execution?: "pipeline" | "feature" | "host";
  requiresConnection?: BuiltInAgentManifest["requiresConnection"];
}

function toBuiltInAgentMeta(agent: BuiltInAgentManifest): BuiltInAgentMeta {
  return {
    id: agent.id,
    name: agent.name,
    description: agent.description,
    author: agent.author ?? DEFAULT_AGENT_AUTHOR,
    phase: normalizeAgentPhaseForType(agent.id, agent.phase),
    enabledByDefault: agent.enabledByDefault,
    ...(agent.defaultInjectAsSection !== undefined ? { defaultInjectAsSection: agent.defaultInjectAsSection } : {}),
    category: agent.category,
    ...(agent.libraryHidden !== undefined ? { libraryHidden: agent.libraryHidden } : {}),
    ...(agent.runtimeDisabled !== undefined ? { runtimeDisabled: agent.runtimeDisabled } : {}),
    ...(agent.modeAllowlist !== undefined ? { modeAllowlist: [...agent.modeAllowlist] } : {}),
    ...(agent.promptTemplates !== undefined ? { promptTemplates: [...agent.promptTemplates] } : {}),
    ...(agent.execution !== undefined ? { execution: agent.execution } : {}),
    ...(agent.requiresConnection !== undefined ? { requiresConnection: agent.requiresConnection } : {}),
  };
}

export const BUILT_IN_AGENTS: BuiltInAgentMeta[] = [];

/** Built-ins whose runs the Engine already gates with its own logic. */
const SELF_GATED_AGENT_TYPES: ReadonlySet<string> = new Set(["illustrator", "knowledge-retrieval", "knowledge-router"]);

/**
 * Whether the generic activation keywords and activation question apply to this agent.
 * Custom agents always qualify; built-ins qualify unless a dedicated workflow runs them.
 */
export function agentSupportsActivationGate(agentType: string): boolean {
  if (SELF_GATED_AGENT_TYPES.has(agentType)) return false;
  const builtIn = BUILT_IN_AGENTS.find((agent) => agent.id === agentType);
  return !builtIn || (builtIn.execution !== "host" && builtIn.execution !== "feature");
}

export const DEFAULT_AGENT_CONTEXT_SIZE = 5;
export const DEFAULT_AGENT_MAX_TOKENS = 4096;
export const MIN_AGENT_MAX_TOKENS = 128;
export const MAX_AGENT_MAX_TOKENS = 32768;

/**
 * Where an agent's model comes from, as the agent pipeline resolves it (#10017): its own pick, this chat's pick
 * (Illustrator), the agents default, the chat's own model, or the local utility slot.
 */
export type AgentModelSource = "agent" | "chat-setting" | "default" | "chat" | "utility";

/** Why the pipeline would skip the agent instead of running it on another model. */
export type AgentModelUnavailableReason =
  "deleted" | "permission" | "no_model" | "no_base_url" | "local_unavailable" | "utility_unavailable";

export interface AgentModelSummaryConnection {
  connectionId: string;
  name: string | null;
  model: string;
}

/** An agent's effective model settings for the Agents list (`GET /agents/model-summary`). */
export interface AgentModelSummary {
  /** What the Agents panel opens: the type for built-in agents, the saved id for custom agents. */
  agentId: string;
  agentType: string;
  /** Null when no model settings apply: the agent has no model call, or its own workflow picks the model. */
  route: {
    source: AgentModelSource;
    /** The model that answers; absent when it is the chat's model and the chat has no fixed one (Shuffle). */
    primary?: AgentModelSummaryConnection;
    unavailable?: AgentModelUnavailableReason;
    /** The configured "If it fails" model, not one that ran; null when none would be tried. */
    fallback: AgentModelSummaryConnection | null;
    /** The agent's own output budget, in tokens. */
    maxOutputTokens: number;
    /** A lower limit set by the connection or known for the model, in tokens. */
    outputCap: number | null;
    /** Recent chat messages the agent reads; 0 when it reads none. */
    contextMessages: number;
  } | null;
  notApplicable?: "no-model" | "own-workflow";
}

export const CUSTOM_AGENT_CAPABILITY_IDS = [
  "create_characters",
  "create_lorebooks",
  "edit_lorebooks",
  "edit_messages",
  "edit_trackers",
  "change_frontend_styling",
  "change_backgrounds",
  "change_sprites",
  "control_media",
  "control_haptics",
  "edit_about_me",
  "trigger_image_generation",
  "access_vectors",
  "edit_main_prompt",
  "manage_chat_characters",
] as const;

export type CustomAgentCapability = (typeof CUSTOM_AGENT_CAPABILITY_IDS)[number];
export type CustomAgentCapabilityMap = Partial<Record<CustomAgentCapability, boolean>>;

export const CUSTOM_AGENT_CONTEXT_SOURCE_IDS = [
  "chatHistory",
  "characters",
  "persona",
  "activatedLorebookEntries",
  "chatSummary",
  "authorNotes",
  "trackerData",
  "recalledMemories",
  "previousOutput",
  // Public Face choice for Characters and Persona (#9426). Kept apart from `characters` and
  // `persona`, which stay false in this state, so code that only knows those sends less.
  "charactersPublicFace",
  "personaPublicFace",
  // Where Activated lorebook entries go (#10162): before the chat history (false) or after it. Kept apart
  // from `activatedLorebookEntries`, which stays true either way, so code that only knows that key still sends them.
  "activatedLorebookEntriesAfterChat",
] as const;

export type CustomAgentContextSource = (typeof CUSTOM_AGENT_CONTEXT_SOURCE_IDS)[number];
export type CustomAgentContextSources = Record<CustomAgentContextSource, boolean>;

export const DEFAULT_CUSTOM_AGENT_CONTEXT_SOURCES: CustomAgentContextSources = {
  chatHistory: true,
  characters: false,
  persona: false,
  activatedLorebookEntries: false,
  chatSummary: false,
  authorNotes: false,
  trackerData: false,
  recalledMemories: false,
  previousOutput: false,
  charactersPublicFace: false,
  personaPublicFace: false,
  activatedLorebookEntriesAfterChat: false,
};

/**
 * Sections of the Tracker Data source an agent can pick (#9745). Stored apart from `contextSources`
 * (booleans only) as `settings.trackerDataSections`; absent or empty means All sections.
 * Built-in trackers ignore it and keep their own section.
 */
export const AGENT_TRACKER_DATA_SECTIONS = [
  "scene",
  "world",
  "characters",
  "persona",
  "quests",
  "customFields",
  "inventory",
] as const;
export type AgentTrackerDataSection = (typeof AGENT_TRACKER_DATA_SECTIONS)[number];
export const AGENT_TRACKER_DATA_SECTIONS_SETTING = "trackerDataSections";

/** Built-in trackers: each reads its own section plus the scene line, whatever is picked. */
export const BUILT_IN_TRACKER_AGENT_TYPES: readonly string[] = [
  "world-state",
  "character-tracker",
  "persona-stats",
  "quest",
  "custom-tracker",
  "inventory-tracker",
];

/** The picked sections in canonical order, or null for All sections. */
export function getAgentTrackerDataSections(settings: unknown): AgentTrackerDataSection[] | null {
  const stored = parseAgentSettingsRecord(settings)[AGENT_TRACKER_DATA_SECTIONS_SETTING];
  if (!Array.isArray(stored)) return null;
  const picked = AGENT_TRACKER_DATA_SECTIONS.filter((section) => stored.includes(section));
  return picked.length > 0 ? picked : null;
}

/** How much of a character or persona card an agent's Characters or Persona source sends. */
export type AgentCardContextMode = "off" | "full" | "publicFace";
export type AgentCardContextSource = "characters" | "persona";

const PUBLIC_FACE_CONTEXT_SOURCE = {
  characters: "charactersPublicFace",
  persona: "personaPublicFace",
} as const satisfies Record<AgentCardContextSource, CustomAgentContextSource>;

/** Full card wins over Public Face, so a batch that merges sources sends the widest choice. */
export function getAgentCardContextMode(
  sources: CustomAgentContextSources,
  source: AgentCardContextSource,
): AgentCardContextMode {
  if (sources[source]) return "full";
  return sources[PUBLIC_FACE_CONTEXT_SOURCE[source]] ? "publicFace" : "off";
}

export function setAgentCardContextMode(
  sources: CustomAgentContextSources,
  source: AgentCardContextSource,
  mode: AgentCardContextMode,
): CustomAgentContextSources {
  return { ...sources, [source]: mode === "full", [PUBLIC_FACE_CONTEXT_SOURCE[source]]: mode === "publicFace" };
}

/** Where an agent's Activated lorebook entries source puts them (#10162): off, before the chat history, or after it. */
export type AgentLorebookContextMode = "off" | "beforeChat" | "afterChat";

export function getAgentLorebookContextMode(sources: CustomAgentContextSources): AgentLorebookContextMode {
  if (!sources.activatedLorebookEntries) return "off";
  return sources.activatedLorebookEntriesAfterChat ? "afterChat" : "beforeChat";
}

export function setAgentLorebookContextMode(
  sources: CustomAgentContextSources,
  mode: AgentLorebookContextMode,
): CustomAgentContextSources {
  return {
    ...sources,
    activatedLorebookEntries: mode !== "off",
    activatedLorebookEntriesAfterChat: mode === "afterChat",
  };
}

export function normalizeCustomAgentContextSources(settings: unknown): CustomAgentContextSources {
  const stored = parseAgentSettingsRecord(settings).contextSources;
  if (!isJsonRecord(stored)) return { ...DEFAULT_CUSTOM_AGENT_CONTEXT_SOURCES };

  const normalized = { ...DEFAULT_CUSTOM_AGENT_CONTEXT_SOURCES };
  for (const source of CUSTOM_AGENT_CONTEXT_SOURCE_IDS) {
    if (typeof stored[source] === "boolean") normalized[source] = stored[source];
  }
  return normalized;
}

/** Built-in agents retain their existing context unless the user explicitly configures sources. */
export function getAgentContextSources(config: {
  isCustomAgent?: boolean;
  settings: unknown;
}): CustomAgentContextSources {
  const settings = parseAgentSettingsRecord(config.settings);
  if (config.isCustomAgent || isJsonRecord(settings.contextSources))
    return normalizeCustomAgentContextSources(settings);
  return {
    chatHistory: true,
    characters: true,
    persona: true,
    activatedLorebookEntries: true,
    chatSummary: true,
    authorNotes: true,
    trackerData: true,
    recalledMemories: true,
    previousOutput: false,
    charactersPublicFace: false,
    personaPublicFace: false,
    activatedLorebookEntriesAfterChat: false,
  };
}

export interface CustomAgentImportPolicy {
  enabled: boolean;
}

export type CustomAgentImportSource = "file" | "folder" | "repository";

export const CUSTOM_AGENT_IMPORT_SOURCE_SETTING = "customAgentImportSource";
export const CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING = "customAgentPermissionsExplicit";

export function createImportedAgentType(sourceType: string): string {
  const slug =
    sourceType
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "agent";
  const suffix =
    globalThis.crypto && "randomUUID" in globalThis.crypto
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `custom-import-${slug}-${suffix}`;
}

const CUSTOM_AGENT_CAPABILITY_SET = new Set<string>(CUSTOM_AGENT_CAPABILITY_IDS);

const CUSTOM_AGENT_RESULT_CAPABILITY: Partial<Record<AgentResultType, CustomAgentCapability>> = {
  character_card_create: "create_characters",
  text_rewrite: "edit_messages",
  lorebook_update: "edit_lorebooks",
  character_tracker_update: "edit_trackers",
  persona_stats_update: "edit_trackers",
  custom_tracker_update: "edit_trackers",
  inventory_tracker_update: "edit_trackers",
  quest_update: "edit_trackers",
  game_state_update: "edit_trackers",
  image_prompt: "trigger_image_generation",
  prompt_patch: "edit_main_prompt",
  character_activity_update: "manage_chat_characters",
  frontend_theme_update: "change_frontend_styling",
  background_change: "change_backgrounds",
  sprite_change: "change_sprites",
  spotify_control: "control_media",
  youtube_control: "control_media",
  local_music_control: "control_media",
  haptic_command: "control_haptics",
  about_me_update: "edit_about_me",
  cyoa_choices: "edit_messages",
  echo_message: "edit_messages",
};

function normalizeCapabilityMap(value: unknown): CustomAgentCapabilityMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const output: CustomAgentCapabilityMap = {};
  for (const [key, enabled] of Object.entries(value as Record<string, unknown>)) {
    if (!CUSTOM_AGENT_CAPABILITY_SET.has(key) || enabled !== true) continue;
    output[key as CustomAgentCapability] = true;
  }
  return output;
}

export function normalizeCustomAgentCapabilities(
  settings: Record<string, unknown> | null | undefined,
): CustomAgentCapabilityMap {
  const capabilities = normalizeCapabilityMap(settings?.customCapabilities ?? settings?.capabilities);
  const enabledToolsValue = settings?.enabledTools;
  const enabledTools = Array.isArray(enabledToolsValue) ? enabledToolsValue : [];
  const resultType = typeof settings?.resultType === "string" ? settings.resultType : null;

  if (
    settings?.[CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING] !== true &&
    (settings?.lorebookWriteEnabled === true || enabledTools.includes("save_lorebook_entry"))
  ) {
    capabilities.edit_lorebooks = true;
  }

  if (
    settings?.[CUSTOM_AGENT_PERMISSIONS_EXPLICIT_SETTING] !== true &&
    resultType &&
    Object.prototype.hasOwnProperty.call(CUSTOM_AGENT_RESULT_CAPABILITY, resultType)
  ) {
    const capability = CUSTOM_AGENT_RESULT_CAPABILITY[resultType as AgentResultType];
    if (capability) capabilities[capability] = true;
  }

  return capabilities;
}

export const DEFAULT_LOREBOOK_WRITER_ORDER = 100;

export type LorebookWriterOrder = number | "growing";

export function parseLorebookWriterOrder(value: unknown): LorebookWriterOrder | undefined {
  if (value === "growing") return value;
  return typeof value === "number" && Number.isSafeInteger(value) ? value : undefined;
}

export function customAgentHasCapability(
  settings: Record<string, unknown> | null | undefined,
  capability: CustomAgentCapability,
): boolean {
  return normalizeCustomAgentCapabilities(settings)[capability] === true;
}

/**
 * The kind of Model an agent cannot run without, or null. A package manifest declares it; agents
 * that predate the field are inferred: Illustrator and custom agents allowed to trigger image generation draw.
 */
export function agentRequiredConnection(
  agentType: string,
  settings?: Record<string, unknown> | null,
): BuiltInAgentManifest["requiresConnection"] | null {
  const declared = BUILT_IN_AGENT_MANIFESTS.find((agent) => agent.id === agentType)?.requiresConnection;
  if (declared) return declared;
  // ponytail: Illustrator is named here until its package manifest declares requiresConnection: "image"
  // (Pasta-Devs/Marinara-Agents); then this line goes.
  if (agentType === "illustrator") return "image";
  return customAgentHasCapability(settings, "trigger_image_generation") ? "image" : null;
}

export function getCustomAgentResultCapability(resultType: AgentResultType): CustomAgentCapability | null {
  return CUSTOM_AGENT_RESULT_CAPABILITY[resultType] ?? null;
}

export function isExternallyImportedAgent(type: unknown, settings: unknown): boolean {
  const parsed = parseAgentSettingsRecord(settings);
  const source = parsed[CUSTOM_AGENT_IMPORT_SOURCE_SETTING];
  if (source === "file" || source === "folder" || source === "repository") return true;
  if (parsed.customAgentRepositorySource && typeof parsed.customAgentRepositorySource === "object") return true;
  // Repository-backed Agents predate explicit provenance and retain a stable
  // repo-* identity. File/folder imports always persist provenance now, so a
  // locally authored Agent whose slug happens to begin with "import" must not
  // be disabled as an external import.
  return typeof type === "string" && type.startsWith("repo-");
}

/** Version of the one-time switch that turned Illustrator's Attach card appearance on for existing setups. */
export const ILLUSTRATOR_APPEARANCE_DEFAULT_VERSION = 1;

/**
 * Engine defaults that win over a downloaded package's own. Attach card appearance is text only and
 * costs nothing, so Illustrator starts with it on. The version marker tells the startup migration
 * that a setup already has this default, so a later explicit Off is kept.
 * ponytail: the Illustrator package (Marinara-Agents) still ships `includeCharacterAppearance: false`;
 * drop this entry once the package default is true.
 */
const ENGINE_AGENT_DEFAULT_SETTINGS: Record<string, Record<string, unknown>> = {
  illustrator: {
    includeCharacterAppearance: true,
    illustratorAppearanceDefaultVersion: ILLUSTRATOR_APPEARANCE_DEFAULT_VERSION,
  },
};

export function getDefaultBuiltInAgentSettings(agentType: string): Record<string, unknown> {
  const builtIn = BUILT_IN_AGENT_MANIFESTS.find((agent) => agent.id === agentType);
  const settings: Record<string, unknown> = {
    maxTokens: DEFAULT_AGENT_MAX_TOKENS,
    ...(builtIn?.defaultSettings ?? {}),
    ...(builtIn ? ENGINE_AGENT_DEFAULT_SETTINGS[agentType] : undefined),
  };

  if (builtIn) {
    settings.author = builtIn.author ?? DEFAULT_AGENT_AUTHOR;
  }

  if (builtIn?.promptTemplates?.length) {
    settings.promptTemplates = [...builtIn.promptTemplates];
  }

  if (builtIn?.defaultInjectAsSection) {
    settings.injectAsSection = true;
  }

  if (builtIn?.runInterval !== undefined) {
    settings.runInterval = builtIn.runInterval;
  }

  return settings;
}

const OBSOLETE_BUILT_IN_PROMPT_TEMPLATE_IDS: Record<string, ReadonlySet<string>> = {
  illustrator: new Set(["illustration", "sketch"]),
};

const ADDITIONAL_BUILT_IN_PROMPT_TEMPLATE_COLLECTION_KEYS: Record<string, readonly string[]> = {
  storyboard: [
    "illustrationTemplates",
    "videoTemplates",
    "animationRefinementTemplates",
    "roleplayEpisodeTemplates",
    "roleplayStyleTemplates",
    "roleplayAnimationTemplates",
    "roleplayOutputTemplates",
  ],
  // The 2D Avatars package ships its generation prompts as a template collection (see types/avatars.ts).
  [AVATAR_2D_AGENT_ID]: [AVATAR_PROMPT_TEMPLATE_SETTINGS_KEY],
};

const RETIRED_BUILT_IN_AGENT_TOOLS: Record<string, ReadonlySet<string>> = {
  expression: new Set(["set_expression"]),
};

export function normalizeBuiltInAgentEnabledTools(agentType: string, value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const enabledTools = value.filter((tool): tool is string => typeof tool === "string");
  const retiredTools = RETIRED_BUILT_IN_AGENT_TOOLS[agentType];
  return retiredTools ? enabledTools.filter((tool) => !retiredTools.has(tool)) : enabledTools;
}

function mergeBuiltInPromptTemplateCollection(
  defaultValue: unknown,
  savedValue: unknown,
  obsoleteIds: ReadonlySet<string> = new Set(),
): AgentPromptTemplateOption[] {
  const defaultOptions = normalizeAgentPromptTemplateOptions(defaultValue);
  const savedOptions = normalizeAgentPromptTemplateOptions(savedValue);
  const savedOptionsById = new Map(
    savedOptions.filter((entry) => !obsoleteIds.has(entry.id)).map((entry) => [entry.id, entry]),
  );
  const usedIds = new Set<string>();
  const mergedDefaultOptions = defaultOptions.map((defaultOption) => {
    usedIds.add(defaultOption.id);
    const savedOption = savedOptionsById.get(defaultOption.id);
    return savedOption ? { ...defaultOption, ...savedOption } : defaultOption;
  });
  const customOptions = savedOptions.filter((entry) => {
    if (obsoleteIds.has(entry.id) || usedIds.has(entry.id)) return false;
    usedIds.add(entry.id);
    return true;
  });
  return [...mergedDefaultOptions, ...customOptions];
}

export function mergeBuiltInAgentSettings(agentType: string, settings: unknown): Record<string, unknown> {
  const parsed = parseAgentSettingsRecord(settings);
  const normalizedEnabledTools = normalizeBuiltInAgentEnabledTools(agentType, parsed.enabledTools);
  const normalizedSettings =
    normalizedEnabledTools === null ? parsed : { ...parsed, enabledTools: normalizedEnabledTools };
  const builtIn = BUILT_IN_AGENT_MANIFESTS.find((agent) => agent.id === agentType);
  if (!builtIn) return normalizedSettings;

  const defaults = getDefaultBuiltInAgentSettings(agentType);
  const merged: Record<string, unknown> = {
    ...defaults,
    ...normalizedSettings,
  };

  const promptTemplateCollectionKeys = [
    "promptTemplates",
    ...(ADDITIONAL_BUILT_IN_PROMPT_TEMPLATE_COLLECTION_KEYS[agentType] ?? []),
  ];
  for (const key of promptTemplateCollectionKeys) {
    const obsoleteIds =
      key === "promptTemplates" ? (OBSOLETE_BUILT_IN_PROMPT_TEMPLATE_IDS[agentType] ?? new Set<string>()) : undefined;
    const promptTemplates = mergeBuiltInPromptTemplateCollection(defaults[key], normalizedSettings[key], obsoleteIds);
    if (promptTemplates.length) {
      merged[key] = promptTemplates;
    } else {
      delete merged[key];
    }
  }

  return merged;
}

/** Recommended default tools for each built-in agent type. */
export const DEFAULT_AGENT_TOOLS: Record<string, string[]> = {};

export function replaceBuiltInAgentDefinitions(manifests: readonly BuiltInAgentManifest[]): void {
  replaceBuiltInAgentManifestRegistry(manifests);
  BUILT_IN_AGENTS.splice(0, BUILT_IN_AGENTS.length, ...manifests.map(toBuiltInAgentMeta));
  for (const key of Object.keys(DEFAULT_AGENT_TOOLS)) delete DEFAULT_AGENT_TOOLS[key];
  for (const agent of manifests) {
    DEFAULT_AGENT_TOOLS[agent.id] = normalizeBuiltInAgentEnabledTools(agent.id, agent.defaultTools ?? []) ?? [];
  }
}

/** Data shape for a lorebook_update agent result. */
export interface LorebookUpdateResult {
  /** "create" | "update" | "delete" */
  action: "create" | "update" | "delete";
  /** Target lorebook ID */
  lorebookId: string;
  /** Entry ID (for update/delete) */
  entryId?: string;
  /** Entry data (for create/update) */
  entry?: {
    name: string;
    content: string;
    keys: string[];
    tag?: string;
    /** Optional lorebook injection priority. Omission preserves the existing/default order. */
    order?: number;
  };
}

/**
 * Single proposed edit to a character card field.
 *
 * Unlike LorebookUpdateResult, these edits are NEVER applied automatically —
 * the server emits them as an agent_result SSE event and the client shows
 * a confirmation modal. Character cards are more sensitive than lorebook
 * entries because they define the character's identity.
 */
export const EDITABLE_CHARACTER_CARD_FIELDS = [
  "description",
  "personality",
  "scenario",
  "first_mes",
  "mes_example",
  "system_prompt",
  "post_history_instructions",
  "backstory",
  "appearance",
  "aboutMe",
] as const;

export type EditableCharacterCardField = (typeof EDITABLE_CHARACTER_CARD_FIELDS)[number];

export interface CharacterCardFieldUpdate {
  /** Stable target character id from the <character id="..."> context block. */
  characterId: string;
  /** Currently only "update" is supported; reserved for future create/delete. */
  action: "update";
  /** Which stored character-card field this edit targets. */
  field: EditableCharacterCardField;
  /** The existing field value the agent observed. */
  oldText: string;
  /** The proposed replacement text. */
  newText: string;
  /** Why the agent thinks this edit is warranted (shown to the user). */
  reason: string;
}

/** Data shape for a character_card_update agent result. */
export interface CharacterCardUpdateResult {
  updates: CharacterCardFieldUpdate[];
}
