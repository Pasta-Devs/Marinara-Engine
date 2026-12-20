// The request bodies the chat gallery routes accept, and the JSON the Prompt Model returns when it revises a draft.
import { z } from "zod";
import { NOVELAI_V5_MAX_CHARACTER_PROMPTS } from "../image/character-prompts.js";

export const generateSceneVideoSchema = z.object({
  chatId: z.string().min(1),
  galleryImageId: z.string().max(200).optional(),
  durationSeconds: z.number().int().min(1).max(60).optional(),
  aspectRatio: z.enum(["16:9", "9:16"]).optional(),
  promptOverride: z.string().trim().min(1).max(20_000).optional(),
  queueMediaGenerationRequests: z.boolean().optional().default(true),
  debugMode: z.boolean().optional().default(false),
});

export type GenerateSceneVideoInput = z.infer<typeof generateSceneVideoSchema>;

export const generateConversationSelfieSchema = z
  .object({
    characterId: z.string().min(1).optional(),
    /** A selfie of the chat's user (its persona, or the character played as the user), posted as their message. */
    persona: z.boolean().optional().default(false),
    /** A group selfie: the other chat characters in it. Whoever takes it (above) is not listed. */
    withCharacterIds: z.array(z.string().min(1)).max(50).optional(),
    /** A group selfie: the chat's user is in it too (the one taking it is a character). */
    withPersona: z.boolean().optional().default(false),
    context: z.string().max(2000).optional(),
    promptOverride: z.string().trim().min(1).max(200_000).optional(),
    negativePromptOverride: z.string().max(200_000).optional(),
    /** The caption the preview returned, kept with the reviewed prompt. */
    captionOverride: z.string().trim().max(1_000).optional(),
    previewOnly: z.boolean().optional().default(false),
    queueImageGenerationRequests: z.boolean().optional().default(true),
    debugMode: z.boolean().optional().default(false),
  })
  .refine((input) => input.persona !== Boolean(input.characterId), {
    message: "Choose a character or the persona for the selfie.",
  });

export const generateConversationVideoSchema = z.object({
  characterId: z.string().min(1),
  context: z.string().max(2000).optional(),
  /** Animate this gallery image (the clip then joins the newest reply) instead of sending a new video message. */
  galleryImageId: z.string().min(1).optional(),
  promptOverride: z.string().trim().min(1).max(200_000).optional(),
  /** The reviewed prompt of the selfie the clip starts from, when First frame makes one. */
  selfiePromptOverride: z.string().trim().min(1).max(200_000).optional(),
  selfieNegativePromptOverride: z.string().max(200_000).optional(),
  previewOnly: z.boolean().optional().default(false),
  queueMediaGenerationRequests: z.boolean().optional().default(true),
  debugMode: z.boolean().optional().default(false),
});

export const roleplayVideoSchema = z.object({
  description: z.string().trim().max(2_000).optional(),
  debugMode: z.boolean().optional(),
  /** Return the written prompt for review instead of making the clip. */
  previewOnly: z.boolean().optional(),
  /** The prompt as the user reviewed it; skips writing a new one. */
  promptOverride: z.string().trim().max(20_000).optional(),
});

export const mapsArtworkContextSchema = z
  .object({
    locationName: z.string().trim().max(200),
    locationDescription: z.string().trim().max(7_000),
    locationType: z.string().trim().max(120),
    parentLocationName: z.string().trim().max(200),
    parentLocationDescription: z.string().trim().max(7_000),
    locationPath: z.string().trim().max(2_000),
  })
  .strict();

export const galleryCharacterPromptSchema = z.object({
  name: z.string().trim().min(1).max(200),
  prompt: z.string().trim().min(1).max(20_000),
  negativePrompt: z.string().max(20_000).optional(),
  position: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).optional(),
});

export const generateGalleryImageSchema = z.object({
  /**
   * `background` (default) frames the prompt as a location, for Maps artwork. `picture` is the composer's
   * Generate a picture: the description as written, at the chosen shape, with the picked characters' looks.
   */
  kind: z.enum(["background", "picture"]).optional().default("background"),
  shape: z.enum(["wide", "square", "tall"]).optional().default("square"),
  characterIds: z.array(z.string().trim().min(1).max(200)).max(12).optional().default([]),
  includePersona: z.boolean().optional().default(false),
  prompt: z.string().trim().min(1).max(7_000),
  title: z.string().trim().min(1).max(200).optional(),
  mapsArtworkContext: mapsArtworkContextSchema.optional(),
  promptOverride: z.string().trim().min(1).max(200_000).optional(),
  negativePromptOverride: z.string().max(200_000).optional(),
  /** `picture` only: return the compiled prompt and size for review, and generate nothing. */
  previewOnly: z.boolean().optional().default(false),
  /** `picture` only: run the request through the per-connection queue, as the selfie does. */
  queueImageGenerationRequests: z.boolean().optional().default(true),
  /**
   * `picture` only: the Prompt Model writes the image prompt (and NovelAI character captions) from the description.
   * A `promptOverride` skips it, so a reviewed prompt is never written over.
   */
  writePrompt: z.boolean().optional().default(false),
  /** `picture` only: the reviewed NovelAI character captions, sent back with `promptOverride`; `[]` clears them. */
  characterPromptsOverride: z.array(galleryCharacterPromptSchema).max(NOVELAI_V5_MAX_CHARACTER_PROMPTS).optional(),
  debugMode: z.boolean().optional().default(false),
});

const extractedGalleryCharacterPromptSchema = galleryCharacterPromptSchema
  .extend({ position: galleryCharacterPromptSchema.shape.position.catch(undefined) })
  .strict();

/** Re-send an existing image's final request, possibly edited (#7767). */
export const regenerateGalleryImageSchema = z.object({
  prompt: z.string().trim().min(1).max(200_000),
  negativePrompt: z.string().max(200_000).optional(),
  characterPrompts: z.array(galleryCharacterPromptSchema).max(NOVELAI_V5_MAX_CHARACTER_PROMPTS).optional(),
  /** Another image connection to try; defaults to the one that made the image. */
  connectionId: z.string().trim().min(1).max(200).optional(),
  /** Message the image was opened from, so its attachment is swapped without scanning swipes. */
  messageId: z.string().trim().min(1).max(200).optional(),
  editMode: z.enum(["img2img", "infill"]).optional(),
  maskImage: z.string().trim().min(1).max(16_000_000).optional(),
  strength: z.number().finite().min(0.01).max(1).optional(),
  noise: z.number().finite().min(0).max(0.99).optional(),
  reuseSeed: z.boolean().optional(),
  debugMode: z.boolean().optional().default(false),
});

export const rewriteGalleryImagePromptSchema = regenerateGalleryImageSchema
  .omit({
    messageId: true,
    editMode: true,
    maskImage: true,
    strength: true,
    noise: true,
    reuseSeed: true,
  })
  .required({ negativePrompt: true, characterPrompts: true })
  .extend({ guidance: z.string().trim().max(4_000).optional() });

// #9387: Professor Mari's preview assets; chatId names her chat. Character prompts are the ones she sent with
// --character-prompts on a NovelAI connection.
export const regenerateMariImageSchema = regenerateGalleryImageSchema.extend({
  chatId: z.string().trim().min(1).max(200).optional(),
});

export const reviseMariImagePromptSchema = rewriteGalleryImagePromptSchema.extend({
  chatId: z.string().trim().min(1).max(200),
});

export const rewrittenGalleryBasePromptSchema = regenerateGalleryImageSchema
  .pick({ prompt: true, negativePrompt: true })
  .required({ negativePrompt: true });

export const extractedGalleryImagePromptSchema = rewrittenGalleryBasePromptSchema
  .extend({ characterPrompts: z.array(extractedGalleryCharacterPromptSchema).max(NOVELAI_V5_MAX_CHARACTER_PROMPTS) })
  .strict();

export const rewrittenGalleryImagePromptSchema = rewrittenGalleryBasePromptSchema
  .extend({
    characterPrompts: z
      .array(
        z
          .object({
            id: z.number().int().nonnegative(),
            name: galleryCharacterPromptSchema.shape.name.optional(),
            prompt: z.string().trim().min(1).max(20_000),
            negativePrompt: z.string().max(20_000),
            position: extractedGalleryCharacterPromptSchema.shape.position,
          })
          .strict(),
      )
      .max(NOVELAI_V5_MAX_CHARACTER_PROMPTS),
  })
  .strict();

export const previewGalleryImagesSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(200),
        title: z.string().trim().min(1).max(200),
        prompt: z.string().trim().min(1).max(7_000),
        mapsArtworkContext: mapsArtworkContextSchema.optional(),
      }),
    )
    .min(1)
    .max(500),
  debugMode: z.boolean().optional().default(false),
});
