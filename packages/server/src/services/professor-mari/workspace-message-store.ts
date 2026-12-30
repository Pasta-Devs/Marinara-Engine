// How Professor Mari's turns are stored in a chat: the user message's run-start extra and the assistant
// message with its extra (timeline, deferral marker, continuity, usage). Runtime-agnostic, so any
// runtime that drives her stores an identical record.
import type { LLMUsage } from "../llm/base-provider.js";
import type { MariVoiceDecision } from "./mari-work-result.js";
import {
  MARI_AUTHORIZATION_ACCEPT_CHIP,
  verifiedMariDocSources,
  mergeMariActionResults,
  PROFESSOR_MARI_ID,
} from "@marinara-engine/shared";
import type {
  MariComposerReference,
  MariReplyReplacement,
  MariHeldChange,
  MariQuestion,
  MariSuggestionChip,
  MariTodoItem,
  MariWorkspaceActionResult,
  MariWorkspaceTraceItem,
  ProfessorMariAskContext,
} from "@marinara-engine/shared";
import { type createChatsStorage, withMessageExtraPatchQueue } from "../storage/chats.storage.js";
import { handbookTurnFromResults } from "./sticky-handbooks.js";
import {
  buildWorkspaceContinuitySnapshot,
  sanitizeTraceForStorage,
  type WorkspaceCommandCall,
  type WorkspaceCommandResult,
} from "./workspace-agent.service.js";

type ChatStorage = ReturnType<typeof createChatsStorage>;

type RunStart = {
  attachments: unknown[];
  context: ProfessorMariAskContext | undefined;
  references: MariComposerReference[];
  runStartedAt: number;
  mariPresetId?: string;
};

/** New user rows and their swipe get the same metadata before the queue releases ownership. */
export function runStartExtra(run: RunStart) {
  return {
    ...(run.attachments.length > 0 ? { attachments: run.attachments } : {}),
    professorMariContext: run.context ?? null,
    mariPresetId: run.mariPresetId ?? null,
    // A retry reuses this message, and a retry sends no links of its own: keep the ones it was sent with.
    ...(run.references.length > 0 ? { references: run.references } : {}),
    // A retry reuses this message: its earlier failure is answered now.
    mariRunError: null,
    mariFailedReplacement: null,
    // The run's clock, on the server, so a reload mid-run resumes from the true start.
    mariRunStartedAt: run.runStartedAt,
  };
}

/** An existing turn keeps its links and attachments across retries. */
export async function saveRunStart(
  chatStorage: ChatStorage,
  userMessageId: string,
  run: RunStart,
  expectedRevision?: unknown,
  replacement?: MariReplyReplacement,
) {
  if (replacement) {
    // An interrupted run still owns the saved edit. Retire its Retry marker only with the answer.
    return withMessageExtraPatchQueue(userMessageId, async () => {
      const user = await chatStorage.getMessage(userMessageId);
      if (!user || !(await chatStorage.matchesMariTurn(user.chatId, userMessageId, replacement.replyIds))) {
        throw new Error("This Professor Mari turn changed. Reload the latest version before trying again.");
      }
      const saved = await chatStorage.updateMessageExtraForSwipe(
        userMessageId,
        user.activeSwipeIndex,
        (extra) => {
          if ((extra.mariEditRevision ?? null) !== replacement.editRevision)
            throw new Error("This Professor Mari message was edited. Retry the latest version.");
          return {
            ...runStartExtra(run),
            mariRunError: { message: "The previous answer is still here. Its replacement didn't finish." },
            mariFailedReplacement: replacement,
          };
        },
        undefined,
        { messageQueueHeld: true },
      );
      if (!saved) throw new Error("The Professor Mari message no longer exists.");
    });
  }
  // Compare and patch under the same queue as Edit and Resend. This also updates the active swipe.
  const saved = await chatStorage.updateMessageExtra(userMessageId, (existing) => {
    if (existing.mariEditRevision !== expectedRevision) {
      throw new Error("This Professor Mari message was edited. Retry the latest version.");
    }
    return runStartExtra(run);
  });
  if (!saved) throw new Error("The Professor Mari message no longer exists.");
}

export function createAssistantMessage(chatStorage: ChatStorage, chatId: string, content: string, createdAt?: string) {
  return chatStorage.createMessage(
    {
      chatId,
      role: "assistant",
      characterId: PROFESSOR_MARI_ID,
      content,
    },
    createdAt ? { createdAt } : undefined,
  );
}

export type AssistantRunRecord = {
  voiceDecision?: MariVoiceDecision;
  delivery?: {
    runtime: string | null;
    scope?: string;
    workerCalls: number;
    dialogueCalls: number;
    rejectedReplies: number;
    factualRepairs: number;
  };
  context: ProfessorMariAskContext | undefined;
  promptText: string;
  /** The saved (trimmed) visible answer. */
  assistantText: string;
  thinkingText: string;
  trace: MariWorkspaceTraceItem[];
  actionResults: MariWorkspaceActionResult[];
  commandResults: WorkspaceCommandResult[];
  /** Send now split this run into replies: each row's continuity keeps its own results, or a few would fill the window. */
  continuityResultsFrom?: number;
  /** #5725 Manual mode: the run ended by deferring mutating commands behind the Accept action. */
  endedWithDeferral: boolean;
  heldChanges: MariHeldChange[];
  /** The raw held commands the Accept action applies server-side. */
  heldCalls: WorkspaceCommandCall[];
  runError: { message: string } | null;
  failedReplacement?: MariReplyReplacement;
  runStartedAt: number;
  /** Send now reached her before any words. False clears a placeholder after a failed delivery. */
  checkpointFiller?: boolean;
  /** #8711: a claim check flagged a run that tried no change. This is diagnostic metadata. */
  nothingChanged?: boolean;
  suggestions: MariSuggestionChip[];
  /** The question card this run ended on, when it asked one. */
  questions?: MariQuestion[];
  /** Her to-do list, saved only when the run called `todo` (`[]` = cleared). */
  todos?: MariTodoItem[];
  connection: { provider: string; model: string };
  latestUsage: LLMUsage | undefined;
  latestFinishReason: string | null;
  totalUsage: { promptTokens: number; completionTokens: number; totalTokens: number };
  /** Built-in skills the user linked with `@` this turn; they count as handbook reads. */
  linkedHandbookIds?: string[];
};

function describeQuestion(question: MariQuestion) {
  const options = question.options.map((option) => option.label + (option.recommended ? " (recommended)" : ""));
  return `${question.question} Options: ${options.join("; ")}`;
}

export function buildAssistantMessageExtra(run: AssistantRunRecord): Record<string, unknown> {
  const extraUpdate: Record<string, unknown> = {};
  if (run.delivery) extraUpdate.mariDelivery = run.delivery;
  if (run.voiceDecision) extraUpdate.mariVoiceDecision = run.voiceDecision;
  const sources = verifiedMariDocSources(
    run.assistantText,
    run.trace.flatMap((item) => (item.type === "tool" ? [item.tool] : [])),
  );
  if (sources) extraUpdate.mariDocSources = sources;
  if (run.endedWithDeferral) extraUpdate.mariDeferredMutations = true;
  if (run.endedWithDeferral && run.heldChanges.length > 0) extraUpdate.mariHeldChanges = run.heldChanges;
  if (run.endedWithDeferral && run.heldCalls.length > 0) extraUpdate.mariHeldCalls = run.heldCalls;
  const storedTrace = sanitizeTraceForStorage(run.trace);
  if (run.thinkingText.trim()) extraUpdate.thinking = run.thinkingText;
  if (storedTrace.length > 0) extraUpdate.mariWorkspaceTimeline = storedTrace;
  if (run.actionResults.length > 0) {
    extraUpdate.mariWorkspaceActionResults = mergeMariActionResults(run.actionResults);
  }
  if (run.runError) extraUpdate.mariRunError = run.runError;
  if (run.failedReplacement) extraUpdate.mariFailedReplacement = run.failedReplacement;
  if (run.checkpointFiller !== undefined) extraUpdate.mariCheckpointFiller = run.checkpointFiller;
  if (run.nothingChanged) extraUpdate.mariNothingChanged = true;
  extraUpdate.mariRunStartedAt = run.runStartedAt;
  extraUpdate.mariRunFinishedAt = Date.now();
  const questions = run.questions ?? [];
  // The card replaces chips, including ones an earlier round of this run offered.
  const savedChips =
    questions.length > 0 ? [] : run.suggestions.filter((chip) => chip.id !== MARI_AUTHORIZATION_ACCEPT_CHIP.id);
  if (savedChips.length > 0) extraUpdate.mariSuggestions = savedChips;
  if (questions.length > 0) extraUpdate.mariQuestions = questions;
  if (run.todos) extraUpdate.mariTodos = run.todos;
  extraUpdate.professorMariContext = run.context ?? null;
  const continuity = buildWorkspaceContinuitySnapshot({
    userText: run.promptText,
    // History keeps only her words, so the card goes here: she can still read a typed "the second one".
    questionText:
      questions.length > 0
        ? `Asked the user on a question card:\n${questions.map(describeQuestion).join("\n")}`
        : undefined,
    assistantText: run.assistantText,
    commandResults: run.commandResults.slice(run.continuityResultsFrom ?? 0),
  });
  if (continuity) extraUpdate.mariWorkspaceContinuity = continuity;
  // #8391: what this turn did with handbooks, so the next turn knows which ones to keep in context.
  extraUpdate.mariHandbooks = handbookTurnFromResults(
    run.commandResults,
    run.endedWithDeferral ? run.heldCalls : [],
    run.linkedHandbookIds ?? [],
  );
  extraUpdate.generationInfo = {
    provider: run.connection.provider,
    model: run.connection.model,
    temperature: null,
    tokensPrompt: run.latestUsage?.promptTokens ?? null,
    tokensCompletion: run.latestUsage?.completionTokens ?? null,
    durationMs: null,
    finishReason: run.latestFinishReason,
    // A run with no model request (Accept) reports no usage, so the context meter keeps the last real reading.
    ...(run.latestUsage ? { usage: run.totalUsage } : {}),
  };
  return extraUpdate;
}

/** Writes the assistant message's extra and its first swipe's extra. */
export async function saveAssistantMessageExtra(chatStorage: ChatStorage, messageId: string, run: AssistantRunRecord) {
  const extraUpdate = buildAssistantMessageExtra(run);
  await chatStorage.updateMessageExtra(messageId, extraUpdate);
  await chatStorage.updateSwipeExtra(messageId, 0, extraUpdate);
}
