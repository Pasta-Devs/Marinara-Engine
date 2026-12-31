import { ChartColumn } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useClearCustomToolStats, useCustomToolStats } from "../../hooks/use-custom-tools";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { toastError } from "../../lib/error-text";
import { formatNumber, formatShortDateTime } from "../../lib/format";
import { Button } from "../ui/Button";
import { FieldGroup } from "../ui/FieldGroup";

/** How a saved tool does in chats: its calls, failures and newest errors. Shows nothing while its switch is off. */
export function ToolUsageSection({ toolId }: { toolId: string }) {
  const { t } = useTranslation();
  const allStats = useCustomToolStats();
  const clearStats = useClearCustomToolStats();
  if (!allStats) return null;
  const stats = allStats.find((entry) => entry.toolId === toolId);

  const clear = async () => {
    const confirmed = await showConfirmDialog({
      title: t("ui.agents.toolUsage.clear"),
      message: t("ui.agents.toolUsage.clearConfirm"),
      confirmLabel: t("ui.agents.toolUsage.clear"),
      tone: "destructive",
    });
    if (confirmed) {
      clearStats.mutate(toolId, { onError: (error) => toastError(error, t("ui.agents.toolUsage.clearFailed")) });
    }
  };

  return (
    <FieldGroup
      label={t("ui.agents.toolUsage.title")}
      icon={<ChartColumn size="0.875rem" className="text-[var(--primary)]" />}
      help={t("ui.agents.toolUsage.help")}
    >
      {!stats ? (
        <p className="text-xs text-[var(--muted-foreground)]">{t("ui.agents.toolUsage.noCalls")}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <dl className="flex flex-wrap gap-x-6 gap-y-2">
              {[
                [t("ui.agents.toolUsage.calls"), formatNumber(stats.calls)],
                [t("ui.agents.toolUsage.failures"), formatNumber(stats.failures)],
                [t("ui.agents.toolUsage.lastCall"), formatShortDateTime(stats.lastCalledAt ?? "")],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-[0.625rem] text-[var(--muted-foreground)]">{label}</dt>
                  <dd className="text-sm tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <Button size="small" className="text-xs" disabled={clearStats.isPending} onClick={() => void clear()}>
              {t("ui.agents.toolUsage.clear")}
            </Button>
          </div>
          {stats.recentFailures.length > 0 && (
            <div className="space-y-2 pt-1">
              <h4 className="text-[0.625rem] text-[var(--muted-foreground)]">
                {t("ui.agents.toolUsage.recentFailures")}
              </h4>
              <ul className="space-y-2">
                {stats.recentFailures.map((failure, index) => (
                  <li
                    key={index}
                    className="space-y-1.5 rounded-xl bg-[var(--card)] p-3 text-xs ring-1 ring-[var(--border)]"
                  >
                    <time dateTime={failure.at} className="block text-[0.625rem] text-[var(--muted-foreground)]">
                      {formatShortDateTime(failure.at)}
                    </time>
                    <p className="[overflow-wrap:anywhere]">{failure.error}</p>
                    <p className="font-mono text-[0.6875rem] whitespace-pre-wrap text-[var(--muted-foreground)] [overflow-wrap:anywhere]">
                      {t("ui.agents.toolUsage.arguments", { arguments: failure.arguments })}
                    </p>
                    {failure.console && (
                      <details className="text-[var(--muted-foreground)]">
                        <summary className="w-fit cursor-pointer py-1 max-md:py-3">
                          {t("ui.agents.toolUsage.console")}
                        </summary>
                        <p className="font-mono text-[0.6875rem] whitespace-pre-wrap [overflow-wrap:anywhere]">
                          {failure.console}
                        </p>
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </FieldGroup>
  );
}
