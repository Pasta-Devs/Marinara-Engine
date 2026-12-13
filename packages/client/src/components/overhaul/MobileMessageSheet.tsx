// ──────────────────────────────────────────────
// UI overhaul, phones and tablets: long-press a message
//
// Messages show no action row on phones. Holding a message opens this sheet:
// Regenerate, Edit, Copy and Branch as big buttons, the swipes, then every
// other action as labelled rows (the same buttons the desktop More menu lists).
// Pulling the sheet down, tapping outside or Escape closes it.
// ──────────────────────────────────────────────
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronLeft, ChevronRight, Copy, GitBranch, List, Pencil, RefreshCw } from "lucide-react";
import type { MessageSwipe } from "@marinara-engine/shared";
import { api } from "../../lib/api-client";
import { chatKeys } from "../../hooks/use-chats";
import { cn } from "../../lib/utils";
import { useLocalizedUiText } from "../../localization/use-localized-ui-text";
import { closeAfterAction } from "./RpMessageFooter";
import { isKeyboardContextMenu } from "../../hooks/use-menu-keyboard";
import { useOverlayFocus } from "../../hooks/use-overlay-focus";
import { useBackDismiss } from "../../hooks/use-back-dismiss";
import { loadOverhaulStyles, overhaulStylesReady } from "../../lib/overhaul-styles";
import { markHoldTipSeen } from "../../lib/walkthroughs";
import { useOverhaulStore } from "../../stores/overhaul.store";
import { useTranslation as useUiTranslation } from "react-i18next";

// Close to the system long-press: a thumb resting before a scroll must not open the sheet (panel IR9).
const LONG_PRESS_MS = 550;

/** Fired when a hold opens a message's sheet. */
export const MESSAGE_HOLD_EVENT = "marinara:message-hold";

/** Where the last long-press happened; the desktop layout on a touch tablet opens the menu there. */
let lastPressPoint: { x: number; y: number } | null = null;
const MOVE_TOLERANCE_PX = 10;

/**
 * Long-press on touch (and right-click / the context-menu key elsewhere) calls `onLongPress`.
 * Spread the returned handlers on the message's root element. The click that follows a finger
 * hold is swallowed so it does not also run the tap handler; a right-click or a key has no such click.
 */
/** One hidden hint every held message points at (aria-describedby), so VoiceOver and TalkBack say how to reach the
 * actions on older messages too, not only on the newest reply with its ⋯ button (QC panel, a11y leftover). */
const MESSAGE_HOLD_HINT_ID = "mari-message-hold-hint";

function useMessageHoldHint(enabled: boolean) {
  const { t } = useUiTranslation();
  const text = t("chat.message.holdHint");
  useEffect(() => {
    if (!enabled || typeof document === "undefined") return;
    let hint = document.getElementById(MESSAGE_HOLD_HINT_ID);
    if (!hint) {
      hint = document.createElement("span");
      hint.id = MESSAGE_HOLD_HINT_ID;
      hint.hidden = true;
      document.body.appendChild(hint);
    }
    hint.textContent = text;
  }, [enabled, text]);
}

export function useLongPress(onLongPress: () => void, enabled: boolean) {
  useMessageHoldHint(enabled);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  }, []);
  useEffect(() => clear, [clear]);
  const fire = useCallback(() => {
    clear();
    window.getSelection()?.removeAllRanges();
    navigator.vibrate?.(8);
    onLongPress();
    // The first hold is what the one-time hold tip teaches: it has done its job (MOB3).
    window.dispatchEvent(new Event(MESSAGE_HOLD_EVENT));
  }, [clear, onLongPress]);
  if (!enabled) return {};
  return {
    "data-ovm-longpress": "true",
    // A11Y20: the phone layout also runs on a laptop at 200% zoom or in a narrow window, where the message
    // actions are only behind this hold. There the message is a Tab stop, and Enter (or Shift+F10 and the menu
    // key, through onContextMenu below) opens the same sheet. Real phones never show the focus ring.
    tabIndex: 0,
    // A named stop (aria-label at the call site, "Message from …"), not an unnamed generic div (QC Nov 22 K19).
    role: "group",
    "aria-keyshortcuts": "Enter Space Shift+F10",
    "aria-describedby": MESSAGE_HOLD_HINT_ID,
    onKeyDown: (event: React.KeyboardEvent) => {
      if ((event.key !== "Enter" && event.key !== " ") || event.target !== event.currentTarget) return;
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      lastPressPoint = { x: rect.left + 24, y: rect.top + 24 };
      fire();
    },
    onPointerDown: (event: React.PointerEvent) => {
      fired.current = false;
      if (event.pointerType === "mouse") return;
      const target = event.target as HTMLElement;
      if (target.closest("button, a, input, textarea, select, [contenteditable='true']")) return;
      start.current = { x: event.clientX, y: event.clientY };
      lastPressPoint = start.current;
      // The sheet needs the phone stylesheet (a tablet's desktop layout only preloads it): fetch it while the
      // finger is still down, so the sheet shows as the hold ends instead of after the download (p2-20).
      if (!overhaulStylesReady("mobile")) void loadOverhaulStyles("mobile");
      timer.current = setTimeout(() => {
        // Only a finger hold is followed by a click (on release), which must not also run the tap handler.
        fired.current = true;
        fire();
      }, LONG_PRESS_MS);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (!start.current) return;
      if (
        Math.abs(event.clientX - start.current.x) > MOVE_TOLERANCE_PX ||
        Math.abs(event.clientY - start.current.y) > MOVE_TOLERANCE_PX
      )
        clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onContextMenu: (event: React.MouseEvent) => {
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, [contenteditable='true']")) return;
      event.preventDefault();
      // The context-menu key (or Shift+F10) has no pointer, so it gets the sheet.
      if (isKeyboardContextMenu(event)) {
        lastPressPoint = null;
        fire();
        return;
      }
      // The browser's own long-press menu event, after the hold timer already opened the sheet.
      if (fired.current) return;
      // A right-click (iPad trackpad or mouse) opens the menu at the pointer, never at an older finger spot.
      lastPressPoint = event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : null;
      fire();
    },
    onClickCapture: (event: React.MouseEvent) => {
      if (!fired.current) return;
      fired.current = false;
      // The sheet is a portal, so its clicks bubble here through React: a tap on its buttons is never the
      // hold's release (m2 H1: the first tap in the sheet did nothing).
      if (!event.currentTarget.contains(event.target as Node)) return;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}

function SwipeRows({
  chatId,
  messageId,
  activeIndex,
  count,
  onPick,
}: {
  chatId: string;
  messageId: string;
  activeIndex: number;
  count: number;
  onPick: (index: number) => void;
}) {
  const { t: localizeUi } = useUiTranslation();
  const { data } = useQuery({
    // Keyed by how many swipes the message has, so a swipe added a moment ago is never missing from the list.
    queryKey: [...chatKeys.all, "swipes", messageId, count],
    queryFn: () => api.get<MessageSwipe[]>(`/chats/${chatId}/messages/${messageId}/swipes`),
    staleTime: 10_000,
    // While the list with the new swipe loads, the one from before stays up instead of blank rows.
    placeholderData: (previous) => previous,
  });
  const rows = data?.length ? [...data].sort((a, b) => a.index - b.index) : null;
  return (
    <div className="ov-rpf-swipes" role="listbox" aria-label={localizeUi("ui.overhaul.swiperows.swipes")}>
      {(rows ?? Array.from({ length: count }, (_, index) => ({ index, content: "" }))).map((row) => (
        <button
          key={row.index}
          type="button"
          role="option"
          aria-selected={row.index === activeIndex}
          className={cn("ov-rpf-swipe", row.index === activeIndex && "is-on")}
          onClick={() => onPick(row.index)}
        >
          <span className="ov-rpf-swipe__n">{row.index + 1}</span>
          <span className="ov-rpf-swipe__t">
            {row.content
              ? row.content
                  .replace(/[*_~`]+/g, "")
                  .replace(/\s+/g, " ")
                  .slice(0, 140)
              : "…"}
          </span>
        </button>
      ))}
    </div>
  );
}

type MessageSheetProps = Parameters<typeof MessageSheet>[0];

/**
 * The sheet's styles are in the phone stylesheet. A tablet held sideways draws the desktop layout, which only
 * preloads that stylesheet in the background, so a hold right after opening the app waited for it unstyled
 * (an invisible menu at the end of the page). Show the sheet once the stylesheet is in.
 */
export function OvMobileMessageSheet(props: MessageSheetProps) {
  const [styled, setStyled] = useState(() => overhaulStylesReady("mobile"));
  useEffect(() => {
    if (styled) return;
    let live = true;
    void loadOverhaulStyles("mobile").then(() => {
      if (live) setStyled(true);
    });
    return () => {
      live = false;
    };
  }, [styled]);
  return styled ? <MessageSheet {...props} /> : null;
}

function MessageSheet({
  chatId,
  messageId,
  swipeIndex,
  swipeCount,
  onSetSwipe,
  onCreateSwipe,
  copied,
  onRegenerate,
  onEdit,
  onCopy,
  onBranch,
  more,
  top,
  onClose,
}: {
  /** Shown above the big buttons (Convo: quick reactions). */
  top?: ReactNode;
  chatId: string;
  messageId: string;
  swipeIndex: number;
  swipeCount: number;
  onSetSwipe?: (index: number) => void;
  onCreateSwipe?: () => void;
  copied: boolean;
  onRegenerate?: () => void;
  onEdit?: () => void;
  onCopy: () => void;
  onBranch?: () => void;
  /** Every other action (the upstream action buttons), shown as labelled rows. */
  more: ReactNode;
  onClose: () => void;
}) {
  const localize = useLocalizedUiText();
  const sheetRef = useRef<HTMLDivElement | null>(null);
  // Desktop layout (a tablet in landscape): a menu beside the finger instead of a bottom sheet.
  const [popover] = useState(() => document.documentElement.dataset.overhaul === "on" && lastPressPoint !== null);
  const [anchor] = useState(() => lastPressPoint);
  // The spot is used once: the next sheet starts from its own press.
  useEffect(() => {
    lastPressPoint = null;
  }, []);
  // While it is open the sheet covers the chat, so first-run tips wait. However it was opened (a hold or the ⋯
  // button), you have found the message actions: the "Hold a message" tip has done its job (QC panel 4 #11).
  useEffect(() => {
    const { changeMessageSheetOpen } = useOverhaulStore.getState();
    changeMessageSheetOpen(1);
    markHoldTipSeen();
    window.dispatchEvent(new Event(MESSAGE_HOLD_EVENT));
    return () => changeMessageSheetOpen(-1);
  }, []);
  const [popoverPos, setPopoverPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!popover || !anchor || !sheetRef.current) return;
    const { offsetWidth: w, offsetHeight: h } = sheetRef.current;
    const margin = 12;
    const left = anchor.x + 16 + w <= window.innerWidth - margin ? anchor.x + 16 : Math.max(margin, anchor.x - 16 - w);
    const top = Math.min(Math.max(margin, anchor.y - 24), window.innerHeight - h - margin);
    setPopoverPos({ left, top: Math.max(margin, top) });
  }, [popover, anchor]);
  const [swipeListOpen, setSwipeListOpen] = useState(false);
  const [dragY, setDragY] = useState(0);
  const drag = useRef<{ y: number; startScroll: number } | null>(null);
  const count = Math.max(1, swipeCount);
  const showSwipes = Boolean(onSetSwipe) && (swipeCount > 1 || Boolean(onCreateSwipe));

  // Focus moves into the sheet, Tab stays in it, Escape closes it and focus goes back to the message (A11Y20).
  useOverlayFocus(sheetRef, { onEscape: onClose });
  // Back (Safari's swipe, Android's button) closes the sheet, not the chat under it.
  useBackDismiss(true, onClose);

  const run = (action?: () => void) => () => {
    onClose();
    action?.();
  };

  return createPortal(
    <>
      {/* data-game-skip-bg-nav: in Game mode a tap outside closes the sheet without also stepping the narration. */}
      <div className="ovm-sheet-scrim" aria-hidden="true" data-game-skip-bg-nav="true" onClick={onClose} />
      <div
        ref={sheetRef}
        className={cn("ovm-sheet", popover && "is-popover")}
        role="dialog"
        aria-modal="true"
        aria-label={localize("Message actions")}
        style={
          popover
            ? popoverPos
              ? { left: popoverPos.left, top: popoverPos.top }
              : { visibility: "hidden" }
            : dragY
              ? { transform: `translateY(${dragY}px)`, transition: "none" }
              : undefined
        }
        onPointerDown={(event) => {
          if (event.pointerType === "mouse" || popover) return;
          if ((sheetRef.current?.scrollTop ?? 0) > 0) return;
          drag.current = { y: event.clientY, startScroll: sheetRef.current?.scrollTop ?? 0 };
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          setDragY(Math.max(0, event.clientY - drag.current.y));
        }}
        onPointerUp={() => {
          if (!drag.current) return;
          const height = sheetRef.current?.offsetHeight ?? 400;
          drag.current = null;
          if (dragY > height * 0.25) onClose();
          else setDragY(0);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragY(0);
        }}
      >
        {popover ? null : <div className="ovm-sheet__handle" aria-hidden="true" />}
        {top ? (
          <div className="ovm-sheet__top" onClickCapture={closeAfterAction(onClose)}>
            {top}
          </div>
        ) : null}
        <div className="ovm-sheet__quick">
          <button type="button" onClick={run(onRegenerate)} disabled={!onRegenerate}>
            <RefreshCw size={22} />
            {localize("Regenerate")}
          </button>
          <button type="button" onClick={run(onEdit)} disabled={!onEdit}>
            <Pencil size={22} />
            {localize("Edit")}
          </button>
          <button
            type="button"
            onClick={run(() => {
              onCopy();
              // The sheet closes at once, so say it worked.
              toast.success(localize("Copied"), { duration: 1500 });
            })}
          >
            {copied ? <Check size={22} /> : <Copy size={22} />}
            {localize("Copy")}
          </button>
          <button type="button" onClick={run(onBranch)} disabled={!onBranch}>
            <GitBranch size={22} />
            {localize("Branch from here")}
          </button>
        </div>
        {showSwipes ? (
          <div className="ovm-sheet__group">
            <div className="ovm-sheet__swipes">
              <span>{localize("Swipes")}</span>
              <button
                type="button"
                aria-label={localize("Previous swipe")}
                disabled={swipeIndex <= 0}
                onClick={() => onSetSwipe?.(swipeIndex - 1)}
              >
                <ChevronLeft size={20} />
              </button>
              <small>
                {swipeIndex + 1} / {count}
              </small>
              <button
                type="button"
                aria-label={localize(swipeIndex < count - 1 ? "Next swipe" : "Generate another swipe")}
                disabled={swipeIndex >= count - 1 && !onCreateSwipe}
                onClick={() => {
                  if (swipeIndex < count - 1) onSetSwipe?.(swipeIndex + 1);
                  else run(onCreateSwipe)();
                }}
              >
                <ChevronRight size={20} />
              </button>
              <button
                type="button"
                className={cn(swipeListOpen && "is-on")}
                aria-label={localize("Show all swipes")}
                aria-expanded={swipeListOpen}
                onClick={() => setSwipeListOpen((open) => !open)}
              >
                <List size={20} />
              </button>
            </div>
            {swipeListOpen ? (
              <SwipeRows
                chatId={chatId}
                messageId={messageId}
                activeIndex={swipeIndex}
                count={count}
                onPick={(index) => {
                  onClose();
                  if (index !== swipeIndex) onSetSwipe?.(index);
                }}
              />
            ) : null}
          </div>
        ) : null}
        <div className="ovm-sheet__group ovm-sheet__more ov-rpf-menu" onClickCapture={closeAfterAction(onClose)}>
          {more}
        </div>
        {/* The handle and the scrim are hidden from screen readers, so VoiceOver needs a way out of the sheet
            (QC panel 3 p7-07). Out of sight until the keyboard lands on it. */}
        <button type="button" className="sr-only focus-visible:not-sr-only ovm-sheet__close" onClick={onClose}>
          {localize("Close")}
        </button>
      </div>
    </>,
    document.body,
  );
}
