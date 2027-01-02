import { useCallback, useEffect, useState, type MouseEvent as ReactMouseEvent } from "react";
import { useUIStore, type ContextMenuSurface } from "../stores/ui.store";

const TOUCH_ONLY_POINTER_QUERY = "(hover: none) and (pointer: coarse)";
const NATIVE_CONTEXT_SELECTOR =
  "input, textarea, select, [contenteditable=''], [contenteditable='true'], [contenteditable='plaintext-only'], a[href]";

export interface ContextMenuGuardOptions {
  /** Allow opening even when text is currently selected. Default false (yields to native browser Copy/Search). */
  allowSelection?: boolean;
}

function asElement(value: EventTarget | null): Element | null {
  if (!value || typeof value !== "object") return null;
  if ("closest" in value && typeof (value as Element).closest === "function") {
    return value as Element;
  }
  return null;
}

/**
 * Returns true when a `contextmenu` event should fall through to the browser's native menu:
 * - Shift+Right-Click escape hatch
 * - Touch-only devices (avoids hijacking mobile long-press, text selection, touch-folder-drag, and MariHold)
 * - Right-clicking inside an editable input/textarea/contenteditable or hyperlink
 * - Non-empty text selection in the target document (unless `allowSelection` is set)
 */
export function shouldYieldNativeContextMenu(
  event: Pick<MouseEvent, "shiftKey" | "target" | "currentTarget">,
  options?: ContextMenuGuardOptions,
): boolean {
  if (event.shiftKey) return true;

  const target = asElement(event.target);
  const currentTarget = asElement(event.currentTarget);
  const doc =
    target?.ownerDocument ?? currentTarget?.ownerDocument ?? (typeof document !== "undefined" ? document : null);
  const win = doc?.defaultView ?? (typeof window !== "undefined" ? window : null);

  if (win && typeof win.matchMedia === "function" && win.matchMedia(TOUCH_ONLY_POINTER_QUERY).matches) {
    return true;
  }

  if (target?.closest(NATIVE_CONTEXT_SELECTOR)) {
    return true;
  }

  if (!options?.allowSelection && win && typeof win.getSelection === "function") {
    const selected = win.getSelection()?.toString() ?? "";
    if (selected.trim().length > 0) return true;
  }

  return false;
}

export interface OpenContextMenuState<T> {
  x: number;
  y: number;
  data: T;
  targetDocument: Document;
  /** Opened by a button, so the right-click settings don't close it. */
  explicit?: boolean;
}

export interface UseContextMenuOptions extends ContextMenuGuardOptions {
  /** Settings surface toggle that governs this menu. When omitted, only the master toggle applies. */
  surface?: ContextMenuSurface;
  /** Temporarily disables opening (for example while selection mode or drag is active). */
  disabled?: boolean;
}

// Only one right-click context menu should be open at a time across the page.
let activeMenuCloser: (() => void) | null = null;

/**
 * Shared state + guardrail hook for desktop right-click context menus.
 * Respects Settings > Input & Editing context menu switches, Shift+Right-Click bypass,
 * native text selection/input/link fallthrough, touch-only bypass, and DetachedWindow documents.
 */
export function useContextMenu<T = void>(options?: UseContextMenuOptions) {
  const surface = options?.surface;
  const disabled = options?.disabled ?? false;
  const allowSelection = options?.allowSelection ?? false;

  const masterEnabled = useUIStore((s) => s.contextMenusEnabled);
  const surfaceEnabled = useUIStore((s) => (surface ? s.contextMenuSurfaces[surface] : true));
  const enabled = !disabled && masterEnabled && surfaceEnabled;

  const [menu, setMenu] = useState<OpenContextMenuState<T> | null>(null);

  const close = useCallback(() => {
    setMenu(null);
  }, []);

  useEffect(() => {
    if (!enabled) setMenu((current) => (current?.explicit ? current : null));
  }, [enabled]);

  useEffect(() => {
    if (!menu) return;
    if (activeMenuCloser && activeMenuCloser !== close) {
      activeMenuCloser();
    }
    activeMenuCloser = close;
    return () => {
      if (activeMenuCloser === close) activeMenuCloser = null;
    };
  }, [menu, close]);

  const open = useCallback(
    (event: ReactMouseEvent, data: T): boolean => {
      if (!enabled) return false;
      if (shouldYieldNativeContextMenu(event.nativeEvent, { allowSelection })) return false;

      event.preventDefault();
      event.stopPropagation();

      if (activeMenuCloser && activeMenuCloser !== close) {
        activeMenuCloser();
      }
      activeMenuCloser = close;

      const targetDocument =
        asElement(event.currentTarget)?.ownerDocument ?? asElement(event.target)?.ownerDocument ?? document;

      setMenu({
        x: event.clientX,
        y: event.clientY,
        data,
        targetDocument,
      });
      return true;
    },
    [enabled, allowSelection, close],
  );

  /** Opens the menu from a visible button, where the right-click guards don't apply. */
  const openAt = useCallback(
    (x: number, y: number, data: T) => {
      if (activeMenuCloser && activeMenuCloser !== close) activeMenuCloser();
      activeMenuCloser = close;
      setMenu({ x, y, data, targetDocument: document, explicit: true });
    },
    [close],
  );

  return { menu, open, openAt, close, enabled };
}
