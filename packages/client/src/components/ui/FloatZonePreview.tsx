import type { Ref } from "react";
import { cn } from "../../lib/utils";
import type { FloatRect } from "../../lib/snap-dock-layout";

/** How long the outline takes to fade (matches the CSS transition); it stays put meanwhile. */
const PREVIEW_FADE_MS = 120;

function writePreviewRect(preview: HTMLElement, rect: FloatRect) {
  preview.style.setProperty("--mari-snap-zone-left", `${rect.left}px`);
  preview.style.setProperty("--mari-snap-zone-top", `${rect.top}px`);
  preview.style.setProperty("--mari-snap-zone-width", `${rect.width}px`);
  preview.style.setProperty("--mari-snap-zone-height", `${rect.height}px`);
}

/**
 * Moves a FloatZonePreview during a drag (#10004). The outline grows out of the window into the zone, like Windows
 * Snap (CSS transitions it while shown). Leaving the zone, it fades where it is instead of shrinking back across the
 * screen; once faded it rides along with the window, hidden, so the next zone grows out of the window again.
 * Pass the window's own rectangle while no zone is targeted.
 */
export function writeFloatZonePreview(preview: HTMLElement | null, rect: FloatRect, shown: boolean) {
  if (!preview) return;
  if (!shown) {
    if (preview.dataset.shown === "true") {
      preview.dataset.shown = "false";
      preview.dataset.hiddenAt = String(performance.now());
      return;
    }
    if (performance.now() - Number(preview.dataset.hiddenAt ?? 0) < PREVIEW_FADE_MS) return;
  }
  writePreviewRect(preview, rect);
  preview.dataset.shown = shown ? "true" : "false";
}

/**
 * Where a drop at this edge would snap a floating window, drawn while it is held over that edge. Moved by hand with
 * writeFloatZonePreview, never by React state. The fill and outline follow the chat chrome accent
 * (`.mari-snap-zone-preview`, globals.css).
 */
export function FloatZonePreview({ ref, className }: { ref?: Ref<HTMLDivElement>; className?: string }) {
  return <div ref={ref} aria-hidden="true" data-shown="false" className={cn("mari-snap-zone-preview", className)} />;
}

/** The app shell's room for a docked window (AppShell). A dock resize moves it by hand; the store commits on release. */
export function floatDockSpace(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-component="FloatDockSpace"][data-dock-id="${CSS.escape(id)}"]`);
}
