// When the moving pictures of a scene draw nothing: the avatars and the weather.
// Avatars run at 0 fps while the tab is hidden, the window is unfocused or the Appearance settings are open
// (the app's own "effects paused" state from App.tsx), while their stage is off screen, and while a panel or
// editor covers the chat. Weather stands still while the window is not in use and while the chat is covered.
import { useEffect, useState, useSyncExternalStore, type RefObject } from "react";
import { matchesMediaQuery, TOUCH_ONLY_QUERY } from "./use-match-media";

function subscribeEffectsPaused(onChange: () => void) {
  window.addEventListener("marinara:effects-paused", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("marinara:effects-paused", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

function readEffectsPaused() {
  return document.visibilityState !== "visible" || document.documentElement.dataset.marinaraEffectsPaused === "true";
}

export function useEffectsPaused(): boolean {
  return useSyncExternalStore(subscribeEffectsPaused, readEffectsPaused, () => true);
}

function readWindowInUse() {
  if (document.visibilityState !== "visible") return false;
  // The app on a phone's or a tablet's screen is the one in use, wherever the focus is as the keyboard comes and goes.
  return document.hasFocus() || matchesMediaQuery(TOUCH_ONLY_QUERY);
}

/** Whether the window is visible and no other app has the focus. The Appearance settings do not count, unlike in
 *  `useEffectsPaused`: on a computer they open beside the chat, which shows what their switches do. */
export function useWindowInUse(): boolean {
  return useSyncExternalStore(subscribeEffectsPaused, readWindowInUse, () => true);
}

/** Whether the element is at least partly on screen. `watchKey` re-attaches when the element appears. */
export function useOnScreen(ref: RefObject<Element | null>, watchKey: unknown): boolean {
  const [onScreen, setOnScreen] = useState(true);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => setOnScreen(entries.some((entry) => entry.isIntersecting)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, watchKey]);
  return onScreen;
}

/** Whether a panel, editor or browser covers the chat the element sits in. Phones keep the chat mounted
 *  under them, where it still counts as on screen; AppShell marks its root with data-chat-surface-active
 *  only while the chat is what the user sees. */
export function useChatCovered(ref: RefObject<Element | null>, watchKey: unknown): boolean {
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    const shell = ref.current?.closest('[data-component="AppShell"]');
    if (!shell || typeof MutationObserver === "undefined") return;
    const read = () => setCovered(shell.getAttribute("data-chat-surface-active") !== "true");
    read();
    const observer = new MutationObserver(read);
    observer.observe(shell, { attributes: true, attributeFilter: ["data-chat-surface-active"] });
    return () => observer.disconnect();
  }, [ref, watchKey]);
  return covered;
}
