// ──────────────────────────────────────────────
// Chat settings > Usage: the tokens this chat used, from what the services reported for its replies and agents.
// A cost shows only where a service reported one (OpenRouter's usage.cost); nothing is priced here.
// ──────────────────────────────────────────────
import { useTranslation } from "react-i18next";
import { useChatUsage } from "../../hooks/use-chats";

export function ChatUsagePanel({ chatId }: { chatId: string }) {
  const { t: localizeUi, i18n } = useTranslation();
  const { data: usage, isLoading, isError } = useChatUsage(chatId);
  const tokens = (value: number) => value.toLocaleString(i18n.language);
  // Usage costs are often fractions of a cent: up to four decimals below a dollar, as the service reports them.
  const money = (value: number) =>
    new Intl.NumberFormat(i18n.language, {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: value < 1 ? 4 : 2,
    }).format(value);

  if (isLoading) return <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("chat.usage.loading")}</p>;
  if (isError || !usage)
    return <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("chat.usage.failed")}</p>;
  if (usage.replies === 0 && usage.agentCalls === 0)
    return <p className="text-xs text-[var(--muted-foreground)]">{localizeUi("chat.usage.empty")}</p>;

  const rows: Array<{ label: string; value: string; note?: string }> = [
    { label: localizeUi("chat.usage.newInput"), value: tokens(usage.newInput) },
    { label: localizeUi("chat.usage.cachedInput"), value: tokens(usage.cachedInput) },
    { label: localizeUi("chat.usage.output"), value: tokens(usage.output) },
    {
      label: localizeUi("chat.usage.agents"),
      value: tokens(usage.agents),
      note: usage.agentCalls > 0 ? localizeUi("chat.usage.agentCalls", { count: usage.agentCalls }) : undefined,
    },
    {
      label: localizeUi("chat.usage.total"),
      value: tokens(usage.newInput + usage.cachedInput + usage.output + usage.agents),
      note: localizeUi("chat.usage.replies", { count: usage.replies }),
    },
  ];
  if (usage.cost !== null) {
    rows.push({
      label: localizeUi("chat.usage.cost"),
      value: money(usage.cost),
      note: localizeUi(usage.costPartial ? "chat.usage.costPartial" : "chat.usage.costReported"),
    });
  }

  return (
    <div className="space-y-2">
      <dl className="divide-y divide-[var(--border)] text-xs">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-3 py-1.5">
            <dt className="min-w-0">
              <span className="text-[var(--foreground)]">{row.label}</span>
              {row.note && <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">{row.note}</span>}
            </dt>
            <dd className="shrink-0 tabular-nums text-[var(--foreground)]">{row.value}</dd>
          </div>
        ))}
      </dl>
      {usage.cost === null && (
        <p className="text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("chat.usage.noCost")}
        </p>
      )}
    </div>
  );
}
