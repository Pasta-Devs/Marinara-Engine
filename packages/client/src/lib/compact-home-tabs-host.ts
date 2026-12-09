import { useSyncExternalStore } from "react";

/**
 * The top bar's slot for Home's compact app tabs (#10355): TopBar sets it through a ref, HomeBrowserHub portals the
 * tab row into it. Held here rather than looked up by id once: the top bar remounts when it switches to or from the
 * full-width layout, and a slot looked up before that stayed pointing at the removed one, so the tabs vanished.
 */
let host: HTMLElement | null = null;
const listeners = new Set<() => void>();

export function setCompactHomeTabsHost(element: HTMLElement | null) {
  if (host === element) return;
  host = element;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const getHost = () => host;

export function useCompactHomeTabsHost(): HTMLElement | null {
  return useSyncExternalStore(subscribe, getHost, () => null);
}
