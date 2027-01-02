import { expect, test } from "@playwright/test";
import { createChat, openChat } from "./chat-fixture.js";

test("streamed letters update the live message without rerendering the conversation @desktop-only", async ({
  page,
  request,
}) => {
  const chat = await createChat(request, {
    name: "Streaming letters",
    mode: "conversation",
    metadata: { conversationSetupComplete: true },
    messages: [{ role: "assistant", content: "Previous reply." }],
  });
  try {
    await page.addInitScript(() => localStorage.setItem("mariPerfVerbose", "1"));
    let renders = 0;
    page.on("console", (event) => {
      if (event.text().includes("convo-messages render+commit")) renders++;
    });
    await openChat(page, chat.id, { conversationMessageStyle: "classic" });
    const row = page.locator('[data-message-id="__conversation_live_stream__"]');
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      const state = useChatStore.getState();
      state.setStreaming(true, id);
      state.setStreamBuffer("First", id);
    }, chat.id);
    await expect(row).toContainText("First");
    await expect(row).toHaveAttribute("data-row-measured", "");
    expect(renders).toBeGreaterThan(0);
    const before = renders;
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      for (const letter of " and second sentence.") {
        await new Promise(requestAnimationFrame);
        useChatStore.getState().appendStreamBuffer(letter, id);
      }
    }, chat.id);
    await expect(row).toContainText("First and second sentence.");
    // Allow incidental chat updates during the 21 frames of typing.
    expect(renders - before).toBeLessThan(5);
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
  }
});

for (const style of ["classic", "bubble"] as const) {
  test(`a ${style} replacement streams and clears without changing the saved swipe`, async ({ page, request }) => {
    const chat = await createChat(request, {
      name: "Streaming a new swipe",
      mode: "conversation",
      metadata: { conversationSetupComplete: true },
      messages: [{ role: "assistant", content: "Previous reply." }],
    });
    try {
      await openChat(page, chat.id, { conversationMessageStyle: style });
      const saved = page.locator("[data-message-id]").filter({ hasText: "Previous reply." });
      const messageId = await saved.getAttribute("data-message-id");
      await page.evaluate(
        async ({ id, messageId }) => {
          const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
          const state = useChatStore.getState();
          state.setRegenerateMessageId(messageId, id);
          state.setStreaming(true, id);
          state.setStreamBuffer("First sentence.\n\nSecond sentence. Unfinished", id);
        },
        { id: chat.id, messageId },
      );
      const bubble = style === "bubble";
      const draft = page.locator(
        `[data-message-id="${bubble ? "__conversation_regeneration_stream__" : ""}${messageId}"]`,
      );
      await expect(draft).toContainText("First sentence.");
      await expect(saved).toHaveCount(bubble ? 1 : 0);
      if (bubble) await expect(draft).not.toContainText("Unfinished");
      else await expect(draft).toContainText("Unfinished");
      const paragraphs = draft.locator(".mari-message-content p");
      await expect(paragraphs).toHaveText([
        "First sentence.",
        bubble ? "Second sentence." : "Second sentence. Unfinished",
      ]);
      await page.evaluate(async (id) => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        useChatStore.getState().appendStreamBuffer(" sentence.", id);
      }, chat.id);
      await expect(draft).toContainText("Unfinished sentence.");
      await expect(paragraphs).toHaveText(["First sentence.", "Second sentence. Unfinished sentence."]);
      await page.evaluate(async (id) => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        useChatStore.getState().clearStreamBuffer(id);
      }, chat.id);
      await expect(saved).toHaveCount(1);
      if (bubble) await expect(draft).toHaveCount(0);
    } finally {
      await request.delete(`/api/chats/${chat.id}`);
    }
  });
}

test("a hidden classic message stays expanded when a replacement is cancelled", async ({ page, request }) => {
  const chat = await createChat(request, {
    name: "Keep the original row",
    mode: "conversation",
    metadata: { conversationSetupComplete: true },
    messages: [{ role: "assistant", content: "Original text.", extra: { hiddenFromAI: true } }],
  });
  try {
    await openChat(page, chat.id, {
      conversationMessageStyle: "classic",
      summaryPopoverSettings: {
        sourceMode: "last",
        contextSize: null,
        rangeStart: null,
        rangeEnd: null,
        hideSummarisedMessages: false,
        collapseHiddenMessages: true,
      },
    });
    const row = page.locator("[data-message-id]").first();
    await row.getByRole("button", { name: "Expand hidden from AI message" }).first().click();
    await expect(row).toContainText("Original text.");
    const messageId = await row.getAttribute("data-message-id");
    await page.evaluate(
      async ({ id, messageId }) => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        const state = useChatStore.getState();
        state.setRegenerateMessageId(messageId, id);
        state.setStreaming(true, id);
        state.setStreamBuffer("Replacement text.", id);
      },
      { id: chat.id, messageId },
    );
    await expect(row).toContainText("Replacement text.");
    await page.evaluate(async (id) => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      const state = useChatStore.getState();
      state.clearStreamBuffer(id);
      state.setStreaming(false, id);
      state.setRegenerateMessageId(null, id);
    }, chat.id);
    await expect(row).toContainText("Original text.");
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
  }
});
