// What each agent thought before its answer, in Agent activity's Injections tab, which only Debug mode shows.
import { useId, useMemo, useState } from "react";
import { Brain, ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AgentConfigRow } from "../../hooks/use-agents";
import { cn } from "../../lib/utils";
import { useAgentStore, type AgentThinkingEntry } from "../../stores/agent.store";
import { agentLabel } from "./ContextInjectionPanel";

/** Calls of one agent (or of one batch of agents) in one run, in the order they answered. */
function groupByRun(entries: AgentThinkingEntry[], chatId: string) {
  const runs = new Map<string, AgentThinkingEntry[]>();
  for (const entry of entries) {
    if (entry.chatId !== chatId) continue;
    const key = [entry.runId, entry.agentId, ...(entry.batchedAgentTypes ?? [])].join(":");
    const calls = runs.get(key);
    if (calls) calls.push(entry);
    else runs.set(key, [entry]);
  }
  return [...runs];
}

export function AgentThinkingPanel({ chatId, agentConfigs }: { chatId: string; agentConfigs?: AgentConfigRow[] }) {
  const { t } = useTranslation();
  const entries = useAgentStore((state) => state.agentThinking);
  const runs = useMemo(() => groupByRun(entries, chatId), [entries, chatId]);
  if (runs.length === 0) return null;

  return (
    <section
      aria-label={t("agents.thoughts.title")}
      data-component="AgentThinkingPanel"
      className="space-y-1.5 border-t border-[var(--border)] p-2 text-[0.625rem]"
    >
      <h3 className="px-1.5 font-semibold text-[var(--popover-foreground)]/75">{t("agents.thoughts.title")}</h3>
      {runs.map(([key, calls]) => {
        const { agentName, batchedAgentTypes } = calls[0]!;
        const name = batchedAgentTypes
          ? batchedAgentTypes
              .map((type) => agentLabel(type, agentConfigs?.find((config) => config.type === type)?.name))
              .join(", ")
          : agentName;
        return calls.some((call) => call.thinking) ? (
          <AgentThinkingFold key={key} name={name} calls={calls} />
        ) : (
          <p key={key} className="break-words px-1.5 leading-relaxed text-[var(--muted-foreground)]">
            {t("agents.thoughts.none", { agent: name })}
          </p>
        );
      })}
    </section>
  );
}

function AgentThinkingFold({ name, calls }: { name: string; calls: AgentThinkingEntry[] }) {
  const { t } = useTranslation();
  const contentId = useId();
  const [expanded, setExpanded] = useState(false);
  const callLabel = (call: AgentThinkingEntry, index: number) =>
    [
      // Beholder's five passes have a name in the catalog; any other shows as the server sent it.
      call.lane &&
        t("agents.thoughts.call.lane", {
          name: t(`agents.thoughts.call.pass.${call.lane}`, { defaultValue: call.lane }),
        }),
      call.round && t("agents.thoughts.call.round", { number: call.round }),
      call.retry && t("agents.thoughts.call.retry"),
    ]
      .filter(Boolean)
      .join(" · ") || t("agents.thoughts.call.number", { number: index + 1 });

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--card)]/55">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={expanded ? contentId : undefined}
        title={t(expanded ? "chat.message.thoughts.collapse" : "chat.message.thoughts.expand")}
        onClick={() => setExpanded((value) => !value)}
        className="flex min-h-7 w-full items-center gap-1.5 px-2 py-1.5 text-left font-semibold text-[var(--popover-foreground)] transition-colors hover:bg-[var(--accent)]/45 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--ring)] max-md:min-h-11"
      >
        <Brain size="0.75rem" aria-hidden="true" className="shrink-0 text-[var(--primary)]" />
        <span className="min-w-0 flex-1 break-words">{name}</span>
        <ChevronDown
          size="0.75rem"
          aria-hidden="true"
          className={cn("shrink-0 text-[var(--muted-foreground)] transition-transform", expanded && "rotate-180")}
        />
      </button>
      {expanded && (
        <div
          id={contentId}
          role="region"
          aria-label={name}
          tabIndex={0}
          className="max-h-64 space-y-2 overflow-y-auto border-t border-[var(--border)] px-2 py-1.5 leading-relaxed text-[var(--muted-foreground)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-[var(--ring)]"
        >
          {calls.map((call, index) => (
            <div key={index}>
              {(calls.length > 1 || call.lane || call.retry) && (
                <p className="font-semibold text-[var(--popover-foreground)]/75">{callLabel(call, index)}</p>
              )}
              {call.thinking ? (
                <pre className="whitespace-pre-wrap break-words font-[inherit]">{call.thinking}</pre>
              ) : (
                <p>{t("agents.thoughts.call.none")}</p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
