// ──────────────────────────────────────────────
// Prompt Zod Schemas
// ──────────────────────────────────────────────
import { z } from "zod";
import { partialInput } from "../utils/zod-input.js";
import {
  GAME_CONTENT_BOUNDARIES_MAX_CHARS,
  GAME_STORY_STYLES,
  GAME_VIOLENCE_LEVELS,
} from "../constants/game-story-style.js";
import { STORED_SECRET_MASK, STORED_SECRET_PREFIX } from "../constants/stored-secrets.js";

export const managedGenerationParameterValueSchema = z.object({
  enabled: z.boolean(),
  value: z.number().finite(),
});

export const promptRoleSchema = z.enum(["system", "user", "assistant"]);

const RESERVED_REQUEST_HEADERS = new Set([
  "authorization",
  "proxy-authorization",
  "cookie",
  "host",
  "content-length",
  "transfer-encoding",
  "connection",
  "upgrade",
  "expect",
  "content-encoding",
  "content-type",
  "te",
  "trailer",
  "x-api-key",
  "api-key",
  "x-goog-api-key",
  "__proto__",
  "constructor",
  "prototype",
  "anthropic-version",
  "accept-encoding",
]);

/** Connection-only, non-secret API options; authentication and transport stay host-managed. */
export const customRequestHeadersSchema = z
  .record(
    z.string(),
    z
      .string()
      // A saved value comes back as the mask and is stored encrypted (longer than the value it holds).
      .max(4400)
      .refine(
        (value) =>
          value === STORED_SECRET_MASK ||
          (/^[\t\x20-\x7e\x80-\xff]*$/.test(value) && (value.length <= 2048 || value.startsWith(STORED_SECRET_PREFIX))),
        { message: "Invalid header value." },
      ),
  )
  .superRefine((headers, ctx) => {
    if (Object.keys(headers).length > 32)
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "At most 32 custom headers are allowed." });
    const seen = new Set<string>();
    for (const name of Object.keys(headers)) {
      const lower = name.toLowerCase();
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,128}$/.test(name) || RESERVED_REQUEST_HEADERS.has(lower) || seen.has(lower)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [name],
          message: "Invalid, duplicate, or host-managed header name.",
        });
      }
      seen.add(lower);
    }
  });

/**
 * Validated non-secret custom headers, or undefined when absent, empty, or invalid. Never throws,
 * so hand-edited or imported connection data degrades to no extra headers instead of failing.
 */
export function normalizeCustomRequestHeaders(value: unknown): Record<string, string> | undefined {
  const parsed = customRequestHeadersSchema.safeParse(value);
  if (!parsed.success || Object.keys(parsed.data).length === 0) return undefined;
  return { ...parsed.data };
}

export const injectionPositionSchema = z.enum(["ordered", "depth"]);

export const wrapFormatSchema = z.enum(["xml", "markdown", "none"]);
export const scopedRegexModeSchema = z.enum(["disabled", "exclusive", "chat"]);

/** Recent History marker: how many of the newest chat messages it takes from Chat History. */
export const RECENT_HISTORY_DEFAULT_MESSAGES = 4;
export const RECENT_HISTORY_MAX_MESSAGES = 50;

export const markerTypeSchema = z.enum([
  "character",
  "lorebook",
  "persona",
  "chat_history",
  "recent_history",
  "chat_summary",
  "current_scene_summary",
  "recalled_scenes",
  "recalled_messages",
  "memory_recall",
  "other_public_faces",
  "id_macro_cards",
  "world_info_before",
  "world_info_after",
  "dialogue_examples",
  "agent_data",
  "current_wardrobe",
]);

export const markerConfigSchema = z.object({
  type: markerTypeSchema,
  characterFields: z.array(z.string()).optional(),
  lorebookFormat: z.enum(["full", "worldbook_only", "character_only"]).optional(),
  chatHistoryOptions: z
    .object({
      maxMessages: z.number().int().min(1).optional(),
      includeSystemMessages: z.boolean().optional(),
    })
    .optional(),
  recentHistoryOptions: z
    .object({
      recentMessages: z.number().int().min(1).max(RECENT_HISTORY_MAX_MESSAGES).optional(),
    })
    .optional(),
  agentType: z.string().optional(),
});

export const generationParametersSchema = z.object({
  temperature: z.number().min(0).max(2).default(1),
  topP: z.number().min(0).max(1).default(1),
  topK: z.number().int().min(0).default(0),
  minP: z.number().min(0).max(1).default(0),
  maxTokens: z.number().int().min(1).default(4096),
  maxContext: z.number().int().min(1).default(128000),
  frequencyPenalty: z.number().min(-2).max(2).default(0),
  presencePenalty: z.number().min(-2).max(2).default(0),
  reasoningEffort: z.enum(["low", "medium", "high", "xhigh", "maximum"]).nullable().default(null),
  verbosity: z.enum(["low", "medium", "high"]).nullable().default(null),
  serviceTier: z.enum(["flex", "priority"]).nullable().default(null),
  assistantPrefill: z.string().default(""),
  assistantReasoningPrefill: z.string().default(""),
  customThinkingTags: z
    .array(
      z.object({
        open: z.string().trim().min(1).max(120),
        close: z.string().trim().min(1).max(120),
      }),
    )
    .max(20)
    .default([]),
  customParameters: z.record(z.string(), z.unknown()).prefault({}),
  customHeaders: customRequestHeadersSchema.optional(),
  managedCustomParameters: z.record(z.string(), managedGenerationParameterValueSchema).prefault({}),
  enabledParameters: z
    .object({
      temperature: z.boolean().optional(),
      maxTokens: z.boolean().optional(),
      topP: z.boolean().optional(),
      topK: z.boolean().optional(),
      minP: z.boolean().optional(),
      frequencyPenalty: z.boolean().optional(),
      presencePenalty: z.boolean().optional(),
      reasoningEffort: z.boolean().optional(),
      verbosity: z.boolean().optional(),
    })
    .optional(),
  squashSystemMessages: z.boolean().default(true),
  showThoughts: z.boolean().default(true),
  useMaxContext: z.boolean().default(false),
  stopSequences: z.array(z.string()).default([]),
  strictRoleFormatting: z.boolean().default(true),
  singleUserMessage: z.boolean().default(false),
});

export const promptVariableOptionSchema = z.object({
  label: z.string(),
  value: z.string(),
});

export const promptVariableGroupSchema = z.object({
  name: z.string(),
  label: z.string(),
  options: z.array(promptVariableOptionSchema),
});

// ── Choice blocks (preset variables) ──

export const choiceOptionSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.string(),
});

export const choiceDisplayModeSchema = z.enum(["auto", "buttons", "listbox"]);
export const choiceOptionSortSchema = z.enum(["manual", "alphabetical"]);

export const createChoiceBlockSchema = z.object({
  presetId: z.string(),
  variableName: z.string().min(1).max(100).regex(/^\w+$/, "Variable name must be alphanumeric/underscores only"),
  question: z.string().min(1).max(500),
  options: z.array(choiceOptionSchema).min(1),
  multiSelect: z.boolean().default(false),
  separator: z.string().max(20).default(", "),
  randomPick: z.boolean().default(false),
  displayMode: choiceDisplayModeSchema.default("auto"),
  optionSort: choiceOptionSortSchema.default("manual"),
});

export const updateChoiceBlockSchema = partialInput(createChoiceBlockSchema.omit({ presetId: true }));

// ── Groups ──

export const createPromptGroupSchema = z.object({
  presetId: z.string(),
  name: z.string().min(1).max(200),
  parentGroupId: z.string().nullable().default(null),
  order: z.number().int().default(100),
  enabled: z.boolean().default(true),
});

export const updatePromptGroupSchema = partialInput(createPromptGroupSchema.omit({ presetId: true }));

// ── Presets ──

/** Story style, violence and boundaries a preset carries into Game Mode; null carries none. */
export const gamePresetStorySettingsSchema = z.object({
  storyStyle: z.enum(GAME_STORY_STYLES),
  violence: z.enum(GAME_VIOLENCE_LEVELS).nullable(),
  contentBoundaries: z.string().max(GAME_CONTENT_BOUNDARIES_MAX_CHARS),
});

export const createPromptPresetSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().default(""),
  imagePath: z.string().nullable().default(null),
  conversationPrompt: z.string().default(""),
  gamePrompt: z.string().default(""),
  gameStorySettings: gamePresetStorySettingsSchema.nullable().default(null),
  variableGroups: z.array(promptVariableGroupSchema).default([]),
  variableValues: z.record(z.string(), z.string()).prefault({}),
  parameters: generationParametersSchema.prefault({}),
  wrapFormat: wrapFormatSchema.default("xml"),
  scopedRegexMode: scopedRegexModeSchema.default("disabled"),
  isDefault: z.boolean().default(false),
  author: z.string().default(""),
  tags: z.array(z.string()).default([]),
});

export const updatePromptPresetSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional(),
  imagePath: z.string().nullable().optional(),
  conversationPrompt: z.string().optional(),
  gamePrompt: z.string().optional(),
  gameStorySettings: gamePresetStorySettingsSchema.nullable().optional(),
  sectionOrder: z.array(z.string()).optional(),
  groupOrder: z.array(z.string()).optional(),
  variableGroups: z.array(promptVariableGroupSchema).optional(),
  variableValues: z.record(z.string(), z.string()).optional(),
  parameters: partialInput(generationParametersSchema).optional(),
  wrapFormat: wrapFormatSchema.optional(),
  scopedRegexMode: scopedRegexModeSchema.optional(),
  author: z.string().optional(),
  tags: z.array(z.string()).optional(),
  defaultChoices: z.record(z.string(), z.union([z.string(), z.array(z.string())])).optional(),
});

// ── Sections ──

export const createPromptSectionSchema = z.object({
  presetId: z.string(),
  identifier: z.string(),
  name: z.string().min(1).max(200),
  content: z.string().default(""),
  role: promptRoleSchema.default("system"),
  enabled: z.boolean().default(true),
  isMarker: z.boolean().default(false),
  groupId: z.string().nullable().default(null),
  markerConfig: markerConfigSchema.nullable().default(null),
  injectionPosition: injectionPositionSchema.default("ordered"),
  injectionDepth: z.number().int().min(0).default(0),
  injectionOrder: z.number().int().default(100),
  forbidOverrides: z.boolean().default(false),
  skipWrap: z.boolean().default(false),
});

export const updatePromptSectionSchema = partialInput(
  createPromptSectionSchema.omit({ presetId: true, identifier: true, isMarker: true }),
);

// ── Exported input types ──

export type CreatePromptPresetInput = z.input<typeof createPromptPresetSchema>;
export type UpdatePromptPresetInput = z.infer<typeof updatePromptPresetSchema>;
export type CreatePromptSectionInput = z.input<typeof createPromptSectionSchema>;
export type UpdatePromptSectionInput = z.infer<typeof updatePromptSectionSchema>;
export type CreatePromptGroupInput = z.input<typeof createPromptGroupSchema>;
export type UpdatePromptGroupInput = z.infer<typeof updatePromptGroupSchema>;
export type CreateChoiceBlockInput = z.infer<typeof createChoiceBlockSchema>;
export type UpdateChoiceBlockInput = z.infer<typeof updateChoiceBlockSchema>;
export type GenerationParametersInput = z.infer<typeof generationParametersSchema>;
