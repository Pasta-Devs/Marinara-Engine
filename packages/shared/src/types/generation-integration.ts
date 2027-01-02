// Shared request contracts for host-owned generation. Keep provider implementations on the host.
import type { GenerationParameterSendMap } from "./prompt.js";
import type { ImageGenerationQuality } from "./connection.js";
import type {
  ImageGenerationDefaultsProfile,
  ComfyUiLoraSetting,
  NovelAiDefaults,
} from "./image-generation-defaults.js";
import type { SceneIllustrationCharacterPrompt } from "./sidecar.js";
import type { HapticDeviceCommand, HapticStatus } from "./haptic.js";

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /** Internal context-fitting hint: prompt data is preserved before chat history. */
  contextKind?: "prompt" | "history" | "injection";
  /**
   * Internal context-fitting hint: another speaker's history reply that individual group scoping sends with the user
   * role. It is never taken for the person's newest message.
   */
  scopedToUserRole?: boolean;
  /**
   * Internal context-fitting hint: where other speakers' scoped replies sit in this message after strict formatting
   * merged them into the person's turn (start offset and current text), so fitting can shorten them and keep the
   * person's own words whole. In a prompt of its own (an agent, a one-off request): where its chat, story and card texts
   * sit, in any message, so they give way before the instructions around them. `keepEnd`: the newest part stays.
   */
  scopedParts?: Array<{ start: number; text: string; keepEnd?: boolean }>;
  /**
   * Internal context-fitting hint: this user message holds the person's own turn, though formatting merged other
   * content into it (a post-history section or another speaker's reply) and it is no longer plain history.
   */
  holdsPersonTurn?: boolean;
  /** For tool result messages */
  tool_call_id?: string;
  /** For assistant messages with tool calls */
  tool_calls?: LLMToolCall[];
  /** Base64 data URLs for multimodal image inputs */
  images?: string[];
  /** Internal (#9342): `images` came from Professor Mari's `mari images look`, so her run's picture cap may trim them. */
  fromImageLook?: boolean;
  /** Base64 data URLs for provider-native file/document inputs */
  files?: Array<{
    type: string;
    data: string;
    filename?: string;
  }>;
  /** Base64 data URLs for provider-native audio/video inputs */
  media?: ChatMediaAttachment[];
  /** Provider-specific metadata (e.g. Gemini parts with thought signatures) */
  providerMetadata?: Record<string, unknown>;
  /**
   * Cache the prompt up to and including this message (Capability API 1.814). Anthropic puts a cache breakpoint
   * here whether or not `enableCaching` is on, keeping the last four, and then adds none of its own. A package call
   * through `api.runtime.languageModels` drops it when its connection's caching is off (1.840).
   */
  cacheBreakpoint?: boolean;
  /**
   * Internal: the last message of the older history part when a preset splits the history with Recent History. When
   * the connection caches, its history cache breakpoint goes here instead of Cache depth messages back.
   */
  historyCacheBreakpoint?: boolean;
}

export interface ChatMediaAttachment {
  kind: "audio" | "video";
  data: string;
  mimeType: string;
  filename?: string;
}

export interface LLMToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
  /** Provider-native fields the call came with, sent back with it unchanged on the next tool round:
   *  Gemini's OpenAI-compatible endpoint puts the call's thought signature in
   *  `extra_content.google.thought_signature`, and refuses the round without it. */
  extra_content?: Record<string, unknown>;
}

export interface LLMToolDefinition {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface ChatOptions {
  model: string;
  /**
   * Turn order on the built-in model: before-reply agents, then the reply, then agents
   * that run beside or after it, then everything else. Ignored by remote providers.
   */
  localPriority?: "prepare" | "reply" | "turn" | "background";
  temperature?: number;
  maxTokens?: number;
  /** Total context window limit for prompt + completion tokens. */
  maxContext?: number;
  /** Managed context must fail visibly instead of silently trimming scene history or instructions. */
  preserveContext?: boolean;
  /**
   * A chat send: context fitting never cuts the newest user message, and a prompt that cannot fit with it whole stops
   * with an error instead of going out without it.
   */
  keepLatestUserTurn?: boolean;
  /** When history must be trimmed to fit, drop it in whole steps of this many messages (chat `historyDropStep`). */
  historyDropStep?: number;
  topP?: number;
  topK?: number;
  minP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  stream?: boolean;
  stop?: string[];
  /** Tool/function definitions for function calling */
  tools?: LLMToolDefinition[];
  /** OpenAI-compatible tool selection policy for the current provider round. */
  toolChoice?: "auto" | "required";
  /** Enable provider-native prompt caching when supported */
  enableCaching?: boolean;
  /** Anthropic, Claude Subscription and Claude on OpenRouter: request a 1-hour prompt-cache TTL. */
  anthropicExtendedCacheTtl?: boolean;
  /**
   * Claude Subscription: the cache time a capability package call asked for (1.815). `anthropicExtendedCacheTtl`
   * wins; with neither, Claude's default for the account applies.
   */
  promptCacheTtl?: "5m" | "1h";
  /** Anthropic (and Claude or Qwen on OpenRouter) cache breakpoint depth from the newest message. 0 = newest message. */
  cachingAtDepth?: number;
  /** Told when the service read or wrote its prompt cache for this request, with a way to restart the cache's time. */
  onPromptCached?: (report: PromptCacheReport) => void;
  /** Only restart the cache's time: the provider sends the cached part again and asks for no reply. */
  keepCacheWarm?: boolean;
  /** Callback for streaming thinking/reasoning content */
  onThinking?: (chunk: string) => void;
  /** Prefer provider APIs that expose reasoning summaries when available */
  captureReasoning?: boolean;
  /** Callback for streaming text tokens as they arrive (used in tool path) */
  onToken?: (chunk: string) => void | Promise<void>;
  /**
   * onToken only shows the call is alive and the caller reads the reply from the result, so a fallback connection may
   * still answer after the primary streamed text and failed.
   */
  onTokenKeepaliveOnly?: boolean;
  /** Enable extended thinking (reasoning models) */
  enableThinking?: boolean;
  /**
   * Reasoning effort level for models that support it.
   * `none` is an explicit request to disable thinking; `undefined` leaves the
   * provider/model default untouched.
   */
  reasoningEffort?: "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
  /** When true, previous provider-native reasoning state is not reused. */
  excludePastReasoning?: boolean;
  /** Output verbosity for GPT-5+ models */
  verbosity?: "low" | "medium" | "high";
  /** Emit provider prompt debug logs even when normal debug logging is disabled. */
  debugMode?: boolean;
  /** OpenRouter-only service tier. */
  serviceTier?: "flex" | "priority" | null;
  /** Abort signal — when triggered, the in-flight LLM request should be cancelled. */
  signal?: AbortSignal;
  /**
   * Invoked when a rate-limit-aware retry pauses before re-attempting the request (proxy 429 /
   * per-connection throttle). Callers (e.g. Professor Mari) use this to surface a "paused,
   * resuming in Ns" indicator instead of appearing to hang.
   */
  onRateLimitPause?: (info: { attempt: number; delayMs: number; reason: "rate_limit" | "throttle" }) => void;
  /** Callback to receive the full response parts (for providers that return structured metadata like Gemini thought signatures) */
  onResponseParts?: (parts: unknown[]) => void;
  /** OpenRouter: preferred provider for model routing */
  openrouterProvider?: string | null;
  /** Encrypted reasoning items from a previous Responses API turn to replay for reasoning continuity */
  encryptedReasoningItems?: unknown[];
  /** Callback to receive encrypted reasoning items from the current response (store for next turn) */
  onEncryptedReasoning?: (items: unknown[]) => void;
  /** Callback to receive Chat Completions reasoning fields that must be replayed for some providers */
  onChatCompletionsReasoning?: (metadata: Record<string, unknown>) => void;
  /** Force a specific response format (e.g. { type: "json_object" } or a JSON schema config) */
  responseFormat?: { type: string; [key: string]: unknown };
  /** Raw provider request parameters merged into the outgoing request body. */
  customParameters?: Record<string, unknown>;
  /** Per-parameter request switches. Missing map preserves legacy send behavior. */
  enabledParameters?: GenerationParameterSendMap;
  /** Do not add inferred sampler/model parameters; max output tokens and customParameters still apply. */
  suppressModelParameters?: boolean;
  /**
   * Skip sending tools to the provider API and rely entirely on textual tool-call parsing.
   * Set by the local-sidecar provider when native tool calls are disabled (no --jinja),
   * because sending a tools array to a server started without Jinja templates produces
   * garbled or ignored output. The tools array is still used for parsing the response.
   */
  forceTextualToolCalls?: boolean;
}

/** Where a request went, as it was when it was sent: a connection can be edited while the reply is written. */
export interface PromptCacheTarget {
  connectionId: string | null;
  provider: string;
  baseUrl: string;
  model: string;
}

/** What a service cached for one request. */
export interface PromptCacheReport {
  /** When the request went out. The cache's time runs from here, not from the end of the reply. */
  startedAt: number;
  lifetimeMs: number;
  /** The service did not say how long it lasts, so `lifetimeMs` is only the usual time. */
  lifetimeAssumed?: boolean;
  /** Set when a fallback connection answered instead of the chat's own. */
  answeredBy?: PromptCacheTarget;
  /** The text of the cached part, or its end: enough to find the same place in the chat's next prompt. */
  cachedText?: string;
  /** Sends the cached part again without asking for a reply, which restarts its time. Missing when that can't work. */
  refresh?: (signal?: AbortSignal) => Promise<LLMUsage | undefined>;
}

/** Where a chat's prompt cache stands, for the cache timer. Relative times, so a phone's clock does not matter. */
export interface PromptCacheStatus {
  remainingMs: number;
  lifetimeMs: number;
  /** How often it was kept warm since the last reply. */
  refreshes: number;
  /** How often it may be: 0 = not at all (or it stopped), -1 = no limit. */
  refreshLimit: number;
  /** The chat's prompt no longer starts with what was cached, so the next message cannot reuse all of it. */
  changed: boolean;
}

/** Token usage statistics returned by the model */
export interface LLMUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedPromptTokens?: number;
  cacheWritePromptTokens?: number;
  /** Hidden reasoning tokens included in completion/output tokens by reasoning models. */
  completionReasoningTokens?: number;
  /** Audio output tokens included in completion/output tokens, when reported. */
  completionAudioTokens?: number;
  /** Predicted output tokens accepted by the model, when reported. */
  acceptedPredictionTokens?: number;
  /** Predicted output tokens rejected by the model but still counted in output usage. */
  rejectedPredictionTokens?: number;
  /** Provider-reported stream finish reason when usage is returned from a streaming generator. */
  finishReason?: "stop" | "tool_calls" | "length" | string;
}

/** Result from a non-streaming chat call that may include tool calls */
export interface ChatCompletionResult {
  content: string | null;
  toolCalls: LLMToolCall[];
  finishReason: "stop" | "tool_calls" | "length" | string;
  usage?: LLMUsage;
  /** Provider-native metadata to replay with the assistant message, e.g. DeepSeek reasoning_content */
  providerMetadata?: Record<string, unknown>;
}

export interface ContextFitResult {
  messages: ChatMessage[];
  maxContext?: number;
  maxTokens?: number;
  /** What the caller asked for, when fitting had to spend the reply budget on the prompt. */
  requestedMaxTokens?: number;
  inputBudget?: number;
  reservedTokens?: number;
  estimatedTokensBefore: number;
  estimatedTokensAfter: number;
  trimmed: boolean;
}

/** What a context fit cut from a prompt, saved alongside a generation so the UI can explain it later. */
export interface ContextFitSummary {
  trimmed: boolean;
  /** Messages tagged `contextKind: "history"` removed to make the prompt fit; excludes lorebook/system drops. */
  droppedHistory: number;
  tokensBefore: number;
  tokensAfter: number;
  inputBudget: number;
  /** Reply token budget before the fit may have shrunk it to make room for the prompt. */
  replyBudgetFrom: number;
  replyBudgetTo: number;
}

export type GenerationFallbackCategory = "main" | "agents" | "illustrator" | "video" | "feature";

/** Why the chat's own Model did not answer, so the fallback did. */
export type GenerationFallbackUnavailableReason = "off" | "needs_key" | "review" | "deleted";

/** Why the chosen connection failed before the fallback answered. */
export type GenerationFallbackReason =
  "rate_limit" | "auth" | "not_found" | "timeout" | "network" | "server" | "empty" | "error";

export type GenerationFallbackNotice = {
  category: GenerationFallbackCategory;
  /** The fallback Model that answered. */
  connectionId: string;
  connectionName: string;
  model: string;
  /** Set when the chat's own Model was unavailable and never tried; absent after a failed request. */
  reason?: GenerationFallbackUnavailableReason;
  /** The Model that could not answer, and its Connection (where "Fix" goes). */
  unavailableConnectionId?: string;
  unavailableName?: string;
  unavailableAccountId?: string;
  /** The connection that failed first, such as the random pool's pick (#7697). */
  failed?: {
    connectionId: string;
    connectionName?: string;
    model?: string;
    reason: GenerationFallbackReason;
    /** The HTTP status the failure came with, when it had one. */
    status?: number;
  };
  /** The agents whose request failed over, every one of them for a batched request (#10017). */
  agents?: GenerationFallbackAgent[];
};

export type GenerationFallbackAgent = {
  id: string;
  type: string;
  name: string;
  custom: boolean;
};

export type GenerationFallbackNotifier = (notice: GenerationFallbackNotice) => void | Promise<void>;

export type ConnectionAttemptOutcome = "completed" | "failed";
export type ConnectionAttemptFinalizer = (outcome: ConnectionAttemptOutcome) => void | Promise<void>;
export type ConnectionAdmissionMode =
  | { kind: "foreground" }
  | {
      kind: "background";
      beforeAttempt?: () => void | ConnectionAttemptFinalizer | Promise<void | ConnectionAttemptFinalizer>;
    }
  /**
   * A call that is a step inside someone else's attempt rather than an attempt of its own. It
   * takes no slot and leaves no foreground stamp, because the work it feeds is already admitted
   * and would otherwise be refused by its own preparation.
   */
  | { kind: "none" };

/** Native NovelAI image edit action sent to `/ai/generate-image`. */
export type ImageEditMode = "img2img" | "infill";
/** @deprecated Use ImageEditMode for provider-independent editing. */
export type NovelAiEditMode = ImageEditMode;

/** A looping GIF's timing. The Engine clamps it to 2..12 frames of 20..2000 ms (see resolveOpenAIGifAnimation). */
export interface ImageAnimation {
  frameCount?: number;
  frameDurationMs?: number;
}

/**
 * What a reference picture is for NovelAI V5 Precise Reference:
 * - `identity`: who the character is (avatar, Character Sheet, a Form's picture). "Prefer same outfit" off, so the
 *   prompt dresses them.
 * - `outfit`: the worn outfit on the character. "Prefer same outfit" on.
 * - `outfit-only`: only the clothes, worn by someone else in the picture. Sent as NovelAI's Outfit type.
 */
export type NovelAiReferenceRole = "identity" | "outfit" | "outfit-only";

export interface ImageGenRequest {
  prompt: string;
  /** OpenAI GPT Image generation quality. Ignored by unsupported services and models. */
  quality?: ImageGenerationQuality;
  negativePrompt?: string;
  width?: number;
  height?: number;
  /** The caller chose width and height on purpose, so NovelAI's "Choose resolution from character count" keeps them. */
  keepRequestedSize?: boolean;
  model?: string;
  /** For endpoint-based image services (e.g. RunPod): the endpoint/instance ID. */
  imageEndpointId?: string;
  /** Optional ComfyUI workflow JSON. Placeholders like %prompt%, %width%, %height%, %seed% will be replaced. */
  comfyWorkflow?: string;
  /** Optional connection-scoped generation defaults and API request parameters. */
  imageDefaults?: ImageGenerationDefaultsProfile | null;
  /** Allow this explicit image-generation connection to call local/private URLs. */
  allowLocalUrls?: boolean;
  /** Internal exact provider origin allowed to serve a private generated-image result. */
  privateImageResultOrigin?: string;
  /** Optional base64-encoded reference image for img2img / character consistency. */
  referenceImage?: string;
  /** Optional array of base64-encoded reference images (avatars). Providers that support multiple refs use all; others use the first. */
  referenceImages?: string[];
  /**
   * NovelAI V5 Precise Reference: false lets the prompt dress the referenced characters ("Prefer same outfit" off),
   * for callers whose prompt names the outfit. Default true keeps the reference's outfit, as V4.5 does.
   */
  preferReferenceOutfit?: boolean;
  /**
   * NovelAI V5 Precise Reference: what each picture in `referenceImages` is (same index), which picks its type and
   * "Prefer same outfit". A missing entry is sent as today (Character & Style, outfit on).
   */
  referenceRoles?: Array<NovelAiReferenceRole | null | undefined>;
  /** The reference image already is the requested canvas (an in-place edit such as a blink picture), so
   *  providers must keep its framing rather than compose a new picture around it. */
  referenceIsCanvas?: boolean;
  /** Explicit canvas edit. Supported operations depend on the selected image connection. */
  editMode?: ImageEditMode;
  /** Base64 or data-URL source canvas for img2img / inpainting edits. */
  sourceImage?: string;
  /** Base64 or data-URL binary mask (white = redraw, black = keep) for inpainting. */
  maskImage?: string;
  /** Denoising strength; each provider validates its supported range. */
  strength?: number;
  /** Extra noise injected before denoising in native NovelAI `img2img` (`0..0.99`). */
  noise?: number;
  /** Explicit seed used instead of resolving from connection defaults or random generation. */
  seedOverride?: number;
  /** Whether NovelAI `infill` preserves unmasked regions directly from the original image (default `true`). */
  addOriginalImage?: boolean;
  /** Optional structured per-character prompts. NovelAI V4/V4.5 maps these to native character captions. */
  characterPrompts?: SceneIllustrationCharacterPrompt[];
  /**
   * Return one looping GIF (image/gif) instead of a still; `{}` uses the Engine defaults (9 frames, 200 ms).
   * Only GPT Image 2.6 on an OpenAI connection makes one. The prompt is the only input: a request that also
   * carries a reference picture, or a connection that can't make GIFs, is refused before any paid call.
   */
  animation?: ImageAnimation;
  /** Request a transparent image background when the provider/model supports it. */
  transparentBackground?: boolean;
  /** The picture is a scene background (no characters). NovelAI can start it with its "background dataset" tag. */
  sceneBackground?: boolean;
  /** Keep uncompressed provider output for sprite/portrait processing that requires its original pixels and format. */
  preserveProviderOutput?: boolean;
  /** Optional caller-owned abort signal for cancelling long image requests. */
  signal?: AbortSignal;
  /** Emit the final provider request even when the global log level is above debug. */
  debugMode?: boolean;
  /** Defaults to foreground: the caller is servicing a user-visible request. */
  admissionMode?: ConnectionAdmissionMode;
  /** Called immediately before a configured fallback connection is attempted. */
  onFallback?: GenerationFallbackNotifier;
  /** Optional one-shot backup connection used only when the primary image request fails. */
  fallback?: {
    connectionId: string;
    connectionName: string;
    provider: string;
    source: string;
    baseUrl: string;
    apiKey: string;
    serviceHint: string;
    model: string;
    imageEndpointId?: string;
    comfyWorkflow?: string;
    imageDefaults?: ImageGenerationDefaultsProfile | null;
    quality?: ImageGenerationQuality;
    imageGenerationSource?: string;
    imageService?: string;
    /** Prompt compiled for this fallback connection's provider and defaults. */
    prompt?: string;
    /** `null` explicitly removes the primary connection's negative prompt. */
    negativePrompt?: string | null;
  };
}

export interface ImageGenResult {
  /** Base64-encoded image data */
  base64: string;
  /** MIME type (e.g. "image/png") */
  mimeType: string;
  /** File extension without dot */
  ext: string;
  /** Provider seed used for this generation when known (e.g. native NovelAI). */
  seed?: number;
  /** Pixel width measured from the returned image, when readable. */
  width?: number;
  /** Pixel height measured from the returned image, when readable. */
  height?: number;
  /** Resolved canvas sent by adapters that record their chosen request size. */
  requestSize?: { width: number; height: number };
  /** The provider-specific prompt used when a fallback connection rendered the image. */
  effectivePrompt?: string;
  effectiveNegativePrompt?: string;
  /** Present when a configured fallback connection produced the image. */
  effectiveConnection?: {
    connectionId: string;
    connectionName: string;
    provider: string;
    model: string;
  };
}

export type SaveImageToDiskOptions = {
  /**
   * Store one canonical file for images referenced by more than one gallery.
   * Gallery metadata remains responsible for deciding where the image appears.
   */
  shared?: boolean;
};

export type StagedGalleryImage = {
  filePath: string;
  promote: () => void;
  compensate: () => void;
};

export interface VideoReferenceImage {
  base64: string;
  mimeType: "image/png" | "image/jpeg";
  url?: string | null;
}

/** A picture of someone in the clip, for models that take such pictures beside the first frame. */
export interface VideoCharacterImage extends VideoReferenceImage {
  name: string;
}

export type VideoReferencePublicUploadExpiry = "1h" | "12h" | "24h" | "72h";

export interface VideoReferencePublicUploadOptions {
  enabled?: boolean;
  expiry?: VideoReferencePublicUploadExpiry | string | null;
}

export interface LtxDirectorPromptInput {
  globalPrompt: string;
  localPrompts: string;
  segmentLengths: string;
}

export interface VideoGenerationRequest {
  prompt: string;
  model?: string;
  // Gemini Omni currently takes duration guidance through the prompt, not video_config.
  durationSeconds: number;
  aspectRatio: "16:9" | "9:16";
  resolution?: "480p" | "720p" | "768p" | "1080p";
  referenceImage?: VideoReferenceImage | null;
  /** API-format workflow JSON for local ComfyUI video generation. */
  comfyWorkflow?: string;
  /** Optional LTX Director global/local prompt inputs for workflows using the matching placeholders. */
  ltxDirectorPrompt?: LtxDirectorPromptInput;
  /** Up to five connection-scoped LoRAs for custom ComfyUI workflow placeholders. */
  comfyLoras?: ComfyUiLoraSetting[];
  /**
   * Non-secret extra HTTP headers for local-backend requests (ComfyUI, SwarmUI).
   * Authentication stays host-managed: use the connection's API key field for that.
   */
  customHeaders?: Record<string, string>;
  /** Model-specific Atlas Cloud inputs saved on the connection for the selected model. */
  atlasModelOptions?: Record<string, unknown>;
  /** ComfyUI workflow frame rate exposed through %fps% and used by the legacy %length% macro. */
  fps?: number;
  lastFrameImage?: VideoReferenceImage | null;
  /** Only beside a first frame. What the model can't take is left out, and the last frame goes before these. */
  characterImages?: VideoCharacterImage[];
  publicReferenceUpload?: VideoReferencePublicUploadOptions | null;
  signal?: AbortSignal;
  /** UI debug mode: surface provider payload logging without LOG_LEVEL=debug. */
  debugMode?: boolean;
  /** Serialize this request with other media jobs using the same configured connection. */
  queue?: boolean;
  /** Stable configured connection ID used to scope queued media jobs. */
  connectionKey?: string;
  /** Called immediately before a configured fallback connection is attempted. */
  onFallback?: GenerationFallbackNotifier;
  /** Optional one-shot backup connection used only when the primary video request fails. */
  fallback?: {
    connectionId: string;
    connectionName: string;
    source: string;
    baseUrl: string;
    apiKey: string;
    serviceHint: string;
    model: string;
    comfyWorkflow?: string;
    comfyLoras?: ComfyUiLoraSetting[];
    /** Non-secret extra HTTP headers for the fallback connection's local-backend requests. */
    customHeaders?: Record<string, string>;
    atlasModelOptions?: Record<string, unknown>;
    fps?: number;
  };
}

export interface VideoGenerationResult {
  base64: string;
  mimeType: "video/mp4";
  ext: "mp4";
}

export interface CapabilityGalleryImageAnimationInput {
  connectionId: string;
  galleryImageId: string;
  prompt: string;
  durationSeconds?: number;
  aspectRatio?: "16:9" | "9:16";
  /** Use the illustration as both endpoints where the selected provider supports it. */
  loop?: boolean;
  /** The picture the clip ends on, as a data URL or bare base64. Wins over `loop`. */
  lastFrameImage?: string;
  /** Pictures of the people in the clip, the same kind of picture, in the order they matter. */
  characterImages?: Array<{ name: string; image: string }>;
  debugMode?: boolean;
  signal?: AbortSignal;
}

/** What a saved video connection makes of `animateGalleryImage`'s requests. */
export interface CapabilityVideoConnectionInfo {
  /** The shortest and longest clip in whole seconds, as animateGalleryImage would fit a request. */
  minSeconds: number;
  maxSeconds: number;
  /** The most characters of a prompt that reach it. */
  promptMaxLength: number;
  /** Whether a clip starts from the picture animateGalleryImage is given. */
  startsFromPicture: boolean;
  /** Whether the clip can end on `lastFrameImage`. */
  endsOnPicture: boolean;
  /** How many pictures of people go along with the start picture; 0 where none do. */
  characterPictures: number;
  /** The longest clip when either goes along; the same as `maxSeconds` on most services. */
  maxSecondsWithPictures: number;
  /** The connection's Video prompting instructions, "" when it has none. */
  instructions: string;
}

export type FallbackConnection = {
  id: string;
  name?: string | null;
  provider: string;
  baseUrl: string | null;
  apiKey: string;
  model: string;
  maxContext?: number | null;
  openrouterProvider?: string | null;
  maxTokensOverride?: number | null;
  defaultParameters?: unknown;
  maxParallelJobs?: number | null;
  enableCaching?: string | boolean | null;
  anthropicExtendedCacheTtl?: string | boolean | null;
  cachingAtDepth?: number | null;
  claudeFastMode?: string | boolean | null;
  treatAsLocalEndpoint?: string | boolean | null;
};

export type GenerationProviderOrigin = { kind: "primary" } | { kind: "fallback"; provider: string; model: string };

/** Public provider operations; credentials and implementation details remain on the host. */
export interface CapabilityIntegrationProvider {
  readonly maxContextValue: number | null;
  readonly maxTokensOverrideValue: number | null;
  chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown>;
  chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult>;
  embed(texts: string[], model: string, signal?: AbortSignal): Promise<number[][]>;
}

export interface CapabilityConnectionFallbackOptions {
  primary: CapabilityIntegrationProvider;
  primaryConnectionId: string;
  /** Names the primary in the fallback notice; without it the notice names only its model. */
  primaryConnectionName?: string | null;
  fallbackConnection: FallbackConnection | null | undefined;
  fallbackBaseUrl: string;
  category: "main" | "agents" | "feature";
  onFallback?: GenerationFallbackNotifier;
  onProviderUsed?: (origin: GenerationProviderOrigin) => void;
  admissionMode?: ConnectionAdmissionMode;
  primarySupportsAssistantReasoningPrefill?: boolean;
  fallbackSupportsAssistantReasoningPrefill?: boolean;
}

/** Capability API 1.31: call the live host integrations instead of bundling provider forks. */
export interface CapabilityIntegrationHost {
  llm: {
    createProvider(
      provider: string,
      baseUrl: string,
      apiKey: string,
      maxContext?: number | null,
      openrouterProvider?: string | null,
      maxTokensOverride?: number | null,
      claudeFastMode?: boolean,
      treatAsLocalEndpoint?: boolean,
      defaultParameters?: unknown,
      connectionId?: string,
    ): CapabilityIntegrationProvider;
    withFallback(options: CapabilityConnectionFallbackOptions): CapabilityIntegrationProvider;
    localSidecar(): CapabilityIntegrationProvider;
  };
  images: {
    generate(
      source: string,
      baseUrl: string,
      apiKey: string,
      serviceHint: string,
      request: Omit<ImageGenRequest, "allowLocalUrls" | "privateImageResultOrigin">,
    ): Promise<ImageGenResult>;
    save(chatId: string, base64: string, ext: string, options?: SaveImageToDiskOptions): string;
    remove(filePath: string): void;
    stage(chatId: string, base64: string, ext: string): StagedGalleryImage;
    sweepStaged(): number;
    resolveNovelAiRequestSize(request: ImageGenRequest, defaults?: NovelAiDefaults): { width: number; height: number };
    /** Capability API 1.341. Lists a saved image in the chat's gallery. Requires `storage`. */
    addToChatGallery?(input: CapabilityChatGalleryImageInput): Promise<{ id: string }>;
    /**
     * Capability API 1.341. Lists a saved image in the galleries of the characters and personas it shows, as
     * Engine-generated images are. Requires `storage`.
     */
    persistToEntityGalleries?(
      input: CapabilityEntityGalleryImageInput,
    ): Promise<{ characterCount: number; personaCount: number }>;
  };
  videos: {
    /** Capability API 1.384. Animate a saved Global Gallery image using a saved video connection.
     *  Requires `network` and `storage`; credentials stay in the host. The package owns the returned video. */
    animateGalleryImage?(input: CapabilityGalleryImageAnimationInput): Promise<VideoGenerationResult>;
    /** Capability API 1.881. What a saved video connection makes, for a package that writes the prompt itself.
     *  Requires `network`; may read the provider's list of models. */
    describe?(connectionId: string): Promise<CapabilityVideoConnectionInfo>;
    generate(
      source: string,
      baseUrl: string,
      apiKey: string,
      serviceHint: string,
      request: VideoGenerationRequest,
    ): Promise<VideoGenerationResult>;
    save(chatId: string, base64: string): Promise<string>;
    remove(filePath: string): Promise<void>;
    resolveDuration(
      source: string,
      serviceHint: string,
      request: Pick<VideoGenerationRequest, "durationSeconds" | "referenceImage" | "resolution">,
    ): number;
    resolveReferenceUpload(
      enabled: boolean,
      defaults:
        | {
            temporaryPublicReferenceUploadEnabled?: boolean | null;
            temporaryPublicReferenceUploadExpiry?: string | null;
          }
        | null
        | undefined,
    ): VideoReferencePublicUploadOptions | null;
  };
  /**
   * The speech-to-text server set in Connections. Optional so a package feature-detects it and keeps
   * its own transcription on an older Engine. Requires the `network` permission.
   */
  speech?: {
    /** Transcribe recorded audio. Resolves null while no server is turned on, so the caller keeps its own path. */
    transcribe(audio: Uint8Array, options?: CapabilitySpeechTranscribeOptions): Promise<string | null>;
    /**
     * Capability API 1.341. Transcribe a PCM WAV recording with the Local Whisper model downloaded in Connections.
     * Rejects with the Engine's message when Local Whisper is not downloaded.
     */
    transcribeLocal?(wav: Uint8Array): Promise<string>;
  };
  /** Capability API 1.341. The Engine's connection admission: background work waits for the user's own requests. */
  admission?: {
    /** Wraps a provider this host created so each request takes a slot on the connection. */
    withProvider(
      provider: CapabilityIntegrationProvider,
      connectionId: string,
      mode?: ConnectionAdmissionMode,
    ): CapabilityIntegrationProvider;
    /** Runs one attempt on the connection under the Engine's admission rules. */
    run<T>(connectionId: string, mode: ConnectionAdmissionMode, operation: () => Promise<T>): Promise<T>;
    /** Takes the background slot when the connection is idle; call `release` when the work ends. */
    tryBackground(
      connectionId: string,
      at?: Date,
    ): { acquired: false } | { acquired: true; release(outcome?: ConnectionAttemptOutcome): void };
    /** True for the Engine's own admission errors (busy connection, rejected or unfinished attempt). */
    isFailure(error: unknown): boolean;
  };
  /** Capability API 1.341. The Engine's one Intiface Central connection. Requires `network`. */
  haptics?: {
    status(): HapticStatus;
    /** Connects when not connected yet. Without a URL it uses the last one or the Engine's default. */
    connect(url?: string): Promise<void>;
    executeCommand(command: HapticDeviceCommand): Promise<void>;
  };
  /** Capability API 1.341. The Music DJ agent's Spotify account. Requires `network`. */
  spotify?: {
    /** True when Spotify is connected with the playback scope. Resolves false on any failure. */
    commandsAvailable(): Promise<boolean>;
    /**
     * Finds and plays a song. Rejects with the Engine's `ConversationSpotifyCommandError` (`name`
     * "ConversationSpotifyCommandError", `status`, `code`); the codes "spotify_unavailable" and
     * "missing_playback_scope" mean Spotify is not set up, so callers drop the command quietly.
     */
    playSong(input: { title: string; artist: string }): Promise<{ track: { name: string; artist: string } }>;
  };
}

/** A saved image to list in a chat's gallery (capability API 1.341). */
export interface CapabilityChatGalleryImageInput {
  chatId: string;
  /** The path `images.save` returned. */
  filePath: string;
  prompt: string;
  provider: string;
  model: string;
  width: number;
  height: number;
}

/** A saved image to list in character and persona galleries (capability API 1.341). */
export interface CapabilityEntityGalleryImageInput {
  /** The path `images.save` returned. */
  sourceFilePath: string;
  sourceChatImageId?: string | null;
  characterIds?: string[];
  personaIds?: string[];
  prompt: string;
  provider: string;
  model: string;
  width: number;
  height: number;
  signal?: AbortSignal;
  /** false lists it nowhere, as when automatic gallery saving is off. */
  enabled?: boolean;
}

export interface CapabilitySpeechTranscribeOptions {
  /** Upload name, such as "call-audio.wav". */
  filename?: string;
  /** Audio media type, such as "audio/wav". */
  mimeType?: string;
  signal?: AbortSignal;
}
