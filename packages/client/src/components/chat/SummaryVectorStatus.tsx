import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChatSummaryEntry } from "@marinara-engine/shared";
import { AlertTriangle, Check, RefreshCw, Sparkles } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { toast } from "sonner";
import { api } from "../../lib/api-client";
import { chatKeys } from "../../lib/chat-keys";
import { cn } from "../../lib/utils";
import { Spinner } from "../ui/Spinner";

interface SummaryVectorStatusResponse {
  total: number;
  vectorized: number;
  available: boolean;
  model: string | null;
  ownSearch: boolean;
  /** Summaries were just saved and are still being vectorized in the background. */
  pending: boolean;
}

/** Under the chat's detail key, so whatever refreshes the chat refreshes the count too. */
const summaryVectorsKey = (chatId: string) => [...chatKeys.detail(chatId), "summaryVectors"] as const;

/**
 * Saved Chat Summary vectors (#10957): how many of the chat's summaries have one, which embedding model makes
 * them, and buttons to fill in the missing ones or redo them all. Modelled on a lorebook's Semantic search section.
 * The query key carries a hash of the summaries' text, so the count follows every edit.
 */
export function SummaryVectorStatus({ chatId, entries }: { chatId: string; entries: readonly ChatSummaryEntry[] }) {
  const { t: localizeUi } = useUiTranslation();
  const entriesKey = useMemo(() => summaryEntriesKey(entries), [entries]);
  const qc = useQueryClient();
  const status = useQuery({
    queryKey: [...summaryVectorsKey(chatId), entriesKey],
    queryFn: () => api.get<SummaryVectorStatusResponse>(`/chats/${chatId}/summaries/vector-status`),
    staleTime: 10_000,
    refetchInterval: (query) => (query.state.data?.pending ? 2_000 : false),
  });
  const vectorize = useMutation({
    mutationFn: (onlyMissing: boolean) =>
      api.post<{ vectorized: number; total: number }>(`/chats/${chatId}/summaries/vectorize`, { onlyMissing }),
    onSuccess: () => qc.invalidateQueries({ queryKey: summaryVectorsKey(chatId) }),
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : localizeUi("ui.chat.summarypopover.summaryVectorsFailed")),
  });

  const data = status.data;
  if (!data) {
    if (status.isError) {
      return (
        <div className="flex items-center gap-2 px-1.5 text-[0.625rem] text-[var(--muted-foreground)]">
          <AlertTriangle size="0.625rem" />
          {localizeUi("ui.chat.summarypopover.summaryVectorsLoadFailed")}
          <button
            type="button"
            onClick={() => void status.refetch()}
            className="rounded-lg px-1.5 py-0.5 font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] hover:bg-[var(--secondary)]"
          >
            {localizeUi("ui.agents.agentupdatedialog.retry")}
          </button>
        </div>
      );
    }
    return (
      <div className="px-1.5">
        <Spinner size="sm" />
      </div>
    );
  }
  if (!data.available) {
    return (
      <p className="px-1.5 text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
        {localizeUi("ui.chat.summarypopover.summaryVectorsNoModel")}
      </p>
    );
  }

  const missing = data.total - data.vectorized;
  const allVectorized = data.total > 0 && missing === 0;
  const runningMode = vectorize.isPending ? (vectorize.variables ? "missing" : "all") : null;
  const busy = runningMode !== null || data.pending;
  return (
    <div className="space-y-1.5 px-1.5" data-summary-vectors>
      <div className="flex flex-wrap items-center gap-2 text-[0.625rem] text-[var(--muted-foreground)]">
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full bg-[var(--background)]/70 px-2 py-0.5 ring-1 ring-[var(--border)]",
            allVectorized && "text-[var(--primary)]",
          )}
        >
          {data.pending ? (
            <Spinner size="sm" />
          ) : allVectorized ? (
            <Check size="0.625rem" />
          ) : (
            <AlertTriangle size="0.625rem" />
          )}
          {localizeUi("ui.chat.summarypopover.summariesVectorized", { vectorized: data.vectorized, count: data.total })}
        </span>
        <span>
          {localizeUi("ui.chat.summarypopover.summaryVectorsModel", {
            value1: data.ownSearch ? localizeUi("connections.embeddingDefault.none") : (data.model ?? ""),
          })}
        </span>
      </div>
      {data.total > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {missing > 0 && (
            <button
              type="button"
              onClick={() => vectorize.mutate(true)}
              disabled={busy}
              className="mari-chrome-accent-surface mari-accent-animated flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-all active:scale-[0.98] disabled:opacity-50"
            >
              {runningMode === "missing" ? <Spinner size="sm" /> : <Sparkles size="0.75rem" />}
              {runningMode === "missing"
                ? localizeUi("ui.lorebooks.vectorizesection.vectorizing")
                : localizeUi("ui.lorebooks.vectorizesection.vectorizeValue1Missing", { value1: missing })}
            </button>
          )}
          <button
            type="button"
            onClick={() => vectorize.mutate(false)}
            disabled={busy}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--secondary)]/70 px-3 py-1.5 text-xs font-medium text-[var(--foreground)] ring-1 ring-[var(--border)] transition-all hover:bg-[var(--secondary)] active:scale-[0.98] disabled:opacity-50"
          >
            {runningMode === "all" ? <Spinner size="sm" /> : <RefreshCw size="0.75rem" />}
            {runningMode === "all"
              ? localizeUi("ui.lorebooks.vectorizesection.reVectorizing")
              : localizeUi("ui.lorebooks.vectorizesection.reVectorizeAll")}
          </button>
        </div>
      )}
    </div>
  );
}

/** A short hash of each entry's id, state and text: equal-length edits change it too. */
function summaryEntriesKey(entries: readonly ChatSummaryEntry[]): string {
  let hash = 5381;
  for (const entry of entries) {
    const part = `${entry.id}:${entry.enabled}:${entry.content}|`;
    for (let index = 0; index < part.length; index += 1) hash = ((hash * 33) ^ part.charCodeAt(index)) >>> 0;
  }
  return `${entries.length}:${hash.toString(36)}`;
}
