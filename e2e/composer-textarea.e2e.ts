// The message box grows the same way in the three composers (Roleplay ChatInput, Conversation ConversationInput, Game
// GameInput): up to 200px on a computer (120px in Game), up to half the height visible above the keyboard on a phone,
// then it scrolls inside.
import { expect, test, type Page } from "@playwright/test";
import { activeGame, createChat, openChat as openSeededChat } from "./chat-fixture.js";

const MODES = ["roleplay", "conversation", "game"] as const;

const openChat = (page: Page, chatId: string) => openSeededChat(page, chatId, { gameInstantTextReveal: true });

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

for (const mode of MODES) {
  test(`${mode} has one microphone and room to type on a 320px phone`, async ({ page, request, isMobile }) => {
    test.skip(!isMobile, "Only the narrowest phones run out of room for the microphone (#11678).");
    const ids: string[] = [];
    let chatId = "";
    try {
      // Two characters: a group's bar also holds the button that picks who answers.
      for (const name of ["Ada", "Bea"]) {
        const character = await request.post("/api/characters", { data: { data: { name, first_mes: "" } } });
        expect(character.ok()).toBeTruthy();
        ids.push((await character.json()).id);
      }
      chatId = (
        await createChat(request, {
          name: `Microphone ${mode}`,
          mode,
          characterIds: mode === "game" ? [] : ids,
          messages: [{ role: "assistant", content: "The party waits at the square." }],
        })
      ).id;
      if (mode === "game") await request.patch(`/api/chats/${chatId}/metadata`, { data: activeGame(chatId) });
      await page.setViewportSize({ width: 320, height: 700 });
      await openSeededChat(page, chatId, { gameInstantTextReveal: true, speechToTextEnabled: true });

      const microphone = page.getByRole("button", { name: "Dictate message", exact: true });
      const send = page.getByRole("button", { name: mode === "game" ? "Send game turn" : "Send", exact: true });
      await expect(microphone).toBeVisible();
      const microphoneBox = (await microphone.boundingBox())!;
      const sendBox = (await send.boundingBox())!;
      expect(microphoneBox.x + microphoneBox.width).toBeLessThanOrEqual(sendBox.x);
      expect(sendBox.x + sendBox.width).toBeLessThanOrEqual(320);
      const field = page.locator("textarea[data-chat-composer]").first();
      expect((await field.boundingBox())!.width).toBeGreaterThan(100);

      if (mode === "conversation") {
        await page.getByRole("button", { name: "Emoji, GIFs, stickers & tools", exact: true }).click();
        await page.getByRole("tab", { name: "Tools", exact: true }).click();
        await expect(page.getByRole("button", { name: "Translate draft", exact: true })).toBeVisible();
        await expect(microphone).toHaveCount(1);
      }
    } finally {
      if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
      for (const id of ids) await request.delete(`/api/characters/${id}`);
    }
  });
}
