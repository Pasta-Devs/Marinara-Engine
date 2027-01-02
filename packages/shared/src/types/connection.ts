/** Supported API providers. */
export type APIProvider =
  | "openai"
  | "openai_chatgpt"
  | "anthropic"
  | "claude_subscription"
  | "grok_subscription"
  | "google"
  | "google_vertex"
  | "mistral"
  | "cohere"
  | "openrouter"
  | "nanogpt"
  | "xai"
  | "arli"
  | "zai"
  | "deepseek"
  | "custom"
  | "image_generation"
  | "video_generation"
  | "audio_generation"
  | "audio"
  | "decision";

/**
 * `custom` is a System One server; `openai_compatible` is an ordinary chat model on a
 * server the user already runs (Ollama, LM Studio, llama.cpp), asked for one yes/no
 * token and read from its log-probabilities, the way the local slots are.
 */
export const DECISION_SOURCES = ["typesafe", "openrouter", "custom", "openai_compatible", "nanogpt", "google"] as const;
export type DecisionSource = (typeof DECISION_SOURCES)[number];

/**
 * `nanogpt` is a decision model in NanoGPT's own list (`/api/v1/decision-models`), asked at its
 * Decisions API (`/api/v1/decisions`), which takes the System One body. It lives under a NanoGPT
 * account and uses that account's key (#9310). `google` is Gemini's `gemini-decision-1`, asked at its Decisions API
 * (`/v1beta/decisions`) with the account's key; it too lives only under a Google account.
 */
export const DECISION_SOURCE_BASE_URLS = {
  typesafe: "https://api.typesafe.ai",
  openrouter: "https://openrouter.ai/api",
  custom: "",
  openai_compatible: "",
  nanogpt: "https://nano-gpt.com/api",
  google: "https://generativelanguage.googleapis.com/v1beta",
} as const;

/**
 * Account vendors whose catalog lists decision models of their own (output `decisions`), and the decision source
 * those Models use. Such a model is asked at that source's System One endpoint with the account's key, not as a
 * chat model read through log-probabilities.
 */
export const NATIVE_DECISION_SOURCES: Partial<Record<APIProvider, DecisionSource>> = {
  nanogpt: "nanogpt",
  openrouter: "openrouter",
  google: "google",
};

/** The path a System One source is asked at, after its base URL. */
export function decisionSourcePath(source: string | null | undefined): string {
  if (source === "google") return "/decisions";
  return source === "nanogpt" ? "/v1/decisions" : "/v1/systemone";
}

/**
 * Sources that run on a server the user names: the base URL is required, the key is
 * optional and may be borrowed from a same-origin custom chat connection, and the state
 * budget defaults to 3,500 tokens. TypeSafe may also be given a base URL (#7084) but keeps
 * the hosted rules.
 */
export function decisionSourceTakesUrl(source: string | null | undefined): boolean {
  return source === "custom" || source === "openai_compatible";
}

export function defaultDecisionStateTokens(source: string | null | undefined): number {
  return decisionSourceTakesUrl(source) ? 3500 : 30000;
}

/** Audio backends an audio connection can target (the former TTS sources). */
export const AUDIO_GENERATION_SOURCES = ["openai", "elevenlabs", "pockettts", "xai"] as const;
export type AudioGenerationSource = (typeof AUDIO_GENERATION_SOURCES)[number];

/** Each audio source's name and the base URL / model / voice a new audio connection starts with. */
export const AUDIO_SOURCE_OPTIONS: Array<{
  id: AudioGenerationSource;
  name: string;
  defaultBaseUrl: string;
  defaultModel: string;
  defaultVoice: string;
  /** The company's own privacy policy, unless its entry in PROVIDERS has it. */
  privacyUrl?: string;
}> = [
  {
    id: "elevenlabs",
    name: "ElevenLabs",
    defaultBaseUrl: "https://api.elevenlabs.io",
    privacyUrl: "https://elevenlabs.io/privacy-policy",
    defaultModel: "eleven_multilingual_v2",
    defaultVoice: "",
  },
  {
    id: "openai",
    name: "OpenAI-compatible",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultModel: "tts-1",
    defaultVoice: "alloy",
  },
  {
    id: "pockettts",
    name: "PocketTTS",
    defaultBaseUrl: "http://localhost:8000",
    defaultModel: "pocket-tts",
    defaultVoice: "alba",
  },
  {
    id: "xai",
    name: "xAI Voice",
    defaultBaseUrl: "https://api.x.ai/v1",
    defaultModel: "grok-tts",
    defaultVoice: "eve",
  },
];
/** Music and sound effects are independent of the character's speech connection. */
export const GENERATIVE_AUDIO_SOURCES = ["elevenlabs", "sunoapi", "custom"] as const;
export type GenerativeAudioSource = (typeof GENERATIVE_AUDIO_SOURCES)[number];

export const GENERATIVE_AUDIO_DEFAULTS = {
  elevenlabs: {
    baseUrl: "https://api.elevenlabs.io",
    model: "music_v2_5",
    soundEffectsModel: "eleven_text_to_sound_v3",
  },
  sunoapi: { baseUrl: "https://apibox.erweima.ai", model: "V6", soundEffectsModel: "V6" },
  custom: { baseUrl: "", model: "", soundEffectsModel: "" },
} as const;

/**
 * The model asked for in place of one ElevenLabs removes: music_v1 ends on January 31, 2027 and eleven_text_to_sound_v2
 * on March 1, 2027 (https://elevenlabs.io/docs/overview/models). A saved connection keeps the old name, because the
 * file names of the tracks it has made come from it.
 */
export function currentElevenLabsAudioModel(model: string): string {
  if (model === "music_v1") return GENERATIVE_AUDIO_DEFAULTS.elevenlabs.model;
  if (model === "eleven_text_to_sound_v2") return GENERATIVE_AUDIO_DEFAULTS.elevenlabs.soundEffectsModel;
  return model;
}

/** Explicit capabilities: compatible endpoints must be configured before Game can use them. */
export function audioConnectionSupportsGeneration(
  connection: {
    audioGenerationSource?: string | null;
    audioSource?: string | null;
    audioMusic?: boolean | string;
    audioSoundEffects?: boolean | string;
    audioMusicEndpoint?: string | null;
    audioSoundEffectsEndpoint?: string | null;
  },
  kind: "music" | "sfx",
): boolean {
  const enabled = kind === "music" ? connection.audioMusic : connection.audioSoundEffects;
  if (enabled !== true && enabled !== "true") return false;
  const source = connection.audioGenerationSource ?? connection.audioSource ?? "elevenlabs";
  return (
    source === "elevenlabs" ||
    source === "sunoapi" ||
    ((source === "openai" || source === "custom") &&
      Boolean((kind === "music" ? connection.audioMusicEndpoint : connection.audioSoundEffectsEndpoint)?.trim()))
  );
}

export const IMAGE_GENERATION_QUALITIES = ["auto", "low", "medium", "high", "xhigh", "max"] as const;
export type ImageGenerationQuality = (typeof IMAGE_GENERATION_QUALITIES)[number];

/** Limits for model IDs pinned in a connection's model picker. */
export const MAX_PINNED_MODELS = 100;
export const MAX_MODEL_ID_LENGTH = 512;

/** A connection's pinned model IDs, stored as a JSON array; anything malformed reads as none. */
export function parsePinnedModels(value: unknown): string[] {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const ids = parsed
    .filter((id): id is string => typeof id === "string")
    .map((id) => id.trim())
    .filter((id) => id && id.length <= MAX_MODEL_ID_LENGTH);
  return [...new Set(ids)].slice(0, MAX_PINNED_MODELS);
}

/**
 * Search rank of a model: 0 starred, 1 saved, 2 the query starts the id, the name or one of their
 * words ("sonnet" in "anthropic/claude-sonnet-4"), 3 the query is anywhere in them. -1: no match. Lower first.
 */
export function rankModelMatch(
  query: string,
  model: { id: string; name?: string | null },
  flags: { starred?: boolean; saved?: boolean } = {},
): number {
  const q = query.trim().toLowerCase();
  const id = model.id.toLowerCase();
  const name = (model.name ?? "").toLowerCase();
  if (q && !id.includes(q) && !name.includes(q)) return -1;
  if (flags.starred) return 0;
  if (flags.saved) return 1;
  const words = [id, id.slice(id.lastIndexOf("/") + 1), name, ...`${id} ${name}`.split(/[\s/:._-]+/u)];
  return !q || words.some((word) => word.startsWith(q)) ? 2 : 3;
}

/** An API connection configuration. */
export interface APIConnection {
  id: string;
  name: string;
  provider: APIProvider;
  /** Base URL for the API (custom endpoints) */
  baseUrl: string;
  /** Model identifier (e.g. "gpt-4o", "claude-sonnet-4-20250514") */
  model: string;
  /** Model IDs pinned to the top of this connection's model picker, as a JSON array (see `parsePinnedModels`). */
  pinnedModels: string;
  /** Optional custom picture shown in the Connections panel */
  imagePath: string | null;
  /** Maximum context window size for this model */
  maxContext: number;
  /**
   * Where maxContext came from: "user", "server", "catalog", or "" (not recorded).
   * See `mayRefreshConnectionMaxContext`.
   */
  maxContextSource?: string;
  /** Whether this connection is the default */
  isDefault: boolean;
  /** Whether this language connection is the fallback for main generations */
  fallbackForMain: boolean;
  /** Whether this connection is in the random-selection pool */
  useForRandom: boolean;
  /** How often Weighted Shuffle picks this connection, relative to the rest of the pool (default 1) */
  randomWeight: number;
  /** Whether this connection is the default for all agents */
  defaultForAgents: boolean;
  /** Whether this connection is the category fallback for agents, images, or videos */
  fallbackForAgents: boolean;
  /** Whether provider-native prompt caching is enabled */
  enableCaching: boolean;
  /** Anthropic, Claude Subscription and Claude on OpenRouter: request a 1-hour prompt-cache TTL. */
  anthropicExtendedCacheTtl: boolean;
  /** Conversation message depth for Anthropic cache breakpoints, also used for Claude and Qwen on OpenRouter */
  cachingAtDepth: number;
  /** Anthropic and Claude Subscription: how often an open chat's prompt cache is kept warm. 0 = off, -1 = no limit. */
  cacheKeepWarm: number;
  /** Model to use for embedding generation (e.g. "text-embedding-3-small") */
  embeddingModel: string | null;
  /** Separate base URL for the embedding backend (e.g. a second llama.cpp on a different port) */
  embeddingBaseUrl: string | null;
  /** Optional dedicated connection, or synthetic local sidecar id, to use for embeddings */
  embeddingConnectionId: string | null;
  /** Preferred provider when using OpenRouter (e.g. "anthropic", "google") */
  openrouterProvider: string | null;
  /** Explicit image backend selection for image-generation connections (e.g. ComfyUI on a remote host). */
  imageGenerationSource: string | null;
  /** ComfyUI workflow JSON for image or video generation */
  comfyuiWorkflow: string | null;
  /** Explicitly selected image generation service ID (e.g. "comfyui", "automatic1111"). Overrides URL inference when set. */
  imageService: string | null;
  /** For endpoint-based image services (e.g. RunPod Serverless): the endpoint ID sent alongside the base URL. */
  imageEndpointId: string | null;
  /** Instructions applied by an extra default-language-model call before image generation. */
  imagePromptInstructions: string | null;
  /** Optional image connection that draws the requests that carry reference pictures. Empty = this one does. */
  imageReferenceConnectionId: string | null;
  /** OpenAI GPT Image quality saved for this connection. */
  imageGenerationQuality: ImageGenerationQuality;
  /** Explicit video backend selection for video-generation connections (e.g. Gemini Omni). */
  videoGenerationSource: string | null;
  /** Explicitly selected video generation service ID. Overrides URL/model inference when set. */
  videoService: string | null;
  /** Instructions for the language model that writes video prompts for this video connection. */
  videoPromptInstructions: string | null;
  /** Audio backend for audio connections (e.g. "elevenlabs"). Null for non-audio providers. */
  audioSource: AudioGenerationSource | null;
  /** Backend for a dedicated music and sound-effects connection. */
  audioGenerationSource?: GenerativeAudioSource | null;
  /** SunoAPI requires a callback URL for music even when completion is polled. */
  audioGenerationCallbackUrl?: string | null;
  /** A separate sound-effects model; the connection's main model composes music. */
  audioSoundEffectsModel?: string | null;
  /** Host migration link: old chats and profiles can keep referencing their former speech connection. */
  audioGenerationLegacyConnectionId?: string | null;
  /** System One backend; absent on older connections. */
  decisionSource?: DecisionSource | null;
  credentialsFromConnectionId?: string | null;
  /** Connection (account) this Model belongs to; null = standalone. */
  accountId?: string | null;
  maxStateTokens?: number | null;
  /** How long a Decision connection may take to answer, in milliseconds; null is the default. */
  decisionTimeoutMs?: number | null;
  /** Whether this chat Model reads images; null (Automatic) lets its catalog decide. */
  imageInput?: "reads" | "text" | null;
  /** Whether this image Model draws see-through pictures; null (Automatic) lets the known models decide. */
  imageTransparency?: "supported" | "unsupported" | null;
  /** Default voice id/name for speech synthesis on this audio connection. */
  audioVoice: string | null;
  /** How long a speech request on this audio connection may take, in milliseconds; null is the default. */
  audioTimeoutMs?: number | null;
  /** Whether this audio connection may generate game sound effects. */
  audioSoundEffects: boolean;
  /** Whether this audio connection may generate game music. */
  audioMusic: boolean;
  /** Paths relative to the Audio connection's base URL, for compatible generation endpoints. */
  audioMusicEndpoint?: string | null;
  audioSoundEffectsEndpoint?: string | null;
  /** Binary audio JSON endpoint, or the ACE-Step compatible Chat Completions contract. */
  audioGenerationFormat?: "binary" | "chat_completions";
  /** Default generation parameters for new chats using this connection (JSON) */
  defaultParameters: string | null;
  /** Prompt preset to use instead of a chat's selected preset when this connection is active */
  promptPresetId: string | null;
  /** Hard cap on max_tokens for the API response (for providers with lower limits, e.g. DeepSeek at 8192). */
  maxTokensOverride: number | null;
  /** Maximum number of agent LLM jobs Marinara may run at once for this connection. */
  maxParallelJobs: number;
  /** Cap on outbound requests per minute to this connection (null = unlimited). */
  maxRequestsPerMinute: number | null;
  /** Treat this endpoint as local/custom for Professor Mari tool-protocol fallbacks. */
  treatAsLocalEndpoint: boolean;
  /** Folder this connection belongs to (null = root/unfiled). */
  folderId: string | null;
  /** NanoGPT, Claude (Subscription) and OpenAI (ChatGPT): whether the subscription usage widget is shown. */
  showUsageWidget: boolean;
  /** Claude (Subscription) and OpenAI (ChatGPT): which plan windows the usage widget shows. */
  showUsageFiveHour: boolean;
  showUsageWeekly: boolean;
  /** Manual sort order within a folder (lower = higher). 0 = use default sort. */
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

/** A folder for organising API connections in the Connections panel. */
export interface ConnectionFolder {
  id: string;
  name: string;
  color: string;
  /** A lucide icon name; null shows the plain folder icon. */
  icon?: string | null;
  sortOrder: number;
  collapsed: boolean;
  /** The folder this one sits inside (#10402); null at the top level. */
  parentId?: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Model information returned from a provider. */
export interface ModelInfo {
  id: string;
  name: string;
  maxContext: number;
  provider: APIProvider;
  capabilities: ModelCapabilities;
}

/** What a model supports. */
export interface ModelCapabilities {
  streaming: boolean;
  toolUse: boolean;
  vision: boolean;
  reasoning: boolean;
}

/** A provider's HTTP 401/403 refusal, independent of its human-readable message. */
export type ConnectionTestAuthErrorCode = "AUTH_REJECTED";

export type ConnectionTestErrorCode =
  | ConnectionTestAuthErrorCode
  | "invalid_source"
  | "invalid_url"
  | "needs_relinking"
  | "missing_key"
  | "missing_model"
  | "no_answer"
  | "timeout"
  | "cancelled"
  | "network"
  | "invalid_response"
  | "partial_response"
  | "private_address"
  | `http_${number}`;

/** Test result for a connection. */
export interface ConnectionTestResult {
  success: boolean;
  message: string;
  latencyMs: number;
  modelName: string | null;
  decisionProbability?: number;
  /** AUTH_REJECTED for provider HTTP 401/403; Decision tests also return their existing diagnostic codes. */
  errorCode?: ConnectionTestErrorCode;
  /** A Decision connection's limit during chats, to compare `latencyMs` with. */
  timeLimitMs?: number;
  /** How long this Decision test waited before giving up. */
  testTimeoutMs?: number;
  /** A chat-model Decision connection: whether the server returned log-probabilities. */
  logprobs?: boolean;
  /** A chat-model Decision connection: whether the model answered without thinking first. */
  answersDirectly?: boolean;
}

/**
 * App-wide default embedding source: a connection id, or LOCAL_SIDECAR_CONNECTION_ID.
 *
 * Used only when the connection in play sets neither an embedding model nor an Embedding
 * Connection of its own, so per-connection settings keep winning. Empty means no default:
 * those connections fall back to the built-in local embedder.
 */
export const DEFAULT_EMBEDDING_CONNECTION_SETTINGS_KEY = "default-embedding-connection";

export type PlanUsageWindowId = "five_hour" | "seven_day";

/**
 * One rate-limit window of a subscription plan, in the shape the NanoGPT quota
 * windows use so the usage widget draws both with one bar. Plans report
 * percentages only, so `used` and `remaining` are always null.
 */
export interface PlanUsageWindow {
  id: PlanUsageWindowId;
  used: null;
  remaining: null;
  /** A fraction, not a percentage. Null means the plan did not report it. */
  percentUsed: number | null;
  /** UNIX epoch milliseconds. */
  resetAt: number | null;
  degraded: false;
}

/** The rate-limit windows of the plan behind a Claude (Subscription) or OpenAI (ChatGPT) connection. */
export interface PlanUsage {
  provider: "claude_subscription" | "openai_chatgpt";
  /** The plan name the provider reports ("pro", "plus", ...), or null. */
  plan: string | null;
  windows: PlanUsageWindow[];
}

/**
 * Whether Claude (Subscription) has a Claude Code to run on the server's computer. `ready`: the install's own build,
 * the computer's own Claude Code or a downloaded build. `missing`: Marinara downloads it the first time a person tests
 * or uses the connection. `unavailable`: there is none and Marinara does not download one here (`error` says why).
 */
export interface ClaudeCodeStatus {
  state: "ready" | "missing" | "downloading" | "failed" | "unavailable";
  /** The build's size on disk, when known. */
  sizeBytes: number | null;
  downloadedBytes: number;
  totalBytes: number;
  error: string | null;
  /**
   * Signing in to Claude from the connection window. Present only where the server offers it: in the desktop app, to a
   * request from the app's own computer, since the browser opens there. Elsewhere people run `claude login`.
   */
  signIn?: ClaudeSignInStatus;
}

/**
 * Whether Claude Code on the server's computer has a login (`unknown` when Claude Code is not there yet or the check
 * failed), and the sign-in the connection window started: `starting` while Claude Code downloads or is checked,
 * `waiting` while the browser is open for the person to finish there, `failed` with the reason (no address in it).
 */
export interface ClaudeSignInStatus {
  account: "signed_in" | "signed_out" | "unknown";
  state: "idle" | "starting" | "waiting" | "failed";
  error: string | null;
}

/** Whether the connection window offers to sign in: offered here, nobody signed in, and no key of the connection's own. */
export function showsClaudeSignIn(status: ClaudeCodeStatus | undefined, connectionHasKey: boolean): boolean {
  return !!status?.signIn && status.signIn.account !== "signed_in" && !connectionHasKey;
}
