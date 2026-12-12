// ──────────────────────────────────────────────
// Message action bar: the pinned actions, then More
//
// A message hands over every action that applies to it, each under its id from `lib/message-action-pins.ts`. The
// bar draws the ones pinned for this chat mode, in the saved order. More lists them all as labelled rows: the pinned
// ones first, with a grip to reorder them, then the rest. A pin on each row keeps it on the bar or moves it back to
// More, the way the Home tab menu pins apps (HomeBrowserHub). Each action keeps its own component, so a row opens the
// same popup (marks, hide from AI, voice) its icon would.
// ──────────────────────────────────────────────
import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from "react";
import { GripVertical, MoreHorizontal, Pin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUIStore } from "../../stores/ui.store";
import {
  reorderMessageActionPins,
  splitMessageActions,
  toggleMessageActionPin,
  type MessageActionMode,
} from "../../lib/message-action-pins";
import { getTouchReorderDropIndex } from "../../lib/touch-reorder";
import { useTouchFolderDrag } from "../../hooks/use-touch-folder-drag";
import { cn } from "../../lib/utils";
import { Popover } from "../ui/Popover";
import { MESSAGE_ACTION_ICON_SIZE, MessageActionButton, MessageActionRowContext } from "./MessageActionButton";

export interface MessageActionItem {
  id: string;
  node: ReactNode;
}

const ROW_SELECTOR = '[data-touch-reorder-item="message-action"]';
const ROW_TOOL_CLASS =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--marinara-chat-message-action-text)] transition-colors hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] hover:text-[var(--marinara-chat-message-action-text-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]";

export function MessageActionBar({
  mode,
  items,
  align = "left",
  alwaysOnBar,
  stopPropagation,
}: {
  mode: MessageActionMode;
  /** Every action that applies to this message. */
  items: MessageActionItem[];
  align?: "left" | "right";
  /** Shown on the bar even when not pinned (the reasoning button while thoughts stream). */
  alwaysOnBar?: string | null;
  stopPropagation?: boolean;
}) {
  const pins = useUIStore((state) => state.messageActionPins[mode]);
  const { bar, pinned, more } = useMemo(() => {
    const { bar: pinned, more } = splitMessageActions(mode, items, pins);
    const extra = alwaysOnBar && !pins.includes(alwaysOnBar) ? more.filter((item) => item.id === alwaysOnBar) : [];
    return { bar: [...pinned, ...extra], pinned, more };
  }, [alwaysOnBar, items, mode, pins]);
  return (
    <>
      {bar.map((item) => (
        <Fragment key={item.id}>{item.node}</Fragment>
      ))}
      {items.length > 0 && (
        <MessageMoreActions
          mode={mode}
          pins={pins}
          pinned={pinned}
          more={more}
          align={align}
          stopPropagation={stopPropagation}
        />
      )}
    </>
  );
}

function MessageMoreActions({
  mode,
  pins,
  pinned,
  more,
  align,
  stopPropagation,
}: {
  mode: MessageActionMode;
  pins: string[];
  pinned: MessageActionItem[];
  more: MessageActionItem[];
  align: "left" | "right";
  stopPropagation?: boolean;
}) {
  const { t } = useTranslation();
  const setPins = useUIStore((state) => state.setMessageActionPins);
  const [open, setOpen] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const row = useMemo(() => ({ onActivate: () => setOpen(false) }), []);
  const label = t("chat.message.actions.more");
  const shown = pinned.map((item) => item.id);
  const nameOf = (id: string) => t(`chat.message.actions.names.${id}`);
  const move = (id: string, to: number) => setPins(mode, reorderMessageActionPins(pins, shown, id, to));
  // A pin or a keyboard move re-renders the row (between sections, or to a new place), which can drop focus; put it
  // back on the same control of that action, scrolled into view inside the panel (an unpin can land below its fold).
  const refocus = (id: string, control: "grip" | "pin") =>
    requestAnimationFrame(() => {
      const target = listRef.current?.querySelector<HTMLElement>(
        `[data-message-action-id="${id}"] [data-message-action-${control}]`,
      );
      target?.scrollIntoView({ block: "nearest" });
      target?.focus({ preventScroll: true });
    });
  // Opening More moves focus to its first action, as the other message popups do (useMessageActionMenu), so the
  // keyboard reaches the portaled panel next.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const { startTouchDrag, startMouseDrag } = useTouchFolderDrag({
    onActivate: setDraggingId,
    onCancel: () => setDraggingId(null),
    onDrop: (id, x, y) => {
      setDraggingId(null);
      const to = getTouchReorderDropIndex({
        x,
        y,
        itemSelector: ROW_SELECTOR,
        rootSelector: "[data-message-action-pinned]",
        itemCount: shown.length,
      });
      if (to !== null) move(id, to);
    },
  });

  const renderRow = (item: MessageActionItem, at: number | null) => {
    const isPinned = at !== null;
    const name = nameOf(item.id);
    const startDrag = (event: ReactMouseEvent<HTMLElement> | ReactTouchEvent<HTMLElement>) => {
      const options = {
        allowInteractiveTarget: true,
        sourceElement: event.currentTarget.closest<HTMLElement>(ROW_SELECTOR),
      };
      if ("touches" in event) startTouchDrag(event, item.id, options);
      else startMouseDrag(event, item.id, options);
    };
    return (
      <div
        key={item.id}
        data-message-action-id={item.id}
        data-touch-reorder-item={isPinned ? "message-action" : undefined}
        data-touch-reorder-index={isPinned ? at : undefined}
        className={cn("flex items-center gap-0.5", draggingId === item.id && "opacity-40")}
      >
        <div className="min-w-0 flex-1">{item.node}</div>
        {isPinned && (
          <button
            type="button"
            aria-label={t("chat.message.actions.reorder", { name })}
            title={t("chat.message.actions.reorderHint")}
            data-message-action-grip
            // Its touch is the drag, not the phone sheet's pull-to-close.
            data-sheet-gesture
            className={cn(ROW_TOOL_CLASS, "touch-none cursor-grab active:cursor-grabbing")}
            onMouseDown={startDrag}
            onTouchStart={startDrag}
            onKeyDown={(event) => {
              // Alt, as on the Home tab grip: plain arrows move between rows.
              if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
              event.preventDefault();
              event.stopPropagation();
              move(item.id, event.key === "ArrowUp" ? at - 1 : at + 2);
              refocus(item.id, "grip");
            }}
          >
            <GripVertical size="0.875rem" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          aria-pressed={isPinned}
          aria-label={t(isPinned ? "chat.message.actions.unpin" : "chat.message.actions.pin", { name })}
          title={t(isPinned ? "chat.message.actions.unpin" : "chat.message.actions.pin", { name })}
          data-message-action-pin
          onClick={() => {
            setPins(mode, toggleMessageActionPin(pins, item.id));
            refocus(item.id, "pin");
          }}
          className={cn(ROW_TOOL_CLASS, isPinned && "text-[var(--marinara-chat-chrome-button-text-active)]")}
        >
          <Pin size="0.875rem" aria-hidden="true" className={isPinned ? "fill-current" : undefined} />
        </button>
      </div>
    );
  };

  const heading = (text: string) => (
    <p className="px-2.5 pb-1 pt-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--marinara-chat-message-action-text)]">
      {text}
    </p>
  );

  return (
    <>
      <MessageActionButton
        buttonRef={buttonRef}
        icon={<MoreHorizontal size={MESSAGE_ACTION_ICON_SIZE} />}
        onClick={() => setOpen((value) => !value)}
        title={label}
        ariaPressed={open}
        hasPopup
        stopPropagation={stopPropagation}
      />
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={buttonRef}
        side="top"
        align={align === "right" ? "end" : "start"}
        gap={7}
        // Under the popups its rows open (marks, emoji picker: 9999; Popover: 10001), so they cover it.
        zIndex={9998}
        role="dialog"
        aria-label={label}
        className="marinara-chat-popover mari-chat-style-surface mari-chat-action-panel max-h-[min(26rem,70dvh)] w-[min(19rem,calc(100vw-1rem))] rounded-xl border-[var(--marinara-chat-chrome-panel-border)] bg-[var(--marinara-chat-chrome-panel-bg)] text-[var(--foreground)]"
        scrollClassName="overscroll-contain p-1.5"
      >
        <div ref={listRef} data-component="MessageActionBar.More" onClick={(event) => event.stopPropagation()}>
          <MessageActionRowContext.Provider value={row}>
            {pinned.length > 0 && (
              <section data-message-action-pinned>
                {heading(t("chat.message.actions.onBar"))}
                {pinned.map((item, at) => renderRow(item, at))}
              </section>
            )}
            {more.length > 0 && (
              <section
                data-message-action-more
                className={cn(
                  pinned.length > 0 && "mt-1 border-t border-[var(--marinara-chat-chrome-panel-divider)] pt-1",
                )}
              >
                {heading(t("chat.message.actions.inMore"))}
                {more.map((item) => renderRow(item, null))}
              </section>
            )}
          </MessageActionRowContext.Provider>
        </div>
      </Popover>
    </>
  );
}
