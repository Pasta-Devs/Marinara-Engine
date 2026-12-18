// A Conversation selfie asked for from the Gallery: drawn by the same engine as a selfie a character sends in a reply,
// then posted as a message from whoever is in it.
import type { z } from "zod";
import { LOCAL_SIDECAR_CONNECTION_ID } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { personaSnapshotFromIdentity, resolveChatUserIdentity } from "../chat-user-identity.js";
import { withAvatarFileLifecycleLock } from "../image/avatar-file-lifecycle.js";
import {
  handleConversationSelfieCommand,
  SELFIE_COMPANIONS_MAX,
  type SelfiePersonaSubject,
} from "../generation/conversation-selfie-command-runtime.js";
import { loadCharacterPromptInfo } from "../generation/character-prompt-context.js";
import {
  NO_SELFIE_CONNECTION_ERROR,
  resolveConversationSelfieConnectionId,
} from "../generation/conversation-selfie-connection.js";
import { formatRecentVideoContext } from "../video/prompt-context.js";
import { loadIllustratorContextSize } from "../generation/conversation-video-runtime.js";
import { parseChatMetadata } from "../chats/chat-records.js";
import { logger } from "../../lib/logger.js";
import { isRecord } from "../../utils/large-json.js";
import { buildGalleryImageUrl, parseStringArray } from "./gallery-chat-assets.js";
import { GalleryImageRequestError } from "./gallery-image-connection.js";
import type { generateConversationSelfieSchema } from "./gallery-schemas.js";

export function createGallerySelfies(db: DB) {
  const storage = createGalleryStorage(db);
  const chats = createChatsStorage(db);
  const characters = createCharactersStorage(db);

  return async function takeGallerySelfie(
    chatId: string,
    input: z.infer<typeof generateConversationSelfieSchema>,
    startSignal: () => AbortSignal,
  ) {
    const chat = await chats.getById(chatId);
    if (!chat) throw new GalleryImageRequestError(404, "Chat not found");
    if (chat.mode !== "conversation") {
      throw new GalleryImageRequestError(400, "Selfies from Gallery are only available in Conversation mode.");
    }

    const chatCharacterIds = parseStringArray(chat.characterIds);
    const identity = await resolveChatUserIdentity(characters, chat);
    if (input.persona && !identity) {
      throw new GalleryImageRequestError(400, "This conversation has no persona to take a selfie of.");
    }
    if (!input.persona && !chatCharacterIds.includes(input.characterId ?? "")) {
      throw new GalleryImageRequestError(400, "Selected character is not in this conversation.");
    }
    const withCharacterIds = Array.from(new Set(input.withCharacterIds ?? [])).filter((id) => id !== input.characterId);
    if (withCharacterIds.some((id) => !chatCharacterIds.includes(id))) {
      throw new GalleryImageRequestError(400, "A person in the selfie is not in this conversation.");
    }
    if (input.withPersona && (input.persona || !identity)) {
      throw new GalleryImageRequestError(400, "This selfie has no persona to put in it.");
    }
    // The user, when a character played as them, is a character of the picture; only a persona takes the persona's path.
    const withUserCharacterId = input.withPersona && identity?.source === "character" ? identity.id : null;
    if (
      withUserCharacterId &&
      withUserCharacterId !== input.characterId &&
      !withCharacterIds.includes(withUserCharacterId)
    ) {
      withCharacterIds.push(withUserCharacterId);
    }
    if (withCharacterIds.length + (input.withPersona && !withUserCharacterId ? 1 : 0) > SELFIE_COMPANIONS_MAX) {
      throw new GalleryImageRequestError(
        400,
        `A selfie takes at most ${SELFIE_COMPANIONS_MAX} people besides the sender.`,
      );
    }

    const meta = parseChatMetadata(chat.metadata);
    const connections = createConnectionsStorage(db);
    const imageConnectionId = await resolveConversationSelfieConnectionId(meta, connections);
    if (!imageConnectionId) throw new GalleryImageRequestError(400, NO_SELFIE_CONNECTION_ERROR);
    const imageConn = await connections.getWithKey(imageConnectionId);
    if (!imageConn) throw new GalleryImageRequestError(404, "Image generation connection not found.");
    if (imageConn.provider !== "image_generation") {
      throw new GalleryImageRequestError(400, "Selected selfie connection is not an image generation connection.");
    }

    // A character played as the user is drawn as the character it is; only a persona takes the persona's path.
    const userSubject = input.persona ? identity : null;
    const subjectCharacterId = userSubject
      ? userSubject.source === "character"
        ? userSubject.id
        : null
      : input.characterId!;
    // The same engine as a selfie a character sends in a reply, so both draw alike (picture check, group shots).
    const charInfo = await loadCharacterPromptInfo({
      chars: characters,
      // The user's own group selfie has the user in it too.
      characterIds: [
        ...chatCharacterIds,
        ...[subjectCharacterId, ...withCharacterIds].filter(
          (id, index, ids): id is string => !!id && !chatCharacterIds.includes(id) && ids.indexOf(id) === index,
        ),
      ],
      chatMode: "conversation",
      chatId,
    });
    const subjectCharacter = subjectCharacterId
      ? charInfo.find((character) => character.id === subjectCharacterId)
      : null;
    if (subjectCharacterId && !subjectCharacter) throw new GalleryImageRequestError(404, "Character not found");
    const personaReference = (user: NonNullable<typeof identity>): SelfiePersonaSubject["reference"] | null =>
      user.source === "persona"
        ? {
            id: user.id,
            name: user.name,
            avatarPath: user.avatarPath,
            appearance: user.appearance,
            appearanceOverride: user.imageAppearanceOverride || null,
            characterSheetImageId: user.characterSheetImageId,
            useCharacterSheetAsReference: user.useCharacterSheetAsReference,
            nameAliases: user.nameAliases ?? [],
            wardrobeImages: user.wardrobeReferenceImages,
          }
        : null;
    const personaSubject: SelfiePersonaSubject | null =
      userSubject?.source === "persona"
        ? {
            reference: personaReference(userSubject)!,
            personality: userSubject.personality,
            imageNegativeTags: userSubject.imageNegativeTags,
          }
        : null;
    const withPersonaReference = input.withPersona && identity ? personaReference(identity) : null;
    const subjectName = subjectCharacter?.name ?? userSubject?.name ?? "";

    // A selfie asked for by hand shows the latest moment of the conversation, as much of it as Illustrator reads.
    const names = new Map(charInfo.map((character) => [character.id, character.name]));
    const recentConversation = formatRecentVideoContext(await chats.listMessages(chatId), {
      count: await loadIllustratorContextSize(db),
      // A message hidden from a character stays out of that character's selfie; the user's own sees what they saw.
      characterId: userSubject ? null : subjectCharacterId,
      speaker: (message) =>
        message.role === "user"
          ? (identity?.name ?? "User")
          : (names.get(typeof message.characterId === "string" ? message.characterId : "") ?? "Assistant"),
    });

    // The built-in local model has no stored connection; its id still reaches the Prompt Model.
    const promptConnectionId = chat.connectionId ?? "";
    const storedPromptConnectionId =
      promptConnectionId && promptConnectionId !== LOCAL_SIDECAR_CONNECTION_ID ? promptConnectionId : null;

    // Filled by the engine's events (and preview callback) while it runs.
    const outcome: {
      preview?: { prompt: string; negativePrompt: string; width: number; height: number; caption?: string | null };
      error?: string;
    } = {};
    const attachments: Record<string, unknown>[] = [];
    await handleConversationSelfieCommand({
      command: { type: "selfie", context: input.context?.trim() || undefined },
      characterId: subjectCharacterId,
      chatId,
      messageId: null,
      chatMeta: meta,
      charInfo,
      persona: null,
      personaSubject,
      withCharacterIds,
      withPersona: withPersonaReference,
      promptConnection: storedPromptConnectionId ? await connections.getWithKey(storedPromptConnectionId) : null,
      promptConnectionId,
      recentConversation,
      debugMode: input.debugMode,
      serviceTier: null,
      db,
      chars: characters,
      chats,
      connections,
      signal: startSignal(),
      queue: input.queueImageGenerationRequests,
      previewOnly: input.previewOnly,
      onPreview: (selfiePreview) => {
        outcome.preview = selfiePreview;
      },
      promptOverride: input.promptOverride,
      negativePromptOverride: input.negativePromptOverride,
      captionOverride: input.captionOverride,
      sendEvent: (event) => {
        const data = isRecord(event.data) ? event.data : {};
        if (event.type === "selfie" && isRecord(data.attachment)) attachments.push(data.attachment);
        if (event.type === "selfie_error") {
          outcome.error = typeof data.error === "string" ? data.error : "Selfie failed";
        }
      },
    });

    if (input.previewOnly) {
      const reviewed = outcome.preview;
      if (!reviewed) {
        throw new GalleryImageRequestError(502, outcome.error ?? "The selfie prompt could not be written.");
      }
      return {
        items: [
          {
            id: "conversation-selfie",
            kind: "selfie",
            title: `${subjectName} selfie`,
            prompt: reviewed.prompt,
            ...(reviewed.negativePrompt ? { negativePrompt: reviewed.negativePrompt } : {}),
            width: reviewed.width,
            height: reviewed.height,
            ...(reviewed.caption ? { caption: reviewed.caption } : {}),
          },
        ],
      };
    }

    const firstGalleryId = attachments
      .map((attachment) => attachment.galleryId)
      .find((id): id is string => typeof id === "string" && id.length > 0);
    const image = firstGalleryId ? await storage.getById(firstGalleryId, chatId) : null;
    if (!image) throw new GalleryImageRequestError(502, outcome.error ?? "Image provider did not return a selfie");

    // The selfie arrives as a message from whoever is in it, as a video message does: the user's own as their
    // message, which asks for no reply. If it can't be posted, the picture stays in the Gallery and the reply says so
    // with a null messageId.
    let messageId: string | null = null;
    try {
      const message = userSubject
        ? await withAvatarFileLifecycleLock(async () => {
            // Read the user's card again: its avatar may have changed while the picture was drawn, and the snapshot
            // must point at a file that is kept.
            const sender = await resolveChatUserIdentity(characters, chat);
            // The persona went away while the picture was drawn: without a sender the message would show someone
            // else, so the picture stays in the Gallery only.
            if (!sender) return null;
            return chats.createMessage({
              chatId,
              role: "user",
              characterId: null,
              content: "",
              extra: { attachments, personaSnapshot: personaSnapshotFromIdentity(sender) },
            });
          })
        : await chats.createMessage({
            chatId,
            role: "assistant",
            characterId: subjectCharacterId,
            content: "",
            extra: { attachments },
          });
      messageId = message?.id ?? null;
    } catch (postErr) {
      logger.warn(postErr, "[gallery/selfie] Saved a selfie but could not post it in chat %s", chatId);
    }
    return { ...image, url: buildGalleryImageUrl(image, chatId), messageId };
  };
}
