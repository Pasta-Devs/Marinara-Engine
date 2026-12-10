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

/** The slot's element while `enabled`, else null. The top bar mounts before any chat, so the slot is there. */
export function useTopBarDockHost(slot: TopBarDockSlot, enabled: boolean) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setHost(enabled ? document.getElementById(SLOT_IDS[slot]) : null);
  }, [enabled, slot]);
  return host;
}

/** A chat button as it looks in the top bar. `wide` lets a banner (World State) set its width. */
export const TopBarDockButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { dock: string; open?: boolean; wide?: boolean; children: ReactNode }
>(function TopBarDockButton({ dock, open = false, wide = false, className, children, ...props }, ref) {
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
        wide && "w-auto min-w-8 max-w-full gap-1 overflow-hidden px-2 [@media(pointer:coarse)]:w-auto",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});
