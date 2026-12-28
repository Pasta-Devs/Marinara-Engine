// Backfill Trackers (#11942): picks the trackers and the stretch of the chat they read, then shows the running backfill.
// The run belongs to the chat, not to this dialog: closing it leaves the run going, and opening it again shows it.
import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  BUILT_IN_AGENTS,
  BUILT_IN_TRACKER_AGENT_TYPES,
  estimateAgentLoadCost,
  mergeBuiltInAgentSettings,
} from "@marinara-engine/shared";
import { Modal } from "../ui/Modal";
import { Checkbox } from "../ui/Checkbox";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { SHEET_BUTTON_DESTRUCTIVE, SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";
import { BackfillProgress } from "../chat/BackfillProgress";
import { useAgentConfigs } from "../../hooks/use-agents";
import { useChatAgentRuns } from "../../hooks/use-agent-activity";
import { useChat, useTrackerBackfillMessageCount } from "../../hooks/use-chats";
import { useGenerate } from "../../hooks/use-generate";
import { formatNumber } from "../../lib/format";
import { cn } from "../../lib/utils";
import { useTrackerBackfillStore } from "../../stores/backfill.store";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";

const STEP_MESSAGES = { min: 5, max: 100, default: 20 };
const DEFAULT_LAST_MESSAGES = 100;

const HELP_CLASS = "text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]";
const LABEL_CLASS = "text-xs font-medium text-[var(--foreground)]";
const ROW_CLASS = "flex min-h-8 cursor-pointer items-center gap-2 text-xs text-[var(--foreground)] max-sm:min-h-11";
const NUMBER_CLASS =
  "h-8 w-20 rounded-md bg-[var(--card)] px-2 text-center text-xs tabular-nums text-[var(--foreground)] ring-1 ring-[var(--border)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] disabled:opacity-50 max-sm:h-11 max-sm:text-base";

interface TrackerBackfillModalProps {
  open: boolean;
  onClose: () => void;
  chatId: string;
}

export function TrackerBackfillModal({ open, onClose, chatId }: TrackerBackfillModalProps) {
  const { t } = useTranslation();
  const { enabledAgentTypes, busy } = useChatAgentRuns(chatId);
  const { data: chat } = useChat(chatId);
  const { data: agentConfigs } = useAgentConfigs();
  const { data: messageCount, isError: countFailed, refetch: recount } = useTrackerBackfillMessageCount(chatId);
  const { retryAgents } = useGenerate();
  /** Undefined when no backfill runs, null before its first step. */
  const run = useTrackerBackfillStore((s) => s.runs[chatId]);
  const running = run !== undefined;

  const [skippedTypes, setSkippedTypes] = useState<ReadonlySet<string>>(new Set());
  const [wholeChat, setWholeChat] = useState(true);
  const [lastMessages, setLastMessages] = useState(DEFAULT_LAST_MESSAGES);
  const [stepMessages, setStepMessages] = useState(STEP_MESSAGES.default);
  const [keepFilled, setKeepFilled] = useState(true);
  const rangeName = useId();
  const stepsId = useId();

  const trackers = BUILT_IN_TRACKER_AGENT_TYPES.filter((type) => enabledAgentTypes.has(type)).map((type) => {
    const config = agentConfigs?.find((agent) => agent.type === type);
    const builtIn = BUILT_IN_AGENTS.find((agent) => agent.id === type);
    return { type, config, name: config?.name || builtIn?.name || type, phase: builtIn?.phase ?? "post_processing" };
  });
  const chosen = trackers.filter((tracker) => !skippedTypes.has(tracker.type));
  const readable = messageCount ?? 0;
  const steps = Math.ceil((wholeChat ? readable : Math.min(readable, lastMessages)) / stepMessages);
  const requestsPerStep = estimateAgentLoadCost(
    chosen.map(({ type, phase, config }) => ({
      type,
      phase,
      connectionId: config?.connectionId ?? null,
      promptTemplate: "",
      ownRequest: mergeBuiltInAgentSettings(type, config?.settings).batchWithOtherAgents === false,
    })),
    chat?.connectionId ?? null,
  ).extraCalls;
  const requests = steps * requestsPerStep;
  const estimate =
    messageCount === undefined
      ? t(countFailed ? "chat.trackers.backfill.countFailed" : "chat.trackers.backfill.counting")
      : readable === 0
        ? t("chat.trackers.backfill.empty")
        : t("chat.trackers.backfill.estimate", {
            steps: t("chat.trackers.backfill.steps", { count: steps, value: formatNumber(steps) }),
            requests: t("chat.trackers.backfill.requests", { count: requests, value: formatNumber(requests) }),
          });

  const start = async () => {
    const finished = await retryAgents(
      chatId,
      chosen.map((tracker) => tracker.type),
      { trackerBackfill: { ...(wholeChat ? {} : { lastMessages }), stepMessages, keepFilled } },
    );
    // The dialog on screen may be another one, opened again during the run, or none.
    const { modal, closeModal } = useUIStore.getState();
    if (finished && modal?.type === "tracker-backfill" && modal.props?.chatId === chatId) closeModal();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t("chat.trackers.backfill.action")}
      dataComponent="TrackerBackfillModal"
      width="max-w-md"
      footer={
        running ? (
          <>
            <button
              type="button"
              onClick={() => useChatStore.getState().stopGeneration(chatId)}
              disabled={run?.saving}
              className={SHEET_BUTTON_DESTRUCTIVE}
            >
              {t("ui.chat.summarypopover.stop")}
            </button>
            <button type="button" onClick={onClose} className={SHEET_BUTTON_QUIET}>
              {t("common.close")}
            </button>
          </>
        ) : (
          <>
            {countFailed && messageCount === undefined ? (
              <button type="button" onClick={() => void recount()} className={SHEET_BUTTON_PRIMARY}>
                {t("capabilities.actions.tryAgain")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void start()}
                disabled={busy || chosen.length === 0 || steps === 0}
                className={SHEET_BUTTON_PRIMARY}
              >
                {t("chat.trackers.backfill.start")}
              </button>
            )}
            <button type="button" onClick={onClose} className={SHEET_BUTTON_QUIET}>
              {t("chat.delete.dialog.cancel")}
            </button>
            {/* Beside the buttons, so a phone shows the cost before Start without scrolling. */}
            <p role="status" className="mr-auto text-xs text-[var(--foreground)] max-sm:order-first max-sm:mx-auto">
              {estimate}
            </p>
          </>
        )
      }
    >
      {running ? (
        <div className="space-y-3">
          <BackfillProgress
            completed={run ? (run.saving ? run.steps : run.step - 1) : 0}
            total={run?.steps ?? 1}
            label={
              run?.saving
                ? t("chat.trackers.backfill.saving")
                : run
                  ? t("chat.trackers.backfill.progress", { ...run })
                  : t("chat.trackers.backfill.starting")
            }
          />
          <p className={HELP_CLASS}>{t("chat.trackers.backfill.runningHelp")}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <p className={HELP_CLASS}>{t("chat.trackers.backfill.description")}</p>

          <Group label={t("ui.chat.combinedplayerpanel.trackers")}>
            {trackers.map(({ type, name }) => (
              <label key={type} className={ROW_CLASS}>
                <Checkbox
                  checked={!skippedTypes.has(type)}
                  onChange={(event) => {
                    const next = new Set(skippedTypes);
                    if (event.target.checked) next.delete(type);
                    else next.add(type);
                    setSkippedTypes(next);
                  }}
                />
                <span className="min-w-0 break-words">{name}</span>
              </label>
            ))}
          </Group>

          <Group label={t("ui.chat.summarypopover.messages")}>
            <label className={ROW_CLASS}>
              <input
                type="radio"
                name={rangeName}
                checked={wholeChat}
                onChange={() => setWholeChat(true)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              {t("chat.trackers.backfill.wholeChat", {
                count: readable,
                value: messageCount === undefined ? "…" : formatNumber(readable),
              })}
            </label>
            <div className="flex flex-wrap items-center gap-x-2">
              <label className={ROW_CLASS}>
                <input
                  type="radio"
                  name={rangeName}
                  checked={!wholeChat}
                  onChange={() => setWholeChat(false)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                {t("chat.trackers.backfill.lastMessages")}
              </label>
              <DraftNumberInput
                value={lastMessages}
                onCommit={(value) => {
                  setLastMessages(value);
                  setWholeChat(false);
                }}
                commitOnValidChange
                min={1}
                ariaLabel={t("chat.trackers.backfill.lastMessages")}
                className={NUMBER_CLASS}
              />
            </div>
          </Group>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <label htmlFor={stepsId} className={LABEL_CLASS}>
                {t("chat.trackers.backfill.stepMessages")}
              </label>
              <DraftNumberInput
                id={stepsId}
                value={stepMessages}
                onCommit={setStepMessages}
                min={STEP_MESSAGES.min}
                max={STEP_MESSAGES.max}
                className={NUMBER_CLASS}
              />
            </div>
            <p className={cn(HELP_CLASS, "mt-1")}>{t("chat.trackers.backfill.stepMessagesHelp")}</p>
          </div>

          <div>
            <label className={cn(ROW_CLASS, "font-medium")}>
              <Checkbox checked={keepFilled} onChange={(event) => setKeepFilled(event.target.checked)} />
              {t("chat.trackers.backfill.keepFilled")}
            </label>
            <p className={cn(HELP_CLASS, "mt-1")}>{t("chat.trackers.backfill.keepFilledHelp")}</p>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className={cn(LABEL_CLASS, "mb-1")}>{label}</legend>
      {children}
    </fieldset>
  );
}
