// ──────────────────────────────────────────────
// Top bar dock: phone slots in the top bar for chat buttons
//
// The top bar keeps two empty slots on phones: one in the middle (World State)
// and one beside the menu button (Chat Settings). A chat button whose
// Appearance setting is on renders itself into its slot with a portal, instead
// of floating over the chat. Desktop and tablet never show the slots.
// ──────────────────────────────────────────────
import { forwardRef, useLayoutEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { cn } from "../../lib/utils";

export type TopBarDockSlot = "center" | "actions";

const SLOT_IDS: Record<TopBarDockSlot, string> = {
  center: "topbar-dock-center",
  actions: "topbar-dock-actions",
};

export const TOPBAR_COARSE_TARGET_CLASS = "[@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11";
export const TOPBAR_BUTTON_CLASS = `mari-topbar-action relative flex h-8 w-8 items-center justify-center rounded-lg p-0 transition-all hover:bg-[var(--accent)] active:scale-95 ${TOPBAR_COARSE_TARGET_CLASS}`;
export const TOPBAR_ACTIVE_BUTTON_CLASS = "bg-[var(--accent)] shadow-sm";
export const TOPBAR_ACCENT_ICON_CLASS = "mari-topbar-accent-icon mari-accent-animated";

/** An empty slot the top bar renders; it collapses while nothing is docked and never shows from 768px up. */
export function TopBarDockHost({ slot, className }: { slot: TopBarDockSlot; className?: string }) {
  return (
    <div
      id={SLOT_IDS[slot]}
      data-component={`TopBar.Dock.${slot}`}
      className={cn("items-center empty:hidden md:hidden", className)}
    />
  );
}

/** The slot's element while `enabled` and the chat shows, else null. The top bar mounts before any chat, so the slot
 *  is there. On a phone the chat stays mounted under panels and editors, and AppShell drops data-chat-surface-active
 *  while one covers it: the button then goes back into the chat, where globals.css hides the chat's buttons and windows
 *  until it shows again. Docked, it would stay in the bar and open its window behind the panel (#10645). */
export function useTopBarDockHost(slot: TopBarDockSlot, enabled: boolean) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const element = enabled ? document.getElementById(SLOT_IDS[slot]) : null;
    const shell = element?.closest('[data-component="AppShell"]');
    if (!element || !shell) {
      setHost(element);
      return;
    }
    const read = () => setHost(shell.getAttribute("data-chat-surface-active") === "true" ? element : null);
    read();
    const observer = new MutationObserver(read);
    observer.observe(shell, { attributes: true, attributeFilter: ["data-chat-surface-active"] });
    return () => observer.disconnect();
  }, [enabled, slot]);
  return host;
}

/** A chat button as it looks in the top bar, like the menu button beside it. */
export const TopBarDockButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { dock: string; open?: boolean; children: ReactNode }
>(function TopBarDockButton({ dock, open = false, className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      data-topbar-dock={dock}
      aria-expanded={open}
      // Its press is a tap, not the top bar's pull gesture.
      data-topbar-pull-control=""
      className={cn(
        TOPBAR_BUTTON_CLASS,
        // As the menu button beside it.
        open
          ? TOPBAR_ACTIVE_BUTTON_CLASS
          : "text-[var(--muted-foreground)] hover:text-[var(--marinara-chat-chrome-button-text-hover)]",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});
