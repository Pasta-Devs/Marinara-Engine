// ──────────────────────────────────────────────
// LLM Provider — Registry & Factory
// ──────────────────────────────────────────────
import { chatRequestBaseUrl } from "@marinara-engine/shared";
import { OpenAIProvider } from "./providers/openai.provider.js";
import { OpenAIChatGPTProvider } from "./providers/openai-chatgpt.provider.js";
import { AnthropicProvider } from "./providers/anthropic.provider.js";
import { ClaudeSubscriptionProvider } from "./providers/claude-subscription.provider.js";
import { GrokSubscriptionProvider } from "./providers/grok-subscription.provider.js";
import { GoogleProvider } from "./providers/google.provider.js";
import type { BaseLLMProvider } from "./base-provider.js";
import { getLocalSidecarProvider } from "./local-sidecar.js";
import { withConnectionDefaultParameters } from "./connection-default-provider.js";
import { withConnectionAdmissionProvider } from "../generation/connection-admission.js";
import { withRateLimitAwareProvider } from "./rate-limit-aware-provider.js";
import { withSharedGpuTurnProvider } from "../generation/shared-gpu-turns.js";

export function normalizeCohereOpenAIBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, "");
  const lower = trimmed.toLowerCase();

  if (lower.includes("/compatibility/v1")) return trimmed;
  if (
    lower === "https://api.cohere.com" ||
    lower === "https://api.cohere.ai" ||
    lower === "https://api.cohere.com/v1" ||
    lower === "https://api.cohere.ai/v1" ||
    lower === "https://api.cohere.com/v2" ||
    lower === "https://api.cohere.ai/v2"
  ) {
    return "https://api.cohere.ai/compatibility/v1";
  }

  return trimmed;
}

/**
 * Factory that creates the correct LLM provider for a given provider type.
 */
export function createLLMProvider(
  provider: string,
  baseUrl: string,
  apiKey: string,
  maxContext?: number | null,
  openrouterProvider?: string | null,
  maxTokensOverride?: number | null,
  /** Claude (Subscription) only. When true, asks the Agent SDK to use fast-mode routing. */
  claudeFastMode?: boolean,
  /** Retained positional argument for existing callers; tools no longer depend on the model catalog. */
  _treatAsLocalEndpoint?: boolean,
  /** Stored connection defaults. Custom Parameters are bound to every text request made by this provider. */
  defaultParameters?: unknown,
  /** Configured connection ID for direct foreground calls. Fallback wrappers admit their providers separately. */
  connectionId?: string,
): BaseLLMProvider {
  const normalizedMaxContext =
    typeof maxContext === "number" && Number.isFinite(maxContext) && maxContext > 0
      ? Math.floor(maxContext)
      : undefined;
  const normalizedMaxTokensOverride =
    typeof maxTokensOverride === "number" && Number.isFinite(maxTokensOverride) && maxTokensOverride > 0
      ? Math.floor(maxTokensOverride)
      : undefined;

  // The on-device model is not an HTTP endpoint: it has its own provider and no key, gate or throttle.
  if (provider === "local_sidecar") return getLocalSidecarProvider();
  // Providers append paths like "/chat/completions". A saved base URL ending in "/" would send "//chat/completions",
  // which llama.cpp answers with 404 (#9097), and a full "/chat/completions" address would repeat it (#10193).
  // Not every caller resolves the URL through resolveBaseUrl, so trim here.
  baseUrl = chatRequestBaseUrl(provider, baseUrl);
  let resolved: BaseLLMProvider;
  switch (provider) {
    case "decision":
      throw new Error("Decision connections cannot generate chat or agent output.");
    case "openai":
    case "openrouter":
    case "nanogpt":
    case "xai":
    case "mistral":
    case "arli":
    case "zai":
    case "deepseek":
      resolved = new OpenAIProvider(
        baseUrl,
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
        provider,
      );
      break;
    case "custom":
      resolved = new OpenAIProvider(
        baseUrl,
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
        "custom",
      );
      break;
    case "openai_chatgpt":
      resolved = new OpenAIChatGPTProvider(
        baseUrl,
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
      );
      break;
    case "cohere":
      resolved = new OpenAIProvider(
        normalizeCohereOpenAIBaseUrl(baseUrl),
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
        "cohere",
      );
      break;
    case "anthropic":
      resolved = new AnthropicProvider(
        baseUrl,
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
      );
      break;
    case "claude_subscription":
      resolved = new ClaudeSubscriptionProvider(
        baseUrl,
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
        claudeFastMode ?? false,
      );
      break;
    case "grok_subscription":
      resolved = new GrokSubscriptionProvider(
        baseUrl,
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
      );
      break;
    case "google":
      resolved = new GoogleProvider(
        baseUrl,
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
      );
      break;
    case "google_vertex":
      resolved = new GoogleProvider(
        baseUrl,
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
        "google_vertex",
      );
      break;
    default:
      resolved = new OpenAIProvider(
        baseUrl,
        apiKey,
        normalizedMaxContext,
        openrouterProvider,
        normalizedMaxTokensOverride,
        "custom",
      );
      break;
  }
  // Innermost, so a turn on a shared GPU is held only while the request is with the backend.
  const configured = withSharedGpuTurnProvider(withConnectionDefaultParameters(resolved, defaultParameters), baseUrl);
  if (!connectionId) return configured;
  // Pace + pause/resume outside the admission (concurrency) gate so a proxy 429 retries the same
  // connection before any fallback decision, and the per-connection throttle applies to everyone.
  return withRateLimitAwareProvider(withConnectionAdmissionProvider(configured, connectionId), connectionId);
}
