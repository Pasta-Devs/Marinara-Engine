import {
  activeWardrobeReferenceImages,
  readCardFields,
  type WardrobeReferenceImages,
  readImageAppearanceOverride,
  stripMacroComments,
  type ImagePromptMode,
  wardrobePictureMarks,
  bytesToBase64,
} from "@marinara-engine/shared";
import { readPreferredFullBodySpriteBase64 } from "../game/sprite.service.js";
import { readAvatarBase64 } from "../game/game-asset-generation.js";
import { extname } from "../../utils/posix-path.js";
import { resolveStoredGalleryFile } from "./gallery-file-lifecycle.js";
import { openMediaStore } from "../../platform/media-store.js";
import { isAllowedImageBuffer } from "../../utils/security.js";
import { parseJsonRecord } from "../../utils/large-json.js";
import { readLorebookImageDataUrl } from "../lorebook/lorebook-images.js";
import { castReferenceLine, type ReferencePicture } from "./reference-budget.js";

type CharacterRowLike = {
  id: string;
  data: unknown;
  avatarPath?: string | null;
};

type CharacterReferenceSource = {
  id: string;
  name: string;
  avatarPath: string | null;
  appearance: string | null;
  /** Normalized `extensions.imageAppearance` when the toggle is on (#7053); wins over `appearance`. */
  appearanceOverride?: string | null;
  aliases: string[];
  promptAliases: string[];
  /** The card's Other names (`nameAliases`), normalized; a requested name matches them exactly. */
  otherNames: string[];
  sourceOrder: number;
  characterSheetImageId: string | null;
  useCharacterSheetAsReference: boolean;
  /** Pictures of what this chat has them wear (#10096): a Form's replace the main picture, an Outfit's follow it. */
  wardrobeImages: WardrobeReferenceImages[];
};

export type CharacterGalleryReferenceStore = {
  getById: (id: string) => Promise<{ characterId: string; filePath: string } | null>;
};

export type PersonaGalleryReferenceStore = {
  getById: (id: string) => Promise<{ personaId: string; filePath: string } | null>;
};

export type IllustratorPersonaReference = {
  id: string | null;
  name: string;
  avatarPath?: string | null;
  appearance?: string | null;
  /**
   * Image-prompt appearance override (#7053). Same contract as the character
   * field: when set it wins over `appearance` for image prompts only.
   */
  appearanceOverride?: string | null;
  characterSheetImageId?: string | null;
  useCharacterSheetAsReference?: boolean;
  /** Other names (`nameAliases`), so a requested nickname names the persona. */
  nameAliases?: readonly string[];
  /** Pictures of what this chat has the persona wear (#10096), from `activeWardrobeReferenceImages`. */
  wardrobeImages?: readonly WardrobeReferenceImages[];
};

export type IllustratorChatCharacterReference = {
  id: string;
  name: string;
  avatarPath?: string | null;
  appearance?: string | null;
  /**
   * Image-prompt appearance override (#7053). When set it wins over BOTH the
   * caller `appearance` and the DB row, because the card's explicit override is
   * authoritative for image prompts regardless of which caller supplied text.
   */
  appearanceOverride?: string | null;
};

export type IllustratorReferencePictureSource = "character-sheet" | "avatar" | "sprite";

export type IllustratorReferenceResolution = {
  characterIds: string[];
  personaId: string | null;
  referenceImages: string[];
  referenceNames: string[];
  /** Which picture each reference is, in the same order as referenceImages: a sheet, an avatar or a sprite. */
  referenceSources: IllustratorReferencePictureSource[];
  referenceLine: string | null;
  appearanceNames: string[];
  appearanceSources: Array<{ name: string; appearance: string }>;
  /**
   * The `appearanceNames` picked from `requestedNames` (the cast the writer says is visible), not from a name
   * match in `promptText`. A reply that only mentions someone selects them, but doesn't put them in the picture.
   */
  requestedAppearanceNames: string[];
  appearanceBlock: string | null;
  /** Wardrobe pictures sent, in order (#10096), recorded so a regenerated image sends them again. */
  wardrobeImagePaths: string[];
  /** Characters (and the persona) whose main picture was a worn Form's instead of the avatar or sheet. */
  wardrobeReplacedIds: string[];
  /** `referenceImages` tagged by what each shows, in the same order, for a reference budget (#10227). */
  referencePictures: ReferencePicture[];
};

/** Which of the cast's pictures go out: every main and wardrobe picture, none, or only sheets (#11975). */
export type ReferencePictureInclusion = boolean | "sheets";

export function isNovelAiImageConnection(args: {
  model?: unknown;
  baseUrl?: unknown;
  imageService?: unknown;
  imageGenerationSource?: unknown;
}): boolean {
  return [args.model, args.baseUrl, args.imageService, args.imageGenerationSource].some((value) => {
    if (typeof value !== "string") return false;
    const normalized = value.trim().toLowerCase();
    return normalized === "novelai" || normalized.includes("novelai.net") || /^nai-diffusion-/i.test(normalized);
  });
}

type ReferencePromptImageProvider = {
  model?: unknown;
  baseUrl?: unknown;
  imageService?: unknown;
  imageGenerationSource?: unknown;
  serviceHint?: unknown;
  source?: unknown;
};

const LOCAL_STABLE_DIFFUSION_SERVICES = new Set(["comfyui", "automatic1111", "drawthings"]);
const LOCAL_STABLE_DIFFUSION_PORTS = new Set(["8188", "7860"]);
const LOOPBACK_IMAGE_HOSTS = new Set(["localhost", "localhost.localdomain", "127.0.0.1", "::1"]);

function isLocalStableDiffusionUrl(value: unknown): boolean {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const url = new URL(value);
    const hostname = url.hostname
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "")
      .toLowerCase();
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      LOOPBACK_IMAGE_HOSTS.has(hostname) &&
      LOCAL_STABLE_DIFFUSION_PORTS.has(url.port)
    );
  } catch {
    return false;
  }
}

function providerSuppressesReferencePromptLine(args: ReferencePromptImageProvider): boolean {
  if (
    isNovelAiImageConnection({
      model: args.model,
      baseUrl: args.baseUrl,
      imageService: args.imageService ?? args.serviceHint,
      imageGenerationSource: args.imageGenerationSource ?? args.source,
    })
  ) {
    return true;
  }
  const explicitServiceValues = [args.imageService, args.imageGenerationSource, args.serviceHint, args.source];
  return (
    explicitServiceValues.some(
      (value) => typeof value === "string" && LOCAL_STABLE_DIFFUSION_SERVICES.has(value.trim().toLowerCase()),
    ) || isLocalStableDiffusionUrl(args.baseUrl)
  );
}

/**
 * Providers for which the prose "Attached are reference images…" line should be
 * omitted from the image prompt. NovelAI receives references through its native
 * character-reference fields. Local Stable Diffusion backends receive reference
 * images out-of-band, so this prose does not encode the image and only consumes
 * prompt tokens. When a fallback is configured, every possible provider must
 * support omission because the same compiled prompt is reused for the retry.
 */
export function suppressesReferencePromptLine(
  args: ReferencePromptImageProvider,
  fallback?: ReferencePromptImageProvider | null,
): boolean {
  return providerSuppressesReferencePromptLine(args) && (!fallback || providerSuppressesReferencePromptLine(fallback));
}

const MAX_ILLUSTRATOR_REFERENCE_IMAGES = 6;
export const NAME_STOPWORDS = new Set(["the", "a", "an", "il", "la", "le", "de", "van", "von", "dr", "mr", "ms"]);

export const ILLUSTRATOR_TEXT_NEGATIVE_PROMPT =
  "dialogue boxes, speech bubbles, word balloons, captions, narration boxes, text boxes, manga sound effect text, SFX lettering, readable text, letters, subtitles, watermark, logo, signature";

export const ILLUSTRATOR_NON_TEXT_ARTIFACT_NEGATIVE_PROMPT = "watermark, logo, signature";

const ILLUSTRATOR_RENDERED_TEXT_CONFLICTS = new Set([
  "text",
  "letters",
  "readable text",
  "dialogue boxes",
  "speech bubbles",
  "word balloons",
  "captions",
  "narration boxes",
  "text boxes",
  "manga sound effect text",
  "sfx lettering",
  "subtitles",
]);

const ILLUSTRATOR_RENDERED_TEXT_REQUEST_PATTERNS = [
  /\b(?:caption|sfx|sound effect|speech bubble|dialogue bubble|word balloon)s?\s*(?:\([^\n)]{1,80}\))?\s*:/iu,
  /\b(?:include|add|show|draw|render|display|feature|place|contain|use|keep|preserve)\b[^\n.!?]{0,100}\b(?:dialogue boxes?|speech bubbles?|word balloons?|captions?|narration boxes?|text boxes?|sfx lettering|sound effect text|readable text|comic lettering|manga lettering)\b/iu,
  /\b(?:expressive|readable|clear|clean|hand[- ]?lettered|stylized)(?:\s+(?:readable|comic|manga))*\s+(?:lettering|dialogue boxes?|speech bubbles?|word balloons?|captions?|sfx)\b/iu,
  /\b(?:short\s+)?readable text plan\b/iu,
  /\b(?:sign|poster|screen|label|title)\s+(?:reading|reads|saying)\b/iu,
];

export function illustratorPromptRequestsRenderedText(prompt: string): boolean {
  return ILLUSTRATOR_RENDERED_TEXT_REQUEST_PATTERNS.some((pattern) => pattern.test(prompt));
}

export function buildIllustratorPromptSources(args: {
  gameArtStylePrompt?: string;
  generatedStyle: string;
  imagePrompt: string;
  imagePositivePrompt: string;
  promptMode: ImagePromptMode;
}): { prompt: string; generatedStyle: string } {
  const imagePrompt = args.promptMode === "off" ? args.imagePrompt : args.imagePrompt.trim();
  const gameArtStyle = (args.gameArtStylePrompt ?? "").trim();
  const gameArtStylePattern = new RegExp(
    `(?<![\\p{L}\\p{N}_])${gameArtStyle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`,
    "iu",
  );
  // Campaign style is a fallback instruction; the writer's own fields stay untouched in Off.
  const gameStylePrefix =
    !gameArtStyle || gameArtStylePattern.test(imagePrompt) || gameArtStylePattern.test(args.generatedStyle)
      ? ""
      : gameArtStyle;
  return {
    prompt: [gameStylePrefix, imagePrompt, args.imagePositivePrompt].filter(Boolean).join(", "),
    // The compiler owns this source; embedding it in prompt would emit the field twice in Off.
    generatedStyle: args.generatedStyle,
  };
}

/**
 * Dedicated comic/manga prompt templates own their framing and must not inherit
 * the generic Illustration composition. Ordinary Illustration templates should
 * still receive the selected profile's per-image tags. Off always keeps those tags.
 */
export function illustratorPromptTemplateOwnsComposition(promptTemplate: string, promptMode: ImagePromptMode): boolean {
  if (promptMode === "off") return false;
  return (
    illustratorPromptRequestsRenderedText(promptTemplate) ||
    /\b(?:comic page|manga (?:illustration|page|scene|beat)|panel(?:led|s?\b|-inspired| layout| composition| flow| language))\b/iu.test(
      promptTemplate,
    )
  );
}

/**
 * Preserve the default ban on accidental image text for ordinary illustrations,
 * but do not contradict comic pages or other prompts that explicitly request
 * lettering. User- and agent-authored negative prompts remain intact.
 * Off bypasses this pass and keeps the compiled negative prompt as supplied.
 */
export function mergeIllustratorNegativePrompt(
  promptMode: ImagePromptMode,
  prompt: string,
  negativePrompt?: string | null,
  authoredNegativePrompt?: string | null,
  provider?: ReferencePromptImageProvider | null,
): string {
  if (promptMode === "off") return negativePrompt ?? "";
  if (provider && isNovelAiImageConnection(provider)) {
    const seen = new Set<string>();
    return (negativePrompt ?? "")
      .split(",")
      .map((item) => item.trim())
      .filter((item) => {
        const key = item.toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .join(", ");
  }

  const requestsRenderedText = illustratorPromptRequestsRenderedText(prompt);
  const authoredItems = new Set(
    (authoredNegativePrompt ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean),
  );
  const requestedItems = (negativePrompt ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(
      (item) =>
        !requestsRenderedText ||
        authoredItems.has(item.toLowerCase()) ||
        !ILLUSTRATOR_RENDERED_TEXT_CONFLICTS.has(item.toLowerCase()),
    );
  const builtInNegativePrompt = requestsRenderedText
    ? ILLUSTRATOR_NON_TEXT_ARTIFACT_NEGATIVE_PROMPT
    : ILLUSTRATOR_TEXT_NEGATIVE_PROMPT;
  const mergedItems = [...requestedItems, ...builtInNegativePrompt.split(",").map((item) => item.trim())];
  const seen = new Set<string>();
  return mergedItems
    .filter((item) => {
      const key = item.toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(", ");
}

function normalizeReferenceName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildNameAliases(name: string, opts: { includeStandaloneTokens?: boolean } = {}): string[] {
  const normalized = normalizeReferenceName(name);
  if (!normalized) return [];

  const aliases = new Set<string>([normalized]);
  const withoutParenthetical = normalizeReferenceName(name.replace(/\([^)]*\)/g, " "));
  if (withoutParenthetical) aliases.add(withoutParenthetical);

  const tokens = normalized.split(" ").filter(Boolean);
  if (tokens.length > 1) {
    const withoutLeadingTitle = tokens.filter((token, index) => index > 0 || !NAME_STOPWORDS.has(token)).join(" ");
    if (withoutLeadingTitle) aliases.add(withoutLeadingTitle);
  }

  if (opts.includeStandaloneTokens !== false) {
    for (const token of tokens) {
      if (token.length >= 4 && !NAME_STOPWORDS.has(token)) aliases.add(token);
    }
  }

  return [...aliases].sort((a, b) => b.length - a.length);
}

export function normalizeIllustratorAppearance(value: unknown): string | null {
  const cleaned = typeof value === "string" ? stripMacroComments(value).replace(/\s+/g, " ").trim() : "";
  return cleaned || null;
}

/**
 * Resolves the appearance text used for IMAGE prompts (#7053): the card's
 * `extensions.imageAppearance` wins over `extensions.appearance`/`appearance`
 * when the toggle is on and the override is non-empty. Both candidates go
 * through `normalizeIllustratorAppearance` so macro-stripping and whitespace handling
 * are identical; the helper only picks override-vs-fallback.
 */
export function readIllustratorAppearance(data: Record<string, unknown>): string | null {
  const extensions = parseJsonRecord(data.extensions);
  const stored =
    normalizeIllustratorAppearance(extensions.appearance) ?? normalizeIllustratorAppearance(data.appearance);
  // The helper is trim-only, so the override is normalized here too.
  return normalizeIllustratorAppearance(readImageAppearanceOverride(extensions, stored));
}

function normalizedOtherNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const names = value.filter((name): name is string => typeof name === "string").map(normalizeReferenceName);
  return [...new Set(names.filter(Boolean))];
}

function textContainsAlias(normalizedText: string, alias: string): boolean {
  if (!normalizedText || !alias) return false;
  return new RegExp(`(?:^| )${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?: |$)`).test(normalizedText);
}

/**
 * Whether a name from a named cast (`[illustrate: characters="…"]`) points at this card or persona, with the
 * alias rules `resolveIllustratorCharacterReferences` uses for requested names: "Raven" names "Raven Blackwood".
 */
export function illustratorCastNameMatches(
  requestedName: string,
  name: string,
  kind: "character" | "persona",
): boolean {
  const requested = normalizeReferenceName(requestedName);
  if (!requested) return false;
  return buildNameAliases(name).some(
    (alias) =>
      alias === requested ||
      textContainsAlias(requested, alias) ||
      (kind === "character" && textContainsAlias(alias, requested)),
  );
}

/**
 * The cards and persona a named cast picks, in tiers: the exact card name; then a card's Other names
 * (`nameAliases`, e.g. a nickname the writer copied from the character tracker), when one card alone has it;
 * then the name aliases `resolveIllustratorCharacterReferences` uses, when they name one card alone.
 * "Raven" picks the card "Raven" when there is one, and "Raven Blackwood" only when there isn't.
 */
export function selectIllustratorNamedCast<T extends { name: string; nameAliases?: readonly string[] }>(
  requestedNames: readonly string[],
  characters: readonly T[],
  persona: { name: string; nameAliases?: readonly string[] } | null | undefined,
): { characters: T[]; persona: boolean } {
  const personaName = persona?.name ?? "";
  const personaOtherNames = normalizedOtherNames(persona?.nameAliases);
  const picked = new Set<T>();
  const unique = (matches: T[]) => (matches.length === 1 ? matches : []);
  for (const requestedName of requestedNames) {
    const requested = normalizeReferenceName(requestedName);
    if (!requested) continue;
    const exact = characters.filter((character) => normalizeReferenceName(character.name) === requested);
    const otherName = exact.length
      ? []
      : characters.filter((character) => normalizedOtherNames(character.nameAliases).includes(requested));
    // An Other name or alias naming two cards names neither, as in the resolver, and an ambiguous Other name
    // stops there instead of falling through to the aliases: "Raven" with "Raven Blackwood" and "Raven Night".
    const nameAlias =
      exact.length || otherName.length
        ? []
        : characters.filter((character) => illustratorCastNameMatches(requestedName, character.name, "character"));
    for (const match of exact.length ? exact : unique(otherName.length ? otherName : nameAlias)) picked.add(match);
  }
  return {
    characters: characters.filter((character) => picked.has(character)),
    persona:
      !!personaName.trim() &&
      requestedNames.some(
        (requestedName) =>
          personaOtherNames.includes(normalizeReferenceName(requestedName)) ||
          illustratorCastNameMatches(requestedName, personaName, "persona"),
      ),
  };
}

function characterRowToSource(row: CharacterRowLike, sourceOrder: number): CharacterReferenceSource | null {
  const data = parseJsonRecord(row.data);
  const extensions = parseJsonRecord(data.extensions);
  const rawName = typeof data.name === "string" ? stripMacroComments(data.name).trim() : "";
  if (!rawName) return null;
  return {
    id: row.id,
    name: rawName,
    avatarPath: typeof row.avatarPath === "string" ? row.avatarPath : null,
    appearance: readIllustratorAppearance(data),
    appearanceOverride: readImageAppearanceOverride(extensions, null),
    aliases: buildNameAliases(rawName),
    promptAliases: buildNameAliases(rawName, { includeStandaloneTokens: false }),
    otherNames: normalizedOtherNames(extensions.nameAliases),
    sourceOrder,
    characterSheetImageId:
      typeof extensions.characterSheetImageId === "string" ? extensions.characterSheetImageId : null,
    useCharacterSheetAsReference: extensions.useCharacterSheetAsReference === true,
    wardrobeImages: activeWardrobeReferenceImages(data),
  };
}

async function readCharacterSheetReference(
  source: Pick<CharacterReferenceSource, "id" | "characterSheetImageId" | "useCharacterSheetAsReference">,
  gallery: CharacterGalleryReferenceStore | undefined,
): Promise<string | undefined> {
  if (!gallery || !source.useCharacterSheetAsReference || !source.characterSheetImageId) return undefined;
  try {
    const image = await gallery.getById(source.characterSheetImageId);
    if (!image || image.characterId !== source.id) return undefined;
    const storedFile = resolveStoredGalleryFile(image.filePath);
    if (!storedFile) return undefined;
    const buffer = await openMediaStore("gallery").read(storedFile.path);
    if (!buffer || !isAllowedImageBuffer(buffer, extname(storedFile.filename))) return undefined;
    return bytesToBase64(buffer);
  } catch {
    return undefined;
  }
}

async function readPersonaSheetReference(
  source: { id: string; characterSheetImageId: string | null; useCharacterSheetAsReference: boolean },
  gallery: PersonaGalleryReferenceStore | undefined,
): Promise<string | undefined> {
  if (!gallery || !source.useCharacterSheetAsReference || !source.characterSheetImageId) return undefined;
  try {
    const image = await gallery.getById(source.characterSheetImageId);
    if (!image || image.personaId !== source.id) return undefined;
    const storedFile = resolveStoredGalleryFile(image.filePath);
    if (!storedFile) return undefined;
    const buffer = await openMediaStore("gallery").read(storedFile.path);
    if (!buffer || !isAllowedImageBuffer(buffer, extname(storedFile.filename))) return undefined;
    return bytesToBase64(buffer);
  } catch {
    return undefined;
  }
}

async function readBestReferenceImage(
  source: Pick<
    CharacterReferenceSource,
    "id" | "avatarPath" | "characterSheetImageId" | "useCharacterSheetAsReference"
  >,
  gallery: CharacterGalleryReferenceStore | undefined,
) {
  return readPreferredCharacterReferenceImage({
    characterId: source.id,
    avatarPath: source.avatarPath,
    characterSheetImageId: source.characterSheetImageId,
    useCharacterSheetAsReference: source.useCharacterSheetAsReference,
    characterGallery: gallery,
  });
}

export async function readPreferredCharacterReferenceImage(args: {
  characterId: string;
  avatarPath?: string | null;
  characterSheetImageId?: string | null;
  useCharacterSheetAsReference?: boolean;
  characterGallery?: CharacterGalleryReferenceStore;
  loaders?: {
    characterSheet?: () => Promise<string | undefined>;
    avatar?: () => string | undefined | Promise<string | undefined>;
    sprite?: () => string | undefined | Promise<string | undefined>;
  };
}): Promise<{ base64: string; source: "character-sheet" | "avatar" | "sprite" } | null> {
  const characterSheet =
    args.useCharacterSheetAsReference === true
      ? await (args.loaders?.characterSheet
          ? args.loaders.characterSheet()
          : readCharacterSheetReference(
              {
                id: args.characterId,
                characterSheetImageId: args.characterSheetImageId ?? null,
                useCharacterSheetAsReference: true,
              },
              args.characterGallery,
            ))
      : undefined;
  if (characterSheet) return { base64: characterSheet, source: "character-sheet" };
  const avatar = await (args.loaders?.avatar ? args.loaders.avatar() : readAvatarBase64(args.avatarPath));
  if (avatar) return { base64: avatar, source: "avatar" };
  const sprite = args.loaders?.sprite
    ? await args.loaders.sprite()
    : (await readPreferredFullBodySpriteBase64(args.characterId))?.base64;
  return sprite ? { base64: sprite, source: "sprite" } : null;
}

export async function readPreferredPersonaReferenceImage(args: {
  personaId: string;
  avatarPath?: string | null;
  characterSheetImageId?: string | null;
  useCharacterSheetAsReference?: boolean;
  personaGallery?: PersonaGalleryReferenceStore;
  loaders?: {
    characterSheet?: () => Promise<string | undefined>;
    avatar?: () => string | undefined | Promise<string | undefined>;
    sprite?: () => string | undefined | Promise<string | undefined>;
  };
}): Promise<{ base64: string; source: "character-sheet" | "avatar" | "sprite" } | null> {
  const characterSheet =
    args.useCharacterSheetAsReference === true
      ? await (args.loaders?.characterSheet
          ? args.loaders.characterSheet()
          : readPersonaSheetReference(
              {
                id: args.personaId,
                characterSheetImageId: args.characterSheetImageId ?? null,
                useCharacterSheetAsReference: true,
              },
              args.personaGallery,
            ))
      : undefined;
  if (characterSheet) return { base64: characterSheet, source: "character-sheet" };
  const avatar = await (args.loaders?.avatar ? args.loaders.avatar() : readAvatarBase64(args.avatarPath));
  if (avatar) return { base64: avatar, source: "avatar" };
  const sprite = args.loaders?.sprite
    ? await args.loaders.sprite()
    : (await readPreferredFullBodySpriteBase64(args.personaId))?.base64;
  return sprite ? { base64: sprite, source: "sprite" } : null;
}

/**
 * The recorded wardrobe paths a regenerate may send (#10096): all of them, or only the Form pictures that stood in for
 * their owners (the first `replacedIds.length`) on a connection that would draw over extra pictures.
 */
export function recordedWardrobePathsFor(
  paths: readonly string[] | undefined,
  replacedIds: readonly string[] | undefined,
  takesExtras: boolean,
): string[] {
  const all = [...(paths ?? [])];
  return takesExtras ? all : all.slice(0, replacedIds?.length ?? 0);
}

/**
 * Re-read the reference images a regenerated chat image was originally sent with (#7767),
 * from the characters/persona it recorded, using their current sheet/avatar/sprite, then
 * the lorebook entry pictures it recorded. Sources that no longer exist or have no picture are skipped.
 */
export async function readRecordedReferenceImages(args: {
  characterIds: readonly string[];
  personaId: string | null;
  /** The chat the picture belongs to, so a persona moved to the Characters library is still found. */
  chatId?: string;
  /** The persona picture first sent; "sprite" skips the avatar like Game mode's lookup does. */
  personaSource?: "character-sheet" | "avatar" | "sprite" | null;
  /** Leave out for an image connection that would draw over them (see imageConnectionTakesEntryPictures). */
  lorebookImagePaths?: readonly string[];
  /**
   * Wardrobe pictures first sent (#10096). The first `wardrobeReplacedIds.length` paths are the Form pictures sent
   * in those ids' own slots, in the same order; the rest went after every main picture.
   */
  wardrobeImagePaths?: readonly string[];
  wardrobeReplacedIds?: readonly string[];
  charactersStore: {
    getById: (id: string) => Promise<CharacterRowLike | null>;
    /** A persona card row: `data` is the card, object or JSON text. */
    getPersona: (
      id: string,
      chatId?: string,
    ) => Promise<{ id: string; avatarPath?: string | null; data: unknown } | null>;
  };
  characterGallery?: CharacterGalleryReferenceStore;
  personaGallery?: PersonaGalleryReferenceStore;
}): Promise<string[]> {
  return (await readRecordedReferencePictures(args)).map((picture) => picture.image);
}

/** `readRecordedReferenceImages` with each picture tagged (#10227), so Regenerate can fit them to a budget. */
export async function readRecordedReferencePictures(
  args: Parameters<typeof readRecordedReferenceImages>[0],
): Promise<ReferencePicture[]> {
  const images: ReferencePicture[] = [];
  const replacedIds = args.wardrobeReplacedIds ?? [];
  const wardrobePaths = args.wardrobeImagePaths ?? [];
  const formPaths = new Map(replacedIds.map((id, index) => [id, wardrobePaths[index]] as const));
  // Wardrobe pictures are recorded by path only; the owners' cards say which are a Form's or "Only the outfit" (#10229).
  const markedFormPaths = new Set<string>();
  const outfitOnlyPaths = new Set<string>();
  const readMarks = (data: unknown) => {
    const marks = wardrobePictureMarks(parseJsonRecord(data));
    for (const path of marks.formPaths) markedFormPaths.add(path);
    for (const path of marks.outfitOnlyPaths) outfitOnlyPaths.add(path);
  };
  // A Form picture keeps its owner's place, so the prompt's order still matches; a missing file sends nothing there.
  const pushForm = async (id: string) => {
    const path = formPaths.get(id);
    const base64 = path ? await readWardrobeImageBase64(path) : null;
    if (base64 && path) images.push({ image: base64, name: id, kind: "cast", wardrobePath: path, replacesId: id });
  };
  for (const characterId of args.characterIds) {
    const row = await args.charactersStore.getById(characterId).catch(() => null);
    if (row) readMarks(row.data);
    if (formPaths.has(characterId)) {
      await pushForm(characterId);
      continue;
    }
    const source = row ? characterRowToSource(row, 0) : null;
    if (!source) continue;
    const image = await readPreferredCharacterReferenceImage({
      characterId: source.id,
      avatarPath: source.avatarPath,
      characterSheetImageId: source.characterSheetImageId,
      useCharacterSheetAsReference: source.useCharacterSheetAsReference,
      characterGallery: args.characterGallery,
    });
    if (image) images.push({ image: image.base64, name: source.name, kind: "cast" });
  }
  const persona = args.personaId
    ? await args.charactersStore.getPersona(args.personaId, args.chatId).catch(() => null)
    : null;
  if (persona) readMarks(persona.data);
  if (args.personaId && formPaths.has(args.personaId)) {
    await pushForm(args.personaId);
  } else if (args.personaId) {
    // The recorded picture comes first, so a sheet enabled (or avatar added) since does not change
    // the re-roll; the usual order applies when it is gone or unknown. A sprite-sourced persona
    // never falls back to the avatar, matching Game mode's lookup.
    const recorded =
      persona && args.personaSource === "sprite"
        ? (await readPreferredFullBodySpriteBase64(persona.id))?.base64
        : persona && args.personaSource === "avatar"
          ? await readAvatarBase64(persona.avatarPath)
          : undefined;
    const image = recorded
      ? { base64: recorded }
      : persona
        ? await readPreferredPersonaReferenceImage({
            personaId: persona.id,
            avatarPath: persona.avatarPath,
            characterSheetImageId: readCardFields(persona.data).characterSheetImageId,
            useCharacterSheetAsReference: readCardFields(persona.data).useCharacterSheetAsReference,
            personaGallery: args.personaGallery,
            ...(args.personaSource === "sprite" ? { loaders: { avatar: () => undefined } } : {}),
          })
        : null;
    if (image) images.push({ image: image.base64, name: "persona", kind: "persona" });
  }
  for (const path of wardrobePaths.slice(replacedIds.length)) {
    const base64 = await readWardrobeImageBase64(path);
    if (base64) {
      images.push({
        image: base64,
        name: "wardrobe",
        kind: markedFormPaths.has(path) ? "form" : "outfit",
        wardrobePath: path,
        ...(outfitOnlyPaths.has(path) ? { outfitOnly: true as const } : {}),
      });
    }
  }
  for (const path of args.lorebookImagePaths ?? []) {
    const dataUrl = await readLorebookImageDataUrl(path);
    if (dataUrl) {
      images.push({
        image: dataUrl.slice(dataUrl.indexOf(",") + 1),
        name: "lorebook",
        kind: "lorebook",
        lorebookPath: path,
      });
    }
  }
  return images;
}

/** The library rows plus the chat's own cards the library does not list (moved to Personas, #10015). */
async function listWithChatCards(
  store: { list: () => Promise<CharacterRowLike[]>; getByIds?: (ids: string[]) => Promise<CharacterRowLike[]> },
  chatIds: ReadonlySet<string>,
): Promise<CharacterRowLike[]> {
  const rows = await store.list().catch(() => []);
  if (!store.getByIds) return rows;
  const listed = new Set(rows.map((row) => row.id));
  const missing = [...chatIds].filter((id) => !listed.has(id));
  if (missing.length === 0) return rows;
  return [...rows, ...(await store.getByIds(missing).catch(() => []))];
}

/** The library rows with the chat's own characters swapped for their chat-scoped rows (a failed read keeps the row). */
async function projectChatRows(
  rows: CharacterRowLike[],
  chatIds: ReadonlySet<string>,
  projection: { chatId: string; getById: (id: string, chatId: string) => Promise<CharacterRowLike | null> } | undefined,
): Promise<CharacterRowLike[]> {
  if (!projection) return rows;
  return Promise.all(
    rows.map(async (row) =>
      chatIds.has(row.id) ? ((await projection.getById(row.id, projection.chatId).catch(() => null)) ?? row) : row,
    ),
  );
}

export async function resolveIllustratorCharacterReferences(args: {
  /** `getByIds` adds the chat's own cards from the other library (#10015); optional for test stores. */
  charactersStore: {
    list: () => Promise<CharacterRowLike[]>;
    getByIds?: (ids: string[]) => Promise<CharacterRowLike[]>;
  };
  chatScope?: {
    chatId: string;
    characterIds: readonly string[];
    getById: (id: string, chatId: string) => Promise<CharacterRowLike | null>;
  };
  /**
   * Without `chatScope`: re-read the chat's own characters as they are in this chat, so an Appearance alternative's
   * image tags (or, unticked, its prose) win over the main card's tags (#9605). Any library character can still be
   * named, unlike `chatScope`.
   */
  chatProjection?: {
    chatId: string;
    getById: (id: string, chatId: string) => Promise<CharacterRowLike | null>;
  };
  chatCharacters: IllustratorChatCharacterReference[];
  persona?: IllustratorPersonaReference | null;
  requestedNames: string[];
  promptText: string;
  fallbackToChatCharacters?: boolean;
  maxReferences?: number;
  /** "sheets": only the sheets of cards that send theirs (#11975), so no avatar, sprite or wardrobe picture. */
  includeReferenceImages?: ReferencePictureInclusion;
  includePersonaWhenMentionedInPrompt?: boolean;
  /** Off: only the requested names are picked, and a name in `promptText` adds no one (an explicit group). */
  inferCharactersFromPrompt?: boolean;
  /**
   * Outfit pictures and a Form's later pictures, sent after every main picture (#10096). Off for an image connection
   * that would draw over them (`imageConnectionTakesEntryPictures`); a Form's first picture still takes the main slot.
   */
  includeWardrobeExtras?: boolean;
  characterGallery?: CharacterGalleryReferenceStore;
  personaGallery?: PersonaGalleryReferenceStore;
}): Promise<IllustratorReferenceResolution> {
  const maxReferences = Math.max(1, Math.min(args.maxReferences ?? MAX_ILLUSTRATOR_REFERENCE_IMAGES, 12));
  const { charactersStore, chatScope } = args;
  const chatIds = new Set(args.chatCharacters.map((character) => character.id));
  const allRows = chatScope
    ? await Promise.all(
        [...new Set([...chatIds, ...chatScope.characterIds])].map((id) =>
          chatScope.getById(id, chatScope.chatId).catch(() => null),
        ),
      )
    : await projectChatRows(await listWithChatCards(charactersStore, chatIds), chatIds, args.chatProjection);
  const allSources = allRows
    .map((row, index) => (row ? characterRowToSource(row, index + args.chatCharacters.length) : null))
    .filter((source): source is CharacterReferenceSource => Boolean(source));
  const allSourcesById = new Map(allSources.map((source) => [source.id, source]));

  const sourcesById = new Map<string, CharacterReferenceSource>();
  args.chatCharacters.forEach((character, index) => {
    const fromDb = allSourcesById.get(character.id);
    // #7053: an explicit override wins over BOTH the caller appearance and the
    // DB row — the card's override is authoritative for image prompts no matter
    // which caller supplied text.
    const override =
      normalizeIllustratorAppearance(character.appearanceOverride) ??
      normalizeIllustratorAppearance(fromDb?.appearanceOverride) ??
      null;
    sourcesById.set(character.id, {
      id: character.id,
      name: character.name,
      avatarPath: character.avatarPath ?? fromDb?.avatarPath ?? null,
      appearance: override ?? normalizeIllustratorAppearance(character.appearance) ?? fromDb?.appearance ?? null,
      aliases: buildNameAliases(character.name),
      promptAliases: buildNameAliases(character.name, { includeStandaloneTokens: false }),
      otherNames: fromDb?.otherNames ?? [],
      sourceOrder: index,
      characterSheetImageId: fromDb?.characterSheetImageId ?? null,
      useCharacterSheetAsReference: fromDb?.useCharacterSheetAsReference ?? false,
      wardrobeImages: fromDb?.wardrobeImages ?? [],
    });
  });
  for (const source of allSources) {
    if (!sourcesById.has(source.id)) sourcesById.set(source.id, source);
  }

  const sources = [...sourcesById.values()];
  const chatSources = chatScope ? sources : sources.filter((source) => chatIds.has(source.id));
  const globalSources = chatScope ? [] : sources.filter((source) => !chatIds.has(source.id));
  const normalizedPromptText = normalizeReferenceName(args.promptText);
  const requestedNames = args.requestedNames.map((name) => normalizeReferenceName(name)).filter(Boolean);
  const selected = new Map<string, CharacterReferenceSource>();
  const selectUniqueMatchPreferringCast = (
    matches: CharacterReferenceSource[],
  ): CharacterReferenceSource | undefined => {
    if (matches.length <= 1) return matches[0];
    const castMatches = matches.filter((source) => chatIds.has(source.id));
    return castMatches.length === 1 ? castMatches[0] : undefined;
  };

  for (const requestedName of requestedNames) {
    const exactChatMatches = chatSources.filter((source) => normalizeReferenceName(source.name) === requestedName);
    // Then a card's Other names (a nickname the writer copied from the character tracker), then name aliases.
    const otherNameChatMatches =
      exactChatMatches.length > 0 ? [] : chatSources.filter((source) => source.otherNames.includes(requestedName));
    const chatMatches =
      exactChatMatches.length > 0
        ? exactChatMatches
        : otherNameChatMatches.length > 0
          ? otherNameChatMatches
          : chatSources.filter(
              (source) =>
                source.aliases.some((alias) => alias === requestedName || textContainsAlias(requestedName, alias)) ||
                source.aliases.some((alias) => textContainsAlias(alias, requestedName)),
            );
    // Chat aliases are useful for nicknames; outside the chat, require a unique full name.
    const match =
      chatMatches.length > 0
        ? selectUniqueMatchPreferringCast(chatMatches)
        : selectUniqueMatchPreferringCast(
            globalSources.filter((source) => normalizeReferenceName(source.name) === requestedName),
          );
    if (match) selected.set(match.id, match);
  }
  const requestedIds = new Set(selected.keys());

  for (const source of args.inferCharactersFromPrompt === false ? [] : chatSources) {
    if (selected.has(source.id)) continue;
    if (
      source.promptAliases.some(
        (alias) =>
          textContainsAlias(normalizedPromptText, alias) &&
          selectUniqueMatchPreferringCast(chatSources.filter((candidate) => candidate.promptAliases.includes(alias)))
            ?.id === source.id,
      )
    ) {
      selected.set(source.id, source);
    }
  }

  const personaName = args.persona?.name?.trim() ?? "";
  const personaAliases = personaName ? buildNameAliases(personaName) : [];
  const personaPromptAliases = personaName ? buildNameAliases(personaName, { includeStandaloneTokens: false }) : [];
  const personaOtherNames = normalizedOtherNames(args.persona?.nameAliases);
  const personaExplicitlyRequested = requestedNames.some(
    (requestedName) =>
      personaOtherNames.includes(requestedName) ||
      personaAliases.some((alias) => alias === requestedName || textContainsAlias(requestedName, alias)),
  );
  const personaRequested =
    personaAliases.length > 0 &&
    (personaExplicitlyRequested ||
      (args.includePersonaWhenMentionedInPrompt !== false &&
        personaPromptAliases.some((alias) => textContainsAlias(normalizedPromptText, alias))));

  if (selected.size === 0 && args.fallbackToChatCharacters === true) {
    for (const character of args.chatCharacters) {
      const source = sourcesById.get(character.id);
      if (source) selected.set(source.id, source);
    }
  }

  const orderedSelectedSources = [...selected.values()].sort((a, b) => a.sourceOrder - b.sourceOrder);
  const orderedSources = orderedSelectedSources.slice(0, maxReferences);
  const referenceImages: string[] = [];
  const referenceNames: string[] = [];
  const referenceSources: IllustratorReferencePictureSource[] = [];
  const appearanceSources: IllustratorReferenceResolution["appearanceSources"] = [];
  const appearanceNames: string[] = [];
  const requestedAppearanceNames: string[] = [];

  // One line per subject, not per display name: a character and the persona may share a name.
  const appearanceSubjects = new Set<string>();
  const pushAppearanceLine = (
    subject: string,
    name: string,
    appearance: string | null | undefined,
    requested: boolean,
  ) => {
    const trimmed = normalizeIllustratorAppearance(appearance);
    if (!trimmed || appearanceSubjects.has(subject)) return;
    appearanceSubjects.add(subject);
    appearanceNames.push(name);
    appearanceSources.push({ name, appearance: trimmed });
    if (requested) requestedAppearanceNames.push(name);
  };

  for (const source of orderedSources) {
    pushAppearanceLine(`character:${source.id}`, source.name, source.appearance, requestedIds.has(source.id));
  }

  // #10096: a worn Form's first picture takes its wearer's main slot; the rest of a Form's and every Outfit picture
  // wait until all main pictures are in, then fill what the cap leaves.
  const wardrobeImagePaths: string[] = [];
  const wardrobeReplacedIds: string[] = [];
  const wardrobeExtras: Array<{ label: string; path: string; kind: "outfit" | "form"; outfitOnly?: true }> = [];
  const referencePictures: ReferencePicture[] = [];
  const takeWardrobe = async (
    ownerId: string | null,
    name: string,
    worn: readonly WardrobeReferenceImages[],
  ): Promise<{ base64: string; label: string; path: string; ownerId: string | null } | null> => {
    let main: { base64: string; label: string; path: string; ownerId: string | null } | null = null;
    for (const item of worn) {
      for (const image of item.images) {
        const label = wardrobeReferenceLabel(name, item, image.caption);
        if (!main && item.mode === "transformation") {
          const base64 = await readWardrobeImageBase64(image.path);
          if (base64) {
            main = { base64, label, path: image.path, ownerId };
            // Recorded in pairs so Regenerate can put it back in this owner's slot (an id-less persona isn't re-read).
            if (ownerId) {
              wardrobeImagePaths.push(image.path);
              wardrobeReplacedIds.push(ownerId);
            }
            continue;
          }
        }
        if (args.includeWardrobeExtras !== false) {
          wardrobeExtras.push({
            label,
            path: image.path,
            kind: item.mode === "transformation" ? "form" : "outfit",
            ...(item.mode === "outfit" && image.outfitOnly ? { outfitOnly: true as const } : {}),
          });
        }
      }
    }
    return main;
  };

  const sheetsOnly = args.includeReferenceImages === "sheets";
  // A worn Form's picture stands in for the sheet, so on its own the sheet would show the wrong shape.
  const wearsPicturedForm = (worn: readonly WardrobeReferenceImages[] | undefined) =>
    worn?.some((item) => item.mode === "transformation" && item.images.length > 0) ?? false;
  for (const source of orderedSources) {
    if (args.includeReferenceImages === false) continue;
    if (sheetsOnly && wearsPicturedForm(source.wardrobeImages)) continue;
    const form = sheetsOnly ? null : await takeWardrobe(source.id, source.name, source.wardrobeImages);
    const sheet = sheetsOnly ? await readCharacterSheetReference(source, args.characterGallery) : undefined;
    const best = sheet
      ? { base64: sheet, source: "character-sheet" as const }
      : form || sheetsOnly
        ? null
        : await readBestReferenceImage(source, args.characterGallery);
    const b64 = form?.base64 ?? best?.base64;
    if (!b64) continue;
    referenceImages.push(b64);
    referenceNames.push(form?.label ?? source.name);
    // A wardrobe Form picture is labelled by its name; the review shows it with the avatar kind.
    referenceSources.push(best?.source ?? "avatar");
    referencePictures.push({
      image: b64,
      name: form?.label ?? source.name,
      kind: requestedIds.has(source.id) ? "requested" : "cast",
      ownerId: source.id,
      ...(form?.ownerId ? { wardrobePath: form.path, replacesId: form.ownerId } : {}),
    });
  }

  if (
    args.includeReferenceImages !== false &&
    args.persona &&
    personaRequested &&
    !(sheetsOnly && wearsPicturedForm(args.persona.wardrobeImages)) &&
    referenceImages.length < maxReferences
  ) {
    const form = sheetsOnly
      ? null
      : await takeWardrobe(args.persona.id, args.persona.name, args.persona.wardrobeImages ?? []);
    const preferred = form
      ? null
      : args.persona.id
        ? await readPreferredPersonaReferenceImage({
            personaId: args.persona.id,
            avatarPath: args.persona.avatarPath,
            characterSheetImageId: args.persona.characterSheetImageId,
            useCharacterSheetAsReference: args.persona.useCharacterSheetAsReference,
            personaGallery: args.personaGallery,
            ...(sheetsOnly ? { loaders: { avatar: () => undefined, sprite: () => undefined } } : {}),
          })
        : null;
    const fallbackAvatar =
      form || preferred || sheetsOnly ? null : await readAvatarBase64(args.persona.avatarPath ?? null);
    const personaImage = form?.base64 ?? preferred?.base64 ?? fallbackAvatar;
    if (personaImage) {
      referenceImages.push(personaImage);
      referenceNames.push(form?.label ?? args.persona.name);
      referenceSources.push(preferred?.source ?? "avatar");
      referencePictures.push({
        image: personaImage,
        name: form?.label ?? args.persona.name,
        kind: "persona",
        ...(args.persona.id ? { ownerId: args.persona.id } : {}),
        ...(form?.ownerId ? { wardrobePath: form.path, replacesId: form.ownerId } : {}),
      });
    }
  }
  if (args.includeReferenceImages !== false) {
    for (const extra of wardrobeExtras) {
      if (referenceImages.length >= maxReferences) break;
      const base64 = await readWardrobeImageBase64(extra.path);
      if (!base64) continue;
      referenceImages.push(base64);
      referenceNames.push(extra.label);
      referenceSources.push("avatar");
      wardrobeImagePaths.push(extra.path);
      referencePictures.push({
        image: base64,
        name: extra.label,
        kind: extra.kind,
        wardrobePath: extra.path,
        ...(extra.outfitOnly ? { outfitOnly: true as const } : {}),
      });
    }
  }
  if (args.persona && personaRequested) {
    // #7053: personas take the same override-wins rule as characters. Without
    // this the persona half of `appearanceBlock` (the text appended verbatim to
    // provider prompts, e.g. Chroma/NanoGPT) kept sending the raw Appearance
    // prose while the character half sent image tags.
    pushAppearanceLine(
      "persona",
      args.persona.name,
      normalizeIllustratorAppearance(args.persona.appearanceOverride) ?? args.persona.appearance,
      personaExplicitlyRequested,
    );
  }

  return {
    // Gallery persistence is not constrained by the reference-image cap: every
    // depicted character should receive the generated image even when only the
    // first few likeness references can be sent to the provider.
    characterIds: orderedSelectedSources.map((source) => source.id),
    personaId: args.persona && personaRequested ? args.persona.id : null,
    referenceImages,
    referenceNames,
    referenceSources,
    referenceLine: castReferenceLine(referenceNames),
    appearanceNames,
    appearanceSources,
    requestedAppearanceNames,
    // No "Character appearance notes:" header: every consumer appends this straight to an image
    // prompt, so the label is only ever read by a diffusion model as something to draw.
    appearanceBlock:
      appearanceSources.length > 0
        ? appearanceSources.map(({ name, appearance }) => `${name}'s Appearance: ${appearance}`).join("\n")
        : null,
    wardrobeImagePaths,
    wardrobeReplacedIds,
    referencePictures,
  };
}

/** `Raven (outfit: White Raven, back view)`: tells the writer and the image model whose look a picture shows. */
export function wardrobeReferenceLabel(name: string, item: WardrobeReferenceImages, caption = ""): string {
  const detail = [item.name.trim(), caption.trim()].filter(Boolean).join(", ");
  return `${name} (${item.mode === "transformation" ? "form" : "outfit"}${detail ? `: ${detail}` : ""})`;
}

async function readWardrobeImageBase64(path: string): Promise<string | null> {
  const dataUrl = await readLorebookImageDataUrl(path);
  return dataUrl ? dataUrl.slice(dataUrl.indexOf(",") + 1) : null;
}
