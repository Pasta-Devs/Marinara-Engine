import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { SETTINGS_SECTIONS, SETTINGS_TABS } from "../packages/shared/src/constants/settings-registry.js";
import { clickTopbarPanel, pressGlobalSearchShortcut, waitForSidebar } from "./topbar-navigation.js";
import { mockLoopbackAccess, seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

test.beforeEach(async ({ page }) => {
  await mockLoopbackAccess(page);
  await seedUIState(
    page,
    {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: true,
      rightPanel: "settings",
      settingsTab: "general",
    },
    "if-missing",
  );
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
  await page.goto("/");
  await waitForSidebar(page);
});

test("Illustrator reason toasts are off by default and persist after reload", async ({ page }, info) => {
  const pane = page.locator(".mari-settings-panel-chrome");
  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  const topic = pane.locator("#settings-topic-notifications");
  await topic.click();
  await expect(pane.getByRole("combobox", { name: "Notification position", exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("illustrator-toast-setting.png"), animations: "disabled" });
  const toggle = pane.getByRole("switch", { name: "Illustrator reason toasts", exact: true });
  await expect(toggle).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await page.reload();
  await search.fill("Illustrator reason toasts");
  await search.press("Enter");
  await expect(toggle).toBeChecked();
  await toggle.click();
  await page.reload();
  await search.fill("Illustrator reason toasts");
  await search.press("Enter");
  await expect(toggle).not.toBeChecked();
});

test("Settings search keeps composition keys in the input", async ({ page }) => {
  const search = page.getByRole("searchbox", { name: "Search all settings", exact: true });
  const results = page.locator("#settings-search-results");
  await search.fill("Chat Font Size");
  await expect(results.getByRole("button").first()).toContainText("Chat Font Size");
  for (const key of ["Enter", "ArrowDown", "Escape"]) {
    await search.dispatchEvent("keydown", { key, isComposing: true });
    await expect(results).toBeVisible();
    await expect(search).toBeFocused();
  }
  await search.dispatchEvent("keydown", { key: "Enter", keyCode: 229 });
  await expect(results).toBeVisible();
  await expect(search).toBeFocused();
  await search.press("ArrowDown");
  await expect(results.getByRole("button").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  await expect(results).toBeHidden();
});

test("Settings back navigation restores focus and preserves a control value", async ({ page }) => {
  const search = page.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("Chat Font Size");
  await search.press("Escape");
  await expect(search).toHaveValue("Chat Font Size");
  const topic = page.locator("#settings-topic-application");
  await topic.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#settings-section-application")).toBeFocused();
  const back = page.getByRole("button", { name: "Back to topics", exact: true });
  await back.focus();
  await page.keyboard.press("Enter");
  await expect(topic).toBeFocused();
  await expect(page.locator("#settings-search-results")).toBeHidden();

  await search.focus();
  await search.press("Enter");
  const font = page.locator('#settings-control-chat-font-size input[type="range"]');
  await expect(font).toBeFocused();
  const original = await font.inputValue();
  await font.press("ArrowRight");
  const changed = await font.inputValue();
  expect(changed).not.toBe(original);
  await page.getByRole("button", { name: "Back to search results", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("Chat Font Size");
  await expect(page.locator("#settings-search-results")).toBeVisible();
  await search.press("Enter");
  await expect(font).toHaveValue(changed);
  await font.fill(original);
});

test("App Behavior has no duplicate Search and Professor Mari launcher @desktop-only", async ({ page }) => {
  await page.locator("#settings-topic-application").click();
  await expect(page.locator("#settings-omnibar-row-open")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open Search and Professor Mari settings", exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Back to topics", exact: true }).click();
  await expect(page.locator("#settings-topic-omnibar")).toBeVisible();
});

test("Layout icons switch directly between Topics and All settings", async ({ page }) => {
  const layout = page.getByRole("group", { name: "Settings view", exact: true });
  const all = layout.getByRole("button", { name: "All settings", exact: true });
  const topics = layout.getByRole("button", { name: "Topics", exact: true });
  await expect(layout.getByRole("button")).toHaveCount(2);
  await expect(layout).toHaveText("");
  await all.press("Enter");
  await expect(all).toHaveAttribute("aria-pressed", "true");
  await topics.press("Space");
  await expect(topics).toHaveAttribute("aria-pressed", "true");
  for (const tab of SETTINGS_TABS) {
    await page.getByRole("tab", { name: tab.label, exact: true }).click();
    await all.click();
    await expect(all).toHaveAttribute("aria-pressed", "true");
    await expect(topics).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("heading", { name: "All settings", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Back to topics", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Back to search results", exact: true })).toHaveCount(0);
    await topics.click();
    await expect(topics).toHaveAttribute("aria-pressed", "true");
    await expect(all).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("navigation", { name: "Settings topics", exact: true })).toBeVisible();
  }
});

test("Settings remembers the view across categories, other panels, and reloads", async ({ page }) => {
  const pane = page.locator(".mari-settings-panel-chrome");
  const topics = pane.getByRole("navigation", { name: "Settings topics", exact: true });
  const addons = pane.getByRole("tab", { name: "Addons", exact: true });

  await expect(topics).toBeVisible();
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  await addons.click();
  await expect(pane).toHaveAttribute("data-settings-view", "all");

  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("Show message timestamps");
  await search.press("Enter");
  await expect(pane.getByRole("tab", { name: "Advanced", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(pane.getByRole("switch", { name: "Show message timestamps", exact: true })).toBeFocused();
  await expect(pane.getByRole("button", { name: "Back to search results", exact: true })).toBeVisible();
  await expect(pane.locator("#settings-section-updates")).toBeHidden();
  await addons.click();
  await expect(pane).toHaveAttribute("data-settings-view", "all");

  await clickTopbarPanel(page, "connections");
  await expect(pane).toBeHidden();
  await clickTopbarPanel(page, "settings");
  await expect(pane).toHaveAttribute("data-settings-view", "all");
  await page.reload();
  await expect(pane).toHaveAttribute("data-settings-view", "all");

  await waitForSidebar(page);
  await pane.getByRole("button", { name: "Topics", exact: true }).click();
  await pane.getByRole("tab", { name: "Advanced", exact: true }).click();
  await expect(topics).toBeVisible();
  await clickTopbarPanel(page, "connections");
  await expect(pane).toBeHidden();
  await clickTopbarPanel(page, "settings");
  await expect(topics).toBeVisible();
  await page.reload();
  await expect(topics).toBeVisible();
});

test("Show all keeps retained search reachable through Topics", async ({ page }) => {
  const search = page.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("Chat Font Size");
  await search.press("Enter");
  await expect(page.getByRole("button", { name: "Back to search results", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "All settings", exact: true }).click();
  await expect(page.getByRole("button", { name: "Back to search results", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Topics", exact: true }).click();
  await expect(search).toHaveValue("Chat Font Size");
  // Switching the view leaves the opened result (#10553), so the kept query reopens its results from the search box.
  await search.click();
  await expect(page.locator("#settings-search-results")).toBeVisible();
});

test("Settings topics retain every registered destination @desktop-only", async ({ page }) => {
  const seen = new Set<string>();
  for (const tab of SETTINGS_TABS) {
    await page.getByRole("tab", { name: tab.label, exact: true }).click();
    const topics = page.getByRole("navigation", { name: "Settings topics", exact: true }).getByRole("button");
    for (const id of await topics.evaluateAll((buttons) => buttons.map((button) => button.id))) {
      expect(seen.has(id)).toBe(false);
      seen.add(id);
      await expect(page.locator(`#${id}`)).toBeVisible();
    }
  }
  expect([...seen].sort()).toEqual(SETTINGS_SECTIONS.map((section) => `settings-topic-${section.id}`).sort());
});

for (const entry of ["topic", "search", "all-settings"] as const) {
  test(`Search and Professor Mari settings open canonically from ${entry} and return`, async ({ page }) => {
    let opener;
    if (entry === "search") {
      await page.getByRole("searchbox", { name: "Search all settings", exact: true }).fill("Search and Professor Mari");
      opener = page.locator("#settings-search-results button").first();
    } else if (entry === "all-settings") {
      await page.getByRole("button", { name: "All settings", exact: true }).click();
      opener = page.getByRole("button", { name: "Open Search and Professor Mari settings", exact: true });
    } else opener = page.locator("#settings-topic-omnibar");
    await opener.focus();
    await page.keyboard.press("Enter");
    const sheet = page.locator('[data-component="GlobalOmnibar.Settings"]');
    await expect(sheet).toBeVisible();
    await expect(page.locator('[data-component="Settings.SearchAndMari"]')).toHaveCount(0);
    await sheet.getByRole("button", { name: "Back to Settings", exact: true }).click();
    await expect(page.locator('[data-component="GlobalOmnibar"]')).toHaveCount(0);
    await expect(opener).toBeFocused();
    if (entry === "search") {
      await expect(page.locator("#settings-search-results")).toBeVisible();
      await expect(page.getByRole("searchbox", { name: "Search all settings", exact: true })).toHaveValue(
        "Search and Professor Mari",
      );
    } else if (entry === "all-settings")
      await expect(page.getByRole("button", { name: "Topics", exact: true })).toBeVisible();
  });
}

test("Search opened normally keeps its settings-button focus and Escape behavior", async ({ page }) => {
  const opener = page.getByRole("searchbox", { name: "Search all settings", exact: true });
  await opener.focus();
  await pressGlobalSearchShortcut(page);
  const dialog = page.locator('[data-component="GlobalOmnibar"]');
  const settingsButton = dialog.getByRole("button", { name: "Search and Professor Mari settings", exact: true });
  // The omnibar focuses its search box a frame after it opens. A late frame would take the focus from the button
  // below, and Enter would then open the first result.
  await expect(dialog.getByRole("searchbox", { name: "Search Marinara", exact: true })).toBeFocused();
  await settingsButton.focus();
  await page.keyboard.press("Enter");
  const sheet = page.locator('[data-component="GlobalOmnibar.Settings"]');
  await expect(sheet.getByRole("button", { name: "Back", exact: true })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(settingsButton).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("Appearance lists its topics and retains every control in focused and Show all views", async ({
  page,
}, testInfo) => {
  const pane = page.locator(".mari-settings-panel-chrome");
  const sections = SETTINGS_SECTIONS.filter((section) => section.tab === "appearance");
  const modes = pane.getByRole("group", { name: "Appearance by chat mode", exact: true });
  await pane.getByRole("tab", { name: "Appearance", exact: true }).click();
  const topics = pane.getByRole("navigation", { name: "Settings topics", exact: true }).getByRole("button");
  await expect(topics).toHaveCount(9);
  expect(await topics.evaluateAll((buttons) => buttons.map((button) => button.id))).toEqual(
    sections.map((section) => `settings-topic-${section.id}`),
  );
  await expect(modes).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath("appearance-topics.png") });
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  await page.waitForLoadState("networkidle");
  const atmosphere = pane.locator("#settings-section-motion-backgrounds");
  const icon = await atmosphere.locator("svg").first().boundingBox();
  const title = await atmosphere.getByText("Atmosphere", { exact: true }).boundingBox();
  if (!icon || !title) throw new Error("Missing Atmosphere section icon or title");
  expect(Math.abs(title.y + title.height / 2 - (icon.y + icon.height / 2))).toBeLessThanOrEqual(1);

  const inventory = async (id: string) =>
    pane.locator(`#settings-section-${id}`).evaluate((section) =>
      Array.from(section.querySelectorAll("input,select,textarea,button,[role='switch'],[role='slider']")).map(
        (control) => ({
          tag: control.tagName,
          type: control.getAttribute("type"),
          id: control.id,
          label: control.getAttribute("aria-label"),
          text: control.tagName === "BUTTON" ? control.textContent?.replace(/\s+/g, " ").trim() : null,
          options:
            control instanceof HTMLSelectElement
              ? Array.from(control.options).map((option) => ({ value: option.value, text: option.textContent }))
              : null,
        }),
      ),
    );
  const baseline = new Map<string, Awaited<ReturnType<typeof inventory>>>();
  for (const section of sections) {
    await expect(pane.locator(`#settings-section-${section.id}`)).toBeVisible();
    baseline.set(section.id, await inventory(section.id));
  }
  await expect(modes).toHaveCount(0);
  await pane.getByRole("button", { name: "Topics", exact: true }).click();
  for (const section of sections) {
    await pane.locator(`#settings-topic-${section.id}`).focus();
    await page.keyboard.press("Enter");
    const anchor = pane.locator(`#settings-section-${section.id}`);
    await expect(anchor).toBeFocused();
    expect(await inventory(section.id)).toEqual(baseline.get(section.id));
    for (const other of sections)
      if (other.id !== section.id) await expect(pane.locator(`#settings-section-${other.id}`)).toBeHidden();
    await expect(pane.locator("[data-appearance-group]:visible")).toHaveCount(0);
    await pane.getByRole("button", { name: "Back to topics", exact: true }).focus();
    await page.keyboard.press("Enter");
    await expect(pane.locator(`#settings-topic-${section.id}`)).toBeFocused();
    await expect(topics).toHaveCount(9);
  }
});

test("Appearance search opens Roleplay and Game topics without choosing a mode", async ({ page }) => {
  const pane = page.locator(".mari-settings-panel-chrome");
  for (const [query, id] of [
    ["Roleplay Presentation", "roleplay-messages"],
    ["Game Presentation", "game-presentation"],
  ] as const) {
    const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
    await search.fill(query);
    await pane
      .locator("#settings-search-results")
      .getByRole("button")
      .filter({ has: page.getByText(query, { exact: true }) })
      .first()
      .click();
    await expect(pane.locator(`#settings-section-${id}`)).toBeFocused();
    await pane.getByRole("button", { name: "Back to search results", exact: true }).click();
    await expect(search).toBeFocused();
    await expect(search).toHaveValue(query);
  }
});

test("Floating Settings adapts to its width and keeps the current draft when docked", async ({ page, isMobile }) => {
  test.skip(isMobile, "Settings floats on desktop.");
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await page.locator('[data-component="RightPanel"] .mari-right-panel-header').click({ button: "right" });
  await page.getByRole("menuitem", { name: "Float Settings", exact: true }).click();

  const float = page.locator('[data-component="SettingsFloat"]');
  const panel = float.locator(".mari-settings-panel-chrome");
  const frame = float.locator(".mari-snap-float__panel");
  const grip = float.locator('[data-edge="se"]');
  const resizeTo = async (width: number) => {
    const frameBox = await frame.boundingBox();
    const gripBox = await grip.boundingBox();
    if (!frameBox || !gripBox) throw new Error("The floating Settings resize handle is unavailable");
    const x = gripBox.x + gripBox.width / 2;
    const y = gripBox.y + gripBox.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + width - frameBox.width, y, { steps: 12 });
    await page.mouse.up();
  };

  await expect(panel).toHaveAttribute("data-settings-layout", "medium");
  await resizeTo(450);
  await expect(panel).toHaveAttribute("data-settings-layout", "narrow");
  await expect(panel.getByRole("navigation", { name: "Settings topics" }).getByRole("button")).toHaveCount(9);

  await resizeTo(1038);
  await expect(panel).toHaveAttribute("data-settings-layout", "medium");
  await panel.getByRole("button", { name: "All settings", exact: true }).click();
  await expect
    .poll(async () => {
      const appStyle = await panel.locator("#settings-section-app-style").boundingBox();
      const themes = await panel.locator("#settings-section-theme-library").boundingBox();
      return !!appStyle && !!themes && themes.x >= appStyle.x + appStyle.width && Math.abs(themes.y - appStyle.y) < 2;
    })
    .toBe(true);

  const search = page.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("Theme Library");
  await search.press("Enter");
  await panel.getByRole("button", { name: "Create Theme", exact: true }).click();
  const draft = page.getByPlaceholder("/* Enter your CSS here... */");
  await draft.fill("/* Unsaved floating theme */");
  await expect(draft).toBeFocused();

  const header = await float.locator(".mari-snap-float__header").boundingBox();
  if (!header) throw new Error("The floating Settings header is unavailable");
  await page.mouse.move(header.x + 200, header.y + header.height / 2);
  await page.mouse.down();
  await page.mouse.move(header.x + 270, header.y - 8, { steps: 8 });
  await page.mouse.move(870, 4, { steps: 18 });
  await page.mouse.up();
  await expect(float).toHaveAttribute("data-snap-float", "max");
  await expect(draft).toBeFocused();
  await expect(search).toHaveValue("Theme Library");
  await expect
    .poll(async () => {
      const content = await panel.locator("#settings-section-theme-library").boundingBox();
      const window = await frame.boundingBox();
      if (!content || !window || window.width < 1450) return false;
      const centerOffset = Math.abs(content.x + content.width / 2 - (window.x + window.width / 2));
      return content.width < window.width / 2 && centerOffset < 16;
    })
    .toBe(true);

  // The keyboard way back: the header's off-screen button, shown once focused.
  await float.getByRole("button", { name: "Dock Settings back into the sidebar" }).press("Enter");
  await expect(page.locator(".mari-settings-panel-chrome:visible")).toHaveAttribute("data-settings-layout", "narrow");
  await expect(page.getByRole("heading", { name: "Theme Library", exact: true })).toBeVisible();
  await expect(search).toHaveValue("Theme Library");
  await expect(draft).toHaveValue("/* Unsaved floating theme */");
});
