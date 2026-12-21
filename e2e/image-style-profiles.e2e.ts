import { expect, test } from "@playwright/test";
import { chooseOption } from "./select-field.js";
import { APP_VERSION, mockLoopbackAccess, seedUIState } from "./ui-state-fixture.js";

test.use({ serviceWorkers: "block" });

test.beforeEach(async ({ page }) => {
  await mockLoopbackAccess(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "generations",
  });
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/capability-packages/installed", (route) => route.fulfill({ json: [] }));
  await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), APP_VERSION);
  await page.goto("/");
  // The first page load also waits for Vite to build the app.
  await expect(page.locator(".mari-settings-panel-chrome")).toBeVisible({ timeout: 30_000 });
});

test("Image settings are split into topics and a style profile edits in tabs", async ({ page }, info) => {
  const pane = page.locator(".mari-settings-panel-chrome");
  const topics = pane.getByRole("navigation", { name: "Settings topics", exact: true }).getByRole("button");
  await expect(topics).toHaveText([
    "Overall Generations",
    "Style Profiles",
    "Canvases",
    "Video Generation",
    "Prompt Overrides",
  ]);
  await page.screenshot({ path: info.outputPath("topics.png"), animations: "disabled" });

  await pane.locator("#settings-topic-style-profiles").click();
  const profile = pane.getByRole("combobox", { name: "Style profile", exact: true });
  await expect(profile).toBeVisible();
  await expect(pane.getByRole("searchbox", { name: "Search profiles" })).toBeHidden();
  await chooseOption(page, profile, "Anime");
  // Choosing a profile to edit leaves the default alone; the button moves it.
  await pane.getByRole("button", { name: "Use as default", exact: true }).click();
  await expect(pane.getByRole("button", { name: "Default style", exact: true })).toBeDisabled();

  // One box: each side keeps its own text.
  const pair = pane.getByRole("tablist", { name: "Base tags", exact: true });
  await pane.getByRole("textbox", { name: "Base tags: Positive", exact: true }).fill("bright colors");
  await pair.getByRole("tab", { name: /^Negative/u }).click();
  const negative = pane.getByRole("textbox", { name: "Base tags: Negative", exact: true });
  await expect(negative).not.toHaveValue("bright colors");
  await negative.fill("lens flare");
  await page.screenshot({ path: info.outputPath("general.png"), animations: "disabled" });

  await pane.getByRole("tab", { name: "Per-image tags", exact: true }).click();
  await pane.getByRole("textbox", { name: "Sprite", exact: true }).fill("plain backdrop");
  await page.screenshot({ path: info.outputPath("per-image.png"), animations: "disabled" });

  await pane.getByRole("tab", { name: "Preview prompt", exact: true }).click();
  await chooseOption(page, pane.getByRole("combobox", { name: "Image kind", exact: true }), "Sprite");
  await expect(pane.getByRole("textbox", { name: "Final positive prompt" })).toHaveValue(/bright colors/u);
  await expect(pane.getByRole("textbox", { name: "Final positive prompt" })).toHaveValue(/plain backdrop/u);
  await expect(pane.getByRole("textbox", { name: "Final negative prompt" })).toHaveValue(/lens flare/u);
  await page.screenshot({ path: info.outputPath("preview.png"), animations: "disabled" });

  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("Style profiles");
  await pane.locator("#settings-search-results button", { hasText: "Tune reusable image prompt" }).click();
  await expect(pane.getByRole("tab", { name: "Preview prompt", exact: true })).toBeFocused();
});

test("A wide Settings window lists the profiles beside the editor", async ({ page, isMobile }, info) => {
  test.skip(isMobile, "Settings floats on desktop.");
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.getByRole("button", { name: "Float Settings", exact: true }).click();
  const pane = page.locator('[data-component="SettingsFloat"] .mari-settings-panel-chrome');
  await pane.locator("#settings-topic-style-profiles").click();
  const list = pane.getByRole("navigation", { name: "Style profiles", exact: true });
  await expect(list).toBeVisible();
  await expect(pane.getByRole("combobox", { name: "Style profile", exact: true })).toBeHidden();
  const name = pane.getByRole("textbox", { name: "Name", exact: true });
  const [listBox, nameBox] = [await list.boundingBox(), await name.boundingBox()];
  expect(nameBox!.x).toBeGreaterThan(listBox!.x + listBox!.width);

  await expect(list.getByRole("button", { name: "Anime", exact: true })).toBeVisible();
  await list.getByRole("searchbox", { name: "Search profiles" }).fill("cine");
  await expect(list.getByRole("button", { name: "Anime", exact: true })).toHaveCount(0);
  await list.getByRole("button", { name: "Cinematic", exact: true }).click();
  await expect(name).toHaveValue("Cinematic");
  await pane.getByRole("button", { name: "Clone", exact: true }).click();
  await expect(name).toHaveValue("Cinematic Custom");
  await expect(list.getByRole("button", { name: /^Cinematic Custom/u })).toHaveAttribute("aria-current", "true");
  // Cloning opens the copy but leaves the default alone.
  await expect(pane.getByRole("button", { name: "Use as default", exact: true })).toBeEnabled();
  await expect(list.getByRole("button", { name: /^Auto\s*Default$/u })).toBeVisible();
  // The copy is last in the list, below its fold, so the list scrolls to it.
  await expect(list.getByRole("button", { name: /^Cinematic Custom/u })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("wide.png"), animations: "disabled" });
  const remove = pane.getByRole("button", { name: "Delete", exact: true });
  await expect(remove).toBeEnabled();
  // Both the label and the trash icon keep the chosen accent across a live pulse tick.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const root = page.locator("html");
  for (const pulse of [false, true]) {
    await page.evaluate(async (enabled) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().setAppAccentColor("#14b8a6");
      useUIStore.getState().setAppAccentPulseMode(enabled);
    }, pulse);
    if (pulse) {
      await expect(root).toHaveAttribute("data-marinara-accent-animation", "solid");
      await expect(root).not.toHaveCSS("--primary", "#14b8a6");
    } else {
      await expect(root).not.toHaveAttribute("data-marinara-accent-animation");
      await expect(root).toHaveCSS("--primary", "#14b8a6");
    }
    await expect(remove).toHaveCSS("color", "rgb(20, 184, 166)");
    await expect(remove.locator("svg")).toHaveCSS("stroke", "rgb(20, 184, 166)");
  }
  const confirm = page.getByRole("dialog", { name: "Delete style profile", exact: true });
  await remove.click();
  await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(confirm).toHaveCount(0);
  await expect(list.getByRole("button", { name: /^Cinematic Custom/u })).toHaveCount(1);
  await remove.click();
  // A profile that arrives while the confirmation is open (settings sync) survives the delete.
  await page.evaluate(async () => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    const { imageStyleProfiles, setImageStyleProfiles } = useUIStore.getState();
    const synced = { ...imageStyleProfiles.profiles[0], id: "synced-profile", name: "Synced profile", builtIn: false };
    setImageStyleProfiles({ ...imageStyleProfiles, profiles: [...imageStyleProfiles.profiles, synced] });
  });
  await confirm.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(list.getByRole("button", { name: /^Cinematic Custom/u })).toHaveCount(0);
  await expect(list.getByRole("button", { name: "Synced profile", exact: true })).toHaveCount(1);
});
