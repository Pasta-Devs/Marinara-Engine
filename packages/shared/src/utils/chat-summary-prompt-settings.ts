import type { ChatSummaryContextSources, ChatSummaryPromptSettings, ChatSummaryPromptTemplate } from "../types/chat.js";
import { AGENT_TRACKER_DATA_SECTIONS, type AgentCardContextMode } from "../types/agent.js";
import { SCENE_SUMMARY_MAX_WORDS, type SceneSummaryPromptSettings } from "../types/scene.js";
import {
  CHAT_SUMMARY_PROMPT_MAX_LENGTH,
  DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT,
  DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT,
  DEFAULT_SCENE_SUMMARY_PROMPT,
  LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID,
} from "../constants/agent-prompts.js";

export function isLongTermMemoryChatSummaryPromptAllowed(chatMetadata: Record<string, unknown>): boolean {
  return (
    chatMetadata.enableAgents === true &&
    Array.isArray(chatMetadata.activeAgentIds) &&
    chatMetadata.activeAgentIds.includes("long-term-memory")
  );
}

function normalizeTemplates(value: unknown): ChatSummaryPromptTemplate[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const templates: ChatSummaryPromptTemplate[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id.trim() : "";
    const name = typeof record.name === "string" ? record.name.trim() : "";
    const prompt =
      typeof record.prompt === "string" ? record.prompt.trim().slice(0, CHAT_SUMMARY_PROMPT_MAX_LENGTH) : "";
    if (!id || !name || !prompt || id === LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID || seen.has(id)) continue;
    seen.add(id);
    templates.push({ id, name, prompt });
  }
  return templates;
}

/** A saved settings value (JSON text or an object) as a record, or null when it is neither. */
function parseSettingsRecord(value: unknown): Record<string, unknown> | null {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      parsed = null;
    }
  }
  return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
}

function normalizeActiveTemplateId(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export const CHAT_SUMMARY_PREVIOUS_COUNT = {
  MIN: 0,
  MAX: 20,
  DEFAULT: 3,
} as const;

export function clampChatSummaryPreviousCount(value: unknown): number {
  if (typeof value !== "number" && typeof value !== "string") return CHAT_SUMMARY_PREVIOUS_COUNT.DEFAULT;
  if (typeof value === "string" && !value.trim()) return CHAT_SUMMARY_PREVIOUS_COUNT.DEFAULT;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return CHAT_SUMMARY_PREVIOUS_COUNT.DEFAULT;
  return Math.max(CHAT_SUMMARY_PREVIOUS_COUNT.MIN, Math.min(CHAT_SUMMARY_PREVIOUS_COUNT.MAX, Math.trunc(parsed)));
}

/** Characters and Persona at Public Face; the rest stays off until chosen. */
export const DEFAULT_CHAT_SUMMARY_CONTEXT_SOURCES: Readonly<ChatSummaryContextSources> = Object.freeze({
  characters: "publicFace",
  persona: "publicFace",
  trackerData: false,
  trackerDataSections: null,
  lorebookEntries: false,
  authorNotes: false,
});

const CARD_CONTEXT_MODES: readonly AgentCardContextMode[] = ["off", "full", "publicFace"];

/** A saved Context Sources value, with defaults for anything missing or unknown. */
export function normalizeChatSummaryContextSources(value: unknown): ChatSummaryContextSources {
  const record = parseSettingsRecord(value) ?? {};
  const defaults = DEFAULT_CHAT_SUMMARY_CONTEXT_SOURCES;
  const cardMode = (raw: unknown, fallback: AgentCardContextMode) =>
    CARD_CONTEXT_MODES.includes(raw as AgentCardContextMode) ? (raw as AgentCardContextMode) : fallback;
  const flag = (raw: unknown, fallback: boolean) => (typeof raw === "boolean" ? raw : fallback);
  const picked = Array.isArray(record.trackerDataSections)
    ? AGENT_TRACKER_DATA_SECTIONS.filter((section) => (record.trackerDataSections as unknown[]).includes(section))
    : [];
  return {
    characters: cardMode(record.characters, defaults.characters),
    persona: cardMode(record.persona, defaults.persona),
    trackerData: flag(record.trackerData, defaults.trackerData),
    trackerDataSections: picked.length > 0 ? picked : null,
    lorebookEntries: flag(record.lorebookEntries, defaults.lorebookEntries),
    authorNotes: flag(record.authorNotes, defaults.authorNotes),
  };
}

/** The Context Sources a summary request uses: a per-chat override (`summaryContextSources`) wins over the default. */
export function resolveEffectiveChatSummaryContextSources(
  chatMetadata: Record<string, unknown>,
  globalSettingsValue?: unknown,
): ChatSummaryContextSources {
  const override = chatMetadata.summaryContextSources;
  if (override && typeof override === "object" && !Array.isArray(override)) {
    return normalizeChatSummaryContextSources(override);
  }
  return (
    normalizeChatSummaryPromptSettings(globalSettingsValue).contextSources ?? {
      ...DEFAULT_CHAT_SUMMARY_CONTEXT_SOURCES,
    }
  );
}

export function normalizeChatSummaryPromptSettings(value: unknown): ChatSummaryPromptSettings {
  const record = parseSettingsRecord(value);
  if (!record) {
    return {
      templates: [],
      activeTemplateId: null,
      combinePrompt: DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT,
      previousSummaryCount: CHAT_SUMMARY_PREVIOUS_COUNT.DEFAULT,
      includeSummaryHeaders: false,
      privateNotes: false,
      privateNotesPrompt: "",
      contextSources: { ...DEFAULT_CHAT_SUMMARY_CONTEXT_SOURCES },
    };
  }

  const templates = normalizeTemplates(record.templates);
  const activeTemplateId = normalizeActiveTemplateId(record.activeTemplateId);
  return {
    templates,
    combinePrompt:
      typeof record.combinePrompt === "string" && record.combinePrompt.trim()
        ? record.combinePrompt.trim().slice(0, CHAT_SUMMARY_PROMPT_MAX_LENGTH)
        : DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT,
    activeTemplateId:
      activeTemplateId &&
      (activeTemplateId === LONG_TERM_MEMORY_CHAT_SUMMARY_PROMPT_ID ||
        templates.some((template) => template.id === activeTemplateId))
        ? activeTemplateId
        : null,
    previousSummaryCount: clampChatSummaryPreviousCount(record.previousSummaryCount),
    includeSummaryHeaders: record.includeSummaryHeaders === true,
    privateNotes: record.privateNotes === true,
    privateNotesPrompt: normalizePrivateNotesPrompt(record.privateNotesPrompt),
    contextSources: normalizeChatSummaryContextSources(record.contextSources),
  };
}

/**
 * Whether the reply prompt gives summaries headers and the present message range: a per-chat override
 * (`chatMetadata.summaryIncludeHeaders`) wins over the global default.
 */
export function resolveEffectiveChatSummaryIncludeHeaders(
  chatMetadata: Record<string, unknown>,
  globalSettingsValue?: unknown,
): boolean {
  const override = chatMetadata.summaryIncludeHeaders;
  if (typeof override === "boolean") return override;
  return normalizeChatSummaryPromptSettings(globalSettingsValue).includeSummaryHeaders === true;
}

/**
 * Whether summary requests ask for private notes (#10960): a per-chat override (`chatMetadata.summaryPrivateNotes`)
 * wins over the global default. Notes already saved show in prompts either way.
 */
export function resolveEffectiveChatSummaryPrivateNotes(
  chatMetadata: Record<string, unknown>,
  globalSettingsValue?: unknown,
): boolean {
  const override = chatMetadata.summaryPrivateNotes;
  if (typeof override === "boolean") return override;
  return normalizeChatSummaryPromptSettings(globalSettingsValue).privateNotes === true;
}

/** A saved private-notes prompt: empty, or the built-in default itself, means the built-in default. */
function normalizePrivateNotesPrompt(value: unknown): string {
  const prompt = typeof value === "string" ? value.trim().slice(0, CHAT_SUMMARY_PROMPT_MAX_LENGTH) : "";
  return prompt === DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT ? "" : prompt;
}

/** What summary requests ask of private notes: the saved prompt, or the built-in default. */
export function resolveChatSummaryPrivateNotesPrompt(globalSettingsValue?: unknown): string {
  return (
    normalizeChatSummaryPromptSettings(globalSettingsValue).privateNotesPrompt ||
    DEFAULT_CHAT_SUMMARY_PRIVATE_NOTES_PROMPT
  );
}

/**
 * Effective number of preceding enabled summaries sent to the summary model:
 * a finite per-chat override (`chatMetadata.summaryPreviousCount`) wins over the global default.
 */
export function resolveEffectiveChatSummaryPreviousCount(
  chatMetadata: Record<string, unknown>,
  globalSettingsValue?: unknown,
): number {
  const override = chatMetadata.summaryPreviousCount;
  if (typeof override === "number" && Number.isFinite(override)) {
    return clampChatSummaryPreviousCount(override);
  }
  return clampChatSummaryPreviousCount(normalizeChatSummaryPromptSettings(globalSettingsValue).previousSummaryCount);
}

export function normalizeSceneSummaryPromptSettings(value: unknown): SceneSummaryPromptSettings {
  const record = parseSettingsRecord(value) ?? {};
  const templates = normalizeTemplates(record.templates);
  const activeTemplateId = normalizeActiveTemplateId(record.activeTemplateId);
  const { MIN, MAX, DEFAULT } = SCENE_SUMMARY_MAX_WORDS;
  return {
    templates,
    activeTemplateId: templates.some((template) => template.id === activeTemplateId) ? activeTemplateId : null,
    maxWords:
      typeof record.maxWords === "number" && Number.isFinite(record.maxWords)
        ? Math.min(MAX, Math.max(MIN, Math.round(record.maxWords)))
        : DEFAULT,
  };
}

/** The instructions End Scene sends: the selected template, or the built-in default, with its word limit filled in. */
export function resolveSceneSummaryPrompt(value: unknown): string {
  const settings = normalizeSceneSummaryPromptSettings(value);
  const template = settings.templates.find((item) => item.id === settings.activeTemplateId);
  return (template?.prompt ?? DEFAULT_SCENE_SUMMARY_PROMPT).replaceAll("{{maxWords}}", String(settings.maxWords));
}
