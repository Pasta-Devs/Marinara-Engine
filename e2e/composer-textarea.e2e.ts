// The message box grows the same way in both composers (roleplay ChatInput, Conversation ConversationInput):
// up to 200px on a computer, up to a share of the visible height on a phone, then it scrolls inside.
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
  test.describe(`${mode} message box height`, () => {
    let characterId = "";
    let chatId = "";

    test.beforeEach(async ({ request }) => {
      const character = await request.post("/api/characters", {
        data: { data: { name: "Height fixture", first_mes: "" } },
      });
      expect(character.ok()).toBeTruthy();
      characterId = (await character.json()).id;
      const chat = await request.post("/api/chats", {
        data: { name: `Message box ${mode}`, mode, characterIds: [characterId] },
      });
      expect(chat.ok()).toBeTruthy();
      chatId = (await chat.json()).id;
    });

    test.afterEach(async ({ request }) => {
      if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
      if (characterId) await request.delete(`/api/characters/${characterId}`);
    });

    test("grows to the shared cap, then scrolls inside", async ({ page }, info) => {
      await openChat(page, chatId);
      const input = page.locator("textarea[data-chat-composer]").first();
      const empty = (await input.boundingBox())!.height;

      await input.click();
      await input.pressSequentially("One line");
      await input.press("Shift+Enter");
      await input.pressSequentially("and a second");
      await expect.poll(async () => (await input.boundingBox())!.height).toBeGreaterThan(empty);

      // Far more text than fits: the box stops at the cap and scrolls.
      await input.fill(Array.from({ length: 30 }, (_, i) => `Line ${i + 1} of a long message.`).join("\n"));
      await input.press("End");
      await input.pressSequentially(" More.");
      const cap = await page.evaluate(() => {
        if (!window.matchMedia("(max-width: 767px)").matches) return 200;
        const height = window.visualViewport?.height ?? window.innerHeight;
        return Math.max(56, Math.min(128, Math.floor(height * 0.24)));
      });
      await expect.poll(async () => Math.round((await input.boundingBox())!.height)).toBe(cap);
      await expect(input).toHaveCSS("overflow-y", "auto");

      const path = info.outputPath(`message-box-${mode}.png`);
      await page.screenshot({ path, animations: "disabled" });
      await info.attach(`${mode} message box at its cap`, { path, contentType: "image/png" });
    });
  });
}
