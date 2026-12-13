// The message box grows the same way in the three composers (Roleplay ChatInput, Conversation ConversationInput, Game
// GameInput): up to 200px on a computer (120px in Game), up to half the height visible above the keyboard on a phone,
// then it scrolls inside.
import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const MODES = ["roleplay", "conversation", "game"] as const;

async function openChat(page: Page, chatId: string) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    rightPanelOpen: false,
    sidebarOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    gameInstantTextReveal: true,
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

/** The box's cap: the desktop height, or on a phone half the height visible above the keyboard. */
function messageBoxCap(page: Page, desktopCap: number) {
  return page.evaluate((desktop) => {
    if (!window.matchMedia("(max-width: 767px)").matches) return desktop;
    const root = getComputedStyle(document.documentElement);
    const visible = Number.parseFloat(root.getPropertyValue("--mari-visual-viewport-height")) || window.innerHeight;
    return Math.max(56, Math.floor(visible * 0.5));
  }, desktopCap);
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
        data: { name: `Message box ${mode}`, mode, characterIds: mode === "game" ? [] : [characterId] },
      });
      expect(chat.ok()).toBeTruthy();
      chatId = (await chat.json()).id;
      if (mode === "game") {
        // A started game whose one turn is read shows its input under the narration.
        await request.patch(`/api/chats/${chatId}/metadata`, {
          data: { gameId: chatId, gameSessionStatus: "active", gameIntroPresented: true },
        });
        await request.post(`/api/chats/${chatId}/messages`, {
          data: { role: "assistant", content: "The party waits at the square." },
        });
      }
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
      const cap = await messageBoxCap(page, mode === "game" ? 120 : 200);
      await expect.poll(async () => Math.round((await input.boundingBox())!.height)).toBe(cap);
      await expect(input).toHaveCSS("overflow-y", "auto");

      const path = info.outputPath(`message-box-${mode}.png`);
      await page.screenshot({ path, animations: "disabled" });
      await info.attach(`${mode} message box at its cap`, { path, contentType: "image/png" });
    });

    test("still scrolls when the keyboard opens over a box sized without it", async ({ page, isMobile }) => {
      test.skip(!isMobile, "Only a phone caps the box by the height above its keyboard.");
      await openChat(page, chatId);
      const input = page.locator("textarea[data-chat-composer]").first();
      // Taller than half the space a keyboard leaves, shorter than half the full screen: it fits without scrolling.
      await input.fill(Array.from({ length: 12 }, (_, i) => `Line ${i + 1}`).join("\n"));
      await expect(input).toHaveCSS("overflow-y", "hidden");

      // The keyboard opens without the text changing: the visible area shrinks and the app marks the keyboard open.
      await page.setViewportSize({ width: page.viewportSize()!.width, height: 460 });
      await page.evaluate(() => document.documentElement.setAttribute("data-mari-software-keyboard-open", ""));
      // The app publishes the new visible height on its next frame, so compare with the cap as it is then.
      await expect
        .poll(async () => Math.round((await input.boundingBox())!.height) - (await messageBoxCap(page, 200)))
        .toBe(0);
      expect(await input.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
      await expect(input).toHaveCSS("overflow-y", "auto");
    });
  });
}
