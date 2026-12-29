import { useState } from "react";
import { Lock, ScrollText } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import type { ChatSummaryActiveContext, ChatSummaryPickReason } from "@marinara-engine/shared";
import { hasActiveChatSummaryContent, useActiveChatSummaries } from "../../hooks/use-lorebooks";
import { requestChatSummaryOpen } from "../../lib/chat-floating-ui-events";
import { privateNoteNames } from "../../lib/chat-summary-private-notes";
import { formatNumber } from "../../lib/format";
import { cn } from "../../lib/utils";
import { useUIStore } from "../../stores/ui.store";
import {
  formatSemanticScore,
  LOREBOOK_ENTRY_STATUS_STYLE,
  SEMANTIC_MATCH_STYLE,
  SemanticScoreChip,
} from "./ChatRoleplayPanels";

type ActiveSummaryEntry = ChatSummaryActiveContext["entries"][number];
type SummaryCharacter = { id: string; name: string };

/**
 * Recalled summaries look like semantic lorebook matches; the ones every reply gets (the newest with Semantic
 * retrieval, all of them without it) look like constant lorebook entries.
 */
const SUMMARY_REASON_STYLE: Record<
  ChatSummaryPickReason,
  { labelKey: string; sourceKey: string; dot: string; row: string; badge: string }
> = {
  recalled: {
    ...SEMANTIC_MATCH_STYLE,
    labelKey: "chat.activeContext.summary.reason.recalled",
    sourceKey: "chat.activeContext.summary.source.recalled",
  },
  recent: {
    ...LOREBOOK_ENTRY_STATUS_STYLE.constant,
    labelKey: "chat.activeContext.summary.reason.recent",
    sourceKey: "chat.activeContext.summary.source.recent",
  },
  always: {
    ...LOREBOOK_ENTRY_STATUS_STYLE.constant,
    labelKey: "chat.activeContext.summary.reason.always",
    sourceKey: "chat.activeContext.summary.source.always",
  },
};

function formatSummaryRange(range: ActiveSummaryEntry["range"]) {
  if (!range) return null;
  return range.start === range.end ? `#${range.start}` : `#${range.start}–#${range.end}`;
}

function ActiveSummaryRow({
  chatId,
  entry,
  characters,
}: {
  chatId: string;
  entry: ActiveSummaryEntry;
  characters: SummaryCharacter[];
}) {
  const { t: localizeUi } = useUiTranslation();
  const [expanded, setExpanded] = useState(false);
  const style = SUMMARY_REASON_STYLE[entry.reason];
  const title = entry.title.trim() || localizeUi("chat.summary.manual");
  const range = formatSummaryRange(entry.range);
  const recalled = entry.reason === "recalled";
  const scoreLabel = formatSemanticScore(entry.score);
  const notes = entry.privateNotes.filter((note) => note.text.trim());
  // One "Known only to …" line per group of characters, however many notes that group has.
  const noteGroups = [...new Set(notes.map((note) => privateNoteNames(note, characters, localizeUi)))];

  return (
    <div
      data-active-summary-id={entry.id}
      className={cn("cursor-pointer rounded-lg p-2 text-xs transition-colors", style.row)}
      onClick={() => setExpanded((prev) => !prev)}
    >
      <div className="flex items-center gap-2">
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", style.dot)} />
        {/* The keyboard's way to expand the summary; its click goes up to the row, which toggles. */}
        <button
          type="button"
          aria-expanded={expanded}
          className="cursor-pointer truncate text-left font-medium text-[var(--foreground)]/80"
        >
          {title}
        </button>
        <span className={cn("shrink-0 rounded px-1 py-0.5 text-[0.5rem] font-semibold", style.badge)}>
          {localizeUi(style.labelKey)}
        </span>
        {recalled && <SemanticScoreChip label={scoreLabel} />}
        <span className="ml-auto shrink-0 text-[0.625rem] text-[var(--muted-foreground)]">{range}</span>
        <button
          type="button"
          className="min-h-8 shrink-0 rounded px-1.5 text-[0.625rem] text-[var(--muted-foreground)] hover:bg-white/10 hover:text-[var(--foreground)]"
          onClick={(event) => {
            event.stopPropagation();
            useUIStore.getState().requestChatSummaryEntry(chatId, entry.id);
            requestChatSummaryOpen(chatId);
          }}
          aria-label={localizeUi("chat.activeContext.openSummary", { entry: title })}
        >
          {localizeUi("ui.chat.activelorebookentryrow.open")}
        </button>
      </div>
      <p className="mt-0.5 truncate text-[0.625rem] text-[var(--muted-foreground)]">
        {[localizeUi("chat.settings.summary"), localizeUi(style.sourceKey), entry.timeframe?.trim()]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {recalled && (
        <p className="mt-0.5 truncate text-[0.625rem] text-cyan-100/75">
          {scoreLabel
            ? localizeUi("chat.activeContext.semanticMatchScore", { score: scoreLabel })
            : localizeUi("ui.chat.activelorebookentryrow.semanticVectorMatch")}
        </p>
      )}
      {noteGroups.map((names) => (
        <p key={names} className="mt-0.5 flex items-center gap-1 text-[0.625rem] text-[var(--muted-foreground)]">
          <Lock size="0.55rem" className="shrink-0" />
          <span className="truncate">{localizeUi("ui.chat.summaryentryrow.knownOnlyTo", { names })}</span>
        </p>
      ))}
      {expanded && (
        <div className="mt-1.5 max-h-40 space-y-1.5 overflow-y-auto border-t border-[var(--border)] pt-1.5 text-[0.6875rem] leading-relaxed text-[var(--muted-foreground)]">
          <p className="whitespace-pre-wrap">{entry.content || localizeUi("chat.activeContext.emptyEntry")}</p>
          {notes.map((note, index) => (
            <p key={index} className="whitespace-pre-wrap">
              <span className="font-medium text-[var(--foreground)]/70">
                {localizeUi("ui.chat.summaryentryrow.knownOnlyTo", {
                  names: privateNoteNames(note, characters, localizeUi),
                })}
                :
              </span>{" "}
              {note.text}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The Chat Summary part of a Roleplay chat's Active Context (#11136): the summaries the latest reply used and why,
 * recalled (older) ones above recent ones, like the prompt. With Advanced Memory on, one line and no rows.
 */
export function ActiveChatSummaryContent({ chatId, characters }: { chatId: string; characters: SummaryCharacter[] }) {
  const { t: localizeUi } = useUiTranslation();
  const { data } = useActiveChatSummaries(chatId, true);
  if (!data || !hasActiveChatSummaryContent(data)) return null;

  return (
    <section data-component="ActiveChatSummaryContent" aria-label={localizeUi("chat.settings.summary")}>
      <h4 className="mb-1.5 flex items-center gap-1.5 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
        <ScrollText size="0.6875rem" /> {localizeUi("chat.settings.summary")}
      </h4>
      {data.status === "advanced-memory" ? (
        <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
          {localizeUi("chat.activeContext.summary.advancedMemoryManages", { count: data.enabledCount })}
        </p>
      ) : (
        <>
          {data.entries.length > 0 ? (
            <p className="mb-2 text-[0.625rem] text-[var(--muted-foreground)]">
              {localizeUi("chat.activeContext.summary.inUseCount", { count: data.entries.length })}
              {" • "}
              {localizeUi("ui.tokens.estimate", { count: data.totalTokens, tokens: formatNumber(data.totalTokens) })}
            </p>
          ) : (
            // Only a recorded list can say the reply got none; an estimate with no rows says nothing about it.
            data.status === "recorded" && (
              <p className="mb-2 text-[0.625rem] text-[var(--muted-foreground)]">
                {localizeUi("chat.activeContext.summary.noneUsed")}
              </p>
            )
          )}
          {data.status === "estimate" && (
            <p className="mb-2 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
              {localizeUi("chat.activeContext.summary.estimate")}
            </p>
          )}
          <div className="space-y-1.5">
            {data.entries.map((entry) => (
              <ActiveSummaryRow key={entry.id} chatId={chatId} entry={entry} characters={characters} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
