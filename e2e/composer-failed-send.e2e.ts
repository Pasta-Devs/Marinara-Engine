// A send that fails gives the user back what they sent, the same way in both composers (roleplay ChatInput,
// Conversation ConversationInput): a message whose files failed to save is deleted again, so sending once more
// leaves exactly one message, and the file chips come back whenever that chat is still open.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { openChat as openSeededChat, createChat as createApiChat } from "./chat-fixture.js";

const EXTRA_SAVE = "**/api/chats/*/messages/*/extra*";

type Fixture = { connectionId: string; characterIds: string[]; chatId: string };

let provider: ReturnType<typeof createServer>;
let providerCalls = 0;
let fixture: Fixture | null = null;

test.beforeEach(async () => {
  providerCalls = 0;
  provider = createServer((incoming, response) => {
    incoming.resume();
    incoming.on("end", () => {
      if (incoming.method !== "POST" || incoming.url !== "/v1/chat/completions") {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ data: [{ id: "fixture" }] }));
        return;
      }
      providerCalls += 1;
      response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
      response.write(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "Noted." }, finish_reason: null }] })}\n\n`,
      );
      response.end(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
      );
    });
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
});

test.afterEach(async ({ request }) => {
  await new Promise<void>((resolve) => provider.close(() => resolve()));
  if (!fixture) return;
  await request.delete(`/api/chats/${fixture.chatId}?force=true`);
  for (const id of fixture.characterIds) await request.delete(`/api/characters/${id}`);
  await request.delete(`/api/connections/${fixture.connectionId}`);
  fixture = null;
});

async function createChat(
  request: APIRequestContext,
  mode: "roleplay" | "conversation",
  { characters = 1, metadata = {} }: { characters?: number; metadata?: Record<string, unknown> } = {},
): Promise<Fixture> {
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Failed-send fixture provider did not bind");
  const connection = await request.post("/api/connections", {
    data: {
      name: "Failed-send fixture",
      provider: "custom",
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
      apiKey: "fixture",
      model: "fixture",
      maxContext: 32768,
    },
  });
  expect(connection.ok()).toBeTruthy();
  const connectionId = (await connection.json()).id as string;
  const characterIds: string[] = [];
  for (let index = 0; index < characters; index += 1) {
    const character = await request.post("/api/characters", {
      data: { data: { name: `Failed send ${index + 1}`, first_mes: "" } },
    });
    expect(character.ok()).toBeTruthy();
    characterIds.push((await character.json()).id);
  }
  const { id: chatId } = await createApiChat(request, {
    name: `Failed send ${mode}`,
    mode,
    characterIds,
    connectionId,
    metadata: { enableAgents: false, ...metadata },
  });
  fixture = { connectionId, characterIds, chatId };
  return fixture;
}

const openChat = (page: Page, chatId: string) =>
  openSeededChat(page, chatId, { showQuickReplyPostOnly: true, showQuickRepliesMenu: true });

async function attach(page: Page, name: string) {
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles({ name, mimeType: "text/plain", buffer: Buffer.from(`${name} body`) });
  await expect(page.locator(`[data-composer-attachment="${name}"]`)).toHaveCount(1);
}

async function attachAndType(page: Page, name: string, text: string) {
  await attach(page, name);
  await page.locator("textarea[data-chat-composer]").fill(text);
}

/** Holds every reply until `release()`, then fails it. */
async function holdRepliesThenFail(page: Page) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  let calls = 0;
  await page.route("**/api/generate", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    calls += 1;
    await held;
    await route.fulfill({ status: 500, json: { error: "Generation failed" } });
  });
  return { release, calls: () => calls };
}

/** A failed send keeps its text as the chat's draft, in the same step that gives its files back. */
async function expectDraft(page: Page, chatId: string, text: string) {
  await expect
    .poll(() =>
      page.evaluate(async (id) => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        return useChatStore.getState().inputDrafts.get(id) ?? null;
      }, chatId),
    )
    .toBe(text);
}

/** The names on the composer's file chips, in order. */
async function chipNames(page: Page) {
  return page
    .locator("[data-composer-attachment]")
    .evaluateAll((chips) => chips.map((chip) => chip.getAttribute("data-composer-attachment")));
}

async function createOtherChat(request: APIRequestContext, characterIds: string[], connectionId: string) {
  const other = await request.post("/api/chats", {
    data: { name: "Failed send other", mode: "roleplay", characterIds, connectionId },
  });
  expect(other.ok()).toBeTruthy();
  return (await other.json()).id as string;
}

async function postOnly(page: Page, mode: "roleplay" | "conversation", isMobile: boolean) {
  if (isMobile && mode === "conversation") {
    await page.getByRole("button", { name: "Emoji, GIFs, stickers & tools", exact: true }).click();
    await page.getByRole("tab", { name: "Tools", exact: true }).click();
  }
  const quick = page.getByRole("button", { name: "Quick replies", exact: true });
  if (await quick.isVisible()) {
    await quick.click();
    await page.getByRole("menuitem", { name: /Post only/ }).click();
  } else await page.getByRole("button", { name: /^Post only/ }).click();
}

async function switchChat(page: Page, id: string) {
  await page.evaluate(async (chatId) => {
    const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
    useChatStore.getState().setActiveChatId(chatId);
  }, id);
}

/** The user messages whose text contains `text`, with the names of their saved files. */
async function userMessages(request: APIRequestContext, chatId: string, text: string) {
  const messages = (await (await request.get(`/api/chats/${chatId}/messages`)).json()) as Array<{
    role: string;
    content: string;
    extra?: unknown;
  }>;
  return messages
    .filter((message) => message.role === "user" && message.content.includes(text))
    .map((message) => {
      const extra = (typeof message.extra === "string" ? JSON.parse(message.extra) : message.extra) as {
        attachments?: Array<{ name?: string; filename?: string }>;
      } | null;
      return extra?.attachments?.map((attachment) => attachment.name ?? attachment.filename) ?? [];
    });
}

/** Fails the first file save, checks the user gets everything back, then sends again and expects one message. */
async function failFirstSaveThenRetry(
  page: Page,
  request: APIRequestContext,
  chatId: string,
  send: () => Promise<void>,
) {
  let failedSaves = 0;
  await page.route(EXTRA_SAVE, (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    failedSaves += 1;
    return route.fulfill({ status: 500, json: { error: "Saving the files failed" } });
  });
  await attachAndType(page, "kept.txt", "Keep this message.");
  await send();

  await expect.poll(() => failedSaves).toBe(1);
  // The half-saved message is deleted again; the text and the file are back in the composer.
  await expect.poll(() => userMessages(request, chatId, "Keep this message.")).toEqual([]);
  await expect(page.locator("textarea[data-chat-composer]")).toHaveValue("Keep this message.");
  await expect(page.locator('[data-composer-attachment="kept.txt"]')).toHaveCount(1);

  await page.unroute(EXTRA_SAVE);
  await send();
  await expect.poll(() => userMessages(request, chatId, "Keep this message.")).toEqual([["kept.txt"]]);
  await expect(page.locator('[data-composer-attachment="kept.txt"]')).toHaveCount(0);
}

for (const mode of ["roleplay", "conversation"] as const) {
  test(`${mode}: Post only with a file that fails to save leaves no message behind`, async ({
    page,
    request,
    isMobile,
  }) => {
    const { chatId } = await createChat(request, mode);
    await openChat(page, chatId);
    await failFirstSaveThenRetry(page, request, chatId, () => postOnly(page, mode, isMobile));
    expect(providerCalls).toBe(0);
  });
}

test("roleplay, manual reply order: a file that fails to save leaves no message behind", async ({ page, request }) => {
  // In a group chat that waits for the user to pick who answers, Send only saves the user's message.
  const { chatId } = await createChat(request, "roleplay", {
    characters: 2,
    metadata: { groupChatMode: "individual", groupResponseOrder: "manual" },
  });
  await openChat(page, chatId);
  await failFirstSaveThenRetry(page, request, chatId, () => page.locator("button.mari-chat-send-btn").click());
  // Precondition: manual order really held the reply back.
  expect(providerCalls).toBe(0);
});

test("roleplay: a failed reply gives the file back even after typing something new", async ({ page, request }) => {
  const { chatId } = await createChat(request, "roleplay");
  await openChat(page, chatId);
  const replies = await holdRepliesThenFail(page);

  await attachAndType(page, "kept.txt", "First message.");
  await page.locator("button.mari-chat-send-btn").click();
  await expect.poll(replies.calls).toBe(1);
  await expect(page.locator('[data-composer-attachment="kept.txt"]')).toHaveCount(0);

  // The user starts a new message while the reply is still pending; then the reply fails.
  const input = page.locator("textarea[data-chat-composer]");
  await input.fill("Second thought.");
  replies.release();

  await expect(page.locator('[data-composer-attachment="kept.txt"]')).toHaveCount(1);
  await expect(input).toHaveValue("Second thought.");
});

test("roleplay: a failed reply gives its file back next to one attached meanwhile", async ({ page, request }) => {
  const { chatId } = await createChat(request, "roleplay");
  await openChat(page, chatId);
  const replies = await holdRepliesThenFail(page);

  await attachAndType(page, "kept.txt", "First message.");
  await page.locator("button.mari-chat-send-btn").click();
  await expect.poll(replies.calls).toBe(1);
  await attach(page, "new.txt");
  replies.release();

  await expect.poll(() => chipNames(page)).toEqual(["new.txt", "kept.txt"]);
});

test("roleplay: a reply that fails after switching chats gives the file back on return", async ({ page, request }) => {
  const { chatId, characterIds, connectionId } = await createChat(request, "roleplay");
  const otherChatId = await createOtherChat(request, characterIds, connectionId);
  try {
    await openChat(page, chatId);
    const replies = await holdRepliesThenFail(page);

    await attachAndType(page, "kept.txt", "Sent before leaving.");
    await page.locator("button.mari-chat-send-btn").click();
    await expect.poll(replies.calls).toBe(1);
    await switchChat(page, otherChatId);
    await expect(page.locator('[data-composer-attachment="kept.txt"]')).toHaveCount(0);
    replies.release();
    await expectDraft(page, chatId, "Sent before leaving.");

    await switchChat(page, chatId);
    await expect(page.locator('[data-composer-attachment="kept.txt"]')).toHaveCount(1);
    await expect(page.locator("textarea[data-chat-composer]")).toHaveValue("Sent before leaving.");
  } finally {
    await request.delete(`/api/chats/${otherChatId}?force=true`);
  }
});

test("roleplay: a reply that fails while away keeps the file left in the chat too", async ({ page, request }) => {
  const { chatId, characterIds, connectionId } = await createChat(request, "roleplay");
  const otherChatId = await createOtherChat(request, characterIds, connectionId);
  try {
    await openChat(page, chatId);
    const replies = await holdRepliesThenFail(page);

    await attachAndType(page, "kept.txt", "Sent before leaving.");
    await page.locator("button.mari-chat-send-btn").click();
    await expect.poll(replies.calls).toBe(1);
    await attach(page, "new.txt");
    await switchChat(page, otherChatId);
    await expect(page.locator("[data-composer-attachment]")).toHaveCount(0);
    replies.release();
    await expectDraft(page, chatId, "Sent before leaving.");

    await switchChat(page, chatId);
    await expect.poll(() => chipNames(page)).toEqual(["new.txt", "kept.txt"]);
  } finally {
    await request.delete(`/api/chats/${otherChatId}?force=true`);
  }
});

test("roleplay: a reply that fails after coming back keeps both files for the next visit", async ({
  page,
  request,
}) => {
  const { chatId, characterIds, connectionId } = await createChat(request, "roleplay");
  const otherChatId = await createOtherChat(request, characterIds, connectionId);
  try {
    await openChat(page, chatId);
    const replies = await holdRepliesThenFail(page);

    await attachAndType(page, "kept.txt", "Sent before leaving.");
    await page.locator("button.mari-chat-send-btn").click();
    await expect.poll(replies.calls).toBe(1);
    await switchChat(page, otherChatId);
    await switchChat(page, chatId);
    await attach(page, "new.txt");
    // The send fails while the chat is open again, in the composer that was replaced: its file waits for the next
    // visit (a known limit), and leaving again must not drop it.
    replies.release();
    await expectDraft(page, chatId, "Sent before leaving.");
    await switchChat(page, otherChatId);
    await expect(page.locator("[data-composer-attachment]")).toHaveCount(0);

    await switchChat(page, chatId);
    await expect.poll(() => chipNames(page)).toEqual(expect.arrayContaining(["new.txt", "kept.txt"]));
    await expect(page.locator("[data-composer-attachment]")).toHaveCount(2);
  } finally {
    await request.delete(`/api/chats/${otherChatId}?force=true`);
  }
});

const STARTING = {
  id: "slow",
  version: "1.0.0",
  status: "active",
  readiness: "pending",
  starting: true,
  readinessError: null,
  error: null,
  legacy: false,
  installedAt: "2026-10-13T00:00:00.000Z",
  manifest: {
    schemaVersion: 2,
    id: "slow",
    name: "Slow package",
    version: "1.0.0",
    description: "Starts slowly.",
    engine: { min: "2.5.0", maxExclusive: "4.0.0" },
    capabilityApi: { major: 1, minor: 73 },
    kind: ["agent"],
    entrypoints: { server: "server.mjs" },
    files: [{ path: "server.mjs", sha256: "0".repeat(64), bytes: 1 }],
    permissions: ["ui"],
    restartRequired: false,
  },
};

for (const [mode, when] of [
  ["roleplay", "right after the message waited"],
  ["conversation", "while the message waits"],
  ["roleplay", "before the first notice of the wait"],
] as const) {
  test(`${mode}: Stop ${when} for a package gives the text and file back`, async ({ page, request }) => {
    const { chatId } = await createChat(request, mode);
    const silent = when.startsWith("before");
    if (silent)
      await page.route("**/api/capability-packages/installed", (route) => route.fulfill({ json: [STARTING] }));
    await page.addInitScript((silent) => {
      const nativeFetch = window.fetch.bind(window);
      window.fetch = async (input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (new URL(url, location.origin).pathname !== "/api/generate") return nativeFetch(input, init);
        const waiting = { type: "packages_starting", data: { packages: [{ id: "slow", name: "Slow package" }] } };
        return new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              if (!silent) controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(waiting)}\n\n`));
              Object.assign(window, { heldReply: controller });
              init?.signal?.addEventListener("abort", () => controller.error(init.signal!.reason));
            },
          }),
          { headers: { "Content-Type": "text/event-stream" } },
        );
      };
    }, silent);
    await openChat(page, chatId);
    await attachAndType(page, "kept.txt", "Sent too early.");
    await page.getByRole("button", { name: /^Send/ }).last().click();
    if (!silent) await expect(page.getByText(/Slow package/).first()).toBeVisible();
    if (when.startsWith("right after")) {
      await page.evaluate(() => {
        const { heldReply } = window as unknown as { heldReply: ReadableStreamDefaultController };
        const ended = { type: "packages_starting", data: { packages: [] } };
        heldReply.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(ended)}\n\n`));
      });
      await expect(page.getByText(/Slow package/)).toHaveCount(0);
    }
    await page.getByRole("button", { name: /stop/i }).last().click();

    await expect(page.locator("textarea[data-chat-composer]")).toHaveValue("Sent too early.");
    await expect(page.locator('[data-composer-attachment="kept.txt"]')).toHaveCount(1);
  });
}
