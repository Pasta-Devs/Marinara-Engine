import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Snowflake, Timer, TimerOff } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { PromptCacheStatus } from "@marinara-engine/shared";
import { api } from "../../lib/api-client";
import { chatKeys } from "../../lib/chat-keys";
import { cn } from "../../lib/utils";
import { useChatStore } from "../../stores/chat.store";
import { useUIStore } from "../../stores/ui.store";

/** The last fifth, at most five minutes: the last minute of a 5-minute cache, the last five of an hour. */
const nearlyOver = (remainingMs: number, lifetimeMs: number) => remainingMs <= Math.min(lifetimeMs / 5, 5 * 60_000);

/**
 * How long the open chat's prompt cache still lasts. Mounted beside every message box even when it shows nothing: the
 * server keeps a cache warm only while something asks for it, which is how it knows the chat is open.
 */
export function PromptCacheTimer({ className }: { className?: string }) {
  const { t: localizeUi } = useUiTranslation();
  const chatId = useChatStore((state) => state.activeChatId);
  const visible = useUIStore((state) => state.showCacheTimer);
  const { data, dataUpdatedAt, refetch } = useQuery({
    queryKey: [...chatKeys.promptCache(chatId ?? ""), visible],
    queryFn: () =>
      api.get<{ status: PromptCacheStatus | null }>(`/chats/${chatId}/prompt-cache${visible ? "?shown=1" : ""}`),
    enabled: !!chatId,
    staleTime: 0,
    refetchInterval: ({ state }) => {
      const remaining = state.data?.status?.remainingMs ?? 0;
      // Also with nothing cached yet: a reply can come from another device.
      return remaining > 0 && remaining < 120_000 ? 20_000 : 60_000;
    },
    // Reading or writing in another window is when a cache runs out.
    refetchIntervalInBackground: true,
  });
  const status = data?.status ?? null;
  const [now, setNow] = useState(() => Date.now());
  const remainingMs = status ? Math.max(0, dataUpdatedAt + status.remainingMs - Math.max(now, dataUpdatedAt)) : 0;
  const running = remainingMs > 0;

  useEffect(() => {
    if (!visible || !running) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(interval);
  }, [visible, running]);

  // It may have been kept warm since the last look, so ask once more before it stays on "cold".
  const ranOut = !!status && status.remainingMs > 0 && !running;
  useEffect(() => {
    if (ranOut) void refetch();
  }, [ranOut, refetch]);

  if (!visible || !status) return null;
  const seconds = Math.ceil(remainingMs / 1_000);
  const time =
    seconds >= 60
      ? localizeUi("ui.chat.promptCacheTimer.minutes", { minutes: Math.ceil(seconds / 60) })
      : localizeUi("ui.chat.promptCacheTimer.seconds", { seconds });
  const changed = running && status.changed;
  const label = changed
    ? localizeUi("ui.chat.promptCacheTimer.changed")
    : running
      ? localizeUi("ui.chat.promptCacheTimer.running", {
          time: new Date(dataUpdatedAt + status.remainingMs).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        })
      : localizeUi("ui.chat.promptCacheTimer.over");
  const kept =
    status.refreshes > 0 ? ` ${localizeUi("ui.chat.promptCacheTimer.kept", { count: status.refreshes })}` : "";
  // No warning while the server is about to save it.
  const willBeKept = status.refreshLimit === -1 || status.refreshes < status.refreshLimit;
  const Icon = changed ? TimerOff : running ? Timer : Snowflake;
  return (
    <span
      data-component="PromptCacheTimer"
      role="img"
      aria-label={label + kept}
      title={label + kept}
      className={cn(
        "flex shrink-0 items-center gap-0.5 text-[0.6875rem] tabular-nums max-sm:mr-1 max-sm:flex-col max-sm:text-[0.625rem] max-sm:leading-none",
        running && !changed && !willBeKept && nearlyOver(remainingMs, status.lifetimeMs)
          ? "font-semibold text-[var(--warning)]"
          : "text-foreground/50",
        className,
      )}
    >
      <Icon size="0.75rem" aria-hidden />
      {running && !changed && time}
    </span>
  );
}
