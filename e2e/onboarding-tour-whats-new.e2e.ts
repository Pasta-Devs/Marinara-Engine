import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/**
 * The tour ends straight into What's New. A new user who finishes the tour has just met this
 * release, so the release notes must not open right after it.
 */
const SHOT_DIR = new URL("../.tmp/omnibar-ux/round10/shots/", import.meta.url);

test("UX-34: finishing the tour does not open What's New straight after", async ({ page }, testInfo) => {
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

  // The tour marked this release as seen, so What's New stays closed.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("marinara:whats-new:seen-version")))
    .toBe(APP_VERSION);
  await expect(page.getByRole("dialog", { name: /What's New|updated/i })).toHaveCount(0);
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
  await card.getByRole("button", { name: "Skip Tutorial", exact: true }).click();
  await expect(card).toHaveCount(0);
  answer();
  // This browser never saved a time for its settings, so the client saves both sides' settings together.
  await expect
    .poll(() => JSON.parse(saved) as Record<string, unknown>)
    .toMatchObject({ hasCompletedOnboarding: true, showTimestamps: true });
  await expect(card).toHaveCount(0);
});

/** Each step's title, what it highlights on a computer and on a phone, and the panel and tab it opens ("": Home). */
const TOUR: [title: string, computer: string, phone: string, panel: string, tab?: string][] = [
  ["Welcome to Marinara Engine!", "", "", ""],
  ["Chats", "sidebar-toggle", "topbar-more", "Chats"],
  ["Conversation Mode", "chat-mode-conversation", "chat-mode-conversation", "Chats", "CONVO"],
  ["Roleplay Mode", "chat-mode-roleplay", "chat-mode-roleplay", "Chats", "RP"],
  ["Game Mode", "chat-mode-game", "chat-mode-game", "Chats", "GM"],
  ["Floating Windows", "sidebar-float", "", "Chats"],
  ["Characters", "panel-characters", "topbar-more", "Characters"],
  ["Personas", "panel-personas", "topbar-more", "Personas"],
  ["Lorebooks", "panel-lorebooks", "topbar-more", "Lorebooks"],
  ["Presets", "panel-presets", "topbar-more", "Presets"],
  ["Connections", "panel-connections", "topbar-more", "Connections"],
  ["Agents", "panel-agents", "topbar-more", "Agents"],
  ["Settings", "panel-settings", "topbar-more", "Settings", "General"],
  ["Home: Your Story Hub", "home-hub", "home-hub", ""],
  ["Ask Me Where Things Are", "home-address", "", ""],
  ["Guides and Home Controls", "home-documentation home-faq home-tutorial home-widgets", "home-bookmarks", ""],
  ["Migrating from SillyTavern?", "panel-settings", "topbar-more", "Settings", "Data"],
  ["You're All Set!", "panel-connections", "topbar-more", "Connections"],
  ["One Last Thing: Guide Language", "home-documentation", "home-bookmarks", ""],
];

/** On a phone the card moves below the tabs. Mari still uses the greeting and thinking poses on explanation steps. */
const TOUR_POSES: Record<string, { computer: string; phone: string }> = {
  "Welcome to Marinara Engine!": { computer: "wave", phone: "wave" },
  "Floating Windows": { computer: "point-middle to the right", phone: "thinking" },
  "Home: Your Story Hub": { computer: "greet", phone: "greet" },
  "Ask Me Where Things Are": { computer: "point-up", phone: "thinking" },
  "Migrating from SillyTavern?": { computer: "thinking", phone: "thinking" },
  "You're All Set!": { computer: "greet", phone: "greet" },
  "Conversation Mode": { computer: "point-middle to the right", phone: "point-up" },
  "Roleplay Mode": { computer: "point-middle to the right", phone: "point-straight-up" },
  "Game Mode": { computer: "point-middle to the right", phone: "point-up to the right" },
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
      highlights: Array.from(highlights, (ring) => ring.dataset.tourTarget)
        .sort()
        .join(" "),
      panel: panel?.querySelector("h2")?.textContent ?? "",
      tab:
        panel?.querySelector('[role="tab"][aria-selected="true"], [data-chat-mode-tab][aria-pressed="true"]')
          ?.textContent ?? "",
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
  // A computer starts with Chats open, which the first step leaves as it is.
  await seedUIState(page, { hasCompletedOnboarding: false, rightPanelOpen: false, sidebarOpen: false });
  await page.goto("/");
  const card = page.locator('[data-component="OnboardingTutorial.Card"]');
  const button = (name: string | RegExp) => card.getByRole("button", { name, exact: true });
  const back = button("Back");
  const shows = async (index: number, direction: string) => {
    const [title, computerHighlights, phoneHighlights, panel, tab] = TOUR[index]!;
    // On a computer the first step leaves the sidebar as it is, so Chats stays open after Back.
    const step = {
      title,
      highlights: phone ? phoneHighlights : computerHighlights,
      cutOff: [],
      ...(index ? { panel } : {}),
      ...(title in TOUR_POSES ? { pose: TOUR_POSES[title]![phone ? "phone" : "computer"] } : {}),
    };
    // The first visit to a panel loads its code, which can take a slow machine a while.
    await expect
      .poll(() => shownStep(page), { message: `${direction} to ${title}`, timeout: 30_000 })
      .toMatchObject(tab ? { ...step, tab } : step);
    await expect(back).toHaveCount(index ? 1 : 0);
  };

  await shows(0, "opening");
  for (let index = 1; index < TOUR.length; index += 1) {
    await button("Next").click();
    await shows(index, "Next");
    await expect(button(/^(Next|Get Started)$/)).toBeFocused();
    if (TOUR[index]![0] !== "You're All Set!") continue;
    // A phone has no keyboard, so its text names only the pull-down.
    await expect(card).toContainText(
      phone ? "Pull down from the top bar anywhere to search" : /Press \S+\+K anywhere to search/,
    );
    if (phone) await expect(card).not.toContainText("+K");
  }
  const last = TOUR.length - 1;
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
  if (phone) expect((await shownStep(page)).panel, "Home is open behind the first card").toBe("");
});
