import {
  ELEVENLABS_AUDIO_TAG_FOR_GAME_EMOTION,
  TTS_WHISPER_TONE,
  elevenLabsModelSupportsAudioTags,
  type GameTtsEmotion,
  type TTSSource,
  type TTSConfig,
  type TTSModelsResponse,
  type TTSVoicesResponse,
  TTS_SOURCE_DEFAULTS,
  openAiModelSupportsSpeechInstructions,
  TTS_CHUNK_CHAR_LIMIT,
  recordOrNull,
  ttsSendsEmotion,
  isMistralBaseUrl,
  isNanoGptBaseUrl,
  isOpenRouterBaseUrl,
  listsVoicesPerModel,
} from "@marinara-engine/shared";
import { localModels } from "../sidecar/local-models.js";
import { isProviderLocalUrlsEnabled, isTtsLocalUrlsEnabled } from "../../config/runtime-config.js";
import { safeFetch } from "../../utils/security.js";
import { isLocalInferenceBaseUrl } from "../../middleware/ip-allowlist.js";
import { elevenLabsHeaders, nanoGptHeaders, openAiHeaders, optionalBearerHeaders } from "./tts-catalog-headers.js";
import { openAiVoiceUrl } from "../../utils/openai-voice-url.js";
import { logger } from "../../lib/logger.js";
import { isRefusedFetch } from "../decision/system-one.client.js";
import { errorMessageWithReason } from "../../utils/error-reason.js";
import { pcm16ToWav } from "../../utils/wav.js";

// OpenAI built-in voices used as fallback when the provider has no /audio/voices endpoint
const OPENAI_FALLBACK_VOICES = ["alloy", "ash", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer"];
const XAI_FALLBACK_VOICES = ["eve", "ara", "rex", "sal", "leo"];
const ELEVENLABS_FALLBACK_MODELS = [
  "eleven_v4",
  "eleven_v4_turbo",
  "eleven_v3",
  "eleven_multilingual_v2",
  "eleven_flash_v2_5",
  "eleven_turbo_v2_5",
  "eleven_flash_v2",
];

export const ELEVENLABS_NON_TTS_MODELS = new Set(["eleven_ttv_v4", "eleven_ttv_v3", "eleven_multilingual_ttv_v2"]);
const NANOGPT_TTS_MODEL_ALIASES: Record<string, string> = {
  eleven_v3: "Elevenlabs-V3",
  "elevenlabs-v3": "Elevenlabs-V3",
  elevenlabs_v3: "Elevenlabs-V3",
  elevenlabs_tts_v3: "Elevenlabs-V3",
  eleven_turbo_v2_5: "Elevenlabs-Turbo-V2.5",
  eleven_flash_v2_5: "Elevenlabs-Turbo-V2.5",
};
const NANOGPT_ELEVENLABS_VOICES = [
  "Adam",
  "Alice",
  "Antoni",
  "Aria",
  "Arnold",
  "Bella",
  "Bill",
  "Brian",
  "Callum",
  "Charlie",
  "Charlotte",
  "Chris",
  "Daniel",
  "Domi",
  "Dorothy",
  "Drew",
  "Elli",
  "Emily",
  "Eric",
  "Ethan",
  "Fin",
  "Freya",
  "George",
  "Gigi",
  "Giovanni",
  "Grace",
  "James",
  "Jeremy",
  "Jessica",
  "Joseph",
  "Josh",
  "Laura",
  "Liam",
  "Lily",
  "Matilda",
  "Matthew",
  "Michael",
  "Nicole",
  "Rachel",
  "River",
  "Roger",
  "Ryan",
  "Sam",
  "Sarah",
  "Thomas",
  "Will",
];

type VoiceOption = NonNullable<TTSVoicesResponse["voiceOptions"]>[number];
type ModelOption = TTSModelsResponse["models"][number];

function responseFromVoiceOptions(
  source: TTSSource,
  voiceOptions: VoiceOption[],
  fromProvider: boolean,
): TTSVoicesResponse {
  return {
    voices: voiceOptions.map((v) => v.id),
    voiceOptions,
    fromProvider,
    source,
  };
}

/** The built-in voice model in use: its voices and saved blends, with language and gender for the pickers. */
function builtinVoices(): TTSVoicesResponse {
  const status = localModels.voices.getStatus();
  const model = status.activeModelId ?? "kokoro-82m";
  const language: Record<string, string> = {
    any: "Every language",
    "en-us": "English (US)",
    "en-gb": "English (UK)",
    es: "Español",
    fr: "Français",
    hi: "हिन्दी",
    "pt-br": "Português (Brasil)",
  };
  return responseFromVoiceOptions(
    "builtin",
    [
      ...status.blends
        .filter((blend) => blend.model === model)
        .map((blend) => ({ id: blend.id, name: blend.name, category: "Blends" })),
      ...status.voices
        .filter((voice) => voice.model === model)
        .map((voice) => ({
          id: voice.id,
          name: voice.name,
          category: language[voice.language] ?? voice.language,
          labels: { gender: voice.gender, language: voice.language },
        })),
    ],
    true,
  );
}

export function fallbackVoices(source: TTSSource): TTSVoicesResponse {
  if (source === "builtin") return builtinVoices();
  // ElevenLabs removes and replaces its voices, so a fixed list goes stale (#12042). The pickers ask for a voice ID.
  if (source === "elevenlabs") return responseFromVoiceOptions(source, [], false);

  if (source === "pockettts") {
    const voices = [
      "alba",
      "giovanni",
      "lola",
      "juergen",
      "rafael",
      "estelle",
      "anna",
      "azelma",
      "bill_boerst",
      "caro_davy",
      "charles",
      "cosette",
      "eponine",
      "eve",
      "fantine",
      "george",
      "jane",
      "jean",
      "javert",
      "marius",
      "mary",
      "michael",
      "paul",
      "peter_yearsley",
      "stuart_bell",
      "vera",
    ];
    return responseFromVoiceOptions(
      source,
      voices.map((voice) => ({ id: voice, name: voice, category: "PocketTTS built-in" })),
      false,
    );
  }

  if (source === "xai") {
    return responseFromVoiceOptions(
      source,
      XAI_FALLBACK_VOICES.map((voice) => ({ id: voice, name: voice, category: "xAI built-in" })),
      false,
    );
  }

  return responseFromVoiceOptions(
    source,
    OPENAI_FALLBACK_VOICES.map((voice) => ({ id: voice, name: voice })),
    false,
  );
}

export function configuredBaseUrl(cfg: Pick<TTSConfig, "source" | "baseUrl">) {
  const fallbackBase = TTS_SOURCE_DEFAULTS[cfg.source].baseUrl;
  return (cfg.baseUrl || fallbackBase).replace(/\/+$/, "");
}

/**
 * A voice server the user hosts (#8921): PocketTTS, or any source at an address chat connections count as local
 * (loopback, private network, LAN or container host). Connections lists it On this device; a cloud voice it does not.
 */
export function ttsRunsLocally(cfg: Pick<TTSConfig, "source" | "baseUrl">): boolean {
  return cfg.source === "builtin" || cfg.source === "pockettts" || isLocalInferenceBaseUrl(configuredBaseUrl(cfg));
}

/**
 * Whether speech and the voice list may reach this machine or the local network. PocketTTS and OpenAI-compatible
 * servers (Kokoro, AllTalk: the Own speech server) may without TTS_LOCAL_URLS_ENABLED (#10193); others need the flag.
 */
export function allowLocalTtsUrl(cfg: TTSConfig) {
  return cfg.source === "pockettts" || cfg.source === "openai" || isTtsLocalUrlsEnabled();
}

export function elevenLabsApiRoot(baseUrl: string) {
  return baseUrl.replace(/\/v\d+$/, "");
}

function nanoGptApiRoot(baseUrl: string) {
  return baseUrl.replace(/\/v\d+$/, "");
}

export function nanoGptV1BaseUrl(baseUrl: string) {
  const root = nanoGptApiRoot(baseUrl);
  return root.endsWith("/v1") ? root : `${root}/v1`;
}

export function pocketTtsV1BaseUrl(baseUrl: string) {
  return baseUrl.endsWith("/v1") ? baseUrl : `${baseUrl}/v1`;
}

type PocketTtsApiMode = "official" | "openai";
const pocketTtsApiModeCache = new Map<string, Promise<PocketTtsApiMode>>();

export function resolvePocketTtsApiMode(openApi: unknown): PocketTtsApiMode {
  const paths = recordOrNull(recordOrNull(openApi)?.["paths"]);
  return paths?.["/tts"] ? "official" : "openai";
}

export function buildOfficialPocketTtsForm(text: string, voice: string): FormData {
  const form = new FormData();
  form.append("text", text);
  if (voice) form.append("voice_url", voice);
  return form;
}

export async function detectPocketTtsApiMode(cfg: TTSConfig): Promise<PocketTtsApiMode> {
  const base = configuredBaseUrl(cfg);
  const cached = pocketTtsApiModeCache.get(base);
  if (cached) return cached;

  const pending = (async (): Promise<PocketTtsApiMode> => {
    try {
      const response = await safeFetch(`${base}/openapi.json`, {
        headers: optionalBearerHeaders(cfg.apiKey),
        signal: AbortSignal.timeout(5_000),
        policy: {
          allowLocal: true,
          allowedProtocols: ["https:", "http:"],
          flagName: "TTS_LOCAL_URLS_ENABLED",
        },
        maxResponseBytes: 2 * 1024 * 1024,
      });
      if (!response.ok) {
        pocketTtsApiModeCache.delete(base);
        return "openai";
      }
      return resolvePocketTtsApiMode(await response.json());
    } catch {
      pocketTtsApiModeCache.delete(base);
      return "openai";
    }
  })();
  pocketTtsApiModeCache.set(base, pending);
  return pending;
}

export function clearPocketTtsApiModeCache(cfg: TTSConfig): void {
  if (cfg.source !== "pockettts") return;
  pocketTtsApiModeCache.delete(configuredBaseUrl(cfg));
}

export function normalizeNanoGptTtsModelId(model: string) {
  const trimmed = model.trim();
  return NANOGPT_TTS_MODEL_ALIASES[trimmed.toLowerCase()] ?? trimmed;
}

export function clampElevenLabsSpeed(speed: number) {
  return Math.min(1.2, Math.max(0.7, Number.isFinite(speed) ? speed : 1));
}

export function clampXaiSpeed(speed: number) {
  return Math.min(1.5, Math.max(0.7, Number.isFinite(speed) ? speed : 1));
}

export function isNanoGptElevenLabsModel(model: string) {
  return /^elevenlabs[-_]/i.test(model.trim()) || elevenLabsModelSupportsAudioTags(model);
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function readLabels(value: unknown): Record<string, string | number | boolean | null> | null {
  const obj = recordOrNull(value);
  if (!obj) return null;

  const labels = Object.fromEntries(
    Object.entries(obj).filter((entry): entry is [string, string | number | boolean | null] => {
      const [, labelValue] = entry;
      return (
        labelValue === null ||
        typeof labelValue === "string" ||
        typeof labelValue === "number" ||
        typeof labelValue === "boolean"
      );
    }),
  );

  return Object.keys(labels).length > 0 ? labels : null;
}

function parseVoiceOption(value: unknown): VoiceOption | null {
  if (typeof value === "string") {
    return value.trim() ? { id: value, name: value } : null;
  }

  const obj = recordOrNull(value);
  if (!obj) return null;

  const id =
    readString(obj["voice_id"]) ??
    readString(obj["voiceId"]) ??
    readString(obj["id"]) ??
    readString(obj["name"]) ??
    readString(obj["voice_url"]) ??
    readString(obj["voiceUrl"]) ??
    readString(obj["url"]) ??
    readString(obj["path"]);
  if (!id) return null;

  const name = readString(obj["name"]) ?? readString(obj["display_name"]) ?? readString(obj["displayName"]) ?? id;
  const providerType = readString(obj["type"]);
  return {
    id,
    name,
    description: readString(obj["description"]) ?? null,
    previewUrl: readString(obj["preview_url"]) ?? readString(obj["previewUrl"]) ?? null,
    category: readString(obj["category"]) ?? providerType ?? null,
    labels: readLabels(obj["labels"]),
  };
}

function parseVoiceOptions(data: unknown): VoiceOption[] {
  const list = Array.isArray(data)
    ? data
    : (() => {
        const obj = recordOrNull(data);
        const voices = obj?.["voices"] ?? obj?.["data"];
        return Array.isArray(voices) ? voices : [];
      })();

  return list.map(parseVoiceOption).filter((voice): voice is VoiceOption => Boolean(voice));
}

function mergeVoiceOptions(voiceOptions: VoiceOption[]): VoiceOption[] {
  const byId = new Map<string, VoiceOption>();
  for (const option of voiceOptions) {
    const existing = byId.get(option.id);
    if (!existing) {
      byId.set(option.id, option);
      continue;
    }

    byId.set(option.id, {
      ...existing,
      ...option,
      description: option.description ?? existing.description ?? null,
      previewUrl: option.previewUrl ?? existing.previewUrl ?? null,
      category: option.category ?? existing.category ?? null,
      labels: { ...(existing.labels ?? {}), ...(option.labels ?? {}) },
    });
  }
  return [...byId.values()];
}

function articleForWord(value: string) {
  return /^[aeiou]/i.test(value.trim()) ? "an" : "a";
}

export function readProviderErrorDetail(body: string): string {
  if (!body.trim()) return "";

  try {
    const data = JSON.parse(body) as Record<string, unknown>;
    const directDetail = readString(data.detail);
    const error = recordOrNull(data.error);
    const detail = recordOrNull(data.detail);
    const errorMessage = readString(error?.message) ?? readString(error?.status);
    const detailMessage = readString(detail?.message) ?? readString(detail?.status);
    return (
      readString(data.message) ??
      readString(data.error) ??
      errorMessage ??
      directDetail ??
      detailMessage ??
      body.slice(0, 500)
    );
  } catch {
    return body.slice(0, 500);
  }
}

/** OpenRouter exposes model-specific PCM layout in Content-Type, not a universal 24 kHz rate.
 * https://github.com/OpenRouterTeam/skills/blob/main/skills/openrouter-tts/SKILL.md
 * Only the official OpenAI endpoint has a documented fixed PCM layout fallback.
 * https://developers.openai.com/api/docs/guides/text-to-speech#supported-output-formats
 */
export function resolveTTSPcmFormat(contentType: string | null, baseUrl: string) {
  const parameters = new Map<string, string>();
  for (const parameter of (contentType ?? "").split(";").slice(1)) {
    const separator = parameter.indexOf("=");
    const name = (separator < 0 ? parameter : parameter.slice(0, separator)).trim().toLowerCase();
    if (name !== "rate" && name !== "channels") continue;
    if (separator < 0) throw new Error(`TTS provider returned invalid PCM ${name} metadata`);
    if (parameters.has(name)) throw new Error(`TTS provider returned duplicate PCM ${name} metadata`);
    parameters.set(
      name,
      parameter
        .slice(separator + 1)
        .trim()
        .replace(/^"(.*)"$/, "$1"),
    );
  }
  let officialOpenAi = false;
  try {
    const url = new URL(baseUrl);
    officialOpenAi = url.protocol === "https:" && url.hostname === "api.openai.com";
  } catch {
    // An invalid/custom URL cannot establish a provider-specific audio contract.
  }
  const readParameter = (name: string, fallback: number, min: number, max: number) => {
    const value = parameters.get(name);
    if (value === undefined && officialOpenAi) return fallback;
    if (value === undefined) {
      throw new Error(`TTS provider omitted PCM ${name}; return audio/pcm with rate and channels, or select WAV/MP3`);
    }
    const parsed = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
      throw new Error(`TTS provider returned invalid PCM ${name} metadata`);
    }
    return parsed;
  };
  return { sampleRate: readParameter("rate", 24_000, 8_000, 192_000), channels: readParameter("channels", 1, 1, 8) };
}

/** Wrap signed 16-bit little-endian samples for browser playback without changing the samples. */
export function wrapTTSPcm16AsWav(pcm: Uint8Array, format: { sampleRate: number; channels: number }): Uint8Array {
  const { sampleRate, channels } = format;
  if (
    !Number.isInteger(sampleRate) ||
    sampleRate < 8_000 ||
    sampleRate > 192_000 ||
    !Number.isInteger(channels) ||
    channels < 1 ||
    channels > 8
  ) {
    throw new Error("TTS provider returned invalid PCM layout");
  }
  const blockAlign = channels * 2;
  if (pcm.byteLength === 0) throw new Error("TTS provider returned empty PCM audio");
  if (pcm.byteLength % blockAlign !== 0)
    throw new Error("TTS provider returned malformed PCM audio (incomplete frame)");

  const wav = pcm16ToWav(pcm, sampleRate, channels);
  // A plain Uint8Array over the same bytes, as before: a Buffer's slice() shares memory where a Uint8Array's copies.
  return new Uint8Array(wav.buffer, wav.byteOffset, wav.byteLength);
}

/** A line's tone for a speech server that is not OpenAI's: only the tone, since such a server may read the rest aloud. */
function buildToneInstruction(tone?: string) {
  const cue = tone?.trim();
  return cue ? `Use ${articleForWord(cue)} ${cue} tone.` : undefined;
}

/** The `instructions` for an OpenAI-style speech request, or nothing when the server is not to get any. */
export function resolveSpeechInstructions(input: {
  sendEmotion: boolean | null | undefined;
  model: string;
  speaker?: string;
  tone?: string;
}) {
  if (!ttsSendsEmotion(input.sendEmotion, input.model)) return undefined;
  return openAiModelSupportsSpeechInstructions(input.model)
    ? buildSpeechInstructions(input)
    : buildToneInstruction(input.tone);
}

export function buildSpeechInstructions(input: { speaker?: string; tone?: string; includeSpeaker?: boolean }) {
  const parts: string[] = [];
  if (input.includeSpeaker !== false && input.speaker?.trim()) {
    parts.push(`Voice the line as ${input.speaker.trim()}.`);
  }
  const tone = input.tone?.trim();
  if (tone) {
    parts.push(buildToneInstruction(tone)!);
  }
  if (parts.length === 0) return undefined;
  parts.push("Do not read speaker names, brackets, markup, or stage directions aloud.");
  return parts.join(" ");
}

/**
 * The text ElevenLabs speaks: the line's tone as a leading audio tag, only for a model that acts on tags (any other
 * reads the bracket aloud). A game expression becomes the documented tag that means it, or no tag, and a whisper to the
 * persona the documented whisper tag (#11880); any other tone is a cue written to be performed (the Roleplay speaker
 * extractor's) and is kept as written (#8619).
 */
export function buildElevenLabsTextInput(text: string, tone: string | undefined, model: string): string {
  if (!elevenLabsModelSupportsAudioTags(model)) return text;
  const cue = tone?.replace(/[\[\]\r\n]/g, "").trim();
  if (!cue) return text;
  const expression = cue.toLowerCase();
  const tag = Object.hasOwn(ELEVENLABS_AUDIO_TAG_FOR_GAME_EMOTION, expression)
    ? ELEVENLABS_AUDIO_TAG_FOR_GAME_EMOTION[expression as GameTtsEmotion]
    : expression === TTS_WHISPER_TONE
      ? "whispers"
      : cue;
  if (!tag || text.trimStart().startsWith(`[${tag}]`)) return text;
  return `[${tag}] ${text}`;
}

export function resolveTTSRequestVoice(configuredVoice: string, requestedVoice?: string | null): string {
  const trimmedRequest = requestedVoice?.trim();
  // A voice ID pasted with a space around it is still that voice.
  return trimmedRequest || configuredVoice.trim();
}

export async function fetchElevenLabsVoiceOptions(
  baseUrl: string,
  apiKey: string,
  query: Record<string, string> = {},
): Promise<VoiceOption[]> {
  const voiceOptions: VoiceOption[] = [];
  const seenPageTokens = new Set<string>();
  let nextPageToken: string | null = null;

  for (let page = 0; page < 100; page += 1) {
    const url = new URL(`${elevenLabsApiRoot(baseUrl)}/v2/voices`);
    url.searchParams.set("page_size", "100");
    url.searchParams.set("include_total_count", "false");
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }
    if (nextPageToken) {
      url.searchParams.set("next_page_token", nextPageToken);
    }

    const res = await safeFetch(url, {
      headers: elevenLabsHeaders(apiKey),
      signal: AbortSignal.timeout(10_000),
      policy: {
        allowLocal: isTtsLocalUrlsEnabled(),
        allowedProtocols: ["https:", "http:"],
        flagName: "TTS_LOCAL_URLS_ENABLED",
      },
      maxResponseBytes: 2 * 1024 * 1024,
      decodeCompressedResponse: true,
    });

    if (!res.ok) {
      const detail = readProviderErrorDetail(await res.text().catch(() => ""));
      throw new Error(`ElevenLabs voices request failed (${res.status})${detail ? `: ${detail}` : ""}`);
    }

    const data = await res.json();
    voiceOptions.push(...parseVoiceOptions(data));

    const obj = recordOrNull(data);
    const hasMore = obj?.has_more === true;
    nextPageToken = readString(obj?.next_page_token) ?? null;
    if (!hasMore || !nextPageToken) break;
    if (seenPageTokens.has(nextPageToken)) {
      throw new Error("ElevenLabs voices pagination returned a repeated page token");
    }
    seenPageTokens.add(nextPageToken);
  }

  return voiceOptions;
}

export async function fetchAllElevenLabsVoiceOptions(baseUrl: string, apiKey: string): Promise<VoiceOption[]> {
  const results = await Promise.allSettled([
    fetchElevenLabsVoiceOptions(baseUrl, apiKey),
    fetchElevenLabsVoiceOptions(baseUrl, apiKey, { voice_type: "saved" }),
  ]);
  const successfulResults = results.filter(
    (result): result is PromiseFulfilledResult<VoiceOption[]> => result.status === "fulfilled",
  );
  if (successfulResults.length === 0) {
    const errors = results
      .filter((result): result is PromiseRejectedResult => result.status === "rejected")
      .map((result) => errorMessageWithReason(result.reason, String(result.reason)));
    throw new Error(
      errors.length > 0
        ? `ElevenLabs voice discovery failed: ${[...new Set(errors)].join("; ")}`
        : "ElevenLabs voice discovery failed",
    );
  }
  return mergeVoiceOptions(successfulResults.flatMap((result) => result.value));
}

export function parseElevenLabsModelOptions(data: unknown): ModelOption[] {
  if (!Array.isArray(data)) return [];

  return data.flatMap((value) => {
    const model = recordOrNull(value);
    const id = readString(model?.model_id);
    if (!id || model?.can_do_text_to_speech !== true) return [];
    return [{ id, name: readString(model?.name) ?? id }];
  });
}

async function fetchElevenLabsModelOptions(baseUrl: string, apiKey: string): Promise<ModelOption[]> {
  const res = await safeFetch(`${elevenLabsApiRoot(baseUrl)}/v1/models`, {
    headers: elevenLabsHeaders(apiKey),
    signal: AbortSignal.timeout(10_000),
    policy: {
      allowLocal: isTtsLocalUrlsEnabled(),
      allowedProtocols: ["https:", "http:"],
      flagName: "TTS_LOCAL_URLS_ENABLED",
    },
    maxResponseBytes: 2 * 1024 * 1024,
    decodeCompressedResponse: true,
  });
  if (!res.ok) {
    const detail = readProviderErrorDetail(await res.text().catch(() => ""));
    throw new Error(`ElevenLabs models request failed (${res.status})${detail ? `: ${detail}` : ""}`);
  }
  return parseElevenLabsModelOptions(await res.json());
}

/** A service answered its speech model list with an error status. */
export class SpeechListError extends Error {
  constructor(
    service: string,
    public readonly status: number,
  ) {
    super(`${service} speech models request failed (${status})`);
  }
}

/** A speech model with its own voices, and what OpenRouter says one of its models takes. */
export type SpeechModel = ModelOption & {
  voices: string[];
  formats?: string[];
  /** Null when the model has no speed setting. */
  speed?: { min: number; max: number } | null;
};

function readNanoGptSpeechModel(model: Record<string, unknown>): SpeechModel | null {
  const id = readString(model.id);
  if (!id || recordOrNull(model.capabilities)?.text_to_speech !== true) return null;
  const voices = parseVoiceOptions(recordOrNull(model.supported_parameters)).map((voice) => voice.id);
  return voices.length > 0 ? { id, name: readString(model.name) ?? id, voices } : null;
}

/** https://openrouter.ai/docs/guides/overview/multimodal/tts#via-the-speech-models-api */
function readOpenRouterSpeechModel(model: Record<string, unknown>): SpeechModel | null {
  const id = readString(model.id);
  const part = (list: unknown, type: string) =>
    (Array.isArray(list) ? list : []).map(recordOrNull).find((entry) => entry?.type === type);
  const speech = part(model.output_modalities, "speech");
  if (!id || !speech) return null;
  // Marinara reads up to this many characters at once, so a model that takes fewer would refuse ordinary lines.
  const maxCharacters = part(model.input_modalities, "text")?.max_characters;
  if (typeof maxCharacters === "number" && maxCharacters < TTS_CHUNK_CHAR_LIMIT) return null;
  const parameters = recordOrNull(speech.supported_parameters);
  const values = (name: string) => {
    const list = recordOrNull(parameters?.[name])?.values;
    return Array.isArray(list) ? list.filter((value): value is string => !!readString(value)) : [];
  };
  const speed = recordOrNull(parameters?.speed);
  return {
    id,
    name: readString(model.name) ?? id,
    voices: values("voice"),
    formats: values("response_format"),
    speed: typeof speed?.min === "number" && typeof speed.max === "number" ? { min: speed.min, max: speed.max } : null,
  };
}

/**
 * The speech models of a service that lists them apart, each with its own voices (`listsVoicesPerModel`). NanoGPT's
 * `/models` list leaves them out (https://docs.nano-gpt.com/api-reference/endpoint/audio-models), and the `tts` filter
 * of its audio list also returns music and sound tools; a NanoGPT speech model without voices needs a recording or a
 * voice description, so it is left out. An OpenRouter model without voices speaks when none is sent.
 */
export async function fetchSpeechModels(baseUrl: string, apiKey: string): Promise<SpeechModel[]> {
  const openRouter = isOpenRouterBaseUrl(baseUrl);
  const url = openRouter
    ? openAiVoiceUrl(baseUrl, "/audio/speech/models")
    : `${nanoGptV1BaseUrl(baseUrl)}/audio-models?type=tts`;
  const res = await safeFetch(url, {
    headers: openRouter ? openAiHeaders(apiKey) : nanoGptHeaders(apiKey),
    signal: AbortSignal.timeout(10_000),
    policy: {
      allowLocal: isProviderLocalUrlsEnabled(),
      allowedProtocols: ["https:", "http:"],
      flagName: "PROVIDER_LOCAL_URLS_ENABLED",
    },
    maxResponseBytes: 5 * 1024 * 1024,
    decodeCompressedResponse: true,
  });
  if (!res.ok) throw new SpeechListError(openRouter ? "OpenRouter" : "NanoGPT", res.status);
  const data = recordOrNull(await res.json())?.data;
  const models = (Array.isArray(data) ? data : []).flatMap((value) => {
    const model = recordOrNull(value);
    return (model && (openRouter ? readOpenRouterSpeechModel(model) : readNanoGptSpeechModel(model))) ?? [];
  });
  // The model Marinara speaks with by default comes first, so it is the one offered for Voice.
  const rank = (model: ModelOption) => (model.id === TTS_SOURCE_DEFAULTS.openai.model ? 0 : 1);
  return models.sort((a, b) => rank(a) - rank(b));
}

let openRouterSpeechModels: { readAgainAt: number; models: SpeechModel[] } = { readAgainAt: 0, models: [] };

/**
 * What OpenRouter's list says about one of its speech models, or undefined when it does not name the model or was
 * never read. Every spoken line asks, so a list serves for ten minutes, and a failed read is repeated after one.
 */
export async function openRouterSpeechModel(baseUrl: string, apiKey: string, id: string) {
  if (Date.now() >= openRouterSpeechModels.readAgainAt) {
    try {
      const models = await fetchSpeechModels(baseUrl, apiKey);
      openRouterSpeechModels = { readAgainAt: Date.now() + 10 * 60_000, models };
    } catch (error) {
      openRouterSpeechModels.readAgainAt = Date.now() + 60_000;
      logger.warn(error, "[tts] Could not read OpenRouter's speech model list");
    }
  }
  return openRouterSpeechModels.models.find((model) => model.id === id);
}

/** Mistral's preset and own voices, page by page (https://docs.mistral.ai/api/endpoint/audio/voices). */
async function fetchMistralVoiceOptions(baseUrl: string, apiKey: string): Promise<VoiceOption[]> {
  const url = new URL("/v2/audio/voices?page_size=100&type=all", baseUrl);
  const voices: VoiceOption[] = [];
  for (let page = 0; page < 100; page += 1) {
    const res = await safeFetch(url, {
      headers: openAiHeaders(apiKey),
      signal: AbortSignal.timeout(10_000),
      policy: { allowLocal: false, allowedProtocols: ["https:"], flagName: "TTS_LOCAL_URLS_ENABLED" },
      maxResponseBytes: 2 * 1024 * 1024,
      decodeCompressedResponse: true,
    });
    if (!res.ok) {
      const detail = readProviderErrorDetail(await res.text().catch(() => ""));
      throw new Error(`Mistral voices request failed (${res.status})${detail ? `: ${detail}` : ""}`);
    }
    const data = recordOrNull(await res.json());
    for (const value of Array.isArray(data?.data) ? data.data : []) {
      const voice = recordOrNull(value);
      // A preset voice is named by its slug; a voice of the account has none and is named by its ID.
      const option = voice && parseVoiceOption({ ...voice, id: readString(voice.slug) ?? voice.id });
      const gender = readString(voice?.gender);
      if (option) voices.push({ ...option, ...(gender ? { labels: { gender } } : {}) });
    }
    const next = readString(data?.next_page_token);
    if (!next || next === url.searchParams.get("page_token")) break;
    url.searchParams.set("page_token", next);
  }
  return voices;
}

export async function fetchProviderModels(cfg: TTSConfig): Promise<TTSModelsResponse> {
  if (cfg.source !== "elevenlabs" || !cfg.apiKey || isNanoGptBaseUrl(configuredBaseUrl(cfg))) {
    return {
      models: ELEVENLABS_FALLBACK_MODELS.map((id) => ({ id, name: id })),
      fromProvider: false,
      source: cfg.source,
    };
  }

  const models = await fetchElevenLabsModelOptions(configuredBaseUrl(cfg), cfg.apiKey);
  return {
    models: models.length > 0 ? models : ELEVENLABS_FALLBACK_MODELS.map((id) => ({ id, name: id })),
    fromProvider: models.length > 0,
    source: cfg.source,
  };
}

export async function fetchProviderVoices(cfg: TTSConfig): Promise<TTSVoicesResponse> {
  if (cfg.source === "builtin") return builtinVoices();
  const base = configuredBaseUrl(cfg);

  if (cfg.source === "pockettts") {
    if ((await detectPocketTtsApiMode(cfg)) === "official") return fallbackVoices(cfg.source);
    const res = await safeFetch(`${pocketTtsV1BaseUrl(base)}/voices`, {
      headers: optionalBearerHeaders(cfg.apiKey),
      signal: AbortSignal.timeout(10_000),
      policy: {
        allowLocal: true,
        allowedProtocols: ["https:", "http:"],
        flagName: "TTS_LOCAL_URLS_ENABLED",
      },
      maxResponseBytes: 2 * 1024 * 1024,
    });
    if (!res.ok) return fallbackVoices(cfg.source);
    const voices = mergeVoiceOptions(parseVoiceOptions(await res.json()));
    return voices.length > 0 ? responseFromVoiceOptions(cfg.source, voices, true) : fallbackVoices(cfg.source);
  }

  if (cfg.source === "elevenlabs") {
    if (!cfg.apiKey) return fallbackVoices(cfg.source);

    if (isNanoGptBaseUrl(base)) {
      return responseFromVoiceOptions(
        cfg.source,
        NANOGPT_ELEVENLABS_VOICES.map((voice) => ({ id: voice, name: voice, category: "NanoGPT ElevenLabs" })),
        true,
      );
    }

    const voices = await fetchAllElevenLabsVoiceOptions(base, cfg.apiKey);
    return voices.length > 0 ? responseFromVoiceOptions(cfg.source, voices, true) : fallbackVoices(cfg.source);
  }

  if (cfg.source === "xai") {
    if (!cfg.apiKey) return fallbackVoices(cfg.source);
    const res = await safeFetch(`${base}/tts/voices`, {
      headers: openAiHeaders(cfg.apiKey),
      signal: AbortSignal.timeout(10_000),
      policy: {
        allowLocal: false,
        allowedProtocols: ["https:"],
        flagName: "TTS_LOCAL_URLS_ENABLED",
      },
      maxResponseBytes: 2 * 1024 * 1024,
    });
    if (!res.ok) return fallbackVoices(cfg.source);
    const voices = parseVoiceOptions(await res.json());
    return voices.length > 0 ? responseFromVoiceOptions(cfg.source, voices, true) : fallbackVoices(cfg.source);
  }

  // NanoGPT and OpenRouter have no `/audio/voices`: each speech model lists its own voices. A model they do not list
  // gets none, not OpenAI's.
  if (listsVoicesPerModel(base)) {
    const id = isNanoGptBaseUrl(base) ? normalizeNanoGptTtsModelId(cfg.model) : cfg.model.trim();
    const model = (await fetchSpeechModels(base, cfg.apiKey)).find((candidate) => candidate.id === id);
    const voices = (model?.voices ?? []).map((voice) => ({ id: voice, name: voice }));
    return responseFromVoiceOptions(cfg.source, voices, !!model);
  }

  if (isMistralBaseUrl(base)) {
    return responseFromVoiceOptions(cfg.source, await fetchMistralVoiceOptions(base, cfg.apiKey), true);
  }

  const res = await safeFetch(openAiVoiceUrl(base, "/audio/voices"), {
    headers: openAiHeaders(cfg.apiKey),
    signal: AbortSignal.timeout(10_000),
    policy: {
      allowLocal: allowLocalTtsUrl(cfg),
      allowedProtocols: ["https:", "http:"],
      flagName: "TTS_LOCAL_URLS_ENABLED",
    },
    maxResponseBytes: 2 * 1024 * 1024,
  });

  if (!res.ok) return fallbackVoices(cfg.source);

  const voices = parseVoiceOptions(await res.json());
  return voices.length > 0 ? responseFromVoiceOptions(cfg.source, voices, true) : fallbackVoices(cfg.source);
}

/** Whether the voice server the user hosts answers at all (any HTTP status counts). Built-in and cloud voices answer null. */
export async function checkVoiceServerReachable(
  cfg: TTSConfig & { connectionUnavailable?: true },
): Promise<{ reachable: boolean | null }> {
  if (cfg.connectionUnavailable || cfg.source === "builtin" || !ttsRunsLocally(cfg)) return { reachable: null };
  try {
    await safeFetch(configuredBaseUrl(cfg), {
      headers: optionalBearerHeaders(cfg.apiKey),
      signal: AbortSignal.timeout(3_000),
      policy: {
        allowLocal: allowLocalTtsUrl(cfg),
        allowedProtocols: ["https:", "http:"],
        flagName: "TTS_LOCAL_URLS_ENABLED",
      },
      maxResponseBytes: 64 * 1024,
      // Only the answer matters: a large home page is cut short, not counted as a failure.
      truncateResponseBody: true,
    });
    return { reachable: true };
  } catch (error) {
    // A policy refusal is no answer about the server: Preview names that one.
    if (isRefusedFetch(error)) return { reachable: null };
    logger.debug(error, "[tts] The voice server did not answer the reachability check");
    return { reachable: false };
  }
}
