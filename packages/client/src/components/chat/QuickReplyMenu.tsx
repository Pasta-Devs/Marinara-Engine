// ──────────────────────────────────────────────
// Chat: the composer's Quick replies "⋯" (Post only, Guide reply, Impersonate, custom quick replies)
//
// It opens the same menu as the plus button beside it (ComposerMenu): a Popover card above the button on a computer
// or tablet, a bottom sheet on a touch phone, with the shared menu rows. It was a rail of floating pills over the
// messages, unlike every other menu (Dec 12).
// ──────────────────────────────────────────────
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { cn } from "../../lib/utils";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Modal } from "../ui/Modal";
import { handleMenuKeyDown, MenuItems, Popover, type MenuItem } from "../ui/Popover";

export interface QuickReplyAction {
  id: string;
  label: string;
  description: string;
  icon: ReactNode;
  disabled?: boolean;
  disabledReason?: string;
  onSelect: () => void | Promise<void>;
}

interface QuickReplyMenuProps {
  actions: QuickReplyAction[];
  disabled?: boolean;
}

/** A touch phone gets the bottom sheet, as ComposerMenu and ContextMenu do. */
function isTouchPhone(view: Window): boolean {
  return view.matchMedia("(max-width: 639px) and (pointer: coarse)").matches;
}

export function QuickReplyMenu({ actions, disabled = false }: QuickReplyMenuProps) {
  const { t: localizeUi } = useUiTranslation();
  const [open, setOpen] = useState<null | "popover" | "sheet">(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const isDisabled = disabled || actions.length === 0;
  const singleAction = actions.length === 1 ? actions[0] : null;
  // The first action sits nearest the button, as it did on the old rail.
  const visibleActions = actions.slice().reverse();
  const close = useCallback(() => setOpen(null), []);

  // A menu left open when the composer turns busy, or down to one action, closes.
  useEffect(() => {
    if (isDisabled || actions.length <= 1) setOpen(null);
  }, [isDisabled, actions.length]);

  // Opening moves focus to the first row, as the plus menu does, so the arrow keys work at once.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() =>
      listRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const handleSelect = async (action: QuickReplyAction) => {
    if (disabled || action.disabled) return;
    setOpen(null);
    await action.onSelect();
  };

  const formatActionTitle = (action: QuickReplyAction) =>
    action.disabled
      ? `${action.label}: ${action.disabledReason ?? action.description}`
      : `${action.label}: ${action.description}`;

  if (singleAction) {
    const singleDisabled = disabled || singleAction.disabled;
    return (
      <button
        type="button"
        onClick={() => void handleSelect(singleAction)}
        disabled={singleDisabled}
        aria-label={localizeUi("ui.chat.quickreplymenu.value1Value2", {
          value1: singleAction.label,
          value2: singleAction.description,
        })}
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all duration-200 focus-visible:ring-2 focus-visible:ring-foreground/20 sm:h-8 sm:w-8",
          !singleDisabled
            ? "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70 active:scale-90"
            : "cursor-not-allowed text-foreground/20",
        )}
        title={formatActionTitle(singleAction)}
      >
        {singleAction.icon}
      </button>
    );
  }

  const label = localizeUi("settings.quickReplies.label");
  const sheet = open === "sheet";
  // A touch screen never sees a hover title, so a row that can't run says why on its second line.
  const items: MenuItem[] = visibleActions.map((action) => ({
    label: action.label,
    hint: action.disabled ? (action.disabledReason ?? action.description) : action.description,
    icon: action.icon,
    disabled: disabled || action.disabled,
    onSelect: () => void handleSelect(action),
  }));
  const list = (
    <div
      ref={listRef}
      role="menu"
      aria-label={label}
      data-chat-input-popup="quick-reply"
      data-quick-reply-menu={sheet ? "sheet" : "popover"}
      onKeyDown={handleMenuKeyDown}
    >
      <p
        aria-hidden="true"
        className="px-2.5 pb-1 pt-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-[var(--marinara-chat-message-action-text)]"
      >
        {label}
      </p>
      <MenuItems items={items} onClose={close} sheet={sheet} />
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={(event) => {
          const view = event.currentTarget.ownerDocument.defaultView ?? window;
          setOpen((current) => (current ? null : isTouchPhone(view) ? "sheet" : "popover"));
        }}
        disabled={isDisabled}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open !== null}
        className={cn(
          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-all duration-200 focus-visible:ring-2 focus-visible:ring-foreground/20 sm:h-8 sm:w-8",
          open
            ? "bg-foreground/10 text-foreground/75 ring-1 ring-foreground/20"
            : !isDisabled
              ? "text-foreground/40 hover:bg-foreground/10 hover:text-foreground/70 active:scale-90"
              : "text-foreground/20",
        )}
        title={label}
      >
        <MoreHorizontal size="1rem" />
      </button>
      <Popover
        open={open === "popover"}
        onClose={close}
        anchorRef={triggerRef}
        side="top"
        align="end"
        gap={7}
        className="mari-chat-style-surface mari-chat-input-popup max-h-[min(36rem,70dvh)] w-[min(19rem,calc(100vw-1rem))] overflow-y-auto overscroll-contain rounded-xl border border-foreground/10 bg-[var(--card)] p-1.5 text-[var(--foreground)] shadow-xl backdrop-blur-xl"
      >
        {list}
      </Popover>
      {sheet && (
        <Modal
          open
          onClose={close}
          title={label}
          hideHeader
          opaque
          chatFloatingPanel
          restoreFocusRef={triggerRef}
          dataComponent="QuickReplyMenu.Sheet"
          contentClassName="!px-2 !pt-0 !pb-2"
        >
          {list}
        </Modal>
      )}
    </>
  );
}
