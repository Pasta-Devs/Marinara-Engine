import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Code2,
  History,
  Pencil,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { BUILT_IN_AGENTS, publicAgentOutput, type Message, type AdvancedMemoryStatus } from "@marinara-engine/shared";
import { useAdvancedMemoryAction } from "../../hooks/use-advanced-memory";
import { AdvancedMemoryProgress } from "./AdvancedMemoryProgress";
import { toast } from "sonner";
import { useUpdateAgentRunData, type AgentConfigRow, type AgentRunRow } from "../../hooks/use-agents";
import {
  formatAgentFailureDetail,
  formatAgentFailureTitle,
  toAgentFailure,
  type AgentFailure,
} from "../../lib/agent-failures";
import { ContextInjectionPanel } from "../agents/ContextInjectionPanel";
import { AgentThinkingPanel } from "../agents/AgentThinkingPanel";
import { AgentTaskStatus } from "../agents/AgentTaskStatus";
import { AgentOutputSpoiler } from "../agents/AgentOutputSpoiler";
import { selectPackageAlert, selectPackageBusy, useAgentStore } from "../../stores/agent.store";
import { useTrackerBackfillStore } from "../../stores/backfill.store";
import { useUIStore } from "../../stores/ui.store";
import { useInstalledCapabilityPackages } from "../../hooks/use-capability-packages";
import { CapabilityElement } from "../capabilities/CapabilityElement";
import { ContinuityIssueChecklist } from "../agents/ContinuityIssueChecklist";
import { useTranslation as useUiTranslation } from "react-i18next";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { cn } from "../../lib/utils";
import { EmptySection } from "../../features/tracker-panel/components/controls/SectionControls";
import { TRACKER_TEXT_ROW } from "../../features/tracker-panel/lib/tracker-panel.constants";
import { hudActionClass, hudActionsFooterClass } from "./hud-action-style";
import { formatClockTime } from "../../lib/format";
import { translate } from "../../localization/i18n";

const TRACKER_ACTIVITY_OUTPUT_CLASS = cn(
  TRACKER_TEXT_ROW,
  "rounded-sm border-[var(--border)]/28 bg-[var(--tracker-panel-card-background)] p-1",
);

interface ThoughtBubble {
  agentId: string;
  agentName: string;
  content: string;
  timestamp: number;
}

type AgentsMenuTab = "activity" | "injections";

interface RoleplayHUDActionsMenuProps {
  chatId: string;
  advancedMemoryStatus?: AdvancedMemoryStatus;
  injectionSourceMessages?: Message[];
  isAgentProcessing: boolean;
  isGenerationBusy?: boolean;
  thoughtBubbles: ThoughtBubble[];
  clearThoughtBubbles: () => void;
  dismissThoughtBubble: (index: number) => void;
  customAgentRuns: AgentRunRow[];
  customAgentRunsLoading: boolean;
  agentConfigs?: AgentConfigRow[];
  enabledAgentTypes?: Set<string>;
  clearGameState: () => void;
  onRetriggerTrackers?: () => void;
  /** Opens the tracker backfill (#11942), or the one that is running; the button is hidden without it. */
  onBackfillTrackers?: () => void;
  onRetryFailedAgents?: () => void;
  onStopAgents?: () => Promise<void>;
  failedAgentTypes?: string[];
  failedAgentFailures?: AgentFailure[];
  onClose: () => void;
  showInjectionsTab?: boolean;
  trackerPanel?: boolean;
  /** Chat settings: Stop agents, Clear Trackers, Re-run and Retry show as the drawer's standard buttons, not menu rows. */
  actionButtons?: boolean;
}

export function RoleplayHUDActionsMenu({
  chatId,
  advancedMemoryStatus,
  injectionSourceMessages,
  isAgentProcessing,
  isGenerationBusy = isAgentProcessing,
  thoughtBubbles,
  clearThoughtBubbles,
  dismissThoughtBubble,
  customAgentRuns,
  customAgentRunsLoading,
  agentConfigs,
  enabledAgentTypes,
  clearGameState,
  onRetriggerTrackers,
  onBackfillTrackers,
  onRetryFailedAgents,
  onStopAgents,
  failedAgentTypes,
  failedAgentFailures,
  onClose,
  showInjectionsTab,
  trackerPanel = false,
  actionButtons = false,
}: RoleplayHUDActionsMenuProps) {
  const { t: localizeUi } = useUiTranslation();
  const actionLook = { trackerPanel, actionButtons };
  const memoryAction = useAdvancedMemoryAction(chatId);
  const taskProgress = useAgentStore((state) => state.taskProgress);
  const backfillRunning = useTrackerBackfillStore((state) => chatId in state.runs);
  const hasAgentThinking = useAgentStore(
    (state) => showInjectionsTab === true && state.agentThinking.some((entry) => entry.chatId === chatId),
  );
  const reportedAgentTypes = useMemo(
    () =>
      new Set(
        taskProgress
          .filter((entry) => entry.chatId === chatId)
          .flatMap((entry) => entry.agents.map((agent) => agent.type)),
      ),
    [chatId, taskProgress],
  );
  const hasTaskProgress = reportedAgentTypes.size > 0;
  // Finished runs the live progress no longer lists (or never did): the latest per agent (QC panel 6 p11-06).
  const recentRuns = useAgentStore((state) => state.recentRuns);
  const latestRuns = useMemo(() => {
    const byAgent = new Map<string, (typeof recentRuns)[number]>();
    for (const run of recentRuns) {
      if (run.chatId === chatId && !reportedAgentTypes.has(run.agentType)) byAgent.set(run.agentType, run);
    }
    return [...byAgent.values()].sort((left, right) => right.at - left.at);
  }, [chatId, recentRuns, reportedAgentTypes]);
  const [tab, setTab] = useState<AgentsMenuTab>("activity");
  const [stoppingAgents, setStoppingAgents] = useState(false);
  // Every agent that ran for this chat, with or without output, so the count matches the list below (QC7 p11-11).
  const uniqueAgentCount = useMemo(
    () =>
      new Set([
        ...thoughtBubbles.map((bubble) => bubble.agentId),
        ...taskProgress
          .filter((call) => call.chatId === chatId)
          .flatMap((call) => call.agents.map((agent) => agent.type)),
      ]).size,
    [chatId, taskProgress, thoughtBubbles],
  );
  const latestActiveCustomRuns = useMemo(
    () => getLatestActiveCustomRuns(customAgentRuns, agentConfigs ?? [], enabledAgentTypes),
    [customAgentRuns, agentConfigs, enabledAgentTypes],
  );
  const latestHistoricalCustomRuns = useMemo(() => getLatestCustomRuns(customAgentRuns), [customAgentRuns]);
  const showHistoricalCustomRuns =
    latestActiveCustomRuns.length === 0 && thoughtBubbles.length === 0 && !isAgentProcessing;
  const customActivityRuns =
    latestActiveCustomRuns.length > 0
      ? latestActiveCustomRuns
      : showHistoricalCustomRuns
        ? latestHistoricalCustomRuns
        : [];
  const hasCustomRuns = customActivityRuns.length > 0;
  const unreportedCustomRuns = customActivityRuns.filter((run) => !reportedAgentTypes.has(run.agentType));
  const injectableCustomRuns = useMemo(
    () => getLatestInjectableCustomRuns(customAgentRuns, agentConfigs ?? [], enabledAgentTypes),
    [customAgentRuns, agentConfigs, enabledAgentTypes],
  );
  const hasActiveCustomPromptAgent = useMemo(
    () => hasActiveInjectableCustomAgent(agentConfigs ?? [], enabledAgentTypes),
    [agentConfigs, enabledAgentTypes],
  );
  const hasActiveCustomAgent = useMemo(
    () => hasActiveCustomAgentType(agentConfigs ?? [], enabledAgentTypes),
    [agentConfigs, enabledAgentTypes],
  );
  const { data: installedCapabilities = [] } = useInstalledCapabilityPackages();
  // Packages the chat runs that draw a card here; the same filter as the Roleplay HUD's tracker slot.
  const chatActivityPackages = useMemo(
    () =>
      installedCapabilities.filter(
        (item) =>
          item.status === "active" &&
          enabledAgentTypes?.has(item.id) &&
          item.manifest.entrypoints.client &&
          item.manifest.contributions?.slots?.includes("chat-activity"),
      ),
    [installedCapabilities, enabledAgentTypes],
  );
  const packageSignalsActivity = useAgentStore((s) => selectPackageBusy(s, chatId) || selectPackageAlert(s, chatId));
  const hasAnyActivity =
    chatActivityPackages.length > 0 ||
    packageSignalsActivity ||
    advancedMemoryStatus ||
    isAgentProcessing ||
    hasTaskProgress ||
    latestRuns.length > 0 ||
    thoughtBubbles.length > 0 ||
    hasCustomRuns ||
    customAgentRunsLoading;
  const tabs = [
    { id: "activity" as const, label: localizeUi("chatInsights.activity.title") },
    ...(showInjectionsTab
      ? [{ id: "injections" as const, label: localizeUi("ui.chat.roleplayhudactionsmenu.injections") }]
      : []),
  ] as const;
  const currentTabIndex = tabs.findIndex((t) => t.id === tab);
  const safeTabIndex = currentTabIndex >= 0 ? currentTabIndex : 0;
  const currentTab = tabs[safeTabIndex] ?? tabs[0];
  const activeTab = currentTab.id;
  const showTrackerActions = activeTab === "activity";
  const displayedFailures = useMemo(
    () =>
      failedAgentFailures && failedAgentFailures.length > 0
        ? failedAgentFailures
        : (failedAgentTypes ?? []).map((agentType) => toAgentFailure({ agentType })),
    [failedAgentFailures, failedAgentTypes],
  );
  const failureCount = displayedFailures.length;
  const showRetryFailedAction = !!onRetryFailedAgents && failureCount > 0;
  const showStopAgentsAction = isAgentProcessing && !!onStopAgents;
  const showFooterActions = showTrackerActions || showRetryFailedAction || showStopAgentsAction;

  useEffect(() => {
    if (!showInjectionsTab && tab === "injections") {
      setTab("activity");
      return;
    }
  }, [showInjectionsTab, tab]);

  useEffect(() => {
    if (!isAgentProcessing) setStoppingAgents(false);
  }, [isAgentProcessing]);

  const renderThoughtBubble = (bubble: ThoughtBubble, index: number) => (
    <div
      key={`${bubble.agentId}-${bubble.timestamp}`}
      data-agent-output
      className={cn(
        "relative rounded-lg border border-[var(--border)] bg-[var(--secondary)]/35 p-2 text-[0.625rem]",
        trackerPanel && TRACKER_ACTIVITY_OUTPUT_CLASS,
      )}
    >
      <button
        onClick={() => dismissThoughtBubble(index)}
        aria-label={localizeUi("agents.activity.dismissOutput", { agent: bubble.agentName })}
        className="absolute right-1.5 top-1.5 text-[var(--muted-foreground)]/50 transition-colors hover:text-[var(--foreground)]"
      >
        <X size="0.625rem" />
      </button>
      <div className="pr-4">
        <span className="font-semibold text-[var(--foreground)]/75">{bubble.agentName}</span>
        {bubble.agentId === "continuity" ? (
          <ContinuityIssueChecklist content={bubble.content} compact />
        ) : (
          <p className="mt-0.5 whitespace-pre-wrap break-words text-[var(--muted-foreground)] leading-relaxed">
            {bubble.content}
          </p>
        )}
      </div>
    </div>
  );

  return (
    <>
      {tabs.length > 1 && (
        <div className="border-b border-[var(--border)] p-1">
          <div className="flex rounded-lg bg-[var(--secondary)]/40 p-0.5 ring-1 ring-[var(--border)]">
            {tabs.map((item) => {
              const active = currentTab.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  title={undefined}
                  className={
                    active
                      ? "min-h-6 min-w-0 flex-1 rounded-md bg-[var(--card)] px-1.5 py-0.5 text-center text-[0.5625rem] font-semibold text-[var(--foreground)] ring-1 ring-[var(--border)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)] max-md:min-h-7"
                      : "min-h-6 min-w-0 flex-1 rounded-md px-1.5 py-0.5 text-center text-[0.5625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]/45 hover:text-[var(--accent-foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)] max-md:min-h-7"
                  }
                >
                  <span className="block truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "activity" && (
        <>
          {advancedMemoryStatus && (
            <div className="space-y-1 border-b border-[var(--border)] p-2" data-component="AdvancedRecallActivity">
              <h4 className="px-1 text-xs font-semibold">{localizeUi("chat.advancedMemory.activity")}</h4>
              <AdvancedMemoryProgress
                chatId={chatId}
                status={advancedMemoryStatus}
                onResume={() => memoryAction.mutate({ action: "initialize" })}
                pending={memoryAction.isPending}
              />
            </div>
          )}
          {(thoughtBubbles.length > 0 || hasAgentThinking) && (
            <div className="flex items-center justify-between border-b border-[var(--border)] px-3 py-1.5">
              {thoughtBubbles.length > 0 && (
                <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                  {uniqueAgentCount} {localizeUi("ui.agents.agentcatalogview.agent")}
                  {uniqueAgentCount !== 1 ? localizeUi("ui.noodle.stageprofileview.s") : ""}{" "}
                  {localizeUi("ui.chat.roleplayhudactionsmenu.triggered")}
                </span>
              )}
              <button
                onClick={clearThoughtBubbles}
                className="ml-auto text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
              >
                {localizeUi("ui.chat.roleplayhudactionsmenu.clearAll")}
              </button>
            </div>
          )}
          <AgentTaskStatus
            chatId={chatId}
            className={trackerPanel ? cn(TRACKER_TEXT_ROW, "space-y-1 px-1 py-1") : undefined}
            renderOutput={(agentType) => (
              <>
                {thoughtBubbles.map((bubble, index) =>
                  bubble.agentId === agentType ? renderThoughtBubble(bubble, index) : null,
                )}
                {customActivityRuns
                  .filter((run) => run.agentType === agentType)
                  .map((run) => (
                    <div key={run.id} className="space-y-1">
                      <p className="text-[var(--muted-foreground)]">
                        {localizeUi("agents.activity.latestSavedOutput")}
                      </p>
                      <CustomAgentRunItem run={run} trackerPanel={trackerPanel} />
                    </div>
                  ))}
              </>
            )}
          />
          {latestRuns.length > 0 && (
            <section
              aria-label={localizeUi("ui.chat.roleplayhudactionsmenu.latestRuns")}
              className={cn(
                "space-y-1 border-b border-[var(--border)] px-3 py-2 text-[0.625rem]",
                trackerPanel && cn(TRACKER_TEXT_ROW, "px-1 py-1"),
              )}
              data-agent-latest-runs=""
            >
              <h4 className="text-xs font-semibold">{localizeUi("ui.chat.roleplayhudactionsmenu.latestRuns")}</h4>
              {latestRuns.map((run) => (
                <p key={run.agentType} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                  <span className="font-medium text-[var(--foreground)]">{run.agentName}</span>
                  <span className={run.success ? "text-[var(--muted-foreground)]" : "text-[var(--destructive)]"}>
                    {localizeUi(
                      run.success
                        ? "ui.chat.roleplayhudactionsmenu.runDone"
                        : "ui.chat.roleplayhudactionsmenu.runFailed",
                    )}
                  </span>
                  <span className="text-[var(--muted-foreground)]">
                    {[
                      `${(Math.max(0, run.durationMs) / 1000).toFixed(1)}s`,
                      run.tokensUsed > 0
                        ? localizeUi("ui.chat.roleplayhudactionsmenu.runTokens", { count: run.tokensUsed })
                        : null,
                      new Date(run.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  {!run.success && run.error ? (
                    <span className="w-full break-words text-[var(--muted-foreground)]">{run.error}</span>
                  ) : null}
                </p>
              ))}
            </section>
          )}
          {isAgentProcessing && (
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2">
              <Sparkles size="0.75rem" className="animate-pulse text-[var(--muted-foreground)]" />
              <span className="text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.roleplayhudactionsmenu.agentsThinking")}
              </span>
            </div>
          )}
          {!hasAnyActivity &&
            (trackerPanel ? (
              <div className="p-1">
                <EmptySection>{localizeUi("ui.chat.roleplayhudactionsmenu.noAgentActivityYet")}</EmptySection>
              </div>
            ) : (
              <div className="px-3 py-4 text-center text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.roleplayhudactionsmenu.noAgentActivityYet")}
              </div>
            ))}
          {thoughtBubbles.some((bubble) => !reportedAgentTypes.has(bubble.agentId)) && (
            <div className={cn("flex flex-col gap-1 p-2", trackerPanel && "p-1")}>
              {thoughtBubbles.map((bubble, index) =>
                !reportedAgentTypes.has(bubble.agentId) ? renderThoughtBubble(bubble, index) : null,
              )}
            </div>
          )}

          {chatActivityPackages.map((item) => (
            <CapabilityElement
              key={item.id}
              packageId={item.id}
              view="activity"
              capabilityProps={{
                chatId,
                onOpenAgentSettings: () => {
                  useUIStore.getState().openAgentDetail(item.id);
                  onClose();
                },
              }}
              className="contents"
            />
          ))}

          {(unreportedCustomRuns.length > 0 || customAgentRunsLoading) && (
            <CustomAgentRunsSection
              trackerPanel={trackerPanel}
              runs={unreportedCustomRuns}
              loading={customAgentRunsLoading}
              title={localizeUi("ui.chat.roleplayhudactionsmenu.customOutputs")}
              countMode="latest"
              collapsible
              latestNote={
                showHistoricalCustomRuns
                  ? localizeUi("ui.chat.roleplayhudactionsmenu.showingTheLatestSavedCustomAgentOutputUntil")
                  : localizeUi("ui.chat.roleplayhudactionsmenu.showingOnlyTheLatestSavedOutputForEach")
              }
            />
          )}
        </>
      )}

      {activeTab === "injections" && showInjectionsTab && (
        <>
          <ContextInjectionPanel
            chatId={chatId}
            messages={injectionSourceMessages}
            isAgentProcessing={isAgentProcessing}
            isGenerationBusy={isGenerationBusy}
            agentConfigs={agentConfigs}
            enabledAgentTypes={enabledAgentTypes}
          />
          <AgentThinkingPanel chatId={chatId} agentConfigs={agentConfigs} />
          {hasActiveCustomPromptAgent && (
            <CustomAgentRunsSection
              trackerPanel={trackerPanel}
              runs={injectableCustomRuns}
              loading={customAgentRunsLoading}
              title={localizeUi("ui.chat.roleplayhudactionsmenu.customPromptSections")}
              emptyText={localizeUi("ui.chat.roleplayhudactionsmenu.noSavedPromptSectionOutputYet")}
              countMode="latest"
              collapsible
              latestNote={localizeUi("ui.chat.roleplayhudactionsmenu.showingTheLatestSavedOutputPerCustomAgent")}
            />
          )}
        </>
      )}

      {showFooterActions && (
        <div className={hudActionsFooterClass(actionLook)} data-hud-actions={actionButtons ? "buttons" : "rows"}>
          {showStopAgentsAction && (
            <button
              onClick={async () => {
                setStoppingAgents(true);
                try {
                  await onStopAgents();
                } catch {
                  setStoppingAgents(false);
                  toast.error(localizeUi("ui.chat.roleplayhudactionsmenu.couldNotStopAgents"));
                }
              }}
              disabled={stoppingAgents}
              className={hudActionClass(
                "flex w-full items-center gap-2 px-3 py-2 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]/45 hover:text-[var(--foreground)] disabled:opacity-50",
                actionLook,
              )}
            >
              <Square size="0.6875rem" fill="currentColor" />
              {stoppingAgents
                ? localizeUi("ui.chat.roleplayhudactionsmenu.stoppingAgents")
                : localizeUi("ui.chat.roleplayhudactionsmenu.stopAgents")}
            </button>
          )}
          {showRetryFailedAction && displayedFailures.length > 0 && (
            <div className={cn("space-y-1.5", actionButtons ? "basis-full" : "px-3 py-2")}>
              <div className="flex items-center gap-1.5 text-[0.5625rem] font-semibold uppercase tracking-wide text-amber-300/90">
                <AlertTriangle size="0.625rem" />
                {localizeUi("ui.chat.roleplayhudactionsmenu.failedAgents")}
              </div>
              <div className="space-y-1">
                {displayedFailures.map((failure) => (
                  <div
                    key={`${failure.agentType}:${failure.retryTarget ?? "agent"}`}
                    className="rounded-md border border-amber-400/15 bg-amber-500/10 px-2 py-1.5 text-[0.625rem]"
                    title={failure.error ?? undefined}
                  >
                    <div className="font-semibold text-amber-200">{formatAgentFailureTitle(failure)}</div>
                    <div className="mt-0.5 whitespace-pre-wrap break-words text-amber-100/65">
                      {formatAgentFailureDetail(failure)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {showTrackerActions && (
            <button
              onClick={async () => {
                const confirmed = await showConfirmDialog({
                  title: localizeUi("ui.chat.roleplayhudactionsmenu.clearTrackers"),
                  message: localizeUi("chat.trackers.clearConfirmation"),
                  confirmLabel: localizeUi("ui.chat.roleplayhudactionsmenu.clearTrackers"),
                  cancelLabel: localizeUi("chat.delete.dialog.cancel"),
                  tone: "destructive",
                });
                if (!confirmed) return;
                clearGameState();
                onClose();
              }}
              className={hudActionClass(
                "flex w-full items-center gap-2 px-3 py-2 text-[0.625rem] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]/45 hover:text-[var(--foreground)]",
                actionLook,
              )}
            >
              <Trash2 size="0.75rem" className="text-current" />
              <span>{localizeUi("ui.chat.roleplayhudactionsmenu.clearTrackers")}</span>
            </button>
          )}
          {showTrackerActions && onRetriggerTrackers && (
            <button
              onClick={() => {
                onRetriggerTrackers();
                onClose();
              }}
              disabled={isGenerationBusy}
              className={hudActionClass(
                "flex w-full items-center gap-2 px-3 py-2 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]/45 hover:text-[var(--foreground)] disabled:opacity-50",
                actionLook,
              )}
            >
              <RefreshCw size="0.6875rem" className={isGenerationBusy ? "animate-spin" : ""} />
              {isGenerationBusy
                ? localizeUi("ui.chat.roleplayhudactionsmenu.running")
                : hasActiveCustomAgent
                  ? localizeUi("ui.chat.roleplayhudactionsmenu.reRunTrackersCustomAgents")
                  : localizeUi("ui.chat.roleplayhudactionsmenu.reRunTrackers")}
            </button>
          )}
          {showTrackerActions && onBackfillTrackers && (
            <button
              onClick={() => {
                onBackfillTrackers();
                onClose();
              }}
              disabled={isGenerationBusy && !backfillRunning}
              className={hudActionClass(
                "flex w-full items-center gap-2 px-3 py-2 text-[0.625rem] font-medium text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]/45 hover:text-[var(--foreground)] disabled:opacity-50 max-sm:min-h-11",
                actionLook,
              )}
            >
              <History size="0.6875rem" />
              {localizeUi(backfillRunning ? "chat.trackers.backfill.showProgress" : "chat.trackers.backfill.action")}
            </button>
          )}
          {showRetryFailedAction && (
            <button
              onClick={() => {
                onRetryFailedAgents();
                onClose();
              }}
              disabled={isGenerationBusy}
              className={hudActionClass(
                "flex w-full items-center gap-2 px-3 py-2 text-[0.625rem] font-medium text-[var(--marinara-app-accent-static)] transition-colors hover:bg-[var(--marinara-app-accent-static)]/10 disabled:opacity-50",
                actionLook,
              )}
            >
              <AlertTriangle size="0.6875rem" className={isGenerationBusy ? "animate-pulse" : ""} />
              {isGenerationBusy
                ? localizeUi("ui.chat.roleplayhudactionsmenu.busy")
                : localizeUi("ui.chat.roleplayhudactionsmenu.retryFailedAgentsValue1", { value1: failureCount })}
            </button>
          )}
        </div>
      )}
    </>
  );
}

function CustomAgentRunsSection({
  runs,
  loading,
  title,
  emptyText,
  countMode,
  collapsible,
  latestNote,
  trackerPanel = false,
}: {
  runs: AgentRunRow[];
  loading: boolean;
  title: string;
  emptyText?: string;
  countMode: "all" | "latest";
  collapsible?: boolean;
  latestNote?: string;
  trackerPanel?: boolean;
}) {
  const [open, setOpen] = useState(!collapsible);
  const countLabel = loading ? translate("navigation.common.loading") : runs.length > 0 ? String(runs.length) : "";
  const heading = (
    <>
      <span className="flex items-center gap-1 text-[0.625rem] text-[var(--muted-foreground)]">
        <Code2 size="0.6875rem" className="text-[var(--foreground)]/55" />
        {title}
      </span>
      <span className="ml-auto text-[0.5625rem] text-[var(--muted-foreground)]/70">{countLabel}</span>
      {collapsible && (
        <ChevronDown
          size="0.75rem"
          className={
            open
              ? "text-[var(--muted-foreground)] transition-transform rotate-180"
              : "text-[var(--muted-foreground)] transition-transform"
          }
        />
      )}
    </>
  );

  return (
    <div className="border-t border-[var(--border)]">
      {collapsible ? (
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          className={cn(
            "flex min-h-7 w-full items-center gap-1.5 px-3 py-1.5 text-left transition-colors hover:bg-[var(--accent)]/45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]",
            trackerPanel && "px-1 py-1",
          )}
          aria-expanded={open}
        >
          {heading}
        </button>
      ) : (
        <div className={cn("flex items-center gap-1.5 px-3 py-1.5", trackerPanel && "px-1 py-1")}>{heading}</div>
      )}
      {open && (
        <div className={cn("flex flex-col gap-1 p-2 pt-0", trackerPanel && "p-1 pt-0")}>
          {runs.map((run) => (
            <CustomAgentRunItem key={run.id} run={run} trackerPanel={trackerPanel} />
          ))}
          {!loading && runs.length === 0 && emptyText && (
            <div className="px-2 py-2 text-center text-[0.625rem] text-[var(--muted-foreground)]">{emptyText}</div>
          )}
          {!loading && countMode === "latest" && runs.length > 0 && (
            <div className="px-1 text-[0.5625rem] text-[var(--muted-foreground)]/70">
              {latestNote ?? translate("ui.chat.roleplayhudactionsmenu.latestOutputPerAgent")}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function hasActiveInjectableCustomAgent(configs: AgentConfigRow[], enabledAgentTypes?: Set<string>): boolean {
  if (!enabledAgentTypes) return false;
  const builtInTypes = new Set(BUILT_IN_AGENTS.map((agent) => agent.id));
  return configs.some((config) => {
    if (builtInTypes.has(config.type)) return false;
    if (!enabledAgentTypes.has(config.type)) return false;
    const settings = parseAgentSettings(config.settings);
    return settings.injectAsSection === true;
  });
}

function hasActiveCustomAgentType(configs: AgentConfigRow[], enabledAgentTypes?: Set<string>): boolean {
  if (!enabledAgentTypes) return false;
  const builtInTypes = new Set(BUILT_IN_AGENTS.map((agent) => agent.id));
  return configs.some((config) => {
    if (builtInTypes.has(config.type)) return false;
    return enabledAgentTypes.has(config.type);
  });
}

function getLatestActiveCustomRuns(
  runs: AgentRunRow[],
  configs: AgentConfigRow[],
  enabledAgentTypes?: Set<string>,
): AgentRunRow[] {
  if (!enabledAgentTypes) return [];
  const builtInTypes = new Set(BUILT_IN_AGENTS.map((agent) => agent.id));
  const activeCustomTypes = new Set(
    configs
      .filter((config) => !builtInTypes.has(config.type) && enabledAgentTypes.has(config.type))
      .map((config) => config.type),
  );
  return getLatestRunsByType(runs, activeCustomTypes);
}

function getLatestCustomRuns(runs: AgentRunRow[]): AgentRunRow[] {
  return getLatestRunsByType(runs);
}

function getLatestRunsByType(runs: AgentRunRow[], allowedTypes?: Set<string>): AgentRunRow[] {
  const seen = new Set<string>();
  const latest: AgentRunRow[] = [];
  for (const run of runs) {
    if (allowedTypes && !allowedTypes.has(run.agentType)) continue;
    if (seen.has(run.agentType)) continue;
    seen.add(run.agentType);
    latest.push(run);
  }
  return latest;
}

function getLatestInjectableCustomRuns(
  runs: AgentRunRow[],
  configs: AgentConfigRow[],
  enabledAgentTypes?: Set<string>,
): AgentRunRow[] {
  if (!enabledAgentTypes) return [];
  const builtInTypes = new Set(BUILT_IN_AGENTS.map((agent) => agent.id));
  const injectableTypes = new Set(
    configs
      .filter((config) => {
        if (builtInTypes.has(config.type)) return false;
        if (!enabledAgentTypes.has(config.type)) return false;
        const settings = parseAgentSettings(config.settings);
        return settings.injectAsSection === true;
      })
      .map((config) => config.type),
  );
  return getLatestRunsByType(runs, injectableTypes);
}

function parseAgentSettings(value: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function getEditableMode(data: unknown): "text" | "json" {
  if (typeof data === "string") return "text";
  if (data && typeof data === "object" && typeof (data as Record<string, unknown>).text === "string") return "text";
  return "json";
}

function getEditorValue(data: unknown, mode: "text" | "json"): string {
  if (mode === "text") {
    if (typeof data === "string") return data;
    if (data && typeof data === "object") return String((data as Record<string, unknown>).text ?? "");
    return "";
  }
  return JSON.stringify(data ?? {}, null, 2);
}

function parseDraft(
  originalData: unknown,
  mode: "text" | "json",
  draft: string,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (mode === "text") {
    if (typeof originalData === "string") return { ok: true, value: draft };
    if (originalData && typeof originalData === "object") {
      return { ok: true, value: { ...(originalData as Record<string, unknown>), text: draft } };
    }
    return { ok: true, value: draft };
  }

  try {
    return { ok: true, value: JSON.parse(draft) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : translate("ui.stateEditor.sections.invalid") };
  }
}

function getRunPreview(data: unknown): string {
  if (typeof data === "string") return data.trim();
  if (data && typeof data === "object") {
    const text = (data as Record<string, unknown>).text;
    if (typeof text === "string") return text.trim();
    return JSON.stringify(data, null, 2);
  }
  return data == null ? "" : String(data);
}

function CustomAgentRunItem({ run, trackerPanel }: { run: AgentRunRow; trackerPanel?: boolean }) {
  return (
    <AgentOutputSpoiler hidden={run.hideOutput}>
      <CustomAgentRunContent run={run} trackerPanel={trackerPanel} />
    </AgentOutputSpoiler>
  );
}

function CustomAgentRunContent({ run, trackerPanel }: { run: AgentRunRow; trackerPanel?: boolean }) {
  const { t: localizeUi } = useUiTranslation();
  const updateRun = useUpdateAgentRunData();
  const data = run.resultData;
  const record = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  const contextKey = record && Object.hasOwn(record, "agent-context") ? "agent-context" : "agentContext";
  const hasContext = !!record && Object.hasOwn(record, contextKey);
  const timestamp = formatClockTime(run.createdAt);
  const save = async (resultData: unknown) => {
    await updateRun.mutateAsync({ id: run.id, chatId: run.chatId, resultData });
  };
  return (
    <div
      className={cn(
        "space-y-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)]/35 p-2 text-[0.625rem] text-[var(--foreground)]",
        trackerPanel && cn(TRACKER_ACTIVITY_OUTPUT_CLASS, "space-y-1"),
      )}
    >
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        <span className="font-semibold text-[var(--foreground)]/75">{run.agentName}</span>
        <span className="rounded bg-[var(--secondary)]/55 px-1 py-0.5 text-[0.5rem] uppercase tracking-wide text-[var(--muted-foreground)]">
          {run.resultType.replace(/_/g, " ")}
        </span>
        {timestamp && <span className="text-[0.5rem] text-[var(--muted-foreground)]/70">{timestamp}</span>}
      </div>
      <AgentRunField
        data={publicAgentOutput(data)}
        label={localizeUi("agents.output.public")}
        pending={updateRun.isPending}
        onSave={(value) =>
          save(
            hasContext
              ? {
                  ...(value && typeof value === "object" && !Array.isArray(value)
                    ? (publicAgentOutput(value) as Record<string, unknown>)
                    : { text: value }),
                  [contextKey]: record![contextKey],
                }
              : publicAgentOutput(value),
          )
        }
      />
      {hasContext && (
        <AgentRunField
          data={record![contextKey]}
          label={localizeUi("agents.output.privateContext")}
          privateContext
          pending={updateRun.isPending}
          onSave={(value) => save({ ...record, [contextKey]: value })}
        />
      )}
    </div>
  );
}

function AgentRunField({
  data,
  label,
  privateContext = false,
  pending,
  onSave,
}: {
  data: unknown;
  label: string;
  privateContext?: boolean;
  pending: boolean;
  onSave: (value: unknown) => Promise<void>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const mode = privateContext && typeof data !== "string" ? "json" : getEditableMode(data);
  const initialDraft = useMemo(
    () => (privateContext && mode === "json" ? JSON.stringify(data, null, 2) : getEditorValue(data, mode)),
    [data, mode, privateContext],
  );
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(initialDraft);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) setDraft(initialDraft);
  }, [editing, initialDraft]);

  const preview = privateContext && typeof data !== "string" ? JSON.stringify(data, null, 2) : getRunPreview(data);

  const save = async () => {
    const parsed = parseDraft(data, mode, draft);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    try {
      await onSave(parsed.value);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : localizeUi("agents.output.saveFailed"));
    }
  };

  return (
    <div role="group" aria-label={label}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <span className="font-medium text-[var(--muted-foreground)]">{label}</span>
          {!editing && (
            <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap break-words rounded bg-[var(--secondary)]/35 p-1.5 font-sans text-[var(--muted-foreground)] leading-relaxed">
              {preview || localizeUi("agents.output.empty")}
            </pre>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing((value) => !value);
            setError(null);
          }}
          className="rounded p-1 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)]/45 hover:text-[var(--accent-foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)]"
          title={
            editing
              ? localizeUi("ui.chat.customagentrunitem.closeEditor")
              : privateContext
                ? localizeUi("agents.output.editPrivateContext")
                : localizeUi("ui.chat.customagentrunitem.editOutput")
          }
        >
          {editing ? <X size="0.6875rem" /> : <Pencil size="0.6875rem" />}
        </button>
      </div>

      {editing && (
        <div className="mt-2 space-y-1.5">
          <textarea
            aria-label={label}
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setError(null);
            }}
            spellCheck={false}
            className="min-h-24 w-full resize-y rounded-md border border-[var(--input)] bg-[var(--secondary)]/45 px-2 py-1.5 font-mono text-[0.625rem] leading-relaxed text-[var(--foreground)] outline-none transition-colors placeholder:text-[var(--muted-foreground)] focus:border-[var(--ring)] focus:ring-1 focus:ring-[var(--ring)]"
          />
          {error && (
            <div role="alert" className="text-[0.5625rem] text-[var(--destructive)]">
              {error}
            </div>
          )}
          <div className="flex items-center justify-between">
            <span className="text-[0.5625rem] uppercase tracking-wide text-[var(--muted-foreground)]/70">
              {mode === "json"
                ? localizeUi("ui.agents.tooleditor.json")
                : localizeUi("ui.chat.chatbranchselector.text")}
            </span>
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="inline-flex min-h-7 items-center gap-1 rounded-md border border-[var(--foreground)]/15 bg-[var(--foreground)]/10 px-2 py-1 text-[0.5625rem] font-medium text-[var(--foreground)]/70 transition-colors hover:bg-[var(--foreground)]/15 hover:text-[var(--foreground)]/85 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--ring)] disabled:opacity-50"
            >
              <Check size="0.625rem" />
              {pending ? localizeUi("ui.noodle.stageprofileform.saving") : localizeUi("ui.noodle.noodlehome.save")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
