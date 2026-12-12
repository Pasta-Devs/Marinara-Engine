// The composer menu behind the plus button, in both composers (roleplay ChatInput, Conversation ConversationInput):
// the plus button opens it, "Attach files or photos" opens the file picker, the keyboard reaches it, and on a touch phone
// it is a bottom sheet with a grab handle and thumb-sized rows. Rows that need details open a form (a dialog, a sheet
// on a phone) that runs the line it shows.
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

const plusButton = (page: Page) => page.getByRole("button", { name: "Attach and more", exact: true });
const menu = (page: Page) => page.getByRole("menu", { name: "Attach and more", exact: true });
const attachRow = (page: Page) => menu(page).getByRole("menuitem", { name: /^Attach files or photos/ });
const row = (page: Page, name: string) => menu(page).getByRole("menuitem", { name: new RegExp(`^${name}`) });
const composer = (page: Page) => page.locator("textarea[data-chat-composer]");
/** A row's form: a dialog named after the row. */
const form = (page: Page, title: string) => page.getByRole("dialog", { name: title, exact: true });
const formLine = (page: Page, title: string) => form(page, title).locator("[data-composer-form-line]");
/** Focus sits inside the form, so the keyboard and a screen reader start there (on a phone too). */
const focusInside = (page: Page, title: string) =>
  expect.poll(() => form(page, title).evaluate((dialog) => dialog.contains(document.activeElement)));
/** The draft the composer saved for a chat, as a reload would restore it. */
const storedDraft = (page: Page, chatId: string) =>
  page.evaluate((id) => {
    const entries = JSON.parse(localStorage.getItem("marinara-input-drafts") ?? "[]") as Array<[string, string]>;
    return new Map(entries).get(id) ?? "";
  }, chatId);

/** The command rows each mode offers, by section, in order (the plan locked with Ylli on 2026-12-11). */
const ROWS = {
  conversation: {
    attach: ["Attach files or photos", "Generate a picture"],
    fun: ["Selfie", "Video message", "Games", "Roll dice"],
    reference: ["Link with @"],
    chat: ["Status", "Remind me", "Help"],
  },
  roleplay: {
    attach: ["Attach files or photos", "Generate a picture"],
    fun: ["Illustrate", "Video clip", "Roll dice", "Random event"],
    chat: ["Guide the reply", "Help"],
  },
} as const;
/** The rows that open a form, which show a chevron and say they open a dialog. */
const FORM_ROWS: Record<(typeof MODES)[number], readonly string[]> = {
  conversation: ["Generate a picture", "Selfie", "Video message", "Roll dice", "Status", "Remind me"],
  roleplay: ["Generate a picture", "Illustrate", "Video clip", "Roll dice", "Guide the reply"],
};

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

    test("the plus button opens the menu, and Attach opens the file picker", async ({ page }, testInfo) => {
      await openChat(page, chatId);
      await expect(menu(page)).toHaveCount(0);
      await plusButton(page).click();
      await expect(menu(page)).toBeVisible();
      await expect(plusButton(page)).toHaveAttribute("aria-expanded", "true");
      await expect(attachRow(page)).toContainText("Send files or photos with your message");

      const chooserOpened = page.waitForEvent("filechooser");
      await attachRow(page).click();
      const chooser = await chooserOpened;
      expect(chooser.isMultiple()).toBe(true);
      await chooser.setFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello notes") });

      await expect(menu(page)).toHaveCount(0);
      await expect(page.locator('[data-composer-attachment="notes.txt"]')).toBeVisible();
      await expect(plusButton(page)).toHaveAttribute("aria-expanded", "false");
      testInfo.annotations.push({ type: "project", description: testInfo.project.name });
    });

    test("a press outside closes the menu without attaching", async ({ page }) => {
      await openChat(page, chatId);
      await plusButton(page).click();
      await expect(menu(page)).toBeVisible();
      const isSheet = (await menu(page).getAttribute("data-composer-menu")) === "sheet";
      // The sheet's backdrop covers the page; the desktop popover leaves the chat open to a click.
      await page.mouse.click(isSheet ? 20 : 700, isSheet ? 40 : 200);
      await expect(menu(page)).toHaveCount(0);
      await expect(page.locator("[data-composer-attachment]")).toHaveCount(0);
    });

    test("the keyboard opens the menu on its first row and Escape returns to the plus button", async ({
      page,
    }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop-chromium", "Keyboard use is the desktop path.");
      await openChat(page, chatId);
      await plusButton(page).focus();
      await page.keyboard.press("Enter");
      await expect(menu(page)).toBeVisible();
      await expect(attachRow(page)).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(menu(page)).toHaveCount(0);
      await expect(plusButton(page)).toBeFocused();
    });

    test("the menu lists this mode's command rows", async ({ page }) => {
      await openChat(page, chatId);
      await plusButton(page).click();
      await expect(menu(page)).toBeVisible();
      for (const [section, names] of Object.entries(ROWS[mode])) {
        const rows = menu(page).locator(`[data-composer-menu-section="${section}"] [role="menuitem"]`);
        await expect(rows).toHaveCount(names.length);
        for (const [index, name] of names.entries()) {
          await expect(rows.nth(index)).toContainText(name);
          if (FORM_ROWS[mode].includes(name)) await expect(rows.nth(index)).toHaveAttribute("aria-haspopup", "dialog");
          else await expect(rows.nth(index)).not.toHaveAttribute("aria-haspopup", "dialog");
        }
      }
    });

    test("without the Illustrator, its rows stay out of the menu", async ({ page }) => {
      await openChat(page, chatId, "dark", { illustrator: false });
      await plusButton(page).click();
      await expect(menu(page)).toBeVisible();
      const needsIllustrator =
        mode === "conversation"
          ? ["Generate a picture", "Selfie", "Video message"]
          : ["Generate a picture", "Illustrate", "Video clip"];
      for (const name of needsIllustrator) await expect(row(page, name)).toHaveCount(0);
      await expect(row(page, "Roll dice")).toBeVisible();
    });

    test("a row that runs a command keeps what you typed", async ({ page }) => {
      await openChat(page, chatId);
      await composer(page).fill("hello there");
      await plusButton(page).click();
      await row(page, "Help").click();
      await expect(menu(page)).toHaveCount(0);
      await expect(page.getByRole("heading", { name: /Available Commands/ })).toBeVisible();
      await expect(composer(page)).toHaveValue("hello there");
    });

    test("Roll dice opens its form, which runs the line it shows and keeps what you typed", async ({
      page,
    }, testInfo) => {
      await openChat(page, chatId);
      await composer(page).fill("call mom");
      await plusButton(page).click();
      await row(page, "Roll dice").click();
      await expect(menu(page)).toHaveCount(0);
      await expect(form(page, "Roll dice")).toBeVisible();
      // Opening a form types nothing into the message box, where rows used to put their command.
      await expect(composer(page)).toHaveValue("call mom");
      await focusInside(page, "Roll dice").toBe(true);
      await expect(formLine(page, "Roll dice")).toHaveText("/roll 1d20");
      const d6 = form(page, "Roll dice").getByRole("button", { name: "d6", exact: true });
      await d6.click();
      await expect(d6).toHaveAttribute("aria-pressed", "true");
      await expect(formLine(page, "Roll dice")).toHaveText("/roll 1d6");

      await form(page, "Roll dice").getByRole("button", { name: "Roll dice", exact: true }).click();
      await expect(form(page, "Roll dice")).toHaveCount(0);
      // The roll lands in the chat, as a typed /roll 1d6 would, and what you typed stays in the box.
      await expect(page.getByText("1d6", { exact: true }).first()).toBeVisible();
      await expect(composer(page)).toHaveValue("call mom");
      // A computer hands focus back to the message box; a phone keeps its keyboard shut.
      await page.waitForTimeout(150);
      if (testInfo.project.name.startsWith("mobile")) await expect(composer(page)).not.toBeFocused();
      else await expect(composer(page)).toBeFocused();
    });

    if (mode === "conversation") {
      test("Link with @ types @ and opens the character list", async ({ page }) => {
        await openChat(page, chatId);
        await composer(page).fill("hi");
        await plusButton(page).click();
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
        await plusButton(page).click();
        await row(page, "Link with @").click();
        await expect(composer(page)).toHaveValue("/he @");
        await expect(commands).toHaveCount(0);
        await expect(mentions).toBeVisible();
      });

      test("Remind me says what is missing at the field, and keeps what you entered until it runs", async ({
        page,
      }) => {
        await openChat(page, chatId);
        await plusButton(page).click();
        await row(page, "Remind me").click();
        const remind = form(page, "Remind me");
        await expect(remind).toBeVisible();
        // A press on the heading stays in the form: the composer behind it doesn't take the focus.
        await remind.getByRole("heading", { name: "Remind me", exact: true }).click();
        await expect(composer(page)).not.toBeFocused();
        await remind.getByRole("button", { name: "Set reminder", exact: true }).click();
        await expect(remind.getByText("Write what the reminder is about.")).toBeVisible();
        await remind.getByLabel("What about").fill("stretch");
        await remind.getByRole("button", { name: "5 min", exact: true }).click();
        await expect(formLine(page, "Remind me")).toHaveText("/remind 5m stretch");

        // Closing keeps it: every way out does, so nothing asks "Discard changes?".
        await remind.getByRole("button", { name: "Cancel", exact: true }).click();
        await expect(remind).toHaveCount(0);
        await plusButton(page).click();
        await row(page, "Remind me").click();
        await expect(remind.getByLabel("What about")).toHaveValue("stretch");
        await expect(formLine(page, "Remind me")).toHaveText("/remind 5m stretch");
        // Enter in a number field only settles the number (as everywhere in the app); Enter in a text field runs the form.
        await remind.getByLabel("Minutes").fill("10");
        await remind.getByLabel("Minutes").press("Enter");
        await expect(remind).toBeVisible();
        await expect(formLine(page, "Remind me")).toHaveText("/remind 10m stretch");
        await remind.getByLabel("What about").press("Enter");
        await expect(remind).toHaveCount(0);
        await expect(page.getByText(/Reminder set for/u)).toBeVisible();

        // Running it starts the next one afresh.
        await plusButton(page).click();
        await row(page, "Remind me").click();
        await expect(remind.getByLabel("What about")).toHaveValue("");
        await expect(remind.getByLabel("Minutes")).toHaveValue("30");
      });

      test("Status sets the status you pick, and Games opens the games picker", async ({ page }) => {
        await openChat(page, chatId);
        await plusButton(page).click();
        await row(page, "Status").click();
        const status = form(page, "Status");
        await expect(status).toBeVisible();
        await expect(composer(page)).toHaveValue("");
        await status.getByRole("button", { name: /^Busy/u }).click();
        // One character in the chat: the command takes them, so the form asks for no name.
        await expect(formLine(page, "Status")).toHaveText("/status dnd");
        await status.getByRole("button", { name: "Set status", exact: true }).click();
        await expect(status).toHaveCount(0);
        await expect(page.getByText("Set Menu fixture to dnd.")).toBeVisible();

        await plusButton(page).click();
        await row(page, "Games").click();
        await expect(page.getByRole("dialog", { name: "Start a game" })).toBeVisible();
      });
    }

    for (const theme of ["dark", "light"] as const) {
      test(`form screenshot and shape (${theme})`, async ({ page }, testInfo) => {
        await openChat(page, chatId, theme);
        const title = mode === "conversation" ? "Selfie" : "Guide the reply";
        await plusButton(page).click();
        await row(page, title).click();
        const dialog = form(page, title);
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAttribute("data-component", "ComposerCommandForm");
        // The picker lists this chat's characters only, the first one picked (Guide starts on Anyone).
        // A picker row is a button (its own, not the "Remove Menu fixture" pill's).
        const fixture = dialog
          .locator("[data-pick-row]")
          .filter({ hasText: "Menu fixture" })
          .and(dialog.getByRole("button"));
        await expect(fixture).toBeVisible();
        if (mode === "conversation") {
          await expect(formLine(page, title)).toHaveText('/selfie "Menu fixture"');
          await dialog.getByLabel("What it shows (optional)").fill("waving from the beach");
          await expect(formLine(page, title)).toHaveText('/selfie "Menu fixture" waving from the beach');
        } else {
          await expect(formLine(page, title)).toHaveText("/guided");
          await fixture.click();
          await dialog.getByLabel("Direction").fill("as the storm hits, she runs");
          await expect(formLine(page, title)).toHaveText(
            '/guided respond as "Menu fixture" as the storm hits, she runs',
          );
        }
        const action = dialog.getByRole("button", { name: mode === "conversation" ? "Take selfie" : "Guide reply" });
        await expect(action).toBeVisible();
        if (testInfo.project.name.startsWith("mobile")) {
          // soup: a thumb-sized main action, and fields with 16px text so iOS does not zoom.
          expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          const fontSize = await dialog
            .locator("textarea, input[type=text]")
            .first()
            .evaluate((el) => getComputedStyle(el).fontSize);
          expect(Number.parseFloat(fontSize)).toBeGreaterThanOrEqual(16);
        }
        await page.waitForTimeout(350);
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${mode}-form-${testInfo.project.name}-${theme}.png` });
        if (mode === "roleplay") {
          // Illustrate's message range, the new field.
          await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
          await plusButton(page).click();
          await row(page, "Illustrate").click();
          const illustrate = form(page, "Illustrate");
          await illustrate.getByLabel("First message").fill("4");
          await illustrate.getByLabel("Last message").fill("2");
          await illustrate.getByRole("button", { name: "Illustrate", exact: true }).click();
          await expect(illustrate.getByText("Start at or before the last message.")).toBeVisible();
          await illustrate.getByLabel("Last message").fill("9");
          await expect(formLine(page, "Illustrate")).toHaveText("/illustrate range=4-9");
          await page.waitForTimeout(350);
          await page.screenshot({ path: `${SHOTS}/${mode}-illustrate-${testInfo.project.name}-${theme}.png` });
        }
      });
    }

    for (const theme of ["dark", "light"] as const) {
      test(`menu screenshot and shape (${theme})`, async ({ page }, testInfo) => {
        await openChat(page, chatId, theme);
        await plusButton(page).click();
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
          // Above the plus button, not over it.
          const panel = menu(page).locator("xpath=ancestor::div[contains(@class, 'mari-chat-input-popup')][1]");
          const [buttonBox, panelBox] = await Promise.all([plusButton(page).boundingBox(), panel.boundingBox()]);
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
      await plusButton(page).click();
      await expect(menu(page)).toBeVisible();
      const panel = menu(page).locator("xpath=ancestor::div[contains(@class, 'mari-chat-input-popup')][1]");
      expect(await panel.evaluate(surface)).toEqual(expected);
      await page.waitForTimeout(350);
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/${mode}-${testInfo.project.name}-over-slash-list.png` });
    });
  });
}
