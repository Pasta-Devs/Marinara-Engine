import {
  BaseLLMProvider,
  ASSISTANT_CONTINUATION_PROMPT,
  insertAssistantContinuation,
  llmFetch,
  llmHttpErrorFromResponse,
  markLlmThinking,
  sanitizeApiError,
  toolCallFinishReason,
  type ChatCompletionResult,
  type ChatMessage,
  type ChatOptions,
  type LLMToolCall,
  type LLMToolDefinition,
  type LLMUsage,
  readSseData,
} from "../base-provider.js";
import { withHistoryCacheBreakpoint } from "../history-cache-breakpoint.js";
import { PROMPT_CACHE_5_MINUTES_MS, PROMPT_CACHE_HOUR_MS, cacheRefresher } from "../prompt-cache-refresh.js";
import {
  capabilityModelId,
  catalogModelId,
  rejectsClaudeAssistantPrefill,
  resolveProviderReasoningEffort,
  findKnownModel,
  impliesProxyThinking,
  isClaudeAdaptiveOnlyNoSamplingModel,
  isClaudeAlwaysThinkingMediumDefaultModel,
  isClaudeNoSamplingModel,
  isClaudeSonnet55Model,
  isClaudeStrictRequestModel,
  shouldSuppressUnknownModelParameters,
} from "@marinara-engine/shared";
import { debugJson, logger, logDebugOverride } from "../../../lib/logger.js";
import { isDebugAgentsEnabled } from "../../../config/runtime-config.js";
import { resolveThinkingHeadroom } from "../../generation/output-token-limits.js";
import { isRecord, parseJsonRecord } from "../../../utils/large-json.js";

const DEFAULT_CACHING_AT_DEPTH = 5;

type AnthropicCacheControl = { type: "ephemeral"; ttl?: "1h" };

/** A connection's **Cache depth**: how many messages back from the newest the history breakpoint goes (5 when unset). */
export function normalizeCachingAtDepth(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return DEFAULT_CACHING_AT_DEPTH;
  return Math.floor(value);
}

function buildAnthropicCacheControl(options: ChatOptions): AnthropicCacheControl {
  return options.anthropicExtendedCacheTtl ? { type: "ephemeral", ttl: "1h" } : { type: "ephemeral" };
}

/** Whether a message the request keeps marks the end of a prefix to cache (Capability API 1.814). */
function hasCacheBreakpoints(messages: ChatMessage[]): boolean {
  return messages.some((message) => message.cacheBreakpoint === true);
}

/**
 * The system field: one string, or text blocks when one of them caches. With marked messages, the marked blocks cache
 * whatever `enableCaching` says; without, the last block caches when the connection caches. `runtime.languageModels`
 * removes a package's marks first when its connection's caching is off (1.840).
 */
function anthropicSystemField(systemMessages: ChatMessage[], options: ChatOptions, marked: boolean) {
  if (systemMessages.length === 0) return undefined;
  const caches = (message: ChatMessage, index: number) =>
    marked ? message.cacheBreakpoint === true : options.enableCaching === true && index === systemMessages.length - 1;
  if (!systemMessages.some(caches)) return systemMessages.map((message) => message.content).join("\n\n");
  const cacheControl = buildAnthropicCacheControl(options);
  return systemMessages.map((message, index) => ({
    type: "text" as const,
    text: message.content,
    ...(caches(message, index) ? { cache_control: cacheControl } : {}),
  }));
}

/** Anthropic refuses more than four cache breakpoints: the last four stay, system blocks counting first. */
function keepLastFourCacheBreakpoints(system: unknown, messages: AnthropicMessagePayload[]): void {
  const blocks = [...(Array.isArray(system) ? system : []), ...messages.flatMap((message) => message.content)];
  for (const block of blocks.filter((block) => block.cache_control).slice(0, -4)) delete block.cache_control;
}

/** Whether a request's cache can be kept warm with a request for no output that ends at the last cache marker. */
function canCutToCachedPart(body: Record<string, unknown>): boolean {
  // Anthropic refuses no output with a fixed thinking budget, a forced tool and a set answer format.
  if ((body.thinking as { type?: string } | undefined)?.type === "enabled") return false;
  if (["any", "tool"].includes((body.tool_choice as { type?: string } | undefined)?.type ?? "")) return false;
  if ((body.output_config as { format?: unknown } | undefined)?.format) return false;
  // Cached messages are only found again when the request has images as well, or has none as well.
  const blocks = (body.messages as Array<{ content: unknown }>).flatMap(({ content }) =>
    Array.isArray(content) ? (content as AnthropicContentBlock[]) : [],
  );
  const hasImage = (block: AnthropicContentBlock): boolean =>
    block.type === "image" ||
    (Array.isArray(block.content) && (block.content as AnthropicContentBlock[]).some(hasImage));
  const kept = blocks.slice(0, blocks.map((block) => !!block.cache_control).lastIndexOf(true) + 1);
  return kept.some(hasImage) || !blocks.some(hasImage);
}

/**
 * Turns a finished request into one that only restarts the cache's time: everything up to the last cache marker, since
 * what follows would be paid in full, and no output.
 */
function cutToCachedPart(body: Record<string, unknown>): void {
  if (!canCutToCachedPart(body))
    throw new Error("This request's prompt cache cannot be kept warm without writing a reply");
  const messages = body.messages as Array<{ role: AnthropicRole; content: unknown }>;
  let end = messages.length;
  const marked = (content: unknown) => Array.isArray(content) && content.some((block) => !!block?.cache_control);
  while (end > 0 && !marked(messages[end - 1]!.content)) end--;
  const cached = messages.slice(0, end);
  const last = cached.at(-1);
  if (last) {
    // Later turns of the same side were joined to the marked one. A tool result has to stay with its call.
    const blocks = last.content as AnthropicContentBlock[];
    const markedCount =
      blocks.findIndex((_, index) => !blocks.slice(index + 1).some((block) => block.cache_control)) + 1;
    if (!blocks.slice(markedCount).some((block) => block.type === "tool_result"))
      last.content = blocks.slice(0, markedCount);
  }
  const callsTool =
    last?.role === "assistant" && (last.content as AnthropicContentBlock[]).some((block) => block.type === "tool_use");
  // A system turn may come last, but not before a user turn.
  if (callsTool && end < messages.length) cached.push(messages[end]!);
  else if (!last || last.role === "assistant") cached.push({ role: "user", content: "." });
  body.messages = cached;
  body.max_tokens = 0;
  body.stream = false;
}

/** The text up to the request's last cache marker: its end, which is all that finding the place again needs. */
function cachedText(body: Record<string, unknown>): string {
  const blocks = [body.system, ...(body.messages as Array<{ content: unknown }>).map((message) => message.content)]
    .flatMap((content) => (Array.isArray(content) ? content : [{ text: content }]))
    .map((block: { text?: unknown; cache_control?: unknown }) => block);
  while (blocks.length > 0 && !blocks.at(-1)!.cache_control) blocks.pop();
  return blocks
    .map((block) => (typeof block.text === "string" ? block.text : ""))
    .join("\n")
    .slice(-2_000);
}

function resolveCacheControlMessageIndex(messages: ArrayLike<unknown>, cachingAtDepth: number): number {
  if (messages.length === 0) return -1;
  return Math.max(0, messages.length - 1 - cachingAtDepth);
}

function stripAnthropicSamplingParameters(body: Record<string, unknown>): void {
  delete body.temperature;
  delete body.top_k;
  delete body.top_p;
}

/**
 * Anthropic's Messages API only accepts `temperature` in [0, 1] and 400s above that.
 * Many other providers accept up to 2, so a portable preset may legitimately store a
 * value > 1. Clamp at serialization time only — the user's stored preset is never
 * mutated, so the same preset still sends its original value to providers that allow it.
 */
function clampAnthropicTemperature(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function resolveAnthropicAdaptiveEffort(options: Pick<ChatOptions, "model" | "reasoningEffort">): string {
  if (options.reasoningEffort === undefined)
    return isClaudeAlwaysThinkingMediumDefaultModel(options.model) || /claude-haiku-5[.-]5(?:$|-)/u.test(options.model)
      ? "medium"
      : "high";
  return (
    resolveProviderReasoningEffort({
      provider: "anthropic",
      model: options.model,
      reasoningEffort: options.reasoningEffort,
    }) ?? (options.reasoningEffort === "none" ? "low" : "high")
  );
}

function resolveAdaptiveThinkingHeadroom(options: ChatOptions, visibleMaxTokens: number): number {
  return resolveThinkingHeadroom(resolveAnthropicAdaptiveEffort(options), visibleMaxTokens);
}

function applyAdaptiveThinkingConfig(
  body: Record<string, unknown>,
  options: ChatOptions,
  visibleMaxTokens?: number,
): void {
  body.thinking = { type: "adaptive", display: "summarized" };
  body.output_config = {
    ...(isRecord(body.output_config) ? body.output_config : {}),
    effort: resolveAnthropicAdaptiveEffort(options),
  };
  if (typeof visibleMaxTokens === "number" && Number.isFinite(visibleMaxTokens) && visibleMaxTokens > 0) {
    const requestedMaxTokens =
      Math.floor(visibleMaxTokens) + resolveAdaptiveThinkingHeadroom(options, visibleMaxTokens);
    const modelMaxOutput = findKnownModel("anthropic", options.model)?.maxOutput;
    body.max_tokens = modelMaxOutput ? Math.min(requestedMaxTokens, modelMaxOutput) : requestedMaxTokens;
  }
}

/**
 * Manual extended thinking: budget_tokens counts inside max_tokens, and no model accepts max_tokens above its output
 * limit. At the limit the thinking budget gives way first, down to Anthropic's 1024 minimum, so the answer keeps its
 * room (#7131).
 */
function applyManualThinkingConfig(body: Record<string, unknown>, model: string, visibleMaxTokens: number): void {
  const requestedBudget = Math.max(1024, Math.min(visibleMaxTokens, 16000));
  const modelMaxOutput = findKnownModel("anthropic", model)?.maxOutput;
  const maxTokens = Math.min(visibleMaxTokens + requestedBudget, modelMaxOutput || Infinity);
  body.thinking = {
    type: "enabled",
    budget_tokens: Math.min(requestedBudget, Math.max(1024, maxTokens - visibleMaxTokens)),
  };
  body.max_tokens = maxTokens;
  // Extended thinking rejects temperature and top_k
  stripAnthropicSamplingParameters(body);
}

/** Thinking blocks a tool round returned; the next round must send them back before its tool_use blocks. */
function isAnthropicThinkingBlock(block: AnthropicContentBlock): boolean {
  return block.type === "thinking" || block.type === "redacted_thinking";
}

/** A thinking event counts as the model answering even without text: Opus 5.6 and Sonnet 5.6 summarize at the end. */
function markAnthropicThinkingEvent(event: { content_block?: { type: string }; delta?: { type: string } }): void {
  const blockType = event.content_block?.type;
  if (event.delta?.type === "thinking_delta" || blockType === "thinking" || blockType === "redacted_thinking")
    markLlmThinking();
}

/**
 * The plain ID behind a gateway's form of it, for rules that name exact models: read as the catalog reads it, so
 * without Bedrock's wrapper (`us.anthropic.…-v1:0`). `capabilityModelId` goes first because it takes a Vertex date pin
 * (`@20250805`) off, where the catalog keeps the date.
 */
function plainClaudeModelId(model: string): string {
  return catalogModelId(capabilityModelId(model));
}

export function supportsAnthropicThinkingDisable(model: string): boolean {
  return (
    !isClaudeAlwaysThinkingMediumDefaultModel(model) &&
    /claude-(?:opus|sonnet)-5(?:$|[-.])/u.test(capabilityModelId(model))
  );
}

function normalizeStrictClaudeParameters(
  body: Record<string, unknown>,
  model: string,
  maxTokensOverride: number | null,
): void {
  if (!isClaudeStrictRequestModel(model)) return;
  // Saved/custom settings from earlier models must not disable mandatory thinking.
  stripAnthropicSamplingParameters(body);
  if (isRecord(body.output_config) && body.output_config.effort === "none") {
    body.output_config = { ...body.output_config, effort: "low" };
  }
  if (isRecord(body.thinking)) {
    const effort = isRecord(body.output_config) ? body.output_config.effort : undefined;
    // Sonnet 5.5 rejects "disabled"; "between_tools" skips up-front thinking, takes no other
    // field, and only runs up to high effort. Opus 5.5, Opus 5.6 and Sonnet 5.6 have no off setting at all.
    const skipsUpFrontThinking =
      isClaudeSonnet55Model(model) &&
      (body.thinking.type === "disabled" || body.thinking.type === "between_tools") &&
      effort !== "xhigh" &&
      effort !== "max";
    if (skipsUpFrontThinking) {
      body.thinking = { type: "between_tools" };
    } else {
      const thinking = { ...body.thinking };
      thinking.type = "adaptive";
      delete thinking.budget_tokens;
      body.thinking = thinking;
    }
  }
  if (isRecord(body.tool_choice) && (body.tool_choice.type === "any" || body.tool_choice.type === "tool")) {
    const toolChoice = { ...body.tool_choice };
    toolChoice.type = "auto";
    delete toolChoice.name;
    body.tool_choice = toolChoice;
  }
  if (maxTokensOverride && typeof body.max_tokens === "number") {
    body.max_tokens = Math.min(body.max_tokens, maxTokensOverride);
  }
}

type AnthropicRole = "user" | "assistant" | "system";
type AnthropicContentBlock = Record<string, unknown> & {
  type: string;
  text?: string;
  thinking?: string;
  id?: string;
  name?: string;
  input?: unknown;
};
interface AnthropicMessagePayload {
  role: AnthropicRole;
  content: AnthropicContentBlock[];
}
type AnthropicUsage = {
  input_tokens?: number;
  output_tokens?: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number };
};
interface AnthropicMessageResponse {
  content?: AnthropicContentBlock[];
  stop_reason?: string;
  usage?: AnthropicUsage;
}

function normalizeAnthropicFinishReason(reason: string | null | undefined): string {
  if (reason === "max_tokens") return "length";
  if (reason === "tool_use") return "tool_calls";
  return reason ?? "stop";
}

function formatAnthropicStreamError(error: unknown): string {
  if (isRecord(error)) {
    const type = typeof error.type === "string" && error.type.trim() ? error.type.trim() : null;
    const message = typeof error.message === "string" && error.message.trim() ? error.message.trim() : null;
    if (type && message) return `${type}: ${message}`;
    if (message) return message;
    if (type) return type;
  }
  return "Anthropic stream error";
}

function formatAnthropicTools(tools: LLMToolDefinition[] | undefined): Array<Record<string, unknown>> | undefined {
  if (!tools?.length) return undefined;
  return tools.map((tool) => ({
    name: tool.function.name,
    description: tool.function.description,
    input_schema: tool.function.parameters,
  }));
}

function splitAnthropicSystemMessages(messages: ChatMessage[], model: string, thinking = false) {
  const firstHistoryIndex = messages.findIndex((message) => message.role !== "system");
  const prefixEnd = firstHistoryIndex < 0 ? messages.length : firstHistoryIndex;
  const kept: ChatMessage[] = [];
  let systemCount = 0;
  messages.forEach((message, index) => {
    const keep =
      index < prefixEnd
        ? message.content?.trim()
        : message.role === "tool" ||
          message.content?.trim() ||
          message.images?.length ||
          message.files?.length ||
          message.tool_calls?.length;
    if (keep) {
      kept.push(message);
      if (index < prefixEnd) systemCount++;
    } else if (message.cacheBreakpoint === true && kept.length > 0) {
      // An empty message adds nothing to the prefix: its marker caches the same prefix on the message kept before it.
      kept[kept.length - 1] = { ...kept[kept.length - 1]!, cacheBreakpoint: true };
    }
  });
  const systemMessages = kept.slice(0, systemCount);
  const history = kept.slice(systemCount);
  // Only these documented models accept history-level system text. Other models
  // retain its position as user context instead of moving it into the cache prefix.
  // https://platform.claude.com/docs/en/build-with-claude/mid-conversation-system-messages
  const supportsHistorySystem =
    isClaudeStrictRequestModel(model) ||
    [
      "claude-opus-4-8",
      "claude-opus-5",
      "claude-haiku-5-5",
      "claude-fable-5",
      "claude-fable-5-1",
      "claude-mythos-5",
      "claude-mythos-5-1",
    ].includes(plainClaudeModelId(model));
  const chatMessages = history.map((message, index): ChatMessage => {
    if (message.role !== "system") return message;
    let start = index;
    let end = index;
    while (start > 0 && history[start - 1]?.role === "system") start--;
    while (end + 1 < history.length && history[end + 1]?.role === "system") end++;
    const previous = history[start - 1];
    const next = history[end + 1];
    const validSlot = (previous?.role === "user" || previous?.role === "tool") && (!next || next.role === "assistant");
    return supportsHistorySystem && validSlot ? message : { ...message, role: "user" };
  });
  // Opus 5.5 and Sonnet 5.5 reject assistant prefill. Preserve the partial reply as history and
  // ask for only its continuation, which the caller appends to the same message.
  if (!rejectsClaudeAssistantPrefill(model) && !thinking) return { systemMessages, chatMessages };
  const continuation: ChatMessage = { role: "user", content: ASSISTANT_CONTINUATION_PROMPT };
  return { systemMessages, chatMessages: insertAssistantContinuation(chatMessages, continuation, true) };
}

export function applyAnthropicToolChoice(
  body: Record<string, unknown>,
  options: Pick<ChatOptions, "model" | "toolChoice" | "tools">,
): "applied" | "manual-thinking" | "automatic-only" | "none" {
  if (!options.tools?.length) {
    delete body.tool_choice;
    return "none";
  }
  const setToolChoiceType = (type: "auto" | "any") => {
    const current = isRecord(body.tool_choice) ? body.tool_choice : {};
    body.tool_choice = { ...current, type };
    delete (body.tool_choice as Record<string, unknown>).name;
  };
  if (options.toolChoice !== "required") {
    setToolChoiceType("auto");
    return "none";
  }

  const model = capabilityModelId(options.model);
  if (
    model.includes("mythos") ||
    plainClaudeModelId(options.model) === "claude-fable-5-1" ||
    isClaudeStrictRequestModel(model) ||
    impliesProxyThinking(options.model)
  ) {
    setToolChoiceType("auto");
    return "automatic-only";
  }
  const thinking = isRecord(body.thinking) ? body.thinking : null;
  if (thinking?.type === "enabled") {
    setToolChoiceType("auto");
    return "manual-thinking";
  }

  setToolChoiceType("any");
  return "applied";
}

function imageContentBlocks(images?: string[]): AnthropicContentBlock[] {
  if (!images?.length) return [];
  const blocks: AnthropicContentBlock[] = [];
  for (const img of images) {
    const match = img.match(/^data:(image\/[^;]+);base64,(.+)$/);
    if (match) {
      blocks.push({ type: "image", source: { type: "base64", media_type: match[1], data: match[2] } });
    }
  }
  return blocks;
}

function fileContentBlocks(files?: ChatMessage["files"]): AnthropicContentBlock[] {
  if (!files?.length) return [];
  const blocks: AnthropicContentBlock[] = [];
  for (const file of files) {
    const match = file.data.match(/^data:(application\/pdf);base64,(.+)$/);
    if (match) {
      blocks.push({
        type: "document",
        source: { type: "base64", media_type: match[1], data: match[2] },
        ...(file.filename ? { title: file.filename } : {}),
      });
    } else {
      logger.warn("Skipping unsupported Anthropic file attachment %s", file.filename ?? "unnamed file");
    }
  }
  return blocks;
}

function mergeAnthropicPayloadMessages(messages: AnthropicMessagePayload[]): AnthropicMessagePayload[] {
  const merged: AnthropicMessagePayload[] = [];
  for (const message of messages) {
    if (message.content.length === 0) continue;
    const last = merged[merged.length - 1];
    if (last && last.role === message.role) {
      last.content.push(...message.content);
    } else {
      merged.push({ role: message.role, content: [...message.content] });
    }
  }

  if (merged.length === 0) {
    merged.push({ role: "user", content: [{ type: "text", text: "[Start]" }] });
  } else if (merged[0]!.role !== "user") {
    merged.unshift({ role: "user", content: [{ type: "text", text: "[Start]" }] });
  }
  return merged;
}

function formatAnthropicPayloadMessages(
  messages: ChatMessage[],
  cacheControl: AnthropicCacheControl,
): AnthropicMessagePayload[] {
  const payload: AnthropicMessagePayload[] = [];
  // A marked message caches up to its own last block, before merging joins it to the next turn.
  const push = (message: ChatMessage, entry: AnthropicMessagePayload) => {
    const last = entry.content.at(-1);
    if (message.cacheBreakpoint === true && last) {
      entry.content[entry.content.length - 1] = { ...last, cache_control: cacheControl };
    }
    payload.push(entry);
  };

  for (const message of messages) {
    if (message.role === "assistant" && message.tool_calls?.length) {
      // With thinking on, the turn must start with the thinking blocks it returned, unchanged.
      const thinking = message.providerMetadata?.anthropicThinking;
      const content: AnthropicContentBlock[] = Array.isArray(thinking)
        ? [...(thinking as AnthropicContentBlock[])]
        : [];
      if (message.content?.trim()) content.push({ type: "text", text: message.content });
      for (const call of message.tool_calls) {
        content.push({
          type: "tool_use",
          id: call.id,
          name: call.function.name,
          input: parseJsonRecord(call.function.arguments),
        });
      }
      push(message, { role: "assistant", content });
      continue;
    }

    if (message.role === "tool") {
      if (!message.tool_call_id) {
        push(message, { role: "user", content: [{ type: "text", text: `Tool result: ${message.content || " "}` }] });
        continue;
      }
      push(message, {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: message.tool_call_id,
            content: message.content || " ",
          },
        ],
      });
      continue;
    }

    if (message.role === "user" || message.role === "assistant" || message.role === "system") {
      const content = [...fileContentBlocks(message.files), ...imageContentBlocks(message.images)];
      if (message.content?.trim()) content.push({ type: "text", text: message.content });
      push(message, { role: message.role, content });
    }
  }

  return mergeAnthropicPayloadMessages(payload);
}

function applyCacheControlToPayloadMessage(
  messages: AnthropicMessagePayload[],
  messageIndex: number,
  cacheControl: AnthropicCacheControl,
): AnthropicMessagePayload[] {
  if (messageIndex < 0 || messageIndex >= messages.length) return messages;
  return messages.map((message, index) => {
    if (index !== messageIndex || message.content.length === 0) return message;
    const lastBlockIndex = message.content.length - 1;
    return {
      ...message,
      content: message.content.map((block, blockIndex) =>
        blockIndex === lastBlockIndex ? { ...block, cache_control: cacheControl } : block,
      ),
    };
  });
}

/**
 * Anthropic rejects a final assistant turn whose content ends in whitespace (HTTP 400: "final
 * assistant content must not end with trailing whitespace"), which surfaces to users as a
 * refusal/block. Trimming at the prefill helper alone (#2673 / #2674) misses the no-prefill case
 * where the trailing assistant message is a depth-injected `role:assistant` section or — under
 * markdown/none wrap — the last chat-history assistant message.
 *
 * Trimming the trailing edge of the last assistant message here, at the point
 * of serialization, covers EVERY trailing-assistant surface (prefill,
 * depth-injected, merged, history) in one place. Only the trailing edge Claude
 * rejects is stripped; leading whitespace and non-trailing turns are untouched.
 * See issue #2679.
 */
function trimTrailingAssistantWhitespace(messages: ChatMessage[]): ChatMessage[] {
  const lastIndex = messages.length - 1;
  const last = messages[lastIndex];
  if (!last || last.role !== "assistant" || typeof last.content !== "string") return messages;
  const trimmed = last.content.trimEnd();
  if (trimmed === last.content) return messages;
  const result = messages.slice();
  result[lastIndex] = { ...last, content: trimmed };
  return result;
}

function anthropicToolCallFromBlock(block: AnthropicContentBlock): LLMToolCall | null {
  if (block.type !== "tool_use" || typeof block.name !== "string") return null;
  const id =
    typeof block.id === "string" && block.id.trim()
      ? block.id
      : `tool_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const args = isRecord(block.input) ? block.input : {};
  return {
    id,
    type: "function",
    function: { name: block.name, arguments: JSON.stringify(args) },
  };
}

/**
 * Handles Anthropic Claude API (Messages API).
 */
export class AnthropicProvider extends BaseLLMProvider {
  private shouldSuppressModelParameters(options: ChatOptions): boolean {
    return options.suppressModelParameters === true || shouldSuppressUnknownModelParameters("anthropic", options.model);
  }

  private reportPromptCache(
    messages: ChatMessage[],
    options: ChatOptions,
    body: Record<string, unknown>,
    startedAt: number,
    usage: AnthropicUsage | undefined,
  ): void {
    if (!options.onPromptCached || !(usage?.cache_read_input_tokens || usage?.cache_creation_input_tokens)) return;
    const written = usage.cache_creation;
    // A full hit writes nothing, so its time is only assumed to be the one the request asked for.
    // With both times in one request the shorter one comes last, and it decides when the whole prefix is gone.
    const oneHour =
      !written?.ephemeral_5m_input_tokens &&
      (!!written?.ephemeral_1h_input_tokens || options.anthropicExtendedCacheTtl === true);
    options.onPromptCached({
      startedAt,
      lifetimeAssumed: !written?.ephemeral_1h_input_tokens && !written?.ephemeral_5m_input_tokens,
      lifetimeMs: oneHour ? PROMPT_CACHE_HOUR_MS : PROMPT_CACHE_5_MINUTES_MS,
      cachedText: cachedText(body),
      refresh: canCutToCachedPart(body) ? cacheRefresher(this, messages, options) : undefined,
    });
  }

  async chatComplete(messages: ChatMessage[], options: ChatOptions): Promise<ChatCompletionResult> {
    const requestMessages = messages;
    if (this.shouldSuppressModelParameters(options) || !options.tools?.length)
      return super.chatComplete(messages, options);

    const configuredMaxTokens = this.applyMaxTokensCap(options.maxTokens ?? 4096);
    const contextFit = this.fitMessagesToContext(messages, { ...options, maxTokens: configuredMaxTokens });
    messages = withHistoryCacheBreakpoint(contextFit.messages, options.enableCaching);
    this.logContextTrim(contextFit, options.model);
    const maxTokens = this.applyMaxTokensCap(contextFit.maxTokens ?? configuredMaxTokens);

    const url = `${this.baseUrl}/messages`;

    // Internal streaming also keeps quiet tool rounds alive without a UI token sink.
    const useStream = options.stream ?? !!options.onToken;
    const { systemMessages, chatMessages } = splitAnthropicSystemMessages(
      messages,
      options.model,
      options.enableThinking || impliesProxyThinking(options.model),
    );
    // Marked messages replace the connection's own breakpoints and cache even with its switch off;
    // runtime.languageModels removes them first when the connection's caching is off (1.840).
    const marked = hasCacheBreakpoints([...systemMessages, ...chatMessages]);
    const enableCaching = (options.enableCaching ?? false) && !marked;
    const cacheControl = buildAnthropicCacheControl(options);
    const systemField = anthropicSystemField(systemMessages, options, marked);
    const formattedMessages = formatAnthropicPayloadMessages(
      trimTrailingAssistantWhitespace(chatMessages),
      cacheControl,
    );
    if (marked) keepLastFourCacheBreakpoints(systemField, formattedMessages);
    const cacheControlMessageIndex = enableCaching
      ? resolveCacheControlMessageIndex(formattedMessages, normalizeCachingAtDepth(options.cachingAtDepth))
      : -1;

    const body: Record<string, unknown> = {
      model: options.model,
      ...(this.shouldSendParameter(options, "maxTokens") ? { max_tokens: maxTokens } : {}),
      ...(systemField !== undefined ? { system: systemField } : {}),
      messages: applyCacheControlToPayloadMessage(formattedMessages, cacheControlMessageIndex, cacheControl),
      tools: formatAnthropicTools(options.tools),
      stream: useStream,
      ...(this.shouldSendParameter(options, "temperature") && options.temperature !== undefined
        ? { temperature: clampAnthropicTemperature(options.temperature) }
        : {}),
      ...(this.shouldSendParameter(options, "topK") && options.topK ? { top_k: options.topK } : {}),
      ...(options.stop?.length ? { stop_sequences: options.stop } : {}),
    };

    const modelLower = options.model.toLowerCase();
    const isAdaptiveOnly =
      isClaudeAdaptiveOnlyNoSamplingModel(options.model) || /claude-haiku-5[.-]5(?:$|-)/u.test(options.model);
    const shouldDisableThinking =
      this.shouldSendParameter(options, "reasoningEffort") &&
      options.reasoningEffort === "none" &&
      supportsAnthropicThinkingDisable(options.model);
    if (isAdaptiveOnly || isClaudeNoSamplingModel(options.model) || impliesProxyThinking(options.model))
      stripAnthropicSamplingParameters(body);

    if (shouldDisableThinking) {
      // Sonnet 5.5 rejects "disabled"; normalizeStrictClaudeParameters sends it as "between_tools".
      body.thinking = { type: "disabled" };
    } else if (
      this.shouldSendParameter(options, "reasoningEffort") &&
      (options.enableThinking ||
        isClaudeAlwaysThinkingMediumDefaultModel(options.model) ||
        (isAdaptiveOnly &&
          (options.captureReasoning ||
            !!resolveProviderReasoningEffort({
              provider: "anthropic",
              model: options.model,
              reasoningEffort: options.reasoningEffort,
            }))))
    ) {
      if (isAdaptiveOnly) {
        applyAdaptiveThinkingConfig(body, options, maxTokens);
      } else {
        const supportsAdaptive = /claude-(opus|sonnet)-4[.-]6/.test(modelLower);
        if (supportsAdaptive) {
          applyAdaptiveThinkingConfig(body, options, maxTokens);
          stripAnthropicSamplingParameters(body);
        } else {
          applyManualThinkingConfig(body, options.model, maxTokens);
        }
      }
    }

    this.applyCustomParameters(body, options);
    if (!isAdaptiveOnly && impliesProxyThinking(options.model)) stripAnthropicSamplingParameters(body);
    if (isAdaptiveOnly) {
      stripAnthropicSamplingParameters(body);
      if (
        !shouldDisableThinking &&
        this.shouldSendParameter(options, "reasoningEffort") &&
        (options.enableThinking || options.captureReasoning || isClaudeAlwaysThinkingMediumDefaultModel(options.model))
      ) {
        applyAdaptiveThinkingConfig(body, options);
      }
    }

    normalizeStrictClaudeParameters(body, options.model, this.maxTokensOverrideValue);
    const toolChoiceResult = applyAnthropicToolChoice(body, options);
    if (toolChoiceResult === "manual-thinking") {
      logger.warn(
        "Anthropic manual extended thinking does not support forced tool use; falling back to automatic tool choice",
      );
    } else if (toolChoiceResult === "automatic-only") {
      logger.warn(
        "Claude model %s does not support forced tool use; falling back to automatic tool choice",
        options.model,
      );
    }

    if (options.keepCacheWarm) cutToCachedPart(body);
    logDebugOverride(
      options.debugMode === true || isDebugAgentsEnabled(),
      "[debug/anthropic] final tool request:\n%s",
      debugJson(body),
    );
    const startedAt = Date.now();
    const response = await llmFetch(url, {
      method: "POST",
      headers: {
        ...this.customRequestHeaders,
        "Content-Type": "application/json",
        ...(this.apiKey.trim() ? { "x-api-key": this.apiKey.trim() } : {}),
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
      bufferResponse: !useStream,
      ...(options.signal ? { signal: options.signal } : {}),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw llmHttpErrorFromResponse(
        `Anthropic API error ${response.status}: ${sanitizeApiError(errorText)}`,
        response,
      );
    }

    if (!useStream) {
      const json = (await response.json()) as AnthropicMessageResponse;
      this.reportPromptCache(requestMessages, options, body, startedAt, json.usage);
      const blocks = Array.isArray(json.content) ? json.content : [];
      const text = blocks
        .filter((block) => block.type === "text" && typeof block.text === "string")
        .map((block) => block.text)
        .join("");
      for (const block of blocks) {
        if (block.type === "thinking" && typeof block.thinking === "string") options.onThinking?.(block.thinking);
      }
      if (text && options.onToken) await options.onToken(text);

      const toolCalls = blocks
        .map((block) => anthropicToolCallFromBlock(block))
        .filter((call): call is LLMToolCall => call !== null);
      const thinkingBlocks = blocks.filter(isAnthropicThinkingBlock);
      return {
        content: text || null,
        toolCalls,
        ...(thinkingBlocks.length > 0 ? { providerMetadata: { anthropicThinking: thinkingBlocks } } : {}),
        finishReason: toolCallFinishReason(toolCalls.length, normalizeAnthropicFinishReason(json.stop_reason)),
        usage:
          typeof json.usage?.input_tokens === "number" && typeof json.usage.output_tokens === "number"
            ? {
                promptTokens: json.usage.input_tokens,
                completionTokens: json.usage.output_tokens,
                totalTokens: json.usage.input_tokens + json.usage.output_tokens,
                ...(json.usage.cache_read_input_tokens
                  ? { cachedPromptTokens: json.usage.cache_read_input_tokens }
                  : {}),
                ...(json.usage.cache_creation_input_tokens
                  ? { cacheWritePromptTokens: json.usage.cache_creation_input_tokens }
                  : {}),
              }
            : undefined,
      };
    }

    // SSE streaming path (tools attached)
    if (options.signal?.aborted) {
      await response.body?.cancel().catch(() => {});
      return { content: null, toolCalls: [], finishReason: "abort", usage: undefined };
    }
    let currentBlockType = "text"; // track whether we're in a thinking or text block
    let content = "";
    let inputTokens = 0;
    let outputTokens = 0;
    let cachedTokens = 0;
    let cacheWriteTokens = 0;
    let finishReason = "stop";
    let sawStopReason = false;

    // tool_use blocks are keyed by their content-block index, not by a single current-block
    // slot: parallel tool calls are legal (the engine never sets disable_parallel_tool_use),
    // so two blocks can be open at once and their input_json_delta frames interleave.
    const toolBlocks = new Map<number, { id: string; name: string; partialJson: string }>();
    let lastToolBlockIndex = -1;
    // Thinking blocks are replayed before this round's tool_use blocks on the next round, signature included.
    const thinkingBlocks = new Map<number, AnthropicContentBlock>();

    for await (const { data } of readSseData(response, options.signal)) {
      let event: {
        type: string;
        error?: unknown;
        index?: number;
        message?: { usage?: AnthropicUsage };
        content_block?: { type: string; id?: string; name?: string; data?: string };
        delta?: {
          type: string;
          text?: string;
          thinking?: string;
          signature?: string;
          partial_json?: string;
          stop_reason?: string | null;
        };
        usage?: { output_tokens?: number };
      };
      try {
        event = JSON.parse(data) as typeof event;
      } catch {
        // Skip malformed lines
        continue;
      }

      if (event.type === "error") {
        throw new Error(`Anthropic stream error: ${formatAnthropicStreamError(event.error)}`);
      }
      markAnthropicThinkingEvent(event);
      if (event.type === "message_start" && event.message?.usage) {
        inputTokens = event.message.usage.input_tokens ?? 0;
        outputTokens = event.message.usage.output_tokens ?? 0;
        cachedTokens = event.message.usage.cache_read_input_tokens ?? 0;
        cacheWriteTokens = event.message.usage.cache_creation_input_tokens ?? 0;
        this.reportPromptCache(requestMessages, options, body, startedAt, event.message.usage);
      }
      if (event.type === "message_delta" && event.usage?.output_tokens != null) {
        outputTokens = event.usage.output_tokens;
      }
      if (event.type === "message_delta" && typeof event.delta?.stop_reason === "string") {
        finishReason = normalizeAnthropicFinishReason(event.delta.stop_reason);
        sawStopReason = true;
      }
      if (event.type === "content_block_start" && event.content_block) {
        currentBlockType = event.content_block.type;
        if (event.content_block.type === "tool_use") {
          lastToolBlockIndex = typeof event.index === "number" ? event.index : toolBlocks.size;
          toolBlocks.set(lastToolBlockIndex, {
            id: typeof event.content_block.id === "string" ? event.content_block.id : "",
            name: typeof event.content_block.name === "string" ? event.content_block.name : "",
            partialJson: "",
          });
        } else if (event.content_block.type === "thinking") {
          thinkingBlocks.set(event.index ?? thinkingBlocks.size, { type: "thinking", thinking: "", signature: "" });
        } else if (event.content_block.type === "redacted_thinking") {
          thinkingBlocks.set(event.index ?? thinkingBlocks.size, {
            type: "redacted_thinking",
            data: event.content_block.data ?? "",
          });
        }
      }
      if (event.type === "content_block_delta") {
        const thinkingBlock = typeof event.index === "number" ? thinkingBlocks.get(event.index) : undefined;
        if (thinkingBlock && event.delta?.type === "signature_delta") {
          thinkingBlock.signature = event.delta.signature ?? "";
        } else if (thinkingBlock && event.delta?.type === "thinking_delta") {
          thinkingBlock.thinking = `${thinkingBlock.thinking ?? ""}${event.delta.thinking ?? ""}`;
        }
        if (event.delta?.type === "input_json_delta") {
          const index = typeof event.index === "number" ? event.index : lastToolBlockIndex;
          const block = toolBlocks.get(index);
          if (block && typeof event.delta.partial_json === "string") block.partialJson += event.delta.partial_json;
        } else if (currentBlockType === "thinking" && event.delta?.thinking) {
          options.onThinking?.(event.delta.thinking);
        } else if (event.delta?.text) {
          content += event.delta.text;
          if (options.onToken) await options.onToken(event.delta.text);
        }
      }
      if (event.type === "message_stop") {
        break;
      }
    }

    const toolCalls: LLMToolCall[] = [];
    for (const index of [...toolBlocks.keys()].sort((a, b) => a - b)) {
      const block = toolBlocks.get(index)!;
      const call = anthropicToolCallFromBlock({
        type: "tool_use",
        id: block.id,
        name: block.name,
        // An accumulated empty string means the model opened the block and sent no
        // arguments; parseJsonRecord folds that to `{}` the same as invalid JSON.
        input: parseJsonRecord(block.partialJson),
      });
      if (call) toolCalls.push(call);
    }

    // A tools round may carry only tool_use blocks and no prose.
    if (!content && !sawStopReason && toolCalls.length === 0 && !options.signal?.aborted) {
      throw new Error(`Anthropic stream completed without text (finish reason: ${finishReason})`);
    }

    return {
      content: content || null,
      toolCalls,
      ...(thinkingBlocks.size > 0
        ? {
            providerMetadata: {
              anthropicThinking: [...thinkingBlocks.keys()].sort((a, b) => a - b).map((key) => thinkingBlocks.get(key)),
            },
          }
        : {}),
      finishReason: options.signal?.aborted ? "abort" : toolCallFinishReason(toolCalls.length, finishReason),
      usage:
        inputTokens || outputTokens || cachedTokens || cacheWriteTokens
          ? {
              promptTokens: inputTokens,
              completionTokens: outputTokens,
              totalTokens: inputTokens + outputTokens,
              ...(cachedTokens ? { cachedPromptTokens: cachedTokens } : {}),
              ...(cacheWriteTokens ? { cacheWritePromptTokens: cacheWriteTokens } : {}),
            }
          : undefined,
    };
  }

  async *chat(messages: ChatMessage[], options: ChatOptions): AsyncGenerator<string, LLMUsage | void, unknown> {
    const requestMessages = messages;
    const suppressModelParameters = this.shouldSuppressModelParameters(options);
    const configuredMaxTokens = this.applyMaxTokensCap(options.maxTokens ?? 4096);
    const contextFit = this.fitMessagesToContext(messages, { ...options, maxTokens: configuredMaxTokens });
    messages = withHistoryCacheBreakpoint(contextFit.messages, options.enableCaching);
    this.logContextTrim(contextFit, options.model);
    const maxTokens = configuredMaxTokens === undefined ? undefined : (contextFit.maxTokens ?? configuredMaxTokens);

    const url = `${this.baseUrl}/messages`;

    const { systemMessages, chatMessages } = splitAnthropicSystemMessages(
      messages,
      options.model,
      options.enableThinking || impliesProxyThinking(options.model),
    );

    // Ensure alternating user/assistant pattern (Claude requirement), then
    // strip any trailing whitespace from the final assistant turn (Claude 400s
    // on it — see trimTrailingAssistantWhitespace / issue #2679).
    const mergedMessages = trimTrailingAssistantWhitespace(this.mergeConsecutiveMessages(chatMessages));

    // Marked messages replace the connection's own breakpoints and cache even with its switch off;
    // runtime.languageModels removes them first when the connection's caching is off (1.840).
    const marked = hasCacheBreakpoints([...systemMessages, ...chatMessages]);
    const enableCaching = (options.enableCaching ?? false) && !marked;
    const cachingAtDepth = normalizeCachingAtDepth(options.cachingAtDepth);
    const cacheControl = buildAnthropicCacheControl(options);
    const systemField = anthropicSystemField(systemMessages, options, marked);

    const cacheControlMessageIndex = enableCaching
      ? resolveCacheControlMessageIndex(mergedMessages, cachingAtDepth)
      : -1;

    const body: Record<string, unknown> = {
      model: options.model,
      ...(systemField !== undefined && { system: systemField }),
      messages: mergedMessages.map((m, i) => {
        const parts: Array<Record<string, unknown>> = [...fileContentBlocks(m.files), ...imageContentBlocks(m.images)];
        const isCacheBreakpoint = i === cacheControlMessageIndex;
        if (m.content) {
          const textBlock: Record<string, unknown> = { type: "text", text: m.content };
          if (isCacheBreakpoint) textBlock.cache_control = cacheControl;
          parts.push(textBlock);
        } else if (isCacheBreakpoint && parts.length > 0) {
          parts[parts.length - 1] = { ...parts[parts.length - 1]!, cache_control: cacheControl };
        }
        // Use content array if we have attachments or cache control, otherwise string
        if (m.images?.length || m.files?.length || isCacheBreakpoint) {
          return { role: m.role, content: parts };
        }
        return { role: m.role, content: m.content };
      }),
    };
    if (marked) {
      // Content blocks keep each marked message's end, which merging into one string would lose.
      const markedMessages = formatAnthropicPayloadMessages(
        trimTrailingAssistantWhitespace(chatMessages),
        cacheControl,
      );
      keepLastFourCacheBreakpoints(systemField, markedMessages);
      body.messages = markedMessages;
    }
    if (!suppressModelParameters) {
      const outputMaxTokens = maxTokens ?? 4096;
      if (this.shouldSendParameter(options, "maxTokens")) body.max_tokens = outputMaxTokens;
      body.stream = options.stream ?? true;
      if (this.shouldSendParameter(options, "temperature") && options.temperature !== undefined) {
        body.temperature = clampAnthropicTemperature(options.temperature);
      }
      if (this.shouldSendParameter(options, "topK") && options.topK) body.top_k = options.topK;
      if (options.stop?.length) body.stop_sequences = options.stop;
    } else {
      if (this.shouldSendParameter(options, "maxTokens")) body.max_tokens = maxTokens ?? 4096;
      if (options.stream) body.stream = true;
    }

    // Claude adaptive-only models reject sampling parameters (400 error).
    // Strip temperature, top_k, top_p regardless of thinking mode.
    const modelLower = options.model.toLowerCase();
    const isAdaptiveOnly =
      isClaudeAdaptiveOnlyNoSamplingModel(options.model) || /claude-haiku-5[.-]5(?:$|-)/u.test(options.model);
    const shouldDisableThinking =
      !suppressModelParameters &&
      this.shouldSendParameter(options, "reasoningEffort") &&
      options.reasoningEffort === "none" &&
      supportsAnthropicThinkingDisable(options.model);
    if (
      (isAdaptiveOnly || isClaudeNoSamplingModel(options.model) || impliesProxyThinking(options.model)) &&
      !suppressModelParameters
    ) {
      stripAnthropicSamplingParameters(body);
    }

    // Enable extended thinking for reasoning models
    if (shouldDisableThinking) {
      // Sonnet 5.5 rejects "disabled"; normalizeStrictClaudeParameters sends it as "between_tools".
      body.thinking = { type: "disabled" };
    } else if (
      !suppressModelParameters &&
      this.shouldSendParameter(options, "reasoningEffort") &&
      (options.enableThinking ||
        isClaudeAlwaysThinkingMediumDefaultModel(options.model) ||
        (isAdaptiveOnly &&
          (options.captureReasoning ||
            !!resolveProviderReasoningEffort({
              provider: "anthropic",
              model: options.model,
              reasoningEffort: options.reasoningEffort,
            }))))
    ) {
      const outputMaxTokens = maxTokens ?? 4096;
      if (isAdaptiveOnly) {
        // Adaptive-only Claude models use adaptive thinking (budget_tokens removed).
        // display defaults to "omitted" on 4.7+; summarized is what the UI
        // can safely capture and render in View Thoughts.
        applyAdaptiveThinkingConfig(body, options, outputMaxTokens);
      } else {
        // Only Opus/Sonnet 4.6 take adaptive thinking; 4.5 uses a manual budget.
        const supportsAdaptive = /claude-(opus|sonnet)-4[.-]6/.test(modelLower);
        if (supportsAdaptive) {
          applyAdaptiveThinkingConfig(body, options, outputMaxTokens);
          // Extended thinking rejects temperature and top_k
          stripAnthropicSamplingParameters(body);
        } else {
          applyManualThinkingConfig(body, options.model, outputMaxTokens);
        }
      }
    }

    this.applyCustomParameters(body, options);
    if (!isAdaptiveOnly && !suppressModelParameters && impliesProxyThinking(options.model)) {
      stripAnthropicSamplingParameters(body);
    }
    if (isAdaptiveOnly && !suppressModelParameters) {
      stripAnthropicSamplingParameters(body);
      if (
        !shouldDisableThinking &&
        this.shouldSendParameter(options, "reasoningEffort") &&
        (options.enableThinking || options.captureReasoning || isClaudeAlwaysThinkingMediumDefaultModel(options.model))
      ) {
        applyAdaptiveThinkingConfig(body, options);
      }
    }

    normalizeStrictClaudeParameters(body, options.model, this.maxTokensOverrideValue);
    if (options.keepCacheWarm) cutToCachedPart(body);
    logDebugOverride(
      options.debugMode === true || isDebugAgentsEnabled(),
      "[debug/anthropic] final request:\n%s",
      debugJson(body),
    );
    const startedAt = Date.now();
    const response = await llmFetch(url, {
      method: "POST",
      headers: {
        ...this.customRequestHeaders,
        "Content-Type": "application/json",
        ...(this.apiKey.trim() ? { "x-api-key": this.apiKey.trim() } : {}),
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
      bufferResponse: options.stream === false,
      ...(options.signal ? { signal: options.signal } : {}),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw llmHttpErrorFromResponse(
        `Anthropic API error ${response.status}: ${sanitizeApiError(errorText)}`,
        response,
      );
    }

    if (!options.stream) {
      const json = (await response.json()) as {
        content: Array<{ type: string; text?: string; thinking?: string }>;
        stop_reason?: string | null;
        usage?: AnthropicUsage;
      };
      this.reportPromptCache(requestMessages, options, body, startedAt, json.usage);
      for (const block of json.content) {
        if (block.type === "thinking" && block.thinking && options.onThinking) {
          options.onThinking(block.thinking);
        }
      }
      yield json.content
        .filter((block) => block.type === "text" && typeof block.text === "string")
        .map((block) => block.text)
        .join("");
      if (json.usage) {
        return {
          promptTokens: json.usage.input_tokens ?? 0,
          completionTokens: json.usage.output_tokens ?? 0,
          totalTokens: (json.usage.input_tokens ?? 0) + (json.usage.output_tokens ?? 0),
          ...(json.usage.cache_read_input_tokens ? { cachedPromptTokens: json.usage.cache_read_input_tokens } : {}),
          ...(json.usage.cache_creation_input_tokens
            ? { cacheWritePromptTokens: json.usage.cache_creation_input_tokens }
            : {}),
          finishReason: normalizeAnthropicFinishReason(json.stop_reason),
        };
      }
      return;
    }

    // Stream SSE
    if (options.signal?.aborted) {
      await response.body?.cancel().catch(() => {});
      return;
    }
    let currentBlockType = "text"; // track whether we're in a thinking or text block
    let inputTokens = 0;
    let outputTokens = 0;
    let cachedTokens = 0;
    let cacheWriteTokens = 0;
    let finishReason = "stop";
    let sawStopReason = false;
    let emittedText = false;

    for await (const { data } of readSseData(response, options.signal)) {
      let event: {
        type: string;
        error?: unknown;
        message?: { usage?: AnthropicUsage };
        content_block?: { type: string };
        delta?: { type: string; text?: string; thinking?: string; stop_reason?: string | null };
        usage?: { output_tokens?: number };
      };
      try {
        event = JSON.parse(data) as typeof event;
      } catch {
        // Skip malformed lines
        continue;
      }

      if (event.type === "error") {
        throw new Error(`Anthropic stream error: ${formatAnthropicStreamError(event.error)}`);
      }
      markAnthropicThinkingEvent(event);
      if (event.type === "message_start" && event.message?.usage) {
        inputTokens = event.message.usage.input_tokens ?? 0;
        outputTokens = event.message.usage.output_tokens ?? 0;
        cachedTokens = event.message.usage.cache_read_input_tokens ?? 0;
        cacheWriteTokens = event.message.usage.cache_creation_input_tokens ?? 0;
        this.reportPromptCache(requestMessages, options, body, startedAt, event.message.usage);
      }
      if (event.type === "message_delta" && event.usage?.output_tokens != null) {
        outputTokens = event.usage.output_tokens;
      }
      if (event.type === "message_delta" && typeof event.delta?.stop_reason === "string") {
        finishReason = normalizeAnthropicFinishReason(event.delta.stop_reason);
        sawStopReason = true;
      }
      if (event.type === "content_block_start" && event.content_block) {
        currentBlockType = event.content_block.type;
      }
      if (event.type === "content_block_delta") {
        if (currentBlockType === "thinking" && event.delta?.thinking && options.onThinking) {
          options.onThinking(event.delta.thinking);
        } else if (event.delta?.text) {
          emittedText = true;
          yield event.delta.text;
        }
      }
      if (event.type === "message_stop") {
        if (!emittedText && !sawStopReason && !options.signal?.aborted) {
          throw new Error(`Anthropic stream completed without text (finish reason: ${finishReason})`);
        }
        if (inputTokens || outputTokens || cachedTokens || cacheWriteTokens) {
          return {
            promptTokens: inputTokens,
            completionTokens: outputTokens,
            totalTokens: inputTokens + outputTokens,
            ...(cachedTokens ? { cachedPromptTokens: cachedTokens } : {}),
            ...(cacheWriteTokens ? { cacheWritePromptTokens: cacheWriteTokens } : {}),
            finishReason,
          };
        }
        return;
      }
    }
    if (!emittedText && !sawStopReason && !options.signal?.aborted) {
      throw new Error(`Anthropic stream completed without text (finish reason: ${finishReason})`);
    }
    if (inputTokens || outputTokens || cachedTokens || cacheWriteTokens) {
      return {
        promptTokens: inputTokens,
        completionTokens: outputTokens,
        totalTokens: inputTokens + outputTokens,
        ...(cachedTokens ? { cachedPromptTokens: cachedTokens } : {}),
        ...(cacheWriteTokens ? { cacheWritePromptTokens: cacheWriteTokens } : {}),
        finishReason,
      };
    }
  }

  override async embed(_texts: string[], _model: string, _signal?: AbortSignal): Promise<number[][]> {
    throw new Error(
      "Anthropic connections do not support embeddings through Marinara's OpenAI-compatible /embeddings path. Configure a dedicated OpenAI-compatible or local embedding connection.",
    );
  }

  /**
   * Merge consecutive same-role messages (Claude requires alternation).
   */
  private mergeConsecutiveMessages(messages: ChatMessage[]): ChatMessage[] {
    const merged: ChatMessage[] = [];
    for (const msg of messages) {
      const last = merged[merged.length - 1];
      if (last && last.role === msg.role) {
        last.content += "\n\n" + msg.content;
        if (msg.images?.length) last.images = [...(last.images ?? []), ...msg.images];
        if (msg.files?.length) last.files = [...(last.files ?? []), ...msg.files];
      } else {
        merged.push({
          ...msg,
          ...(msg.images ? { images: [...msg.images] } : {}),
          ...(msg.files ? { files: msg.files.map((file) => ({ ...file })) } : {}),
        });
      }
    }
    // Claude requires at least one message; ensure it starts with a user turn
    if (merged.length === 0) {
      merged.push({ role: "user", content: "[Start]" });
    } else if (merged[0]!.role !== "user") {
      merged.unshift({ role: "user", content: "[Start]" });
    }
    return merged;
  }
}
