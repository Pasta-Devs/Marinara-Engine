import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ListFilter, Shuffle, X } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../lib/utils";
import {
  compareGreetingTags,
  hasGreetingTag,
  matchesGreetingTags,
  parseGreetings,
} from "../../lib/character-greetings";
import { NARROW_PHONE_QUERY, matchesMediaQuery } from "../../hooks/use-match-media";
import { Modal } from "../ui/Modal";
import { Popover } from "../ui/Popover";
import { SHEET_BUTTON_PRIMARY } from "../ui/neutral-surface-styles";
import { useMessageSwipes } from "../../hooks/use-chats";
import { isGeneratedSwipe } from "../../hooks/use-greetings";
import { useGreetingFilterStore } from "../../stores/greeting-filter.store";

const CONTROL_CLASS =
  "mari-chat-style-control mari-chat-style-text h-8 rounded-full border border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-panel-bg)] text-[0.75rem] text-[var(--marinara-chat-chrome-panel-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg)] disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)] max-md:h-10";

/**
 * Keeps the greeting's bubble exactly as tall as the room left, so the controls under it never move. Only in the classic
 * layout: the new one lets every bubble end with its text.
 */
function useFillRoom(fill: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!fill) return;
    const node = ref.current;
    const body = node?.closest<HTMLElement>(".mari-message-body");
    const bubble = body?.querySelector<HTMLElement>(":scope > .mari-message-bubble");
    const scroller = node?.closest<HTMLElement>(".mari-messages-scroll");
    if (!node || !body || !bubble || !scroller) return;
    const fit = () => {
      const top = bubble.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
      const below = node.getBoundingClientRect().bottom - bubble.getBoundingClientRect().bottom;
      const padding = Number.parseFloat(getComputedStyle(scroller).paddingBottom) || 0;
      bubble.style.height = `${Math.max(160, Math.floor(scroller.clientHeight - padding - top - below - 8))}px`;
      bubble.style.overflowY = "auto";
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(scroller);
    observer.observe(node);
    // Attachments under the bubble load late and change how much room is left.
    observer.observe(body);
    return () => {
      observer.disconnect();
      bubble.style.height = "";
      bubble.style.overflowY = "";
    };
  }, [fill]);
  return ref;
}

interface GreetingPickerProps {
  chatId: string;
  messageId: string;
  activeSwipeIndex: number;
  onSetActiveSwipe: (index: number) => void | Promise<boolean | undefined>;
  /** The bubble takes the room left (the classic layout). */
  fillRoom: boolean;
  /** The ordinary swipe pager, kept as it is. */
  children: ReactNode;
}

const SLOTS = [0, 1, 2, 3];
const NO_PICKS: string[][] = [[], [], [], []];

/** Extras around the pager while a new chat's greeting is being chosen: a tag filter and a random pick. */
export function GreetingPicker({
  chatId,
  messageId,
  activeSwipeIndex,
  onSetActiveSwipe,
  fillRoom,
  children,
}: GreetingPickerProps) {
  const { t } = useUiTranslation();
  const ref = useFillRoom(fillRoom);
  const swipes = useMessageSwipes(chatId, messageId, true);

  useEffect(() => {
    const bubble = ref.current?.closest(".mari-message-body")?.querySelector(":scope > .mari-message-bubble");
    if (bubble) bubble.scrollTop = 0;
  }, [activeSwipeIndex, ref]);

  const greetings = useMemo(() => {
    // Only written greetings can be filtered or shuffled to.
    const sorted = (swipes.data ?? [])
      .filter((swipe) => !isGeneratedSwipe(swipe.extra))
      .sort((a, b) => a.index - b.index);
    const parsed = parseGreetings(sorted.map((swipe) => swipe.content));
    return sorted.map((swipe, i) => ({ index: swipe.index, tags: parsed[i]!.tags }));
  }, [swipes.data]);

  const groups = useMemo(
    () =>
      SLOTS.map((slot) => ({
        slot,
        values: [
          ...new Set(greetings.flatMap((g) => (slot < 3 ? g.tags.slice(slot, slot + 1) : g.tags.slice(3)))),
        ].sort(compareGreetingTags),
      })).filter((group) => group.values.length > 0),
    [greetings],
  );

  const filter = useGreetingFilterStore((s) => s.filters[messageId]);
  const setFilter = useGreetingFilterStore((s) => s.setFilter);
  const picked = filter?.picked ?? NO_PICKS;
  const ticked = picked.flat();
  const shown = greetings.filter((g) => matchesGreetingTags(g.tags, picked));
  const [open, setOpen] = useState(false);

  // Deleting or editing a greeting renumbers or retags the swipes, so the matches are worked out again. A
  // greeting outside them (after a delete, or picked from the list) ends the filter.
  const switching = useRef(false);
  useEffect(() => {
    if (switching.current || !filter || !greetings.length) return;
    const indices = greetings.filter((g) => matchesGreetingTags(g.tags, filter.picked)).map((g) => g.index);
    if (!indices.includes(activeSwipeIndex)) setFilter(messageId, undefined);
    else if (indices.join() !== filter.indices.join()) setFilter(messageId, { picked: filter.picked, indices });
  }, [activeSwipeIndex, filter, greetings, messageId, setFilter]);
  // Phones get the shared bottom sheet instead of the popover.
  const [phone, setPhone] = useState(false);
  const filterRef = useRef<HTMLButtonElement>(null);
  const tagsRef = useRef<HTMLDivElement>(null);

  const toggle = (slot: number, value: string) => {
    let next = picked.map((values, i) =>
      i !== slot ? values : values.includes(value) ? values.filter((v) => v !== value) : [...values, value],
    );
    let found = greetings.filter((g) => matchesGreetingTags(g.tags, next));
    // Unticking can leave ticks elsewhere that no longer fit anything; drop those.
    if (!found.length) {
      next = next.map((values, i) => (i === slot ? values : []));
      found = greetings.filter((g) => matchesGreetingTags(g.tags, next));
    }
    const active = next.some((values) => values.length);
    setFilter(messageId, active ? { picked: next, indices: found.map((g) => g.index) } : undefined);
    if (found.length && !found.some((g) => g.index === activeSwipeIndex)) {
      // A failed switch leaves the old greeting on screen, so the old filter goes back with it.
      switching.current = true;
      void Promise.resolve(onSetActiveSwipe(found[0]!.index)).then((saved) => {
        switching.current = false;
        if (saved === false) setFilter(messageId, filter);
      });
    }
  };

  const shuffle = () => {
    const others = shown.filter((g) => g.index !== activeSwipeIndex);
    if (others.length) void onSetActiveSwipe(others[Math.floor(Math.random() * others.length)]!.index);
  };

  const tagGroups = (
    <>
      {groups.map((group) => (
        <div key={group.slot} className="flex flex-wrap gap-1.5 border-t border-[var(--border)] py-2.5">
          {group.values.map((value) => {
            const on = picked[group.slot]!.includes(value);
            const count = greetings.filter(
              (g) => matchesGreetingTags(g.tags, picked, group.slot) && hasGreetingTag(g.tags, group.slot, value),
            ).length;
            return (
              <button
                key={value}
                type="button"
                role="checkbox"
                aria-checked={on}
                disabled={!on && count === 0}
                onClick={() => toggle(group.slot, value)}
                className={cn(
                  CONTROL_CLASS,
                  "inline-flex items-center gap-1.5 pl-2 pr-3",
                  on && "!border-[var(--primary)] !bg-[var(--primary)] !text-[var(--primary-foreground)]",
                )}
              >
                <span
                  aria-hidden="true"
                  className="flex h-3.5 w-3.5 items-center justify-center rounded border border-current opacity-70"
                >
                  {on && <Check size="0.7rem" />}
                </span>
                {value}
                <span className="tabular-nums opacity-60">{count}</span>
              </button>
            );
          })}
        </div>
      ))}
    </>
  );
  const shownCount = (
    <span aria-live="polite" className="text-[0.75rem] opacity-70">
      {t("ui.chat.greetingpicker.shown", { count: greetings.length, shown: shown.length, total: greetings.length })}
    </span>
  );

  return (
    <div
      ref={ref}
      data-component="GreetingPicker"
      role="group"
      aria-label={t("ui.chat.swipepicker.title")}
      className="relative flex w-full min-w-0 items-center gap-1.5 pt-0.5 [&_.mari-message-swipes]:!opacity-100"
    >
      {children}
      <div className="ml-auto flex min-w-0 items-center justify-end gap-1.5">
        {groups.length > 0 && (
          <button
            ref={filterRef}
            type="button"
            aria-expanded={open}
            onClick={() => {
              setPhone(matchesMediaQuery(NARROW_PHONE_QUERY));
              setOpen((value) => !value);
            }}
            className={cn(
              CONTROL_CLASS,
              "inline-flex min-w-0 items-center gap-1.5 px-3",
              ticked.length > 0 && "!border-[var(--primary)] font-semibold",
            )}
          >
            <ListFilter size="0.875rem" aria-hidden="true" className="shrink-0" />
            <span className="max-w-48 truncate max-sm:hidden">
              {ticked.length ? ticked.join(", ") : t("ui.chat.greetingpicker.filter")}
            </span>
            <span className="whitespace-nowrap sm:hidden">
              {t("ui.chat.greetingpicker.filter")}
              {ticked.length > 0 && ` · ${ticked.length}`}
            </span>
          </button>
        )}
        {ticked.length > 0 && (
          <button
            type="button"
            onClick={() => setFilter(messageId, undefined)}
            aria-label={t("ui.chat.greetingpicker.clear")}
            title={t("ui.chat.greetingpicker.clear")}
            className={cn(CONTROL_CLASS, "inline-flex w-8 shrink-0 items-center justify-center max-md:w-10")}
          >
            <X size="0.875rem" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={shuffle}
          aria-label={t("ui.chat.swipepicker.surprise")}
          title={t("ui.chat.swipepicker.surprise")}
          className={cn(CONTROL_CLASS, "inline-flex w-8 shrink-0 items-center justify-center max-md:w-10")}
        >
          <Shuffle size="0.875rem" aria-hidden="true" />
        </button>
      </div>
      {!phone && (
        <Popover
          open={open}
          onClose={() => setOpen(false)}
          anchorRef={filterRef}
          initialFocusRef={tagsRef}
          side="top"
          align="end"
          role="dialog"
          aria-label={t("ui.chat.greetingpicker.heading")}
          className="flex max-h-[min(24rem,55dvh)] w-[28rem] max-w-[90vw] flex-col"
          // The greeting behind would show through the usual see-through menu surface.
          style={{ background: "var(--background)", backdropFilter: "none" }}
        >
          <p className="px-4 pb-2 pt-3 text-[0.8125rem] font-semibold">{t("ui.chat.greetingpicker.heading")}</p>
          {/* Focus lands here, so Tab goes straight to the first tag. */}
          <div ref={tagsRef} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-4 outline-none">
            {tagGroups}
          </div>
          <div className="flex items-center gap-2 border-t border-[var(--border)] px-4 py-2.5">
            {shownCount}
            <button type="button" onClick={() => setOpen(false)} className={cn(CONTROL_CLASS, "ml-auto px-4")}>
              {t("ui.chat.greetingpicker.done")}
            </button>
          </div>
        </Popover>
      )}
      {phone && (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title={t("ui.chat.greetingpicker.heading")}
          opaque
          footer={
            <button type="button" onClick={() => setOpen(false)} className={SHEET_BUTTON_PRIMARY}>
              {t("ui.chat.greetingpicker.done")}
            </button>
          }
        >
          {tagGroups}
          {shownCount}
        </Modal>
      )}
    </div>
  );
}
