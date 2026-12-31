import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/**
 * The tour ends straight into What's new. A new user who finishes the tour has just met this
 * release, so the release notes must not open right after it.
 */
const SHOT_DIR = new URL("../.tmp/omnibar-ux/round10/shots/", import.meta.url);

test("UX-34: finishing the tour does not open What's new straight after", async ({ page }, testInfo) => {
  const width = testInfo.project.name.includes("mobile") ? 390 : 1440;
  await page.setViewportSize(width === 390 ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  await isolateSyncedUISettings(page);
  await seedUIState(page, { hasCompletedOnboarding: false, rightPanelOpen: false, sidebarOpen: false });
  await page.goto("/");

  const tour = page.locator('[data-component="OnboardingTutorial.Card"]');
  await expect(tour).toBeVisible();
  // The tour takes focus a frame after it mounts; an Escape before that goes to the page, not the tour.
  await expect.poll(() => tour.evaluate((card) => card.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);

  // The tour marked this release as seen, so What's new stays closed.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("marinara:whats-new:seen-version")))
    .toBe(APP_VERSION);
  await expect(page.getByRole("dialog", { name: /What's new|updated/i })).toHaveCount(0);
  mkdirSync(SHOT_DIR, { recursive: true });
  await page.screenshot({ path: new URL(`UX-34-${width}.png`, SHOT_DIR).pathname });
});

/** The tour's end is a saved setting too, which the settings saved by an earlier visit must not undo. */
test("a tour skipped before the saved settings arrive does not come back over the open chat", async ({ page }) => {
  const response = await page.request.post("/api/chats", {
    data: { name: "Skipped Tour Chat", mode: "roleplay", characterIds: [] },
  });
  expect(response.ok()).toBeTruthy();
  const chat = (await response.json()) as { id: string };
  let answer = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  let finish = () => {};
  const finished = new Promise<void>((resolve) => (finish = resolve));
  const savedAt = Date.now();
  let saved = "";
  const inStore = (showTimestamps?: boolean) =>
    page.evaluate(async (show) => {
      const { pickSyncedSettings, useUIStore } = (await import(
        "/src/stores/ui.store.ts" as string
      )) as typeof import("../packages/client/src/stores/ui.store.js");
      if (show !== undefined) useUIStore.getState().setShowTimestamps(show);
      const state = useUIStore.getState();
      return { ready: state.settingsSyncReady, synced: pickSyncedSettings(state) };
    }, showTimestamps);
  try {
    // This browser and the server hold the same settings from an earlier visit. The tour was still open then, and it was
    // skipped here in a page that closed before the settings arrived, so only this browser knows of it.
    await seedUIState(page, { hasCompletedOnboarding: true });
    await page.addInitScript(
      ([chatId, time]) => {
        localStorage.setItem("marinara-active-chat-id", chatId);
        localStorage.setItem("marinara-engine-ui-updated-at", time);
      },
      [chat.id, String(savedAt)] as const,
    );
    await page.route("**/api/app-settings/ui", async (route) => {
      if (route.request().method() === "PUT") {
        saved = (route.request().postDataJSON() as { value: string }).value;
        // Never answered here: a change made while the client waits for this would be lost.
        await finished;
      } else await answered;
      await route.fulfill({ json: { value: saved } });
    });
    await page.goto("/");
    const card = page.locator('[data-component="OnboardingTutorial.Card"]');
    const openChat = page.locator("[data-chat-scroll]");
    await expect(openChat).toBeVisible();
    const { synced } = await inStore();
    expect(synced.showTimestamps).toBe(false);
    saved = JSON.stringify({ ...synced, hasCompletedOnboarding: false, __updatedAt: savedAt });
    answer();
    await expect.poll(async () => (await inStore()).ready).toBe(true);
    // The next change of a setting tells the server that the tour is done, so no other device shows it again either.
    await inStore(true);
    await expect
      .poll(() => JSON.parse(saved) as Record<string, unknown>)
      .toMatchObject({ hasCompletedOnboarding: true, showTimestamps: true });
    await expect(card).toHaveCount(0);
    await expect(openChat).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("marinara-active-chat-id"))).toBe(chat.id);
  } finally {
    answer();
    finish();
    await page.request.delete(`/api/chats/${chat.id}`);
  }
});

test("a tour skipped before saved settings that do not mention it arrive stays closed", async ({ page }) => {
  let answer = () => {};
  const answered = new Promise<void>((resolve) => (answer = resolve));
  let saved = JSON.stringify({ showTimestamps: true });
  await seedUIState(page, { hasCompletedOnboarding: false });
  await page.route("**/api/app-settings/ui", async (route) => {
    if (route.request().method() === "PUT") saved = (route.request().postDataJSON() as { value: string }).value;
    else await answered;
    await route.fulfill({ json: { value: saved } });
  });
  await page.goto("/");
  const card = page.locator('[data-component="OnboardingTutorial.Card"]');
  await card.getByRole("button", { name: "Skip tutorial", exact: true }).click();
  await expect(card).toHaveCount(0);
  answer();
  // This browser never saved a time for its settings, so the client saves both sides' settings together.
  await expect
    .poll(() => JSON.parse(saved) as Record<string, unknown>)
    .toMatchObject({ hasCompletedOnboarding: true, showTimestamps: true });
  await expect(card).toHaveCount(0);
});

const SEARCH_CARD = "The omnibar finds everything";

/**
 * Each step's title, what it highlights on a computer and on a phone (null: the phone's tour does not have it), and the
 * panel and tab it opens ("": Home).
 */
const TOUR: [title: string, computer: string, phone: string | null, panel: string, tab?: string][] = [
  ["Welcome to Marinara Engine!", "", "", ""],
  [SEARCH_CARD, "home-address", "topbar", ""],
  ["Chats", "sidebar-toggle", "topbar-more", "Chats"],
  ["Conversation mode", "chat-mode-conversation", "chat-mode-conversation", "Chats", "CONVO"],
  ["Roleplay mode", "chat-mode-roleplay", "chat-mode-roleplay", "Chats", "RP"],
  ["Game mode", "chat-mode-game", "chat-mode-game", "Chats", "GM"],
  ["Floating windows", "sidebar-float", null, "Chats"],
  ["Characters", "panel-characters", "topbar-more", "Characters"],
  ["Personas", "panel-personas", "topbar-more", "Personas"],
  ["Lorebooks", "panel-lorebooks", "topbar-more", "Lorebooks"],
  ["Presets", "panel-presets", "topbar-more", "Presets"],
  ["Connections", "panel-connections", "topbar-more", "Connections"],
  ["Agents", "panel-agents", "topbar-more", "Agents"],
  ["Settings", "panel-settings", "topbar-more", "Settings", "General"],
  ["Home: Your story hub", "home-hub", "home-hub", ""],
  ["Guides and Home controls", "home-documentation home-faq home-tutorial home-widgets", "home-bookmarks", ""],
  ["Migrating from SillyTavern?", "panel-settings", "topbar-more", "Settings", "Data"],
  ["You're all set!", "panel-connections", "topbar-more", "Connections"],
  ["One last thing: Guide language", "home-documentation", "home-bookmarks", ""],
];

/** On a phone the card moves below the tabs. Mari still uses the greeting and thinking poses on explanation steps. */
const TOUR_POSES: Record<string, { computer: string; phone?: string }> = {
  "Welcome to Marinara Engine!": { computer: "wave", phone: "wave" },
  [SEARCH_CARD]: { computer: "point-up", phone: "point-straight-up" },
  "Floating windows": { computer: "point-middle to the right" },
  "Home: Your story hub": { computer: "greet", phone: "greet" },
  "Migrating from SillyTavern?": { computer: "thinking", phone: "thinking" },
  "You're all set!": { computer: "greet", phone: "greet" },
  "Conversation mode": { computer: "point-middle to the right", phone: "point-up" },
  "Roleplay mode": { computer: "point-middle to the right", phone: "point-straight-up" },
  "Game mode": { computer: "point-middle to the right", phone: "point-up to the right" },
};

/** What the tour shows now, to compare with a step of TOUR. */
function shownStep(page: Page) {
  return page.evaluate(() => {
    const panel = Array.from(
      document.querySelectorAll('[data-component="ChatSidebarPanel"], [data-component^="RightPanel"]'),
    ).find((element) => {
      const box = element.getBoundingClientRect();
      const visible = getComputedStyle(element).visibility === "visible";
      return visible && box.width > 0 && box.left < innerWidth - 1 && box.right > 1;
    });
    const highlights = document.querySelectorAll<HTMLElement>('[data-component="OnboardingTutorial.Spotlight"]');
    const mari = document.querySelector<HTMLImageElement>('[data-component="OnboardingTutorial.Card"] img[draggable]');
    const pose = mari?.src.match(/pose-([a-z-]+)\.webp/)?.[1] ?? "none";
    // On a computer the glow alone may fade out past the edge of the screen.
    const withGlow = Boolean(document.querySelector("[data-topbar-more]")?.getClientRects().length);
    return {
      pose: mari?.style.transform === "scaleX(-1)" ? `${pose} to the right` : pose,
      cutOff: Array.from(highlights, (ring) => {
        const [, blur, spread] = getComputedStyle(ring)
          .boxShadow.match(/0px 0px ([\d.]+)px ([\d.]+)px/)!
          .map(Number);
        const reach = withGlow ? blur! + spread! - 0.1 : 0;
        const box = ring.getBoundingClientRect();
        const inside =
          box.left >= reach && box.top >= reach && box.right <= innerWidth - reach && box.bottom <= innerHeight - reach;
        return inside ? [] : [ring.dataset.tourTarget];
      }).flat(),
      title: document.querySelector('[data-component="OnboardingTutorial.Card"] h3')?.textContent,
      dots: document.querySelectorAll('[data-component="OnboardingTutorial.Card"] .h-1\\.5').length,
      pulled: document.querySelector(".mari-pull-overlay") !== null,
      highlights: Array.from(highlights, (ring) => ring.dataset.tourTarget)
        .sort()
        .join(" "),
      panel: panel?.querySelector("h2")?.textContent ?? "",
      tab: panel?.querySelector('[role="tab"][aria-selected="true"]')?.textContent ?? "",
    };
  });
}

test("Back shows every tour step as Next showed it, with the focus on the button in its place", async ({
  page,
}, testInfo) => {
  test.slow();
  const phone = testInfo.project.name.includes("mobile");
  if (phone) await page.setViewportSize({ width: 390, height: 844 });
  await isolateSyncedUISettings(page);
  await seedUIState(page, { hasCompletedOnboarding: false, rightPanelOpen: false, sidebarOpen: false });
  await page.goto("/");
  const card = page.locator('[data-component="OnboardingTutorial.Card"]');
  const button = (name: string | RegExp) => card.getByRole("button", { name, exact: true });
  const back = button("Back");
  const steps = TOUR.filter(([, , phoneHighlights]) => !phone || phoneHighlights !== null);
  const shows = async (index: number, direction: string) => {
    const [title, computerHighlights, phoneHighlights, panel, tab] = steps[index]!;
    const step = {
      title,
      dots: steps.length,
      highlights: phone ? phoneHighlights : computerHighlights,
      cutOff: [],
      panel,
      // Only the search card has search hanging half pulled down.
      pulled: title === SEARCH_CARD,
      ...(title in TOUR_POSES ? { pose: TOUR_POSES[title]![phone ? "phone" : "computer"] } : {}),
    };
    // The first visit to a panel loads its code, which can take a slow machine a while.
    await expect
      .poll(() => shownStep(page), { message: `${direction} to ${title}`, timeout: 30_000 })
      .toMatchObject(tab ? { ...step, tab } : step);
    await expect(back).toHaveCount(index ? 1 : 0);
  };

  await shows(0, "opening");
  for (let index = 1; index < steps.length; index += 1) {
    await button("Next").click();
    await shows(index, "Next");
    await expect(button(/^(Next|Get started)$/)).toBeFocused();
    if (steps[index]![0] !== "You're all set!") continue;
    // Each device's text names only its own way to search.
    await expect(card).toContainText(
      phone ? "Pull down from the top bar anywhere to search" : /Press \S+\+K anywhere to search/,
    );
    await expect(card).not.toContainText(phone ? "+K" : /phone|pull/i);
  }
  const last = steps.length - 1;
  const language = card.locator("#onboarding-docs-language");
  await expect(language).toBeVisible();
  await back.click();
  await shows(last - 1, "Back");
  // The second press reaches the card that is leaving, and must not go past the end.
  await button("Next").evaluate((next: HTMLElement) => {
    next.click();
    next.click();
  });
  await shows(last, "Next again");
  await expect(language).toBeVisible();

  const skipHeight = (await button("Skip").boundingBox())!.height;
  expect((await back.boundingBox())!.height).toBeCloseTo(skipHeight, 0);
  for (let index = last - 1; index >= 0; index -= 1) {
    // By pointer and by keyboard in turn. The first keypress needs the focus that the first click left on Back.
    if ((last - index) % 2) await back.click();
    else await page.keyboard.press("Enter");
    await shows(index, "Back");
    await expect(index ? back : button("Next")).toBeFocused();
  }
});

/** Opens the tour's search card and waits until search hangs there. */
async function openSearchCard(page: Page) {
  await isolateSyncedUISettings(page);
  await seedUIState(page, { hasCompletedOnboarding: false, rightPanelOpen: false, sidebarOpen: false });
  await page.goto("/");
  const card = page.locator('[data-component="OnboardingTutorial.Card"]');
  await card.getByRole("button", { name: "Next", exact: true }).click();
  await expect(card).toHaveAccessibleName(SEARCH_CARD);
  return card;
}

/** What is wrong with the half pulled search, or "" once it hangs in view and clear of the card and of the highlight. */
function heldPullProblem(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect();
    const card = box('[data-component="OnboardingTutorial.Card"]');
    const ring = box('[data-component="OnboardingTutorial.Spotlight"]');
    const circle = box(".mari-pull-shadow");
    const label = box(".mari-pull-tag");
    if (!card || !ring || !circle || !label) return "not all there";
    if (document.querySelector<HTMLElement>(".mari-pull-tag")!.innerText.trim() !== "Search") return "no Search label";
    if (Math.min(circle.width, label.width) < 40) return "still small";
    if (label.left < 0 || label.right > innerWidth / 2 || label.bottom > innerHeight) return "not in the left half";
    const meets = (a: DOMRect, b: DOMRect) =>
      a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    for (const part of [circle, label]) {
      if (meets(part, card)) return "under the card";
      if (meets(part, ring)) return "over the highlight";
      const hit = document.elementFromPoint(part.left + part.width / 2, part.top + part.height / 2);
      if (hit?.closest(".mari-pull-overlay")) return "takes the taps";
    }
    return "";
  });
}

test("the search card shows search half pulled down, and search opens over it and closes back to it", async ({
  page,
}, testInfo) => {
  const phone = testInfo.project.name.includes("mobile");
  await page.setViewportSize(phone ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  const card = await openSearchCard(page);
  // The page must not show through the card's text, on any device. A computed color that is not
  // fully opaque is always written as rgba(…) or with a slash before its alpha.
  expect(await card.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toMatch(/^rgba|\//);
  // Professor Mari's card on Home names the way to search that this device has.
  await expect(page.locator("[data-home-professor-description]")).toContainText(
    phone ? /pull down from the top bar/i : /\+K/,
  );
  const sizes = phone
    ? [
        { width: 390, height: 844 },
        { width: 375, height: 553 },
        { width: 844, height: 390 },
        { width: 820, height: 1180 },
        { width: 390, height: 844 },
      ]
    : [
        { width: 1440, height: 900 },
        { width: 1100, height: 600 },
      ];
  for (const size of sizes) {
    await page.setViewportSize(size);
    await expect.poll(() => heldPullProblem(page), `${size.width} x ${size.height}`).toBe("");
  }

  // The card can stay open for minutes, so once it hangs still it draws nothing more.
  const redraws = () =>
    page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          let count = 0;
          const watcher = new MutationObserver((changes) => (count += changes.length));
          const drop = document.querySelector(".mari-pull-overlay")!;
          watcher.observe(drop, { attributes: true, childList: true, subtree: true });
          setTimeout(() => (watcher.disconnect(), resolve(count)), 400);
        }),
    );
  await expect.poll(redraws).toBe(0);

  const omnibar = page.locator('[data-component="GlobalOmnibar"]');
  const input = omnibar.getByRole("searchbox", { name: "Search Marinara" });
  const closesBackToTheCard = async (close = () => page.keyboard.press("Escape")) => {
    // Every way in opens search, above the card and without the half pulled one.
    await expect(input).toBeFocused();
    await input.click({ trial: true });
    await expect(page.locator(".mari-pull-overlay")).toHaveCount(0);
    await close();
    await expect(input).toHaveCount(0);
    await expect(card).toHaveAccessibleName(SEARCH_CARD);
    await expect.poll(() => card.evaluate((node) => node.contains(document.activeElement))).toBe(true);
    await expect.poll(() => heldPullProblem(page)).toBe("");
  };
  if (phone) {
    const bar = page.locator('[data-component="TopBar"]');
    const box = (await bar.boundingBox())!;
    // The right half too: Mari's head comes along there, and search opens.
    const x = box.x + box.width * 0.75;
    const y = box.y + box.height / 2;
    if (testInfo.project.name === "mobile-chromium") {
      const cdp = await page.context().newCDPSession(page);
      const touch = (type: "touchStart" | "touchMove" | "touchEnd", dy: number) =>
        cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: y + dy }] });
      await touch("touchStart", 0);
      for (let dy = 15; dy <= 300; dy += 15) await touch("touchMove", dy);
      await touch("touchEnd", 300);
    } else {
      const finger = { pointerId: 9, pointerType: "touch", isPrimary: true, button: 0, clientX: x };
      await bar.dispatchEvent("pointerdown", { ...finger, clientY: y });
      for (let dy = 15; dy <= 300; dy += 15) await bar.dispatchEvent("pointermove", { ...finger, clientY: y + dy });
      await bar.dispatchEvent("pointerup", { ...finger, clientY: y + 300 });
    }
    await closesBackToTheCard();
  } else {
    const apple = (await card.locator("strong").innerText()) === "⌘+K";
    await page.keyboard.press(apple ? "Meta+k" : "Control+k");
    await closesBackToTheCard();
    await page.getByRole("button", { name: /^Omnibar: search everything \(\S+\+K\)$/ }).click();
    await closesBackToTheCard(() => page.mouse.click(20, 580));
    // From an empty spot of the bar the mouse pulls it down as well.
    const lowerEdge = () => page.locator(".mari-pull-shadow").evaluate((drop) => drop.getBoundingClientRect().bottom);
    const hangsAt = await lowerEdge();
    await page.mouse.move(400, 24);
    await page.mouse.down();
    await page.mouse.move(400, 64, { steps: 4 });
    await expect(page.locator(".mari-pull-overlay")).toHaveCount(1);
    await expect(page.locator(".mari-pull-overlay[data-held]")).toHaveCount(0);
    // It takes over what hangs there, which must not go back into the bar first.
    await page.waitForTimeout(300);
    expect(await lowerEdge()).toBeGreaterThan(hangsAt - 3);
    await page.mouse.move(400, 340, { steps: 12 });
    await page.mouse.up();
    await closesBackToTheCard();
  }

  // Now Escape is the tour's, and search goes back up with the card.
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(page.locator(".mari-pull-overlay")).toHaveCount(0);
});

test("a narrow computer window gets the computer's tour, with the shortcut and no pull", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "A window on a computer.");
  await page.setViewportSize({ width: 700, height: 900 });
  const card = await openSearchCard(page);
  await expect(card).toContainText(/Press \S+\+K anywhere in Marinara/);
  await expect(card).not.toContainText(/pull|drag|click|tap/i);
  expect(await shownStep(page)).toMatchObject({ highlights: "", dots: TOUR.length, pulled: false });
  // A window that becomes wide in the middle of the tour keeps the step and gets the rest of it.
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(card).toHaveAccessibleName(SEARCH_CARD);
  await expect(card).toContainText("Click it here on Home");
  await expect.poll(() => heldPullProblem(page)).toBe("");
});
