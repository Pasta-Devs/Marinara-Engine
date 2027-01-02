// The composer menu behind the plus button, in both composers (roleplay ChatInput, Conversation ConversationInput):
// the plus button opens it, "Attach files or photos" opens the file picker, the keyboard reaches it, and on a touch phone
// it is a bottom sheet with a grab handle and thumb-sized rows. Rows that need details open a form (a dialog, a sheet
// on a phone) that runs the line it shows. More is a submenu that pins rows to the top level or keeps them under it.
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { openChat as openSeededChat } from "./chat-fixture.js";
import { settled } from "./settle.js";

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
  if (illustrator) await mockInstalledIllustrator(page);
  await openSeededChat(page, chatId, { theme });
}

const plusButton = (page: Page) => page.getByRole("button", { name: "Attach and more", exact: true });
const menu = (page: Page) => page.getByRole("menu", { name: "Attach and more", exact: true });
const attachRow = (page: Page) => menu(page).getByRole("menuitem", { name: /^Attach files or photos/ });
const row = (page: Page, name: string) => menu(page).getByRole("menuitem", { name: new RegExp(`^${name}`) });
const composer = (page: Page) => page.locator("textarea[data-chat-composer]");
/** On a phone the menu and the forms are sheets, which take a press only once they have slid up. */
const openMenu = async (page: Page) => {
  await plusButton(page).click();
  // The phone's sheet is a dialog around the menu; the desktop popover is the menu alone.
  const sheet = page.getByRole("dialog", { name: "Attach and more", exact: true });
  await waitForPickerWindow(sheet.or(menu(page)).first());
};
/** A row's form: a dialog named after the row. */
const form = (page: Page, title: string) => page.getByRole("dialog", { name: title, exact: true });
const formLine = (page: Page, title: string) => form(page, title).locator("[data-composer-form-line]");
/** Focus sits inside the form, so the keyboard and a screen reader start there (on a phone too). */
const focusInside = (page: Page, title: string) =>
  expect.poll(() => form(page, title).evaluate((dialog) => dialog.contains(document.activeElement)));

/** The command rows each mode offers, by section, in order. */
const ROWS = {
  conversation: {
    attach: ["Attach files or photos", "Generate a picture"],
    fun: ["Selfie", "Video message", "Games", "Roll dice"],
    reference: ["Link with @"],
    chat: ["Status", "Remind me", "New scene", "Messages", "Peek prompt", "Help"],
  },
  roleplay: {
    attach: ["Attach files or photos", "Generate a picture"],
    fun: ["Illustrate", "Video clip", "Roll dice", "Random event", "HTML panel"],
    chat: [
      "Guide the reply",
      "Impersonate",
      "Speak as",
      "Text a character",
      "New scene",
      "Messages",
      "Peek prompt",
      "Help",
    ],
  },
} as const;
/** The rows that open a form, which say they open a dialog. Only a submenu row shows a chevron. */
const FORM_ROWS: Record<(typeof MODES)[number], readonly string[]> = {
  conversation: ["Generate a picture", "Selfie", "Video message", "Roll dice", "Status", "Remind me", "New scene"],
  roleplay: [
    "Generate a picture",
    "Illustrate",
    "Video clip",
    "Roll dice",
    "HTML panel",
    "Guide the reply",
    "Speak as",
    "Text a character",
    "New scene",
  ],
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
      await openMenu(page);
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
      await openMenu(page);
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
      await openMenu(page);
      await expect(menu(page)).toBeVisible();
      for (const [section, names] of Object.entries(ROWS[mode])) {
        const rows = menu(page).locator(`[data-composer-menu-section="${section}"] [role="menuitem"]`);
        await expect(rows).toHaveCount(names.length);
        for (const [index, name] of names.entries()) {
          await expect(rows.nth(index)).toContainText(name);
          if (FORM_ROWS[mode].includes(name)) await expect(rows.nth(index)).toHaveAttribute("aria-haspopup", "dialog");
          else await expect(rows.nth(index)).not.toHaveAttribute("aria-haspopup", "dialog");
          const submenu = (await rows.nth(index).getAttribute("aria-haspopup")) === "menu";
          await expect(rows.nth(index).locator(".lucide-chevron-right")).toHaveCount(submenu ? 1 : 0);
        }
      }
    });

    test("More lists every row, and a pin moves a row between the top level and More", async ({ page }, testInfo) => {
      await openChat(page, chatId);
      await openMenu(page);
      await expect(menu(page)).toHaveAttribute("data-composer-menu-view", "top");
      await expect(row(page, "More")).toHaveAttribute("aria-haspopup", "menu");
      await row(page, "More").click();
      // The list swaps in place: still open, with a back row on top and every command row, pinned.
      await expect(menu(page)).toHaveAttribute("data-composer-menu-view", "more");
      await expect(menu(page)).toBeVisible();
      await expect(row(page, "More")).toContainText("Back");
      const sectionRows: Record<string, readonly string[]> = ROWS[mode];
      const commands = [...sectionRows.fun!, ...(sectionRows.reference ?? []), ...sectionRows.chat!];
      for (const name of commands) {
        await expect(row(page, name)).toBeVisible();
        await expect(menu(page).getByRole("button", { name: `Move ${name} to More` })).toHaveAttribute(
          "aria-pressed",
          "true",
        );
      }
      // Picture for the PR (test-results is gitignored).
      await settled(menu(page));
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/${mode}-more-${testInfo.project.name}.png` });

      // Unpinned: gone from the top level, still in More with its pin off.
      await menu(page).getByRole("button", { name: "Move Roll dice to More" }).click();
      await expect(menu(page).getByRole("button", { name: "Keep Roll dice in the menu" })).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      await expect(row(page, "Roll dice")).toBeVisible();
      await row(page, "More").click();
      await expect(menu(page)).toHaveAttribute("data-composer-menu-view", "top");
      await expect(row(page, "Roll dice")).toHaveCount(0);
      await expect(row(page, "Help")).toBeVisible();

      // Pinned again: back on the top level.
      await row(page, "More").click();
      await menu(page).getByRole("button", { name: "Keep Roll dice in the menu" }).click();
      await row(page, "More").click();
      await expect(row(page, "Roll dice")).toBeVisible();
    });

    test("a reordered pin shows in its new place at the top level", async ({ page }) => {
      await openChat(page, chatId);
      await openMenu(page);
      await row(page, "More").click();
      // More focuses its first row a frame after it opens. A late frame would take focus from the reorder button during
      // the key press below.
      await expect(row(page, ROWS[mode].fun[0])).toBeFocused();
      const [first, second] = [ROWS[mode].fun[2], ROWS[mode].fun[3]];
      await menu(page)
        .getByRole("button", { name: `Reorder ${second}` })
        .focus();
      await page.keyboard.press("Alt+ArrowUp");
      await row(page, "More").click();
      const fun = menu(page).locator('[data-composer-menu-section="fun"] [role="menuitem"]');
      await expect(fun).toHaveCount(ROWS[mode].fun.length);
      await expect(fun.nth(2)).toContainText(second);
      await expect(fun.nth(3)).toContainText(first);
    });

    test("the keyboard drills into More and back", async ({ page }, testInfo) => {
      test.skip(testInfo.project.name !== "desktop-chromium", "Keyboard use is the desktop path.");
      await openChat(page, chatId);
      await plusButton(page).focus();
      await page.keyboard.press("Enter");
      await row(page, "More").focus();
      await page.keyboard.press("ArrowRight");
      await expect(menu(page)).toHaveAttribute("data-composer-menu-view", "more");
      // Focus lands on the first row, not on the back row.
      await expect(menu(page).locator(":focus")).toHaveAttribute("role", "menuitem");
      await expect(menu(page).locator(":focus")).not.toContainText("Back");
      await page.keyboard.press("ArrowLeft");
      await expect(menu(page)).toHaveAttribute("data-composer-menu-view", "top");
      await expect(row(page, "More")).toBeFocused();
      // Escape backs out of More too, and only the next one closes the menu.
      await page.keyboard.press("ArrowRight");
      await expect(menu(page)).toHaveAttribute("data-composer-menu-view", "more");
      await page.keyboard.press("Escape");
      await expect(menu(page)).toHaveAttribute("data-composer-menu-view", "top");
      await expect(row(page, "More")).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(menu(page)).toHaveCount(0);
      await expect(plusButton(page)).toBeFocused();
    });

    test("without the Illustrator, its rows stay out of the menu", async ({ page }) => {
      await openChat(page, chatId, "dark", { illustrator: false });
      await openMenu(page);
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
      await openMenu(page);
      await row(page, "Help").click();
      await expect(menu(page)).toHaveCount(0);
      await expect(page.getByRole("heading", { name: /Available commands/ })).toBeVisible();
      await expect(composer(page)).toHaveValue("hello there");
    });

    test("Roll dice opens its form, which runs the line it shows and keeps what you typed", async ({
      page,
    }, testInfo) => {
      await openChat(page, chatId);
      await composer(page).fill("call mom");
      await openMenu(page);
      await row(page, "Roll dice").click();
      await expect(menu(page)).toHaveCount(0);
      await waitForPickerWindow(form(page, "Roll dice"));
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
      if (testInfo.project.name.startsWith("mobile")) {
        // A fixed wait: focus must not come back in this time.
        await page.waitForTimeout(150);
        await expect(composer(page)).not.toBeFocused();
      } else await expect(composer(page)).toBeFocused();
    });

    test("Messages opens its three forms, which say what is missing and run the line they show", async ({
      page,
    }, testInfo) => {
      await openChat(page, chatId);
      await openMenu(page);
      await row(page, "Messages").click();
      // The submenu swaps in place, with a back row on top.
      await expect(menu(page)).toBeVisible();
      await expect(row(page, "Messages").first()).toContainText("Back");
      for (const name of ["Hide messages", "Unhide messages", "Go to message"])
        await expect(row(page, name)).toBeVisible();
      // Picture for the PR (test-results is gitignored).
      await settled(menu(page));
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/${mode}-messages-${testInfo.project.name}.png` });

      await row(page, "Go to message").click();
      const goto = form(page, "Go to message");
      await waitForPickerWindow(goto);
      await expect(composer(page)).toHaveValue("");
      await goto.getByRole("button", { name: "Go", exact: true }).click();
      await expect(goto.getByText("Enter a message number, 1 or higher.")).toBeVisible();
      await goto.getByLabel("Message number").fill("1");
      await expect(formLine(page, "Go to message")).toHaveText("/goto 1");
      await goto.getByRole("button", { name: "Go", exact: true }).click();
      await expect(goto).toHaveCount(0);

      await openMenu(page);
      await row(page, "Messages").click();
      await row(page, "Hide messages").click();
      const hide = form(page, "Hide messages");
      await waitForPickerWindow(hide);
      await hide.getByRole("button", { name: "Hide", exact: true }).click();
      await expect(hide.getByText("Enter a message number, or the first and last.")).toBeVisible();
      await hide.getByLabel("First message").fill("2");
      await hide.getByLabel("Last message").fill("4");
      await expect(formLine(page, "Hide messages")).toHaveText("/hide 2-4");
      // Roleplay can hide from one character, which Conversation can't.
      if (mode === "roleplay") {
        await hide.getByText("Menu fixture", { exact: true }).first().click();
        await expect(formLine(page, "Hide messages")).toHaveText('/hide 2-4 "Menu fixture"');
      } else {
        await expect(hide.getByText("Hide only from (optional)")).toHaveCount(0);
      }
    });

    test("Peek prompt opens the prompt preview", async ({ page }) => {
      await page.route(`**/api/chats/${chatId}/peek-prompt`, (route) =>
        route.fulfill({
          json: {
            messages: [{ role: "system", content: "PEEK_ROW_FIXTURE" }],
            parameters: {},
            chatMode: mode,
            exact: false,
            source: "live_preview",
          },
        }),
      );
      await openChat(page, chatId);
      await composer(page).fill("keep this");
      await openMenu(page);
      await row(page, "Peek prompt").click();
      const viewer = page.getByRole("dialog", { name: "Assembled prompt", exact: true });
      await expect(viewer).toBeVisible();
      await expect(viewer.getByText("Live preview", { exact: true })).toBeVisible();
      await expect(composer(page)).toHaveValue("keep this");
    });

    if (mode === "roleplay") {
      test("Impersonate opens its three forms; the prompt one saves and resets", async ({ page }, testInfo) => {
        await openChat(page, chatId);
        await openMenu(page);
        await row(page, "Impersonate").click();
        await expect(row(page, "Impersonate").first()).toContainText("Back");
        for (const name of ["Write it as a draft", "Post", "Impersonate prompt"]) {
          await expect(row(page, name)).toBeVisible();
        }
        // Picture for the PR (test-results is gitignored).
        await settled(menu(page));
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${mode}-impersonate-${testInfo.project.name}.png` });

        await row(page, "Write it as a draft").click();
        const draft = form(page, "Write it as a draft");
        await waitForPickerWindow(draft);
        await expect(formLine(page, "Write it as a draft")).toHaveText("/impersonate_draft");
        await draft.getByLabel("Direction (optional)").fill("Admit she was right");
        await expect(formLine(page, "Write it as a draft")).toHaveText("/impersonate_draft Admit she was right");
        await draft.getByRole("button", { name: "Cancel", exact: true }).click();

        await openMenu(page);
        await row(page, "Impersonate").click();
        await row(page, "Post").click();
        await waitForPickerWindow(form(page, "Post"));
        await expect(formLine(page, "Post")).toHaveText("/impersonate_post");
        await form(page, "Post").getByRole("button", { name: "Cancel", exact: true }).click();

        await openMenu(page);
        await row(page, "Impersonate").click();
        await row(page, "Impersonate prompt").click();
        const prompt = form(page, "Impersonate prompt");
        await waitForPickerWindow(prompt);
        await prompt.getByRole("button", { name: "Save prompt", exact: true }).click();
        await expect(prompt.getByText("Write a prompt, or reset to the default.")).toBeVisible();
        await prompt.getByLabel("Prompt", { exact: true }).fill("Stay in character");
        await expect(formLine(page, "Impersonate prompt")).toHaveText('/impersonate_prompt "Stay in character"');
        await prompt.getByRole("button", { name: "Save prompt", exact: true }).click();
        await expect(prompt).toHaveCount(0);
        await expect(page.getByText("Impersonate prompt updated", { exact: true })).toBeVisible();

        await openMenu(page);
        await row(page, "Impersonate").click();
        await row(page, "Impersonate prompt").click();
        await waitForPickerWindow(prompt);
        // The form starts from the prompt the chat has now.
        await expect(form(page, "Impersonate prompt").getByLabel("Prompt", { exact: true })).toHaveValue(
          "Stay in character",
        );
        await form(page, "Impersonate prompt").getByRole("button", { name: "Reset to default", exact: true }).click();
        await expect(form(page, "Impersonate prompt")).toHaveCount(0);
        await expect(page.getByText(/Impersonate prompt reset/u)).toBeVisible();
      });

      test("New scene builds its line from the description", async ({ page }) => {
        await openChat(page, chatId);
        await openMenu(page);
        await row(page, "New scene").click();
        const scene = form(page, "New scene");
        await expect(formLine(page, "New scene")).toHaveText("/scene");
        await scene.getByLabel("What happens (optional)").fill("A rainy night");
        await expect(formLine(page, "New scene")).toHaveText("/scene A rainy night");
      });

      // The menu hands focus back one frame after it closes, and WebKit can hold that frame back (#11901).
      test("a form's field keeps the focus when the closed menu's frame comes late", async ({ page }) => {
        await openChat(page, chatId);
        await openMenu(page);
        await page.evaluate(() => {
          const request = window.requestAnimationFrame;
          const cancel = window.cancelAnimationFrame;
          const late = new Map<number, FrameRequestCallback>();
          let held = 0;
          // Negative, so a held frame's number is never a real one's. The app cancels frames too.
          window.requestAnimationFrame = (frame) => {
            late.set(--held, frame);
            return held;
          };
          window.cancelAnimationFrame = (frame) => {
            if (!late.delete(frame)) cancel(frame);
          };
          window.addEventListener(
            "late-frames",
            () => {
              window.requestAnimationFrame = request;
              window.cancelAnimationFrame = cancel;
              late.forEach((frame) => request(frame));
            },
            { once: true },
          );
        });
        await row(page, "New scene").click();
        const scene = form(page, "New scene");
        const field = scene.getByLabel("What happens (optional)");
        await field.focus();
        await page.evaluate(() => window.dispatchEvent(new Event("late-frames")));
        // The sheet slides up in a frame after the menu's.
        await waitForPickerWindow(scene);
        await expect(field).toBeFocused();
      });

      test("Speak as and HTML panel build their lines", async ({ page, request }, testInfo) => {
        await openChat(page, chatId);
        // A picture attached first goes with the character's message, as typed /as takes it (#10674).
        const tinyPng = Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
          "base64",
        );
        await page.locator('input[type="file"]').first().setInputFiles({
          name: "speak.png",
          mimeType: "image/png",
          buffer: tinyPng,
        });
        await expect(page.locator('[data-composer-attachment="speak.png"]')).toHaveCount(1);
        await openMenu(page);
        await row(page, "Speak as").click();
        const speak = form(page, "Speak as");
        await waitForPickerWindow(speak);
        await expect(formLine(page, "Speak as")).toHaveText('/as "Menu fixture"');
        await speak.getByLabel("Message (optional)").fill("Hello there");
        await expect(formLine(page, "Speak as")).toHaveText('/as "Menu fixture" Hello there');
        await speak.getByRole("button", { name: "Send", exact: true }).click();
        await expect(speak).toHaveCount(0);
        await expect(page.getByText("Hello there").first()).toBeVisible();
        await expect(page.locator('[data-composer-attachment="speak.png"]')).toHaveCount(0);
        await expect
          .poll(async () => {
            const messages = (await (await request.get(`/api/chats/${chatId}/messages`)).json()) as Array<{
              role: string;
              content: string;
              characterId?: string | null;
              extra?: unknown;
            }>;
            const spoken = messages.find(
              (message) => message.role === "assistant" && message.content === "Hello there",
            );
            if (!spoken) return null;
            const extra = (typeof spoken.extra === "string" ? JSON.parse(spoken.extra) : spoken.extra) as {
              attachments?: Array<{ name?: string }>;
            } | null;
            return [spoken.characterId === characterId, extra?.attachments?.map((attachment) => attachment.name)];
          })
          .toEqual([true, ["speak.png"]]);

        await openMenu(page);
        await row(page, "HTML panel").click();
        const html = form(page, "HTML panel");
        await waitForPickerWindow(html);
        await html.getByRole("button", { name: "Make panel", exact: true }).click();
        await expect(html.getByText("Describe what the panel should show.")).toBeVisible();
        await html.getByRole("button", { name: "Map", exact: true }).click();
        await expect(html.getByLabel("What it shows")).toHaveValue(/top-down tabletop map/u);
        await expect(formLine(page, "HTML panel")).toContainText("/html A top-down tabletop map");
        await expect(html.getByText(/without scripts/u)).toBeVisible();
        // Picture for the PR (test-results is gitignored).
        await settled(html);
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${mode}-html-map-${testInfo.project.name}.png` });
      });
    }

    if (mode === "conversation") {
      test("Link with @ types @ and opens the character list", async ({ page }) => {
        await openChat(page, chatId);
        await composer(page).fill("hi");
        await openMenu(page);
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
        await openMenu(page);
        await row(page, "Link with @").click();
        await expect(composer(page)).toHaveValue("/he @");
        await expect(commands).toHaveCount(0);
        await expect(mentions).toBeVisible();
      });

      test("Remind me says what is missing at the field, and keeps what you entered until it runs", async ({
        page,
      }) => {
        await openChat(page, chatId);
        await openMenu(page);
        await row(page, "Remind me").click();
        const remind = form(page, "Remind me");
        await waitForPickerWindow(remind);
        // The closing menu and the opening form move focus a frame later. A late frame would take focus from a field
        // while it is being filled.
        await focusInside(page, "Remind me").toBe(true);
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
        await openMenu(page);
        await row(page, "Remind me").click();
        await focusInside(page, "Remind me").toBe(true);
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
        await openMenu(page);
        await row(page, "Remind me").click();
        await expect(remind.getByLabel("What about")).toHaveValue("");
        await expect(remind.getByLabel("Minutes")).toHaveValue("30");
      });

      test("Status sets the status you pick, and Games opens the games picker", async ({ page }) => {
        await openChat(page, chatId);
        await openMenu(page);
        await row(page, "Status").click();
        const status = form(page, "Status");
        await waitForPickerWindow(status);
        await expect(composer(page)).toHaveValue("");
        await status.getByRole("button", { name: /^Busy/u }).click();
        // One character in the chat: the command takes them, so the form asks for no name.
        await expect(formLine(page, "Status")).toHaveText("/status dnd");
        await status.getByRole("button", { name: "Set status", exact: true }).click();
        await expect(status).toHaveCount(0);
        await expect(page.getByText("Set Menu fixture to dnd.")).toBeVisible();

        await openMenu(page);
        await row(page, "Games").click();
        await expect(page.getByRole("dialog", { name: "Start a game" })).toBeVisible();
      });
    }

    for (const theme of ["dark", "light"] as const) {
      test(`form screenshot and shape (${theme})`, async ({ page }, testInfo) => {
        await openChat(page, chatId, theme);
        const title = mode === "conversation" ? "Selfie" : "Guide the reply";
        await openMenu(page);
        await row(page, title).click();
        const dialog = form(page, title);
        await waitForPickerWindow(dialog);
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
        await settled(dialog);
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: `${SHOTS}/${mode}-form-${testInfo.project.name}-${theme}.png` });
        if (mode === "roleplay") {
          // Illustrate's message range, the new field.
          await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
          await openMenu(page);
          await row(page, "Illustrate").click();
          const illustrate = form(page, "Illustrate");
          await waitForPickerWindow(illustrate);
          await illustrate.getByLabel("First message").fill("4");
          await illustrate.getByLabel("Last message").fill("2");
          await illustrate.getByRole("button", { name: "Illustrate", exact: true }).click();
          await expect(illustrate.getByText("Start at or before the last message.")).toBeVisible();
          await illustrate.getByLabel("Last message").fill("9");
          await expect(formLine(page, "Illustrate")).toHaveText("/illustrate range=4-9");
          await settled(illustrate);
          await page.screenshot({ path: `${SHOTS}/${mode}-illustrate-${testInfo.project.name}-${theme}.png` });
        }
      });
    }

    for (const theme of ["dark", "light"] as const) {
      test(`menu screenshot and shape (${theme})`, async ({ page }, testInfo) => {
        await openChat(page, chatId, theme);
        await openMenu(page);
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
          // The command rows no longer all fit on a 900px-tall window, so the list scrolls (it was a fit before the
          // Messages, Peek prompt and Roleplay rows): the last row stays reachable, and the panel stays on screen.
          // It scrolls in a box inside the panel, so the panel's outline stays on its edge (#10650).
          const list = panel.locator(":scope > div");
          expect(await list.evaluate((el) => ["auto", "scroll"].includes(getComputedStyle(el).overflowY))).toBe(true);
          await row(page, "Help").scrollIntoViewIfNeeded();
          const [helpBox, scrolledPanel] = await Promise.all([row(page, "Help").boundingBox(), panel.boundingBox()]);
          expect(
            helpBox && scrolledPanel && helpBox.y + helpBox.height <= scrolledPanel.y + scrolledPanel.height + 1,
          ).toBe(true);
          expect(scrolledPanel && scrolledPanel.y).toBeGreaterThanOrEqual(0);
          await list.evaluate((el) => (el.scrollTop = 0));
        }
        // Let the sheet's slide-in settle before the picture.
        await settled(menu(page));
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
      await openMenu(page);
      await expect(menu(page)).toBeVisible();
      const panel = menu(page).locator("xpath=ancestor::div[contains(@class, 'mari-chat-input-popup')][1]");
      expect(await panel.evaluate(surface)).toEqual(expected);
      await settled(menu(page));
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: `${SHOTS}/${mode}-${testInfo.project.name}-over-slash-list.png` });
    });
  });
}
