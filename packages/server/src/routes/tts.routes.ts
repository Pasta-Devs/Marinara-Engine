import type { FastifyInstance } from "fastify";
import type { DB } from "../db/connection.js";
import { z } from "zod";
import {
  ttsConfigSchema,
  ttsSourceProfileFromConfig,
  ttsConnectionProfileFromConfig,
  ttsVoiceAssignmentInputSchema,
  ttsVoiceModeInputSchema,
  setCharacterVoiceAssignment,
  TTS_VOICE_MAX_LENGTH,
  normalizeMusicEnemyTier,
  resolveTtsRequestTimeoutMs,
  TTS_SETTINGS_KEY,
  TTS_API_KEY_MASK,
  ELEVENLABS_AUDIO_TAG_FOR_GAME_EMOTION,
  elevenLabsModelSupportsAudioTags,
  elevenLabsModelSupportsSpeed,
  normalizeElevenLabsTtsModelId,
  ttsRoleplaySpeakerExtractorResponseSchema,
  type GameTtsEmotion,
  type TTSSource,
  type TTSConfig,
  type TTSConfigResponse,
  type TTSRoleplaySpeakerExtractorResponse,
  type TTSSourceProfiles,
  type TTSModelsResponse,
  type TTSVoicesResponse,
  TTS_SOURCE_DEFAULTS,
  TTS_SOURCES,
  BUILTIN_TTS_DEFAULT_VOICE,
  ttsSourceOfConnectionId,
  ttsSourceProfileOf,
  ttsSourceSpeaksOnItsOwn,
  type RoleplaySoundSource,
} from "@marinara-engine/shared";
import { createAppSettingsStorage } from "../services/storage/app-settings.storage.js";
import { localModels } from "../services/sidecar/local-models.js";
import { TTS_EMOTION_CUE_GUIDANCE } from "../services/tts-emotion-guidance.js";
import { createConnectionsStorage } from "../services/storage/connections.storage.js";
import { encryptApiKey, decryptApiKey } from "../utils/crypto.js";
import { getChatGenerationTimeoutMs, isTtsLocalUrlsEnabled } from "../config/runtime-config.js";
import { safeFetch } from "../utils/security.js";
import { isLocalInferenceBaseUrl } from "../middleware/ip-allowlist.js";
import { detectTTSAudioMimeType, resolveTTSAudioResponseContentType } from "../services/audio/audio-content-type.js";
export { detectTTSAudioMimeType, resolveTTSAudioResponseContentType } from "../services/audio/audio-content-type.js";
import { logger, logDebugOverride } from "../lib/logger.js";
import { logRateLimited } from "../lib/log-rate-limit.js";
import { isRefusedFetch } from "../services/decision/system-one.client.js";
import { createLLMProvider } from "../services/llm/provider-registry.js";
import { resolveBaseUrl } from "../services/generation/connection-base-url.js";
import { resolveStoredChatOptions, resolveStoredMaxTokens } from "../services/generation/generation-parameters.js";
import { clampGenerationMaxOutputTokens } from "../services/generation/output-token-limits.js";
import { withAlwaysOnThinkingHeadroom } from "../services/generation/agent-generation-parameters.js";

import { AudioGenerationConfigurationError, generateAudioAsset } from "../services/audio/generative-audio.service.js";
import { findLibraryAsset } from "../services/game/asset-meaning-match.service.js";
import { pcm16ToWav } from "../utils/wav.js";

// OpenAI built-in voices used as fallback when the provider has no /audio/voices endpoint
const OPENAI_FALLBACK_VOICES = ["alloy", "ash", "coral", "echo", "fable", "nova", "onyx", "sage", "shimmer"];
const XAI_FALLBACK_VOICES = ["eve", "ara", "rex", "sal", "leo"];
const ELEVENLABS_DEFAULT_VOICES: VoiceOption[] = [
  { id: "21m00Tcm4TlvDq8ikWAM", name: "Rachel", category: "ElevenLabs default" },
  { id: "AZnzlk1XvdvUeBnXmlld", name: "Domi", category: "ElevenLabs default" },
  { id: "EXAVITQu4vr4xnSDxMaL", name: "Bella", category: "ElevenLabs default" },
  { id: "ErXwobaYiN019PkySvjV", name: "Antoni", category: "ElevenLabs default" },
  { id: "MF3mGyEYCl7XYWbV9V6O", name: "Elli", category: "ElevenLabs default" },
  { id: "TxGEqnHWrfWFTfGW9XjX", name: "Josh", category: "ElevenLabs default" },
  { id: "VR6AewLTigWG4xSOukaG", name: "Arnold", category: "ElevenLabs default" },
  { id: "pNInz6obpgDQGcFmaJgB", name: "Adam", category: "ElevenLabs default" },
  { id: "yoZ06aMxZJJ28mfd3POQ", name: "Sam", category: "ElevenLabs default" },
];
const ELEVENLABS_FALLBACK_MODELS = [
  "eleven_v4",
  "eleven_v3",
  "eleven_multilingual_v2",
  "eleven_flash_v2_5",
  "eleven_turbo_v2_5",
  "eleven_flash_v2",
];

const ELEVENLABS_NON_TTS_MODELS = new Set(["eleven_ttv_v3", "eleven_multilingual_ttv_v2"]);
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
const MAX_TTS_AUDIO_BYTES = 20 * 1024 * 1024;

const speakSchema = z.object({
  text: z.string().min(1).max(4096),
  speaker: z.string().max(120).optional(),
  tone: z.string().max(80).optional(),
  voice: z.string().max(TTS_VOICE_MAX_LENGTH).optional(),
  /** Optional audio-connection override (#5146); absent = default/legacy resolution. */
  audioConnectionId: z.string().optional(),
  /** A line read by the separate narrator voice, which goes to the narrator's own source when one is set (#9970). */
  narrator: z.boolean().optional(),
});

const roleplaySpeakerExtractorSchema = z.object({
  message: z.string().trim().min(1).max(100_000),
  group: z.string().trim().max(500).default(""),
  user: z.string().trim().max(120).default("User"),
  characters: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
  messageAuthor: z.string().trim().max(120).default(""),
  debugMode: z.boolean().default(false),
});

const extractedDialogueSchema = z.object({
  dialogue: z
    .array(
      z.object({
        speaker: z.string().trim().min(1).max(120),
        text: z.string().trim().min(1).max(100_000),
        speech: z.string().trim().min(1).max(100_000).optional(),
      }),
    )
    .max(500),
});

const gameAudioSchema = z.object({
  kind: z.enum(["sfx", "music"]),
  prompt: z.string().trim().min(1).max(4_100),
  debugMode: z.boolean().default(false),
  /** Optional audio-connection override (#5146); absent = default/legacy resolution. */
  audioConnectionId: z.string().optional(),
  /** Context-track request (#5161): a persistent composition generated ONCE
   *  per area slug or encounter tier into the scoreable music library
   *  (music/<axis>/<key>/), instead of a throwaway per-prompt clip. Music only. */
  context: z
    .object({
      axis: z.enum(["area", "tier"]),
      key: z
        .string()
        .trim()
        .min(1)
        .max(80)
        .regex(/^[a-z0-9][a-z0-9_-]*$/),
      /** Composition length; context tracks default to 120s. */
      lengthMs: z.number().int().min(10_000).max(300_000).optional(),
    })
    .optional(),
});

type VoiceOption = NonNullable<TTSVoicesResponse["voiceOptions"]>[number];
type ModelOption = TTSModelsResponse["models"][number];

/** Compatibility entry point for the existing Roleplay sound command. */
export async function generateRoleplaySoundEffect(
  db: DB,
  prompt: string,
  connectionId: string | null,
  debugMode: boolean,
  signal?: AbortSignal,
) {
  return generateAudioAsset(db, { kind: "sfx", prompt, audioConnectionId: connectionId, debugMode, signal });
}

/**
 * The clip for a Roleplay [sound] cue: a Game Assets sound effect found as Game Mode finds one (bundled, uploaded or
 * generated earlier), else a generated clip when the chat allows generation. Null when the library has none and the
 * chat uses the library only.
 */
export async function resolveRoleplaySoundCue(
  db: DB,
  description: string,
  options: {
    source: RoleplaySoundSource;
    connectionId: string | null;
    debugMode: boolean;
    signal?: AbortSignal;
  },
): Promise<{ path: string; library: boolean } | null> {
  const library = await findLibraryAsset(db, description, "sfx", { signal: options.signal });
  options.signal?.throwIfAborted();
  if (library) return { path: library.path, library: true };
  if (options.source === "library") return null;
  const generated = await generateRoleplaySoundEffect(
    db,
    description,
    options.connectionId,
    options.debugMode,
    options.signal,
  );
  return { path: generated.path, library: false };
}

// Helpers

export function buildRoleplaySpeakerExtractorPrompt(input: {
  group: string;
  user: string;
  characters: string[];
  messageAuthor?: string;
  includeEmotions: boolean;
}): string {
  const participants = input.characters.length > 0 ? input.characters.join(", ") : "the roleplay characters";
  const roleplayName = input.group || participants;
  const messageAuthorInstruction = input.messageAuthor
    ? `This response was generated for ${input.messageAuthor}. Use that exact name for dialogue not explicitly attributed to a different speaker.`
    : "";
  const emotionInstruction = input.includeEmotions
    ? `In "speech", copy the exact dialogue and insert emotional indicators directly in [brackets] before the words they affect. ${TTS_EMOTION_CUE_GUIDANCE} Preserve every original word, punctuation mark, quote, and space; only insert bracketed cues and their separating spaces. Do not otherwise add, remove, reorder, or rewrite any dialogue.`
    : 'Do not add emotional indicators. Omit the "speech" field.';

  return `You are preparing a message for text-to-speech reading from a roleplay chat between ${roleplayName} and ${input.user}, but it is possible there are other characters involved and mentioned in the message itself.

Known chat characters: ${participants}
${messageAuthorInstruction}

Extract all dialogue lines. Copy every dialogue line exactly without changing any part of it, skip all narration beats, and assign who says it. ${emotionInstruction}

Return JSON only in this exact shape:
{"dialogue":[{"speaker":"Name","text":"Exact source dialogue line"${input.includeEmotions ? ',"speech":"Exact dialogue with only inserted [indicators]"' : ""}}]}

Example input:
Dottore sighs and stands up. "I've had enough of your shenanigans," he drawls. "You're wasting my time, subject. This is your last chance to change my mind before I send you to Lab Thirteen."
A pregnant pause settles in the room.
"Skill issue," Mari chuckles, crossing her arms.

Example output:
{"dialogue":[{"speaker":"Dottore","text":"\\\"I've had enough of your shenanigans,\\\""${input.includeEmotions ? ',"speech":"[Low, steady voice, restrained irritation] \\\"I\'ve had enough of your shenanigans,\\\""' : ""}},{"speaker":"Dottore","text":"\\\"You're wasting my time, subject. This is your last chance to change my mind before I send you to Lab Thirteen.\\\""${input.includeEmotions ? ',"speech":"[Firm, controlled impatience] \\\"You\'re wasting my time, subject. [sigh] This is your last chance to change my mind before I send you to Lab Thirteen.\\\""' : ""}},{"speaker":"Mari","text":"\\\"Skill issue,\\\""${input.includeEmotions ? ',"speech":"[Dry chuckle, faint amusement] \\\"Skill issue,\\\""' : ""}}]}`;
}

export function buildRoleplaySpeakerExtractorUserPrompt(message: string): string {
  // Some Responses-compatible providers validate only input messages, not
  // system instructions, before allowing json_object response formatting.
  return `Return the extracted dialogue as a json object matching the requested schema.\n\nMessage to prepare:\n${message}`;
}

function extractJsonObject(value: string): string {
  const fenced = value.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1]?.trim();
  if (fenced) return fenced;
  const start = value.indexOf("{");
  const end = value.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Speaker extractor returned no JSON object");
  return value.slice(start, end + 1);
}

function validateAnnotatedDialogue(source: string, speech: string): string {
  let sourceCursor = 0;
  let speechCursor = 0;
  while (speechCursor < speech.length) {
    if (speech[speechCursor] === "[") {
      let indicatorEnd = -1;
      for (let cursor = speechCursor + 1; cursor <= speechCursor + 81 && cursor < speech.length; cursor++) {
        if (speech[cursor] === "\r" || speech[cursor] === "\n") break;
        if (speech[cursor] === "]") {
          indicatorEnd = cursor;
          break;
        }
      }
      if (indicatorEnd > speechCursor + 1) {
        const bracketSpan = speech.slice(speechCursor, indicatorEnd + 1);
        if (source.startsWith(bracketSpan, sourceCursor)) {
          sourceCursor += bracketSpan.length;
          speechCursor += bracketSpan.length;
        } else {
          speechCursor = indicatorEnd + 1;
          if (speech[speechCursor] === " " && source[sourceCursor] !== " ") speechCursor += 1;
        }
        continue;
      }
    }

    if (sourceCursor >= source.length || speech[speechCursor] !== source[sourceCursor]) {
      throw new Error("Speaker extractor changed dialogue while adding emotion indicators");
    }
    sourceCursor += 1;
    speechCursor += 1;
  }
  if (sourceCursor === source.length) return speech;
  throw new Error("Speaker extractor changed dialogue while adding emotion indicators");
}

/** Build an exact, ordered queue by locating extracted dialogue inside the original message. */
export function parseRoleplaySpeakerExtractorOutput(
  raw: string,
  message: string,
  includeEmotions: boolean,
): TTSRoleplaySpeakerExtractorResponse {
  const extracted = extractedDialogueSchema.parse(JSON.parse(extractJsonObject(raw)));
  const segments: TTSRoleplaySpeakerExtractorResponse["segments"] = [];
  let cursor = 0;

  for (const line of extracted.dialogue) {
    const dialogueIndex = message.indexOf(line.text, cursor);
    if (dialogueIndex < 0) {
      throw new Error(`Speaker extractor changed or could not locate a dialogue line from ${line.speaker}`);
    }

    const narration = message.slice(cursor, dialogueIndex);
    if (narration.trim()) segments.push({ kind: "narration", text: narration });
    segments.push({
      kind: "dialogue",
      speaker: line.speaker,
      text:
        includeEmotions && line.speech
          ? validateAnnotatedDialogue(line.text, line.speech)
          : message.slice(dialogueIndex, dialogueIndex + line.text.length),
    });
    cursor = dialogueIndex + line.text.length;
  }

  const trailingNarration = message.slice(cursor);
  if (trailingNarration.trim()) segments.push({ kind: "narration", text: trailingNarration });
  return ttsRoleplaySpeakerExtractorResponseSchema.parse({ segments });
}

function withoutTemperatureCustomParameter(value: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!value) return {};
  return Object.fromEntries(Object.entries(value).filter(([key]) => key.toLowerCase() !== "temperature"));
}

/** The stored config, or null when one is stored that this version cannot read. */
function readStoredConfig(raw: string | null): TTSConfig | null {
  if (!raw) return ttsConfigSchema.parse({});
  try {
    return ttsConfigSchema.parse(JSON.parse(raw));
  } catch {
    return null;
  }
}

function parseStoredConfig(raw: string | null) {
  return readStoredConfig(raw) ?? ttsConfigSchema.parse({});
}

/** The top-level voice and speech fields, copied to the profile of the source or Audio connection chosen. */
function withActiveSourceProfile(config: TTSConfig): TTSConfig {
  const connectionId = config.connectionId.trim();
  if (connectionId) {
    return {
      ...config,
      connectionProfiles: { ...config.connectionProfiles, [connectionId]: ttsConnectionProfileFromConfig(config) },
    };
  }
  return {
    ...config,
    sourceProfiles: {
      ...config.sourceProfiles,
      [config.source]: ttsSourceProfileFromConfig(config),
    },
  };
}

/** Mask every stored provider key before returning TTS configuration to the browser. */
export function maskTTSConfigForResponse(config: TTSConfig): TTSConfig {
  const configWithProfiles = withActiveSourceProfile(config);
  const sourceProfiles: TTSSourceProfiles = {};
  for (const source of TTS_SOURCES) {
    const profile = configWithProfiles.sourceProfiles[source];
    if (!profile) continue;
    sourceProfiles[source] = {
      ...profile,
      apiKey: profile.apiKey ? TTS_API_KEY_MASK : "",
    };
  }
  return {
    ...configWithProfiles,
    apiKey: configWithProfiles.apiKey ? TTS_API_KEY_MASK : "",
    sourceProfiles,
  };
}

/**
 * Preserve masked provider credentials, encrypt new keys, and keep the active
 * provider fields synchronized with its source profile.
 */
export function prepareTTSConfigForStorage(
  input: TTSConfig,
  existing: TTSConfig,
  encryptKey: (value: string) => string = encryptApiKey,
): TTSConfig {
  const existingProfiles = withActiveSourceProfile(existing).sourceProfiles;
  const sourceProfiles: TTSSourceProfiles = { ...existingProfiles };

  for (const source of TTS_SOURCES) {
    const incomingProfile = input.sourceProfiles[source];
    if (!incomingProfile) continue;
    sourceProfiles[source] = {
      ...incomingProfile,
      apiKey:
        incomingProfile.apiKey === TTS_API_KEY_MASK
          ? (existingProfiles[source]?.apiKey ?? "")
          : encryptKey(incomingProfile.apiKey),
    };
  }

  const connectionProfiles = { ...existing.connectionProfiles, ...input.connectionProfiles };
  const connectionId = input.connectionId.trim();
  if (connectionId) {
    // The connection supplies the address, key and model, so the source's own stay exactly as stored.
    return withActiveSourceProfile({
      ...input,
      source: existing.source,
      baseUrl: existing.baseUrl,
      apiKey: existing.apiKey,
      model: existing.model,
      connectionId,
      sourceProfiles,
      connectionProfiles,
    });
  }

  const apiKey =
    input.apiKey === TTS_API_KEY_MASK ? (existingProfiles[input.source]?.apiKey ?? "") : encryptKey(input.apiKey);
  const storedConfig: TTSConfig = {
    ...input,
    apiKey,
    sourceProfiles,
    connectionProfiles,
  };
  storedConfig.sourceProfiles[input.source] = ttsSourceProfileFromConfig(storedConfig);
  return storedConfig;
}

/**
 * Resolve the stored config and decrypt the API key.
 * Returns config with the plain-text key (never sent to client).
 */
async function loadConfig(storage: ReturnType<typeof createAppSettingsStorage>) {
  const raw = await storage.get(TTS_SETTINGS_KEY);
  const cfg = parseStoredConfig(raw);
  cfg.apiKey = decryptApiKey(cfg.apiKey);
  return cfg;
}

/**
 * Resolve the effective audio configuration (#5146): an audio CONNECTION —
 * the explicitly requested one, else the one chosen as the TTS card's Source
 * (#7848), else the category default — provides the identity half (source,
 * key, base URL, voice, and the sound-effect/music capability flags),
 * overlaid on the legacy TTS settings blob, which remains the knob store
 * (speed, stability, extractor settings, source profiles).
 * With no audio connection at all, behavior is exactly the legacy blob —
 * pre-migration installs keep working untouched.
 */
/**
 * Callers pass this sentinel for the TTS card's own choice: its Audio connection when one is
 * chosen, else its source settings even when audio connections exist.
 */
export const LEGACY_TTS_CONFIG_SENTINEL = "";

export const TTS_CONNECTION_UNAVAILABLE = "The Audio connection chosen for Text to Speech is missing or unavailable.";

type ResolvedAudioConfig = TTSConfig & {
  connectionName?: string;
  connectionUnavailable?: true;
  audioMusicEndpoint?: string | null;
  audioSoundEffectsEndpoint?: string | null;
  audioGenerationFormat?: string;
};

export async function resolveAudioConfig(
  storage: ReturnType<typeof createAppSettingsStorage>,
  connections: ReturnType<typeof createConnectionsStorage>,
  requestedConnectionId?: string | null,
): Promise<ResolvedAudioConfig> {
  const cfg = await loadConfig(storage);
  // A source on this device (`tts-source:`) has no connection row and speaks with its own settings. One that cannot
  // speak now, such as the built-in model with nothing downloaded or a source with no key left, is unavailable.
  const ownSource = ttsSourceOfConnectionId(requestedConnectionId);
  if (ownSource) {
    if (!ttsSourceSpeaksOnItsOwn(cfg, ownSource, localModels.voices.isDownloaded())) {
      return { ...cfg, apiKey: "", connectionUnavailable: true };
    }
    const profile = ttsSourceProfileOf(cfg, ownSource);
    return {
      ...cfg,
      ...profile,
      enabled: true,
      source: ownSource,
      // A profile's key is stored encrypted; the card's own source's key was decrypted above.
      apiKey: profile === cfg ? cfg.apiKey : decryptApiKey(profile?.apiKey ?? ""),
      baseUrl: profile?.baseUrl || TTS_SOURCE_DEFAULTS[ownSource].baseUrl,
      model: profile?.model || TTS_SOURCE_DEFAULTS[ownSource].model,
      voice: profile?.voice ?? "",
    };
  }
  const chosenConnectionId = cfg.connectionId.trim();
  let row = null;
  let explicitlyRequested = false;
  if (requestedConnectionId) {
    const candidate = await connections.getWithKey(requestedConnectionId);
    if (candidate?.provider === "audio") {
      row = candidate;
      explicitlyRequested = true;
    } else {
      logger.warn("Requested audio connection %s missing or not audio; using the default", requestedConnectionId);
    }
  }
  if (!row && chosenConnectionId) {
    const candidate = await connections.getWithKey(chosenConnectionId);
    if (candidate?.provider !== "audio") {
      // Never another connection's credentials, nor the card's own: the user chose this one.
      logger.warn("The TTS audio connection %s is missing or unavailable", chosenConnectionId);
      return { ...cfg, apiKey: "", connectionUnavailable: true };
    }
    row = candidate;
  }
  // The TTS settings card tests the blob it edits; the empty-string sentinel
  // must reach it even when a default audio connection exists.
  if (!row && requestedConnectionId === LEGACY_TTS_CONFIG_SENTINEL) return cfg;
  if (!row) row = await connections.getDefaultForAudio();
  if (!row) row = await connections.getFallbackForAudio();
  if (!row) return cfg;
  const source = (row.audioSource ?? "elevenlabs") as TTSSource;
  const resolved = {
    ...cfg,
    // An explicitly requested connection is a direct expression of intent;
    // default/fallback resolution keeps honoring the legacy master toggle so
    // an upgrade cannot silently re-enable TTS the user switched off.
    enabled: explicitlyRequested ? true : cfg.enabled,
    source,
    apiKey: row.apiKey,
    elevenLabsGameSoundEffects: row.audioSoundEffects === "true",
    elevenLabsGameMusic: row.audioMusic === "true",
    audioMusicEndpoint: row.audioMusicEndpoint,
    audioSoundEffectsEndpoint: row.audioSoundEffectsEndpoint,
    audioGenerationFormat: row.audioGenerationFormat,
    // The connection's own limit, never the settings card's: each one is set where its server is.
    requestTimeoutMs: resolveTtsRequestTimeoutMs(row.audioTimeoutMs),
    connectionName: row.name,
  };
  const connectionProfile = withActiveSourceProfile(cfg).connectionProfiles[row.id];
  if (connectionProfile) {
    // A connection with its own card profile uses only its own address, model and voices, so two
    // connections on the same adapter never borrow each other's or the source settings'.
    return {
      ...resolved,
      ...connectionProfile,
      baseUrl: row.baseUrl || TTS_SOURCE_DEFAULTS[source].baseUrl,
      voice: connectionProfile.voice || row.audioVoice || "",
      model: row.model || TTS_SOURCE_DEFAULTS[source].model,
    };
  }
  // Blank row fields fall back per the ROW's source. The blob's top-level
  // fields belong to its own active source — inheriting them would leak
  // cross-source values (e.g. the schema-default voice "alloy" into an
  // ElevenLabs row, defeating the missing-voice guard downstream).
  const profile =
    source === cfg.source && !chosenConnectionId ? cfg : withActiveSourceProfile(cfg).sourceProfiles[source];
  return {
    ...resolved,
    baseUrl: row.baseUrl || profile?.baseUrl || TTS_SOURCE_DEFAULTS[source].baseUrl,
    voice: row.audioVoice || profile?.voice || "",
    model: row.model || profile?.model || TTS_SOURCE_DEFAULTS[source].model,
  };
}

/**
 * The narrator's own source (#9970), resolved, or null while narration reads with the main source: none is set, the
 * separate narrator voice is off, the chosen source is gone, or it is ElevenLabs with no voice to read with.
 */
async function resolveNarratorSource(
  storage: ReturnType<typeof createAppSettingsStorage>,
  connections: ReturnType<typeof createConnectionsStorage>,
  config: TTSConfig,
): Promise<ResolvedAudioConfig | null> {
  const id = config.narratorVoiceEnabled ? config.narratorSource.trim() : "";
  if (!id) return null;
  // resolveAudioConfig answers a missing row with another connection, so a deleted narrator row stops here.
  const exists = !!ttsSourceOfConnectionId(id) || (await connections.getById(id))?.provider === "audio";
  const narrator = exists ? await resolveAudioConfig(storage, connections, id) : null;
  const voiced = narrator?.source !== "elevenlabs" || !!(config.narratorSourceVoice || narrator.voice);
  if (narrator && !narrator.connectionUnavailable && voiced) return narrator;
  // Every narration line asks again, so this is reported once a minute, not once a line.
  logRateLimited(
    "warn",
    `tts-narrator-source:${id}`,
    { connectionId: id },
    "The narrator's voice source is missing, unavailable or has no voice; narrating with the main source",
  );
  return null;
}

/** The TTS card's Audio connection for display: its adapter, address and model, never its key. */
async function readChosenConnectionIdentity(
  connections: ReturnType<typeof createConnectionsStorage>,
  connectionId: string,
): Promise<Pick<TTSConfig, "source" | "baseUrl" | "model"> | null> {
  if (!connectionId) return null;
  const row = await connections.getById(connectionId);
  if (row?.provider !== "audio" || row.profileImportReviewRequired === "true") return null;
  const source = (row.audioSource ?? "elevenlabs") as TTSSource;
  return {
    source,
    baseUrl: row.baseUrl || TTS_SOURCE_DEFAULTS[source].baseUrl,
    model: row.model || TTS_SOURCE_DEFAULTS[source].model,
  };
}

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

function fallbackVoices(source: TTSSource): TTSVoicesResponse {
  if (source === "builtin") return builtinVoices();
  if (source === "elevenlabs") {
    return responseFromVoiceOptions(source, ELEVENLABS_DEFAULT_VOICES, false);
  }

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

function configuredBaseUrl(cfg: Pick<TTSConfig, "source" | "baseUrl">) {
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
function allowLocalTtsUrl(cfg: TTSConfig) {
  return cfg.source === "pockettts" || cfg.source === "openai" || isTtsLocalUrlsEnabled();
}

/** An OpenAI-compatible speech address on this computer answers like a custom chat address does. */
function allowLoopbackTtsUrl(cfg: TTSConfig) {
  return cfg.source === "openai";
}

function elevenLabsApiRoot(baseUrl: string) {
  return baseUrl.replace(/\/v\d+$/, "");
}

function isNanoGptBaseUrl(baseUrl: string) {
  try {
    const hostname = new URL(baseUrl).hostname.toLowerCase();
    return hostname === "nano-gpt.com" || hostname.endsWith(".nano-gpt.com");
  } catch {
    return baseUrl.toLowerCase().includes("nano-gpt.com");
  }
}

function nanoGptApiRoot(baseUrl: string) {
  return baseUrl.replace(/\/v\d+$/, "");
}

function nanoGptV1BaseUrl(baseUrl: string) {
  const root = nanoGptApiRoot(baseUrl);
  return root.endsWith("/v1") ? root : `${root}/v1`;
}

/**
 * A request URL on an OpenAI-compatible voice server (#10193). Its address may be the API root (`…/v1`) or the whole
 * `/audio/speech` endpoint: that ending comes off, `path` goes on, and the query string stays. So `/audio/speech`
 * gives a whole endpoint back as typed, and the voice and model lists ask the same server.
 */
export function openAiVoiceUrl(address: string, path: string): string {
  const queryAt = address.search(/[?#]/u);
  const root = queryAt < 0 ? address : address.slice(0, queryAt);
  const query = queryAt < 0 ? "" : address.slice(queryAt);
  // A loop, not /\/+$/: that regex backtracks quadratically on a long run of slashes (CodeQL js/polynomial-redos).
  let end = root.length;
  while (end > 0 && root.charCodeAt(end - 1) === 47) end--;
  return `${root.slice(0, end).replace(/\/audio\/speech$/iu, "")}${path}${query}`;
}

function pocketTtsV1BaseUrl(baseUrl: string) {
  return baseUrl.endsWith("/v1") ? baseUrl : `${baseUrl}/v1`;
}

type PocketTtsApiMode = "official" | "openai";
const pocketTtsApiModeCache = new Map<string, Promise<PocketTtsApiMode>>();

export function resolvePocketTtsApiMode(openApi: unknown): PocketTtsApiMode {
  const paths = asObject(asObject(openApi)?.["paths"]);
  return paths?.["/tts"] ? "official" : "openai";
}

export function buildOfficialPocketTtsForm(text: string, voice: string): FormData {
  const form = new FormData();
  form.append("text", text);
  if (voice) form.append("voice_url", voice);
  return form;
}

async function detectPocketTtsApiMode(cfg: TTSConfig): Promise<PocketTtsApiMode> {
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

function clearPocketTtsApiModeCache(cfg: TTSConfig): void {
  if (cfg.source !== "pockettts") return;
  pocketTtsApiModeCache.delete(configuredBaseUrl(cfg));
}

function normalizeNanoGptTtsModelId(model: string) {
  const trimmed = model.trim();
  return NANOGPT_TTS_MODEL_ALIASES[trimmed.toLowerCase()] ?? trimmed;
}

function clampElevenLabsSpeed(speed: number) {
  return Math.min(1.2, Math.max(0.7, Number.isFinite(speed) ? speed : 1));
}

function clampXaiSpeed(speed: number) {
  return Math.min(1.5, Math.max(0.7, Number.isFinite(speed) ? speed : 1));
}

function isNanoGptElevenLabsModel(model: string) {
  return /^elevenlabs[-_]/i.test(model.trim());
}

function readString(value: unknown) {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function readLabels(value: unknown): Record<string, string | number | boolean | null> | null {
  const obj = asObject(value);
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

  const obj = asObject(value);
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
        const obj = asObject(data);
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

function elevenLabsHeaders(apiKey: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers["xi-api-key"] = apiKey;
  return headers;
}

function openAiHeaders(apiKey: string) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
  return headers;
}

function nanoGptHeaders(apiKey: string) {
  const headers = openAiHeaders(apiKey);
  if (apiKey) headers["x-api-key"] = apiKey;
  return headers;
}

function optionalBearerHeaders(apiKey: string) {
  const headers: Record<string, string> = {};
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
  return headers;
}

/** Auth headers for a source's model list: the same key headers /tts/speak sends. */
export function ttsCatalogHeaders(source: string, apiKey: string): Record<string, string> {
  if (source === "elevenlabs") return elevenLabsHeaders(apiKey);
  return source === "nanogpt" ? nanoGptHeaders(apiKey) : openAiHeaders(apiKey);
}

function openAiModelSupportsSpeechInstructions(model: string) {
  return /^gpt-4o/i.test(model.trim());
}

function articleForWord(value: string) {
  return /^[aeiou]/i.test(value.trim()) ? "an" : "a";
}

function readProviderErrorDetail(body: string): string {
  if (!body.trim()) return "";

  try {
    const data = JSON.parse(body) as Record<string, unknown>;
    const directDetail = readString(data.detail);
    const error = asObject(data.error);
    const detail = asObject(data.detail);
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

function buildSpeechInstructions(input: { speaker?: string; tone?: string; includeSpeaker?: boolean }) {
  const parts: string[] = [];
  if (input.includeSpeaker !== false && input.speaker?.trim()) {
    parts.push(`Voice the line as ${input.speaker.trim()}.`);
  }
  const tone = input.tone?.trim();
  if (tone) {
    parts.push(`Use ${articleForWord(tone)} ${tone} tone.`);
  }
  if (parts.length === 0) return undefined;
  parts.push("Do not read speaker names, brackets, markup, or stage directions aloud.");
  return parts.join(" ");
}

/**
 * The text ElevenLabs speaks: the line's tone as a leading audio tag, only for a model that acts on tags (any other
 * reads the bracket aloud). A game expression becomes the documented tag that means it, or no tag; any other tone is a
 * cue written to be performed (the Roleplay speaker extractor's) and is kept as written (#8619).
 */
export function buildElevenLabsTextInput(text: string, tone: string | undefined, model: string): string {
  if (!elevenLabsModelSupportsAudioTags(model)) return text;
  const cue = tone?.replace(/[\[\]\r\n]/g, "").trim();
  if (!cue) return text;
  const expression = cue.toLowerCase();
  const tag = Object.hasOwn(ELEVENLABS_AUDIO_TAG_FOR_GAME_EMOTION, expression)
    ? ELEVENLABS_AUDIO_TAG_FOR_GAME_EMOTION[expression as GameTtsEmotion]
    : cue;
  if (!tag || text.trimStart().startsWith(`[${tag}]`)) return text;
  return `[${tag}] ${text}`;
}

export function resolveTTSRequestVoice(configuredVoice: string, requestedVoice?: string | null): string {
  const trimmedRequest = requestedVoice?.trim();
  return trimmedRequest || configuredVoice;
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

    const obj = asObject(data);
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
      .map((result) => (result.reason instanceof Error ? result.reason.message : String(result.reason)));
    throw new Error(
      errors.length > 0
        ? `ElevenLabs voice discovery failed: ${errors.join("; ")}`
        : "ElevenLabs voice discovery failed",
    );
  }
  return mergeVoiceOptions(successfulResults.flatMap((result) => result.value));
}

export function parseElevenLabsModelOptions(data: unknown): ModelOption[] {
  if (!Array.isArray(data)) return [];

  return data.flatMap((value) => {
    const model = asObject(value);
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

async function fetchProviderVoices(cfg: TTSConfig): Promise<TTSVoicesResponse> {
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

  const res = await safeFetch(openAiVoiceUrl(base, "/audio/voices"), {
    headers: openAiHeaders(cfg.apiKey),
    signal: AbortSignal.timeout(10_000),
    policy: {
      allowLocal: allowLocalTtsUrl(cfg),
      allowLoopback: allowLoopbackTtsUrl(cfg),
      allowedProtocols: ["https:", "http:"],
      flagName: "TTS_LOCAL_URLS_ENABLED",
    },
    maxResponseBytes: 2 * 1024 * 1024,
  });

  if (!res.ok) return fallbackVoices(cfg.source);

  const voices = parseVoiceOptions(await res.json());
  return voices.length > 0 ? responseFromVoiceOptions(cfg.source, voices, true) : fallbackVoices(cfg.source);
}

// Routes

export async function ttsRoutes(app: FastifyInstance) {
  const storage = createAppSettingsStorage(app.db);
  const connections = createConnectionsStorage(app.db);
  // Config saves read the stored settings and write them back. Storage can hold a write
  // (for example behind another request's transaction), so a save that read before
  // another one landed would overwrite it. Run them one at a time instead.
  // ponytail: in-process only, which covers the store's single writer process; any new
  // read-modify-write of TTS_SETTINGS_KEY must go through this chain too.
  let configWrites: Promise<unknown> = Promise.resolve();
  const withConfigWriteLock = <T>(write: () => Promise<T>): Promise<T> => {
    const run = configWrites.then(write);
    configWrites = run.catch(() => undefined);
    return run;
  };

  /**
   * GET /api/tts/config
   * Returns TTS config with the API key masked.
   */
  app.get("/config", async () => {
    const raw = await storage.get(TTS_SETTINGS_KEY);
    const cfg = parseStoredConfig(raw);
    // With an Audio connection chosen, every reader sees the adapter, address and model it speaks with.
    const identity = await readChosenConnectionIdentity(connections, cfg.connectionId.trim());
    // Readers key the narrator's clips by its source's identity, and leave narration to the main source without one.
    const narrator = await resolveNarratorSource(storage, connections, cfg);
    const view = { ...maskTTSConfigForResponse(cfg), ...identity };
    return {
      ...view,
      local: ttsRunsLocally(view),
      narratorSourceIdentity: narrator && {
        source: narrator.source,
        baseUrl: narrator.baseUrl,
        model: narrator.model,
        voice: narrator.voice,
      },
    } satisfies TTSConfigResponse;
  });

  /**
   * PUT /api/tts/config
   * Saves TTS config. Encrypts the API key before storage.
   * If apiKey equals the mask, the existing key is kept unchanged.
   */
  app.put("/config", async (req, reply) => {
    const input = ttsConfigSchema.parse(req.body);
    await withConfigWriteLock(async () => {
      const existing = parseStoredConfig(await storage.get(TTS_SETTINGS_KEY));
      const storedConfig = prepareTTSConfigForStorage(input, existing);
      clearPocketTtsApiModeCache(existing);
      clearPocketTtsApiModeCache(storedConfig);
      await storage.set(TTS_SETTINGS_KEY, JSON.stringify(storedConfig));
    });
    return reply.status(204).send();
  });

  // Changes part of the stored settings and leaves everything else as stored. False when they cannot be read.
  const updateStoredConfig = (change: (config: TTSConfig) => TTSConfig) =>
    withConfigWriteLock(async () => {
      const existing = readStoredConfig(await storage.get(TTS_SETTINGS_KEY));
      // Settings this version cannot read (a newer version's, or edited by hand) stay as stored, not replaced by defaults.
      if (!existing) return false;
      // Keys stay exactly as stored (already encrypted); the active source profile mirrors the change, as on PUT /config.
      await storage.set(TTS_SETTINGS_KEY, JSON.stringify(withActiveSourceProfile(change(existing))));
      return true;
    });
  const UNREADABLE_SETTINGS = { error: "The saved Text to Speech settings could not be read." };

  /**
   * PUT /api/tts/config/voice-assignment
   * Sets or clears one character's voice and leaves every other setting as stored,
   * so a voice picked in the Character Editor cannot undo a newer settings save.
   */
  app.put("/config/voice-assignment", async (req, reply) => {
    const { characterId, characterName, voice } = ttsVoiceAssignmentInputSchema.parse(req.body);
    const saved = await updateStoredConfig((existing) => ({
      ...existing,
      voiceAssignments: setCharacterVoiceAssignment(existing.voiceAssignments, { characterId, characterName }, voice),
    }));
    if (!saved) return reply.status(409).send(UNREADABLE_SETTINGS);
    return reply.status(204).send();
  });

  /**
   * PUT /api/tts/config/voice-mode
   * Switches between one shared voice and a voice per character and leaves every other setting
   * as stored, so the Character Editor's "Use a voice per character" cannot undo a newer save.
   */
  app.put("/config/voice-mode", async (req, reply) => {
    const { voiceMode } = ttsVoiceModeInputSchema.parse(req.body);
    const saved = await updateStoredConfig((existing) => ({ ...existing, voiceMode }));
    if (!saved) return reply.status(409).send(UNREADABLE_SETTINGS);
    return reply.status(204).send();
  });

  /**
   * GET /api/tts/voices
   * Fetches available voices from the configured provider.
   */
  app.get("/voices", async (req, reply) => {
    const { connectionId } = (req.query ?? {}) as { connectionId?: string };
    // Without an explicit connection this endpoint serves the TTS settings
    // card — resolving the default audio connection here would show the card
    // voices for a source it is not configuring.
    const cfg = await resolveAudioConfig(storage, connections, connectionId || LEGACY_TTS_CONFIG_SENTINEL);
    if (cfg.connectionUnavailable) return reply.status(409).send({ error: TTS_CONNECTION_UNAVAILABLE });

    try {
      return await fetchProviderVoices(cfg);
    } catch (error) {
      logger.warn(error, "TTS voice discovery failed for source %s", cfg.source);
      if (cfg.source === "elevenlabs" && cfg.apiKey) {
        return reply.status(502).send({
          error: "Could not load ElevenLabs voices. Check the connection and try again.",
          detail: error instanceof Error ? error.message : "Unknown provider error",
        });
      }
      return fallbackVoices(cfg.source);
    }
  });

  /**
   * GET /api/tts/reachable
   * Whether the voice server the user hosts answers at all (any HTTP status counts), so Connections can say
   * "Unreachable" on its row instead of "In use" (QC panel 8 V-54). Built-in and cloud voices answer null.
   */
  app.get("/reachable", async () => {
    const cfg = await resolveAudioConfig(storage, connections, LEGACY_TTS_CONFIG_SENTINEL);
    if (cfg.connectionUnavailable || cfg.source === "builtin" || !ttsRunsLocally(cfg)) return { reachable: null };
    try {
      await safeFetch(configuredBaseUrl(cfg), {
        headers: optionalBearerHeaders(cfg.apiKey),
        signal: AbortSignal.timeout(3_000),
        policy: {
          allowLocal: allowLocalTtsUrl(cfg),
          allowLoopback: allowLoopbackTtsUrl(cfg),
          allowedProtocols: ["https:", "http:"],
          flagName: "TTS_LOCAL_URLS_ENABLED",
        },
        maxResponseBytes: 64 * 1024,
      });
      return { reachable: true };
    } catch (error) {
      // A policy refusal is no answer about the server: Preview names that one.
      if (isRefusedFetch(error)) return { reachable: null };
      return { reachable: false, error: error instanceof Error ? error.message : String(error) };
    }
  });

  /**
   * GET /api/tts/models
   * Fetches text-to-speech-capable models from ElevenLabs.
   */
  app.get("/models", async (req, reply) => {
    const { connectionId } = (req.query ?? {}) as { connectionId?: string };
    const cfg = await resolveAudioConfig(storage, connections, connectionId || LEGACY_TTS_CONFIG_SENTINEL);
    if (cfg.connectionUnavailable) return reply.status(409).send({ error: TTS_CONNECTION_UNAVAILABLE });

    try {
      return await fetchProviderModels(cfg);
    } catch (error) {
      logger.warn(error, "TTS model discovery failed for source %s", cfg.source);
      return reply.status(502).send({
        error: "Could not load ElevenLabs models. Check the connection and try again.",
        detail: error instanceof Error ? error.message : "Unknown provider error",
      });
    }
  });

  /**
   * POST /api/tts/roleplay-speaker-extractor
   * Uses one isolated LLM call to classify the newest Roleplay message for ordered TTS playback.
   */
  app.post("/roleplay-speaker-extractor", async (req, reply) => {
    const input = roleplaySpeakerExtractorSchema.parse(req.body);
    const cfg = await loadConfig(storage);
    if (!cfg.roleplaySpeakerExtractorEnabled) {
      return reply.status(400).send({ error: "Roleplay speaker extractor is not enabled" });
    }

    const configuredConnectionId = cfg.roleplaySpeakerExtractorConnectionId.trim();
    const connection = configuredConnectionId
      ? await connections.getWithKey(configuredConnectionId)
      : await connections.getDefaultForAgents();
    if (!connection) {
      return reply.status(400).send({
        error: configuredConnectionId
          ? "The selected Roleplay speaker extractor connection is unavailable"
          : "No default agent connection is configured for Roleplay speaker extractor",
      });
    }
    if (
      connection.provider === "image_generation" ||
      connection.provider === "video_generation" ||
      connection.provider === "audio"
    ) {
      return reply.status(400).send({ error: "Roleplay speaker extractor requires a language-model connection" });
    }

    const baseUrl = resolveBaseUrl(connection);
    if (!baseUrl || !connection.model.trim()) {
      return reply.status(400).send({ error: "Roleplay speaker extractor connection has no usable model or Base URL" });
    }

    const includeEmotions = cfg.roleplaySpeakerExtractorEmotionsEnabled;
    const systemPrompt = buildRoleplaySpeakerExtractorPrompt({
      group: input.group,
      user: input.user || "User",
      characters: input.characters,
      messageAuthor: input.messageAuthor,
      includeEmotions,
    });
    const userPrompt = buildRoleplaySpeakerExtractorUserPrompt(input.message);
    logDebugOverride(input.debugMode, "[debug/tts/speaker-extractor] system prompt:\n%s", systemPrompt);
    logDebugOverride(input.debugMode, "[debug/tts/speaker-extractor] user prompt:\n%s", userPrompt);

    const storedOptions = resolveStoredChatOptions(connection.defaultParameters, connection.provider, connection.model);
    const maxTokens = withAlwaysOnThinkingHeadroom({
      provider: connection.provider,
      model: connection.model,
      maxTokens: clampGenerationMaxOutputTokens({
        provider: connection.provider,
        model: connection.model,
        maxTokens: resolveStoredMaxTokens(connection.defaultParameters, 8192),
        maxTokensOverride: connection.maxTokensOverride,
      }),
      reasoningEffort: storedOptions.reasoningEffort,
      maxTokensOverride: connection.maxTokensOverride,
    });
    const provider = createLLMProvider(
      connection.provider,
      baseUrl,
      connection.apiKey,
      connection.maxContext,
      connection.openrouterProvider,
      connection.maxTokensOverride,
      connection.claudeFastMode === "true",
      connection.treatAsLocalEndpoint === "true",
      undefined,
      connection.id,
    );

    try {
      const {
        temperature: _storedTemperature,
        customParameters,
        enabledParameters,
        ...connectionOptions
      } = storedOptions;
      const result = await provider.chatComplete(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        {
          ...connectionOptions,
          model: connection.model,
          maxTokens,
          maxContext: connection.maxContext,
          customParameters: withoutTemperatureCustomParameter(customParameters),
          enabledParameters: {
            ...enabledParameters,
            temperature: false,
            maxTokens: true,
          },
          enableCaching: connection.enableCaching === "true",
          anthropicExtendedCacheTtl: connection.anthropicExtendedCacheTtl === "true",
          cachingAtDepth: Number(connection.cachingAtDepth) || 5,
          responseFormat: { type: "json_object" },
          debugMode: input.debugMode,
          signal: AbortSignal.timeout(getChatGenerationTimeoutMs()),
        },
      );
      const raw = result.content?.trim() ?? "";
      logDebugOverride(input.debugMode, "[debug/tts/speaker-extractor] raw response:\n%s", raw);
      if (!raw) throw new Error("Speaker extractor returned an empty response");
      return parseRoleplaySpeakerExtractorOutput(raw, input.message, includeEmotions);
    } catch (error) {
      logger.warn(error, "Roleplay speaker extractor failed with connection %s", connection.id);
      return reply.status(502).send({
        error: "Roleplay speaker extractor failed",
        detail: error instanceof Error ? error.message : "Unknown provider error",
      });
    }
  });

  /**
   * POST /api/tts/game-audio
   * Generates and caches scene-specific Game Mode music or sound effects.
   */
  app.post("/game-audio", async (req, reply) => {
    const { kind, prompt, audioConnectionId, context, debugMode } = gameAudioSchema.parse(req.body);
    if (context && kind !== "music") {
      return reply.status(400).send({ error: "Context tracks are music only" });
    }
    if (kind === "music" && !context) {
      // The per-prompt 30-second music path is retired (#5161); leaving it
      // reachable would let stray callers keep filling music/generated/ with
      // clips nothing selects.
      return reply.status(400).send({ error: "Music generation requires a context key (area or tier)" });
    }
    if (context?.axis === "tier") {
      // Aliases (elite, legendary, …) are accepted but the STORED key must be
      // canonical — a music/tier/elite/ folder would be a paid composition the
      // scorer can never select.
      const canonicalTier = normalizeMusicEnemyTier(context.key);
      if (!canonicalTier) {
        return reply.status(400).send({ error: `Unknown encounter tier "${context.key}"` });
      }
      context.key = canonicalTier;
    }
    try {
      return await generateAudioAsset(app.db, { kind, prompt, audioConnectionId, context, debugMode });
    } catch (error) {
      if (error instanceof AudioGenerationConfigurationError) {
        return reply.status(error.statusCode).send({ error: error.message });
      }
      logger.error(error, "Game %s audio generation failed", kind);
      return reply.status(502).send({
        error: `Game ${kind} audio generation failed`,
        detail: error instanceof Error ? error.message : "Unknown provider error",
      });
    }
  });

  /**
   * POST /api/tts/speak
   * Proxies a TTS request to the configured provider and streams the audio back.
   */
  app.post("/speak", async (req, reply) => {
    const { text, speaker, tone, voice, audioConnectionId, narrator } = speakSchema.parse(req.body);

    const mainCfg = await resolveAudioConfig(storage, connections, audioConnectionId);

    if (!mainCfg.enabled) {
      return reply.status(400).send({ error: "TTS is not enabled" });
    }

    // Narration goes to the narrator's own source with its own voice; without one it reads as before.
    const narratorCfg = narrator ? await resolveNarratorSource(storage, connections, mainCfg) : null;
    const cfg = narratorCfg ?? mainCfg;

    if (cfg.connectionUnavailable) {
      return reply.status(409).send({ error: TTS_CONNECTION_UNAVAILABLE });
    }

    if (cfg.source === "elevenlabs" && !cfg.apiKey) {
      return reply.status(400).send({ error: "ElevenLabs API key is not configured" });
    }

    if (cfg.source === "xai" && !cfg.apiKey) {
      return reply.status(400).send({ error: "xAI API key is not configured" });
    }

    const requestVoice = resolveTTSRequestVoice(cfg.voice, narratorCfg ? mainCfg.narratorSourceVoice : voice);

    // The built-in voice model runs inside Marinara: no address, key or request to a server.
    if (cfg.source === "builtin") {
      try {
        const audio = await localModels.voices.speak(
          text,
          requestVoice || BUILTIN_TTS_DEFAULT_VOICE[localModels.voices.getActiveModel() ?? "kokoro-82m"],
          cfg.speed,
        );
        reply.header("Content-Type", "audio/wav");
        reply.header("Content-Length", String(audio.byteLength));
        return reply.send(audio);
      } catch (error) {
        return reply.status(502).send({ error: error instanceof Error ? error.message : String(error) });
      }
    }

    if (cfg.source === "elevenlabs" && !requestVoice) {
      return reply.status(400).send({ error: "ElevenLabs voice is not selected" });
    }

    const base = configuredBaseUrl(cfg);
    const useNanoGptSpeech = isNanoGptBaseUrl(base);
    const usePocketTtsSpeech = cfg.source === "pockettts";
    const pocketTtsApiMode = usePocketTtsSpeech ? await detectPocketTtsApiMode(cfg) : null;
    const useOfficialPocketTtsSpeech = pocketTtsApiMode === "official";
    const useXaiSpeech = cfg.source === "xai";
    const configuredModel = (cfg.model || TTS_SOURCE_DEFAULTS[cfg.source].model).trim();
    const model = useNanoGptSpeech
      ? normalizeNanoGptTtsModelId(configuredModel)
      : cfg.source === "elevenlabs"
        ? normalizeElevenLabsTtsModelId(configuredModel)
        : configuredModel;
    const normalizedModel = model.toLowerCase();
    const nanoGptElevenLabsModel = useNanoGptSpeech && isNanoGptElevenLabsModel(model);
    if (cfg.source === "elevenlabs" && ELEVENLABS_NON_TTS_MODELS.has(normalizedModel)) {
      return reply.status(400).send({
        error: `ElevenLabs model "${model}" cannot generate text-to-speech`,
        detail: `That model is for Text to Voice / voice design. Use "eleven_v4" for Eleven v4 speech, "eleven_v3" for Eleven v3, or "eleven_multilingual_v2", "eleven_flash_v2_5", or "eleven_turbo_v2_5" for regular TTS.`,
      });
    }

    const audioFormat = cfg.source === "elevenlabs" || useXaiSpeech ? "mp3" : (cfg.audioFormat ?? "mp3");
    const includeSpeed = useXaiSpeech
      ? true
      : useNanoGptSpeech
        ? !nanoGptElevenLabsModel
        : cfg.source === "elevenlabs"
          ? elevenLabsModelSupportsSpeed(model)
          : true;
    const elevenLabsSpeed = clampElevenLabsSpeed(cfg.speed);
    const xaiSpeed = clampXaiSpeed(cfg.speed);
    const url = useNanoGptSpeech
      ? `${nanoGptV1BaseUrl(base)}/audio/speech`
      : usePocketTtsSpeech
        ? useOfficialPocketTtsSpeech
          ? `${base}/tts`
          : `${pocketTtsV1BaseUrl(base)}/audio/speech`
        : useXaiSpeech
          ? `${base}/tts`
          : cfg.source === "elevenlabs"
            ? `${elevenLabsApiRoot(base)}/v1/text-to-speech/${encodeURIComponent(requestVoice)}?output_format=mp3_44100_128`
            : openAiVoiceUrl(base, "/audio/speech");
    const providerText =
      cfg.source === "elevenlabs" || nanoGptElevenLabsModel ? buildElevenLabsTextInput(text, tone, model) : text;
    const elevenLabsLanguageCode = cfg.elevenLabsLanguageCode?.trim();
    const includeSpeakerInstructions = cfg.source !== "elevenlabs";
    const speechInstructions = useNanoGptSpeech
      ? !nanoGptElevenLabsModel && openAiModelSupportsSpeechInstructions(model)
        ? buildSpeechInstructions({ speaker, tone, includeSpeaker: includeSpeakerInstructions })
        : undefined
      : cfg.source === "openai" && openAiModelSupportsSpeechInstructions(model)
        ? buildSpeechInstructions({ speaker, tone })
        : undefined;
    const pocketTtsForm = useOfficialPocketTtsSpeech ? buildOfficialPocketTtsForm(providerText, requestVoice) : null;

    let providerRes: Response;
    try {
      providerRes = await safeFetch(url, {
        method: "POST",
        headers: useNanoGptSpeech
          ? nanoGptHeaders(cfg.apiKey)
          : useXaiSpeech
            ? openAiHeaders(cfg.apiKey)
            : cfg.source === "elevenlabs"
              ? elevenLabsHeaders(cfg.apiKey)
              : useOfficialPocketTtsSpeech
                ? optionalBearerHeaders(cfg.apiKey)
                : openAiHeaders(cfg.apiKey),
        body: useNanoGptSpeech
          ? JSON.stringify({
              model,
              input: providerText,
              voice: requestVoice || "alloy",
              ...(includeSpeed ? { speed: cfg.speed } : {}),
              response_format: audioFormat,
              ...(speechInstructions ? { instructions: speechInstructions } : {}),
            })
          : useXaiSpeech
            ? JSON.stringify({
                text: providerText,
                voice_id: requestVoice || "eve",
                language: "auto",
                output_format: {
                  codec: audioFormat,
                  sample_rate: audioFormat === "mp3" ? 44_100 : 24_000,
                  ...(audioFormat === "mp3" ? { bit_rate: 128_000 } : {}),
                },
                ...(includeSpeed ? { speed: xaiSpeed } : {}),
              })
            : cfg.source === "elevenlabs"
              ? JSON.stringify({
                  text: providerText,
                  model_id: model,
                  ...(elevenLabsLanguageCode ? { language_code: elevenLabsLanguageCode } : {}),
                  voice_settings: {
                    stability: cfg.elevenLabsStability,
                    ...(includeSpeed ? { speed: elevenLabsSpeed } : {}),
                  },
                })
              : useOfficialPocketTtsSpeech
                ? pocketTtsForm
                : JSON.stringify({
                    model,
                    input: providerText,
                    voice: requestVoice || (usePocketTtsSpeech ? "alba" : ""),
                    ...(includeSpeed ? { speed: cfg.speed } : {}),
                    response_format: audioFormat,
                    ...(speechInstructions ? { instructions: speechInstructions } : {}),
                  }),
        signal: AbortSignal.timeout(cfg.requestTimeoutMs),
        // undici otherwise stops waiting after 300 s, whatever the limit above says.
        agentOptions: { headersTimeout: cfg.requestTimeoutMs, bodyTimeout: cfg.requestTimeoutMs },
        policy: {
          allowLocal: allowLocalTtsUrl(cfg),
          allowLoopback: allowLoopbackTtsUrl(cfg),
          allowedProtocols: ["https:", "http:"],
          flagName: "TTS_LOCAL_URLS_ENABLED",
        },
        maxResponseBytes: MAX_TTS_AUDIO_BYTES,
        decodeCompressedResponse: cfg.source === "elevenlabs",
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "TimeoutError") {
        const timeoutSeconds = cfg.requestTimeoutMs / 1000;
        const setting = cfg.connectionName
          ? `the "${cfg.connectionName}" audio connection`
          : "Connections > Text to Speech";
        logger.warn("TTS request timed out after %d s. Raise Request timeout in %s.", timeoutSeconds, setting);
        // The client words this for the user from the code; `error` stays as before for anything else reading it.
        return reply.status(502).send({
          error: "TTS request timed out",
          code: "tts_timeout",
          timeoutSeconds,
          connectionName: cfg.connectionName ?? null,
        });
      }
      req.log.error(err, "TTS provider request failed");
      return reply.status(502).send({ error: isRefusedFetch(err) ? err.message : "TTS provider unreachable" });
    }

    if (!providerRes.ok) {
      const body = await providerRes.text().catch(() => "");
      return reply
        .status(502)
        .send({ error: `TTS provider returned ${providerRes.status}`, detail: readProviderErrorDetail(body) });
    }

    const contentType = providerRes.headers.get("content-type");
    let audioBuffer: ArrayBufferLike;
    try {
      audioBuffer = await providerRes.arrayBuffer();
    } catch (error: unknown) {
      logger.error(error, "Failed to read TTS provider response body");
      return reply.status(502).send({ error: "TTS provider response could not be read" });
    }

    const providerAudio = new Uint8Array(audioBuffer);
    const declaredMime = contentType?.split(";", 1)[0]?.trim().toLowerCase();
    const isRawPcm =
      declaredMime === "audio/pcm" ||
      (audioFormat === "pcm" && (!declaredMime || declaredMime === "application/octet-stream"));
    if (isRawPcm) {
      try {
        // A provider may return a WAV container despite a PCM request/header. Never double-wrap it.
        // Do not use generic MP3 sniffing here: FF FF is also a valid signed PCM sample (-1).
        if (detectTTSAudioMimeType(providerAudio) === "audio/wav") {
          const view = new DataView(providerAudio.buffer, providerAudio.byteOffset, providerAudio.byteLength);
          let valid = view.getUint32(4, true) + 8 === providerAudio.byteLength;
          let hasFormat = false;
          let hasData = false;
          let frameAlignment = 0;
          let offset = 12;
          // ponytail: check container bounds and fixed-frame layouts here; codec-specific validation stays with the browser decoder.
          while (valid && offset < providerAudio.byteLength) {
            if (offset + 8 > providerAudio.byteLength) {
              valid = false;
              break;
            }
            const chunkId = String.fromCharCode(...providerAudio.subarray(offset, offset + 4));
            const size = view.getUint32(offset + 4, true);
            const payloadOffset = offset + 8;
            offset = payloadOffset + size + (size % 2);
            valid = offset <= providerAudio.byteLength;
            if (chunkId === "fmt ") {
              valid &&= !hasFormat;
              hasFormat = size >= 16;
              valid &&= hasFormat;
              if (valid) {
                const formatTag = view.getUint16(payloadOffset, true);
                const channels = view.getUint16(payloadOffset + 2, true);
                const sampleRate = view.getUint32(payloadOffset + 4, true);
                const blockAlign = view.getUint16(payloadOffset + 12, true);
                const bitsPerSample = view.getUint16(payloadOffset + 14, true);
                if (formatTag === 1 || formatTag === 3) frameAlignment = blockAlign;
                // Compressed WAV formats can legitimately report zero bits per sample.
                valid =
                  channels > 0 &&
                  sampleRate > 0 &&
                  ((formatTag !== 1 && formatTag !== 3) ||
                    (bitsPerSample > 0 &&
                      blockAlign * 8 === channels * bitsPerSample &&
                      view.getUint32(payloadOffset + 8, true) === sampleRate * blockAlign));
              }
            } else if (chunkId === "data") {
              hasData = size > 0;
              valid &&= hasData && hasFormat && (frameAlignment === 0 || size % frameAlignment === 0);
            }
          }
          if (!valid || !hasFormat || !hasData) {
            throw new Error("TTS provider returned malformed WAV audio");
          }
        } else {
          audioBuffer = wrapTTSPcm16AsWav(providerAudio, resolveTTSPcmFormat(contentType, base)).buffer;
        }
      } catch (error: unknown) {
        return reply.status(502).send({
          error: "TTS provider returned invalid PCM audio",
          detail: error instanceof Error ? error.message : "Unknown PCM error",
        });
      }
    }

    const responseContentType = isRawPcm ? "audio/wav" : resolveTTSAudioResponseContentType(contentType, providerAudio);
    if (!responseContentType) {
      const body = new TextDecoder().decode(providerAudio);
      return reply.status(502).send({
        error: "TTS provider returned a non-audio response",
        detail: readProviderErrorDetail(body) || `Content-Type: ${contentType || "missing"}`,
      });
    }

    reply.header("Content-Type", responseContentType);
    reply.header("Content-Length", String(audioBuffer.byteLength));
    return reply.send(Buffer.from(audioBuffer));
  });
}
