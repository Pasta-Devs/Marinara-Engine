import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { cn } from "../../lib/utils";
import { useDismiss } from "../../hooks/use-dismiss";

export const MESSAGE_ACTION_ICON_SIZE = "1em";

/**
 * Set by the More menu around each action it lists: the action's button draws as a labelled row instead of an icon,
 * and an action that runs straight away closes the menu. One that opens its own popup (`hasPopup`) keeps it open, so
 * the popup can anchor to the row.
 */
export const MessageActionRowContext = createContext<{ onActivate: () => void } | null>(null);

export function MessageActionButton({
  icon,
  onClick,
  title,
  className,
  disabled,
  ariaPressed,
  thinkingAction,
  tabIndex,
  buttonRef,
  stopPropagation,
  hasPopup,
}: {
  icon: ReactNode;
  onClick: () => void;
  title: string;
  className?: string;
  disabled?: boolean;
  ariaPressed?: boolean;
  thinkingAction?: boolean;
  tabIndex?: number;
  buttonRef?: Ref<HTMLButtonElement>;
  stopPropagation?: boolean;
  /** Opens a popup of its own (a picker, a menu) rather than acting at once. */
  hasPopup?: boolean;
}) {
  const row = useContext(MessageActionRowContext);
  if (row) {
    return (
      <button
        // Only a popup anchors to the row. Another action's ref stays on its bar button (a pinned action shows in
        // both places), so focus can still return there when a window it opened closes.
        ref={hasPopup ? buttonRef : undefined}
        type="button"
        onClick={(event) => {
          if (stopPropagation) event.stopPropagation();
          onClick();
          if (!hasPopup) row.onActivate();
        }}
        aria-pressed={ariaPressed}
        aria-haspopup={hasPopup || undefined}
        data-message-thinking-action={thinkingAction || undefined}
        disabled={disabled}
        tabIndex={tabIndex}
        className={cn(
          "mari-chat-message-action-row flex min-h-10 w-full min-w-0 items-center gap-3 rounded-lg px-2.5 py-1.5 text-left text-sm leading-snug transition-colors disabled:pointer-events-none disabled:opacity-40",
          "text-[var(--foreground)] hover:bg-[var(--marinara-chat-chrome-highlight-bg-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
          className,
        )}
      >
        <span
          aria-hidden="true"
          className="flex h-5 w-5 shrink-0 items-center justify-center text-base text-[var(--marinara-chat-message-action-text)]"
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1">{title}</span>
      </button>
    );
  }
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={(event) => {
        if (stopPropagation) event.stopPropagation();
        onClick();
      }}
      title={title}
      aria-label={title}
      aria-pressed={ariaPressed}
      aria-haspopup={hasPopup || undefined}
      data-message-thinking-action={thinkingAction || undefined}
      disabled={disabled}
      tabIndex={tabIndex}
      className={cn(
        "mari-chat-style-control mari-chat-message-action [-webkit-tap-highlight-color:transparent] inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md p-0 text-base leading-none transition-colors md:transition-all md:active:scale-90 max-md:h-8 max-md:w-7 max-md:max-w-full max-md:text-sm max-md:active:bg-[var(--marinara-chat-message-action-bg-hover)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-30",
        "text-[var(--marinara-chat-message-action-text)] [@media(pointer:fine)]:hover:bg-[var(--marinara-chat-message-action-bg-hover)] [@media(pointer:fine)]:hover:text-[var(--marinara-chat-message-action-text-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
        className,
      )}
    >
      {icon}
    </button>
  );
}

export function useMessageActionMenu(align: "left" | "right") {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const button = buttonRef.current;
      const menu = menuRef.current;
      if (!button || !menu) return;
      const rect = button.getBoundingClientRect();
      const viewport = window.visualViewport;
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      const viewportRight = viewportLeft + (viewport?.width ?? window.innerWidth);
      const left = align === "right" ? rect.right - menu.offsetWidth : rect.left;
      setPosition({
        top: Math.max(
          viewportTop + 8,
          Math.min(rect.top - menu.offsetHeight - 7, viewportBottom - menu.offsetHeight - 8),
        ),
        left: Math.max(viewportLeft + 8, Math.min(left, viewportRight - menu.offsetWidth - 8)),
      });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    const observer = new ResizeObserver(update);
    if (menuRef.current) observer.observe(menuRef.current);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [align, open]);
  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [open]);
  // Escape hands focus back to the button; a click elsewhere keeps the focus it moved to.
  useDismiss(
    menuRef,
    open,
    () => {
      setOpen(false);
      const button = buttonRef.current;
      const active = button?.ownerDocument.activeElement;
      if (button && (!active || active === button.ownerDocument.body || menuRef.current?.contains(active))) {
        button.focus({ preventScroll: true });
      }
    },
    { openerRef: buttonRef },
  );
  return { open, setOpen, buttonRef, menuRef, position };
}
