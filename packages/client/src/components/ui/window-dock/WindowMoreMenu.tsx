// ──────────────────────────────────────────────
// A window's ⋯ menu: every title bar button in one place
//
// On a computer a chat window's title bar shows only its name, ⋯ and X (a docked window: its tab and ⋯). The ⋯ opens
// a short list with the window's own buttons (a tracker's re-run, lock and edit, State Editor, Pop out, Put back...),
// the dock choices, Pin and Lock. The window's buttons are rendered here as they are, each named by its aria-label
// (CSS shows it beside the icon), so they keep their state and behaviour.
// ──────────────────────────────────────────────
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Lock, MoreHorizontal, Pin, Unlock } from "lucide-react";
import { useEngineTranslation } from "../../../localization/use-engine-translation";
import { cn } from "../../../lib/utils";
import { useDockMenuItems } from "./WindowDock";

function menuButtons(menu: HTMLElement | null) {
  return menu
    ? [...menu.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")].filter(
        (button) => button.getClientRects().length > 0,
      )
    : [];
}

export function WindowMoreMenu({
  windowId,
  windowName,
  tools,
  frame,
  docked,
  dockable,
}: {
  windowId: string;
  windowName: string;
  /** The window's own buttons. */
  tools?: ReactNode;
  /** Pin and Lock, when the window moves and resizes (not docked). */
  frame?: { pinned: boolean; locked: boolean; onTogglePin: () => void; onToggleLock: () => void };
  docked: boolean;
  /** Dock choices: docking is on here. */
  dockable: boolean;
}) {
  const { t } = useEngineTranslation();
  const dockItems = useDockMenuItems();
  const [open, setOpen] = useState<null | { keyboard: boolean; style: CSSProperties }>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();

  const close = (refocus: boolean) => {
    setOpen(null);
    if (refocus) requestAnimationFrame(() => buttonRef.current?.focus());
  };

  useEffect(() => {
    if (!open) return;
    if (open.keyboard) requestAnimationFrame(() => menuButtons(menuRef.current)[0]?.focus());
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (menuRef.current?.contains(target) || buttonRef.current?.contains(target))) return;
      setOpen(null);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = menuButtons(menuRef.current);
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      buttons[(index + step + buttons.length) % buttons.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      buttons[event.key === "Home" ? 0 : buttons.length - 1]?.focus();
    } else if (event.key === "Tab") {
      close(false);
    }
  };

  // Close is the X beside ⋯ (or the tab's ×), so the dock list leaves it out.
  const dockChoices = dockable ? dockItems(windowId).filter((item) => item.label !== t("window.dock.close")) : [];
  const label = t("window.dock.more", { name: windowName });

  return (
    <span className="mari-window-more relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        data-window-control="more"
        aria-haspopup="menu"
        aria-expanded={!!open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        title={label}
        className="mari-window__control"
        onClick={(event) => {
          if (open) return setOpen(null);
          // Drawn on the page, not in the window (a short window would clip it), at the button, in the window's font.
          const rect = event.currentTarget.getBoundingClientRect();
          const top = rect.bottom + 4;
          setOpen({
            keyboard: event.detail === 0,
            style: {
              top,
              right: Math.max(8, window.innerWidth - rect.right),
              maxHeight: Math.max(160, window.innerHeight - top - 8),
              fontFamily: getComputedStyle(event.currentTarget).fontFamily,
            },
          });
        }}
      >
        <MoreHorizontal size="1rem" />
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label={label}
              data-docked={docked ? "true" : undefined}
              className="mari-window-more__menu"
              style={open.style}
              onKeyDown={onMenuKeyDown}
              // A choice closes the menu after it runs (a toggle shows its new state next time).
              onClick={(event) => {
                if ((event.target as Element).closest("button")) requestAnimationFrame(() => close(false));
              }}
            >
              {tools ? <div className="mari-window-more__tools">{tools}</div> : null}
              {dockChoices.length ? (
                <div className="mari-window-more__group">
                  {dockChoices.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      role="menuitem"
                      className="mari-window-more__item"
                      disabled={item.disabled}
                      onClick={item.onSelect}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {frame ? (
                <div className="mari-window-more__group">
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={frame.pinned}
                    title={t(frame.pinned ? "window.controls.unpinHint" : "window.controls.pinHint")}
                    className="mari-window-more__item"
                    onClick={frame.onTogglePin}
                  >
                    <Pin size="0.875rem" fill={frame.pinned ? "currentColor" : "none"} />
                    <span>{t("window.controls.pin")}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={frame.locked}
                    title={t(frame.locked ? "window.controls.unlockHint" : "window.controls.lockHint")}
                    className={cn("mari-window-more__item")}
                    onClick={frame.onToggleLock}
                  >
                    {frame.locked ? <Lock size="0.875rem" /> : <Unlock size="0.875rem" />}
                    <span>{t("window.controls.lock")}</span>
                  </button>
                </div>
              ) : null}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
