import { useState, useRef, useEffect, useCallback, useLayoutEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Search } from "lucide-react";
import { cn } from "../../lib/utils";
import { KAOMOJI_CATEGORIES, KAOMOJI_ALL, searchKaomoji } from "../../lib/kaomoji-catalog";
import { rememberRecentMedia, useRecentMedia } from "../../hooks/use-recent-media";
import { Popover } from "./Popover";

interface KaomojiPickerProps {
  open: boolean;
  onClose: () => void;
  onSelect: (kaomoji: string) => void;
  anchorRef?: React.RefObject<HTMLElement | null>;
  /** The composer bar; when provided the panel pins above it and grows upward. */
  containerRef?: React.RefObject<HTMLElement | null>;
  /** Render inline (no portal/positioning) — for the Conversation media tab panel. */
  embedded?: boolean;
}

export function KaomojiPicker({ open, onClose, onSelect, anchorRef, containerRef, embedded }: KaomojiPickerProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const recentKaomoji = useRecentMedia("kaomoji");

  const results = useMemo(() => {
    if (search.trim()) return searchKaomoji(search);
    return KAOMOJI_CATEGORIES[activeCategory]?.items ?? KAOMOJI_ALL;
  }, [search, activeCategory]);

  const handleSelect = useCallback(
    (value: string) => {
      rememberRecentMedia("kaomoji", { value, label: value });
      onSelect(value);
    },
    [onSelect],
  );

  // Reset transient state each time it opens.
  useEffect(() => {
    if (open) {
      setSearch("");
      setActiveCategory(0);
    }
  }, [open]);

  // Embedded, it takes focus at once; the popup focuses it through the Popover once placed.
  useLayoutEffect(() => {
    if (open && embedded) searchInputRef.current?.focus();
  }, [open, embedded]);

  if (!open) return null;

  const body = (
    <>
      <div className="border-b border-foreground/10 px-3 py-2">
        <div
          data-kaomoji-search-shell
          className="flex items-center gap-2 rounded-md bg-foreground/5 px-2.5 py-1.5 ring-1 ring-foreground/10 transition-shadow focus-within:ring-foreground/20"
        >
          <Search aria-hidden="true" size="0.875rem" className="shrink-0 text-foreground/45" />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("chat.kaomoji.search")}
            aria-label={t("chat.kaomoji.search")}
            className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-foreground/35"
          />
        </div>
      </div>

      {!search.trim() && (
        <div
          data-kaomoji-categories
          className="flex shrink-0 flex-wrap gap-1 overflow-x-hidden border-b border-[var(--border)] px-1.5 py-1.5"
        >
          {KAOMOJI_CATEGORIES.map((category, index) => (
            <button
              key={category.id}
              type="button"
              onClick={() => setActiveCategory(index)}
              aria-pressed={index === activeCategory}
              className={cn(
                "whitespace-nowrap rounded-md px-2 py-1 text-[0.6875rem] font-medium transition-colors",
                index === activeCategory
                  ? "bg-[var(--marinara-chat-chrome-highlight-bg)] text-[var(--marinara-chat-chrome-button-text-active)] ring-1 ring-[var(--marinara-chat-chrome-button-border-active)]"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--secondary)]/50 hover:text-[var(--foreground)]",
              )}
            >
              {t(`chat.kaomoji.category.${category.id}`, category.label)}
            </button>
          ))}
        </div>
      )}

      <div data-kaomoji-results className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-1.5">
        {!search.trim() && recentKaomoji.length > 0 && (
          <section data-recent-media="kaomoji" className="mb-1.5 border-b border-[var(--border)] pb-1.5">
            <p className="mb-1 px-1 text-[0.625rem] font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
              {t("ui.mediaPicker.recentlyUsed")}
            </p>
            <div className="grid min-w-0 grid-cols-2 gap-1">
              {recentKaomoji.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => handleSelect(item.value)}
                  title={item.label ?? item.value}
                  className="min-w-0 truncate rounded-lg px-2 py-2 text-center text-sm text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)]/60 active:scale-95"
                >
                  {item.value}
                </button>
              ))}
            </div>
          </section>
        )}
        {results.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-[var(--muted-foreground)]">{t("chat.kaomoji.empty")}</p>
        ) : (
          <div className="grid min-w-0 grid-cols-2 gap-1">
            {results.map((entry) => (
              <button
                key={entry.value}
                type="button"
                onClick={() => handleSelect(entry.value)}
                title={entry.keywords}
                className="min-w-0 truncate rounded-lg px-2 py-2 text-center text-sm text-[var(--foreground)] transition-colors hover:bg-[var(--secondary)]/60 active:scale-95"
              >
                {entry.value}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );

  if (embedded) {
    return (
      <div role="dialog" aria-label={t("chat.kaomoji.title")} className="flex h-full flex-col overflow-hidden">
        {body}
      </div>
    );
  }

  if (!anchorRef) return null;
  return (
    <Popover
      open
      onClose={onClose}
      anchorRef={anchorRef}
      // In a composer it sits above the whole input bar; elsewhere below its button, or above when there is no room.
      verticalAnchorRef={containerRef}
      side={containerRef ? "top" : "bottom"}
      align="end"
      gap={8}
      zIndex={60}
      // The back button does not close it, as before.
      dismiss={{ back: false }}
      initialFocusRef={searchInputRef}
      role="dialog"
      aria-label={t("chat.kaomoji.title")}
      // Without the shared fade-in, as before.
      className="flex max-h-[360px] w-[320px] flex-col overflow-hidden rounded-xl shadow-2xl animate-none!"
    >
      {body}
    </Popover>
  );
}
