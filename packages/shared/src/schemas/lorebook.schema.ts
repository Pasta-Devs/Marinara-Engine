import { z } from "zod";
import { partialInput } from "../utils/zod-input.js";
import { LIMITS } from "../constants/defaults.js";
import { avatarCropSchema } from "./avatar-crop.schema.js";
import type { LorebookNewEntryPlacement } from "../types/lorebook.js";
import { MAX_DECISION_MEDIA_WITHIN, MAX_DECISION_PICTURES } from "../constants/agent-activation.js";

export const LOREBOOK_CATEGORY_VALUES = ["world", "character", "npc", "spellbook", "uncategorized"] as const;
export type LorebookCategoryValue = (typeof LOREBOOK_CATEGORY_VALUES)[number];
export const lorebookCategorySchema = z.enum(LOREBOOK_CATEGORY_VALUES);

export function normalizeLorebookCategory(value: unknown): LorebookCategoryValue {
  if (typeof value !== "string") return "uncategorized";
  const parsed = lorebookCategorySchema.safeParse(value.trim().toLowerCase());
  return parsed.success ? parsed.data : "uncategorized";
}

export const lorebookScopeModeSchema = z.enum(["all", "disabled", "specific"]);

export const lorebookScopeSchema = z.object({
  mode: lorebookScopeModeSchema.default("all"),
  chatIds: z.array(z.string()).default([]),
});

export const selectiveLogicSchema = z.enum(["and", "and_all", "or", "not", "not_all"]);

export const lorebookFilterModeSchema = z.enum(["any", "include", "exclude"]);
export const lorebookDecisionModeSchema = z.enum(["off", "require", "trigger"]);

/**
 * An entry's decision activation (#6570) from any source: a stored row, an import or a
 * copy. An unknown mode is `off`, and the statement keeps the 500-character limit.
 */
export function parseLorebookDecisionActivation(value: {
  decisionStatement?: unknown;
  decisionMode?: unknown;
  decisionPictures?: unknown;
  decisionMediaWithin?: unknown;
}): {
  decisionStatement: string;
  decisionMode: z.infer<typeof lorebookDecisionModeSchema>;
  decisionPictures: number;
  decisionMediaWithin: number | null;
} {
  const mode = lorebookDecisionModeSchema.safeParse(value.decisionMode);
  const pictures = Number(value.decisionPictures);
  const within = Number(value.decisionMediaWithin);
  return {
    decisionStatement: typeof value.decisionStatement === "string" ? value.decisionStatement.slice(0, 500) : "",
    decisionMode: mode.success ? mode.data : "off",
    /** Newest chat pictures the statement is read with, for a decision model that reads pictures. */
    decisionPictures: Number.isFinite(pictures)
      ? Math.max(0, Math.min(MAX_DECISION_PICTURES, Math.round(pictures)))
      : 0,
    /** Ask only when a picture is in the newest N messages; null asks every time. */
    decisionMediaWithin:
      value.decisionMediaWithin !== null &&
      value.decisionMediaWithin !== undefined &&
      Number.isFinite(within) &&
      within >= 1
        ? Math.min(MAX_DECISION_MEDIA_WITHIN, Math.round(within))
        : null,
  };
}

export const lorebookMatchingSourceSchema = z.enum([
  "character_name",
  "character_description",
  "character_personality",
  "character_scenario",
  "character_tags",
  "persona_description",
  "persona_tags",
]);

export const activationConditionSchema = z.object({
  field: z.string(),
  operator: z.enum(["equals", "not_equals", "contains", "not_contains", "gt", "lt"]),
  value: z.string(),
});

export const lorebookScheduleSchema = z.object({
  activeTimes: z.array(z.string()).default([]),
  activeDates: z.array(z.string()).default([]),
  activeLocations: z.array(z.string()).default([]),
});

/** Max images an entry can carry; the upload route and every writer enforce it. */
export const MAX_LOREBOOK_ENTRY_IMAGES = 4;
/** The only path shape an entry image may have: a server-generated file served by the lorebooks routes. */
export const LOREBOOK_ENTRY_IMAGE_PATH_PATTERN =
  /^\/api\/lorebooks\/entry-images\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$/;

export const lorebookEntryImageSchema = z.object({
  path: z.string().regex(LOREBOOK_ENTRY_IMAGE_PATH_PATTERN),
  caption: z.string().max(500).default(""),
  /** Wardrobe Outfit pictures (#10229): the clothes are worn by someone else, so NovelAI V5 gets only the outfit. */
  outfitOnly: z.literal(true).optional().catch(undefined),
  /**
   * Wardrobe pictures (#10274): stands in for the wearer's avatar in a chat that wears this item. One per item;
   * `normalizeWardrobeItems` keeps the first.
   */
  asAvatar: z.literal(true).optional().catch(undefined),
  /** The avatar crop of an `asAvatar` picture (#10274). Lenient: a bad crop shows the whole picture. */
  avatarCrop: avatarCropSchema.optional().catch(undefined),
  /**
   * Wardrobe pictures (#10274): kept out of image generation's references, e.g. a picture that is only the avatar.
   * Absent means a reference, so pictures stored before it keep sending.
   */
  notReference: z.literal(true).optional().catch(undefined),
});

const lorebookGeneratedBySchema = z
  .enum(["user", "agent", "import", "lorebook-maker"])
  .nullable()
  .transform((value) => (value === "lorebook-maker" ? "agent" : value));

type LorebookScopeConflictInput = {
  characterId?: string | null;
  characterIds?: string[];
  personaId?: string | null;
  personaIds?: string[];
  isGlobal?: boolean;
};

function addLorebookScopeConflictIssues(value: LorebookScopeConflictInput, ctx: z.RefinementCtx) {
  const hasCharacterId = typeof value.characterId === "string" && value.characterId.trim().length > 0;
  const hasCharacterIds = value.characterIds !== undefined && value.characterIds.length > 0;
  const hasPersonaId = typeof value.personaId === "string" && value.personaId.trim().length > 0;
  const hasPersonaIds = value.personaIds !== undefined && value.personaIds.length > 0;

  if (hasCharacterId && hasCharacterIds) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["characterIds"],
      message: "Use either characterId or characterIds, not both.",
    });
  }

  if (hasPersonaId && hasPersonaIds) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["personaIds"],
      message: "Use either personaId or personaIds, not both.",
    });
  }

  if (value.isGlobal === true && (hasCharacterId || hasCharacterIds || hasPersonaId || hasPersonaIds)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["isGlobal"],
      message: "Global lorebooks cannot also target specific characters or personas.",
    });
  }
}

// Folders — collapsible containers for entries.
// Folders may nest via `parentFolderId` (`null` = a root-level folder). The
// POST route verifies the parent exists in the same lorebook; PATCH validates
// the full move (no self-parent, same lorebook, no descendant cycle) via
// `canReparentFolder` before persisting.
export const createLorebookFolderSchema = z.object({
  name: z.string().min(1).max(200),
  enabled: z.boolean().default(true),
  parentFolderId: z.string().nullable().default(null),
  order: z.number().int().default(0),
});

export const updateLorebookFolderSchema = partialInput(createLorebookFolderSchema);

const lorebookEntryPositionSchema = z
  .number()
  .int()
  .refine((value) => value === 0 || value === 1 || value === 2 || value === 7, {
    message: "Position must be Before, After, At depth, or Outlet",
  });

/** A lorebook's "New entries" setting: where an entry goes when whatever creates it names no position. */
export const lorebookNewEntryPlacementSchema = z.object({
  position: lorebookEntryPositionSchema,
  outletName: z.string().trim().max(200).default(""),
  depth: z.number().int().min(0).default(4),
});

/** The setting from any source: a stored row (JSON text), an import file or an API body. Null when unset or invalid. */
export function parseLorebookNewEntryPlacement(value: unknown): LorebookNewEntryPlacement | null {
  let candidate = value;
  if (typeof value === "string") {
    try {
      candidate = JSON.parse(value);
    } catch {
      return null;
    }
  }
  const parsed = lorebookNewEntryPlacementSchema.safeParse(candidate);
  return parsed.success ? (parsed.data as LorebookNewEntryPlacement) : null;
}

/**
 * The fields a new entry without its own position takes from its lorebook. An Outlet without a name gives nothing:
 * the prompt drops unnamed Outlet entries, so they would never be read.
 */
export function lorebookNewEntryPlacementFields(value: unknown): Partial<LorebookNewEntryPlacement> {
  const placement = parseLorebookNewEntryPlacement(value);
  if (!placement) return {};
  const { position, outletName, depth } = placement;
  if (position === 7) return outletName ? { position, outletName } : {};
  return position === 2 ? { position, depth } : { position };
}

/** createLorebookEntrySchema fills in a position; this takes it out again when the caller sent none. */
export function withoutDefaultedPosition<T extends { position?: number }>(
  parsed: T,
  source: unknown,
): Omit<T, "position"> & { position?: number } {
  const sent = (source as { position?: unknown } | null | undefined)?.position !== undefined;
  return sent ? parsed : { ...parsed, position: undefined };
}

const lorebookBaseSchema = z.object({
  name: z.string().min(1).max(200),
  description: z.string().default(""),
  category: lorebookCategorySchema.default("uncategorized"),
  imagePath: z.string().nullable().default(null),
  imageCrop: avatarCropSchema.nullable().default(null),
  scanDepth: z.number().int().min(0).default(2),
  tokenBudget: z.number().int().min(0).default(2048),
  entryLimit: z
    .number()
    .int()
    .min(LIMITS.LOREBOOK_ENTRY_LIMIT_MIN)
    .max(LIMITS.LOREBOOK_ENTRY_LIMIT_MAX)
    .default(LIMITS.LOREBOOK_ENTRY_LIMIT_DEFAULT),
  recursiveScanning: z.boolean().default(false),
  maxRecursionDepth: z.number().int().min(1).max(10).default(3),
  // Left unset, a new lorebook follows Settings > Advanced > Lorebooks > "Vectors on for new lorebooks" (off: excluded).
  excludeFromVectorization: z.boolean().optional(),
  vectorIncludeAssistant: z.boolean().default(false),
  vectorQueryDepth: z
    .number()
    .int()
    .min(0)
    .max(LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_MAX)
    .default(LIMITS.LOREBOOK_VECTOR_QUERY_DEPTH_DEFAULT),
  vectorScoreThreshold: z.number().min(0).max(1).default(LIMITS.LOREBOOK_VECTOR_SCORE_THRESHOLD_DEFAULT),
  vectorMaxResults: z
    .number()
    .int()
    .min(LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MIN)
    .max(LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_MAX)
    .default(LIMITS.LOREBOOK_VECTOR_MAX_RESULTS_DEFAULT),
  newEntryPlacement: lorebookNewEntryPlacementSchema.nullable().default(null),
  characterId: z.string().nullable().default(null),
  characterIds: z.array(z.string()).default([]),
  personaId: z.string().nullable().default(null),
  personaIds: z.array(z.string()).default([]),
  chatId: z.string().nullable().default(null),
  isGlobal: z.boolean().default(false),
  enabled: z.boolean().default(true),
  hiddenFromLibrary: z.boolean().default(false),
  scope: lorebookScopeSchema.prefault({ mode: "all", chatIds: [] }),
  tags: z.array(z.string()).default([]),
  generatedBy: lorebookGeneratedBySchema.default(null),
  sourceAgentId: z.string().nullable().default(null),
});

export const createLorebookSchema = lorebookBaseSchema.superRefine(addLorebookScopeConflictIssues);

export const updateLorebookSchema = partialInput(lorebookBaseSchema).superRefine(addLorebookScopeConflictIssues);

export const createLorebookEntrySchema = z.object({
  lorebookId: z.string(),
  name: z.string().min(1).max(200),
  content: z.string().default(""),
  description: z.string().default(""),
  keys: z.array(z.string()).default([]),
  secondaryKeys: z.array(z.string()).default([]),
  enabled: z.boolean().default(true),
  constant: z.boolean().default(false),
  selective: z.boolean().default(false),
  selectiveLogic: selectiveLogicSchema.default("and"),
  probability: z.number().nullable().default(null),
  scanDepth: z.number().nullable().default(null),
  matchWholeWords: z.boolean().default(false),
  caseSensitive: z.boolean().default(false),
  useRegex: z.boolean().default(false),
  characterFilterMode: lorebookFilterModeSchema.default("any"),
  characterFilterIds: z.array(z.string()).default([]),
  characterTagFilterMode: lorebookFilterModeSchema.default("any"),
  characterTagFilters: z.array(z.string()).default([]),
  generationTriggerFilterMode: lorebookFilterModeSchema.default("any"),
  generationTriggerFilters: z.array(z.string()).default([]),
  additionalMatchingSources: z.array(lorebookMatchingSourceSchema).default([]),
  position: lorebookEntryPositionSchema.default(0),
  outletName: z.string().trim().max(200).default(""),
  depth: z.number().int().min(0).default(4),
  order: z.number().int().default(100),
  role: z.enum(["system", "user", "assistant"]).default("system"),
  sticky: z.number().nullable().default(null),
  cooldown: z.number().nullable().default(null),
  delay: z.number().nullable().default(null),
  ephemeral: z.number().int().min(0).nullable().default(null),
  group: z.string().default(""),
  groupWeight: z.number().nullable().default(null),
  /** Optional folder this entry belongs to. Null/omitted = root level. */
  folderId: z.string().nullable().default(null),
  preventRecursion: z.boolean().default(true),
  excludeRecursion: z.boolean().default(false),
  delayUntilRecursion: z.boolean().default(false),
  locked: z.boolean().default(false),
  tag: z.string().default(""),
  relationships: z.record(z.string(), z.string()).prefault({}),
  dynamicState: z.record(z.string(), z.unknown()).prefault({}),
  activationConditions: z.array(activationConditionSchema).default([]),
  schedule: lorebookScheduleSchema.nullable().default(null),
  excludeFromVectorization: z.boolean().default(false),
  /** Images sent to the model whenever the entry activates. Add files through the upload route; PATCH only reorders, captions or removes. */
  images: z.array(lorebookEntryImageSchema).max(MAX_LOREBOOK_ENTRY_IMAGES).default([]),
  /** Decision activation (#6570): the statement, as long as an agent activation question. */
  decisionStatement: z.string().max(500).default(""),
  decisionMode: lorebookDecisionModeSchema.default("off"),
  decisionPictures: z.number().int().min(0).max(MAX_DECISION_PICTURES).default(0),
  decisionMediaWithin: z.number().int().min(1).max(MAX_DECISION_MEDIA_WITHIN).nullable().default(null),
});

export const updateLorebookEntrySchema = partialInput(createLorebookEntrySchema.omit({ lorebookId: true }));

const bulkUpdateLorebookEntryChangesSchema = updateLorebookEntrySchema
  .pick({
    enabled: true,
    constant: true,
    selective: true,
    selectiveLogic: true,
    probability: true,
    scanDepth: true,
    matchWholeWords: true,
    caseSensitive: true,
    useRegex: true,
    characterFilterMode: true,
    characterFilterIds: true,
    characterTagFilterMode: true,
    characterTagFilters: true,
    generationTriggerFilterMode: true,
    generationTriggerFilters: true,
    additionalMatchingSources: true,
    position: true,
    outletName: true,
    depth: true,
    order: true,
    role: true,
    sticky: true,
    cooldown: true,
    delay: true,
    ephemeral: true,
    group: true,
    groupWeight: true,
    folderId: true,
    preventRecursion: true,
    excludeRecursion: true,
    delayUntilRecursion: true,
    excludeFromVectorization: true,
    locked: true,
    tag: true,
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: "Choose at least one setting to update",
  });

export const bulkUpdateLorebookEntriesSchema = z.object({
  entryIds: z.array(z.string().min(1)).min(1).max(5000),
  changes: bulkUpdateLorebookEntryChangesSchema,
});

export type CreateLorebookInput = z.input<typeof createLorebookSchema>;
export type UpdateLorebookInput = z.infer<typeof updateLorebookSchema>;
export type CreateLorebookEntryInput = z.input<typeof createLorebookEntrySchema>;
export type UpdateLorebookEntryInput = z.infer<typeof updateLorebookEntrySchema>;
export type BulkUpdateLorebookEntriesInput = z.infer<typeof bulkUpdateLorebookEntriesSchema>;
export type CreateLorebookFolderInput = z.input<typeof createLorebookFolderSchema>;
export type UpdateLorebookFolderInput = z.infer<typeof updateLorebookFolderSchema>;
