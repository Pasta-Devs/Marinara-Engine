import { waitForPickerWindow } from "./character-picker.js";
import { chooseOption, pickerLabels } from "./select-field.js";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  LOCAL_SIDECAR_CONNECTION_ID,
  MARI_PERMISSIONS_MODES,
  MARI_PERMISSIONS_MODE_LABELS,
} from "@marinara-engine/shared";
import { waitForSidebar } from "./topbar-navigation.js";
import { mockLoopbackAccess, seedUIState } from "./ui-state-fixture.js";
import { SETTINGS_SEARCHABLE_CONTROLS } from "../packages/client/src/lib/settings-registry.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

async function openSheet(page: Page, shortcut = "Control+k") {
  await page.keyboard.press(shortcut);
  const dialog = page.locator('[data-component="GlobalOmnibar"]');
  await dialog.getByRole("button", { name: "Search and Professor Mari settings", exact: true }).click();
  const sheet = dialog.locator('[data-component="GlobalOmnibar.Settings"]');
  await expect(sheet.getByRole("button", { name: "Back", exact: true })).toBeFocused();
  return sheet;
}

async function closeSheet(page: Page) {
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-component="GlobalOmnibar.Settings"]')).toHaveCount(0);
  await page.locator('[data-component="GlobalOmnibar"]').getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.locator('[data-component="GlobalOmnibar"]')).toHaveCount(0);
}

async function inventory(root: Locator) {
  return root.locator('[id^="settings-control-"], [id^="omnibar-setting-"]').evaluateAll((rows) =>
    rows.map((row) => ({
      id: row.id.replace(/^(settings-control-|omnibar-setting-)/, ""),
      controls: Array.from(row.querySelectorAll("input, select, button"))
        .filter((control) => !control.matches("button.cursor-help"))
        .map((control) => ({
          tag: control.tagName,
          type: control.getAttribute("type"),
          text: control.tagName === "BUTTON" ? control.textContent : null,
          min: control.getAttribute("min"),
          max: control.getAttribute("max"),
          step: control.getAttribute("step"),
          options:
            control instanceof HTMLSelectElement
              ? Array.from(control.options).map((o) => ({ value: o.value, label: o.text }))
              : null,
        })),
    })),
  );
}

test.beforeEach(async ({ page }) => {
  await mockLoopbackAccess(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "general",
    omnibarAsideEnabled: false,
  });
  await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/connection-accounts", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/app-settings/feature-model-connections", (route) =>
    route.fulfill({ json: { mariConnectionId: "language", omnibarAsideConnectionId: LOCAL_SIDECAR_CONNECTION_ID } }),
  );
  await page.route("**/api/connections", (route) =>
    route.fulfill({
      json: [
        {
          id: "language",
          name: "Language fixture",
          provider: "openai",
          model: "fixture",
          isDefault: "true",
          defaultForAgents: "false",
        },
        { id: "image", name: "Image fixture", provider: "image_generation" },
      ],
    }),
  );
  await page.route("**/api/professor-mari/workspace/permissions-mode", (route) =>
    route.fulfill({ json: { mode: "auto" } }),
  );
  await page.route("**/api/professor-mari/workspace/skill-gate", (route) => route.fulfill({ json: { enabled: true } }));
  await page.route("**/api/professor-mari/workspace/status*", (route) =>
    route.fulfill({ json: { runtimeSelected: "pi", runtimeActive: "pi", pendingApprovals: [] } }),
  );
  await page.goto("/");
});

async function openFromGeneral(page: Page) {
  await waitForSidebar(page);
  await page.locator("#settings-topic-omnibar").click();
  const sheet = page.locator('[data-component="GlobalOmnibar.Settings"]');
  await expect(sheet.getByRole("button", { name: "Back to Settings", exact: true })).toBeFocused();
  return sheet;
}

async function returnToGeneral(page: Page) {
  await page
    .locator('[data-component="GlobalOmnibar.Settings"]')
    .getByRole("button", { name: "Back to Settings", exact: true })
    .click();
  await expect(page.locator('[data-component="GlobalOmnibar"]')).toHaveCount(0);
  await expect(page.locator("#settings-topic-omnibar")).toBeFocused();
}

test("General, Search and Mari retain every unique control in one canonical view", async ({ page, isMobile }) => {
  const sheet = await openFromGeneral(page);
  const before = await inventory(sheet);
  for (const control of SETTINGS_SEARCHABLE_CONTROLS.filter((c) => c.sectionId === "omnibar"))
    await expect(sheet.locator("#omnibar-setting-" + control.id)).toHaveCount(1);
  await expect(sheet.locator("#omnibar-setting-mari-skill-gate")).toHaveCount(1);
  expect(
    await pickerLabels(page, sheet.locator("#omnibar-setting-mari-permissions-mode").getByRole("combobox")),
  ).toEqual(MARI_PERMISSIONS_MODES.map((mode) => MARI_PERMISSIONS_MODE_LABELS[mode].label));
  expect(await pickerLabels(page, sheet.locator("#omnibar-setting-mari-runtime").getByRole("combobox"))).toEqual([
    "Classic",
    "Pi (experimental)",
  ]);
  await expect(page.locator('[data-component="Settings.SearchAndMari"]')).toHaveCount(0);
  if (!isMobile) {
    await sheet.getByRole("slider", { name: "Search window height", exact: true }).focus();
    await expect(sheet.getByRole("button", { name: "Back to Settings", exact: true })).toBeVisible();
  }
  await returnToGeneral(page);
  for (const shortcut of ["Control+k", "Control+j"]) {
    expect(await inventory(await openSheet(page, shortcut))).toEqual(before);
    await closeSheet(page);
  }
  await page.getByRole("button", { name: "All settings", exact: true }).click();
  await page.getByRole("button", { name: "Open Search and Professor Mari settings", exact: true }).click();
  expect(await inventory(page.locator('[data-component="GlobalOmnibar.Settings"]'))).toEqual(before);
  await page.getByRole("button", { name: "Back to Settings", exact: true }).click();
  await expect(page.getByRole("button", { name: "Topics", exact: true })).toBeVisible();
});

test("Settings search focuses the canonical control and preserves its query on Back and Escape", async ({ page }) => {
  const search = page.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("Permissions mode");
  const result = page.locator("#settings-search-results button").first();
  for (const action of ["Back", "Escape"]) {
    await result.focus();
    await page.keyboard.press("Enter");
    const sheet = page.locator('[data-component="GlobalOmnibar.Settings"]');
    const row = sheet.locator("#omnibar-setting-mari-permissions-mode");
    await expect(row.getByRole("combobox")).toBeFocused();
    await expect(row).toHaveAttribute("data-settings-search-target", "true");
    if (action === "Back") await sheet.getByRole("button", { name: "Back to Settings", exact: true }).click();
    else await page.keyboard.press("Escape");
    await expect(page.locator('[data-component="GlobalOmnibar"]')).toHaveCount(0);
    await expect(search).toHaveValue("Permissions mode");
    await expect(page.locator("#settings-search-results")).toBeVisible();
    await expect(result).toBeFocused();
  }
  await search.fill("Wait after typing");
  await page.locator("#settings-search-results button").first().click();
  const delay = page.locator("#omnibar-setting-quick-answer-delay");
  await expect(delay).toBeFocused();
  await expect(delay.getByRole("button").first()).toBeDisabled();
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("Wait after typing");
});

test("Canonical settings retain setup notes, fallback warnings and direct Mari access", async ({ page }, info) => {
  const sheet = await openFromGeneral(page);
  await sheet.locator("#omnibar-setting-quick-answers").getByRole("switch").check();
  await expect(sheet.getByText("Download a local model or choose a connection to enable quick answers.")).toBeVisible();
  await page.route("**/api/professor-mari/workspace/status*", (route) =>
    route.fulfill({ json: { runtimeSelected: "pi", runtimeActive: "classic", pendingApprovals: [] } }),
  );
  await returnToGeneral(page);
  const refreshed = await openFromGeneral(page);
  await expect(
    refreshed.getByText("This provider cannot run Pi, so Professor Mari uses Classic.", { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("canonical-mari-settings.png") });
});

test("Edits are shared through General, Search and Mari and the model picker remains reachable", async ({
  page,
  isMobile,
}) => {
  const sheet = await openFromGeneral(page);
  const suggestions = sheet.locator("#omnibar-setting-omnibar-suggestions").getByRole("switch");
  const original = await suggestions.isChecked();
  await suggestions.setChecked(!original);
  await returnToGeneral(page);
  const searchSheet = await openSheet(page);
  await expect(searchSheet.locator("#omnibar-setting-omnibar-suggestions").getByRole("switch")).toBeChecked({
    checked: !original,
  });
  await searchSheet.locator("#omnibar-setting-omnibar-suggestions").getByRole("switch").setChecked(original);
  await closeSheet(page);
  const mariSheet = await openSheet(page, "Control+j");
  await expect(mariSheet.locator("#omnibar-setting-omnibar-suggestions").getByRole("switch")).toBeChecked({
    checked: original,
  });
  await closeSheet(page);
  const general = await openFromGeneral(page);
  await general.locator("#omnibar-setting-quick-answers").getByRole("switch").check();
  await general.locator("#omnibar-setting-quick-answer-model button[aria-haspopup='dialog']").click();
  const picker = page.getByRole("dialog", { name: "Model for Search", exact: true });
  await waitForPickerWindow(picker);
  if (isMobile) await picker.getByRole("button", { name: "All connections", exact: true }).click();
  await expect(picker.getByText("Same as Prof. Mari (Language fixture)", { exact: true })).toBeVisible();
  // Escape goes where focus is. Focus leaves the sheet for the picker, and comes back once it closes, a frame later;
  // an Escape pressed while focus is still in the sheet closes the sheet, as a slow CI frame did in the nightly run.
  const focusInSheet = () => general.evaluate((sheet) => sheet.contains(document.activeElement));
  await expect.poll(focusInSheet).toBe(false);
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
  await expect(general).toBeVisible();
  await expect.poll(focusInSheet).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator('[data-component="GlobalOmnibar"]')).toHaveCount(0);
  await expect(page.locator("#settings-topic-omnibar")).toBeFocused();
});

test("Server settings refresh between entry points and failed writes keep their rollback", async ({ page }) => {
  let mode = "auto",
    runtime = "pi",
    enabled = true,
    fail = false;
  await page.route("**/api/professor-mari/workspace/permissions-mode", (route) => {
    if (route.request().method() === "PUT") {
      if (fail) return route.fulfill({ status: 500, json: { error: "Fixture failure" } });
      mode = route.request().postDataJSON().mode;
    }
    return route.fulfill({ json: { mode } });
  });
  await page.route("**/api/professor-mari/workspace/skill-gate", (route) => {
    if (route.request().method() === "PUT") enabled = route.request().postDataJSON().enabled;
    return route.fulfill({ json: { enabled } });
  });
  await page.route("**/api/professor-mari/workspace/runtime", (route) => {
    runtime = route.request().postDataJSON().runtime;
    return route.fulfill({ json: { runtime } });
  });
  await page.route("**/api/professor-mari/workspace/status*", (route) =>
    route.fulfill({ json: { runtimeSelected: runtime, runtimeActive: runtime, pendingApprovals: [] } }),
  );
  const sheet = await openFromGeneral(page);
  const select = sheet.locator("#omnibar-setting-mari-permissions-mode").getByRole("combobox");
  const next = "manual";
  await chooseOption(page, select, "Manual");
  await expect.poll(() => mode).toBe(next);
  await sheet.locator("#omnibar-setting-mari-skill-gate").getByRole("switch").uncheck();
  await expect.poll(() => enabled).toBe(false);
  await chooseOption(page, sheet.locator("#omnibar-setting-mari-runtime").getByRole("combobox"), "Classic");
  await expect.poll(() => runtime).toBe("classic");
  await returnToGeneral(page);
  const direct = await openSheet(page);
  const refreshed = direct.locator("#omnibar-setting-mari-permissions-mode").getByRole("combobox");
  await expect(refreshed).toHaveAttribute("data-value", next);
  await expect(direct.locator("#omnibar-setting-mari-skill-gate").getByRole("switch")).not.toBeChecked();
  await expect(direct.locator("#omnibar-setting-mari-runtime").getByRole("combobox")).toHaveAttribute(
    "data-value",
    "classic",
  );
  fail = true;
  await chooseOption(page, refreshed, "Auto");
  await expect(refreshed).toHaveAttribute("data-value", next);
  expect(mode).toBe(next);
});

test("Clearing history from General clears both existing ranking stores", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem(
      "marinara:omnibar:frecency:v1",
      JSON.stringify([{ resultId: "home", surface: "home", timestamp: Date.now() }]),
    );
    localStorage.setItem(
      "marinara:command-center:ranking:v1",
      JSON.stringify({
        recent: [{ id: "home", lastUsedAt: Date.now(), useCount: 2 }],
        favorites: ["home"],
        frequency: { home: 2 },
      }),
    );
  });
  const sheet = await openFromGeneral(page);
  await sheet.getByRole("button", { name: "Clear search history", exact: true }).click();
  expect(await page.evaluate(() => localStorage.getItem("marinara:omnibar:frecency:v1"))).toBeNull();
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem("marinara:command-center:ranking:v1")!).recent),
  ).toEqual([]);
});

test("Direct Settings opens immediately and stays stable on repeated opens", async ({ page }, info) => {
  for (let opening = 0; opening < 2; opening++) {
    await page.evaluate(() => {
      const frames: Array<{
        opacity: number;
        panelOpacity: number;
        animation: string;
        padding: number;
        height: number;
        width: number;
        missing?: boolean;
      }> = [];
      Reflect.set(window, "settingsOpeningFrames", frames);
      Reflect.set(window, "settingsOpeningDone", false);
      let start: number | null = null;
      const sample = (time: number) => {
        const root = document.querySelector<HTMLElement>('[data-component="GlobalOmnibar"]');
        const panel = document.querySelector<HTMLElement>('[data-component="GlobalOmnibar.Panel"]');
        const sheet = document.querySelector('[data-component="GlobalOmnibar.Settings"]');
        if (root && panel && sheet) {
          if (start === null) start = time;
          const rootStyle = getComputedStyle(root),
            panelStyle = getComputedStyle(panel);
          frames.push({
            opacity: Number(rootStyle.opacity),
            panelOpacity: Number(panelStyle.opacity),
            animation: panelStyle.animationName,
            padding: parseFloat(rootStyle.paddingTop),
            height: panel.offsetHeight,
            width: panel.offsetWidth,
          });
        } else if (start !== null)
          frames.push({
            opacity: 0,
            panelOpacity: 0,
            animation: "none",
            padding: 0,
            height: 0,
            width: 0,
            missing: true,
          });
        if (start === null || time - start < 350) requestAnimationFrame(sample);
        else Reflect.set(window, "settingsOpeningDone", true);
      };
      requestAnimationFrame(sample);
    });
    await openFromGeneral(page);
    await expect.poll(() => page.evaluate(() => Reflect.get(window, "settingsOpeningDone"))).toBe(true);
    const frames = (await page.evaluate(() => Reflect.get(window, "settingsOpeningFrames"))) as Array<{
      opacity: number;
      panelOpacity: number;
      animation: string;
      padding: number;
      height: number;
      width: number;
      missing?: boolean;
    }>;
    await info.attach(`settings-opening-${opening}`, { body: JSON.stringify(frames), contentType: "application/json" });
    expect(frames.length).toBeGreaterThan(1);
    expect(frames.some((frame) => frame.missing)).toBe(false);
    expect(Math.min(...frames.map((frame) => frame.opacity))).toBe(1);
    expect(Math.min(...frames.map((frame) => frame.panelOpacity))).toBe(1);
    expect(frames.every((frame) => frame.animation === "none")).toBe(true);
    for (const dimension of ["padding", "height", "width"] as const)
      expect(
        Math.max(...frames.map((frame) => frame[dimension])) - Math.min(...frames.map((frame) => frame[dimension])),
      ).toBeLessThanOrEqual(1);
    await returnToGeneral(page);
  }
});
