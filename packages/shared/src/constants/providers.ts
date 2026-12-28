import type { APIProvider } from "../types/connection.js";

export interface ProviderDefinition {
  id: APIProvider;
  name: string;
  defaultBaseUrl: string;
  modelsEndpoint: string;
  supportsStreaming: boolean;
  /** Whether the API key is sent via Authorization header (vs custom header) */
  usesAuthHeader: boolean;
  /** Custom header name for API key (e.g. "x-api-key" for Anthropic) */
  apiKeyHeader: string | null;
  /** Where a user gets a key for this service (Add connection and the connection editor link to it). */
  keyUrl?: string;
  /** The company's own privacy policy. A phone links to it before it sends the first chat there. */
  privacyUrl?: string;
  /** How the service is paid for, shown as a badge when adding a connection. No prices: they change. */
  billing?: ProviderBilling;
  /** Set when it serves OpenAI-style `/chat/completions`; a decision Model on it reads log-probabilities there. */
  protocol?: "openai_chat";
  /** Set when the service reports subscription usage that the usage meter can show. */
  subscriptionUsage?: boolean;
}

export type ProviderBilling = "pay_per_use" | "plan" | "local" | "free_tier";

/** Connections that can't answer a chat request: pictures, video, audio and decisions. */
export const NON_CHAT_PROVIDERS: readonly APIProvider[] = [
  "image_generation",
  "video_generation",
  "audio_generation",
  "audio",
  "decision",
];

/** Whether a connection of this provider can answer a chat or agent request. */
export function isChatProvider(provider: unknown): boolean {
  return !(NON_CHAT_PROVIDERS as readonly unknown[]).includes(provider);
}

/** Whether a connection keeps its fetched model list. Claude (Subscription) answers from a built-in list. */
export function connectionSavesModelList(provider: string): boolean {
  return isChatProvider(provider) && provider !== "claude_subscription";
}

/** Whether a Connection of this provider answers OpenAI-style `/chat/completions` requests. */
export function speaksOpenAIChat(provider: string | null | undefined): boolean {
  return PROVIDERS[provider as APIProvider]?.protocol === "openai_chat";
}

/**
 * The address a connection's requests are built from, without a trailing slash. An OpenAI-style chat address may be
 * the whole `/chat/completions` endpoint (#10193): chat, Responses, the model list and the checks use the part before it.
 */
export function chatRequestBaseUrl(provider: string | null | undefined, address: string): string {
  // A loop, not /\/+$/: that regex backtracks quadratically on a long run of slashes (CodeQL js/polynomial-redos).
  let end = address.length;
  while (end > 0 && address.charCodeAt(end - 1) === 47) end--;
  const trimmed = address.slice(0, end);
  return speaksOpenAIChat(provider) ? trimmed.replace(/\/chat\/completions$/iu, "") : trimmed;
}

export const LOCAL_AUTH_PROVIDERS = ["openai_chatgpt", "claude_subscription", "grok_subscription"] as const;

/** These subscription transports send text only; they ignore native tool schemas. */
export function supportsNativeToolCalls(provider: string | null | undefined): boolean {
  return !!provider && provider !== "claude_subscription" && provider !== "grok_subscription";
}

/**
 * Providers whose usage meter shows a plan's rate-limit windows (a short one and
 * a weekly one, as percentages) that the connection can switch on separately.
 */
export function hasPlanUsageWindows(provider: string | null | undefined): boolean {
  return provider === "claude_subscription" || provider === "openai_chatgpt";
}

/** Providers whose connections can show a subscription usage meter. */
export function supportsSubscriptionUsageWidget(provider: string | null | undefined): boolean {
  return !!PROVIDERS[provider as APIProvider]?.subscriptionUsage || hasPlanUsageWindows(provider);
}

export function isLocalAuthProvider(provider: string | null | undefined): boolean {
  return LOCAL_AUTH_PROVIDERS.includes(provider as (typeof LOCAL_AUTH_PROVIDERS)[number]);
}

export function localAuthProviderBaseUrl(provider: string | null | undefined): string | null {
  switch (provider) {
    case "claude_subscription":
      return "claude-agent-sdk://local";
    case "openai_chatgpt":
      return "openai-chatgpt://codex-auth";
    case "grok_subscription":
      return "grok-cli://local";
    default:
      return null;
  }
}

export const PROVIDERS: Record<APIProvider, ProviderDefinition> = {
  audio_generation: {
    id: "audio_generation",
    name: "Music & Sound Effects",
    defaultBaseUrl: "https://api.elevenlabs.io",
    modelsEndpoint: "",
    supportsStreaming: false,
    usesAuthHeader: false,
    apiKeyHeader: null,
  },
  openai: {
    id: "openai",
    protocol: "openai_chat",
    name: "OpenAI",
    defaultBaseUrl: "https://api.openai.com/v1",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    keyUrl: "https://platform.openai.com/api-keys",
    privacyUrl: "https://openai.com/policies/privacy-policy/",
    billing: "pay_per_use",
  },
  openai_chatgpt: {
    id: "openai_chatgpt",
    name: "OpenAI (ChatGPT)",
    // No user-entered endpoint or API key. Marinara reads the local Codex
    // ChatGPT login and routes through ChatGPT's Codex backend.
    defaultBaseUrl: "",
    modelsEndpoint: "",
    supportsStreaming: true,
    usesAuthHeader: false,
    apiKeyHeader: null,
    privacyUrl: "https://openai.com/policies/privacy-policy/",
    billing: "plan",
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: false,
    apiKeyHeader: "x-api-key",
    keyUrl: "https://console.anthropic.com/settings/keys",
    privacyUrl: "https://www.anthropic.com/legal/privacy",
    billing: "pay_per_use",
  },
  claude_subscription: {
    id: "claude_subscription",
    name: "Claude (Subscription)",
    // No base URL — the Claude Agent SDK reads credentials stored locally by the
    // Claude Code CLI (`claude login`) and routes requests through Anthropic's
    // first-party endpoints on behalf of the signed-in Pro / Max account.
    defaultBaseUrl: "",
    modelsEndpoint: "",
    supportsStreaming: true,
    usesAuthHeader: false,
    apiKeyHeader: null,
    privacyUrl: "https://www.anthropic.com/legal/privacy",
    billing: "plan",
  },
  grok_subscription: {
    id: "grok_subscription",
    name: "Grok CLI (Subscription)",
    // No user-entered endpoint or API key. Marinara shells out to the local
    // Grok Build CLI, which reads credentials from `grok login`.
    defaultBaseUrl: "",
    modelsEndpoint: "",
    supportsStreaming: false,
    usesAuthHeader: false,
    apiKeyHeader: null,
    billing: "plan",
  },
  google: {
    id: "google",
    name: "Google Gemini",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: false,
    apiKeyHeader: "x-goog-api-key",
    keyUrl: "https://aistudio.google.com/apikey",
    privacyUrl: "https://policies.google.com/privacy",
    billing: "free_tier",
  },
  google_vertex: {
    id: "google_vertex",
    name: "Google Vertex AI",
    defaultBaseUrl: "https://us-central1-aiplatform.googleapis.com/v1/projects/YOUR_PROJECT_ID/locations/us-central1",
    modelsEndpoint: "/publishers/google/models",
    supportsStreaming: true,
    usesAuthHeader: false,
    apiKeyHeader: null,
    keyUrl: "https://cloud.google.com/vertex-ai/docs/authentication",
    privacyUrl: "https://policies.google.com/privacy",
    billing: "pay_per_use",
  },
  mistral: {
    id: "mistral",
    protocol: "openai_chat",
    name: "Mistral",
    defaultBaseUrl: "https://api.mistral.ai/v1",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    keyUrl: "https://console.mistral.ai/api-keys",
    privacyUrl: "https://legal.mistral.ai/terms/privacy-policy",
    billing: "pay_per_use",
  },
  cohere: {
    id: "cohere",
    protocol: "openai_chat",
    name: "Cohere",
    defaultBaseUrl: "https://api.cohere.ai/compatibility/v1",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    keyUrl: "https://dashboard.cohere.com/api-keys",
    privacyUrl: "https://cohere.com/privacy",
    billing: "pay_per_use",
  },
  openrouter: {
    id: "openrouter",
    protocol: "openai_chat",
    name: "OpenRouter",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    // Also lists its decision models (output `decisions`), which the Decision picker offers.
    modelsEndpoint: "/models?output_modalities=text,decisions",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    keyUrl: "https://openrouter.ai/keys",
    privacyUrl: "https://openrouter.ai/privacy",
    billing: "free_tier",
  },
  nanogpt: {
    id: "nanogpt",
    protocol: "openai_chat",
    name: "NanoGPT",
    defaultBaseUrl: "https://nano-gpt.com/api/v1",
    // Detailed catalog: the plain one omits context_length and max_output_tokens.
    modelsEndpoint: "/models?detailed=true&output_modalities=text,decisions",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    keyUrl: "https://nano-gpt.com/api",
    privacyUrl: "https://nano-gpt.com/legal/privacy-policy",
    billing: "pay_per_use",
    subscriptionUsage: true,
  },
  xai: {
    id: "xai",
    protocol: "openai_chat",
    name: "xAI / Grok",
    defaultBaseUrl: "https://api.x.ai/v1",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    keyUrl: "https://console.x.ai",
    billing: "pay_per_use",
  },
  arli: {
    id: "arli",
    protocol: "openai_chat",
    name: "Arli AI",
    defaultBaseUrl: "https://api.arliai.com/v1",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    keyUrl: "https://www.arliai.com/account",
    privacyUrl: "https://www.arliai.com/privacy",
    // Flat monthly plans: every model is in the plan, the tier limits size and speed.
    billing: "plan",
  },
  zai: {
    id: "zai",
    protocol: "openai_chat",
    name: "Z.AI",
    // Pay-as-you-go endpoint. The Coding Plan endpoint (/api/coding/paas/v4)
    // is licensed for Z.AI's listed tools only, so it is not the default here.
    defaultBaseUrl: "https://api.z.ai/api/paas/v4",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    keyUrl: "https://z.ai/manage-apikey/apikey-list",
    privacyUrl: "https://docs.z.ai/legal-agreement/privacy-policy",
    billing: "pay_per_use",
  },
  deepseek: {
    id: "deepseek",
    protocol: "openai_chat",
    name: "DeepSeek",
    // The OpenAI-format endpoint. DeepSeek also serves an Anthropic-format
    // endpoint at /anthropic, which this provider does not use.
    defaultBaseUrl: "https://api.deepseek.com/v1",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    keyUrl: "https://platform.deepseek.com/api_keys",
    privacyUrl: "https://cdn.deepseek.com/policies/en-US/deepseek-privacy-policy.html",
    billing: "pay_per_use",
  },
  custom: {
    id: "custom",
    protocol: "openai_chat",
    name: "OpenAI-compatible",
    defaultBaseUrl: "",
    modelsEndpoint: "/models",
    supportsStreaming: true,
    usesAuthHeader: true,
    apiKeyHeader: null,
    // No billing word: the address can be a free local server or a paid online service.
  },
  image_generation: {
    id: "image_generation",
    name: "Image Generation",
    defaultBaseUrl: "",
    modelsEndpoint: "",
    supportsStreaming: false,
    usesAuthHeader: true,
    apiKeyHeader: null,
  },
  video_generation: {
    id: "video_generation",
    name: "Video Generation",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    modelsEndpoint: "",
    supportsStreaming: false,
    usesAuthHeader: false,
    apiKeyHeader: "x-goog-api-key",
  },
  decision: {
    id: "decision",
    name: "Decision",
    defaultBaseUrl: "https://api.typesafe.ai",
    modelsEndpoint: "",
    supportsStreaming: false,
    usesAuthHeader: true,
    apiKeyHeader: null,
  },
  audio: {
    id: "audio",
    name: "Audio",
    // The per-source default is applied by the audio resolver; ElevenLabs is
    // the fullest-featured backend (speech + sound effects + music).
    defaultBaseUrl: "https://api.elevenlabs.io",
    modelsEndpoint: "",
    supportsStreaming: false,
    usesAuthHeader: false,
    apiKeyHeader: "xi-api-key",
  },
};
