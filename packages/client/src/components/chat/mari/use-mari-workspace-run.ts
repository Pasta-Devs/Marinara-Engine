import { isMariReviewWaiting } from "../../../lib/professor-mari-presentation";
import { queueAnnouncement, replyAnnouncementText } from "../../../lib/reply-announcer";
import { i18n, translate } from "../../../localization/i18n";
import {
  ProfessorMariAskContext,
  MariWorkspaceActionResult,
  Message,
  MariWorkspaceStatus,
  MariSuggestionChip,
  Chat,
  MariComposerReference,
  MariReplyReplacement,
  sanitizeMariTodos,
} from "@marinara-engine/shared";
import { useQueryClient } from "@tanstack/react-query";
import { RefObject, Dispatch, SetStateAction, useCallback, useRef } from "react";
import { professorMariWorkspaceStatusKeys } from "../../../hooks/use-professor-mari-workspace-status";
import { createMariRefreshScope, invalidateMariRefreshScope, type MariRefreshScopeBuilder } from "./mari-refresh-scope";
import { api, ApiError, isPassiveStreamDisconnect } from "../../../lib/api-client";
import { awaitMariPermissionsModeWrites } from "../../../lib/mari-permissions-write-chain";
import { describeProfessorMariError } from "../../../lib/professor-mari-errors";
import { RafThrottle, rafThrottle } from "../../../lib/raf-throttle";
import { createTextBatch } from "../../../lib/stream-pacing";
import { mariPatchFieldId, reviewRank, mariWorkingFieldFromTool } from "../../../lib/mari-editor-fields";
import { useAgentStore } from "../../../stores/agent.store";
import { useChatStore } from "../../../stores/chat.store";
import { useUIStore } from "../../../stores/ui.store";
import {
  ProfessorMariRecovery,
  isProfessorMariAbortError,
  classifyProfessorMariFailure,
  ProfessorMariAttachment,
  MariWorkspaceRunError,
  waitForWorkspaceRunToSettle,
} from "./mari-chat-helpers";
import {
  WorkspaceTimelineItem,
  appendThinkingTimeline,
  asRecord,
  appendBlockedDraftTimeline,
  appendStatusTimeline,
  WorkspaceToolCall,
  getToolCallId,
  previewValue,
  upsertToolTimeline,
  outputValue,
  markNarrationTimeline,
  isMariWorkspaceActionResult,
  newestReplyTimeline,
} from "./mari-tool-presentation";

/** Her run: send one message to the workspace agent, stream its timeline, and refresh what it changed after. */
type MariWorkspaceRunInput = {
  activeChatIdRef: RefObject<string | null>;
  chatId: string | null;
  effectiveConnectionId: string | null;
  handoffContext: ProfessorMariAskContext | null;
  invalidateActionResult: (result: MariWorkspaceActionResult) => Promise<void>;
  invalidateWorkspaceData: () => Promise<void>;
  loadMessages: (
    id: string,
    options?: { restoreFocus?: boolean | (() => boolean); shouldApply?: () => boolean },
  ) => Promise<Message[] | undefined>;
  pendingWorkspaceTextRef: RefObject<string>;
  refreshWorkspaceStatus: (shouldApply?: () => boolean) => Promise<MariWorkspaceStatus>;
  setCancelledChatId: Dispatch<SetStateAction<string | null>>;
  setMariChips: (chatId: string | null, chips: MariSuggestionChip[]) => void;
  setRecovery: (value: ProfessorMariRecovery | null) => void;
  setWorkspaceActive: Dispatch<SetStateAction<boolean>>;
  setWorkspaceRunClock: Dispatch<SetStateAction<{ startedAt: number; endedAt: number | null } | null>>;
  setWorkspaceTimeline: Dispatch<SetStateAction<WorkspaceTimelineItem[]>>;
  workspaceAbortRef: RefObject<AbortController | null>;
  workspaceRunIdRef: RefObject<number>;
  workspaceTextThrottle: RafThrottle<void>;
};

export function useMariWorkspaceRun({
  activeChatIdRef,
  chatId,
  effectiveConnectionId,
  handoffContext,
  invalidateActionResult,
  invalidateWorkspaceData,
  loadMessages,
  pendingWorkspaceTextRef,
  refreshWorkspaceStatus,
  setCancelledChatId,
  setMariChips,
  setRecovery,
  setWorkspaceActive,
  setWorkspaceRunClock,
  setWorkspaceTimeline,
  workspaceAbortRef,
  workspaceRunIdRef,
  workspaceTextThrottle,
}: MariWorkspaceRunInput) {
  const qc = useQueryClient();
  // What each run may have changed, read by its refresh when it ends (newest few runs only).
  const runRefreshScopesRef = useRef(new Map<number, MariRefreshScopeBuilder>());
  const failRun = useCallback(
    (
      error: unknown,
      retry: Pick<
        ProfessorMariRecovery,
        | "acceptedMessageId"
        | "text"
        | "attachments"
        | "context"
        | "localMessageId"
        | "references"
        | "mariPresetId"
        | "replacement"
        | "pendingMessageId"
        | "savedUserMessageId"
        | "lostRequestId"
      >,
      // The chat this send created or used: the captured `chatId` is still null on a first send.
      runChatId: string | null = chatId,
    ) => {
      if (isProfessorMariAbortError(error)) return;
      console.error("[Professor Mari] Run failed", error);
      void refreshWorkspaceStatus().catch(() => undefined);
      setRecovery({
        ...retry,
        kind: classifyProfessorMariFailure(error),
        detail: describeProfessorMariError(error),
        // When the server itself said so, there is nothing to wait for.
        lostRequestId:
          error instanceof MariWorkspaceRunError || error instanceof ApiError ? undefined : retry.lostRequestId,
      });
      // The server already saved this failure on the message; without a reload the local copy
      // still lacks mariRunError, so an OLDER failure in the same session loses its quiet line until
      // the next full reload.
      // Returns the reload so the caller can tell whether the server saved the message at all.
      return runChatId ? loadMessages(runChatId, { restoreFocus: false }).catch(() => undefined) : undefined;
    },
    [chatId, loadMessages, refreshWorkspaceStatus, setRecovery],
  );

  const sendWorkspaceMessage = useCallback(
    async (
      /** The server says with it whether this request is over, also when its stream broke. */
      requestId: string,
      chat: Pick<Chat, "id">,
      text: string,
      mariPresetId: string,
      attachments: ProfessorMariAttachment[] = [],
      existingUserMessageId?: string,
      context: ProfessorMariAskContext | null = handoffContext,
      references: readonly MariComposerReference[] = [],
      queue?: {
        /** Her connection, when the send found it before her window did. */
        connectionId?: string;
        /** Send on a held message: the server takes it (files included) from the queue. */
        pendingMessageId?: string;
        retrySavedMessage?: boolean;
        /** Her message whose card was accepted. */
        acceptedMessageId?: string;
        replacement?: MariReplyReplacement;
        /** What you queued after pressing Send: the server holds everything else. */
        queuedSinceSendIds?: string[];
        onQueueNext?: (next: { id: string; text: string; userMessageId?: string }) => Promise<void>;
        /** Send now reached her: the saved rows are in the thread and a new reply begins on the same stream. */
        onCheckpoint?: (checkpoint: { ids: string[]; userMessageId: string; text?: string }) => Promise<void>;
      },
    ) => {
      // A mode change immediately before send must not race its PUTs: the run
      // resolves the mode server-side, so the WHOLE shared write chain - the
      // per-chat picker AND Settings' global default - lands first.
      await awaitMariPermissionsModeWrites();
      setCancelledChatId(null);
      const runId = ++workspaceRunIdRef.current;
      const refreshScope = createMariRefreshScope();
      runRefreshScopesRef.current.set(runId, refreshScope);
      for (const id of runRefreshScopesRef.current.keys()) if (id < runId - 4) runRefreshScopesRef.current.delete(id);
      const controller = new AbortController();
      workspaceAbortRef.current = controller;
      workspaceTextThrottle.cancel();
      pendingWorkspaceTextRef.current = "";
      setWorkspaceActive(true);
      // The run's clock starts here, once, so steps, rounds and re-renders never restart it.
      setWorkspaceRunClock({ startedAt: Date.now(), endedAt: null });
      // The shared status query only refreshes on its own poll or on the
      // end-of-run invalidation below - closing the omnibar within that
      // window left the top-bar line with no "active" signal to start from.
      qc.setQueryData(professorMariWorkspaceStatusKeys.all, (data: MariWorkspaceStatus | undefined) =>
        data ? { ...data, active: true } : data,
      );
      setWorkspaceTimeline([]);
      setMariChips(chat.id, []);
      // The last run's live list is done; her saved rows show until this run sends its own.
      useAgentStore.getState().setMariTodos(null, null);
      useChatStore.getState().setAbortController(chat.id, controller);
      useChatStore.getState().clearStreamBuffer(chat.id);
      useChatStore.getState().clearThinkingBuffer(chat.id);
      useChatStore.getState().setMariPhase(chat.id, "thinking");
      let received = false;
      let sawDone = false;
      // The server's first event says that it has the request. Without one, a broken connection is a failure at once.
      let started = false;
      // The message she answers now: yours, then each queued one that follows on the same stream.
      let openRequestId = requestId;
      // The tool call whose field glows; only its own end clears the glow.
      let workingToolId: string | null = null;
      // Her reasoning reaches the page ten times a second, and always before what follows it.
      const thoughts = createTextBatch((text) => {
        setWorkspaceTimeline((current) => appendThinkingTimeline(current, text));
        useChatStore.getState().appendThinkingBuffer(text, chat.id);
      });
      // Her provisional words for the round she is writing reach the store at most once a frame.
      let draft = "";
      // The round's draft has ended: it stays up until her real words (or other work) take its place.
      let draftEnded = false;
      const draftThrottle = rafThrottle<string>((value) => useChatStore.getState().setMariDraft(chat.id, value));
      // Her real words land on the next frame; the draft goes in that same frame, so the reply never blinks
      // out between the two (the text throttle was scheduled first, so it runs first).
      const draftHandoff = rafThrottle<void>(() => useChatStore.getState().setMariDraft(chat.id, null));
      const clearDraft = () => {
        draft = "";
        draftEnded = false;
        draftThrottle.cancel();
        draftHandoff.cancel();
        useChatStore.getState().setMariDraft(chat.id, null);
      };
      const handOffDraft = () => {
        draft = "";
        draftEnded = false;
        draftThrottle.cancel();
        draftHandoff.call(undefined);
      };
      // Her text for character fields while she writes them, also once a frame. Kept for every
      // character, so an editor opened mid-stream shows the whole text so far.
      let fieldStream: Record<string, Record<string, string>> = {};
      const fieldStreamThrottle = rafThrottle<Record<string, Record<string, string>>>((value) =>
        useUIStore.getState().setMariFieldStream(value),
      );
      const clearFieldStream = () => {
        fieldStream = {};
        fieldStreamThrottle.cancel();
        if (useUIStore.getState().mariFieldStream) useUIStore.getState().setMariFieldStream(null);
      };
      // Mirror use-generate's backgrounding bookkeeping: Android browsers tear
      // down a hidden tab's connection with a plain TypeError, and the shared
      // classifier needs to know the page was hidden to call that passive.
      let pageWasHiddenDuringStream = typeof document !== "undefined" && document.visibilityState !== "visible";
      const markPageHidden = () => {
        pageWasHiddenDuringStream = true;
      };
      const recordBackgroundedStream = () => {
        if (document.visibilityState !== "visible") markPageHidden();
      };
      const canTrackVisibility = typeof document !== "undefined" && typeof window !== "undefined";
      if (canTrackVisibility) {
        document.addEventListener("visibilitychange", recordBackgroundedStream);
        window.addEventListener("pagehide", markPageHidden);
      }
      try {
        for await (const event of api.streamEvents(
          "/professor-mari/workspace/prompt",
          {
            requestId,
            chatId: chat.id,
            message: text,
            connectionId: queue?.connectionId ?? effectiveConnectionId,
            debugMode: useUIStore.getState().debugMode,
            attachments,
            context: context ?? undefined,
            references: references.length > 0 ? references : undefined,
            existingUserMessageId,
            replacement: queue?.replacement,
            retrySavedMessage: existingUserMessageId ? queue?.retrySavedMessage : undefined,
            acceptedMessageId: queue?.acceptedMessageId,
            pendingMessageId: queue?.pendingMessageId,
            queuedSinceSendIds: queue?.queuedSinceSendIds,
            mariPresetId,
          },
          controller.signal,
          // Backgrounding leaves the socket half-open; detach on resume. The
          // server keeps the run going and persists it, so we reload the result
          // (and pending approvals) on return instead of hanging.
          { disconnectOnResume: true },
        )) {
          started = true;
          if (event.type !== "thinking") thoughts.flush();
          if (event.type === "draft") {
            if (typeof event.data === "string") {
              // A handoff still waiting for its frame belongs to the earlier round; it must not clear this one.
              draftHandoff.cancel();
              draftEnded = false;
              draftThrottle.call((draft = event.data));
            } else if (draft) {
              // Keep her last words showing until the audited text replaces them (clearing here would
              // leave a blank gap and then pop the whole reply in at once).
              draftThrottle.flush();
              draftEnded = true;
            }
            continue;
          }
          if (event.type === "edit_delta") {
            const delta = asRecord(event.data);
            const characterId = typeof delta?.characterId === "string" ? delta.characterId : "";
            const fieldId =
              characterId && typeof delta?.field === "string" && typeof delta.text === "string"
                ? mariPatchFieldId("character", delta.field)
                : null;
            if (!delta) clearFieldStream();
            else if (fieldId && reviewRank("character", fieldId) >= 0) {
              const fields = fieldStream[characterId] ?? {};
              const before = delta.restart ? "" : (fields[fieldId] ?? "");
              fieldStream = { ...fieldStream, [characterId]: { ...fields, [fieldId]: before + String(delta.text) } };
              fieldStreamThrottle.call(fieldStream);
            }
            continue;
          }
          // Her real words or a step replace the draft; once the draft has ended, so does her next thought or note.
          if (event.type === "token" && typeof event.data === "string") {
            received = true;
            pendingWorkspaceTextRef.current += event.data;
            workspaceTextThrottle.call(undefined);
            if (draft) handOffDraft();
            useChatStore.getState().appendStreamBuffer(event.data, chat.id);
            continue;
          }
          if (
            draft &&
            (event.type === "tool_start" || (draftEnded && (event.type === "thinking" || event.type === "status")))
          )
            clearDraft();
          workspaceTextThrottle.flush();
          if (event.type === "thinking" && typeof event.data === "string") {
            thoughts.push(event.data);
          } else if (event.type === "blocked_draft" && typeof event.data === "string") {
            clearDraft();
            const content = event.data;
            setWorkspaceTimeline((current) => appendBlockedDraftTimeline(current, content));
          } else if (event.type === "status") {
            const data = asRecord(event.data);
            const content =
              typeof event.data === "string"
                ? event.data
                : typeof data?.content === "string"
                  ? data.content
                  : translate("ui.chat.mari.usemariworkspacerun.working");
            setWorkspaceTimeline((current) => appendStatusTimeline(current, content));
          } else if (event.type === "tool_start") {
            const data = asRecord(event.data);
            const name = typeof data?.name === "string" ? data.name : "tool";
            refreshScope.noteTool(name, data?.input);
            const toolCall: WorkspaceToolCall = {
              id: getToolCallId(data, name),
              name,
              status: "running",
              input: data?.input,
              detail: previewValue(data?.input),
              output: null,
              startedAt: Date.now(),
              updatedAt: Date.now(),
            };
            setWorkspaceTimeline((current) => upsertToolTimeline(current, toolCall));
            useChatStore.getState().setMariPhase(chat.id, "updating");
            const workingField = mariWorkingFieldFromTool(name, data?.input);
            if (workingField) {
              workingToolId = toolCall.id;
              useUIStore.getState().setMariWorkingField(workingField);
            }
          } else if (event.type === "tool_update") {
            const data = asRecord(event.data);
            const name = typeof data?.name === "string" ? data.name : "tool";
            const toolCall: WorkspaceToolCall = {
              id: getToolCallId(data, name),
              name,
              status: "running",
              detail: null,
              output: outputValue(data?.output),
              startedAt: Date.now(),
              updatedAt: Date.now(),
            };
            setWorkspaceTimeline((current) => upsertToolTimeline(current, toolCall));
          } else if (event.type === "tool_end") {
            const data = asRecord(event.data);
            const name = typeof data?.name === "string" ? data.name : "tool";
            const isError = data?.isError === true;
            const toolCall: WorkspaceToolCall = {
              id: getToolCallId(data, name),
              name,
              status: isError ? "error" : "done",
              detail: null,
              output: outputValue(data?.output),
              notOnDevice: data?.notOnDevice === true,
              startedAt: Date.now(),
              durationMs: typeof data?.durationMs === "number" ? data.durationMs : undefined,
              updatedAt: Date.now(),
            };
            setWorkspaceTimeline((current) => upsertToolTimeline(current, toolCall));
            if (toolCall.id === workingToolId) {
              workingToolId = null;
              useUIStore.getState().setMariWorkingField(null);
            }
          } else if (event.type === "suggestions") {
            const chips = Array.isArray(event.data) ? (event.data as MariSuggestionChip[]) : [];
            if (
              useUIStore.getState().professorMariSuggestionsEnabled ||
              chips.some((chip) => chip.id === "authorization-accept")
            ) {
              setMariChips(chat.id, chips);
            }
          } else if (event.type === "todos") {
            // The whole list every time; [] means she cleared it. A Send now checkpoint leaves it be.
            useAgentStore.getState().setMariTodos(chat.id, sanitizeMariTodos(event.data));
          } else if (event.type === "metadata") {
            const data = asRecord(event.data);
            if (data?.narration === true) setWorkspaceTimeline(markNarrationTimeline);
            if (isMariWorkspaceActionResult(data?.actionResult)) {
              void invalidateActionResult(data.actionResult).catch((error) => {
                console.error("[Professor Mari] Failed to refresh action result", error);
              });
            }
          } else if (event.type === "queue_next" || event.type === "checkpoint") {
            const data = asRecord(event.data);
            if (event.type === "checkpoint") {
              if (Array.isArray(data?.ids) && typeof data.userMessageId === "string") {
                await queue?.onCheckpoint?.({
                  ids: data.ids.filter((id): id is string => typeof id === "string"),
                  userMessageId: data.userMessageId,
                  text: typeof data.text === "string" ? data.text : undefined,
                });
              }
            } else if (typeof data?.id === "string" && typeof data.text === "string") {
              openRequestId = data.id;
              await queue?.onQueueNext?.({
                id: data.id,
                text: data.text,
                userMessageId: typeof data.userMessageId === "string" ? data.userMessageId : undefined,
              });
            }
            // A new turn on the same stream: everything the last one drew starts over, its clock too.
            workspaceTextThrottle.cancel();
            pendingWorkspaceTextRef.current = "";
            clearDraft();
            workingToolId = null;
            useUIStore.getState().setMariWorkingField(null);
            setWorkspaceRunClock({ startedAt: Date.now(), endedAt: null });
            setWorkspaceTimeline([]);
            setMariChips(chat.id, []);
            useChatStore.getState().clearStreamBuffer(chat.id);
            useChatStore.getState().clearThinkingBuffer(chat.id);
            useChatStore.getState().setMariPhase(chat.id, "thinking");
          } else if (event.type === "done") {
            received = true;
            sawDone = true;
          } else if (event.type === "error") {
            // The SERVER reported this over a live stream — the run itself
            // failed. It must never be mistaken for a transport death below.
            throw new MariWorkspaceRunError(
              typeof event.data === "string"
                ? event.data
                : translate("ui.chat.mari.usemariworkspacerun.workspaceGenerationFailed"),
            );
          }
        }
        if (!sawDone && !controller.signal.aborted) {
          // The rest of the run happened out of sight: its tools are unknown.
          refreshScope.markAll();
          // The stream closed CLEANLY without her "done" — mobile browsers and
          // proxies can shut a socket down without an error while the server
          // keeps running (#5719), also after her first round already spoke.
          // If the status endpoint knows the request, this was a passive
          // disconnect: wait it out and let the caller reload what the server
          // saved (her reply, or the failure it recorded) instead of
          // ending the turn as if she had simply stopped.
          received =
            (await waitForWorkspaceRunToSettle(
              effectiveConnectionId,
              controller.signal,
              openRequestId,
              pageWasHiddenDuringStream,
            )) || received;
        }
      } catch (error) {
        if (error instanceof MariWorkspaceRunError) throw error;
        const passive = isPassiveStreamDisconnect(error, pageWasHiddenDuringStream, controller.signal);
        // The connection can also break while you look at the page. She goes on all the same, so that is a
        // failure only when the server is gone or does not know the request.
        if (!passive && !(started && isPassiveStreamDisconnect(error, true, controller.signal))) throw error;
        refreshScope.markAll();
        // Detached by backgrounding (the resume watchdog, or the browser
        // killing the hidden tab's socket outright), not a failure — the run
        // continues and persists server-side. Wait for it to actually settle
        // before reporting success, so handleSubmit reloads the finished
        // reply and approvals rather than a half-written state.
        const settled = await waitForWorkspaceRunToSettle(
          effectiveConnectionId,
          controller.signal,
          openRequestId,
          passive,
        );
        if (!passive) controller.signal.throwIfAborted();
        if (!passive && !settled) throw error;
        received = true;
      } finally {
        if (canTrackVisibility) {
          document.removeEventListener("visibilitychange", recordBackgroundedStream);
          window.removeEventListener("pagehide", markPageHidden);
        }
        workspaceTextThrottle.flush();
        thoughts.flush();
        clearDraft();
        clearFieldStream();
        workspaceAbortRef.current = null;
        setWorkspaceActive(false);
        if (useUIStore.getState().mariWorkingField) useUIStore.getState().setMariWorkingField(null);
        setWorkspaceRunClock((clock) => clock && { ...clock, endedAt: Date.now() });
        useChatStore.getState().setAbortController(chat.id, null);
        useChatStore.getState().setMariPhase(chat.id, "idle");
        // The omnibar's working rings read the status poll; refresh it now so they stop with her.
        void qc.invalidateQueries({ queryKey: professorMariWorkspaceStatusKeys.all });
      }
      // hiddenDuringStream lets callers suppress the "no reply" toast when the
      // page's visibility history makes a false negative likely (the run may
      // have finished before the settle poll could observe it active) — the
      // authoritative reload either shows the persisted reply or the user
      // retries; a red toast beside a visible reply is worse than silence.
      return { received, runId, hiddenDuringStream: pageWasHiddenDuringStream };
    },
    [
      effectiveConnectionId,
      handoffContext,
      invalidateActionResult,
      pendingWorkspaceTextRef,
      qc,
      setCancelledChatId,
      setMariChips,
      setWorkspaceActive,
      setWorkspaceRunClock,
      setWorkspaceTimeline,
      workspaceAbortRef,
      workspaceRunIdRef,
      workspaceTextThrottle,
    ],
  );

  const refreshAfterWorkspaceRun = useCallback(
    async (completedChatId: string, runId: number) => {
      if (workspaceRunIdRef.current !== runId || activeChatIdRef.current !== completedChatId) return;
      let savedMessages: Message[] | undefined;
      try {
        savedMessages = await loadMessages(completedChatId, {
          shouldApply: () => workspaceRunIdRef.current === runId && activeChatIdRef.current === completedChatId,
        });
      } catch (error) {
        console.error("[Professor Mari] Failed to reload messages after completed workspace run", error);
      }
      if (workspaceRunIdRef.current !== runId || activeChatIdRef.current !== completedChatId) return;
      if (savedMessages) {
        // The mounted timeline renders the reply, so it needs the saved text even if the stream missed it.
        setWorkspaceTimeline(newestReplyTimeline(savedMessages));
        useChatStore.getState().clearStreamBuffer(completedChatId);
        useChatStore.getState().clearThinkingBuffer(completedChatId);
        // The saved row carries her list now; dropping the live one in the same tick leaves no flicker.
        useAgentStore.getState().setMariTodos(null, null);
      }
      const [statusResult] = await Promise.allSettled([
        refreshWorkspaceStatus(
          () => workspaceRunIdRef.current === runId && activeChatIdRef.current === completedChatId,
        ),
        // Only what her tools could have changed: an answer that just read things refetches nothing.
        invalidateMariRefreshScope(
          qc,
          runRefreshScopesRef.current.get(runId)?.result() ?? { all: true },
          invalidateWorkspaceData,
        ),
      ]);
      runRefreshScopesRef.current.delete(runId);
      // QC Nov 22 AX1: a screen reader hears that she answered (never the answer), and whether she is waiting on you.
      if (savedMessages && workspaceRunIdRef.current === runId && activeChatIdRef.current === completedChatId) {
        const needsAnswer =
          statusResult.status === "fulfilled" &&
          (statusResult.value?.pendingApprovals ?? []).some((approval) => isMariReviewWaiting(approval));
        queueAnnouncement(replyAnnouncementText({ kind: "mari", needsAnswer }, i18n.language || "en", translate));
      }
    },
    [
      activeChatIdRef,
      invalidateWorkspaceData,
      loadMessages,
      qc,
      refreshWorkspaceStatus,
      setWorkspaceTimeline,
      workspaceRunIdRef,
    ],
  );

  return { failRun, sendWorkspaceMessage, refreshAfterWorkspaceRun };
}
