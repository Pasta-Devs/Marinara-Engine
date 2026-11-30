import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { acquireMariThreadLock, releaseMariThreadLock } from "./mari-thread-lock.js";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;
const TURNS = 24;
const NEWEST = `Last line of step ${TURNS - 1}.`;
const MESSAGES = /\/api\/chats\/[^/]+\/messages\?limit=80$/;

/**
 * Opening Professor Mari's long chat was slower than staging: the omnibar unmounts her pane on close,
 * so each open fetched and rendered the thread from nothing, and her messages waited for the arrival
 * routing's Chats list. A reopen now draws the thread she showed last at once (the fetch only refreshes
 * it), the first open fetches her messages beside the routing, and she lands on the newest turn even
 * when the older turns (skipped off screen) are much taller than their estimate.
 */
test.beforeEach(async ({ request }) => {
  await acquireMariThreadLock();
  const existing = (await (await request.get("/api/chats/internal/professor-mari/chats")).json()) as Array<{
    id: string;
  }>;
  await Promise.all(
    existing.map((chat) =>
      request.delete(`/api/chats/internal/professor-mari/chats/${chat.id}`).catch(() => undefined),
    ),
  );
});

test.afterEach(() => {
  releaseMariThreadLock();
});

/**
 * Escape first leaves her pane for the results, then closes. Focus comes back to the omnibar only once the search
 * header has returned after her header's exit, and the results pane ignores an Escape that lands on the page in
 * between. CI WebKit took longer than four Escapes 200 ms apart (run 42029653525), so wait for the focus instead.
 */
async function closeOmnibar(page: Page) {
  const omnibar = page.locator('[data-component="GlobalOmnibar"]');
  await page.keyboard.press("Escape");
  await expect(omnibar).toHaveAttribute("data-pane", "results");
  await expect(omnibar.locator(":focus")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(omnibar).toHaveCount(0);
}

test("a long Mari chat opens at its newest turn and reopens at once", async ({ page, request }) => {
  test.setTimeout(90_000);
  const restart = await request.post("/api/chats/internal/professor-mari/restart?name=Long%20replies");
  expect(restart.ok(), await restart.text()).toBeTruthy();
  const chatId = ((await restart.json()) as { id: string }).id;
  try {
    const t0 = Date.parse("2026-09-01T10:00:00Z");
    for (let i = 0; i < TURNS; i += 1) {
      const user = await request.post(`/api/chats/${chatId}/messages`, {
        data: {
          role: "user",
          content: `Improve character ${i}.`,
          characterId: null,
          createdAt: new Date(t0 + i * 60_000).toISOString(),
        },
      });
      expect(user.ok(), await user.text()).toBeTruthy();
      // Replies far taller than the 8rem estimate an older turn has while it is skipped off screen.
      const body = Array.from(
        { length: 10 },
        (_, k) => `Paragraph ${k} of step ${i}: a clearer voice and a tighter scenario.`,
      );
      const reply = await request.post(`/api/chats/${chatId}/messages`, {
        data: {
          role: "assistant",
          content: [...body, `Last line of step ${i}.`].join("\n\n"),
          characterId: "professor-mari",
          createdAt: new Date(t0 + i * 60_000 + 30_000).toISOString(),
        },
      });
      expect(reply.ok(), await reply.text()).toBeTruthy();
    }

    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
    await isolateSyncedUISettings(page);
    await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: false, sidebarOpen: false });
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });

    // First open: her messages load beside the routing's Chats list, not after it.
    let messagesRequestedAt = 0;
    let chatsListAnsweredAt = 0;
    page.on("request", (req) => {
      if (MESSAGES.test(req.url()) && !messagesRequestedAt) messagesRequestedAt = Date.now();
    });
    await page.route("**/api/chats/internal/professor-mari/chats", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      await route.continue();
      chatsListAnsweredAt = Date.now();
    });
    const mariShortcut = await page.evaluate(async () => {
      const { isApplePlatform } = await import("/src/lib/command-center.ts" as string);
      return isApplePlatform() ? "Meta+j" : "Control+j";
    });
    await page.keyboard.press(mariShortcut);
    const pane = page.locator('[data-component="GlobalOmnibar.Mari"]');
    await expect(pane.getByText(NEWEST)).toBeInViewport({ timeout: 20_000 });
    expect(messagesRequestedAt, "the messages were requested").toBeGreaterThan(0);
    expect(messagesRequestedAt, "the messages did not wait for the Chats list").toBeLessThan(chatsListAnsweredAt);
    await page.unroute("**/api/chats/internal/professor-mari/chats");
    // Still at the newest turn once the older turns near the bottom took their real height.
    await page.waitForTimeout(600);
    await expect(pane.getByText(NEWEST)).toBeInViewport();

    // Reopen: the cached thread draws at once; the refresh is held back and is not needed to show it.
    await closeOmnibar(page);
    await page.route(MESSAGES, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 5_000));
      await route.continue().catch(() => undefined);
    });
    await page.keyboard.press(mariShortcut);
    await expect(pane.getByText(NEWEST)).toBeInViewport({ timeout: 2_500 });
    await expect(pane.locator('.mari-transcript-stack[data-history="loading"]')).toHaveCount(0);
    // No skeleton to cross-fade from, so the cached thread does not fade in again.
    await expect(pane.locator(".mari-transcript-stack")).not.toHaveAttribute("data-arrive", /.*/);
    await page.unroute(MESSAGES);
  } finally {
    await request.delete(`/api/chats/internal/professor-mari/chats/${chatId}`).catch(() => undefined);
  }
});

/**
 * #9821: her replies show the pictures she made, and a picture loads after she has landed on the newest line. It grew
 * the transcript by its whole height at once, which the follow read as the reader having left the bottom, so she
 * stayed put and the newest line ended up far below the fold. With `clickReplyText`, the reader clicks plain text in
 * her newest reply as each picture loads, so the click comes just before the picture grows the transcript: only a
 * disclosure the reader opens may stop the follow (#9821 review).
 */
async function picturesLoadAfterLanding(page: Page, request: APIRequestContext, clickReplyText: boolean) {
  test.setTimeout(90_000);
  const picture = readFileSync(new URL("../packages/client/public/icon-512.png", import.meta.url));
  // The pictures are held until her landing has let go, so they always grow the transcript after it.
  let releasePictures = () => {};
  const picturesReleased = new Promise<void>((resolve) => (releasePictures = resolve));
  const heldPictures = new Set<string>();
  await page.route("**/api/gallery/file/mari-images/**", async (route) => {
    heldPictures.add(new URL(route.request().url()).pathname);
    await picturesReleased;
    await route.fulfill({ status: 200, contentType: "image/png", body: picture }).catch(() => undefined);
  });
  const restart = await request.post("/api/chats/internal/professor-mari/restart?name=Portraits");
  expect(restart.ok(), await restart.text()).toBeTruthy();
  const chatId = ((await restart.json()) as { id: string }).id;
  const turns = 12;
  const newest = `Last line of portrait ${turns - 1}.`;
  try {
    const t0 = Date.parse("2026-09-01T10:00:00Z");
    for (let i = 0; i < turns; i += 1) {
      const user = await request.post(`/api/chats/${chatId}/messages`, {
        data: {
          role: "user",
          content: `Make portrait ${i}.`,
          characterId: null,
          createdAt: new Date(t0 + i * 60_000).toISOString(),
        },
      });
      expect(user.ok(), await user.text()).toBeTruthy();
      const image = i >= turns - 3 ? [`![Portrait ${i}](/api/gallery/file/mari-images/portrait-${i}.png)`] : [];
      const reply = await request.post(`/api/chats/${chatId}/messages`, {
        data: {
          role: "assistant",
          content: [`Here is portrait ${i}.`, ...image, `Last line of portrait ${i}.`].join("\n\n"),
          characterId: "professor-mari",
          createdAt: new Date(t0 + i * 60_000 + 30_000).toISOString(),
        },
      });
      expect(reply.ok(), await reply.text()).toBeTruthy();
    }

    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
    await isolateSyncedUISettings(page);
    await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: false, sidebarOpen: false });
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    const mariShortcut = await page.evaluate(async () => {
      const { isApplePlatform } = await import("/src/lib/command-center.ts" as string);
      return isApplePlatform() ? "Meta+j" : "Control+j";
    });
    await page.keyboard.press(mariShortcut);
    const pane = page.locator('[data-component="GlobalOmnibar.Mari"]');
    await expect(pane.getByText(newest)).toBeInViewport({ timeout: 20_000 });
    // Her landing has let go: her chat holds still for 500 ms, and the landing loop ends after 6 still frames.
    const geometry = () =>
      pane.locator(".mari-transcript-stack").evaluate((stack) => {
        const scroller = stack.parentElement!;
        return `${scroller.scrollHeight}:${scroller.clientHeight}:${scroller.scrollTop}`;
      });
    let last = "";
    await expect
      .poll(
        async () => {
          const next = await geometry();
          const still = next === last;
          last = next;
          return still;
        },
        { intervals: [500] },
      )
      .toBe(true);
    // The pictures near her newest line asked to load (they are lazy, so one scrolled above her chat does not).
    const held = [...heldPictures];
    expect(held.length, "a picture was held across her landing").toBeGreaterThan(0);
    if (clickReplyText) {
      await pane.getByText(newest).evaluate((line) => {
        document.addEventListener(
          "load",
          (event) => {
            if ((event.target as Element).tagName === "IMG") (line as HTMLElement).click();
          },
          true,
        );
      });
    }
    releasePictures();
    // Every held picture has loaded and taken its height.
    await expect
      .poll(() =>
        pane
          .locator('img[src*="/mari-images/"]')
          .evaluateAll(
            (images, paths) =>
              images.filter(
                (image) =>
                  paths.includes(new URL((image as HTMLImageElement).src).pathname) &&
                  (image as HTMLImageElement).complete &&
                  (image as HTMLImageElement).naturalWidth > 0 &&
                  image.getBoundingClientRect().height > 0,
              ).length,
            held,
          ),
      )
      .toBe(held.length);
    await expect(pane.getByText(newest)).toBeInViewport();
  } finally {
    releasePictures();
    await request.delete(`/api/chats/internal/professor-mari/chats/${chatId}`).catch(() => undefined);
  }
}

test("pictures that load after she lands keep her newest line in view", ({ page, request }) =>
  picturesLoadAfterLanding(page, request, false));

test("a click on her reply text just before the pictures load does not stop the follow", ({ page, request }) =>
  picturesLoadAfterLanding(page, request, true));

/**
 * #9821 review: the follow that keeps a picture's growth on her newest line must not treat a disclosure the reader
 * opens as output to follow, or opening her reasoning under her newest reply scrolls its start away.
 */
test("a disclosure opened at the bottom stays where the reader opened it", async ({ page, request }) => {
  test.setTimeout(90_000);
  const restart = await request.post("/api/chats/internal/professor-mari/restart?name=Reasoning");
  expect(restart.ok(), await restart.text()).toBeTruthy();
  const chatId = ((await restart.json()) as { id: string }).id;
  const turns = 6;
  try {
    for (let i = 0; i < turns; i += 1) {
      const user = await request.post(`/api/chats/${chatId}/messages`, {
        data: { role: "user", content: `Check step ${i}.`, characterId: null },
      });
      expect(user.ok(), await user.text()).toBeTruthy();
      const thinking = i === turns - 1 ? Array.from({ length: 60 }, (_, k) => `Thought ${k} about step ${i}.`) : [];
      const reply = await request.post(`/api/chats/${chatId}/messages`, {
        data: {
          role: "assistant",
          content: [`Step ${i} looks fine.`, `Last line of step ${i}.`].join("\n\n"),
          characterId: "professor-mari",
          ...(thinking.length > 0 ? { extra: { thinking: thinking.join("\n") } } : {}),
        },
      });
      expect(reply.ok(), await reply.text()).toBeTruthy();
    }

    await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), APP_VERSION);
    await isolateSyncedUISettings(page);
    await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: false, sidebarOpen: false });
    await page.goto("/");
    await page
      .locator("main")
      .first()
      .click({ position: { x: 5, y: 5 } });
    const mariShortcut = await page.evaluate(async () => {
      const { isApplePlatform } = await import("/src/lib/command-center.ts" as string);
      return isApplePlatform() ? "Meta+j" : "Control+j";
    });
    await page.keyboard.press(mariShortcut);
    const pane = page.locator('[data-component="GlobalOmnibar.Mari"]');
    const reasoning = pane.locator(".mari-reasoning-panel > summary").last();
    await expect(reasoning).toBeInViewport({ timeout: 20_000 });
    const stack = pane.locator(".mari-transcript-stack");
    // Her landing pins the newest line every frame until her chat has held still for 6 frames, and both the landing
    // and the follow react to a growth one frame later. Count frames, not time: Linux WebKit on a busy machine drew
    // frames 100 ms or more apart, so a fixed second could end mid-landing, and the landing then scrolled the
    // disclosure the test had just opened (run 46433954627).
    const holdStill = () =>
      stack.evaluate(
        (node) =>
          new Promise<void>((resolve) => {
            const scroller = node.parentElement!;
            let last = "";
            let still = 0;
            const sample = () => {
              const next = `${scroller.scrollHeight}:${scroller.clientHeight}:${scroller.scrollTop}`;
              still = next === last ? still + 1 : 0;
              last = next;
              if (still >= 10) resolve();
              else requestAnimationFrame(sample);
            };
            requestAnimationFrame(sample);
          }),
      );
    await holdStill();
    const scrollTop = () => stack.evaluate((node) => Math.round(node.parentElement!.scrollTop));
    const before = await scrollTop();
    // A DOM click: Playwright's own click may scroll the summary into a better position first.
    await reasoning.evaluate((summary) => (summary as HTMLElement).click());
    await expect(pane.locator(".mari-reasoning-panel").last()).toHaveAttribute("open", "");
    await holdStill();
    expect(await scrollTop(), "opening it did not scroll her chat").toBe(before);
    await expect(reasoning).toBeInViewport();
  } finally {
    await request.delete(`/api/chats/internal/professor-mari/chats/${chatId}`).catch(() => undefined);
  }
});
