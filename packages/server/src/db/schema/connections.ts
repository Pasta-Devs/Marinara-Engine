// ──────────────────────────────────────────────
// Schema: API Connections
// ──────────────────────────────────────────────
import { DEFAULT_CONNECTION_MAX_CONTEXT } from "@marinara-engine/shared";
import { fileTable, text, integer, real } from "../file-schema.js";

export const apiConnections = fileTable("api_connections", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  provider: text("provider", {
    enum: [
      "openai",
      "openai_chatgpt",
      "anthropic",
      "claude_subscription",
      "grok_subscription",
      "google",
      "google_vertex",
      "mistral",
      "cohere",
      "openrouter",
      "nanogpt",
      "xai",
      "arli",
      "zai",
      "deepseek",
      "custom",
      "image_generation",
      "video_generation",
      "audio_generation",
      "audio",
      "decision",
    ],
  }).notNull(),
  baseUrl: text("base_url").notNull().default(""),
  apiKeyEncrypted: text("api_key_encrypted").notNull().default(""),
  /**
   * NanoGPT: encrypted management token (usage:read scope) used only for the
   * subscription usage widget. Cannot authenticate inference endpoints.
   */
  managementTokenEncrypted: text("management_token_encrypted").notNull().default(""),
  /** NanoGPT, Claude (Subscription) and OpenAI (ChatGPT): whether the subscription usage widget is shown. */
  showUsageWidget: text("show_usage_widget").notNull().default("false"),
  /** Claude (Subscription) and OpenAI (ChatGPT): which plan windows the usage widget shows. */
  showUsageFiveHour: text("show_usage_five_hour").notNull().default("true"),
  showUsageWeekly: text("show_usage_weekly").notNull().default("true"),
  /** Imported endpoints stay unavailable until the user reviews and saves them locally. */
  profileImportReviewRequired: text("profile_import_review_required").notNull().default("false"),
  model: text("model").notNull().default(""),
  /** Model IDs pinned to the top of the model picker (JSON array). Travels with exports like other settings. */
  pinnedModels: text("pinned_models").notNull().default("[]"),
  /**
   * The model list last fetched from the provider, as JSON `{ fetchedAt, models }`. A re-fetchable cache:
   * never holds credentials, is left out of API responses and profile exports, and is cleared when the
   * provider, base URL or API key changes. Only a Model without a Connection (account) keeps it here; a linked
   * Model reads its Connection's `modelCatalogs` entry instead.
   */
  savedModels: text("saved_models"),
  imagePath: text("image_path"),
  /** Picture: null = service logo (or `imagePath` when uploaded), "brand:<key>", "letters:<XY>". */
  icon: text("icon"),
  maxContext: integer("max_context").notNull().default(DEFAULT_CONNECTION_MAX_CONTEXT),
  /** Where maxContext came from: "user", "server" (its own server reported it), "catalog", or "" (not recorded). */
  maxContextSource: text("max_context_source").notNull().default(""),
  isDefault: text("is_default").notNull().default("false"),
  /** Whether this language connection is the fallback for main generations (only one allowed). */
  fallbackForMain: text("fallback_for_main").notNull().default("false"),
  /** Whether this connection is part of the random-selection pool */
  useForRandom: text("use_for_random").notNull().default("false"),
  /** How often Weighted Shuffle picks this connection, relative to the rest of the pool */
  randomWeight: real("random_weight").notNull().default(1),
  /** Whether to enable Anthropic prompt caching */
  enableCaching: text("enable_caching").notNull().default("false"),
  /** Anthropic: use 1-hour prompt-cache TTL instead of the default 5-minute TTL. */
  anthropicExtendedCacheTtl: text("anthropic_extended_cache_ttl").notNull().default("false"),
  /** Anthropic prompt caching breakpoint depth from the newest message */
  cachingAtDepth: integer("caching_at_depth").notNull().default(5),
  /** Whether this connection is the default for all agents (only one allowed) */
  defaultForAgents: text("default_for_agents").notNull().default("false"),
  /** Category-aware fallback for language agents, image generation, or video generation. */
  fallbackForAgents: text("fallback_for_agents").notNull().default("false"),
  /** Model to use for embedding generation (e.g. text-embedding-3-small) */
  embeddingModel: text("embedding_model"),
  /**
   * Optional: this Model's own address on its Connection's server (e.g. `/proxy/openai` beside a Connection set
   * to `/proxy/google-ai`). Empty = the Connection's address. Used only while it is on the same origin as the
   * row's address, so the shared key never goes to another server.
   */
  modelBaseUrl: text("model_base_url"),
  /** Optional: separate base URL for the embedding backend (e.g. a second llama.cpp instance) */
  embeddingBaseUrl: text("embedding_base_url"),
  /** Optional: use a different connection for embeddings */
  embeddingConnectionId: text("embedding_connection_id"),
  /** OpenRouter: preferred provider for model routing (e.g. "Anthropic", "Google") */
  openrouterProvider: text("openrouter_provider"),
  /** Explicit image backend selection for image-generation connections */
  imageGenerationSource: text("image_generation_source"),
  /** ComfyUI: custom workflow JSON with placeholders (%prompt%, %width%, etc.) */
  comfyuiWorkflow: text("comfyui_workflow"),
  /** Image generation: explicitly selected service ID (e.g. "comfyui", "automatic1111"). Overrides URL inference. */
  imageService: text("image_service"),
  /** For endpoint-based image services (e.g. RunPod Serverless ComfyUI): the endpoint ID. */
  imageEndpointId: text("image_endpoint_id"),
  /** Instructions passed to the default language model before image generation. */
  imagePromptInstructions: text("image_prompt_instructions"),
  /** Optional: the image connection that draws this one's requests with reference pictures. Empty = this one. */
  imageReferenceConnectionId: text("image_reference_connection_id"),
  /** OpenAI GPT Image quality for this connection. */
  imageGenerationQuality: text("image_generation_quality").notNull().default("auto"),
  /** Explicit video backend selection for video-generation connections. */
  videoGenerationSource: text("video_generation_source"),
  /** Video generation: explicitly selected service ID. */
  videoService: text("video_service"),
  /** Instructions for the language model that writes video prompts for this connection. */
  videoPromptInstructions: text("video_prompt_instructions"),
  /** Audio backend for audio connections (openai | elevenlabs | pockettts | xai). */
  audioSource: text("audio_source"),
  audioGenerationSource: text("audio_generation_source"),
  audioGenerationCallbackUrl: text("audio_generation_callback_url"),
  audioSoundEffectsModel: text("audio_sound_effects_model"),
  audioGenerationLegacyConnectionId: text("audio_generation_legacy_connection_id"),
  decisionSource: text("decision_source"),
  credentialsFromConnectionId: text("credentials_from_connection_id"),
  /** Connection account this row belongs to (null = standalone). Deliberately not named *ConnectionId. */
  accountId: text("account_id"),
  maxStateTokens: integer("max_state_tokens"),
  /** A Decision connection's time limit in milliseconds; null uses the default. */
  decisionTimeoutMs: integer("decision_timeout_ms"),
  /** Whether this chat Model reads images: "reads", "text", or null (Automatic: its catalog decides). */
  imageInput: text("image_input"),
  /** Whether this image Model draws see-through pictures: "supported", "unsupported", or null (Automatic). */
  imageTransparency: text("image_transparency"),
  /** Default voice id/name for speech synthesis on this audio connection. */
  audioVoice: text("audio_voice"),
  /** How long a speech request on this audio connection may take, in milliseconds; null uses the default. */
  audioTimeoutMs: integer("audio_timeout_ms"),
  /** Whether this audio connection may generate game sound effects ("true"/"false"). */
  audioSoundEffects: text("audio_sound_effects").notNull().default("false"),
  /** Whether this audio connection may generate game music ("true"/"false"). */
  audioMusic: text("audio_music").notNull().default("false"),
  audioMusicEndpoint: text("audio_music_endpoint"),
  audioSoundEffectsEndpoint: text("audio_sound_effects_endpoint"),
  audioGenerationFormat: text("audio_generation_format").notNull().default("binary"),
  /** Default generation parameters (stored as JSON) for new chats using this connection */
  defaultParameters: text("default_parameters"),
  /** Optional prompt preset override for Roleplay chats using this connection */
  promptPresetId: text("prompt_preset_id"),
  /** Optional hard cap on max_tokens for the API response (for providers like DeepSeek that have lower limits). */
  maxTokensOverride: integer("max_tokens_override"),
  /** Maximum number of agent LLM jobs Marinara may run at once for this connection. */
  maxParallelJobs: integer("max_parallel_jobs").notNull().default(1),
  /** Optional cap on outbound requests per minute to this connection (null = unlimited). */
  maxRequestsPerMinute: integer("max_requests_per_minute"),
  /** Treat as a local/custom endpoint for Professor Mari JSON tool fallback behavior. */
  treatAsLocalEndpoint: text("treat_as_local_endpoint").notNull().default("false"),
  /**
   * Claude (Subscription) only. When "true", Marinara passes `settings.fastMode = true`
   * to the Claude Agent SDK, asking the SDK to use its faster, cheaper routing tier
   * (response speed up, but lower-quality model behind the scenes). When "false"
   * (default), Marinara explicitly forces fast mode off for every request so the
   * exact model chosen on the connection is what runs.
   */
  claudeFastMode: text("claude_fast_mode").notNull().default("false"),
  /** Folder this connection belongs to (null = root/unfiled). */
  folderId: text("folder_id"),
  /** Manual sort order within a folder (lower = higher). 0 = use default sort. */
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});
