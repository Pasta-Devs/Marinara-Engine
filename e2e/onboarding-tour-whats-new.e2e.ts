import { expect, test } from "@playwright/test";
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
