import type { ImageAnimation } from "../types/generation-integration.js";
import type { SceneIllustrationCharacterPrompt } from "../types/sidecar.js";

/**
 * The outgoing image request a chat gallery image was rendered from, saved so the
 * image can be regenerated faithfully (#7767). Provider, model and the output
 * dimensions live on the gallery row itself.
 *
 * The record identifies the connection and request saved by the generation flow.
 * When that flow records a fallback result, regeneration starts from that fallback request.
 *
 * Reference images are not copied: the record names their sources, and a
 * regeneration re-reads the current avatars, location image and lorebook entry pictures.
 */
export interface ChatImageGenerationRecord {
  version: 1;
  /**
   * The prompt as sent, before the provider folds in character prompts. The row's own
   * `prompt` is the provider's display version (NovelAI joins captions with " | ", other
   * providers append "Name: prompt" lines), so editing that would send them twice.
   */
  prompt: string | null;
  connectionId: string | null;
  negativePrompt: string;
  /** NovelAI V4+ native character captions sent with the request. */
  characterPrompts: SceneIllustrationCharacterPrompt[];
  references: {
    characterIds: string[];
    personaId: string | null;
    /** Which persona picture was sent; null when unknown (re-read in the default sheet/avatar/sprite order). */
    personaSource: ChatImageReferenceSource | null;
    /** Maps location reference id (chat gallery id or `global-gallery:<id>`). */
    locationImageId: string | null;
    /** Activated lorebook entries' pictures sent after the others (#9698); absent when none were. */
    lorebookImagePaths?: string[];
    /** Wardrobe pictures sent (#10096); absent when none were. */
    wardrobeImagePaths?: string[];
    /** Characters and the persona whose own picture a worn Form's replaced (#10096). */
    wardrobeReplacedIds?: string[];
  };
  /**
   * Set for a looping GIF (`ImageGenRequest.animation`). A GIF is drawn from the prompt alone, so it names no references.
   * Nothing writes it yet: the first feature that saves a GIF to a chat also makes Regenerate forward it (#8870).
   */
  animation?: ImageAnimation;
  /** Canvas to use for regeneration. Older rows used their width and height for this. */
  requestSize?: { width: number; height: number };
  /**
   * The size was picked on purpose (the composer's picture shapes), so regenerating keeps it instead of letting NovelAI's
   * size-by-subject-count setting choose one.
   */
  keepRequestedSize?: true;
  /** Provider seed sent to generate the image when known (e.g. native NovelAI). */
  seed?: number;
}

export type ChatImageReferenceSource = "character-sheet" | "avatar" | "sprite";

export type ChatImageGenerationRecordInput = {
  prompt?: string | null;
  connectionId?: string | null;
  negativePrompt?: string | null;
  characterPrompts?: readonly SceneIllustrationCharacterPrompt[] | null;
  referenceCharacterIds?: readonly string[] | null;
  referencePersonaId?: string | null;
  referencePersonaSource?: ChatImageReferenceSource | null;
  locationImageId?: string | null;
  lorebookImagePaths?: readonly string[] | null;
  wardrobeImagePaths?: readonly string[] | null;
  wardrobeReplacedIds?: readonly string[] | null;
  animation?: ImageAnimation | null;
  requestSize?: ChatImageGenerationRecord["requestSize"];
  keepRequestedSize?: boolean | null;
  seed?: number | null;
};

function readReferenceSource(value: unknown): ChatImageReferenceSource | null {
  return value === "character-sheet" || value === "avatar" || value === "sprite" ? value : null;
}

function readTrimmed(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function readCharacterPrompts(value: unknown): SceneIllustrationCharacterPrompt[] {
  if (!Array.isArray(value)) return [];
  const prompts: SceneIllustrationCharacterPrompt[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const name = readTrimmed(record.name);
    const prompt = readTrimmed(record.prompt);
    if (!name || !prompt) continue;
    const negativePrompt = readTrimmed(record.negativePrompt);
    const position = record.position as Record<string, unknown> | undefined;
    const hasPosition =
      !!position && typeof position === "object" && Number.isFinite(position.x) && Number.isFinite(position.y);
    prompts.push({
      name,
      prompt,
      ...(negativePrompt ? { negativePrompt } : {}),
      ...(hasPosition ? { position: { x: Number(position.x), y: Number(position.y) } } : {}),
    });
  }
  return prompts;
}

function readAnimation(value: unknown): ImageAnimation | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { frameCount, frameDurationMs } = value as Record<string, unknown>;
  return {
    ...(typeof frameCount === "number" && Number.isFinite(frameCount) ? { frameCount } : {}),
    ...(typeof frameDurationMs === "number" && Number.isFinite(frameDurationMs) ? { frameDurationMs } : {}),
  };
}

/** Like readIds, but keeps duplicates: wardrobe paths pair with their owners by index (#10096). */
function readPaths(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(readTrimmed).filter((path): path is string => path !== null);
}

function readIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map(readTrimmed).filter((id): id is string => id !== null))];
}

function readSeed(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffffffff ? value : undefined;
}

function readRequestSize(value: unknown): ChatImageGenerationRecord["requestSize"] {
  if (!value || typeof value !== "object") return undefined;
  const { width, height } = value as Record<string, unknown>;
  if (typeof width !== "number" || !Number.isSafeInteger(width) || width <= 0) return undefined;
  if (typeof height !== "number" || !Number.isSafeInteger(height) || height <= 0) return undefined;
  return { width, height };
}

/** Build the record a gallery row stores for a freshly generated image. */
export function buildChatImageGenerationRecord(input: ChatImageGenerationRecordInput): ChatImageGenerationRecord {
  const animation = readAnimation(input.animation);
  const seed = readSeed(input.seed);
  const requestSize = readRequestSize(input.requestSize);
  const lorebookImagePaths = readIds(input.lorebookImagePaths);
  const wardrobeImagePaths = readPaths(input.wardrobeImagePaths);
  const wardrobeReplacedIds = readIds(input.wardrobeReplacedIds);
  return {
    version: 1,
    prompt: readTrimmed(input.prompt),
    connectionId: readTrimmed(input.connectionId),
    negativePrompt: input.negativePrompt?.trim() ?? "",
    characterPrompts: readCharacterPrompts(input.characterPrompts),
    references: animation
      ? { characterIds: [], personaId: null, personaSource: null, locationImageId: null }
      : {
          characterIds: readIds(input.referenceCharacterIds),
          personaId: readTrimmed(input.referencePersonaId),
          personaSource: readTrimmed(input.referencePersonaId)
            ? readReferenceSource(input.referencePersonaSource)
            : null,
          locationImageId: readTrimmed(input.locationImageId),
          ...(lorebookImagePaths.length ? { lorebookImagePaths } : {}),
          ...(wardrobeImagePaths.length ? { wardrobeImagePaths } : {}),
          ...(wardrobeReplacedIds.length ? { wardrobeReplacedIds } : {}),
        },
    ...(animation ? { animation } : {}),
    ...(requestSize ? { requestSize } : {}),
    ...(requestSize && input.keepRequestedSize === true ? { keepRequestedSize: true as const } : {}),
    ...(seed !== undefined ? { seed } : {}),
  };
}

/**
 * Read a stored record. Returns null for images saved before records existed
 * (or for anything malformed), which callers treat as "only the prompt is known".
 */
export function parseChatImageGenerationRecord(value: unknown): ChatImageGenerationRecord | null {
  let raw: unknown = value;
  if (typeof raw === "string") {
    if (!raw.trim()) return null;
    try {
      raw = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (record.version !== 1) return null;
  const references = (record.references ?? {}) as Record<string, unknown>;
  return buildChatImageGenerationRecord({
    prompt: typeof record.prompt === "string" ? record.prompt : null,
    connectionId: typeof record.connectionId === "string" ? record.connectionId : null,
    negativePrompt: typeof record.negativePrompt === "string" ? record.negativePrompt : "",
    characterPrompts: Array.isArray(record.characterPrompts)
      ? (record.characterPrompts as SceneIllustrationCharacterPrompt[])
      : [],
    referenceCharacterIds: Array.isArray(references.characterIds) ? (references.characterIds as string[]) : [],
    referencePersonaId: typeof references.personaId === "string" ? references.personaId : null,
    referencePersonaSource: readReferenceSource(references.personaSource),
    locationImageId: typeof references.locationImageId === "string" ? references.locationImageId : null,
    lorebookImagePaths: Array.isArray(references.lorebookImagePaths) ? (references.lorebookImagePaths as string[]) : [],
    wardrobeImagePaths: Array.isArray(references.wardrobeImagePaths) ? (references.wardrobeImagePaths as string[]) : [],
    wardrobeReplacedIds: Array.isArray(references.wardrobeReplacedIds)
      ? (references.wardrobeReplacedIds as string[])
      : [],
    animation: readAnimation(record.animation),
    requestSize: readRequestSize(record.requestSize),
    keepRequestedSize: record.keepRequestedSize === true,
    seed: readSeed(record.seed),
  });
}
