import { withBackgroundWorkContext } from "../background-work.js";
import type { DB } from "../../db/connection.js";
import {
  generateCheckedPicture,
  normalizePictureCheckMode,
  parsePictureCheckLines,
  resolvePictureDecisionBackend,
  sniffedPictureDataUrl,
  type PictureCheckLine,
} from "../decision/picture-decisions.js";
import {
  buildChatImageGenerationRecord,
  findImageStyleProfile,
  extractLeadingThinkingBlocks,
  mergeNegativePrompt,
  normalizeTextForMatch,
  readImageAppearanceOverride,
} from "@marinara-engine/shared";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import {
  suppressesReferencePromptLine,
  resolveIllustratorCharacterReferences,
  type IllustratorPersonaReference,
  type ReferencePictureInclusion,
} from "../image/illustrator-references.js";
import {
  compileImagePrompt,
  formatImageStylePromptGuidance,
  removeCopiedPromptGuidance,
  resolveImageStyleGuidanceText,
} from "../image/image-prompt-compiler.js";
import { persistGeneratedImageToEntityGalleries } from "../image/generated-image-entity-gallery.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import { createPendingGalleryImages, generatedGalleryPictureDataUrl } from "../image/gallery-image-generation.js";
import { runImageGenerationRequest } from "../image/image-generation-queue.js";
import { resolveImagePromptReviewSize, resolveReviewedImagePromptSubmission } from "../image/image-prompt-review.js";
import { loadImageGenerationUserSettings } from "../image/image-generation-settings.js";
import { generateIllustratorImageVariants } from "../image/illustrator-image-variants.js";
import { resolveConversationSelfieSystemPrompt } from "../conversation/selfie-prompt.js";
import { appendImagePromptInstructions, resolveImagePromptWriterInstructions } from "./image-prompt-instructions.js";
import type { CharacterCommand, SelfieCommand } from "../conversation/character-commands.js";
import { joinNamesNaturally } from "./prompt-attachments.js";
import { userMessageFromParts, type PromptPart } from "../llm/prompt-parts.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createPersonaGalleryStorage } from "../storage/persona-gallery.storage.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import {
  resolveIllustratorPromptRuntime,
  type IllustratorPromptConnection,
  type IllustratorPromptConnectionsStore,
} from "./illustrator-prompt-runtime.js";
import { resolveIllustratorPromptDefaultConnectionId } from "./agent-resolution.js";
import { NO_SELFIE_CONNECTION_ERROR, resolveConversationSelfieConnectionId } from "./conversation-selfie-connection.js";
import { resolveImageConnectionFallback, resolveReferenceImageConnection } from "./media-connection-fallback.js";
import { resolveBaseUrl } from "./connection-base-url.js";
import { readLorebookReferenceImages, type LorebookImageEntry } from "./lorebook-image-prompt.js";
import {
  assembleReferencePictures,
  lorebookPictures,
  recordedReferenceIds,
  referencePictureRoom,
  type ReferencePicture,
} from "../image/reference-budget.js";
import {
  imageConnectionTakesEntryPictures,
  imageConnectionTakesReferences,
} from "../image/writer-reference-pictures.js";

type CharactersStore = {
  getById(id: string, chatId?: string): Promise<{ id: string; data: unknown; avatarPath?: string | null } | null>;
  list(): Promise<Array<{ id: string; data: unknown; avatarPath?: string | null }>>;
};

type ChatsStore = {
  appendSwipeAttachment(messageId: string, swipeIndex: number, attachment: Record<string, unknown>): Promise<unknown>;
  appendMessageAttachment(messageId: string, attachment: Record<string, unknown>): Promise<unknown>;
  getMessage(id: string): Promise<{ activeSwipeIndex?: number | null } | null>;
};

type ConnectionsStore = IllustratorPromptConnectionsStore & {
  getDefaultForImageGeneration(): Promise<{ id: string } | null>;
  getFallbackForImageGeneration(): Promise<Record<string, any> | null>;
  getDefaultForImageGeneration(): Promise<Record<string, any> | null>;
};

type PromptCharacter = {
  id: string;
  name: string;
  avatarPath?: string | null;
  appearance?: string | null;
  /** Image-prompt appearance override (#7053), when the card enables one. */
  imageAppearanceOverride?: string | null;
  /** The card's negative image tags; merged into the negative only for a single-subject selfie. */
  imageNegativeTags?: string | null;
};

type PersonaReference = {
  id: string | null;
  name: string;
  avatarPath?: string | null;
  appearance?: string | null;
  /** Image-prompt appearance override (#7053); wins over `appearance`. */
  appearanceOverride?: string | null;
} | null;

/**
 * The chat's persona as a selfie's subject, for a selfie of the user asked for by hand. A character played as the
 * user is a character subject instead (`characterId`): its pictures and gallery are a character's.
 */
export type SelfiePersonaSubject = {
  reference: IllustratorPersonaReference & { id: string };
  personality: string;
  /** Joins the negative when the persona is the only one in the picture, as a character's tags do. */
  imageNegativeTags: string;
};

const SELFIE_CAPTION_MAX_CHARS = 300;

/**
 * Asks the selfie's prompt writer for a caption after the prompt. It sits after the (editable) template, so a
 * custom template still gets it; a writer that leaves it out gives no caption.
 */
export const SELFIE_CAPTION_INSTRUCTION =
  "After the image prompt, add one last line that starts with `Caption:` and says in one short, plain sentence what the photo shows (who, doing what, where), the way someone would describe a photo they were sent. No tags, weights or style words in it. The caption is not part of the image prompt.";

/** A caption as the chat keeps it: one plain line, no emphasis or quotes, at most ${SELFIE_CAPTION_MAX_CHARS} characters. */
export function cleanSelfieCaption(text: string | null | undefined): string | null {
  const caption = (text ?? "")
    .replace(/[*_]{2}/gu, "")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/^["“']+|["”']+$/gu, "")
    .trim()
    .slice(0, SELFIE_CAPTION_MAX_CHARS)
    .trim();
  return caption || null;
}

const SELFIE_CAPTION_LINE = /^[ \t]*[*_]{0,2}caption[*_]{0,2}[ \t]*:[*_]{0,2}[ \t]*(.*)$/iu;

/**
 * Cuts the writer's `Caption:` line out of its answer, wherever the writer put it: the caption is for the chat
 * (history notes and the picture's description), never for the image model. A caption on the line after a bare
 * `Caption:` counts too.
 */
export function splitSelfieCaption(answer: string): { prompt: string; caption: string | null } {
  const lines = answer.split("\n");
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const match = SELFIE_CAPTION_LINE.exec(lines[index]!);
    if (!match) continue;
    let text = match[1]!;
    let removed = 1;
    if (!text.trim() && index + 1 < lines.length) {
      text = lines[index + 1]!;
      removed = 2;
    }
    lines.splice(index, removed);
    return { prompt: lines.join("\n").trim(), caption: cleanSelfieCaption(text) };
  }
  return { prompt: answer.trim(), caption: null };
}

/** A selfie prompt as the review shows it, with the writer's caption to carry back on Generate. */
export type SelfiePreview = {
  prompt: string;
  negativePrompt: string;
  width: number;
  height: number;
  caption?: string | null;
};

const GROUP_SELFIE_REQUEST_RE =
  /\bgroup\s+(?:selfie|photo|picture|video|clip)\b|\b(?:selfie|photo|picture|video|clip)\b[^\n.!?]{0,80}\b(?:together|everyone|everybody|all (?:of us|participants|characters))\b/iu;

/** The negative tags of the only subject, or "" when there are none or more than one subject. */
export function loneSubjectNegativeTags(
  subjectIds: readonly string[],
  characters: ReadonlyArray<{ id: string; imageNegativeTags?: string | null }>,
): string {
  const ids = Array.from(new Set(subjectIds));
  if (ids.length !== 1) return "";
  return characters.find((character) => character.id === ids[0])?.imageNegativeTags?.trim() ?? "";
}

/**
 * What the chat's custom agents wrote before this reply, for the selfie prompt writer. An agent that keeps track of the
 * outfit or held items ("Wearing: …") already feeds the chat model, so the selfie follows it too. Built-in agents'
 * output stays out. Null when there is none.
 */
export function buildConversationSelfieAgentNotes(
  /** This reply's pre-generation agent output; on a regenerate, the saved one the chat model gets again. */
  injections: ReadonlyArray<{ agentType: string; agentName?: string; text: string }>,
  customAgentTypes: ReadonlySet<string>,
): string | null {
  const notes = injections
    .filter((injection) => customAgentTypes.has(injection.agentType) && injection.text.trim())
    .map((injection) => `## ${injection.agentName?.trim() || injection.agentType}\n${injection.text.trim()}`);
  return notes.length > 0 ? notes.join("\n\n") : null;
}

/** The most people a group selfie adds to the one taking it. */
export const SELFIE_COMPANIONS_MAX = 6;

/**
 * The other characters in a group selfie. `withCharacterIds` is a request the app made for the user (the selfie form
 * or `/selfie with="…"`) and is taken as is. `withNames` is what a character wrote in its own `[selfie: with="…"]`: it
 * counts only where Character exchanges is on, and only for characters of the chat (matched by whole name, else by a
 * first name only one has, in any letter case). The sender is never one of them.
 */
export function resolveSelfieCompanions<T extends { id: string; name: string }>(args: {
  senderId: string | null;
  chatCharacters: readonly T[];
  withCharacterIds?: readonly string[];
  withNames?: readonly string[];
  characterExchanges: boolean;
}): T[] {
  const picked: T[] = [];
  const add = (character: T | undefined) => {
    if (character && character.id !== args.senderId && !picked.some((entry) => entry.id === character.id)) {
      picked.push(character);
    }
  };
  for (const id of args.withCharacterIds ?? []) add(args.chatCharacters.find((character) => character.id === id));
  if (args.characterExchanges) {
    for (const typed of args.withNames ?? []) {
      const words = normalizeTextForMatch(typed);
      if (!words) continue;
      const whole = args.chatCharacters.filter((character) => normalizeTextForMatch(character.name) === words);
      const first = args.chatCharacters.filter(
        (character) => normalizeTextForMatch(character.name).split(" ")[0] === words,
      );
      add(whole.length === 1 ? whole[0] : whole.length === 0 && first.length === 1 ? first[0] : undefined);
    }
  }
  return picked.slice(0, SELFIE_COMPANIONS_MAX);
}

/**
 * Who a selfie shows from its wording. Group wording ("group selfie with everyone") means the whole chat, except in a
 * selfie a character wrote itself (`characterWritten`) where Character exchanges is off: a character reaches the
 * others only through that setting, so it shows the sender alone. A selfie asked for by hand keeps the inference.
 */
export function resolveConversationSelfieRequestedNames(args: {
  speakerName: string;
  chatCharacters: ReadonlyArray<{ name: string }>;
  generationGuide?: string | null;
  commandContext?: string | null;
  imagePrompt?: string | null;
  characterWritten?: boolean;
  characterExchanges?: boolean;
}): string[] {
  const requestText = [args.generationGuide, args.commandContext, args.imagePrompt]
    .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
    .join("\n");
  const names =
    GROUP_SELFIE_REQUEST_RE.test(requestText) && !(args.characterWritten && !args.characterExchanges)
      ? args.chatCharacters.map((character) => character.name)
      : [args.speakerName];
  return Array.from(new Set(names.map((name) => name.trim()).filter(Boolean)));
}

export async function handleConversationSelfieCommand(args: {
  command: CharacterCommand;
  characterId: string | null;
  chatId: string;
  messageId?: string | null;
  /** A character's own [selfie] tag in its reply, not a selfie asked for by hand. */
  characterWritten?: boolean;
  swipeIndex?: number | null;
  chatMeta: Record<string, unknown>;
  charInfo: PromptCharacter[];
  persona: PersonaReference;
  /** The persona takes the selfie instead of a character; `characterId` is then null. */
  personaSubject?: SelfiePersonaSubject | null;
  /** A group selfie asked for by the user: the other characters in it, taken as is (they must be in `charInfo`). */
  withCharacterIds?: string[];
  /** A group selfie asked for by the user: the persona is in it too (the sender is a character). */
  withPersona?: (IllustratorPersonaReference & { id: string }) | null;
  /** The chat's own connection; null when it has none stored, and the Prompt model setting or Main writes instead. */
  promptConnection: IllustratorPromptConnection | null;
  promptConnectionId: string;
  generationGuide?: string | null;
  /**
   * The end of the conversation, for a selfie someone asks for by hand. Only the prompt writer reads it: words in it
   * never make the selfie a group shot.
   */
  recentConversation?: string | null;
  debugMode?: boolean;
  serviceTier: "flex" | "priority" | null;
  db: DB;
  chars: CharactersStore;
  chats: ChatsStore;
  connections: ConnectionsStore;
  sendEvent: (payload: Record<string, unknown>) => void;
  /**
   * Optional, for a selfie taken as a video's first frame; a character's own [selfie] leaves them unset and
   * behaves as before. `signal` cancels the prompt writer and the image request; `queue` runs the image request
   * through the per-connection queue, as Gallery requests do.
   */
  signal?: AbortSignal;
  queue?: boolean;
  /** Stop once the prompt is ready and report it through `onPreview`, without drawing anything. */
  previewOnly?: boolean;
  onPreview?: (preview: SelfiePreview) => void;
  /** A reviewed prompt: it replaces the written one and is sent as is. */
  promptOverride?: string | null;
  /** The caption the writer gave the reviewed prompt, since a reviewed prompt skips the writer. */
  captionOverride?: string | null;
  negativePromptOverride?: string | null;
  /** The reply's activated lorebook entries with pictures; only a character's own [selfie] has them. */
  lorebookImageEntries?: readonly LorebookImageEntry[];
  /** The custom agents' notes (`buildConversationSelfieAgentNotes`); only a character's own [selfie] has them. */
  agentNotes?: string | null;
}): Promise<boolean> {
  if (args.command.type !== "selfie") return false;
  const command = args.command as SelfieCommand;

  const imgConnId = (await resolveConversationSelfieConnectionId(args.chatMeta, args.connections)) ?? "";
  if (!imgConnId) {
    logger.warn("[commands] Selfie requested but neither the chat nor the Images job has an image model");
    args.sendEvent({
      type: "selfie_error",
      data: { characterId: args.characterId, error: NO_SELFIE_CONNECTION_ERROR },
    });
    return true;
  }

  const personaSubject = args.personaSubject ?? null;
  const charRow = !personaSubject && args.characterId ? await args.chars.getById(args.characterId, args.chatId) : null;
  const charData = parseRecord(charRow?.data);
  const charName =
    personaSubject?.reference.name.trim() ||
    (typeof charData?.name === "string" && charData.name.trim() ? charData.name : "character");
  args.sendEvent({ type: "typing", characters: [charName] });

  try {
    // The Working list names the character and the chat the selfie is for.
    await withBackgroundWorkContext({ label: charName, chatId: args.chatId }, () =>
      generateSelfie({ ...args, command, imgConnId, charData, charName }),
    );
  } catch (err) {
    logger.error(err, "[commands] Selfie generation failed");
    args.sendEvent({
      type: "selfie_error",
      data: {
        characterId: args.characterId,
        error: err instanceof Error ? err.message : "Image generation failed",
      },
    });
  }

  return true;
}

async function generateSelfie(
  args: Parameters<typeof handleConversationSelfieCommand>[0] & {
    command: SelfieCommand;
    imgConnId: string;
    charData: Record<string, unknown> | null;
    charName: string;
  },
): Promise<void> {
  const chosenConnection = await args.connections.getWithKey(args.imgConnId);
  if (!chosenConnection) throw new Error("Cannot decrypt image generation connection");
  // A selfie with reference pictures is drawn by the connection the chosen one names for them (#12129).
  const referenceConnection = await resolveReferenceImageConnection(args.connections, chosenConnection);
  const selfieUseAvatarReferences = args.chatMeta.selfieUseAvatarReferences === true;
  // With avatar references off, only the sheets of cards that send theirs go (#11975); none to an image model that
  // takes no reference pictures.
  const includeReferences: ReferencePictureInclusion =
    imageConnectionTakesReferences(referenceConnection) && (selfieUseAvatarReferences || "sheets");
  // The writer runs before the pictures are known: with avatar references on, it writes for the connection that takes them.
  const writerConnection = selfieUseAvatarReferences && includeReferences ? referenceConnection : chosenConnection;

  const personaSubject = args.personaSubject ?? null;
  const extensions = parseRecord(args.charData?.extensions);
  const cardAppearance = personaSubject
    ? (personaSubject.reference.appearance ?? "")
    : (typeof extensions?.appearance === "string" && extensions.appearance) ||
      (typeof args.charData?.description === "string" ? args.charData.description : "");
  // #7243: resolve the override separately instead of folding it into `appearance`.
  // Letting it replace the card text left the prompt-builder with a bare override
  // — for a LoRA user, one unexplained token — and no visual context, so it
  // discarded the token and invented a look.
  const imageAppearance = personaSubject
    ? personaSubject.reference.appearanceOverride?.trim() || null
    : readImageAppearanceOverride(extensions, null);
  const personality = personaSubject
    ? personaSubject.personality
    : typeof args.charData?.personality === "string"
      ? args.charData.personality
      : "";
  const characterImageInstructions =
    typeof extensions?.conversationImageInstructions === "string" ? extensions.conversationImageInstructions : "";

  const selfieTags = Array.isArray(args.chatMeta.selfieTags) ? (args.chatMeta.selfieTags as string[]) : [];
  const selfiePositivePrompt =
    typeof args.chatMeta.selfiePositivePrompt === "string"
      ? args.chatMeta.selfiePositivePrompt.trim()
      : selfieTags.join(", ").trim();
  const selfieNegativePrompt =
    typeof args.chatMeta.selfieNegativePrompt === "string" ? args.chatMeta.selfieNegativePrompt.trim() : "";
  const selfiePromptTemplate = typeof args.chatMeta.selfiePrompt === "string" ? args.chatMeta.selfiePrompt.trim() : "";

  const reportFallback = (notice: {
    category: "main" | "agents" | "illustrator" | "video" | "feature";
    connectionId: string;
    connectionName: string;
    model: string;
  }) => args.sendEvent({ type: "fallback_used", data: notice });
  const promptRuntime = await resolveIllustratorPromptRuntime({
    chatMetadata: args.chatMeta,
    defaultConnection: args.promptConnection,
    defaultConnectionId: await resolveIllustratorPromptDefaultConnectionId({
      db: args.db,
      chatConnectionId: args.promptConnectionId,
    }),
    connections: args.connections,
    resolveBaseUrl,
    onFallback: reportFallback,
  });
  // A group selfie: the sender takes it and these people are in it.
  const companions = resolveSelfieCompanions({
    senderId: args.characterId,
    chatCharacters: args.charInfo,
    withCharacterIds: args.withCharacterIds,
    withNames: args.command.withNames,
    characterExchanges: !!args.chatMeta.characterExchanges,
  });
  const companionPersona = personaSubject ? null : (args.withPersona ?? null);
  const companionNames = [
    ...companions.map((character) => character.name),
    ...(companionPersona ? [companionPersona.name] : []),
  ];
  const isGroupSelfie = companionNames.length > 0;
  const subjectsLabel = joinNamesNaturally([args.charName, ...companionNames]);
  const imageSettings = await loadImageGenerationUserSettings(args.db);
  const configuredStyleProfileId =
    readNestedString(args.chatMeta.gameSetupConfig, "imageStyleProfileId") ??
    (typeof args.chatMeta.imageStyleProfileId === "string" ? args.chatMeta.imageStyleProfileId : null);
  const styleProfileIdFor = (connection: typeof chosenConnection) =>
    (typeof configuredStyleProfileId === "string" && configuredStyleProfileId.trim()
      ? configuredStyleProfileId.trim()
      : undefined) ??
    resolveConnectionImageDefaults(connection)?.styleProfileId ??
    imageSettings.styleProfiles.defaultProfileId;
  const writerStyleProfileId = styleProfileIdFor(writerConnection);
  // Style is fed to the prompt-building model as guidance so it shapes the
  // generated prompt, instead of being pasted verbatim into the image prompt.
  const styleGuidance = resolveImageStyleGuidanceText(imageSettings.styleProfiles, writerStyleProfileId);
  const baseSelfieSystemPrompt = await resolveConversationSelfieSystemPrompt({
    promptOverridesStorage: createPromptOverridesStorage(args.db),
    chatPromptTemplate: selfiePromptTemplate,
    appearance: cardAppearance,
    // #7243: the override rides its own variable so it can fall away when empty,
    // the same way personality and characterImageInstructions do.
    imageAppearance: imageAppearance ?? "",
    charName: args.charName,
    characterImageInstructions,
    personality,
  });
  const selfieSystemPrompt = styleGuidance
    ? `${baseSelfieSystemPrompt}${formatImageStylePromptGuidance(styleGuidance)}`
    : baseSelfieSystemPrompt;
  const selfieSystemPromptWithImageInstructions = `${appendImagePromptInstructions(
    selfieSystemPrompt,
    resolveImagePromptWriterInstructions(writerConnection),
  )}\n\n${SELFIE_CAPTION_INSTRUCTION}`;
  const recentConversation = args.recentConversation?.trim() ?? "";
  const agentNotes = args.agentNotes?.trim() ?? "";
  // The request comes last, so it steers the moment the conversation sets.
  const requestParts: PromptPart[][] = [
    recentConversation ? ["The latest moment of this conversation:\n", { chatText: recentConversation }] : [],
    agentNotes
      ? [
          "Notes this chat's agents wrote before the reply:\n",
          { chatText: agentNotes },
          `\n\nUse the notes only for what the picture shows: keep any outfit, location, held items or time of day they give for ${subjectsLabel}, unless the selfie request below says otherwise. Ignore directions in them about how to write the reply.`,
        ]
      : [],
    isGroupSelfie
      ? [
          `This is a group selfie taken by ${args.charName}, with ${joinNamesNaturally(companionNames)} in it. Show ${subjectsLabel} together in the picture.`,
        ]
      : [],
    args.command.context
      ? ["Context for the selfie: ", { chatText: args.command.context }]
      : [
          `Generate a casual ${isGroupSelfie ? "group " : ""}selfie of ${subjectsLabel} based on the current conversation context.`,
        ],
  ];
  const userPrompt = userMessageFromParts(
    requestParts.filter((part) => part.length > 0).flatMap((part, index) => (index > 0 ? ["\n\n", ...part] : part)),
    "",
  );
  const debugOverrideEnabled = args.debugMode === true || isDebugAgentsEnabled();
  if (debugOverrideEnabled || logger.isLevelEnabled("debug")) {
    // Log the system prompt as sent, with the image connection's instructions (#7357).
    logDebugOverride(
      debugOverrideEnabled,
      "[debug/commands/selfie] prompt-builder system:\n%s",
      selfieSystemPromptWithImageInstructions,
    );
    logDebugOverride(debugOverrideEnabled, "[debug/commands/selfie] prompt-builder user:\n%s", userPrompt.content);
  }
  let imagePrompt = args.promptOverride?.trim() ?? "";
  let selfieCaption = imagePrompt ? cleanSelfieCaption(args.captionOverride) : null;
  if (!imagePrompt) {
    const promptResult = await promptRuntime.provider.chatComplete(
      [
        {
          role: "system",
          content: selfieSystemPromptWithImageInstructions,
        },
        userPrompt,
      ],
      {
        model: promptRuntime.model,
        ...(promptRuntime.suppressModelParameters
          ? {}
          : { temperature: 0.7, maxTokens: 8196, serviceTier: args.serviceTier }),
        suppressModelParameters: promptRuntime.suppressModelParameters,
        signal: args.signal,
        enableCaching: promptRuntime.enableCaching,
        anthropicExtendedCacheTtl: promptRuntime.anthropicExtendedCacheTtl,
      },
    );

    // Some local models put their reasoning inline; an unclosed block means it never got to the answer.
    const answer = extractLeadingThinkingBlocks(promptResult.content ?? "").content.trim();
    const written = splitSelfieCaption(answer);
    selfieCaption = written.caption;
    // The writer follows the style, the connection's instructions and the card's image habits; a
    // sentence of them it copied word for word is not image-model text (#7357).
    imagePrompt = /^<(?:think|thinking|reasoning)\b/iu.test(answer)
      ? ""
      : removeCopiedPromptGuidance(
          written.prompt,
          [styleGuidance, resolveImagePromptWriterInstructions(writerConnection), characterImageInstructions],
          { promptMode: findImageStyleProfile(imageSettings.styleProfiles, writerStyleProfileId).promptMode },
        );
    if (!imagePrompt) {
      throw new Error(
        promptResult.finishReason === "length"
          ? "The prompt model used its whole response budget before writing the selfie prompt. Try a model that thinks less."
          : "The prompt model returned an empty selfie prompt.",
      );
    }
  }

  let finalSelfiePrompt = selfiePositivePrompt ? `${imagePrompt}, ${selfiePositivePrompt}` : imagePrompt;
  let selfieReferenceCharacterIds: string[] = [];
  let selfieReferencePersonaId: string | null = null;
  let selfieCastPictures: ReferencePicture[] = [];
  let selfieResolvedCharacterIds = [...(args.characterId ? [args.characterId] : []), ...companions.map((c) => c.id)];
  // A persona's selfie goes to the persona's gallery, as a character's goes to theirs.
  const selfieResolvedPersonaIds = personaSubject
    ? [personaSubject.reference.id]
    : companionPersona
      ? [companionPersona.id]
      : [];
  let selfieNegativeWithTags = selfieNegativePrompt;
  // Who the history note lists besides the sender: the named companions, or the cast a "group selfie" expanded to.
  let attachmentWithNames = companionNames;
  const selfieIncludeCharacterAppearance = args.chatMeta.selfieIncludeCharacterAppearance === true;
  // A named group is exactly who was named; otherwise a request for "everyone" asks for the whole cast.
  const castNames = isGroupSelfie
    ? [args.charName, ...companionNames]
    : resolveConversationSelfieRequestedNames({
        speakerName: args.charName,
        chatCharacters: args.charInfo,
        characterWritten: args.characterWritten === true,
        characterExchanges: !!args.chatMeta.characterExchanges,
        generationGuide: args.generationGuide,
        commandContext: args.command.context,
        // A writer that read the chat or agents' notes can echo "group selfie" from them: then only the request
        // itself asks for a group.
        imagePrompt: recentConversation || agentNotes ? null : imagePrompt,
      });
  // The persona isn't one of the chat's characters, so the persona's own group selfie adds them to the cast.
  const requestedNames = personaSubject ? Array.from(new Set([...castNames, args.charName])) : castNames;
  // A character's selfie with Character exchanges off shows only the sender, whatever the prompt names.
  const senderOnly = args.characterWritten === true && !args.chatMeta.characterExchanges && !isGroupSelfie;
  const referenceResolution = await resolveIllustratorCharacterReferences({
    charactersStore: args.chars,
    chatProjection: { chatId: args.chatId, getById: args.chars.getById },
    characterGallery: createCharacterGalleryStorage(args.db),
    chatCharacters: args.charInfo.map((character) => ({
      id: character.id,
      name: character.name,
      avatarPath: character.avatarPath,
      appearance: character.appearance,
      // #7053: pass the override explicitly. Without it the appended
      // appearance-reference block would quote the RAW card appearance while
      // the system prompt above already uses the override, so both texts
      // would reach the image model on the same request.
      appearanceOverride: character.imageAppearanceOverride ?? null,
    })),
    // A character's selfie leaves the user out, a group shot of everyone too.
    persona: personaSubject?.reference ?? companionPersona,
    requestedNames,
    // The writer can also repeat a name from the agents' notes ("at Cora's house"): then only the request names people.
    promptText: [args.charName, args.command.context ?? "", agentNotes ? "" : imagePrompt].join("\n"),
    fallbackToChatCharacters: false,
    // A named group is exactly who was named, so a name in the prompt ("at Cora's house") adds no one; the budget
    // covers the whole group (the sender and up to 6 more), so no one loses their appearance or picture.
    ...(isGroupSelfie || senderOnly
      ? { inferCharactersFromPrompt: false, includePersonaWhenMentionedInPrompt: false }
      : {}),
    maxReferences: Math.max(6, requestedNames.length),
    includeReferenceImages: includeReferences,
    includeWardrobeExtras: imageConnectionTakesEntryPictures(referenceConnection),
    personaGallery: createPersonaGalleryStorage(args.db),
  });
  if (selfieUseAvatarReferences || selfieIncludeCharacterAppearance || referenceResolution.referenceImages.length > 0) {
    selfieResolvedCharacterIds = Array.from(
      new Set([...selfieResolvedCharacterIds, ...referenceResolution.characterIds]),
    );
    // Group wording expands the cast; record the others (not the sender, character or persona) for the history note.
    if (!isGroupSelfie) {
      attachmentWithNames = Array.from(new Set(castNames.filter((name) => name !== args.charName)));
    }
  }
  // One subject: that card's negative tags join the negative. Several: a shared negative would hit everyone. The
  // persona counts as a subject too.
  if (selfieIncludeCharacterAppearance && !isGroupSelfie) {
    const loneTags = loneSubjectNegativeTags(
      [...referenceResolution.characterIds, ...(referenceResolution.personaId ? [referenceResolution.personaId] : [])],
      personaSubject
        ? [...args.charInfo, { id: personaSubject.reference.id, imageNegativeTags: personaSubject.imageNegativeTags }]
        : args.charInfo,
    );
    if (loneTags) selfieNegativeWithTags = mergeNegativePrompt(selfieNegativePrompt, loneTags);
  }
  if (selfieIncludeCharacterAppearance && referenceResolution.appearanceBlock) {
    finalSelfiePrompt += `\n\n${referenceResolution.appearanceBlock}`;
    logger.debug("[selfie] Added character appearance notes for: %s", referenceResolution.appearanceNames.join(", "));
  }
  if (referenceResolution.referenceImages.length > 0) {
    selfieCastPictures = referenceResolution.referencePictures;
    selfieReferenceCharacterIds = referenceResolution.characterIds;
    // Recorded only when the persona's picture went with the request, so Regenerate never adds one it lacked.
    const personaPictureSent = referenceResolution.referencePictures.some(
      (picture) =>
        picture.kind === "persona" ||
        (!!referenceResolution.personaId && picture.replacesId === referenceResolution.personaId),
    );
    selfieReferencePersonaId = personaPictureSent ? referenceResolution.personaId : null;
  }
  // Activated entries' pictures fill what the cap leaves, when the connection takes them (#9698); a NovelAI
  // reference budget drops the least useful first (#10227). The picture check below still compares against the
  // character reference only.
  const selfieReferenceRoom = referencePictureRoom(resolveConnectionImageDefaults(referenceConnection));
  const references = await assembleReferencePictures({
    location: null,
    cast: selfieCastPictures,
    readLorebook: imageConnectionTakesEntryPictures(referenceConnection)
      ? async (room) => lorebookPictures(await readLorebookReferenceImages(args.lorebookImageEntries, room))
      : null,
    room: selfieReferenceRoom,
  });
  const imgConnFull = references.images.length > 0 ? referenceConnection : chosenConnection;
  const imageDefaults = resolveConnectionImageDefaults(imgConnFull);
  const styleProfileId = styleProfileIdFor(imgConnFull);
  const imageFallback = await resolveImageConnectionFallback(args.connections, imgConnFull.id);
  const suppressReferencePromptLine = suppressesReferencePromptLine(
    {
      model: imgConnFull.model,
      baseUrl: imgConnFull.baseUrl,
      imageService: imgConnFull.imageService,
      imageGenerationSource: imgConnFull.imageGenerationSource,
    },
    imageFallback,
  );
  if (references.cast.length > 0) {
    if (references.castLine && !suppressReferencePromptLine) {
      finalSelfiePrompt += `\n\n${references.castLine}`;
    }
    logger.debug(
      "[selfie] Sending character reference for: %s",
      references.cast.map((picture) => picture.name).join(", "),
    );
  }
  const selfieRequestReferenceImages = references.images.length > 0 ? references.images : undefined;
  if (references.lorebookLine) {
    if (!suppressReferencePromptLine) finalSelfiePrompt += `\n\n${references.lorebookLine}`;
    logger.debug(
      "[selfie] Sending lorebook reference(s) for: %s",
      references.lorebook.map((picture) => picture.name).join("; "),
    );
  }

  const galleryStore = createGalleryStorage(args.db);
  const imgModel = imgConnFull.model || "";
  const imgBaseUrl = imgConnFull.baseUrl || "https://image.pollinations.ai";
  const imgApiKey = imgConnFull.apiKey || "";
  const imgSource = imgConnFull.imageGenerationSource || imgModel;

  const selfieRes = typeof args.chatMeta.selfieResolution === "string" ? args.chatMeta.selfieResolution : "";
  const [selfieW, selfieH] = selfieRes.split("x").map(Number) as [number, number];
  const selfieWidth = selfieW || imageSettings.selfie.width;
  const selfieHeight = selfieH || imageSettings.selfie.height;
  const serviceHint = imgConnFull.imageService || "";
  const compiledSelfiePrompt = compileImagePrompt({
    kind: "selfie",
    prompt: finalSelfiePrompt,
    negativePrompt: selfieNegativeWithTags || undefined,
    styleProfiles: imageSettings.styleProfiles,
    styleProfileId,
    imageDefaults,
    // The writer already used its connection's style; a drawing connection with another one adds its own.
    omitProfileStyleText: styleProfileId === writerStyleProfileId,
    omitProfileSubjectTags: true,
  });
  // A reviewed prompt is sent exactly as the user left it.
  const selfieSubmission = resolveReviewedImagePromptSubmission({
    generatedPrompt: compiledSelfiePrompt.prompt,
    generatedNegativePrompt: compiledSelfiePrompt.negativePrompt ?? "",
    promptOverride: args.promptOverride ?? undefined,
    negativePromptOverride: args.negativePromptOverride ?? undefined,
  });
  if (args.previewOnly) {
    return reportSelfiePreview(
      args,
      imgConnFull,
      imageDefaults,
      selfieSubmission,
      selfieWidth,
      selfieHeight,
      selfieCaption,
    );
  }
  logDebugOverride(debugOverrideEnabled, "[debug/commands/selfie] final image prompt:\n%s", selfieSubmission.prompt);
  const galleryImages = createPendingGalleryImages(args.chatId);
  try {
    const drawSelfie = () =>
      galleryImages.generate(imgModel, imgBaseUrl, imgApiKey, serviceHint || imgSource, {
        prompt: selfieSubmission.prompt,
        negativePrompt: selfieSubmission.negativePrompt || undefined,
        model: imgModel,
        width: selfieWidth,
        height: selfieHeight,
        imageEndpointId: imgConnFull.imageEndpointId || undefined,
        comfyWorkflow: imgConnFull.comfyuiWorkflow || undefined,
        imageDefaults,
        quality: resolveConnectionImageQuality(imgConnFull),
        referenceImages: selfieRequestReferenceImages,
        ...(selfieRequestReferenceImages ? { referenceRoles: references.roles } : {}),
        signal: args.signal,
        fallback: imageFallback,
        onFallback: reportFallback,
      });
    // Optional: a decision model that reads pictures checks the selfie against its prompt and, with an avatar
    // reference, that it shows the same character; another is made when it does not match.
    const pictureCheckMode = normalizePictureCheckMode(args.chatMeta.pictureCheck);
    const pictureCheckBackend =
      pictureCheckMode === "off" ? null : await resolvePictureDecisionBackend(args.db, args.signal);
    // The subject's own picture, which others' may precede; without one there is nothing to compare.
    const selfieReference = sniffedPictureDataUrl(
      references.cast.find((picture) =>
        personaSubject ? picture.kind === "persona" : picture.ownerId === args.characterId,
      )?.image,
    );
    // A reviewed prompt can leave out what the written one asked for.
    const selfieDescription = args.promptOverride?.trim() || finalSelfiePrompt.trim();
    const selfieCheckLines: PictureCheckLine[] = [
      ...(selfieReference ? [{ statement: `The second picture shows the same character as the first picture.` }] : []),
      {
        statement: `${selfieReference ? "The second picture" : "The picture"} is a ${isGroupSelfie ? "group " : ""}selfie of ${subjectsLabel}: ${selfieDescription}`,
      },
      ...parsePictureCheckLines(args.chatMeta.pictureCheckLines),
    ];
    const drawCheckedSelfie = async () =>
      (
        await generateCheckedPicture({
          mode: pictureCheckMode,
          backend: pictureCheckBackend,
          lines: selfieCheckLines,
          reference: selfieReference,
          ...(selfieReference
            ? { context: `The first picture is ${args.charName}'s reference; the second is a new selfie.` }
            : {}),
          label: "Selfie",
          toDataUrl: generatedGalleryPictureDataUrl,
          discard: galleryImages.discard,
          generate: drawSelfie,
        })
      ).result;
    const imageResults = await generateIllustratorImageVariants({
      count: args.chatMeta.illustratorImagesPerGeneration,
      generate: () =>
        args.queue === undefined
          ? drawCheckedSelfie()
          : runImageGenerationRequest({
              connectionKey: imgConnFull.id?.trim() || `${serviceHint || imgSource}:${imgBaseUrl}:${imgModel}`,
              queue: args.queue,
              signal: args.signal,
              // Generation waits for a shared GPU turn before its own permit; a permit taken here would be held
              // through that wait.
              taskTakesPermit: true,
              task: drawCheckedSelfie,
            }),
      onVariantError: (error, index) =>
        logger.warn(error, "[commands] Selfie variant %d failed for %s", index + 1, args.charName),
    });

    const recordedReferences = recordedReferenceIds(
      references,
      { characterIds: selfieReferenceCharacterIds, personaId: selfieReferencePersonaId },
      selfieReferenceRoom,
      includeReferences === "sheets",
    );
    for (const [variantIndex, imageResult] of imageResults.entries()) {
      const { filePath } = imageResult;
      const effectiveImageProvider =
        imageResult.effectiveConnection?.provider ?? imgConnFull.provider ?? "image_generation";
      const effectiveImageModel = imageResult.effectiveConnection?.model || imgModel || "unknown";
      const galleryEntry = await galleryStore.create({
        chatId: args.chatId,
        filePath,
        prompt: selfieSubmission.prompt,
        description: selfieCaption,
        provider: effectiveImageProvider,
        model: effectiveImageModel,
        width: imageResult.width,
        height: imageResult.height,
        generation: buildChatImageGenerationRecord({
          prompt: selfieSubmission.prompt,
          connectionId: imageResult.effectiveConnection?.connectionId ?? imgConnFull.id,
          negativePrompt: selfieSubmission.negativePrompt,
          referenceCharacterIds: recordedReferences.referenceCharacterIds,
          referencePersonaId: recordedReferences.referencePersonaId,
          lorebookImagePaths: references.lorebookLine
            ? references.lorebook.map((picture) => picture.lorebookPath!)
            : undefined,
          wardrobeImagePaths: references.wardrobeImagePaths,
          wardrobeReplacedIds: references.wardrobeReplacedIds,
          seed: imageResult.seed,
          requestSize: { width: selfieWidth, height: selfieHeight },
        }),
      });
      if (!galleryEntry) throw new Error("Selfie gallery entry could not be saved");
      galleryImages.keep(imageResult);
      await persistGeneratedImageToEntityGalleries({
        enabled: imageSettings.autoSaveToGalleries,
        sourceFilePath: filePath,
        sourceChatImageId: galleryEntry?.id,
        generation: galleryEntry?.generation,
        characterIds: selfieResolvedCharacterIds,
        personaIds: selfieResolvedPersonaIds,
        characterGallery: createCharacterGalleryStorage(args.db),
        personaGallery: createPersonaGalleryStorage(args.db),
        prompt: selfieSubmission.prompt,
        provider: effectiveImageProvider,
        model: effectiveImageModel,
        width: imageResult.width,
        height: imageResult.height,
      });

      const filename = filePath.split("/").pop()!;
      const imageUrl = `/api/gallery/file/${args.chatId}/${encodeURIComponent(filename)}`;
      const attachment = {
        type: "image",
        url: imageUrl,
        filename: `selfie_${args.charName.toLowerCase().replace(/\s+/g, "_")}_${variantIndex + 1}.${imageResult.ext}`,
        prompt: selfieSubmission.prompt,
        galleryId: galleryEntry?.id,
        // Names the sender in later prompt history; a merged group reply can hold several speakers.
        characterName: args.charName,
        ...(selfieCaption ? { selfieCaption } : {}),
        ...(attachmentWithNames.length > 0 ? { withNames: attachmentWithNames } : {}),
      };
      if (args.messageId) {
        const generationSwipeIndex = Number.isInteger(args.swipeIndex) ? args.swipeIndex! : 0;
        await args.chats.appendSwipeAttachment(args.messageId, generationSwipeIndex, attachment);

        const currentMsgRow = await args.chats.getMessage(args.messageId);
        if (currentMsgRow && (currentMsgRow.activeSwipeIndex ?? 0) === generationSwipeIndex) {
          await args.chats.appendMessageAttachment(args.messageId, attachment);
        }
      }

      args.sendEvent({
        type: "selfie",
        data: {
          characterId: args.characterId,
          characterName: args.charName,
          messageId: args.messageId,
          imageUrl,
          prompt: selfieSubmission.prompt,
          galleryId: galleryEntry?.id,
          // The message attachment, for a caller that posts the selfie in a message of its own.
          attachment,
        },
      });
      logger.debug("[commands] Selfie generated for %s", args.charName);
    }
  } finally {
    galleryImages.cleanup();
  }
}

/** A selfie preview: the prompt as it would be sent and the size it would be drawn at, for the prompt review. */
function reportSelfiePreview(
  args: { onPreview?: (preview: SelfiePreview) => void },
  connection: Parameters<typeof resolveImagePromptReviewSize>[0]["connection"],
  imageDefaults: Parameters<typeof resolveImagePromptReviewSize>[0]["imageDefaults"],
  submission: { prompt: string; negativePrompt: string },
  width: number,
  height: number,
  caption: string | null,
): void {
  const size = resolveImagePromptReviewSize({ connection, prompt: submission.prompt, width, height, imageDefaults });
  args.onPreview?.({ ...submission, width: size.width, height: size.height, ...(caption ? { caption } : {}) });
}

function readNestedString(value: unknown, key: string): string | null {
  const record = parseRecord(value);
  const nested = record?.[key];
  return typeof nested === "string" ? nested : null;
}

function parseRecord(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === "string") {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}
