import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { UI_PERSISTENCE } from "../packages/client/src/lib/ui-persistence.js";
import { waitForSidebar } from "./topbar-navigation.js";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

/** Chats' state where it shows: the top-bar toggle, or on a phone the More menu's first row. */
async function expectChatsActive(page: Page, active: boolean) {
  const toggle = page.locator('[data-component="TopBar"] [data-tour="sidebar-toggle"]');
  if (await toggle.isVisible()) {
    await expect(toggle).toHaveAttribute("aria-pressed", String(active));
    return;
  }
  const more = page.getByRole("button", { name: "More", exact: true });
  await more.click();
  const menu = page.locator('[data-component="TopbarMoreMenu"]');
  const chats = menu.getByRole("menuitem").first();
  await expect(chats).toHaveAttribute("data-topbar-panel", "chats");
  await expect(chats).toBeFocused();
  if (active) await expect(chats).toHaveAttribute("aria-current", "true");
  else await expect(chats).not.toHaveAttribute("aria-current");
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(more).toBeFocused();
}

test("folder rename owns Escape while nested folder actions close the panel", async ({ page }, testInfo) => {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
  await page.route("**/api/characters/groups/list", (route) =>
    route.fulfill({
      json: [
        {
          id: "escape-folder",
          name: "Keep this folder",
          description: "",
          characterIds: "[]",
          avatarPath: null,
          createdAt: "2026-01-01T00:00:00Z",
        },
      ],
    }),
  );
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
  if (testInfo.project.name.includes("mobile")) {
    await page.getByRole("button", { name: "More", exact: true }).click();
    await page.getByRole("menuitem", { name: "Characters", exact: true }).click();
  } else {
    await page.locator('[data-tour="panel-characters"]').click();
  }
  const panel = page.locator('[data-component="RightPanel"]');
  // A panel opened from the top bar moves focus into itself a frame after it mounts. This only checks that it did: once
  // focus is inside the panel it stays put, so the panel can't pull it off the folder header below.
  await expect.poll(() => panel.evaluate((element) => document.activeElement === element)).toBe(true);
  const folder = panel.locator('[data-character-folder-id="escape-folder"]');
  const header = folder.getByRole("button", { name: /Keep this folder/u }).first();
  await expect(header).toHaveAttribute("aria-expanded", "false");
  await header.press("F2");
  const rename = folder.getByRole("textbox");
  await rename.fill("");
  await rename.press("Escape");
  await expect(rename).toHaveCount(0);
  await expect(page.locator('[data-tour="panel-characters"]')).toHaveAttribute("aria-pressed", "true");
  await expect(panel).toBeVisible();
  await expect(folder.getByText("Keep this folder", { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("empty-folder-rename-panel-retained.png") });
  await header.press("Enter");
  await expect(header).toHaveAttribute("aria-expanded", "true");
  await folder.getByRole("button", { name: "Delete folder", exact: true }).press("Escape");
  await expect(page.locator('[data-tour="panel-characters"]')).toHaveAttribute("aria-pressed", "false");
  await expect(panel).not.toBeInViewport();
  await page.screenshot({ path: testInfo.outputPath("expanded-folder-escape-panel-closed.png") });
});

test("shell panel focus returns to its opener and profile import is keyboard reachable", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "This proof covers the desktop top-bar panel toggles.");
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");

  const settingsToggle = page.locator('[data-tour="panel-settings"]');
  await settingsToggle.click();
  const panel = page.locator('[data-component="RightPanel"]');
  await expect(panel).toBeVisible();
  await expect.poll(() => panel.evaluate((element) => document.activeElement === element)).toBe(true);

  await page.getByRole("tab", { name: "Imports", exact: true }).click();
  const importProfile = page.getByRole("button", { name: "Import Profile (JSON/ZIP)", exact: true });
  await expect(importProfile).toBeVisible();
  // Its file input exists only while the picker is open, so there is no hidden input to tab to.
  await expect(page.locator('input[type="file"][accept=".json,.zip,application/json,application/zip"]')).toHaveCount(0);
  await expect(importProfile).toBeEnabled();
  await importProfile.focus();
  await expect.poll(() => importProfile.evaluate((element) => document.activeElement === element)).toBe(true);
  const fileChooserPromise = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  const fileChooser = await fileChooserPromise;
  expect(fileChooser.isMultiple()).toBe(false);
  await fileChooser.setFiles([]);

  await page.keyboard.press("Escape");
  await expect(settingsToggle).toHaveAttribute("aria-pressed", "false");
  await expect.poll(() => settingsToggle.evaluate((element) => document.activeElement === element)).toBe(true);

  const sidebarToggle = page.locator('[data-tour="sidebar-toggle"]');
  await sidebarToggle.click();
  const sidebar = page.locator('[data-component="ChatSidebar"]');
  const search = sidebar.getByRole("textbox", { name: "Search conversations", exact: true });
  await search.fill("no matching chat");
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(sidebar).toBeVisible();
  await search.press("Escape");
  await expect(sidebarToggle).toHaveAttribute("aria-pressed", "false");
  await expect(sidebarToggle).toBeFocused();
});

test("chat sidebar keeps loading while initial requests retry", async ({ page }) => {
  let attempts = 0;
  let finishRetry: () => void = () => undefined;
  const retryPending = new Promise<void>((resolve) => {
    finishRetry = resolve;
  });
  await page.route(/\/api\/chats(?:\?.*)?$/, async (route) => {
    attempts++;
    if (attempts <= 2) return route.fulfill({ status: 503, json: { error: "Temporarily unavailable" } });
    await retryPending;
    await route.fulfill({ json: [] });
  });
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: true, rightPanelOpen: false });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  try {
    await page.goto("/");
    await expect.poll(() => attempts).toBeGreaterThanOrEqual(3);
    const sidebar = page.locator('[data-component="ChatSidebar"]');
    await expect(sidebar.getByRole("status")).toBeVisible();
    await expect(sidebar.getByRole("alert")).toHaveCount(0);
    finishRetry();
    await expect(sidebar.getByRole("status")).toHaveCount(0);
    const activity = sidebar.getByRole("textbox", { name: "Custom activity", exact: true });
    await activity.fill("");
    await activity.press("Escape");
    await expectChatsActive(page, true);
    const search = sidebar.getByRole("textbox", { name: "Search conversations", exact: true });
    await search.fill("unmatched search");
    await search.press("Escape");
    await expect(search).toHaveValue("");
    await expect(sidebar).toBeVisible();
    await search.press("Escape");
    await expectChatsActive(page, false);
  } finally {
    finishRetry();
  }
});

test("recent statuses can be removed individually and stay removed after a reload", async ({ page }, testInfo) => {
  await isolateSyncedUISettings(page);
  await seedUIState(
    page,
    {
      hasCompletedOnboarding: true,
      sidebarOpen: true,
      rightPanelOpen: false,
      userActivity: "Writing",
      recentUserActivities: ["Coffee", "Reading", "Walking", "Cooking"],
    },
    "if-missing",
  );
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");

  const sidebar = page.locator('[data-component="ChatSidebar"]');
  const activity = sidebar.getByRole("textbox", { name: "Custom activity", exact: true });
  const coffee = sidebar.getByRole("button", { name: "Coffee", exact: true });
  const removeCoffee = sidebar.getByRole("button", { name: "Remove recent status: Coffee", exact: true });
  const reading = sidebar.getByRole("button", { name: "Reading", exact: true });
  const cooking = sidebar.getByRole("button", { name: "Cooking", exact: true });
  const action = testInfo.project.name.includes("mobile") ? "tap" : "click";
  await waitForSidebar(page);
  await activity[action]();
  await expect(coffee).toBeVisible();
  await expect(cooking).toHaveCount(0);

  if (action === "tap") {
    await removeCoffee.tap();
  } else {
    await page.keyboard.press("Tab");
    await expect(coffee).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(removeCoffee).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(activity).toBeFocused();
  }
  await expect(coffee).toHaveCount(0);
  await expect(activity).toHaveValue("Writing");
  await expect(cooking).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "{}").state?.recentUserActivities,
        UI_PERSISTENCE.name,
      ),
    )
    .toEqual(["Reading", "Walking", "Cooking"]);

  await page.reload();
  await waitForSidebar(page);
  await activity[action]();
  await expect(coffee).toHaveCount(0);
  await reading[action]();
  await expect(activity).toHaveValue("Reading");
});
