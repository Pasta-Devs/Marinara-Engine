import { useEffect, useRef, useState } from "react";
import type { TFunction } from "i18next";
import { AlertTriangle, ChevronDown, ChevronRight, MapPin, Sparkles } from "lucide-react";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import {
  type ActiveLorebookEntry,
  type BudgetSkippedLorebookEntry,
  type ChanceSkippedLorebookEntry,
  useActiveLorebookEntries,
} from "../../hooks/use-lorebooks";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import { NEUTRAL_PANEL_SUBTITLE } from "../ui/neutral-surface-styles";
import { useTranslation as useUiTranslation } from "react-i18next";
import { MacroTextarea } from "../ui/MacroTextarea";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";
import { formatNumber } from "../../lib/format";

type LorebookEntryStatus = "normal" | "constant" | "selective";

export const LOREBOOK_ENTRY_STATUS_STYLE: Record<
  LorebookEntryStatus,
  { labelKey: string; dot: string; row: string; badge: string }
> = {
  normal: {
    labelKey: "chat.activeContext.status.normal",
    dot: "bg-emerald-400",
    row: "border border-emerald-400/20 bg-emerald-400/10 hover:bg-emerald-400/15",
    badge:
      "bg-emerald-400/15 text-emerald-800 ring-1 ring-emerald-400/30 dark:text-emerald-300 dark:ring-emerald-400/20",
  },
  constant: {
    labelKey: "chat.activeContext.status.constant",
    dot: "bg-yellow-300",
    row: "border border-yellow-300/25 bg-yellow-300/10 hover:bg-yellow-300/15",
    badge:
      "bg-yellow-300/25 text-yellow-900 ring-1 ring-yellow-500/40 dark:bg-yellow-300/15 dark:text-yellow-200 dark:ring-yellow-300/20",
  },
  selective: {
    labelKey: "chat.activeContext.status.selective",
    dot: "bg-red-400",
    row: "border border-red-400/25 bg-red-400/10 hover:bg-red-400/15",
    badge: "bg-red-400/15 text-red-800 ring-1 ring-red-400/30 dark:text-red-200 dark:ring-red-400/20",
  },
};

/** The cyan look of a semantic (vector) match, on lorebook rows and recalled Chat Summary rows (#11136). */
export const SEMANTIC_MATCH_STYLE = {
  dot: "bg-cyan-300",
  row: "border border-cyan-300/25 bg-cyan-400/10 hover:bg-cyan-400/15",
  badge: "bg-cyan-400/15 text-cyan-800 ring-1 ring-cyan-300/40 dark:text-cyan-100 dark:ring-cyan-300/25",
};

/** The "Vector 0.208" chip of a semantic match; `label` is the formatted score, or null when none was kept. */
export function SemanticScoreChip({ label }: { label: string | null }) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0.5 text-[0.5rem] font-semibold text-cyan-800 ring-1 ring-cyan-300/40 dark:text-cyan-100 dark:ring-cyan-300/25">
      <Sparkles size="0.55rem" />
      {label
        ? localizeUi("chat.activeContext.vectorScore", { score: label })
        : localizeUi("ui.chat.activelorebookentryrow.vector")}
    </span>
  );
}

function getLorebookEntryStatus(entry: { constant?: boolean; selective?: boolean }): LorebookEntryStatus {
  if (entry.constant) return "constant";
  if (entry.selective) return "selective";
  return "normal";
}

function parseSemanticScore(matchedKeys: string[]): number | null {
  const semanticKey = matchedKeys.find((key) => key.startsWith("[semantic:"));
  if (!semanticKey) return null;
  const parsed = Number(semanticKey.match(/^\[semantic:([0-9.]+)\]$/)?.[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatSemanticScore(score: number | null | undefined) {
  return typeof score === "number" && Number.isFinite(score) ? score.toFixed(3) : null;
}

function formatActivationSource(
  source: "current_location" | "keyword" | "semantic" | "constant" | "sticky" | "recursive" | "decision",
  t: TFunction,
) {
  return t(`chat.activeContext.source.${source}`);
}

function ActiveLorebookEntryRow({ entry }: { entry: ActiveLorebookEntry }) {
  const { t: localizeUi } = useUiTranslation();
  const [expanded, setExpanded] = useState(false);
  const status = getLorebookEntryStatus(entry);
  const statusStyle = LOREBOOK_ENTRY_STATUS_STYLE[status];
  const matchedKeys = entry.matchedKeys ?? [];
  const semanticScore = entry.semanticScore ?? parseSemanticScore(matchedKeys);
  const semanticScoreLabel = formatSemanticScore(semanticScore);
  const isSemanticMatch = entry.matchType === "semantic" || semanticScore !== null;
  const visibleMatchedKeys = matchedKeys.filter((key) => !key.startsWith("[semantic:"));
  const isCurrentLocation = entry.activationSources.includes("current_location");

  return (
    <div
      className={cn(
        "cursor-pointer rounded-lg p-2 text-xs transition-colors",
        isSemanticMatch ? SEMANTIC_MATCH_STYLE.row : statusStyle.row,
      )}
      onClick={() => setExpanded((prev) => !prev)}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "h-1.5 w-1.5 shrink-0 rounded-full",
            isSemanticMatch ? SEMANTIC_MATCH_STYLE.dot : statusStyle.dot,
          )}
        />
        {/* The keyboard's way to expand the entry; its click goes up to the row, which toggles. Two lines before it
            is cut: the badges and Open beside it left a phone about 160px (m1 M7). */}
        <button
          type="button"
          aria-expanded={expanded}
          className="line-clamp-2 min-w-0 cursor-pointer text-left font-medium text-[var(--foreground)]/80 [overflow-wrap:anywhere]"
        >
          {entry.name}
        </button>
        <span className={cn("shrink-0 rounded px-1 py-0.5 text-[0.5rem] font-semibold", statusStyle.badge)}>
          {localizeUi(statusStyle.labelKey)}
        </span>
        {isSemanticMatch && <SemanticScoreChip label={semanticScoreLabel} />}
        {isCurrentLocation && (
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-sky-400/15 px-1 py-0.5 text-[0.5rem] font-semibold text-sky-800 ring-1 ring-sky-400/40 dark:text-sky-200 dark:ring-sky-400/25">
            <MapPin size="0.55rem" /> {localizeUi("ui.noodle.noodleprofilesurface.location")}
          </span>
        )}
        <span className="ml-auto shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">#{entry.order}</span>
        <button
          type="button"
          className="min-h-8 shrink-0 rounded px-1.5 text-[0.625rem] text-[var(--muted-foreground)] hover:bg-white/10 hover:text-[var(--foreground)]"
          onClick={(event) => {
            event.stopPropagation();
            useUIStore.getState().openLorebookDetail(entry.lorebookId, { initialTab: "entries", entryId: entry.id });
          }}
          aria-label={localizeUi("chat.activeContext.openEntry", {
            entry: entry.name,
            lorebook: entry.lorebookName,
          })}
        >
          {localizeUi("ui.chat.activelorebookentryrow.open")}
        </button>
      </div>
      <p className="mt-0.5 truncate text-[0.625rem] text-[var(--muted-foreground)]">
        {entry.lorebookName} ·{" "}
        {entry.activationSources.map((source) => formatActivationSource(source, localizeUi)).join(", ")}
      </p>
      {entry.keys.length > 0 && (
        <p className="mt-0.5 truncate text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.characters.lorebooktab.keys")} {entry.keys.slice(0, 5).join(", ")}
          {entry.keys.length > 5 && ` +${entry.keys.length - 5}`}
        </p>
      )}
      {visibleMatchedKeys.length > 0 && (
        <p className="mt-0.5 truncate text-[0.625rem] text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.activelorebookentryrow.matched")} {visibleMatchedKeys.slice(0, 5).join(", ")}
          {visibleMatchedKeys.length > 5 && ` +${visibleMatchedKeys.length - 5}`}
        </p>
      )}
      {isSemanticMatch && (
        <p className="mt-0.5 truncate text-[0.625rem] text-cyan-800 dark:text-cyan-100/75">
          {semanticScoreLabel
            ? localizeUi("chat.activeContext.semanticMatchScore", { score: semanticScoreLabel })
            : localizeUi("ui.chat.activelorebookentryrow.semanticVectorMatch")}
        </p>
      )}
      {expanded && (
        <p className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap border-t border-[var(--border)] pt-1.5 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
          {entry.content || localizeUi("chat.activeContext.emptyEntry")}
        </p>
      )}
    </div>
  );
}

function formatBudgetName(blockedBy: BudgetSkippedLorebookEntry["blockedBy"], t: TFunction) {
  if (blockedBy === "lorebook") return t("chat.activeContext.budget.lorebook");
  if (blockedBy === "chat") return t("chat.activeContext.budget.chat");
  if (blockedBy === "location") return t("chat.activeContext.budget.location");
  return t("chat.activeContext.budget.both");
}

function formatBudgetCap(entry: BudgetSkippedLorebookEntry, t: TFunction) {
  if (entry.blockedBy === "lorebook") {
    return `${formatNumber(entry.lorebookUsedTokens)} / ${formatNumber(entry.lorebookBudget)}`;
  }
  if (entry.blockedBy === "chat") {
    return `${formatNumber(entry.chatUsedTokens)} / ${formatNumber(entry.chatBudget)}`;
  }
  if (entry.blockedBy === "location") {
    return t("chat.activeContext.budget.usedBeforeLocationCap", {
      count: entry.chatUsedTokens,
      tokens: formatNumber(entry.chatUsedTokens),
    });
  }
  return t("chat.activeContext.budget.combinedUsage", {
    lorebookUsed: formatNumber(entry.lorebookUsedTokens),
    lorebookBudget: formatNumber(entry.lorebookBudget),
    chatUsed: formatNumber(entry.chatUsedTokens),
    chatBudget: formatNumber(entry.chatBudget),
  });
}

function BudgetSkippedEntryRow({ entry }: { entry: BudgetSkippedLorebookEntry }) {
  const { t: localizeUi } = useUiTranslation();
  const [expanded, setExpanded] = useState(false);
  const semanticScore = entry.semanticScore ?? parseSemanticScore(entry.matchedKeys);
  const semanticScoreLabel = formatSemanticScore(semanticScore);
  const isSemanticMatch = entry.matchType === "semantic" || semanticScore !== null;

  return (
    <button
      type="button"
      className="w-full rounded-lg border border-[var(--border)] bg-[var(--background)]/60 p-2 text-left text-xs transition-colors hover:bg-[var(--accent)]"
      onClick={() => setExpanded((prev) => !prev)}
    >
      <div className="flex items-center gap-1.5">
        {expanded ? <ChevronDown size="0.75rem" /> : <ChevronRight size="0.75rem" />}
        <span className="min-w-0 flex-1 truncate font-medium">{entry.name}</span>
        {isSemanticMatch && <SemanticScoreChip label={semanticScoreLabel} />}
        <span className="shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">
          ~{formatNumber(entry.estimatedTokens)}
        </span>
      </div>
      <p className="mt-0.5 truncate pl-5 text-[0.625rem] text-[var(--muted-foreground)]">
        {entry.lorebookName} {localizeUi("ui.chat.budgetskippedentryrow.blockedBy")}{" "}
        {formatBudgetName(entry.blockedBy, localizeUi)}
      </p>
      <p className="mt-0.5 truncate pl-5 text-[0.625rem] text-[var(--muted-foreground)]">
        {localizeUi("ui.chat.budgetskippedentryrow.sources")}{" "}
        {entry.activationSources.map((source) => formatActivationSource(source, localizeUi)).join(", ")}
      </p>
      {expanded && (
        <div className="mt-1.5 space-y-1 border-t border-[var(--border)] pt-1.5 pl-5 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
          <p>
            {localizeUi("ui.chat.activelorebookentryrow.matched")}{" "}
            {entry.matchedKeys.length > 0
              ? entry.matchedKeys.slice(0, 5).join(", ")
              : localizeUi("ui.chat.budgetskippedentryrow.noKeyRecorded")}
          </p>
          {isSemanticMatch && (
            <p>
              {localizeUi("ui.chat.budgetskippedentryrow.semanticVectorScore")}{" "}
              {semanticScoreLabel ?? localizeUi("chat.activeContext.matched")}
            </p>
          )}
          <p>
            {localizeUi("ui.chat.budgetskippedentryrow.entryTokens", {
              count: entry.estimatedTokens,
              tokens: formatNumber(entry.estimatedTokens),
            })}
          </p>
          <p>
            {localizeUi("ui.chat.budgetskippedentryrow.budgetUsedBeforeEntry")} {formatBudgetCap(entry, localizeUi)}
          </p>
        </div>
      )}
    </button>
  );
}

/** One plain line per budget that skipped entries, naming where to change it (#7325). */
function budgetSkipHints(entries: BudgetSkippedLorebookEntry[], t: TFunction): string[] {
  const hints: string[] = [];
  if (entries.some((entry) => entry.blockedBy === "chat" || entry.blockedBy === "both")) {
    hints.push(t("chat.activeContext.budgetHint.chat"));
  }
  const lorebooks = new Set(
    entries
      .filter((entry) => entry.blockedBy === "lorebook" || entry.blockedBy === "both")
      .map((entry) => entry.lorebookName),
  );
  if (lorebooks.size > 0) {
    hints.push(t("chat.activeContext.budgetHint.lorebook", { lorebooks: [...lorebooks].join(", ") }));
  }
  const location = entries.find((entry) => entry.blockedBy === "location");
  if (location) {
    hints.push(t("chat.activeContext.budgetHint.location", { tokens: formatNumber(location.chatBudget) }));
  }
  return hints;
}

function BudgetSkippedEntriesNotice({ entries }: { entries: BudgetSkippedLorebookEntry[] }) {
  const { t: localizeUi } = useUiTranslation();
  const [expanded, setExpanded] = useState(false);
  if (entries.length === 0) return null;

  return (
    // The theme's accent held steady marks the warning; it never pulses with Accent Pulse.
    <div className="mb-2 rounded-lg border border-[var(--marinara-app-accent-static)] bg-[var(--secondary)] p-2 text-xs text-[var(--foreground)]">
      <button
        type="button"
        className="flex w-full items-start gap-2 text-left"
        onClick={() => setExpanded((prev) => !prev)}
      >
        <AlertTriangle size="0.875rem" className="mt-0.5 shrink-0 text-[var(--marinara-app-accent-static)]" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {localizeUi("chat.activeContext.skippedEntries", { count: entries.length })}
          </span>
          {budgetSkipHints(entries, localizeUi).map((hint) => (
            <span key={hint} className="mt-0.5 block text-[0.625rem] leading-relaxed">
              {hint}
            </span>
          ))}
          <span className="mt-0.5 block text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
            {localizeUi("ui.chat.budgetskippedentriesnotice.expandForBudgetDetailsKnowledgeRetrievalOrKnowledgeRouter")}
          </span>
        </span>
        {expanded ? <ChevronDown size="0.75rem" /> : <ChevronRight size="0.75rem" />}
      </button>
      {expanded && (
        <div className="mt-2 space-y-1.5">
          {entries.map((entry) => (
            <BudgetSkippedEntryRow key={entry.id} entry={entry} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Entries that matched on the last reply but lost their chance roll, so "why didn't it fire?" has an answer (p2-19). */
function ChanceSkippedEntriesNotice({ entries }: { entries: ChanceSkippedLorebookEntry[] }) {
  const { t: localizeUi } = useUiTranslation();
  if (entries.length === 0) return null;
  return (
    <div className="mb-2 rounded-lg border border-[var(--border)] bg-[var(--secondary)] p-2 text-xs text-[var(--foreground)]">
      <span className="block font-medium">
        {localizeUi("chat.activeContext.chanceSkippedEntries", { count: entries.length })}
      </span>
      <ul className="mt-1 space-y-0.5 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
        {entries.map((entry) => (
          <li key={entry.id}>
            {localizeUi("chat.activeContext.chanceSkippedEntry", {
              name: entry.name || localizeUi("chat.activeContext.emptyEntry"),
              lorebook: entry.lorebookName,
              chance: entry.probability,
              keys: entry.matchedKeys.filter((key) => !key.startsWith("[")).join(", ") || "—",
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ActiveLorebookEntriesContent({ chatId }: { chatId: string }) {
  const { t: localizeUi } = useUiTranslation();
  const { data, isLoading } = useActiveLorebookEntries(chatId, true);
  const entries = data?.entries ?? [];
  const skippedEntries = data?.budgetSkippedEntries ?? [];
  const chanceSkippedEntries = data?.chanceSkippedEntries ?? [];
  const currentLocationEntries = entries.filter((entry) => entry.activationSources.includes("current_location"));
  const otherEntries = entries.filter((entry) => !entry.activationSources.includes("current_location"));

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-4 text-xs text-[var(--muted-foreground)]">
        <Spinner size="sm" />
        {localizeUi("ui.chat.activelorebookentriescontent.scanningEntries")}
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <>
        <BudgetSkippedEntriesNotice entries={skippedEntries} />
        <ChanceSkippedEntriesNotice entries={chanceSkippedEntries} />
        <p className="py-3 text-center text-xs text-[var(--muted-foreground)]">
          {localizeUi("ui.chat.activelorebookentriescontent.noActiveEntriesForThisChat")}
        </p>
      </>
    );
  }

  return (
    <>
      <p className="mb-2 text-[0.625rem] text-[var(--muted-foreground)]">
        {localizeUi("chat.activeContext.activeCount", { count: entries.length })}
        {" • "}
        {localizeUi("ui.tokens.estimate", {
          count: data?.totalTokens ?? 0,
          tokens: formatNumber(data?.totalTokens ?? 0),
        })}
      </p>
      <BudgetSkippedEntriesNotice entries={skippedEntries} />
      <ChanceSkippedEntriesNotice entries={chanceSkippedEntries} />
      {currentLocationEntries.length > 0 && (
        <section aria-label={localizeUi("ui.chat.activelorebookentriescontent.currentLocationLore")}>
          <h4 className="mb-1.5 flex items-center gap-1.5 text-[0.625rem] font-semibold uppercase tracking-wide text-sky-200">
            <MapPin size="0.6875rem" /> {localizeUi("ui.chat.activelorebookentriescontent.currentLocation")}
          </h4>
          <div className="space-y-1.5">
            {currentLocationEntries.map((entry) => (
              <ActiveLorebookEntryRow key={entry.id} entry={entry} />
            ))}
          </div>
        </section>
      )}
      {otherEntries.length > 0 && (
        <section
          className={cn(currentLocationEntries.length > 0 && "mt-3")}
          aria-label={localizeUi("ui.chat.activelorebookentriescontent.otherActiveLore")}
        >
          {currentLocationEntries.length > 0 && (
            <h4 className="mb-1.5 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              {localizeUi("ui.chat.activelorebookentriescontent.otherActiveLore")}
            </h4>
          )}
          <div className="space-y-1.5">
            {otherEntries.map((entry) => (
              <ActiveLorebookEntryRow key={entry.id} entry={entry} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

type AuthorNotesRole = "system" | "user" | "assistant";

const AUTHOR_NOTES_NUMBER_FIELD =
  "mari-chrome-field mari-chrome-field--compact w-14 !rounded-md px-2 py-0.5 pointer-coarse:!min-h-[44px] text-center text-[0.625rem] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";

function authorNotesInterval(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 1;
}

/** Author's Notes for one chat (a Chat Settings drawer). */
export function AuthorNotesPanel({ chatId, chatMeta }: { chatId: string; chatMeta: Record<string, any> }) {
  const { t: localizeUi } = useUiTranslation();
  const [notes, setNotes] = useState((chatMeta.authorNotes as string) ?? "");
  const [depthStr, setDepthStr] = useState(String((chatMeta.authorNotesDepth as number) ?? 4));
  const updateMeta = useUpdateChatMetadata({ serialize: true });
  // Every N of the person's messages (1 = every message, 0 = off) and the role it is sent as.
  const savedInterval = authorNotesInterval(chatMeta.authorNotesInterval);
  const [intervalStr, setIntervalStr] = useState(String(savedInterval));
  useEffect(() => setIntervalStr(String(savedInterval)), [chatId, savedInterval]);
  const role: AuthorNotesRole =
    chatMeta.authorNotesRole === "user" || chatMeta.authorNotesRole === "assistant"
      ? chatMeta.authorNotesRole
      : "system";

  const initialBaseline = {
    notes: (chatMeta.authorNotes as string) ?? "",
    depth: (chatMeta.authorNotesDepth as number) ?? 4,
  };
  const latestByChatRef = useRef(new Map<string, { notes: string; depthStr: string }>([[chatId, { notes, depthStr }]]));
  latestByChatRef.current.set(chatId, { notes, depthStr });
  const baselineByChatRef = useRef(new Map<string, { notes: string; depth: number }>([[chatId, initialBaseline]]));
  const mutateRef = useRef(updateMeta.mutate);
  mutateRef.current = updateMeta.mutate;

  useEffect(() => {
    const nextBaseline = {
      notes: (chatMeta.authorNotes as string) ?? "",
      depth: (chatMeta.authorNotesDepth as number) ?? 4,
    };
    setNotes(nextBaseline.notes);
    setDepthStr(String(nextBaseline.depth));
    baselineByChatRef.current.set(chatId, nextBaseline);
    latestByChatRef.current.set(chatId, { notes: nextBaseline.notes, depthStr: String(nextBaseline.depth) });
  }, [chatId, chatMeta.authorNotes, chatMeta.authorNotesDepth]);

  // Outside-click closes the popover via mousedown, which unmounts the
  // textarea before its onBlur (the only save trigger) can fire. Flush
  // the pending edit from the unmount cleanup so typed content survives.
  useEffect(() => {
    const capturedChatId = chatId;
    const latestByChat = latestByChatRef.current;
    const baselineByChat = baselineByChatRef.current;
    const snapshot = latestByChat.get(capturedChatId) ?? { notes: "", depthStr: "4" };
    const baselineSnapshot = baselineByChat.get(capturedChatId) ?? { notes: "", depth: 4 };
    return () => {
      const { notes: n, depthStr: d } = latestByChat.get(capturedChatId) ?? snapshot;
      const nextDepth = Math.max(0, parseInt(d, 10) || 0);
      const base = baselineByChat.get(capturedChatId) ?? baselineSnapshot;
      if (n !== base.notes || nextDepth !== base.depth) {
        mutateRef.current({ id: capturedChatId, authorNotes: n, authorNotesDepth: nextDepth });
      }
      latestByChat.delete(capturedChatId);
      baselineByChat.delete(capturedChatId);
    };
  }, [chatId]);

  const depth = parseInt(depthStr, 10) || 0;
  const handleSave = () => {
    updateMeta.mutate({ id: chatId, authorNotes: notes, authorNotesDepth: depth });
  };

  return (
    <>
      <p className={cn(NEUTRAL_PANEL_SUBTITLE, "mb-2")}>
        {localizeUi("ui.chat.authornotespanel.textHereIsInjectedIntoThePromptAtThe")}
      </p>
      <MacroTextarea
        showTokenCount
        value={notes}
        tokenCountAlign="start"
        onChange={setNotes}
        onBlur={handleSave}
        onExpandedClose={handleSave}
        title={localizeUi("ui.chat.authornotespanel.authorSNotes")}
        placeholder={localizeUi("ui.chat.authornotespanel.eGKeepTheToneDarkAndSuspensefulThe")}
        rows={4}
        ariaLabel={localizeUi("ui.chat.authornotespanel.authorSNotes")}
        wrapperClassName="mari-author-notes-field flex min-w-0 flex-auto flex-col"
        tokenCountFooter={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label className="flex items-center gap-2">
              <span className="shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.authornotespanel.injectionDepth")}
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={depthStr}
                onChange={(e) => setDepthStr(e.target.value.replace(/[^0-9]/g, ""))}
                onBlur={() => {
                  const nextDepth = Math.max(0, parseInt(depthStr, 10) || 0);
                  setDepthStr(String(nextDepth));
                  updateMeta.mutate({ id: chatId, authorNotes: notes, authorNotesDepth: nextDepth });
                }}
                className={AUTHOR_NOTES_NUMBER_FIELD}
              />
            </label>
            <label className="flex items-center gap-2" title={localizeUi("ui.chat.authornotespanel.frequencyHelp")}>
              <span className="shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.authornotespanel.frequency")}
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={intervalStr}
                onChange={(e) => setIntervalStr(e.target.value.replace(/[^0-9]/g, ""))}
                onBlur={() => {
                  const nextInterval = intervalStr === "" ? 1 : Math.max(0, parseInt(intervalStr, 10) || 0);
                  setIntervalStr(String(nextInterval));
                  if (nextInterval !== savedInterval) {
                    updateMeta.mutate({ id: chatId, authorNotesInterval: nextInterval });
                  }
                }}
                className={AUTHOR_NOTES_NUMBER_FIELD}
              />
            </label>
            <div className="flex items-center gap-2">
              <span className="shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("ui.chat.authornotespanel.role")}
              </span>
              <Select<AuthorNotesRole>
                value={role}
                options={[
                  { value: "system", label: localizeUi("ui.chat.authornotespanel.roleSystem") },
                  { value: "user", label: localizeUi("ui.chat.authornotespanel.roleUser") },
                  { value: "assistant", label: localizeUi("ui.chat.authornotespanel.roleAssistant") },
                ]}
                onChange={(next) => updateMeta.mutate({ id: chatId, authorNotesRole: next })}
                label={localizeUi("ui.chat.authornotespanel.role")}
                title={localizeUi("ui.chat.authornotespanel.roleHelp")}
                className="mari-chrome-field mari-chrome-field--compact w-28 !rounded-md px-2 py-0.5 pointer-coarse:!min-h-[44px] text-[0.625rem]"
              />
            </div>
          </div>
        }
        className="mari-chrome-field !min-h-24 flex-auto !rounded-md px-2.5 py-2 text-xs leading-relaxed"
      />

      <p className="mt-1 text-[0.5625rem] text-[var(--muted-foreground)]/60">
        {localizeUi("ui.chat.authornotespanel.depth0AfterTheLatestMessage4FourMessages")}
      </p>
      {/* A System note is merged into the neighbouring message by default, which Peek shows; say so here (QC7 p4-08). */}
      {role === "system" ? (
        <p className="mt-0.5 text-[0.5625rem] text-[var(--muted-foreground)]/60">
          {localizeUi("ui.chat.authornotespanel.roleSystemMerged")}
        </p>
      ) : null}
    </>
  );
}
