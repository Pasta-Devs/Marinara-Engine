// The wait before a reply's first words shows three dots with a small motion in every chat mode, and the dots hold
// still where motion is not wanted (#11690).
import { expect, test, type Page } from "@playwright/test";
import { activeGame, createChat, openChat } from "./chat-fixture.js";

const MODES = [
  { name: "Conversation bubbles", mode: "conversation", ui: { conversationMessageStyle: "bubble" } },
  { name: "Conversation linear", mode: "conversation", ui: { conversationMessageStyle: "classic" } },
  { name: "Roleplay", mode: "roleplay" },
  { name: "Roleplay visual novel", mode: "roleplay", metadata: { roleplayDisplayStyle: "visual-novel" } },
  { name: "Game", mode: "game", metadata: activeGame("waiting-dots") },
] as const;

/** Each dot's running animations and its opacity. A dot that moves has a changing opacity, so that says "moving". */
const dots = (page: Page) =>
  page.locator(".mari-pending-typing-dots > span:visible").evaluateAll((spans) =>
    spans.map((span) => {
      const running = span.getAnimations().filter((animation) => animation.playState === "running");
      return running.length > 0
        ? `moving: ${running.map((animation) => (animation as CSSAnimation).animationName).join()}`
        : getComputedStyle(span).opacity;
    }),
  );
const MOVING = Array(3).fill("moving: mari-waiting-dots");
const STILL = ["0.45", "0.65", "0.85"];

/** The window loses or gets focus. Playwright's pages always count as focused, so the page is told. */
const setFocused = (page: Page, focused: boolean) =>
  page.evaluate((hasFocus) => {
    document.hasFocus = () => hasFocus;
    window.dispatchEvent(new Event(hasFocus ? "focus" : "blur"));
  }, focused);

const setReducedEffects = (page: Page, reduced: boolean) =>
  page.evaluate(async (value) => {
    const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
    useUIStore.getState().setReduceAmbientEffects(value);
  }, reduced);

for (const { name, mode, ...rest } of MODES) {
  test(`${name}: the waiting dots move, and hold still where motion is not wanted`, async ({ page, request }) => {
    test.setTimeout(120_000);
    const metadata = "metadata" in rest ? rest.metadata : {};
    const chat = await createChat(request, {
      name: `Waiting dots ${name}`,
      mode,
      connectionId: "waiting-dots-fixture",
      metadata: { enableAgents: false, ...metadata },
      messages: [{ role: "assistant", content: "The road bends north." }],
    });
    try {
      // The reply never comes, so the wait lasts as long as the test.
      await page.route("**/api/generate", () => {});
      await openChat(page, chat.id, { reduceAmbientEffects: false, ...("ui" in rest ? rest.ui : {}) });
      const composer = page.locator("textarea[data-chat-composer]");
      await expect(composer).toBeEnabled();
      await composer.fill("I raise the lantern.");
      await page.getByRole("button", { name: /^Send/ }).last().click();

      await expect.poll(() => dots(page)).toEqual(MOVING);
      // Roleplay and Game freeze a list of loops while a reply generates. The dots are inside, and not on it.
      if (mode !== "conversation") {
        await expect(page.locator(".mari-generation-render-paused .mari-pending-typing-dots:visible")).toHaveCount(1);
      }
      const caret = page.locator(".mari-writing-caret:visible");
      await expect(caret).toHaveCount(0);

      // A rate limit holding the reply back is named beside the dots, and goes when its wait is over (#11883).
      await page.evaluate(async () => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        useChatStore.getState().setGenerationPhase({
          reason: "rate_limited",
          attempt: 2,
          maxAttempts: 6,
          resumesAt: Date.now() + 4_000,
        });
      });
      const pause = page.getByText(/^Rate limited\. Retrying in [1-4]s \(2\/6\)…$/u);
      await expect(pause).toBeVisible();
      await expect(pause).toHaveCount(0);

      await setReducedEffects(page, true);
      await expect.poll(() => dots(page)).toEqual(STILL);
      await setReducedEffects(page, false);
      await expect.poll(() => dots(page)).toEqual(MOVING);

      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect.poll(() => dots(page)).toEqual(STILL);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await expect.poll(() => dots(page)).toEqual(MOVING);

      await setFocused(page, false);
      await expect.poll(() => dots(page)).toEqual(STILL);
      await setFocused(page, true);
      await expect.poll(() => dots(page)).toEqual(MOVING);

      // Game shows no words until the whole turn is there.
      if (mode === "game") return;
      await page.evaluate(async (chatId) => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        useChatStore.getState().appendStreamBuffer("The lantern catches at last.\n\nShe smiles.", chatId);
      }, chat.id);
      await expect(page.getByText("The lantern catches at last.").first()).toBeVisible();
      // A bubble that is still being written keeps its dots, without motion.
      await expect.poll(() => dots(page)).toEqual(name === "Conversation bubbles" ? STILL : []);
      await expect(caret).toHaveCount(name === "Conversation linear" || name === "Roleplay" ? 1 : 0);
    } finally {
      await request.delete(`/api/chats/${chat.id}`).catch(() => undefined);
    }
  });
}
