// Professor Mari's optional second runtime, built on the pi SDK: native tool calls instead of the JSON frame.
// It calls Marinara's own provider layer for the model, runs every tool through WorkspaceCommands, and applies
// the same Permissions Mode, claim audit and repeated-failure rules as the classic loop. The sandbox is closed
// on purpose: no pi built-in tools, no resources read from disk, no pi auth/model files, in-memory session.
import type {
  AssistantMessage,
  ToolResultMessage,
  AssistantMessageEventStream,
  Message,
  SimpleStreamOptions,
  TranscriptContext,
} from "@earendil-works/pi-ai";
import type { AgentSession, ResourceLoader, ToolDefinition } from "@earendil-works/pi-coding-agent";
import {
  MARI_AUTHORIZATION_ACCEPT_CHIP,
  type ChatCompletionResult,
  type ChatMessage,
  type LLMToolDefinition,
  type MariHeldChange,
  type MariPermissionsMode,
  type MariQuestion,
  mariQuestionsAsText,
  type MariSuggestionChip,
  type MariTodoItem,
  type MariWorkspaceActionResult,
  type MariWorkspaceTraceItem,
  isClaudePreservedThinkingModel,
  sanitizeMariTodos,
  supportsNativeToolCalls,
  DEFAULT_CONNECTION_MAX_CONTEXT,
} from "@marinara-engine/shared";
import { startsWithMessages, withoutReplayedThinkingMetadata } from "../llm/base-provider.js";
import { parseTextualToolCalls, stripTextualToolCalls } from "../llm/textual-tool-call-parser.js";
import { recoverSuggestionSuffix } from "./suggestion-suffix.js";
import {
  appendTraceStatus,
  appendVisibleText,
  appliedMutationReadBackMismatched,
  auditWorkspaceCompletionClaim,
  unverifiedMariClaim,
  chunkText,
  dedupeWorkspaceCommandCalls,
  describeHeldCommands,
  emitBlockedDraft,
  emitRoundText,
  formatMariGuardrail,
  formatCommandResultForPrompt,
  isChangeAttemptCommand,
  isLengthFinishReason,
  isLocalSidecarConnection,
  isLookupCommand,
  isMutatingWorkspaceCommand,
  isStagedSensitiveMutation,
  withWithheldNotice,
  MAX_PROTOCOL_REPAIR_ROUNDS,
  MAX_PROTOCOL_REPAIR_ROUNDS_LOCAL_SIDECAR,
  sanitizeSuggestionChips,
  sanitizeWorkspaceQuestions,
  createDraftStream,
  scrubInternalNames,
  scrubMariLabel,
  visibleTextAsksApplyPermission,
  workspaceTextClaimsMutationCompletion,
  MARI_RUN_IMAGE_LIMIT,
  workspaceToolDefinitions,
  type PromptEventSink,
  type WorkspaceCommandCall,
  type WorkspaceCommandResult,
  type WorkspaceConnection,
} from "./workspace-agent.service.js";
import type { WorkspaceCommands } from "./workspace-commands.js";
import {
  CHANGE_AFTER_LOOKUPS_PROMPT,
  CHANGE_AFTER_LOOKUPS_STATUS,
  claimsHeldChangeInVain,
  closingAnswerGetsNotice,
  newRoundReviewState,
  NOTHING_HELD,
  NOTHING_HELD_PROMPT,
  reviewRepeatedFailures,
  reviewRoundClaim,
  shouldDeferRoundMutations,
  type RoundReviewState,
} from "./workspace-round-review.js";

// ponytail: a generous safety net per run, not a budget. Upgrade path: derive it from the token budget.
export const MAX_PI_TOOL_ROUNDS = 400;

const PI_PROVIDER = "marinara";
const PI_API = "marinara-chat";
const PARALLEL_TOOLS = new Set([
  "docs_search",
  "docs_read",
  "read",
  "grep",
  "find",
  "ls",
  "suggestions",
  "ask",
  "todo",
]);
// `todo` is neither a UI tool nor work: a UI tool decides how the turn ends, and work reaches the executor.
const UI_TOOLS = ["suggestions", "ask"] as const;
const HELD_RESULT =
  "HELD for the user's approval; NOT applied. When the user accepts, repeat exactly this call with the same input.";
/** A reply cut at the output limit is redone in smaller steps this many times per run, then the run stops. */
export const MAX_OUTPUT_LIMIT_REPAIRS = 2;
const OUTPUT_LIMIT_RETRY =
  "The reply was too long for this model's output limit, so Professor Mari is redoing it in smaller steps.";
/**
 * Ends a run whose replies kept hitting the output limit. It names the limit and the one field that raises it; the
 * chat shows a button to that field beside it (mari-output-limit-note.ts in the client matches this wording).
 */
export function outputLimitStopNote(maxOutputTokens?: number, raisable = true): string {
  const size = maxOutputTokens ? ` (${maxOutputTokens.toLocaleString("en-US")} tokens)` : "";
  return raisable
    ? `Professor Mari's replies kept hitting this connection's output limit${size}, so she stopped. Raise Max output tokens in the connection's settings, or ask for a smaller piece.`
    : `Professor Mari's replies kept hitting her output limit${size}, so she stopped. Ask for a smaller piece.`;
}
/** About half a reply's budget in characters (~3 characters per token): room for one call with words around it. */
const CUT_TARGET_CHARS_PER_TOKEN = 1.5;
const HELD_WITHOUT_WORDS = "I have changes ready. Review them below and accept to apply them; nothing was applied yet.";

/** The run state prompt() persists on the saved message; the pi loop writes it, prompt() copies it back. */
export type PiRunState = {
  assistantText: string;
  endedWithDeferral: boolean;
  heldChanges: MariHeldChange[];
  heldCalls: WorkspaceCommandCall[];
  suggestions: MariSuggestionChip[];
  questions: MariQuestion[];
  /** Her to-do list, set only once she called `todo`; `[]` means she cleared it. */
  todos?: MariTodoItem[];
  /** #8711: these words were kept although a claim check flagged them, in a run that tried no change. */
  nothingChanged: boolean;
};

export type PiRunInput = {
  signal: AbortSignal;
  state: PiRunState;
  /** Collect verified guide links only after the claim audit passes. */
  finishAnswer?: (report: string) => string;
  userText?: () => string;
  /** What buildPromptMessages built: system prompts, then the stored chat ending in the current user message. */
  messages: ChatMessage[];
  connection: WorkspaceConnection;
  permissionsMode: MariPermissionsMode;
  manualApprovalArmed: boolean;
  trace: MariWorkspaceTraceItem[];
  actionResults: MariWorkspaceActionResult[];
  /** Every command result of the run; the claim audit reads it. */
  commandResults: WorkspaceCommandResult[];
  /** The caller's, so it can check the words of a call that broke off. */
  reviewState?: RoundReviewState;
  onEvent: PromptEventSink;
  /** One provider call through Marinara's provider layer. */
  complete: (
    messages: ChatMessage[],
    tools: LLMToolDefinition[],
    /** Streamed reply text, when the provider streams; it feeds the provisional draft only. */
    onText?: (delta: string) => void,
  ) => Promise<ChatCompletionResult>;
  setRoundFlags: (flags: { manualSilentMutationBlocked: boolean; askLatchSilentMutationBlocked: boolean }) => void;
  /** Tool rounds allowed in one run; defaults to MAX_PI_TOOL_ROUNDS. Injected only by the regression. */
  maxToolRounds?: number;
  /** The output token limit the run's requests use now, when known; the output-limit recovery quotes it. */
  maxOutputTokens?: () => number | undefined;
  /** Whether raising the connection's Max output tokens would lift that limit (not OpenRouter's cap or a credit limit). */
  outputLimitRaisable?: () => boolean;
  /** Called once the session exists, with the tools it really has active. The regression inspects the boundary here. */
  /** #5740: the understood-request record. `record` runs once per round with mutating calls; `settle` after they ran. */
  understood?: {
    record: (text: string | null, mutating: WorkspaceCommandCall[], held: boolean) => void;
    settle: (failed: boolean, staged: boolean) => void;
  };
  /** Send now: `take` saves the checkpoint and returns what she should read next, or null. */
  steers?: {
    waiting: () => Promise<boolean>;
    take: () => Promise<string | null>;
  };
  onSession?: (session: AgentSession, tools: ToolDefinition[]) => void;
};

// Recognize only the two complete, standalone read requests seen in #8806. Their contents
// never become tool arguments. A fresh model turn must choose a tool for the user's request.
function printedLorebookLookup(content: string): boolean {
  const text = content.trim();
  return (
    /^<use_tool name="app[ _]data">\s*<parameter name="action">lorebook[. ]entries<\/parameter>\s*<parameter name="lorebookId">[^<>]+<\/parameter>\s*<\/use_tool>$/u.test(
      text,
    ) ||
    /^<tool_calls>\s*<invoke name="app[ _]data">\s*<parameter name="action">lorebook[. ]search<\/parameter>\s*<parameter name="query">[^<>]+<\/parameter>\s*<\/invoke>\s*<\/tool_calls>$/u.test(
      text,
    )
  );
}

type Round = {
  printedLookup: boolean;
  text: string;
  /** Tool calls in order, UI tools included. */
  calls: WorkspaceCommandCall[];
  results: WorkspaceCommandResult[];
  deferred: boolean | null;
  /** #11470: this round's change gave way to the lookups beside it. She sends it again once she has read them. */
  lookupsFirst: boolean;
  /** The one chips-only round a question without chips gets; only UI tools run in it and its words are dropped. */
  truncated: boolean;
  /** A truncated turn whose cut-off calls included a change: the user gets a chip to continue. */
  droppedMutating: boolean;
  /** What a turn cut at the output limit was writing (not a failed stream): it is redone in smaller steps. */
  cut: CutReply | null;
  /** Ids of calls identical to an earlier one in the same turn; they are answered, not run. */
  duplicates: Set<string>;
  /** Provider replay data (Anthropic thinking, Gemini parts, ...) to send back with this turn's assistant message. */
  providerMetadata?: Record<string, unknown>;
};

/**
 * Fail closed: pi keeps its built-in tools registered under an allowlist, so check that every ACTIVE tool is one of
 * Marinara's own definitions (same object, same executor) before the model can call anything.
 */
export function assertClosedToolSet(
  session: Pick<AgentSession, "getActiveToolNames" | "getToolDefinition">,
  tools: readonly ToolDefinition[],
) {
  for (const name of session.getActiveToolNames()) {
    const mine = tools.find((tool) => tool.name === name);
    const registered = session.getToolDefinition(name);
    if (!mine || !registered || registered.execute !== mine.execute) {
      throw new Error(`The pi runtime stopped: tool "${name}" is not one of Professor Mari's own tools.`);
    }
  }
}

const UI_TOOL_SCHEMAS: Record<(typeof UI_TOOLS)[number], { description: string; parameters: Record<string, unknown> }> =
  {
    suggestions: {
      description:
        "Show quick-reply chips under your answer (at most 5). Changes nothing. Each chip: label (short button text), prompt (the exact message sent when tapped), optional detail, entity, tone (danger|caution|success) and action.",
      parameters: {
        type: "object",
        properties: { chips: { type: "array", items: { type: "object" }, maxItems: 6 } },
        required: ["chips"],
      },
    },
    ask: {
      description:
        "Ask the user on a clickable card and end your turn; their answer arrives as the next message. 1-4 questions, each with 2-4 options. Mark at most one option per question recommended. Set multiple when several answers can apply. The user can always type their own answer, so never add an Other option. Mutating calls beside it do not run.",
      parameters: {
        type: "object",
        properties: {
          questions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                question: { type: "string" },
                options: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      label: { type: "string" },
                      detail: { type: "string" },
                      recommended: { type: "boolean" },
                    },
                    required: ["label"],
                  },
                },
                multiple: { type: "boolean" },
              },
              required: ["question", "options"],
            },
          },
        },
        required: ["questions"],
      },
    },
  };

const TODO_TOOL_SCHEMA: { description: string; parameters: Record<string, unknown> } = {
  description:
    "Keep a visible to-do list for work of 3 or more steps: call this in your first round, and mark what you finished completed before you end a turn. Skip it for quick answers. Each call replaces the whole list. Keep one item in_progress, at most 12 items. Pass [] to clear it. Changes nothing else and does not end your turn.",
  parameters: {
    type: "object",
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            content: { type: "string" },
            status: { type: "string", enum: ["pending", "in_progress", "completed"] },
          },
          required: ["content", "status"],
        },
        maxItems: 12,
      },
    },
    required: ["items"],
  },
};

/** The valid questions a turn's `ask` call carries. */
function questionsIn(current: Round): MariQuestion[] {
  for (const call of current.calls) {
    if ((call.name as string) !== "ask") continue;
    const questions = sanitizeWorkspaceQuestions(call.arguments);
    if (questions.length > 0) return questions;
  }
  return [];
}

// The one call format parseTextualToolCalls reads best; used on connections without native tool calls.
const TEXT_CALL_RE = /<tool_call>[\s\S]*?(?:<\/tool_call>|$)/gi;
const textCall = (name: string, args: unknown) => `<tool_call>${JSON.stringify({ name, arguments: args })}</tool_call>`;

function textualToolPrompt(tools: readonly ToolDefinition[]) {
  const docs = tools
    .map((tool) => `- ${tool.name}: ${tool.description}\n  JSON arguments: ${JSON.stringify(tool.parameters)}`)
    .join("\n");
  return `<text_tool_calls>
This connection has no native tool calls. Wherever the rules above say to call a tool, write the call as text instead: one \`<tool_call>{"name":"TOOL","arguments":{...}}</tool_call>\` tag per call, with valid JSON inside. You may write several tags in one reply, after your words. Marinara runs them and answers in the next user message with the results. Never write a tag you do not want to run.
Example:
The opening is ready.
${textCall("suggestions", { chips: [{ label: "Play from here", prompt: "Continue from the opening." }] })}
Tools:
${docs}
</text_tool_calls>`;
}

/** What a reply cut at the output limit was writing. Only names and a size: the cut-off call itself never runs. */
export type CutReply = { kind: "call" | "thinking" | "prose"; tool?: string; action?: string; chars: number };

export function describeCutReply(
  result: Pick<ChatCompletionResult, "content" | "toolCalls">,
  textual: boolean,
): CutReply {
  const content = result.content ?? "";
  const tagAt = textual ? content.lastIndexOf("<tool_call>") : -1;
  const openTag = tagAt >= 0 && tagAt > content.lastIndexOf("</tool_call>");
  const native = result.toolCalls.at(-1);
  const raw = openTag ? content.slice(tagAt) : native ? native.function.arguments : null;
  if (raw === null) return { kind: content.trim() ? "prose" : "thinking", chars: content.length };
  return {
    kind: "call",
    tool: (openTag ? undefined : native?.function.name) ?? /"name"\s*:\s*"([^"]+)"/u.exec(raw)?.[1],
    action: /"action"\s*:\s*"([\w.]+)"/u.exec(raw)?.[1],
    // Arguments cut before any arrived come back as "{}"; that size says nothing.
    chars: raw.trim() === "{}" ? 0 : raw.length,
  };
}

/** The steered repair for a cut reply. Short lines, one instruction each: small models are the ones that get cut. */
export function outputLimitRepairPrompt(cut: CutReply, attempt: number, maxOutputTokens?: number): string {
  const limit = maxOutputTokens ? ` (about ${maxOutputTokens} tokens)` : "";
  const target = maxOutputTokens ? Math.round(maxOutputTokens * CUT_TARGET_CHARS_PER_TOKEN) : null;
  const quiet =
    "While you work, say nothing about the limit. In your final answer you may mention it in one short, light sentence.";
  const lines: string[] = [];
  if (attempt > 1) lines.push("It was cut off again. Make it much smaller: one field or one item per call.");
  if (cut.kind === "thinking") {
    lines.push(
      `Your last reply was cut off before you wrote anything: your thinking used up this model's output limit${limit}. Nothing ran.`,
      "Think briefly. Pick the next single small step and do it now with one tool call, or answer in a few sentences.",
      quiet,
    );
  } else if (cut.kind === "prose") {
    lines.push(
      `Your last answer was cut off by this model's output limit${limit}.`,
      `Write it again, shorter${target ? `: at most ${target} characters` : ""}. If there is more to say, offer it as a follow-up.`,
    );
  } else {
    const what = cut.tool ? `\`${cut.tool}\`${cut.action ? ` with action \`${cut.action}\`` : ""}` : "a tool call";
    lines.push(
      `Your last reply was cut off: it reached this model's output limit${limit}. Nothing from it ran or was saved.`,
      `You were writing ${what}${cut.chars ? ` (about ${cut.chars} characters)` : ""} when it stopped.`,
      "Do the same work again in smaller pieces:",
      "- Send one tool call per reply.",
      ...(target ? [`- Keep each call under about ${target} characters.`] : []),
      "- Split a big write into several: create it with the main fields, then add the rest with updates.",
      "- Do not redo steps that already succeeded.",
      `- ${quiet}`,
      "Make the first small call now.",
    );
  }
  return lines.join("\n");
}

/** A provider's tool call as a workspace call; unparsable arguments arrive as {}. */
function asCall(call: ChatCompletionResult["toolCalls"][number]): WorkspaceCommandCall {
  return {
    id: call.id || crypto.randomUUID(),
    name: call.function.name as WorkspaceCommandCall["name"],
    arguments: parseArguments(call.function.arguments),
  };
}

function parseArguments(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw || "{}");
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // Unparsable arguments reach the tool as {}: schema validation answers the model with an error.
  }
  return {};
}

const LOOKED_IMAGES_NOTE =
  "The pictures from your mari images look call (or generate, edit or adjust), in the order it listed them.";

function textOf(content: string | readonly { type: string; text?: string }[]): string {
  if (typeof content === "string") return content;
  return content.map((part) => (part.type === "text" ? (part.text ?? "") : "")).join("");
}

export async function runPiLoop(input: PiRunInput & { commands: WorkspaceCommands }): Promise<void> {
  const { signal, state, commands, trace, onEvent } = input;
  const { createAgentSession, createExtensionRuntime, ModelRuntime, SessionManager, SettingsManager } =
    await import("@earendil-works/pi-coding-agent");
  const { InMemoryCredentialStore, createAssistantMessageEventStream, getCurrentSystemPrompt, getCurrentTools } =
    await import("@earendil-works/pi-ai");

  const reviewState = input.reviewState ?? newRoundReviewState();
  // Decided once per connection: only these connections ever parse text as tool calls.
  const textualTools =
    isLocalSidecarConnection(input.connection) || !supportsNativeToolCalls(input.connection.provider);
  // The system messages before the history are pi's system prompt, the same on every turn. The others change every
  // turn (workspace context with the time, continuity, @ links), so they go into the history where the prompt put
  // them, that many conversation messages before the end (the user's context depth): the system prompt and the
  // history before them stay the start of the next request, and its cache holds.
  // Per-turn blocks are injections: at a depth beyond the history they come before the first message, and still stay
  // out of the system prompt.
  const firstTurn = input.messages.findIndex(
    (message) => message.role !== "system" || message.contextKind === "injection",
  );
  const leadingSystem = input.messages
    .slice(0, firstTurn < 0 ? input.messages.length : firstTurn)
    .filter((message) => message.role === "system");
  const turnContext: ChatMessage[] = input.messages
    .slice(leadingSystem.length)
    .filter((message) => message.role === "system")
    .map((message) => ({ role: "system", content: message.content, contextKind: "injection" }));
  const firstTurnContext = input.messages.findIndex(
    (message, index) => index >= leadingSystem.length && message.role === "system",
  );
  const turnContextDepth =
    firstTurnContext < 0
      ? 0
      : input.messages.slice(firstTurnContext).filter((message) => message.role !== "system").length;
  const systemPrompt = leadingSystem.map((message) => message.content).join("\n\n");
  const history = input.messages.filter((message) => message.role !== "system");
  const last = history[history.length - 1];
  const seededMessages = history.length - 1;
  if (!last || last.role !== "user") throw new Error("The pi runtime needs the current user message last.");
  // Images and files ride on the stored chat messages; pi only sees text, so they are re-attached by text.
  const attachmentsByText = new Map<string, Pick<ChatMessage, "images" | "files">>();
  for (const message of history) {
    if (message.role === "user" && (message.images?.length || message.files?.length)) {
      attachmentsByText.set(message.content, { images: message.images, files: message.files });
    }
  }

  let stopRequested = false;
  let providerError: unknown = null;
  let runAskedForApproval = false;
  let armedSpent = false;
  // A model that keeps sending a card it can't get right would otherwise retry up to the round limit.
  let invalidAsks = 0;
  let heldClaimRepaired = false;
  let lookupsRanFirst = false;
  let toolRounds = 0;
  let limitReached = false;
  let lookupRetried = false;
  let emptyRepairs = 0;
  let outputLimitRepairs = 0;
  const maxEmptyRepairs = isLocalSidecarConnection(input.connection)
    ? MAX_PROTOCOL_REPAIR_ROUNDS_LOCAL_SIDECAR
    : MAX_PROTOCOL_REPAIR_ROUNDS;
  let round: Round | null = null;
  let session: AgentSession | null = null;

  /**
   * One provider call whose words stream to the client as a provisional draft (never saved, never the answer;
   * the audited text still lands as tokens). Each event carries the full scrubbed visible text so far.
   */
  const completeWithDraft = async (messages: ChatMessage[], tools: LLMToolDefinition[], draft: boolean) => {
    const stream = createDraftStream((data) => onEvent({ type: "draft", data }));
    try {
      return await input.complete(messages, tools, draft ? stream.push : undefined);
    } finally {
      stream.end();
    }
  };
  const maxToolRounds = input.maxToolRounds ?? MAX_PI_TOOL_ROUNDS;
  // Replay metadata of each tool turn, by its first tool call id (the id is stable across the transcript).
  const metadataByCallId = new Map<string, Record<string, unknown>>();
  // The messages of the run's last agent turn: its thinking goes back only after them (see withoutReplayedThinking).
  let sentMessages: ChatMessage[] | null = null;
  // #9342: `mari images look` pictures by tool call. pi's model is text-only, so they stay out of pi's own messages and
  // are attached here on every request of the run.
  const imagesByCallId = new Map<string, string[]>();

  const addNote = (content: string, kind: "retry" | "info" | "output_limit", level: "info" | "warning") => {
    state.assistantText = appendVisibleText(state.assistantText, content);
    appendTraceStatus(trace, content);
    onEvent({ type: "status", data: { content, kind, level } });
    for (const chunk of chunkText(content)) onEvent({ type: "token", data: chunk });
  };
  /** Ends a run on a truncated turn: a chip to continue when a change was dropped, then the note. */
  const stopTruncated = (current: Round, note: string) => {
    if (current.droppedMutating) {
      onEvent({
        type: "suggestions",
        data: [{ id: "authorization-accept", label: "Accept", prompt: "Continue the task.", tone: "success" }],
      });
    }
    addNote(note, "output_limit", "warning");
    stopRequested = true;
    return "done" as const;
  };

  // The tool block is part of the system prompt, so it stays in the cached start too.
  const withToolFormat = (prompt: string) => (textualTools ? `${prompt}\n\n${textualToolPrompt(tools)}` : prompt);

  const toChatMessages = (context: TranscriptContext, asText = textualTools, withTurnContext = true): ChatMessage[] => {
    const out: ChatMessage[] = [];
    // Pi supplies its own instructions for tool-free compaction. Never append the text tool protocol to those.
    const prompt = getCurrentSystemPrompt(context.messages);
    if (prompt)
      out.push({ role: "system", content: withTurnContext ? withToolFormat(prompt) : prompt, contextKind: "prompt" });
    let lastResult: ChatMessage | null = null;
    // Native tool messages can't carry pictures: they follow the turn's last tool message on a user message.
    let pendingImages: string[] = [];
    const flushImages = () => {
      if (pendingImages.length === 0) return;
      out.push({ role: "user", content: LOOKED_IMAGES_NOTE, contextKind: "history", images: pendingImages });
      pendingImages = [];
    };
    // Seeded history rows carry timestamps 1..n; this run's own message is the first user message after them. The
    // per-turn context sits `turnContextDepth` messages back from it (0: right after it), counting this run's message.
    const runStart = (context.messages as Message[]).findIndex(
      (message) => message.role === "user" && message.timestamp > seededMessages,
    );
    // Only user and assistant turns count toward the depth: pi can keep other entries (its own notes) between them.
    let turnContextAt = runStart < 0 || turnContextDepth <= 0 ? -1 : runStart;
    for (let back = turnContextDepth - 1; back > 0 && turnContextAt > 0;) {
      turnContextAt -= 1;
      const role = (context.messages as Message[])[turnContextAt]!.role;
      if (role === "user" || role === "assistant") back -= 1;
    }
    for (const [index, message] of (context.messages as Message[]).entries()) {
      if (message.role !== "toolResult") {
        lastResult = null;
        flushImages();
      }
      if (index === turnContextAt && withTurnContext) out.push(...turnContext);
      if (message.role === "user") {
        const content = textOf(message.content as never);
        out.push({ role: "user", content, contextKind: "history", ...attachmentsByText.get(content) });
        // Depth 0: right after this run's message.
        if (index === runStart && turnContextAt < 0 && withTurnContext) out.push(...turnContext);
      } else if (message.role === "assistant") {
        const toolCalls = message.content.flatMap((part) =>
          part.type === "toolCall"
            ? [
                {
                  id: part.id,
                  type: "function" as const,
                  function: { name: part.name, arguments: JSON.stringify(part.arguments) },
                },
              ]
            : [],
        );
        if (asText) {
          // No tool_calls field for a provider without native calls: the calls are replayed as text.
          const written = message.content.flatMap((part) =>
            part.type === "toolCall" ? [textCall(part.name, part.arguments)] : [],
          );
          out.push({
            role: "assistant",
            content: [textOf(message.content as never), ...written].filter(Boolean).join("\n"),
            contextKind: "history",
          });
          continue;
        }
        const providerMetadata = toolCalls[0] ? metadataByCallId.get(toolCalls[0].id) : undefined;
        out.push({
          role: "assistant",
          content: textOf(message.content as never),
          contextKind: "history",
          ...(toolCalls.length > 0 ? { tool_calls: toolCalls } : {}),
          ...(providerMetadata ? { providerMetadata } : {}),
        });
      } else if (message.role === "toolResult" && asText) {
        // Results come back as user messages; several results of one turn share one.
        const images = imagesByCallId.get(message.toolCallId) ?? [];
        const previous = out[out.length - 1];
        if (previous && previous === lastResult) {
          previous.content += `\n\n${textOf(message.content)}`;
          if (images.length > 0) previous.images = [...(previous.images ?? []), ...images];
        } else {
          lastResult = { role: "user", content: textOf(message.content), contextKind: "history" };
          if (images.length > 0) lastResult.images = [...images];
          out.push(lastResult);
        }
      } else if (message.role === "toolResult") {
        out.push({
          role: "tool",
          tool_call_id: message.toolCallId,
          content: textOf(message.content),
          contextKind: "history",
        });
        pendingImages.push(...(imagesByCallId.get(message.toolCallId) ?? []));
      }
    }
    flushImages();
    if (runStart < 0 && withTurnContext) out.push(...turnContext);
    return out;
  };

  const streamSimple = (
    model: { api: string; provider: string; id: string },
    context: TranscriptContext,
    _options?: SimpleStreamOptions,
  ): AssistantMessageEventStream => {
    const stream = createAssistantMessageEventStream();
    const message: AssistantMessage = {
      role: "assistant",
      content: [],
      api: model.api,
      provider: model.provider,
      model: model.id,
      usage: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
      },
      stopReason: "stop",
      timestamp: Date.now(),
    };
    void (async () => {
      try {
        stream.push({ type: "start", partial: message });
        const tools = getCurrentTools(context.messages);
        // Summaries from pi's own compaction come through here without tools; only the agent's turns are rounds.
        const isAgentTurn = tools.length > 0;
        if (stopRequested && isAgentTurn) {
          stream.push({ type: "done", reason: "stop", message });
          return;
        }
        signal.throwIfAborted();
        const toolDefs: LLMToolDefinition[] = tools.map((tool) => ({
          type: "function",
          function: {
            name: tool.name,
            description: tool.description,
            parameters: JSON.parse(JSON.stringify(tool.parameters)),
          },
        }));
        // pi's own summary requests (no tools) get no per-turn context.
        let messages = toChatMessages(context, textualTools, isAgentTurn);
        if (isAgentTurn) {
          // pi's compaction rewrites the messages the kept turns' thinking was written after: that thinking stays out.
          if (
            sentMessages &&
            isClaudePreservedThinkingModel(input.connection.model) &&
            !startsWithMessages(messages, sentMessages)
          ) {
            for (const [id, metadata] of metadataByCallId) {
              const kept = withoutReplayedThinkingMetadata(metadata);
              if (kept) metadataByCallId.set(id, kept);
              else metadataByCallId.delete(id);
            }
            messages = toChatMessages(context, textualTools, isAgentTurn);
          }
          sentMessages = messages;
        }
        // A textual connection gets no tools in the request: the calls are in the prompt and in the reply text.
        const result = await completeWithDraft(messages, textualTools ? [] : toolDefs, isAgentTurn);
        // A reply cut short (a stream that failed, or a textual tag left open) may hold half a call: run none.
        // Rounds stream for the live draft, so a failed stream can leave partial words on any connection; an
        // error with no words at all (the Gemini repair) stays an empty answer and gets its retry.
        const truncated =
          isLengthFinishReason(result.finishReason) ||
          (result.finishReason === "error" && (textualTools || Boolean(result.content?.trim()))) ||
          (textualTools &&
            (result.content ?? "").lastIndexOf("<tool_call>") > (result.content ?? "").lastIndexOf("</tool_call>"));
        const reply = textualTools ? textualReply(result.content) : null;
        const parsedCalls = reply?.calls ?? result.toolCalls;
        const words = reply ? reply.text : (result.content ?? "");
        const recovered = !truncated && isAgentTurn ? recoverSuggestionSuffix(words) : null;
        // Recover only an otherwise final answer. Adding a UI call beside todo, for example, would end its work early.
        if (
          recovered &&
          !state.suggestions.length &&
          parsedCalls.length === 0 &&
          tools.some((tool) => tool.name === "suggestions")
        ) {
          parsedCalls.push({
            id: `suggestions_${crypto.randomUUID()}`,
            type: "function",
            function: { name: "suggestions", arguments: JSON.stringify({ chips: recovered.chips }) },
          });
        }
        const shown = scrubInternalNames(recovered?.text ?? words);
        const printedLookup =
          isAgentTurn &&
          !truncated &&
          parsedCalls.length === 0 &&
          result.toolCalls.length === 0 &&
          toolDefs.some((tool) => tool.function.name === "app_data") &&
          printedLorebookLookup(result.content ?? "");
        // Keep a nonempty, argument-free assistant turn in the repair history for strict endpoints.
        const text = printedLookup ? "I printed a lorebook lookup. It did not run." : shown.trim() ? shown : "";
        // A truncated frame never runs: its tool calls may be cut off mid-argument.
        const calls = truncated ? [] : parsedCalls;
        if (result.usage) {
          message.usage = {
            ...message.usage,
            input: result.usage.promptTokens,
            output: result.usage.completionTokens,
            cacheRead: result.usage.cachedPromptTokens ?? 0,
            totalTokens: result.usage.totalTokens,
          };
        }
        if (text) {
          message.content.push({ type: "text", text });
          stream.push({ type: "text_start", contentIndex: 0, partial: message });
          stream.push({ type: "text_delta", contentIndex: 0, delta: text, partial: message });
          stream.push({ type: "text_end", contentIndex: 0, content: text, partial: message });
        }
        const allCalls = calls.map(asCall);
        for (const { id, name, arguments: args } of allCalls) {
          const toolCall = { type: "toolCall" as const, id, name, arguments: args as never };
          const index = message.content.length;
          message.content.push(toolCall);
          stream.push({ type: "toolcall_start", contentIndex: index, partial: message });
          stream.push({ type: "toolcall_end", contentIndex: index, toolCall, partial: message });
        }
        // Like classic, an identical call in one turn runs once; pi still needs a result for each call it was given.
        const workspaceCalls = dedupeWorkspaceCommandCalls(allCalls);
        const duplicates = new Set(allCalls.filter((call) => !workspaceCalls.includes(call)).map((call) => call.id));
        const sentCalls = parsedCalls.map(asCall);
        const droppedMutating = truncated && sentCalls.some(isMutatingWorkspaceCommand);
        // #8711: every change a turn sends counts for the run, whatever comes of it: cut off, held, set aside beside a
        // question, or refused in a chips-only round.
        if (isAgentTurn && sentCalls.some(isChangeAttemptCommand)) reviewState.changeTried = true;
        if (result.providerMetadata && workspaceCalls[0])
          metadataByCallId.set(workspaceCalls[0].id, result.providerMetadata);
        if (isAgentTurn) {
          round = {
            printedLookup,
            text,
            calls: workspaceCalls,
            results: [],
            deferred: null,
            lookupsFirst: false,
            truncated,
            droppedMutating,
            cut: isLengthFinishReason(result.finishReason)
              ? describeCutReply({ content: result.content, toolCalls: parsedCalls }, textualTools)
              : null,
            duplicates,
          };
          if (workspaceCalls.length > 0) toolRounds += 1;
        }
        // A cut reply ends as "stop": the round review above redoes it smaller or ends the run. Told "length", pi takes
        // it for a context overflow and, past its first keepRecentTokens, sends the whole conversation again in an
        // uncached summary request before retrying a run that has already stopped.
        // A summary request (no tools) keeps the provider's length stop, so pi rejects a cut-off summary instead of
        // saving it as the checkpoint. Agent turns report "stop": the round review redoes a cut reply.
        message.stopReason =
          workspaceCalls.length > 0
            ? "toolUse"
            : !isAgentTurn && isLengthFinishReason(result.finishReason)
              ? "length"
              : "stop";
        stream.push({ type: "done", reason: message.stopReason, message });
      } catch (error) {
        const aborted = signal.aborted;
        if (!aborted) providerError = error;
        message.stopReason = aborted ? "aborted" : "error";
        message.errorMessage = error instanceof Error ? error.message : String(error);
        stream.push({ type: "error", reason: aborted ? "aborted" : "error", error: message });
      }
    })();
    return stream;
  };

  const textualReply = (content: string | null) => {
    const defs: LLMToolDefinition[] = tools.map((tool) => ({
      type: "function",
      function: { name: tool.name, description: tool.description, parameters: tool.parameters as never },
    }));
    const calls = parseTextualToolCalls(content, defs);
    // Whatever the parser read as a call leaves the visible text; with no call, only a stray (cut-off) tag does.
    return {
      calls,
      text:
        calls.length > 0
          ? stripTextualToolCalls(content ?? "", defs)
          : (content ?? "").replace(TEXT_CALL_RE, "").trim(),
    };
  };

  /**
   * Review one finished model turn (pi's `turn_end`, so it runs whatever happened to the turn's calls): claim audit,
   * then its words, then the repeated-failure stop and the round cap. A repair is returned for the caller to queue.
   */
  const finishRound = async (current: Round, toolResults: readonly ToolResultMessage[], steerWaiting: boolean) => {
    if (current.printedLookup) {
      if (lookupRetried) {
        addNote("The lorebook lookup did not run. Please try again.", "retry", "warning");
        stopRequested = true;
        return "done" as const;
      }
      lookupRetried = true;
      const format = textualTools ? "the <tool_call> format in your instructions" : "the provided tool interface";
      return {
        kind: "repair" as const,
        prompt: `Your last reply printed a lorebook lookup and nothing ran. Return to the user's original request. If it needs a tool, use ${format}. Otherwise answer directly.`,
      };
    }
    if (current.calls.length === 0 && !current.text.trim() && !current.truncated) {
      // Same as classic: an empty turn is retried within a budget, then ends with a note.
      emptyRepairs += 1;
      if (emptyRepairs <= maxEmptyRepairs) {
        return {
          kind: "repair" as const,
          prompt:
            "Your previous response was empty. Continue the task now. Call tools when work remains, or write a concise answer for the user.",
        };
      }
      addNote(
        "Professor Mari kept returning an empty response. Please try again; the request and any completed workspace steps remain in this chat.",
        "retry",
        "warning",
      );
      stopRequested = true;
      return "done" as const;
    }
    emptyRepairs = 0;
    // A repaired turn's words stay in pi's history, outside the chat answer.
    const withheld = (prompt: string) => withWithheldNotice(prompt, current.text);
    // A turn cut at the output limit ran nothing, so no claim audit spends a repair on its half-written words: it is
    // redone smaller, and its words are not kept. Once that budget is spent the run stops with a note. A failed stream
    // is not a limit cut: it is audited like any turn and stops further down.
    if (current.cut) {
      if (outputLimitRepairs < MAX_OUTPUT_LIMIT_REPAIRS) {
        outputLimitRepairs += 1;
        appendTraceStatus(trace, OUTPUT_LIMIT_RETRY);
        onEvent({ type: "status", data: { content: OUTPUT_LIMIT_RETRY, kind: "output_limit", level: "info" } });
        const repair = outputLimitRepairPrompt(current.cut, outputLimitRepairs, input.maxOutputTokens?.());
        // Words before a cut call (often the plan) are withheld too. A cut answer's repair already says to write it
        // again shorter, and the notice's "write out again everything" would fight that limit.
        return { kind: "repair" as const, prompt: current.cut.kind === "prose" ? repair : withheld(repair) };
      }
      if (current.text.trim()) {
        state.assistantText = current.text.trim();
        // #8711: new words, so an earlier round's notice no longer applies to them.
        state.nothingChanged = false;
        emitRoundText(trace, current.text, onEvent, input.userText?.());
      }
      return stopTruncated(
        current,
        outputLimitStopNote(input.maxOutputTokens?.(), input.outputLimitRaisable?.() ?? true),
      );
    }
    const questions = questionsIn(current);
    const asking = questions.length > 0;
    const askCalled = current.calls.some((call) => (call.name as string) === "ask");
    // Counted here because a call the schema rejects never reaches the tool.
    if (!asking && askCalled && ++invalidAsks >= 3) {
      stopRequested = true;
    }
    // A change beside a question, even an invalid one, never ran, so it is neither a failed attempt nor something the
    // audit may credit. So is a change that gave way to the lookups beside it.
    const workspaceCalls = workspaceCallsForRound(current, askCalled || current.lookupsFirst);
    const hasWorkspaceCalls = workspaceCalls.length > 0;
    // Words plus `todo` alone are not a final answer: she updated her list and carries on to the next round.
    const todoOnly =
      !hasWorkspaceCalls && current.calls.length > 0 && current.calls.every((call) => isTodoTool(call.name));
    const mutating = workspaceCalls.filter(isMutatingWorkspaceCommand);
    // Only calls that reached the executor have a result yet; a rejected call never counts for the record.
    const reached = new Set(mutating.filter((call) => current.results.some((r) => r.id === call.id)).map((c) => c.id));
    if (!current.deferred && reached.size > 0) {
      input.understood?.settle(
        current.results.some(
          (result) => reached.has(result.id) && (!result.success || appliedMutationReadBackMismatched(result)),
        ),
        current.results.some(isStagedSensitiveMutation),
      );
    }
    if (!current.deferred) {
      // pi answers an unknown tool or invalid arguments itself, so the call never reached runTool: count it as the failed
      // attempt it is, with pi's own error text, so the claim audit and the repeated-failure stop see it.
      for (const call of workspaceCalls) {
        if (current.results.some((result) => result.id === call.id)) continue;
        const rejected = toolResults.find((toolResult) => toolResult.toolCallId === call.id);
        const result: WorkspaceCommandResult = {
          id: call.id,
          name: call.name,
          input: call.arguments,
          output: rejected ? textOf(rejected.content) : "The call was rejected before it ran.",
          success: false,
        };
        input.commandResults.push(result);
        current.results.push(result);
      }
    }
    if (current.lookupsFirst) {
      const repeatedFailure = reviewRepeatedFailures(reviewState, current.results);
      if (repeatedFailure !== null) {
        addNote(repeatedFailure, "retry", "warning");
        stopRequested = true;
        return "done" as const;
      }
      appendTraceStatus(trace, CHANGE_AFTER_LOOKUPS_STATUS);
      onEvent({ type: "status", data: { content: CHANGE_AFTER_LOOKUPS_STATUS, kind: "info", level: "info" } });
      return { kind: "repair" as const, prompt: withheld(CHANGE_AFTER_LOOKUPS_PROMPT) };
    }
    const action = {
      visibleText: current.text,
      commands: workspaceCalls,
      stop: asking || (!hasWorkspaceCalls && !todoOnly),
      protocolValid: true,
    };
    if (current.deferred) {
      // Same outcome as classic: the words show, the held changes wait behind Accept, the run ends.
      const content =
        "Deferred hidden mutating workspace commands because the assistant asked the user for approval in the same turn.";
      appendTraceStatus(trace, content);
      onEvent({ type: "status", data: { content, kind: "info", level: "warning" } });
      // A silent hold still needs words on the saved message: they carry the deferral flag and the held changes.
      // Held calls were not applied, so words that say they were are replaced.
      const claimsCompletion = workspaceTextClaimsMutationCompletion(current.text);
      if (claimsCompletion) emitBlockedDraft(trace, current.text, onEvent);
      const words = claimsCompletion ? HELD_WITHOUT_WORDS : current.text.trim() || HELD_WITHOUT_WORDS;
      state.assistantText = words;
      state.nothingChanged = false;
      emitRoundText(trace, words, onEvent, input.userText?.());
      state.suggestions = [
        MARI_AUTHORIZATION_ACCEPT_CHIP,
        ...state.suggestions.filter((chip) => chip.id !== MARI_AUTHORIZATION_ACCEPT_CHIP.id),
      ];
      onEvent({ type: "suggestions", data: state.suggestions });
      stopRequested = true;
      return "done" as const;
    }
    const decision = reviewRoundClaim(reviewState, {
      action,
      commandResultsForContinuity: input.commandResults,
      truncated: current.truncated,
    });
    if (decision.kind === "repair" || decision.kind === "stop") {
      emitBlockedDraft(trace, current.text, onEvent);
    }
    if (decision.kind === "repair") return { ...decision, prompt: withheld(decision.prompt) };
    if (decision.kind === "stop") {
      addNote(decision.content, "retry", "warning");
      stopRequested = true;
      return "done" as const;
    }
    // A final answer that says a change is held, when nothing was held, is false: one repair, then an honest line.
    // Not in a run that tried no change (#8711): there the claim review kept the words with the notice.
    if (
      reviewState.changeTried &&
      !hasWorkspaceCalls &&
      !todoOnly &&
      !state.endedWithDeferral &&
      claimsHeldChangeInVain(current.text, input.commandResults)
    ) {
      emitBlockedDraft(trace, current.text, onEvent);
      if (!heldClaimRepaired) {
        heldClaimRepaired = true;
        return { kind: "repair" as const, prompt: withheld(NOTHING_HELD_PROMPT) };
      }
      state.assistantText = NOTHING_HELD;
      state.nothingChanged = false;
      emitRoundText(trace, NOTHING_HELD, onEvent);
      stopRequested = true;
      return "done" as const;
    }
    if (current.text.trim()) {
      if (decision.kind === "notice") current.text = unverifiedMariClaim(current.text, input.userText?.());
      const previouslyAsked = runAskedForApproval;
      if (visibleTextAsksApplyPermission(current.text)) runAskedForApproval = true;
      if (
        input.finishAnswer &&
        decision.kind === "continue" &&
        action.stop &&
        !askCalled &&
        !current.truncated &&
        !steerWaiting &&
        !previouslyAsked &&
        !state.endedWithDeferral
      ) {
        current.text = input.finishAnswer(current.text);
      }
      state.assistantText = current.text.trim();
      emitRoundText(trace, current.text, onEvent, input.userText?.());
      // #8711: the notice belongs to the reply these words are, never to words no check flagged.
      state.nothingChanged = decision.kind === "notice";
      if (state.nothingChanged) onEvent({ type: "metadata", data: { nothingChanged: true } });
      if (((current.results.length > 0 && hasWorkspaceCalls) || todoOnly) && !asking) {
        onEvent({ type: "metadata", data: { narration: true } });
      }
    }
    if (current.truncated) {
      return stopTruncated(
        current,
        "Professor Mari hit the model output limit. Ask her to continue and she can pick up from here.",
      );
    }
    // Set only here, past every repair: a discarded round's card was never shown. A rejected call beside `ask` carries
    // no terminate, so the stop flag is what ends the run. A wordless card still saves words: the empty fallback would
    // otherwise replace it.
    if (asking) {
      state.questions = questions;
      if (!current.text.trim()) {
        const words = mariQuestionsAsText(questions);
        state.assistantText = words;
        state.nothingChanged = false;
        emitRoundText(trace, words, onEvent, input.userText?.());
      }
      stopRequested = true;
      return "done" as const;
    }
    if (current.calls.length === 0) return "done" as const;
    const repeatedFailure = reviewRepeatedFailures(reviewState, current.results);
    if (repeatedFailure !== null) {
      addNote(repeatedFailure, "retry", "warning");
      stopRequested = true;
    } else if (toolRounds >= maxToolRounds) {
      // The final summary and the note follow once pi's loop has ended.
      limitReached = true;
      stopRequested = true;
    }
    return "done" as const;
  };

  /** Same as classic at its round limit: one last answer with no tools, audited like any completion claim. */
  const summarizeAtLimit = async (finished: AgentSession) => {
    signal.throwIfAborted();
    // No provider has a "no tools" choice, and some reject tool history sent without tools: the history goes as text.
    const messages: ChatMessage[] = [
      { role: "system", content: withToolFormat(systemPrompt), contextKind: "prompt" },
      ...toChatMessages({ messages: finished.messages } as never, true).filter(
        (message) => message.role !== "system" || message.contextKind !== "prompt",
      ),
      {
        role: "user",
        content: formatMariGuardrail(
          "You reached the tool round limit. Do not call more tools. Summarize what you learned or what remains blocked.",
        ),
        contextKind: "history",
      },
    ];
    const result = await completeWithDraft(messages, [], true);
    signal.throwIfAborted();
    // Calls in this turn never run; they only decide which line the user reads.
    const reply = textualTools ? textualReply(result.content) : null;
    let text = scrubInternalNames(reply ? reply.text : (result.content ?? "")).trim();
    const sentCalls = (reply?.calls ?? result.toolCalls).map(asCall);
    const tried = sentCalls.length > 0;
    if (sentCalls.some(isChangeAttemptCommand)) reviewState.changeTried = true;
    const issue = auditWorkspaceCompletionClaim({ visibleText: text, commands: [], stop: true }, input.commandResults, {
      auditFrom: reviewState.claimAuditWatermark,
      hadPassedClaimAudit: reviewState.hadPassedClaimAudit,
      lastPassedClaimText: reviewState.lastPassedClaimText,
    }).issue;
    const nothingChanged = closingAnswerGetsNotice(reviewState, text, issue);
    if (nothingChanged) text = unverifiedMariClaim(text, input.userText?.());
    if (issue && !nothingChanged) {
      emitBlockedDraft(trace, text, onEvent);
      addNote(
        "Professor Mari reached the tool round limit without verification, so I withheld the completion claim from the answer. Ask her to continue from the saved trace.",
        "retry",
        "warning",
      );
    } else if (text) {
      state.assistantText = text;
      emitRoundText(trace, text, onEvent, input.userText?.());
      state.nothingChanged = nothingChanged;
      if (nothingChanged) onEvent({ type: "metadata", data: { nothingChanged: true } });
    } else if (tried) {
      addNote(
        "Professor Mari tried to call more tools after the round limit, so I stopped the loop. Ask her to continue if you want her to keep working from the saved trace.",
        "info",
        "warning",
      );
    }
    addNote(
      "Tool round limit reached for this run. Ask Professor Mari to continue and she can pick up from here.",
      "info",
      "warning",
    );
  };

  const runTool = async (name: string, toolCallId: string, params: Record<string, unknown>) => {
    const current = round;
    if (!current) throw new Error("A tool ran outside a model round.");
    const asking = questionsIn(current).length > 0;
    // Even an invalid `ask` means she wants an answer first, so a change beside it stays back while she fixes the card.
    const askCalled = current.calls.some((entry) => (entry.name as string) === "ask");
    if (current.duplicates.has(toolCallId)) {
      return {
        content: [
          { type: "text" as const, text: "Duplicate call, skipped: an identical call in this turn already ran." },
        ],
        details: {},
        isError: false,
        // Like the call it repeats: a turn that only showed chips next to its words is a final answer.
        ...(asking || (endsWithUiTool(current) && current.text.trim()) ? { terminate: true } : {}),
      };
    }
    const call = current.calls.find((entry) => entry.id === toolCallId) ?? {
      id: toolCallId,
      name: name as never,
      arguments: params,
    };
    // Every call is a UI tool or `todo`, and at least one is a UI tool: words plus `todo` alone carry on.
    const onlyUiTools = endsWithUiTool(current);
    // A question ends the turn, so a change beside it neither runs nor waits behind an Accept card next to the question.
    if (askCalled && !isUiTool(name) && isMutatingWorkspaceCommand(call)) {
      return {
        content: [
          {
            type: "text" as const,
            text: "Not run: you asked the user a question in this turn. Make this change after they answer.",
          },
        ],
        details: {},
        isError: false,
        terminate: true,
      };
    }
    if (current.deferred === null) {
      const mutating = askCalled
        ? []
        : current.calls.filter((entry) => !isUiTool(entry.name) && isMutatingWorkspaceCommand(entry));
      // Manual always holds an un-approved mutation, with or without words: a model that thinks instead of writing
      // would otherwise be refused in a loop. Only the run right after the user's Accept may apply silently.
      // The Accept pass covers only the first round with a mutating call, and never a run that already asked.
      // ponytail: the Accept button applies the stored held calls server-side, so this armed pass only serves an
      // Accept the stored calls can't answer (more calls than the card showed), tied to the turn, not the exact calls.
      const armedManual =
        input.permissionsMode === "manual" && input.manualApprovalArmed && !armedSpent && !runAskedForApproval;
      if (armedManual && mutating.length > 0) armedSpent = true;
      const holdSilentManual =
        input.permissionsMode === "manual" && mutating.length > 0 && !current.text && !armedManual;
      // That round's calls apply, with or without words, unless the words ask a new question.
      current.deferred = armedManual
        ? mutating.length > 0 && visibleTextAsksApplyPermission(current.text)
        : holdSilentManual ||
          shouldDeferRoundMutations({
            permissionsMode: input.permissionsMode,
            parsedAction: { visibleText: current.text, awaitingAuthorization: false, commands: mutating },
            runAskedForApproval,
          });
      // Once in a run, and only with a round left, so a model that always mixes the two ends too.
      if (
        current.deferred &&
        !lookupsRanFirst &&
        toolRounds < maxToolRounds &&
        current.calls.some((entry) => !isUiTool(entry.name) && isLookupCommand(entry))
      ) {
        lookupsRanFirst = true;
        current.deferred = false;
        current.lookupsFirst = true;
        // Outside Manual she asked for approval in the words the user will not see, so a silent change must not follow.
        if (input.permissionsMode !== "manual") runAskedForApproval = true;
      }
      if (mutating.length > 0 && !current.lookupsFirst)
        input.understood?.record(current.text.trim().slice(0, 2000) || null, mutating, current.deferred);
      if (current.deferred) {
        state.endedWithDeferral = true;
        state.heldChanges = describeHeldCommands(mutating);
        state.heldCalls = mutating;
        // The held calls ride in the hidden continuity record, so the Accept run repeats exactly them.
        for (const call of mutating) {
          input.commandResults.push({
            id: call.id,
            name: call.name,
            input: call.arguments,
            output: HELD_RESULT,
            success: false,
          });
        }
      } else {
        const silent = !current.text;
        input.setRoundFlags({
          manualSilentMutationBlocked: input.permissionsMode === "manual" && silent && !armedManual,
          askLatchSilentMutationBlocked:
            runAskedForApproval && silent && input.permissionsMode !== "manual" && input.permissionsMode !== "bypass",
        });
      }
    }
    let text: string;
    let isError = false;
    if (name === "suggestions" && asking) {
      text = "Skipped: the question card is showing.";
    } else if (name === "suggestions" && current.lookupsFirst) {
      text = "Skipped: send the chips with your next answer.";
    } else if (name === "suggestions") {
      const chips = sanitizeSuggestionChips(params.chips).map((chip) => ({
        ...chip,
        label: scrubMariLabel(chip.label),
        ...(chip.detail ? { detail: scrubMariLabel(chip.detail) } : {}),
      }));
      if (chips.length > 0) {
        state.suggestions = chips;
        onEvent({ type: "suggestions", data: chips });
      }
      text = chips.length > 0 ? "Chips shown." : "No valid chips; nothing was shown.";
    } else if (name === "todo") {
      const items = sanitizeMariTodos(params.items).map((item) => ({
        ...item,
        content: scrubMariLabel(item.content),
      }));
      // An explicit [] clears the list; anything else that leaves no item is a mistake she can fix.
      const cleared = Array.isArray(params.items) && params.items.length === 0;
      if (items.length > 0 || cleared) {
        state.todos = items;
        onEvent({ type: "todos", data: items });
        text = "List updated.";
      } else {
        text = "No valid items; the list was not changed.";
        isError = true;
      }
    } else if (name === "ask") {
      text = asking
        ? "Question card shown. Your turn ends here; the user's answer arrives as their next message."
        : "No valid questions; nothing was shown. Each question needs its text and 2-4 options.";
      isError = !asking;
    } else if (current.lookupsFirst && isMutatingWorkspaceCommand(call)) {
      text = "Not held and not applied.";
    } else if (current.deferred && isMutatingWorkspaceCommand(call)) {
      text = "Held: this change waits for the user's Accept and was not applied. Do not repeat it.";
    } else {
      const result = await commands.executeWorkspaceCommand(call, signal, trace, onEvent, input.actionResults);
      if (result.images?.length) {
        imagesByCallId.set(toolCallId, result.images);
        // #9342: the run carries at most MARI_RUN_IMAGE_LIMIT pictures; the oldest looks keep only their text.
        let total = [...imagesByCallId.values()].reduce((sum, list) => sum + list.length, 0);
        for (const [callId, list] of imagesByCallId) {
          if (total <= MARI_RUN_IMAGE_LIMIT) break;
          const drop = Math.min(list.length, total - MARI_RUN_IMAGE_LIMIT);
          if (drop === list.length) imagesByCallId.delete(callId);
          else imagesByCallId.set(callId, list.slice(drop));
          total -= drop;
        }
      }
      input.commandResults.push(result);
      current.results.push(result);
      text = formatCommandResultForPrompt([result], { echoInput: false });
      // The executor's refusals are shared with the JSON runtime and name its `say` field; say it in pi's words.
      if (!result.success) {
        text = text.replace(
          /in say WITH the commands in the same response/gu,
          "as text in the same turn as the tool calls",
        );
      }
      isError = !result.success;
    }
    // A turn with words that only showed chips is a final answer: end it here instead of paying for another model round.
    // A question always ends the turn, and pi only stops when every result in the batch says so. A failed `ask` doesn't,
    // so she can fix it.
    const askFailed = name === "ask" && !asking;
    return {
      content: [{ type: "text" as const, text }],
      details: {},
      isError,
      ...(asking || (onlyUiTools && current.text.trim() && !askFailed) ? { terminate: true } : {}),
    };
  };

  const tools: ToolDefinition[] = [
    ...workspaceToolDefinitions().map((definition) => ({
      name: definition.name as string,
      description: definition.description,
      parameters: definition.parameters,
    })),
    ...UI_TOOLS.map((name) => ({ name: name as string, ...UI_TOOL_SCHEMAS[name] })),
    { name: "todo", ...TODO_TOOL_SCHEMA },
  ].map(
    (tool) =>
      ({
        name: tool.name,
        label: tool.name,
        description: tool.description,
        // Plain JSON Schema, validated by pi before execute.
        parameters: tool.parameters as never,
        // Pure read tools may run together; any other call in the turn makes pi run the whole turn in order.
        executionMode: PARALLEL_TOOLS.has(tool.name) ? "parallel" : "sequential",
        execute: (toolCallId: string, params: unknown) =>
          runTool(tool.name, toolCallId, params as Record<string, unknown>),
      }) satisfies ToolDefinition,
  );

  const modelRuntime = await ModelRuntime.create({
    credentials: new InMemoryCredentialStore(),
    modelsPath: null,
    refreshOnCreate: false,
  });
  const modelId = input.connection.model || "model";
  modelRuntime.registerProvider(PI_PROVIDER, {
    api: PI_API as never,
    baseUrl: "http://marinara.invalid",
    apiKey: "unused",
    streamSimple: streamSimple as never,
    models: [
      {
        id: modelId,
        name: modelId,
        // Thinking stays with the provider layer and the connection's own settings; pi never asks for it.
        reasoning: false,
        input: ["text"],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: input.connection.maxContext || DEFAULT_CONNECTION_MAX_CONTEXT,
        maxTokens: 16_384,
      },
    ],
  });
  const model = modelRuntime.getModel(PI_PROVIDER, modelId);
  if (!model) throw new Error("The pi runtime could not register the Marinara model.");

  // Nothing is discovered or loaded from disk: no extensions, skills, prompt templates, themes or context files.
  const resourceLoader: ResourceLoader = {
    getExtensions: () => ({ extensions: [], errors: [], runtime: createExtensionRuntime() }),
    getSkills: () => ({ skills: [], diagnostics: [] }),
    getPrompts: () => ({ prompts: [], diagnostics: [] }),
    getThemes: () => ({ themes: [], diagnostics: [] }),
    getAgentsFiles: () => ({ agentsFiles: [] }),
    getSystemPrompt: () => systemPrompt,
    getSystemPromptSource: () => undefined,
    getAppendSystemPrompt: () => [],
    getAppendSystemPromptSources: () => [],
    extendResources: () => {},
    reload: async () => {},
  };

  const cwd = commands.workspaceRoot;
  // ponytail: the session starts from the stored chat every turn, so a compaction summary does not persist
  // across turns. Upgrade path: store the summary with the chat and seed it here.
  const sessionManager = SessionManager.inMemory(cwd);
  const zeroUsage = {
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
    totalTokens: 0,
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
  };
  // Timestamps 1..n mark these rows as the stored history, apart from this run's own messages (Date.now()).
  history.slice(0, -1).forEach((message, index) => {
    const timestamp = index + 1;
    if (message.role === "user") sessionManager.appendMessage({ role: "user", content: message.content, timestamp });
    else if (message.role === "assistant") {
      sessionManager.appendMessage({
        role: "assistant",
        content: [{ type: "text", text: message.content }],
        api: PI_API,
        provider: PI_PROVIDER,
        model: modelId,
        usage: zeroUsage,
        stopReason: "stop",
        timestamp,
      } as never);
    }
  });

  ({ session } = await createAgentSession({
    cwd,
    agentDir: cwd,
    model,
    thinkingLevel: "off",
    modelRuntime,
    resourceLoader,
    sessionManager,
    // Marinara's own rate-limit layer retries; pi compacts long runs.
    settingsManager: SettingsManager.inMemory({ compaction: { enabled: true }, retry: { enabled: false } }),
    // Security boundary: no pi built-in tools, only the allowlisted Marinara tools below.
    noTools: "builtin",
    tools: tools.map((tool) => tool.name),
    customTools: tools,
  }));
  const onAbort = () => void session?.abort();
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    assertClosedToolSet(session, tools);
    input.onSession?.(session, tools);
    // Agent listeners are awaited, so the review and a queued repair land before pi's next step.
    const steerSession = (text: string) =>
      session!.agent.steer({ role: "user", content: [{ type: "text", text }], timestamp: Date.now() });
    session.agent.subscribe(async (event) => {
      if (event.type !== "turn_end" || event.message.role !== "assistant") return;
      const finished = round;
      round = null;
      if (!finished || event.message.stopReason === "error" || event.message.stopReason === "aborted") return;
      try {
        // Read first: a chips-only round would answer a question you have already moved past.
        const steerWaiting = finished.calls.length === 0 && (await input.steers?.waiting()) === true;
        const decision = await finishRound(finished, event.toolResults, steerWaiting);
        if (decision !== "done") {
          steerSession(formatMariGuardrail(decision.prompt));
          return;
        }
        // pi reads steering after this listener, and it goes through even on a turn whose tools said terminate. A stop
        // or the round limit leaves it for the queue.
        if (stopRequested || toolRounds >= maxToolRounds) return;
        const steerText = await input.steers?.take();
        if (steerText) {
          // A typed "yes" armed this run for the change she held, not for whatever you send next.
          armedSpent = true;
          steerSession(steerText);
        }
      } catch (error) {
        // A listener's throw would surface as pi's own failure; this keeps the real one for the caller.
        providerError = error;
        stopRequested = true;
      }
    });
    await session.prompt(last.content, { expandPromptTemplates: false });
    if (providerError) throw providerError;
    if (signal.aborted) throw new Error("aborted");
    if (limitReached) await summarizeAtLimit(session);
  } finally {
    signal.removeEventListener("abort", onAbort);
    session.dispose();
  }
}

function isUiTool(name: string): boolean {
  return (UI_TOOLS as readonly string[]).includes(name);
}

function isTodoTool(name: string): boolean {
  return name === "todo";
}

function workspaceCallsForRound(current: Round, askCalled: boolean) {
  return current.calls.filter(
    (call) => !isUiTool(call.name) && !isTodoTool(call.name) && !(askCalled && isMutatingWorkspaceCommand(call)),
  );
}

/** A turn of UI tools and `todo` with at least one UI tool (chips or a question): its words are the final answer. */
function endsWithUiTool(current: Round): boolean {
  return (
    current.calls.every((entry) => isUiTool(entry.name) || isTodoTool(entry.name)) &&
    current.calls.some((entry) => isUiTool(entry.name))
  );
}
