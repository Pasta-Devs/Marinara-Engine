import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, ChevronDown, ChevronRight, MessageCircleQuestion } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RUNS_ON_PHONE } from "../../lib/build-flags";
import { readHomeFaq, type FaqCategory, type HomeFaqEntry } from "../../lib/home-faq";
import { cn } from "../../lib/utils";
import { useDocsIndex } from "../../hooks/use-docs";
import { useUIStore } from "../../stores/ui.store";
import { requestProfessorMariOpen } from "../../lib/professor-mari-open";
import { SearchInput } from "../ui/SearchInput";

interface HomeFaqProps {
  openItemId?: string | null;
  onOpenItemIdChange?: (v: string | null) => void;
  onAskMari?: () => void;
}

const CHAT_CHROME_STYLE =
  "border-[var(--marinara-chat-chrome-button-border)] bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-panel-text)]";

const CATEGORY_STYLES: Record<FaqCategory, string> = {
  topIssue: "border-[var(--destructive)]/30 bg-[var(--destructive)]/12 text-[var(--destructive)]",
  setup: "border-amber-400/30 bg-amber-500/12 text-amber-700 dark:text-amber-200",
  connections: "border-cyan-400/30 bg-cyan-500/12 text-cyan-700 dark:text-cyan-200",
  basics: "border-emerald-400/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-200",
  agents: CHAT_CHROME_STYLE,
  images: CHAT_CHROME_STYLE,
  game: "border-orange-400/30 bg-orange-500/12 text-orange-700 dark:text-orange-200",
  other: "border-[var(--border)] bg-[var(--muted)]/30 text-[var(--muted-foreground)]",
};

/** Only mounted while the docs FAQ entry is open, so the index fetch stays lazy. */
function FaqDocsAccess() {
  const { data: index } = useDocsIndex();
  const { t } = useTranslation();

  return (
    <div className="mt-2 space-y-2">
      {!RUNS_ON_PHONE && (
        <div className="rounded-lg border border-[var(--border)]/55 bg-[var(--background)]/60 px-2.5 py-1.5 text-[0.65625rem] max-sm:text-[13px]">
          <p className="text-[var(--muted-foreground)]/70">{t("ui.faq.onDiskAt")}</p>
          <code className="block break-all text-[var(--foreground)]/85">
            {index ? index.root : t("ui.faq.docsFallbackPath")}
          </code>
        </div>
      )}
      <button
        type="button"
        onClick={() => useUIStore.getState().openModal("docs-viewer")}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--primary)]/30 bg-[var(--primary)]/10 px-2.5 py-1.5 text-[0.6875rem] font-medium text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/20 max-sm:min-h-11 max-sm:text-[13px]"
      >
        <BookOpen size="0.75rem" />
        {t("ui.faq.openDocumentation")}
      </button>
    </div>
  );
}

/** The questions and answers of Professor Mari's FAQ, with their own search box. Both FAQ windows show it. */
export function HomeFaq({ openItemId: openItemIdProp, onOpenItemIdChange, onAskMari }: HomeFaqProps) {
  const { t } = useTranslation();
  const [openItemIdInternal, setOpenItemIdInternal] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const openItemId = openItemIdProp !== undefined ? openItemIdProp : openItemIdInternal;
  const setOpenItemId = (v: string | null) => {
    setOpenItemIdInternal(v);
    onOpenItemIdChange?.(v);
  };
  // The list scrolls and holds 40+ entries, so an item opened from elsewhere
  // (the omnibar FAQ rows) expands off-screen and reads as "nothing happened".
  const listRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!openItemId) return;
    listRef.current
      ?.querySelector<HTMLElement>(`[data-faq-item="${CSS.escape(openItemId)}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [openItemId]);
  const items = useMemo(() => readHomeFaq(t), [t]);
  const trimmedSearch = searchQuery.trim().toLowerCase();
  const visibleItems = trimmedSearch ? items.filter((item) => item.searchText.includes(trimmedSearch)) : items;
  const askMari = (item: HomeFaqEntry) => {
    requestProfessorMariOpen({
      draft: t("professorMari.handoff.faqDraft", { question: item.question }),
      context: {
        source: "faq",
        capability: "explain",
        action: `FAQ question: ${item.englishQuestion}`,
      },
    });
    onAskMari?.();
  };

  return (
    <section className="w-full">
      <div className="mb-2 flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
        <p className="text-[0.6875rem] max-sm:text-[13px] font-medium uppercase tracking-[0.16em] text-[var(--muted-foreground)]/65">
          {t("ui.faq.frequentlyAsked")}
        </p>
        <p className="text-[0.625rem] max-sm:text-[13px] text-[var(--muted-foreground)]/50">
          {t("ui.faq.tapQuestion")}
        </p>
      </div>
      <SearchInput
        value={searchQuery}
        onChange={setSearchQuery}
        resultCount={visibleItems.length}
        label={t("ui.faq.search")}
        placeholder={t("ui.faq.search")}
        className="mb-3"
      />

      <div ref={listRef} className="max-h-[22rem] space-y-2 overflow-y-auto pr-0.5 sm:max-h-[28rem] sm:pr-1">
        {visibleItems.map((item) => {
          const isOpen = openItemId === item.id;

          return (
            <div
              key={item.id}
              data-faq-item={item.id}
              className={cn(
                "overflow-hidden rounded-[1rem] border border-[var(--border)]/55 bg-[var(--card)]/45 transition-colors",
                isOpen && "border-[var(--primary)]/30 bg-[var(--card)]/70 shadow-[0_8px_24px_rgba(0,0,0,0.18)]",
              )}
            >
              <button
                type="button"
                onClick={() => setOpenItemId(openItemId === item.id ? null : item.id)}
                className="flex w-full items-start gap-3 px-3 py-3 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                aria-expanded={isOpen}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <span
                      className={cn(
                        "mt-[0.0625rem] shrink-0 rounded-full border px-2 py-0.5 text-[0.5625rem] max-sm:text-[13px] font-medium uppercase tracking-[0.16em]",
                        CATEGORY_STYLES[item.category],
                      )}
                    >
                      {item.categoryLabel}
                    </span>
                    <span className="min-w-0 flex-1 break-words text-[0.75rem] max-sm:text-[13px] font-medium leading-relaxed text-[var(--foreground)]">
                      {item.question}
                    </span>
                  </div>
                </div>
                {isOpen ? (
                  <ChevronDown size="0.9375rem" className="mt-0.5 shrink-0 text-[var(--primary)]" />
                ) : (
                  <ChevronRight size="0.9375rem" className="mt-0.5 shrink-0 text-[var(--muted-foreground)]" />
                )}
              </button>

              {isOpen && (
                <div className="border-t border-[var(--border)]/55 bg-[var(--muted)]/30 px-3 py-3 dark:bg-black/10">
                  <p className="text-[0.72rem] max-sm:text-[13px] leading-relaxed text-[var(--foreground)]/92">
                    {item.answer}
                  </p>
                  {item.bullets.length > 0 ? (
                    <ul className="mt-2 space-y-1.5 text-[0.6875rem] max-sm:text-[13px] leading-relaxed text-[var(--muted-foreground)]/85">
                      {item.bullets.map((bullet) => (
                        <li key={bullet} className="flex gap-2">
                          <span className="mt-[0.18rem] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--primary)]/70" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {item.docsAccess ? <FaqDocsAccess /> : null}
                  <button
                    type="button"
                    onClick={() => askMari(item)}
                    className="mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[var(--primary)]/30 bg-[var(--primary)]/10 px-2.5 text-[0.6875rem] font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] max-sm:min-h-11 max-sm:text-[13px]"
                  >
                    <MessageCircleQuestion size="0.75rem" aria-hidden="true" />
                    {t("professorMari.handoff.askAboutFaq")}
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {visibleItems.length === 0 ? (
          <div className="rounded-[1rem] border border-[var(--border)]/55 bg-[var(--muted)]/30 px-3 py-6 text-center text-xs text-[var(--muted-foreground)]">
            {t("ui.faq.noMatches")}
          </div>
        ) : null}
      </div>
    </section>
  );
}
