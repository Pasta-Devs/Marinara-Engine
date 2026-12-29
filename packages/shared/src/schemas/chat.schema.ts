import { z } from "zod";
import { partialInput } from "../utils/zod-input.js";
import { musicPlayerSourceSchema } from "../utils/music-player-source.js";
import { pendingSpatialTransitionSchema } from "./spatial-context.schema.js";

export const chatModeSchema = z.enum(["conversation", "roleplay", "game"]);

const agentLorebookAttachmentSchema = z
  .object({ enabled: z.boolean(), lorebookId: z.string().trim().min(1).max(200).nullable() })
  .strict();
const agentAttachmentKeySchema = z.string().min(1).max(200);
export const agentLorebookAttachmentsSchema = z.record(agentAttachmentKeySchema, agentLorebookAttachmentSchema);
export const agentLorebookAttachmentPatchesSchema = z.record(
  agentAttachmentKeySchema,
  partialInput(agentLorebookAttachmentSchema).refine(
    (entry) => entry.enabled !== undefined || entry.lorebookId !== undefined,
  ),
);

/** Merge only the fields a control changed, retaining complete stored entries. */
export function mergeAgentLorebookAttachments(
  current: unknown,
  patches: z.infer<typeof agentLorebookAttachmentPatchesSchema>,
): Record<string, unknown> {
  const base = current && typeof current === "object" && !Array.isArray(current) ? current : {};
  return {
    ...base,
    ...Object.fromEntries(
      Object.entries(patches).map(([id, patch]) => {
        const previous = Object.hasOwn(base, id)
          ? (base as Record<string, Partial<z.infer<typeof agentLorebookAttachmentSchema>> | null>)[id]
          : undefined;
        return [
          id,
          {
            enabled: patch.enabled ?? previous?.enabled === true,
            lorebookId:
              patch.lorebookId !== undefined
                ? patch.lorebookId
                : typeof previous?.lorebookId === "string"
                  ? previous.lorebookId
                  : null,
          },
        ];
      }),
    ),
  };
}

export const messageRoleSchema = z.enum(["user", "assistant", "system", "narrator"]);

export const messageReplySchema = z.object({
  messageId: z.string().min(1).max(200),
  name: z.string().min(1).max(200),
  content: z.string().min(1).max(16000),
});

export const createChatSchema = z.object({
  name: z.string().min(1).max(200),
  mode: chatModeSchema,
  characterIds: z.array(z.string()).default([]),
  groupId: z.string().nullable().default(null),
  personaId: z.string().nullable().default(null),
  personaCharacterId: z.string().nullable().default(null),
  /**
   * The player's card from either library (#10015); the server files it in `personaId` or
   * `personaCharacterId` by the card's library. Send it instead of those two, not with them. `null` clears the player.
   */
  playerCardId: z.string().min(1).nullable().optional(),
  promptPresetId: z.string().nullable().default(null),
  connectionId: z.string().nullable().default(null),
  /** Started from a New chat launcher: the chat is a draft until its setup wizard finishes. */
  setupPending: z.boolean().optional(),
});

export const createMessageSchema = z.object({
  chatId: z.string(),
  role: messageRoleSchema,
  characterId: z.string().nullable().default(null),
  content: z.string(),
  extra: z.unknown().optional(),
});

export const generateRequestSchema = z.object({
  chatId: z.string(),
  userMessage: z.string().nullable().default(null),
  replyTo: messageReplySchema.optional(),
  submissionId: z.string().min(1).max(100).nullable().optional().default(null),
  /** #10955: the id this run's Stop sends to POST /generate/abort, so a late Stop leaves the next run alone. */
  stopId: z.string().min(1).max(100).optional(),
  regenerateMessageId: z.string().nullable().default(null),
  continueMessageId: z.string().nullable().default(null),
  /** Whether continuation text is separated from the existing message by a blank line. */
  continueAddsNewline: z.boolean().optional().default(true),
  connectionId: z.string().nullable().default(null),
  pendingSpatialTransition: pendingSpatialTransitionSchema.nullable().optional().default(null),

  impersonate: z.boolean().optional().default(false),
  /** When true, this generation drives the active turn-game's bot seats instead of a normal chat reply. */
  turnGameBots: z.boolean().optional().default(false),
  streaming: z.boolean().optional().default(true),
  userStatus: z.enum(["active", "idle", "dnd", "invisible"]).optional().default("active"),
  userActivity: z.string().max(120).optional().default(""),
  autonomous: z.boolean().optional().default(false),
  autonomousIntentKey: z.string().max(100).optional().default(""),
  userTimeZone: z.string().max(100).optional().default(""),
  currentBackground: z.string().nullable().optional(),
  mentionedCharacterNames: z.array(z.string()).optional().default([]),
  forCharacterId: z.string().nullable().optional().default(null),
  /** Select the next Roleplay group responder for this request without changing the saved order. */
  smartResponse: z.boolean().optional().default(false),
  skipPresenceDelay: z.boolean().optional().default(false),
  /**
   * Conversation: answer even when the schedule says Offline, without the wait (#10980). Characters inside a running
   * Scene still can't answer. `reply-now` is Get reply now: the prompt says an offline character checked their phone
   * anyway. `story` is a text from a Roleplay (`/dm`): the prompt leaves out the real-time schedule and the status it
   * sets, and the real clock. Offline set by hand still holds it back.
   */
  presenceBypass: z.enum(["reply-now", "story"]).nullable().optional().default(null),
  narrativeDirectorMode: z.enum(["natural", "random"]).nullable().optional().default(null),
  generationGuide: z.string().nullable().optional().default(null),
  generationGuideSource: z.enum(["narrator", "guide", "game_start"]).nullable().optional().default(null),
  agentInjectionOverrides: z
    .array(
      z.object({
        agentType: z.string().min(1).max(100),
        agentName: z.string().min(1).max(200).optional(),
        text: z.string().max(50_000),
      }),
    )
    .optional()
    .default([]),
  debugMode: z.boolean().optional().default(false),
  trimIncompleteModelOutput: z.boolean().optional().default(false),
  musicPlayerEnabled: z.boolean().optional().default(true),
  musicPlayerSource: musicPlayerSourceSchema.optional().default("spotify"),
  attachments: z
    .array(
      z.object({
        type: z.string(),
        data: z.string(),
        filename: z.string().optional(),
        name: z.string().optional(),
        /** A picture from the chat's gallery (the composer's Generate a picture): lets the message regenerate it. */
        galleryId: z.string().max(100).optional(),
        url: z.string().max(2_000).optional(),
        prompt: z.string().max(200_000).optional(),
        /** How the model reads a generated picture: sent in the chat, or a reference outside the story. */
        pictureUse: z.enum(["sent", "reference"]).optional(),
        /** What the user typed in Generate a picture; the text the model reads in the note. */
        description: z.string().max(7_000).optional(),
        /** The picture version the description was typed for: after a version swap it applies only to that one. */
        descriptionGalleryId: z.string().max(100).optional(),
      }),
    )
    .optional()
    .default([]),

  // Impersonate overrides (applied only when impersonate=true)
  impersonatePresetId: z.string().nullish(),
  impersonateConnectionId: z.string().nullish(),
  impersonateBlockAgents: z.boolean().optional().default(false),
  /** #9427: in Roleplay, send each character's Public Face in place of its card. */
  impersonatePublicFaces: z.boolean().optional().default(false),
  impersonatePromptTemplate: z.string().optional(),
  /**
   * With impersonate: stream the result back as a message-box draft instead of posting it. Nothing is
   * saved, and agents, trackers and world-state updates do not run.
   */
  impersonateDraft: z.boolean().optional().default(false),
});

// Auto-summarization entries — shape-only validation (no length caps).
export const summaryEntrySchema = z.object({
  summary: z.string(),
  keyDetails: z.array(z.string()),
});

export const summariesPatchSchema = z.object({
  daySummaries: z.record(z.string(), summaryEntrySchema).optional(),
  weekSummaries: z.record(z.string(), summaryEntrySchema).optional(),
});

export const markAutonomousUnreadSchema = z.object({
  characterId: z.string().min(1).nullable().optional().default(null),
  count: z.number().int().positive().max(100).optional().default(1),
});

export const reassignMessagePersonaSchema = z
  .object({
    scope: z.enum(["unassigned", "persona", "all"]),
    sourcePersonaId: z.string().trim().min(1).optional(),
    sourcePersonaSource: z.enum(["persona", "character"]).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.scope === "persona" && !data.sourcePersonaId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sourcePersonaId"],
        message: "sourcePersonaId is required when scope is 'persona'",
      });
    }
  });

/** Change speaker (#11891): a character of the chat, or null for the Narrator. */
export const changeMessageSpeakerSchema = z.object({ characterId: z.string().trim().min(1).nullable() });

export type CreateChatInput = z.infer<typeof createChatSchema>;
export type CreateMessageInput = z.infer<typeof createMessageSchema>;
export type GenerateRequestInput = z.infer<typeof generateRequestSchema>;
export type SummariesPatchInput = z.infer<typeof summariesPatchSchema>;
export type MarkAutonomousUnreadInput = z.infer<typeof markAutonomousUnreadSchema>;
export type ReassignMessagePersonaInput = z.infer<typeof reassignMessagePersonaSchema>;
export type ChangeMessageSpeakerInput = z.infer<typeof changeMessageSpeakerSchema>;
