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
  // An earlier visit ended with the tour still open, and this browser and the server hold the same settings from it.
  const savedAt = Date.now();
  let saved = JSON.stringify({ hasCompletedOnboarding: false, __updatedAt: savedAt });
  try {
    await seedUIState(page, { hasCompletedOnboarding: false }, "if-missing");
    await page.addInitScript((time) => {
      if (!localStorage.getItem("marinara-engine-ui-updated-at")) {
        localStorage.setItem("marinara-engine-ui-updated-at", String(time));
      }
    }, savedAt);
    await page.route("**/api/app-settings/ui", async (route) => {
      if (route.request().method() === "PUT") saved = (route.request().postDataJSON() as { value: string }).value;
      else await answered;
      // The reload below drops the first request.
      await route.fulfill({ json: { value: saved } }).catch(() => {});
    });
    await page.goto("/");
    const card = page.locator('[data-component="OnboardingTutorial.Card"]');
    await card.getByRole("button", { name: "Skip Tutorial", exact: true }).click();
    await expect(card).toHaveCount(0);

    await page.evaluate((chatId) => localStorage.setItem("marinara-active-chat-id", chatId), chat.id);
    await page.reload();
    const openChat = page.locator("[data-chat-scroll]");
    await expect(openChat).toBeVisible();
    answer();
    // The server hears that the tour is done, so no other device shows it again either.
    await expect
      .poll(() => (JSON.parse(saved) as { hasCompletedOnboarding: boolean }).hasCompletedOnboarding)
      .toBe(true);
    await expect(card).toHaveCount(0);
    await expect(openChat).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("marinara-active-chat-id"))).toBe(chat.id);
  } finally {
    answer();
    await page.request.delete(`/api/chats/${chat.id}`);
  }
});
