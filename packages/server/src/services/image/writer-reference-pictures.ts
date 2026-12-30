/**
 * Writer reference pictures.
 *
 * When the image connection drops reference pictures (NovelAI before V4.5, and every backend the support table
 * marks false), the Illustrator's prompt writer gets them instead, with a user-editable instruction that says what to
 * carry over (art style, the character's look, or both). A writer cannot match a model that takes the picture,
 * but it can turn what it sees into prompt words instead of losing the reference entirely.
 */
import {
  DEFAULT_WRITER_REFERENCE_INSTRUCTION,
  modelReadsImages,
  readWriterReferenceSettings,
  resolveImageBackend,
  resolveReferencePictureTarget,
  routeReferencePictures,
  bytesToBase64,
} from "@marinara-engine/shared";
import { avatarImageService } from "../avatars/generation/generation-context.js";
import {
  imageConnectionSendsStylePicture,
  imageConnectionTakesReferencePicture,
  likenessPictureLimit,
} from "./image-generation.js";
import { resolveConnectionImageDefaults } from "./image-generation-defaults.js";
import {
  assembleReferencePictures,
  referencePictureRoom,
  type AssembledReferencePictures,
} from "./reference-budget.js";
import {
  resolveIllustratorCharacterReferences,
  type ReferencePictureInclusion,
  type IllustratorChatCharacterReference,
  type IllustratorPersonaReference,
} from "./illustrator-references.js";
import { logger } from "../../lib/logger.js";
import { readLorebookReferenceImages, type LorebookImageEntry } from "../generation/lorebook-image-prompt.js";
import {
  resolveImageConnectionFallback,
  resolveReferenceImageConnection,
} from "../generation/media-connection-fallback.js";
import type { BaseLLMProvider, ChatMessage } from "../llm/base-provider.js";
import { withLorebookImageCompatibility } from "../llm/lorebook-image-provider.js";
import { getSharp } from "../../utils/sharp.js";
import { isAllowedImageBuffer } from "../../utils/security.js";

/** Pictures prepared for the writer, set on the agent context by the generate route. */
export const WRITER_REFERENCE_MEMORY_KEY = "_writerReferencePictures";
/** Names from `[illustrate: characters="…"]`, so the writer gets exactly those cards. */
export const WRITER_REFERENCE_NAMES_MEMORY_KEY = "_writerReferenceNames";
/** What the image model gets as pictures (`ImageModelPictures`), so the writer leaves it out of the prompt. */
export const IMAGE_MODEL_PICTURES_MEMORY_KEY = "_imageModelPictures";

export const WRITER_REFERENCE_MAX_PICTURES = 4;
const WRITER_REFERENCE_MAX_SIDE = 1568;
const WRITER_REFERENCE_JPEG_QUALITY = 88;

export interface WriterReferencePicture {
  label: string;
  dataUrl: string;
}

export interface WriterReferencePayload {
  instruction: string;
  pictures: WriterReferencePicture[];
}

/** Knowledge Retrieval file pages whose text says too little, sent to the agent as pictures (same shape). */
export const KNOWLEDGE_PAGE_PICTURES_MEMORY_KEY = "_knowledgePagePictures";

export function readWriterReferencePayload(
  memory: Record<string, unknown>,
  key: string = WRITER_REFERENCE_MEMORY_KEY,
): WriterReferencePayload | null {
  const value = memory[key] as Partial<WriterReferencePayload> | undefined;
  if (!value || !Array.isArray(value.pictures) || value.pictures.length === 0) return null;
  const pictures = value.pictures.filter(
    (picture): picture is WriterReferencePicture =>
      !!picture && typeof picture.dataUrl === "string" && typeof picture.label === "string",
  );
  if (pictures.length === 0) return null;
  return {
    instruction: typeof value.instruction === "string" ? value.instruction : DEFAULT_WRITER_REFERENCE_INSTRUCTION,
    pictures,
  };
}

/** Shrinks a reference inside 1568 px as JPEG q88, so four sheets don't cost more than the illustration. */
export async function prepareWriterReferencePicture(input: string): Promise<string | null> {
  const base64 = input.startsWith("data:") ? input.slice(input.indexOf(",") + 1) : input;
  if (!base64) return null;
  const buffer = Buffer.from(base64, "base64");
  const validated = isAllowedImageBuffer(buffer);
  if (!validated) return null;
  const sharp = await getSharp();
  if (sharp) {
    try {
      const out = await sharp(buffer)
        .rotate()
        .resize({
          width: WRITER_REFERENCE_MAX_SIDE,
          height: WRITER_REFERENCE_MAX_SIDE,
          fit: "inside",
          withoutEnlargement: true,
        })
        .jpeg({ quality: WRITER_REFERENCE_JPEG_QUALITY })
        .toBuffer();
      return `data:image/jpeg;base64,${bytesToBase64(out)}`;
    } catch (error) {
      logger.warn(error, "[writer-references] Could not shrink a reference picture; sending it as it is");
    }
  }
  return `data:${validated.mimeType};base64,${base64}`;
}

/** Labels each picture by number, like the emoji-vision legend, so the writer can match pictures to names. */
export function buildWriterReferenceBlock(payload: WriterReferencePayload): string {
  return [
    "<reference_pictures>",
    payload.instruction,
    ...payload.pictures.map((picture, index) => `Picture ${index + 1}: ${picture.label}`),
    "If no pictures are attached, ignore this block.",
    "</reference_pictures>",
  ].join("\n");
}

/** Adds the block and the pictures to the last user message (several providers refuse images in system blocks). */
export function attachWriterReferencePictures(messages: ChatMessage[], payload: WriterReferencePayload): ChatMessage[] {
  const block = buildWriterReferenceBlock(payload);
  const images = payload.pictures.map((picture) => picture.dataUrl);
  const next = [...messages];
  const lastIndex = next.map((message) => message.role).lastIndexOf("user");
  if (lastIndex === -1) {
    next.push({ role: "user", content: block, images, contextKind: "prompt" });
    return next;
  }
  const last = next[lastIndex]!;
  next[lastIndex] = {
    ...last,
    content: `${last.content}\n\n${block}`,
    images: [...(last.images ?? []), ...images],
  };
  return next;
}

/** Writers that refused pictures, per connection + model, until the server restarts (Slurp's approach). */
const rejectedWriters = new Set<string>();

export function writerVisionKey(connectionId: string | null | undefined, model: string): string {
  return `${connectionId ?? "chat"}::${model}`;
}

export function writerRejectsPictures(key: string): boolean {
  return rejectedWriters.has(key);
}

/**
 * Try first, fail gracefully, remember: the writer gets the pictures; if its model refuses image input, the call
 * is retried once without them and the refusal is remembered for this connection and model.
 */
export function withWriterReferenceFallback(
  provider: BaseLLMProvider,
  payload: WriterReferencePayload,
  key: string,
): BaseLLMProvider {
  return withLorebookImageCompatibility(provider, new Set(payload.pictures.map((picture) => picture.dataUrl)), () => {
    if (rejectedWriters.has(key)) return;
    rejectedWriters.add(key);
    logger.info(
      "[writer-references] The prompt writer (%s) refused reference pictures; retried without them and remembered",
      key,
    );
  });
}

/**
 * Writer reference pictures (V-102 Fallback A) on one prompt writer call: when the memory carries
 * pictures (the image connection drops them, so the writer sees them), attaches them, wraps the
 * provider in the refusal fallback and logs the attach. Unchanged when there are none.
 */
export function withWriterReferencePictures(
  messages: ChatMessage[],
  provider: BaseLLMProvider,
  memory: Record<string, unknown>,
  visionKey: string,
  logLabel: string,
): { messages: ChatMessage[]; provider: BaseLLMProvider } {
  const payload = readWriterReferencePayload(memory);
  if (!payload) return { messages, provider };
  logWriterReferenceAttach(logLabel, payload);
  return {
    messages: attachWriterReferencePictures(messages, payload),
    provider: withWriterReferenceFallback(provider, payload, visionKey),
  };
}

/** One line per request that carries pictures; a writer that refuses them logs its own line (withWriterReferenceFallback). */
export function logWriterReferenceAttach(where: string, payload: WriterReferencePayload): void {
  const bytes = payload.pictures.reduce(
    (sum, picture) => sum + Math.floor(((picture.dataUrl.length - picture.dataUrl.indexOf(",") - 1) * 3) / 4),
    0,
  );
  logger.info(
    "[writer-references] %s: sending %d picture(s), %d KB (%s); a refusal is logged separately",
    where,
    payload.pictures.length,
    Math.round(bytes / 1024),
    payload.pictures.map((picture) => picture.label).join(", "),
  );
}

type AvatarConnection = Parameters<typeof avatarImageService>[0];
/** What the routing reads from an image connection; the API key is not needed, so a keyless row will do. */
export type ImageConnectionLike = Pick<AvatarConnection, "model" | "baseUrl" | "imageService" | "comfyuiWorkflow">;

/** Empty fields read as unset, so a connection row will do. */
type ImageConnectionFields = Partial<Record<keyof ImageConnectionLike, string | null>>;

/** Whether the image connection sends reference pictures to its model at all. */
export function imageConnectionTakesReferences(imageConnection: ImageConnectionFields): boolean {
  return imageConnectionTakesReferencePicture(avatarImageService(imageConnection as AvatarConnection));
}

/** Services that use only the first reference picture, as the start of image to image (Draw Things is automatic1111). */
const START_PICTURE_BACKENDS = new Set(["arli", "stability", "automatic1111"]);

/**
 * Whether lorebook entry pictures go to the image connection (#9698): only one that takes them as references. A
 * service in START_PICTURE_BACKENDS would draw over the entry's picture instead.
 */
export function imageConnectionTakesEntryPictures(imageConnection: ImageConnectionFields): boolean {
  const connection = avatarImageService(imageConnection as AvatarConnection);
  return (
    imageConnectionTakesReferencePicture(connection) &&
    !START_PICTURE_BACKENDS.has(
      resolveImageBackend(connection.source, connection.baseUrl, connection.serviceHint, connection.model),
    )
  );
}

/**
 * The writer's pictures for one Illustrator run, or null with a log line saying why not. Shared by the chat
 * pipeline, `[illustrate:]`, the retry route and the Gallery's illustrate button, so they all route alike.
 * Follows the effective "Send avatar references" (images: the chat override wins, then the agent's; off, only
 * character sheets whose card sends them) and the "Reference pictures go to" target.
 */
type CollectWriterReferenceArgs = {
  agentSettings: Record<string, unknown> | null | undefined;
  chatMeta: Record<string, unknown>;
  imageConnection: ImageConnectionLike;
  writer: { visionKey: string; connectionId: string; imageInput: string | null | undefined };
  /** Card names from `[illustrate: characters="…"]`; empty means the chat's active cast and persona. */
  namedCards: readonly string[];
  cast: { chatCharacters: IllustratorChatCharacterReference[]; persona: IllustratorPersonaReference | null };
  references: Pick<
    Parameters<typeof resolveIllustratorCharacterReferences>[0],
    "charactersStore" | "chatScope" | "chatProjection" | "characterGallery" | "personaGallery"
  >;
  /**
   * The activated lorebook entries with pictures (#10096). Their pictures fill what the cast leaves, so a target that
   * holds them back from the image model ("Prompt writer", or "Automatic" without references) sends them here.
   */
  lorebookImageEntries?: () => Promise<readonly LorebookImageEntry[] | null | undefined>;
};

/** Never fails the run: pictures that can't be read leave the writer without them (a cancel still cancels). */
export async function collectWriterReferencePictures(
  args: CollectWriterReferenceArgs,
): Promise<WriterReferencePayload | null> {
  try {
    return await collectWriterReferencePicturesOrThrow(args);
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    logger.warn(error, "[writer-references] Could not prepare reference pictures; the writer runs without them");
    return null;
  }
}

/** Whose pictures a run may use: the named cards, else the chat's active characters and the persona. */
function referenceCast(args: Pick<CollectWriterReferenceArgs, "chatMeta" | "cast" | "namedCards">) {
  const inactiveIds = new Set(
    Array.isArray(args.chatMeta.inactiveCharacterIds) ? (args.chatMeta.inactiveCharacterIds as unknown[]) : [],
  );
  const activeCharacters = args.cast.chatCharacters.filter((character) => !inactiveIds.has(character.id));
  const everyone = [...activeCharacters, ...(args.cast.persona ? [args.cast.persona] : [])];
  const namedCards = args.namedCards.filter((name) => name.trim().length > 0);
  return {
    activeCharacters,
    everyone,
    namedCards,
    requestedNames: namedCards.length ? namedCards : everyone.map((person) => person.name),
  };
}

async function collectWriterReferencePicturesOrThrow(
  args: CollectWriterReferenceArgs,
): Promise<WriterReferencePayload | null> {
  const avatarReferencesOn = illustratorAvatarReferencesOn(args.chatMeta, args.agentSettings);
  // Off, a run without a sheet has nothing to skip, so its reasons are only for debugging.
  const logSkip = avatarReferencesOn ? logger.info.bind(logger) : logger.debug.bind(logger);
  const target = resolveReferencePictureTarget(args.chatMeta.illustratorReferencePictureTarget, args.agentSettings);
  const takesReferences = imageConnectionTakesReferences(args.imageConnection);
  if (!routeReferencePictures(target, takesReferences).toWriter) {
    if (target === "auto") logSkip("[writer-references] Skipped: the image connection takes reference pictures itself");
    return null;
  }
  const readsImages = modelReadsImages({ id: args.writer.connectionId, imageInput: args.writer.imageInput });
  if (readsImages === false || writerRejectsPictures(args.writer.visionKey)) {
    logSkip("[writer-references] Skipped: the Illustrator's writer (%s) does not read images", args.writer.visionKey);
    return null;
  }
  const { activeCharacters, requestedNames } = referenceCast(args);
  const resolution = await resolveIllustratorCharacterReferences({
    ...args.references,
    chatCharacters: activeCharacters,
    persona: args.cast.persona,
    requestedNames,
    promptText: "",
    fallbackToChatCharacters: false,
    includeReferenceImages: avatarReferencesOn || "sheets",
    includePersonaWhenMentionedInPrompt: false,
    maxReferences: WRITER_REFERENCE_MAX_PICTURES,
  });
  const pictures: WriterReferencePicture[] = [];
  for (const [index, image] of resolution.referenceImages.entries()) {
    if (pictures.length >= WRITER_REFERENCE_MAX_PICTURES) break;
    const dataUrl = await prepareWriterReferencePicture(image);
    if (dataUrl) pictures.push({ label: resolution.referenceNames[index] ?? "reference", dataUrl });
  }
  const room = WRITER_REFERENCE_MAX_PICTURES - pictures.length;
  // With avatar references off, lorebook pictures go to the image model, whatever the target.
  if (room > 0 && avatarReferencesOn && args.lorebookImageEntries) {
    const lorebook = await readLorebookReferenceImages((await args.lorebookImageEntries()) ?? [], room);
    for (const [index, image] of lorebook.images.entries()) {
      const dataUrl = await prepareWriterReferencePicture(image);
      if (dataUrl) pictures.push({ label: lorebook.labels[index] ?? "lorebook reference", dataUrl });
    }
  }
  if (pictures.length === 0) {
    logSkip("[writer-references] Skipped: no reference pictures for %s", requestedNames.join(", ") || "the cast");
    return null;
  }
  return { instruction: readWriterReferenceSettings(args.agentSettings).instruction, pictures };
}

/** Card names a `[illustrate: characters="…"]` command left in the agent memory. */
export function readWriterReferenceNames(memory: Record<string, unknown>): string[] {
  const names = memory[WRITER_REFERENCE_NAMES_MEMORY_KEY];
  return Array.isArray(names) ? names.filter((name): name is string => typeof name === "string") : [];
}

/** The effective "Send Avatar References" for images: the chat's own setting, else the agent's. */
function illustratorAvatarReferencesOn(
  chatMeta: Record<string, unknown>,
  agentSettings: Record<string, unknown> | null | undefined,
): boolean {
  return typeof chatMeta.illustratorUseAvatarReferences === "boolean"
    ? chatMeta.illustratorUseAvatarReferences
    : agentSettings?.useAvatarReferences === true;
}

/**
 * What an illustration's request sends of its cast, for every way one is made: all their pictures with "Send Avatar
 * References" on, else the sheets of cards that send theirs (#11975). `include` is false when the image model gets
 * none at all ("Prompt writer", or "Automatic" on a connection that can't take them). A custom image agent has only
 * its own switch (`usesChatSettings` false).
 */
export function illustratorReferencePictures(args: {
  chatMeta: Record<string, unknown>;
  agentSettings: Record<string, unknown> | null | undefined;
  imageConnection: ImageConnectionLike;
  usesChatSettings?: boolean;
}): { avatarReferencesOn: boolean; imageModelGetsReferences: boolean; include: ReferencePictureInclusion } {
  const chatMeta = args.usesChatSettings === false ? {} : args.chatMeta;
  const avatarReferencesOn = illustratorAvatarReferencesOn(chatMeta, args.agentSettings);
  const imageModelGetsReferences =
    args.usesChatSettings === false ||
    imageModelGetsReferencePictures(chatMeta, args.agentSettings, args.imageConnection);
  return {
    avatarReferencesOn,
    imageModelGetsReferences,
    include: imageModelGetsReferences && (avatarReferencesOn || "sheets"),
  };
}

/**
 * The image connection a prompt writer writes for, before it is known who is in the picture: the one that draws with
 * references while this request's reference pictures are switched on, else the request's own (#12129).
 */
export async function resolveWriterImageConnection<
  T extends ImageConnectionLike & Parameters<typeof resolveReferenceImageConnection>[1],
>(args: {
  connections: Parameters<typeof resolveReferenceImageConnection>[0];
  imageConnection: T;
  chatMeta: Record<string, unknown>;
  agentSettings: Record<string, unknown> | null | undefined;
  usesChatSettings?: boolean;
}): Promise<T> {
  const imageConnection = await resolveReferenceImageConnection(args.connections, args.imageConnection);
  const { avatarReferencesOn, imageModelGetsReferences } = illustratorReferencePictures({ ...args, imageConnection });
  return avatarReferencesOn && imageModelGetsReferences ? imageConnection : args.imageConnection;
}

/** Whether the style a writer wrote for one connection fits the one that draws. A chat's own Style Profile covers both. */
export function writtenStyleApplies(
  chatStyleProfileId: string | null | undefined,
  writtenFor: ImageDefaultsConnection,
  drawing: ImageDefaultsConnection,
): boolean {
  const ownProfile = (connection: ImageDefaultsConnection) =>
    resolveConnectionImageDefaults(connection)?.styleProfileId || null;
  return !!chatStyleProfileId || ownProfile(writtenFor) === ownProfile(drawing);
}

/**
 * Whether the image model still gets the avatar references once the writer may have them: not for "Prompt writer",
 * nor for "Automatic" when the image connection cannot take them.
 */
function imageModelGetsReferencePictures(
  chatMeta: Record<string, unknown>,
  agentSettings: Record<string, unknown> | null | undefined,
  imageConnection: ImageConnectionLike,
): boolean {
  const target = resolveReferencePictureTarget(chatMeta.illustratorReferencePictureTarget, agentSettings);
  return routeReferencePictures(target, imageConnectionTakesReferences(imageConnection)).toImageModel;
}

/** What the image model is sent itself (#11992). The writer can't know, and makes up looks that go against it. */
export interface ImageModelPictures {
  /** Whose likeness the model gets from a picture. */
  names: string[];
  /** The connection's NovelAI style picture goes along, with or without people. */
  stylePicture: boolean;
}

type ImageDefaultsConnection = Parameters<typeof resolveConnectionImageDefaults>[0];
type ImageFallback = Awaited<ReturnType<typeof resolveImageConnectionFallback>>;

/**
 * What both the image connection and its fallback do with pictures, since either draws from the same prompt: how many
 * of a request's first pictures show who is who, and whether a style picture goes along. One that takes none would draw
 * a stranger from a prompt without looks.
 */
export function imageModelPictureSupport(
  imageConnection: ImageConnectionLike & ImageDefaultsConnection,
  fallback: ImageFallback,
): { likenesses: number; stylePicture: boolean } {
  const requests = [
    {
      service: avatarImageService(imageConnection as AvatarConnection),
      defaults: resolveConnectionImageDefaults(imageConnection),
    },
    ...(fallback ? [{ service: fallback, defaults: fallback.imageDefaults }] : []),
  ];
  return {
    likenesses: Math.min(
      ...requests.flatMap(({ service, defaults }) => [
        likenessPictureLimit(service),
        referencePictureRoom(defaults) ?? Infinity,
      ]),
    ),
    stylePicture: requests.every(({ service, defaults }) => imageConnectionSendsStylePicture(service, defaults)),
  };
}

type PicturedPerson = { id: string | null; name: string };

/** The people a request's kept pictures show, among those its first `likenesses` pictures reach. */
export function picturedPeople(
  references: Pick<AssembledReferencePictures, "cast" | "locationKept">,
  likenesses: number,
  people: { characters: readonly PicturedPerson[]; persona: PicturedPerson | null },
): PicturedPerson[] {
  return references.cast.slice(0, Math.max(0, likenesses - (references.locationKept ? 1 : 0))).flatMap((picture) => {
    if (picture.kind === "persona") return people.persona ?? [];
    return (picture.kind === "requested" && people.characters.find((one) => one.id === picture.ownerId)) || [];
  });
}

/** What to call the people a request's pictures show. A name two people share would also cover the one without. */
export function namesOfPictured(pictured: readonly PicturedPerson[], everyone: readonly PicturedPerson[]): string[] {
  const unpictured = new Set(
    everyone.filter((person) => !pictured.includes(person)).map((person) => person.name.trim().toLowerCase()),
  );
  return pictured.map((person) => person.name.trim()).filter((name) => name && !unpictured.has(name.toLowerCase()));
}

type IllustratorPictureArgs = CollectWriterReferenceArgs & {
  imageConnection: ImageConnectionLike &
    ImageDefaultsConnection &
    Parameters<typeof resolveReferenceImageConnection>[1];
  connections: Parameters<typeof resolveImageConnectionFallback>[0] &
    Parameters<typeof resolveReferenceImageConnection>[0];
  /** Only the named cards are in the picture; else the others the scene mentions may take a slot before them. */
  onlyNamedCards?: boolean;
  /** The story is at a Maps location, whose picture may take the first slot. */
  mapsLocation: boolean;
  /** The prompt also makes a clip that doesn't start from the picture, so it has to describe everyone itself. */
  describesClip: boolean;
};

/**
 * The agent memory one Illustrator run's writer reads its pictures from: those it sees itself, else what the image
 * model gets. Never both: a writer that sees the pictures is asked to put them into words.
 */
export async function collectIllustratorPictureMemory(
  request: IllustratorPictureArgs,
): Promise<Record<string, unknown>> {
  // Every reference picture goes to the connection that draws with them, so its rules decide what is left to the writer.
  const args = {
    ...request,
    imageConnection: await resolveReferenceImageConnection(request.connections, request.imageConnection),
  };
  const writerPictures = await collectWriterReferencePictures(args);
  if (writerPictures) return { [WRITER_REFERENCE_MEMORY_KEY]: writerPictures };
  try {
    const imageModelPictures = await collectImageModelPictures(args, request.imageConnection);
    return imageModelPictures ? { [IMAGE_MODEL_PICTURES_MEMORY_KEY]: imageModelPictures } : {};
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    logger.warn(error, "[writer-references] Could not check the image model's pictures; the writer isn't told of them");
    return {};
  }
}

/** Null when the image model gets no picture that the writer has to know of. */
async function collectImageModelPictures(
  args: IllustratorPictureArgs,
  /** Draws instead of `args.imageConnection` when nobody in the picture has a reference. */
  withoutReferences: IllustratorPictureArgs["imageConnection"],
): Promise<ImageModelPictures | null> {
  if (args.describesClip) return null;
  const supportOf = async (connection: IllustratorPictureArgs["imageConnection"]) =>
    imageModelPictureSupport(connection, await resolveImageConnectionFallback(args.connections, connection.id));
  const { likenesses, ...support } = await supportOf(args.imageConnection);
  const stylePicture =
    support.stylePicture &&
    (withoutReferences === args.imageConnection || (await supportOf(withoutReferences)).stylePicture);
  const names = await namesTheImageModelIsShown(args, likenesses);
  return names.length > 0 || stylePicture ? { names, stylePicture } : null;
}

/**
 * The writer runs before anyone is chosen for the picture, so this asks for everyone at once, with the request's own
 * rules: whoever keeps a picture then keeps it in any smaller scene.
 */
async function namesTheImageModelIsShown(args: IllustratorPictureArgs, likenesses: number): Promise<string[]> {
  const { include } = illustratorReferencePictures(args);
  if (!include || likenesses < 1) return [];
  const { activeCharacters, everyone, namedCards, requestedNames } = referenceCast(args);
  const room = referencePictureRoom(resolveConnectionImageDefaults(args.imageConnection));
  const resolution = await resolveIllustratorCharacterReferences({
    ...args.references,
    chatCharacters: activeCharacters,
    persona: args.cast.persona,
    requestedNames,
    promptText: namedCards.length > 0 ? activeCharacters.map((character) => character.name).join("\n") : "",
    fallbackToChatCharacters: false,
    includeReferenceImages: include,
    includePersonaWhenMentionedInPrompt: false,
    ...(args.onlyNamedCards ? { inferCharactersFromPrompt: false } : {}),
    includeWardrobeExtras: false,
    maxReferences: args.mapsLocation && room === null ? 5 : 6,
  });
  // A chat member who is switched off is still drawn when the scene mentions them, and goes before the persona.
  const activeIds = new Set(activeCharacters.map((character) => character.id));
  const absent = (args.onlyNamedCards ? [] : (args.references.chatScope?.characterIds ?? []))
    .filter((id) => !activeIds.has(id))
    .map((id) => ({ image: "", name: "", kind: "cast" as const, ownerId: id }));
  const characterPictures = [
    ...resolution.referencePictures.filter((picture) => picture.kind !== "persona"),
    ...absent,
  ];
  const personaPicture = resolution.referencePictures.filter((picture) => picture.kind === "persona");
  const references = await assembleReferencePictures({
    location: args.mapsLocation ? "location" : null,
    cast: [...characterPictures, ...personaPicture],
    room,
  });
  // A fallback sends the first pictures of the same list. A location the budget drops here stays in a smaller scene, and
  // goes before the people.
  const locationKept = references.locationKept || (args.mapsLocation && likenesses !== room);
  const pictured = picturedPeople({ cast: references.cast, locationKept }, likenesses, {
    characters: activeCharacters,
    persona: args.cast.persona,
  });
  // Over a NovelAI budget, someone the writer only mentions loses the picture to someone it lists, whoever is first.
  const anyoneMayLose = room !== null && characterPictures.length > room;
  return anyoneMayLose ? [] : namesOfPictured(pictured, everyone);
}

export function readImageModelPictures(memory: Record<string, unknown>): ImageModelPictures | null {
  return (memory[IMAGE_MODEL_PICTURES_MEMORY_KEY] as ImageModelPictures | undefined) ?? null;
}

/** The writer's line about the people the image model gets a picture of, or "" when it gets none. */
export function buildReferencePictureLine(names: readonly string[]): string {
  return names.length > 0
    ? `The image model gets a reference picture of: ${names.join(", ")}. Leave out their body, hair and face.`
    : "";
}

export const STYLE_PICTURE_LINE = "A style picture sets the art style. Leave style empty.";
