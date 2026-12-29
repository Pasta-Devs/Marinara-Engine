import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useAgentStore } from "../../stores/agent.store";
import { agentTaskBlocks, type AgentTaskAgent } from "../../lib/agent-task-blocks";
import { cn } from "../../lib/utils";
import { formatNumber } from "../../lib/format";

export function AgentTaskStatus({
  chatId,
  renderOutput,
  className,
}: {
  chatId: string;
  renderOutput?: (agentType: string) => ReactNode;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const progress = useAgentStore((state) => state.taskProgress);
  const [now, setNow] = useState(Date.now);
  const { blocks, agentCount, requestCount } = useMemo(() => agentTaskBlocks(progress, chatId), [chatId, progress]);
  const running = blocks.some((block) =>
    block.calls.some((call) => !call.stopped && (call.stage === "waiting" || call.stage === "streaming")),
  );
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running]);
  if (!blocks.length) return null;

  const seconds = (value: number) => `${(Math.max(0, value) / 1000).toFixed(1)}s`;
  const agentNames = (agents: AgentTaskAgent[]) => {
    const names = agents.map((each) => each.name);
    try {
      return new Intl.ListFormat(i18n.resolvedLanguage ?? i18n.language, { type: "conjunction" }).format(names);
    } catch {
      return names.join(", ");
    }
  };
  const shownOutputs = new Set<string>();
  // Blocks of the same agents (or the same shared batch) sit in one container, in order of first appearance.
  const containers: Array<{ typeKey: string; types: string[]; members: typeof blocks }> = [];
  for (const block of blocks) {
    const types = [...new Set(block.agents.map((each) => each.type))];
    const typeKey = types.join(" ");
    const container = containers.find((each) => each.typeKey === typeKey);
    if (container) container.members.push(block);
    else containers.push({ typeKey, types, members: [block] });
  }
  return (
    <section
      aria-label={t("agents.progress.title")}
      className={cn("space-y-2 border-b border-[var(--border)] px-3 py-2 text-[0.625rem]", className)}
    >
      <h3 className="font-semibold">{t("agents.progress.title")}</h3>
      <p className="text-[var(--muted-foreground)]">
        {t("agents.progress.agentCount", { count: agentCount })},{" "}
        {t("agents.progress.requestCount", { count: requestCount })}
      </p>
      {containers.map(({ typeKey, types, members }) => {
        // An agent's outputs follow its container only once, after every block of its requests.
        const outputTypes = types.filter((type) => {
          if (shownOutputs.has(type)) return false;
          shownOutputs.add(type);
          return true;
        });
        return (
          <div key={typeKey} data-agent-activity={typeKey} className="space-y-2">
            {/* Keep concurrent run reports separate, with their agent's outputs shown only once. */}
            {members.map(({ key, agents, calls }) => {
              const agent = agents[0]!;
              const latest = calls[calls.length - 1]!;
              const startedAt = Math.min(...calls.map((call) => call.startedAt));
              const end = Math.max(
                ...calls.map(
                  (call) =>
                    call.startedAt +
                    call.elapsedMs +
                    (!call.stopped && (call.stage === "waiting" || call.stage === "streaming")
                      ? Math.max(0, now - call.receivedAt)
                      : 0),
                ),
              );
              const firstChunks = calls
                .filter((call) => call.ttftMs !== undefined)
                .map((call) => call.startedAt + call.ttftMs!);
              const phase = agent.phase === "pre_generation" ? "pre" : agent.phase === "parallel" ? "parallel" : "post";
              const activeCalls = calls.filter(
                (call) => !call.stopped && (call.stage === "waiting" || call.stage === "streaming"),
              );
              const state = activeCalls.length
                ? activeCalls.some((call) => call.stage === "streaming")
                  ? "streaming"
                  : "waiting"
                : latest.stopped
                  ? "stopped"
                  : latest.stage;
              const tokens = (field: "promptTokens" | "completionTokens") =>
                calls.every((call) => call[field] !== undefined)
                  ? formatNumber(calls.reduce((total, call) => total + call[field]!, 0))
                  : t("agents.progress.unreported");
              return (
                <div key={key} className="space-y-1 border-t border-[var(--border)] pt-2">
                  <div className="flex flex-wrap justify-between gap-x-2 gap-y-1">
                    <span className="font-medium break-words">{agentNames(agents)}</span>
                    <span>{t(`agents.progress.phase.${phase}`)}</span>
                  </div>
                  <p className="text-[var(--muted-foreground)]">{t(`agents.progress.state.${state}`)}</p>
                  <p>
                    {t("agents.progress.receivedChunks", {
                      count: calls.reduce((sum, call) => sum + call.receivedChunks, 0),
                    })}
                    {" · "}
                    {t("agents.progress.receivedCharacters", {
                      count: calls.reduce((sum, call) => sum + call.receivedCharacters, 0),
                    })}
                  </p>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[var(--muted-foreground)]">
                    <div>
                      <dt>{t("agents.progress.input")}</dt>
                      <dd>{tokens("promptTokens")}</dd>
                    </div>
                    <div>
                      <dt>{t("agents.progress.output")}</dt>
                      <dd>{tokens("completionTokens")}</dd>
                    </div>
                    <div title={t("agents.progress.ttftHelp")}>
                      <dt>{t("agents.progress.ttft")}</dt>
                      <dd>
                        {firstChunks.length
                          ? seconds(Math.min(...firstChunks) - startedAt)
                          : t("agents.progress.unreported")}
                      </dd>
                    </div>
                    <div>
                      <dt>{t("agents.progress.elapsed")}</dt>
                      <dd>{seconds(end - startedAt)}</dd>
                    </div>
                  </dl>
                  {agents.length > 1 && (
                    <p className="text-[var(--muted-foreground)]">
                      {t("agents.progress.sharedBatch", { count: agents.length })}
                    </p>
                  )}
                </div>
              );
            })}
            {outputTypes.map((type) => (
              <Fragment key={type}>{renderOutput?.(type)}</Fragment>
            ))}
          </div>
        );
      })}
      <p className="text-[var(--muted-foreground)]">{t("agents.progress.tokenNote")}</p>
    </section>
  );
}
