import type { AgentCallDebugEvent, AgentContext, AgentTaskProgress } from "@marinara-engine/shared";
import { extractLeadingThinkingBlocks, sliceTextToLength, unclosedThinking } from "@marinara-engine/shared";
import {
  measureContextBudget,
  withLlmInactivityTimeout,
  type BaseLLMProvider,
  type ChatCompletionResult,
  type ChatMessage,
  type ChatOptions,
} from "../llm/base-provider.js";
import { logger, logDebugOverride } from "../../lib/logger.js";
import { tryParseJsonRecord } from "../../lib/json-repair.js";
import { replyUnfinished } from "../generation/empty-response-reason.js";
import { runWithFallbackListener } from "../generation/fallback-notification.js";
import { getAgentCallTimeoutMs, isDebugAgentsEnabled } from "../../config/runtime-config.js";
import { normalizeGemma4Delimiters } from "../llm/textual-tool-call-parser.js";
import { minContextLimit, normalizeMaxContext } from "../generation/generation-parameters.js";

const ILLUSTRATOR_AGENT_CALL_TIMEOUT_MS = 30 * 60_000;

/** The most thinking text kept for one agent call; a longer one keeps its end, where the decision is. */
export const AGENT_THINKING_LIMIT = 20_000;

/** The reply room that a tracker backfill's step keeps, whatever the length of its messages. */
const STRETCH_REPLY_TOKENS = 1024;

/**
 * A backfill step's messages may take the room of the reply, but none is dropped to fit: without the oldest ones the
 * state that comes back would be wrong. A step that is still too large fails.
 */
function readStretchWhole(provider: BaseLLMProvider, messages: ChatMessage[], options: ChatOptions): ChatOptions {
  const maxContext = provider.maxContextValue;
  if (!maxContext) return options;
  const budget = measureContextBudget(messages, { ...options, maxContext, maxTokens: 0 });
  const replyRoom = Math.max(STRETCH_REPLY_TOKENS, budget.inputBudget - budget.estimatedTokens);
  return { ...options, preserveContext: true, maxTokens: Math.min(options.maxTokens ?? replyRoom, replyRoom) };
}

/** The request asked for Debug mode, or DEBUG_AGENTS is set. Only then is an agent call's thinking kept. */
function agentDebugging(context: Pick<AgentContext, "agentDebug">): boolean {
  return Boolean(context.agentDebug) || isDebugAgentsEnabled();
}

/**
 * One call's thinking: what the provider sent beside the answer, then what the model wrote in tags ahead of it (a
 * reply cut off while thinking included). Past the limit only the end is kept, and the text says so.
 */
function agentCallThinking(providerThinking: string, answer: string, startCut: boolean): string {
  const inline = extractLeadingThinkingBlocks(answer);
  const text = [providerThinking, inline.thinking, unclosedThinking(inline.content) ?? ""]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n");
  if (!startCut && text.length <= AGENT_THINKING_LIMIT) return text;
  return `[Start cut: only the last ${AGENT_THINKING_LIMIT} characters are kept.]\n${sliceTextToLength(text, AGENT_THINKING_LIMIT, true)}`;
}

export function emitAgentDebug(context: Pick<AgentContext, "agentDebug">, event: AgentCallDebugEvent): void {
  const debugOverrideEnabled = agentDebugging(context);
  if ((event.stage === "request" || event.stage === "retry_request") && event.messages) {
    const prompt = event.messages
      .map((message) => `[${message.role}${message.name ? `:${message.name}` : ""}] ${message.content}`)
      .join("\n\n");
    const tools = event.tools?.length ? `\navailable tools: ${event.tools.join(", ")}` : "";
    logDebugOverride(
      debugOverrideEnabled,
      "[agent-debug] %s %s request%s:\n%s%s",
      event.agentType,
      event.stage === "retry_request" ? "retry" : "provider",
      event.round ? ` (round ${event.round})` : "",
      prompt,
      tools,
    );
  } else if ((event.stage === "response" || event.stage === "retry_response") && typeof event.response === "string") {
    logDebugOverride(
      debugOverrideEnabled,
      "[agent-debug] %s %s response (%d chars):\n%s",
      event.agentType,
      event.stage === "retry_response" ? "retry" : "raw",
      event.response.length,
      event.response,
    );
  }
  if (event.thinking) {
    logDebugOverride(
      debugOverrideEnabled,
      "[agent-debug] %s thinking%s%s%s (%d chars):\n%s",
      event.agentType,
      event.lane ? ` (${event.lane})` : "",
      event.round ? ` (round ${event.round})` : "",
      event.stage === "retry_response" || event.retry ? " (retry)" : "",
      event.thinking.length,
      event.thinking,
    );
  }

  try {
    context.agentDebug?.(event);
  } catch (err) {
    logger.warn(err, "[agent-debug] Failed to emit debug event for %s", event.agentType);
  }
}

/**
 * Give each agent call its own inactivity budget and observe its progress. While debugging, the answer also carries
 * the thinking the provider sent beside it, and a call that fails reports the thinking it had sent until then. When a
 * fallback connection answers, or fails last, only its own thinking counts.
 */
export async function completeAgentCall(
  context: Pick<AgentContext, "agentDebug" | "sceneCheck" | "agentProgress" | "signal" | "isStoryStretch">,
  agents: AgentTaskProgress["agents"],
  provider: BaseLLMProvider,
  messages: ChatMessage[],
  options: ChatOptions,
  /** Which of its agent's calls this is, for the debug event of a failed one. */
  call: Pick<AgentCallDebugEvent, "lane" | "round" | "retry"> = {},
): Promise<ChatCompletionResult & { thinking?: string }> {
  if (context.agentDebug && options.debugMode !== true) options = { ...options, debugMode: true };
  if (context.isStoryStretch) options = readStretchWhole(provider, messages, options);
  const parentSignal =
    options.signal && context.signal && options.signal !== context.signal
      ? AbortSignal.any([options.signal, context.signal])
      : (options.signal ?? context.signal);
  // Undefined unless debugging: then nothing is kept, and the call is made and answered as it always was.
  let thinking = agentDebugging(context) ? "" : undefined;
  let thinkingCut = false;
  const keepThinking = (chunk: string) => {
    if (thinking === undefined) return;
    thinking += chunk;
    if (thinking.length <= AGENT_THINKING_LIMIT * 2) return;
    thinking = sliceTextToLength(thinking, AGENT_THINKING_LIMIT, true);
    thinkingCut = true;
  };
  const configuredMs = getAgentCallTimeoutMs();
  const timeoutMs = agents.some((agent) => agent.type === "illustrator")
    ? Math.max(ILLUSTRATOR_AGENT_CALL_TIMEOUT_MS, configuredMs)
    : configuredMs;
  let callSignal = parentSignal;
  const complete = (requestOptions: ChatOptions) =>
    withLlmInactivityTimeout(
      timeoutMs,
      (signal) => {
        callSignal = signal;
        return provider.chatComplete(messages, {
          // Before-reply agents go ahead of the reply on the built-in model; the rest go after it.
          localPriority: agents.some((agent) => agent.phase === "pre_generation") ? "prepare" : "turn",
          ...requestOptions,
          // Keep upstream thinking/pings flowing even when the UI wants only a final answer.
          stream: true,
          // ponytail: a call that is not streamed and fails loses the thinking it had written in tags. Hearing its text
          // here would change when a fallback connection steps in; the provider would have to put it on the error.
          ...(options.stream === false
            ? { onToken: undefined, onThinking: thinking === undefined ? undefined : keepThinking }
            : {}),
          signal,
        });
      },
      parentSignal,
    );
  let sceneCheck =
    context.sceneCheck &&
    !context.sceneCheck.claimed &&
    context.sceneCheck.prompt.trim() &&
    !options.tools?.length &&
    !options.signal?.aborted &&
    !context.signal?.aborted &&
    agents.some((agent) => agent.phase === "post_processing" && context.sceneCheck!.trackerAgentIds.includes(agent.id))
      ? context.sceneCheck
      : undefined;
  if (sceneCheck) {
    const combinedMessages: ChatMessage[] = [
      ...messages,
      {
        role: "user",
        contextKind: "prompt",
        content: `${sceneCheck.prompt}\n\nKeep the requested tracker JSON unchanged and add one reserved top-level field: "__scene_check": {"ends": [{"messageNumber": 42}]}. Use an empty ends array when no scene clearly ends. For a batch, put this field beside the agent ID fields, not inside a tracker result.`,
      },
    ];
    const maxContext = minContextLimit(
      normalizeMaxContext(options.maxContext),
      normalizeMaxContext(provider.maxContextValue),
    );
    const maxTokens = Math.min(
      normalizeMaxContext(options.maxTokens) ?? 4096,
      normalizeMaxContext(provider.maxTokensOverrideValue) ?? Infinity,
    );
    if (maxContext && measureContextBudget(combinedMessages, { ...options, maxContext, maxTokens }).fits) {
      sceneCheck.claimed = true;
      messages = combinedMessages;
    } else {
      logger.debug(
        "[scene-check] Keeping tracker request unchanged: %s",
        maxContext ? "scene window exceeds the context budget" : "tracker context cap is unknown",
      );
      sceneCheck = undefined;
    }
  }
  const debugAgent = () => ({
    agentId: agents.length === 1 ? agents[0]!.id : "__batch__",
    agentType: agents.length === 1 ? agents[0]!.type : "__batch__",
    agentName: agents.map((agent) => agent.name).join(", "),
    phase: agents.length === 1 ? agents[0]!.phase : "batch",
    model: options.model,
    temperature: options.temperature,
    maxTokens: options.maxTokens ?? 0,
    messageCount: messages.length,
    ...(agents.length > 1 ? { batchedAgentTypes: agents.map((agent) => agent.type) } : {}),
  });
  if (sceneCheck) {
    logDebugOverride(
      Boolean(context.agentDebug) || options.debugMode === true || isDebugAgentsEnabled(),
      "[agent-debug] Tracker request with scene check:\n%s",
      messages.map((message) => `[${message.role}] ${message.content}`).join("\n\n"),
    );
    try {
      context.agentDebug?.({
        stage: "request",
        ...debugAgent(),
        messages: messages.map(({ role, content }) => ({ role, content })),
      });
    } catch (error) {
      logger.warn(error, "Could not send scene-check tracker prompt diagnostics");
    }
  }
  if (!context.agentProgress && !sceneCheck && thinking === undefined) return complete(options);
  const startedAt = Date.now();
  const progress: AgentTaskProgress = {
    callId: crypto.randomUUID(),
    agents: [
      ...agents.map(({ id, type, name, phase }) => ({ id, type, name, phase })),
      ...(sceneCheck
        ? [
            {
              id: "advanced-recall",
              type: "advanced-recall",
              name: "Advanced recall",
              phase: "post_processing" as const,
            },
          ]
        : []),
    ],
    stage: "waiting",
    receivedChunks: 0,
    receivedCharacters: 0,
    elapsedMs: 0,
  };
  let lastEmission = startedAt;
  const emit = () => {
    lastEmission = Date.now();
    progress.elapsedMs = lastEmission - startedAt;
    try {
      context.agentProgress?.({ ...progress });
    } catch (error) {
      logger.warn(error, "Could not send agent progress");
    }
  };
  const receive = (chunk: string) => {
    if (!chunk) return;
    progress.receivedChunks++;
    progress.receivedCharacters += chunk.length;
    progress.stage = "streaming";
    const first = progress.ttftMs === undefined;
    if (first) progress.ttftMs = Date.now() - startedAt;
    // One first-chunk update, then at most four updates/second per call.
    if (first || Date.now() - lastEmission >= 250) emit();
  };
  emit();
  let streamedText = "";
  const dropFailedAttempt = () => {
    thinking = "";
    thinkingCut = false;
    // For a scene check this text is the answer, and a fallback only ever follows blank text there.
    if (!sceneCheck) streamedText = "";
  };
  // Only while debugging: otherwise nothing is kept, so there is nothing to drop.
  const send =
    thinking === undefined
      ? complete
      : (requestOptions: ChatOptions) => runWithFallbackListener(dropFailedAttempt, () => complete(requestOptions));
  try {
    const result = await send({
      ...options,
      ...(options.stream !== false
        ? {
            onToken: async (chunk: string) => {
              receive(chunk);
              if (sceneCheck || thinking !== undefined) streamedText += chunk;
              if (!sceneCheck) await options.onToken?.(chunk);
            },
            onThinking: (chunk: string) => {
              receive(chunk);
              keepThinking(chunk);
              options.onThinking?.(chunk);
            },
            // Progress alone keeps no text; the scene check and a caller's own onToken do.
            onTokenKeepaliveOnly: !sceneCheck && (options.onTokenKeepaliveOnly ?? !options.onToken),
          }
        : {}),
    });
    progress.stage =
      result.finishReason === "abort" ? "stopped" : result.finishReason === "error" ? "error" : "received";
    if (result.usage) {
      progress.promptTokens = result.usage.promptTokens;
      progress.completionTokens = result.usage.completionTokens;
    }
    emit();
    const answered =
      thinking === undefined
        ? result
        : { ...result, thinking: agentCallThinking(thinking, result.content || streamedText, thinkingCut) };
    if (sceneCheck) {
      let content = streamedText || result.content;
      let jsonContent = extractLeadingThinkingBlocks(content ?? "").content;
      if (jsonContent.includes('<|"|>')) jsonContent = normalizeGemma4Delimiters(jsonContent);
      let parsed = jsonContent ? tryParseJsonRecord(jsonContent) : null;
      // The ordinary tracker parser also accepts a short prose prefix before its JSON object.
      const objectStart = jsonContent.indexOf("{");
      if (!parsed && objectStart > 0) parsed = tryParseJsonRecord(jsonContent.slice(objectStart));
      if (parsed && Object.hasOwn(parsed, "__scene_check")) {
        const payload = parsed.__scene_check;
        delete parsed.__scene_check;
        content = JSON.stringify(parsed);
        if (
          !options.signal?.aborted &&
          !context.signal?.aborted &&
          !replyUnfinished(result.finishReason) &&
          !result.toolCalls.length &&
          payload &&
          typeof payload === "object" &&
          Array.isArray((payload as Record<string, unknown>).ends) &&
          ((payload as Record<string, unknown>).ends as unknown[]).every(
            (end) =>
              end &&
              typeof end === "object" &&
              Number.isInteger((end as Record<string, unknown>).messageNumber) &&
              Number((end as Record<string, unknown>).messageNumber) > 0,
          )
        ) {
          sceneCheck.result = payload;
        }
      }
      // Keep provider/progress streaming live; the tracker parser receives only its own JSON.
      if (options.stream !== false && content) await options.onToken?.(content);
      return { ...answered, content };
    }
    return answered;
  } catch (error) {
    progress.stage = callSignal?.aborted ? "stopped" : "error";
    emit();
    const failedThinking = thinking === undefined ? "" : agentCallThinking(thinking, streamedText, thinkingCut);
    if (failedThinking) {
      emitAgentDebug(context, {
        stage: "error",
        ...debugAgent(),
        ...call,
        durationMs: Date.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
        thinking: failedThinking,
      });
    }
    throw error;
  }
}
