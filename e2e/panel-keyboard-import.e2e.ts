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

  await page.getByRole("tab", { name: "Data", exact: true }).click();
  await page.getByRole("button", { name: "All settings", exact: true }).click();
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
  const search = sidebar.getByRole("searchbox", { name: "Search conversations", exact: true });
  await search.fill("no matching chat");
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(sidebar).toBeVisible();
  await search.press("Escape");
  await expect(sidebarToggle).toHaveAttribute("aria-pressed", "false");
  await expect(sidebarToggle).toBeFocused();
});

test("a floating panel moved by its top-bar button keeps focus in its search", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name.includes("mobile"), "Panels float, and are pulled out of their buttons, on desktop.");
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    panelFloats: { characters: { presentation: "float", rect: null, zone: "right", dockWidth: null } },
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");

  // The click that opens the window still moves focus into it.
  const button = page.locator('[data-tour="panel-characters"]');
  await button.click();
  const float = page.locator('[data-component="CharactersFloat"]');
  await expect(float).toHaveAttribute("data-snap-float", "right");
  const section = float.getByRole("region", { name: "Characters", exact: true });
  await expect.poll(() => section.evaluate((element) => document.activeElement === element)).toBe(true);
  const search = float.getByPlaceholder("Search characters/tags", { exact: true });
  await search.click();
  await expect(search).toBeFocused();

  // Pulled past the button's tear distance and let go on the left edge: the open window moves to the left dock.
  const box = await button.boundingBox();
  if (!box) throw new Error("The Characters button has no box");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 60, box.y + 240, { steps: 8 });
  await page.mouse.move(20, 450, { steps: 12 });
  await page.mouse.up();
  await expect(float).toHaveAttribute("data-snap-float", "left");

  await expect(search).toBeFocused();
  await page.keyboard.type("Ari");
  await expect(search).toHaveValue("Ari");
  await page.screenshot({ path: testInfo.outputPath("characters-float-moved-by-button-keeps-focus.png") });
});

test("Float pops Chats and a library panel out into their own free windows (#10224)", async ({ page }, testInfo) => {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: null } }));
  // Seeded once: the reload at the end keeps what the test changed.
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: true, rightPanelOpen: false }, "if-missing");
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
  await expect(page.locator('[data-component="ChatSidebar"]')).toBeVisible();
  if (testInfo.project.name.includes("mobile")) {
    // Phones and tablets keep the sheet: nothing floats there.
    await expect(page.getByRole("button", { name: "Float Chats", exact: true })).toHaveCount(0);
    await page.locator('[data-component="ChatSidebar"] .mari-sidebar-header').click({ button: "right" });
    await expect(page.getByRole("menuitem", { name: "Float Chats", exact: true })).toHaveCount(0);
    return;
  }

  const slot = page.locator('[data-component="SidebarSlot"]');
  const sidebar = await page.locator('[data-component="SidebarSlotPanel"]').boundingBox();
  if (!sidebar) throw new Error("The sidebar has no box");

  /** Picks Float from the panel header's right-click menu: its window opens free, away from where the sidebar was, and says to drag it. */
  async function floatOut(title: string, component: string) {
    const header =
      title === "Chats"
        ? page.locator('[data-component="ChatSidebar"] .mari-sidebar-header')
        : page.locator('[data-component="RightPanel"] .mari-right-panel-header');
    await header.click({ button: "right" });
    await page.getByRole("menuitem", { name: `Float ${title}`, exact: true }).click();
    const window = page.locator(`[data-component="${component}"]`);
    await expect(window).toHaveAttribute("data-snap-float", "free");
    await expect(slot).toHaveAttribute("aria-hidden", "true");
    const panel = window.locator(".mari-snap-float__panel");
    // The opening scale changes the bounding box even after the panel becomes visible.
    await expect(panel).toHaveCSS("transform", "none");
    // Docked where the sidebar was, at its width and full height, it looked as if nothing happened.
    await expect
      .poll(async () => {
        const box = await panel.boundingBox();
        return !!box && Math.abs(box.x - sidebar!.x) > 100 && box.y > sidebar!.y + 20 && box.height < sidebar!.height;
      })
      .toBe(true);
    const hint = window.locator("[data-float-drag-hint]");
    await expect(hint).toHaveText("Drag and drop it");
    await expect(hint).toHaveAttribute("aria-live", "polite");
    // It takes only the room the title and the buttons leave.
    const buttons = window.locator("header > div").last();
    const [hintBox, buttonsBox] = await Promise.all([hint.boundingBox(), buttons.boundingBox()]);
    expect(hintBox!.x + hintBox!.width).toBeLessThanOrEqual(buttonsBox!.x);
    // The keyboard's Dock button, off screen until focused.
    const dock = window.getByRole("button", { name: `Dock ${title} back into the sidebar`, exact: true });
    return { window, panel, hint, dock };
  }

  const chats = await floatOut("Chats", "ChatsFloat");
  await expect(chats.window.locator('[data-component="ChatSidebar"]')).toBeVisible();
  await expect(page.locator('[data-component="ChatSidebarPanel"] [data-component="ChatSidebar"]')).toHaveCount(0);

  // Dragged by its header, it moves and the hint goes.
  const start = (await chats.panel.boundingBox())!;
  const header = (await chats.window.locator("header").boundingBox())!;
  await page.mouse.move(header.x + header.width / 2, header.y + header.height / 2);
  await page.mouse.down();
  await page.mouse.move(header.x + header.width / 2 - 250, header.y + header.height / 2 + 60, { steps: 10 });
  await page.mouse.up();
  await expect(chats.hint).toHaveText("");
  await expect(chats.window).toHaveAttribute("data-snap-float", "free");
  await expect.poll(async () => Math.round((await chats.panel.boundingBox())!.x - start.x)).toBe(-250);

  // Resized from its right edge, it grows.
  const edge = (await chats.window.locator('[data-edge="e"]').boundingBox())!;
  await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
  await page.mouse.down();
  await page.mouse.move(edge.x + edge.width / 2 + 150, edge.y + edge.height / 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await chats.panel.boundingBox())!.width - start.width)).toBe(150);
  await page.screenshot({ path: testInfo.outputPath("chats-float-dragged-resized.png") });

  // A library panel floats the same way from its own header, beside the Chats window.
  await page.locator('[data-tour="panel-characters"]').click();
  await expect(slot).toHaveAttribute("aria-hidden", "false");
  const characters = await floatOut("Characters", "CharactersFloat");
  await expect(chats.window).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("characters-float-beside-chats.png") });

  // Dock, from the header's right-click menu, puts it back, and the hint goes with the window.
  await characters.window.locator("header").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Dock Characters back into the sidebar", exact: true }).click();
  await expect(characters.window).toHaveCount(0);
  await expect(slot).toHaveAttribute("aria-hidden", "false");
  // The keyboard's Float button is back in the sidebar's header, and shows once focused.
  const floatAgain = page.getByRole("button", { name: "Float Characters", exact: true });
  await floatAgain.focus();
  await expect(floatAgain).toBeFocused();

  // Reopened after a reload, the window does not say it again: only Float does.
  await page.reload();
  await page.locator('[data-tour="sidebar-toggle"]').click();
  await expect(chats.window).toHaveAttribute("data-snap-float", "free");
  await expect(chats.dock).toHaveCount(1);
  await expect(chats.hint).toHaveText("");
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
    const search = sidebar.getByRole("searchbox", { name: "Search conversations", exact: true });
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
