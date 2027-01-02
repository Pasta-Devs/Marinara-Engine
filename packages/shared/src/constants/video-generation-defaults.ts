import type {
  GeminiOmniVideoDefaults,
  GoogleVeoVideoDefaults,
  AtlasCloudModelOptions,
  AtlasCloudModelOptionValue,
  AtlasCloudVideoDefaults,
  OpenRouterVideoDefaults,
  ComfyUiVideoDefaults,
  KlingVideoDefaults,
  KlingVideoModelLimits,
  SeedanceVideoDefaults,
  VideoAspectRatio,
  VideoDefaultsService,
  VideoGenerationDefaultsProfile,
  VideoModelLimits,
  VideoReferenceUploadExpiry,
  VideoResolution,
  XaiVideoDefaults,
} from "../types/video-generation-defaults.js";
import { normalizeComfyUiLoraSettings } from "./image-generation-defaults.js";
import { normalizeCustomRequestHeaders } from "../schemas/prompt.schema.js";
import { isJsonRecord } from "../utils/json-record.js";

export const VIDEO_DEFAULTS_STORAGE_KEY = "videoGeneration";
export const VIDEO_GENERATION_DEFAULTS_VERSION = 1 as const;

/** The sizes the app offers, smallest first. */
export const VIDEO_RESOLUTIONS: VideoResolution[] = ["480p", "720p", "768p", "1080p"];

export const VIDEO_DEFAULTS_SERVICES: VideoDefaultsService[] = [
  "gemini_omni",
  "google_veo",
  "xai",
  "openrouter",
  "atlas",
  "seedance",
  "kling",
  "comfyui",
];

/** What a Google video connection without a model runs. It also replaces the Veo models Google switched off. */
export const DEFAULT_GOOGLE_VIDEO_MODEL = "gemini-omni-1.2-flash";

export const DEFAULT_GEMINI_OMNI_VIDEO_DEFAULTS: GeminiOmniVideoDefaults = {
  durationSeconds: 10,
  aspectRatio: "16:9",
  resolution: "720p",
};

export const DEFAULT_XAI_VIDEO_DEFAULTS: XaiVideoDefaults = {
  durationSeconds: 10,
  aspectRatio: "16:9",
  resolution: "720p",
};

export const DEFAULT_GOOGLE_VEO_VIDEO_DEFAULTS: GoogleVeoVideoDefaults = {
  durationSeconds: 8,
  aspectRatio: "16:9",
  resolution: "720p",
};

export const DEFAULT_OPENROUTER_VIDEO_DEFAULTS: OpenRouterVideoDefaults = {
  durationSeconds: 10,
  aspectRatio: "16:9",
  resolution: "720p",
};

const secondsBetween = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => from + index);

/** Built-in values for when https://openrouter.ai/api/v1/videos/models can't be read. */
export function getOpenRouterVideoModelLimits(model: string): VideoModelLimits | null {
  if (model === "minimax/hailuo-3-max") return { durations: secondsBetween(5, 15), resolutions: ["480p", "768p"] };
  if (model === "bytedance/seedance-2.5") {
    return { durations: secondsBetween(4, 30), resolutions: ["480p", "720p", "1080p"] };
  }
  return null;
}

/** Ranks a size name such as "720p" or "4K"; null for anything else a list may hold. */
function resolutionRank(name: string): number | null {
  const size = /^(\d+(?:\.\d+)?)([pk])$/i.exec(name.trim());
  return size ? Number(size[1]) * (size[2]!.toLowerCase() === "k" ? 720 : 1) : null;
}

/** The listed size to use for the chosen one: the same, else the next one up, else the largest. Undefined if none is a size. */
export function fitResolution(chosen: string, listed: readonly string[]): string | undefined {
  const same = listed.find((name) => name.toLowerCase() === chosen.toLowerCase());
  if (same) return same;
  // 768p is how MiniMax spells 720p, so a model without it gets 720p rather than 1080p.
  const wanted = chosen === "768p" ? 720 : (resolutionRank(chosen) ?? 0);
  const sizes = listed
    .map((name) => ({ name, rank: resolutionRank(name) ?? 0 }))
    .filter((size) => size.rank > 0)
    .sort((a, b) => a.rank - b.rank);
  return (sizes.find((size) => size.rank >= wanted) ?? sizes[sizes.length - 1])?.name;
}

/** The listed length closest to the chosen one, the shorter of two that are equally close. */
export function fitVideoDuration(chosen: number, listed: readonly number[]): number {
  return listed.reduce(
    (best, seconds) => (Math.abs(seconds - chosen) < Math.abs(best - chosen) ? seconds : best),
    listed[0] ?? chosen,
  );
}

/** Fits saved OpenRouter defaults to one model, for as far as the app's own sizes go. */
export function resolveOpenRouterVideoModelDefaults(
  model: string,
  defaults: OpenRouterVideoDefaults,
  limits = getOpenRouterVideoModelLimits(model),
): OpenRouterVideoDefaults {
  if (!limits) {
    return defaults.resolution === "768p"
      ? { ...defaults, resolution: DEFAULT_OPENROUTER_VIDEO_DEFAULTS.resolution }
      : defaults;
  }
  const offered = limits.resolutions.filter((name) => VIDEO_RESOLUTIONS.includes(name as VideoResolution));
  return {
    ...defaults,
    durationSeconds: fitVideoDuration(defaults.durationSeconds, limits.durations),
    resolution: (fitResolution(defaults.resolution, offered) as VideoResolution | undefined) ?? defaults.resolution,
  };
}

export const DEFAULT_ATLAS_CLOUD_VIDEO_DEFAULTS: AtlasCloudVideoDefaults = {
  durationSeconds: 8,
  aspectRatio: "16:9",
  resolution: "720p",
  modelOptions: {},
};

const ATLAS_CLOUD_MODEL_OPTIONS_MAX_MODELS = 40;
const ATLAS_CLOUD_MODEL_OPTIONS_MAX_KEYS = 40;
const ATLAS_CLOUD_MODEL_OPTION_MAX_STRING_LENGTH = 4_000;
const ATLAS_CLOUD_MODEL_OPTION_MAX_JSON_LENGTH = 8_000;
const ATLAS_CLOUD_MODEL_OPTION_MAX_KEY_LENGTH = 64;
/** Names that would reach Object.prototype instead of becoming an own property. */
const UNSAFE_OBJECT_KEYS: ReadonlySet<string> = new Set(["__proto__", "constructor"]);

export const DEFAULT_SEEDANCE_VIDEO_DEFAULTS: SeedanceVideoDefaults = {
  durationSeconds: 5,
  aspectRatio: "16:9",
  resolution: "720p",
  temporaryPublicReferenceUploadEnabled: false,
  temporaryPublicReferenceUploadExpiry: "12h",
};

export const DEFAULT_KLING_VIDEO_MODEL = "kling-4.5-preview";
export const DEFAULT_KLING_VIDEO_BASE_URL = "https://api-singapore.klingai.com";

export const DEFAULT_KLING_VIDEO_DEFAULTS: KlingVideoDefaults = {
  durationSeconds: 10,
  aspectRatio: "16:9",
  resolution: "1080p",
};

/** From https://kling.ai/document-api/api/video/4-5-preview and its neighbours. Kling 4.0 also makes 4K, which the app does not offer. */
const KLING_VIDEO_MODEL_LIMITS: Record<string, KlingVideoModelLimits> = {
  [DEFAULT_KLING_VIDEO_MODEL]: {
    durations: secondsBetween(3, 45),
    resolutions: ["480p", "1080p"],
    lastFrame: true,
    picturesWithPeople: 0,
    promptMaxLength: null,
  },
  "kling-4.0": {
    durations: secondsBetween(3, 30),
    resolutions: ["720p", "1080p"],
    lastFrame: true,
    picturesWithPeople: 10,
    promptMaxLength: null,
  },
  "kling-4.0-flash": {
    durations: secondsBetween(3, 20),
    resolutions: ["720p"],
    lastFrame: false,
    picturesWithPeople: 10,
    promptMaxLength: null,
  },
  "kling-3.0-turbo": {
    durations: secondsBetween(3, 15),
    resolutions: ["720p", "1080p"],
    lastFrame: false,
    picturesWithPeople: 0,
    promptMaxLength: 2500,
  },
};

/** What one of Kling's models takes; an empty name is the default model. Null for a model Marinara does not know. */
export function getKlingVideoModelLimits(model: string): KlingVideoModelLimits | null {
  const id = model.trim().toLowerCase() || DEFAULT_KLING_VIDEO_MODEL;
  return Object.hasOwn(KLING_VIDEO_MODEL_LIMITS, id) ? KLING_VIDEO_MODEL_LIMITS[id]! : null;
}

/** Moves a length and size to the nearest ones a Kling model makes, the smaller of two that are equally near. */
export function resolveKlingVideoModelDefaults(model: string, defaults: KlingVideoDefaults): KlingVideoDefaults {
  const limits = getKlingVideoModelLimits(model);
  if (!limits) return defaults;
  const wanted = resolutionRank(defaults.resolution) ?? 0;
  const distance = (name: string) => Math.abs((resolutionRank(name) ?? 0) - wanted);
  return {
    ...defaults,
    durationSeconds: fitVideoDuration(defaults.durationSeconds, limits.durations),
    resolution: limits.resolutions.reduce((best, name) =>
      distance(name) < distance(best) ? name : best,
    ) as VideoResolution,
  };
}

export const DEFAULT_COMFYUI_VIDEO_DEFAULTS: ComfyUiVideoDefaults = {
  durationSeconds: 5,
  fps: 16,
  aspectRatio: "16:9",
  resolution: "720p",
  loras: [],
};

export function createDefaultVideoGenerationProfile(
  service: VideoDefaultsService = "gemini_omni",
): VideoGenerationDefaultsProfile {
  return {
    version: VIDEO_GENERATION_DEFAULTS_VERSION,
    service,
    geminiOmni: { ...DEFAULT_GEMINI_OMNI_VIDEO_DEFAULTS },
    googleVeo: { ...DEFAULT_GOOGLE_VEO_VIDEO_DEFAULTS },
    xai: { ...DEFAULT_XAI_VIDEO_DEFAULTS },
    openrouter: { ...DEFAULT_OPENROUTER_VIDEO_DEFAULTS },
    atlas: { ...DEFAULT_ATLAS_CLOUD_VIDEO_DEFAULTS, modelOptions: {} },
    seedance: { ...DEFAULT_SEEDANCE_VIDEO_DEFAULTS },
    kling: { ...DEFAULT_KLING_VIDEO_DEFAULTS },
    comfyui: { ...DEFAULT_COMFYUI_VIDEO_DEFAULTS, loras: [] },
  };
}

export function normalizeVideoGenerationProfile(rawProfile: unknown): {
  profile: VideoGenerationDefaultsProfile;
  changed: boolean;
} {
  const profile = createDefaultVideoGenerationProfile();
  const raw = isJsonRecord(rawProfile) ? rawProfile : {};
  const rawService = readService(raw.service);
  profile.service = rawService;
  const rawOmni = isJsonRecord(raw.geminiOmni) ? raw.geminiOmni : rawService === "gemini_omni" ? raw : {};
  profile.geminiOmni = {
    durationSeconds: readInteger(rawOmni.durationSeconds, DEFAULT_GEMINI_OMNI_VIDEO_DEFAULTS.durationSeconds, 3, 15),
    aspectRatio: readAspectRatio(rawOmni.aspectRatio, DEFAULT_GEMINI_OMNI_VIDEO_DEFAULTS.aspectRatio),
    resolution: rawOmni.resolution === "1080p" ? "1080p" : DEFAULT_GEMINI_OMNI_VIDEO_DEFAULTS.resolution,
  };
  const rawGoogleVeo = isJsonRecord(raw.googleVeo) ? raw.googleVeo : rawService === "google_veo" ? raw : {};
  profile.googleVeo = {
    durationSeconds: readVeoDuration(rawGoogleVeo.durationSeconds, DEFAULT_GOOGLE_VEO_VIDEO_DEFAULTS.durationSeconds),
    aspectRatio: readAspectRatio(rawGoogleVeo.aspectRatio, DEFAULT_GOOGLE_VEO_VIDEO_DEFAULTS.aspectRatio),
    resolution: readResolution(rawGoogleVeo.resolution, DEFAULT_GOOGLE_VEO_VIDEO_DEFAULTS.resolution),
  };
  const rawXai = isJsonRecord(raw.xai) ? raw.xai : rawService === "xai" ? raw : {};
  profile.xai = {
    durationSeconds: readInteger(rawXai.durationSeconds, DEFAULT_XAI_VIDEO_DEFAULTS.durationSeconds, 1, 15),
    aspectRatio: readAspectRatio(rawXai.aspectRatio, DEFAULT_XAI_VIDEO_DEFAULTS.aspectRatio),
    resolution: readResolution(rawXai.resolution, DEFAULT_XAI_VIDEO_DEFAULTS.resolution),
  };
  const rawOpenRouter = isJsonRecord(raw.openrouter) ? raw.openrouter : rawService === "openrouter" ? raw : {};
  profile.openrouter = {
    durationSeconds: readInteger(
      rawOpenRouter.durationSeconds,
      DEFAULT_OPENROUTER_VIDEO_DEFAULTS.durationSeconds,
      1,
      60,
    ),
    aspectRatio: readAspectRatio(rawOpenRouter.aspectRatio, DEFAULT_OPENROUTER_VIDEO_DEFAULTS.aspectRatio),
    resolution:
      rawOpenRouter.resolution === "768p"
        ? "768p"
        : readResolution(rawOpenRouter.resolution, DEFAULT_OPENROUTER_VIDEO_DEFAULTS.resolution),
  };
  const rawAtlas = isJsonRecord(raw.atlas) ? raw.atlas : rawService === "atlas" ? raw : {};
  profile.atlas = {
    durationSeconds: readInteger(rawAtlas.durationSeconds, DEFAULT_ATLAS_CLOUD_VIDEO_DEFAULTS.durationSeconds, 1, 60),
    aspectRatio: readAspectRatio(rawAtlas.aspectRatio, DEFAULT_ATLAS_CLOUD_VIDEO_DEFAULTS.aspectRatio),
    resolution: readResolution(rawAtlas.resolution, DEFAULT_ATLAS_CLOUD_VIDEO_DEFAULTS.resolution),
    modelOptions: normalizeAtlasCloudModelOptionsMap(rawAtlas.modelOptions),
  };
  const rawSeedance = isJsonRecord(raw.seedance) ? raw.seedance : rawService === "seedance" ? raw : {};
  profile.seedance = {
    durationSeconds: readInteger(rawSeedance.durationSeconds, DEFAULT_SEEDANCE_VIDEO_DEFAULTS.durationSeconds, 4, 15),
    aspectRatio: readAspectRatio(rawSeedance.aspectRatio, DEFAULT_SEEDANCE_VIDEO_DEFAULTS.aspectRatio),
    resolution: readResolution(rawSeedance.resolution, DEFAULT_SEEDANCE_VIDEO_DEFAULTS.resolution),
    temporaryPublicReferenceUploadEnabled: readBoolean(
      rawSeedance.temporaryPublicReferenceUploadEnabled,
      DEFAULT_SEEDANCE_VIDEO_DEFAULTS.temporaryPublicReferenceUploadEnabled,
    ),
    temporaryPublicReferenceUploadExpiry: readReferenceUploadExpiry(
      rawSeedance.temporaryPublicReferenceUploadExpiry,
      DEFAULT_SEEDANCE_VIDEO_DEFAULTS.temporaryPublicReferenceUploadExpiry,
    ),
  };
  const rawKling = isJsonRecord(raw.kling) ? raw.kling : rawService === "kling" ? raw : {};
  profile.kling = {
    durationSeconds: readInteger(rawKling.durationSeconds, DEFAULT_KLING_VIDEO_DEFAULTS.durationSeconds, 3, 60),
    aspectRatio: readAspectRatio(rawKling.aspectRatio, DEFAULT_KLING_VIDEO_DEFAULTS.aspectRatio),
    resolution: readResolution(rawKling.resolution, DEFAULT_KLING_VIDEO_DEFAULTS.resolution),
  };
  const rawComfyUi = isJsonRecord(raw.comfyui) ? raw.comfyui : rawService === "comfyui" ? raw : {};
  profile.comfyui = {
    durationSeconds: readInteger(rawComfyUi.durationSeconds, DEFAULT_COMFYUI_VIDEO_DEFAULTS.durationSeconds, 1, 60),
    fps: readInteger(rawComfyUi.fps, DEFAULT_COMFYUI_VIDEO_DEFAULTS.fps, 1, 120),
    aspectRatio: readAspectRatio(rawComfyUi.aspectRatio, DEFAULT_COMFYUI_VIDEO_DEFAULTS.aspectRatio),
    resolution: readResolution(rawComfyUi.resolution, DEFAULT_COMFYUI_VIDEO_DEFAULTS.resolution),
    loras: normalizeComfyUiLoraSettings(rawComfyUi.loras),
  };
  const customHeaders = normalizeCustomRequestHeaders(raw.customHeaders);
  if (customHeaders) profile.customHeaders = customHeaders;
  const changed = JSON.stringify(profile) !== JSON.stringify(rawProfile);
  return { profile, changed };
}

export function sanitizeVideoGenerationProfile(
  profile: VideoGenerationDefaultsProfile,
): VideoGenerationDefaultsProfile {
  return normalizeVideoGenerationProfile(profile).profile;
}

function readAtlasCloudModelOptionValue(value: unknown): AtlasCloudModelOptionValue | undefined {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "string") {
    return value.length <= ATLAS_CLOUD_MODEL_OPTION_MAX_STRING_LENGTH ? value : undefined;
  }
  if (Array.isArray(value) || isJsonRecord(value)) {
    try {
      return JSON.stringify(value).length <= ATLAS_CLOUD_MODEL_OPTION_MAX_JSON_LENGTH ? value : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/** Keeps bounded option names and JSON-safe values; what a model accepts is checked against its schema at request time. */
export function normalizeAtlasCloudModelOptions(raw: unknown): AtlasCloudModelOptions {
  const options: AtlasCloudModelOptions = {};
  if (!isJsonRecord(raw)) return options;
  for (const [key, rawValue] of Object.entries(raw)) {
    if (Object.keys(options).length >= ATLAS_CLOUD_MODEL_OPTIONS_MAX_KEYS) break;
    if (!key || key.length > ATLAS_CLOUD_MODEL_OPTION_MAX_KEY_LENGTH || UNSAFE_OBJECT_KEYS.has(key)) continue;
    const value = readAtlasCloudModelOptionValue(rawValue);
    if (value !== undefined) options[key] = value;
  }
  return options;
}

function normalizeAtlasCloudModelOptionsMap(raw: unknown): Record<string, AtlasCloudModelOptions> {
  const byModel: Record<string, AtlasCloudModelOptions> = {};
  if (!isJsonRecord(raw)) return byModel;
  for (const [rawModel, rawOptions] of Object.entries(raw)) {
    if (Object.keys(byModel).length >= ATLAS_CLOUD_MODEL_OPTIONS_MAX_MODELS) break;
    const model = rawModel.trim();
    if (!model || model.length > 200 || UNSAFE_OBJECT_KEYS.has(model)) continue;
    const options = normalizeAtlasCloudModelOptions(rawOptions);
    if (Object.keys(options).length > 0) byModel[model] = options;
  }
  return byModel;
}

function readInteger(value: unknown, fallback: number, min: number, max: number): number {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numeric)) return fallback;
  return Math.trunc(Math.min(max, Math.max(min, numeric)));
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1" || normalized === "yes") return true;
    if (normalized === "false" || normalized === "0" || normalized === "no") return false;
  }
  return fallback;
}

function readVeoDuration(value: unknown, fallback: number): 4 | 6 | 8 {
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(numeric)) return fallback <= 5 ? 4 : fallback <= 7 ? 6 : 8;
  if (numeric <= 5) return 4;
  if (numeric <= 7) return 6;
  return 8;
}

function readService(value: unknown): VideoDefaultsService {
  return value === "xai" ||
    value === "openrouter" ||
    value === "atlas" ||
    value === "seedance" ||
    value === "kling" ||
    value === "google_veo" ||
    value === "comfyui" ||
    value === "gemini_omni"
    ? value
    : "gemini_omni";
}

function readAspectRatio(value: unknown, fallback: VideoAspectRatio): VideoAspectRatio {
  return value === "9:16" || value === "16:9" ? value : fallback;
}

function readResolution(value: unknown, fallback: VideoResolution): VideoResolution {
  return value === "480p" || value === "720p" || value === "1080p" ? value : fallback;
}

function readReferenceUploadExpiry(value: unknown, fallback: VideoReferenceUploadExpiry): VideoReferenceUploadExpiry {
  return value === "1h" || value === "12h" || value === "24h" || value === "72h" ? value : fallback;
}
