import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { cn } from "../../lib/utils";
import { useDismiss } from "../../hooks/use-dismiss";
import { translate } from "../../localization/i18n";

export const MESSAGE_ACTION_ICON_SIZE = "1em";

/** The look of a message action button, for buttons drawn elsewhere that sit in the same row (the bookmark). */
export const MESSAGE_ACTION_BUTTON_CLASS = cn(
  "mari-chat-style-control mari-chat-message-action [-webkit-tap-highlight-color:transparent] inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md p-0 text-base leading-none transition-colors md:transition-all md:active:scale-90 max-md:h-8 max-md:w-7 max-md:max-w-full max-md:text-sm max-md:active:bg-[var(--marinara-chat-message-action-bg-hover)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-30",
  "text-[var(--marinara-chat-message-action-text)] [@media(pointer:fine)]:hover:bg-[var(--marinara-chat-message-action-bg-hover)] [@media(pointer:fine)]:hover:text-[var(--marinara-chat-message-action-text-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--marinara-chat-chrome-focus-ring)]",
);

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
  opensMenu,
  hasPopup,
  shortcut,
  keepMenuOpen,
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
  opensMenu?: boolean;
  /** Opens a chooser of its own (not the message's More menu). */
  hasPopup?: boolean;
  /** Its key (buttonShortcut): named in the tooltip and in aria-keyshortcuts, not in the button's name. */
  shortcut?: { label: string; aria: string };
  /** In a message's More menu: pressing it swaps the menu for a panel of its own, so the menu must not close. */
  keepMenuOpen?: boolean;
}) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={(event) => {
        if (stopPropagation) event.stopPropagation();
        onClick();
      }}
      title={shortcut ? translate("shortcuts.withKeys", { label: title, keys: shortcut.label }) : title}
      aria-label={title}
      aria-keyshortcuts={shortcut?.aria}
      aria-pressed={ariaPressed}
      aria-haspopup={opensMenu || hasPopup ? "menu" : undefined}
      data-message-more={opensMenu ? "" : undefined}
      data-message-thinking-action={thinkingAction || undefined}
      data-ovm-keep-open={keepMenuOpen ? "" : undefined}
      disabled={disabled}
      tabIndex={tabIndex}
      className={cn(MESSAGE_ACTION_BUTTON_CLASS, className)}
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
