import { supportsNovelAiCharacterPrompts } from "../image/character-prompts.js";
// Game: On-the-fly Asset Generation
//
// Generates NPC portraits and location backgrounds
// mid-game using the user's image generation connection.
// Called from the scene-wrap pipeline when
// `enableSpriteGeneration` is active.

import {
  generateCheckedPicture,
  pictureDataUrl,
  type PictureCheckLine,
  type PictureCheckMode,
} from "../decision/picture-decisions.js";
import type { DecisionBackend } from "../decision/decision-default.js";
import { existsSync, readdirSync, renameSync, unlinkSync } from "node:fs";
import { sha256Hex } from "../../utils/sha256.js";
import { logger } from "../../lib/logger.js";
import { basename, extname, join } from "../../platform/host-path.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { generateImage, type ImageGenRequest, type ImageGenResult } from "../image/image-generation.js";
import { formatGeneratedImageForStorage } from "../image/generated-image-format.js";
import { buildAssetManifest, GAME_ASSETS_DIR } from "./asset-manifest.service.js";
import {
  moveBackgroundAssignment,
  readBackgroundLibraryOrganization,
  writeBackgroundLibraryOrganization,
} from "../background-library-organization.js";
import {
  readBackgroundMeta,
  readBackgroundMetaForUpdate,
  updateBackgroundMeta,
  writeBackgroundMeta,
  type BackgroundMeta,
} from "../background-library-meta.js";
import type { PromptOverridesStorage } from "../storage/prompt-overrides.storage.js";
import {
  hasActivePromptOverride,
  loadPrompt,
  GAME_NPC_PORTRAIT,
  GAME_BACKGROUND,
  MAPS_LOCATION_ARTWORK,
  GAME_SCENE_ILLUSTRATION,
} from "../prompt-overrides/index.js";
import {
  BACKGROUND_WEATHER_VERSIONS,
  backgroundTimeOfDay,
  backgroundTimeOfDayFromWords,
  backgroundVersionInstruction,
  backgroundVersionTags,
  isTagPromptImageService,
  resolveImageEditCapabilities,
  backgroundVersionNameFits,
  backgroundVersionStem,
  backgroundWeatherVersion,
  inferImageSource,
  parseBackgroundWeatherVersionName,
  type BackgroundTimeOfDay,
  type BackgroundWeatherVersionKey,
  type SceneShelter,
  type ImageGenerationDefaultsProfile,
  type ImageGenerationQuality,
  type ImageStyleProfileSettings,
  type SceneIllustrationCharacterPrompt,
  utf8ByteLength,
  bytesToBase64,
} from "@marinara-engine/shared";
import type { ImageGenerationSize } from "../image/image-generation-settings.js";
import { compileImagePrompt } from "../image/image-prompt-compiler.js";
import { loadGameStoryboardImagePrompt } from "../image/game-storyboard-image-prompt.js";
import { SPATIAL_LOCATION_REFERENCE_PROMPT_LINE } from "../image/spatial-location-reference.js";
import { writeFileAtomicSync } from "../../platform/atomic-write.js";
import {
  fileInfoSync,
  listFolderSync,
  makeFolderSync,
  pathExists,
  readFileBytes,
  readFileHead,
  readTextFile,
  removeFileSync,
} from "../../platform/files.js";
import { GENERATED_GAME_BACKGROUND_EXTS } from "../../platform/game-illustration-files.js";
import { getSharp, type SharpFn } from "../../utils/sharp.js";

const NPC_AVATAR_DIR = dataPath(DATA_DIR, "npcAvatars");
const CHAT_BACKGROUND_DIR = dataPath(DATA_DIR, "backgrounds");
/** Scene prompt and painted weather of each generated chat background, for its weather versions. */
const CHAT_BACKGROUND_SCENES_PATH = join(CHAT_BACKGROUND_DIR, "scenes.json");
export const DEFAULT_GAME_BACKGROUND_SIZE: ImageGenerationSize = { width: 1280, height: 720 };
export const DEFAULT_GAME_PORTRAIT_SIZE: ImageGenerationSize = { width: 1024, height: 1024 };
const GAME_BACKGROUND_EXT_SET = new Set<string>(GENERATED_GAME_BACKGROUND_EXTS);
const GENERATED_BACKGROUND_MAX_INPUT_PIXELS = 32_000_000;
const GAME_PORTRAIT_NEGATIVE_PROMPT =
  "text, letters, captions, subtitles, UI, watermark, logo, signature, speech bubble, split screen, panel, collage, contact sheet, grid, four portraits, multiple portraits, duplicated face, extra head, extra person, bad anatomy, low quality";
const GAME_BACKGROUND_NEGATIVE_PROMPT =
  "text, letters, captions, subtitles, UI, watermark, logo, signature, foreground character, main character, named character, portrait, close-up person, posed subject, split screen, panel, collage, contact sheet, grid, multiple frames, low quality";
const GAME_ILLUSTRATION_NEGATIVE_PROMPT =
  "text, letters, captions, subtitles, UI, watermark, logo, signature, speech bubble, split screen, panel, collage, contact sheet, character sheet, grid, four images, duplicated face, extra head, unrelated character, bad anatomy, low quality";
const MAX_GENERATED_ASSET_SLUG_BYTES = 180;
const DEFAULT_SCENE_ILLUSTRATION_REFERENCE_IMAGE_LIMIT = 4;
const OPENAI_COMPAT_SCENE_ILLUSTRATION_REFERENCE_IMAGE_LIMIT = 16;
const NARROW_SCENE_ILLUSTRATION_REFERENCE_IMAGE_LIMIT = 3;
const SINGLE_SCENE_ILLUSTRATION_REFERENCE_IMAGE_LIMIT = 1;
const SCENE_ILLUSTRATION_IMAGE_BACKENDS = new Set([
  "openai",
  "nanogpt",
  "openrouter",
  "pollinations",
  "stability",
  "togetherai",
  "novelai",
  "horde",
  "xai",
  "comfyui",
  "automatic1111",
  "runpod_comfyui",
  "gemini_image",
]);

type GameBackgroundImage = {
  buffer: Buffer;
  ext: string;
};

function normalizeSceneIllustrationImageSource(value: string | null | undefined): string {
  const normalized = (value ?? "").trim().toLowerCase();
  if (normalized === "drawthings") return "automatic1111";
  return SCENE_ILLUSTRATION_IMAGE_BACKENDS.has(normalized) ? normalized : "";
}

function resolveSceneIllustrationImageBackend(
  req: Pick<SceneIllustrationGenRequest, "imgSource" | "imgModel" | "imgBaseUrl" | "imgService">,
): string {
  const inferred = inferImageSource(req.imgModel || req.imgSource || "", req.imgBaseUrl || "");
  const explicit = normalizeSceneIllustrationImageSource(req.imgService || req.imgSource);
  if (!explicit) return inferred;
  if (explicit === "openai" && inferred === "gemini_image") return inferred;
  return explicit;
}

export function resolveSceneIllustrationGenerationConcurrency(
  req: Pick<SceneIllustrationGenRequest, "imgSource" | "imgModel" | "imgBaseUrl" | "imgService">,
  requestedConcurrency: number,
): number {
  const concurrency = Math.max(1, Math.trunc(requestedConcurrency));
  return resolveSceneIllustrationImageBackend(req) === "novelai" ? 1 : concurrency;
}

export function supportsSceneIllustrationStructuredCharacterPrompts(
  req: Pick<SceneIllustrationGenRequest, "imgSource" | "imgModel" | "imgBaseUrl" | "imgService">,
): boolean {
  return (
    resolveSceneIllustrationImageBackend(req) === "novelai" &&
    supportsNovelAiCharacterPrompts({ baseUrl: req.imgBaseUrl, model: req.imgModel })
  );
}

export function resolveSceneIllustrationReferenceImageLimit(
  req: Pick<SceneIllustrationGenRequest, "imgSource" | "imgModel" | "imgBaseUrl" | "imgService">,
): number {
  const backend = resolveSceneIllustrationImageBackend(req);
  const model = [req.imgModel, req.imgSource, req.imgService].filter(Boolean).join(" ").toLowerCase();
  const isGeminiImageModel = model.includes("gemini") && model.includes("image");

  if (backend === "openrouter" && (model.includes("nano-banana") || isGeminiImageModel)) return 14;
  if (backend === "gemini_image" || isGeminiImageModel) {
    if (model.includes("gemini-3-pro-image")) return 5;
    return DEFAULT_SCENE_ILLUSTRATION_REFERENCE_IMAGE_LIMIT;
  }

  if (backend === "nanogpt" || backend === "xai") return NARROW_SCENE_ILLUSTRATION_REFERENCE_IMAGE_LIMIT;
  if (backend === "automatic1111" || backend === "stability" || backend === "pollinations") {
    return SINGLE_SCENE_ILLUSTRATION_REFERENCE_IMAGE_LIMIT;
  }
  if (backend === "openai" || backend === "openrouter" || backend === "novelai") {
    return OPENAI_COMPAT_SCENE_ILLUSTRATION_REFERENCE_IMAGE_LIMIT;
  }
  return DEFAULT_SCENE_ILLUSTRATION_REFERENCE_IMAGE_LIMIT;
}

function sceneIllustrationReferenceImagesForProvider(req: SceneIllustrationGenRequest): string[] {
  const references = req.referenceImages?.map((reference) => reference.trim()).filter(Boolean) ?? [];
  if (references.length === 0) return [];
  return references.slice(0, resolveSceneIllustrationReferenceImageLimit(req));
}

/** Return the extension implied by known image file signatures. */
function detectImageExt(buffer: Buffer): string | null {
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return "png";
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "jpg";
  if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return "gif";
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "webp";
  }
  if (buffer[4] === 0x66 && buffer[5] === 0x74 && buffer[6] === 0x79 && buffer[7] === 0x70) {
    const brand = buffer.subarray(8, 12).toString("ascii").toLowerCase();
    if (brand.startsWith("avif") || brand.startsWith("avis")) return "avif";
  }
  return null;
}

/** Prefer the actual encoded bytes, then fall back to provider metadata. */
function normalizeGeneratedImageExt(result: Pick<ImageGenResult, "mimeType" | "ext">, buffer: Buffer): string {
  const detectedExt = detectImageExt(buffer);
  if (detectedExt) return detectedExt;

  const ext = result.ext.trim().toLowerCase().replace(/^\./, "");
  if (GAME_BACKGROUND_EXT_SET.has(ext)) return ext === "jpeg" ? "jpg" : ext;

  const mime = result.mimeType.toLowerCase();
  if (mime.includes("jpeg") || mime.includes("jpg")) return "jpg";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("avif")) return "avif";
  if (mime.includes("gif")) return "gif";
  return "png";
}

/** Resize generated backgrounds through sharp when available, then encode them once in the chosen storage format.
 *  Callers request the provider's own output, so the WebP setting never re-encodes a lossy copy as PNG. */
async function gameBackgroundImage(result: ImageGenResult, size: ImageGenerationSize): Promise<GameBackgroundImage> {
  let resized = result;
  const sharp = await getSharp();
  if (sharp) {
    try {
      const buffer = await sharp(Buffer.from(result.base64, "base64"), {
        limitInputPixels: GENERATED_BACKGROUND_MAX_INPUT_PIXELS,
        failOn: "warning",
      })
        .resize(size.width, size.height, { fit: "cover", position: "centre" })
        .png()
        .toBuffer();
      resized = { ...result, base64: buffer.toString("base64"), mimeType: "image/png", ext: "png" };
    } catch (err) {
      logger.warn(err, "[game-asset-gen] Failed to resize generated game background; saving original image");
    }
  }
  const stored = await formatGeneratedImageForStorage(resized);
  const buffer = Buffer.from(stored.base64, "base64");
  return { buffer, ext: normalizeGeneratedImageExt(stored, buffer) };
}

function generatedBackgroundPath(targetDir: string, slug: string, ext: string): string {
  return join(targetDir, `${slug}.${ext}`);
}

/** Find an existing generated background regardless of the saved image format. */
async function existingGeneratedBackgroundPath(targetDir: string, slug: string): Promise<string | null> {
  for (const ext of GENERATED_GAME_BACKGROUND_EXTS) {
    const candidate = generatedBackgroundPath(targetDir, slug, ext);
    if (await isUsableGeneratedImagePath(candidate)) return candidate;
  }
  return null;
}

// A remade chat background is saved as `<slug>--2`, `<slug>--3`…, beside the earlier pictures of the place.
// Generated slugs never hold "--", so no other place's picture can match these names.
const GENERATED_BACKGROUND_REMAKE = /^--(\d{1,6})\.([a-z0-9]+)$/u;

/** The newest usable picture of a generated place: its latest remake, or the first picture. */
export async function latestGeneratedBackgroundPath(targetDir: string, slug: string): Promise<string | null> {
  let latest: { take: number; path: string } | null = null;
  for (const file of listFolderSync(targetDir)) {
    if (!file.startsWith(`${slug}--`)) continue;
    const match = GENERATED_BACKGROUND_REMAKE.exec(file.slice(slug.length));
    if (!match || !(GENERATED_GAME_BACKGROUND_EXTS as readonly string[]).includes(match[2]!)) continue;
    const take = Number(match[1]);
    const path = join(targetDir, file);
    if ((!latest || take > latest.take) && (await isUsableGeneratedImagePath(path))) latest = { take, path };
  }
  return latest?.path ?? (await existingGeneratedBackgroundPath(targetDir, slug));
}

/** The name for a new picture of a place that already has one: the next free `<slug>--N`. */
export function nextGeneratedBackgroundSlug(targetDir: string, slug: string): string {
  let highest = 1;
  for (const file of listFolderSync(targetDir)) {
    if (!file.startsWith(`${slug}--`)) continue;
    const match = GENERATED_BACKGROUND_REMAKE.exec(file.slice(slug.length));
    if (match) highest = Math.max(highest, Number(match[1]));
  }
  return `${slug}--${highest + 1}`;
}

/** After a new background is written, delete other-format copies of the slug so every lookup finds the new file.
 *  Returns the removed filenames. */
function removeOtherGeneratedBackgroundFormats(targetDir: string, slug: string, keptExt: string): string[] {
  const removed: string[] = [];
  for (const ext of GENERATED_GAME_BACKGROUND_EXTS) {
    if (ext === keptExt) continue;
    const candidate = generatedBackgroundPath(targetDir, slug, ext);
    if (!pathExists(candidate)) continue;
    try {
      removeFileSync(candidate);
      removed.push(basename(candidate));
    } catch (err) {
      logger.warn(err, "[game-asset-gen] Could not remove the previous background %s", candidate);
    }
  }
  return removed;
}

/** A chat or setting can still name a generated background that a regeneration replaced with another format.
 *  Returns the replacement file, or null. */
export async function replacedGeneratedChatBackgroundPath(filename: string): Promise<string | null> {
  const ext = extname(filename).slice(1).toLowerCase();
  if (!filename.startsWith("generated-") || !GAME_BACKGROUND_EXT_SET.has(ext)) return null;
  return await existingGeneratedBackgroundPath(CHAT_BACKGROUND_DIR, filename.slice(0, -ext.length - 1));
}

async function existingGeneratedPortraitPath(targetDir: string, slug: string): Promise<string | null> {
  for (const ext of GENERATED_GAME_BACKGROUND_EXTS) {
    const candidate = join(targetDir, `${slug}.${ext}`);
    if (await isUsableGeneratedImagePath(candidate)) return candidate;
  }
  return null;
}

/**
 * A picture file that exists, is not empty, and starts with a known image signature. Its first bytes are read
 * asynchronously: on a phone a synchronous read is refused for a file nothing made readable
 * (platform-web/device-files.ts), and this would take that refusal for a picture that is not there.
 */
export async function isUsableGeneratedImagePath(filePath: string): Promise<boolean> {
  try {
    if (!pathExists(filePath)) return false;
    const stat = fileInfoSync(filePath);
    if (!stat.isFile || stat.size <= 0) return false;
    // The file signature is in the first bytes; large pictures aren't read whole just to check.
    return detectImageExt(await readFileHead(filePath, 16)) !== null;
  } catch {
    return false;
  }
}

function readChatBackgroundMeta(): BackgroundMeta {
  return readBackgroundMeta(CHAT_BACKGROUND_DIR);
}

/** Throws when meta.json exists but cannot be read, so a write never replaces it with a partial copy. */
function readChatBackgroundMetaForUpdate(): BackgroundMeta {
  return readBackgroundMetaForUpdate(CHAT_BACKGROUND_DIR);
}

function writeChatBackgroundMeta(meta: BackgroundMeta): void {
  writeBackgroundMeta(CHAT_BACKGROUND_DIR, meta);
}

const CHAT_BACKGROUND_TAG_MAX = 80;

/** A tag kept to the length limit at a word boundary, so a long reason never ends mid-word ("a rainy stre"). */
function chatBackgroundTagText(value: string): string {
  const clean = value.trim().replace(/\s+/g, " ");
  if (clean.length <= CHAT_BACKGROUND_TAG_MAX) return clean;
  const candidate = clean.slice(0, CHAT_BACKGROUND_TAG_MAX + 1);
  const boundary = candidate.lastIndexOf(" ");
  return (boundary > 0 ? candidate.slice(0, boundary) : clean.slice(0, CHAT_BACKGROUND_TAG_MAX))
    .replace(/[\s,;:.-]+$/u, "")
    .trim();
}
export function chatBackgroundTags(req: ChatBackgroundGenRequest, slug: string): string[] {
  const tags = new Set<string>(["generated", req.sourceMode ?? "roleplay", slug.replace(/-/g, " ")]);
  for (const value of [req.locationSlug, req.reason, ...(req.tags ?? [])]) {
    if (!value) continue;
    const clean = chatBackgroundTagText(value);
    if (clean) tags.add(clean);
  }
  return Array.from(tags).filter(Boolean);
}

export async function readAvatarBase64(avatarPath: string | null | undefined): Promise<string | undefined> {
  if (!avatarPath) return undefined;
  const cleanAvatarPath = avatarPath.split("?")[0] ?? avatarPath;
  const parts = cleanAvatarPath.split("/").filter(Boolean);
  if (parts.some((part) => part === ".." || part.includes("\\"))) return undefined;

  let diskPath: string | null = null;
  if (cleanAvatarPath.startsWith("/api/avatars/file/")) {
    const filename = parts.at(-1);
    if (filename) diskPath = dataPath(DATA_DIR, "avatars", filename);
  } else if (cleanAvatarPath.startsWith("/api/avatars/npc/")) {
    const chatId = parts.at(-2);
    const filename = parts.at(-1);
    if (chatId && filename) diskPath = dataPath(DATA_DIR, "npcAvatars", chatId, filename);
  } else if (cleanAvatarPath.startsWith("avatars/")) {
    diskPath = join(DATA_DIR, ...parts);
  }

  if (!diskPath) return undefined;
  try {
    if (!pathExists(diskPath)) return undefined;
    return bytesToBase64(await readFileBytes(diskPath));
  } catch {
    return undefined;
  }
}

/** Sanitise a name into a safe filesystem slug. */
function safeName(name: string): string {
  const trimmed = name.trim();
  const slug = trimmed
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  if (slug || !trimmed) return slug;
  return `asset-${sha256Hex(trimmed).slice(0, 8)}`;
}

function truncateSlugByBytes(slug: string, maxBytes: number): string {
  let truncated = slug;
  while (utf8ByteLength(truncated) > maxBytes) {
    truncated = truncated.slice(0, -1);
  }
  return truncated.replace(/-+$/g, "");
}

export function safeGeneratedAssetSlug(name: string, opts: { maxBytes?: number; suffix?: string } = {}): string {
  const maxBytes = opts.maxBytes ?? MAX_GENERATED_ASSET_SLUG_BYTES;
  const slug = safeName(name) || "asset";
  const suffix = opts.suffix ? safeName(opts.suffix) : "";
  const candidate = suffix ? `${slug}-${suffix}` : slug;
  if (utf8ByteLength(candidate) <= maxBytes) return candidate;

  const hash = sha256Hex(slug).slice(0, 8);
  const tail = [hash, suffix].filter(Boolean).join("-");
  const prefixBudget = Math.max(1, maxBytes - utf8ByteLength(tail) - 1);
  const prefix = truncateSlugByBytes(slug, prefixBudget) || "asset";
  return `${prefix}-${tail}`;
}

function npcPortraitSlug(req: NpcPortraitRequest): string {
  const identityHash = sha256Hex([req.npcName, req.appearance, req.gender ?? "", req.pronouns ?? ""].join("\n")).slice(
    0,
    8,
  );
  return safeGeneratedAssetSlug(req.npcName, {
    maxBytes: 160,
    suffix: identityHash,
  });
}

/**
 * The subject of an NPC description: its first clause, before what the NPC does, holds or saw. "A ferry girl who
 * saw a knight's horse" is about a girl, not a horse.
 */
function npcDescriptionSubject(description: string): string {
  return (
    description
      .trim()
      .split(
        /[.;:,!?\n(]|\s(?:who|that|which|whose|with|holding|riding|carrying|wearing|near|beside|by|from|of|and|but|saw|has|had|owns|keeps|rides|loves)\s/iu,
      )[0] ?? ""
  ).trim();
}

/**
 * The NPC's species cue, from its name and the subject of its description only: an animal the description goes on to
 * mention is not the NPC. A subject named as a person ("a ferry girl") is human whatever the name says.
 */
function deriveNpcNonHumanCue(npcName: string, description: string): string | null {
  const subject = npcDescriptionSubject(description);
  const personSubject =
    /\b(?:girl|boy|man|woman|lady|gentleman|person|human|child|kid|teen(?:ager)?|knight|soldier|guard|merchant|farmer|priest(?:ess)?|king|queen|prince(?:ss)?)\b/i.test(
      subject,
    );
  return deriveExplicitNonHumanCue(personSubject ? subject : `${npcName} ${subject}`);
}

function deriveExplicitNonHumanCue(value: string): string | null {
  const match = value.match(
    /\b(?:xenomorph|extraterrestrial|alien|biomechanical|insectoid|reptilian|avian|amphibian|android|robot|synth(?:etic)?|animal|cat|kitten|dog|puppy|wolf|fox|bird|raven|crow|owl|horse|deer|rabbit|rat|mouse|snake|lizard|dragon|beast|creature|monster|spirit|ghost|construct|golem|doll|object|statue|mascot|non[-\s]?human|anthropomorphic|feral|quadruped)\b/i,
  );
  if (!match?.[0]) return null;
  const cue = match[0].toLowerCase().replace(/\s+/g, "-");
  return cue === "non-human" || cue === "nonhuman" ? "non-human creature" : cue;
}

function normalizeNpcGenderCue(gender: string | null | undefined, pronouns: string | null | undefined, text: string) {
  const explicit = `${gender ?? ""} ${pronouns ?? ""}`.toLowerCase();
  if (/\b(?:non[-\s]?binary|enby|androgynous|genderless|agender|they\/them)\b/.test(explicit)) {
    return "androgynous";
  }
  if (/\b(?:female|woman|girl|lady|feminine|she\/her|she|her)\b/.test(explicit)) return "female";
  if (/\b(?:male|man|boy|gentleman|masculine|he\/him|he|him|his)\b/.test(explicit)) return "male";

  const lower = text.toLowerCase();
  if (/\b(?:non[-\s]?binary|enby|androgynous|genderless|agender)\b/.test(lower)) return "androgynous";
  // The words that say it most often win: "an old man who misses her" is a man, not a woman.
  const female = lower.match(/\b(?:she|her|hers|herself|woman|female|girl|lady)\b/g)?.length ?? 0;
  const male = lower.match(/\b(?:he|him|his|himself|man|male|boy|gentleman)\b/g)?.length ?? 0;
  if (female === male) return null;
  return female > male ? "female" : "male";
}

/** The NPC's age as a tag: "adult" unless the description says otherwise, nothing when it gives an age in years. */
function npcAgeTag(context: string): string {
  return deriveNpcAgeCue(context) ?? (/\byears?[-\s]old\b/iu.test(context) ? "" : "adult");
}

function deriveNpcAgeCue(text: string): string | null {
  const lower = text.toLowerCase();
  const decade = lower.match(
    /\b(?:early|mid|late)\s+(?:twenties|thirties|forties|fifties|sixties|seventies|eighties)\b/,
  );
  if (decade?.[0]) return decade[0];
  // "an old man", "a wizened crone", "in his seventies": an old person, not the default adult (QC Dec 8 p10-10).
  if (
    /\b(?:old|aged|ancient)\s+(?:[a-z-]+\s+)?(?:man|woman|men|women|lady|gentleman|crone|hermit|sailor|fisherman|soldier|veteran|priest|priestess|wizard|witch|mage|knight|farmer|merchant|beggar|scholar|healer)\b/.test(
      lower,
    ) ||
    /\b(?:wizened|wrinkled|grizzled|crone|grandfather|grandmother|grandpa|grandma|greybeard|graybeard|white[-\s]bearded|grey[-\s]bearded|gray[-\s]bearded|in (?:his|her|their) (?:sixties|seventies|eighties|nineties))\b/.test(
      lower,
    )
  ) {
    return "elderly";
  }
  const ageLabel = lower.match(/\b(?:young adult|middle[-\s]aged|elderly|senior|adult|teen(?:ager)?|child|kid)\b/);
  if (ageLabel?.[0]) return ageLabel[0].replace(/\s+/, " ");

  const adultMilestones = [
    /\b(?:owner|employee|business|agency|rent|debt|pay off|mercenary work|adventuring guilds?)\b/,
    /\b(?:joined the army|basic training|deployed|shipped off|fight in the war|crew)\b/,
    /\b(?:high\s*school dropout|expelled|academy|final exam)\b/,
    /\b(?:refugee|moved to|save enough money|opened)\b/,
  ];
  const score = adultMilestones.reduce((count, pattern) => count + (pattern.test(lower) ? 1 : 0), 0);
  return score >= 2 ? "young adult" : null;
}

function normalizeVisualTag(value: string): string | null {
  const tag = value
    .toLowerCase()
    .replace(/\b(?:her|his|their|the|a|an|with|has|have|having|is|are|was|were)\b/g, " ")
    .replace(/[^a-z0-9 -]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!tag || tag.length > 48) return null;
  if (/\b(?:someone|something|nothing|thing|person|people|room|scene)\b/.test(tag)) return null;
  return tag;
}

function addUniqueVisualTag(tags: string[], value: string | null | undefined): void {
  const tag = value ? normalizeVisualTag(value) : null;
  if (!tag || tags.some((existing) => existing.toLowerCase() === tag)) return;
  tags.push(tag);
}

function collectNpcVisualAttributeTags(text: string): string[] {
  const tags: string[] = [];
  const clean = text.replace(/\s+/g, " ");
  const nounPattern =
    /\b((?:short|long|curly|wavy|straight|messy|neat|dark|light|pale|bright|piercing|deep|warm|cool|grey|gray|blue|green|hazel|brown|black|blonde|blond|auburn|red|white|silver|golden|olive|tan|tanned|fair|freckled|weathered)(?:[-\s]+[a-z]+){0,4}\s+(?:hair|eyes|skin))\b/gi;
  for (const match of clean.matchAll(nounPattern)) {
    addUniqueVisualTag(tags, match[1]);
  }

  const eyesArePattern =
    /\beyes?\s+(?:are|is|were|was)\s+(?:a\s+|an\s+)?((?:piercing|bright|deep|pale|dark|light|grey|gray|blue|green|hazel|brown|black|amber)(?:[-\s]+[a-z]+){0,3})\b/gi;
  for (const match of clean.matchAll(eyesArePattern)) {
    addUniqueVisualTag(tags, `${match[1]} eyes`);
  }

  const skinPattern =
    /\b(?:skin|complexion)\s+(?:is|are|was|were)?\s*(?:a\s+|an\s+)?((?:pale|fair|tan|tanned|olive|brown|dark|light|warm|cool|freckled|weathered)(?:[-\s]+[a-z]+){0,3})\b/gi;
  for (const match of clean.matchAll(skinPattern)) {
    addUniqueVisualTag(tags, `${match[1]} skin`);
  }

  return tags.slice(0, 4);
}

function buildNpcAppearanceLine(req: NpcPortraitRequest, nonHumanCue: string | null): string {
  const context = req.appearance.trim();
  if (nonHumanCue && !context) return `Appearance: ${nonHumanCue}.`;

  const identityTags: string[] = [];
  if (nonHumanCue) {
    identityTags.push(nonHumanCue);
  } else {
    const ageCue = npcAgeTag(context);
    if (ageCue) identityTags.push(ageCue);
    identityTags.push(normalizeNpcGenderCue(req.gender, req.pronouns, context) ?? "androgynous");
    identityTags.push("human or humanoid person");
  }
  identityTags.push(...collectNpcVisualAttributeTags(context));

  const identityLine = identityTags.length > 0 ? `Appearance: ${identityTags.join(", ")}.` : "";
  if (!context) return identityLine || "Appearance: human or humanoid adult.";
  return `${identityLine} Required canonical NPC visual profile from the GM-created game state: ${context}. Use these traits as the subject identity.`.trim();
}

function npcPortraitVariables(req: NpcPortraitRequest) {
  const context = req.appearance.trim();
  const nonHumanCue = deriveNpcNonHumanCue(req.npcName, context);
  return {
    npcName: req.npcName,
    appearanceLine: buildNpcAppearanceLine(req, nonHumanCue),
    nonHumanRule: nonHumanCue
      ? "The description explicitly indicates a non-human subject. Preserve that exact species, body plan, age category, and silhouette; do not turn it into a human or kemonomimi character unless the description says humanoid."
      : "Unless the description explicitly says otherwise, depict this NPC as a human or humanoid person. Do not infer an animal species from the name, mood, speech verbs, or setting.",
    artStyleLine: req.artStyle ? `Art style: ${req.artStyle}.` : "",
    compositionRule: nonHumanCue
      ? "Use a centered avatar composition appropriate to the subject, including a creature portrait or full head-and-body crop only when that best preserves the described non-human form."
      : "Use a centered human/humanoid avatar composition: face and shoulders, readable expression, clear outfit cues.",
  };
}

function resolvedSize(size: ImageGenerationSize | undefined, fallback: ImageGenerationSize): ImageGenerationSize {
  return {
    width: size?.width ?? fallback.width,
    height: size?.height ?? fallback.height,
  };
}

// NPC Portrait Generation

export interface NpcPortraitRequest {
  chatId: string;
  npcName: string;
  appearance: string;
  gender?: string | null;
  pronouns?: string | null;
  /** Unified art style prompt for visual consistency. */
  artStyle?: string;
  /** Connection credentials — already resolved & decrypted. */
  imgSource?: string | null;
  imgModel: string;
  imgBaseUrl: string;
  imgApiKey: string;
  imgService?: string | null;
  imgEndpointId?: string | null;
  imgComfyWorkflow?: string | undefined;
  imgDefaults?: ImageGenerationDefaultsProfile | null;
  imgQuality?: ImageGenerationQuality;
  imgFallback?: ImageGenRequest["fallback"];
  styleProfiles?: ImageStyleProfileSettings;
  styleProfileId?: string | null;
  debugLog?: (message: string, ...args: any[]) => void;
  /** Debug mode is on for this request: the image provider logs the payload it sends, as other routes do. */
  debugMode?: boolean;
  /** Storage for user-supplied prompt overrides. Optional — falls back to default builder when omitted. */
  promptOverridesStorage?: PromptOverridesStorage;
  /** Optional LLM prompt director used to rewrite the deterministic prompt before provider submission. */
  dynamicPromptGenerator?: GameDynamicImagePromptGenerator;
  size?: ImageGenerationSize;
  promptOverride?: string;
  negativePromptOverride?: string;
  /** When true, overwrite an existing generated NPC portrait instead of reusing it. */
  force?: boolean;
  /** Optional request-scoped abort signal. */
  signal?: AbortSignal;
}

export type CompiledGameImagePrompt = {
  prompt: string;
  negativePrompt: string;
};

export type GameDynamicImagePromptKind = "portrait" | "background" | "illustration";

export type GameDynamicImagePromptRequest = {
  kind: GameDynamicImagePromptKind;
  title: string;
  sourcePrompt: string;
  assetContext: string[];
  /** Legacy template variable and draft-context budget; does not truncate the returned image prompt. */
  maxCharacters: number;
};

export type GameDynamicImagePromptGenerator = ((
  request: GameDynamicImagePromptRequest,
) => Promise<string | null | undefined>) & {
  /**
   * False when the player never turned on AI-written image prompts and the rewrite only runs because
   * the Illustrator prompt or Prompt Director was customized. A failed optional rewrite falls back to
   * the regular prompt, so the picture is still sent; a required one fails the request.
   */
  required?: boolean;
  /** The request's own signal: a rewrite stopped because the request was cancelled is not a rewrite failure. */
  signal?: AbortSignal;
  /** Set once an optional rewrite fails, so the request's other pictures skip it instead of failing again. */
  failed?: boolean;
};

/** True when this request draws with a tag model (NovelAI) and the built-in template, not the user's, applies. */
async function usesTagTemplate(
  req: { imgDefaults?: ImageGenerationDefaultsProfile | null; promptOverridesStorage?: PromptOverridesStorage },
  def: { key: string; legacyKeys?: readonly string[] },
): Promise<boolean> {
  return (
    isTagPromptImageService(req.imgDefaults?.service) &&
    !(await hasActivePromptOverride(req.promptOverridesStorage, def))
  );
}

/** Join prompt parts as tags, dropping empty parts, sentence ends before a comma, and "Label:" prefixes. */
function joinPromptTags(parts: Array<string | null | undefined>): string {
  return parts
    .map((part) =>
      (part ?? "")
        .trim()
        .replace(/^(?:appearance|art style|style):\s*/iu, "")
        .replace(/[.!?]+(?=\s*,)/gu, "")
        .replace(/[.\s]+$/u, ""),
    )
    .filter(Boolean)
    .join(", ");
}

/** The NPC portrait as Danbooru tags, for NovelAI: the built-in template's rules are sentences. */
function buildNpcPortraitTagPrompt(req: NpcPortraitRequest): string {
  const context = req.appearance.trim();
  const nonHumanCue = deriveNpcNonHumanCue(req.npcName, context);
  const gender = nonHumanCue ? null : normalizeNpcGenderCue(req.gender, req.pronouns, context);
  return joinPromptTags([
    nonHumanCue ? `${nonHumanCue}, no humans` : gender === "female" ? "1girl" : gender === "male" ? "1boy" : "1other",
    "solo, portrait, upper body, looking at viewer, centered composition",
    nonHumanCue ? "" : npcAgeTag(context),
    ...collectNpcVisualAttributeTags(context),
    context,
    req.artStyle,
  ]);
}

async function buildNpcPortraitRawPrompt(req: NpcPortraitRequest): Promise<string> {
  if (await usesTagTemplate(req, GAME_NPC_PORTRAIT)) return buildNpcPortraitTagPrompt(req);
  const vars = npcPortraitVariables(req);
  return req.promptOverridesStorage
    ? await loadPrompt(req.promptOverridesStorage, GAME_NPC_PORTRAIT, vars)
    : GAME_NPC_PORTRAIT.defaultBuilder(vars);
}

export async function buildNpcPortraitProviderPrompt(req: NpcPortraitRequest): Promise<CompiledGameImagePrompt> {
  if (req.promptOverride?.trim()) {
    return {
      prompt: req.promptOverride.trim(),
      negativePrompt: req.negativePromptOverride?.trim() || "",
    };
  }
  const sourcePrompt = await buildNpcPortraitRawPrompt(req);
  const rewritten = await maybeGenerateDynamicGameImagePrompt(req.dynamicPromptGenerator, {
    kind: "portrait",
    title: req.npcName,
    sourcePrompt,
    maxCharacters: 1400,
    assetContext: [
      `NPC name: ${req.npcName}`,
      req.appearance ? `Appearance traits: ${req.appearance}` : "",
      req.gender ? `Gender: ${req.gender}` : "",
      req.pronouns ? `Pronouns: ${req.pronouns}` : "",
      req.artStyle ? `Art style: ${req.artStyle}` : "",
    ],
  });
  return compileGameImagePrompt(
    rewritten ? { ...req, appearance: null, preserveFullSourcePrompt: true } : req,
    "portrait",
    rewritten ?? sourcePrompt,
    GAME_PORTRAIT_NEGATIVE_PROMPT,
  );
}

function compileGameImagePrompt(
  req: Pick<
    NpcPortraitRequest | BackgroundGenRequest | SceneIllustrationGenRequest,
    "styleProfiles" | "styleProfileId" | "imgDefaults" | "artStyle"
  > & {
    appearance?: string | null;
    preserveFullBackgroundPrompt?: boolean;
    preserveFullScenePrompt?: boolean;
    preserveFullSourcePrompt?: boolean;
    omitProfileStyleText?: boolean;
    omitProfileSubjectTags?: boolean;
  },
  kind: "portrait" | "background" | "illustration",
  prompt: string,
  hardNegative?: string,
  negativePrompt?: string | null,
) {
  const canonicalAppearance = kind === "portrait" && typeof req.appearance === "string" ? req.appearance.trim() : "";
  const canonicalPrefix = canonicalAppearance ? `Required canonical NPC visual profile: ${canonicalAppearance}` : "";
  if (!req.styleProfiles) {
    return {
      prompt: prependCanonicalAppearanceIfMissing(prompt, canonicalAppearance, canonicalPrefix, ". "),
      negativePrompt: [negativePrompt, hardNegative].filter(Boolean).join(", "),
    };
  }
  if (
    req.preserveFullSourcePrompt ||
    ((kind === "illustration" || kind === "background") && req.preserveFullScenePrompt)
  ) {
    const compiledPrefix = compileImagePrompt({
      kind,
      prompt: "",
      dedupeAgainstPrompt: prompt,
      negativePrompt,
      hardNegative,
      styleProfiles: req.styleProfiles!,
      styleProfileId: req.styleProfileId,
      imageDefaults: req.imgDefaults,
      generatedStyle: req.artStyle,
      applyPromptModeToSourcePrompt: false,
      omitProfileStyleText: req.omitProfileStyleText,
      omitProfileSubjectTags: req.omitProfileSubjectTags,
    });
    const protectedPrompt = [canonicalPrefix, compiledPrefix.prompt, prompt.trim()].filter(Boolean).join(", ");
    return {
      prompt: protectedPrompt,
      negativePrompt: compiledPrefix.negativePrompt,
    };
  }
  const compiled = compileImagePrompt({
    kind,
    prompt,
    negativePrompt,
    hardNegative,
    styleProfiles: req.styleProfiles,
    styleProfileId: req.styleProfileId,
    imageDefaults: req.imgDefaults,
    generatedStyle: req.artStyle,
    applyPromptModeToSourcePrompt:
      (kind === "background" && !req.preserveFullBackgroundPrompt) ||
      (kind === "illustration" && !req.preserveFullScenePrompt),
    omitProfileStyleText: req.omitProfileStyleText,
    omitProfileSubjectTags: req.omitProfileSubjectTags,
  });
  return {
    prompt: prependCanonicalAppearanceIfMissing(compiled.prompt, canonicalAppearance, canonicalPrefix, ", "),
    negativePrompt: compiled.negativePrompt,
  };
}

function prependCanonicalAppearanceIfMissing(
  prompt: string,
  canonicalAppearance: string,
  canonicalPrefix: string,
  separator: string,
): string {
  if (!canonicalPrefix || promptContainsCanonicalAppearance(prompt, canonicalAppearance)) {
    return prompt;
  }
  return [canonicalPrefix, prompt].filter(Boolean).join(separator);
}

function promptContainsCanonicalAppearance(prompt: string, canonicalAppearance: string): boolean {
  // Whole-word matching can still treat short or generic appearances as incidental matches;
  // changing this behavior trades duplicate suppression against identity preservation.
  const normalizedAppearance = normalizedPromptText(canonicalAppearance);
  if (!normalizedAppearance) return false;
  return ` ${normalizedPromptText(prompt)} `.includes(` ${normalizedAppearance} `);
}

function normalizedPromptText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * The rewritten prompt, or null when there is no rewriter or an optional rewrite failed, in which
 * case the picture is still sent with the regular prompt, as if no rewriter ran.
 */
async function maybeGenerateDynamicGameImagePrompt(
  generator: GameDynamicImagePromptGenerator | undefined,
  request: GameDynamicImagePromptRequest,
): Promise<string | null> {
  if (!generator || generator.failed) return null;
  try {
    const generated = cleanDynamicGameImagePrompt(await generator(request));
    if (!generated) throw new Error("Dynamic image prompt generation returned no usable prompt");
    return generated;
  } catch (err) {
    // A cancelled request is not a rewrite failure: it stops the request, and its caller reports it.
    if (generator.signal?.aborted) throw err;
    if (generator.required !== false) {
      logger.warn(err, "[game-asset-gen] Dynamic image prompt generation failed");
      throw err;
    }
    generator.failed = true;
    logger.warn(
      err,
      "[game-asset-gen] Optional image prompt rewrite failed; using the regular %s prompt",
      request.kind,
    );
    return null;
  }
}

function cleanDynamicGameImagePrompt(value: string | null | undefined): string | null {
  const clean = (value ?? "")
    .replace(/^```(?:json|text)?/i, "")
    .replace(/```$/i, "")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (clean.length < 20) return null;
  return clean;
}

/**
 * Generate a single portrait for an NPC and save it to disk.
 * Returns the avatar URL path on success, or null on failure.
 */
export async function generateNpcPortrait(req: NpcPortraitRequest): Promise<string | null> {
  const slug = npcPortraitSlug(req);
  if (!slug) return null;

  const avatarDir = join(NPC_AVATAR_DIR, req.chatId);

  // Skip if already exists unless the caller explicitly asked for a fresh portrait.
  const existingPortraitPath = !req.force ? await existingGeneratedPortraitPath(avatarDir, slug) : null;
  if (existingPortraitPath) {
    return `/api/avatars/npc/${req.chatId}/${basename(existingPortraitPath)}`;
  }

  const compiled = await buildNpcPortraitProviderPrompt(req);
  const prompt = compiled.prompt;
  const size = resolvedSize(req.size, DEFAULT_GAME_PORTRAIT_SIZE);
  req.debugLog?.(
    "[debug/game/image-generation] NPC portrait request name=%s model=%s source=%s size=%dx%d prompt:\n%s",
    req.npcName,
    req.imgModel,
    req.imgSource || req.imgService || "",
    size.width,
    size.height,
    prompt,
  );

  try {
    const result = await generateImage(
      req.imgModel,
      req.imgBaseUrl,
      req.imgApiKey,
      req.imgSource || req.imgService || "",
      {
        prompt,
        negativePrompt: compiled.negativePrompt || undefined,
        model: req.imgModel,
        width: size.width,
        height: size.height,
        imageEndpointId: req.imgEndpointId || undefined,
        comfyWorkflow: req.imgComfyWorkflow || undefined,
        imageDefaults: req.imgDefaults ?? undefined,
        quality: req.imgQuality,
        fallback: req.imgFallback,
        signal: req.signal,
        debugMode: req.debugMode,
      },
    );

    if (!pathExists(avatarDir)) makeFolderSync(avatarDir);
    const avatarBuffer = Buffer.from(result.base64, "base64");
    const ext = normalizeGeneratedImageExt(result, avatarBuffer);
    const avatarPath = join(avatarDir, `${slug}.${ext}`);
    writeFileAtomicSync(avatarPath, avatarBuffer);

    const url = `/api/avatars/npc/${req.chatId}/${slug}.${ext}`;
    req.debugLog?.(
      "[debug/game/image-generation] NPC portrait result name=%s bytes=%d url=%s",
      req.npcName,
      avatarBuffer.byteLength,
      url,
    );
    logger.info('[game-asset-gen] Generated NPC portrait for "%s" -> %s', req.npcName, url);
    return url;
  } catch (err) {
    logger.warn(err, '[game-asset-gen] Failed to generate portrait for "%s"', req.npcName);
    return null;
  }
}

// Background Generation

/** Map a game genre string to one of the canonical background folders. */
function genreToFolder(genre?: string): string {
  if (!genre) return "fantasy";
  const g = genre.toLowerCase();
  if (g.includes("sci") || g.includes("cyber") || g.includes("space") || g.includes("futur")) return "scifi";
  if (g.includes("modern") || g.includes("contemporary") || g.includes("urban") || g.includes("real")) return "modern";
  return "fantasy";
}

export interface BackgroundGenRequest {
  chatId: string;
  /** Short slug for the location, e.g. "dark-forest-clearing" */
  locationSlug: string;
  /** Scene description used as the image prompt. */
  sceneDescription: string;
  /** The game's genre/setting/tone for style guidance. */
  genre?: string;
  setting?: string;
  /** The game's art family: a game with a setting kit files its backgrounds there. */
  family?: string;
  /** Current tracked world-state location, used to keep generic scene prompts grounded. */
  currentLocation?: string | null;
  currentWeather?: string | null;
  currentTimeOfDay?: string | null;
  worldOverview?: string | null;
  /** Unified art style prompt for visual consistency. */
  artStyle?: string;
  /** Chat-level image instructions appended after the Maps or background scene prompt. */
  imagePromptInstructions?: string | null;
  /** Structured context for the dedicated global Maps location-artwork prompt override. */
  mapsArtworkContext?: MapsLocationArtworkContext;
  /** Connection credentials. */
  imgSource?: string | null;
  imgModel: string;
  imgBaseUrl: string;
  imgApiKey: string;
  imgService?: string | null;
  imgEndpointId?: string | null;
  imgComfyWorkflow?: string | undefined;
  imgDefaults?: ImageGenerationDefaultsProfile | null;
  imgQuality?: ImageGenerationQuality;
  imgFallback?: ImageGenRequest["fallback"];
  styleProfiles?: ImageStyleProfileSettings;
  styleProfileId?: string | null;
  debugLog?: (message: string, ...args: any[]) => void;
  /** Debug mode is on for this request: the image provider logs the payload it sends, as other routes do. */
  debugMode?: boolean;
  /** Storage for user-supplied prompt overrides. Optional — falls back to default builder when omitted. */
  promptOverridesStorage?: PromptOverridesStorage;
  /** Optional LLM prompt director used to rewrite the deterministic prompt before provider submission. */
  dynamicPromptGenerator?: GameDynamicImagePromptGenerator;
  size?: ImageGenerationSize;
  promptOverride?: string;
  negativePromptOverride?: string;
  /** Preserve the complete background prompt instead of distilling it into tagged source cues. */
  preserveFullBackgroundPrompt?: boolean;
  /** Preserve a prompt-writer's complete scene description instead of distilling it into tagged cues. */
  preserveFullScenePrompt?: boolean;
  /** The scene description is already a provider-ready prompt and should not receive the generic background wrapper. */
  providerReadyPrompt?: boolean;
  /** The prompt-writing model already incorporated the selected style profile. */
  omitProfileStyleText?: boolean;
  /** The prompt writer already owns the selected output format and composition. */
  omitProfileSubjectTags?: boolean;
  /** When true, overwrite an existing generated background for this slug instead of reusing it. */
  force?: boolean;
  /** Optional request-scoped abort signal. */
  signal?: AbortSignal;
}

export interface MapsLocationArtworkContext {
  locationName: string;
  locationDescription: string;
  locationType: string;
  parentLocationName: string;
  parentLocationDescription: string;
  locationPath: string;
  genre: string;
  campaignArtStyle: string;
  imageInstructions: string;
}

export interface ChatBackgroundGenRequest extends BackgroundGenRequest {
  /** Why the background agent asked for generation. Stored as background metadata. */
  reason?: string;
  /** Searchable library tags supplied by the prompt writer. */
  tags?: string[];
  /** Source chat mode used for library tags. */
  sourceMode?: "roleplay" | "game";
}

export interface SceneIllustrationGenRequest {
  chatId: string;
  title?: string;
  prompt: string;
  reason?: string;
  characters?: string[];
  characterDescriptions?: string[];
  /** Ensure requested appearance notes survive a selected formatter that omits the appearance variable. */
  ensureCharacterAppearance?: boolean;
  slug?: string;
  genre?: string;
  setting?: string;
  artStyle?: string;
  /** Extra user instructions appended to scene illustration prompts. */
  imagePromptInstructions?: string;
  /** Use the Game-specific provider prompt wrapper. False keeps the scene prompt direct while preserving optional appearance notes. */
  useGamePromptTemplate?: boolean;
  referenceImages?: string[];
  /** The first attached reference image depicts the current Maps location. */
  locationReferenceImageAttached?: boolean;
  /** Structured named-character prompts for providers with native multi-character controls. */
  characterPrompts?: SceneIllustrationCharacterPrompt[];
  imgSource?: string | null;
  imgModel: string;
  imgBaseUrl: string;
  imgApiKey: string;
  imgService?: string | null;
  imgEndpointId?: string | null;
  imgComfyWorkflow?: string | undefined;
  imgDefaults?: ImageGenerationDefaultsProfile | null;
  imgQuality?: ImageGenerationQuality;
  imgFallback?: ImageGenRequest["fallback"];
  styleProfiles?: ImageStyleProfileSettings;
  styleProfileId?: string | null;
  debugLog?: (message: string, ...args: any[]) => void;
  /** Debug mode is on for this request: the image provider logs the payload it sends, as other routes do. */
  debugMode?: boolean;
  /** Storage for user-supplied prompt overrides. Optional — falls back to default builder when omitted. */
  promptOverridesStorage?: PromptOverridesStorage;
  /** Optional LLM prompt director used to rewrite the deterministic prompt before provider submission. */
  dynamicPromptGenerator?: GameDynamicImagePromptGenerator;
  size?: ImageGenerationSize;
  promptOverride?: string;
  negativePromptOverride?: string;
  /** Receives the exact compiled prompt passed to the image provider. */
  onCompiledPrompt?: (compiled: CompiledGameImagePrompt) => void;
  /** Selected provider-facing storyboard image prompt template. */
  storyboardImagePromptTemplateId?: string | null;
  /** Chat-local provider-facing storyboard image prompt templates. */
  storyboardImagePromptTemplates?: unknown;
  /** Preserve the full generated scene prompt instead of distilling it into the selected tagged prompt grammar. */
  preserveFullScenePrompt?: boolean;
  /** Optional request-scoped abort signal. */
  signal?: AbortSignal;
}

/** What every NovelAI background starts with, in place of the built-in templates' sentences. */
const BACKGROUND_TAGS = "no humans, scenery, landscape, wide shot, detailed background";

async function buildBackgroundRawPrompt(req: BackgroundGenRequest): Promise<string> {
  if (req.mapsArtworkContext) {
    const context = req.mapsArtworkContext;
    const sentence = (value: string) => {
      const clean = value.trim();
      return !clean || /[.!?]$/u.test(clean) ? clean : `${clean}.`;
    };
    const variables = {
      ...context,
      locationPrompt: req.sceneDescription.trim(),
      genreLine: sentence(context.genre),
      campaignArtStyleLine: context.campaignArtStyle.trim()
        ? `Campaign art style: ${sentence(context.campaignArtStyle)}`
        : "",
      imageInstructionsLine: context.imageInstructions.trim()
        ? `User image instructions: ${context.imageInstructions.trim()}`
        : "",
    };
    if (await usesTagTemplate(req, MAPS_LOCATION_ARTWORK)) {
      return joinPromptTags([
        BACKGROUND_TAGS,
        req.sceneDescription,
        context.genre,
        context.campaignArtStyle,
        context.imageInstructions,
      ]);
    }
    return req.promptOverridesStorage
      ? await loadPrompt(req.promptOverridesStorage, MAPS_LOCATION_ARTWORK, variables)
      : MAPS_LOCATION_ARTWORK.defaultBuilder(variables);
  }
  if (req.providerReadyPrompt) return req.sceneDescription.trim();
  const styleHint = [req.artStyle, req.genre, req.setting].filter(Boolean).join(", ");
  const worldContext = buildBackgroundWorldContext(req);
  if (await usesTagTemplate(req, GAME_BACKGROUND)) {
    return joinPromptTags([
      BACKGROUND_TAGS,
      req.sceneDescription,
      worldContext,
      styleHint,
      req.imagePromptInstructions,
    ]);
  }
  const groundedSceneDescription = [worldContext, req.sceneDescription].filter(Boolean).join(". ");
  const backgroundVars = {
    sceneDescription: groundedSceneDescription,
    styleLine: styleHint ? `Style: ${styleHint}.` : "",
  };
  const rawPrompt = req.promptOverridesStorage
    ? await loadPrompt(req.promptOverridesStorage, GAME_BACKGROUND, backgroundVars)
    : GAME_BACKGROUND.defaultBuilder(backgroundVars);
  const imagePromptInstructionsLine = req.imagePromptInstructions?.trim()
    ? `User image instructions: ${req.imagePromptInstructions.trim()}`
    : "";
  return imagePromptInstructionsLine && !rawPrompt.includes(imagePromptInstructionsLine)
    ? `${rawPrompt}\n${imagePromptInstructionsLine}`
    : rawPrompt;
}

function buildBackgroundWorldContext(req: BackgroundGenRequest): string {
  const fragments = [
    req.genre,
    req.setting,
    req.currentLocation ? `location ${req.currentLocation}` : "",
    req.currentWeather ? `${req.currentWeather} weather` : "",
    req.currentTimeOfDay ? req.currentTimeOfDay : "",
    compactWorldOverview(req.worldOverview),
  ]
    .map((fragment) => cleanBackgroundContextFragment(fragment))
    .filter(Boolean);
  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const fragment of fragments) {
    const key = fragment.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(fragment);
  }
  return deduped.slice(0, 6).join(", ");
}

function compactWorldOverview(value: string | null | undefined): string {
  const clean = cleanBackgroundContextFragment(value);
  if (!clean) return "";
  const firstSentence = clean.split(/(?<=[.!?])\s+/)[0]?.trim() ?? clean;
  return firstSentence.split(/\s+/).slice(0, 18).join(" ");
}

function cleanBackgroundContextFragment(value: string | null | undefined): string {
  return (value ?? "")
    .replace(/[<>\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/g, "")
    .trim()
    .slice(0, 180);
}

export async function buildBackgroundProviderPrompt(req: BackgroundGenRequest): Promise<CompiledGameImagePrompt> {
  if (req.promptOverride?.trim()) {
    return {
      prompt: req.promptOverride.trim(),
      negativePrompt: req.negativePromptOverride?.trim() || "",
    };
  }
  const sourcePrompt = await buildBackgroundRawPrompt(req);
  const rewritten = await maybeGenerateDynamicGameImagePrompt(req.dynamicPromptGenerator, {
    kind: "background",
    title: req.locationSlug,
    sourcePrompt,
    maxCharacters: 1000,
    assetContext: [
      `Location slug: ${req.locationSlug}`,
      `Scene description: ${req.sceneDescription}`,
      req.genre ? `Genre: ${req.genre}` : "",
      req.setting ? `Setting: ${req.setting}` : "",
      req.currentLocation ? `Current location: ${req.currentLocation}` : "",
      req.currentWeather ? `Weather: ${req.currentWeather}` : "",
      req.currentTimeOfDay ? `Time of day: ${req.currentTimeOfDay}` : "",
      req.worldOverview ? `World overview: ${req.worldOverview}` : "",
      req.artStyle ? `Art style: ${req.artStyle}` : "",
      req.imagePromptInstructions ? `User image instructions: ${req.imagePromptInstructions}` : "",
    ],
  });
  return compileGameImagePrompt(
    rewritten
      ? { ...req, artStyle: req.mapsArtworkContext ? undefined : req.artStyle, preserveFullSourcePrompt: true }
      : req.mapsArtworkContext
        ? { ...req, artStyle: undefined }
        : req,
    "background",
    rewritten ?? sourcePrompt,
    GAME_BACKGROUND_NEGATIVE_PROMPT,
  );
}

/**
 * A scene prompt cut into comma-separated clauses for a tag model. Lines that only ask for a picture ("Create a
 * cinematic game scene illustration for the current moment.") are dropped, and "Narration:"-style labels are removed
 * so their text stays.
 */
function sceneIllustrationTagSource(prompt: string): string {
  return prompt
    .split(/\n+|(?<=[.!?])\s+/u)
    .map((line) => line.trim().replace(/^[A-Z][A-Za-z ]{1,30}:\s*/u, ""))
    .filter(
      (line) =>
        line &&
        !/^(?:create|generate|make|draw|render|illustrate)\b[^,]*\b(?:illustration|image|picture|scene|portrait)\b/iu.test(
          line,
        ),
    )
    .map((line) => line.replace(/[.!?]+$/u, ""))
    .join(", ");
}

function buildSceneIllustrationAppearanceNotes(characterDescriptions: string[] | undefined): string {
  const header = "Character appearance notes:\n";
  const lines = Array.from(
    new Set(
      (characterDescriptions ?? []).map((description) => description.trim().replace(/\s+/g, " ")).filter(Boolean),
    ),
  );
  if (!lines.length) return "";
  return `${header}${lines.join("\n")}`;
}

async function buildSceneIllustrationRawPrompt(req: SceneIllustrationGenRequest): Promise<string> {
  const styleHint = [req.artStyle, req.genre, req.setting].filter(Boolean).join(", ");
  const sceneTitle = sceneIllustrationContextTitle(req);
  const narrativePurpose = cleanSceneIllustrationContext(req.reason);
  const meaningfulNarrativePurpose = isGenericSceneMomentLabel(narrativePurpose) ? "" : narrativePurpose;
  const referenceImages = sceneIllustrationReferenceImagesForProvider(req);
  const characterReferenceImagesAttached = referenceImages.length > (req.locationReferenceImageAttached ? 1 : 0);
  const imagePromptInstructionsLine = req.imagePromptInstructions?.trim()
    ? `User image instructions: ${req.imagePromptInstructions.trim()}`
    : "";
  const useGamePromptTemplate = req.useGamePromptTemplate !== false;
  const scopedScenePrompt = req.prompt.trim();
  const finalVisibilityRuleMatch = scopedScenePrompt.match(/(?:^|\s+)(Final visibility rule:[\s\S]*)$/iu);
  const directScenePrompt = finalVisibilityRuleMatch
    ? scopedScenePrompt.slice(0, finalVisibilityRuleMatch.index).trim()
    : scopedScenePrompt;
  const finalVisibilityRuleLine = finalVisibilityRuleMatch?.[1]?.trim() ?? "";
  const sceneIllustrationVars = {
    sceneTitleLine: sceneTitle ? `${sceneTitle}.` : "",
    scenePrompt: directScenePrompt,
    finalVisibilityRuleLine,
    narrativePurposeLine: meaningfulNarrativePurpose ? `Narrative purpose: ${meaningfulNarrativePurpose}.` : "",
    charactersLine: req.characters?.length ? `Characters: ${req.characters.join(", ")}.` : "",
    referenceHandlingLine: characterReferenceImagesAttached
      ? "Reference handling: attached character reference images are available. Use them to match faces, hair, build, colors, and distinctive features for the referenced characters."
      : "",
    locationHandlingLine: req.locationReferenceImageAttached ? SPATIAL_LOCATION_REFERENCE_PROMPT_LINE : "",
    appearanceNotesBlock: buildSceneIllustrationAppearanceNotes(req.characterDescriptions),
    artDirectionLine: styleHint ? `Art direction: ${styleHint}.` : "",
    imagePromptInstructionsLine,
  };
  const directPromptWithAppearance = [
    directScenePrompt,
    sceneIllustrationVars.finalVisibilityRuleLine,
    sceneIllustrationVars.appearanceNotesBlock,
  ]
    .filter(Boolean)
    .join("\n");
  const hasStoryboardImagePromptSelection =
    req.storyboardImagePromptTemplateId != null || req.storyboardImagePromptTemplates != null;
  if (
    useGamePromptTemplate &&
    !hasStoryboardImagePromptSelection &&
    (await usesTagTemplate(req, GAME_SCENE_ILLUSTRATION))
  ) {
    // NovelAI: the scene, the visible characters' looks and the style as tags. Titles, purposes and reference
    // handling are request labels and instructions, which a tag model draws as text.
    return joinPromptTags([
      sceneIllustrationTagSource(directScenePrompt),
      ...(req.characterDescriptions ?? []).map((description) =>
        description.replace(/^[^:\n]{1,80}?'s Appearance:\s*/iu, ""),
      ),
      styleHint,
      req.imagePromptInstructions,
    ]);
  }
  const rawIllustrationPrompt = !useGamePromptTemplate
    ? directPromptWithAppearance
    : hasStoryboardImagePromptSelection
      ? await loadGameStoryboardImagePrompt({
          templateId: req.storyboardImagePromptTemplateId,
          customTemplates: req.storyboardImagePromptTemplates,
          ctx: sceneIllustrationVars,
        })
      : req.promptOverridesStorage
        ? await loadPrompt(req.promptOverridesStorage, GAME_SCENE_ILLUSTRATION, sceneIllustrationVars)
        : GAME_SCENE_ILLUSTRATION.defaultBuilder(sceneIllustrationVars);
  const rawPromptWithRequiredAppearance =
    req.ensureCharacterAppearance &&
    sceneIllustrationVars.appearanceNotesBlock &&
    !rawIllustrationPrompt.includes(sceneIllustrationVars.appearanceNotesBlock)
      ? `${rawIllustrationPrompt}\n${sceneIllustrationVars.appearanceNotesBlock}`
      : rawIllustrationPrompt;
  const finalPrompt =
    imagePromptInstructionsLine && !rawPromptWithRequiredAppearance.includes(imagePromptInstructionsLine)
      ? `${rawPromptWithRequiredAppearance}\n${imagePromptInstructionsLine}`
      : rawPromptWithRequiredAppearance;
  return finalPrompt;
}

function sceneIllustrationContextTitle(req: SceneIllustrationGenRequest): string {
  const explicitTitle = cleanSceneIllustrationContext(req.title);
  if (explicitTitle && !isGenericSceneMomentLabel(explicitTitle)) return explicitTitle;

  const visualReason = cleanSceneIllustrationContext(req.reason);
  if (visualReason && hasSceneSubjectCue(visualReason)) return visualReason;

  const slugTitle = cleanSceneIllustrationContext(req.slug?.replace(/[-_]+/g, " "));
  return slugTitle && hasSceneSubjectCue(slugTitle) ? slugTitle : "";
}

function cleanSceneIllustrationContext(value: string | null | undefined): string {
  return (value ?? "")
    .replace(
      /\b(?:major character moment|key emotional moment|major reveal|dramatic action scene|important scene|scene moment|narrative purpose)\s*[-:]\s*/gi,
      "",
    )
    .replace(/\s+/g, " ")
    .replace(/[.!?]+$/g, "")
    .trim()
    .slice(0, 180);
}

function hasSceneSubjectCue(value: string): boolean {
  return /\b(?:seeing|watching|looking|facing|meeting|holding|reaching|standing|kneeling|falling|fighting|duel|kiss|confession|reveal|transformation|mirror|uniform|door|character|protagonist|player|npc|self|room|hall|chamber|courtyard|battle|boss|monster|creature|arrival|entrance)\b/i.test(
    value,
  );
}

function isGenericSceneMomentLabel(value: string): boolean {
  return (
    /^(?:major character moment|key emotional moment|major reveal|dramatic action scene|important scene|scene moment)$/i.test(
      value,
    ) ||
    // Request labels such as "Manual scene illustration" or "Manual Gallery Illustrate request" name the request,
    // not the picture; an image model draws them as text.
    /^manual\b[\w\s]{0,40}\b(?:illustration|illustrate|request)\b[\w\s]{0,20}$/i.test(value)
  );
}

export async function buildSceneIllustrationProviderPrompt(
  req: SceneIllustrationGenRequest,
): Promise<CompiledGameImagePrompt> {
  if (req.promptOverride?.trim()) {
    return {
      prompt: req.promptOverride.trim(),
      negativePrompt: req.negativePromptOverride?.trim() || "",
    };
  }
  const sourcePrompt = await buildSceneIllustrationRawPrompt(req);
  const referenceImages = sceneIllustrationReferenceImagesForProvider(req);
  const useGamePromptTemplate = req.useGamePromptTemplate !== false;
  const rewritten = await maybeGenerateDynamicGameImagePrompt(req.dynamicPromptGenerator, {
    kind: "illustration",
    title: req.title || req.reason || req.slug || "Scene illustration",
    sourcePrompt,
    maxCharacters: 7000,
    assetContext: useGamePromptTemplate
      ? [
          req.title ? `Title: ${req.title}` : "",
          `Scene prompt: ${req.prompt}`,
          req.reason ? `Narrative purpose: ${req.reason}` : "",
          req.characters?.length ? `Visible characters: ${req.characters.join(", ")}` : "",
          req.characterDescriptions?.length
            ? `Character appearance notes: ${req.characterDescriptions.join("; ")}`
            : "",
          req.genre ? `Genre: ${req.genre}` : "",
          req.setting ? `Setting: ${req.setting}` : "",
          req.artStyle ? `Art style: ${req.artStyle}` : "",
          req.imagePromptInstructions ? `User image instructions: ${req.imagePromptInstructions}` : "",
          req.locationReferenceImageAttached ? SPATIAL_LOCATION_REFERENCE_PROMPT_LINE : "",
          referenceImages.length ? `Reference images attached: ${referenceImages.length}` : "",
        ]
      : [],
  });
  return compileGameImagePrompt(
    rewritten ? { ...req, preserveFullSourcePrompt: true } : req,
    "illustration",
    rewritten ?? sourcePrompt,
    GAME_ILLUSTRATION_NEGATIVE_PROMPT,
  );
}

/**
 * Generate a background image for a game location and add it to the
 * asset manifest. Returns the asset tag on success, or null on failure.
 */
export async function generateBackground(req: BackgroundGenRequest): Promise<string | null> {
  const slug = safeGeneratedAssetSlug(req.locationSlug);
  if (!slug) return null;

  const subcategory = req.family ?? genreToFolder(req.genre);
  const targetDir = join(GAME_ASSETS_DIR, "backgrounds", subcategory);

  const tag = `backgrounds:${subcategory}:${slug}`;

  // Skip if already generated
  if (!req.force && (await existingGeneratedBackgroundPath(targetDir, slug))) {
    return tag;
  }

  const compiled = await buildBackgroundProviderPrompt(req);
  const prompt = compiled.prompt;
  const size = resolvedSize(req.size, DEFAULT_GAME_BACKGROUND_SIZE);
  req.debugLog?.(
    "[debug/game/image-generation] background request slug=%s model=%s source=%s targetSize=%dx%d prompt:\n%s",
    slug,
    req.imgModel,
    req.imgSource || req.imgService || "",
    size.width,
    size.height,
    prompt,
  );

  try {
    const result = await generateImage(
      req.imgModel,
      req.imgBaseUrl,
      req.imgApiKey,
      req.imgSource || req.imgService || "",
      {
        prompt,
        negativePrompt: compiled.negativePrompt || undefined,
        model: req.imgModel,
        width: size.width,
        height: size.height,
        imageEndpointId: req.imgEndpointId || undefined,
        comfyWorkflow: req.imgComfyWorkflow || undefined,
        imageDefaults: req.imgDefaults ?? undefined,
        quality: req.imgQuality,
        fallback: req.imgFallback,
        signal: req.signal,
        debugMode: req.debugMode,
        preserveProviderOutput: true,
        sceneBackground: true,
      },
    );

    if (!pathExists(targetDir)) makeFolderSync(targetDir);
    const image = await gameBackgroundImage(result, size);
    const targetPath = generatedBackgroundPath(targetDir, slug, image.ext);
    writeFileAtomicSync(targetPath, image.buffer);
    removeOtherGeneratedBackgroundFormats(targetDir, slug, image.ext);

    // Rebuild manifest so the new tag is available immediately
    buildAssetManifest();

    logger.info('[game-asset-gen] Generated background "%s" -> tag: %s', slug, tag);
    req.debugLog?.(
      "[debug/game/image-generation] background result slug=%s bytes=%d tag=%s",
      slug,
      image.buffer.byteLength,
      tag,
    );
    return tag;
  } catch (err) {
    logger.warn(err, '[game-asset-gen] Failed to generate background "%s"', slug);
    return null;
  }
}

/**
 * Generate a reusable Roleplay chat background and save it into the normal
 * user backgrounds folder so the Background agent can select it on later turns.
 * Returns the saved filename on success, or null on failure.
 */
export async function generateChatBackground(req: ChatBackgroundGenRequest): Promise<string | null> {
  const baseSlug = safeGeneratedAssetSlug(req.locationSlug || req.sceneDescription.slice(0, 80), { maxBytes: 160 });
  if (!baseSlug) return null;

  const placeSlug = `generated-${baseSlug}`;
  if (!pathExists(CHAT_BACKGROUND_DIR)) makeFolderSync(CHAT_BACKGROUND_DIR);

  const previousPath = await latestGeneratedBackgroundPath(CHAT_BACKGROUND_DIR, placeSlug);
  if (previousPath && !req.force) return basename(previousPath);
  // A remade picture gets a name of its own ("generated-cabin--2"): the old picture, its weather and time of day
  // versions, its window stencil and every chat or saved layout that shows them stay as they are.
  const slug = previousPath ? nextGeneratedBackgroundSlug(CHAT_BACKGROUND_DIR, placeSlug) : placeSlug;

  const compiled = await buildBackgroundProviderPrompt(req);
  const prompt = compiled.prompt;
  const size = resolvedSize(req.size, DEFAULT_GAME_BACKGROUND_SIZE);
  req.debugLog?.(
    "[debug/background-agent/image-generation] request slug=%s model=%s source=%s targetSize=%dx%d prompt:\n%s",
    slug,
    req.imgModel,
    req.imgSource || req.imgService || "",
    size.width,
    size.height,
    prompt,
  );

  try {
    const result = await generateImage(
      req.imgModel,
      req.imgBaseUrl,
      req.imgApiKey,
      req.imgSource || req.imgService || "",
      {
        prompt,
        negativePrompt: compiled.negativePrompt || undefined,
        model: req.imgModel,
        width: size.width,
        height: size.height,
        imageEndpointId: req.imgEndpointId || undefined,
        comfyWorkflow: req.imgComfyWorkflow || undefined,
        imageDefaults: req.imgDefaults ?? undefined,
        quality: req.imgQuality,
        fallback: req.imgFallback,
        signal: req.signal,
        debugMode: req.debugMode,
        preserveProviderOutput: true,
        sceneBackground: true,
      },
    );

    const image = await gameBackgroundImage(result, size);
    const filename = `${slug}.${image.ext}`;
    writeFileAtomicSync(join(CHAT_BACKGROUND_DIR, filename), image.buffer);

    const replaced = removeOtherGeneratedBackgroundFormats(CHAT_BACKGROUND_DIR, slug, image.ext);
    updateBackgroundMeta(CHAT_BACKGROUND_DIR, (meta) => {
      for (const removed of replaced) delete meta[removed];
      meta[filename] = {
        tags: chatBackgroundTags(req, baseSlug),
      };
    });
    // A prompt override (or a prompt sent as written) replaces the tracker context, so the picture
    // shows what that prompt says, not what the tracker said.
    const promptSetsConditions = !!req.promptOverride?.trim() || !!req.providerReadyPrompt;
    await rememberChatBackgroundScene(
      filename,
      req.sceneDescription,
      promptSetsConditions ? weatherNamedInPrompt(prompt) : backgroundWeatherVersion(req.currentWeather),
      replaced,
      promptSetsConditions ? backgroundTimeOfDay(prompt) : backgroundTimeOfDay(req.currentTimeOfDay),
    );
    if (replaced.length > 0) {
      // The new file takes over the replaced file's folder and star, as a rename does.
      let organization = readBackgroundLibraryOrganization(CHAT_BACKGROUND_DIR);
      for (const removed of replaced) {
        organization = moveBackgroundAssignment(organization, `user:${removed}`, `user:${filename}`);
      }
      writeBackgroundLibraryOrganization(CHAT_BACKGROUND_DIR, organization);
    }

    buildAssetManifest();
    logger.info('[background-agent] Generated roleplay background "%s"', filename);
    req.debugLog?.(
      "[debug/background-agent/image-generation] result slug=%s bytes=%d filename=%s",
      slug,
      image.buffer.byteLength,
      filename,
    );
    return filename;
  } catch (err) {
    logger.warn(err, '[background-agent] Failed to generate roleplay background "%s"', slug);
    return null;
  }
}

// Weather and time of day versions of chat backgrounds
//
// "the-inn.png" in the rain is "the-inn--wx-rain.png", at night "the-inn--tod-night.png", and in the
// rain at night "the-inn--wx-rain--tod-night.png": the same picture repainted by the image model
// from the original as its canvas. Made once per picture, weather and time, then reused for free.

type ChatBackgroundScenes = Record<
  string,
  { prompt: string; weather: BackgroundWeatherVersionKey | ""; time?: BackgroundTimeOfDay | "" }
>;

/**
 * Changes to the indexes of the background library's weather work (scenes.json, gallery-links.json and masks.json),
 * one at a time: each reads its index asynchronously and writes it back, so two changes cannot each write over the
 * other's.
 */
let indexTurn: Promise<unknown> = Promise.resolve();
function inIndexTurn<T>(work: () => Promise<T>): Promise<T> {
  const run = indexTurn.then(work, work);
  indexTurn = run.catch(() => undefined);
  return run;
}

// The indexes are read asynchronously: on a phone a synchronous read is refused for a file nothing made readable
// (platform-web/device-files.ts), and these readers would take that refusal for an empty index and write it back.
async function readChatBackgroundScenes(): Promise<ChatBackgroundScenes> {
  if (!pathExists(CHAT_BACKGROUND_SCENES_PATH)) return {};
  try {
    const parsed = JSON.parse(await readTextFile(CHAT_BACKGROUND_SCENES_PATH));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as ChatBackgroundScenes) : {};
  } catch {
    return {};
  }
}

/**
 * Weather words in a written prompt. Only words that name weather: a fireplace, a dusty shelf or an
 * ashtray in the scene is not weather.
 */
const PROMPT_WEATHER_WORDS =
  /\b(thunderstorms?|thunder|lightning|blizzards?|snowstorms?|snow(?:ing|y|fall)?|sleet|hail(?:storms?|ing)?|fog(?:gy)?|mist(?:y)?|sandstorms?|dust storms?|ash ?fall|falling ash|volcanic ash|falling embers|drifting embers|ember storms?|cherry blossoms?|falling petals|petals falling|auroras?|northern lights|rain(?:ing|y|fall|storms?)?|drizzl(?:e|ing)|downpour|storm(?:s|y)?)\b/giu;

/**
 * The weather a written prompt names, as a version key (blizzard stays apart from snow), or "".
 * Only the main kinds: a long prompt never becomes a weather slug.
 */
export function weatherNamedInPrompt(prompt: string): BackgroundWeatherVersionKey | "" {
  for (const match of prompt.matchAll(PROMPT_WEATHER_WORDS)) {
    const version = backgroundWeatherVersion(match[0]);
    if ((BACKGROUND_WEATHER_VERSIONS as readonly string[]).includes(version)) return version;
  }
  return "";
}

function rememberChatBackgroundScene(
  filename: string,
  prompt: string,
  weather: BackgroundWeatherVersionKey | "",
  removed: string[] = [],
  time: BackgroundTimeOfDay | "" = "",
): Promise<void> {
  return inIndexTurn(async () => {
    try {
      const scenes = await readChatBackgroundScenes();
      for (const name of removed) delete scenes[name];
      scenes[filename] = { prompt: prompt.trim().slice(0, 4_000), weather, ...(time ? { time } : {}) };
      writeFileAtomicSync(CHAT_BACKGROUND_SCENES_PATH, JSON.stringify(scenes, null, 2));
    } catch (err) {
      logger.warn(err, '[background-weather] Could not remember the scene of "%s"', filename);
    }
  });
}

/**
 * A character's or persona's gallery picture shown as the chat background (a pinned place from a
 * gallery). Its weather versions and window stencil live in the library under a stem made from its
 * address, and gallery-links.json maps that stem back to the address.
 */
const GALLERY_BACKGROUND_URL = /^\/api\/characters\/(personas\/)?([A-Za-z0-9_-]{1,128})\/gallery\/file\/([^/?#]+)$/u;
const CHAT_BACKGROUND_GALLERY_LINKS_PATH = join(CHAT_BACKGROUND_DIR, "gallery-links.json");

type GalleryBackground = { url: string; path: string; stem: string; ext: string };

async function galleryBackground(value: string | null | undefined): Promise<GalleryBackground | null> {
  const url = (value ?? "").trim();
  const match = GALLERY_BACKGROUND_URL.exec(url);
  if (!match) return null;
  let file: string;
  try {
    file = decodeURIComponent(match[3]!);
  } catch {
    return null;
  }
  if (!file || file !== basename(file) || file.startsWith(".") || file.includes("\\")) return null;
  const ext = extname(file).slice(1).toLowerCase();
  if (!GAME_BACKGROUND_EXT_SET.has(ext)) return null;
  const folder = match[1] ? "personas" : "characters";
  // A card moved between libraries (#10015) keeps the pictures saved before the move in the other library's folder.
  const named = dataPath(DATA_DIR, "gallery", folder, match[2]!, file);
  const moved = dataPath(DATA_DIR, "gallery", folder === "personas" ? "characters" : "personas", match[2]!, file);
  const path = pathExists(named) || !pathExists(moved) ? named : moved;
  if (!(await isUsableGeneratedImagePath(path))) return null;
  // Named after the decoded file, so two spellings of one address (room.png, %72oom.png) share versions.
  const identity = `${folder}/${match[2]}/${file}`;
  const stem = `gallery-${sha256Hex(identity).slice(0, 12)}`;
  return { url, path, stem, ext };
}

async function readGalleryBackgroundLinks(): Promise<Record<string, string>> {
  if (!pathExists(CHAT_BACKGROUND_GALLERY_LINKS_PATH)) return {};
  try {
    const parsed = JSON.parse(await readTextFile(CHAT_BACKGROUND_GALLERY_LINKS_PATH));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function rememberGalleryBackgroundLink(source: GalleryBackground): Promise<void> {
  return inIndexTurn(async () => {
    try {
      const links = await readGalleryBackgroundLinks();
      if (links[source.stem] === source.url) return;
      links[source.stem] = source.url;
      if (!pathExists(CHAT_BACKGROUND_DIR)) makeFolderSync(CHAT_BACKGROUND_DIR);
      writeFileAtomicSync(CHAT_BACKGROUND_GALLERY_LINKS_PATH, JSON.stringify(links, null, 2));
    } catch (err) {
      logger.warn(err, '[background-weather] Could not remember the gallery picture "%s"', source.url);
    }
  });
}

/** The gallery picture whose weather versions use this library stem, when it still exists. */
async function galleryBackgroundForStem(stem: string): Promise<GalleryBackground | null> {
  const url = (await readGalleryBackgroundLinks())[stem];
  const source = url ? await galleryBackground(url) : null;
  return source && source.stem === stem ? source : null;
}

/** A plain picture (library file name or gallery address) -> the file to read, and the stem its versions use. */
async function plainPictureSource(
  name: string,
): Promise<{ path: string; stem: string; gallery: GalleryBackground | null } | null> {
  const gallery = await galleryBackground(name);
  if (gallery) return { path: gallery.path, stem: gallery.stem, gallery };
  const file = await chatBackgroundFile(name);
  return file ? { path: join(CHAT_BACKGROUND_DIR, file), stem: basename(file, extname(file)), gallery: null } : null;
}

/** A plain file name in the chat background library that exists, or null. */
async function chatBackgroundFile(filename: string | null | undefined): Promise<string | null> {
  const name = (filename ?? "").trim();
  if (!name || name !== basename(name) || name.startsWith(".")) return null;
  const ext = extname(name).slice(1).toLowerCase();
  if (!GAME_BACKGROUND_EXT_SET.has(ext)) return null;
  return (await isUsableGeneratedImagePath(join(CHAT_BACKGROUND_DIR, name))) ? name : null;
}

async function chatBackgroundFileForStem(stem: string, preferredExt: string): Promise<string | null> {
  const exts = [preferredExt, ...GENERATED_GAME_BACKGROUND_EXTS.filter((ext) => ext !== preferredExt)];
  for (const ext of exts) {
    if (!ext) continue;
    const found = await chatBackgroundFile(`${stem}.${ext}`);
    if (found) return found;
  }
  return null;
}

export type ChatBackgroundWeatherPlan =
  | { kind: "keep" }
  | { kind: "switch"; filename: string }
  | {
      kind: "generate";
      baseFilename: string;
      /** The weather part ("" when only the time of day changes). */
      version: BackgroundWeatherVersionKey | "";
      /** The time of day part ("" when only the weather changes). */
      time: BackgroundTimeOfDay | "";
      scenePrompt: string;
    };

/**
 * The time of day a plain picture shows: what Illustrator painted it at, else a time word in its
 * name or tags ("tavern-night.png", #sunset), else day (most pictures are painted in daylight).
 */
async function chatBackgroundPaintedTime(
  baseFilename: string,
  scenes: ChatBackgroundScenes,
): Promise<BackgroundTimeOfDay> {
  const recorded = scenes[baseFilename]?.time;
  if (recorded) return recorded;
  const gallery = await galleryBackground(baseFilename);
  const name = gallery ? basename(gallery.path) : baseFilename;
  const words = [basename(name, extname(name)), ...(readBackgroundMeta(CHAT_BACKGROUND_DIR)[baseFilename]?.tags ?? [])];
  return backgroundTimeOfDayFromWords(words) || "day";
}

/**
 * What the chat background should be for the story's weather now: keep it, switch to a picture
 * that already exists (the plain one or a weather version), or make the missing version.
 * Only pictures in the user's background library take part; anything else is kept as is.
 */
export function planChatBackgroundWeather(
  currentBackground: string | null | undefined,
  weather: string | null | undefined,
): Promise<ChatBackgroundWeatherPlan> {
  return planChatBackgroundVersion(currentBackground, { weather });
}

/**
 * The saved version of a plain picture (library file or gallery address) in this weather and/or
 * at this time of day, or null when it hasn't been made yet. Both left blank is the plain picture.
 */
export async function existingChatBackgroundVersion(
  plainPicture: string,
  weather: BackgroundWeatherVersionKey | "",
  time: BackgroundTimeOfDay | "",
): Promise<string | null> {
  if (!weather && !time) return plainPicture;
  const gallery = await galleryBackground(plainPicture);
  const stem = gallery?.stem ?? basename(plainPicture, extname(plainPicture));
  return chatBackgroundFileForStem(
    backgroundVersionStem(stem, weather, time),
    gallery?.ext ?? extname(plainPicture).slice(1),
  );
}

/**
 * The weather and time of day parts a hand-made version of a plain picture needs: a part the plain
 * picture already shows is left out, the same way the story's versions are named, so "Rain, Day" on
 * a daytime picture is the rain version and a dry picture needs no clear version.
 */
/** What a plain picture was painted as: its weather ("clear" when none was recorded) and its time of day. */
export async function chatBackgroundPainted(plainPicture: string): Promise<{
  weather: BackgroundWeatherVersionKey | "clear";
  time: BackgroundTimeOfDay;
}> {
  const scenes = await readChatBackgroundScenes();
  return {
    weather: scenes[plainPicture]?.weather || "clear",
    time: await chatBackgroundPaintedTime(plainPicture, scenes),
  };
}

export async function chatBackgroundVersionParts(
  plainPicture: string,
  weather: BackgroundWeatherVersionKey | "",
  time: BackgroundTimeOfDay | "",
): Promise<{ weather: BackgroundWeatherVersionKey | ""; time: BackgroundTimeOfDay | "" }> {
  const scenes = await readChatBackgroundScenes();
  const paintedWeather = scenes[plainPicture]?.weather || "clear";
  return {
    weather: weather && weather !== paintedWeather ? weather : "",
    time: time && time !== (await chatBackgroundPaintedTime(plainPicture, scenes)) ? time : "",
  };
}

/**
 * What the chat background should be for the story's weather and time of day now. A part that is
 * left out (or blank) keeps what the current picture shows, so a weather change at night stays a
 * night picture and the other way round. Each part is compared with what the plain picture already
 * shows: a picture painted at night needs no night version, a dry one no clear version.
 */
export async function planChatBackgroundVersion(
  currentBackground: string | null | undefined,
  wanted: { weather?: string | null; time?: string | null },
): Promise<ChatBackgroundWeatherPlan> {
  // A gallery picture (pinned place) is its own plain picture; its versions sit in the library.
  const gallery = await galleryBackground(currentBackground);
  const current = gallery?.url ?? (await chatBackgroundFile(currentBackground));
  if (!current) return { kind: "keep" };
  const parsed = gallery ? null : parseBackgroundWeatherVersionName(current);
  const isVersion = !!parsed && (parsed.version !== "" || parsed.time !== "");
  const baseFilename = isVersion
    ? ((await chatBackgroundFileForStem(parsed!.baseStem, parsed!.ext)) ??
      (await galleryBackgroundForStem(parsed!.baseStem))?.url ??
      null)
    : current;
  // The plain picture was renamed or deleted: leave the version alone.
  if (!baseFilename) return { kind: "keep" };
  const scenes = await readChatBackgroundScenes();

  let weatherPart: BackgroundWeatherVersionKey | "" = parsed?.version ?? "";
  if (wanted.weather?.trim()) {
    const baseWeather = scenes[baseFilename]?.weather ?? "";
    const wantedWeather = backgroundWeatherVersion(wanted.weather);
    // The plain picture already shows this weather (or both are dry).
    weatherPart = wantedWeather === baseWeather ? "" : wantedWeather || "clear";
  }
  let timePart: BackgroundTimeOfDay | "" = parsed?.time ?? "";
  const wantedTime = backgroundTimeOfDay(wanted.time);
  if (wantedTime) timePart = wantedTime === (await chatBackgroundPaintedTime(baseFilename, scenes)) ? "" : wantedTime;

  if (!weatherPart && !timePart) {
    return current === baseFilename ? { kind: "keep" } : { kind: "switch", filename: baseFilename };
  }
  const baseGallery = await galleryBackground(baseFilename);
  const baseStem = baseGallery?.stem ?? basename(baseFilename, extname(baseFilename));
  // A name this long leaves no room for the version suffix: keep the picture rather than pay for a
  // version that can't be saved.
  if (!backgroundVersionNameFits(baseStem)) return { kind: "keep" };
  const existing = await chatBackgroundFileForStem(
    backgroundVersionStem(baseStem, weatherPart, timePart),
    baseGallery?.ext ?? extname(baseFilename).slice(1),
  );
  if (existing) return existing === current ? { kind: "keep" } : { kind: "switch", filename: existing };
  return {
    kind: "generate",
    baseFilename,
    version: weatherPart,
    time: timePart,
    scenePrompt: scenes[baseFilename]?.prompt ?? "",
  };
}

/** The plain picture a weather or time of day version was made from, when it is still in the library. */
/**
 * A chat background as stored, reduced to the library file name the background routes work with (QC panel 4 #8):
 * older data and imports can hold the picture's address ("/api/backgrounds/file/cabin.png?w=320") instead.
 * Null when nothing is stored.
 */
export function normalizeChatBackgroundName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  let name = value.trim();
  const prefix = "/api/backgrounds/file/";
  if (name.startsWith(prefix)) {
    name = name.slice(prefix.length).split("?")[0] ?? "";
    try {
      name = decodeURIComponent(name);
    } catch {
      // Kept as stored.
    }
    name = name.trim();
  }
  return name || null;
}

export async function chatBackgroundPlainPicture(filename: string): Promise<string | null> {
  const gallery = await galleryBackground(filename);
  if (gallery) return gallery.url;
  const parsed = parseBackgroundWeatherVersionName(filename);
  return parsed.version || parsed.time
    ? ((await chatBackgroundFileForStem(parsed.baseStem, parsed.ext)) ??
        (await galleryBackgroundForStem(parsed.baseStem))?.url ??
        null)
    : await chatBackgroundFile(filename);
}

/** Weather and time of day versions never take part in picking a background; they follow their plain picture. */
export function isChatBackgroundWeatherVersion(filename: string): boolean {
  const parsed = parseBackgroundWeatherVersionName(filename);
  return parsed.version !== "" || parsed.time !== "";
}

/**
 * A file that only serves as a version of a plain picture, never a place by itself: Illustrator
 * tagged it as a version, or its plain picture is still in the library. An upload merely named
 * like a version ("cabin--tod-night.png" with no cabin picture) still serves its place.
 */
export function isChatBackgroundVersionOnly(filename: string): boolean {
  if (!isChatBackgroundWeatherVersion(filename)) return false;
  const tags: unknown = readChatBackgroundMeta()[filename]?.tags;
  if (Array.isArray(tags) && (tags.includes("weather version") || tags.includes("time version"))) return true;
  // Its plain picture in the library, in any format. A gallery picture's versions are tagged as versions above.
  const { baseStem } = parseBackgroundWeatherVersionName(filename);
  try {
    return listFolderSync(CHAT_BACKGROUND_DIR).some((file) => {
      const parsed = parseBackgroundWeatherVersionName(file);
      return !parsed.version && !parsed.time && parsed.baseStem === baseStem && GAME_BACKGROUND_EXT_SET.has(parsed.ext);
    });
  } catch {
    return false;
  }
}

/**
 * Repaint a library background in other weather, with the original as the image model's canvas.
 * Returns the new file name, or null when it failed.
 */
/**
 * A weather version keeps its picture's shape: the background size setting's width, with the
 * original's aspect ratio (so the repaint isn't cropped to 16:9).
 */
async function weatherVersionSize(
  basePath: string,
  requested: ImageGenerationSize | undefined,
): Promise<ImageGenerationSize> {
  const target = resolvedSize(requested, DEFAULT_GAME_BACKGROUND_SIZE);
  const sharp = await getSharp();
  if (!sharp) return target;
  try {
    const meta = (await sharp(basePath, { limitInputPixels: GENERATED_BACKGROUND_MAX_INPUT_PIXELS }).metadata()) as {
      width?: number;
      height?: number;
    };
    if (!meta.width || !meta.height) return target;
    const ratio = meta.height / meta.width;
    if (!(ratio > 0.2 && ratio < 5)) return target;
    return { width: target.width, height: Math.max(64, Math.round(target.width * ratio)) };
  } catch {
    return target;
  }
}

type ChatBackgroundVersionRequest = ChatBackgroundGenRequest & {
  baseFilename: string;
  /** The weather to paint ("" for a time of day version only). */
  version: BackgroundWeatherVersionKey | "";
  /** The time of day to paint ("" or left out for a weather version only). */
  time?: BackgroundTimeOfDay | "";
  shelter: SceneShelter;
  scenePrompt: string;
  /** Optional: a decision model that reads pictures checks the version shows the weather. */
  pictureCheck?: { mode: PictureCheckMode; backend: DecisionBackend | null; lines: PictureCheckLine[] };
  /** Filled in when the version wasn't kept because it came back almost the same as the original. */
  outcome?: { unchanged?: boolean };
};

/**
 * How far img2img may repaint a weather or time-of-day version: enough for new light and weather, keeping the place.
 * At 0.62 NovelAI kept the place but drew no snow and no sunset (QC, Nov 28).
 */
const WEATHER_VERSION_IMG2IMG_STRENGTH = 0.72;

/**
 * A version this close to its original (root mean square difference of a small copy, 0 to 1) shows no new weather or
 * light: Codex once returned a "storm" and a "rain at sunset" at 0.05 and 0.03. Real versions measured 0.14 and more.
 */
const WEATHER_VERSION_MIN_DIFFERENCE = 0.06;

/** How different two pictures look, 0 (the same) to 1, from small copies of both; null without sharp. */
export async function pictureDifference(a: Buffer | string, b: Buffer | string): Promise<number | null> {
  const sharp = await getSharp();
  if (!sharp) return null;
  try {
    const [left, right] = await Promise.all([rawRgb(sharp, a, 64, 64), rawRgb(sharp, b, 64, 64)]);
    let sum = 0;
    for (let i = 0; i < left.data.length; i++) {
      const d = (left.data[i]! - right.data[i]!) / 255;
      sum += d * d;
    }
    return Math.sqrt(sum / left.data.length);
  } catch {
    return null;
  }
}

/** Weather and time-of-day words in a scene prompt, which would fight the version asked for. */
const SCENE_TIME_WORDS =
  /\b(night(?:time)?|midnight|moonlit|moonlight|dawn|daybreak|sunrise|sunset|sundown|dusk|twilight|evening|golden hour|morning|noon|midday|afternoon|daytime|daylight|sunny|sunlit)\b/iu;

/**
 * A stored scene prompt without the clauses that name weather or a time of day: "rain-soaked neon alley at night"
 * would hold a snow-at-dawn version to rain and night. Clauses are what a comma or full stop separates.
 */
export function sceneWithoutWeatherOrTime(scene: string): string {
  return scene
    .split(/[,.;\n]+/u)
    .map((clause) => clause.trim())
    .filter(
      (clause) =>
        clause && !new RegExp(PROMPT_WEATHER_WORDS.source, "iu").test(clause) && !SCENE_TIME_WORDS.test(clause),
    )
    .join(", ");
}

/**
 * What a plain picture shows, in words, when no scene prompt was saved for it (an upload): its tags and the words of
 * its name ("mountain_lake.jpg" is "mountain lake"). Version, weather and time words are left out. A gallery
 * picture's file name is an id, so only its tags count.
 */
export async function chatBackgroundPlaceWords(plainPicture: string): Promise<string> {
  const gallery = await galleryBackground(plainPicture);
  const words: string[] = [];
  if (!gallery) {
    const stem = basename(plainPicture, extname(plainPicture))
      .replace(/[-_]+/gu, " ")
      .replace(/\b(\d+|img|dsc|pxl|image|photo|screenshot|generated|background|bg)\b/giu, " ")
      .replace(/\s+/gu, " ")
      .trim();
    if (/[a-z]{3}/iu.test(stem)) words.push(stem);
  }
  for (const tag of readChatBackgroundMeta()[plainPicture]?.tags ?? []) {
    if (!words.some((word) => word.toLowerCase() === tag.toLowerCase())) words.push(tag);
  }
  return sceneWithoutWeatherOrTime(
    words.filter((word) => !/^(weather|time) version$/iu.test(word) && !backgroundTimeOfDay(word)).join(", "),
  );
}

/**
 * How a weather or time-of-day version is given its original picture. A connection that edits a canvas (native
 * NovelAI) repaints the picture itself with img2img: as a reference picture it is only a likeness there, and NovelAI
 * painted a different place. Every other connection takes it as the canvas to keep.
 */
export function weatherVersionPictureInput(
  req: Pick<ChatBackgroundVersionRequest, "imgSource" | "imgService" | "imgBaseUrl" | "imgModel">,
  reference: string,
): Pick<ImageGenRequest, "editMode" | "sourceImage" | "strength" | "referenceImage" | "referenceIsCanvas"> {
  const canEditCanvas = resolveImageEditCapabilities({
    source: req.imgSource || req.imgService || "",
    baseUrl: req.imgBaseUrl,
    serviceHint: req.imgService || req.imgSource || "",
    model: req.imgModel,
  }).img2img;
  return canEditCanvas
    ? { editMode: "img2img", sourceImage: reference, strength: WEATHER_VERSION_IMG2IMG_STRENGTH }
    : { referenceImage: reference, referenceIsCanvas: true };
}

export function generateChatBackgroundWeatherVersion(req: ChatBackgroundVersionRequest): Promise<string | null> {
  // Two chats needing the same version of the same picture share one request.
  return onceInFlight(`version:${req.baseFilename}:${req.version}:${req.time ?? ""}`, () =>
    makeChatBackgroundWeatherVersion(req),
  );
}

async function makeChatBackgroundWeatherVersion(req: ChatBackgroundVersionRequest): Promise<string | null> {
  const source = await plainPictureSource(req.baseFilename);
  if (!source) return null;
  const baseFilename = source.gallery?.url ?? basename(source.path);
  if (source.gallery) await rememberGalleryBackgroundLink(source.gallery);
  const time = req.time ?? "";
  if (!req.version && !time) return null;
  if (!backgroundVersionNameFits(source.stem)) {
    logger.info('[background-weather] "%s" has too long a name for versions', baseFilename);
    return null;
  }
  const stem = backgroundVersionStem(source.stem, req.version, time);
  const versionLabel = [req.version, time].filter(Boolean).join(", ");
  // The place as Illustrator painted it, else what the picture's name and tags say (an upload has no scene).
  const savedScene = req.scenePrompt.trim() || req.sceneDescription.trim();
  const scene = /^the same place$/iu.test(savedScene) ? "" : savedScene;
  // The scene's own weather and time ("rain-soaked alley at night") would fight the version asked for.
  const place = sceneWithoutWeatherOrTime(scene) || (await chatBackgroundPlaceWords(baseFilename));
  // A tag model (NovelAI) gets the version as tags; every other model is told in sentences what to repaint.
  const tagModel = isTagPromptImageService(req.imgDefaults?.service);
  const sceneDescription = tagModel
    ? [backgroundVersionTags(req.version, time, req.shelter), place].filter(Boolean).join(", ")
    : [backgroundVersionInstruction(req.version, time, req.shelter), place ? `The place: ${place}.` : ""]
        .filter(Boolean)
        .join("\n\n");
  // Sentences stay sentences: an edit instruction cut into comma clauses reads as a caption, and Codex then
  // returned the picture almost unchanged.
  const compiled = await buildBackgroundProviderPrompt({
    ...req,
    sceneDescription,
    providerReadyPrompt: true,
    preserveFullBackgroundPrompt: !tagModel,
  });
  const size = await weatherVersionSize(source.path, req.size);
  req.debugLog?.(
    "[debug/background-weather/image-generation] base=%s version=%s shelter=%s prompt:\n%s",
    baseFilename,
    versionLabel,
    req.shelter || "unknown",
    compiled.prompt,
  );
  try {
    const reference = bytesToBase64(await readFileBytes(source.path));
    const drawVersion = () =>
      generateImage(req.imgModel, req.imgBaseUrl, req.imgApiKey, req.imgSource || req.imgService || "", {
        prompt: compiled.prompt,
        negativePrompt: compiled.negativePrompt || undefined,
        model: req.imgModel,
        width: size.width,
        height: size.height,
        imageEndpointId: req.imgEndpointId || undefined,
        comfyWorkflow: req.imgComfyWorkflow || undefined,
        imageDefaults: req.imgDefaults ?? undefined,
        quality: req.imgQuality,
        fallback: req.imgFallback,
        signal: req.signal,
        debugMode: req.debugMode,
        ...weatherVersionPictureInput(req, reference),
        preserveProviderOutput: true,
      });
    const { result } = await generateCheckedPicture({
      mode: req.pictureCheck?.mode ?? "off",
      backend: req.pictureCheck?.backend ?? null,
      lines: req.pictureCheck?.lines ?? [],
      label: `${req.version ? "Weather" : "Time of day"} version (${versionLabel})`,
      toDataUrl: (made) => pictureDataUrl(made.base64, made.ext),
      generate: drawVersion,
    });
    const image = await gameBackgroundImage(result, size);
    // A version that looks like its original would name a clear day "storm" for good: not kept.
    const difference = await pictureDifference(image.buffer, source.path);
    if (difference !== null && difference < WEATHER_VERSION_MIN_DIFFERENCE) {
      logger.warn(
        '[background-weather] The %s version of "%s" came back almost unchanged (difference %s); not kept',
        versionLabel,
        baseFilename,
        difference.toFixed(3),
      );
      if (req.outcome) req.outcome.unchanged = true;
      return null;
    }
    const filename = `${stem}.${image.ext}`;
    writeFileAtomicSync(join(CHAT_BACKGROUND_DIR, filename), image.buffer);
    const replaced = removeOtherGeneratedBackgroundFormats(CHAT_BACKGROUND_DIR, stem, image.ext);
    updateBackgroundMeta(CHAT_BACKGROUND_DIR, (meta) => {
      for (const removed of replaced) delete meta[removed];
      const baseTags = meta[baseFilename]?.tags ?? [];
      meta[filename] = {
        tags: Array.from(
          new Set([
            ...baseTags,
            ...(req.version ? ["weather version", req.version] : []),
            ...(time ? ["time version", time] : []),
          ]),
        ).slice(0, 24),
      };
    });
    await rememberChatBackgroundScene(filename, scene, req.version, replaced, time);
    buildAssetManifest();
    logger.info('[background-weather] Made "%s" (%s version of "%s")', filename, versionLabel, baseFilename);
    return filename;
  } catch (err) {
    logger.warn(err, '[background-weather] Failed to make the %s version of "%s"', versionLabel, baseFilename);
    return null;
  }
}

/**
 * Keep the user's own picture as a weather and/or time of day version of a plain picture, under the
 * same name a painted version gets, so the story switches to it exactly as it would to a painted one.
 * A version made or uploaded before (in any format) is replaced. Returns the file name, or null when
 * the plain picture can't have versions.
 */
export async function saveUploadedChatBackgroundVersion(
  plainPicture: string,
  version: BackgroundWeatherVersionKey | "",
  time: BackgroundTimeOfDay | "",
  buffer: Buffer,
  ext: string,
): Promise<string | null> {
  const source = await plainPictureSource(plainPicture);
  if (!source || (!version && !time) || !backgroundVersionNameFits(source.stem)) return null;
  const baseFilename = source.gallery?.url ?? basename(source.path);
  if (source.gallery) await rememberGalleryBackgroundLink(source.gallery);
  const cleanExt = ext.replace(/^\./u, "").toLowerCase();
  const stem = backgroundVersionStem(source.stem, version, time);
  const filename = `${stem}.${cleanExt}`;
  writeFileAtomicSync(join(CHAT_BACKGROUND_DIR, filename), buffer);
  const replaced = removeOtherGeneratedBackgroundFormats(CHAT_BACKGROUND_DIR, stem, cleanExt);
  const meta = readChatBackgroundMetaForUpdate();
  for (const removed of replaced) delete meta[removed];
  const baseTags = meta[baseFilename]?.tags ?? [];
  meta[filename] = {
    tags: Array.from(
      new Set([...baseTags, ...(version ? ["weather version", version] : []), ...(time ? ["time version", time] : [])]),
    ).slice(0, 24),
  };
  writeChatBackgroundMeta(meta);
  // The plain picture's scene carries over, so a later painted version of this one knows the place.
  const scenes = await readChatBackgroundScenes();
  await rememberChatBackgroundScene(filename, scenes[baseFilename]?.prompt ?? "", version, replaced, time);
  buildAssetManifest();
  logger.info('[background-weather] Saved an uploaded "%s" (version of "%s")', filename, baseFilename);
  return filename;
}

/** Background work running now, by what it makes; a second caller for the same thing waits for it. */
const inFlightBackgroundWork = new Map<string, Promise<unknown>>();

function onceInFlight<T>(key: string, run: () => Promise<T>): Promise<T> {
  const running = inFlightBackgroundWork.get(key) as Promise<T> | undefined;
  if (running) return running;
  const started = run().finally(() => inFlightBackgroundWork.delete(key));
  inFlightBackgroundWork.set(key, started);
  return started;
}

// Window stencils
//
// An indoor weather version shows the weather through its windows; the drawn weather (rain lines,
// snowflakes) then falls only where the glass is. The stencil is made once per plain picture by
// the image model and shared by every weather version of it.

const CHAT_BACKGROUND_MASK_DIR = join(CHAT_BACKGROUND_DIR, "weather-masks");
const CHAT_BACKGROUND_MASKS_PATH = join(CHAT_BACKGROUND_MASK_DIR, "masks.json");
/** Less glass than this is a speck; more is a wrong answer (the whole room lit up). */
const WINDOW_MASK_MIN_COVERAGE = 0.005;
const WINDOW_MASK_MAX_COVERAGE = 0.6;
const WINDOW_MASK_WIDTH = 640;

/** Plain picture file name -> its stencil file name, or "none" when it has no windows to use. */
type ChatBackgroundMasks = Record<string, string>;

async function readChatBackgroundMasks(): Promise<ChatBackgroundMasks> {
  if (!pathExists(CHAT_BACKGROUND_MASKS_PATH)) return {};
  try {
    const parsed = JSON.parse(await readTextFile(CHAT_BACKGROUND_MASKS_PATH));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as ChatBackgroundMasks) : {};
  } catch {
    return {};
  }
}

/**
 * Delete the weather and time of day versions and the window stencil of a plain picture that was
 * just replaced, so none made from the old picture is shown for the new one.
 */
export function removeChatBackgroundVersionsOf(stem: string, deletedPlain?: string): Promise<string[]> {
  return inIndexTurn(async () => {
    try {
      const files = readdirSync(CHAT_BACKGROUND_DIR);
      // Another plain picture with this name (cabin.jpg beside a deleted cabin.png) still owns the versions and mask.
      const otherPlain =
        !!deletedPlain &&
        files.some((file) => {
          if (file === deletedPlain) return false;
          const parsed = parseBackgroundWeatherVersionName(file);
          return !parsed.version && !parsed.time && parsed.baseStem === stem && GAME_BACKGROUND_EXT_SET.has(parsed.ext);
        });
      if (otherPlain && deletedPlain) {
        const scenes = await readChatBackgroundScenes();
        if (scenes[deletedPlain]) {
          delete scenes[deletedPlain];
          writeFileAtomicSync(CHAT_BACKGROUND_SCENES_PATH, JSON.stringify(scenes, null, 2));
        }
        return [];
      }
      const meta = readChatBackgroundMetaForUpdate();
      const versions = files.filter((file) => {
        const parsed = parseBackgroundWeatherVersionName(file);
        if (!(parsed.version || parsed.time) || parsed.baseStem !== stem || !GAME_BACKGROUND_EXT_SET.has(parsed.ext)) {
          return false;
        }
        // A picture uploaded under a version-like name is its own picture; only made versions are tagged as such.
        const tags: unknown = meta[file]?.tags;
        return !Array.isArray(tags) || tags.includes("weather version") || tags.includes("time version");
      });
      for (const file of versions) unlinkSync(join(CHAT_BACKGROUND_DIR, file));
      const scenes = await readChatBackgroundScenes();
      for (const file of versions) {
        delete meta[file];
        delete scenes[file];
      }
      // A deleted plain picture's scene note goes too, so a new picture given its name doesn't inherit it.
      if (deletedPlain && scenes[deletedPlain]) {
        delete scenes[deletedPlain];
        writeFileAtomicSync(CHAT_BACKGROUND_SCENES_PATH, JSON.stringify(scenes, null, 2));
      }
      if (versions.length > 0) {
        writeChatBackgroundMeta(meta);
        writeFileAtomicSync(CHAT_BACKGROUND_SCENES_PATH, JSON.stringify(scenes, null, 2));
      }
      const masks = await readChatBackgroundMasks();
      let masksChanged = false;
      for (const [plain, mask] of Object.entries(masks)) {
        if (basename(plain, extname(plain)) !== stem) continue;
        if (mask !== "none" && mask === basename(mask) && existsSync(join(CHAT_BACKGROUND_MASK_DIR, mask))) {
          unlinkSync(join(CHAT_BACKGROUND_MASK_DIR, mask));
        }
        delete masks[plain];
        masksChanged = true;
      }
      if (masksChanged) writeFileAtomicSync(CHAT_BACKGROUND_MASKS_PATH, JSON.stringify(masks, null, 2));
      if (versions.length > 0) logger.info('[background-weather] Removed %d versions of "%s"', versions.length, stem);
      return versions;
    } catch (err) {
      logger.warn(err, '[background-weather] Could not remove the versions of "%s"', stem);
      return [];
    }
  });
}

/**
 * A library picture was renamed: its weather and time of day versions, its scene note and its window stencil follow
 * it, so the versions stay grouped under it and keep being reused. Returns the versions' old and new file names.
 * A version whose new name is taken or too long is left where it is.
 */
export function renameChatBackgroundVersionsOf(oldPlain: string, newPlain: string): Promise<Array<[string, string]>> {
  return inIndexTurn(async () => {
    const oldStem = basename(oldPlain, extname(oldPlain));
    const newStem = basename(newPlain, extname(newPlain));
    const moved: Array<[string, string]> = [];
    try {
      if (backgroundVersionNameFits(newStem)) {
        for (const file of readdirSync(CHAT_BACKGROUND_DIR)) {
          const parsed = parseBackgroundWeatherVersionName(file);
          if (
            !(parsed.version || parsed.time) ||
            parsed.baseStem !== oldStem ||
            !GAME_BACKGROUND_EXT_SET.has(parsed.ext)
          )
            continue;
          const renamed = `${backgroundVersionStem(newStem, parsed.version, parsed.time)}.${parsed.ext}`;
          if (existsSync(join(CHAT_BACKGROUND_DIR, renamed))) continue;
          renameSync(join(CHAT_BACKGROUND_DIR, file), join(CHAT_BACKGROUND_DIR, renamed));
          moved.push([file, renamed]);
        }
      }
      const meta = readChatBackgroundMetaForUpdate();
      const scenes = await readChatBackgroundScenes();
      for (const [from, to] of [[oldPlain, newPlain], ...moved] as Array<[string, string]>) {
        if (meta[from] && from !== oldPlain) {
          meta[to] = meta[from]!;
          delete meta[from];
        }
        if (scenes[from]) {
          scenes[to] = scenes[from]!;
          delete scenes[from];
        }
      }
      if (moved.length > 0) writeChatBackgroundMeta(meta);
      writeFileAtomicSync(CHAT_BACKGROUND_SCENES_PATH, JSON.stringify(scenes, null, 2));
      const masks = await readChatBackgroundMasks();
      if (Object.prototype.hasOwnProperty.call(masks, oldPlain)) {
        masks[newPlain] = masks[oldPlain]!;
        delete masks[oldPlain];
        writeFileAtomicSync(CHAT_BACKGROUND_MASKS_PATH, JSON.stringify(masks, null, 2));
      }
    } catch (err) {
      logger.warn(err, '[background-weather] Could not move the versions of "%s" to "%s"', oldPlain, newPlain);
    }
    return moved;
  });
}

/**
 * Records a picture's stencil in masks.json. False when the index couldn't be written. With `made`, a stencil made
 * from `made.source` is saved (its `png` too) only while the picture's entry is still `made.was` and the picture is
 * still the one it was made from: a stencil turned off or remade meanwhile wins, and a picture replaced meanwhile gets
 * none. Both are checked in the index's turn, with nothing awaited between the checks and the writes.
 */
function rememberChatBackgroundMask(
  baseFilename: string,
  value: string,
  made?: { was: string | undefined; source: { path: string; hash: string }; png?: Buffer },
): Promise<boolean> {
  return inIndexTurn(async () => {
    try {
      if (!pathExists(CHAT_BACKGROUND_MASK_DIR)) makeFolderSync(CHAT_BACKGROUND_MASK_DIR);
      const masks = await readChatBackgroundMasks();
      if (made) {
        if (masks[baseFilename] !== made.was) return false;
        const { path, hash } = made.source;
        if ((pathExists(path) ? sha256Hex(await readFileBytes(path)) : "") !== hash) {
          logger.info('[background-weather] "%s" was replaced while its stencil was made; dropping it', baseFilename);
          return false;
        }
        if (made.png) writeFileAtomicSync(join(CHAT_BACKGROUND_MASK_DIR, value), made.png);
      }
      masks[baseFilename] = value;
      writeFileAtomicSync(CHAT_BACKGROUND_MASKS_PATH, JSON.stringify(masks, null, 2));
      return true;
    } catch (err) {
      logger.warn(err, '[background-weather] Could not remember the window stencil of "%s"', baseFilename);
      return false;
    }
  });
}

/**
 * Turn a picture's window stencil off ("none"): its weather versions then draw no moving weather.
 * False when it couldn't be saved.
 */
export async function turnOffChatBackgroundWindowMask(baseFilename: string): Promise<boolean> {
  const plain = await chatBackgroundPlainPicture(baseFilename);
  return plain ? await rememberChatBackgroundMask(plain, "none") : false;
}

/** The scene prompt Illustrator saved for a picture (or for the plain picture of a version), or "". */
export async function chatBackgroundScenePrompt(filename: string): Promise<string> {
  const scenes = await readChatBackgroundScenes();
  const plain = await chatBackgroundPlainPicture(filename);
  return scenes[filename]?.prompt ?? (plain ? scenes[plain]?.prompt : "") ?? "";
}

/** Whether a stencil was already made (or tried and found no windows) for this plain picture. */
export async function chatBackgroundWindowMaskKnown(baseFilename: string): Promise<boolean> {
  return Object.prototype.hasOwnProperty.call(await readChatBackgroundMasks(), baseFilename);
}

/**
 * The stencil file for a background (plain picture or any of its weather versions), as an absolute
 * path, or null. Only names from masks.json are used, never the requested name itself.
 */
export async function chatBackgroundWindowMaskPath(filename: string): Promise<string | null> {
  const plain = await chatBackgroundPlainPicture(filename);
  if (!plain) return null;
  const mask = (await readChatBackgroundMasks())[plain];
  if (!mask || mask === "none" || mask !== basename(mask) || !mask.endsWith(".png")) return null;
  const path = join(CHAT_BACKGROUND_MASK_DIR, mask);
  return pathExists(path) ? path : null;
}

/**
 * The stencil's size: the picture's aspect ratio, fitted inside WINDOW_MASK_WIDTH on both sides, so
 * a tall narrow picture doesn't grow a huge stencil.
 */
function windowMaskSize(pictureWidth: number, pictureHeight: number) {
  const scale = WINDOW_MASK_WIDTH / Math.max(pictureWidth, pictureHeight);
  return {
    width: Math.max(32, Math.round(pictureWidth * scale)),
    height: Math.max(32, Math.round(pictureHeight * scale)),
  };
}

async function rawRgb(sharp: SharpFn, image: Uint8Array | string, width: number, height: number) {
  const raw = (await sharp(image, { limitInputPixels: GENERATED_BACKGROUND_MAX_INPUT_PIXELS })
    .flatten({ background: "#000000" })
    .resize(width, height, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })) as { data: Buffer; info: { channels: number } };
  return raw;
}

/** One 0/255 cell per pixel -> the stored stencil: specks dropped, a slight feather, white with alpha. */
async function stencilFromCells(
  sharp: SharpFn,
  cells: Buffer,
  width: number,
  height: number,
): Promise<{ png: Buffer; coverage: number } | null> {
  const cleaned = (await sharp(cells, { raw: { width, height, channels: 1 } })
    .median(3)
    .extractChannel(0)
    .raw()
    .toBuffer()) as Buffer;
  let lit = 0;
  for (let i = 0; i < width * height; i++) if (cleaned[i]! > 127) lit++;
  const coverage = lit / (width * height);
  if (coverage < WINDOW_MASK_MIN_COVERAGE || coverage > WINDOW_MASK_MAX_COVERAGE) return null;
  const alpha = (await sharp(cleaned, { raw: { width, height, channels: 1 } })
    .blur(1.2)
    .extractChannel(0)
    .raw()
    .toBuffer()) as Buffer;
  const rgba = Buffer.alloc(width * height * 4, 255);
  for (let i = 0; i < width * height; i++) rgba[i * 4 + 3] = alpha[i]!;
  const png = (await sharp(rgba, { raw: { width, height, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toBuffer()) as Buffer;
  return { png, coverage };
}

/** How magenta (#FF00FF) a pixel is: red and blue both high, green far below them. */
function isWindowMagenta(r: number, g: number, b: number): boolean {
  return r > 150 && b > 150 && r - g > 110 && b - g > 110 && Math.abs(r - b) < 90;
}

/**
 * The stencil from the image model's repaint: the same picture with only the outside view painted
 * flat magenta. Glass is every pixel that came back magenta and wasn't magenta in the picture (pink
 * flowers, a purple rug). Anything in front of the glass keeps its colours, so it stays out.
 * Null when it shows too little or too much glass to be windows.
 */
export async function windowMaskFromRepaint(
  answer: Buffer,
  picture: Uint8Array | string,
  pictureWidth: number,
  pictureHeight: number,
): Promise<{ png: Buffer; coverage: number } | null> {
  const sharp = await getSharp();
  if (!sharp || !(pictureWidth > 0) || !(pictureHeight > 0)) return null;
  const { width, height } = windowMaskSize(pictureWidth, pictureHeight);
  const painted = await rawRgb(sharp, answer, width, height);
  const original = await rawRgb(sharp, picture, width, height);
  const cells = Buffer.alloc(width * height);
  const pc = painted.info.channels;
  const oc = original.info.channels;
  for (let i = 0; i < width * height; i++) {
    const r = painted.data[i * pc]!;
    const g = painted.data[i * pc + 1]!;
    const b = painted.data[i * pc + 2]!;
    const wasMagenta = isWindowMagenta(original.data[i * oc]!, original.data[i * oc + 1]!, original.data[i * oc + 2]!);
    cells[i] = isWindowMagenta(r, g, b) && !wasMagenta ? 255 : 0;
  }
  return stencilFromCells(sharp, cells, width, height);
}

export const WINDOW_MASK_INSTRUCTION = [
  "Edit the reference image. Repaint only what is seen through its windows and other openings to the outdoors (the sky, the landscape, buildings and trees outside) as one flat, solid, pure magenta colour (#FF00FF), with no texture or shading.",
  "Keep everything else exactly as it is, at exactly the same framing: walls, window frames and bars, curtains, furniture, and anything standing in front of the glass, such as cushions, pillows, plants, vases, lamps or people, keep their own colours and stay in front of the magenta.",
  "Do not add or remove anything. If no outside can be seen at all, return the picture unchanged.",
].join(" ");

/**
 * Ask the image model for the window stencil of a plain library picture, clean it into an alpha
 * mask, and save it. Records "none" when the answer has no usable windows, so it isn't asked again.
 * Returns the stencil file name, "none" (no windows, recorded), or null when it couldn't be made.
 */
export function generateChatBackgroundWindowMask(
  req: ChatBackgroundGenRequest & { baseFilename: string },
): Promise<string | "none" | null> {
  // Two chats showing the same picture share one request instead of paying twice.
  return onceInFlight(`stencil:${req.baseFilename}`, () => makeChatBackgroundWindowMask(req));
}

async function makeChatBackgroundWindowMask(
  req: ChatBackgroundGenRequest & { baseFilename: string },
): Promise<string | "none" | null> {
  const source = await plainPictureSource(req.baseFilename);
  if (!source || (!source.gallery && isChatBackgroundWeatherVersion(basename(source.path)))) return null;
  const baseFilename = source.gallery?.url ?? basename(source.path);
  if (source.gallery) await rememberGalleryBackgroundLink(source.gallery);
  const sharp = await getSharp();
  if (!sharp) return null;
  const basePath = source.path;
  // What masks.json said when this started: a stencil turned off (or remade) meanwhile wins.
  const maskBefore = (await readChatBackgroundMasks())[baseFilename];
  try {
    // One snapshot of the picture for the request and the comparison, so a picture replaced under the
    // same name meanwhile can't get a stencil of another window layout.
    const sourceBytes = await readFileBytes(basePath);
    const sourceHash = sha256Hex(sourceBytes);
    const meta = (await sharp(sourceBytes, { limitInputPixels: GENERATED_BACKGROUND_MAX_INPUT_PIXELS }).metadata()) as {
      width?: number;
      height?: number;
    };
    if (!meta.width || !meta.height) return null;
    const size = await weatherVersionSize(basePath, req.size);
    req.debugLog?.(
      "[debug/illustrator] Window stencil prompt for %s (%dx%d):\n%s",
      baseFilename,
      size.width,
      size.height,
      WINDOW_MASK_INSTRUCTION,
    );
    const result = await generateImage(
      req.imgModel,
      req.imgBaseUrl,
      req.imgApiKey,
      req.imgSource || req.imgService || "",
      {
        prompt: WINDOW_MASK_INSTRUCTION,
        model: req.imgModel,
        width: size.width,
        height: size.height,
        imageEndpointId: req.imgEndpointId || undefined,
        comfyWorkflow: req.imgComfyWorkflow || undefined,
        imageDefaults: req.imgDefaults ?? undefined,
        quality: req.imgQuality,
        fallback: req.imgFallback,
        signal: req.signal,
        debugMode: req.debugMode,
        referenceImage: bytesToBase64(sourceBytes),
        referenceIsCanvas: true,
        preserveProviderOutput: true,
      },
    );
    const cleaned = await windowMaskFromRepaint(
      Buffer.from(result.base64, "base64"),
      sourceBytes,
      meta.width,
      meta.height,
    );
    const maskNow = (await readChatBackgroundMasks())[baseFilename];
    if (maskNow !== maskBefore) {
      logger.info('[background-weather] The stencil of "%s" changed meanwhile; keeping that one', baseFilename);
      return maskNow ?? null;
    }
    const made = { was: maskBefore, source: { path: basePath, hash: sourceHash } };
    if (!cleaned) {
      if (!(await rememberChatBackgroundMask(baseFilename, "none", made))) return null;
      logger.info('[background-weather] No usable windows in "%s"', baseFilename);
      return "none";
    }
    const { png, coverage } = cleaned;
    // Named by a hash of the whole file name, so inn.png and inn.jpg keep stencils of their own and a
    // long name stays within file name limits.
    const maskName = source.gallery
      ? `${source.stem}.png`
      : `${source.stem.slice(0, 80)}-${sha256Hex(basename(source.path)).slice(0, 10)}.png`;
    if (!(await rememberChatBackgroundMask(baseFilename, maskName, { ...made, png }))) return null;
    logger.info(
      '[background-weather] Made the window stencil of "%s" (%s%% glass)',
      baseFilename,
      (coverage * 100).toFixed(1),
    );
    return maskName;
  } catch (err) {
    logger.warn(err, '[background-weather] Failed to make the window stencil of "%s"', baseFilename);
    return null;
  }
}

export async function generateSceneIllustration(req: SceneIllustrationGenRequest): Promise<string | null> {
  const slug = safeGeneratedAssetSlug(req.slug || req.reason || req.prompt.slice(0, 80) || "scene-illustration", {
    suffix: Date.now().toString(36),
  });
  const targetDir = join(GAME_ASSETS_DIR, "backgrounds", "illustrations");
  const tag = `backgrounds:illustrations:${slug}`;

  const compiled = await buildSceneIllustrationProviderPrompt(req);
  const prompt = compiled.prompt;
  req.onCompiledPrompt?.(compiled);
  const size = resolvedSize(req.size, DEFAULT_GAME_BACKGROUND_SIZE);
  const referenceImages = sceneIllustrationReferenceImagesForProvider(req);
  req.debugLog?.(
    "[debug/game/image-generation] scene illustration request slug=%s model=%s source=%s targetSize=%dx%d refs=%d prompt:\n%s",
    slug,
    req.imgModel,
    req.imgSource || req.imgService || "",
    size.width,
    size.height,
    referenceImages.length,
    prompt,
  );

  try {
    const result = await generateImage(
      req.imgModel,
      req.imgBaseUrl,
      req.imgApiKey,
      req.imgSource || req.imgService || "",
      {
        prompt,
        negativePrompt: compiled.negativePrompt || undefined,
        model: req.imgModel,
        width: size.width,
        height: size.height,
        imageEndpointId: req.imgEndpointId || undefined,
        comfyWorkflow: req.imgComfyWorkflow || undefined,
        imageDefaults: req.imgDefaults ?? undefined,
        quality: req.imgQuality,
        fallback: req.imgFallback,
        signal: req.signal,
        debugMode: req.debugMode,
        referenceImages: referenceImages.length ? referenceImages : undefined,
        characterPrompts: req.characterPrompts,
        preserveProviderOutput: true,
      },
    );

    if (!pathExists(targetDir)) makeFolderSync(targetDir);
    const image = await gameBackgroundImage(result, size);
    const targetPath = generatedBackgroundPath(targetDir, slug, image.ext);
    writeFileAtomicSync(targetPath, image.buffer);
    buildAssetManifest();

    logger.info('[game-asset-gen] Generated scene illustration "%s" -> tag: %s', slug, tag);
    req.debugLog?.(
      "[debug/game/image-generation] scene illustration result slug=%s bytes=%d tag=%s",
      slug,
      image.buffer.byteLength,
      tag,
    );
    return tag;
  } catch (err) {
    logger.warn(err, '[game-asset-gen] Failed to generate scene illustration "%s"', slug);
    return null;
  }
}
