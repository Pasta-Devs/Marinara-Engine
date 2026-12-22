// Gallery videos: a scene video from a gallery picture, a Conversation character's video message, and the Roleplay
// /video clip, each with the prompt the Prompt Model writes for it.
import type { z } from "zod";
import {
  LOCAL_SIDECAR_CONNECTION_ID,
  VIDEO_GENERATION_SETTINGS_KEY,
  bytesToBase64,
  normalizeVideoGenerationUserSettings,
  readImageAppearanceOverride,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import { loadGameVideoPrompt } from "../video/game-video-prompt.js";
import type { VideoReferenceImage } from "../video/video-generation.js";
import { resolveGameVideoRuntime } from "../video/game-video-runtime.js";
import { findGalleryImageFile } from "../image/gallery-image-path.js";
import { resolveIllustratorImageConnectionId } from "../generation/illustrator-background-generation.js";
import { resolveIllustratorCharacterReferences } from "../image/illustrator-references.js";
import {
  compactVideoPromptText,
  excerptIllustrationPromptForVideo,
  resolveGalleryVideoNarrationSummary,
  formatRecentVideoContext,
  resolveGalleryVideoSourceExchange,
} from "../video/prompt-context.js";
import { resolveSceneVideoPrompt, SceneVideoPromptReviewError } from "../video/scene-video-prompt-review.js";
import { formatVideoAppearanceDetails, videoInstructionsUseAppearance } from "../video/appearance-reference.js";
import { writeRoleplayClipDirection } from "../video/roleplay-clip-writer.js";
import {
  generateConversationVideo,
  namesMentionedByPart,
  withoutQuotedSpeech,
  loadIllustratorContextSize,
} from "../generation/conversation-video-runtime.js";
import {
  ChatVideoError,
  generateAndSaveChatVideo,
  generateRoleplayClip,
  resolveChatVideoSetup,
  roleplayVideoFirstFrame,
  readWornFormVideoFrame,
  toVideoReferenceImage,
} from "../video/chat-video-generation.js";
import {
  readPreferredCharacterReferenceImage,
  readPreferredPersonaReferenceImage,
} from "../image/illustrator-references.js";
import {
  attachVideoToMessage,
  buildChatVideoAttachment,
  resolveChatVideoAnchor,
  resolveSceneVideoConnectionId,
  type ChatVideoAnchor,
} from "../video/chat-video-messages.js";
import { parseChatMetadata } from "../chats/chat-records.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { basename } from "../../platform/host-path.js";
import { readFileBytes } from "../../platform/files.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { parseJsonRecord, trimmedStringOrNull } from "../../utils/large-json.js";
import {
  createGalleryChatAssets,
  gallery,
  isValidChatId,
  parseStringArray,
  personaFieldsOrNull,
} from "./gallery-chat-assets.js";
import type {
  GenerateSceneVideoInput,
  generateConversationVideoSchema,
  roleplayVideoSchema,
} from "./gallery-schemas.js";

type ChatGalleryImageRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createGalleryStorage>["getById"]>>>;
type ChatRow = NonNullable<Awaited<ReturnType<ReturnType<typeof createChatsStorage>["getById"]>>>;

export class GallerySceneVideoRequestError extends Error {
  constructor(
    readonly statusCode: 400 | 404 | 502,
    message: string,
  ) {
    super(message);
    this.name = "GallerySceneVideoRequestError";
  }
}

/**
 * The card's appearance text and its Image Appearance Override, kept apart (#7243).
 *
 * #7053 folded the override into the appearance, which left the prompt-builder with
 * the override alone — an unexplained token for a ComfyUI LoRA user — and no visual
 * context, so it discarded the token and invented a look.
 */
function getCharacterAppearance(data: Record<string, unknown>): {
  appearance: string;
  imageAppearance: string;
} {
  const extensions = parseJsonRecord(data.extensions);
  const appearance = (
    typeof extensions.appearance === "string"
      ? extensions.appearance
      : typeof data.appearance === "string"
        ? data.appearance
        : typeof data.description === "string"
          ? data.description
          : ""
  ).trim();
  return { appearance, imageAppearance: readImageAppearanceOverride(extensions, null) ?? "" };
}

function titleCaseSlug(value: string): string {
  return value
    .split(/[-_:\s]+/)
    .map((part) => (part ? `${part[0]!.toUpperCase()}${part.slice(1)}` : ""))
    .filter(Boolean)
    .join(" ");
}

function sceneTitleFromGalleryImage(image: ChatGalleryImageRow): string {
  const promptTitle = excerptIllustrationPromptForVideo(image.prompt, 96);
  if (promptTitle) return promptTitle;
  const filename = basename(image.filePath).replace(/\.[^.]+$/, "");
  return titleCaseSlug(filename) || "Selected illustration";
}

function sourceGalleryImagePathForMetadata(image: ChatGalleryImageRow): string {
  return `gallery/${image.filePath.replace(/\\/g, "/")}`;
}

// Kept apart from roleplay-clip-writer's copy on purpose: these reads off this file's parseChatMetadata binding are
// how the capability guard (capability-gm-verbs regression) knows `scenario` is the Engine's own chat-metadata key.
// A shared helper reading it off a parameter is invisible to that sweep, which would let a package claim the key.
function buildRoleplayVideoSettingLine(chat: ChatRow, meta: Record<string, unknown>, maxPartLength: number): string {
  const parts = [
    trimmedStringOrNull(meta.groupScenarioText),
    trimmedStringOrNull(meta.scenario),
    trimmedStringOrNull(meta.sceneInstructions),
    trimmedStringOrNull(meta.background),
    chat.name,
  ].filter((part): part is string => Boolean(part));
  const setting = Array.from(new Set(parts.map((part) => compactVideoPromptText(part, maxPartLength)).filter(Boolean)));
  return setting.length ? setting.join("; ") : "Current roleplay scene";
}

export function createGalleryVideos(db: DB) {
  const storage = createGalleryStorage(db);
  const chats = createChatsStorage(db);
  const characters = createCharactersStorage(db);
  const personaGallery = createPersonaGalleryStorage(db);
  const { collectChatAssetParticipants, collectChatSceneCharacterNames } = createGalleryChatAssets(db);

  /**
   * Who a Roleplay clip shows, read from its prompt: chat characters and the persona named in full or by a name part
   * no one else in the chat shares. Gives their ids (for galleries) and their appearance lines.
   */
  async function resolveRoleplayClipCast(
    chat: Awaited<ReturnType<typeof chats.getById>> & {},
    promptText: string,
  ): Promise<{ characterIds: string[]; appearanceBlock: string | null }> {
    const chatCharacters = [];
    for (const id of (await collectChatAssetParticipants(chat)).characterIds) {
      const row = await characters.getById(id, chat.id);
      if (!row) continue;
      const data = parseJsonRecord(row.data);
      chatCharacters.push({
        id,
        name: trimmedStringOrNull(data.name) ?? "",
        avatarPath: row.avatarPath ?? null,
        appearance: getCharacterAppearance(data).appearance,
      });
    }
    // A character played as the user is already listed; a persona joins when the prompt names them.
    const identity = await resolveChatUserIdentity(characters, chat);
    const persona =
      identity?.source === "persona"
        ? {
            id: identity.id,
            name: identity.name,
            avatarPath: identity.avatarPath,
            appearance: identity.appearance,
            appearanceOverride: identity.imageAppearanceOverride || null,
          }
        : null;
    const members = [...chatCharacters, ...(persona ? [persona] : [])].map(({ id, name }) => ({ id, name }));
    const mentioned = namesMentionedByPart(withoutQuotedSpeech(promptText), members);
    const cast = await resolveIllustratorCharacterReferences({
      charactersStore: characters,
      chatProjection: { chatId: chat.id, getById: characters.getById },
      chatCharacters,
      persona,
      requestedNames: members.filter(({ id }) => mentioned.has(id)).map(({ name }) => name),
      promptText,
      fallbackToChatCharacters: false,
      includeReferenceImages: false,
    });
    return {
      characterIds: cast.personaId ? [...cast.characterIds, cast.personaId] : cast.characterIds,
      appearanceBlock: cast.appearanceBlock,
    };
  }

  /**
   * The Roleplay video director's prompt for a clip: written by the Prompt Model from the exchange it shows,
   * following the video connection's Video Prompting Instructions, with the named characters' appearance lines
   * when the chat sends appearance with videos.
   */
  async function writeRoleplayClipPrompt(args: {
    chat: Awaited<ReturnType<typeof chats.getById>> & {};
    meta: Record<string, unknown>;
    videoConn: { videoPromptInstructions?: string | null };
    videoRuntime: ReturnType<typeof resolveGameVideoRuntime>;
    durationSeconds: number;
    aspectRatio: "16:9" | "9:16";
    sourceExchange: string;
    referenceImagePrompt: string;
    characterNames: string[];
    /** The clip has no picture of this moment, so the director describes the scene (Roleplay Clip Director). */
    withoutPicture?: boolean;
    debugMode?: boolean;
    signal?: AbortSignal;
  }): Promise<string> {
    // Instructions that speak to appearance get the people's appearance details to build in, as Illustrator clips do;
    // otherwise the named characters' appearance lines go after the prompt.
    const appearanceInPrompt =
      args.meta.illustratorVideoIncludeCharacterAppearance === true &&
      videoInstructionsUseAppearance(args.videoConn.videoPromptInstructions);
    let promptDraft: string;
    try {
      // The shared writer: the video connection's Video Prompting Instructions decide the prompt's format.
      promptDraft = await writeRoleplayClipDirection(db, {
        chat: args.chat,
        meta: args.meta,
        setup: {
          videoConn: args.videoConn,
          runtime: args.videoRuntime,
          durationSeconds: args.durationSeconds,
          aspectRatio: args.aspectRatio,
        },
        sourceExchange: args.sourceExchange,
        referenceImagePrompt: args.referenceImagePrompt,
        characterNames: args.characterNames,
        appearanceDetails: appearanceInPrompt
          ? formatVideoAppearanceDetails(
              (await resolveRoleplayClipCast(args.chat, args.sourceExchange)).appearanceBlock,
            )
          : undefined,
        withoutPicture: args.withoutPicture === true,
        debugMode: args.debugMode,
        signal: args.signal,
      });
    } catch (err) {
      if (err instanceof ChatVideoError) throw new GallerySceneVideoRequestError(err.statusCode, err.message);
      throw err;
    }
    if (args.meta.illustratorVideoIncludeCharacterAppearance === true && !appearanceInPrompt) {
      // The characters the direction names get their appearance lines, as Illustrator images do.
      const { appearanceBlock } = await resolveRoleplayClipCast(args.chat, promptDraft);
      if (appearanceBlock) promptDraft = `${promptDraft}\n\n${appearanceBlock}`;
    }
    return promptDraft;
  }

  async function prepareGallerySceneVideoRequest(input: GenerateSceneVideoInput, signal?: AbortSignal) {
    if (!isValidChatId(input.chatId)) {
      throw new GallerySceneVideoRequestError(400, "Invalid chatId");
    }

    const connections = createConnectionsStorage(db);
    const promptOverridesStorage = createPromptOverridesStorage(db);
    const chat = await chats.getById(input.chatId);
    if (!chat) throw new GallerySceneVideoRequestError(404, "Chat not found");

    const meta = parseChatMetadata(chat.metadata);
    const videoConnectionId = await resolveSceneVideoConnectionId(meta, connections);
    if (!videoConnectionId) {
      throw new GallerySceneVideoRequestError(400, "No video generation connection is configured for this chat.");
    }

    const videoConn = await connections.getWithKey(videoConnectionId);
    if (!videoConn) throw new GallerySceneVideoRequestError(404, "Video generation connection not found");
    if (videoConn.provider !== "video_generation") {
      throw new GallerySceneVideoRequestError(400, "The selected connection is not a video generation connection.");
    }

    const requestedGalleryImageId = input.galleryImageId?.trim();
    const galleryImages = requestedGalleryImageId ? [] : await storage.listByChatId(input.chatId);
    const galleryImage = requestedGalleryImageId
      ? await storage.getById(requestedGalleryImageId, input.chatId)
      : (galleryImages[0] ?? null);
    if (!galleryImage || galleryImage.chatId !== input.chatId) {
      throw new GallerySceneVideoRequestError(
        404,
        requestedGalleryImageId
          ? "Gallery illustration not found"
          : "Add or generate a gallery image before generating a scene video.",
      );
    }

    const videoRuntime = resolveGameVideoRuntime(videoConn);
    const videoSettings = normalizeVideoGenerationUserSettings(
      await createAppSettingsStorage(db).get(VIDEO_GENERATION_SETTINGS_KEY),
    );
    const fallbackDurationSeconds = videoRuntime.hasStoredDefaults
      ? videoRuntime.activeDefaults.durationSeconds
      : videoSettings.sceneVideoDurationSeconds;
    const durationSeconds = Math.min(
      videoRuntime.maxDurationSeconds,
      Math.max(videoRuntime.minDurationSeconds, Math.trunc(input.durationSeconds ?? fallbackDurationSeconds)),
    );
    const aspectRatio = input.aspectRatio ?? videoRuntime.activeDefaults.aspectRatio;
    const messages = await chats.listMessages(input.chatId);
    const swipes = await chats.listSwipesByMessageIds(messages.map((message) => message.id));
    const characterNames = await collectChatSceneCharacterNames(chat);
    let promptDraft = input.promptOverride?.trim() ?? "";
    if (!promptDraft && chat.mode === "roleplay") {
      // The same recent messages Illustrator reads (its context size), ending where the picture was made.
      const { sourceMessageId } = resolveGalleryVideoSourceExchange(messages, swipes, galleryImage.id);
      const recentContext = formatRecentVideoContext(messages, {
        count: await loadIllustratorContextSize(db),
        endMessageId: sourceMessageId,
      });
      promptDraft = await writeRoleplayClipPrompt({
        chat,
        meta,
        videoConn,
        videoRuntime,
        durationSeconds,
        aspectRatio,
        sourceExchange:
          recentContext || "Animate the illustrated Roleplay scene without advancing into a new story beat.",
        referenceImagePrompt: galleryImage.prompt ?? "",
        characterNames,
        debugMode: input.debugMode,
        signal,
      });
    } else if (!promptDraft) {
      promptDraft = await loadGameVideoPrompt({
        promptOverridesStorage,
        meta,
        debugMode: input.debugMode,
        ctx: {
          sceneTitle: compactVideoPromptText(sceneTitleFromGalleryImage(galleryImage), videoRuntime.promptLimits.title),
          narrationSummary: resolveGalleryVideoNarrationSummary(
            messages,
            swipes,
            galleryImage.id,
            videoRuntime.promptLimits.narrationSummary,
          ),
          illustrationPrompt:
            excerptIllustrationPromptForVideo(galleryImage.prompt, videoRuntime.promptLimits.illustrationPrompt) ||
            "Use the supplied first-frame gallery image as the visual source.",
          charactersLine: characterNames.length
            ? characterNames.join(", ")
            : "preserve any visible characters from the supplied image",
          settingLine: buildRoleplayVideoSettingLine(chat, meta, videoRuntime.promptLimits.artStyle),
          artStyleLine: "match the supplied gallery image",
          durationSeconds,
          aspectRatio,
          sourceIllustrationLine: `Use the selected gallery image (${galleryImage.id}) as the first frame/reference image.`,
        },
      });
    }
    const prompt = resolveSceneVideoPrompt({
      generatedPrompt: promptDraft,
      promptOverride: input.promptOverride,
      maxPromptLength: videoRuntime.promptLimits.finalPrompt,
    });
    return {
      chatMode: chat.mode,
      videoConnectionId,
      galleryImage,
      videoRuntime,
      durationSeconds,
      aspectRatio,
      prompt,
    };
  }

  async function generateSceneVideo(input: GenerateSceneVideoInput, sceneVideoAbortSignal: AbortSignal) {
    const prepared = await prepareGallerySceneVideoRequest(input, sceneVideoAbortSignal);

    const requestDebug = input.debugMode === true;
    const debugOverrideEnabled = requestDebug || isDebugAgentsEnabled();
    const debugLogsEnabled = debugOverrideEnabled || logger.isLevelEnabled("debug");
    const debugLog = (message: string, ...args: unknown[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    const { chatMode, videoConnectionId, galleryImage, videoRuntime, durationSeconds, aspectRatio, prompt } = prepared;
    const { source, model } = videoRuntime;

    const galleryImageFile = findGalleryImageFile(galleryImage);
    if (!galleryImageFile) {
      throw new GallerySceneVideoRequestError(400, "The selected gallery image file could not be found.");
    }

    let referenceImage: VideoReferenceImage;
    try {
      referenceImage = await toVideoReferenceImage(
        bytesToBase64(await readFileBytes(gallery.pathOf(galleryImageFile))),
        sourceGalleryImagePathForMetadata(galleryImage),
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : "The selected gallery image cannot be used.";
      throw new GallerySceneVideoRequestError(400, message);
    }

    logger.info(
      "[gallery/generate-scene-video] request: chatId=%s connection=%s source=%s model=%s duration=%d aspect=%s image=%s",
      input.chatId,
      videoConnectionId,
      source,
      model,
      durationSeconds,
      aspectRatio,
      galleryImage.id,
    );
    if (debugLogsEnabled) {
      debugLog("[debug/gallery/scene-video] prompt:\n%s", prompt);
    }

    try {
      const video = await generateAndSaveChatVideo(
        db,
        { videoConnectionId, runtime: videoRuntime, durationSeconds, aspectRatio },
        {
          chatId: input.chatId,
          prompt,
          referenceImage,
          sourceTag: `gallery:${galleryImage.id}`,
          sourcePath: sourceGalleryImagePathForMetadata(galleryImage),
          queue: input.queueMediaGenerationRequests,
          signal: sceneVideoAbortSignal,
        },
      );
      // Shown inline under the newest reply, chosen now rather than before generating: the user may have sent
      // or swiped a message meanwhile. Game Mode keeps its clips in the gallery only. The video is saved by now,
      // so a failure to find or update the reply still reports success, with no messageId.
      let messageId: string | null = null;
      try {
        const anchor = chatMode === "game" ? null : resolveChatVideoAnchor(await chats.listMessages(input.chatId));
        if (anchor) {
          // Reported only when the clip really landed on the reply (it may have been deleted meanwhile).
          if (await attachVideoToMessage(chats, anchor, buildChatVideoAttachment(video))) messageId = anchor.messageId;
        }
      } catch (attachErr) {
        logger.warn(attachErr, "[gallery/generate-scene-video] Failed to attach video %s to a message", video.id);
      }
      return { video, messageId };
    } catch (err) {
      logger.warn(err, "[gallery/generate-scene-video] Scene video generation failed for chat %s", input.chatId);
      const message = err instanceof Error ? err.message : "Scene video generation failed";
      throw new GallerySceneVideoRequestError(502, message);
    }
  }

  async function sendConversationVideo(
    chatId: string,
    input: z.infer<typeof generateConversationVideoSchema>,
    startSignal: () => AbortSignal,
  ) {
    const chat = await chats.getById(chatId);
    if (!chat) throw new GallerySceneVideoRequestError(404, "Chat not found");
    if (chat.mode !== "conversation") {
      throw new GallerySceneVideoRequestError(400, "Video messages are only available in Conversation mode.");
    }
    const chatCharacterIds = parseStringArray(chat.characterIds);
    if (!chatCharacterIds.includes(input.characterId)) {
      throw new GallerySceneVideoRequestError(400, "Selected character is not in this conversation.");
    }
    const charInfo = [];
    for (const id of chatCharacterIds) {
      const row = await characters.getById(id, chatId);
      if (!row) continue;
      const data = parseJsonRecord(row.data);
      const { appearance, imageAppearance } = getCharacterAppearance(data);
      charInfo.push({
        id,
        name: trimmedStringOrNull(data.name) ?? "character",
        avatarPath: row.avatarPath ?? null,
        appearance,
        imageAppearanceOverride: imageAppearance || null,
      });
    }
    // The built-in local model has no stored connection; its id still reaches the Prompt Model, as /selfie does.
    const promptConnectionId = chat.connectionId ?? null;
    const storedPromptConnectionId =
      promptConnectionId && promptConnectionId !== LOCAL_SIDECAR_CONNECTION_ID ? promptConnectionId : null;

    try {
      const result = await generateConversationVideo({
        db,
        chatId,
        chatMeta: parseChatMetadata(chat.metadata),
        characterId: input.characterId,
        charInfo,
        // Who the user is (a persona, or a character played as the user), with their Appearance, for a clip that
        // names them. A played character already in the chat is matched as a chat character instead.
        persona: await (async () => {
          const identity = await resolveChatUserIdentity(characters, chat);
          return identity && !chatCharacterIds.includes(identity.id)
            ? {
                id: identity.id,
                name: identity.name,
                avatarPath: identity.avatarPath,
                appearance: identity.appearance,
                appearanceOverride: identity.imageAppearanceOverride || null,
              }
            : null;
        })(),
        promptConnection: storedPromptConnectionId
          ? await createConnectionsStorage(db).getWithKey(storedPromptConnectionId)
          : null,
        promptConnectionId,
        context: input.context,
        promptOverride: input.promptOverride,
        selfiePromptOverride: input.selfiePromptOverride,
        selfieNegativePromptOverride: input.selfieNegativePromptOverride,
        galleryImageId: input.galleryImageId,
        previewOnly: input.previewOnly,
        queue: input.queueMediaGenerationRequests,
        debugMode: input.debugMode,
        signal: startSignal(),
      });
      if (!("video" in result)) return result;

      // A new clip arrives as its own message from the character; an animated picture joins the newest reply.
      // If the clip can't be attached, it stays in the gallery: the reply says so with a null messageId, and a
      // message created for it is removed rather than left empty.
      let messageId: string | null = null;
      let createdMessageId: string | null = null;
      try {
        let anchor: ChatVideoAnchor | null = null;
        if (input.galleryImageId) {
          anchor = resolveChatVideoAnchor(await chats.listMessages(chatId));
        } else {
          const message = await chats.createMessage({
            chatId,
            role: "assistant",
            characterId: input.characterId,
            content: "",
          });
          createdMessageId = message?.id ?? null;
          anchor = message ? { messageId: message.id, swipeIndex: 0 } : null;
        }
        if (anchor) {
          // Only a video message the character sent names it; an animated picture under someone's reply doesn't, so
          // later prompts never credit the character with a clip it didn't send.
          const attached = await attachVideoToMessage(
            chats,
            anchor,
            buildChatVideoAttachment(result.video, input.galleryImageId ? undefined : result.characterName),
          );
          // The message vanished before the clip landed: handled like a failed attach (an empty new message goes).
          if (!attached) throw new Error(`Message ${anchor.messageId} no longer has the swipe for this video`);
          messageId = anchor.messageId;
        }
      } catch (attachErr) {
        logger.warn(attachErr, "[gallery/video] Saved video %s but could not attach it", result.video.id);
        if (createdMessageId) {
          await chats.removeMessage(createdMessageId).catch((removeErr) => {
            logger.warn(removeErr, "[gallery/video] Could not remove empty message %s", createdMessageId);
          });
        }
      }
      return { video: result.video, messageId, firstFrame: result.firstFrame };
    } catch (err) {
      if (err instanceof ChatVideoError || err instanceof SceneVideoPromptReviewError) {
        throw new GallerySceneVideoRequestError(err.statusCode, err.message);
      }
      logger.warn(err, "[gallery/video] Conversation video failed for chat %s", chatId);
      throw new GallerySceneVideoRequestError(502, err instanceof Error ? err.message : "Video generation failed");
    }
  }

  // Roleplay /video: a clip of the latest reply (or of what the user describes) under that reply, following the
  // chat's First frame. A new Illustrator picture is drawn by /illustrate first, so this answers needsPicture.
  async function makeRoleplayVideo(chatId: string, input: z.infer<typeof roleplayVideoSchema>, signal: AbortSignal) {
    const chat = await chats.getById(chatId);
    if (!chat) throw new GallerySceneVideoRequestError(404, "Chat not found");
    if (chat.mode !== "roleplay") throw new GallerySceneVideoRequestError(400, "This command is for Roleplay chats.");
    const meta = parseChatMetadata(chat.metadata);
    try {
      const setup = await resolveChatVideoSetup(db, meta);
      const connections = createConnectionsStorage(db);
      const illustrator = await createAgentsStorage(db).getByType("illustrator");
      const agentImageConnectionId = parseJsonRecord(illustrator?.settings).imageConnectionId;
      const hasImageConnection = Boolean(
        resolveIllustratorImageConnectionId("roleplay", meta, agentImageConnectionId) ||
        (await connections.getDefaultForImageGeneration()),
      );
      const firstFrame = roleplayVideoFirstFrame(meta, hasImageConnection);
      if (firstFrame === "picture") return { needsPicture: true };

      const messages = await chats.listMessages(chatId);
      if (!messages.some((message) => message.role === "assistant")) {
        throw new GallerySceneVideoRequestError(400, "Send a message before making a video.");
      }
      // The same recent messages Illustrator reads (its context size), the latest reply last, as /illustrate does.
      const exchange = formatRecentVideoContext(messages, { count: await loadIllustratorContextSize(db) });
      const maxPromptLength = setup.runtime.promptLimits.finalPrompt;
      const prompt = input.promptOverride
        ? resolveSceneVideoPrompt({ generatedPrompt: "", promptOverride: input.promptOverride, maxPromptLength })
        : await writeRoleplayClipPrompt({
            chat,
            meta,
            videoConn: setup.videoConn,
            videoRuntime: setup.runtime,
            durationSeconds: setup.durationSeconds,
            aspectRatio: setup.aspectRatio,
            sourceExchange: [input.description ? `Requested clip: ${input.description}` : "", exchange]
              .filter(Boolean)
              .join("\n\n"),
            referenceImagePrompt: "",
            // /video never animates a picture here (that path asks for one first), so the director describes the scene.
            withoutPicture: true,
            characterNames: await collectChatSceneCharacterNames(chat),
            debugMode: input.debugMode,
            signal,
          });
      if (input.previewOnly) {
        return {
          prompt,
          durationSeconds: setup.durationSeconds,
          aspectRatio: setup.aspectRatio,
          resolution: setup.runtime.resolution ?? null,
          maxPromptLength,
        };
      }
      // The Avatar first frame starts from whoever the description names first (the persona too), else from the
      // chat's first character with a usable avatar or sprite.
      let avatar: { base64: string; name: string } | null = null;
      const { characterIds, personaIds } = await collectChatAssetParticipants(chat);
      const shown = (await resolveRoleplayClipCast(chat, prompt)).characterIds;
      if (firstFrame !== "none") {
        const candidates: Array<{ name: string; read: () => Promise<{ base64: string } | null> }> = [];
        for (const id of characterIds) {
          const row = await characters.getById(id, chat.id);
          if (!row) continue;
          candidates.push({
            name: trimmedStringOrNull(parseJsonRecord(row.data).name) ?? "",
            // A worn Form's picture starts the clip instead of the avatar (#10239).
            read: async () =>
              (await readWornFormVideoFrame(row.data)) ??
              (await readPreferredCharacterReferenceImage({
                characterId: id,
                avatarPath: row.avatarPath ?? null,
                characterGallery: createCharacterGalleryStorage(db),
              })),
          });
        }
        const personaRow =
          chat.personaId && personaIds.includes(chat.personaId)
            ? await characters.getPersona(chat.personaId, chat.id)
            : null;
        const persona = personaFieldsOrNull(personaRow);
        const people = [
          ...candidates,
          ...(persona
            ? [
                {
                  name: persona.name,
                  read: async () =>
                    (await readWornFormVideoFrame(personaRow?.data)) ??
                    (await readPreferredPersonaReferenceImage({
                      personaId: persona.id,
                      avatarPath: persona.avatarPath ?? null,
                      personaGallery,
                    })),
                },
              ]
            : []),
        ];
        const description = input.description ?? "";
        // Whole words only, so "Bram" doesn't match "Bramble" and "Al" doesn't match "also".
        const wordAt = (word: string) =>
          description
            .toLowerCase()
            .search(
              new RegExp(
                `(?<![\\p{L}\\p{N}])${word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?![\\p{L}\\p{N}])`,
                "u",
              ),
            );
        // A unique, capitalised part of a name counts too ("Lena" for "Dr. Lena Kowalski"), as in Conversation clips.
        const namedByPart = namesMentionedByPart(
          withoutQuotedSpeech(description),
          people.map((person) => ({ id: person.name, name: person.name })),
        );
        const named = (name: string) => {
          if (!name) return -1;
          const whole = wordAt(name);
          if (whole >= 0 || !namedByPart.has(name)) return whole;
          const parts = name
            .split(/[^\p{L}\p{N}]+/u)
            .filter((part) => part.length >= 2)
            .map(wordAt)
            .filter((index) => index >= 0);
          return parts.length ? Math.min(...parts) : -1;
        };
        const namedCandidates = people
          .filter((candidate) => named(candidate.name) >= 0)
          .sort((left, right) => named(left.name) - named(right.name));
        for (const candidate of [...namedCandidates, ...candidates]) {
          const image = await candidate.read();
          if (image) {
            avatar = { base64: image.base64, name: candidate.name };
            break;
          }
        }
      }
      const video = await generateRoleplayClip(db, {
        chatId,
        chatMeta: meta,
        prompt,
        firstFrame,
        avatar,
        // Filed under the people the clip shows; a clip that names no one belongs to the whole chat.
        characterIds: shown.length ? shown : [...characterIds, ...personaIds],
        queue: true,
        signal,
        debugMode: input.debugMode,
      });
      // Picked after generating, so a reply that arrived meanwhile gets the clip. The clip is saved by now, so a
      // failure to find or update the reply still reports it as made, with no messageId.
      let messageId: string | null = null;
      try {
        const anchor = resolveChatVideoAnchor(await chats.listMessages(chatId));
        // Reported only when the clip really landed on the reply (it may have been deleted meanwhile).
        if (anchor && (await attachVideoToMessage(chats, anchor, buildChatVideoAttachment(video)))) {
          messageId = anchor.messageId;
        }
      } catch (attachErr) {
        logger.warn(attachErr, "[gallery/roleplay-video] Saved video %s but could not attach it", video.id);
      }
      return { video, messageId };
    } catch (err) {
      if (
        err instanceof ChatVideoError ||
        err instanceof GallerySceneVideoRequestError ||
        err instanceof SceneVideoPromptReviewError
      ) {
        throw new GallerySceneVideoRequestError(err.statusCode, err.message);
      }
      logger.warn(err, "[gallery/roleplay-video] Roleplay video failed for chat %s", chatId);
      throw new GallerySceneVideoRequestError(502, err instanceof Error ? err.message : "Video generation failed");
    }
  }

  return { prepareGallerySceneVideoRequest, generateSceneVideo, sendConversationVideo, makeRoleplayVideo };
}
