import { z } from "zod";
import { isOpenAiBaseUrl } from "../utils/provider-hosts.js";

export const ttsSourceSchema = z.enum(["openai", "elevenlabs", "pockettts", "xai", "builtin"]);
export type TTSSource = z.infer<typeof ttsSourceSchema>;

export const TTS_SOURCE_DEFAULTS: Record<TTSSource, { baseUrl: string; model: string }> = {
  openai: {
    baseUrl: "https://api.openai.com/v1",
    model: "tts-1",
  },
  elevenlabs: {
    baseUrl: "https://api.elevenlabs.io",
    model: "eleven_multilingual_v2",
  },
  pockettts: {
    baseUrl: "http://localhost:8000",
    model: "pocket-tts",
  },
  xai: {
    baseUrl: "https://api.x.ai/v1",
    model: "grok-tts",
  },
  // The built-in voice model (Kokoro-82M) runs inside Marinara: no address, key or model to set.
  builtin: {
    baseUrl: "",
    model: "kokoro-82m",
  },
};

/** The day OpenAI switches its speech models off (https://developers.openai.com/api/docs/deprecations). */
export const OPENAI_TTS_END = Date.UTC(2027, 0, 6);

/**
 * Whether OpenAI itself speaks with this model, which it switches off on `OPENAI_TTS_END` with nothing in its place at
 * `/audio/speech`. Other servers use the same names for models of their own, so theirs do not count.
 */
export function isEndingOpenAiTtsModel(baseUrl: string, model: string): boolean {
  return isOpenAiBaseUrl(baseUrl) && /^(?:tts-1|gpt-4o-mini-tts)(?:-|$)/i.test(model.trim());
}

export const TTS_SOURCES: readonly TTSSource[] = ["openai", "elevenlabs", "pockettts", "xai", "builtin"];

/**
 * A picker value for a source the TTS card's own settings speak with, not an Audio connection: the Voice job's
 * sources on this device, and the narrator's own source (#9970), such as `tts-source:builtin`.
 */
export const TTS_SOURCE_CONNECTION_PREFIX = "tts-source:";

/** The source a `tts-source:` value names, or null for an Audio connection's ID. */
export function ttsSourceOfConnectionId(id: string | null | undefined): TTSSource | null {
  if (!id?.startsWith(TTS_SOURCE_CONNECTION_PREFIX)) return null;
  const source = ttsSourceSchema.safeParse(id.slice(TTS_SOURCE_CONNECTION_PREFIX.length));
  return source.success ? source.data : null;
}

export const ttsAudioFormatSchema = z.enum(["mp3", "wav", "pcm"]);
export type TTSAudioFormat = z.infer<typeof ttsAudioFormatSchema>;

export const ttsVoiceModeSchema = z.enum(["single", "per-character"]);
export type TTSVoiceMode = z.infer<typeof ttsVoiceModeSchema>;

/** Text read aloud is cut into pieces of at most this many characters, one speech request each. */
export const TTS_CHUNK_CHAR_LIMIT = 900;

export const TTS_DIALOGUE_PAUSE_MIN_SECONDS = 1;
export const TTS_DIALOGUE_PAUSE_MAX_SECONDS = 60;
export const TTS_DIALOGUE_PAUSE_DEFAULT_SECONDS = 1;

function normalizeDialoguePauseMs(value: number): number {
  const wholeSeconds = Math.round(value / 1000);
  return Math.min(TTS_DIALOGUE_PAUSE_MAX_SECONDS, Math.max(TTS_DIALOGUE_PAUSE_MIN_SECONDS, wholeSeconds)) * 1000;
}

/**
 * How long one speech request may take, in milliseconds. The default is the fixed limit every
 * request had before it could be changed; a local voice server on a laptop can need more (#7711).
 */
export const TTS_REQUEST_TIMEOUT_MS = { default: 60_000, min: 10_000, max: 3_600_000 } as const;

/** A speech request's time limit: the saved one in whole seconds within bounds, otherwise the default. */
export function resolveTtsRequestTimeoutMs(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return TTS_REQUEST_TIMEOUT_MS.default;
  const { min, max } = TTS_REQUEST_TIMEOUT_MS;
  return Math.min(max, Math.max(min, Math.round(value / 1000) * 1000));
}

export const ttsConversationCallAudioInputModeSchema = z.enum(["system", "auto", "transcribe", "local_whisper"]);
export type TTSConversationCallAudioInputMode = z.infer<typeof ttsConversationCallAudioInputModeSchema>;

export const ttsVoiceAssignmentSchema = z.object({
  characterId: z.string().default(""),
  characterName: z.string().default(""),
  voice: z.string().default(""),
});
export type TTSVoiceAssignment = z.infer<typeof ttsVoiceAssignmentSchema>;

/** Longest voice POST /api/tts/speak accepts; a longer saved voice could never be spoken. */
export const TTS_VOICE_MAX_LENGTH = 200;

/** Body of PUT /api/tts/config/voice-assignment: one character's voice; a blank voice removes its row. */
export const ttsVoiceAssignmentInputSchema = z.object({
  characterId: z.string().min(1).max(200),
  // Card names have no length limit, so the name kept on the row has none either.
  characterName: z.string(),
  voice: z.string().max(TTS_VOICE_MAX_LENGTH),
});
export type TTSVoiceAssignmentInput = z.infer<typeof ttsVoiceAssignmentInputSchema>;

/** Body of PUT /api/tts/config/voice-mode: one shared voice, or a voice per character. */
export const ttsVoiceModeInputSchema = z.object({ voiceMode: ttsVoiceModeSchema });
export type TTSVoiceModeInput = z.infer<typeof ttsVoiceModeInputSchema>;

/**
 * Give one character its own voice, or drop its rows when the voice is blank so
 * it falls back to the default voice. Other characters' rows keep their order.
 */
export function setCharacterVoiceAssignment(
  assignments: readonly TTSVoiceAssignment[] | undefined,
  character: Pick<TTSVoiceAssignment, "characterId" | "characterName">,
  voice: string,
): TTSVoiceAssignment[] {
  const rows = assignments ?? [];
  const isOwnRow = (entry: TTSVoiceAssignment) => entry.characterId === character.characterId;
  if (!voice.trim()) return rows.filter((entry) => !isOwnRow(entry));
  if (!rows.some(isOwnRow)) return [...rows, { ...character, voice }];
  return rows.map((entry) => (isOwnRow(entry) ? { ...entry, ...character, voice } : entry));
}

export const ELEVENLABS_TTS_LANGUAGE_OPTIONS = [
  { code: "", label: "Auto detect" },
  { code: "af", label: "Afrikaans" },
  { code: "ar", label: "Arabic" },
  { code: "hy", label: "Armenian" },
  { code: "as", label: "Assamese" },
  { code: "az", label: "Azerbaijani" },
  { code: "be", label: "Belarusian" },
  { code: "bn", label: "Bengali" },
  { code: "bs", label: "Bosnian" },
  { code: "bg", label: "Bulgarian" },
  { code: "ca", label: "Catalan" },
  { code: "ceb", label: "Cebuano" },
  { code: "ny", label: "Chichewa" },
  { code: "hr", label: "Croatian" },
  { code: "cs", label: "Czech" },
  { code: "da", label: "Danish" },
  { code: "nl", label: "Dutch" },
  { code: "en", label: "English" },
  { code: "et", label: "Estonian" },
  { code: "fil", label: "Filipino" },
  { code: "fi", label: "Finnish" },
  { code: "fr", label: "French" },
  { code: "gl", label: "Galician" },
  { code: "ka", label: "Georgian" },
  { code: "de", label: "German" },
  { code: "el", label: "Greek" },
  { code: "gu", label: "Gujarati" },
  { code: "ha", label: "Hausa" },
  { code: "he", label: "Hebrew" },
  { code: "hi", label: "Hindi" },
  { code: "hu", label: "Hungarian" },
  { code: "is", label: "Icelandic" },
  { code: "id", label: "Indonesian" },
  { code: "ga", label: "Irish" },
  { code: "it", label: "Italian" },
  { code: "ja", label: "Japanese" },
  { code: "jv", label: "Javanese" },
  { code: "kn", label: "Kannada" },
  { code: "kk", label: "Kazakh" },
  { code: "ky", label: "Kirghiz" },
  { code: "ko", label: "Korean" },
  { code: "lv", label: "Latvian" },
  { code: "ln", label: "Lingala" },
  { code: "lt", label: "Lithuanian" },
  { code: "lb", label: "Luxembourgish" },
  { code: "mk", label: "Macedonian" },
  { code: "ms", label: "Malay" },
  { code: "ml", label: "Malayalam" },
  { code: "zh", label: "Mandarin Chinese" },
  { code: "mr", label: "Marathi" },
  { code: "ne", label: "Nepali" },
  { code: "no", label: "Norwegian" },
  { code: "ps", label: "Pashto" },
  { code: "fa", label: "Persian" },
  { code: "pl", label: "Polish" },
  { code: "pt", label: "Portuguese" },
  { code: "pa", label: "Punjabi" },
  { code: "ro", label: "Romanian" },
  { code: "ru", label: "Russian" },
  { code: "sr", label: "Serbian" },
  { code: "sd", label: "Sindhi" },
  { code: "sk", label: "Slovak" },
  { code: "sl", label: "Slovenian" },
  { code: "so", label: "Somali" },
  { code: "es", label: "Spanish" },
  { code: "sw", label: "Swahili" },
  { code: "sv", label: "Swedish" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "th", label: "Thai" },
  { code: "tr", label: "Turkish" },
  { code: "uk", label: "Ukrainian" },
  { code: "ur", label: "Urdu" },
  { code: "vi", label: "Vietnamese" },
  { code: "cy", label: "Welsh" },
] as const;

export const LOCAL_TTS_PLAYBACK_DEFAULTS = { linesAhead: 6, narrationChars: 320, speakerPauseMs: 180 };
const localTTSPlaybackSchema = z.object({
  linesAhead: z.number().int().min(1).max(12).default(LOCAL_TTS_PLAYBACK_DEFAULTS.linesAhead),
  narrationChars: z.number().int().min(150).max(900).default(LOCAL_TTS_PLAYBACK_DEFAULTS.narrationChars),
  speakerPauseMs: z.number().int().min(0).max(500).default(LOCAL_TTS_PLAYBACK_DEFAULTS.speakerPauseMs),
});

const ttsConfigBaseSchema = z.object({
  enabled: z.boolean().default(false),
  source: ttsSourceSchema.default("openai"),
  baseUrl: z.string().default("https://api.openai.com/v1"),
  /** Plain text on write; masked "••••••" on read when a key is saved */
  apiKey: z.string().default(""),
  voice: z.string().default("alloy"),
  model: z.string().default("tts-1"),
  /** 0.25 – 4.0 */
  speed: z.number().min(0.25).max(4.0).default(1.0),
  /** ElevenLabs only: 0.0 = more expressive/creative, 1.0 = more stable/robust */
  elevenLabsStability: z.number().min(0).max(1).default(0.5),
  /** ElevenLabs only: optional language_code. Empty means automatic language detection. */
  elevenLabsLanguageCode: z.string().max(8).default(""),
  /** ElevenLabs only: generate scene-specific Game Mode sound effects. */
  elevenLabsGameSoundEffects: z.boolean().default(false),
  /** ElevenLabs only: generate scene-specific Game Mode music. */
  elevenLabsGameMusic: z.boolean().default(false),
  voiceMode: ttsVoiceModeSchema.default("single"),
  voiceAssignments: z.array(ttsVoiceAssignmentSchema).default([]),
  narratorVoiceEnabled: z.boolean().default(false),
  narratorVoice: z.string().default(""),
  /**
   * The narrator's own source while the separate narrator voice is on (#9970): an Audio connection's ID, or a
   * `tts-source:` value for a source on this device. Empty, or a source that is gone, uses the main source.
   */
  narratorSource: z.string().default(""),
  /** The narrator's voice on `narratorSource`. Empty uses that source's own default voice. */
  narratorSourceVoice: z.string().default(""),
  npcDefaultVoicesEnabled: z.boolean().default(false),
  npcDefaultMaleVoices: z.array(z.string()).default([]),
  npcDefaultFemaleVoices: z.array(z.string()).default([]),
  autoplayRP: z.boolean().default(false),
  autoplayConvo: z.boolean().default(false),
  autoplayGame: z.boolean().default(false),
  /** Whether auto-play also reads the user's own messages, for a persona with a voice. Speak on a message always works. */
  autoplayPersona: z.boolean().default(true),
  progressivePlayback: z.boolean().default(false),
  localPlayback: localTTSPlaybackSchema.prefault({}),
  dialogueOnly: z.boolean().default(false),
  skipTagContent: z.boolean().default(false),
  skipCodeBlocks: z.boolean().default(true),
  skipBracketedText: z.boolean().default(false),
  /** Keep Unicode emojis, `:name:` emoji shortcodes and `sticker:name:` tokens out of speech. */
  skipEmojis: z.boolean().default(true),
  /** Use a short auxiliary LLM call to separate Roleplay dialogue by speaker before autoplay. */
  roleplaySpeakerExtractorEnabled: z.boolean().default(false),
  /** Empty uses the connection marked as the default for agents. */
  roleplaySpeakerExtractorConnectionId: z.string().default(""),
  /** Ask the extractor to annotate dialogue with provider-supported emotion cues. */
  roleplaySpeakerExtractorEmotionsEnabled: z.boolean().default(false),
  /** Stored in milliseconds for backward compatibility; the setting is configured in whole seconds. */
  dialoguePauseMs: z
    .number()
    .min(0)
    .max(TTS_DIALOGUE_PAUSE_MAX_SECONDS * 1000)
    .default(TTS_DIALOGUE_PAUSE_DEFAULT_SECONDS * 1000)
    .transform(normalizeDialoguePauseMs),
  audioFormat: ttsAudioFormatSchema.default("mp3"),
  /**
   * Own speech server only: send a line's tone as `instructions`. Null goes by the model name, since a strict server may
   * reject a field it does not know.
   */
  sendEmotion: z.boolean().nullable().default(null),
  /** How long a speech request from these settings may take. An audio connection has its own. */
  requestTimeoutMs: z.number().default(TTS_REQUEST_TIMEOUT_MS.default).transform(resolveTtsRequestTimeoutMs),
  /** Global gate for Conversation-mode calls. Individual chats opt in separately. */
  callAudioEnabled: z.boolean().default(false),
  /** Deprecated: call transcription now uses the active conversation connection. */
  callSttConnectionId: z.string().default(""),
  /** Deprecated: call transcription now follows the selected call audio input mode. */
  callSttModel: z.string().default(""),
  /** Conversation call mic path: local Whisper, browser speech, manual OS dictation, or provider-native media. */
  callAudioInputMode: ttsConversationCallAudioInputModeSchema.default("local_whisper"),
  /** UI gate for camera/screen controls. Provider-native video input remains capability-gated by the call pipeline. */
  callVideoInputEnabled: z.boolean().default(false),
  /** Generate and play cached character presence videos during Conversation Calls. */
  callCharacterVideoEnabled: z.boolean().default(false),
  /** Automatically generate the minimum idle/talking call-presence clips for call participants. */
  callAutomaticVideoClipsEnabled: z.boolean().default(false),
  /** Let characters sparsely generate custom call-presence clips on explicit user request. */
  callCustomVideoClipsEnabled: z.boolean().default(false),
  /** Deprecated: soundboard is always available during calls. */
  callSoundboardEnabled: z.boolean().default(true),
});

export const ttsSourceProfileSchema = ttsConfigBaseSchema.pick({
  baseUrl: true,
  apiKey: true,
  voice: true,
  model: true,
  speed: true,
  elevenLabsStability: true,
  elevenLabsLanguageCode: true,
  elevenLabsGameSoundEffects: true,
  elevenLabsGameMusic: true,
  voiceMode: true,
  voiceAssignments: true,
  narratorVoiceEnabled: true,
  narratorVoice: true,
  narratorSource: true,
  narratorSourceVoice: true,
  npcDefaultVoicesEnabled: true,
  npcDefaultMaleVoices: true,
  npcDefaultFemaleVoices: true,
  audioFormat: true,
  sendEmotion: true,
});
export type TTSSourceProfile = z.infer<typeof ttsSourceProfileSchema>;

export const ttsSourceProfilesSchema = z
  .object({
    openai: ttsSourceProfileSchema.optional(),
    elevenlabs: ttsSourceProfileSchema.optional(),
    pockettts: ttsSourceProfileSchema.optional(),
    xai: ttsSourceProfileSchema.optional(),
    builtin: ttsSourceProfileSchema.optional(),
  })
  .prefault({});
export type TTSSourceProfiles = z.infer<typeof ttsSourceProfilesSchema>;

/**
 * The card's voices and speech settings for one Audio connection (#7848). The connection keeps
 * its own address, key and model, so a profile never holds them.
 */
export const ttsConnectionProfileSchema = ttsSourceProfileSchema.omit({
  baseUrl: true,
  apiKey: true,
  model: true,
  elevenLabsGameSoundEffects: true,
  elevenLabsGameMusic: true,
});
export type TTSConnectionProfile = z.infer<typeof ttsConnectionProfileSchema>;

export const ttsConfigSchema = ttsConfigBaseSchema.extend({
  /** Encrypted-at-rest provider fields retained independently for each TTS source. */
  sourceProfiles: ttsSourceProfilesSchema,
  /**
   * The Audio connection chosen as the card's Source (#7848). Empty uses the source settings above.
   * While one is chosen, the top-level voice and speech fields belong to it, and the top-level
   * address, key and model keep the last source's values untouched.
   */
  connectionId: z.string().default(""),
  /** Voices and speech settings kept separately for each Audio connection, by connection ID. */
  connectionProfiles: z.record(z.string(), ttsConnectionProfileSchema).prefault({}),
});

export type TTSConfig = z.infer<typeof ttsConfigSchema>;

/** Returned by GET /api/tts/config: the settings with keys masked, and whether the voice server runs locally. */
export type TTSConfigResponse = TTSConfig & {
  /** PocketTTS, or a source at a loopback, private-network or LAN address: listed On this device (#8921). */
  local: boolean;
  /**
   * The narrator's own source (#9970) while narration can be read there: its adapter, address, model and own voice,
   * and its own Send emotion choice where it has one.
   * Null while narration reads with the main source: none is chosen, it is gone, or it is ElevenLabs with no voice.
   */
  narratorSourceIdentity?:
    (Pick<TTSConfig, "source" | "baseUrl" | "model" | "voice"> & { sendEmotion?: boolean }) | null;
};

/** OpenAI's own speech models that take `instructions`. */
export function openAiModelSupportsSpeechInstructions(model: string): boolean {
  return /^gpt-4o/i.test(model.trim());
}

/** Whether a line's tone goes to an own speech server: the user's choice, else by the model name. */
export function ttsSendsEmotion(sendEmotion: boolean | null | undefined, model: string): boolean {
  return sendEmotion ?? openAiModelSupportsSpeechInstructions(model);
}

export function ttsConnectionProfileFromConfig(config: TTSConfig): TTSConnectionProfile {
  const {
    baseUrl: _baseUrl,
    apiKey: _apiKey,
    model: _model,
    elevenLabsGameSoundEffects: _soundEffects,
    elevenLabsGameMusic: _music,
    ...profile
  } = ttsSourceProfileFromConfig(config);
  return profile;
}

export function ttsSourceProfileFromConfig(config: TTSConfig): TTSSourceProfile {
  return {
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    voice: config.voice,
    model: config.model,
    speed: config.speed,
    elevenLabsStability: config.elevenLabsStability,
    elevenLabsLanguageCode: config.elevenLabsLanguageCode,
    elevenLabsGameSoundEffects: config.elevenLabsGameSoundEffects,
    elevenLabsGameMusic: config.elevenLabsGameMusic,
    voiceMode: config.voiceMode,
    voiceAssignments: config.voiceAssignments,
    narratorVoiceEnabled: config.narratorVoiceEnabled,
    narratorVoice: config.narratorVoice,
    narratorSource: config.narratorSource,
    narratorSourceVoice: config.narratorSourceVoice,
    npcDefaultVoicesEnabled: config.npcDefaultVoicesEnabled,
    npcDefaultMaleVoices: config.npcDefaultMaleVoices,
    npcDefaultFemaleVoices: config.npcDefaultFemaleVoices,
    audioFormat: config.audioFormat,
    sendEmotion: config.sendEmotion,
  };
}

/** A source's own settings: the top-level ones while the card speaks with it and no Audio connection, else its profile. */
export function ttsSourceProfileOf(config: TTSConfig, source: TTSSource): TTSSourceProfile | undefined {
  return source === config.source && !config.connectionId.trim() ? config : config.sourceProfiles?.[source];
}

/**
 * Whether a source speaks with the card's own settings, without an Audio connection: PocketTTS always, the built-in
 * model once one of its models is downloaded, and any other source with its own key or server.
 */
export function ttsSourceSpeaksOnItsOwn(config: TTSConfig, source: TTSSource, builtinInstalled: boolean): boolean {
  if (source === "pockettts") return true;
  if (source === "builtin") return builtinInstalled;
  const profile = ttsSourceProfileOf(config, source);
  return !!profile?.apiKey || (!!profile?.baseUrl && profile.baseUrl !== TTS_SOURCE_DEFAULTS[source].baseUrl);
}

export const TTS_SETTINGS_KEY = "tts";
export const TTS_API_KEY_MASK = "••••••";

const ELEVENLABS_TTS_MODEL_ALIASES: Record<string, string> = {
  tts_v3: "eleven_v3",
  elevenlabs_v3: "eleven_v3",
  elevenlabs_tts_v3: "eleven_v3",
};

export function normalizeElevenLabsTtsModelId(model: string): string {
  const trimmed = model.trim();
  const key = trimmed.toLowerCase();
  return Object.hasOwn(ELEVENLABS_TTS_MODEL_ALIASES, key) ? ELEVENLABS_TTS_MODEL_ALIASES[key]! : trimmed;
}

// Eleven v3 and v4 have no speed setting, so speech requests leave it out and the slider is off.
const ELEVENLABS_MODELS_WITHOUT_SPEED = new Set(["eleven_v3", "eleven_v4", "eleven_v4_turbo"]);

export function elevenLabsModelSupportsSpeed(model: string): boolean {
  return !ELEVENLABS_MODELS_WITHOUT_SPEED.has(normalizeElevenLabsTtsModelId(model).toLowerCase());
}

// Eleven v3 and v4 act on bracketed audio tags (ElevenLabs' v3/v4 prompting guide). Every other ElevenLabs model reads
// a bracket aloud as words.
const ELEVENLABS_AUDIO_TAG_MODELS = new Set(["eleven_v3", "eleven_v3_conversational", "eleven_v4", "eleven_v4_turbo"]);

export function elevenLabsModelSupportsAudioTags(model: string): boolean {
  // NanoGPT and OpenRouter write the same IDs as "Elevenlabs-V3" and "elevenlabs/eleven-v4-turbo".
  const id = model
    .trim()
    .toLowerCase()
    .replace(/^elevenlabs\//, "")
    .replaceAll("-", "_");
  return ELEVENLABS_AUDIO_TAG_MODELS.has(normalizeElevenLabsTtsModelId(id));
}

/** The sprite expressions Game mode resolves each spoken line to (GameNarration sends one as the line's tone). */
export const GAME_TTS_EMOTIONS = [
  "neutral",
  "happy",
  "sad",
  "angry",
  "surprised",
  "scared",
  "disgusted",
  "thinking",
  "laughing",
  "crying",
  "blushing",
  "smirk",
  "embarrassed",
  "determined",
  "confused",
  "sleepy",
] as const;

export type GameTtsEmotion = (typeof GAME_TTS_EMOTIONS)[number];

/**
 * The ElevenLabs audio tag each game expression is spoken with, or null when no documented tag means it. A game
 * expression is a sprite name, not a delivery cue: an undocumented word in brackets is read aloud before the line
 * ("neutral. Four thirty-one…", #8619). Tags are from ElevenLabs' v3/v4 prompting guide.
 */
export const ELEVENLABS_AUDIO_TAG_FOR_GAME_EMOTION: Record<GameTtsEmotion, string | null> = {
  neutral: null,
  happy: "happy",
  sad: "sad",
  angry: "angry",
  surprised: "surprised",
  scared: null,
  disgusted: "appalled",
  thinking: "thoughtful",
  laughing: "laughs",
  crying: "crying",
  blushing: null,
  smirk: "mischievously",
  embarrassed: null,
  determined: null,
  confused: null,
  sleepy: null,
};

/** The tone of a Roleplay whisper to the user's persona (#11880). */
export const TTS_WHISPER_TONE = "whispered";

export const ttsRoleplaySpeakerSegmentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("narration"),
    text: z.string().trim().min(1).max(100_000),
  }),
  z.object({
    kind: z.literal("dialogue"),
    speaker: z.string().trim().min(1).max(120),
    text: z.string().trim().min(1).max(100_000),
    tone: z.string().trim().min(1).max(80).optional(),
    /** A whisper to the user's persona, which is not in the message text: where it is, and its command (#11880). */
    whisper: z.object({ offset: z.number().int().min(0), index: z.number().int().min(0) }).optional(),
  }),
]);
export type TTSRoleplaySpeakerSegment = z.infer<typeof ttsRoleplaySpeakerSegmentSchema>;

export const ttsRoleplaySpeakerExtractorResponseSchema = z.object({
  // Up to 500 dialogue lines can produce one narration segment before, between,
  // and after them: 500 dialogue + 501 narration segments.
  segments: z.array(ttsRoleplaySpeakerSegmentSchema).max(1001),
});
export type TTSRoleplaySpeakerExtractorResponse = z.infer<typeof ttsRoleplaySpeakerExtractorResponseSchema>;

/** Returned by GET /api/tts/voices */
export interface TTSVoicesResponse {
  voices: string[];
  voiceOptions?: Array<{
    id: string;
    name: string;
    description?: string | null;
    previewUrl?: string | null;
    category?: string | null;
    labels?: Record<string, string | number | boolean | null> | null;
  }>;
  /** True when the list came from the provider; false = local fallback or no provider voices */
  fromProvider: boolean;
  source: TTSSource;
}

/** Returned by GET /api/tts/models */
export interface TTSModelsResponse {
  models: Array<{
    id: string;
    name: string;
  }>;
  /** True when the list came from the provider; false = built-in fallback choices */
  fromProvider: boolean;
  source: TTSSource;
}

// Speech to text

/** App-settings key for the speech-to-text server that Calls can use instead of Local Whisper. */
export const SPEECH_TO_TEXT_SETTINGS_KEY = "speech-to-text";
/**
 * Sent when no model is set: OpenAI's current model at its own address, which switches whisper-1 off on February 26,
 * 2027, and the name most compatible servers accept everywhere else.
 */
export function defaultSpeechToTextModel(baseUrl: string): string {
  return isOpenAiBaseUrl(baseUrl) ? "gpt-transcribe" : "whisper-1";
}

/**
 * An OpenAI-compatible speech-to-text server (POST `<baseUrl>/audio/transcriptions`), such as a
 * self-hosted faster-whisper, Speaches, whisper.cpp or LocalAI server. While it is off or has no
 * address, Calls keep using Local Whisper.
 */
export const speechToTextConfigSchema = z.object({
  enabled: z.boolean().default(false),
  baseUrl: z.string().trim().max(2_000).default(""),
  /**
   * Encrypted at rest. Responses carry TTS_API_KEY_MASK instead; sending the mask back keeps the saved key.
   * A line break or NUL is refused: fetch would reject that header with the whole key in its error.
   */
  apiKey: z
    .string()
    .max(4_000)
    .regex(/^[^\0\r\n]*$/u)
    .default(""),
  model: z.string().trim().max(200).default(""),
  /** Optional language code such as "pl"; blank lets the server detect the language. */
  language: z
    .string()
    .trim()
    .max(16)
    .regex(/^[A-Za-z-]*$/u)
    .default(""),
});
export type SpeechToTextConfig = z.infer<typeof speechToTextConfigSchema>;
