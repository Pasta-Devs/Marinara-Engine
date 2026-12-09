// ──────────────────────────────────────────────
// Focus never falls to <body> when a page changes
// ──────────────────────────────────────────────
// QC Nov 21 A11Y19: a button that opens another page ("Browse the theme gallery", a Library row, a tab)
// goes away with the page it was on, and keyboard focus fell to <body>: the next Tab started over at the
// top bar. When the focused element is removed and nothing else took focus, focus moves to the new page's
// heading (or the main area), so Tab carries on from the page that just opened.
import { useEffect } from "react";
import { floatingWindowFocusHandoverPending } from "../stores/floating-window.store";

function landingSpot(): HTMLElement | null {
  const main = document.getElementById("mari-main");
  if (!main) return null;
  const heading = Array.from(main.querySelectorAll<HTMLElement>("h1, h2, [role='heading']")).find(
    (element) => element.getClientRects().length > 0 && !element.closest("[inert], [aria-hidden='true']"),
  );
  return heading ?? main;
}

/**
 * Safari (WebKit) and Firefox send no focusout when the focused element is removed, so there the rescue never ran
 * and focus stayed on <body> after a walkthrough's Get Started, an overlay's Done or a saved edit (QC p7-14). There
 * the focused element is watched instead: when a DOM change takes it out of the page, the same rescue runs.
 */
const NO_FOCUSOUT_ON_REMOVE =
  typeof navigator !== "undefined" && !/\b(Chrome|Chromium|Edg)\//.test(navigator.userAgent ?? "");

export function useKeepFocusOnPage() {
  useEffect(() => {
    let frame = 0;
    const rescue = (lost: HTMLElement) => {
      cancelAnimationFrame(frame);
      // Two frames: the new page renders, and a closing window gets to hand focus back first.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          if (lost.isConnected) return;
          const active = document.activeElement;
          if (active && active !== document.body) return;
          // A window's loading placeholder went away and the real window is about to take its focus (QC panel 7, p7-01).
          if (floatingWindowFocusHandoverPending()) return;
          // Only inside the main area's own pages: a dialog that closed returns focus itself.
          const spot = landingSpot();
          if (!spot) return;
          if (!spot.hasAttribute("tabindex")) spot.setAttribute("tabindex", "-1");
          spot.focus({ preventScroll: true });
        });
      });
    };
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget) return;
      const lost = event.target;
      if (!(lost instanceof HTMLElement)) return;
      rescue(lost);
    };
    document.addEventListener("focusout", onFocusOut);
    let watched: HTMLElement | null = null;
    // Only a check of one element per batch of DOM changes; nothing is read unless something has focus.
    const observer = NO_FOCUSOUT_ON_REMOVE
      ? new MutationObserver(() => {
          if (!watched || watched.isConnected) return;
          const lost = watched;
          watched = null;
          rescue(lost);
        })
      : null;
    const onFocusIn = (event: FocusEvent) => {
      watched = event.target instanceof HTMLElement && event.target !== document.body ? event.target : null;
    };
    if (observer) {
      document.addEventListener("focusin", onFocusIn);
      observer.observe(document.body, { childList: true, subtree: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("focusin", onFocusIn);
      observer?.disconnect();
    };
  }, []);
}
