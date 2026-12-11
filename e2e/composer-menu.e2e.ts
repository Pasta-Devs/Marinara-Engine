// The composer menu behind the paperclip, in both composers (roleplay ChatInput, Conversation ConversationInput):
// the paperclip opens it, "Attach files or photos" opens the file picker, the keyboard reaches it, and on a touch phone
// it is a bottom sheet with a grab handle and thumb-sized rows.
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const MODES = ["roleplay", "conversation"] as const;
const SHOTS = "test-results/composer-menu";

async function openChat(page: Page, chatId: string, theme: "dark" | "light" = "dark") {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    theme,
  });
  await page.addInitScript(
    ({ id, appVersion }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    },
    { id: chatId, appVersion: version },
  );
  await page.goto("/");
  // The first load on a cold dev server compiles the app, which can outlast the default 10 s.
  await expect(page.locator("textarea[data-chat-composer]")).toBeVisible({ timeout: 30_000 });
}

const paperclip = (page: Page) => page.getByRole("button", { name: "Attach and more", exact: true });
const menu = (page: Page) => page.getByRole("menu", { name: "Attach and more", exact: true });
const attachRow = (page: Page) => menu(page).getByRole("menuitem", { name: /^Attach files or photos/ });

for (const mode of MODES) {
  test.describe(`composer menu (${mode})`, () => {
    let characterId = "";
    let chatId = "";

    test.beforeEach(async ({ request }) => {
      const character = await request.post("/api/characters", {
        data: { data: { name: "Menu fixture", first_mes: "" } },
      });
      expect(character.ok()).toBeTruthy();
      characterId = (await character.json()).id;
      const chat = await request.post("/api/chats", {
        data: { name: `Composer menu ${mode}`, mode, characterIds: [characterId] },
      });
      expect(chat.ok()).toBeTruthy();
      chatId = (await chat.json()).id;
    });

    test.afterEach(async ({ request }) => {
      if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
      if (characterId) await request.delete(`/api/characters/${characterId}`);
    });

    test("the paperclip opens the menu, and Attach opens the file picker", async ({ page }, testInfo) => {
      await openChat(page, chatId);
      await expect(menu(page)).toHaveCount(0);
      await paperclip(page).click();
      await expect(menu(page)).toBeVisible();
      await expect(paperclip(page)).toHaveAttribute("aria-expanded", "true");
      await expect(attachRow(page)).toContainText("Send files or photos with your message");

      const chooserOpened = page.waitForEvent("filechooser");
      await attachRow(page).click();
      const chooser = await chooserOpened;
      expect(chooser.isMultiple()).toBe(true);
      await chooser.setFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello notes") });

      await expect(menu(page)).toHaveCount(0);
      await expect(page.locator('[data-composer-attachment="notes.txt"]')).toBeVisible();
      await expect(paperclip(page)).toHaveAttribute("aria-expanded", "false");
      testInfo.annotations.push({ type: "project", description: testInfo.project.name });
    });

    test("a press outside closes the menu without attaching", async ({ page }) => {
      await openChat(page, chatId);
      await paperclip(page).click();
      await expect(menu(page)).toBeVisible();
      const isSheet = (await menu(page).getAttribute("data-composer-menu")) === "sheet";
      // The sheet's backdrop covers the page; the desktop popover leaves the chat open to a click.
      await page.mouse.click(isSheet ? 20 : 700, isSheet ? 40 : 200);
      await expect(menu(page)).toHaveCount(0);
      await expect(page.locator("[data-composer-attachment]")).toHaveCount(0);
    });

    test("the keyboard opens the menu on its first row and Escape returns to the paperclip", async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop-chromium", "Keyboard use is the desktop path.");
      await openChat(page, chatId);
      await paperclip(page).focus();
      await page.keyboard.press("Enter");
      await expect(menu(page)).toBeVisible();
      await expect(attachRow(page)).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(menu(page)).toHaveCount(0);
      await expect(paperclip(page)).toBeFocused();
    });

    for (const theme of ["dark", "light"] as const) {
      test(`menu screenshot and shape (${theme})`, async ({ page }, testInfo) => {
        await openChat(page, chatId, theme);
        await paperclip(page).click();
        await expect(menu(page)).toBeVisible();
        const phone = testInfo.project.name.startsWith("mobile");
        await expect(menu(page)).toHaveAttribute("data-composer-menu", phone ? "sheet" : "popover");
        if (phone) {
          // soup's Menu sheet: a grab handle, no title bar, rows of at least 52px.
          const sheet = page.locator('[data-component="ComposerMenu.Sheet"]');
          await expect(sheet.locator('.mari-modal-panel > div[aria-hidden="true"]').first()).toBeVisible();
          await expect(sheet.locator("h2")).toHaveCount(0);
          const rowHeight = await attachRow(page).evaluate((row) => row.getBoundingClientRect().height);
          expect(rowHeight).toBeGreaterThanOrEqual(52);
        } else {
          // Above the paperclip, not over it.
          const [button, panel] = await Promise.all([paperclip(page).boundingBox(), menu(page).boundingBox()]);
          expect(button && panel && panel.y + panel.height <= button.y).toBeTruthy();
        }
        // Let the sheet's slide-in settle before the picture.
        await page.waitForTimeout(350);
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${mode}-${testInfo.project.name}-${theme}.png` });
      });
    }
  });
}
