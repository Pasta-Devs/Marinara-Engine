// Gallery pictures a chat makes on request: Maps artwork and the composer's Generate a picture (compiled, previewed and
// drawn), and Regenerate, which sends an existing image's request again, possibly edited.
import type { z } from "zod";
import {
  buildChatImageGenerationRecord,
  findImageStyleProfile,
  imageEditValidationError,
  isNativeNovelAiHost,
  mergeNegativePrompt,
  normalizeImagePromptInstructions,
  parseChatImageGenerationRecord,
  resolveGameSetupArtStylePrompt,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import { resolveChatUserIdentity } from "../chat-user-identity.js";
import {
  NovelAiEditInputError,
  generateAndSaveGalleryImage,
  imageConnectionTakesReferencePicture,
  readNovelAiPngSeed,
  removeSavedImageFromDisk,
} from "../image/image-generation.js";
import { runImageGenerationRequest } from "../image/image-generation-queue.js";
import { readGalleryImage } from "../image/gallery-image-path.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import { loadImageGenerationUserSettings } from "../image/image-generation-settings.js";
import { resolveImagePromptReviewSize, resolveReviewedImagePromptSubmission } from "../image/image-prompt-review.js";
import { buildBackgroundProviderPrompt, buildSceneIllustrationProviderPrompt } from "../game/game-asset-generation.js";
import { persistChatImageVersionToEntityGalleries } from "../image/entity-image-variants.js";
import { selectChatImageVersion, withChatImageVariantLock } from "../image/chat-image-variants.js";
import {
  resolveImageConnectionFallback,
  resolveReferenceImageConnection,
} from "../generation/media-connection-fallback.js";
import { loadCharacterPromptInfo } from "../generation/character-prompt-context.js";
import {
  imageConnectionTakesEntryPictures,
  imageConnectionTakesReferences,
  imageModelPictureSupport,
  illustratorReferencePictures,
  namesOfPictured,
  picturedPeople,
} from "../image/writer-reference-pictures.js";
import { ComposerPictureWriterError, writeComposerPicturePrompt } from "../image/composer-picture-writer.js";
import {
  readRecordedReferencePictures,
  type ReferencePictureInclusion,
  recordedWardrobePathsFor,
  resolveIllustratorCharacterReferences,
  suppressesReferencePromptLine,
} from "../image/illustrator-references.js";
import { readSpatialLocationReferenceImageById } from "../image/spatial-location-reference.js";
import {
  assembleReferencePictures,
  recordedReferenceIds,
  referenceRoleOf,
  referencePictureRoom,
} from "../image/reference-budget.js";
import { resolveImageStyleGuidanceText } from "../image/image-prompt-compiler.js";
import { parseChatMetadata } from "../chats/chat-records.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { debugJson, logger, logDebugOverride } from "../../lib/logger.js";
import { parseJsonRecord, trimmedStringOrNull } from "../../utils/large-json.js";
import { buildGalleryImageUrl, parseStringArray } from "./gallery-chat-assets.js";
import {
  GalleryImageRequestError,
  galleryCaptionLimitError,
  resolveGalleryCaptionLimit,
  resolveGalleryImageConnection,
  resolveGalleryImageTarget,
  resolveRegenerationImageConnection,
} from "./gallery-image-connection.js";
import type {
  galleryCharacterPromptSchema,
  generateGalleryImageSchema,
  mapsArtworkContextSchema,
  previewGalleryImagesSchema,
  regenerateGalleryImageSchema,
} from "./gallery-schemas.js";

/** Picture shapes the composer offers, each read from one of the Image settings sizes. */
const GALLERY_PICTURE_SHAPE_SIZE_KEY = { wide: "background", square: "portrait", tall: "illustration" } as const;
type GalleryPictureShape = keyof typeof GALLERY_PICTURE_SHAPE_SIZE_KEY;

/**
 * The size for a shape, from its Image settings size but always that shape: those sizes can be set to anything (a
 * NovelAI user's portrait is often 832×1216). Wide and tall turn the size round when it points the other way, and make
 * a 3:2 size from a square one; square is the largest square. Both stay in steps of 64 within the setting's pixel
 * count, so they never cost more than the setting.
 */
function galleryPictureShapeSize(shape: GalleryPictureShape, size: { width: number; height: number }) {
  const { width, height } = size;
  const step = (value: number) => Math.max(64, Math.floor(value / 64) * 64);
  const area = width * height;
  if (shape === "square") {
    const side = step(Math.sqrt(area));
    return { width: side, height: side };
  }
  const long = width === height ? step(Math.sqrt(area * 1.5)) : Math.max(width, height);
  const short = width === height ? step(Math.sqrt(area / 1.5)) : Math.min(width, height);
  return shape === "wide" ? { width: long, height: short } : { width: short, height: long };
}

export function createGalleryImageRequests(db: DB) {
  const storage = createGalleryStorage(db);
  const chats = createChatsStorage(db);
  const characters = createCharactersStorage(db);
  const characterGallery = createCharacterGalleryStorage(db);
  const personaGallery = createPersonaGalleryStorage(db);

  async function resolveGalleryImageGenerationContext(
    chatId: string,
    debugMode: boolean,
    kind: "background" | "picture" = "background",
  ) {
    const chat = await chats.getById(chatId);
    if (!chat) throw new GalleryImageRequestError(404, "Chat not found");
    const allowedModes = kind === "picture" ? ["roleplay", "game", "conversation"] : ["roleplay", "game"];
    if (!allowedModes.includes(chat.mode)) {
      throw new GalleryImageRequestError(
        400,
        kind === "picture"
          ? "Pictures can be generated in Conversation, Roleplay and Game chats."
          : "Gallery image generation is available in Roleplay and Game modes.",
      );
    }

    const metadata = parseChatMetadata(chat.metadata);
    if (chat.mode === "game" && metadata.enableSpriteGeneration !== true) {
      throw new GalleryImageRequestError(400, "Enable Game Illustrator in Chat settings before creating map artwork.");
    }
    if (chat.mode === "game" && !trimmedStringOrNull(metadata.gameImageConnectionId)) {
      throw new GalleryImageRequestError(400, "Choose the Game Illustrator image connection in Chat settings first.");
    }
    const { connection: imageConnection, connections } = await resolveGalleryImageConnection(db, chat.mode, metadata);
    if (!imageConnection) {
      throw new GalleryImageRequestError(
        400,
        "Choose an image connection for Illustrator or set a default Images connection first.",
      );
    }

    const debugOverrideEnabled = debugMode || isDebugAgentsEnabled();
    const debugLog = (message: string, ...args: unknown[]) => {
      logDebugOverride(debugOverrideEnabled, message, ...args);
    };
    const imageSettings = await loadImageGenerationUserSettings(db);
    const setupConfig = parseJsonRecord(metadata.gameSetupConfig);
    const artStyle = resolveGameSetupArtStylePrompt(setupConfig);
    const genre = trimmedStringOrNull(setupConfig.genre);
    const setting = trimmedStringOrNull(setupConfig.setting);
    const worldOverview = trimmedStringOrNull(metadata.gameWorldOverview);
    const imagePromptInstructions = trimmedStringOrNull(metadata.gameImagePromptInstructions);
    /** The part of the context that follows the connection that draws. */
    const drawnBy = async (connection: typeof imageConnection) => {
      const imageDefaults = resolveConnectionImageDefaults(connection);
      const styleProfileId =
        trimmedStringOrNull(setupConfig.imageStyleProfileId) ??
        trimmedStringOrNull(metadata.imageStyleProfileId) ??
        imageDefaults?.styleProfileId ??
        imageSettings.styleProfiles.defaultProfileId;
      return {
        imageConnection: connection,
        imageDefaults,
        styleProfileId,
        styleProfile: findImageStyleProfile(imageSettings.styleProfiles, styleProfileId),
        ...resolveGalleryImageTarget(connection),
        imageFallback: await resolveImageConnectionFallback(connections, connection.id),
      };
    };

    return {
      chat,
      ...(await drawnBy(imageConnection)),
      /** The same for a picture with references, which another connection may draw (#12129). */
      drawnWithReferences: async () => drawnBy(await resolveReferenceImageConnection(connections, imageConnection)),
      imageSettings,
      artStyle,
      genre,
      setting,
      worldOverview,
      imagePromptInstructions,
      debugLog,
      promptOverridesStorage: createPromptOverridesStorage(db),
    };
  }

  async function compileGalleryImageRequest(
    context: Awaited<ReturnType<typeof resolveGalleryImageGenerationContext>>,
    input: {
      title?: string;
      prompt: string;
      mapsArtworkContext?: z.infer<typeof mapsArtworkContextSchema>;
      promptOverride?: string;
      negativePromptOverride?: string;
    },
  ) {
    const compiled = await buildBackgroundProviderPrompt({
      chatId: context.chat.id,
      locationSlug: input.title?.trim() || "Gallery image",
      sceneDescription: input.prompt.trim(),
      mapsArtworkContext: {
        locationName: input.mapsArtworkContext?.locationName || input.title?.trim() || "Gallery image",
        locationDescription: input.mapsArtworkContext?.locationDescription || input.prompt.trim(),
        locationType: input.mapsArtworkContext?.locationType || "Location",
        parentLocationName: input.mapsArtworkContext?.parentLocationName || "",
        parentLocationDescription: input.mapsArtworkContext?.parentLocationDescription || "",
        locationPath:
          input.mapsArtworkContext?.locationPath || input.mapsArtworkContext?.locationName || input.title?.trim() || "",
        genre: context.genre ?? "",
        campaignArtStyle: context.artStyle,
        imageInstructions: context.imagePromptInstructions ?? "",
      },
      imgModel: context.imageModel,
      imgBaseUrl: context.imageBaseUrl,
      imgApiKey: context.imageConnection.apiKey || "",
      imgSource: context.imageSource,
      imgService: context.imageServiceHint,
      imgEndpointId: context.imageConnection.imageEndpointId || undefined,
      imgComfyWorkflow: context.imageConnection.comfyuiWorkflow || undefined,
      imgDefaults: context.imageDefaults,
      imgFallback: context.imageFallback,
      styleProfiles: context.imageSettings.styleProfiles,
      styleProfileId: context.styleProfileId,
      promptOverridesStorage: context.promptOverridesStorage,
      size: context.imageSettings.background,
      preserveFullBackgroundPrompt: true,
    });
    const reviewed = resolveReviewedImagePromptSubmission({
      generatedPrompt: compiled.prompt,
      generatedNegativePrompt: compiled.negativePrompt,
      promptOverride: input.promptOverride,
      negativePromptOverride: input.negativePromptOverride,
    });
    const size = resolveImagePromptReviewSize({
      connection: context.imageConnection,
      prompt: reviewed.prompt,
      width: context.imageSettings.background.width,
      height: context.imageSettings.background.height,
      imageDefaults: context.imageDefaults,
    });
    return { ...compiled, ...reviewed, ...size };
  }

  /**
   * The composer's Generate a picture: the description (or what the Prompt model writes from it), the picked
   * characters' and persona's looks, the chat's style profile, art style and image instructions, at the chosen shape.
   * On a NovelAI connection the looks given as image tags become the people's own captions; the chat's avatar-reference
   * setting decides whether their pictures go along.
   */
  async function compileGalleryPictureRequest(
    base: Awaited<ReturnType<typeof resolveGalleryImageGenerationContext>>,
    input: {
      prompt: string;
      shape: GalleryPictureShape;
      characterIds: string[];
      includePersona: boolean;
      promptOverride?: string;
      negativePromptOverride?: string;
      writePrompt: boolean;
      characterPromptsOverride?: z.infer<typeof galleryCharacterPromptSchema>[];
      debugMode: boolean;
    },
    signal: AbortSignal,
  ) {
    const chatCharacterIds = parseStringArray(base.chat.characterIds);
    const castIds = input.characterIds.filter((id, index, ids) => ids.indexOf(id) === index);
    const outsider = castIds.find((id) => !chatCharacterIds.includes(id));
    if (outsider) throw new GalleryImageRequestError(400, "A picked character is not in this chat.");
    const cast = await loadCharacterPromptInfo({
      chars: characters,
      characterIds: castIds,
      chatMode: base.chat.mode,
      chatId: base.chat.id,
    });
    // Image tags (the card's "Use for image prompts") go on as written; prose looks become "X's Appearance:" notes.
    const people = cast.map((character) => ({
      name: character.name,
      imageTags: character.imageAppearanceOverride?.trim() ?? "",
      appearance: [character.appearance, character.outfit].filter(Boolean).join(" "),
    }));
    const userIdentity = input.includePersona ? await resolveChatUserIdentity(characters, base.chat) : null;
    if (input.includePersona) {
      if (!userIdentity) throw new GalleryImageRequestError(400, "This chat has no persona to put in the picture.");
      people.push({
        name: userIdentity.name,
        imageTags: userIdentity.imageAppearanceOverride?.trim() ?? "",
        appearance: [userIdentity.appearance, userIdentity.outfit].filter(Boolean).join(" "),
      });
    }
    const sizeKey = GALLERY_PICTURE_SHAPE_SIZE_KEY[input.shape];
    const shapeSize = galleryPictureShapeSize(input.shape, base.imageSettings[sizeKey]);
    const metadata = parseChatMetadata(base.chat.metadata);

    // The chat's avatar-reference setting decides (off, only sheets whose card sends them), and only for the people
    // picked. The pictures are recorded so Regenerate sends them again.
    const withReferences = { ...base, ...(await base.drawnWithReferences()) };
    let context = base;
    const referenceRoom = referencePictureRoom(withReferences.imageDefaults);
    let references: Awaited<ReturnType<typeof assembleReferencePictures>> | null = null;
    let picturedNames: string[] = [];
    let recordedReferences: ReturnType<typeof recordedReferenceIds> = {
      referenceCharacterIds: [],
      referencePersonaId: null,
    };
    const includeReferences = await pictureReferencesIncluded(withReferences, metadata);
    if (includeReferences) {
      const toReference = (character: {
        id: string;
        name: string;
        avatarPath?: string | null;
        appearance?: string | null;
        imageAppearanceOverride?: string | null;
      }) => ({
        id: character.id,
        name: character.name,
        avatarPath: character.avatarPath ?? null,
        appearance: character.appearance,
        appearanceOverride: character.imageAppearanceOverride || null,
      });
      const chatCharacters = cast.map(toReference);
      // A character played as the user is one of the cast; only a persona takes the persona's path.
      if (userIdentity?.source === "character") chatCharacters.push(toReference(userIdentity));
      const persona =
        userIdentity?.source === "persona"
          ? {
              id: userIdentity.id,
              name: userIdentity.name,
              avatarPath: userIdentity.avatarPath,
              appearance: userIdentity.appearance,
              appearanceOverride: userIdentity.imageAppearanceOverride || null,
              characterSheetImageId: userIdentity.characterSheetImageId,
              useCharacterSheetAsReference: userIdentity.useCharacterSheetAsReference,
              nameAliases: userIdentity.nameAliases ?? [],
              wardrobeImages: userIdentity.wardrobeReferenceImages,
            }
          : null;
      const resolution = await resolveIllustratorCharacterReferences({
        charactersStore: characters,
        chatScope:
          context.chat.mode === "roleplay"
            ? { chatId: context.chat.id, characterIds: chatCharacterIds, getById: characters.getById }
            : undefined,
        chatProjection: { chatId: context.chat.id, getById: characters.getById },
        characterGallery,
        personaGallery,
        chatCharacters,
        persona,
        requestedNames: people.map((person) => person.name),
        promptText: "",
        fallbackToChatCharacters: false,
        includeReferenceImages: includeReferences,
        includePersonaWhenMentionedInPrompt: false,
        includeWardrobeExtras: imageConnectionTakesEntryPictures(withReferences.imageConnection),
        maxReferences: 6,
      });
      const assembled = await assembleReferencePictures({
        location: null,
        cast: resolution.referencePictures,
        readLorebook: null,
        room: referenceRoom,
      });
      if (assembled.images.length > 0) {
        references = assembled;
        // Everything below follows the connection that draws, which reference pictures decide.
        context = withReferences;
        // Conversation and Game keep their own picture prompts, and someone with written looks keeps those (#11992).
        if (context.chat.mode === "roleplay") {
          const { likenesses } = imageModelPictureSupport(context.imageConnection, context.imageFallback);
          const withLooks = new Set(
            people.filter((one) => one.imageTags || one.appearance.trim()).map((one) => one.name),
          );
          picturedNames = namesOfPictured(
            picturedPeople(assembled, likenesses, { characters: chatCharacters, persona }),
            persona ? [...chatCharacters, persona] : chatCharacters,
          ).filter((name) => !withLooks.has(name));
        }
        // The persona is recorded only when their picture went with the request, so Regenerate never adds one.
        const personaPictureSent = resolution.referencePictures.some(
          (picture) =>
            picture.kind === "persona" || (!!resolution.personaId && picture.replacesId === resolution.personaId),
        );
        recordedReferences = recordedReferenceIds(
          assembled,
          { characterIds: resolution.characterIds, personaId: personaPictureSent ? resolution.personaId : null },
          referenceRoom,
          includeReferences === "sheets",
        );
      }
    }

    // Game keeps its image instructions on the chat; Conversation and Roleplay keep them on the image connection.
    const imagePromptInstructions =
      (context.chat.mode === "game"
        ? context.imagePromptInstructions
        : normalizeImagePromptInstructions(context.imageConnection.imagePromptInstructions)) ?? undefined;
    const captionLimit = resolveGalleryCaptionLimit(context);

    // A reviewed prompt is sent as the user left it, so the writer only runs without one.
    let written: Awaited<ReturnType<typeof writeComposerPicturePrompt>> | null = null;
    if (input.writePrompt && !input.promptOverride) {
      try {
        written = await writeComposerPicturePrompt({
          db,
          chat: context.chat,
          metadata,
          description: input.prompt.trim(),
          people: people.map((person) => ({
            name: person.name,
            looks: person.imageTags || person.appearance.trim(),
            hasImageTags: Boolean(person.imageTags),
          })),
          picturedNames,
          styleGuidance: resolveImageStyleGuidanceText(context.imageSettings.styleProfiles, context.styleProfileId),
          artStyle: context.artStyle,
          genre: context.genre,
          setting: context.setting,
          imagePromptInstructions,
          captionLimit,
          signal,
          debugMode: input.debugMode,
        });
      } catch (err) {
        if (err instanceof ComposerPictureWriterError) throw new GalleryImageRequestError(err.statusCode, err.message);
        throw err;
      }
    }

    // On a NovelAI connection a tagged person's tags are their own caption (past the model's limit, the end of the
    // prompt keeps them). Without captions they end the prompt, as written.
    const taggedPeople = people.filter((person) => person.imageTags);
    const ownCaptions = taggedPeople
      .slice(0, captionLimit)
      .map((person) => ({ name: person.name, prompt: person.imageTags }));
    const endTags = input.writePrompt ? [] : taggedPeople.slice(ownCaptions.length).map((person) => person.imageTags);
    const characterPrompts =
      captionLimit === 0
        ? []
        : (input.characterPromptsOverride ??
          (written ? written.characterPrompts : input.writePrompt ? [] : ownCaptions));
    const captionLimitError = galleryCaptionLimitError(captionLimit, characterPrompts.length);
    if (captionLimitError) throw new GalleryImageRequestError(400, captionLimitError);
    if (captionLimit === 0 && input.characterPromptsOverride?.length) {
      throw new GalleryImageRequestError(
        400,
        "This picture's connection no longer takes character captions. Review the prompt again.",
      );
    }

    // The writer has already used the looks and the instructions, so the prompt goes through once more only for the
    // style profile.
    const compiled = await buildSceneIllustrationProviderPrompt({
      chatId: context.chat.id,
      prompt: written ? written.prompt : input.prompt.trim(),
      characters: people.map((person) => person.name),
      characterDescriptions: written
        ? []
        : people
            .filter((person) => !person.imageTags && person.appearance.trim())
            .map((person) => `${person.name}'s Appearance: ${person.appearance.trim()}`),
      ensureCharacterAppearance: true,
      useGamePromptTemplate: false,
      genre: context.genre ?? undefined,
      setting: context.setting ?? undefined,
      artStyle: context.artStyle ?? undefined,
      imagePromptInstructions: written ? undefined : imagePromptInstructions,
      imgModel: context.imageModel,
      imgBaseUrl: context.imageBaseUrl,
      imgApiKey: context.imageConnection.apiKey || "",
      imgSource: context.imageSource,
      imgService: context.imageServiceHint,
      imgEndpointId: context.imageConnection.imageEndpointId || undefined,
      imgComfyWorkflow: context.imageConnection.comfyuiWorkflow || undefined,
      imgDefaults: context.imageDefaults,
      imgFallback: context.imageFallback,
      styleProfiles: context.imageSettings.styleProfiles,
      styleProfileId: context.styleProfileId,
      promptOverridesStorage: context.promptOverridesStorage,
      size: shapeSize,
      preserveFullScenePrompt: true,
    });

    let generatedPrompt = [compiled.prompt, endTags.join(", ")].filter(Boolean).join("\n");
    const suppressCastLine = suppressesReferencePromptLine(
      {
        model: context.imageConnection.model,
        baseUrl: context.imageConnection.baseUrl,
        imageService: context.imageConnection.imageService,
        imageGenerationSource: context.imageConnection.imageGenerationSource,
      },
      context.imageFallback,
    );
    // Part of the prompt the review shows, so a reviewed prompt carries it back instead of getting it twice.
    if (references?.castLine && !suppressCastLine) generatedPrompt += `\n\n${references.castLine}`;
    const mergedNegative = written?.negativePrompt
      ? mergeNegativePrompt(compiled.negativePrompt, written.negativePrompt)
      : compiled.negativePrompt;
    const reviewed = resolveReviewedImagePromptSubmission({
      generatedPrompt,
      generatedNegativePrompt: mergedNegative,
      promptOverride: input.promptOverride,
      negativePromptOverride: input.negativePromptOverride,
    });
    const size = resolveImagePromptReviewSize({
      connection: context.imageConnection,
      prompt: reviewed.prompt,
      width: shapeSize.width,
      height: shapeSize.height,
      imageDefaults: context.imageDefaults,
      keepRequestedSize: true,
    });
    return {
      ...compiled,
      ...reviewed,
      ...size,
      context,
      characterPrompts,
      usesReferences: Boolean(references),
      referenceImages: references?.images,
      referenceRoles: references?.roles,
      recordedReferences: {
        ...recordedReferences,
        wardrobeImagePaths: references?.wardrobeImagePaths,
        wardrobeReplacedIds: references?.wardrobeReplacedIds,
      },
    };
  }

  /**
   * Which of the picked people's pictures go with the picture: the chat's own avatar-reference setting (Conversation's
   * selfie one, Game's, Roleplay's Illustrator one, which the image connection may veto), else only character sheets.
   */
  async function pictureReferencesIncluded(
    context: Awaited<ReturnType<typeof resolveGalleryImageGenerationContext>>,
    metadata: Record<string, unknown>,
  ): Promise<ReferencePictureInclusion> {
    // Conversation and Game also need an image model that takes reference pictures (Roleplay's check includes it).
    if (context.chat.mode === "conversation") {
      return (
        imageConnectionTakesReferences(context.imageConnection) &&
        (metadata.selfieUseAvatarReferences === true || "sheets")
      );
    }
    // Game's own setting, on unless turned off, as its scene pictures read it.
    if (context.chat.mode === "game") {
      return (
        imageConnectionTakesReferences(context.imageConnection) &&
        (metadata.gameImageUseAvatarReferences !== false || "sheets")
      );
    }
    if (context.chat.mode !== "roleplay") return false;
    return illustratorReferencePictures({
      chatMeta: metadata,
      agentSettings: parseJsonRecord((await createAgentsStorage(db).getByType("illustrator"))?.settings),
      imageConnection: context.imageConnection,
    }).include;
  }

  async function previewGalleryImages(chatId: string, input: z.infer<typeof previewGalleryImagesSchema>) {
    const context = await resolveGalleryImageGenerationContext(chatId, input.debugMode);
    const items = await Promise.all(
      input.items.map(async (item) => {
        const compiled = await compileGalleryImageRequest(context, item);
        return {
          id: item.id,
          kind: "background" as const,
          title: item.title,
          sourcePrompt: item.prompt,
          prompt: compiled.prompt,
          negativePrompt: compiled.negativePrompt,
          width: compiled.width,
          height: compiled.height,
        };
      }),
    );
    return {
      requestCount: items.length,
      connection: {
        id: context.imageConnection.id,
        name: context.imageConnection.name,
        model: context.imageModel || "Default model",
        source:
          context.imageConnection.imageService ||
          context.imageConnection.imageGenerationSource ||
          context.imageConnection.provider,
      },
      styleProfile: {
        id: context.styleProfile.id,
        name: context.styleProfile.name,
      },
      campaign: {
        included: Boolean(context.artStyle),
        artStyleIncluded: Boolean(context.artStyle),
      },
      chatSettings: {
        imageInstructionsIncluded: Boolean(context.imagePromptInstructions),
      },
      width: items[0]?.width ?? context.imageSettings.background.width,
      height: items[0]?.height ?? context.imageSettings.background.height,
      items,
    };
  }

  async function generateGalleryImage(
    chatId: string,
    input: z.infer<typeof generateGalleryImageSchema>,
    signal: AbortSignal,
  ) {
    let context: Awaited<ReturnType<typeof resolveGalleryImageGenerationContext>>;
    let compiledPrompt: Awaited<ReturnType<typeof compileGalleryImageRequest>>;
    let picture: Awaited<ReturnType<typeof compileGalleryPictureRequest>> | null = null;
    try {
      context = await resolveGalleryImageGenerationContext(chatId, input.debugMode, input.kind);
      if (input.kind === "picture") {
        picture = await compileGalleryPictureRequest(context, input, signal);
        context = picture.context;
        compiledPrompt = picture;
      } else {
        compiledPrompt = await compileGalleryImageRequest(context, input);
      }
    } catch (err) {
      if (err instanceof GalleryImageRequestError) {
        throw err;
      }
      logger.warn(err, "[gallery/generate-image] Failed to compile Gallery image request for chat %s", chatId);
      throw new GalleryImageRequestError(500, "Gallery image prompt compilation failed");
    }

    // The composer's prompt review: what would be sent, with nothing generated or saved.
    if (picture && input.previewOnly) {
      return {
        items: [
          {
            id: "composer-picture",
            kind: "illustration" as const,
            title: input.title ?? "Picture",
            prompt: compiledPrompt.prompt,
            ...(compiledPrompt.negativePrompt ? { negativePrompt: compiledPrompt.negativePrompt } : {}),
            width: compiledPrompt.width,
            height: compiledPrompt.height,
            // Clamped to what the confirming request accepts back unchanged.
            ...(picture.characterPrompts.length > 0
              ? {
                  characterPrompts: picture.characterPrompts.map(
                    (caption: z.infer<typeof galleryCharacterPromptSchema>) => ({
                      ...caption,
                      name: caption.name.slice(0, 200),
                      prompt: caption.prompt.slice(0, 20_000),
                      ...(caption.negativePrompt ? { negativePrompt: caption.negativePrompt.slice(0, 20_000) } : {}),
                    }),
                  ),
                }
              : {}),
            usesReferences: picture.usesReferences,
          },
        ],
      };
    }

    context.debugLog("[debug/gallery/generate-image] prompt:\n%s", compiledPrompt.prompt);
    if (compiledPrompt.negativePrompt) {
      context.debugLog("[debug/gallery/generate-image] negative prompt:\n%s", compiledPrompt.negativePrompt);
    }

    let savedFilePath: string | null = null;
    let metadataSaved = false;
    try {
      const drawImage = () =>
        generateAndSaveGalleryImage(
          chatId,
          context.imageSource,
          context.imageBaseUrl,
          context.imageConnection.apiKey || "",
          context.imageServiceHint,
          {
            prompt: compiledPrompt.prompt,
            negativePrompt: compiledPrompt.negativePrompt || undefined,
            model: context.imageModel,
            width: compiledPrompt.width,
            height: compiledPrompt.height,
            imageEndpointId: context.imageConnection.imageEndpointId || undefined,
            comfyWorkflow: context.imageConnection.comfyuiWorkflow || undefined,
            imageDefaults: context.imageDefaults,
            quality: resolveConnectionImageQuality(context.imageConnection),
            signal,
            sceneBackground: input.kind === "background",
            // A picked shape stays that shape, also on NovelAI with size-by-subject-count on.
            keepRequestedSize: input.kind === "picture",
            ...(picture?.referenceImages
              ? { referenceImages: picture.referenceImages, referenceRoles: picture.referenceRoles }
              : {}),
            ...(picture && picture.characterPrompts.length > 0 ? { characterPrompts: picture.characterPrompts } : {}),
            fallback: context.imageFallback,
          },
        );
      // The composer's picture honours "Queue media generation requests" like the selfie: one at a time per connection.
      const generated =
        input.kind === "picture"
          ? await runImageGenerationRequest({
              connectionKey:
                context.imageConnection.id?.trim() ||
                `${context.imageServiceHint || context.imageSource}:${context.imageBaseUrl}:${context.imageModel}`,
              queue: input.queueImageGenerationRequests,
              signal,
              // generateImage waits for its shared GPU turn before taking its own permit.
              taskTakesPermit: true,
              task: drawImage,
            })
          : await drawImage();
      const { filePath } = generated;
      savedFilePath = filePath;
      // A fallback connection that made the picture got the references only if it takes them, judged by the same
      // source and service hint its request used. Native NovelAI also needs room in its reference budget (0 sends none);
      // a NovelAI proxy sends them all through chat completions.
      const fallbackMade = generated.effectiveConnection ? context.imageFallback : null;
      const nativeNovelAiFallback =
        !!fallbackMade &&
        URL.canParse(fallbackMade.baseUrl) &&
        isNativeNovelAiHost(new URL(fallbackMade.baseUrl).hostname);
      const referencesReached =
        picture?.usesReferences === true &&
        (!generated.effectiveConnection ||
          (!!fallbackMade &&
            imageConnectionTakesReferencePicture(fallbackMade) &&
            (!nativeNovelAiFallback || referencePictureRoom(fallbackMade.imageDefaults) !== 0)));
      const image = await storage.create({
        chatId,
        filePath,
        prompt: compiledPrompt.prompt,
        // A fallback connection that made the picture is the one named, so Try again and the gallery use it.
        provider: generated.effectiveConnection?.provider ?? context.imageConnection.provider ?? "image_generation",
        model: generated.effectiveConnection?.model || context.imageModel || "unknown",
        width: generated.width,
        height: generated.height,
        generation: buildChatImageGenerationRecord({
          prompt: compiledPrompt.prompt,
          requestSize: { width: compiledPrompt.width, height: compiledPrompt.height },
          keepRequestedSize: input.kind === "picture",
          connectionId: generated.effectiveConnection?.connectionId ?? context.imageConnection.id,
          negativePrompt: compiledPrompt.negativePrompt,
          characterPrompts: picture?.characterPrompts,
          ...(referencesReached ? picture?.recordedReferences : {}),
          seed: generated.seed,
        }),
      });
      if (!image) throw new Error("Generated gallery image metadata could not be saved");
      metadataSaved = true;
      logger.info("[gallery/generate-image] Generated gallery image for chat %s", chatId);
      return {
        ...image,
        url: buildGalleryImageUrl(image, chatId),
        ...(picture ? { usesReferences: referencesReached } : {}),
      };
    } catch (err) {
      if (savedFilePath && !metadataSaved) {
        try {
          removeSavedImageFromDisk(savedFilePath);
        } catch (cleanupErr) {
          logger.warn(cleanupErr, "[gallery/generate-image] Failed to clean up orphaned image file %s", savedFilePath);
        }
      }
      logger.warn(err, "[gallery/generate-image] Image generation failed for chat %s", chatId);
      throw new GalleryImageRequestError(502, err instanceof Error ? err.message : "Gallery image generation failed");
    }
  }

  // Regenerate an existing image from its final request, optionally edited (#7767). The new image replaces the old one
  // wherever a message or storyboard frame shows it; the old one stays in the gallery.
  async function regenerateGalleryImage(
    chatId: string,
    imageId: string,
    input: z.infer<typeof regenerateGalleryImageSchema>,
    startSignal: () => AbortSignal,
  ) {
    const chat = await chats.getById(chatId);
    if (!chat) throw new GalleryImageRequestError(404, "Chat not found");
    const original = await storage.getById(imageId, chatId);
    if (!original) throw new GalleryImageRequestError(404, "Image not found");
    const record = parseChatImageGenerationRecord(original.generation);

    const connectionsStore = createConnectionsStorage(db);
    const chatMeta = parseChatMetadata(chat.metadata);
    const imageConnection = await resolveRegenerationImageConnection(
      db,
      connectionsStore,
      chat.mode,
      chatMeta,
      input.connectionId,
      // Editing the picture itself sends no references.
      input.editMode ? { connectionId: record?.connectionId } : record,
    );
    if (input.connectionId && !imageConnection) {
      throw new GalleryImageRequestError(400, "That image connection no longer exists.");
    }
    if (!imageConnection) {
      throw new GalleryImageRequestError(
        400,
        "Choose an image connection for Illustrator or set a default Images connection first.",
      );
    }

    const imageSettings = await loadImageGenerationUserSettings(db);
    const imageDefaults = resolveConnectionImageDefaults(imageConnection);
    const imageTarget = resolveGalleryImageTarget(imageConnection);
    const { imageModel, imageBaseUrl, imageSource, imageServiceHint } = imageTarget;
    const imageFallback = await resolveImageConnectionFallback(connectionsStore, imageConnection.id);
    const editError = imageEditValidationError(
      { source: imageSource, baseUrl: imageBaseUrl, serviceHint: imageServiceHint, model: imageModel },
      input,
    );
    if (editError) throw new GalleryImageRequestError(400, editError);

    let sourceBuffer: Buffer | null = null;
    if (input.editMode || (input.reuseSeed && record?.seed === undefined)) {
      try {
        const bytes = await readGalleryImage(original);
        sourceBuffer = bytes ? Buffer.from(bytes) : null;
      } catch {
        sourceBuffer = null;
      }
      if (input.editMode && !sourceBuffer) {
        throw new GalleryImageRequestError(400, "The original image file is no longer available on disk.");
      }
    }

    let seedOverride: number | undefined;
    if (input.reuseSeed) {
      const recoveredSeed = record?.seed ?? (sourceBuffer ? readNovelAiPngSeed(sourceBuffer) : null);
      if (recoveredSeed === null) {
        throw new GalleryImageRequestError(400, "No original seed was found for this image.");
      }
      seedOverride = recoveredSeed;
    }

    const width = record?.requestSize?.width ?? original.width ?? imageSettings.illustration.width;
    const height = record?.requestSize?.height ?? original.height ?? imageSettings.illustration.height;
    const negativePrompt = (input.negativePrompt ?? record?.negativePrompt ?? "").trim();
    const characterPrompts = input.characterPrompts ?? record?.characterPrompts ?? [];
    const captionLimitError = galleryCaptionLimitError(
      resolveGalleryCaptionLimit(imageTarget),
      characterPrompts.length,
    );
    if (captionLimitError) throw new GalleryImageRequestError(400, captionLimitError);

    const references = record?.references ?? {
      characterIds: [],
      personaId: null,
      personaSource: null,
      locationImageId: null,
    };
    // Sent and recorded only on a connection that takes entry pictures, so the record names what was sent (#9698).
    const lorebookImagePaths =
      input.editMode || !imageConnectionTakesEntryPictures(imageConnection) ? undefined : references.lorebookImagePaths;
    // Form pictures stand in for their owners on any connection; outfit extras only where extras are taken.
    const wardrobeImagePaths = recordedWardrobePathsFor(
      references.wardrobeImagePaths,
      references.wardrobeReplacedIds,
      imageConnectionTakesEntryPictures(imageConnection),
    );
    let referenceImages: string[] = [];
    let referenceRoles: ReturnType<typeof referenceRoleOf>[] = [];
    if (!input.editMode) {
      const locationImage = references.locationImageId
        ? await readSpatialLocationReferenceImageById({
            db,
            chatId,
            referenceImageId: references.locationImageId,
          })
        : null;
      const recorded = await readRecordedReferencePictures({
        characterIds: references.characterIds,
        personaId: references.personaId,
        chatId,
        personaSource: references.personaSource,
        lorebookImagePaths,
        wardrobeImagePaths,
        wardrobeReplacedIds: references.wardrobeReplacedIds,
        charactersStore: characters,
        characterGallery,
        personaGallery,
      });
      // The same pictures as first sent, fitted to the connection's NovelAI reference budget now (#10227).
      const assembled = await assembleReferencePictures({
        location: locationImage,
        cast: recorded.filter((picture) => picture.kind !== "lorebook"),
        readLorebook: async (room) => recorded.filter((picture) => picture.kind === "lorebook").slice(0, room),
        room: referencePictureRoom(imageDefaults),
      });
      referenceImages = assembled.images;
      referenceRoles = assembled.roles;
    }

    const debugOverrideEnabled = input.debugMode || isDebugAgentsEnabled();
    logDebugOverride(debugOverrideEnabled, "[debug/gallery/regenerate] final prompt:\n%s", input.prompt);
    if (negativePrompt) {
      logDebugOverride(debugOverrideEnabled, "[debug/gallery/regenerate] negative prompt:\n%s", negativePrompt);
    }
    if (characterPrompts.length > 0) {
      logDebugOverride(
        debugOverrideEnabled,
        "[debug/gallery/regenerate] character prompts:\n%s",
        debugJson(characterPrompts),
      );
    }
    if (input.editMode || seedOverride !== undefined) {
      logDebugOverride(
        debugOverrideEnabled,
        "[debug/gallery/regenerate] editMode=%s strength=%s noise=%s seedOverride=%s",
        input.editMode ?? "standard",
        input.strength ?? "default",
        input.noise ?? "default",
        seedOverride ?? "random",
      );
    }

    const signal = startSignal();
    let savedFilePath: string | null = null;
    let savedImageId: string | null = null;
    try {
      const generated = await generateAndSaveGalleryImage(
        chatId,
        imageSource,
        imageBaseUrl,
        imageConnection.apiKey || "",
        imageServiceHint,
        {
          prompt: input.prompt,
          negativePrompt: negativePrompt || undefined,
          model: imageModel,
          width,
          height,
          keepRequestedSize: record?.keepRequestedSize,
          imageEndpointId: imageConnection.imageEndpointId || undefined,
          comfyWorkflow: imageConnection.comfyuiWorkflow || undefined,
          imageDefaults,
          quality: resolveConnectionImageQuality(imageConnection),
          ...(input.editMode
            ? {
                editMode: input.editMode,
                sourceImage: sourceBuffer!.toString("base64"),
                ...(input.editMode === "infill"
                  ? { maskImage: input.maskImage, addOriginalImage: true }
                  : { noise: input.noise }),
                strength: input.strength,
              }
            : referenceImages.length > 0
              ? { referenceImages, referenceRoles }
              : {}),
          ...(seedOverride !== undefined ? { seedOverride } : {}),
          ...(characterPrompts.length > 0 ? { characterPrompts } : {}),
          signal,
          debugMode: input.debugMode,
          fallback: imageFallback,
        },
        { shared: true },
      );
      const { filePath } = generated;
      savedFilePath = filePath;
      const prompt = generated.effectivePrompt ?? input.prompt;
      const provider = generated.effectiveConnection?.provider ?? imageConnection.provider ?? "image_generation";
      const model = generated.effectiveConnection?.model || imageModel || "unknown";
      const image = await storage.create({
        chatId,
        filePath,
        prompt,
        // The same request draws the same thing, so its description still fits. An edited prompt or character
        // prompt, or a painted-over area, drops it.
        description:
          input.prompt.trim() === (record?.prompt ?? original.prompt).trim() &&
          input.editMode !== "infill" &&
          JSON.stringify(characterPrompts) === JSON.stringify(record?.characterPrompts ?? [])
            ? original.description
            : null,
        provider,
        model,
        width: generated.width,
        height: generated.height,
        generation: buildChatImageGenerationRecord({
          prompt: input.prompt,
          requestSize: generated.requestSize ?? { width, height },
          keepRequestedSize: record?.keepRequestedSize,
          connectionId: generated.effectiveConnection?.connectionId ?? imageConnection.id,
          negativePrompt,
          characterPrompts,
          referenceCharacterIds: input.editMode ? [] : references.characterIds,
          referencePersonaId: input.editMode ? null : references.personaId,
          referencePersonaSource: input.editMode ? null : references.personaSource,
          locationImageId: input.editMode ? null : references.locationImageId,
          lorebookImagePaths,
          wardrobeImagePaths: input.editMode ? [] : wardrobeImagePaths,
          wardrobeReplacedIds: input.editMode ? [] : references.wardrobeReplacedIds,
          seed: generated.seed,
        }),
      });
      if (!image) throw new Error("Regenerated image metadata could not be saved");
      savedImageId = image.id;

      const selection = await selectChatImageVersion(db, chatId, image.id, original.id);
      const { replacedMessageIds, replacedKeyframeIds } = selection;
      // The gallery selection, message/swipe references and keyframes committed together.
      savedImageId = null;
      savedFilePath = null;

      await withChatImageVariantLock(chatId, async () => {
        // Deletion may have won the queue after selection. Never recreate copies of a deleted version.
        if (!(await storage.getById(image.id, chatId))) return;
        await persistChatImageVersionToEntityGalleries(db, {
          enabled: imageSettings.autoSaveToGalleries,
          chatId,
          imageId: image.id,
          characterIds: references.characterIds,
          personaIds: references.personaId ? [references.personaId] : [],
        });
      }).catch((galleryErr) =>
        logger.warn(galleryErr, "[gallery/regenerate] Could not copy image %s to entity galleries", image.id),
      );

      logger.info(
        "[gallery/regenerate] Regenerated image %s as %s for chat %s (messages=%d keyframes=%d)",
        original.id,
        image.id,
        chatId,
        replacedMessageIds.length,
        replacedKeyframeIds.length,
      );
      return selection;
    } catch (err) {
      if (savedImageId) {
        await storage
          .remove(savedImageId, chatId)
          .catch((cleanupErr) =>
            logger.warn(cleanupErr, "[gallery/regenerate] Failed to remove unused image row %s", savedImageId),
          );
      }
      if (savedFilePath) {
        try {
          removeSavedImageFromDisk(savedFilePath);
        } catch (cleanupErr) {
          logger.warn(cleanupErr, "[gallery/regenerate] Failed to clean up orphaned image file %s", savedFilePath);
        }
      }
      if (err instanceof NovelAiEditInputError) {
        throw new GalleryImageRequestError(400, err.message);
      }
      logger.warn(err, "[gallery/regenerate] Image regeneration failed for chat %s", chatId);
      throw new GalleryImageRequestError(502, err instanceof Error ? err.message : "Image regeneration failed");
    }
  }

  return { previewGalleryImages, generateGalleryImage, regenerateGalleryImage };
}
