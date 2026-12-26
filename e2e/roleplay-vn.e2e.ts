import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import { waitForSidebar } from "./topbar-navigation.js";
import { waitForPickerWindow } from "./character-picker.js";
import { showMessageActions } from "./message-actions.js";
import { seedUIState } from "./ui-state-fixture.js";
import { ttsConfigSchema } from "../packages/shared/src/types/tts.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
const readMetadata = (chat: any) => (typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : chat.metadata);

async function fixture(request: APIRequestContext, art = false) {
  const paths: string[] = [];
  const create = async (path: string, data: unknown) => {
    const response = await request.post(path, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
    const value = await response.json();
    paths.unshift(`${path}/${value.id}`);
    return value;
  };
  const cleanup = async () => {
    for (const path of paths) {
      const response = await request.delete(path);
      // The empty-chat case already deletes its message before teardown.
      expect(response.ok() || response.status() === 404, `Cleanup ${path}: HTTP ${response.status()}`).toBeTruthy();
    }
  };
  try {
    const character = await create("/api/characters", { data: { name: "Mari", first_mes: "" } });
    if (art) {
      const image = readFileSync(
        new URL(
          "../packages/client/assets/imagegen/mari-generated-originals/professor-mari-assistant-map-source.png",
          import.meta.url,
        ),
      ).toString("base64");
      expect(
        (
          await request.post(`/api/characters/${character.id}/avatar`, {
            data: {
              avatar: readFileSync(
                new URL("../packages/client/public/sprites/mari/Mari_profile.png", import.meta.url),
              ).toString("base64"),
              filename: "mari.png",
            },
          })
        ).ok(),
      ).toBeTruthy();
      expect(
        (
          await request.post(`/api/sprites/${character.id}`, {
            data: { expression: "full_neutral", image: `data:image/png;base64,${image}` },
          })
        ).ok(),
      ).toBeTruthy();
    }
    const chat = await create("/api/chats", {
      name: "Visual Novel proof",
      mode: "roleplay",
      characterIds: [character.id],
    });
    expect(
      (
        await request.patch(`/api/chats/${chat.id}/metadata`, {
          data: {
            roleplayDisplayStyle: "visual-novel",
            enableAgents: art,
            activeAgentIds: art ? ["expression"] : [],
            spriteCharacterIds: art ? [character.id] : [],
            spriteDisplayModes: ["full-body"],
          },
        })
      ).ok(),
    ).toBeTruthy();
    const message = await create(`/api/chats/${chat.id}/messages`, {
      role: "assistant",
      characterId: character.id,
      content:
        'The archive falls quiet.\n\n"We have a new experiment," Mari says.\n\nA small light flickers across the desk.',
    });
    return {
      chat,
      character,
      message,
      cleanup,
    };
  } catch (error) {
    // A teardown failure must not replace the original setup failure.
    await cleanup().catch(() => undefined);
    throw error;
  }
}

/** A streaming provider the test answers by hand, so a reply arrives a paragraph at a time. */
async function streamingProvider(request: APIRequestContext, chatId: string) {
  const open: ServerResponse[] = [];
  const server = createServer((incoming, response) => {
    incoming.resume();
    incoming.on("end", () => {
      if (incoming.method !== "POST" || incoming.url !== "/v1/chat/completions") {
        response.writeHead(404, { "content-type": "application/json" }).end("{}");
        return;
      }
      response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      response.flushHeaders();
      open.push(response);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("The VN provider did not bind");
  const connection = await request.post("/api/connections", {
    data: {
      name: "Visual Novel stream",
      provider: "custom",
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
      apiKey: "e2e-visual-novel",
      model: "visual-novel-model",
      maxContext: 32_768,
    },
  });
  expect(connection.ok(), await connection.text()).toBeTruthy();
  const connectionId = ((await connection.json()) as { id: string }).id;
  expect((await request.patch(`/api/chats/${chatId}`, { data: { connectionId } })).ok()).toBeTruthy();
  /** The oldest unanswered request: the reply first, then any agent that reads it. */
  const pending = async () => {
    await expect.poll(() => open.length).toBeGreaterThan(0);
    return open[0]!;
  };
  return {
    async write(content: string) {
      (await pending()).write(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\n`,
      );
    },
    async finish() {
      (await pending()).end(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
      );
      open.shift();
    },
    async close() {
      for (const response of open.splice(0)) response.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await request.delete(`/api/connections/${connectionId}`);
    },
  };
}

async function open(page: Page, chatId: string, theme: "dark" | "light" = "dark", state = {}) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(
    page,
    {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["roleplay"],
      theme,
      appAccentPulseMode: false,
      ...state,
    },
    "if-missing",
  );
  await page.addInitScript(
    ({ chatId, version }) => {
      localStorage.setItem("marinara-active-chat-id", chatId);
      localStorage.setItem("marinara:whats-new:seen-version", version);
    },
    { chatId, version },
  );
  await page.goto("/");
  await expect(page.locator("[data-roleplay-vn]")).toBeVisible();
}

for (const theme of ["dark", "light"] as const) {
  test(`Roleplay VN retains the composer, configured art, and editable history (${theme})`, async ({
    page,
    request,
  }, info) => {
    const data = await fixture(request, true);
    try {
      await open(page, data.chat.id, theme, { appAccentColor: "#3b82f6" });
      const vn = page.locator("[data-roleplay-vn]");
      await expect(vn).toContainText("A small light flickers across the desk.");
      await expect(vn.getByRole("img", { name: "Mari", exact: true })).toBeVisible();
      // Test paragraph progression in VN mode
      const prevBtn = vn.getByRole("button", { name: "Previous paragraph" });
      const nextBtn = vn.getByRole("button", { name: "Next paragraph" });
      const navigation = vn.locator("[data-roleplay-vn-navigation]");
      await expect(prevBtn).toHaveCSS("color", "rgb(59, 130, 246)");
      await expect(nextBtn).toHaveCSS("color", "rgb(59, 130, 246)");
      await expect(navigation.locator(":scope > span")).toHaveCSS("color", "rgb(59, 130, 246)");
      await expect(nextBtn).toBeDisabled();
      await expect(prevBtn).toBeEnabled();
      await prevBtn.click();
      await expect(vn).toContainText('"We have a new experiment," Mari says.');
      await prevBtn.click();
      await expect(vn).toContainText("The archive falls quiet.");
      await expect(prevBtn).toBeDisabled();
      await nextBtn.click();
      await expect(vn).toContainText('"We have a new experiment," Mari says.');
      await nextBtn.click();
      await expect(vn).toContainText("A small light flickers across the desk.");
      await expect(page.locator("[data-chat-scroll] [data-message-id]")).toHaveCount(0);
      const input = page.locator(".mari-chat-input textarea");
      await expect(input).toBeVisible();
      await input.fill("An unsent response stays here.");
      await input.blur();
      await expect(page.getByRole("img", { name: /full.*sprite/i })).toBeVisible();
      await page.screenshot({ path: info.outputPath(`vn-${theme}.png`), animations: "disabled" });
      const portrait = vn.getByRole("button", { name: "Open Mari avatar", exact: true });
      await expect(portrait).toBeVisible();
      await portrait.focus();
      if (info.project.name.includes("mobile")) await portrait.tap();
      else await portrait.press("Enter");
      const preview = page.getByRole("dialog", { name: "Image preview", exact: true });
      await expect(preview).toBeVisible();
      await expect(preview.locator("img")).toHaveAttribute(
        "src",
        (await vn.getByRole("img", { name: "Mari", exact: true }).getAttribute("src")) ?? "",
      );
      await page.screenshot({ path: info.outputPath(`vn-portrait-${theme}.png`), animations: "disabled" });
      await preview.getByRole("button", { name: "Close image", exact: true }).click();
      await expect(preview).toHaveCount(0);
      await expect(input).toHaveValue("An unsent response stays here.");
      const bubble = await vn.boundingBox();
      const composer = await input.boundingBox();
      expect(bubble!.y + bubble!.height).toBeLessThanOrEqual(composer!.y + 1);
      expect(bubble!.x).toBeGreaterThanOrEqual(0);
      expect(bubble!.x + bubble!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
      await vn.getByRole("button", { name: "Show chat history" }).click();
      const history = page.locator("[data-chat-scroll]");
      await expect(history).toBeVisible();
      const message = history.locator(`[data-message-id="${data.message.id}"]`).first();
      await expect(message).toContainText("The archive falls quiet.");
      await message.click();
      await message.getByRole("button", { name: "Edit", exact: true }).click();
      await message.locator("textarea").fill("A revised opening.\n\nThe latest paragraph is edited.");
      await vn.getByRole("button", { name: "Return to Visual Novel" }).click();
      await vn.getByRole("button", { name: "Show chat history" }).click();
      await expect(message.locator("textarea")).toHaveValue("A revised opening.\n\nThe latest paragraph is edited.");
      await message.getByRole("button", { name: "Save edit", exact: true }).click();
      await expect(message).toContainText("The latest paragraph is edited.");
      await page.screenshot({ path: info.outputPath(`history-${theme}.png`), animations: "disabled" });
      await vn.getByRole("button", { name: "Return to Visual Novel" }).click();
      await expect(vn).toContainText("The latest paragraph is edited.");
      await expect(page.locator("[data-chat-scroll] [data-message-id]")).toHaveCount(0);
      await expect(input).toHaveValue("An unsent response stays here.");
    } finally {
      await data.cleanup();
    }
  });
}

for (const translationOnly of [false, true]) {
  test(`Roleplay VN shows aligned translations and preserves mismatched source (${translationOnly})`, async ({
    page,
    request,
  }) => {
    const data = await fixture(request);
    try {
      await request.patch(`/api/chats/${data.chat.id}/metadata`, { data: { translationDisplayOnly: translationOnly } });
      await open(page, data.chat.id);
      const paragraph = page.getByRole("region", { name: "Current paragraph" });
      await expect(paragraph).toContainText("A small light flickers across the desk.");
      for (const translation of ["Uno.\n\nDos.\n\nTres.", "Merged translation."]) {
        await page.evaluate(
          async ({ id, source, translation }) => {
            const { useTranslationStore } = await import("/src/stores/translation.store.ts" as string);
            useTranslationStore.getState().setTranslation(id, translation, source);
          },
          { id: data.message.id, source: data.message.content, translation },
        );
        if (translation.startsWith("Uno")) {
          await expect(paragraph).toContainText("Tres.");
          await page.getByRole("button", { name: "Previous paragraph" }).click();
          await expect(paragraph).toContainText("Dos.");
          if (!translationOnly) await expect(paragraph).toContainText("We have a new experiment");
        } else {
          await expect(paragraph).toContainText("We have a new experiment");
          await expect(paragraph).not.toContainText("Merged translation");
        }
      }
    } finally {
      await data.cleanup();
    }
  });
}

test("Roleplay VN loads preceding pages without opening history", async ({ page, request }) => {
  const data = await fixture(request);
  try {
    for (const content of ["Middle turn.", "Newest turn."]) {
      expect(
        (
          await request.post(`/api/chats/${data.chat.id}/messages`, {
            data: { role: "assistant", characterId: data.character.id, content },
          })
        ).ok(),
      ).toBeTruthy();
    }
    await open(page, data.chat.id, "dark", { messagesPerPage: 1 });
    const paragraph = page.getByRole("region", { name: "Current paragraph" });
    await expect(paragraph).toContainText("Newest turn.");
    await page.getByRole("button", { name: "Previous paragraph" }).click();
    await expect(paragraph).toContainText("Middle turn.");
    await page.getByRole("button", { name: "Previous paragraph" }).click();
    await expect(paragraph).toContainText("A small light flickers across the desk.");
    await expect(page.locator("[data-chat-scroll] [data-message-id]")).toHaveCount(0);
  } finally {
    await data.cleanup();
  }
});

test("Roleplay VN waits for complete streaming paragraphs and discards old swipe text", async ({ page, request }) => {
  const data = await fixture(request);
  try {
    await open(page, data.chat.id);
    const paragraph = page.getByRole("region", { name: "Current paragraph" });
    await page.getByRole("button", { name: "Previous paragraph" }).click();
    await page.evaluate(
      async ({ chatId, messageId, characterId }) => {
        const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
        const store = useChatStore.getState();
        store.setRegenerateMessageId(messageId, chatId);
        store.setStreamingCharacterId(characterId);
        store.setStreamBuffer("An unfinished first paragraph", chatId);
        store.setStreaming(true, chatId);
      },
      { chatId: data.chat.id, messageId: data.message.id, characterId: data.character.id },
    );
    await expect(paragraph).not.toContainText("A small light");
    await expect(paragraph).not.toContainText("An unfinished");
    const stream = (text: string) =>
      page.evaluate(
        async ({ chatId, text }) => {
          const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
          useChatStore.getState().setStreamBuffer(text, chatId);
        },
        { chatId: data.chat.id, text },
      );
    // A completed paragraph shows at once; later ones wait for the reader (#8635).
    await stream("First complete.\n\nPartial second");
    await expect(paragraph).toHaveText("First complete.");
    await stream("First complete.\n\nSecond complete.\n\nPartial third");
    await expect(page.locator("[data-roleplay-vn-navigation] > span")).toHaveText("1 / 2+");
    await expect(paragraph).toHaveText("First complete.");
    await page.getByRole("button", { name: "Next paragraph" }).click();
    await expect(paragraph).toHaveText("Second complete.");
    await page.evaluate(async (chatId) => {
      const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
      useChatStore.getState().setStreaming(false);
      useChatStore.getState().setRegenerateMessageId(null, chatId);
    }, data.chat.id);
    // Nothing was saved, so the old swipe returns where the reader was.
    await expect(paragraph).toContainText("We have a new experiment");
    await page.evaluate(async () => {
      const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      useUIStore.getState().setEditLastMessageOnArrowUp(true);
    });
    await page.locator(".mari-chat-input textarea").press("ArrowUp");
    await expect(page.locator("[data-chat-scroll] [data-chat-message-editor]")).toBeVisible();
  } finally {
    await data.cleanup();
  }
});

test("Roleplay VN starts a newly generated reply at its first paragraph", async ({ page, request }) => {
  const data = await fixture(request);
  try {
    await request.patch(`/api/chats/${data.chat.id}`, { data: { connectionId: "synthetic-vn-generation" } });
    const generatedContent =
      "The first generated paragraph.\n\nThe middle generated paragraph.\n\nThe final generated paragraph.";
    await page.route("**/api/generate", (route) =>
      route.fulfill({
        contentType: "text/event-stream",
        body: [
          {
            type: "message_saved",
            data: {
              id: "generated-vn-message",
              chatId: data.chat.id,
              role: "assistant",
              characterId: data.character.id,
              content: generatedContent,
              activeSwipeIndex: 0,
              extra: {},
              createdAt: new Date().toISOString(),
            },
          },
          { type: "done", data: {} },
        ]
          .map((event) => `data: ${JSON.stringify(event)}\n\n`)
          .join(""),
      }),
    );
    await open(page, data.chat.id);
    const paragraph = page.getByRole("region", { name: "Current paragraph" });
    await expect(paragraph).toContainText("A small light flickers across the desk.");
    await page.locator("textarea.mari-chat-input-textarea").fill("Continue the story.");
    await page.locator("button.mari-chat-send-btn").click();
    await expect(paragraph).toContainText("The first generated paragraph.");
    await expect(paragraph).not.toContainText("The final generated paragraph.");
  } finally {
    await data.cleanup();
  }
});

test("Roleplay VN starts an inactive chat's completed regenerated swipe at its first paragraph", async ({
  page,
  request,
}) => {
  const data = await fixture(request);
  let inactiveChatId: string | null = null;
  let releaseGeneration!: () => void;
  try {
    const inactiveChatResponse = await request.post("/api/chats", {
      data: { name: "Other Visual Novel chat", mode: "roleplay", characterIds: [data.character.id] },
    });
    expect(inactiveChatResponse.ok(), await inactiveChatResponse.text()).toBeTruthy();
    const inactiveChat = await inactiveChatResponse.json();
    inactiveChatId = inactiveChat.id;
    expect(
      (
        await request.patch(`/api/chats/${inactiveChatId}/metadata`, {
          data: { roleplayDisplayStyle: "visual-novel" },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (
        await request.post(`/api/chats/${inactiveChatId}/messages`, {
          data: { role: "assistant", characterId: data.character.id, content: "The other chat." },
        })
      ).ok(),
    ).toBeTruthy();
    await request.patch(`/api/chats/${data.chat.id}`, { data: { connectionId: "synthetic-vn-generation" } });
    const generatedContent =
      "The first inactive paragraph.\n\nThe middle inactive paragraph.\n\nThe final inactive paragraph.";
    const generationReleased = new Promise<void>((resolve) => {
      releaseGeneration = resolve;
    });
    await page.route("**/api/generate", async (route) => {
      await generationReleased;
      await route.fulfill({
        contentType: "text/event-stream",
        body: [
          {
            type: "message_saved",
            data: {
              id: data.message.id,
              chatId: data.chat.id,
              role: "assistant",
              characterId: data.character.id,
              content: generatedContent,
              activeSwipeIndex: 1,
              extra: {},
              createdAt: new Date().toISOString(),
            },
          },
          { type: "done", data: {} },
        ]
          .map((event) => `data: ${JSON.stringify(event)}\n\n`)
          .join(""),
      });
    });
    await open(page, data.chat.id);
    const paragraph = page.getByRole("region", { name: "Current paragraph" });
    await page.getByRole("button", { name: "Show chat history" }).click();
    await showMessageActions(page.locator(`[data-chat-scroll] [data-message-id="${data.message.id}"]`).first());
    await page.getByRole("button", { name: "Regenerate", exact: true }).last().click();
    const confirmRegenerate = page.getByRole("dialog").getByRole("button", { name: "Regenerate", exact: true });
    if (await confirmRegenerate.isVisible().catch(() => false)) {
      await waitForPickerWindow(page.getByRole("dialog"));
      await confirmRegenerate.click();
    }
    await expect(page.locator("button.mari-chat-send-btn svg.lucide-circle-stop")).toBeVisible();
    await page.evaluate(async (chatId) => {
      const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
      useChatStore.getState().setActiveChatId(chatId);
    }, inactiveChatId);
    await expect(paragraph).toContainText("The other chat.");
    expect(
      (
        await request.post(`/api/chats/${data.chat.id}/messages/${data.message.id}/swipes`, {
          data: { content: generatedContent },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (
        await request.put(`/api/chats/${data.chat.id}/messages/${data.message.id}/active-swipe`, {
          data: { index: 1 },
        })
      ).ok(),
    ).toBeTruthy();
    releaseGeneration();
    await expect
      .poll(async () =>
        page.evaluate(async (chatId) => {
          const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
          return !useChatStore.getState().abortControllers.has(chatId);
        }, data.chat.id),
      )
      .toBeTruthy();
    await page.evaluate(async (chatId) => {
      const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
      useChatStore.getState().setActiveChatId(chatId);
    }, data.chat.id);
    await expect(paragraph).toContainText("The first inactive paragraph.");
    await expect(paragraph).not.toContainText("The final inactive paragraph.");
  } finally {
    releaseGeneration?.();
    if (inactiveChatId) await request.delete(`/api/chats/${inactiveChatId}`);
    await data.cleanup();
  }
});

test("Roleplay VN stays on the paragraph being read while a reply streams in", async ({ page, request }) => {
  const data = await fixture(request);
  const provider = await streamingProvider(request, data.chat.id);
  try {
    await open(page, data.chat.id, "dark", { streamingSpeed: 100 });
    const paragraph = page.getByRole("region", { name: "Current paragraph" });
    const counter = page.locator("[data-roleplay-vn-navigation] > span");
    await page.locator("textarea.mari-chat-input-textarea").fill("Continue the story.");
    await page.locator("button.mari-chat-send-btn").click();
    await provider.write("The first streamed paragraph.\n\nThe second streamed paragraph.\n\n");
    await expect(paragraph).toHaveText("The first streamed paragraph.");
    await expect(counter).toHaveText("1 / 2+");
    await provider.write("The third streamed paragraph.\n\n");
    await expect(counter).toHaveText("1 / 3+");
    await expect(paragraph).toHaveText("The first streamed paragraph.");
    await page.getByRole("button", { name: "Next paragraph" }).click();
    await expect(paragraph).toHaveText("The second streamed paragraph.");
    await expect(counter).toHaveText("2 / 3+");
    await provider.write("The final streamed paragraph.");
    await provider.finish();
    await expect(page.locator("button.mari-chat-send-btn svg.lucide-circle-stop")).toHaveCount(0);
    await expect(counter).toHaveText("2 / 4");
    await expect(paragraph).toHaveText("The second streamed paragraph.");
  } finally {
    await provider.close();
    await data.cleanup();
  }
});

test("Roleplay VN starts each group turn at its first paragraph and keeps the counter in range", async ({
  page,
  request,
}) => {
  const data = await fixture(request);
  try {
    await open(page, data.chat.id);
    const paragraph = page.getByRole("region", { name: "Current paragraph" });
    const counter = page.locator("[data-roleplay-vn-navigation] > span");
    const next = page.getByRole("button", { name: "Next paragraph" });
    const stream = (text: string, characterId?: string) =>
      page.evaluate(
        async ({ chatId, text, characterId }) => {
          const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
          const store = useChatStore.getState();
          if (characterId) {
            // A group turn clears the buffer, then names the next speaker.
            store.setStreamBuffer("", chatId);
            store.setStreamingCharacterId(characterId);
          }
          store.setStreamBuffer(text, chatId);
          if (!store.isStreaming) store.setStreaming(true, chatId);
        },
        { chatId: data.chat.id, text, characterId },
      );
    await stream("One.\n\nTwo.\n\nThree.\n\nFour.\n\nPartial", data.character.id);
    await expect(paragraph).toHaveText("One.");
    for (let step = 0; step < 3; step++) await next.click();
    await expect(paragraph).toHaveText("Four.");
    // The next speaker's reply starts at its own first paragraph.
    await stream("Turn two one.\n\nTurn two two.\n\nPartial", "vn-second-speaker");
    await expect(paragraph).toHaveText("Turn two one.");
    await expect(counter).toHaveText("1 / 2+");
    await stream("Turn two one.\n\nTurn two two.\n\nTurn two three.\n\nTurn two four.\n\nPartial");
    for (let step = 0; step < 3; step++) await next.click();
    await expect(paragraph).toHaveText("Turn two four.");
    await page.evaluate(async (chatId) => {
      const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
      useChatStore.getState().setStreaming(false);
      useChatStore.getState().setStreamingCharacterId(null);
      useChatStore.getState().setStreamBuffer("", chatId);
    }, data.chat.id);
    // Nothing was saved: the shorter reply shows its last paragraph and counts within itself.
    await expect(paragraph).toContainText("A small light flickers across the desk.");
    await expect(counter).toHaveText("3 / 3");
    await page.getByRole("button", { name: "Previous paragraph" }).click();
    await expect(paragraph).toContainText("We have a new experiment");
  } finally {
    await data.cleanup();
  }
});

for (const reread of [false, true]) {
  test(`Roleplay VN opens a continuation on the paragraph its new text extends${reread ? " after Previous and Next" : ""}`, async ({
    page,
    request,
  }) => {
    const data = await fixture(request);
    try {
      await open(page, data.chat.id);
      const paragraph = page.getByRole("region", { name: "Current paragraph" });
      const counter = page.locator("[data-roleplay-vn-navigation] > span");
      if (reread) {
        // Back on the last paragraph, the continuation keeps its place and the live text must keep its count.
        await expect(paragraph).toHaveText("A small light flickers across the desk.");
        await page.getByRole("button", { name: "Previous paragraph" }).click();
        await page.getByRole("button", { name: "Next paragraph" }).click();
        await expect(counter).toHaveText("3 / 3");
      }
      await page.evaluate(
        async ({ chatId, messageId, content }) => {
          const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
          const store = useChatStore.getState();
          store.setContinuationStream(chatId, { messageId, content, addNewline: true });
          store.setStreaming(true, chatId);
          store.setStreamBuffer("An added paragraph.\n\nPartial", chatId);
        },
        { chatId: data.chat.id, messageId: data.message.id, content: data.message.content },
      );
      await expect(counter).toHaveText("3 / 4+");
      await expect(paragraph).toHaveText("A small light flickers across the desk.");
      await page.getByRole("button", { name: "Next paragraph" }).click();
      await expect(paragraph).toHaveText("An added paragraph.");
    } finally {
      await data.cleanup();
    }
  });
}

test("Roleplay VN keeps each swipe's own text when a held rewrite finishes", async ({ page, request }) => {
  const data = await fixture(request);
  const provider = await streamingProvider(request, data.chat.id);
  // A text rewrite keeps the reply live until it saves, into whichever swipe is active then.
  const agentResponse = await request.post("/api/agents", {
    data: {
      type: "vn-swipe-rewriter",
      name: "VN swipe rewriter",
      phase: "post_processing",
      resultType: "text_rewrite",
      promptTemplate: "Polish the reply.",
    },
  });
  expect(agentResponse.ok(), await agentResponse.text()).toBeTruthy();
  const agent = (await agentResponse.json()) as { id: string; type: string };
  try {
    expect(
      (
        await request.patch(`/api/chats/${data.chat.id}/metadata`, {
          data: { enableAgents: true, activeAgentIds: [agent.type] },
        })
      ).ok(),
    ).toBeTruthy();
    await open(page, data.chat.id, "dark", { streamingSpeed: 100 });
    const vn = page.locator("[data-roleplay-vn]");
    const paragraph = page.getByRole("region", { name: "Current paragraph" });
    await vn.getByRole("button", { name: "Show chat history" }).click();
    const message = page.locator(`[data-chat-scroll] [data-message-id="${data.message.id}"]`).first();
    const previousSwipe = message.getByRole("button", { name: "Previous swipe", exact: true });
    await showMessageActions(message);
    await page.getByRole("button", { name: "Regenerate", exact: true }).last().click();
    const confirmRegenerate = page.getByRole("dialog").getByRole("button", { name: "Regenerate", exact: true });
    if (await confirmRegenerate.isVisible().catch(() => false)) {
      await waitForPickerWindow(page.getByRole("dialog"));
      await confirmRegenerate.click();
    }
    await provider.write("A rewritten opening.\n\nThe rewritten ending.");
    await provider.finish();
    await expect(message).toContainText("The rewritten ending.");
    await message.click();
    await expect(page.locator("button.mari-chat-send-btn svg.lucide-circle-stop")).toBeVisible();
    // Going back now would show the live text on both swipes and let the rewrite save into the first.
    if (await previousSwipe.isVisible()) await previousSwipe.click();
    await provider.write(JSON.stringify({ editedText: "A rewritten opening.\n\nThe polished ending." }));
    await provider.finish();
    await expect(page.locator("button.mari-chat-send-btn svg.lucide-circle-stop")).toHaveCount(0);
    // The rewrite belongs to the new swipe; the first keeps its own text.
    await expect
      .poll(async () => {
        const swipes = await request.get(`/api/chats/${data.chat.id}/messages/${data.message.id}/swipes`);
        return ((await swipes.json()) as Array<{ content: string }>).map(({ content }) => content);
      })
      .toEqual([
        'The archive falls quiet.\n\n"We have a new experiment," Mari says.\n\nA small light flickers across the desk.',
        "A rewritten opening.\n\nThe polished ending.",
      ]);
    await expect(message).toContainText("The polished ending.");
    await message.click();
    await previousSwipe.click();
    await expect(message).toContainText("A small light flickers across the desk.");
    await expect(message).not.toContainText("The polished ending.");
    await vn.getByRole("button", { name: "Return to Visual Novel" }).click();
    await expect(paragraph).toContainText("The archive falls quiet.");
    await page.getByRole("button", { name: "Next paragraph" }).click();
    await page.getByRole("button", { name: "Next paragraph" }).click();
    await expect(paragraph).toContainText("A small light flickers across the desk.");
  } finally {
    await provider.close();
    await request.delete(`/api/agents/${agent.id}`);
    await data.cleanup();
  }
});

test("Roleplay wizard and Appearance persist the VN choice and art scales", async ({ page, request }, info) => {
  const data = await fixture(request);
  try {
    await open(page, data.chat.id);
    await page.evaluate(async () => {
      const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
      useChatStore.getState().setShouldOpenWizard(true);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    await expect(page.getByRole("radio", { name: "Visual Novel", exact: true })).toBeChecked();
    await expect(page.getByText("Change this anytime in Settings → Appearance → Roleplay.")).toBeVisible();
    await page.getByRole("radio", { name: "Classic", exact: true }).click();
    await expect
      .poll(
        async () => readMetadata(await (await request.get(`/api/chats/${data.chat.id}`)).json()).roleplayDisplayStyle,
      )
      .toBe("classic");
    await page.screenshot({ path: info.outputPath("wizard.png"), animations: "disabled" });
    await page.reload();
    await expect(page.locator('[data-roleplay-presentation="classic"]')).toBeVisible();
    await expect(page.locator("[data-roleplay-vn]")).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("classic.png"), animations: "disabled" });
    await page.evaluate(async () => {
      const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
      const ui = useUIStore.getState();
      ui.openRightPanel("settings");
      ui.setSettingsTab("appearance");
      ui.setSettingsTargetControlId("roleplay-vn-display");
    });
    await waitForSidebar(page);
    const toggle = page.getByRole("switch", { name: "Visual Novel display", exact: true });
    await expect(toggle).not.toBeChecked();
    await page
      .locator(`label[for="${await toggle.getAttribute("id")}"]`)
      .first()
      .click();
    await expect
      .poll(
        async () => readMetadata(await (await request.get(`/api/chats/${data.chat.id}`)).json()).roleplayDisplayStyle,
      )
      .toBe("visual-novel");
    for (const [id, value] of [
      ["portrait", "1.5"],
      ["sprite", "2"],
    ]) {
      const slider = page.locator(`#settings-control-roleplay-vn-${id}-scale input`);
      await slider.focus();
      await slider.press("Home");
      for (let step = 0; step < Math.round((Number(value) - 0.75) / 0.05); step++) await slider.press("ArrowRight");
    }
    const autoplay = page.getByRole("switch", { name: "Auto-play VN paragraphs", exact: true });
    await expect(autoplay).not.toBeChecked();
    const delay = page.locator("#settings-control-roleplay-vn-autoplay-delay input");
    await expect(delay).toBeVisible();
    await expect(delay).toBeDisabled();
    await page
      .locator(`label[for="${await autoplay.getAttribute("id")}"]`)
      .first()
      .click();
    await expect(delay).toBeEnabled();
    await delay.focus();
    await delay.press("Home");
    await delay.press("ArrowRight");
    await expect(delay).toHaveValue("300");
    await page.screenshot({ path: info.outputPath("appearance.png"), animations: "disabled" });
    await page.reload();
    await expect(page.locator('[data-roleplay-presentation="visual-novel"]')).toBeVisible();
    expect(
      await page.evaluate(async () => {
        const { useUIStore } = (await import("/src/stores/ui.store.ts" as string)) as PageUiStoreModule;
        const state = useUIStore.getState();
        return [
          state.roleplayVnPortraitScale,
          state.roleplayVnSpriteScale,
          state.roleplayVnAutoPlay,
          state.roleplayVnAutoPlayDelay,
        ];
      }),
    ).toEqual([1.5, 2, true, 300]);
  } finally {
    await data.cleanup();
  }
});

test("Roleplay VN bounds long paragraphs and handles an empty chat without art", async ({ page, request }, info) => {
  const data = await fixture(request);
  try {
    const long = "A long paragraph remains readable without pushing the composer off screen. ".repeat(100);
    expect(
      (
        await request.patch(`/api/chats/${data.chat.id}/messages/${data.message.id}`, {
          data: { content: `Earlier.\n\n${long}` },
        })
      ).ok(),
    ).toBeTruthy();
    await open(page, data.chat.id, "dark", { chatChromeTextColor: "#14b8a6", appAccentColor: "#ff8800" });
    const paragraph = page.getByRole("region", { name: "Current paragraph" });
    await expect(paragraph).toContainText("A long paragraph remains readable");
    const bounds = await paragraph.boundingBox();
    expect(bounds!.height).toBeLessThanOrEqual(page.viewportSize()!.height * 0.31);
    expect(await paragraph.evaluate((element) => element.scrollHeight > element.clientHeight)).toBeTruthy();
    await expect(page.locator(".mari-chat-input textarea")).toBeInViewport();
    await page.screenshot({ path: info.outputPath("long-paragraph.png"), animations: "disabled" });
    await request.delete(`/api/chats/${data.chat.id}/messages/${data.message.id}`);
    await page.reload();
    await expect(page.getByText("Send a message to begin the scene.", { exact: true })).toHaveCSS(
      "color",
      "rgb(20, 184, 166)",
    );
    await page.screenshot({ path: info.outputPath("empty-scene-chroma.png"), animations: "disabled" });
    await expect(page.locator(".mari-chat-input textarea")).toBeInViewport();
  } finally {
    await data.cleanup();
  }
});

test("Roleplay VN follows the selected swipe and the next chat's display choice", async ({ page, request }) => {
  const data = await fixture(request);
  let other: Awaited<ReturnType<typeof fixture>> | undefined;
  try {
    other = await fixture(request);
    expect(
      (
        await request.post(`/api/chats/${data.chat.id}/messages/${data.message.id}/swipes`, {
          data: { content: "An alternate opening.\n\nThe alternate paragraph." },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (await request.patch(`/api/chats/${other.chat.id}/metadata`, { data: { roleplayDisplayStyle: "classic" } })).ok(),
    ).toBeTruthy();
    await open(page, data.chat.id);
    const vn = page.locator("[data-roleplay-vn]");
    await expect(vn).toContainText("The alternate paragraph.");
    await vn.getByRole("button", { name: "Show chat history" }).click();
    const message = page.locator(`[data-chat-scroll] [data-message-id="${data.message.id}"]`).first();
    await message.click();
    await message.getByRole("button", { name: "Previous swipe", exact: true }).click();
    await expect(message).toContainText("The archive falls quiet.");
    await vn.getByRole("button", { name: "Return to Visual Novel" }).click();
    await expect(vn).toContainText("A small light flickers across the desk.");
    await page.evaluate(async (chatId) => {
      const { useChatStore } = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
      useChatStore.getState().setActiveChatId(chatId);
    }, other.chat.id);
    await expect(page.locator('[data-roleplay-presentation="classic"]')).toBeVisible();
    await expect(page.locator("[data-roleplay-vn]")).toHaveCount(0);
    await expect(page.locator("[data-chat-scroll]")).toContainText("The archive falls quiet.");
  } finally {
    await data.cleanup();
    await other?.cleanup();
  }
});

test("Roleplay VN shows dice and image-only messages without findLast support", async ({ page, request }, info) => {
  const data = await fixture(request);
  try {
    await page.addInitScript(() =>
      Object.defineProperty(Array.prototype, "findLast", { value: undefined, configurable: true }),
    );
    const roll = await request.post(`/api/chats/${data.chat.id}/messages`, {
      data: {
        role: "user",
        content: "/roll 1d20+3",
        extra: { diceRollResult: { notation: "1d20+3", rolls: [12], modifier: 3, total: 15 } },
      },
    });
    expect(roll.ok(), await roll.text()).toBeTruthy();
    await open(page, data.chat.id);
    const vn = page.locator("[data-roleplay-vn]");
    await expect(vn.getByLabel(/Rolled 1d20\+3/)).toBeVisible();
    await expect(vn).not.toContainText("/roll");
    const attachment = await request.post(`/api/chats/${data.chat.id}/messages`, {
      data: {
        role: "user",
        content: "",
        extra: { attachments: [{ type: "image", url: "/sprites/mari/Mari_profile.png", filename: "portrait.png" }] },
      },
    });
    expect(attachment.ok(), await attachment.text()).toBeTruthy();
    await page.reload();
    await expect(
      page.locator("[data-roleplay-vn-media]").getByRole("img", { name: "portrait.png", exact: true }),
    ).toBeVisible();
    await page.screenshot({ path: info.outputPath("vn-attachment.png"), animations: "disabled" });
    await page
      .locator("[data-roleplay-vn-media]")
      .getByRole("button", { name: "Open portrait.png", exact: true })
      .click();
    await expect(page.getByRole("dialog", { name: "Image preview", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Close image", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Image preview", exact: true })).toHaveCount(0);
  } finally {
    await data.cleanup();
  }
});

test("VN history opens at the newest message and scene art respects size, activity, and layering", async ({
  page,
  request,
}, info) => {
  const data = await fixture(request, true);
  const extras: string[] = [];
  try {
    const image = readFileSync(
      new URL(
        "../packages/client/assets/imagegen/mari-generated-originals/professor-mari-assistant-map-source.png",
        import.meta.url,
      ),
    ).toString("base64");
    for (const name of ["Second active", "Inactive"]) {
      const created = await request.post("/api/characters", { data: { data: { name, first_mes: "" } } });
      expect(created.ok()).toBeTruthy();
      const character = await created.json();
      extras.push(character.id);
      expect(
        (
          await request.post(`/api/sprites/${character.id}`, {
            data: { expression: "full_neutral", image: `data:image/png;base64,${image}` },
          })
        ).ok(),
      ).toBeTruthy();
    }
    const ids = [data.character.id, ...extras];
    expect((await request.patch(`/api/chats/${data.chat.id}`, { data: { characterIds: ids } })).ok()).toBeTruthy();
    expect(
      (
        await request.patch(`/api/chats/${data.chat.id}/metadata`, {
          data: { spriteCharacterIds: ids, fullBodySpriteScale: 0.6 },
        })
      ).ok(),
    ).toBeTruthy();
    for (let index = 0; index < 24; index++) {
      expect(
        (
          await request.post(`/api/chats/${data.chat.id}/messages`, {
            data: {
              role: "assistant",
              characterId: data.character.id,
              content: `Earlier scene ${index}. ` + "History passage. ".repeat(20),
            },
          })
        ).ok(),
      ).toBeTruthy();
    }
    const latestResponse = await request.post(`/api/chats/${data.chat.id}/messages`, {
      data: {
        role: "assistant",
        characterId: data.character.id,
        content: "The newest turn.\n\nThe experiment is ready.",
        extra: {
          spriteExpressions: { [ids[0]!]: "neutral", [ids[1]!]: "neutral" },
          attachments: [
            { type: "image", url: "/illustrations/marinara-universal-preset.webp", filename: "Scene illustration" },
          ],
        },
      },
    });
    expect(latestResponse.ok()).toBeTruthy();
    const latest = await latestResponse.json();
    await open(page, data.chat.id, "dark", { roleplayVnSpriteScale: 1 });
    const vn = page.locator("[data-roleplay-vn]");
    const art = page.locator("[data-roleplay-vn-media]");
    await expect(art.getByRole("img", { name: "Scene illustration" })).toBeVisible();
    await expect(vn.getByRole("img", { name: "Scene illustration" })).toHaveCount(0);
    const artBox = await art.boundingBox();
    const vnBox = await vn.boundingBox();
    expect(artBox!.y + artBox!.height).toBeLessThanOrEqual(vnBox!.y + 1);
    const sprites = page.getByRole("img", { name: /full.*sprite/i });
    await expect(sprites).toHaveCount(3);
    for (let index = 0; index < 3; index++) {
      await expect(sprites.nth(index)).toHaveCSS("--game-sprite-scale", "0.6");
      await expect(sprites.nth(index).locator("..")).toHaveCSS("opacity", index < 2 ? "1" : "0.45");
    }
    const expand = vn.getByRole("button", { name: "Show chat history" });
    const expandBox = await expand.boundingBox();
    expect(expandBox!.height).toBeLessThanOrEqual(28);
    expect(expandBox!.width).toBeLessThanOrEqual(44);
    await page.screenshot({ path: info.outputPath("vn-scene-layering.png"), animations: "disabled" });
    await art.getByRole("button", { name: "Open Scene illustration" }).click();
    await expect(page.getByRole("dialog", { name: "Image preview" })).toBeVisible();
    await page.getByRole("button", { name: "Close image", exact: true }).click();
    await expand.click();
    const history = page.locator("[data-chat-scroll]");
    await expect
      .poll(() => history.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight))
      .toBeLessThan(3);
    await expect(history.locator(`[data-message-id="${latest.id}"]`).first()).toBeInViewport();
    await expect(history.getByRole("button", { name: "Reply", exact: true })).toHaveCount(0);
    const frame = history;
    const collapse = vn.getByRole("button", { name: "Return to Visual Novel" });
    await expect(frame).toHaveCSS("border-bottom-width", "1px");
    const frameBox = (await frame.boundingBox())!;
    const collapseBox = (await collapse.boundingBox())!;
    expect(Math.abs(collapseBox.y - (frameBox.y + frameBox.height - 1))).toBeLessThanOrEqual(1);
    expect(collapseBox.y + collapseBox.height).toBeGreaterThan(frameBox.y + frameBox.height + 10);
    expect(Math.abs(collapseBox.x + collapseBox.width / 2 - (frameBox.x + frameBox.width / 2))).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath("vn-history-bottom.png"), animations: "disabled" });
    await history.evaluate((element) => {
      element.scrollTop = 0;
    });
    await vn.getByRole("button", { name: "Return to Visual Novel" }).click();
    await expand.click();
    await expect
      .poll(() => history.evaluate((element) => element.scrollHeight - element.scrollTop - element.clientHeight))
      .toBeLessThan(3);
  } finally {
    await data.cleanup();
    for (const id of extras) await request.delete(`/api/characters/${id}`);
  }
});

test("Roleplay VN portrait honors avatar crop and allows history expansion", async ({ page, request }) => {
  const data = await fixture(request, true);
  try {
    const crop = { srcX: 0.2, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 };
    const charRes = await request.get(`/api/characters/${data.character.id}`);
    expect(charRes.ok()).toBeTruthy();
    const charJson = await charRes.json();
    const rawData = JSON.parse(charJson.data);
    rawData.extensions = { ...(rawData.extensions ?? {}), avatarCrop: crop };
    expect(
      (await request.patch(`/api/characters/${data.character.id}`, { data: { data: rawData } })).ok(),
    ).toBeTruthy();

    await open(page, data.chat.id);
    const vn = page.locator("[data-roleplay-vn]");
    const avatarImg = vn.getByRole("img", { name: "Mari", exact: true });
    await expect(avatarImg).toBeVisible();
    await expect(avatarImg).toHaveCSS("position", "absolute");
    expect(
      await avatarImg.evaluate((element) => ({
        width: element.style.width,
        height: element.style.height,
        top: element.style.top,
        left: element.style.left,
      })),
    ).toEqual({ width: "200%", height: "200%", top: "-20%", left: "-40%" });

    const expandBtn = vn.getByRole("button", { name: "Show chat history" });
    await expect(expandBtn).toBeVisible();
    await expandBtn.click();
    const history = page.locator("[data-chat-scroll]");
    await expect(history).toBeVisible();
    await expect(history.locator(`[data-message-id="${data.message.id}"]`).first()).toBeVisible();
  } finally {
    await data.cleanup();
  }
});

for (const automatic of [false, true]) {
  test(`Roleplay VN follows actual speech chunks and pauses timed autoplay (${automatic ? "automatic" : "manual"})`, async ({
    page,
    request,
  }, info) => {
    const data = await fixture(request);
    const spoken: string[] = [];
    const audio = Buffer.alloc(32044);
    audio.write("RIFF", 0);
    audio.writeUInt32LE(32036, 4);
    audio.write("WAVEfmt ", 8);
    audio.writeUInt32LE(16, 16);
    audio.writeUInt16LE(1, 20);
    audio.writeUInt16LE(1, 22);
    audio.writeUInt32LE(16000, 24);
    audio.writeUInt32LE(32000, 28);
    audio.writeUInt16LE(2, 32);
    audio.writeUInt16LE(16, 34);
    audio.write("data", 36);
    audio.writeUInt32LE(32000, 40);
    try {
      await page.route("**/api/tts/config", (route) =>
        route.fulfill({
          json: ttsConfigSchema.parse({
            enabled: true,
            autoplayRP: automatic,
            voice: "fixture",
            dialogueOnly: false,
            progressivePlayback: true,
          }),
        }),
      );
      await page.route("**/api/tts/speak", (route) => {
        spoken.push(route.request().postDataJSON().text);
        return route.fulfill({ contentType: "audio/wav", body: audio });
      });
      // Drive the real TTS sequence and its chunk callbacks without an external
      // voice provider or browser-specific audio/autoplay timing.
      await page.addInitScript(() => {
        HTMLMediaElement.prototype.play = function () {
          if (this.src.startsWith("blob:")) (window as any).__vnSpeechAudio = this;
          return Promise.resolve();
        };
        HTMLMediaElement.prototype.pause = function () {};
      });
      await open(page, data.chat.id, automatic ? "light" : "dark", { roleplayVnAutoPlayDelay: 200 });
      const paragraph = page.getByRole("region", { name: "Current paragraph" });
      await expect(paragraph).toContainText("A small light flickers");
      if (automatic) {
        await page.evaluate(
          ({ chatId, message }) => {
            window.dispatchEvent(
              new CustomEvent("marinara:tts-autoplay-message-ready", { detail: { chatId, message } }),
            );
          },
          { chatId: data.chat.id, message: data.message },
        );
      } else {
        await paragraph.hover();
        if (info.project.name.includes("mobile")) await paragraph.tap();
        await page.getByRole("button", { name: /^Voice controls/ }).click();
        await page.getByRole("button", { name: "Speak", exact: true }).click();
      }
      await expect(paragraph).toContainText("The archive falls quiet");
      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setRoleplayVnAutoPlay(true);
      });
      // A fixed wait: auto-play must not move on before the line has been spoken.
      await page.waitForTimeout(400);
      await expect(paragraph).toContainText("The archive falls quiet");
      await page.evaluate(() => (window as any).__vnSpeechAudio.dispatchEvent(new Event("ended")));
      await expect(paragraph).toContainText("We have a new experiment");
      await page.evaluate(async () => {
        const { ttsService } = await import("/src/lib/tts-service.ts" as string);
        ttsService.pause();
      });
      // A fixed wait: a paused voice must not move on in this time.
      await page.waitForTimeout(400);
      await expect(paragraph).toContainText("We have a new experiment");
      await page.evaluate(async () => {
        const { ttsService } = await import("/src/lib/tts-service.ts" as string);
        ttsService.resume();
      });
      await page.evaluate(() => (window as any).__vnSpeechAudio.dispatchEvent(new Event("ended")));
      await expect(paragraph).toContainText("A small light flickers");
      await page.evaluate(() => (window as any).__vnSpeechAudio.dispatchEvent(new Event("ended")));
      expect(spoken).toEqual([
        "The archive falls quiet.",
        '"We have a new experiment," Mari says.',
        "A small light flickers across the desk.",
      ]);
      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setRoleplayVnAutoPlay(false);
      });
      await page.getByRole("button", { name: "Previous paragraph" }).click();
      await expect(paragraph).toContainText("We have a new experiment");
      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setRoleplayVnAutoPlay(true);
      });
      await expect(paragraph).toContainText("A small light flickers");
      await expect(page.getByRole("button", { name: "Next paragraph" })).toBeDisabled();
      await page.screenshot({ path: info.outputPath(`vn-speech-${automatic}.png`) });
    } finally {
      await data.cleanup();
    }
  });
}
