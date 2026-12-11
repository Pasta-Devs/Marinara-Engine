// The composer menu behind the paperclip, in both composers (roleplay ChatInput, Conversation ConversationInput):
// the paperclip opens it, "Attach files or photos" opens the file picker, the keyboard reaches it, and on a touch phone
// it is a bottom sheet with a grab handle and thumb-sized rows.
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const MODES = ["roleplay", "conversation"] as const;
const SHOTS = "test-results/composer-menu";

/** The Illustrator package, which `/selfie`, `/video` and `/illustrate` need (as conversation-video-gallery stubs it). */
async function mockInstalledIllustrator(page: Page) {
  await page.route("**/api/capability-packages/installed", (route) =>
    route.fulfill({
      json: [
        {
          id: "illustrator",
          version: "1.0.0",
          manifest: {
            schemaVersion: 1,
            id: "illustrator",
            name: "Illustrator",
            version: "1.0.0",
            description: "Composer menu fixture.",
            engine: { min: "2.0.0", maxExclusive: "3.0.0" },
            kind: ["agent"],
            entrypoints: { agents: "agents.json" },
            files: [{ path: "agents.json", sha256: "0".repeat(64), bytes: 1 }],
            permissions: ["agent-runtime"],
            restartRequired: false,
          },
          installedAt: "2026-01-01T00:00:00.000Z",
          status: "active",
          error: null,
          readiness: "ready",
          readinessError: null,
          legacy: false,
        },
      ],
    }),
  );
}

async function openChat(
  page: Page,
  chatId: string,
  theme: "dark" | "light" = "dark",
  { illustrator = true }: { illustrator?: boolean } = {},
) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  if (illustrator) await mockInstalledIllustrator(page);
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
const row = (page: Page, name: string) => menu(page).getByRole("menuitem", { name: new RegExp(`^${name}`) });
const composer = (page: Page) => page.locator("textarea[data-chat-composer]");
/** The draft the composer saved for a chat, as a reload would restore it. */
const storedDraft = (page: Page, chatId: string) =>
  page.evaluate((id) => {
    const entries = JSON.parse(localStorage.getItem("marinara-input-drafts") ?? "[]") as Array<[string, string]>;
    return new Map(entries).get(id) ?? "";
  }, chatId);

/** The command rows each mode offers, by section, in order (the plan locked with Ylli on 2026-12-11). */
const ROWS = {
  conversation: {
    fun: ["Selfie", "Video message", "Games", "Roll dice"],
    reference: ["Link with @"],
    chat: ["Status", "Remind me", "Help"],
  },
  roleplay: { fun: ["Illustrate", "Video clip", "Roll dice", "Random event"], chat: ["Guide the reply", "Help"] },
} as const;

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

    test("the menu lists this mode's command rows", async ({ page }) => {
      await openChat(page, chatId);
      await paperclip(page).click();
      await expect(menu(page)).toBeVisible();
      for (const [section, names] of Object.entries(ROWS[mode])) {
        const rows = menu(page).locator(`[data-composer-menu-section="${section}"] [role="menuitem"]`);
        await expect(rows).toHaveCount(names.length);
        for (const [index, name] of names.entries()) await expect(rows.nth(index)).toContainText(name);
      }
    });

    test("without the Illustrator, its rows stay out of the menu", async ({ page }) => {
      await openChat(page, chatId, "dark", { illustrator: false });
      await paperclip(page).click();
      await expect(menu(page)).toBeVisible();
      const needsIllustrator = mode === "conversation" ? ["Selfie", "Video message"] : ["Illustrate", "Video clip"];
      for (const name of needsIllustrator) await expect(row(page, name)).toHaveCount(0);
      await expect(row(page, "Roll dice")).toBeVisible();
    });

    test("a row that runs a command keeps what you typed", async ({ page }) => {
      await openChat(page, chatId);
      await composer(page).fill("hello there");
      await paperclip(page).click();
      await row(page, "Help").click();
      await expect(menu(page)).toHaveCount(0);
      await expect(page.getByRole("heading", { name: /Available Commands/ })).toBeVisible();
      await expect(composer(page)).toHaveValue("hello there");
    });

    test("a row that needs details types its command in front of the draft", async ({ page }) => {
      await openChat(page, chatId);
      const [first, second] =
        mode === "conversation"
          ? [
              { row: "Remind me", command: "/remind " },
              { row: "Status", command: "/status " },
            ]
          : [
              { row: "Guide the reply", command: "/guided " },
              { row: "Video clip", command: "/video " },
            ];
      // "call mom" is typed just before the row is picked, so the save that typing queues (300ms) is still pending
      // when the row saves its own text.
      await paperclip(page).click();
      await expect(menu(page)).toBeVisible();
      await composer(page).evaluate((el: HTMLTextAreaElement) => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(el, "call mom");
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });
      await row(page, first.row).click();
      await expect(menu(page)).toHaveCount(0);
      await expect(composer(page)).toHaveValue(`${first.command}call mom`);
      // With details already after it, the command's `/` list stays shut, as when typing.
      if (mode === "roleplay") await expect(page.locator('[data-chat-input-popup="commands"]')).toHaveCount(0);
      // The caret waits after the command for its details, and stays in the box once the menu has closed (on a
      // phone the sheet hands focus back a frame later).
      await page.waitForTimeout(150);
      await expect(composer(page)).toBeFocused();
      expect(await composer(page).evaluate((el: HTMLTextAreaElement) => el.selectionStart)).toBe(first.command.length);
      // That pending save must not land after the row's and put "call mom" back.
      await page.waitForTimeout(300);
      expect(await storedDraft(page, chatId)).toBe(`${first.command}call mom`);

      // Another such row swaps the command rather than stacking a second one.
      await paperclip(page).click();
      await row(page, second.row).click();
      await expect(composer(page)).toHaveValue(`${second.command}call mom`);

      // A command already in the box is replaced, and the `/` list switches from the old text to the new command's
      // usage, as typing it would, so Enter or Tab can't swap the row's command back out.
      if (mode === "roleplay") {
        const commands = page.locator('[data-chat-input-popup="commands"]');
        await composer(page).fill("/he");
        await expect(commands).toContainText("/help");
        await paperclip(page).click();
        await row(page, first.row).click();
        await expect(composer(page)).toHaveValue(first.command);
        await expect(commands).toContainText(first.command.trim());
        await expect(commands).not.toContainText("/help");
        // Details after the command close it, as when typing.
        await paperclip(page).click();
        await row(page, second.row).click();
        await composer(page).press("x");
        await expect(composer(page)).toHaveValue(`${second.command}x`);
        await expect(commands).toHaveCount(0);
      }
    });

    if (mode === "conversation") {
      test("Link with @ types @ and opens the character list", async ({ page }) => {
        await openChat(page, chatId);
        await composer(page).fill("hi");
        await paperclip(page).click();
        await row(page, "Link with @").click();
        await expect(composer(page)).toHaveValue("hi @");
        const mentions = page.locator('[data-chat-input-popup="mentions"]');
        await expect(mentions).toContainText("Menu fixture");
        await page.keyboard.press("Enter");
        await expect(composer(page)).toHaveValue("hi @Menu fixture ");

        // Starting a mention closes a `/` list left from earlier text, so the Enter after the name sends instead.
        await composer(page).fill("/he");
        const commands = page.locator('[data-chat-input-popup="commands"]');
        await expect(commands).toBeVisible();
        await paperclip(page).click();
        await row(page, "Link with @").click();
        await expect(composer(page)).toHaveValue("/he @");
        await expect(commands).toHaveCount(0);
        await expect(mentions).toBeVisible();
        await composer(page).fill("hi @Menu fixture ");

        // A row that types a command closes an open character list, so Enter can't drop a name into it.
        await paperclip(page).click();
        await row(page, "Link with @").click();
        await expect(mentions).toBeVisible();
        await paperclip(page).click();
        await row(page, "Remind me").click();
        await expect(composer(page)).toHaveValue("/remind hi @Menu fixture @");
        await expect(mentions).toHaveCount(0);
      });

      test("Status lists the statuses, and Games opens the games picker", async ({ page }) => {
        await openChat(page, chatId);
        await paperclip(page).click();
        await row(page, "Status").click();
        await expect(composer(page)).toHaveValue("/status ");
        await expect(page.locator('[data-chat-input-popup="commands"]')).toContainText("online");

        await composer(page).fill("");
        await paperclip(page).click();
        await row(page, "Games").click();
        await expect(page.getByRole("dialog", { name: "Start a game" })).toBeVisible();
      });
    }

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
          const panel = menu(page).locator("xpath=ancestor::div[contains(@class, 'mari-chat-input-popup')][1]");
          const [buttonBox, panelBox] = await Promise.all([paperclip(page).boundingBox(), panel.boundingBox()]);
          expect(buttonBox && panelBox && panelBox.y + panelBox.height <= buttonBox.y).toBeTruthy();
          // Every row fits on a 900px-tall window: nothing waits below a scroll.
          expect(await panel.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
        }
        // Let the sheet's slide-in settle before the picture.
        await page.waitForTimeout(350);
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${mode}-${testInfo.project.name}-${theme}.png` });
      });
    }

    test("the menu sits on the same card as the / list", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name.startsWith("mobile"), "A phone gets the opaque sheet.");
      await openChat(page, chatId);
      await composer(page).fill("/");
      const commands = page.locator('[data-chat-input-popup="commands"]');
      await expect(commands).toBeVisible();
      const surface = (el: Element) => {
        const style = getComputedStyle(el);
        return {
          background: style.backgroundColor,
          blur: style.backdropFilter,
          border: style.borderTopColor,
          radius: style.borderTopLeftRadius,
        };
      };
      const expected = await commands.evaluate(surface);
      expect(expected.blur).not.toBe("none");
      // Opened over the `/` list, as it can be, the menu reads as the same composer surface, not a see-through one.
      await paperclip(page).click();
      await expect(menu(page)).toBeVisible();
      const panel = menu(page).locator("xpath=ancestor::div[contains(@class, 'mari-chat-input-popup')][1]");
      expect(await panel.evaluate(surface)).toEqual(expected);
      await page.waitForTimeout(350);
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/${mode}-${testInfo.project.name}-over-slash-list.png` });
    });
  });
}
