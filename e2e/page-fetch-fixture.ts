import { expect, type Page } from "@playwright/test";

declare global {
  interface Window {
    __marinaraE2EFetches?: { pending: number; lastChange: number };
  }
}

/**
 * Count the page's own fetches from inside the page, in every document it loads.
 *
 * Register before the first navigation. Counted in the page rather than from
 * Playwright's request events: a fetch the app cancels itself does not always report a
 * finished or failed request there, and one missing event would leave the page looking
 * busy for ever.
 */
export async function trackPageFetches(page: Page) {
  await page.addInitScript(() => {
    // performance.now(), not Date.now(): a spec's fixed clock (page.clock.setFixedTime) stops Date.now() for good.
    const state = { pending: 0, lastChange: performance.now() };
    window.__marinaraE2EFetches = state;
    // Code and images load without fetch(), and a fetch can follow them: two seconds after the app starts, its idle
    // preload imports the Command Center's modules and then reads Professor Mari's chats. Each load that finishes
    // counts as a change, so the quiet time cannot end in the middle of that chain (nightly run 46562023409).
    new PerformanceObserver(() => {
      state.lastChange = performance.now();
    }).observe({ type: "resource" });
    const fetch = window.fetch.bind(window);
    const settle = () => {
      state.pending -= 1;
      state.lastChange = performance.now();
    };
    window.fetch = (input, init) => {
      state.pending += 1;
      state.lastChange = performance.now();
      return fetch(input, init).then(
        (response) => {
          // The headers are not the end of a fetch: its body is still arriving, and a
          // reload cuts that off too. A clone's body ends when the network body does,
          // whether or not the page ever reads its own copy.
          response.clone().arrayBuffer().then(settle, settle);
          return response;
        },
        (error: unknown) => {
          settle();
          throw error;
        },
      );
    };
  });
}

/**
 * Wait until none of the page's fetches is pending, bodies included, no fetch has
 * started or ended and no other load has ended for `quietMs`, so a reload does not
 * cut one off.
 *
 * The quiet time counts from this call at the earliest. The app holds some saves back
 * (a chat's window layout goes out 400 ms after its last change), and a page that had
 * long been quiet would otherwise pass just before one of them starts.
 *
 * WebKit reports every fetch a reload cuts off as an "access control checks" page error.
 * `page.waitForLoadState("networkidle")` cannot guard that: once a document has been
 * idle, it resolves at once for the rest of that document's life.
 */
export async function waitForPageFetchesToSettle(page: Page, quietMs = 500) {
  await page.evaluate(() => {
    const fetches = window.__marinaraE2EFetches;
    if (!fetches) throw new Error("trackPageFetches(page) must run before the page loads");
    fetches.lastChange = performance.now();
  });
  await expect
    .poll(
      () =>
        page.evaluate((quietMs) => {
          const fetches = window.__marinaraE2EFetches;
          if (!fetches) throw new Error("trackPageFetches(page) must run before the page loads");
          return fetches.pending === 0 && performance.now() - fetches.lastChange >= quietMs;
        }, quietMs),
      { timeout: 15_000, message: "the page's fetches never settled" },
    )
    .toBe(true);
}
