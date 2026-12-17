import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState, syncUISettingsWithServer } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

async function prepare(page: Page, state: Parameters<typeof seedUIState>[1] = {}) {
  // Clear the synced preferences an earlier spec saved on this server, so this browser's seed is what syncs.
  expect((await page.request.put("/api/app-settings/ui", { data: { value: "" } })).ok()).toBeTruthy();
  await seedUIState(
    page,
    { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false, ...state },
    "if-missing",
  );
  await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), APP_VERSION);
}

function seasonalRecords(page: Page) {
  return page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    const state = useUIStore.getState();
    return { greeted: state.seasonalGreetingYears, off: state.seasonalThemeOffYears, ready: state.settingsSyncReady };
  });
}

test("the Halloween preview greets, keeps or turns off the theme, and saves nothing", async ({ page }) => {
  // The shared fixture turns seasonal themes off; the preview still wears Halloween.
  await prepare(page, { mariAppearancePackId: "safari" });
  await page.goto("/?seasonalPreview=halloween");
  const portrait = page.locator(
    '[data-component="HomeBrowserHub.ProfessorWidget"] img[src^="/sprites/mari/safari/portrait-idle.webp"]',
  );
  const root = page.locator("html");
  const greeting = page.getByRole("dialog", { name: "Happy Halloween!" });
  const bat = page.locator(".mari-seasonal-home__sky").first();

  await expect(greeting).toBeVisible();
  await expect(root).toHaveAttribute("data-seasonal-theme", "halloween");
  await greeting.getByRole("button", { name: "Keep it" }).click();
  await expect(greeting).toBeHidden();
  await expect(root).toHaveAttribute("data-seasonal-theme", "halloween");
  await expect(bat).toBeVisible();
  await expect(bat).toHaveCSS("pointer-events", "none");
  await expect(portrait).toHaveCount(1);
  expect(await seasonalRecords(page)).toMatchObject({ greeted: {}, off: {} });

  // Nothing was saved, so the preview greets again; "Turn off seasonal themes" removes the decorations at once.
  await page.reload();
  await expect(greeting).toBeVisible();
  await greeting.getByRole("button", { name: "Turn off seasonal themes" }).click();
  await expect(greeting).toBeHidden();
  await expect(root).not.toHaveAttribute("data-seasonal-theme");
  await expect(bat).toBeHidden();
  await expect(portrait).toHaveCount(1);
  expect(await seasonalRecords(page)).toMatchObject({ greeted: {}, off: {} });
  await page.goto("/");
  await expect(portrait).toHaveCount(1);
  await expect(root).not.toHaveAttribute("data-seasonal-theme");
  expect(await seasonalRecords(page)).toMatchObject({ greeted: {}, off: {} });
});

test("on October 31 Halloween greets once and the Settings toggle takes it off @desktop-only", async ({ page }) => {
  // Noon keeps the browser on October 31 in any CI time zone up to ±11 hours.
  await page.clock.setFixedTime(new Date(2026, 9, 31, 12, 0));
  await syncUISettingsWithServer(page);
  await prepare(page, { seasonalThemesDisabled: false });
  await page.goto("/");
  const root = page.locator("html");
  const greeting = page.getByRole("dialog", { name: "Happy Halloween!" });

  await expect(greeting).toBeVisible();
  await greeting.getByRole("button", { name: "Keep it" }).click();
  await expect(greeting).toBeHidden();
  await expect(root).toHaveAttribute("data-seasonal-theme", "halloween");
  expect(await seasonalRecords(page)).toMatchObject({ greeted: { halloween: 2026 }, off: {} });

  // The fixed clock gives every edit the same timestamp, so let the server save the greeting before reloading.
  await expect
    .poll(async () => {
      const { value } = await (await page.request.get("/api/app-settings/ui")).json();
      return JSON.parse(value || "{}").seasonalGreetingYears;
    })
    .toEqual({ halloween: 2026 });

  // Once a year: after a reload the theme stays and the greeting does not come back.
  await page.reload();
  await expect(root).toHaveAttribute("data-seasonal-theme", "halloween");
  await expect.poll(async () => (await seasonalRecords(page)).ready).toBe(true);
  expect(await seasonalRecords(page)).toMatchObject({ greeted: { halloween: 2026 } });
  await page.waitForTimeout(1_000);
  await expect(greeting).toHaveCount(0);

  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setSettingsTab("appearance");
    useUIStore.getState().openRightPanel("settings");
  });
  await page.locator("#settings-topic-app-style").click();
  await page.locator("#settings-control-disable-seasonal-themes").getByRole("switch").click();
  await expect(root).not.toHaveAttribute("data-seasonal-theme");
});
