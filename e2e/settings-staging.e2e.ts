import { waitForPickerWindow } from "./character-picker.js";
import { chooseOption } from "./select-field.js";
import { pressGlobalSearchShortcut, waitForSidebar } from "./topbar-navigation.js";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { UI_PERSISTENCE } from "../packages/client/src/lib/ui-persistence.js";
import { ONE_THEME, isolateSyncedUISettings, mockLoopbackAccess, seedUIState } from "./ui-state-fixture.js";
const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

test.beforeEach(async ({ page }) => {
  await mockLoopbackAccess(page);
  await isolateSyncedUISettings(page);
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: true,
    rightPanel: "settings",
    settingsTab: "general",
  });
  await page.addInitScript((v) => localStorage.setItem("marinara:whats-new:seen-version", v), version);
  await page.goto("/");
});

test("New staging settings remain reachable through topic navigation and search", async ({ page }) => {
  const pane = page.locator(".mari-settings-panel-chrome");
  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  for (const [query, id] of [
    ["Compact app header", "compact-app-header"],
    ["Full-width top bar", "full-width-top-bar"],
    ["Chat Settings in the top bar", "chat-settings-in-top-bar"],
    ["World State in the top bar", "world-state-in-top-bar"],
    ["Save generated images as WebP", "generated-image-webp"],
    ["Chat area width", "roleplay-chat-width"],
    ["Narrator's Avatar Borders", "narrator-avatar-borders"],
    ["Previous revisions to keep", "extension-revision-limit"],
    ["UI Editor", "ui-element-styles"],
  ] as const) {
    await search.fill(query);
    await search.press("Enter");
    await expect(pane.locator(`#settings-control-${id}`)).toBeVisible();
    await expect(pane.locator(`#settings-control-${id}`)).toHaveAttribute("data-settings-search-target", "true");
  }
  await pane.getByRole("tab", { name: "Images & Video", exact: true }).click();
  await pane.locator("#settings-topic-overall-generations").click();
  const webp = pane.locator("#settings-control-generated-image-webp").getByRole("switch");
  await pane.getByText("Save generated images as WebP", { exact: true }).click();
  await expect(webp).toBeChecked();
  await expect(pane.locator("#settings-control-generated-image-webp-quality input")).toHaveValue("95");
  await pane.getByText("Save generated images as WebP", { exact: true }).click();
  await expect(webp).not.toBeChecked();
  await pane.getByRole("tab", { name: "Addons", exact: true }).click();
  await pane.locator("#settings-topic-personal-extensions").click();
  await expect(pane.locator("#settings-section-extension-history")).toBeHidden();
  await pane.getByRole("button", { name: "All settings", exact: true }).click();
  await expect(pane.locator("#settings-section-extension-history")).toBeVisible();
});

for (const theme of ONE_THEME) {
  test(`UI Editor opens from Settings, saves and reverts, and retains screen picking (${theme})`, async ({
    page,
  }, info) => {
    await seedUIState(page, { theme }, "merge");
    await page.reload();
    const pane = page.locator(".mari-settings-panel-chrome");
    await pane.getByRole("searchbox", { name: "Search all settings", exact: true }).fill("UI Editor");
    await page.keyboard.press("Enter");
    const styles = pane.locator("#settings-control-ui-element-styles");
    await expect(styles).toBeVisible();
    await chooseOption(page, styles.getByRole("combobox", { name: "What to change" }), "Whole app");
    const editor = page.getByRole("dialog", { name: "Whole app", exact: true });
    await waitForPickerWindow(editor);
    const opacity = editor.getByRole("slider", { name: "Opacity", exact: true });
    await opacity.fill("80");
    await editor.getByRole("button", { name: "Revert", exact: true }).click();
    await opacity.fill("85");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await expect(opacity).toHaveValue("85");
    await page.screenshot({ path: info.outputPath(`ui-editor-${theme}.png`), animations: "disabled" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await editor.getByRole("button", { name: "Pick on screen", exact: true }).click();
    const screenPicker = page.getByRole("dialog", { name: "Pick on screen", exact: true });
    await expect(screenPicker).toBeVisible();
    await page.locator('[data-component="TopBar"]').click();
    await expect(screenPicker).toHaveCount(0);
    const pickedEditor = page.locator('[role="dialog"][data-ui-style-editor]');
    await expect(pickedEditor.getByRole("combobox", { name: "What to change" })).not.toHaveAttribute("data-value", "");
    await waitForPickerWindow(pickedEditor);
    await pickedEditor.getByRole("button", { name: "Close", exact: true }).click();
    // Mobile deliberately steps aside for the editor; reopen the existing Settings pane.
    await pressGlobalSearchShortcut(page);
    const global = page.locator('[data-component="GlobalOmnibar"]');
    await global.getByRole("searchbox", { name: "Search Marinara" }).fill("UI Editor");
    await global.locator('[data-result-id="settings-control:ui-element-styles"]').click();
    await expect(styles).toBeVisible();
    await waitForSidebar(page);
    await styles.getByRole("button", { name: "Pick on screen", exact: true }).click();
    const picker = page.getByRole("dialog", { name: "Pick on screen", exact: true });
    await expect(picker).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
  });
}

test("Appearance controls keep their explanations behind help", async ({ page, isMobile }) => {
  const pane = page.locator(".mari-settings-panel-chrome");
  const search = pane.getByRole("searchbox");
  for (const [query, id, copy] of [
    ["Desktop sidebar width", "desktop-sidebar-width", "Resizes the sidebar that Chats and the panels share."],
    ["Desktop sidebar side", "desktop-sidebar-side", "Docks Chats and panels on the chosen side."],
    [
      "Custom bubble width",
      "conversation-bubble-width",
      "Sets how wide bubbles can get in the Bubbles layout on wide screens.",
    ],
    [
      "Custom message box width",
      "conversation-message-box-width",
      "Narrows and centers the message box on wide screens.",
    ],
  ] as const) {
    // A previous tap can leave the pointer over the next help icon as search scrolls the row into view.
    await page.mouse.move(0, 0);
    await search.fill(query);
    await search.press("Enter");
    const row = pane.locator("#settings-control-" + id);
    await expect(row).toHaveAttribute("data-settings-search-target", "true");
    const tip = page.getByText(copy, { exact: true });
    await expect(tip).toBeHidden();
    const help = row.getByRole("button", { name: "Show help", exact: true });
    if (isMobile) await help.tap();
    else await help.focus();
    await expect(tip).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(tip).toBeHidden();
    await expect(row).toBeVisible();
  }
});

test("Escape closes a pinned help bubble before Settings when focus has moved off it", async ({ page }) => {
  const pane = page.locator(".mari-settings-panel-chrome");
  await pane.waitFor();
  await waitForSidebar(page);
  // A topic takes focus two animation frames after it opens. Hold the app's frames, so that, as on a slow phone, the
  // focus moves after the help bubble has opened.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await pane.locator("#settings-topic-application").click();
  const help = pane.locator("#settings-control-language").getByRole("button", { name: "Show help", exact: true });
  const tip = page.getByText("Language that Marinara Engine uses. Does not affect chat messages or AI prompts.", {
    exact: true,
  });
  await help.click();
  await expect(help).toBeFocused();
  await expect(tip).toBeVisible();
  await page.clock.resume();
  await expect(pane.locator("#settings-section-application")).toBeFocused();
  await expect(tip).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(tip).toBeHidden();
  // A closing panel stays visible while it slides away on a wide screen, so read the button too.
  await expect(page.locator('[data-component="TopBar"] [data-tour="panel-settings"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(pane).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pane).toBeHidden();
});

test("Language and image settings use the requested wording and language grouping", async ({ page }, info) => {
  const writes: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/docs/language") && request.method() !== "GET") writes.push(request.url());
  });
  const pane = page.locator(".mari-settings-panel-chrome");
  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("Documentation Language");
  await search.press("Enter");
  await expect(pane.locator("#settings-control-docs-language")).toHaveAttribute("data-settings-search-target", "true");
  const help = pane
    .locator("#settings-control-docs-language")
    .getByRole("button", { name: "Documentation language help" });
  const copy = page.getByText("Language for built-in guides and documentation.", {
    exact: true,
  });
  await help.focus();
  await expect(copy).toBeVisible();
  await help.press("Escape");
  await expect(copy).toBeHidden();
  await help.click();
  await expect(copy).toBeVisible();
  await help.press("Escape");
  const language = pane.locator("#settings-control-language");
  await language.getByRole("button", { name: "Show help", exact: true }).click();
  await expect(
    page.getByText("Language that Marinara Engine uses. Does not affect chat messages or AI prompts.", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  const docs = pane.locator("#settings-control-docs-language");
  expect(await docs.evaluate((element) => element.previousElementSibling?.id)).toBe("settings-control-language");
  await expect(docs).toHaveCSS("border-top-width", "0px");
  await expect(docs.getByText("Missing translations use English.", { exact: true })).toHaveCount(0);
  await expect(
    pane.getByText("Downloads the selected pack for offline use. Missing translations use English.", { exact: true }),
  ).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("language-group.png"), animations: "disabled" });
  const images = pane.locator("#settings-control-load-remote-message-images");
  await expect(images.getByText("Automatically load external images", { exact: true })).toBeVisible();
  await images.getByRole("button", { name: "Show help", exact: true }).click();
  await expect(page.getByText("Automatically loads external images in chat messages.", { exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

for (const theme of ONE_THEME) {
  test(`UI Editor keeps or discards its draft in an app dialog (${theme})`, async ({ page }, info) => {
    const nativeDialogs: string[] = [];
    page.on("dialog", async (dialog) => {
      nativeDialogs.push(dialog.message());
      await dialog.dismiss();
    });
    await seedUIState(
      page,
      {
        theme,
        rightPanelOpen: true,
        rightPanel: "settings",
        settingsTab: "general",
        uiStyleOverrides: { app: { opacity: 90 } },
      },
      "merge",
    );
    await page.reload();
    const pane = page.locator(".mari-settings-panel-chrome");
    const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
    await search.fill("UI Editor");
    await search.press("Enter");
    await chooseOption(
      page,
      pane.locator("#settings-control-ui-element-styles").getByRole("combobox", { name: "What to change" }),
      "Whole app",
    );
    const editor = page.getByRole("dialog", { name: "Whole app", exact: true });
    const opacity = editor.getByRole("slider", { name: "Opacity", exact: true });
    const close = editor.getByRole("button", { name: "Close", exact: true });
    const confirmation = page.getByRole("dialog", { name: "UI Editor", exact: true });
    await expect(opacity).toHaveValue("90");
    await opacity.fill("80");
    await close.press("Enter");
    await expect(confirmation.getByText("Discard unsaved changes?", { exact: true })).toBeVisible();
    await expect(confirmation.getByRole("button", { name: "Keep editing", exact: true })).toBeFocused();
    expect(await confirmation.evaluate((node) => Number(getComputedStyle(node).zIndex))).toBeGreaterThan(
      await editor.evaluate((node) => Number(getComputedStyle(node).zIndex)),
    );
    await page.screenshot({ path: info.outputPath(`ui-editor-confirm-${theme}.png`), animations: "disabled" });
    await waitForPickerWindow(confirmation);
    await confirmation.getByRole("button", { name: "Keep editing", exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(close).toBeFocused();
    await expect(opacity).toHaveValue("80");
    await expect(editor.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    await opacity.focus();
    await opacity.press("Escape");
    await expect(confirmation).toBeVisible();
    // Focus can still be outside the phone sheet during its opening frame.
    await page.evaluate(() => (document.activeElement as HTMLElement)?.blur());
    await page.keyboard.press("Escape");
    await expect(confirmation).toHaveCount(0);
    await expect(opacity).toHaveValue("80");
    await close.click();
    await waitForPickerWindow(confirmation);
    await confirmation.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(editor).toHaveCount(0);
    await expect(confirmation).toHaveCount(0);
    expect(
      await page.evaluate(
        (name) => JSON.parse(localStorage.getItem(name)!).state.uiStyleOverrides,
        UI_PERSISTENCE.name,
      ),
    ).toEqual({ app: { opacity: 90 } });
    await pressGlobalSearchShortcut(page);
    const global = page.locator('[data-component="GlobalOmnibar"]');
    await global.getByRole("searchbox", { name: "Search Marinara" }).fill("UI Editor");
    await global.locator('[data-result-id="settings-control:ui-element-styles"]').click();
    await waitForSidebar(page);
    await chooseOption(
      page,
      pane.locator("#settings-control-ui-element-styles").getByRole("combobox", { name: "What to change" }),
      "Whole app",
    );
    await expect(opacity).toHaveValue("90");
    await waitForPickerWindow(editor);
    await close.click();
    await expect(editor).toHaveCount(0);
    await expect(confirmation).toHaveCount(0);
    expect(nativeDialogs).toEqual([]);
  });
}

test("UI style preset and reset confirmations preserve data when canceled", async ({ page }) => {
  const nativeDialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    nativeDialogs.push(dialog.message());
    await dialog.dismiss();
  });
  await seedUIState(
    page,
    {
      uiStyleOverrides: { app: { opacity: 90 } },
      uiStylePresets: [{ id: "confirmation-test", name: "Test preset", overrides: { app: { opacity: 65 } } }],
    },
    "merge",
  );
  await page.reload();
  const pane = page.locator(".mari-settings-panel-chrome");
  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("UI Editor");
  await search.press("Enter");
  const styles = pane.locator("#settings-control-ui-element-styles");
  const confirmation = page.getByRole("dialog", { name: "UI Editor", exact: true });
  const saved = () =>
    page.evaluate((name) => JSON.parse(localStorage.getItem(name)!).state.uiStyleOverrides, UI_PERSISTENCE.name);
  await styles.getByRole("button", { name: "Reset all", exact: true }).click();
  await waitForPickerWindow(confirmation);
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect.poll(saved).toEqual({ app: { opacity: 90 } });
  // A question opened from the keyboard over a pinned help bubble takes Escape first.
  const help = pane
    .locator("#settings-control-dice-rolls-as-text")
    .getByRole("button", { name: "Show help", exact: true });
  await help.click();
  await styles.getByRole("button", { name: "Reset all", exact: true }).press("Enter");
  await expect.poll(() => confirmation.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
  await expect(help).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(confirmation).toBeHidden();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(help).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator('[data-component="TopBar"] [data-tour="panel-settings"]')).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect.poll(saved).toEqual({ app: { opacity: 90 } });
  await styles.getByRole("button", { name: "Apply", exact: true }).click();
  await waitForPickerWindow(confirmation);
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect.poll(saved).toEqual({ app: { opacity: 90 } });
  await styles.getByRole("button", { name: "Apply", exact: true }).click();
  await waitForPickerWindow(confirmation);
  await confirmation.getByRole("button", { name: "Apply", exact: true }).click();
  await expect.poll(saved).toEqual({ app: { opacity: 65 } });
  await styles.getByRole("button", { name: "Delete preset", exact: true }).click();
  await waitForPickerWindow(confirmation);
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(styles.getByText("Test preset", { exact: true })).toBeVisible();
  await styles.getByRole("button", { name: "Delete preset", exact: true }).click();
  await waitForPickerWindow(confirmation);
  await confirmation.getByRole("button", { name: "Delete preset", exact: true }).click();
  await expect(styles.getByText("Test preset", { exact: true })).toHaveCount(0);
  await expect.poll(saved).toEqual({ app: { opacity: 65 } });
  await styles.getByRole("button", { name: "Reset all", exact: true }).click();
  await waitForPickerWindow(confirmation);
  await confirmation.getByRole("button", { name: "Reset all", exact: true }).click();
  await expect.poll(saved).toEqual({});
  await expect(styles.getByRole("button", { name: "Reset all", exact: true })).toBeDisabled();
  expect(nativeDialogs).toEqual([]);
});

test("A help bubble closed with Escape under a closing question stays closed until the mouse moves", async ({
  page,
}) => {
  await seedUIState(page, { uiStyleOverrides: { app: { opacity: 90 } } }, "merge");
  // Jump to the setting without the smooth scroll, which would move the help button away from under the mouse.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  const pane = page.locator(".mari-settings-panel-chrome");
  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("UI Editor");
  await search.press("Enter");
  const styles = pane.locator("#settings-control-ui-element-styles");
  await expect(styles).toHaveAttribute("data-settings-search-target", "true");
  await page.emulateMedia({ reducedMotion: null });
  const question = page.getByRole("dialog", { name: "UI Editor", exact: true });
  const help = pane
    .locator("#settings-control-dice-rolls-as-text")
    .getByRole("button", { name: "Show help", exact: true });
  // The closing question covers the button until its timer removes it, and the clock below holds that timer. So the
  // second Escape comes before the browser reports the mouse on the button again, on a slow machine too.
  await page.addStyleTag({
    content: '[role="dialog"], [role="dialog"] * { pointer-events: auto !important; transition: none !important; }',
  });
  await page.clock.install();
  for (const [round, reopenBy] of ["moving on the button", "leaving and coming back"].entries()) {
    await help.click({ position: { x: 3, y: 3 } });
    await styles.getByRole("button", { name: "Reset all", exact: true }).press("Enter");
    await expect.poll(() => question.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);
    await expect(help).toHaveAttribute("aria-expanded", "true");
    await page.clock.pauseAt(Date.now() + (round + 1) * 60_000);
    await page.keyboard.press("Escape");
    // Focus goes back to Reset all one frame later.
    await page.clock.runFor(100);
    await page.keyboard.press("Escape");
    await expect(help).toHaveAttribute("aria-expanded", "false");
    await expect(question).toHaveCount(1);
    const entered = help.evaluate(
      (button) => new Promise<void>((done) => button.addEventListener("mouseenter", () => done(), { once: true })),
    );
    await page.clock.resume();
    await expect(question).toHaveCount(0);
    await entered;
    await page.waitForTimeout(300);
    await expect(help).toHaveAttribute("aria-expanded", "false");
    if (reopenBy === "leaving and coming back") await page.mouse.move(0, 0);
    await help.hover({ position: { x: 6, y: 6 } });
    await expect(help).toHaveAttribute("aria-expanded", "true");
    await page.mouse.move(0, 0);
    await expect(help).toHaveAttribute("aria-expanded", "false");
  }
  // Escape pressed while the mouse is somewhere else does not hold back the next hover.
  await help.focus();
  await expect(help).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(help).toHaveAttribute("aria-expanded", "false");
  await help.hover();
  await expect(help).toHaveAttribute("aria-expanded", "true");
});

for (const permission of ["granted", "denied"] as const) {
  test(`Settings help explains actions and keeps notification permission details (${permission})`, async ({ page }) => {
    await page.addInitScript((value) => {
      if ("Notification" in window) {
        Object.defineProperty(Notification, "permission", { configurable: true, get: () => value });
      }
    }, permission);
    await page.reload();
    const pane = page.locator(".mari-settings-panel-chrome");
    const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
    for (const [query, id, copy] of [
      [
        "Text Outline / Stroke",
        "text-outline-width",
        "Adds an outline around chat text. Set the width to 0 to turn it off.",
      ],
      [
        "Add CYOA choices to draft",
        "add-cyoa-choices-to-message",
        "Adds selected CYOA choices to your draft so you can edit or combine them before sending.",
      ],
      [
        "Reroll past the newest swipe",
        "reroll-past-newest-swipe",
        "Creates another AI response when you press Right Arrow or swipe left past the newest alternative. Requires intuitive swipe navigation.",
      ],
      [
        "Mouse navigation in Game mode",
        "game-middle-mouse-navigation",
        "Scroll through past narration. Clicking the scene background works like Reveal or Next. The on-screen Return button jumps back to your place in the latest narration.",
      ],
      [
        "Up arrow edits last message",
        "up-arrow-edits-last-message",
        "Press the up arrow in an empty message box to edit the latest message, including AI replies. Works in Conversation and Roleplay.",
      ],
    ] as const) {
      await search.fill(query);
      await search.press("Enter");
      const control = pane.locator(`#settings-control-${id}`);
      await expect(control).toHaveAttribute("data-settings-search-target", "true");
      const help = control.getByRole("button", { name: "Show help", exact: true }).first();
      await help.click();
      await expect(page.getByText(copy, { exact: true })).toBeVisible();
      await help.press("Escape");
    }
    await pane.getByRole("tab", { name: "General", exact: true }).click();
    await pane.locator("#settings-topic-notifications").click();
    const position = pane.locator("#settings-control-notification-position");
    const positionCopy = "Choose where error messages and other notifications appear.";
    await expect(position.getByText(positionCopy, { exact: true })).toHaveCount(0);
    const positionHelp = position.getByRole("button", { name: "Show help", exact: true });
    await positionHelp.click();
    await expect(page.getByText(positionCopy, { exact: true })).toBeVisible();
    await positionHelp.press("Escape");
    await expect(page.getByText(positionCopy, { exact: true })).toBeHidden();
    await expect(position.getByRole("combobox", { name: "Notification position", exact: true })).toBeVisible();
    const soundHeading = pane.getByText("Message Reply Sounds", { exact: true }).locator("..");
    const headingHelp = soundHeading.getByRole("button", { name: "Show help", exact: true });
    await headingHelp.click();
    await expect(page.getByText("Plays a sound when you receive a new chat message.", { exact: true })).toBeVisible();
    await headingHelp.press("Escape");
    const replySound = pane.getByText("Reply sound", {
      exact: true,
    });
    await expect(replySound).toHaveCount(1);
    await expect(pane.getByText("MP3 / WAV / OGG / M4A / MP4 / WebM - up to 10 MB", { exact: true })).toBeVisible();
    const customSoundHelp = replySound.locator("..").getByRole("button", { name: "Show help", exact: true });
    await customSoundHelp.click();
    await expect(
      page.getByText("The sound that plays when you receive a message reply.", { exact: true }),
    ).toBeVisible();
    await customSoundHelp.press("Escape");
    const soundHelp = pane
      .locator("#settings-control-notification-unfocused-only")
      .getByRole("button", { name: "Show help", exact: true });
    await soundHelp.click();
    await expect(
      page.getByText("Allows notification sounds when Marinara is your active window.", { exact: true }),
    ).toBeVisible();
    await soundHelp.press("Escape");
    const table = pane.getByRole("table", { name: "System Notifications", exact: true });
    const checkbox = table.locator("#settings-control-browser-background-notifications").getByRole("switch");
    const wasChecked = await checkbox.isChecked();
    const automaticHelp = table
      .getByRole("rowheader", { name: /^Automatic Conversation replies/ })
      .getByRole("button", { name: "Show help", exact: true });
    await automaticHelp.click();
    await expect(
      page.getByText("Shows a notification when an automatic Conversation reply arrives.", { exact: true }),
    ).toBeVisible();
    await automaticHelp.press("Escape");
    const requestedHelp = table
      .getByRole("rowheader", { name: /^Generation completions/ })
      .getByRole("button", { name: "Show help", exact: true });
    await requestedHelp.click();
    await expect(
      page.getByText("Shows a notification when a generation you requested finishes.", { exact: true }),
    ).toBeVisible();
    await requestedHelp.press("Escape");
    if (permission === "denied" && (await page.evaluate(() => "Notification" in window))) {
      const browserHelp = table
        .getByRole("columnheader", { name: /^Browser/ })
        .getByRole("button", { name: "Show help", exact: true });
      await browserHelp.click();
      await expect(
        page.getByText(/Browser notifications are blocked\. Reset this site's notification permission/),
      ).toBeVisible();
      await browserHelp.press("Escape");
    }
    const androidHelp = table
      .getByRole("columnheader", { name: /^Android/ })
      .getByRole("button", { name: "Show help", exact: true });
    await expect(table.locator("#settings-control-mobile-background-notifications").getByRole("switch")).toBeDisabled();
    await expect(table.locator("#settings-control-mobile-generation-notifications").getByRole("switch")).toBeDisabled();
    await androidHelp.click();
    await expect(page.getByText("Requires the Marinara Android app.", { exact: true })).toBeVisible();
    await androidHelp.press("Escape");
    expect(await checkbox.isChecked()).toBe(wasChecked);
    await expect(pane).toBeVisible();
  });
}

for (const storedUnfocusedOnly of [false, true]) {
  test(`Focused reply sounds preserve stored behavior and agree with Search (stored ${storedUnfocusedOnly})`, async ({
    page,
  }, info) => {
    await seedUIState(page, { notificationSoundsOnlyWhenUnfocused: storedUnfocusedOnly }, "merge");
    await page.reload();
    await waitForSidebar(page);
    await page.locator("#settings-topic-notifications").click();
    const row = page.locator("#settings-control-notification-unfocused-only");
    const input = row.getByRole("switch");
    const original = !storedUnfocusedOnly;
    await expect(input).toBeChecked({ checked: original });
    await page.screenshot({ path: info.outputPath("message-reply-sounds.png"), animations: "disabled" });
    await row.getByText("Play sounds when Marinara is focused", { exact: true }).click();
    await expect(input).toBeChecked({ checked: !original });
    const stored = () =>
      page.evaluate(
        (name) => JSON.parse(localStorage.getItem(name)!).state.notificationSoundsOnlyWhenUnfocused,
        UI_PERSISTENCE.name,
      );
    await expect.poll(stored).toBe(original);
    // A fresh page reads the save without this page's init script reseeding it.
    const restored = await page.context().newPage();
    await mockLoopbackAccess(restored);
    await isolateSyncedUISettings(restored);
    await restored.goto("/");
    await waitForSidebar(restored);
    await restored.locator("#settings-topic-notifications").click();
    await expect(restored.locator("#settings-control-notification-unfocused-only").getByRole("switch")).toBeChecked({
      checked: !original,
    });
    await restored.close();
    await pressGlobalSearchShortcut(page);
    const dialog = page.locator('[data-component="GlobalOmnibar"]');
    await dialog
      .getByRole("searchbox", { name: "Search Marinara", exact: true })
      .fill("Play sounds when Marinara is focused");
    const quickToggle = dialog
      .locator('[data-result-id="settings-control:notification-unfocused-only"]')
      .getByRole("switch");
    await expect(quickToggle).toBeChecked({ checked: !original });
    await quickToggle.press("Space");
    await expect(quickToggle).toBeChecked({ checked: original });
    await expect.poll(stored).toBe(storedUnfocusedOnly);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(input).toBeChecked({ checked: original });
  });
}

test("System notifications share a positive focus setting and keep delivery switches independent", async ({
  page,
}, info) => {
  if (info.project.name.startsWith("mobile")) await page.setViewportSize({ width: 320, height: 800 });
  await page.addInitScript(() => {
    Object.defineProperty(window, "Notification", {
      configurable: true,
      value: class {
        static permission = "granted";
      },
    });
    Object.defineProperty(window, "MarinaraAndroid", {
      configurable: true,
      value: {
        getNotificationPermission: () => "granted",
        requestNotificationPermission: () => {},
        showNotification: () => {},
      },
    });
  });
  await page.reload();
  const pane = page.locator(".mari-settings-panel-chrome");
  await waitForSidebar(page);
  await pane.locator("#settings-topic-notifications").click();
  const sounds = pane.getByRole("group", { name: "Message Reply Sounds", exact: true });
  await expect(sounds.locator("#settings-control-notification-unfocused-only")).toBeVisible();
  const system = pane.getByRole("group", { name: "System Notifications", exact: true });
  const table = system.getByRole("table", { name: "System Notifications", exact: true });
  await expect(table.getByRole("columnheader")).toHaveText(["Notify me about", "Browser", "Android"]);
  await expect(table.getByRole("rowheader")).toHaveText(["Automatic Conversation replies", "Generation completions"]);
  await expect(system.locator("#settings-control-notifications-when-focused + table")).toHaveCount(1);
  expect(
    await table.evaluate(
      (element) =>
        element.scrollWidth <= element.clientWidth &&
        element.getBoundingClientRect().right <= element.parentElement!.getBoundingClientRect().right + 1,
    ),
  ).toBe(true);
  const focusRow = system.locator("#settings-control-notifications-when-focused");
  const focusLabel = await focusRow
    .getByText("Show notifications when Marinara is focused", { exact: true })
    .boundingBox();
  const eventHeader = await table.getByRole("columnheader", { name: "Notify me about", exact: true }).boundingBox();
  expect(Math.abs(focusLabel!.x - eventHeader!.x)).toBeLessThanOrEqual(1);
  const focused = focusRow.getByRole("switch");
  await expect(focused).not.toBeChecked();
  const soundOnlyWhenUnfocused = await page.evaluate(
    (name) => JSON.parse(localStorage.getItem(name)!).state.notificationSoundsOnlyWhenUnfocused,
    UI_PERSISTENCE.name,
  );
  const deliveries = [
    [
      "browser-background-notifications",
      "Automatic reply browser notifications",
      "Browser notifications enabled for autonomous messages.",
    ],
    [
      "mobile-background-notifications",
      "Automatic reply Android notifications",
      "Android notifications enabled for autonomous messages.",
    ],
    [
      "browser-generation-notifications",
      "Generation completion browser notifications",
      "Browser notifications enabled for generation completions.",
    ],
    [
      "mobile-generation-notifications",
      "Generation completion Android notifications",
      "Android notifications enabled for generation completions.",
    ],
  ] as const;
  for (const [id, label, confirmation] of deliveries) {
    const row = table.locator(`#settings-control-${id}`);
    const control = row.getByRole("switch", { name: label, exact: true });
    await expect(control).not.toBeChecked();
    if (id === "mobile-generation-notifications") await control.press("Space");
    else await control.click();
    await expect(control).toBeChecked();
    await expect(page.getByText(confirmation, { exact: true })).toBeVisible();
  }
  await focusRow.getByText("Show notifications when Marinara is focused", { exact: true }).click();
  await expect(focused).toBeChecked();
  await expect
    .poll(() =>
      page.evaluate(
        (name) => JSON.parse(localStorage.getItem(name)!).state.notificationsWhenFocused,
        UI_PERSISTENCE.name,
      ),
    )
    .toBe(true);
  await table.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("system-notifications.png"), animations: "disabled" });
  const restored = await page.context().newPage();
  await mockLoopbackAccess(restored);
  await isolateSyncedUISettings(restored);
  await restored.goto("/");
  await waitForSidebar(restored);
  await restored.locator("#settings-topic-notifications").click();
  await expect(restored.locator("#settings-control-notifications-when-focused").getByRole("switch")).toBeChecked();
  await restored.close();
  await pressGlobalSearchShortcut(page);
  const dialog = page.locator('[data-component="GlobalOmnibar"]');
  await dialog
    .getByRole("searchbox", { name: "Search Marinara", exact: true })
    .fill("Show notifications when Marinara is focused");
  const quickToggle = dialog
    .locator('[data-result-id="settings-control:notifications-when-focused"]')
    .getByRole("switch");
  await expect(quickToggle).toBeChecked();
  await quickToggle.press("Space");
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(focused).not.toBeChecked();
  for (const [id] of deliveries)
    await expect(pane.locator(`#settings-control-${id}`).getByRole("switch")).toBeChecked();
  expect(
    await page.evaluate(
      (name) => JSON.parse(localStorage.getItem(name)!).state.notificationSoundsOnlyWhenUnfocused,
      UI_PERSISTENCE.name,
    ),
  ).toBe(soundOnlyWhenUnfocused);
  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  for (const [query, id] of [
    ["Generation completion browser notifications", "browser-generation-notifications"],
    ["Generation completion Android notifications", "mobile-generation-notifications"],
  ] as const) {
    await search.fill(query);
    await search.press("Enter");
    await expect(pane.locator(`#settings-control-${id}`)).toHaveAttribute("data-settings-search-target", "true");
  }
});

test("Quick replies use standard switches and keep the custom reply editor", async ({ page }, info) => {
  if (info.project.name.startsWith("mobile")) await page.setViewportSize({ width: 320, height: 800 });
  const pane = page.locator(".mari-settings-panel-chrome");
  const search = pane.getByRole("searchbox", { name: "Search all settings", exact: true });
  await search.fill("Quick replies");
  await search.press("Enter");
  const master = pane.locator("#settings-control-quick-replies");
  await expect(master).toHaveAttribute("data-settings-search-target", "true");
  const enabled = master.getByRole("switch", { name: "Quick replies", exact: true });
  const actions = pane.getByRole("group", { name: "Quick replies actions to include", exact: true });
  await expect(enabled).not.toBeChecked();
  await expect(actions).toBeHidden();
  await enabled.press("Space");
  await expect(actions).toBeVisible();
  const help = master.getByRole("button", { name: "Show help", exact: true });
  const helperCopy = page.getByText(
    "Add buttons that send a fixed message, macro, or slash command from the quick replies menu beside Send.",
    { exact: true },
  );
  await expect(helperCopy).toHaveCount(0);
  await help.click();
  await expect(helperCopy).toBeVisible();
  await help.press("Escape");

  const switches = ["Post only", "Guide reply", "Impersonate"].map((name) =>
    actions.getByRole("switch", { name, exact: true }),
  );
  const expected = await Promise.all(switches.map(async (control) => !(await control.isChecked())));
  for (const [index, control] of switches.entries()) {
    await control.press("Space");
    await expect(control).toBeChecked({ checked: expected[index] });
  }

  await actions.getByRole("button", { name: "Add", exact: true }).click();
  const label = actions.getByPlaceholder("Button label");
  const content = actions.getByPlaceholder("Message, macro, or /slash command to send");
  await label.fill("Preview check");
  await content.fill("A saved custom reply.");
  const icon = actions.getByRole("button", { name: "Choose quick reply icon", exact: true });
  await icon.click();
  const emoji = page.locator("[data-emoji-picker]");
  await emoji.getByPlaceholder("Search emojis").fill("rocket");
  await emoji.getByRole("button", { name: /^rocket$/i }).click();
  await expect(icon).toHaveText("🚀");

  await enabled.press("Space");
  await expect(actions).toBeHidden();
  await enabled.press("Space");
  for (const [index, control] of switches.entries()) {
    await expect(control).toBeChecked({ checked: expected[index] });
  }
  await expect(label).toHaveValue("Preview check");
  await expect(content).toHaveValue("A saved custom reply.");
  await expect(icon).toHaveText("🚀");
  expect(await actions.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await label.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("quick-replies.png"), animations: "disabled" });
  await actions.getByRole("button", { name: "Remove quick reply", exact: true }).click();
  await expect(label).toHaveCount(0);
});
