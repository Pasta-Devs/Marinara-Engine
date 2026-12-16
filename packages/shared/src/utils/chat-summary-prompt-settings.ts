import type { ChatSummaryPromptSettings, ChatSummaryPromptTemplate } from "../types/chat.js";
import { SCENE_SUMMARY_MAX_WORDS, type SceneSummaryPromptSettings } from "../types/scene.js";
import {
  CHAT_SUMMARY_PROMPT_MAX_LENGTH,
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

export function normalizeChatSummaryPromptSettings(value: unknown): ChatSummaryPromptSettings {
  const record = parseSettingsRecord(value);
  if (!record) {
    return {
      templates: [],
      activeTemplateId: null,
      combinePrompt: DEFAULT_CHAT_SUMMARY_COMBINE_PROMPT,
      previousSummaryCount: CHAT_SUMMARY_PREVIOUS_COUNT.DEFAULT,
      includeSummaryHeaders: false,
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
