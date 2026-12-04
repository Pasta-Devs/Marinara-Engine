// ──────────────────────────────────────────────
// Professor Mari image command service
// ──────────────────────────────────────────────
import { personaWriteFromEncoded } from "../personas/persona-card-storage.js";
import { existsSync, lstatSync } from "node:fs";
import { mkdir, readFile, readdir, unlink } from "node:fs/promises";
import { basename, dirname, extname, join, resolve } from "node:path";
import {
  buildChatImageGenerationRecord,
  inferImageSource,
  imageEditValidationError,
  isNativeNovelAiUrl,
  isOpenAIGptImageModel,
  MAX_THEME_META_BYTES,
  themeMetaSchema,
  type ImageGenerationDefaultsProfile,
  type ImagePromptKind,
  type ImageStyleProfileSettings,
  type ThemeMeta,
  type NovelAiEditMode,
  type SceneIllustrationCharacterPrompt,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { flushDB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import {
  listSpriteCatalog,
  readSpriteCatalog,
  writeSpriteCatalog,
  withSpriteCatalogLock,
} from "../sprites/sprite-catalog.js";
import { newId, now } from "../../utils/id-generator.js";
import {
  extensionFromImageMime,
  isAllowedImageBuffer,
  parseImageDataUrl,
  resolveInside,
} from "../../utils/security.js";
import {
  NovelAiEditInputError,
  generateImage,
  detectNovelAiSubjectCount,
  readNovelAiPngSeed,
  resolveNovelAiRequestSize,
  type ImageGenResult,
} from "../image/image-generation.js";
import {
  NOVELAI_V5_MAX_CHARACTER_PROMPTS,
  buildMariCharacterPromptRules,
  resolveNovelAiCharacterPromptLimit,
  sanitizeCharacterPrompts,
  supportsNovelAiCharacterPrompts,
} from "../image/character-prompts.js";
import { getSharp } from "../image/sharp-runtime.js";
import { resolveConnectionImageDefaults, resolveConnectionImageQuality } from "../image/image-generation-defaults.js";
import { loadImageGenerationUserSettings, type ImageGenerationSize } from "../image/image-generation-settings.js";
import { compileImagePrompt } from "../image/image-prompt-compiler.js";
import { resolveImageConnectionFallback } from "../generation/media-connection-fallback.js";
import { lookCopy, lookDataUrls } from "../professor-mari/mari-look-images.js";
import { createConnectionsStorage } from "../storage/connections.storage.js";
import { createCharactersStorage } from "../storage/characters.storage.js";
import { createLorebooksStorage } from "../storage/lorebooks.storage.js";
import { createGalleryStorage } from "../storage/gallery.storage.js";
import { createCharacterGalleryStorage } from "../storage/character-gallery.storage.js";
import { createChatsStorage } from "../storage/chats.storage.js";
import { buildAssetManifest } from "../game/asset-manifest.service.js";
import type { MariDbCommandResult } from "@marinara-engine/shared";
import { createThemesStorage } from "../storage/themes.storage.js";
import { isStarterThemeId } from "../storage/starter-themes.js";
import { themeImageName, themePackageImage } from "../image/theme-package-image.js";
import { isSafeSvgImageBuffer } from "../../utils/media-file-security.js";
import { adjustPicture, parseHexColour, type PictureAdjustments } from "../image/picture-adjust.js";
import { deleteChatGalleryImageEverywhere } from "../image/chat-gallery-cascade-deletion.js";
import {
  collectPersonaAvatarPaths,
  mutateAvatarReferencesAndCleanup,
  removeUnattachedAvatarFile,
  withAvatarFileLifecycleLock,
} from "../image/avatar-file-lifecycle.js";
import {
  decodeSafePathSegment,
  resolveOwnedGalleryPath,
  unlinkGalleryFileIfUnreferenced,
} from "../image/gallery-file-lifecycle.js";
import { writeFileAtomic } from "../../utils/atomic-write.js";

type Json = Record<string, unknown>;

type ParsedArgs = {
  positionals: string[];
  flags: Map<string, string | boolean>;
};

type ImageCommandContext = {
  command: string;
  sessionId: string;
  cwd?: string;
  // Resolves and checks a file path before it is read (Professor Mari's direct runtime passes her read tool's rule).
  resolveReadPath?: (path: string) => string;
};

type ImageConnection = {
  id: string;
  name: string;
  provider: string;
  baseUrl: string;
  model: string;
  apiKey?: string;
  defaultForAgents?: string | boolean | null;
  imageGenerationSource?: string | null;
  imageService?: string | null;
  imageEndpointId?: string | null;
  comfyuiWorkflow?: string | null;
} & Record<string, unknown>;

type ImageCapability = {
  source: string;
  serviceHint: string;
  canGenerate: boolean;
  canEdit: boolean;
  editMode: "none" | "image-to-image" | "reference" | "workflow" | "model-dependent";
  maskEditing: boolean;
  notes: string[];
};

export type MariImageAsset = {
  id: string;
  filename: string;
  filePath: string;
  url: string;
  mimeType: string;
  ext: string;
  operation: "generate" | "edit" | "adjust";
  kind: ImagePromptKind;
  /** What the image model got. */
  prompt: string;
  negativePrompt: string;
  /** What Mari asked for, before any style profile (#9329). Absent on assets saved before it. */
  requestedPrompt?: string;
  requestedNegativePrompt?: string;
  styleMode?: "none" | "profile";
  styleProfileId?: string | null;
  styleProfileName?: string | null;
  width: number | null;
  height: number | null;
  requestSize?: ImageGenerationSize;
  connectionId: string;
  connectionName: string;
  provider: string;
  source: string;
  serviceHint: string;
  model: string;
  sourceImage?: string | null;
  nativeEditMode?: "img2img" | "infill";
  seed?: number;
  /** Per-character prompts she sent with --character-prompts. Absent when there were none. */
  characterPrompts?: SceneIllustrationCharacterPrompt[];
  createdAt: string;
};

export class MariImageValidationError extends Error {}

type ResolvedImage = {
  label: string;
  buffer: Buffer;
  base64: string;
  mimeType: string;
  ext: string;
  url?: string;
  asset?: MariImageAsset;
  /** The SVG it was drawn from: buffer is then a PNG drawing of it, so every other command sees a raster. */
  svg?: Buffer;
};

type ImageTarget =
  | { type: "asset"; assetId?: string | null }
  | { type: "character-avatar"; characterId: string }
  | { type: "persona-avatar"; personaId: string }
  | { type: "lorebook-image"; lorebookId: string }
  | { type: "sprite"; ownerId: string; expression: string }
  | { type: "background"; filename?: string | null; name?: string | null; tags: string[] }
  | { type: "chat-gallery"; chatId: string; imageId?: string | null }
  | { type: "character-gallery"; characterId: string; imageId?: string | null }
  | { type: "theme-image"; themeId: string; name: string };

const BOOLEAN_FLAGS = new Set([
  "apply",
  "help",
  "edit",
  "generate",
  "json",
  "delete-file",
  "force",
  "trim",
  "everywhere",
  "verbatim",
  "no-style",
]);
const PREVIEW_CHAT_ID = "mari-images";
// #9342: `look` sends at most this many pictures per call, each scaled to fit this long side.
const LOOK_MAX_IMAGES = 4;
const LOOK_LONG_SIDE = { high: 1024, low: 512 } as const;
const GALLERY_DIR = join(DATA_DIR, "gallery");
const PREVIEW_DIR = join(GALLERY_DIR, PREVIEW_CHAT_ID);
const PREVIEW_MANIFEST_PATH = join(PREVIEW_DIR, "manifest.json");
const AVATAR_DIR = join(DATA_DIR, "avatars");
const LOREBOOK_IMAGE_DIR = join(DATA_DIR, "lorebooks", "images");
const SPRITES_DIR = join(DATA_DIR, "sprites");
const BACKGROUND_DIR = join(DATA_DIR, "backgrounds");
const BACKGROUND_META_PATH = join(BACKGROUND_DIR, "meta.json");
const IMAGE_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);

/**
 * A card's gallery file, in the folder of the library the URL names or, for a card moved between libraries
 * (#10015), the other one: a moved card's earlier pictures stay where they were saved.
 */
function cardGalleryFilePath(folder: "characters" | "personas", id: string, filename: string) {
  const other = folder === "characters" ? "personas" : "characters";
  const named = resolveOwnedGalleryPath(GALLERY_DIR, join(GALLERY_DIR, folder, id), filename);
  if (!named || existsSync(named)) return named;
  const moved = resolveOwnedGalleryPath(GALLERY_DIR, join(GALLERY_DIR, other, id), filename);
  return moved && existsSync(moved) ? moved : named;
}

function parseArgs(args: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags = new Map<string, string | boolean>();
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!;
    if (!arg.startsWith("--")) {
      positionals.push(arg);
      continue;
    }
    const eqIndex = arg.indexOf("=");
    if (eqIndex > 2) {
      flags.set(arg.slice(2, eqIndex), arg.slice(eqIndex + 1));
      continue;
    }
    const name = arg.slice(2);
    const next = args[i + 1];
    if (next !== undefined && !next.startsWith("--") && !BOOLEAN_FLAGS.has(name)) {
      flags.set(name, next);
      i += 1;
    } else {
      flags.set(name, true);
    }
  }
  return { positionals, flags };
}

function flagString(flags: Map<string, string | boolean>, ...names: string[]): string | undefined {
  for (const name of names) {
    const value = flags.get(name);
    if (typeof value === "string") return value;
  }
  return undefined;
}

function hasFlag(flags: Map<string, string | boolean>, name: string): boolean {
  return flags.has(name) && flags.get(name) !== false;
}

function flagNumber(flags: Map<string, string | boolean>, name: string, fallback?: number): number | undefined {
  const raw = flagString(flags, name);
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? Math.round(parsed) : fallback;
}

/** The `mari images adjust` flags, checked before any picture is read. */
export function pictureAdjustments(flags: Map<string, string | boolean>): PictureAdjustments {
  const adjust: PictureAdjustments = {};
  const crop = flagString(flags, "crop");
  if (crop !== undefined) {
    const parts = crop.split(/[,\s]+/).filter(Boolean);
    if (parts.length !== 4)
      throw new Error("--crop takes left,top,width,height in pixels or %, e.g. --crop 0,10%,100%,80%");
    adjust.crop = { left: parts[0]!, top: parts[1]!, width: parts[2]!, height: parts[3]! };
  }
  if (hasFlag(flags, "trim")) adjust.trim = true;
  const transparent = flagString(flags, "transparent", "remove-background");
  if (transparent !== undefined) adjust.transparent = transparent;
  else if (hasFlag(flags, "transparent") || hasFlag(flags, "remove-background")) adjust.transparent = "auto";
  if (adjust.transparent && adjust.transparent.toLowerCase() !== "auto") parseHexColour(adjust.transparent);
  const tolerance = flagString(flags, "tolerance");
  if (tolerance !== undefined) {
    const value = Number(tolerance);
    if (!Number.isFinite(value) || value < 0 || value > 255) throw new Error("--tolerance takes 0 to 255");
    adjust.tolerance = value;
  }
  if (hasFlag(flags, "everywhere")) adjust.everywhere = true;
  const resize = flagString(flags, "resize");
  const width = flagString(flags, "width");
  const height = flagString(flags, "height");
  if (resize !== undefined || width !== undefined || height !== undefined) {
    let w: number | undefined;
    let h: number | undefined;
    if (resize !== undefined) {
      const match = resize.trim().match(/^(\d+)?\s*[x×]\s*(\d+)?$|^(\d+)$/i);
      if (!match)
        throw new Error(
          "--resize takes WIDTHxHEIGHT (either may be left out, e.g. 512x) or one number for the longest side",
        );
      if (match[3]) {
        w = Number(match[3]);
        h = Number(match[3]);
      } else {
        w = match[1] ? Number(match[1]) : undefined;
        h = match[2] ? Number(match[2]) : undefined;
      }
    }
    if (width !== undefined) w = Number(width);
    if (height !== undefined) h = Number(height);
    if (w === undefined && h === undefined) throw new Error("--resize needs a width, a height or both");
    const fit = (flagString(flags, "fit") ?? "inside").toLowerCase();
    if (fit !== "inside" && fit !== "cover" && fit !== "fill") throw new Error("--fit takes inside, cover or fill");
    adjust.resize = { width: w, height: h, fit };
  }
  const flip = flagString(flags, "flip")?.toLowerCase();
  if (flip !== undefined) {
    const map: Record<string, PictureAdjustments["flip"]> = {
      h: "horizontal",
      horizontal: "horizontal",
      x: "horizontal",
      v: "vertical",
      vertical: "vertical",
      y: "vertical",
      both: "both",
    };
    if (!map[flip]) throw new Error("--flip takes horizontal, vertical or both");
    adjust.flip = map[flip];
  } else if (hasFlag(flags, "flip")) adjust.flip = "horizontal";
  const rotate = flagString(flags, "rotate");
  if (rotate !== undefined) {
    const angle = ((Number(rotate) % 360) + 360) % 360;
    if (angle !== 90 && angle !== 180 && angle !== 270) throw new Error("--rotate takes 90, 180 or 270");
    adjust.rotate = angle;
  }
  const tint = flagString(flags, "tint");
  if (tint !== undefined) {
    parseHexColour(tint);
    adjust.tint = tint;
  }
  if (Object.keys(adjust).length === 0) {
    throw new Error(
      "Say what to change: --crop, --trim, --transparent [auto|#hex], --resize, --flip, --rotate or --tint",
    );
  }
  return adjust;
}

export const MAX_IMAGE_VERSIONS = 4;

/** `--count <n>`: how many versions one generate/edit makes (1 to 4, one request each). */
export function imageCount(flags: Map<string, string | boolean>): number {
  const raw = flagString(flags, "count", "n");
  if (raw === undefined) return 1;
  const count = Number(raw);
  if (!Number.isInteger(count) || count < 1 || count > MAX_IMAGE_VERSIONS) {
    throw new Error(`--count takes a whole number from 1 to ${MAX_IMAGE_VERSIONS}`);
  }
  return count;
}

function normalizeId(value: string | undefined | null) {
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

function asBoolean(value: unknown) {
  return value === true || value === "true" || value === "1";
}

function sanitizeFilenamePart(value: string, fallback: string) {
  const sanitized = value
    .replace(/[^a-zA-Z0-9 _.-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s_-]+|[.\s_-]+$/g, "");
  return sanitized || fallback;
}

function uniqueFilename(dir: string, desired: string) {
  const ext = extname(desired);
  const base = basename(desired, ext);
  let candidate = desired;
  let counter = 2;
  while (existsSync(join(dir, candidate))) {
    candidate = `${base}_${counter}${ext}`;
    counter += 1;
  }
  return candidate;
}

function normalizeSpriteExpression(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_");
}

function parseTags(raw: string | undefined): string[] {
  if (!raw) return [];
  return [
    ...new Set(
      raw
        .split(",")
        .map((tag) =>
          tag
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9 _-]/g, ""),
        )
        .filter(Boolean),
    ),
  ];
}

/**
 * Theme art (and anything Mari asks for with --verbatim) goes to the provider exactly as Mari wrote
 * it. A user's image style profiles, prompt prefixes, LoRAs and NovelAI style reference are almost
 * always set up for character art, so they would pull a backdrop or a button frame towards a
 * portrait. Technical settings (sampler, steps, seed, size, quality) stay as the connection has them.
 */
export function verbatimImageDefaults(
  defaults: ImageGenerationDefaultsProfile | null,
): ImageGenerationDefaultsProfile | null {
  if (!defaults) return null;
  const { styleProfileId: _styleProfileId, ...rest } = defaults;
  return {
    ...rest,
    ...(rest.automatic1111
      ? { automatic1111: { ...rest.automatic1111, promptPrefix: "", negativePromptPrefix: "" } }
      : {}),
    ...(rest.comfyui ? { comfyui: { ...rest.comfyui, promptPrefix: "", negativePromptPrefix: "", loras: [] } } : {}),
    ...(rest.novelai
      ? { novelai: { ...rest.novelai, promptPrefix: "", negativePromptPrefix: "", styleReferenceImage: null } }
      : {}),
  };
}

export function mariImagePrompt(args: {
  verbatim: boolean;
  kind: ImagePromptKind;
  prompt: string;
  negativePrompt: string;
  styleProfiles: Parameters<typeof compileImagePrompt>[0]["styleProfiles"];
  styleProfileId?: string;
  imageDefaults: ImageGenerationDefaultsProfile | null;
}): { prompt: string; negativePrompt: string; imageDefaults: ImageGenerationDefaultsProfile | null } {
  if (args.verbatim) {
    return {
      prompt: args.prompt,
      negativePrompt: args.negativePrompt.trim(),
      imageDefaults: verbatimImageDefaults(args.imageDefaults),
    };
  }
  const compiled = compileImagePrompt({
    kind: args.kind,
    prompt: args.prompt,
    negativePrompt: args.negativePrompt,
    styleProfiles: args.styleProfiles,
    styleProfileId: args.styleProfileId,
    imageDefaults: args.imageDefaults,
  });
  return { prompt: compiled.prompt, negativePrompt: compiled.negativePrompt, imageDefaults: args.imageDefaults };
}

function detectImageKind(target: ImageTarget | null, explicit?: string): ImagePromptKind {
  const raw = explicit?.trim() as ImagePromptKind | undefined;
  if (raw && ["portrait", "selfie", "background", "illustration", "sprite", "avatar"].includes(raw)) return raw;
  switch (target?.type) {
    case "character-avatar":
    case "persona-avatar":
      return "avatar";
    case "sprite":
      return "sprite";
    case "background":
      return "background";
    default:
      return "illustration";
  }
}

type StyleChoice =
  { mode: "none" } | { mode: "profile"; profileId: string; chosenBy: "flag" | "connection" | "default" };

// #9329: Mari writes whole prompts, so they go out as written unless she asks for a style profile with --style.
// A bare --style (or --style default) means the engine default: the connection's own profile, else the global one.
function resolveStyleChoice(
  flags: Map<string, string | boolean>,
  styleProfiles: ImageStyleProfileSettings,
  imageDefaults: ImageGenerationDefaultsProfile | null | undefined,
): StyleChoice {
  const raw = ["style", "style-profile", "style-profile-id"]
    .map((name) => flags.get(name))
    .find((v) => v !== undefined);
  if (hasFlag(flags, "no-style")) {
    if (raw !== undefined && raw !== false) throw new Error("Use either --style or --no-style, not both.");
    return { mode: "none" };
  }
  if (raw === undefined || raw === false) return { mode: "none" };
  const wanted = typeof raw === "string" ? raw.trim() : "";
  if (!wanted || wanted.toLowerCase() === "default") {
    const own = imageDefaults?.styleProfileId?.trim();
    if (own && styleProfiles.profiles.some((profile) => profile.id === own))
      return { mode: "profile", profileId: own, chosenBy: "connection" };
    return { mode: "profile", profileId: styleProfiles.defaultProfileId, chosenBy: "default" };
  }
  const profile = findStyleProfileByIdOrName(styleProfiles, wanted);
  if (!profile) throw new Error(`Style profile not found: ${wanted}. Run mari images styles to list them.`);
  return { mode: "profile", profileId: profile.id, chosenBy: "flag" };
}

function findStyleProfileByIdOrName(styleProfiles: ImageStyleProfileSettings, wanted: string) {
  const lower = wanted.trim().toLowerCase();
  return (
    styleProfiles.profiles.find((profile) => profile.id === wanted.trim()) ??
    styleProfiles.profiles.find((profile) => profile.name.trim().toLowerCase() === lower)
  );
}

function defaultsPrefixes(defaults: ImageGenerationDefaultsProfile | null | undefined) {
  const own =
    defaults?.service === "automatic1111"
      ? defaults.automatic1111
      : defaults?.service === "comfyui"
        ? defaults.comfyui
        : defaults?.service === "novelai"
          ? defaults.novelai
          : undefined;
  return { prompt: own?.promptPrefix ?? "", negative: own?.negativePromptPrefix ?? "" };
}

// The connection's prompt and negative prefixes are added again inside the provider call (NovelAI, A1111, ComfyUI), so
// an as-written prompt blanks them here too, along with LoRAs and the NovelAI style reference (see
// verbatimImageDefaults). Sampler, steps, seed and custom parameters stay.
function withoutPromptPrefixes<T extends ImageGenerationDefaultsProfile | null | undefined>(defaults: T): T {
  if (!defaults) return defaults;
  return verbatimImageDefaults(defaults) as T;
}

function clip(value: string | undefined, max = 160) {
  const text = (value ?? "").trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function pruneEmpty(values: Record<string, string | undefined>) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value?.trim())) as Record<string, string>;
}

// What goes to the image model, plus a `style` report so Mari can see what a profile added, removed or moved.
function styleImagePrompt(args: {
  flags: Map<string, string | boolean>;
  kind: ImagePromptKind;
  prompt: string;
  negativePrompt: string;
  styleProfiles: ImageStyleProfileSettings;
  imageDefaults: ImageGenerationDefaultsProfile | null | undefined;
}) {
  const { kind, prompt, negativePrompt, styleProfiles, imageDefaults } = args;
  const choice = resolveStyleChoice(args.flags, styleProfiles, imageDefaults);
  const requested = { requestedPrompt: prompt, requestedNegativePrompt: negativePrompt };
  if (choice.mode === "none") {
    return {
      prompt,
      negativePrompt,
      raw: true,
      imageDefaults: withoutPromptPrefixes(imageDefaults),
      style: {
        mode: "none" as const,
        note: "Sent as written: no style profile, no per-image tags, no connection prompt prefix, no rewriting. Pass --style to use the default style profile.",
        kind,
        ...requested,
      },
    };
  }
  const compiled = compileImagePrompt({
    kind,
    prompt,
    negativePrompt,
    styleProfiles,
    styleProfileId: choice.profileId,
    imageDefaults,
  });
  const profile = compiled.profile;
  const prefixes = defaultsPrefixes(imageDefaults);
  const dropped = droppedPromptTags(prompt, compiled.prompt, compiled.diagnostics.movedNegativeFragments);
  return {
    prompt: compiled.prompt,
    negativePrompt: compiled.negativePrompt,
    raw: false,
    imageDefaults,
    style: {
      mode: "profile" as const,
      profile: { id: profile.id, name: profile.name, promptGrammar: profile.promptMode },
      chosenBy: choice.chosenBy,
      kind,
      ...requested,
      // What the profile and connection can add; the final prompt shows what was kept.
      added: pruneEmpty({
        connectionPromptPrefix: prefixes.prompt,
        positiveTags: profile.positiveTags,
        perImageTags: profile.subjectTags[kind],
        styleText: profile.styleText,
        connectionNegativePrefix: prefixes.negative,
        negativeTags: profile.negativeTags,
      }),
      removedDuplicates: [
        ...compiled.diagnostics.removedPositiveDuplicates,
        ...compiled.diagnostics.removedNegativeDuplicates,
      ],
      movedToNegative: compiled.diagnostics.movedNegativeFragments,
      dropped,
      ...(dropped.length > 0
        ? {
            note:
              kind === "avatar"
                ? "Kind avatar rewrote your prompt down to the visual tags it recognises; the tags in dropped never reached the image model. Use --kind illustration with --width/--height to keep your prompt."
                : "Some of your tags never reached the image model (see dropped).",
          }
        : {}),
    },
  };
}

// The weightless, case-folded form of one prompt tag: `0.2::Uncensored::`, `{red_eyes}` and `(smile:1.2)` compare as
// `uncensored`, `red eyes` and `smile`.
function promptTagKey(tag: string) {
  return tag
    .toLowerCase()
    .replace(/^-?\d*\.?\d+::|::$/g, "")
    .replace(/:-?\d*\.?\d+\)?$/, "")
    .replace(/[()[\]{}]/g, "")
    .replace(/[_\s]+/g, " ")
    .trim()
    .replace(/[.!?;:]+$/, "")
    .trim();
}

// The phrases the image prompt compiler reads as "move this to the negative".
const NEGATION_PREFIX = /^(?:avoid|no|without|exclude|do not include|don't include)\s+/;
// Commas, semicolons, line breaks and sentence ends. Wider than the compiler, which breaks a sentence only before
// a negation ("garden. avoid hat"); a finer split only makes each tag easier to find in the final prompt.
const PROMPT_TAG_SEPARATOR = /[,;\n]+|(?<=[.!?])\s+/;

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The tags Mari wrote that the style left out of the final prompt (#9338). A tag counts as kept when it appears in the
 * final prompt as a whole phrase; a tag the compiler moved to the negative ("no X", or "glasses" from "avoid hat,
 * glasses") is not dropped. Commas, semicolons and line breaks separate tags, as in the compiler.
 */
function droppedPromptTags(requested: string, final: string, movedToNegative: string[]): string[] {
  const finalText = final.split(PROMPT_TAG_SEPARATOR).map(promptTagKey).filter(Boolean).join(", ");
  // Kind avatar distils "no glasses" into "avoid glasses" before it is moved, so both sides drop the negation word.
  const movedText = movedToNegative.map((fragment) => promptTagKey(fragment).replace(NEGATION_PREFIX, "")).join(", ");
  const appearsIn = (text: string, key: string) =>
    new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(key)}(?:$|[^\\p{L}\\p{N}])`, "u").test(text);
  const seen = new Set<string>();
  const dropped: string[] = [];
  for (const raw of requested.split(PROMPT_TAG_SEPARATOR)) {
    const tag = raw.trim();
    const key = promptTagKey(tag);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (appearsIn(finalText, key)) continue;
    if (appearsIn(movedText, key.replace(NEGATION_PREFIX, ""))) continue;
    dropped.push(tag);
  }
  return dropped;
}

function isStabilityV1Base(baseUrl: string) {
  try {
    const url = new URL(baseUrl);
    const parts = url.pathname.split("/").filter(Boolean);
    return parts.includes("v1") && !parts.includes("v2beta");
  } catch {
    return /\/v1(?:\/|$)/i.test(baseUrl) && !/\/v2beta(?:\/|$)/i.test(baseUrl);
  }
}

function comfyWorkflowHasReferenceInput(workflow: string | null | undefined) {
  return !!workflow && /%reference_image(?:_name)?(?:_\d{2})?%/.test(workflow);
}

function resolveImageSource(conn: ImageConnection) {
  const baseUrl = conn.baseUrl || "";
  const model = conn.model || "";
  const inferred = inferImageSource(conn.imageGenerationSource || model, baseUrl);
  const explicit = (conn.imageService || "").trim().toLowerCase();
  if (explicit === "drawthings") return "automatic1111";
  return explicit || inferred;
}

function capabilityForConnection(conn: ImageConnection): ImageCapability {
  const source = resolveImageSource(conn);
  const serviceHint = (conn.imageService || conn.imageGenerationSource || conn.model || source || "").trim();
  const model = (conn.model || "").toLowerCase();
  const notes: string[] = [];
  let canEdit = false;
  let editMode: ImageCapability["editMode"] = "none";
  let maskEditing = false;

  switch (source) {
    case "openai":
      canEdit = isOpenAIGptImageModel(conn.model);
      editMode = canEdit ? "image-to-image" : "none";
      if (canEdit)
        notes.push(
          "OpenAI GPT Image mask/inpaint exists at the provider level, but mari images currently exposes whole-image/reference editing only.",
        );
      if (!canEdit)
        notes.push("Current Marinara OpenAI edit path requires a GPT Image model such as gpt-image-1 or gpt-image-2.");
      break;
    case "gemini_image":
      canEdit = true;
      editMode = "image-to-image";
      notes.push("Uses text+image image output through chat-completions style payloads.");
      break;
    case "codex_chatgpt":
      canEdit = true;
      editMode = "image-to-image";
      break;
    case "openrouter":
      canEdit = /(?:gemini.*image|image.*gemini|nano.?banana|kontext)/i.test(model);
      editMode = canEdit ? "model-dependent" : "none";
      if (!canEdit)
        notes.push(
          "OpenRouter image editing is model-dependent; use a Gemini image/Nano Banana/Flux Kontext style model.",
        );
      break;
    case "nanogpt":
      canEdit = /(?:kontext|gpt-image|gemini|nano.?banana)/i.test(model);
      editMode = canEdit ? "model-dependent" : "none";
      if (!canEdit)
        notes.push(
          "NanoGPT references are model-dependent; choose an edit/reference-capable model such as Flux Kontext or GPT Image.",
        );
      break;
    case "stability":
      canEdit = !isStabilityV1Base(conn.baseUrl || "");
      editMode = canEdit ? "image-to-image" : "none";
      if (!canEdit)
        notes.push(
          "Stability legacy v1 path in Marinara is generation-only; use the v2beta Stable Image API for image-to-image.",
        );
      break;
    case "automatic1111":
      canEdit = true;
      editMode = "image-to-image";
      notes.push("Uses /sdapi/v1/img2img with the connection's denoising strength defaults.");
      break;
    case "comfyui":
    case "runpod_comfyui":
      canEdit = comfyWorkflowHasReferenceInput(conn.comfyuiWorkflow);
      editMode = canEdit ? "workflow" : "none";
      if (!canEdit)
        notes.push(
          "ComfyUI editing requires a workflow containing %reference_image% or %reference_image_name% placeholders.",
        );
      break;
    case "novelai":
      canEdit = /^nai-diffusion-(?:4-5|5)(?:-(?:curated|full))?$/i.test(model.trim());
      editMode = canEdit ? "reference" : "none";
      if (!canEdit) notes.push("NovelAI precise reference images require a V4.5 or V5 model in Marinara.");
      break;
    case "xai":
      notes.push("The current xAI adapter rejects reference images, so edits are not available through this path yet.");
      break;
    case "pollinations":
    case "togetherai":
    case "horde":
    default:
      notes.push("This connection path is treated as generation-only by the current Marinara adapter.");
      break;
  }

  return {
    source,
    serviceHint,
    canGenerate: conn.provider === "image_generation",
    canEdit,
    editMode,
    maskEditing,
    notes,
  };
}

function publicConnection(conn: ImageConnection) {
  const capability = capabilityForConnection(conn);
  return {
    id: conn.id,
    name: conn.name,
    provider: conn.provider,
    model: conn.model || null,
    baseUrl: conn.baseUrl || null,
    defaultForAgents: asBoolean(conn.defaultForAgents),
    imageGenerationSource: conn.imageGenerationSource || null,
    imageService: conn.imageService || null,
    imageEndpointId: conn.imageEndpointId || null,
    capabilities: capability,
    ...(nativeCaptionLimit(conn) > 0
      ? { characterPrompts: { native: true, maxEntries: nativeCaptionLimit(conn) } }
      : {}),
  };
}

// How many native NovelAI character prompts the connection takes: 0 when it has none (they are then added to the
// prompt by generateImage, as for the Illustrator).
function nativeCaptionLimit(conn: ImageConnection) {
  return resolveImageSource(conn) === "novelai" && supportsNovelAiCharacterPrompts(conn)
    ? resolveNovelAiCharacterPromptLimit(conn.model || "")
    : 0;
}

/**
 * Her --character-prompts: a JSON array of { name, prompt, negativePrompt?, position? }, the Illustrator's
 * characterPrompts. Names come from the entries themselves, since she has no scene character list.
 */
function parseCharacterPromptsFlag(flags: Map<string, string | boolean>, conn: ImageConnection) {
  const raw = flagString(flags, "character-prompts");
  if (raw === undefined || !raw.trim()) return { entries: [] as SceneIllustrationCharacterPrompt[], dropped: 0 };
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new Error(
      `--character-prompts takes a JSON array: [{"name":"…","prompt":"…","negativePrompt":"…","position":{"x":0.3,"y":0.5}}]. It did not parse: ${clip(raw, 120)}`,
    );
  }
  const list = value && typeof value === "object" && !Array.isArray(value) ? (value as Json).characterPrompts : value;
  if (!Array.isArray(list)) throw new Error("--character-prompts takes a JSON array of character prompts.");
  return sanitizeMariCharacterPrompts(list, conn);
}

// The Illustrator's sanitizer, with names taken from the entries (Mari has no scene character list) and the
// connection's caption limit: no blank names or prompts, no repeated names, at most the limit.
function sanitizeMariCharacterPrompts(list: unknown[], conn: ImageConnection) {
  const names = [
    ...new Set(
      list
        .map((entry) => (entry && typeof entry === "object" ? (entry as Json).name : undefined))
        .filter((name): name is string => typeof name === "string" && !!name.trim())
        .map((name) => name.trim()),
    ),
  ];
  const limit = nativeCaptionLimit(conn) || NOVELAI_V5_MAX_CHARACTER_PROMPTS;
  const entries = sanitizeCharacterPrompts(list, names, limit);
  return { entries, dropped: list.length - entries.length };
}

// The size NovelAI will really use. Without --width/--height its "Choose resolution from character count" setting
// picks one from the prompt's subject count (1girl, 2girls, ...); with them, her size is kept.
function sentImageSize(
  conn: ImageConnection,
  styled: { prompt: string; imageDefaults: ImageGenerationDefaultsProfile | null | undefined },
  size: { width: number; height: number; chosen: boolean },
): { width: number; height: number; note?: string } {
  if (size.chosen || resolveImageSource(conn) !== "novelai" || !isNativeNovelAiUrl(conn.baseUrl || "")) return size;
  const request = {
    prompt: styled.prompt,
    width: size.width,
    height: size.height,
    model: conn.model || undefined,
    imageDefaults: styled.imageDefaults,
  };
  const actual = resolveNovelAiRequestSize(request);
  const kept = resolveNovelAiRequestSize({ ...request, keepRequestedSize: true });
  if (actual.width === kept.width && actual.height === kept.height) return kept;
  return {
    ...actual,
    note: `The connection's "Choose resolution from character count" picked ${actual.width}x${actual.height} from the prompt's subject count. Pass --width and --height to choose the size yourself; they are always kept.`,
  };
}

// What happened to her character prompts, and the rules when the connection takes them and she sent none for a
// picture with two or more people in it.
function characterPromptReport(args: {
  conn: ImageConnection;
  prompt: string;
  entries: SceneIllustrationCharacterPrompt[];
  dropped: number;
  rules: "always" | "when-missing";
}) {
  const limit = nativeCaptionLimit(args.conn);
  const subjects = detectNovelAiSubjectCount(args.prompt) ?? 0;
  const showRules = limit > 0 && (args.rules === "always" || (args.entries.length === 0 && subjects >= 2));
  if (args.entries.length === 0 && !showRules && args.dropped === 0) return undefined;
  return {
    ...(args.entries.length > 0
      ? {
          sentAs:
            limit > 0
              ? "native NovelAI character prompts"
              : "added to the end of the prompt, since this image model has no character prompts",
          count: args.entries.length,
          entries: args.entries,
        }
      : {}),
    ...(args.dropped > 0
      ? {
          dropped: args.dropped,
          droppedNote: `${args.dropped} entr${args.dropped === 1 ? "y was" : "ies were"} dropped: a missing name or prompt, a repeated name, or past the limit of ${limit || NOVELAI_V5_MAX_CHARACTER_PROMPTS}.`,
        }
      : {}),
    ...(showRules ? { maxEntries: limit, rules: buildMariCharacterPromptRules(limit) } : {}),
  };
}

function parseManifest(value: string): MariImageAsset[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is MariImageAsset => !!item && typeof item === "object" && typeof (item as Json).id === "string",
    );
  } catch {
    return [];
  }
}

// A write or delete acts on the file's own name in its checked real folder, so a link at that name is never followed.
function appFileEntry(folder: string, path: string): string {
  return join(realPathInAppFolder(folder, dirname(path)), basename(path));
}

// The file's own name in its checked real folder, refused when that name is a link, dangling or not, wherever it
// points. The manifest and meta.json reads and every write share this, so a file a read accepts is one its write
// accepts, and a refusal comes before any image is saved or deleted.
function unlinkedAppFile(folder: string, path: string): string {
  const entry = appFileEntry(folder, path);
  if (lstatSync(entry, { throwIfNoEntry: false })?.isSymbolicLink())
    throw new Error(`Linked app file refused: ${basename(entry)}`);
  return entry;
}

// Writes go to a new temporary file in the checked folder, renamed into place: a link already at the name is refused,
// and one that appears after the check is replaced by the rename, never followed.
async function writeAppFile(folder: string, path: string, data: string | Buffer): Promise<void> {
  const entry = unlinkedAppFile(folder, path);
  await mkdir(dirname(entry), { recursive: true });
  await writeFileAtomic(entry, data);
}

// The sprite catalog helpers refuse a linked owner folder; this also refuses a sprites folder linked out of the data
// dir before they read or write the catalog in it.
function spriteFolder(ownerId: string): string {
  const dir = join(SPRITES_DIR, ownerId);
  realPathInAppFolder(SPRITES_DIR, dir);
  return dir;
}

// A chat or character ID names one gallery subfolder, never a path, so an ID such as `..` cannot move a write.
function galleryFolder(...names: string[]): string {
  if (names.some((name) => !name || name === "." || name === ".." || /[/\\\0]/u.test(name)))
    throw new Error(`Invalid gallery folder ID: ${names.at(-1)}`);
  return join(GALLERY_DIR, ...names);
}

// Refused here, by the same rule as its write, before any image is saved or deleted beside it.
async function readManifest() {
  const path = unlinkedAppFile(PREVIEW_DIR, PREVIEW_MANIFEST_PATH);
  if (!existsSync(path)) return [] as MariImageAsset[];
  return parseManifest(await readFile(path, "utf8"));
}

export const MARI_PREVIEW_CHAT_ID = PREVIEW_CHAT_ID;

/**
 * The file a preview asset URL (`/api/gallery/file/mari-images/<file>`) names, while the manifest still lists it.
 * Preview assets have no gallery row, so the gallery file route asks here instead (#9329). A file in the folder that
 * the manifest doesn't list, a link, or a refused manifest is not found.
 */
export async function findMariPreviewFile(
  filename: string,
): Promise<{ absolutePath: string; filename: string } | null> {
  let listed: boolean;
  try {
    listed = (await readManifest()).some((asset) => asset.filename === filename);
  } catch (error) {
    logger.debug({ err: error, filename }, "[mari-images] Preview manifest unreadable; not serving %s", filename);
    return null;
  }
  if (!listed) return null;
  try {
    return { absolutePath: realPathInAppFolder(PREVIEW_DIR, join(PREVIEW_DIR, filename)), filename };
  } catch (error) {
    logger.debug({ err: error, filename }, "[mari-images] Preview file refused; not serving %s", filename);
    return null;
  }
}

/** Recover a preview asset's seed from its manifest record or embedded PNG metadata. */
export async function readMariPreviewAssetSeed(asset: MariImageAsset): Promise<number | undefined> {
  if (asset.seed !== undefined) return asset.seed;
  try {
    const file = await findMariPreviewFile(asset.filename);
    if (!file) return undefined;
    const buffer = await readFile(file.absolutePath);
    return readNovelAiPngSeed(buffer) ?? undefined;
  } catch {
    return undefined;
  }
}

/** One preview asset's manifest record, or null once the manifest no longer lists it (it keeps the newest 200). */
export async function getMariPreviewAsset(assetId: string): Promise<MariImageAsset | null> {
  return (await readManifest()).find((asset) => asset.id === assetId) ?? null;
}

/**
 * The reference `resolveImageReference` reads for an edited asset's saved source label (`asset:<id>`,
 * `gallery:<chat>/<file>`, `avatar:<file>`...), or null when the label names nothing it can read again: a pasted
 * data URL, raw base64 or a file path. Only app URLs and asset ids come out, never a path on disk.
 */
export function mariSourceReference(label: string | null | undefined): string | null {
  const at = label?.indexOf(":") ?? -1;
  if (!label || at <= 0) return null;
  const kind = label.slice(0, at);
  const rest = label.slice(at + 1);
  if (!rest) return null;
  const slash = rest.indexOf("/");
  const pair = slash > 0 && slash < rest.length - 1 ? [rest.slice(0, slash), rest.slice(slash + 1)] : null;
  const enc = encodeURIComponent;
  switch (kind) {
    case "asset":
      return rest;
    case "avatar":
      return `/api/avatars/file/${enc(rest)}`;
    case "lorebook-image":
      return `/api/lorebooks/images/file/${enc(rest)}`;
    case "background":
      return `/api/backgrounds/file/${enc(rest)}`;
    case "gallery":
      return pair ? `/api/gallery/file/${enc(pair[0]!)}/${enc(pair[1]!)}` : null;
    case "persona-gallery":
      return pair ? `/api/characters/personas/${enc(pair[0]!)}/gallery/file/${enc(pair[1]!)}` : null;
    case "character-gallery":
      return pair ? `/api/characters/${enc(pair[0]!)}/gallery/file/${enc(pair[1]!)}` : null;
    case "sprite":
      return pair ? `/api/sprites/${enc(pair[0]!)}/file/${enc(pair[1]!)}` : null;
    default:
      return null;
  }
}

/** Whether the lightbox can rerun an asset: a generate always, an edit while its source image can be read again. */
export function isMariPreviewAssetRegenerable(asset: MariImageAsset): boolean {
  // An adjusted copy (crop, trim, tint...) has no prompt of its own to send again.
  if (asset.operation === "adjust") return false;
  return asset.operation !== "edit" || mariSourceReference(asset.sourceImage) !== null;
}

// The parts of Mari's reply extra that name the assets her tools made: the continuity she reads on later turns, the
// work timeline and the action results.
const MARI_ASSET_EXTRA_KEYS = ["mariWorkspaceContinuity", "mariWorkspaceTimeline", "mariWorkspaceActionResults"];

/**
 * After a lightbox regenerate, points one of Mari's replies at the new asset: her text shows the new picture, and the
 * tool results she reads on later turns name the new asset, so "assign that one" afterwards means the picture the user
 * sees. Returns the new content and the rewritten extra keys, for her window to apply as they are (#9388: rebuilding
 * the swap on the client missed the filename and bare id); null when the message never showed the old asset.
 */
export async function swapMariPreviewAssetInMessage(
  db: DB,
  chatId: string,
  messageId: string,
  previous: Pick<MariImageAsset, "id" | "url" | "filename">,
  next: Pick<MariImageAsset, "id" | "url" | "filename">,
): Promise<{ content: string; extra: Json } | null> {
  const chats = createChatsStorage(db);
  const message = await chats.getMessage(messageId);
  if (!message || message.chatId !== chatId || message.role !== "assistant") return null;
  if (!message.content.includes(previous.url)) return null;
  // The id is a fresh unique id and part of the url and filename, so plain replacement can't hit unrelated text.
  const swap = (text: string) =>
    text
      .split(previous.url)
      .join(next.url)
      .split(previous.filename)
      .join(next.filename)
      .split(previous.id)
      .join(next.id);
  const content = swap(message.content);
  await chats.updateMessageContent(messageId, content);

  let extra: Json = {};
  try {
    const parsed = typeof message.extra === "string" ? (JSON.parse(message.extra) as unknown) : message.extra;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) extra = parsed as Json;
  } catch {
    // An unreadable extra has nothing to point at the new asset.
  }
  const partial: Json = {};
  for (const key of MARI_ASSET_EXTRA_KEYS) {
    if (extra[key] === undefined) continue;
    const before = JSON.stringify(extra[key]);
    const after = swap(before);
    if (after !== before) partial[key] = JSON.parse(after) as unknown;
  }
  if (Object.keys(partial).length > 0) await chats.updateMessageExtra(messageId, partial);
  return { content, extra: partial };
}

async function writeManifest(assets: MariImageAsset[]) {
  await writeAppFile(PREVIEW_DIR, PREVIEW_MANIFEST_PATH, JSON.stringify(assets, null, 2));
}

async function savePreviewAsset(args: {
  result: ImageGenResult;
  operation: "generate" | "edit" | "adjust";
  kind: ImagePromptKind;
  prompt: string;
  negativePrompt: string;
  /** Absent for `adjust`, which keeps the source picture's prompt and sends nothing to an image model. */
  style?: {
    mode: "none" | "profile";
    requestedPrompt: string;
    requestedNegativePrompt: string;
    profile?: { id: string; name: string };
  };
  requestSize: ImageGenerationSize;
  /** Absent for `adjust`, which runs in the app without an image connection. */
  connection?: ImageConnection;
  capability?: ImageCapability;
  sourceImage?: string | null;
  nativeEditMode?: "img2img" | "infill";
  characterPrompts?: SceneIllustrationCharacterPrompt[];
}) {
  // Read first, so a refused manifest leaves no unlisted image behind.
  const assets = await readManifest();
  const id = newId();
  const imageBuffer = Buffer.from(args.result.base64, "base64");
  const imageInfo = isAllowedImageBuffer(imageBuffer, `.${args.result.ext}`);
  if (!imageInfo) throw new Error("Generated image was not a supported image file");
  const ext = extensionFromImageMime(imageInfo.mimeType);
  const filename = `mari-${id}.${ext}`;
  await writeAppFile(PREVIEW_DIR, join(PREVIEW_DIR, filename), imageBuffer);

  const asset: MariImageAsset = {
    id,
    filename,
    filePath: `${PREVIEW_CHAT_ID}/${filename}`,
    url: `/api/gallery/file/${encodeURIComponent(PREVIEW_CHAT_ID)}/${encodeURIComponent(filename)}`,
    mimeType: imageInfo.mimeType,
    ext,
    operation: args.operation,
    kind: args.kind,
    prompt: args.prompt,
    negativePrompt: args.negativePrompt,
    ...(args.style
      ? {
          requestedPrompt: args.style.requestedPrompt,
          requestedNegativePrompt: args.style.requestedNegativePrompt,
          styleMode: args.style.mode,
          styleProfileId: args.style.profile?.id ?? null,
          styleProfileName: args.style.profile?.name ?? null,
        }
      : {}),
    width: args.result.width ?? null,
    height: args.result.height ?? null,
    requestSize: args.result.requestSize ?? args.requestSize,
    connectionId: args.result.effectiveConnection?.connectionId ?? args.connection?.id ?? "",
    connectionName: args.result.effectiveConnection?.connectionName ?? args.connection?.name ?? "",
    provider: args.result.effectiveConnection?.provider ?? args.connection?.provider ?? "",
    source: args.capability?.source ?? "",
    serviceHint: args.capability?.serviceHint ?? "",
    model: args.result.effectiveConnection?.model || args.connection?.model || "",
    sourceImage: args.sourceImage ?? null,
    ...(args.nativeEditMode ? { nativeEditMode: args.nativeEditMode } : {}),
    ...(args.result.seed !== undefined ? { seed: args.result.seed } : {}),
    ...(args.characterPrompts?.length ? { characterPrompts: args.characterPrompts } : {}),
    createdAt: now(),
  };
  await writeManifest([asset, ...assets].slice(0, 200));
  return asset;
}

async function readBackgroundMeta(): Promise<Record<string, { tags: string[] }>> {
  // Checked outside the try: a linked meta.json is refused, by the same rule as its write, not read as empty.
  const path = unlinkedAppFile(BACKGROUND_DIR, BACKGROUND_META_PATH);
  if (!existsSync(path)) return {};
  try {
    return JSON.parse(await readFile(path, "utf8")) as Record<string, { tags: string[] }>;
  } catch {
    return {};
  }
}

async function writeBackgroundMeta(meta: Record<string, { tags: string[] }>) {
  await writeAppFile(BACKGROUND_DIR, BACKGROUND_META_PATH, JSON.stringify(meta, null, 2));
}

const SVG_DATA_URL = /^data:image\/svg\+xml(?:;charset=[\w-]+)?;base64,/iu;
const MAX_THEME_SVG_BYTES = 256 * 1024;

// Theme packages carry SVG pictures (starter trims, rails, send buttons). Mari can look at one and adjust it: it is
// drawn to a PNG first, only when it passes the same-origin SVG rules and links to nothing outside itself, so the
// drawing never fetches a file or URL. svg keeps the source so she can edit its colours as text and save it back.
async function svgImage(buffer: Buffer, label: string): Promise<ResolvedImage> {
  if (buffer.length > MAX_THEME_SVG_BYTES) throw new Error(`SVG pictures can be at most 256 KB: ${label}`);
  const source = buffer.toString("utf8");
  if (!isSafeSvgImageBuffer(buffer) || /url\(\s*['"]?\s*(?!#|data:)/iu.test(source)) {
    throw new Error(`That SVG has scripts, events or outside links, so it can't be used: ${label}`);
  }
  const sharp = await getSharp();
  const png = await sharp(buffer, { density: 144, limitInputPixels: 40_000_000 })
    .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
    .png()
    .toBuffer();
  return { label, buffer: png, base64: png.toString("base64"), mimeType: "image/png", ext: "png", svg: buffer };
}

function looksLikeSvg(buffer: Buffer, path?: string) {
  if (path && extname(path).toLowerCase() === ".svg") return true;
  const head = buffer.subarray(0, 512).toString("utf8").trimStart();
  return /^(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/iu.test(head);
}

async function svgPackageImage(source: ResolvedImage) {
  const svg = source.svg!;
  const sharp = await getSharp();
  const meta = await sharp(source.buffer).metadata();
  return {
    src: `data:image/svg+xml;base64,${svg.toString("base64")}`,
    bytes: svg.length,
    width: Number(meta.width ?? 0),
    height: Number(meta.height ?? 0),
    animated: false,
  };
}

/** A theme picture name: .svg stays SVG (a starter's vector trim kept as a vector); anything else is saved as WebP. */
function themeTargetName(raw: string) {
  const webp = themeImageName(raw);
  return /\.svg\s*$/iu.test(raw) ? webp.replace(/\.webp$/u, ".svg") : webp;
}

async function decodeDataImage(value: string): Promise<ResolvedImage | null> {
  const trimmed = value.trim();
  if (SVG_DATA_URL.test(trimmed)) {
    return svgImage(
      Buffer.from(trimmed.slice(trimmed.indexOf(",") + 1).replace(/\s+/g, ""), "base64"),
      "data-url (svg)",
    );
  }
  const data = parseImageDataUrl(value);
  if (!data) return null;
  const mimeType = data.mimeType;
  const base64 = data.encoded.replace(/\s+/g, "");
  const buffer = Buffer.from(base64, "base64");
  const imageInfo = isAllowedImageBuffer(buffer, `.${extensionFromImageMime(mimeType)}`);
  if (!imageInfo) throw new Error("Unsupported or invalid data URL image");
  return { label: "data-url", buffer, base64, mimeType: imageInfo.mimeType, ext: imageInfo.ext };
}

// An asset or app URL names its file inside an app folder, checked as written; a read follows links, so it reads the
// real path held to that folder.
async function imageFromFile(path: string, label: string, appFolder?: string): Promise<ResolvedImage> {
  const buffer = await readFile(appFolder ? realPathInAppFolder(appFolder, path) : path);
  const imageInfo = isAllowedImageBuffer(buffer, extname(path));
  if (!imageInfo && looksLikeSvg(buffer, path)) return svgImage(buffer, label);
  if (!imageInfo) throw new Error(`Unsupported or invalid image file: ${label}`);
  return {
    label,
    buffer,
    base64: buffer.toString("base64"),
    mimeType: imageInfo.mimeType,
    ext: imageInfo.ext,
  };
}

function safeUrlPath(value: string) {
  try {
    return new URL(value, "http://mari.local").pathname;
  } catch {
    return value;
  }
}

function appImagePathFromUrl(value: string): { path: string; folder: string; label: string; url: string } | null {
  const pathname = safeUrlPath(value);
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "api") return null;

  if (parts[1] === "gallery" && parts[2] === "file" && parts[3] && parts[4]) {
    const chatId = decodeSafePathSegment(parts[3]);
    const filename = decodeSafePathSegment(parts[4]);
    if (!chatId || !filename) return null;
    return {
      path: resolveOwnedGalleryPath(GALLERY_DIR, join(GALLERY_DIR, chatId), filename),
      folder: GALLERY_DIR,
      label: `gallery:${chatId}/${filename}`,
      url: pathname,
    };
  }
  if (
    parts[1] === "characters" &&
    parts[2] === "personas" &&
    parts[3] &&
    parts[4] === "gallery" &&
    parts[5] === "file" &&
    parts[6]
  ) {
    const personaId = decodeSafePathSegment(parts[3]);
    const filename = decodeSafePathSegment(parts[6]);
    if (!personaId || !filename) return null;
    return {
      path: cardGalleryFilePath("personas", personaId, filename),
      folder: GALLERY_DIR,
      label: `persona-gallery:${personaId}/${filename}`,
      url: pathname,
    };
  }
  if (parts[1] === "characters" && parts[3] === "gallery" && parts[4] === "file" && parts[2] && parts[5]) {
    const characterId = decodeSafePathSegment(parts[2]);
    const filename = decodeSafePathSegment(parts[5]);
    if (!characterId || !filename) return null;
    return {
      path: cardGalleryFilePath("characters", characterId, filename),
      folder: GALLERY_DIR,
      label: `character-gallery:${characterId}/${filename}`,
      url: pathname,
    };
  }
  if (parts[1] === "avatars" && parts[2] === "file" && parts[3]) {
    const filename = decodeSafePathSegment(parts[3]);
    if (!filename) return null;
    return {
      path: resolveInside(AVATAR_DIR, filename),
      folder: AVATAR_DIR,
      label: `avatar:${filename}`,
      url: pathname,
    };
  }
  if (parts[1] === "lorebooks" && parts[2] === "images" && parts[3] === "file" && parts[4]) {
    const filename = decodeSafePathSegment(parts[4]);
    if (!filename) return null;
    return {
      path: resolveInside(LOREBOOK_IMAGE_DIR, filename),
      folder: LOREBOOK_IMAGE_DIR,
      label: `lorebook-image:${filename}`,
      url: pathname,
    };
  }
  if (parts[1] === "backgrounds" && parts[2] === "file" && parts[3]) {
    const filename = decodeSafePathSegment(parts[3]);
    if (!filename) return null;
    return {
      path: resolveInside(BACKGROUND_DIR, filename),
      folder: BACKGROUND_DIR,
      label: `background:${filename}`,
      url: pathname,
    };
  }
  if (parts[1] === "sprites" && parts[2] && parts[3] === "file" && parts[4]) {
    const ownerId = decodeSafePathSegment(parts[2]);
    const filename = decodeSafePathSegment(parts[4]);
    if (!ownerId || !filename) return null;
    const root = join(SPRITES_DIR, ownerId);
    return {
      path: resolveInside(root, filename),
      folder: root,
      label: `sprite:${ownerId}/${filename}`,
      url: pathname,
    };
  }

  return null;
}

export class MariImagesService {
  constructor(private readonly db: DB) {}

  async execute(args: string[], context: ImageCommandContext): Promise<MariDbCommandResult> {
    const sub = args[0];
    const parsed = parseArgs(args.slice(1));
    if (!sub || sub === "help" || sub === "--help" || sub === "-h" || hasFlag(parsed.flags, "help")) {
      return { ok: true, mode: "read", command: context.command, output: this.helpText() };
    }

    switch (sub) {
      case "connections":
      case "capabilities":
        return this.connections(context, parsed.flags);
      case "styles":
      case "style":
        return this.styles(context, parsed.positionals);
      case "preview":
        return this.preview(context, parsed.flags);
      case "generate":
        return this.generateOrEdit("generate", context, parsed.flags);
      case "edit":
        return this.generateOrEdit("edit", context, parsed.flags);
      case "adjust":
      case "crop":
      case "transform":
        return this.adjust(context, parsed.flags);
      case "assign":
      case "add":
      case "replace":
        return this.assign(context, parsed.flags);
      case "delete":
      case "remove":
      case "clear":
        return this.delete(context, parsed.flags, parsed.positionals);
      case "list":
        return this.list(context, parsed.flags, parsed.positionals);
      case "get":
        return this.get(context, parsed.flags, parsed.positionals);
      case "look":
      case "view":
      case "show":
        return this.look(context, parsed.flags, parsed.positionals);
      default:
        return {
          ok: false,
          mode: "read",
          command: context.command,
          error: `Unknown mari images command: ${sub}\n${this.helpText()}`,
        };
    }
  }

  private async imageConnections(): Promise<ImageConnection[]> {
    const rows = (await createConnectionsStorage(this.db).list()) as ImageConnection[];
    return rows.filter((row) => row.provider === "image_generation");
  }

  private async connectionThatMade(result: ImageGenResult, connection: ImageConnection): Promise<ImageConnection> {
    const id = result.effectiveConnection?.connectionId;
    if (!id || id === connection.id) return connection;
    return (await this.imageConnections()).find((conn) => conn.id === id) ?? connection;
  }

  private async getConnection(selector: string | undefined, requireEdit: boolean): Promise<ImageConnection> {
    const connections = await this.imageConnections();
    if (connections.length === 0)
      throw new Error("No image model is set up yet. Add one from the Connections sidebar first.");

    const normalized = selector?.trim();
    const candidates = requireEdit ? connections.filter((conn) => capabilityForConnection(conn).canEdit) : connections;
    if (normalized && normalized !== "default") {
      const selected = connections.find(
        (conn) => conn.id === normalized || conn.name.toLowerCase() === normalized.toLowerCase(),
      );
      if (!selected) throw new Error(`Image generation connection not found: ${normalized}`);
      const capability = capabilityForConnection(selected);
      if (requireEdit && !capability.canEdit) {
        throw new Error(
          `Connection "${selected.name}" is not edit-capable through Marinara right now. ${capability.notes.join(" ") || "Choose a different image model."}`,
        );
      }
      const withKey = (await createConnectionsStorage(this.db).getWithKey(selected.id)) as ImageConnection | null;
      if (!withKey) throw new Error(`Could not decrypt image generation connection: ${selected.name}`);
      return withKey;
    }

    const defaultCandidate = candidates.find((conn) => asBoolean(conn.defaultForAgents)) ?? candidates[0];
    if (!defaultCandidate) {
      const available = connections.map((conn) => publicConnection(conn));
      throw new Error(
        `No edit-capable image_generation connection is configured. Available connections: ${JSON.stringify(available)}`,
      );
    }
    const withKey = (await createConnectionsStorage(this.db).getWithKey(defaultCandidate.id)) as ImageConnection | null;
    if (!withKey) throw new Error(`Could not decrypt image generation connection: ${defaultCandidate.name}`);
    return withKey;
  }

  private async connections(
    context: ImageCommandContext,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    const onlyEdit = hasFlag(flags, "edit");
    const selector = flagString(flags, "connection", "connection-id");
    const rows = await this.imageConnections();
    if (selector?.trim()) {
      const selected = rows.find((conn) => conn.id === selector || conn.name.toLowerCase() === selector.toLowerCase());
      if (!selected) throw new Error(`Image generation connection not found: ${selector}`);
      const limit = nativeCaptionLimit(selected);
      return {
        ok: true,
        mode: "read",
        command: context.command,
        output: {
          ...publicConnection(selected),
          ...(limit > 0 ? { characterPromptRules: buildMariCharacterPromptRules(limit) } : {}),
        },
      };
    }
    const connections = rows.map(publicConnection);
    // One copy of the rules, with the largest cap; each connection shows its own maxEntries.
    const captionLimit = Math.max(0, ...rows.map(nativeCaptionLimit));
    return {
      ok: true,
      mode: "read",
      command: context.command,
      output: {
        ...(captionLimit > 0
          ? {
              characterPromptRules: buildMariCharacterPromptRules(captionLimit),
              characterPromptNote:
                "These rules apply to connections with characterPrompts.native; stay within that connection's maxEntries.",
            }
          : {}),
        count: connections.length,
        editCapableCount: connections.filter((conn) => (conn.capabilities as ImageCapability).canEdit).length,
        connections: onlyEdit
          ? connections.filter((conn) => (conn.capabilities as ImageCapability).canEdit)
          : connections,
      },
    };
  }

  // A short list by default, since profiles get long and Mari may run on a small-context model; one profile in full
  // (negative and per-image tags too) when she names it.
  private async styles(context: ImageCommandContext, positionals: string[]): Promise<MariDbCommandResult> {
    const { styleProfiles } = await loadImageGenerationUserSettings(this.db);
    const wanted = positionals.join(" ").trim();
    if (wanted) {
      const profile = findStyleProfileByIdOrName(styleProfiles, wanted);
      if (!profile) throw new Error(`Style profile not found: ${wanted}. Run mari images styles to list them.`);
      return {
        ok: true,
        mode: "read",
        command: context.command,
        output: {
          ...profile,
          promptGrammar: profile.promptMode,
          perImageTags: profile.subjectTags,
          isDefault: profile.id === styleProfiles.defaultProfileId,
          use: `mari images generate --style ${profile.id} --prompt <text>`,
        },
      };
    }
    const connectionProfiles = (await this.imageConnections())
      .map((conn) => ({
        connection: conn.name,
        styleProfileId: resolveConnectionImageDefaults(conn)?.styleProfileId ?? null,
      }))
      .filter((entry) => entry.styleProfileId);
    return {
      ok: true,
      mode: "read",
      command: context.command,
      output: {
        note: "Without --style your prompt is sent as written. --style (or --style default) uses the default profile below, or a connection's own; --style <id> picks one. mari images styles <id> shows a profile in full, with its per-image tags.",
        defaultProfileId: styleProfiles.defaultProfileId,
        connectionProfiles,
        profiles: styleProfiles.profiles.map((profile) => ({
          id: profile.id,
          name: profile.name,
          ...(profile.id === styleProfiles.defaultProfileId ? { isDefault: true } : {}),
          promptGrammar: profile.promptMode,
          styleText: clip(profile.styleText),
          positiveTags: clip(profile.positiveTags),
        })),
      },
    };
  }

  private async preview(
    context: ImageCommandContext,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    const operation = this.resolveOperation(flags);
    const target = this.parseTarget(flags, false);
    const connection = await this.getConnection(flagString(flags, "connection", "connection-id"), operation === "edit");
    const capability = capabilityForConnection(connection);
    const prompt = flagString(flags, "prompt")?.trim() ?? "";
    if (!prompt) throw new Error("Missing --prompt <text>");
    const negativePrompt = flagString(flags, "negative", "negative-prompt") ?? "";
    const kind = detectImageKind(target, flagString(flags, "kind"));
    const imageSettings = await loadImageGenerationUserSettings(this.db);
    const styled = styleImagePrompt({
      flags,
      kind,
      prompt,
      negativePrompt,
      styleProfiles: imageSettings.styleProfiles,
      imageDefaults: resolveConnectionImageDefaults(connection),
    });
    const size = this.resolveSize(flags, kind, imageSettings);
    const source = operation === "edit" ? await this.resolveSourceImage(flags, target, context, true) : null;
    const captions = parseCharacterPromptsFlag(flags, connection);
    const sent = sentImageSize(connection, styled, size);

    return {
      ok: true,
      mode: "read",
      command: context.command,
      output: {
        previewOnly: true,
        saved: false,
        message:
          "Preview only: no image was generated, edited, assigned, or deleted. If this looks right, run mari images generate/edit next.",
        operation,
        target,
        sourceImage: source
          ? { label: source.label, mimeType: source.mimeType, bytes: source.buffer.length, url: source.url ?? null }
          : null,
        connection: publicConnection(connection),
        capability,
        kind,
        width: sent.width,
        height: sent.height,
        ...(sent.note ? { sizeNote: sent.note } : {}),
        prompt: styled.prompt,
        negativePrompt: styled.negativePrompt,
        characterPrompts: characterPromptReport({
          conn: connection,
          prompt: styled.prompt,
          ...captions,
          rules: "always",
        }),
        style: styled.style,
      },
    };
  }

  private async generateOrEdit(
    operation: "generate" | "edit",
    context: ImageCommandContext,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    const target = this.parseTarget(flags, false);
    const prompt = flagString(flags, "prompt")?.trim() ?? "";
    if (!prompt) throw new Error("Missing --prompt <text>");
    const count = imageCount(flags);
    const negativePrompt = flagString(flags, "negative", "negative-prompt") ?? "";
    const connection = await this.getConnection(flagString(flags, "connection", "connection-id"), operation === "edit");
    const capability = capabilityForConnection(connection);
    if (operation === "edit" && !capability.canEdit) {
      throw new Error(`No edit-capable image connection selected. ${capability.notes.join(" ")}`);
    }

    const sourceImage = operation === "edit" ? await this.resolveSourceImage(flags, target, context, true) : null;
    const imageSettings = await loadImageGenerationUserSettings(this.db);
    const kind = detectImageKind(target, flagString(flags, "kind"));
    const size = this.resolveSize(flags, kind, imageSettings);
    const styled = styleImagePrompt({
      flags,
      kind,
      prompt,
      negativePrompt,
      styleProfiles: imageSettings.styleProfiles,
      imageDefaults: resolveConnectionImageDefaults(connection),
    });
    const imageDefaults = styled.imageDefaults;
    const captions = parseCharacterPromptsFlag(flags, connection);

    const imgModel = connection.model || "";
    const imgBaseUrl = connection.baseUrl || "https://image.pollinations.ai";
    const imgSource = connection.imageGenerationSource || imgModel;
    const imgServiceHint = connection.imageService || imgSource;
    const resolvedFallback = await resolveImageConnectionFallback(createConnectionsStorage(this.db), connection.id);
    const fallback =
      styled.raw && resolvedFallback
        ? { ...resolvedFallback, imageDefaults: withoutPromptPrefixes(resolvedFallback.imageDefaults) }
        : resolvedFallback;
    const assets: MariImageAsset[] = [];
    const looks: Array<Promise<Awaited<ReturnType<typeof lookCopy>>>> = [];
    let failure: string | null = null;
    let firstResult: ImageGenResult | null = null;
    // One request per version, one after another: providers rate-limit parallel calls, and a
    // fixed seed is stepped so the versions differ.
    for (let index = 0; index < count; index += 1) {
      try {
        const versionDefaults =
          index > 0 && imageDefaults && imageDefaults.seed >= 0
            ? { ...imageDefaults, seed: imageDefaults.seed + index }
            : imageDefaults;
        const result = await generateImage(imgSource, imgBaseUrl, connection.apiKey || "", imgServiceHint, {
          prompt: styled.prompt,
          negativePrompt: styled.negativePrompt || undefined,
          model: imgModel || undefined,
          width: size.width,
          height: size.height,
          keepRequestedSize: size.chosen,
          referenceImage: sourceImage?.base64,
          ...(captions.entries.length > 0 ? { characterPrompts: captions.entries } : {}),
          imageEndpointId: connection.imageEndpointId || undefined,
          comfyWorkflow: connection.comfyuiWorkflow || undefined,
          imageDefaults: versionDefaults,
          quality: resolveConnectionImageQuality(connection),
          fallback,
        });
        firstResult ??= result;
        looks.push(lookCopy(Buffer.from(result.base64, "base64")));
        assets.push(
          await savePreviewAsset({
            result,
            operation,
            kind,
            prompt: styled.prompt,
            negativePrompt: styled.negativePrompt,
            style: styled.style,
            requestSize: { width: size.width, height: size.height },
            connection,
            capability,
            sourceImage: sourceImage?.label ?? null,
            characterPrompts: captions.entries,
          }),
        );
      } catch (error) {
        if (assets.length === 0) throw error;
        failure = error instanceof Error ? error.message : String(error);
        break;
      }
    }
    // A fallback connection may have made the pictures: report the size and captions for that one.
    const made = firstResult ? await this.connectionThatMade(firstResult, connection) : connection;
    const sent = sentImageSize(
      made,
      made === connection ? styled : { ...styled, imageDefaults: fallback?.imageDefaults ?? styled.imageDefaults },
      size,
    );
    const characterPrompts = characterPromptReport({
      conn: made,
      prompt: styled.prompt,
      ...captions,
      rules: "when-missing",
    });

    const seen = lookDataUrls(await Promise.all(looks));
    return {
      ok: true,
      mode: "read",
      command: context.command,
      output: {
        saved: true,
        assigned: false,
        message:
          assets.length > 1
            ? `${assets.length} versions created as preview assets. None is assigned anywhere yet. Show them to the user and use mari images assign on the one they pick.`
            : "Image created as a preview asset. It is not assigned anywhere yet. Use mari images assign after the user approves it.",
        asset: assets[0],
        ...(count > 1 ? { assets } : {}),
        ...(failure ? { stoppedEarly: `Made ${assets.length} of ${count}; the next one failed: ${failure}` } : {}),
        targetSuggestion: target,
        style: styled.style,
        ...(sent.note ? { sizeNote: sent.note } : {}),
        ...(characterPrompts ? { characterPrompts } : {}),
        show: assets.map((asset) => `![${kind}](${asset.url})`).join("\n"),
        ...lookNote(seen.length, assets.length),
      },
      ...(seen.length ? { images: seen } : {}),
    };
  }

  private async adjust(
    context: ImageCommandContext,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    const adjustments = pictureAdjustments(flags);
    const target = this.parseTarget(flags, false);
    const source = await this.resolveSourceImage(flags, target, context, true);
    const adjusted = await adjustPicture(source.buffer, adjustments);
    const seen = lookDataUrls([await lookCopy(adjusted.buffer)]);
    const asset = await savePreviewAsset({
      result: {
        base64: adjusted.buffer.toString("base64"),
        mimeType: "image/png",
        ext: "png",
        width: adjusted.width,
        height: adjusted.height,
      },
      operation: "adjust",
      kind: source.asset?.kind ?? detectImageKind(target, flagString(flags, "kind")),
      prompt: source.asset?.prompt ?? "",
      negativePrompt: source.asset?.negativePrompt ?? "",
      requestSize: { width: adjusted.width, height: adjusted.height },
      sourceImage: source.label,
    });
    return {
      ok: true,
      mode: "read",
      command: context.command,
      output: {
        saved: true,
        assigned: false,
        message:
          "Adjusted copy saved as a new preview asset; the original is unchanged. Show it to the user, then use mari images assign on the one they want.",
        ...(seen.length ? { look: "The adjusted picture is attached to your next message so you can check it." } : {}),
        asset,
        steps: adjusted.steps,
        width: adjusted.width,
        height: adjusted.height,
        show: `![adjusted](${asset.url})`,
        targetSuggestion: target,
      },
      ...(seen.length ? { images: seen } : {}),
    };
  }

  /**
   * The lightbox's Regenerate: reruns one preview asset with an edited prompt and its saved kind, size and operation,
   * or performs a native NovelAI img2img / inpainting edit from the displayed preview image. Null when the manifest no longer lists it.
   */
  async regeneratePreviewAsset(
    assetId: string,
    input: {
      prompt: string;
      negativePrompt?: string;
      /** Left out keeps the saved ones; an empty list clears them. */
      characterPrompts?: SceneIllustrationCharacterPrompt[];
      connectionId?: string;
      editMode?: NovelAiEditMode;
      maskImage?: string;
      strength?: number;
      noise?: number;
      reuseSeed?: boolean;
      debugMode?: boolean;
    },
  ): Promise<{ previous: MariImageAsset; asset: MariImageAsset } | null> {
    const previous = await getMariPreviewAsset(assetId);
    if (!previous) return null;
    if (previous.operation === "adjust")
      throw new Error("This picture was adjusted from another one, so it has no prompt of its own to make again.");
    if (input.maskImage && input.editMode !== "infill") {
      throw new MariImageValidationError("A mask image is only valid for inpainting edits.");
    }
    const requestSize = previous.requestSize ?? previous;
    const isLegacyReferenceEdit = previous.operation === "edit" && !previous.nativeEditMode;
    const requestedCharacterPrompts = input.characterPrompts ?? previous.characterPrompts ?? [];

    if (!input.editMode && !input.reuseSeed) {
      const flags = new Map<string, string | boolean>([
        ["prompt", input.prompt],
        // Left out keeps the saved one; an empty string clears it.
        ["negative", input.negativePrompt ?? previous.negativePrompt ?? ""],
        ["connection", input.connectionId?.trim() || previous.connectionId],
        ["kind", previous.kind],
        // The lightbox shows and edits the prompt the model got, so a style profile it used is already in it.
        ["no-style", true],
      ]);
      if (requestSize.width) flags.set("width", String(requestSize.width));
      if (requestSize.height) flags.set("height", String(requestSize.height));
      if (requestedCharacterPrompts.length > 0)
        flags.set("character-prompts", JSON.stringify(requestedCharacterPrompts));
      if (isLegacyReferenceEdit) {
        const source = mariSourceReference(previous.sourceImage);
        if (!source) throw new Error("This image was edited from a picture that can't be read again.");
        flags.set("source", source);
      }
      const result = await this.generateOrEdit(
        isLegacyReferenceEdit ? "edit" : "generate",
        { command: "mari images regenerate (lightbox)", sessionId: "mari-image-lightbox" },
        flags,
      );
      const asset = (result.output as { asset: MariImageAsset }).asset;
      return { previous, asset };
    }

    const prompt = input.prompt.trim();
    if (!prompt) throw new MariImageValidationError("Missing prompt");
    const negativePrompt = input.negativePrompt ?? previous.negativePrompt ?? "";
    const connection = await this.getConnection(
      input.connectionId?.trim() || previous.connectionId,
      !input.editMode && isLegacyReferenceEdit,
    );
    const capability = capabilityForConnection(connection);
    const { entries: characterPrompts } = sanitizeMariCharacterPrompts(requestedCharacterPrompts, connection);
    const imgModel = connection.model || "";
    const imgBaseUrl = connection.baseUrl || "https://image.pollinations.ai";
    const imgSource = connection.imageGenerationSource || imgModel;
    const imgServiceHint = connection.imageService || imgSource;
    const editError = imageEditValidationError(
      { source: imgSource, baseUrl: imgBaseUrl, serviceHint: imgServiceHint, model: imgModel },
      input,
    );
    if (editError) throw new MariImageValidationError(editError);

    let previewBuffer: Buffer | null = null;
    if (input.editMode || (input.reuseSeed && previous.seed === undefined)) {
      const previewFile = await findMariPreviewFile(previous.filename);
      if (previewFile) {
        try {
          previewBuffer = await readFile(previewFile.absolutePath);
        } catch {
          previewBuffer = null;
        }
      }
      if (input.editMode && !previewBuffer) {
        throw new MariImageValidationError("The original image file is no longer available on disk.");
      }
    }

    let seedOverride: number | undefined;
    if (input.reuseSeed) {
      const recovered = previous.seed ?? (previewBuffer ? readNovelAiPngSeed(previewBuffer) : null);
      if (recovered === null) {
        throw new MariImageValidationError("No original seed was found for this image.");
      }
      seedOverride = recovered;
    }

    let legacyEditSource: ResolvedImage | null = null;
    if (!input.editMode && isLegacyReferenceEdit) {
      const source = mariSourceReference(previous.sourceImage);
      if (!source) throw new Error("This image was edited from a picture that can't be read again.");
      const sourceFlags = new Map<string, string | boolean>([["source", source]]);
      legacyEditSource = await this.resolveSourceImage(
        sourceFlags,
        null,
        { command: "mari images regenerate (lightbox)", sessionId: "mari-image-lightbox" },
        true,
      );
    }

    const imageSettings = await loadImageGenerationUserSettings(this.db);
    const sizeFlags = new Map<string, string | boolean>();
    if (requestSize.width) sizeFlags.set("width", String(requestSize.width));
    if (requestSize.height) sizeFlags.set("height", String(requestSize.height));
    const size = this.resolveSize(sizeFlags, previous.kind, imageSettings);
    const imageDefaults = withoutPromptPrefixes(resolveConnectionImageDefaults(connection));
    const resolvedFallback = await resolveImageConnectionFallback(createConnectionsStorage(this.db), connection.id);
    const fallback = resolvedFallback
      ? { ...resolvedFallback, imageDefaults: withoutPromptPrefixes(resolvedFallback.imageDefaults) }
      : resolvedFallback;

    let result: ImageGenResult;
    try {
      result = await generateImage(imgSource, imgBaseUrl, connection.apiKey || "", imgServiceHint, {
        prompt,
        negativePrompt: negativePrompt || undefined,
        model: imgModel || undefined,
        width: size.width,
        height: size.height,
        keepRequestedSize: size.chosen,
        ...(characterPrompts.length > 0 ? { characterPrompts } : {}),
        ...(input.editMode
          ? {
              editMode: input.editMode,
              sourceImage: previewBuffer!.toString("base64"),
              ...(input.editMode === "infill"
                ? { maskImage: input.maskImage, addOriginalImage: true }
                : { noise: input.noise }),
              strength: input.strength,
            }
          : legacyEditSource
            ? { referenceImage: legacyEditSource.base64 }
            : {}),
        ...(seedOverride !== undefined ? { seedOverride } : {}),
        imageEndpointId: connection.imageEndpointId || undefined,
        comfyWorkflow: connection.comfyuiWorkflow || undefined,
        imageDefaults,
        quality: resolveConnectionImageQuality(connection),
        debugMode: input.debugMode,
        fallback,
      });
    } catch (err) {
      if (err instanceof NovelAiEditInputError) {
        throw new MariImageValidationError(err.message);
      }
      throw err;
    }

    const operation = input.editMode ? "edit" : isLegacyReferenceEdit ? "edit" : "generate";
    const asset = await savePreviewAsset({
      result,
      operation,
      kind: previous.kind,
      prompt,
      negativePrompt,
      style: {
        mode: "none",
        requestedPrompt: prompt,
        requestedNegativePrompt: negativePrompt,
      },
      requestSize: { width: size.width, height: size.height },
      connection,
      capability,
      sourceImage: input.editMode
        ? `asset:${previous.id}`
        : isLegacyReferenceEdit
          ? (previous.sourceImage ?? null)
          : null,
      nativeEditMode: input.editMode,
      characterPrompts,
    });
    return { previous, asset };
  }

  private resolveOperation(flags: Map<string, string | boolean>): "generate" | "edit" {
    const raw = flagString(flags, "operation", "mode")?.trim().toLowerCase();
    if (raw === "generate" || raw === "edit") return raw;
    if (hasFlag(flags, "edit") || flagString(flags, "source", "asset")) return "edit";
    return "generate";
  }

  private resolveSize(
    flags: Map<string, string | boolean>,
    kind: ImagePromptKind,
    settings: Awaited<ReturnType<typeof loadImageGenerationUserSettings>>,
  ) {
    const fallback =
      kind === "background"
        ? settings.background
        : kind === "avatar" || kind === "portrait"
          ? settings.portrait
          : kind === "selfie"
            ? settings.selfie
            : settings.illustration;
    return {
      width: flagNumber(flags, "width", fallback.width) ?? fallback.width,
      height: flagNumber(flags, "height", fallback.height) ?? fallback.height,
      // She asked for this size, so NovelAI's "Choose resolution from character count" leaves it alone.
      chosen: flagNumber(flags, "width") !== undefined || flagNumber(flags, "height") !== undefined,
    };
  }

  private parseTarget(flags: Map<string, string | boolean>, required: true): ImageTarget;
  private parseTarget(flags: Map<string, string | boolean>, required?: false): ImageTarget | null;
  private parseTarget(flags: Map<string, string | boolean>, required = false): ImageTarget | null {
    const target = flagString(flags, "target", "to")?.trim().toLowerCase() ?? "";
    if (!target) {
      if (required)
        throw new Error(
          "Missing --target <character-avatar|persona-avatar|lorebook-image|sprite|background|chat-gallery|character-gallery|theme-image|asset>",
        );
      return null;
    }
    switch (target) {
      case "asset":
      case "preview":
        return { type: "asset", assetId: normalizeId(flagString(flags, "asset", "id")) };
      case "character-avatar":
      case "character": {
        const characterId = normalizeId(flagString(flags, "character", "character-id", "id"));
        if (!characterId) throw new Error("character-avatar target requires --character <id>");
        return { type: "character-avatar", characterId };
      }
      case "persona-avatar":
      case "persona": {
        const personaId = normalizeId(flagString(flags, "persona", "persona-id", "id"));
        if (!personaId) throw new Error("persona-avatar target requires --persona <id>");
        return { type: "persona-avatar", personaId };
      }
      case "lorebook-image":
      case "lorebook": {
        const lorebookId = normalizeId(flagString(flags, "lorebook", "lorebook-id", "id"));
        if (!lorebookId) throw new Error("lorebook-image target requires --lorebook <id>");
        return { type: "lorebook-image", lorebookId };
      }
      case "sprite":
      case "sprites": {
        const ownerId = normalizeId(
          flagString(flags, "character", "character-id", "persona", "persona-id", "owner", "owner-id", "id"),
        );
        const expression = normalizeSpriteExpression(flagString(flags, "expression", "expr") ?? "");
        if (!ownerId) throw new Error("sprite target requires --character <id>, --persona <id>, or --owner <id>");
        if (!expression) throw new Error("sprite target requires --expression <label>");
        return { type: "sprite", ownerId, expression };
      }
      case "background":
      case "backgrounds":
        return {
          type: "background",
          filename: normalizeId(flagString(flags, "filename")),
          name: normalizeId(flagString(flags, "name")),
          tags: parseTags(flagString(flags, "tags")),
        };
      case "chat-gallery":
      case "gallery": {
        const chatId = normalizeId(flagString(flags, "chat", "chat-id", "id"));
        if (!chatId) throw new Error("chat-gallery target requires --chat <id>");
        return { type: "chat-gallery", chatId, imageId: normalizeId(flagString(flags, "image", "image-id")) };
      }
      case "character-gallery": {
        const characterId = normalizeId(flagString(flags, "character", "character-id", "id"));
        if (!characterId) throw new Error("character-gallery target requires --character <id>");
        return { type: "character-gallery", characterId, imageId: normalizeId(flagString(flags, "image", "image-id")) };
      }
      case "theme-image":
      case "theme": {
        const themeId = normalizeId(flagString(flags, "theme", "theme-id", "id"));
        if (!themeId) throw new Error("theme-image target requires --theme <theme id> and --name <picture>.webp");
        const rawName = flagString(flags, "name", "image", "filename");
        if (!rawName)
          throw new Error('theme-image target requires --name <picture>.webp (the CSS uses url("theme:<name>"))');
        return { type: "theme-image", themeId, name: themeTargetName(rawName) };
      }
      default:
        throw new Error(`Unknown image target: ${target}`);
    }
  }

  private async resolveSourceImage(
    flags: Map<string, string | boolean>,
    target: ImageTarget | null,
    context: ImageCommandContext,
    required: true,
  ): Promise<ResolvedImage>;
  private async resolveSourceImage(
    flags: Map<string, string | boolean>,
    target: ImageTarget | null,
    context: ImageCommandContext,
    required?: false,
  ): Promise<ResolvedImage | null>;
  private async resolveSourceImage(
    flags: Map<string, string | boolean>,
    target: ImageTarget | null,
    context: ImageCommandContext,
    required = false,
  ): Promise<ResolvedImage | null> {
    const explicit = flagString(flags, "source", "source-image", "asset", "from");
    if (explicit) return this.resolveImageReference(explicit, context);
    const targetImage = target ? await this.currentImageReferenceForTarget(target) : null;
    if (targetImage) return this.resolveImageReference(targetImage, context);
    if (required)
      throw new Error(
        "Image editing requires --source <asset-id|app-url|file|data-url>, or a target that already has an image.",
      );
    return null;
  }

  private findSprite(ownerId: string, expression: string) {
    spriteFolder(ownerId);
    const sprites = listSpriteCatalog(ownerId).sprites;
    const exact = sprites.find((sprite) => sprite.expression === expression);
    const matches = sprites.filter((sprite) => sprite.label === expression);
    if (!exact && matches.length > 1) throw new Error("More than one sprite has that label; use its file handle.");
    return exact ?? matches[0];
  }

  private async currentImageReferenceForTarget(target: ImageTarget): Promise<string | null> {
    const characters = createCharactersStorage(this.db);
    switch (target.type) {
      case "character-avatar": {
        const row = await characters.getById(target.characterId);
        if (!row) throw new Error(`Character not found: ${target.characterId}`);
        return row.avatarPath ?? null;
      }
      case "persona-avatar": {
        const row = await characters.getPersona(target.personaId);
        if (!row) throw new Error(`Persona not found: ${target.personaId}`);
        return row.avatarPath ?? null;
      }
      case "lorebook-image": {
        const row = await createLorebooksStorage(this.db).getById(target.lorebookId);
        if (!row) throw new Error(`Lorebook not found: ${target.lorebookId}`);
        return typeof row.imagePath === "string" ? row.imagePath : null;
      }
      case "sprite": {
        return this.findSprite(target.ownerId, target.expression)?.url ?? null;
      }
      case "background":
        return target.filename ? `/api/backgrounds/file/${encodeURIComponent(target.filename)}` : null;
      case "chat-gallery":
        if (!target.imageId) return null;
        return this.chatGalleryImageUrl(target.chatId, target.imageId);
      case "character-gallery":
        if (!target.imageId) return null;
        return this.characterGalleryImageUrl(target.characterId, target.imageId);
      case "asset":
        return target.assetId ?? null;
      case "theme-image": {
        const theme = await createThemesStorage(this.db).getById(target.themeId);
        if (!theme) throw new Error(`Theme not found: ${target.themeId}`);
        const images = theme.meta?.images ?? [];
        const base = target.name.replace(/\.[a-z0-9]+$/iu, "");
        // Reading falls back to the same name with another ending, so --name fence-day finds fence-day.svg.
        const found =
          images.find((image) => image.name === target.name) ??
          images.find((image) => image.name.replace(/\.[a-z0-9]+$/iu, "") === base);
        return found?.src ?? null;
      }
    }
  }

  private async chatGalleryImageUrl(chatId: string, imageId: string) {
    const image = await createGalleryStorage(this.db).getById(imageId, chatId);
    if (!image || image.chatId !== chatId) throw new Error(`Chat gallery image not found: ${imageId}`);
    const filename = image.filePath.split("/").pop() ?? "";
    const ownerChatId = image.filePath.split("/").filter(Boolean).length > 1 ? image.filePath.split("/")[0]! : chatId;
    return `/api/gallery/file/${encodeURIComponent(ownerChatId)}/${encodeURIComponent(filename)}`;
  }

  private async characterGalleryImageUrl(characterId: string, imageId: string) {
    const image = await createCharacterGalleryStorage(this.db).getById(imageId);
    if (!image || image.characterId !== characterId) throw new Error(`Character gallery image not found: ${imageId}`);
    const filename = image.filePath.split("/").pop() ?? "";
    return `/api/characters/${encodeURIComponent(characterId)}/gallery/file/${encodeURIComponent(filename)}`;
  }

  private async resolveImageReference(value: string, context: ImageCommandContext): Promise<ResolvedImage> {
    const data = await decodeDataImage(value);
    if (data) return data;

    const assets = await readManifest();
    const asset = assets.find(
      (candidate) =>
        candidate.id === value ||
        candidate.filename === value ||
        candidate.url === value ||
        candidate.filePath === value,
    );
    if (asset) {
      const image = await imageFromFile(resolveInside(PREVIEW_DIR, asset.filename), `asset:${asset.id}`, PREVIEW_DIR);
      return { ...image, url: asset.url, asset };
    }

    const appPath = appImagePathFromUrl(value);
    if (appPath) {
      const image = await imageFromFile(appPath.path, appPath.label, appPath.folder);
      return { ...image, url: appPath.url };
    }

    const base64ish = value.replace(/\s+/g, "");
    // A negative test walks the string; `^[A-Za-z0-9+/=]+$` recurses once per character in V8's regexp interpreter.
    if (base64ish.length > 128 && !/[^A-Za-z0-9+/=]/.test(base64ish)) {
      const buffer = Buffer.from(base64ish, "base64");
      const imageInfo = isAllowedImageBuffer(buffer);
      if (imageInfo)
        return { label: "base64", buffer, base64: base64ish, mimeType: imageInfo.mimeType, ext: imageInfo.ext };
    }

    // Anything else is a file path. Check it before imageFromFile opens it, so a refused file is never read.
    const filePath = context.resolveReadPath
      ? context.resolveReadPath(value)
      : resolve(context.cwd?.trim() ? context.cwd : process.cwd(), value);
    return imageFromFile(filePath, value);
  }

  private async assign(
    context: ImageCommandContext,
    flags: Map<string, string | boolean>,
  ): Promise<MariDbCommandResult> {
    const target = this.parseTarget(flags, true);
    if (target.type === "asset")
      throw new Error(
        "Assign target cannot be asset; use mari images delete --target asset --asset <id> to manage preview assets.",
      );
    const source = await this.resolveSourceImage(flags, null, context, true);

    if (!hasFlag(flags, "apply")) {
      return {
        ok: true,
        mode: "dry-run",
        command: context.command,
        output: {
          previewOnly: true,
          saved: false,
          message:
            "Preview only: no changes were saved. Re-run the same command with --apply after user approval to persist it.",
          source: source.label,
          target,
        },
      };
    }

    const result = await this.assignImage(source, target);
    await flushDB();
    return {
      ok: true,
      mode: "apply",
      command: context.command,
      output: { saved: true, source: source.label, target, result },
    };
  }

  private async assignImage(source: ResolvedImage, target: Exclude<ImageTarget, { type: "asset" }>) {
    switch (target.type) {
      case "character-avatar":
        return this.assignCharacterAvatar(source, target.characterId);
      case "persona-avatar":
        return this.assignPersonaAvatar(source, target.personaId);
      case "lorebook-image":
        return this.assignLorebookImage(source, target.lorebookId);
      case "sprite":
        return this.assignSprite(source, target.ownerId, target.expression);
      case "background":
        return this.assignBackground(source, target);
      case "chat-gallery":
        return this.assignChatGallery(source, target.chatId);
      case "character-gallery":
        return this.assignCharacterGallery(source, target.characterId);
      case "theme-image":
        return this.assignThemeImage(source, target);
    }
  }

  /** The theme a picture goes into: it must exist and be the user's own (starters are read-only gallery copies). */
  private async ownTheme(themeId: string) {
    if (isStarterThemeId(themeId)) {
      throw new Error(
        "Starter themes are read-only. Ask the user to click Clone + Edit on it in CSS Themes, then add the picture to the copy.",
      );
    }
    const theme = await createThemesStorage(this.db).getById(themeId);
    if (!theme) throw new Error(`Theme not found: ${themeId}`);
    return theme;
  }

  private async saveThemeMeta(themeId: string, meta: ThemeMeta) {
    const parsed = themeMetaSchema.safeParse(meta);
    if (!parsed.success) {
      const message = parsed.error.issues[0]?.message ?? "invalid theme package";
      throw new Error(`The theme's pictures can't be saved: ${message}`);
    }
    await createThemesStorage(this.db).update(themeId, { meta: parsed.data });
    return parsed.data;
  }

  // A generated or edited picture goes into a theme's package, made the way the theme editor makes it
  // (WebP, at most 2560 px, decode caps). The CSS then uses it as url("theme:<name>"). Same name replaces.
  private async assignThemeImage(source: ResolvedImage, target: Extract<ImageTarget, { type: "theme-image" }>) {
    const theme = await this.ownTheme(target.themeId);
    const keepSvg = target.name.endsWith(".svg");
    if (keepSvg && !source.svg) {
      throw new Error(
        `${target.name} is an SVG picture. Save an edited SVG file under that name, or save this drawn picture as ${target.name.replace(/\.svg$/u, ".webp")} and change the CSS to match.`,
      );
    }
    const picture = keepSvg ? await svgPackageImage(source) : await themePackageImage(source.buffer);
    const images = [...(theme.meta?.images ?? [])];
    const index = images.findIndex((image) => image.name === target.name);
    const replaced = index >= 0;
    if (replaced) images[index] = { name: target.name, src: picture.src };
    else images.push({ name: target.name, src: picture.src });
    const meta = await this.saveThemeMeta(target.themeId, { ...(theme.meta ?? {}), images });
    const packageBytes = Buffer.byteLength(JSON.stringify(meta), "utf8");
    return {
      themeId: target.themeId,
      name: target.name,
      replaced,
      css: `url("theme:${target.name}")`,
      width: picture.width,
      height: picture.height,
      animated: picture.animated,
      bytes: picture.bytes,
      packageBytes,
      packageLimitBytes: MAX_THEME_META_BYTES,
      pictures: images.map((image) => image.name),
    };
  }

  private async assignCharacterAvatar(source: ResolvedImage, characterId: string) {
    const store = createCharactersStorage(this.db);
    const existing = await store.getById(characterId);
    if (!existing) throw new Error(`Character not found: ${characterId}`);
    const filename = `character-${characterId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${source.ext}`;
    await writeAppFile(AVATAR_DIR, join(AVATAR_DIR, filename), source.buffer);
    const avatarPath = `/api/avatars/file/${filename}`;
    const updated = await store.updateAvatar(characterId, avatarPath);
    return { avatarPath, row: updated };
  }

  private async assignPersonaAvatar(source: ResolvedImage, personaId: string) {
    const store = createCharactersStorage(this.db);
    const filename = `persona-${personaId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${source.ext}`;
    const path = appFileEntry(AVATAR_DIR, join(AVATAR_DIR, filename));
    const avatarPath = `/api/avatars/file/${filename}`;

    const row = await withAvatarFileLifecycleLock(async () => {
      const existing = await store.getPersona(personaId);
      if (!existing) throw new Error(`Persona not found: ${personaId}`);
      try {
        await writeAppFile(AVATAR_DIR, path, source.buffer);
        const updated = await store.updatePersona(personaId, personaWriteFromEncoded({ avatarPath, avatarCrop: "" }), {
          _avatarLifecycleLocked: true,
        });
        if (!updated) throw new Error(`Persona not found: ${personaId}`);
        return updated;
      } catch (error) {
        await removeUnattachedAvatarFile({ filePath: path });
        throw error;
      }
    });
    return { avatarPath, row };
  }

  private async assignLorebookImage(source: ResolvedImage, lorebookId: string) {
    const store = createLorebooksStorage(this.db);
    const existing = await store.getById(lorebookId);
    if (!existing) throw new Error(`Lorebook not found: ${lorebookId}`);
    const filename = `lorebook-${lorebookId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${source.ext}`;
    await writeAppFile(LOREBOOK_IMAGE_DIR, join(LOREBOOK_IMAGE_DIR, filename), source.buffer);
    const imagePath = `/api/lorebooks/images/file/${filename}`;
    const updated = await store.update(lorebookId, { imagePath, imageCrop: null });
    return { imagePath, row: updated };
  }

  private async assignSprite(source: ResolvedImage, ownerId: string, expression: string) {
    if (expression.length > 160) throw new Error("Expression label must be at most 160 characters");
    const characters = createCharactersStorage(this.db);
    const owner = (await characters.getById(ownerId)) ?? (await characters.getPersona(ownerId));
    if (!owner) throw new Error(`Character/persona not found for sprite owner: ${ownerId}`);
    return withSpriteCatalogLock(ownerId, async () => {
      const dir = spriteFolder(ownerId);
      const catalog = readSpriteCatalog(ownerId);
      const match = this.findSprite(ownerId, expression);
      const handle = match?.expression ?? expression;
      const filename =
        match && extname(match.filename).toLowerCase() === `.${source.ext.toLowerCase()}`
          ? match.filename
          : `${handle}.${source.ext}`;
      await writeAppFile(dir, join(dir, filename), source.buffer);
      if (match && match.filename !== filename) await unlink(appFileEntry(dir, join(dir, match.filename)));
      catalog.sprites[handle] = { label: match?.label ?? expression, folderId: match?.folderId ?? null };
      await writeSpriteCatalog(ownerId, catalog);
      return listSpriteCatalog(ownerId).sprites.find((sprite) => sprite.expression === handle)!;
    });
  }

  private async assignBackground(source: ResolvedImage, target: Extract<ImageTarget, { type: "background" }>) {
    // Read first, so a refused meta.json leaves no untagged image behind.
    const meta = await readBackgroundMeta();
    const desired = target.filename
      ? sanitizeFilenamePart(target.filename, `background.${source.ext}`)
      : `${sanitizeFilenamePart(target.name ?? "generated-background", "generated-background")}.${source.ext}`;
    const filename = uniqueFilename(
      BACKGROUND_DIR,
      desired.endsWith(`.${source.ext}`) ? desired : `${desired}.${source.ext}`,
    );
    await writeAppFile(BACKGROUND_DIR, join(BACKGROUND_DIR, filename), source.buffer);
    meta[filename] = { tags: target.tags };
    await writeBackgroundMeta(meta);
    buildAssetManifest();
    return { filename, url: `/api/backgrounds/file/${encodeURIComponent(filename)}`, tags: target.tags };
  }

  private async assignChatGallery(source: ResolvedImage, chatId: string) {
    const chats = createChatsStorage(this.db);
    const chat = await chats.getById(chatId);
    if (!chat) throw new Error(`Chat not found: ${chatId}`);
    const dir = galleryFolder(chatId);
    const filename = `${newId()}.${source.ext}`;
    await writeAppFile(GALLERY_DIR, join(dir, filename), source.buffer);
    const image = await createGalleryStorage(this.db).create({
      chatId,
      filePath: `${chatId}/${filename}`,
      prompt: source.asset?.prompt ?? "",
      provider: source.asset?.provider ?? "mari-images",
      model: source.asset?.model ?? "",
      width: source.asset?.width ?? undefined,
      height: source.asset?.height ?? undefined,
      generation: source.asset?.requestSize
        ? buildChatImageGenerationRecord({ prompt: source.asset.prompt, requestSize: source.asset.requestSize })
        : undefined,
    });
    return { image, url: `/api/gallery/file/${encodeURIComponent(chatId)}/${encodeURIComponent(filename)}` };
  }

  private async assignCharacterGallery(source: ResolvedImage, characterId: string) {
    const characters = createCharactersStorage(this.db);
    const existing = await characters.getById(characterId);
    if (!existing) throw new Error(`Character not found: ${characterId}`);
    // The folder of the library the card is filed in now, so a moved card's new pictures sit with them (#10015).
    const folder = existing.library === "persona" ? "personas" : "characters";
    const dir = galleryFolder(folder, characterId);
    const filename = `${newId()}.${source.ext}`;
    await writeAppFile(GALLERY_DIR, join(dir, filename), source.buffer);
    const image = await createCharacterGalleryStorage(this.db).create({
      characterId,
      filePath: `${folder}/${characterId}/${filename}`,
      prompt: source.asset?.prompt ?? "",
      provider: source.asset?.provider ?? "mari-images",
      model: source.asset?.model ?? "",
      width: source.asset?.width ?? undefined,
      height: source.asset?.height ?? undefined,
      generation: source.asset?.requestSize
        ? buildChatImageGenerationRecord({ prompt: source.asset.prompt, requestSize: source.asset.requestSize })
        : undefined,
    });
    return {
      image,
      url: `/api/characters/${encodeURIComponent(characterId)}/gallery/file/${encodeURIComponent(filename)}`,
    };
  }

  private async delete(
    context: ImageCommandContext,
    flags: Map<string, string | boolean>,
    positionals: string[],
  ): Promise<MariDbCommandResult> {
    const patchedFlags = new Map(flags);
    if (!patchedFlags.has("target") && positionals[0]) patchedFlags.set("target", positionals[0]);
    if (!patchedFlags.has("asset") && positionals[0] === "asset" && positionals[1])
      patchedFlags.set("asset", positionals[1]);
    if (!patchedFlags.has("filename") && positionals[0] === "background" && positionals[1])
      patchedFlags.set("filename", positionals[1]);
    const target = this.parseTarget(patchedFlags, true);
    if (!hasFlag(patchedFlags, "apply")) {
      return {
        ok: true,
        mode: "dry-run",
        command: context.command,
        output: {
          previewOnly: true,
          saved: false,
          message:
            "Preview only: no changes were saved. Re-run the same command with --apply after user approval to persist it.",
          target,
          deleteFile: hasFlag(patchedFlags, "delete-file"),
        },
      };
    }

    const result = await this.deleteTarget(target, hasFlag(patchedFlags, "delete-file"));
    await flushDB();
    return { ok: true, mode: "apply", command: context.command, output: { saved: true, target, result } };
  }

  private async deleteTarget(target: ImageTarget, deleteFile: boolean) {
    switch (target.type) {
      case "asset":
        return this.deleteAsset(target.assetId);
      case "character-avatar": {
        const store = createCharactersStorage(this.db);
        const existing = await store.getById(target.characterId);
        if (!existing) throw new Error(`Character not found: ${target.characterId}`);
        if (deleteFile && existing.avatarPath) await this.deleteKnownAppImage(existing.avatarPath);
        return store.updateAvatar(target.characterId, null);
      }
      case "persona-avatar":
        return this.clearPersonaAvatar(target.personaId, deleteFile);
      case "lorebook-image": {
        const store = createLorebooksStorage(this.db);
        const existing = await store.getById(target.lorebookId);
        if (!existing) throw new Error(`Lorebook not found: ${target.lorebookId}`);
        const existingImagePath = typeof existing.imagePath === "string" ? existing.imagePath : "";
        if (deleteFile && existingImagePath) await this.deleteKnownAppImage(existingImagePath);
        return store.update(target.lorebookId, { imagePath: null });
      }
      case "sprite":
        return this.deleteSprite(target.ownerId, target.expression);
      case "background":
        return this.deleteBackground(target.filename ?? target.name ?? null);
      case "chat-gallery":
        if (!target.imageId) throw new Error("chat-gallery delete requires --image <id>");
        return this.deleteChatGallery(target.chatId, target.imageId);
      case "character-gallery":
        if (!target.imageId) throw new Error("character-gallery delete requires --image <id>");
        return this.deleteCharacterGallery(target.characterId, target.imageId);
      case "theme-image": {
        const theme = await this.ownTheme(target.themeId);
        const images = (theme.meta?.images ?? []).filter((image) => image.name !== target.name);
        if (images.length === (theme.meta?.images?.length ?? 0)) {
          throw new Error(`Theme ${target.themeId} has no picture named ${target.name}`);
        }
        await this.saveThemeMeta(target.themeId, { ...(theme.meta ?? {}), images });
        return { themeId: target.themeId, removed: target.name, pictures: images.map((image) => image.name) };
      }
    }
  }

  private async clearPersonaAvatar(personaId: string, deleteFile: boolean) {
    const store = createCharactersStorage(this.db);
    // The shared cleanup deletes by name in the flat avatar folder, so holding that folder holds every file it deletes.
    if (deleteFile) realPathInAppFolder(AVATAR_DIR, AVATAR_DIR);
    const { result, filesDeleted } = await mutateAvatarReferencesAndCleanup({
      db: this.db,
      collectAvatarPaths: () => collectPersonaAvatarPaths(this.db, [personaId]),
      mutateReferences: async () => {
        const updated = await store.updatePersona(
          personaId,
          personaWriteFromEncoded({ avatarPath: null, avatarCrop: "" }),
          { _avatarLifecycleLocked: true },
        );
        if (!updated) throw new Error(`Persona not found: ${personaId}`);
        return updated;
      },
      cleanupFiles: deleteFile,
    });
    return { ...result, filesDeleted };
  }

  private async deleteKnownAppImage(value: string) {
    const appPath = appImagePathFromUrl(value);
    if (!appPath) return false;
    const path = appFileEntry(appPath.folder, appPath.path);
    if (!existsSync(path)) return false;
    await unlink(path);
    return true;
  }

  private async deleteAsset(assetId: string | null | undefined) {
    if (!assetId) throw new Error("asset delete requires --asset <id>");
    const assets = await readManifest();
    const asset = assets.find((candidate) => candidate.id === assetId || candidate.filename === assetId);
    if (!asset) throw new Error(`Preview asset not found: ${assetId}`);
    const path = appFileEntry(PREVIEW_DIR, join(PREVIEW_DIR, asset.filename));
    if (existsSync(path)) await unlink(path);
    await writeManifest(assets.filter((candidate) => candidate.id !== asset.id));
    return { deleted: asset };
  }

  private async deleteSprite(ownerId: string, expression: string) {
    return withSpriteCatalogLock(ownerId, async () => {
      const sprite = this.findSprite(ownerId, expression);
      if (!sprite) return { deleted: 0, files: [] };
      const catalog = readSpriteCatalog(ownerId);
      const dir = spriteFolder(ownerId);
      const files = listSpriteCatalog(ownerId)
        .sprites.filter((entry) => entry.expression === sprite.expression)
        .map((entry) => entry.filename);
      if (!files.length) return { deleted: 0, files };
      for (const file of files) await unlink(appFileEntry(dir, join(dir, file)));
      delete catalog.sprites[sprite.expression];
      await writeSpriteCatalog(ownerId, catalog);
      return { deleted: files.length, files };
    });
  }

  private async deleteBackground(identifier: string | null) {
    if (!identifier) throw new Error("background delete requires --filename <filename> or --name <name>");
    const filename = basename(identifier);
    const path = appFileEntry(BACKGROUND_DIR, join(BACKGROUND_DIR, filename));
    if (!existsSync(path)) throw new Error(`Background not found: ${filename}`);
    const meta = await readBackgroundMeta();
    await unlink(path);
    delete meta[filename];
    await writeBackgroundMeta(meta);
    buildAssetManifest();
    return { deleted: filename };
  }

  private async deleteChatGallery(chatId: string, imageId: string) {
    const store = createGalleryStorage(this.db);
    const image = await store.getById(imageId, chatId);
    if (!image || image.chatId !== chatId) throw new Error(`Chat gallery image not found: ${imageId}`);
    // Refused before the row goes; the shared cleanup also holds every file it deletes to the real gallery folder.
    appFileEntry(GALLERY_DIR, join(GALLERY_DIR, image.filePath));
    const cleanup = await deleteChatGalleryImageEverywhere({ db: this.db, image });
    return { deleted: image, cleanup };
  }

  private async deleteCharacterGallery(characterId: string, imageId: string) {
    const store = createCharacterGalleryStorage(this.db);
    const image = await store.getById(imageId);
    if (!image || image.characterId !== characterId) throw new Error(`Character gallery image not found: ${imageId}`);
    appFileEntry(GALLERY_DIR, join(GALLERY_DIR, image.filePath));
    await store.remove(imageId);
    await unlinkGalleryFileIfUnreferenced({ db: this.db, filePath: image.filePath });
    return { deleted: image };
  }

  private async list(
    context: ImageCommandContext,
    flags: Map<string, string | boolean>,
    positionals: string[],
  ): Promise<MariDbCommandResult> {
    const subject = positionals[0] ?? flagString(flags, "target") ?? "assets";
    const limit = flagNumber(flags, "limit", 50) ?? 50;
    switch (subject) {
      case "assets":
      case "asset":
      case "previews": {
        const assets = await readManifest();
        return { ok: true, mode: "read", command: context.command, output: assets.slice(0, limit) };
      }
      case "backgrounds": {
        const dir = realPathInAppFolder(BACKGROUND_DIR, BACKGROUND_DIR);
        await mkdir(dir, { recursive: true });
        const meta = await readBackgroundMeta();
        const files = (await readdir(dir)).filter((entry) => IMAGE_EXTS.has(extname(entry).toLowerCase()));
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: files.slice(0, limit).map((filename) => ({
            filename,
            url: `/api/backgrounds/file/${encodeURIComponent(filename)}`,
            tags: meta[filename]?.tags ?? [],
          })),
        };
      }
      case "sprites":
      case "sprite": {
        const ownerId = normalizeId(
          flagString(flags, "character", "character-id", "persona", "persona-id", "owner", "owner-id", "id"),
        );
        if (!ownerId) throw new Error("sprite list requires --character <id>, --persona <id>, or --owner <id>");
        spriteFolder(ownerId);
        const catalog = listSpriteCatalog(ownerId);
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: catalog.sprites.slice(0, limit),
        };
      }
      case "sprite-folders": {
        const ownerId = normalizeId(
          flagString(flags, "character", "character-id", "persona", "persona-id", "owner", "owner-id", "id"),
        );
        if (!ownerId) throw new Error("sprite-folders requires an owner ID");
        spriteFolder(ownerId);
        const catalog = listSpriteCatalog(ownerId);
        return {
          ok: true,
          mode: "read",
          command: context.command,
          output: { folders: catalog.folders },
        };
      }
      case "chat-gallery":
      case "gallery": {
        const chatId = normalizeId(flagString(flags, "chat", "chat-id", "id"));
        if (!chatId) throw new Error("chat-gallery list requires --chat <id>");
        const images = await createGalleryStorage(this.db).listByChatId(chatId);
        return { ok: true, mode: "read", command: context.command, output: images.slice(0, limit) };
      }
      case "character-gallery": {
        const characterId = normalizeId(flagString(flags, "character", "character-id", "id"));
        if (!characterId) throw new Error("character-gallery list requires --character <id>");
        const images = await createCharacterGalleryStorage(this.db).listByCharacterId(characterId);
        return { ok: true, mode: "read", command: context.command, output: images.slice(0, limit) };
      }
      default:
        throw new Error(`Unknown image list subject: ${subject}`);
    }
  }

  private async get(
    context: ImageCommandContext,
    flags: Map<string, string | boolean>,
    positionals: string[],
  ): Promise<MariDbCommandResult> {
    const id = normalizeId(flagString(flags, "asset", "id") ?? positionals[0]);
    if (!id) throw new Error("Usage: mari images get <asset-id>");
    const asset = (await readManifest()).find((candidate) => candidate.id === id || candidate.filename === id);
    if (!asset) throw new Error(`Preview asset not found: ${id}`);
    return { ok: true, mode: "read", command: context.command, output: asset };
  }

  // #9342: Mari sees the pictures. Each one is scaled down and re-encoded, rides on `images` (her runtime attaches
  // them to her next request), and the text output only names them, so history keeps a small stub, never pixels.
  // Small pictures (stickers, weather sprites) are enlarged and see-through parts shown on a grey checkerboard (lookCopy), and
  // an SVG theme picture also comes back as its text so she can recolour it.
  private async look(
    context: ImageCommandContext,
    flags: Map<string, string | boolean>,
    positionals: string[],
  ): Promise<MariDbCommandResult> {
    const detail = flagString(flags, "detail")?.trim().toLowerCase() || "high";
    if (detail !== "high" && detail !== "low") throw new Error("--detail takes low or high.");
    const refs = [...positionals];
    // --source a,b,c (comma-separated, except the comma inside a data: URL). --asset names the asset a --target
    // asset points at; on its own it is one more ref.
    const explicit =
      flagString(flags, "source", "from") ?? (flagString(flags, "target") ? undefined : flagString(flags, "asset"));
    for (const piece of explicit ? explicit.split(",") : []) {
      const previous = refs[refs.length - 1];
      if (previous !== undefined && /^data:[^,]*$/iu.test(previous)) refs[refs.length - 1] = `${previous},${piece}`;
      else if (piece.trim()) refs.push(piece.trim());
    }
    // Several theme pictures at once: --target theme-image --theme <id> --name a.webp,b.webp,c.svg
    const names = (flagString(flags, "name", "image", "filename") ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter(Boolean);
    const targetFlags = names.length > 1 ? [...names] : [null];
    if (flagString(flags, "target")) {
      for (const name of targetFlags) {
        const one = new Map(flags);
        if (name) {
          one.delete("image");
          one.delete("filename");
          one.set("name", name);
        }
        const target = this.parseTarget(one, false);
        if (!target) continue;
        const current = await this.currentImageReferenceForTarget(target);
        if (!current)
          throw new Error(
            name ? `No picture named ${name} in that theme.` : `That ${target.type} has no image to look at.`,
          );
        refs.push(current);
      }
    }
    if (refs.length === 0)
      throw new Error(
        "Usage: mari images look <asset-id|app-url|file> [more, up to 4] [--detail low|high], or --target <target> for its current image (theme pictures: --target theme-image --theme <id> --name a.webp,b.svg).",
      );
    if (refs.length > LOOK_MAX_IMAGES)
      throw new Error(`mari images look takes at most ${LOOK_MAX_IMAGES} images per call; you passed ${refs.length}.`);

    // Resolve every ref first, so one bad ref fails the call before any image is processed.
    const sources = [];
    for (const ref of refs) sources.push({ ref, image: await this.resolveImageReference(ref, context) });
    const longSide = LOOK_LONG_SIDE[detail];
    const copies = await Promise.all(sources.map(({ image }) => lookCopy(image.buffer, longSide)));
    const images = lookDataUrls(copies);
    if (images.length === 0)
      throw new Error(
        "Couldn't read those pictures to look at them (image processing may be unavailable on this install).",
      );
    const looked = sources.flatMap(({ ref, image }, index) =>
      copies[index]
        ? [
            {
              ref: ref.startsWith("data:") || ref.length > 200 ? image.label : ref,
              label: image.asset ? `asset:${image.asset.id}` : image.label,
              ...(image.asset ? { kind: image.asset.kind, prompt: clip(image.asset.prompt, 300) } : {}),
              original: copies[index]!.original,
              sent: copies[index]!.sent,
              bytes: copies[index]!.bytes,
              sizeLimited: copies[index]!.sizeLimited,
              transparency: copies[index]!.transparency,
            },
          ]
        : [],
    );
    const svgs = sources
      .filter(({ image }) => image.svg)
      .map(({ image }) => ({ picture: image.label, svg: image.svg!.toString("utf8").slice(0, 24_000) }));
    return {
      ok: true,
      mode: "read",
      command: context.command,
      output: {
        looked: looked.map((entry, index) => ({ image: index + 1, ...entry })),
        note: "The pictures are attached to your next message, in this order. Look at them yourself before you tell the user about them: composition, colour, readability behind text, edges and leftover backgrounds. They are JPEG previews: a grey checkerboard marks see-through (transparent) areas and is not painted content, and transparency.partial means some pixels are only partly see-through. Small pictures are shown enlarged, so check outlines and edge colours too; sizeLimited means quality or size was lowered to fit. The original images are unchanged. Describe only what you see.",
        ...(svgs.length
          ? {
              svgSources: svgs,
              svgHint:
                "An SVG is drawn as text: to recolour it, change its fill/stroke colours, write the file, then mari images assign --source <file.svg> --target theme-image --theme <id> --name <same>.svg --apply.",
            }
          : {}),
      },
      images,
    };
  }

  private helpText() {
    return [
      "Usage: mari images <command> (mari images help shows this)",
      "Discovery: connections [--edit], capabilities [--edit], list assets|backgrounds|sprites|chat-gallery|character-gallery, get <asset-id>",
      "Styles: styles (short list), styles <id|name> (one profile in full, with its per-image tags)",
      "Look at pictures yourself (you see them in your next message; the user doesn't): look <asset-id|app-url|file> [up to 4] [--detail low|high] (or --source a,b), look --target <target> for its current image, or look --target theme-image --theme <id> --name <name>[,<more>] (up to 4). Aliases: view, show. generate/edit/adjust already show you what they made.",
      "HITL preview: preview --operation generate|edit --prompt <text> [--negative <text>] [--kind <kind>] [--target <target>] [--source <asset|url|file>] [--connection <id|name|default>] [--style [default|<id|name>] | --no-style]",
      "Create preview asset: generate --prompt <text> [--negative <text>] [--kind illustration|avatar|portrait|selfie|background|sprite] [--target <target>] [--width <n>] [--height <n>] [--character-prompts <json>] [--count 1-4] [--connection <id|name|default>] [--style [default|<id|name>] | --no-style] (--count makes that many versions in one go, one request each, for the user to pick from)",
      "Theme art: generate --prompt <text> --target theme-image --theme <theme-id> --name <name> [--width <n>] [--height <n>] (sent as written; leave out --style so the user's character-art style profiles don't pull it towards a portrait)",
      'Character prompts (NovelAI V4+): --character-prompts \'[{"name":"…","prompt":"girl, …","negativePrompt":"…","position":{"x":0.3,"y":0.5}}]\' gives each visible character their own prompt. mari images connections shows which connections take them, with the rules. Other image models get them added to the end of the prompt.',
      "Create edited preview asset: edit --prompt <text> (--source <asset|url|file> | --target <existing-image-target>) [--connection <edit-capable>] [--style [default|<id|name>] | --no-style]",
      "Style: without --style the prompt and negative go out as written (--no-style says so explicitly): no style profile, no connection prompt prefix, LoRAs or style reference. --style or --style default applies the default style profile; --style <id|name> a chosen one, including its per-image tags for --kind. Results show a style block: what was added, removed or moved.",
      "Adjust a picture without an image model (new preview asset, original kept): adjust --source <asset|url|file> [--crop left,top,width,height (px or %)] [--trim] [--transparent [auto|#hex] --tolerance 0-255 [--everywhere]] [--resize WxH|N --fit inside|cover|fill] [--flip horizontal|vertical|both] [--rotate 90|180|270] [--tint #hex]",
      "SVG theme pictures (trims, rails, buttons): look shows the drawing and its SVG text; recolour by editing the text, then assign --source <file.svg> --target theme-image --theme <id> --name <name>.svg --apply (stays SVG). adjust/edit work on a drawn copy, saved as .webp.",
      "Show a result: put the result's show line, ![alt](asset.url), in your reply.",
      "Apply: assign --asset <asset-id> --target character-avatar --character <id> --apply",
      "Apply: assign --asset <asset-id> --target persona-avatar --persona <id> --apply",
      "Apply: assign --asset <asset-id> --target lorebook-image --lorebook <id> --apply",
      "Apply: assign --asset <asset-id> --target sprite --character <id> --expression happy --apply",
      "Apply: assign --asset <asset-id> --target background --name <name> [--tags a,b] --apply",
      "Apply: assign --asset <asset-id> --target chat-gallery --chat <id> --apply",
      "Apply: assign --asset <asset-id> --target character-gallery --character <id> --apply",
      'Apply: assign --asset <asset-id> --target theme-image --theme <theme-id> --name night-sky.webp --apply (saved as WebP in the theme; its CSS uses url("theme:night-sky.webp"))',
      "Delete/clear: delete --target asset|character-avatar|persona-avatar|lorebook-image|sprite|background|chat-gallery|character-gallery|theme-image ... [--delete-file] --apply",
      "Notes: preview never generates or saves. generate/edit/adjust save a review asset only. assign/delete change app images only with --apply; without it they show what would change.",
    ].join("\n");
  }
}

export function getMariImagesService(db: DB) {
  return new MariImagesService(db);
}

/** Tells Mari the pictures she just made ride along with her next message. */
function lookNote(seen: number, made: number): { look?: string } {
  if (!seen) return {};
  return {
    look: `${made > 1 ? `All ${made} versions are attached to your next message, in order` : "The picture is attached to your next message"}: look at ${made > 1 ? "them" : "it"} yourself before you describe or pick one.`,
  };
}
