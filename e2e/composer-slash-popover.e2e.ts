// The `/` command popover in both composers (roleplay ChatInput, Conversation ConversationInput):
// it floats over the chat instead of pushing it up, blurs what is behind it, and picks with the keyboard.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const MODES = ["roleplay", "conversation"] as const;

async function openChat(page: Page, chatId: string) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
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

for (const mode of MODES) {
  test.describe(`${mode} slash popover`, () => {
    let characterId = "";
    let chatId = "";

    test.beforeEach(async ({ request }) => {
      const character = await request.post("/api/characters", {
        data: { data: { name: "Popover fixture", first_mes: "" } },
      });
      expect(character.ok()).toBeTruthy();
      characterId = (await character.json()).id;
      const chat = await request.post("/api/chats", {
        data: { name: `Slash popover ${mode}`, mode, characterIds: [characterId] },
      });
      expect(chat.ok()).toBeTruthy();
      chatId = (await chat.json()).id;
      for (let i = 0; i < 6; i += 1) {
        const saved = await request.post(`/api/chats/${chatId}/messages`, {
          data: {
            role: i % 2 === 0 ? "assistant" : "user",
            characterId: i % 2 === 0 ? characterId : undefined,
            content: `Message ${i + 1}: the lantern light falls across the table while the rain keeps on outside.`,
          },
        });
        expect(saved.ok()).toBeTruthy();
      }
    });

    test.afterEach(async ({ request }) => {
      if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
      if (characterId) await request.delete(`/api/characters/${characterId}`);
    });

    test("floats over the chat, blurs it, and picks with the keyboard", async ({ page }, info) => {
      await openChat(page, chatId);
      const input = page.locator("textarea[data-chat-composer]").first();
      await input.click();
      const before = (await input.boundingBox())!;
      // The message list's visible height: a popover in the composer's flow squeezes it.
      const firstMessage = page.getByText("Message 1:", { exact: false }).first();
      const messageViewportHeight = () =>
        firstMessage.evaluate((element) => {
          for (let node = element.parentElement; node; node = node.parentElement) {
            const overflow = getComputedStyle(node).overflowY;
            if (overflow === "auto" || overflow === "scroll") return node.clientHeight;
          }
          return -1;
        });
      const viewportBefore = await messageViewportHeight();
      expect(viewportBefore).toBeGreaterThan(0);

      await input.fill("/");
      const popover = page.locator('[data-chat-input-popup="commands"]');
      await expect(popover).toBeVisible();
      await expect(popover.locator("button").first()).toBeVisible();

      const path = info.outputPath(`slash-popover-${mode}.png`);
      await page.screenshot({ path, animations: "disabled" });
      await info.attach(`${mode} slash popover`, { path, contentType: "image/png" });

      // Nothing jumps: the chat keeps its height, the composer stays put, and the popover sits above it.
      expect.soft(await messageViewportHeight(), "the popover squeezed the message list").toBe(viewportBefore);
      const after = (await input.boundingBox())!;
      expect.soft(Math.abs(after.y - before.y), "composer moved when the popover opened").toBeLessThanOrEqual(1);
      const box = (await popover.boundingBox())!;
      expect.soft(box.y + box.height, "popover overlaps the composer").toBeLessThanOrEqual(after.y + 1);
      // The chat behind it is blurred, in both modes.
      expect.soft(await popover.evaluate((element) => getComputedStyle(element).backdropFilter)).toContain("blur");

      // Keyboard: ArrowDown moves the selection, Enter puts that command in the box.
      const second = ((await popover.locator("button").nth(1).locator("span").first().textContent()) ?? "").trim();
      const secondName = second.split(/\s/u)[0] ?? "";
      expect(secondName.startsWith("/")).toBeTruthy();
      await input.press("ArrowDown");
      await input.press("Enter");
      await expect(popover).toBeHidden();
      await expect(input).toHaveValue(new RegExp(`^${secondName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s`, "u"));

      // Escape closes it.
      await input.fill("/");
      await expect(popover).toBeVisible();
      await input.press("Escape");
      await expect(popover).toBeHidden();
    });

    if (mode === "conversation") {
      test("the /status rows read as text, not translation keys @desktop-only", async ({ page }) => {
        await openChat(page, chatId);
        const input = page.locator("textarea[data-chat-composer]").first();
        const popover = page.locator('[data-chat-input-popup="commands"]');
        await input.fill("/stat");
        await expect(popover).toContainText("Use online, idle, dnd, offline, or clear, then a character name.");
        await input.fill("/status ");
        await expect(popover).toContainText("Set a character to online");
        await expect(popover).toContainText("Clear a manual status override");
        await input.fill("/status online ");
        await expect(popover).toContainText("Set Popover fixture to online");
        await expect(popover).not.toContainText("ui.chat.slash");
      });

      test("a command and a space keep the usage card; Enter closes it before it sends", async ({ page }) => {
        await openChat(page, chatId);
        const input = page.locator("textarea[data-chat-composer]").first();
        const popover = page.locator('[data-chat-input-popup="commands"]');
        await input.fill("/remind ");
        await expect(popover).toContainText("/remind");
        // Shift+Enter still starts a new line.
        await input.press("Shift+Enter");
        await expect(input).toHaveValue("/remind \n");
        // Details after the command close it, as in roleplay.
        await input.fill("/remind 5m");
        await expect(popover).toBeHidden();
        await input.fill("/remind ");
        await expect(popover).toBeVisible();
        await input.press("Enter");
        await expect(popover).toBeHidden();
        await expect(input).toHaveValue("/remind ");
        await input.press("Enter");
        await expect(page.getByText(/Usage: \/remind/u)).toBeVisible();
      });
    }
  });
}
