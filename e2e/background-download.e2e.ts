import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { chooseBackgroundCardAction } from "./background-card-actions.js";
import { downloadExport } from "./export-save.js";
import { clickTopbarPanel } from "./topbar-navigation.js";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version as string;
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

test.beforeEach(async ({ page }) => {
  await page.route("**/api/app-settings/ui", (route) =>
    route.fulfill({ json: route.request().method() === "GET" ? { value: null } : { success: true } }),
  );
  await page.addInitScript((appVersion) => {
    localStorage.setItem("marinara:whats-new:seen-version", appVersion);
  }, version);
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false }, "if-missing");
});

test("Background library downloads a background with its file name (#7129)", async ({ page }, testInfo) => {
  const upload = await page.request.post("/api/backgrounds/upload", {
    multipart: { file: { name: `download-7129-${testInfo.project.name}.gif`, mimeType: "image/gif", buffer: GIF } },
  });
  expect(upload.ok()).toBeTruthy();
  const { filename } = (await upload.json()) as { filename: string };
  try {
    await page.goto("/");
    await clickTopbarPanel(page, "settings");
    await page.getByRole("tab", { name: "Appearance", exact: true }).click();
    await page.getByRole("searchbox", { name: "Search all settings", exact: true }).fill("Backgrounds");
    await page.getByRole("button", { name: /Appearance › Backgrounds Backgrounds/ }).click();
    await page.getByRole("button", { name: "Choose from library", exact: true }).click();
    const library = page.getByRole("dialog", { name: "Background Library" });
    await library.getByPlaceholder("Search backgrounds").fill(filename.replace(/\.gif$/, ""));
    const card = library.locator(`[data-background-id="user:${filename}"]`);
    const button = card.locator("[data-background-download]");
    await expect(button).toHaveAttribute("title", "Download background");

    // Desktop downloads directly; iPhone offers Save file once the fetch has used up the tap.
    const download = await downloadExport(page, () =>
      chooseBackgroundCardAction(page, card, button, "Download background"),
    );
    expect(download.suggestedFilename()).toBe(filename);
    expect(readFileSync((await download.path())!)).toEqual(GIF);
  } finally {
    await page.request.delete(`/api/backgrounds/${encodeURIComponent(filename)}`);
  }
});

test("Background chooser combines preview, library access and a separate reset", async ({ page }) => {
  await page.route("**/api/chats", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/backgrounds", (route) =>
    route.fulfill({
      json: [
        {
          id: "user:chooser-test.gif",
          filename: "chooser-test.gif",
          url: "/api/backgrounds/file/chooser-test.gif",
          tags: [],
          source: "user",
          createdAt: "2026-10-31T00:00:00Z",
          folderId: null,
        },
      ],
    }),
  );
  await page.route("**/api/backgrounds/file/chooser-test.gif*", (route) =>
    route.fulfill({ contentType: "image/gif", body: GIF }),
  );
  await page.goto("/");
  await clickTopbarPanel(page, "settings");
  await page.getByRole("tab", { name: "Appearance", exact: true }).click();
  await page.locator("#settings-topic-chat-backgrounds").click();
  const pane = page.locator(".mari-settings-panel-chrome");
  const chooser = pane.getByRole("button", { name: "Choose from library", exact: true });
  const reset = pane.getByRole("button", { name: "Reset to default", exact: true });
  await expect(chooser).toHaveCount(1);
  await expect(chooser).toHaveAccessibleDescription("Default background");
  await expect(chooser).toHaveAttribute("aria-haspopup", "dialog");
  await expect(chooser.locator("button")).toHaveCount(0);
  await expect(pane.getByRole("button", { name: "Browse library", exact: true })).toHaveCount(0);
  await expect(reset).toHaveCount(0);
  await chooser.focus();
  await page.keyboard.press("Enter");
  const library = page.getByRole("dialog", { name: "Background library", exact: true });
  await expect(library).toBeVisible();
  const picker = page.waitForEvent("filechooser");
  await library.getByRole("button", { name: "Import Backgrounds", exact: true }).click();
  expect((await picker).isMultiple()).toBe(true);
  await library
    .locator('[data-background-id="user:chooser-test.gif"]')
    .getByRole("button", { name: /Use .* for this chat/ })
    .click();
  await expect(library).toBeHidden();
  await expect(chooser).toHaveAccessibleDescription("chooser-test.gif");
  await expect(chooser.locator('img[src*="chooser-test.gif"]')).toBeVisible();
  await expect(reset).toBeVisible();
  const chooserBox = (await chooser.boundingBox())!;
  const resetBox = (await reset.boundingBox())!;
  expect(resetBox.width).toBeGreaterThanOrEqual(44);
  expect(resetBox.height).toBeGreaterThanOrEqual(44);
  expect(resetBox.x).toBeGreaterThanOrEqual(chooserBox.x + chooserBox.width);
  expect(resetBox.y).toBeGreaterThanOrEqual(chooserBox.y - 1);
  expect(resetBox.y + resetBox.height).toBeLessThanOrEqual(chooserBox.y + chooserBox.height + 1);
  await reset.click();
  await expect(chooser).toHaveAccessibleDescription("Default background");
  await expect(reset).toHaveCount(0);
  await expect(library).toBeHidden();
  await chooser.focus();
  await page.keyboard.press("Space");
  await expect(library).toBeVisible();
  await library.getByRole("button", { name: "Close Background library", exact: true }).click();
  await expect(library).toBeHidden();
  await expect(chooser).toBeFocused();
});
