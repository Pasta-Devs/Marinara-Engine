// The card editors' picture generation (`/characters/avatar-generation`): avatars, wardrobe pictures, character
// sheets, lorebook covers, gallery backgrounds and sticker or emoji sheets, with their prompts, sizes and see-through
// requests, and what a package's image prompt writer needs to write for a connection (#10605). The route reads the
// request and answers what these return.
import {
  buildChatImageGenerationRecord,
  findImageStyleProfile,
  type ImageStyleProfile,
  imageConnectionMakesTransparentPicture,
  imageConnectionUsesTransparencyTags,
  NOVELAI_TRANSPARENCY_TAGS,
  resolveOpenAIGifAnimation,
  gallerySheetGrid,
  parseGallerySheetNames,
  BUILT_IN_AGENTS,
  DEFAULT_AGENT_PROMPT_TEMPLATE_ID,
  getAgentPromptTemplateOptions,
  resolveDefaultAgentPromptTemplateId,
  mergeNegativePrompt,
} from "@marinara-engine/shared";
import type { ImageAnimation } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createPromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import { createAgentsStorage } from "../storage/agents.storage.js";
import {
  CHARACTERS_AVATAR_PORTRAIT,
  CHARACTERS_EMOJI_SHEET,
  CHARACTERS_GALLERY_BACKGROUND,
  CHARACTERS_LOREBOOK_COVER,
  CHARACTERS_OUTFIT_PICTURE,
  CHARACTERS_REFERENCE_SHEET,
  CHARACTERS_STICKER_SHEET,
  loadPrompt,
  loadPromptWithSource,
} from "../prompt-overrides/index.js";
import {
  generateImage,
  ImageAnimationUnsupportedError,
  ImageFileOutputRequiredError,
} from "../image/image-generation.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import { loadImageGenerationUserSettings } from "../image/image-generation-settings.js";
import { compileImagePrompt } from "../image/image-prompt-compiler.js";
import {
  appearanceMissing,
  appearanceMissingToDraw,
  resolveSheetAppearance,
  requireReadableSheet,
  SHEET_REFERENCE_UNSUPPORTED_MESSAGE,
  sheetReferenceUnsupported,
} from "../image/sheet-appearance.js";
import { resolveImagePromptReviewSize } from "../image/image-prompt-review.js";
import {
  NOVELAI_V5_MAX_CHARACTER_PROMPTS,
  resolveNovelAiCharacterPromptLimit,
  sanitizeCharacterPrompts,
  supportsNovelAiCharacterPrompts,
} from "../image/character-prompts.js";
import { getAgentFallbackPrompt, resolveEffectiveAgentSettings } from "../generation/agent-resolution.js";
import type { GenerationFallbackNotifier } from "../generation/fallback-notification.js";
import { resolveReferenceImageConnection } from "../generation/media-connection-fallback.js";
import type { AvatarPromptOverride } from "../avatars/generation/pngtuber-variants.js";
import { refuse } from "./card-refusal.js";
import {
  type TaggedGalleryPicturePurpose,
  buildTaggedGalleryPicturePrompt,
  galleryPictureTemplateOwnsLayout,
} from "../image/avatar-generation-prompt.js";
import { avatarImageService } from "../avatars/generation/generation-context.js";
import { composeGallerySheet } from "../image/gallery-sheet-compose.js";
import { hasActivePromptOverride } from "../prompt-overrides/index.js";
import { imageConnectionReferencePictureLimit } from "../image/image-generation.js";
import {
  imageReferenceRoleNotes,
  isTagPromptImageService,
  resolveImageStyleProfileForService,
} from "@marinara-engine/shared";

export type AvatarGenerationBody = {
  connectionId?: string;
  name?: string;
  appearance?: string;
  /** The editor draft's negative image tags, sent only with an enabled image appearance; used for avatars only. */
  negativeTags?: string;
  purpose?: AvatarGenerationPurpose;
  /** Sticker and emoji sheets: the names drawn, one cell each, in grid order. */
  stickers?: string[];
  referenceImages?: string[];
  /** What each reference picture is for, in the same order (see IMAGE_REFERENCE_ROLES). */
  referenceRoles?: string[];
  /** One of `referenceImages` is the card's character sheet, so `appearance` may be empty (#11975). */
  characterSheetReference?: boolean;
  /** NovelAI V5: false when the prompt names the outfit, so the references keep only the likeness. */
  preferReferenceOutfit?: boolean;
  width?: number;
  height?: number;
  styleProfileId?: string | null;
  debugMode?: boolean;
  promptOverrides?: AvatarPromptOverride[];
  /**
   * NovelAI V4+ per-character captions ({ name, prompt, negativePrompt?, position? }), as the Illustrator sends them:
   * native on a NovelAI connection that takes them (see GET /avatar-generation/prompt-writer), else added to the
   * prompt as "name: prompt" lines.
   */
  characterPrompts?: unknown[];
  /** One looping GIF drawn from the prompt alone; refused with 400 code "animation-unsupported" (see generateImage). */
  animation?: ImageAnimation;
};

type AvatarGenerationPurpose =
  "avatar" | "outfit" | "character-sheet" | "cover" | "background" | "sticker-sheet" | "emoji-sheet";

const AVATAR_GENERATION_PURPOSES: readonly AvatarGenerationPurpose[] = [
  "avatar",
  "outfit",
  "character-sheet",
  "cover",
  "background",
  "sticker-sheet",
  "emoji-sheet",
];

/** Each sticker a tag model draws on its own is this size, then fitted into its cell on the sheet. */
const GALLERY_STICKER_PICTURE_SIZE = 640;

/** Names a sticker or emoji sheet draws when the request sends none. */
const DEFAULT_GALLERY_SHEET_NAMES = [
  "happy",
  "laughing",
  "sad",
  "angry",
  "surprised",
  "love",
  "thinking",
  "sleepy",
  "thumbs up",
];

/** The draft's negative tags for the request's negative, for an avatar only (a sheet, cover or background is no one subject). */
function avatarGenerationNegativeTags(body: AvatarGenerationBody, kind: string): string | undefined {
  if (kind !== "avatar" || typeof body.negativeTags !== "string") return undefined;
  // Uncapped like the draft's appearance: a silent cut would drop the later tags (#10009 review).
  return mergeNegativePrompt("", body.negativeTags) || undefined;
}

function avatarGenerationPurposeInfo(purpose: AvatarGenerationBody["purpose"]) {
  switch (purpose) {
    case "character-sheet":
      return {
        kind: "illustration",
        label: "Character sheet",
        hardNegative: CHARACTER_SHEET_HARD_NEGATIVE_PROMPT,
      } as const;
    case "cover":
      return { kind: "illustration", label: "Lorebook cover", hardNegative: COVER_HARD_NEGATIVE_PROMPT } as const;
    // A wardrobe item's picture (#10462): an avatar in every respect but the framing, which shows the whole figure.
    case "outfit":
      return {
        kind: "avatar",
        label: "Wardrobe picture",
        hardNegative: OUTFIT_GENERATION_HARD_NEGATIVE_PROMPT,
      } as const;
    case "background":
      return {
        kind: "background",
        label: "Background",
        hardNegative: GALLERY_BACKGROUND_HARD_NEGATIVE_PROMPT,
      } as const;
    case "sticker-sheet":
      return {
        kind: "illustration",
        label: "Sticker sheet",
        hardNegative: STICKER_SHEET_HARD_NEGATIVE_PROMPT,
      } as const;
    case "emoji-sheet":
      return { kind: "illustration", label: "Emoji sheet", hardNegative: STICKER_SHEET_HARD_NEGATIVE_PROMPT } as const;
    default:
      return { kind: "avatar", label: "Avatar", hardNegative: AVATAR_GENERATION_HARD_NEGATIVE_PROMPT } as const;
  }
}

/** Canvas used when the client sends no size: sheets and backgrounds wide, covers and stickers square. */
function avatarGenerationDefaultSize(
  purpose: AvatarGenerationBody["purpose"],
  settings: Awaited<ReturnType<typeof loadImageGenerationUserSettings>>,
) {
  switch (purpose) {
    case "character-sheet":
      return settings.characterSheet;
    case "background":
      return settings.background;
    case "cover":
    case "sticker-sheet":
    case "emoji-sheet":
      return { width: settings.portrait.width, height: settings.portrait.width };
    default:
      return settings.portrait;
  }
}

const AVATAR_GENERATION_MAX_DIMENSION = 4096;
const AVATAR_GENERATION_MAX_PIXELS = 16_000_000;

function validateAvatarGenerationDimensions(width: unknown, height: unknown) {
  if (
    typeof width !== "number" ||
    typeof height !== "number" ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return { error: "width and height must be positive integers" as const };
  }
  if (width > AVATAR_GENERATION_MAX_DIMENSION || height > AVATAR_GENERATION_MAX_DIMENSION) {
    return { error: `width and height must not exceed ${AVATAR_GENERATION_MAX_DIMENSION}` as const };
  }
  if (width * height > AVATAR_GENERATION_MAX_PIXELS) {
    return { error: `width and height must not exceed ${AVATAR_GENERATION_MAX_PIXELS} total pixels` as const };
  }
  return { width, height };
}

const avatarGenerationPromptId = (name: string, purpose: AvatarGenerationBody["purpose"] = "avatar") =>
  `${purpose && AVATAR_GENERATION_PURPOSES.includes(purpose) ? purpose : "avatar"}:${
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/(^-|-$)/g, "")
      .slice(0, 120) || (purpose === "cover" ? "lorebook" : "character")
  }`;

const AVATAR_GENERATION_HARD_NEGATIVE_PROMPT =
  "text, captions, logos, watermarks, borders, UI, collage layouts, duplicate faces, extra people, cropped-off heads";
const OUTFIT_GENERATION_HARD_NEGATIVE_PROMPT = `${AVATAR_GENERATION_HARD_NEGATIVE_PROMPT}, cropped legs, cropped feet, close-up`;
const COVER_HARD_NEGATIVE_PROMPT = "text, captions, logos, watermarks, borders, UI, lettering, title text";
const CHARACTER_SHEET_HARD_NEGATIVE_PROMPT =
  "text, captions, logos, watermarks, decorative borders, unrelated characters, extra limbs, inconsistent faces, cropped-off body parts";
const GALLERY_BACKGROUND_HARD_NEGATIVE_PROMPT =
  "people, characters, figures, faces, portraits, text, captions, logos, watermarks, borders, UI, panels, collage";
const STICKER_SHEET_HARD_NEGATIVE_PROMPT =
  "text, captions, speech bubbles, lettering, logos, watermarks, grid lines, frames, overlapping stickers, cropped stickers, busy background, unrelated characters, inconsistent faces";

/** Whether a gallery sheet is asked to come back see-through: sticker and emoji sheets on a Model that draws
 *  see-through pictures (its "Transparent backgrounds" setting, or a model known to). */
function gallerySheetWantsTransparency(
  purpose: AvatarGenerationBody["purpose"],
  conn: {
    model?: string | null;
    baseUrl?: string | null;
    imageGenerationSource?: string | null;
    imageService?: string | null;
    imageTransparency?: string | null;
  },
): boolean {
  if (purpose !== "sticker-sheet" && purpose !== "emoji-sheet") return false;
  const model = conn.model || "";
  const source = conn.imageGenerationSource || model;
  return imageConnectionMakesTransparentPicture({
    source,
    baseUrl: conn.baseUrl || "https://image.pollinations.ai",
    serviceHint: conn.imageService || source,
    model,
    imageTransparency:
      conn.imageTransparency === "supported" || conn.imageTransparency === "unsupported"
        ? conn.imageTransparency
        : null,
  });
}

/** Whether a see-through sheet request to this connection is written as NovelAI's transparency tags. */
function gallerySheetUsesTransparencyTags(conn: {
  model?: string | null;
  baseUrl?: string | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
}): boolean {
  const model = conn.model || "";
  const source = conn.imageGenerationSource || model;
  return imageConnectionUsesTransparencyTags({
    source,
    baseUrl: conn.baseUrl || "https://image.pollinations.ai",
    serviceHint: conn.imageService || source,
    model,
  });
}

/** Ask for a see-through sheet, keeping the green screen as the fallback the gallery keys out when the service
 *  paints a backdrop anyway. A prompt edited so it no longer names the green screen gets the request added. On
 *  NovelAI (`tags`) the request is its transparency tags with no green fallback, which a tag model would paint. */
export function withGallerySheetTransparency(prompt: string, tags = false): string {
  const greenScreen =
    /Plain flat solid pure green \(#00FF00\) background everywhere, like a green screen, (with no green in the [^;.]+?)(;|\.)/iu;
  if (tags) {
    const request = `${NOVELAI_TRANSPARENCY_TAGS}, no background`;
    if (greenScreen.test(prompt))
      return prompt.replace(greenScreen, (_match, _noGreen: string, end: string) => `${request}${end}`);
    return `${prompt.trimEnd()} ${request}.`;
  }
  if (greenScreen.test(prompt)) {
    return prompt.replace(
      greenScreen,
      (_match, noGreen: string, end: string) =>
        `Transparent background everywhere (no backdrop at all, real PNG alpha); only if transparency is impossible, a plain flat solid pure green (#00FF00) background like a green screen, ${noGreen}${end}`,
    );
  }
  return `${prompt.trimEnd()} Transparent background everywhere (no backdrop at all, real PNG alpha).`;
}

/** The prompt, whether a template the user saved is sent as written, and the appearance the compiler keeps apart. */
type AvatarPromptParts = { prompt: string; preserveSourcePrompt: boolean; userPositive?: string };

/** The generation prompt, followed by what each reference picture the connection will be sent is for. */
async function buildAvatarGenerationPrompt(
  promptOverridesStorage: ReturnType<typeof createPromptOverridesStorage>,
  body: AvatarGenerationBody,
  profile: Pick<ImageStyleProfile, "promptMode" | "subjectTags">,
  seeThrough = false,
  transparencyTags = false,
  singleSticker = false,
): Promise<AvatarPromptParts> {
  const parts = await buildAvatarGenerationBasePrompt(
    promptOverridesStorage,
    body,
    profile,
    seeThrough,
    transparencyTags,
    singleSticker,
  );
  const notes = imageReferenceRoleNotes(body.referenceRoles ?? [], body.name ?? "");
  return notes ? { ...parts, prompt: `${parts.prompt.trimEnd()}\n\n${notes}` } : parts;
}

/**
 * The roles of the reference pictures the connection is sent: no more than it takes, and, when the pictures
 * themselves came along, no more than arrived. A preview may come without the pictures.
 */
function sentAvatarReferenceRoles(body: AvatarGenerationBody, limit: number, sentPictures?: number): string[] {
  const roles = Array.isArray(body.referenceRoles) ? body.referenceRoles : [];
  return roles.slice(0, Math.min(limit, sentPictures ?? limit));
}

const TAGGED_GALLERY_PICTURE_TEMPLATES: Record<TaggedGalleryPicturePurpose, { key: string }> = {
  "character-sheet": CHARACTERS_REFERENCE_SHEET,
  background: CHARACTERS_GALLERY_BACKGROUND,
  cover: CHARACTERS_LOREBOOK_COVER,
  "sticker-sheet": CHARACTERS_STICKER_SHEET,
  "emoji-sheet": CHARACTERS_EMOJI_SHEET,
};

/**
 * The stickers or emoji a sheet on a tag model (NovelAI) draws one picture each, in order, or null to draw one sheet.
 * Tags can't hold the model to a grid: asked for 4 stickers, NovelAI drew 12. Only for the built-in templates in their
 * tag form; a template the user wrote is used as one sheet, as written.
 */
async function gallerySheetStickersDrawnEach(
  promptOverridesStorage: ReturnType<typeof createPromptOverridesStorage>,
  body: AvatarGenerationBody,
  profile: Pick<ImageStyleProfile, "promptMode">,
  service: string | undefined,
): Promise<string[] | null> {
  if (body.purpose !== "sticker-sheet" && body.purpose !== "emoji-sheet") return null;
  if (!isTagPromptImageService(service)) return null;
  if (profile.promptMode !== "danbooru" && profile.promptMode !== "tagged") return null;
  if (await hasActivePromptOverride(promptOverridesStorage, TAGGED_GALLERY_PICTURE_TEMPLATES[body.purpose]))
    return null;
  const names = parseGallerySheetNames(body.stickers);
  return names.length ? names : DEFAULT_GALLERY_SHEET_NAMES;
}

async function buildAvatarGenerationBasePrompt(
  promptOverridesStorage: ReturnType<typeof createPromptOverridesStorage>,
  body: AvatarGenerationBody,
  profile: Pick<ImageStyleProfile, "promptMode" | "subjectTags">,
  seeThrough = false,
  transparencyTags = false,
  singleSticker = false,
): Promise<AvatarPromptParts> {
  const name = body.name?.trim() || (body.purpose === "cover" ? "Lorebook" : "Character");
  const appearance = body.appearance?.trim() ?? "";
  const builtIn = (prompt: string) => ({ prompt, preserveSourcePrompt: false });
  const isSheet = body.purpose === "sticker-sheet" || body.purpose === "emoji-sheet";
  const parsedSheetNames = isSheet ? parseGallerySheetNames(body.stickers) : [];
  const stickers = parsedSheetNames.length ? parsedSheetNames : DEFAULT_GALLERY_SHEET_NAMES;
  const taggedPurpose = TAGGED_GALLERY_PICTURE_TEMPLATES[body.purpose as TaggedGalleryPicturePurpose];
  if (
    taggedPurpose &&
    (profile.promptMode === "danbooru" || profile.promptMode === "tagged") &&
    !(await hasActivePromptOverride(promptOverridesStorage, taggedPurpose))
  ) {
    // The built-in templates are sentences; a tag grammar gets tags. A template the user wrote is still used.
    return builtIn(
      buildTaggedGalleryPicturePrompt(body.purpose as TaggedGalleryPicturePurpose, appearance, {
        single: singleSticker,
        expressions: stickers,
        sheetBackground: seeThrough
          ? transparencyTags
            ? `${NOVELAI_TRANSPARENCY_TAGS}, no background`
            : "transparent background"
          : undefined,
      }),
    );
  }
  if (body.purpose === "cover") {
    return builtIn(await loadPrompt(promptOverridesStorage, CHARACTERS_LOREBOOK_COVER, { name, appearance }));
  }
  if (body.purpose === "character-sheet") {
    return builtIn(await loadPrompt(promptOverridesStorage, CHARACTERS_REFERENCE_SHEET, { name, appearance }));
  }
  if (body.purpose === "background") {
    return builtIn(await loadPrompt(promptOverridesStorage, CHARACTERS_GALLERY_BACKGROUND, { name, appearance }));
  }
  if (isSheet) {
    const { cols, rows } = gallerySheetGrid(stickers.length);
    const sheetPrompt = await loadPrompt(
      promptOverridesStorage,
      body.purpose === "emoji-sheet" ? CHARACTERS_EMOJI_SHEET : CHARACTERS_STICKER_SHEET,
      { name, appearance, count: stickers.length, cols, rows, expressions: stickers.join(", ") },
    );
    return builtIn(seeThrough ? withGallerySheetTransparency(sheetPrompt, transparencyTags) : sheetPrompt);
  }
  // A template the user saved is sent as written, with the appearance only where it puts ${appearance}. The built-in
  // text keeps the appearance apart, as before #10752: the compiler protects it while it distills the opening line.
  const def = body.purpose === "outfit" ? CHARACTERS_OUTFIT_PICTURE : CHARACTERS_AVATAR_PORTRAIT;
  const ctx = {
    name,
    appearance: body.appearance?.trim() ?? "",
    promptMode: profile.promptMode,
    profileSubjectTags: profile.subjectTags.avatar ?? "",
  };
  const saved = await loadPromptWithSource(promptOverridesStorage, def, ctx);
  if (saved.custom) return { prompt: saved.text, preserveSourcePrompt: true };
  return {
    prompt: def.defaultBuilder({ ...ctx, appearance: "" }),
    preserveSourcePrompt: false,
    userPositive: body.appearance,
  };
}

/** The request's reference pictures that can be sent: data URLs or plain base64. */
function sentReferenceImages(body: AvatarGenerationBody): string[] {
  return (
    (body.referenceImages ?? [])
      .map((image) => image.trim())
      // A negative test walks the string; `^[A-Za-z0-9+/=\s]+$` recurses once per character in V8's regexp interpreter.
      .filter((image) => image.startsWith("data:image/") || (image.length > 0 && !/[^A-Za-z0-9+/=\s]/.test(image)))
  );
}

/** The connection that draws, the request with the appearance its prompt uses, and the fallback connection. */
async function resolveAvatarGenerationRequest(db: DB, request: AvatarGenerationBody, drawing: boolean) {
  const body = { ...request };
  if (body.purpose !== undefined && !AVATAR_GENERATION_PURPOSES.includes(body.purpose)) {
    return {
      error: `purpose must be ${AVATAR_GENERATION_PURPOSES.slice(0, -1).join(", ")} or ${AVATAR_GENERATION_PURPOSES.at(-1)}`,
    } as const;
  }
  if (!body.connectionId) {
    return { error: "connectionId is required" as const };
  }
  // Only a picture of the character can be drawn from their sheet: not a place, a cover or the sheet itself.
  if (body.purpose === "background" || body.purpose === "cover" || body.purpose === "character-sheet") {
    delete body.characterSheetReference;
  }
  if (drawing ? appearanceMissingToDraw(body) : appearanceMissing(body)) {
    return { error: "appearance description is required" as const };
  }

  const connections = createConnectionsStorage(db);
  const chosen = await connections.getWithKey(body.connectionId);
  if (!chosen || chosen.provider !== "image_generation") {
    return { error: "Image generation connection not found or could not be decrypted" as const };
  }
  // A preview may come with only the pictures' roles.
  const takesPictures =
    sentReferenceImages(body).length > 0 ||
    (!drawing && Array.isArray(body.referenceRoles) && body.referenceRoles.length > 0);
  const conn = takesPictures ? await resolveReferenceImageConnection(connections, chosen) : chosen;
  if (sheetReferenceUnsupported(body, conn)) {
    return { error: SHEET_REFERENCE_UNSUPPORTED_MESSAGE };
  }
  const { appearance, fallback } = await resolveSheetAppearance(connections, body, conn);
  return { conn, body: { ...body, appearance }, fallback };
}

/** How many native NovelAI captions a connection takes: 0 for any connection that is not NovelAI V4+ on its own host. */
function nativeCaptionLimit(conn: { model?: unknown; baseUrl?: unknown }): number {
  return supportsNovelAiCharacterPrompts(conn) ? resolveNovelAiCharacterPromptLimit(String(conn.model ?? "")) : 0;
}

/**
 * What a package's image prompt writer needs to write for this connection as the Illustrator does: an Illustrator
 * prompt mode in full, `promptModeId` when it names one ("default" is Illustration), else the one selected as the
 * Illustrator's default (null while the Illustrator is not installed); and the native NovelAI captions the connection
 * takes (null for any other connection). The connection's own Image prompting instructions are on GET /api/connections.
 */
export async function describeAvatarPromptWriter(
  db: DB,
  connectionId: string | undefined,
  promptModeId: string | undefined,
) {
  const connections = createConnectionsStorage(db);
  const conn = connectionId ? await connections.getById(connectionId) : null;
  if (!conn || conn.provider !== "image_generation") {
    return refuse(404, "Image generation connection not found");
  }
  const limit = nativeCaptionLimit(conn);
  let illustratorPromptMode: { id: string; name: string; promptTemplate: string } | null = null;
  if (BUILT_IN_AGENTS.some((agent) => agent.id === "illustrator")) {
    const config = await createAgentsStorage(db).getByType("illustrator");
    const settings = resolveEffectiveAgentSettings({ agentType: "illustrator", settings: config?.settings ?? {} });
    const options = getAgentPromptTemplateOptions({
      promptTemplate: typeof config?.promptTemplate === "string" ? config.promptTemplate : "",
      fallbackPromptTemplate: getAgentFallbackPrompt("illustrator", settings),
      settings,
    });
    const wanted = promptModeId?.trim();
    const selectedId =
      wanted && options.some((entry) => entry.id === wanted) ? wanted : resolveDefaultAgentPromptTemplateId(settings);
    const option =
      options.find((entry) => entry.id === selectedId) ??
      options.find((entry) => entry.id === DEFAULT_AGENT_PROMPT_TEMPLATE_ID);
    if (option?.promptTemplate.trim()) {
      illustratorPromptMode = { id: option.id, name: option.name, promptTemplate: option.promptTemplate };
    }
  }
  return { illustratorPromptMode, characterPrompts: limit > 0 ? { limit } : null };
}

/** The prompt a generation would send, for the user to review before drawing. */
export async function previewAvatarGeneration(db: DB, request: AvatarGenerationBody) {
  const resolved = await resolveAvatarGenerationRequest(db, request, false);
  if ("error" in resolved) return refuse(400, resolved.error!);
  const body = resolved.body;

  const imageSettings = await loadImageGenerationUserSettings(db);
  const isCover = body.purpose === "cover";
  const purposeInfo = avatarGenerationPurposeInfo(body.purpose);
  const defaultSize = avatarGenerationDefaultSize(body.purpose, imageSettings);
  const dimensions = validateAvatarGenerationDimensions(
    body.width ?? defaultSize.width,
    body.height ?? defaultSize.height,
  );
  if ("error" in dimensions) return refuse(400, dimensions.error!);
  const { width, height } = dimensions;
  const imageDefaults = resolveConnectionImageDefaults(resolved.conn);
  const avatarStyleProfile = resolveImageStyleProfileForService(
    findImageStyleProfile(
      imageSettings.styleProfiles,
      body.styleProfileId || imageDefaults?.styleProfileId || imageSettings.styleProfiles.defaultProfileId,
    ),
    imageDefaults?.service,
  );
  const referenceLimit = imageConnectionReferencePictureLimit(avatarImageService(resolved.conn));
  const compiled = compileImagePrompt({
    kind: purposeInfo.kind,
    ...(await buildAvatarGenerationPrompt(
      createPromptOverridesStorage(db),
      {
        ...body,
        referenceRoles: sentAvatarReferenceRoles(
          body,
          referenceLimit,
          Array.isArray(body.referenceImages) ? body.referenceImages.length : undefined,
        ),
      },
      avatarStyleProfile,
      gallerySheetWantsTransparency(body.purpose, resolved.conn),
      gallerySheetUsesTransparencyTags(resolved.conn),
    )),
    negativePrompt: avatarGenerationNegativeTags(body, purposeInfo.kind),
    styleProfiles: imageSettings.styleProfiles,
    styleProfileId: body.styleProfileId,
    imageDefaults,
    hardNegative: purposeInfo.hardNegative,
    omitProfileSubjectTags: galleryPictureTemplateOwnsLayout(body.purpose) || body.purpose === "outfit",
  });
  const previewSize = resolveImagePromptReviewSize({
    connection: resolved.conn,
    prompt: compiled.prompt,
    width,
    height,
    imageDefaults,
  });

  return {
    items: [
      {
        id: avatarGenerationPromptId(body.name ?? (isCover ? "lorebook" : "character"), body.purpose),
        kind: purposeInfo.kind,
        title: `${purposeInfo.label}: ${body.name?.trim() || (isCover ? "Lorebook" : "Character")}`,
        prompt: compiled.prompt,
        negativePrompt: compiled.negativePrompt,
        width: previewSize.width,
        height: previewSize.height,
      },
    ],
  };
}

/** Draw the picture. `onFallback` tells the client when a fallback connection drew it. */
export async function generateAvatarImage(
  db: DB,
  request: AvatarGenerationBody,
  onFallback: GenerationFallbackNotifier,
) {
  const resolved = await resolveAvatarGenerationRequest(db, request, true);
  if ("error" in resolved) return refuse(400, resolved.error!);

  const { conn, body, fallback: imageFallback } = resolved;
  const imageSettings = await loadImageGenerationUserSettings(db);
  const isCover = body.purpose === "cover";
  const purposeInfo = avatarGenerationPurposeInfo(body.purpose);
  const defaultSize = avatarGenerationDefaultSize(body.purpose, imageSettings);
  const dimensions = validateAvatarGenerationDimensions(
    body.width ?? defaultSize.width,
    body.height ?? defaultSize.height,
  );
  if ("error" in dimensions) return refuse(400, dimensions.error!);
  const { width, height } = dimensions;
  const rawPromptOverrides: unknown[] = Array.isArray(body.promptOverrides) ? body.promptOverrides : [];
  const promptOverrideById = new Map(
    rawPromptOverrides.flatMap((item) => {
      if (!item || typeof item !== "object") return [];
      const override = item as Record<string, unknown>;
      if (typeof override.id !== "string" || typeof override.prompt !== "string") return [];
      return [
        [
          override.id,
          {
            prompt: override.prompt.trim(),
            negativePrompt:
              typeof override.negativePrompt === "string" ? override.negativePrompt.trim() || undefined : undefined,
          },
        ] as const,
      ];
    }),
  );
  const promptOverride = promptOverrideById.get(
    avatarGenerationPromptId(body.name ?? (isCover ? "lorebook" : "character"), body.purpose),
  );
  // Pictures past what the connection takes are not sent; the window shows them as "Not sent".
  const referenceImages = sentReferenceImages(body).slice(
    0,
    imageConnectionReferencePictureLimit(avatarImageService(conn)),
  );
  const referenceRoles = sentAvatarReferenceRoles(body, referenceImages.length, referenceImages.length);
  requireReadableSheet(request.appearance, referenceImages);

  const imgModel = conn.model || "";
  const imgBaseUrl = conn.baseUrl || "https://image.pollinations.ai";
  const imgApiKey = conn.apiKey || "";
  const imgSource = conn.imageGenerationSource || imgModel;
  const imgServiceHint = conn.imageService || imgSource;
  const imageDefaults = resolveConnectionImageDefaults(conn);
  const avatarStyleProfile = resolveImageStyleProfileForService(
    findImageStyleProfile(
      imageSettings.styleProfiles,
      body.styleProfileId || imageDefaults?.styleProfileId || imageSettings.styleProfiles.defaultProfileId,
    ),
    imageDefaults?.service,
  );
  const seeThrough = gallerySheetWantsTransparency(body.purpose, conn);
  const compiled = promptOverride
    ? {
        prompt: promptOverride.prompt,
        negativePrompt: promptOverride.negativePrompt || "",
      }
    : compileImagePrompt({
        kind: purposeInfo.kind,
        ...(await buildAvatarGenerationPrompt(
          createPromptOverridesStorage(db),
          { ...body, referenceRoles },
          avatarStyleProfile,
          seeThrough,
          seeThrough && gallerySheetUsesTransparencyTags(conn),
        )),
        negativePrompt: avatarGenerationNegativeTags(body, purposeInfo.kind),
        styleProfiles: imageSettings.styleProfiles,
        styleProfileId: body.styleProfileId,
        imageDefaults,
        hardNegative: purposeInfo.hardNegative,
        omitProfileSubjectTags: galleryPictureTemplateOwnsLayout(body.purpose) || body.purpose === "outfit",
      });

  // Any connection keeps them: generateImage sends them natively where NovelAI takes them, else as prompt lines.
  const captionNames = (Array.isArray(body.characterPrompts) ? body.characterPrompts : []).map((entry) =>
    entry && typeof entry === "object" && typeof (entry as { name?: unknown }).name === "string"
      ? (entry as { name: string }).name.trim()
      : "",
  );
  const characterPrompts = sanitizeCharacterPrompts(
    body.characterPrompts,
    captionNames.filter(Boolean),
    nativeCaptionLimit(conn) || NOVELAI_V5_MAX_CHARACTER_PROMPTS,
  );

  const debugOverrideEnabled = body.debugMode === true || isDebugAgentsEnabled();
  logDebugOverride(
    debugOverrideEnabled,
    "[debug/characters/%s-generation] prompt:\n%s",
    body.purpose ?? "avatar",
    compiled.prompt,
  );
  if (characterPrompts.length) {
    logDebugOverride(
      debugOverrideEnabled,
      "[debug/characters/%s-generation] character prompts:\n%s",
      body.purpose ?? "avatar",
      JSON.stringify(characterPrompts, null, 2),
    );
  }
  if (compiled.negativePrompt) {
    logDebugOverride(
      debugOverrideEnabled,
      "[debug/characters/%s-generation] negative prompt:\n%s",
      body.purpose ?? "avatar",
      compiled.negativePrompt,
    );
  }

  // A tag model draws each sticker as its own picture, laid out on the sheet here, so the sheet has as many
  // stickers as asked and the gallery cuts them in order.
  const stickersDrawnEach = promptOverride
    ? null
    : await gallerySheetStickersDrawnEach(
        createPromptOverridesStorage(db),
        body,
        avatarStyleProfile,
        imageDefaults?.service,
      );
  if (stickersDrawnEach) {
    try {
      const pictures: Buffer[] = [];
      let firstPrompt: { prompt: string; negativePrompt: string } | null = null;
      let lastResult: Awaited<ReturnType<typeof generateImage>> | null = null;
      for (const sticker of stickersDrawnEach) {
        const stickerPrompt = compileImagePrompt({
          kind: purposeInfo.kind,
          ...(await buildAvatarGenerationPrompt(
            createPromptOverridesStorage(db),
            { ...body, stickers: [sticker], referenceRoles },
            avatarStyleProfile,
            seeThrough,
            seeThrough && gallerySheetUsesTransparencyTags(conn),
            true,
          )),
          styleProfiles: imageSettings.styleProfiles,
          styleProfileId: body.styleProfileId,
          imageDefaults,
          hardNegative: purposeInfo.hardNegative,
          omitProfileSubjectTags: galleryPictureTemplateOwnsLayout(body.purpose),
        });
        firstPrompt ??= stickerPrompt;
        logDebugOverride(
          debugOverrideEnabled,
          "[debug/characters/%s-generation] %s prompt:\n%s",
          body.purpose,
          sticker,
          stickerPrompt.prompt,
        );
        lastResult = await generateImage(imgModel, imgBaseUrl, imgApiKey, imgServiceHint, {
          prompt: stickerPrompt.prompt,
          negativePrompt: stickerPrompt.negativePrompt || undefined,
          model: imgModel || undefined,
          width: GALLERY_STICKER_PICTURE_SIZE,
          height: GALLERY_STICKER_PICTURE_SIZE,
          keepRequestedSize: true,
          referenceImage: referenceImages[0],
          referenceImages: referenceImages.length > 1 ? referenceImages : undefined,
          ...(body.preferReferenceOutfit === false ? { preferReferenceOutfit: false } : {}),
          imageEndpointId: conn.imageEndpointId || undefined,
          comfyWorkflow: conn.comfyuiWorkflow || undefined,
          imageDefaults,
          quality: resolveConnectionImageQuality(conn),
          ...(seeThrough ? { transparentBackground: true, preserveProviderOutput: true } : {}),
          debugMode: debugOverrideEnabled,
          fallback: imageFallback,
          onFallback,
        });
        pictures.push(Buffer.from(lastResult.base64, "base64"));
      }
      const { cols, rows } = gallerySheetGrid(pictures.length);
      const sheet = await composeGallerySheet(pictures, { cols, rows, width, height, seeThrough });
      return {
        image: `data:image/png;base64,${sheet.toString("base64")}`,
        prompt: firstPrompt?.prompt ?? "",
        generation: buildChatImageGenerationRecord({
          prompt: firstPrompt?.prompt ?? "",
          negativePrompt: firstPrompt?.negativePrompt,
          connectionId: lastResult?.effectiveConnection?.connectionId ?? conn.id,
        }),
        width,
        height,
        provider: lastResult?.effectiveConnection?.provider ?? conn.provider,
        model: lastResult?.effectiveConnection?.model || imgModel,
      };
    } catch (err) {
      logger.error(err, "%s generation failed", purposeInfo.label);
      return refuse(500, err instanceof Error ? err.message : `${purposeInfo.label} generation failed`);
    }
  }

  try {
    const result = await generateImage(imgModel, imgBaseUrl, imgApiKey, imgServiceHint, {
      prompt: compiled.prompt,
      negativePrompt: compiled.negativePrompt || undefined,
      model: imgModel || undefined,
      width,
      height,
      // The window states this canvas (Image settings' size for the purpose), so NovelAI's "Choose resolution
      // from character count" keeps it instead of swapping in a portrait or square size.
      keepRequestedSize: true,
      referenceImage: referenceImages[0],
      referenceImages: referenceImages.length > 1 ? referenceImages : undefined,
      ...(body.preferReferenceOutfit === false ? { preferReferenceOutfit: false } : {}),
      ...(characterPrompts.length ? { characterPrompts } : {}),
      imageEndpointId: conn.imageEndpointId || undefined,
      comfyWorkflow: conn.comfyuiWorkflow || undefined,
      imageDefaults,
      quality: resolveConnectionImageQuality(conn),
      // A see-through sheet keeps its alpha: no WebP re-encode, and the gallery skips keying a sheet already clear.
      ...(seeThrough ? { transparentBackground: true, preserveProviderOutput: true } : {}),
      ...(body.purpose === "background" ? { sceneBackground: true } : {}),
      animation:
        body.animation && typeof body.animation === "object" ? resolveOpenAIGifAnimation(body.animation) : undefined,
      debugMode: debugOverrideEnabled,
      fallback: imageFallback,
      onFallback,
    });
    return {
      image: `data:${result.mimeType};base64,${result.base64}`,
      prompt: result.effectivePrompt ?? compiled.prompt,
      generation: buildChatImageGenerationRecord({
        prompt: compiled.prompt,
        negativePrompt: compiled.negativePrompt,
        connectionId: result.effectiveConnection?.connectionId ?? conn.id,
        seed: result.seed,
        requestSize: result.requestSize ?? { width, height },
        ...(characterPrompts.length ? { characterPrompts } : {}),
      }),
      width: result.width,
      height: result.height,
      provider: result.effectiveConnection?.provider ?? conn.provider,
      model: result.effectiveConnection?.model || imgModel,
    };
  } catch (err) {
    if (err instanceof ImageAnimationUnsupportedError || err instanceof ImageFileOutputRequiredError) {
      return refuse(400, err.message, { code: err.code });
    }
    logger.error(err, "%s generation failed", purposeInfo.label);
    return refuse(500, err instanceof Error ? err.message : `${purposeInfo.label} generation failed`);
  }
}
