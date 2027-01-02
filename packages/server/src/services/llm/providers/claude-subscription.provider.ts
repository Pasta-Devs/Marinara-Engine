// LLM Provider — Claude (Subscription via Claude Agent SDK)
//
// Routes chat requests through the locally-installed Claude Agent SDK so the
// signed-in Pro / Max subscription is used for billing instead of an
// `sk-ant-*` API key. The SDK shells out to the Claude Code CLI (which must
// be installed on the host: `npm i -g @anthropic-ai/claude-code` followed by
// `claude login`). When `apiKey` is supplied on the connection, it is
// forwarded as `ANTHROPIC_API_KEY` and the SDK falls back to API billing —
// useful as a safety net if subscription auth is unavailable.
//
// This provider only supports text chat — built-in agent tools (Bash, Read,
// Write, etc.) are explicitly disabled because Marinara drives its own
// agent/tool layer.
//
// References:
//   • Subscription terms: Anthropic permits Claude Code / Agent SDK usage on
//     the user's own machine under their Pro / Max subscription. This is the
//     same mechanism Zed and other IDE integrations use.
//   • SDK docs: https://docs.anthropic.com/en/docs/claude-code/sdk
//
import { fileURLToPath, join, resolve } from "../../../platform/host-path.js";
import {
  isClaudeAdaptiveOnlyNoSamplingModel,
  isClaudeSonnet55Model,
  isClaudeStrictRequestModel,
  isClaudeManualThinkingModel,
  resolveProviderReasoningEffort,
  shouldSuppressUnknownModelParameters,
} from "@marinara-engine/shared";
import {
  BaseLLMProvider,
  markLlmRequestActivity,
  markLlmThinking,
  type ChatMessage,
  type ChatOptions,
  type LLMUsage,
} from "../base-provider.js";
import { resolveAnthropicAdaptiveEffort, supportsAnthropicThinkingDisable } from "./anthropic.provider.js";
import { logger } from "../../../lib/logger.js";
import { pathExists } from "../../../platform/files.js";
import { isClaudeSubscriptionResumeEnabled } from "../../../config/runtime-config.js";
import {
  assembleEntries,
  currentToSdkUserMessage,
  markHistoryCacheEntry,
  splitHistoryCacheIndex,
  splitHistoryForResume,
  type CacheControl,
} from "./claude-subscription/jsonl-entries.js";
import { historyCacheAnchorIndex } from "../history-cache-breakpoint.js";
import { PROMPT_CACHE_5_MINUTES_MS, PROMPT_CACHE_HOUR_MS, cacheRefresher } from "../prompt-cache-refresh.js";
import { ResumeSessionStore, resumeScratchCwd } from "./claude-subscription/session-store.js";
import { claudeCodeExecutableOption, claudeSignInAdvice, SDK_VERSION } from "./claude-subscription/installed-cli.js";
import { claudeCodeEnv } from "./claude-subscription/process-env.js";
import {
  collectSdkErrorDetails,
  extractSystemPrompt,
  renderTranscript,
  singleMessageIterable,
} from "./claude-subscription/sdk-format.js";

/**
 * Standard API cost equivalents, not subscription billing. Claude chooses its
 * default TTL by billing path, so use the reported 5m/1h write buckets.
 */
const CACHE_WRITE_5M_COST_MULTIPLIER = 1.25;
const CACHE_WRITE_1H_COST_MULTIPLIER = 2;
const CACHE_READ_COST_MULTIPLIER = 0.1;

/** Claude Code mod that removes the coding-agent context the CLI adds to every
 * chat. Plain files under `src/assets`, which the build copies to `dist/assets`. */
const CHAT_CONTEXT_PLUGIN_DIR = fileURLToPath(new URL("../../../assets/claude-code-plugin", import.meta.url));
const CHAT_CONTEXT_PLUGIN_NAME = "marinara-chat-context";
const CHAT_CONTEXT_PLUGIN_FILES = [".claude-plugin/plugin.json", "hooks/hooks.json", "hooks/register.mjs"];

/**
 * Refuse to start a request without the chat-context mod. This runs before the
 * SDK: the CLI sends its request without waiting for Marinara to read `init`,
 * so a load error reported there arrives too late to stop it.
 */
export function assertChatContextPlugin(dir = CHAT_CONTEXT_PLUGIN_DIR): void {
  const missing = CHAT_CONTEXT_PLUGIN_FILES.filter((file) => !pathExists(join(dir, file)));
  if (missing.length > 0) {
    throw new Error(
      `Claude (Subscription) needs Marinara's chat-context plugin, which keeps your account email and this computer's details out of the prompt. Missing from ${dir}: ${missing.join(", ")}. Reinstall or update Marinara, then try again.`,
    );
  }
}

/** Model-generation SDK options that Custom Parameters may tune. Everything
 * else owns process, tool, filesystem, environment, or session behavior and
 * must remain under the provider's text-only isolation policy. */
const CUSTOMIZABLE_SDK_OPTION_KEYS = [
  "betas",
  "effort",
  "fallbackModel",
  "maxBudgetUsd",
  "maxThinkingTokens",
  "model",
  "outputFormat",
  "taskBudget",
  "thinking",
] as const;

/**
 * Lazy import wrapper. The SDK is heavy and pulls in optional native pieces;
 * keeping the import inside `chat()` avoids loading it for the (common) case
 * where no `claude_subscription` connection has been used yet.
 */
type SdkModule = typeof import("@anthropic-ai/claude-agent-sdk");
let cachedSdk: Promise<SdkModule> | null = null;
export function loadSdk(): Promise<SdkModule> {
  if (!cachedSdk) {
    cachedSdk = import("@anthropic-ai/claude-agent-sdk").catch((err) => {
      cachedSdk = null;
      throw new Error(
        `Failed to load @anthropic-ai/claude-agent-sdk. Install Claude Code on this host (npm i -g @anthropic-ai/claude-code) and run \`claude login\` once. Underlying error: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    });
  }
  return cachedSdk;
}

function formatClaudeSdkError(err: unknown, ownKey: boolean): string {
  const parts = collectSdkErrorDetails(err);
  const message = parts.length > 0 ? parts.join(" | ") : err instanceof Error ? err.message : String(err);
  if (/Claude Code request failed/i.test(message)) {
    return `${message}. ${claudeSignInAdvice(
      `Confirm \`claude login\` was run by the same OS user/HOME as the Marinara server, or set ANTHROPIC_API_KEY/CLAUDE_CODE_OAUTH_TOKEN in the server environment. HOME=${process.env.HOME ?? "unset"}`,
      ownKey,
    )}.`;
  }
  return message;
}

/**
 * Hard stop for Claude Code's startup (`init`) message. Marinara runs Claude Code with no tools and
 * permission checks off, so any MCP server or tool listed there (usually the account's claude.ai
 * connectors, which a Claude Code that ignores `ENABLE_CLAUDEAI_MCP_SERVERS=false` still loads) aborts
 * the request before the model turn is used.
 */
export function stopIfClaudeCodeExposesMcp(
  init: { mcp_servers: Array<{ name: string; status: string }>; tools: string[]; claude_code_version?: string },
  abortController: AbortController,
): void {
  const mcpTools = init.tools.filter((tool) => tool.startsWith("mcp__"));
  if (init.mcp_servers.length === 0 && mcpTools.length === 0) return;
  abortController.abort();
  logger.error(
    {
      mcpServers: init.mcp_servers.map((server) => `${server.name} (${server.status})`),
      mcpTools,
      claudeCodeVersion: init.claude_code_version,
    },
    "[claude-subscription] Claude Code exposed MCP servers/tools (likely claude.ai connectors) with permission checks off; request stopped",
  );
  const names = init.mcp_servers.length > 0 ? init.mcp_servers.map((server) => server.name) : mcpTools;
  // Android has no copy of Marinara's own to fall back to.
  const bundledFallback =
    process.platform === "android"
      ? ""
      : ", or set CLAUDE_SUBSCRIPTION_USE_INSTALLED_CLI=false to use Marinara's own copy";
  throw new Error(
    `Claude Code turned on claude.ai connectors (${names.join(", ")}). Marinara runs Claude Code with permission checks off, so it stopped the request. The installed Claude Code is likely too old to turn connectors off: update it${bundledFallback}.`,
  );
}

/** @internal Test-only seam. Replaces the cached SDK module with a fake or clears it. */
export function __setSdkForTesting(mod: Pick<SdkModule, "query"> | null): void {
  cachedSdk = mod ? (Promise.resolve(mod as SdkModule) as Promise<SdkModule>) : null;
}

/**
 * The set of values the SDK call needs from the path-selection step.
 *
 * `sessionStore` / `resumeSessionId` / `resumeCwd` are all non-null together
 * (resume path with prior history) or all null together (fold path, or the
 * empty-history resume sub-path which sends the current turn directly).
 */
interface PromptSelection {
  promptArg: string | AsyncIterable<unknown>;
  systemPrompt: string | undefined;
  resumeSessionId: string | null;
  resumeCwd: string | null;
  sessionStore: ResumeSessionStore | null;
  /** The history carries Marinara's own cache marker, so Claude Code's must be off for this request. */
  ownCacheMarker?: boolean;
  /** The messages up to Marinara's own marker. Without one, Claude Code caches the whole prompt. */
  cached?: ChatMessage[];
  /** Whether the cache can be kept warm. Not when the only images come after it: without them it is not found again. */
  canKeepWarm?: boolean;
}

/** Claude Code cannot be asked for no reply, so restarting the cache's time takes this short throwaway turn. */
const CACHE_REFRESH_TURN: ChatMessage = { role: "user", content: "Reply with a single dot and nothing else." };

/**
 * Pick the resume path or the fold path for this request, and produce
 * everything the SDK call needs. Resolved per-call so env-var changes take
 * effect on the next request without a restart.
 */
function selectPromptPath(
  messages: ChatMessage[],
  model: string,
  cacheTtl: CacheControl["ttl"],
  keepCacheWarm = false,
): PromptSelection {
  if (isClaudeSubscriptionResumeEnabled()) {
    try {
      return buildResumeSelection(messages, model, cacheTtl, keepCacheWarm);
    } catch (err) {
      // The only realistic failure is creating the scratch working directory
      // on a read-only / permission-locked data dir. Degrade to the fold path
      // for this request rather than failing the chat outright.
      logger.warn(err, "[claude-subscription] resume path setup failed; using transcript fold for this request");
    }
  }
  if (keepCacheWarm) throw new Error("The prompt cache can only be kept warm while Claude Code resumes the chat");
  return buildFoldSelection(messages);
}

function buildResumeSelection(
  messages: ChatMessage[],
  model: string,
  cacheTtl: CacheControl["ttl"],
  keepCacheWarm: boolean,
): PromptSelection {
  const split = splitHistoryForResume(messages);
  const hasImages = (message: ChatMessage) => !!message.images?.length;
  const canKeepWarm = (kept: ChatMessage[]) =>
    kept.some(hasImages) || ![...split.history, split.current].some(hasImages);
  if (keepCacheWarm) split.current = CACHE_REFRESH_TURN;
  const systemPrompt = extractSystemPrompt(messages);
  if (split.shape === "trailing-assistant-continue") {
    logger.warn(
      "[claude-subscription] assistant prefill routed through synthetic continuation prompt because SDK prompts are user-only (prefillChars=%d)",
      split.assistantPrefillLength ?? 0,
    );
  }

  if (split.history.length === 0) {
    // Resuming an empty transcript makes the SDK throw "No conversation found
    // with session ID: ..." — its loader treats a zero-entry session as
    // missing, not as a valid zero-turn resume. So when the caller's history
    // has nothing to resume from (single-turn requests, connection pings,
    // system-only context), skip resume entirely and send the current turn
    // straight through the AsyncIterable prompt.
    logger.debug("[claude-subscription] resume path: shape=%s history=empty (direct prompt, no resume)", split.shape);
    return {
      promptArg: singleMessageIterable(currentToSdkUserMessage(split.current)),
      systemPrompt,
      resumeSessionId: null,
      resumeCwd: null,
      sessionStore: null,
      canKeepWarm: canKeepWarm([]),
    };
  }

  // The history has no system messages, so its entries line up with it. A host that turned Claude Code's caching off
  // gets no marker from Marinara either.
  const hostCachingOff = /^(?:1|true|yes|on)$/iu.test(process.env.DISABLE_PROMPT_CACHING?.trim() ?? "");
  // With role formatting off, a changing system section after the split goes into the system prompt, ahead of the
  // marker. Nothing older can be reused then, so Claude Code's own markers stay, which at least serve a swipe.
  const anchor = historyCacheAnchorIndex(messages);
  const systemAfterSplit = anchor >= 0 && messages.slice(anchor).some((message) => message.role === "system");
  const cacheIndex = hostCachingOff || systemAfterSplit ? -1 : splitHistoryCacheIndex(split.history);
  if (keepCacheWarm && cacheIndex >= 0) {
    // What follows the marker would be paid in full. Two filler turns keep a change of sides after the marked entry.
    const marked = split.history[cacheIndex]!;
    split.history = [
      ...split.history.slice(0, cacheIndex + 1),
      ...(marked.role === "assistant" ? [{ role: "user", content: "." } satisfies ChatMessage] : []),
      { role: "assistant", content: "." },
    ];
  }

  // Mint a fresh sessionId per request; it keys the in-process SessionStore
  // and is what the SDK resumes by. The SDK calls `sessionStore.load()` once
  // before subprocess spawn, materializes the entries to its own temp JSONL,
  // and resumes from there — Marinara writes nothing to disk itself.
  const sessionId = crypto.randomUUID();
  const cwd = resumeScratchCwd();
  const entries = assembleEntries(
    split.history,
    { sessionId, cwd, version: SDK_VERSION, gitBranch: "main", permissionMode: "bypassPermissions" },
    model,
  );
  if (cacheIndex >= 0) markHistoryCacheEntry(entries[cacheIndex]!, { type: "ephemeral", ttl: cacheTtl });
  logger.debug(
    "[claude-subscription] resume path: shape=%s sessionId=%s historyLen=%d cacheIndex=%d",
    split.shape,
    sessionId,
    split.history.length,
    cacheIndex,
  );
  return {
    promptArg: singleMessageIterable(currentToSdkUserMessage(split.current)),
    systemPrompt,
    resumeSessionId: sessionId,
    resumeCwd: cwd,
    sessionStore: new ResumeSessionStore(sessionId, entries),
    ownCacheMarker: cacheIndex >= 0,
    ...(cacheIndex >= 0 ? { cached: split.history.slice(0, cacheIndex + 1) } : {}),
    canKeepWarm: canKeepWarm(cacheIndex >= 0 ? split.history.slice(0, cacheIndex + 1) : split.history),
  };
}

function buildFoldSelection(messages: ChatMessage[]): PromptSelection {
  // Fold path (legacy / fallback).
  const folded = renderTranscript(messages);
  return {
    promptArg: folded.prompt,
    systemPrompt: folded.systemPrompt,
    resumeSessionId: null,
    resumeCwd: null,
    sessionStore: null,
  };
}

/**
 * Provider that uses the local Claude Agent SDK for billing-via-subscription.
 *
 * `baseUrl` is ignored (the SDK manages the endpoint). `apiKey`, when set, is
 * forwarded to the spawned Claude Code process as `ANTHROPIC_API_KEY` so the
 * connection can opt into API billing instead of subscription billing.
 */
export class ClaudeSubscriptionProvider extends BaseLLMProvider {
  constructor(
    baseUrl: string,
    apiKey: string,
    defaultMaxContext?: number,
    defaultOpenrouterProvider?: string | null,
    maxTokensOverride?: number | null,
    /**
     * Connection-level fast-mode preference. When `true`, the SDK is asked to
     * route the request through its faster (and quality-degraded) path. When
     * `false`, fast mode is explicitly forced off so a persisted CLI setting
     * can't downgrade Marinara queries silently.
     */
    private readonly fastMode: boolean = false,
  ) {
    super(baseUrl, apiKey, defaultMaxContext, defaultOpenrouterProvider, maxTokensOverride);
  }

  private shouldSuppressModelParameters(options: ChatOptions): boolean {
    return (
      options.suppressModelParameters === true ||
      shouldSuppressUnknownModelParameters("claude_subscription", options.model)
    );
  }

  async *chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown> {
    assertChatContextPlugin();
    const suppressModelParameters = this.shouldSuppressModelParameters(options);
    const configuredMaxTokens = this.applyMaxTokensCap(options.maxTokens ?? 4096);
    const contextFit = this.fitMessagesToContext(messages, { ...options, maxTokens: configuredMaxTokens });
    this.logContextTrim(contextFit, options.model);

    // The connection's 1-hour cache wins over a time a package call asked for; with neither, the account's default.
    const promptCacheTtl = options.anthropicExtendedCacheTtl ? "1h" : options.promptCacheTtl;
    // Claude Code's defaults: an hour on a plan, 5 minutes on a key.
    const defaultTtl = this.apiKey || process.env.ANTHROPIC_API_KEY ? "5m" : "1h";
    const { promptArg, systemPrompt, resumeSessionId, resumeCwd, sessionStore, ownCacheMarker, cached, canKeepWarm } =
      selectPromptPath(
        contextFit.messages,
        options.model,
        // Marinara's own marker has to name a time.
        promptCacheTtl ?? defaultTtl,
        options.keepCacheWarm,
      );

    const { query } = await loadSdk();
    const startedAt = Date.now();

    const abortController = new AbortController();
    const onUpstreamAbort = () => abortController.abort();
    if (options.signal) {
      if (options.signal.aborted) {
        abortController.abort();
      } else {
        options.signal.addEventListener("abort", onUpstreamAbort, { once: true });
      }
    }

    // Claude adaptive-only models reject sampling parameters; other models
    // accept temperature etc. but the Agent SDK doesn't expose those knobs
    // directly, so we skip them and rely on the SDK defaults.
    const isAdaptiveOnly = isClaudeAdaptiveOnlyNoSamplingModel(options.model);

    // Outbound-context strip strategy: this provider is a text-chat surface
    // (roleplay / character DM), not an agent runner. The SDK's default
    // posture leaks several things the user never asked for into every
    // request, so we override each one explicitly:
    //
    //   • Use a plain-string `systemPrompt` (the caller's content as-is)
    //     instead of wrapping it under the `claude_code` preset. The preset
    //     injects ~thousands of tokens of Claude-Code-agent framing
    //     ("You are Claude Code, Anthropic's CLI...") which is wrong for
    //     a character-chat. Side effect: when asked "which model are you?"
    //     the model may fall back to its training-data prior (typically
    //     "Sonnet") instead of self-identifying accurately — acceptable for
    //     this provider's use case since the user-supplied persona prompt
    //     dominates identity.
    //   • `settingSources: []` — prevents the SDK from auto-loading
    //     `~/.claude/settings.json` + the project's `CLAUDE.md` + any
    //     workspace `.claude/settings.json` into the request context.
    //   • `skills: []` — prevents auto-load of skill metadata (~3000 tokens
    //     of installed-skill descriptions, hooks, etc.).
    //   • `allowDangerouslySkipPermissions: true` — explicit; matches the
    //     `permissionMode: "bypassPermissions"` intent and skips additional
    //     permission resolution framing.
    //   • `maxTurns: 1` — single assistant turn per call; we drive any
    //     multi-turn agent loop ourselves at the route layer.
    //   • `title` — a preset session title. Without it the CLI spends a
    //     second, hidden model request (`generate_session_title`) naming
    //     every new session: the first message of a chat, every one-off
    //     `[system, user]` call and every fold-path request. Resumed
    //     sessions never trigger it.
    //   • `plugins` — loads the `marinara-chat-context` mod
    //     (`src/assets/claude-code-plugin`). It drops every message the CLI
    //     puts between the system prompt and the chat: the account email,
    //     the `# Environment` block, the model note, the date and the like.
    //     `chat()` refuses to start when the plugin's files are missing, and
    //     the `init` guard below warns when it reports a load error. Where
    //     mods can't run (disabled by settings or policy), Claude Code
    //     reports nothing and that context comes back.
    //
    // What stays: the billing-header and SDK-identity system blocks the CLI
    // prepends, and the metadata account/device UUIDs. No SDK option or mod
    // event controls them.

    const sdkOptions: Parameters<SdkModule["query"]>[0]["options"] = {
      abortController,
      model: options.model,
      includePartialMessages: options.stream ?? true,
      tools: [],
      skills: [],
      maxTurns: 1,
      permissionMode: "bypassPermissions",
      allowDangerouslySkipPermissions: true,
      settingSources: [],
      title: "Title",
      plugins: [{ type: "local", path: CHAT_CONTEXT_PLUGIN_DIR }],
      // Always pass `settings.fastMode` explicitly so the SDK can't fall back
      // on a persisted CLI value that would silently downgrade the model. The
      // value comes from the connection-level toggle — default `false` so
      // unconfigured connections keep the requested model.
      settings: {
        fastMode: this.fastMode,
        ...(promptCacheTtl ? { promptCacheTtl } : {}),
      },
    };
    if (systemPrompt !== undefined) sdkOptions.systemPrompt = systemPrompt;

    // ponytail: Agent SDK 0.3.282 has no "between_tools" thinking type and Sonnet 5.5 rejects
    // "disabled", so its Off runs adaptive at low effort here. Upgrade path: send between_tools
    // once the SDK's ThinkingConfig accepts it.
    if (
      !suppressModelParameters &&
      options.reasoningEffort === "none" &&
      (supportsAnthropicThinkingDisable(options.model) || /claude-opus-4[.-][78](?:$|-)/u.test(options.model)) &&
      !isClaudeSonnet55Model(options.model)
    ) {
      sdkOptions.thinking = { type: "disabled" };
    } else if (
      !suppressModelParameters &&
      !isClaudeManualThinkingModel(options.model) &&
      (options.enableThinking || isAdaptiveOnly || /claude-haiku-5[.-]5(?:$|-)/u.test(options.model))
    ) {
      sdkOptions.thinking = {
        type: "adaptive",
        ...(options.captureReasoning ? { display: "summarized" as const } : {}),
      };
      // Opus 5 and the other adaptive-only models think by default, but effort
      // remains an independent request control. Preserve an explicit effort
      // even when callers only opt into displaying the summarized reasoning.
      const activeEffort = options.reasoningEffort !== "none" ? options.reasoningEffort : undefined;
      if (
        this.shouldSendParameter(options, "reasoningEffort") &&
        (activeEffort || options.enableThinking || isClaudeStrictRequestModel(options.model))
      ) {
        sdkOptions.effort = (resolveProviderReasoningEffort({
          provider: "claude_subscription",
          model: options.model,
          reasoningEffort: options.reasoningEffort,
        }) ?? resolveAnthropicAdaptiveEffort(options)) as "low" | "medium" | "high" | "xhigh" | "max";
      }
    }

    // Subprocess environment. `ENABLE_CLAUDEAI_MCP_SERVERS=false` opts out of
    // the signed-in account's claude.ai connectors (Notion / Gmail / Calendar),
    // which ride the `claudeai` MCP scope that `settingSources: []` does not
    // gate — and this provider is a text-chat surface that must expose zero
    // tools. It is a documented opt-out flag (see "Use MCP servers from
    // Claude.ai": https://code.claude.com/docs/en/mcp). Those docs note the
    // connectors only load under subscription auth, not when ANTHROPIC_API_KEY
    // is set — so the flag is harmlessly redundant on the API-key path below,
    // but set unconditionally so the subscription path is always covered. The
    // `init`-message guard below stops the request if a CLI does not honor it.
    //
    // `ANTHROPIC_API_KEY` is the opt-in API-billing fallback when the
    // connection sets an explicit key.
    sdkOptions.env = {
      ...claudeCodeEnv("other"),
      ENABLE_CLAUDEAI_MCP_SERVERS: "false",
      ...(this.apiKey ? { ANTHROPIC_API_KEY: this.apiKey } : {}),
      ...(ownCacheMarker ? { DISABLE_PROMPT_CACHING: "1" } : {}),
    };
    // Run the host's self-updating Claude Code when it is at least as new as the
    // SDK's bundled build, so new models work without an SDK bump. Without a
    // bundled build, a person's first message may wait for Claude Code to
    // download, so keep the request's inactivity limit from ending it meanwhile.
    // Cancelling stops this wait; the shared download goes on for the next caller.
    const keepAlive = setInterval(markLlmRequestActivity, 10_000);
    keepAlive.unref?.();
    let stopWaiting = () => {};
    try {
      const cancelled = new Promise<never>((_, reject) => {
        stopWaiting = () => reject(abortController.signal.reason);
        if (abortController.signal.aborted) stopWaiting();
        else abortController.signal.addEventListener("abort", stopWaiting, { once: true });
      });
      Object.assign(sdkOptions, await Promise.race([claudeCodeExecutableOption(), cancelled]));
    } catch (error) {
      options.signal?.removeEventListener("abort", onUpstreamAbort);
      throw error;
    } finally {
      abortController.signal.removeEventListener("abort", stopWaiting);
      clearInterval(keepAlive);
    }

    const sdkOptionRecord = sdkOptions as Record<string, unknown>;
    const customGenerationOptions: Record<string, unknown> = {};
    for (const key of CUSTOMIZABLE_SDK_OPTION_KEYS) {
      if (Object.prototype.hasOwnProperty.call(sdkOptionRecord, key)) {
        customGenerationOptions[key] = sdkOptionRecord[key];
      }
    }
    this.applyCustomParameters(customGenerationOptions, options);
    for (const key of CUSTOMIZABLE_SDK_OPTION_KEYS) {
      if (Object.prototype.hasOwnProperty.call(customGenerationOptions, key)) {
        sdkOptionRecord[key] = customGenerationOptions[key];
      }
    }
    if (isClaudeManualThinkingModel(options.model)) {
      // Claude 4.5 and older think with a fixed budget, not adaptive thinking or effort
      // (https://platform.claude.com/docs/en/build-with-claude/extended-thinking). Values set through Custom
      // Parameters reach the SDK unchanged.
      const custom = (key: string) => Object.prototype.hasOwnProperty.call(customGenerationOptions, key);
      if (!custom("effort")) delete sdkOptions.effort;
      if (!custom("thinking") && !custom("maxThinkingTokens")) {
        delete sdkOptions.maxThinkingTokens;
        if (!suppressModelParameters && options.enableThinking) {
          sdkOptions.thinking = { type: "enabled", budgetTokens: Math.max(1024, Math.min(configuredMaxTokens, 16000)) };
        } else {
          delete sdkOptions.thinking;
        }
      }
    }
    if (isClaudeStrictRequestModel(options.model)) {
      sdkOptions.thinking = {
        type: "adaptive",
        ...(options.captureReasoning ? { display: "summarized" as const } : {}),
      };
      delete sdkOptions.maxThinkingTokens;
      if (sdkOptionRecord.effort === "none") sdkOptions.effort = "low";
    }

    // Resume wiring is always provider-derived. Custom Parameters are filtered
    // above, so no caller-supplied process or session option reaches the SDK.
    if (resumeSessionId && resumeCwd && sessionStore) {
      sdkOptionRecord["resume"] = resumeSessionId;
      sdkOptionRecord["cwd"] = resumeCwd;
      sdkOptionRecord["sessionStore"] = sessionStore;
    }

    let inputTokens = 0;
    let outputTokens = 0;
    let cachedTokens = 0;
    let cacheWriteTokens = 0;
    let emittedText = false;
    let sawSuccessResult = false;
    let finalFastModeState: string | null = null;
    let finalUsedModels: string[] = [];
    // Why the model stopped. "refusal" means Claude declined the request; without it, a refusal before any
    // text reads as an empty reply and the error below points at `claude login` instead.
    let stopReason: string | null = null;
    // An API error Claude Code turned into a reply (its synthetic "API Error: …" assistant message, and a
    // result with `is_error`). It is the error's text, never the model's, so it must not reach the chat.
    let apiErrorText: string | null = null;

    try {
      // Cast on `prompt` is needed because we type `promptArg` locally as
      // `string | AsyncIterable<unknown>` (the AsyncIterable element type is
      // declared in jsonl-entries.ts to keep that module SDK-free). The SDK's
      // own type narrows it correctly at runtime.
      const queryHandle = query({
        prompt: promptArg as Parameters<SdkModule["query"]>[0]["prompt"],
        options: sdkOptions,
      });

      for await (const message of queryHandle) {
        markLlmRequestActivity();
        if (message.type === "stream_event") {
          const event = message.event as {
            type: string;
            delta?: { type?: string; text?: string; thinking?: string; stop_reason?: string | null };
          };
          if (event.type === "message_delta" && typeof event.delta?.stop_reason === "string") {
            stopReason = event.delta.stop_reason;
          } else if (event.type === "content_block_delta" && event.delta) {
            if (event.delta.type === "text_delta" && event.delta.text) {
              yield event.delta.text;
              emittedText = true;
            } else if (event.delta.type === "thinking_delta") {
              // Opus 5.6 and Sonnet 5.6 send empty thinking deltas until each summary is written.
              markLlmThinking();
              if (event.delta.thinking) options.onThinking?.(event.delta.thinking);
            }
          }
        } else if (message.type === "system" && message.subtype === "init") {
          // Isolation guard — the SDK's `init` message enumerates every tool,
          // MCP server, and skill it is exposing to the model. This provider is
          // a zero-tool, text-only surface, so any MCP server or tool here means
          // something slipped past the isolation options (`tools: []`,
          // `settingSources: []`, `ENABLE_CLAUDEAI_MCP_SERVERS=false`) — e.g. a
          // CLI predating the opt-out flag, or a future change to connector
          // defaults — and the request stops before the model turn is used.
          logger.debug(
            {
              tools: message.tools,
              mcpServers: message.mcp_servers,
              skills: message.skills,
              plugins: message.plugins?.map((p) => p.name),
              slashCommandCount: message.slash_commands.length,
              claudeCodeVersion: message.claude_code_version,
              apiKeySource: message.apiKeySource,
            },
            "[claude-subscription] SDK init surface",
          );
          stopIfClaudeCodeExposesMcp(message, abortController);
          // Only our mod's errors: a built-in Claude Code plugin's failure
          // doesn't bring the context back. This warns and doesn't throw,
          // because by now the CLI may already have sent the request.
          const pluginErrors = message.plugin_errors?.filter(
            (error) =>
              error.plugin.startsWith(`${CHAT_CONTEXT_PLUGIN_NAME}@`) ||
              (error.path !== undefined && resolve(error.path) === CHAT_CONTEXT_PLUGIN_DIR),
          );
          if (pluginErrors?.length) {
            logger.warn(
              { pluginErrors },
              "[claude-subscription] chat-context mod failed to load; the CLI's email, date and environment context reach the model",
            );
          }
        } else if (message.type === "assistant") {
          const assistantStop = (message.message as { stop_reason?: string | null } | undefined)?.stop_reason;
          if (typeof assistantStop === "string") stopReason = assistantStop;
          const syntheticError =
            !!(message as { error?: unknown }).error ||
            (message.message as { model?: string } | undefined)?.model === "<synthetic>";
          if (syntheticError) {
            const blocks = (message.message?.content ?? []) as Array<{ type: string; text?: string }>;
            apiErrorText =
              blocks
                .map((block) => (block.type === "text" ? (block.text ?? "") : ""))
                .join("")
                .trim() || "unknown API error";
            continue;
          }
          if (options.stream ?? true) continue;
          // Non-streaming path: the SDK still yields the full assistant
          // message at the end; emit the text blocks once.
          const blocks = (message.message?.content ?? []) as Array<{ type: string; text?: string; thinking?: string }>;
          for (const block of blocks) {
            if (block.type === "text" && block.text) {
              yield block.text;
              emittedText = true;
            } else if (block.type === "thinking" && block.thinking && options.onThinking) {
              options.onThinking(block.thinking);
            }
          }
        } else if (message.type === "result") {
          const resultStop = (message as { stop_reason?: string | null }).stop_reason;
          if (typeof resultStop === "string") stopReason = resultStop;
          if (message.subtype === "success") {
            sawSuccessResult = true;
            const usage = message.usage ?? null;
            if (usage) {
              inputTokens = usage.input_tokens ?? 0;
              outputTokens = usage.output_tokens ?? 0;
              cachedTokens = usage.cache_read_input_tokens ?? 0;
              cacheWriteTokens = usage.cache_creation_input_tokens ?? 0;
            }
            // Never infer write TTL from our requested setting: account defaults
            // and CLI environment overrides can differ from the connection.
            const cacheWrite5mTokens = usage?.cache_creation?.ephemeral_5m_input_tokens ?? 0;
            const cacheWrite1hTokens = usage?.cache_creation?.ephemeral_1h_input_tokens ?? 0;
            const hasCacheWriteBreakdown = cacheWrite5mTokens + cacheWrite1hTokens === cacheWriteTokens;
            const totalInputTokens = inputTokens + cachedTokens + cacheWriteTokens;
            if (cachedTokens || cacheWriteTokens) {
              // A full hit writes nothing: then the time asked for counts, else Claude Code's default.
              const oneHour =
                cacheWrite5mTokens || cacheWrite1hTokens
                  ? cacheWrite1hTokens > 0
                  : (promptCacheTtl ?? defaultTtl) === "1h";
              options.onPromptCached?.({
                startedAt,
                lifetimeAssumed: !cacheWrite5mTokens && !cacheWrite1hTokens,
                lifetimeMs: oneHour ? PROMPT_CACHE_HOUR_MS : PROMPT_CACHE_5_MINUTES_MS,
                cachedText: (cached ?? contextFit.messages)
                  .map((message) => message.content)
                  .join("\n")
                  .slice(-2_000),
                refresh: canKeepWarm ? cacheRefresher(this, messages, options) : undefined,
              });
            }
            if (totalInputTokens > 0) {
              const effectiveInputCost = hasCacheWriteBreakdown
                ? inputTokens +
                  cacheWrite5mTokens * CACHE_WRITE_5M_COST_MULTIPLIER +
                  cacheWrite1hTokens * CACHE_WRITE_1H_COST_MULTIPLIER +
                  cachedTokens * CACHE_READ_COST_MULTIPLIER
                : null;
              const savedTokenEquiv = effectiveInputCost === null ? null : totalInputTokens - effectiveInputCost;
              logger.debug(
                {
                  session: resumeSessionId ?? "fold-path",
                  model: options.model,
                  freshInputTokens: inputTokens,
                  cacheReadTokens: cachedTokens,
                  cacheWriteTokens,
                  cacheWrite5mTokens,
                  cacheWrite1hTokens,
                  costBasis: "standard-api-input-token-equivalent",
                  outputTokens,
                  cacheHitRatio: Number((cachedTokens / totalInputTokens).toFixed(3)),
                  effectiveInputCostEquiv: effectiveInputCost === null ? null : Math.round(effectiveInputCost),
                  uncachedInputCostEquiv: totalInputTokens,
                  savedTokenEquiv: savedTokenEquiv === null ? null : Math.round(savedTokenEquiv),
                  savingsPct:
                    savedTokenEquiv === null ? null : Number(((savedTokenEquiv / totalInputTokens) * 100).toFixed(1)),
                  verdict:
                    savedTokenEquiv === null
                      ? "unknown-cache-ttl"
                      : savedTokenEquiv > 0
                        ? "cache-saving"
                        : "cache-cost",
                },
                "[claude-subscription] prompt-cache usage",
              );
            }
            // The SDK can bill against a different model than the one we
            // asked for (fast mode, post-rate-limit cooldown, account-tier
            // gating). `modelUsage` is keyed by the model that actually ran,
            // so any key that isn't our requested ID is a silent downgrade
            // worth surfacing.
            const usedModels = Object.keys(message.modelUsage ?? {});
            const fastModeState = message.fast_mode_state;
            finalUsedModels = usedModels;
            finalFastModeState = fastModeState ?? null;
            const billedDifferent = usedModels.length > 0 && !usedModels.includes(options.model);
            if (billedDifferent) {
              logger.warn(
                "[claude-subscription] Requested %s but SDK billed against %s (fast_mode_state=%s, session=%s) — check `claude` CLI fast mode / rate-limit cooldown",
                options.model,
                usedModels.join(", "),
                fastModeState ?? "unknown",
                resumeSessionId ?? "fold-path",
              );
            } else if (fastModeState && fastModeState !== "off") {
              logger.warn(
                "[claude-subscription] fast_mode_state=%s for %s (session=%s) — output may come from a smaller model than requested",
                fastModeState,
                options.model,
                resumeSessionId ?? "fold-path",
              );
            }
            const finalResult = typeof message.result === "string" ? message.result : "";
            if ((message as { is_error?: boolean }).is_error === true) {
              apiErrorText ??= finalResult.trim() || "unknown API error";
            } else if (!apiErrorText && !emittedText && finalResult.trim()) {
              yield finalResult;
              emittedText = true;
            }
          } else {
            // A refusal is reported below, by name.
            if (stopReason === "refusal") break;
            const detail = message.errors?.length ? ` — ${message.errors.join("; ")}` : "";
            throw new Error(`Claude (Subscription) request failed (${message.subtype})${detail}`);
          }
        }
      }
    } catch (err) {
      // The caller logs the failure once; this debug line keeps the raw SDK error with the model and session.
      // No `cause`: `friendly` already holds err.message, and the SSE and agent error formatters append a
      // cause's message, which would show the same text twice.
      logger.debug(
        { err },
        "Claude Agent SDK query failed for model %s (session=%s)",
        options.model,
        resumeSessionId ?? "fold-path",
      );
      const friendly = formatClaudeSdkError(err, !!this.apiKey);
      throw new Error(`Claude (Subscription) request failed: ${friendly}`);
    } finally {
      if (options.signal) options.signal.removeEventListener("abort", onUpstreamAbort);
      // No session-file cleanup: the SDK owns the temp JSONL it materializes
      // from `sessionStore.load()` and reaps it itself. The in-process
      // ResumeSessionStore is just a GC'd object.
    }

    if (apiErrorText) {
      const flagged = /safeguards|\bAUP\b|usage polic/i.test(apiErrorText);
      logger.warn(
        "[claude-subscription] %s returned an API error as its reply (flagged=%s, session=%s): %s",
        options.model,
        flagged,
        resumeSessionId ?? "fold-path",
        apiErrorText,
      );
      throw new Error(
        flagged
          ? `Claude's safeguards blocked this request before it was answered (${apiErrorText}). Something in the prompt tripped them, such as a game's rating guidelines, a preset, or a card. Soften that text, or try another model.`
          : `Claude (Subscription) request failed: ${apiErrorText}`,
      );
    }

    if (stopReason === "refusal") {
      logger.warn(
        "[claude-subscription] %s declined the request (stop_reason=refusal, session=%s)",
        options.model,
        resumeSessionId ?? "fold-path",
      );
      throw new Error(
        `Claude declined this request (stop reason: refusal). Something in the prompt tripped its safety checks, such as a game's rating guidelines, a preset, or a card. Soften that text, or try another model.`,
      );
    }

    if (!emittedText) {
      const diagnostic = [
        `model=${options.model}`,
        `successResult=${sawSuccessResult}`,
        `inputTokens=${inputTokens}`,
        `outputTokens=${outputTokens}`,
        `fast_mode_state=${finalFastModeState ?? "unknown"}`,
        `billedModels=${finalUsedModels.length ? finalUsedModels.join(",") : "none"}`,
        `HOME=${process.env.HOME ?? "unset"}`,
      ].join(", ");
      logger.warn("[claude-subscription] SDK completed without usable text (%s)", diagnostic);
      throw new Error(
        `Claude (Subscription) returned no content. ${claudeSignInAdvice(
          "Check that `claude login` was run for the same HOME/user as the Marinara server, then retry with LOG_LEVEL=debug if needed",
          !!this.apiKey,
        )} (${diagnostic}).`,
      );
    }

    if (inputTokens || outputTokens) {
      return {
        promptTokens: inputTokens,
        completionTokens: outputTokens,
        totalTokens: inputTokens + outputTokens,
        ...(cachedTokens ? { cachedPromptTokens: cachedTokens } : {}),
        ...(cacheWriteTokens ? { cacheWritePromptTokens: cacheWriteTokens } : {}),
      };
    }
  }

  /**
   * Embeddings are not exposed by the Claude Agent SDK. Surface a clear error
   * so callers can route embedding work to a separate connection.
   */
  override async embed(_texts: string[], _model: string, _signal?: AbortSignal): Promise<number[][]> {
    throw new Error(
      "The Claude (Subscription) provider does not support embeddings. Configure a separate embedding connection (OpenAI, Google, or local).",
    );
  }
}
