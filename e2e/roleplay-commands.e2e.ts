import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { waitForPickerWindow } from "./character-picker.js";
import { activeGame, createChat } from "./chat-fixture.js";
import { chooseConnection } from "./connection-picker.js";
import { showMessageActions } from "./message-actions.js";
import { trackPageFetches, waitForPageFetchesToSettle } from "./page-fetch-fixture.js";
import { chooseOption } from "./select-field.js";
import { settled } from "./settle.js";
import { ONE_THEME, prepareApp, type UIStateSeed } from "./ui-state-fixture.js";
import { DEFAULT_MESSAGE_ACTION_PINS } from "../packages/client/src/lib/message-action-pins.js";
import { TONE_ACCENT } from "../packages/client/src/components/dice/dice-tone.js";

const extra = (value: unknown): Record<string, any> => (typeof value === "string" ? JSON.parse(value) : (value ?? {}));
const contentOf = (body: any) => body.messages.map((message: any) => message.content).join("\n");
const sharp = createRequire(new URL("../packages/server/package.json", import.meta.url))("sharp");

for (const mode of ["roleplay", "conversation"] as const) {
  test(`Slash command argument syntax stays visible in ${mode}`, async ({ page, request }, info) => {
    const response = await request.post("/api/chats", { data: { name: "Command syntax", mode } });
    expect(response.ok(), await response.text()).toBeTruthy();
    const chat = (await response.json()) as { id: string };
    try {
      await openChat(page, chat.id, {
        chatHelpSeenModes: ["roleplay", "conversation"],
        trackerPanelEnabled: false,
        trackerPanelOpen: false,
        enterToSendRP: true,
        enterToSendConvo: true,
        theme: info.project.name === "desktop-chromium" ? "light" : "dark",
        appAccentColor: "#3b9fe8",
      });
      const composer = page.locator("textarea[data-chat-composer]");
      const input = page.locator(".chat-input-container");
      await expect(composer).toBeVisible();
      await composer.fill("/as");
      const asSuggestion = input.getByRole("button", { name: /^\/as\b/u });
      await expect(asSuggestion).toBeVisible();
      await page.screenshot({ path: info.outputPath(`${mode}-slash-suggestion.png`) });
      await asSuggestion.click();
      await expect(composer).toHaveValue("/as ");

      await composer.fill("/help");
      await input.getByRole("button", { name: /^\/help\b/u }).click();
      await expect(composer).toHaveValue("/help ");
      await composer.press("Enter");
      const help = input.locator("section").filter({ has: page.getByRole("heading", { name: "Available commands" }) });
      await expect(help).toBeVisible();
      await expect(help).toHaveCSS("opacity", "1");
      await page.screenshot({ path: info.outputPath(`${mode}-slash-help.png`) });
      const usages = [
        ["as", "/as [name] [message (optional)]"],
        ["roll", "/roll [dice (optional)]"],
        ["hide", "/hide [range] [name (optional)]"],
        ["send", "/send [message]"],
      ] as const;
      for (const [, usage] of usages) await expect(help.locator("code")).toContainText([usage]);
      await help.getByRole("button", { name: "Dismiss", exact: true }).click();
      for (const [command, usage] of usages) {
        await composer.fill(`/${command}`);
        const suggestion = input.getByRole("button", { name: new RegExp(`^/${command}\\b`, "u") });
        await expect(suggestion).toBeVisible();
        await expect(suggestion).toContainText(usage);
        const bounds = await suggestion.evaluate((element) => {
          const rect = element.getBoundingClientRect();
          return {
            left: rect.left,
            right: rect.right,
            viewport: innerWidth,
            overflow: element.scrollWidth - element.clientWidth,
          };
        });
        expect(bounds.left).toBeGreaterThanOrEqual(-1);
        expect(bounds.right).toBeLessThanOrEqual(bounds.viewport + 1);
        expect(bounds.overflow).toBeLessThanOrEqual(1);
        await suggestion.click();
        await expect(composer).toHaveValue(`/${command} `);
      }
      await composer.fill("/dice");
      await input.getByRole("button", { name: /^\/roll\b/u }).click();
      await expect(composer).toHaveValue("/roll ");
      if (mode === "conversation") {
        await composer.fill("/status");
        const status = input.getByRole("button", { name: /^\/status online\b/u });
        await expect(status).toContainText("/status online [name (optional)]");
        await status.click();
        await expect(composer).toHaveValue("/status online ");
      }
      expect(await (await request.get(`/api/chats/${chat.id}/messages`)).json()).toEqual([]);
    } finally {
      await request.delete(`/api/chats/${chat.id}`);
    }
  });

  test(`/send stores macros resolved like a normal send in ${mode} (#7585)`, async ({ page, request }) => {
    const persona = await (await request.post("/api/characters/personas", { data: { name: "Pat Persona" } })).json();
    const response = await request.post("/api/chats", {
      data: { name: "Send macros", mode, personaId: persona.id },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const chat = (await response.json()) as { id: string };
    // Hold the persona list, as on a slow first load: /send must wait for it, not store "User" for {{user}}.
    // A message without macros must not wait.
    let releasePersonas = () => {};
    const personasHeld = new Promise<void>((resolve) => (releasePersonas = resolve));
    // The persona list is the persona library's card list (#10015), read in pages.
    await page.route(
      (url) => url.pathname === "/api/characters" && url.searchParams.get("library") === "persona",
      async (route) => {
        await personasHeld;
        await route.continue();
      },
    );
    try {
      await openChat(page, chat.id, {
        chatHelpSeenModes: ["roleplay", "conversation"],
        enterToSendRP: true,
        enterToSendConvo: true,
      });
      const stored = async () =>
        ((await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as any[])
          .filter((message) => message.role === "user")
          .map((message) => message.content as string);
      const composer = page.locator("textarea[data-chat-composer]");
      await composer.fill("/send Plain hello.");
      await composer.press("Enter");
      await expect.poll(stored).toEqual(["Plain hello."]);
      await composer.fill("/send Pick {{random::red::green}}, I am {{user}}.");
      await composer.press("Enter");
      await expect(composer).toHaveValue("");
      releasePersonas();
      await expect.poll(async () => (await stored())[1]).toMatch(/^Pick (red|green), I am Pat Persona\.$/u);
      await expect(page.locator('[data-message-role="user"]').last()).toContainText((await stored())[1]!);
    } finally {
      releasePersonas();
      await request.delete(`/api/chats/${chat.id}`);
      await request.delete(`/api/characters/personas/${persona.id}`);
    }
  });

  test(`/send posts the composer's attachment and reply like Send in ${mode}`, async ({ page, request }) => {
    const response = await request.post("/api/chats", { data: { name: "Send attachments", mode } });
    expect(response.ok(), await response.text()).toBeTruthy();
    const chat = (await response.json()) as { id: string };
    const replied = await (
      await request.post(`/api/chats/${chat.id}/messages`, { data: { role: "assistant", content: "Bring the map." } })
    ).json();
    try {
      await openChat(page, chat.id, {
        chatHelpSeenModes: ["roleplay", "conversation"],
        enterToSendRP: true,
        enterToSendConvo: true,
      });
      const input = page.locator(".chat-input-container");
      // Only Conversation offers Reply; Roleplay has no reply target to keep.
      const reply = { messageId: replied.id as string, name: "Mira", content: "Bring the map." };
      if (mode === "conversation") {
        await page.evaluate(
          async ({ chatId, reply }) => {
            const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
            useChatStore.getState().setReplyDraft(chatId, reply);
          },
          { chatId: chat.id, reply },
        );
        await expect(input.getByRole("button", { name: "Cancel reply", exact: true })).toBeVisible();
      }
      await input.locator('input[type="file"]').setInputFiles({
        name: "map-note.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("North gate."),
      });
      await expect(input.getByText("map-note.txt", { exact: true })).toBeVisible();
      const composer = page.locator("textarea[data-chat-composer]");
      await composer.fill("/send Here it is.");
      await composer.press("Enter");
      const posted = async () =>
        ((await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as any[]).filter(
          (message) => message.role === "user",
        );
      await expect.poll(async () => (await posted()).length).toBe(1);
      const [message] = await posted();
      expect(message.content).toBe("Here it is.");
      expect(extra(message.extra).attachments).toEqual([
        expect.objectContaining({ type: "text/plain", name: "map-note.txt" }),
      ]);
      if (mode === "conversation") expect(extra(message.extra).replyTo).toEqual(reply);
      await expect(input.getByText("map-note.txt", { exact: true })).toHaveCount(0);
      await expect(input.getByRole("button", { name: "Cancel reply", exact: true })).toHaveCount(0);

      // A file with no text posts on its own, as Post only posts it, instead of vanishing.
      await input.locator('input[type="file"]').setInputFiles({
        name: "gate-key.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("Brass."),
      });
      await expect(input.getByText("gate-key.txt", { exact: true })).toBeVisible();
      // The Send button, since Enter on "/send" picks the command from the list in Roleplay.
      await composer.fill("/send");
      await input.getByRole("button", { name: "Send", exact: true }).click();
      await expect.poll(async () => (await posted()).length).toBe(2);
      const fileOnly = (await posted()).find((candidate) => candidate.id !== message.id);
      expect(fileOnly.content).toBe("");
      expect(extra(fileOnly.extra).attachments).toEqual([
        expect.objectContaining({ type: "text/plain", name: "gate-key.txt" }),
      ]);
      await expect(input.getByText("gate-key.txt", { exact: true })).toHaveCount(0);
    } finally {
      await request.delete(`/api/chats/${chat.id}`);
    }
  });

  test(`A refused command gives its text and file back to correct in ${mode} (#12141)`, async ({
    page,
    request,
  }, info) => {
    // Nothing here asks the model: the refused lines never reach it, and /as posts what it is given.
    const fixture = await createFixture(request, "http://127.0.0.1:9/v1", ["Alice", "Bob"], mode);
    const { chat, characters, cleanup } = fixture;
    const other = await createChat(request, {
      name: "Elsewhere",
      mode,
      messages: [{ role: "user", content: "Another place." }],
    });
    fixture.resources.push(`/api/chats/${other.id}`);
    let releaseMessages = () => {};
    let messagesHeld: Promise<void>;
    const holdMessages = () => void (messagesHeld = new Promise<void>((resolve) => (releaseMessages = resolve)));
    try {
      await openChat(page, chat.id, {
        chatHelpSeenModes: ["roleplay", "conversation"],
        enterToSendRP: true,
        enterToSendConvo: true,
      });
      const input = page.locator(".chat-input-container");
      const composer = page.locator("textarea[data-chat-composer]");
      const why = (text: RegExp) => input.getByRole("heading", { name: text });

      // Manual Roleplay groups need a character to guide; Conversation refuses only a name it can't find.
      const guided = `/guided ${mode === "roleplay" ? "" : "respond as Alise "}She hesitates before the door.`;
      await composer.fill(guided);
      await composer.press("Enter");
      await expect(why(/^Usage: \/guided/u)).toBeVisible();
      await expect(composer).toHaveValue(guided);
      // It is the chat's draft again: a reload keeps it.
      await page.reload();
      await expect(composer).toHaveValue(guided);

      await input.locator('input[type="file"]').setInputFiles({
        name: "map-note.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("North gate."),
      });
      const file = input.getByText("map-note.txt", { exact: true });
      await expect(file).toBeVisible();
      await composer.fill("/as Alise Look at this map.");
      await composer.press("Enter");
      await expect(why(/"Alise" not found/u)).toBeVisible();
      await expect(composer).toHaveValue("/as Alise Look at this map.");
      await expect(file).toHaveCount(1);
      await settled(why(/"Alise" not found/u));
      await page.screenshot({ path: info.outputPath(`${mode}-refused.png`) });

      await composer.fill("/as Alice Look at this map.");
      await expect(why(/"Alise" not found/u)).toHaveCount(0);
      await composer.press("Enter");
      await expect
        .poll(async () =>
          ((await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as any[])
            .filter((message) => message.role === "assistant")
            .map((message) => [
              message.characterId,
              message.content,
              extra(message.extra).attachments?.map((attachment: { name: string }) => attachment.name),
            ]),
        )
        .toEqual([[characters[0].id, "Look at this map.", ["map-note.txt"]]]);
      await expect(composer).toHaveValue("");
      await expect(file).toHaveCount(0);

      // An answer leaves the box empty, and a refusal that takes a moment leaves alone what was typed since.
      // The Send button: Enter would pick /macros from the list.
      await composer.fill("/macros");
      await input.getByRole("button", { name: "Send", exact: true }).click();
      await expect(why(/^Supported macros/u)).toBeVisible();
      await expect(composer).toHaveValue("");
      const isLookup = (url: URL) => url.pathname === `/api/chats/${chat.id}/messages` && !url.search;
      await page.route(isLookup, async (route) => {
        await messagesHeld;
        await route.continue();
      });
      holdMessages();
      let lookup = page.waitForRequest((req) => isLookup(new URL(req.url())));
      await composer.fill("/unhide 99");
      await composer.press("Enter");
      await lookup;
      await expect(composer).toHaveValue("");
      await composer.fill("A newer thought");
      releaseMessages();
      await expect(why(/^Message 99 does not exist/u)).toBeVisible();
      await expect(composer).toHaveValue("A newer thought");

      // Refused after the chat was left and opened again: text, file and reason come to the box that is open now.
      const showChat = async (id: string, text: string) => {
        await page.evaluate(async (chatId) => {
          const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
          useChatStore.getState().setActiveChatId(chatId);
        }, id);
        await expect(page.getByText(text, { exact: true }).first()).toBeVisible();
      };
      await input.locator('input[type="file"]').setInputFiles({
        name: "map-note.txt",
        mimeType: "text/plain",
        buffer: Buffer.from("North gate."),
      });
      await expect(file).toBeVisible();
      holdMessages();
      lookup = page.waitForRequest((req) => isLookup(new URL(req.url())));
      await composer.fill("/unhide 98");
      await composer.press("Enter");
      await lookup;
      await showChat(other.id, "Another place.");
      await showChat(chat.id, "Begin the scene.");
      await expect(composer).toHaveValue("");
      await expect(file).toHaveCount(0);
      releaseMessages();
      await expect(why(/^Message 98 does not exist/u)).toBeVisible();
      await expect(composer).toHaveValue("/unhide 98");
      await expect(file).toHaveCount(1);

      // With newer text saved in that box, the text stays and the file and the reason still come.
      holdMessages();
      lookup = page.waitForRequest((req) => isLookup(new URL(req.url())));
      await composer.fill("/unhide 97");
      await composer.press("Enter");
      await lookup;
      await showChat(other.id, "Another place.");
      await showChat(chat.id, "Begin the scene.");
      await composer.fill("The newest thought");
      await expect
        .poll(() =>
          page.evaluate(async (chatId) => {
            const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
            return useChatStore.getState().inputDrafts.get(chatId);
          }, chat.id),
        )
        .toBe("The newest thought");
      releaseMessages();
      await expect(why(/^Message 97 does not exist/u)).toBeVisible();
      await expect(composer).toHaveValue("The newest thought");
      await expect(file).toHaveCount(1);
    } finally {
      releaseMessages();
      await cleanup();
    }
  });

  test(`With Send on Enter off, Enter adds a line and Ctrl/Cmd+Enter sends in ${mode}`, async ({ page, request }) => {
    const response = await request.post("/api/chats", { data: { name: "Send keys", mode } });
    expect(response.ok(), await response.text()).toBeTruthy();
    const chat = (await response.json()) as { id: string };
    try {
      await openChat(page, chat.id, {
        chatHelpSeenModes: ["roleplay", "conversation"],
        enterToSendRP: false,
        enterToSendConvo: false,
      });
      const stored = async () =>
        ((await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as any[])
          .filter((message) => message.role === "user")
          .map((message) => message.content as string);
      const composer = page.locator("textarea[data-chat-composer]");
      await composer.fill("/send By Ctrl.");
      await composer.press("Enter");
      await expect(composer).toHaveValue("/send By Ctrl.\n");
      await composer.fill("/send By Ctrl.");
      await composer.press("Control+Enter");
      await expect.poll(stored).toEqual(["By Ctrl."]);
      await expect(composer).toHaveValue("");
      await composer.fill("/send By Cmd.");
      await composer.press("Meta+Enter");
      await expect.poll(stored).toEqual(["By Ctrl.", "By Cmd."]);
    } finally {
      await request.delete(`/api/chats/${chat.id}`);
    }
  });
}

test("Game gives a refused /illustrate and its file back (#12141)", async ({ page, request }) => {
  // No image connection is set up, so Game refuses to illustrate.
  const chat = await createChat(request, {
    name: "Refused illustration",
    mode: "game",
    metadata: activeGame("refused-illustration"),
    messages: [{ role: "assistant", content: "Rain crosses the market square." }],
  });
  try {
    await openChat(page, chat.id, { chatHelpSeenModes: ["game"], gameInstantTextReveal: true });
    const composer = page.locator("textarea[data-chat-composer]");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Attach files", exact: true }).click();
    await (
      await chooser
    ).setFiles({
      name: "map-note.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("North gate."),
    });
    await expect(page.getByText("map-note.txt", { exact: true })).toBeVisible();
    await composer.fill("/illustrate");
    await page.getByRole("button", { name: "Send game turn", exact: true }).click();
    const refusal = page.getByText("Enable Game Illustrator and choose an image connection first.");
    await expect(refusal).toBeVisible();
    await expect(composer).toHaveValue("/illustrate");
    await expect(page.getByText("map-note.txt", { exact: true })).toHaveCount(1);

    // The same where the browser refuses to store the draft. The first notice closes by itself.
    await expect(refusal).toHaveCount(0, { timeout: 20_000 });
    await page.evaluate(() => {
      for (const method of ["getItem", "setItem"] as const) {
        const original = Storage.prototype[method] as (...args: string[]) => string | null;
        Storage.prototype[method] = function (this: Storage, ...args: string[]) {
          if (args[0]!.startsWith("game-input-draft:")) throw new DOMException("Blocked", "SecurityError");
          return original.apply(this, args);
        } as never;
      }
    });
    await composer.fill("/ill");
    await page.getByRole("button", { name: "Send game turn", exact: true }).click();
    await expect(refusal).toBeVisible();
    await expect(composer).toHaveValue("/ill");
    await expect(page.getByText("map-note.txt", { exact: true })).toHaveCount(1);
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
  }
});

test("Game gives a failed /illustrate back to the box open after looking back (#12141)", async ({ page, request }) => {
  const chat = await createChat(request, {
    name: "Failed illustration",
    mode: "game",
    metadata: {
      ...activeGame("failed-illustration"),
      gameImageAutoGenerationEnabled: false,
      enableSpriteGeneration: true,
      gameImageConnectionId: "e2e-image-connection",
    },
    messages: [
      { role: "assistant", content: "Rain crosses the market square." },
      { role: "assistant", content: "A bell rings twice." },
    ],
  });
  let failIllustration = () => {};
  try {
    let illustrationHeld: Promise<void>;
    await page.route(/\/api\/game\/generate-assets(\?.*)?$/u, async (route) => {
      await illustrationHeld;
      await route.fulfill({ status: 500, json: { error: "Internal Server Error" } });
    });
    await openChat(page, chat.id, {
      chatHelpSeenModes: ["game"],
      gameInstantTextReveal: true,
      gameMiddleMouseNav: true,
      reviewImagePromptsBeforeSend: false,
    });
    const composer = page.locator("textarea[data-chat-composer]");
    const file = page.getByText("map-note.txt", { exact: true });
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Attach files", exact: true }).click();
    await (
      await chooser
    ).setFiles({
      name: "map-note.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("North gate."),
    });
    await expect(file).toBeVisible();

    // Cancelling the prompt review makes no picture either.
    const reviewPrompts = (on: boolean) =>
      page.evaluate(async (reviewImagePromptsBeforeSend) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.setState({ reviewImagePromptsBeforeSend });
      }, on);
    await page.route("**/api/game/generate-assets/preview", (route) =>
      route.fulfill({
        json: { items: [{ id: "scene", kind: "illustration", title: "Scene", prompt: "A rainy market square" }] },
      }),
    );
    await reviewPrompts(true);
    await composer.fill("/illustrate");
    await page.getByRole("button", { name: "Send game turn", exact: true }).click();
    const review = page.getByRole("dialog").filter({ hasText: "A rainy market square" });
    await settled(review);
    await expect(file).toHaveCount(0);
    await review.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(composer).toHaveValue("/illustrate");
    await expect(file).toHaveCount(1);
    await reviewPrompts(false);

    const illustrateAndLookBack = async () => {
      illustrationHeld = new Promise<void>((resolve) => (failIllustration = resolve));
      const started = page.waitForRequest(/\/api\/game\/generate-assets/u);
      await composer.fill("/illustrate");
      await page.getByRole("button", { name: "Send game turn", exact: true }).click();
      await started;
      await expect(composer).toHaveValue("");
      await expect(file).toHaveCount(0);
      // Looking back takes the message box away, and coming back builds a new one.
      await page.evaluate(() => document.body.dispatchEvent(new WheelEvent("wheel", { deltaY: -120, bubbles: true })));
      await expect(composer).toHaveCount(0);
    };
    const comeBack = () => page.getByRole("button", { name: "Return to present", exact: true }).click();
    const failed = () => page.waitForResponse(/\/api\/game\/generate-assets/u);

    // Back before it fails, then it fails while still looking back.
    await illustrateAndLookBack();
    await comeBack();
    await expect(composer).toHaveValue("");
    failIllustration();
    await expect(composer).toHaveValue("/illustrate");
    await expect(file).toHaveCount(1);
    await illustrateAndLookBack();
    let answered = failed();
    failIllustration();
    await answered;
    await comeBack();
    await expect(composer).toHaveValue("/illustrate");
    await expect(file).toHaveCount(1);

    // Newer text keeps the box, here and in the stored draft; the file still comes back.
    await illustrateAndLookBack();
    await comeBack();
    await composer.fill("I follow the bell.");
    answered = failed();
    failIllustration();
    await answered;
    await expect(file).toHaveCount(1);
    await expect(composer).toHaveValue("I follow the bell.");
    await page.reload();
    await expect(composer).toHaveValue("I follow the bell.");
  } finally {
    failIllustration();
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});

test("Roleplay interruptions trim the latest message and restore its original safely", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  let narrative = "Alice catches the handle and asks her to wait.";
  const requests: any[] = [];
  const provider = createServer(async (incoming, response) => {
    if (incoming.method !== "POST") {
      incoming.resume();
      response.writeHead(404).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    requests.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
    response.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: `[interrupt: part="I will unlock the door"] ${narrative}` }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture did not bind");
  const fixture = await createFixture(request, `http://127.0.0.1:${address.port}/v1`, ["Alice"]);
  const { chat } = fixture;
  const original = '"I will unlock the door and then reveal the secret."';
  const interrupted = '"I will unlock the door—"';
  let releaseRestore = () => {};
  try {
    const metadata = await request.patch(`/api/chats/${chat.id}/metadata`, {
      data: { roleplayCommandsEnabled: true },
    });
    expect(metadata.ok(), await metadata.text()).toBeTruthy();
    await openChat(page, chat.id);
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const section = page.locator('[data-chat-settings-section="roleplay-agents"]');
    const header = section.locator('[role="button"][aria-expanded]').first();
    if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
    const commands = page.locator("[data-roleplay-commands]");
    await commands.getByRole("button", { name: "Expand Commands", exact: true }).click();
    const toggle = commands.getByRole("switch", { name: /^Interruptions\b/u });
    await expect(toggle).not.toBeChecked();
    await toggle.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("interrupt-settings-disabled.png"), animations: "disabled" });
    await commands
      .locator("label")
      .filter({ hasText: /^Interruptions$/u })
      .click();
    await expect(toggle).toBeChecked();
    await expect
      .poll(async () => extra((await (await request.get(`/api/chats/${chat.id}`)).json()).metadata))
      .toMatchObject({ roleplayCommandToggles: { interrupt: true } });
    await page.screenshot({ path: info.outputPath("interrupt-settings-enabled.png"), animations: "disabled" });
    await page.getByRole("button", { name: "Close Chat settings", exact: true }).click();
    await page.locator("textarea[data-chat-composer]").fill(original);
    await page.locator(".mari-chat-send-btn").click();
    const notice = page.locator('[data-roleplay-command="interrupt"]').last();
    await expect(notice).toBeVisible();
    await expect(page.locator(".mari-chat-send-btn .lucide-send")).toBeVisible();
    const stored = async () => (await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as any[];
    const messages = await stored();
    const source = messages.filter((message) => message.role === "assistant").at(-1);
    const target = messages.filter((message) => message.role === "user").at(-1);
    expect(target.content).toBe(interrupted);
    expect(source.content).not.toContain("[interrupt");
    expect(contentOf(requests.at(-1))).toContain("[interrupt:");
    expect(extra(source.extra).roleplayCommandActivity[0].interruption).toMatchObject({
      targetMessageId: target.id,
      originalContent: original,
      interruptedContent: interrupted,
    });
    const targetBubble = page.locator(`[data-message-id="${target.id}"]`);
    await expect(targetBubble).toContainText("I will unlock the door");
    await expect(targetBubble).not.toContainText("reveal the secret");
    const disclosure = notice.getByRole("button", { name: "Alice used interrupt command!", exact: true });
    await disclosure.focus();
    await page.keyboard.press("Enter");
    await expect(disclosure).toHaveAttribute("aria-expanded", "true");
    await expect(notice.getByRole("button", { name: "Edit", exact: true })).toHaveCount(0);
    await expect(notice.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
    const restore = notice.getByRole("button", { name: "Restore original message", exact: true });
    await expect(restore).toBeEnabled();
    for (const theme of ["dark", "light"] as const) {
      await page.evaluate(async (theme) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setTheme(theme);
        useUIStore.getState().setAppAccentColor("#3b9fe8");
      }, theme);
      await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
      const accent = await restore.evaluate((element) => {
        const probe = document.createElement("span");
        probe.style.color = "var(--primary)";
        element.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      });
      await expect(restore).toHaveCSS("color", accent);
      const commandText = notice.locator("pre").first();
      const panelTextColor = await commandText.evaluate((element) => {
        const probe = document.createElement("span");
        probe.style.color = "var(--marinara-chat-chrome-panel-text)";
        element.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      });
      await expect(commandText).toHaveCSS("color", panelTextColor);
      await expect(commandText).toHaveCSS("-webkit-text-stroke-width", "0px");
      await expect(commandText).toHaveCSS("text-shadow", "none");
      await notice.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`interrupt-${theme}.png`), animations: "disabled" });
    }
    const pendingRestore = new Promise<void>((resolve) => {
      releaseRestore = resolve;
    });
    await page.route(`**/api/chats/${chat.id}/messages/${source.id}/interrupt/restore`, async (route) => {
      expect(route.request().postDataJSON()).toEqual({ swipeIndex: 0, activityIndex: 0 });
      await pendingRestore;
      await route.continue();
    });
    await restore.click();
    await expect(restore).toBeDisabled();
    releaseRestore();
    await expect(notice.getByRole("status")).toHaveText("Original message restored.");
    await expect(restore).toHaveCount(0);
    await expect(targetBubble).toContainText("reveal the secret");
    await expect.poll(async () => (await stored()).find((message) => message.id === target.id)?.content).toBe(original);
    await page.reload();
    await notice.getByRole("button", { name: "Alice used interrupt command!", exact: true }).click();
    await expect(notice.getByRole("status")).toHaveText("Original message restored.");
    await expect(restore).toHaveCount(0);

    narrative = "Alice steps between her and the lock this time.";
    await page.locator("textarea[data-chat-composer]").fill(original);
    await page.locator(".mari-chat-send-btn").click();
    await expect(page.getByText(narrative, { exact: true })).toBeVisible();
    await expect(page.locator(".mari-chat-send-btn .lucide-send")).toBeVisible();
    const nextTarget = (await stored()).filter((message) => message.role === "user").at(-1);
    const edited = await request.patch(`/api/chats/${chat.id}/messages/${nextTarget.id}`, {
      data: { content: "A later manual correction must stay intact." },
    });
    expect(edited.ok(), await edited.text()).toBeTruthy();
    await page.reload();
    await notice.getByRole("button", { name: "Alice used interrupt command!", exact: true }).click();
    await restore.click();
    await expect(notice.getByRole("alert")).toContainText("Could not restore the message:");
    await expect(restore).toBeEnabled();
    await expect
      .poll(async () => (await stored()).find((message) => message.id === nextTarget.id)?.content)
      .toBe("A later manual correction must stay intact.");

    narrative = "Alice reaches the door before she can finish speaking.";
    await page.locator("textarea[data-chat-composer]").fill(original);
    await page.locator(".mari-chat-send-btn").click();
    await expect(page.getByText(narrative, { exact: true })).toBeVisible();
    await expect(page.locator(".mari-chat-send-btn .lucide-send")).toBeVisible();
    const inactiveTarget = (await stored()).filter((message) => message.role === "user").at(-1);
    const alternateContent = "An alternate message stays selected during Restore.";
    const alternate = await request.post(`/api/chats/${chat.id}/messages/${inactiveTarget.id}/swipes`, {
      data: { content: alternateContent, silent: true },
    });
    expect(alternate.ok(), await alternate.text()).toBeTruthy();
    await page.reload();
    const inactiveBubble = page.locator(`[data-message-id="${inactiveTarget.id}"]`);
    // Complete both edits through the real UI: the matching cut text remains in
    // the recent-edit overlay even after its PATCH has settled.
    for (const content of ["A temporary completed correction.", interrupted]) {
      await showMessageActions(inactiveBubble);
      await inactiveBubble.getByRole("button", { name: "Edit", exact: true }).click();
      await inactiveBubble.locator("textarea[data-chat-message-editor]").fill(content);
      await inactiveBubble.getByRole("button", { name: "Save edit", exact: true }).click();
      await expect(inactiveBubble.locator("textarea[data-chat-message-editor]")).toHaveCount(0);
      await expect
        .poll(async () => (await stored()).find((message) => message.id === inactiveTarget.id)?.content)
        .toBe(content);
    }
    await inactiveBubble.getByRole("button", { name: "Next swipe", exact: true }).click();
    await expect(inactiveBubble).toContainText(alternateContent);
    await expect
      .poll(async () => (await stored()).find((message) => message.id === inactiveTarget.id)?.activeSwipeIndex)
      .toBe(1);
    await notice.getByRole("button", { name: "Alice used interrupt command!", exact: true }).click();
    await restore.click();
    await expect(notice.getByRole("status")).toHaveText("Original message restored.");
    await expect(inactiveBubble).toContainText(alternateContent);
    expect((await stored()).find((message) => message.id === inactiveTarget.id)?.activeSwipeIndex).toBe(1);
    await inactiveBubble.getByRole("button", { name: "Previous swipe", exact: true }).click();
    await expect(inactiveBubble).toContainText("reveal the secret");
    await expect
      .poll(async () => (await stored()).find((message) => message.id === inactiveTarget.id)?.content)
      .toBe(original);
    const restoredTarget = (await stored()).find((message) => message.id === inactiveTarget.id);
    expect(
      await page.evaluate(
        async ({ chatId, message }) => {
          const { preserveRecentMessageContentEdit } = await import("/src/hooks/use-chats.ts" as string);
          return preserveRecentMessageContentEdit(chatId, message).content;
        },
        { chatId: chat.id, message: restoredTarget },
      ),
    ).toBe(original);
  } finally {
    releaseRestore();
    await page.unrouteAll({ behavior: "wait" });
    await fixture.cleanup();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});

async function openChat(page: Page, chatId: string, ui: UIStateSeed = {}) {
  page.setDefaultTimeout(10_000);
  // The first load on a cold dev server compiles the app and can take longer than an action may.
  page.setDefaultNavigationTimeout(30_000);
  await prepareApp(page, {
    chatId,
    ui: { chatHelpSeenModes: ["roleplay"], debugMode: false, streamingSpeed: 100, appAccentPulseMode: false, ...ui },
  });
  await page.goto("/");
}

async function createFixture(
  request: APIRequestContext,
  baseUrl: string,
  names: string[],
  mode: "roleplay" | "conversation" = "roleplay",
) {
  const resources: string[] = [];
  const create = async (path: string, data: unknown) => {
    const response = await request.post(path, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
    const value = await response.json();
    resources.unshift(`${path}/${value.id}`);
    return value;
  };
  const connection = await create("/api/connections", {
    name: "Roleplay command fixture",
    provider: "custom",
    baseUrl,
    apiKey: "synthetic-test-key",
    model: "roleplay-fixture",
    maxContext: 32768,
    treatAsLocalEndpoint: true,
  });
  const characters = [];
  for (const name of names) characters.push(await create("/api/characters", { data: { name } }));
  const chat = await create("/api/chats", {
    name: "Roleplay command proof",
    mode,
    characterIds: characters.map((character) => character.id),
    connectionId: connection.id,
  });
  const metadataResponse = await request.patch(`/api/chats/${chat.id}/metadata`, {
    data: { enableAgents: false, enableTools: false, groupChatMode: "individual", groupResponseOrder: "manual" },
  });
  expect(metadataResponse.ok(), await metadataResponse.text()).toBeTruthy();
  const seedResponse = await request.post(`/api/chats/${chat.id}/messages`, {
    data: { role: "user", content: "Begin the scene." },
  });
  expect(seedResponse.ok(), await seedResponse.text()).toBeTruthy();
  return {
    chat,
    characters,
    resources,
    cleanup: async () => {
      for (const path of resources) await request.delete(path).catch(() => undefined);
    },
  };
}

for (const responseOrder of ["manual", "smart"] as const) {
  test(`Roleplay Smart trigger chooses a speaker without changing ${responseOrder} order`, async ({
    page,
    request,
  }, info) => {
    let selectedIds: string[] = [];
    let selections = 0;
    const provider = createServer(async (incoming, response) => {
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
      const selecting = JSON.stringify(body.messages ?? []).includes("hidden response orchestrator");
      if (selecting) selections++;
      const content = selecting ? JSON.stringify(selectedIds) : "The chosen character answers.";
      if (body.stream) {
        response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
        response.end(
          `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
        );
      } else {
        response.writeHead(200, { "content-type": "application/json", connection: "close" });
        response.end(JSON.stringify({ choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }] }));
      }
    });
    await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
    const address = provider.address();
    if (!address || typeof address === "string") throw new Error("Fixture did not bind");
    const fixture = await createFixture(request, `http://127.0.0.1:${address.port}/v1`, ["Alice", "Bob"]);
    const { chat, characters } = fixture;
    const [alice, bob] = characters;
    const stored = async () =>
      (await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as Array<{
        role: string;
        characterId: string | null;
      }>;
    try {
      selectedIds = [bob.id];
      const patched = await request.patch(`/api/chats/${chat.id}/metadata`, {
        data: { groupResponseOrder: responseOrder },
      });
      expect(patched.ok(), await patched.text()).toBeTruthy();
      await openChat(page, chat.id, {
        theme: responseOrder === "manual" ? "dark" : "light",
        appAccentColor: "#38bdf8",
        trackerPanelEnabled: false,
        trackerPanelOpen: false,
      });
      const trigger = page.getByRole("button", { name: "Trigger character response", exact: true });
      await trigger.click();
      const menu = page.getByText("Trigger response", { exact: true }).locator("..");
      const smart = menu.getByRole("button", { name: "Smart", exact: true });
      await expect(menu.getByRole("button").first()).toHaveText("Smart");
      await expect(smart.locator("svg.lucide-users")).toHaveCSS("color", "rgb(56, 189, 248)");
      const bounds = await menu.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
      await page.screenshot({ path: info.outputPath(`smart-trigger-${responseOrder}.png`), animations: "disabled" });
      const smartRequest = page.waitForRequest((req) => req.url().endsWith("/api/generate") && req.method() === "POST");
      await smart.click();
      expect((await smartRequest).postDataJSON()).toMatchObject({ chatId: chat.id, smartResponse: true });
      await expect
        .poll(async () => (await stored()).filter((row) => row.role === "assistant").map((row) => row.characterId))
        .toEqual([bob.id]);
      expect(selections).toBe(1);
      await expect(page.locator(".mari-chat-send-btn .lucide-send")).toBeVisible();
      await trigger.click();
      const namedRequest = page.waitForRequest((req) => req.url().endsWith("/api/generate") && req.method() === "POST");
      await menu.getByRole("button", { name: /Alice/u }).click();
      const namedBody = (await namedRequest).postDataJSON();
      expect(namedBody.forCharacterId).toBe(alice.id);
      expect(namedBody.smartResponse).not.toBe(true);
      await expect
        .poll(async () => (await stored()).filter((row) => row.role === "assistant").map((row) => row.characterId))
        .toEqual([bob.id, alice.id]);
      expect(selections).toBe(1);
      const savedChat = await (await request.get(`/api/chats/${chat.id}`)).json();
      expect(extra(savedChat.metadata).groupResponseOrder).toBe(responseOrder);
    } finally {
      await fixture.cleanup();
      provider.closeAllConnections();
      await new Promise<void>((resolve) => provider.close(() => resolve()));
    }
  });
}

test("Conversation Trigger response makes the chosen character reply now, guided by the draft (#10225) @desktop-only", async ({
  page,
  request,
}, info) => {
  const provider = createServer(async (incoming, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    const content = "Alice answers.";
    if (JSON.parse(Buffer.concat(chunks).toString() || "{}").stream) {
      response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
      response.end(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
      );
    } else {
      response.writeHead(200, { "content-type": "application/json", connection: "close" });
      response.end(JSON.stringify({ choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }] }));
    }
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture did not bind");
  const fixture = await createFixture(request, `http://127.0.0.1:${address.port}/v1`, ["Alice", "Bob"], "conversation");
  const { chat, characters } = fixture;
  const [alice, bob] = characters;
  try {
    // Busy: a mention of Bob waits 30 to 90 seconds before he replies.
    const busy = await request.patch(`/api/characters/${bob.id}`, {
      data: {
        data: {
          extensions: {
            conversationStatusOverride: {
              status: "dnd",
              activity: null,
              createdAt: new Date().toISOString(),
              expiresAt: null,
            },
          },
        },
        skipVersionSnapshot: true,
      },
    });
    expect(busy.ok(), await busy.text()).toBeTruthy();
    await openChat(page, chat.id, { chatHelpSeenModes: ["conversation"], guideGenerations: true });
    const composer = page.locator("textarea[data-chat-composer]");
    await composer.fill("@Bob are you there?");
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await expect(page.getByText("Bob is busy", { exact: false })).toBeVisible();
    await composer.fill("Answer Bob's question.");
    await page.getByRole("button", { name: "Trigger character response (guided)", exact: true }).click();
    const menu = page.getByText("Trigger response", { exact: true }).locator("..");
    // Smart picks for one Roleplay turn only.
    await expect(menu.getByRole("button", { name: "Smart", exact: true })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("conversation-trigger.png"), animations: "disabled" });
    const generate = page.waitForRequest((req) => req.url().endsWith("/api/generate") && req.method() === "POST");
    await menu.getByRole("button", { name: /Alice/u }).click();
    expect((await generate).postDataJSON()).toMatchObject({
      chatId: chat.id,
      forCharacterId: alice.id,
      skipPresenceDelay: true,
      presenceBypass: "reply-now",
      generationGuideSource: "guide",
      generationGuide: expect.stringContaining("Answer Bob's question."),
    });
    await expect
      .poll(async () =>
        (
          (await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as Array<{
            role: string;
            characterId: string | null;
          }>
        )
          .filter((row) => row.role === "assistant")
          .map((row) => row.characterId),
      )
      .toEqual([alice.id]);
    // Bob's waiting reply was dropped, and the draft stays for the next turn.
    await expect(page.getByText("Bob is busy", { exact: false })).toHaveCount(0);
    await expect(composer).toHaveValue("Answer Bob's question.");
  } finally {
    await fixture.cleanup();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});

for (const presentation of ["classic", "visual-novel"] as const) {
  test(`Roleplay whispers reveal only on screen and preserve recipient privacy (${presentation})`, async ({
    page,
    request,
  }, info) => {
    test.setTimeout(90_000);
    let output =
      'Before the secret. [whisper: character="Bob" text="The hidden key is beneath the blue vase."] Between the secrets. [whisper: character="Mari" text="A silver door appears in your vision."] After the secret.';
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    // openChat already stubs settings. Resolve that stub in-page so WebKit's
    // intercepted beforeunload writes do not report false CORS page errors.
    await page.addInitScript(() => {
      const fetch = window.fetch.bind(window);
      window.fetch = (input, init) => {
        const url = new URL(input instanceof Request ? input.url : String(input), location.href);
        if (url.origin === location.origin && url.pathname === "/api/app-settings/ui") {
          return Promise.resolve(
            new Response(JSON.stringify({ value: "" }), {
              headers: { "content-type": "application/json" },
            }),
          );
        }
        return fetch(input, init);
      };
    });
    await trackPageFetches(page);
    const provider = createServer(async (incoming, response) => {
      incoming.resume();
      response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
      response.end(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: output }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
      );
    });
    await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
    const address = provider.address();
    if (!address || typeof address === "string") throw new Error("Fixture did not bind");
    const fixture = await createFixture(request, `http://127.0.0.1:${address.port}/v1`, ["Alice", "Bob", "Narrator"]);
    const { chat, characters } = fixture;
    const [alice, bob, narrator] = characters;
    const patch = async (path: string, data: unknown) => {
      const response = await request.patch(path, { data });
      expect(response.ok(), await response.text()).toBeTruthy();
    };
    const preview = async (forCharacterId: string) => {
      const response = await request.post("/api/generate/dryRun", {
        data: { chatId: chat.id, forCharacterId, returnPrompt: true },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
      return contentOf((await response.json()).prompt);
    };
    const reload = async () => {
      // Let startup requests finish before tearing down WebKit's page context.
      await waitForPageFetchesToSettle(page);
      await page.reload();
    };

    const generate = async () => {
      const response = await request.post("/api/generate", { data: { chatId: chat.id, forCharacterId: narrator.id } });
      expect(response.ok(), await response.text()).toBeTruthy();
      expect(await response.text()).not.toContain('"type":"error"');
      const rows = await (await request.get(`/api/chats/${chat.id}/messages`)).json();
      return rows.at(-1);
    };
    try {
      const personaResponse = await request.post("/api/characters/personas", { data: { name: "Mari" } });
      expect(personaResponse.ok()).toBeTruthy();
      const persona = await personaResponse.json();
      fixture.resources.push(`/api/characters/personas/${persona.id}`);
      await patch(`/api/chats/${chat.id}`, { personaId: persona.id });
      await patch(`/api/chats/${chat.id}/metadata`, { roleplayDisplayStyle: presentation });
      await openChat(page, chat.id, {
        theme: presentation === "classic" ? "dark" : "light",
        trackerPanelEnabled: false,
        trackerPanelOpen: false,
      });
      await page.evaluate(async () => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        useChatStore.getState().setShouldOpenSettings(true);
      });
      const section = page.locator('[data-chat-settings-section="roleplay-agents"]');
      const header = section.locator('[role="button"][aria-expanded]').first();
      if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
      const commands = page.locator("[data-roleplay-commands]");
      await commands.getByRole("button", { name: "Expand Commands", exact: true }).click();
      await commands
        .locator("label")
        .filter({ hasText: /^Commands$/u })
        .click();
      const toggle = commands.getByRole("switch", { name: /^Whisper\b/u });
      await expect(toggle).not.toBeChecked();
      await toggle.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath("whisper-default-off.png"), animations: "disabled" });
      await commands
        .locator("label")
        .filter({ hasText: /^Whisper$/u })
        .click();
      await chooseOption(page, commands.getByRole("combobox", { name: "Who can whisper" }), "Narrator");
      await chooseOption(page, commands.getByRole("combobox", { name: /^Narrator character/u }), "Narrator");
      await expect
        .poll(async () => extra((await (await request.get(`/api/chats/${chat.id}`)).json()).metadata))
        .toMatchObject({
          roleplayCommandToggles: { whisper: true },
          roleplayWhisperAudience: "narrator",
          roleplayCommandNarratorId: narrator.id,
        });
      await page.getByRole("button", { name: /^Close Chat settings$/iu }).click();
      const saved = await generate();
      await reload();
      const bubble =
        presentation === "visual-novel"
          ? page.getByRole("region", { name: "Current paragraph", exact: true })
          : page.locator(`[data-message-id="${saved.id}"]`);
      const secret = bubble.locator("[data-roleplay-whisper]").filter({ hasText: "Whisper to Bob" });
      const personal = bubble.locator("[data-roleplay-whisper]").filter({ hasText: "Whisper to Mari" });
      await expect(secret).toBeVisible();
      await expect(personal).toContainText("A silver door appears in your vision.");
      await expect(personal.getByRole("button", { name: "Edit whisper", exact: true })).toBeVisible();
      await expect(secret.getByRole("button", { name: "Edit whisper", exact: true })).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText("The hidden key is beneath the blue vase.");
      await expect(secret.getByRole("button")).toHaveAccessibleDescription("Whisper to Bob");
      await expect(secret.getByRole("button")).not.toHaveAttribute("aria-controls", /.+/u);
      await page.screenshot({ path: info.outputPath("whisper-concealed.png"), animations: "disabled" });
      await secret.getByRole("button", { name: "Reveal a secret", exact: true }).click();
      await expect(secret).toContainText("The hidden key is beneath the blue vase.");
      await expect(secret.getByRole("button", { name: "Hide the secret", exact: true })).toHaveAttribute(
        "aria-expanded",
        "true",
      );
      expect(
        await secret
          .getByRole("button", { name: "Hide the secret", exact: true })
          .evaluate((button) => document.getElementById(button.getAttribute("aria-controls") ?? "")?.textContent),
      ).toBe("The hidden key is beneath the blue vase.");
      const order = await secret.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element.closest('[data-message-id], [role="region"]')!);
        range.setEndBefore(element);
        const before = range.toString();
        range.selectNodeContents(element.closest('[data-message-id], [role="region"]')!);
        range.setStartAfter(element);
        return { before, after: range.toString() };
      });
      expect(order.before).toContain("Before the secret.");
      expect(order.after).toContain("Between the secrets.");
      const bounds = await secret.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
      await page.screenshot({ path: info.outputPath("whisper-revealed.png"), animations: "disabled" });
      expect(await preview(alice.id)).not.toContain("The hidden key is beneath the blue vase.");
      expect(await preview(alice.id)).not.toContain("A silver door appears in your vision.");
      expect(await preview(bob.id)).toContain("The hidden key is beneath the blue vase.");
      expect(await preview(bob.id)).not.toContain("A silver door appears in your vision.");
      expect(await preview(narrator.id)).toContain("A silver door appears in your vision.");
      const editor = page.locator('[data-component="ExpandedTextarea"]');
      const whisperText = editor.getByRole("textbox", { name: "Edit whisper", exact: true });
      await secret.getByRole("button", { name: "Edit whisper", exact: true }).click();
      await expect(whisperText).toHaveValue("The hidden key is beneath the blue vase.");
      await whisperText.fill("Discard this correction.");
      await editor.getByRole("button", { name: "Cancel", exact: true }).last().click();
      await expect(editor).toHaveCount(0);
      await expect(secret).toContainText("The hidden key is beneath the blue vase.");
      await secret.getByRole("button", { name: "Edit whisper", exact: true }).click();
      await whisperText.fill("   ");
      // #7196: an empty whisper can be saved, which removes it (checked on the only-secret message below).
      await expect(whisperText).toHaveAttribute("placeholder", "Leave this empty and save to remove the whisper.");
      await expect(editor.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
      const corrected = "The corrected key is beneath the green vase.\nKeep it private.";
      await whisperText.fill(corrected);
      await page.route(
        `**/api/chats/${chat.id}/messages/${saved.id}/extra*`,
        (route) => route.fulfill({ status: 503, json: { error: "Fixture save failure" } }),
        { times: 1 },
      );
      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await expect(editor.getByRole("alert")).toHaveText("Could not save this change. Please try again.");
      await expect(whisperText).toHaveValue(corrected);
      await page.screenshot({ path: info.outputPath("whisper-edit-retry.png"), animations: "disabled" });
      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await expect(editor).toHaveCount(0);
      await expect(secret).toContainText(corrected);
      await expect(secret).not.toContainText("The hidden key is beneath the blue vase.");
      await expect(personal).toContainText("A silver door appears in your vision.");
      await secret.getByRole("button", { name: "Hide the secret", exact: true }).click();
      await expect(secret).not.toContainText(corrected);
      await reload();
      await expect(secret).not.toContainText(corrected);
      await secret.getByRole("button", { name: "Reveal a secret", exact: true }).click();
      await expect(secret).toContainText(corrected);
      const bobPrompt = await preview(bob.id);
      expect(bobPrompt).toContain(corrected);
      expect(bobPrompt).not.toContain("The hidden key is beneath the blue vase.");
      expect(await preview(alice.id)).not.toContain(corrected);
      expect(await preview(narrator.id)).toContain(corrected);
      await page.screenshot({ path: info.outputPath("whisper-edited-reloaded.png"), animations: "disabled" });
      output = '[whisper: character="Bob" text="A secret without public narration."]';
      const only = await generate();
      await reload();
      const onlySecret =
        presentation === "visual-novel"
          ? page.getByRole("region", { name: "Current paragraph", exact: true }).locator("[data-roleplay-whisper]")
          : page.locator(`[data-message-id="${only.id}"] [data-roleplay-whisper]`);
      await expect(onlySecret).toBeVisible();
      await onlySecret.getByRole("button", { name: "Reveal a secret", exact: true }).click();
      await expect(onlySecret).toContainText("A secret without public narration.");
      expect(await preview(bob.id)).toContain("A secret without public narration.");
      await onlySecret.getByRole("button", { name: "Edit whisper", exact: true }).click();
      await whisperText.fill("");
      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await expect(editor).toHaveCount(0);
      await expect(onlySecret).toHaveCount(0);
      await expect(page.locator("body")).not.toContainText("A secret without public narration.");
      expect(await preview(bob.id)).not.toContain("A secret without public narration.");
      if (presentation === "visual-novel") {
        output =
          'First paragraph.\n\n[whisper: character="Bob" text="A secret between paragraphs."]\n\nSecond paragraph.';
        const between = await generate();
        // Imported or edited command records may retain an offset inside the blank-line separator.
        const activity = extra(between.extra).roleplayCommandActivity;
        const offset = "First paragraph.\n".length;
        await patch(`/api/chats/${chat.id}/messages/${between.id}/extra`, {
          roleplayCommandActivity: activity.map((item: Record<string, unknown>) => ({
            ...item,
            contentOffset: offset,
            contentAnchor: between.content.slice(0, offset),
          })),
        });
        // Apply the offset before reloading so this fixture needs only one navigation.
        await reload();
        const paragraph = page.getByRole("region", { name: "Current paragraph", exact: true });
        const previous = page.getByRole("button", { name: "Previous paragraph", exact: true });
        if (await previous.isEnabled()) await previous.click();
        await expect(paragraph).toContainText("First paragraph.");
        await expect(paragraph.locator("[data-roleplay-whisper]")).toHaveCount(1);
        await paragraph.getByRole("button", { name: "Reveal a secret", exact: true }).click();
        await expect(paragraph).toContainText("A secret between paragraphs.");
        await paragraph.getByRole("button", { name: "Edit whisper", exact: true }).click();
        await whisperText.fill("Keep this unfinished correction.");
        await page.clock.install();
        await page.evaluate(async () => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState().setRoleplayVnAutoPlayDelay(200);
          useUIStore.getState().setRoleplayVnAutoPlay(true);
        });
        await page.route(
          `**/api/chats/${chat.id}/messages/${between.id}/extra*`,
          (route) => route.fulfill({ status: 503, json: { error: "Fixture save failure" } }),
          { times: 1 },
        );
        await editor.getByRole("button", { name: "Save", exact: true }).click();
        await expect(editor.getByRole("alert")).toHaveText("Could not save this change. Please try again.");
        await page.clock.runFor(500);
        await expect(whisperText).toHaveValue("Keep this unfinished correction.");
        await expect(paragraph).toContainText("First paragraph.");
        await editor.getByRole("button", { name: "Cancel", exact: true }).last().click();
        await expect(editor).toHaveCount(0);
        await page.clock.runFor(500);
        await expect(paragraph).toContainText("Second paragraph.");
        await expect(paragraph.locator("[data-roleplay-whisper]")).toHaveCount(0);
        await page.evaluate(async () => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState().setRoleplayVnAutoPlay(false);
        });
      }
      expect(errors).toEqual([]);
    } finally {
      await fixture.cleanup();
      provider.closeAllConnections();
      await new Promise<void>((resolve) => provider.close(() => resolve()));
    }
  });
}

test("Roleplay masks stay unseen when Hidden, open as spoilers, and are edited from the message menu", async ({
  page,
  request,
}, info) => {
  test.setTimeout(120_000);
  const fixture = await createFixture(request, "http://127.0.0.1:9/v1", ["Alice", "Bob", "Narrator"]);
  const { chat, characters } = fixture;
  const [alice, bob, narrator] = characters;
  const patch = async (path: string, data: unknown) => {
    const response = await request.patch(path, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
    return response.json();
  };
  const preview = async (forCharacterId: string) => {
    const response = await request.post("/api/generate/dryRun", {
      data: { chatId: chat.id, forCharacterId, returnPrompt: true },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return contentOf((await response.json()).prompt);
  };
  try {
    await patch(`/api/chats/${chat.id}/metadata`, {
      roleplayCommandsEnabled: true,
      roleplayCommandNarratorId: narrator.id,
    });
    await openChat(page, chat.id, {
      trackerPanelEnabled: false,
      trackerPanelOpen: false,
      messageActionPins: DEFAULT_MESSAGE_ACTION_PINS,
    });
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const header = page
      .locator('[data-chat-settings-section="roleplay-agents"] [role="button"][aria-expanded]')
      .first();
    if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
    const commands = page.locator("[data-roleplay-commands]");
    await commands.getByRole("button", { name: "Expand Commands", exact: true }).click();
    await expect(commands.getByRole("switch", { name: /^Masks\b/u })).not.toBeChecked();
    await commands
      .locator("label")
      .filter({ hasText: /^Masks$/u })
      .click();
    const display = commands.getByRole("combobox", { name: "Masked phrases" });
    await expect(display).toHaveAttribute("data-value", "hidden");
    await expect(display).toHaveAccessibleDescription(/^Nothing marks a masked phrase\./u);
    await expect(commands.getByRole("combobox", { name: "Who can use masks" })).toBeVisible();
    await display.scrollIntoViewIfNeeded();
    await page.screenshot({ path: info.outputPath("mask-settings.png"), animations: "disabled" });

    const plain = await (
      await request.post(`/api/chats/${chat.id}/messages`, {
        data: { role: "assistant", characterId: bob.id, content: "Nobody else is here." },
      })
    ).json();
    const reply = await (
      await request.post(`/api/chats/${chat.id}/messages`, {
        data: { role: "assistant", characterId: alice.id, content: "Rain falls." },
      })
    ).json();
    await patch(`/api/chats/${chat.id}/messages/${reply.id}`, {
      content:
        'Rain falls. "You know [mask: show="the man in a green sweater" truth="Joe Smith, her brother"]," she says, and lifts [mask: show="a *small* box" truth="A bomb"].\n\nThen she leaves.',
    });
    await waitForPageFetchesToSettle(page).catch(() => undefined);
    await page.reload();
    const message = page.locator(`[data-message-id="${reply.id}"]`);
    const prose = message.locator(".mari-message-content").first();
    await expect(prose).toContainText('"You know the man in a green sweater," she says, and lifts a small box.');
    await expect(page.locator("[data-roleplay-mask]")).toHaveCount(0);
    await expect(page.locator("[data-roleplay-command], [data-roleplay-command-group]")).toHaveCount(0);
    for (const secret of ["Joe Smith", "A bomb"]) await expect(page.locator("body")).not.toContainText(secret);
    await page.screenshot({ path: info.outputPath("mask-hidden.png"), animations: "disabled" });

    // The entry stands in every message's menu and tells nothing before it opens.
    const openMasks = async (id: string) => {
      const target = page.locator(`[data-message-id="${id}"]`);
      await showMessageActions(target);
      await target.getByRole("button", { name: "More actions", exact: true }).click();
      const entry = page.getByRole("button", { name: "Masks", exact: true });
      await expect(entry).toHaveText("Masks");
      await entry.click();
      const dialog = page.getByRole("dialog", { name: "Masks", exact: true });
      await expect(dialog).toBeVisible();
      return dialog;
    };
    const none = await openMasks(plain.id);
    await expect(none).toContainText("This message has no masks.");
    await page.keyboard.press("Escape");
    await expect(none).toHaveCount(0);
    const dialog = await openMasks(reply.id);
    const man = dialog.getByRole("region", { name: "the man in a green sweater", exact: true });
    await expect(man.getByRole("textbox", { name: "Truth", exact: true })).toHaveValue("Joe Smith, her brother");
    // Alice wrote it and the narrator always knows, so only Bob can be told.
    await expect(man.getByRole("switch")).toHaveCount(1);
    await expect(man.getByRole("switch", { name: "Bob", exact: true })).not.toBeChecked();
    expect(await preview(bob.id)).not.toContain("Joe Smith");
    await man.locator("label").filter({ hasText: /^Bob$/u }).click();
    await expect(man.getByRole("switch", { name: "Bob", exact: true })).toBeChecked();
    await expect.poll(() => preview(bob.id)).toContain('truth="Joe Smith, her brother"');
    expect(await preview(bob.id)).not.toContain("A bomb");
    await page.screenshot({ path: info.outputPath("mask-dialog.png"), animations: "disabled" });
    const truth = man.getByRole("textbox", { name: "Truth", exact: true });
    await truth.fill("Joe Smith, her husband");
    await page.route(
      `**/api/chats/${chat.id}/messages/${reply.id}/extra*`,
      (route) => route.fulfill({ status: 503, json: { error: "Fixture save failure" } }),
      { times: 1 },
    );
    await man.getByRole("button", { name: "Save", exact: true }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Could not save this change. Please try again.");
    await expect(truth).toHaveValue("Joe Smith, her husband");
    await man.getByRole("button", { name: "Save", exact: true }).click();
    await expect.poll(() => preview(narrator.id)).toContain("Joe Smith, her husband");
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);

    // Spoiler: the phrase is part of its sentence, reached by keyboard, and opens its truth.
    await patch(`/api/chats/${chat.id}/metadata`, { roleplayMaskDisplay: "spoiler" });
    await page.reload();
    await expect(prose).toContainText('"You know the man in a green sweater," she says, and lifts a small box.');
    const phrase = message.getByRole("button", { name: "the man in a green sweater", exact: true });
    await expect(phrase).toHaveAccessibleDescription("Masked phrase. Show the truth");
    await expect(phrase).toHaveText("the man in a green sweater");
    await expect(message.locator("p").filter({ has: page.locator("[data-roleplay-mask]") })).toHaveCount(1);
    await expect(page.locator("body")).not.toContainText("Joe Smith");
    if (await page.evaluate(() => matchMedia("(pointer: coarse)").matches))
      expect((await phrase.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await phrase.focus();
    await page.screenshot({ path: info.outputPath("mask-spoiler.png"), animations: "disabled" });
    await page.keyboard.press("Enter");
    const popover = page.getByRole("dialog", { name: "Truth", exact: true });
    await expect(popover).toContainText("Joe Smith, her husband");
    await expect(popover.getByRole("button", { name: "Edit", exact: true })).toBeFocused();
    await page.screenshot({ path: info.outputPath("mask-spoiler-open.png"), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(popover).toHaveCount(0);
    await expect(phrase).toBeFocused();
    const box = message.getByRole("button", { name: "a small box", exact: true });
    await expect(box.locator("em")).toHaveText("small");
    await box.click();
    await expect(popover).toContainText("A bomb");
    await popover.getByRole("button", { name: "Edit", exact: true }).click();
    const boxCard = dialog.getByRole("region", { name: "a small box", exact: true });
    await expect(boxCard.getByRole("textbox", { name: "Truth", exact: true })).toBeFocused();
    await boxCard.getByRole("button", { name: "Remove", exact: true }).click();
    await page
      .getByRole("alertdialog")
      .or(page.getByRole("dialog", { name: "Remove this mask?" }))
      .getByRole("button", { name: "Remove", exact: true })
      .click();
    await expect(boxCard).toHaveCount(0);
    await expect(man).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(prose).toContainText("and lifts a small box.");
    await expect(message.locator("[data-roleplay-mask]")).toHaveCount(1);
    expect(await preview(narrator.id)).not.toContain("A bomb");
    expect(await preview(narrator.id)).toContain("Joe Smith, her husband");

    // A phrase over two paragraphs is marked in each, and Visual novel shows only the current one's part.
    await patch(`/api/chats/${chat.id}/messages/${reply.id}`, {
      content: 'He is [mask: show="a stranger.\n\nNobody knows him" truth="The king"], it seems.',
    });
    await patch(`/api/chats/${chat.id}/metadata`, { roleplayDisplayStyle: "visual-novel" });
    await page.reload();
    const paragraph = page.getByRole("region", { name: "Current paragraph" });
    const marked = paragraph.locator("[data-roleplay-mask]");
    await expect(marked).toHaveText("Nobody knows him");
    await expect(paragraph).toContainText("Nobody knows him, it seems.");
    await page.getByRole("button", { name: "Previous paragraph", exact: true }).click();
    await expect(marked).toHaveText("a stranger.");
    await expect(marked).toHaveAccessibleName("a stranger.");
    await expect(paragraph).toContainText("He is a stranger.");
    await expect(paragraph).not.toContainText("Nobody");
    await page.screenshot({ path: info.outputPath("mask-vn.png"), animations: "disabled" });
    await patch(`/api/chats/${chat.id}/metadata`, { roleplayDisplayStyle: "classic" });
    await page.reload();
    await expect(message.locator("[data-roleplay-mask]")).toHaveText(["a stranger.", "Nobody knows him"]);
    // A phrase with a macro or HTML reads as it does unmarked.
    await patch(`/api/chats/${chat.id}/messages/${reply.id}`, {
      content:
        '[mask: show="{{char}}" truth="The queen"] opens [mask: show="<em>a small</em> box" truth="A bomb"] at dawn.',
    });
    await page.reload();
    await expect(message.locator("[data-roleplay-mask]")).toHaveText([/^Alice$/u, /^a small box$/u]);
    await expect(message.locator("[data-roleplay-mask] em")).toHaveText("a small");
    await expect(prose).toContainText("Alice opens a small box at dawn.");
    await expect(message.locator("[data-roleplay-mask]").last()).toHaveAccessibleName("a small box");
  } finally {
    await fixture.cleanup();
  }
});

test("Roleplay users send and edit private whispers and notes in Manual group chats", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  const fixture = await createFixture(request, "http://127.0.0.1:9/v1", ["Alice", "Bob", "Narrator"]);
  const { chat, characters } = fixture;
  const [alice, bob, narrator] = characters;
  const preview = async (forCharacterId: string) => {
    const response = await request.post("/api/generate/dryRun", {
      data: { chatId: chat.id, forCharacterId, returnPrompt: true },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return contentOf((await response.json()).prompt);
  };
  try {
    const personaResponse = await request.post("/api/characters/personas", { data: { name: "Mari" } });
    expect(personaResponse.ok()).toBeTruthy();
    const persona = await personaResponse.json();
    fixture.resources.push(`/api/characters/personas/${persona.id}`);
    expect((await request.patch(`/api/chats/${chat.id}`, { data: { personaId: persona.id } })).ok()).toBeTruthy();
    const metadata = await request.patch(`/api/chats/${chat.id}/metadata`, {
      data: {
        roleplayCommandsEnabled: true,
        roleplayCommandToggles: { whisper: true, notes: true },
        roleplayWhisperAudience: "narrator",
        roleplayCommandNarratorId: narrator.id,
      },
    });
    expect(metadata.ok(), await metadata.text()).toBeTruthy();
    await openChat(page, chat.id, {
      theme: "light",
      trackerPanelEnabled: false,
      trackerPanelOpen: false,
    });
    await page
      .locator("textarea[data-chat-composer]")
      .fill(
        'I greet the room. [whisper: character="Bob", text="USER_WHISPER: meet at the gate."] [notes: content="USER_NOTE: keep the map hidden."]',
      );
    const sent = page.waitForResponse(
      (response) => response.url().endsWith(`/api/chats/${chat.id}/messages`) && response.request().method() === "POST",
    );
    await page.locator(".mari-chat-send-btn").click();
    const sentResponse = await sent;
    expect(sentResponse.ok(), await sentResponse.text()).toBeTruthy();
    const saved = await sentResponse.json();
    expect(saved.content.trim()).toBe("I greet the room.");
    expect(extra(saved.extra).roleplayCommandActivity).toHaveLength(2);
    const bubble = page.locator(`[data-message-id="${saved.id}"]`);
    const whisper = bubble.locator("[data-roleplay-whisper]");
    await expect(whisper).toContainText("USER_WHISPER: meet at the gate.");
    await expect(whisper.getByRole("button", { name: "Reveal a secret", exact: true })).toHaveCount(0);
    await whisper.getByRole("button", { name: "Edit whisper", exact: true }).click();
    const editor = page.locator('[data-component="ExpandedTextarea"]');
    await editor
      .getByRole("textbox", { name: "Edit whisper", exact: true })
      .fill("USER_WHISPER_EDITED: meet at the bridge.");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor).toBeHidden();
    await expect(whisper).toContainText("USER_WHISPER_EDITED: meet at the bridge.");
    const note = bubble.locator('[data-roleplay-command="notes"]');
    await note.getByRole("button", { name: "Mari used notes command!", exact: true }).click();
    await expect(note).toContainText("USER_NOTE: keep the map hidden.");
    await note.getByRole("button", { name: "Edit", exact: true }).click();
    await editor.locator("textarea").fill("USER_NOTE_EDITED: the map is in my coat.");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor).toBeHidden();
    await expect(note).toContainText("USER_NOTE_EDITED: the map is in my coat.");
    await page.screenshot({ path: info.outputPath("user-private-commands.png"), animations: "disabled" });
    const bobPrompt = await preview(bob.id);
    expect(bobPrompt).toContain("USER_WHISPER_EDITED");
    expect(bobPrompt).not.toContain("USER_NOTE");
    expect(await preview(alice.id)).not.toMatch(/USER_WHISPER|USER_NOTE/u);
    const narratorPrompt = await preview(narrator.id);
    expect(narratorPrompt).toContain("USER_WHISPER_EDITED");
    expect(narratorPrompt).toContain("USER_NOTE_EDITED");
    expect(narratorPrompt).not.toContain("USER_WHISPER: meet");
    expect(narratorPrompt).not.toContain("USER_NOTE: keep");
    await page.reload();
    await expect(whisper).toContainText("USER_WHISPER_EDITED");
    await note.getByRole("button", { name: "Mari used notes command!", exact: true }).click();
    await expect(note).toContainText("USER_NOTE_EDITED");
    await note.getByRole("button", { name: "Delete", exact: true }).click();
    await waitForPickerWindow(page.getByRole("dialog"));
    await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
    await expect.poll(() => preview(narrator.id)).not.toContain("USER_NOTE");
    expect(await preview(bob.id)).toContain("USER_WHISPER_EDITED");

    // A whisper typed while editing the narrator's reply becomes a whisper, quotes and line breaks included.
    const narrated = await request.post(`/api/chats/${chat.id}/messages`, {
      data: { role: "assistant", characterId: narrator.id, content: "The fog rolls in." },
    });
    expect(narrated.ok(), await narrated.text()).toBeTruthy();
    const narratorBubble = page.locator(`[data-message-id="${(await narrated.json()).id}"]`);
    await page.reload();
    await showMessageActions(narratorBubble);
    await narratorBubble.getByRole("button", { name: "Edit", exact: true }).click();
    await narratorBubble
      .locator("textarea[data-chat-message-editor]")
      .fill(
        'The fog lifts. [whisper: character="Bob" text=""NARRATOR_WHISPER," a voice breathes.\nOnly you hear it."] The bells ring.',
      );
    await narratorBubble.getByRole("button", { name: "Save edit", exact: true }).click();
    await expect(narratorBubble.locator("textarea[data-chat-message-editor]")).toHaveCount(0);
    const narratorWhisper = narratorBubble.locator("[data-roleplay-whisper]").filter({ hasText: "Whisper to Bob" });
    await expect(narratorWhisper).toBeVisible();
    await expect(narratorBubble).not.toContainText("[whisper:");
    await expect(narratorBubble).toContainText("The bells ring.");
    await narratorWhisper.getByRole("button", { name: "Reveal a secret", exact: true }).click();
    await expect(narratorWhisper).toContainText('"NARRATOR_WHISPER," a voice breathes.');
    expect(await preview(bob.id)).toContain("NARRATOR_WHISPER");
    expect(await preview(alice.id)).not.toContain("NARRATOR_WHISPER");
    const sendPrivateCommand = async (content: string) => {
      await page.locator("textarea[data-chat-composer]").fill(content);
      const response = page.waitForResponse(
        (result) => result.url().endsWith(`/api/chats/${chat.id}/messages`) && result.request().method() === "POST",
      );
      await page.locator(".mari-chat-send-btn").click();
      const savedResponse = await response;
      expect(savedResponse.ok()).toBeTruthy();
      const savedMessage = await savedResponse.json();
      expect(savedMessage.content.trim()).toBe("");
      return page.locator(`[data-message-id="${savedMessage.id}"]`);
    };
    const onlyWhisper = await sendPrivateCommand('[whisper: character="Bob", text="ONLY_WHISPER_SECRET"]');
    await expect(onlyWhisper.locator("[data-roleplay-whisper]")).toContainText("ONLY_WHISPER_SECRET");
    await expect(onlyWhisper.getByRole("button", { name: "Edit whisper", exact: true })).toBeVisible();
    expect(await preview(bob.id)).toContain("ONLY_WHISPER_SECRET");
    expect(await preview(alice.id)).not.toContain("ONLY_WHISPER_SECRET");
    const onlyNote = await sendPrivateCommand('[notes: content="ONLY_NOTE_SECRET"]');
    await onlyNote.getByRole("button", { name: "Mari used notes command!", exact: true }).click();
    await expect(onlyNote.locator('[data-roleplay-command="notes"]')).toContainText("ONLY_NOTE_SECRET");
    expect(await preview(narrator.id)).toContain("ONLY_NOTE_SECRET");
    expect(await preview(bob.id)).not.toContain("ONLY_NOTE_SECRET");
    const malformed = await sendPrivateCommand('[whisper: character="Bob", text="UNFINISHED_PRIVATE_SECRET');
    // #7412: a failed private command has lost its place in the message, so its notice starts open.
    await expect(malformed.getByRole("button", { name: "Mari used whisper command!", exact: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(malformed).toContainText(
      "This private command could not be read. Your original text is preserved below.",
    );
    await expect(malformed).toContainText("UNFINISHED_PRIVATE_SECRET");
    for (const character of characters) expect(await preview(character.id)).not.toContain("UNFINISHED_PRIVATE_SECRET");
    for (const invalid of [
      { enabled: true, target: "Unknown", reason: "Whispers need one unambiguous character in this chat." },
      { enabled: false, target: "Bob", reason: "This command is disabled in this chat." },
    ]) {
      const changed = await request.patch(`/api/chats/${chat.id}/metadata`, {
        data: { roleplayCommandsEnabled: invalid.enabled },
      });
      expect(changed.ok()).toBeTruthy();
      const rejected = await sendPrivateCommand(`[whisper: character="${invalid.target}", text="REJECTED_SECRET"]`);
      const failedWhisper = rejected.locator('[data-roleplay-command="whisper"]');
      // #7412: a rejected private command's notice starts open too.
      await expect(
        failedWhisper.getByRole("button", { name: "Mari used whisper command!", exact: true }),
      ).toHaveAttribute("aria-expanded", "true");
      await expect(failedWhisper).toContainText(invalid.reason);
      await expect(failedWhisper).toContainText("REJECTED_SECRET");
      for (const character of characters) expect(await preview(character.id)).not.toContain("REJECTED_SECRET");
    }
  } finally {
    await fixture.cleanup();
  }
});

test("Roleplay continue streams inside the last reply while an empty send creates a new message", async ({
  page,
  request,
}, info) => {
  test.setTimeout(90_000);
  let finishResponse: (() => void) | undefined;
  let turn = 0;
  const provider = createServer(async (incoming, response) => {
    incoming.resume();
    if (incoming.method !== "POST") {
      response.writeHead(404).end();
      return;
    }
    turn++;
    response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
    response.write(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: `Continuation ${turn}.` }, finish_reason: null }] })}\n\n`,
    );
    finishResponse = () =>
      response.end(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
      );
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture did not bind");
  const fixture = await createFixture(request, `http://127.0.0.1:${address.port}/v1`, ["Alice"]);
  try {
    await request.patch(`/api/chats/${fixture.chat.id}/metadata`, { data: { groupResponseOrder: "sequential" } });
    const otherResponse = await request.post("/api/chats", { data: { name: "Other scene", mode: "roleplay" } });
    expect(otherResponse.ok(), await otherResponse.text()).toBeTruthy();
    const otherChat = await otherResponse.json();
    fixture.resources.unshift(`/api/chats/${otherChat.id}`);
    const seeded = await request.post(`/api/chats/${fixture.chat.id}/messages`, {
      data: { role: "assistant", characterId: fixture.characters[0].id, content: "The original reply." },
    });
    expect(seeded.ok(), await seeded.text()).toBeTruthy();
    const original = await seeded.json();
    const rows = async () => (await (await request.get(`/api/chats/${fixture.chat.id}/messages`)).json()) as any[];
    await openChat(page, fixture.chat.id, { enterToSendRP: true, continueAddsNewline: true });
    const bubble = page.locator(`[data-message-id="${original.id}"]`);
    for (const command of ["/continue", "/cont", ""]) {
      const before = await rows();
      if (command === "/cont")
        await page.evaluate(async () => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.setState({ continueAddsNewline: false });
        });
      await page.locator("textarea[data-chat-composer]").fill(command);
      const outgoing = page.waitForRequest(
        (request) => request.url().endsWith("/api/generate") && request.method() === "POST",
      );
      await page.locator(".mari-chat-send-btn").click();
      const payload = (await outgoing).postDataJSON();
      expect(payload.continueMessageId ?? null).toBe(command ? original.id : null);
      await expect.poll(() => Boolean(finishResponse)).toBe(true);
      await expect(page.locator("body")).toContainText(`Continuation ${turn}.`, { timeout: 20_000 });
      if (command) {
        await page.screenshot({ path: info.outputPath(`continue-live-${turn}.png`), animations: "disabled" });
        await expect(bubble).toContainText("The original reply.");
        await expect(bubble).toContainText(`Continuation ${turn}.`);
        await expect(page.locator("[data-message-id]")).toHaveCount(before.length);
        if (command === "/continue") {
          const switchChat = (id: string) =>
            page.evaluate(async (chatId) => {
              const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
              useChatStore.getState().setActiveChatId(chatId);
            }, id);
          await switchChat(otherChat.id);
          await expect(bubble).toHaveCount(0);
          await switchChat(fixture.chat.id);
          await expect(bubble).toContainText("The original reply.");
          await expect(bubble).toContainText(`Continuation ${turn}.`);
        }
      } else {
        await expect(bubble).not.toContainText(`Continuation ${turn}.`);
      }
      await page.screenshot({
        path: info.outputPath(command ? `continue-${turn}.png` : "empty-send.png"),
        animations: "disabled",
      });
      finishResponse!();
      finishResponse = undefined;
      await expect
        .poll(async () => (await rows()).map((row) => row.content).join("\n"))
        .toContain(`Continuation ${turn}.`);
      await expect
        .poll(() =>
          page.evaluate(async () => {
            const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
            return useChatStore.getState().isStreaming;
          }),
        )
        .toBe(false);
      const after = await rows();
      expect(after).toHaveLength(before.length + (command ? 0 : 1));
      expect(after.find((row) => row.id === original.id).content).toBe(
        command
          ? `${before.find((row) => row.id === original.id).content}${command === "/continue" ? "\n\n" : ""}Continuation ${turn}.`
          : before.find((row) => row.id === original.id).content,
      );
    }
    await page.reload();
    await expect(bubble).toContainText("The original reply.");
    await expect(bubble).toContainText("Continuation 2.");
    await expect(bubble).not.toContainText("Continuation 3.");
    await expect(page.locator("[data-message-id]")).toHaveCount(3);

    // Replay the editor's full-message SSE contract without invoking a downloadable agent.
    const latest = (await rows()).at(-1)!;
    const rewritten = `${latest.content} Edited continuation.`;
    await page.route(
      "**/api/generate",
      async (route) => {
        expect(route.request().postDataJSON().continueMessageId).toBe(latest.id);
        const saved = await request.patch(`/api/chats/${fixture.chat.id}/messages/${latest.id}`, {
          data: { content: rewritten },
        });
        expect(saved.ok(), await saved.text()).toBeTruthy();
        await route.fulfill({
          contentType: "text/event-stream",
          body: [
            { type: "token", data: "Draft continuation." },
            {
              type: "message_saved",
              data: {
                ...latest,
                content: `${latest.content} Draft continuation.`,
                extra: { postProcessingPending: { agentType: "text-rewrite" } },
              },
            },
            { type: "text_rewrite", data: { editedText: rewritten, agentType: "text-rewrite" } },
            { type: "done", data: {} },
          ]
            .map((event) => `data: ${JSON.stringify(event)}\n\n`)
            .join(""),
        });
      },
      { times: 1 },
    );
    await page.locator("textarea[data-chat-composer]").fill("/continue");
    await page.locator(".mari-chat-send-btn").click();
    const editedBubble = page.locator(`[data-message-id="${latest.id}"]`);
    await expect(editedBubble).toContainText(rewritten);
    await expect(editedBubble).not.toContainText("Draft continuation.");
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
          return useChatStore.getState().continuationStreams.size;
        }),
      )
      .toBe(0);
    expect((await editedBubble.innerText()).split(latest.content)).toHaveLength(2);
    expect(await rows()).toHaveLength(3);
  } finally {
    finishResponse?.();
    await request.post("/api/generate/abort", { data: { chatId: fixture.chat.id } });
    await fixture.cleanup();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});

test("Roleplay command settings stay interactive during slow saves and preserve rapid changes", async ({
  page,
  request,
}, testInfo) => {
  const fixture = await createFixture(request, "http://127.0.0.1:9/v1", ["Alice", "Narrator"]);
  const { chat, characters } = fixture;
  let releaseSave!: () => void;
  const pendingSave = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  const patches: any[] = [];
  try {
    await openChat(page, chat.id);
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const section = page.locator('[data-chat-settings-section="roleplay-agents"]');
    const header = section.locator('[role="button"][aria-expanded]').first();
    if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
    const commands = page.locator("[data-roleplay-commands]");
    await commands.getByRole("button", { name: "Expand Commands", exact: true }).click();
    await page.route(`**/api/chats/${chat.id}/metadata`, async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      patches.push(route.request().postDataJSON());
      if (patches.length === 1) await pendingSave;
      await route.continue();
    });
    const toggle = async (label: string) => {
      await commands
        .locator("label")
        .filter({ hasText: new RegExp(`^${label}$`, "u") })
        .click();
    };
    const started = Date.now();
    await toggle("Commands");
    const documents = commands.getByRole("switch", { name: /^Documents\b/u });
    await expect(documents).toBeVisible();
    await expect.poll(() => patches.length).toBe(1);
    await testInfo.attach("pending-save-controls", {
      body: JSON.stringify({
        elapsedMs: Date.now() - started,
        networkSavePending: true,
        documentsDisabled: await documents.isDisabled(),
      }),
      contentType: "application/json",
    });
    await page.screenshot({ path: testInfo.outputPath("pending-save.png"), animations: "disabled" });
    await expect(documents).toBeEnabled({ timeout: 300 });
    for (const label of ["Documents", "Personal notes", "Rolls", "Personal notes", "Personal notes"]) {
      await toggle(label);
    }
    const audience = commands.getByRole("combobox", { name: "Who can create documents", exact: true });
    await expect(audience).toHaveAttribute("data-value", "all");
    await chooseOption(page, audience, "Narrator");
    await expect(audience).toHaveAccessibleDescription("Choose a narrator character below to allow this command.");
    await chooseOption(page, commands.getByRole("combobox", { name: /^Narrator character/u }), "Narrator");
    await expect(audience).not.toHaveAttribute("aria-describedby");
    await expect(documents).toBeChecked();
    await expect(commands.getByRole("switch", { name: /^Personal notes\b/u })).toBeChecked();
    expect(patches).toHaveLength(1);
    for (const theme of ["dark", "light"] as const) {
      await page.evaluate(async (theme) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.setState({ theme });
      }, theme);
      await audience.scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath(`command-settings-${theme}.png`), animations: "disabled" });
    }
    const bounds = await commands.boundingBox();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
    releaseSave();
    const stored = async () => extra((await (await request.get(`/api/chats/${chat.id}`)).json()).metadata);
    await expect.poll(stored).toMatchObject({
      roleplayCommandsEnabled: true,
      roleplayCommandToggles: { document: true, notes: true, roll: true },
      roleplayDocumentAudience: "narrator",
      roleplayCommandNarratorId: characters[1]!.id,
    });
    await page.unrouteAll({ behavior: "wait" });
    let failedSaves = 0;
    let releaseFailure!: () => void;
    const pendingFailure = new Promise<void>((resolve) => {
      releaseFailure = resolve;
    });
    await page.route(`**/api/chats/${chat.id}/metadata`, async (route) => {
      if (route.request().postDataJSON()?.roleplayCommandToggles) {
        failedSaves++;
        await pendingFailure;
        return route.fulfill({ status: 500, json: { error: "Synthetic save failure" } });
      }
      await route.continue();
    });
    try {
      await toggle("Personal notes");
      await expect.poll(() => failedSaves).toBe(1);
      await toggle("Documents");
      await chooseOption(page, commands.getByRole("combobox", { name: "Who can roll dice", exact: true }), "Narrator");
    } finally {
      releaseFailure();
    }
    await expect.poll(() => failedSaves).toBe(2);
    await expect(documents).toBeChecked();
    await expect(commands.getByRole("switch", { name: /^Personal notes\b/u })).toBeChecked();
    await expect.poll(stored).toMatchObject({
      roleplayRollAudience: "narrator",
      roleplayCommandToggles: { document: true, notes: true, roll: true },
    });
    await page.reload();
    await expect
      .poll(async () =>
        page.evaluate(async () => {
          const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
          return useChatStore.getState().activeChat?.metadata;
        }),
      )
      .toMatchObject({
        roleplayCommandToggles: { document: true, notes: true, roll: true },
        roleplayDocumentAudience: "narrator",
      });
  } finally {
    releaseSave();
    await page.unrouteAll({ behavior: "wait" });
    await fixture.cleanup();
  }
});

test("Roleplay commands default off, scope private notes, and follow swipes and branches", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(90_000);
  const requests: any[] = [];
  const sequence: string[] = [];
  let output =
    'She smiles. [notes: content="OFF_SECRET"] [document: title="Off document", content="Hidden while disabled"]';
  const provider = createServer(async (incoming, response) => {
    if (incoming.method !== "POST") {
      incoming.resume();
      response.writeHead(404).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    requests.push(JSON.parse(Buffer.concat(chunks).toString("utf8")));
    response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
    response.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: sequence.shift() ?? output }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture did not bind");
  const fixture = await createFixture(request, `http://127.0.0.1:${address.port}/v1`, ["Alice", "Bob", "Narrator"]);
  const { chat, characters } = fixture;
  const alice = characters[0]!.id,
    bob = characters[1]!.id,
    narrator = characters[2]!.id;
  const rows = async () => (await (await request.get(`/api/chats/${chat.id}/messages`)).json()) as any[];
  const generate = async (characterId: string, options = {}) => {
    const response = await request.post("/api/generate", {
      data: { chatId: chat.id, forCharacterId: characterId, ...options },
    });
    expect(response.ok()).toBeTruthy();
    expect(await response.text()).not.toContain("event: error\n");
    return (await rows()).filter((message) => message.role === "assistant").at(-1);
  };
  const preview = async (characterId: string, chatId = chat.id) => {
    const response = await request.post("/api/generate/dryRun", {
      data: { chatId, forCharacterId: characterId, returnPrompt: true },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    return contentOf((await response.json()).prompt);
  };
  try {
    const off = await generate(alice);
    expect(off.content).not.toContain("OFF_SECRET");
    expect(extra(off.extra).roleplayPrivateCommands).toBeNull();
    expect(extra(off.extra).roleplayCommandActivity).toEqual([]);
    expect(contentOf(requests.at(-1))).not.toContain("<commands>");
    await openChat(page, chat.id);
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const section = page.locator('[data-chat-settings-section="roleplay-agents"]');
    const header = section.locator('[role="button"][aria-expanded]').first();
    if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
    const commands = page.locator("[data-roleplay-commands]");
    await commands.getByRole("button", { name: "Expand Commands", exact: true }).click();
    await expect(commands.getByRole("switch", { name: /^Commands\b/u })).not.toBeChecked();
    await commands
      .locator("label")
      .filter({ hasText: /^Commands$/u })
      .click();
    for (const label of [
      "Illustrations",
      "Documents",
      "Sound cues",
      "Soundtrack",
      "Personal notes",
      "Reminders",
      "Rolls",
      "Combat",
      "Direct messages",
    ]) {
      await expect(commands.getByRole("switch", { name: new RegExp(`^${label}\\b`, "u") })).not.toBeChecked();
    }
    for (const label of ["Personal notes", "Reminders", "Documents"]) {
      await expect(commands.getByRole("switch", { name: new RegExp(`^${label}\\b`, "u") })).toBeEnabled();
      await commands
        .locator("label")
        .filter({ hasText: new RegExp(`^${label}$`, "u") })
        .click();
      await expect(commands.getByRole("switch", { name: new RegExp(`^${label}\\b`, "u") })).toBeChecked();
    }
    const narratorSelect = commands.getByRole("combobox", { name: /^Narrator character/u });
    await chooseOption(page, narratorSelect, "Narrator");
    await expect
      .poll(
        async () =>
          extra((await (await request.get(`/api/chats/${chat.id}`)).json()).metadata).roleplayCommandNarratorId,
      )
      .toBe(narrator);
    await expect(commands).not.toContainText("Scene Break");
    await expect(commands.getByRole("switch", { name: /^Combat\b/u })).toBeDisabled();
    await expect(commands.getByRole("switch", { name: /^Illustrations\b/u })).toBeDisabled();
    await commands
      .locator("label")
      .filter({ hasText: /^Rolls$/u })
      .click();
    const rollAudience = commands.getByRole("combobox", { name: "Who can roll dice", exact: true });
    await expect(rollAudience).toHaveAttribute("data-value", "all");
    await chooseOption(page, rollAudience, "Narrator");
    await expect
      .poll(
        async () => extra((await (await request.get(`/api/chats/${chat.id}`)).json()).metadata).roleplayRollAudience,
      )
      .toBe("narrator");
    await chooseOption(page, narratorSelect, "None");
    await expect(rollAudience).toHaveAccessibleName("Who can roll dice");
    await expect(rollAudience).toHaveAccessibleDescription("Choose a narrator character below to allow this command.");
    await chooseOption(page, narratorSelect, "Narrator");
    await expect(rollAudience).not.toHaveAttribute("aria-describedby");
    expect(await preview(alice)).not.toContain("roll_dice");
    expect(await preview(alice)).not.toContain("[roll:");
    expect(await preview(narrator)).toContain("[roll:");
    await testInfo.attach(`roleplay-commands-${testInfo.project.name}.png`, {
      body: await page.screenshot({ animations: "disabled", path: testInfo.outputPath("roleplay-commands.png") }),
      contentType: "image/png",
    });
    const bounds = await commands.boundingBox();
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);

    output =
      'She hands you a letter. [notes: content="ALICE_SECRET: I lied; the key is in my coat."] [memory: id="key", content="ALICE_REMINDER: retrieve it tonight"] [document: title="Invitation", kind="letter", content="Meet at dawn."]';
    const noteMessage = await generate(alice);
    expect(contentOf(requests.at(-1))).toContain("<commands>");
    expect(noteMessage.content).not.toContain("ALICE_SECRET");
    expect(extra(noteMessage.extra).roleplayCommandActivity).toHaveLength(3);
    const documentStyle = extra(noteMessage.extra).roleplayCommandActivity[2].documentStyle;
    expect([0, 1, 2]).toContain(documentStyle);
    await page.reload();
    const document = page.locator("[data-roleplay-command-results]");
    await expect(document.getByRole("article", { name: "Invitation", exact: true })).toContainText("Meet at dawn.");
    await expect(document.getByRole("article", { name: "Invitation", exact: true })).toHaveAttribute(
      "data-roleplay-document-style",
      String(documentStyle),
    );
    await document.getByRole("button", { name: "Alice used document command!", exact: true }).click();
    await expect(document).toContainText("Meet at dawn.");
    await testInfo.attach(`roleplay-document-${testInfo.project.name}.png`, {
      body: await page.screenshot({ animations: "disabled", path: testInfo.outputPath("roleplay-document.png") }),
      contentType: "image/png",
    });
    await expect(page.locator("body")).not.toContainText("ALICE_SECRET");
    await expect(page.locator("body")).not.toContainText("ALICE_REMINDER");

    output = "Bob watches the door.";
    await generate(bob);
    expect(contentOf(requests.at(-1))).not.toContain("ALICE_SECRET");
    expect(contentOf(requests.at(-1))).not.toContain("ALICE_REMINDER");
    expect(contentOf(requests.at(-1))).toContain("Meet at dawn.");
    output = 'A carriage passes outside. [document: title="Future letter" content="FUTURE_DOCUMENT"]';
    await generate(narrator);
    expect(contentOf(requests.at(-1))).toContain("ALICE_SECRET");
    expect(contentOf(requests.at(-1))).toContain("ALICE_REMINDER");
    expect(await preview(alice)).toContain("ALICE_SECRET");
    expect(await preview(bob)).not.toContain("ALICE_SECRET");
    expect(await preview(narrator)).toContain("ALICE_SECRET");

    output = 'She corrects her story. [notes: content="REPLACEMENT_SECRET"]';
    await generate(alice, { regenerateMessageId: noteMessage.id });
    // A regenerated turn cannot read notes created by itself or later messages.
    expect(contentOf(requests.at(-1))).not.toContain("ALICE_SECRET");
    expect(contentOf(requests.at(-1))).not.toContain("ALICE_REMINDER");
    expect(contentOf(requests.at(-1))).not.toContain("Meet at dawn.");
    expect(contentOf(requests.at(-1))).not.toContain("FUTURE_DOCUMENT");
    expect(
      extra((await rows()).find((message) => message.id === noteMessage.id).extra).roleplayCommandActivity,
    ).toHaveLength(1);
    expect(await preview(alice)).toContain("REPLACEMENT_SECRET");
    expect(await preview(alice)).not.toContain("ALICE_REMINDER");
    const switched = await request.put(`/api/chats/${chat.id}/messages/${noteMessage.id}/active-swipe`, {
      data: { index: 0 },
    });
    expect(switched.ok()).toBeTruthy();
    expect(await preview(alice)).toContain("ALICE_SECRET");
    expect(await preview(alice)).toContain("ALICE_REMINDER");
    const branch = await request.post(`/api/chats/${chat.id}/branch`, { data: { upToMessageId: noteMessage.id } });
    expect(branch.ok(), await branch.text()).toBeTruthy();
    const branched = await branch.json();
    fixture.resources.unshift(`/api/chats/${branched.id}`);
    expect(await preview(alice, branched.id)).toContain("ALICE_SECRET");
    output = '[notes: content="CONTINUED_SECRET"]';
    await generate(alice, { continueMessageId: noteMessage.id });
    expect(contentOf(requests.at(-1))).toContain("ALICE_SECRET");
    expect(contentOf(requests.at(-1))).toContain("Meet at dawn.");
    expect(contentOf(requests.at(-1))).not.toContain("FUTURE_DOCUMENT");
    expect(await preview(alice)).toContain("CONTINUED_SECRET");
    expect(await preview(alice)).toContain("ALICE_REMINDER");
    const continued = (await rows()).find((message) => message.id === noteMessage.id);
    expect(
      extra(continued.extra).roleplayCommandActivity.filter((item: any) => item.command.type === "document"),
    ).toHaveLength(1);
    expect(extra(continued.extra).hiddenFromUser).not.toBe(true);
    output = '[dismiss_notes] [dismiss_memory: id="key"]';
    const dismissed = await generate(alice);
    expect(extra(dismissed.extra).hiddenFromUser).not.toBe(true);
    expect(await preview(alice)).not.toContain("ALICE_SECRET");
    expect(await preview(alice)).not.toContain("ALICE_REMINDER");
    expect(await preview(alice)).not.toContain("CONTINUED_SECRET");
    expect(await preview(alice, branched.id)).toContain("ALICE_SECRET");
    output = "She speaks instead.";
    const visibleSwipe = await generate(alice, { regenerateMessageId: dismissed.id });
    expect(extra(visibleSwipe.extra).hiddenFromUser).not.toBe(true);
    expect(await preview(alice)).toContain("CONTINUED_SECRET");
    await request.patch(`/api/chats/${chat.id}/metadata`, { data: { groupResponseOrder: "sequential" } });
    const beforeBatch = requests.length;
    sequence.push(
      '[notes: content="BATCH_SECRET"] [document: title="Clue", content="BATCH_DOCUMENT"]',
      "Bob listens.",
      "The narrator describes the street.",
    );
    const batch = await request.post("/api/generate", { data: { chatId: chat.id } });
    expect(batch.ok()).toBeTruthy();
    expect(requests.length - beforeBatch).toBe(3);
    expect(contentOf(requests[beforeBatch + 1])).not.toContain("BATCH_SECRET");
    expect(contentOf(requests[beforeBatch + 1])).toContain("BATCH_DOCUMENT");
    expect(contentOf(requests[beforeBatch + 2])).toContain("BATCH_SECRET");

    await page.reload();
    const note = page.locator('[data-roleplay-command="notes"]').last();
    await expect(note).not.toContainText("BATCH_SECRET");
    await note.getByRole("button", { name: "Alice used notes command!", exact: true }).click();
    await note.getByRole("button", { name: "Edit", exact: true }).click();
    const editor = page.locator('[data-component="ExpandedTextarea"]');
    const checkEditorColors = async (command: string) => {
      for (const theme of ["dark", "light"] as const) {
        await page.evaluate(async (theme) => {
          const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
          useUIStore.getState().setTheme(theme);
          useUIStore.getState().setAppAccentColor("#3b9fe8");
          useUIStore.getState().setChatChromeTextColor(theme === "dark" ? "#d4d4d4" : "#242424");
        }, theme);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        const colors = await editor.evaluate((element) => {
          const probe = element.ownerDocument.createElement("span");
          element.append(probe);
          probe.style.color = "var(--marinara-chat-chrome-panel-muted)";
          const text = getComputedStyle(probe).color;
          probe.style.color = "var(--marinara-chat-chrome-button-text)";
          const icon = getComputedStyle(probe).color;
          probe.remove();
          return { text, icon };
        });
        await testInfo.attach(`${command}-editor-${theme}`, {
          body: await page.screenshot({
            animations: "disabled",
            path: testInfo.outputPath(`${command}-editor-${theme}.png`),
          }),
          contentType: "image/png",
        });
        await expect(editor.getByText(/^\d+ characters$/u)).toHaveCSS("color", colors.text);
        await expect(editor.getByRole("button", { name: "Cancel", exact: true }).first()).toHaveCSS(
          "color",
          colors.icon,
        );
      }
    };
    await checkEditorColors("notes");
    await editor.locator("textarea").fill("EDITED_BATCH_SECRET");
    const editUrl = `**/api/chats/${chat.id}/messages/*/extra?swipeIndex=*`;
    await page.route(editUrl, (route) => route.fulfill({ status: 500, json: { error: "Synthetic save failure" } }), {
      times: 1,
    });
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor.getByRole("alert")).toHaveText("Could not save this change. Please try again.");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor).toBeHidden();
    expect(await preview(alice)).toContain("EDITED_BATCH_SECRET");
    expect(await preview(narrator)).toContain("EDITED_BATCH_SECRET");
    expect(await preview(bob)).not.toContain("EDITED_BATCH_SECRET");
    await expect(note).toContainText('[notes: content="BATCH_SECRET"]');
    const memory = page.locator('[data-roleplay-command="memory"]').last();
    await memory.getByRole("button", { name: "Alice used memory command!", exact: true }).click();
    await memory.getByRole("button", { name: "Edit", exact: true }).click();
    await checkEditorColors("memory");
    await editor.locator("textarea").fill("EDITED_REMINDER: retrieve the key tomorrow");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor).toBeHidden();
    await memory.getByRole("button", { name: "Edit", exact: true }).click();
    await editor.locator("textarea").fill("CANCELED_REMINDER");
    await editor.getByRole("button", { name: "Cancel", exact: true }).first().click();
    await expect(editor).toBeHidden();
    output = "She considers her next move.";
    await generate(alice);
    const editedPrompt = contentOf(requests.at(-1));
    expect(editedPrompt).toContain("Do not recap scenes or repeat chat history.");
    expect(editedPrompt).toContain("1–3 short bullets, under 80 words total");
    expect(editedPrompt).toContain("EDITED_BATCH_SECRET");
    expect(editedPrompt).toContain("EDITED_REMINDER: retrieve the key tomorrow");
    expect(editedPrompt).not.toMatch(/ALICE_REMINDER|CANCELED_REMINDER|\[notes: content="BATCH_SECRET"\]/u);
    expect(await preview(narrator)).toContain("EDITED_REMINDER: retrieve the key tomorrow");
    expect(await preview(bob)).not.toContain("EDITED_REMINDER");
    await testInfo.attach(`roleplay-command-edit-${testInfo.project.name}.png`, {
      body: await page.screenshot({ animations: "disabled", path: testInfo.outputPath("roleplay-command-edit.png") }),
      contentType: "image/png",
    });
    for (const command of ["notes", "document", "memory"]) {
      const notice = page.locator(`[data-roleplay-command="${command}"]`).last();
      const disclosure = notice.getByRole("button", { name: `Alice used ${command} command!`, exact: true });
      if ((await disclosure.getAttribute("aria-expanded")) !== "true") await disclosure.click();
      await notice.getByRole("button", { name: "Delete", exact: true }).click();
      await waitForPickerWindow(page.getByRole("dialog"));
      await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
      await expect(notice).toContainText("Removed from future context.");
    }
    // The notice updates optimistically; verify the persisted prompt after the PATCH completes.
    await expect
      .poll(() => preview(alice))
      .not.toMatch(/BATCH_SECRET|CONTINUED_SECRET|ALICE_SECRET|ALICE_REMINDER|BATCH_DOCUMENT/u);
    expect(await preview(alice)).not.toContain("used notes command!");
    // A delayed edit must stay on the original swipe, even after another swipe is selected.
    const beforeSwitch = (await rows()).find((message) => message.id === noteMessage.id);
    await request.put(`/api/chats/${chat.id}/messages/${noteMessage.id}/active-swipe`, { data: { index: 1 } });
    const delayed = await request.patch(`/api/chats/${chat.id}/messages/${noteMessage.id}/extra?swipeIndex=0`, {
      data: { roleplayCommandActivity: extra(beforeSwitch.extra).roleplayCommandActivity },
    });
    expect(delayed.ok(), await delayed.text()).toBeTruthy();
    const active = (await rows()).find((message) => message.id === noteMessage.id);
    expect(active.activeSwipeIndex).toBe(1);
    expect(JSON.stringify(extra(active.extra).roleplayCommandActivity)).toContain("REPLACEMENT_SECRET");
    expect(
      (
        await request.patch(`/api/chats/${branched.id}/messages/${noteMessage.id}/extra?swipeIndex=0`, { data: {} })
      ).status(),
    ).toBe(404);
    expect(
      (
        await request.patch(`/api/chats/${chat.id}/messages/${noteMessage.id}/extra?swipeIndex=-1`, { data: {} })
      ).status(),
    ).toBe(400);
  } finally {
    await fixture.cleanup();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});

test("Roleplay sound commands reuse cached audio and play the attachment URL", async ({ page, request }, testInfo) => {
  // No word here matches a bundled sound effect, so the library has nothing and the cached clip answers.
  const description = `A clear bell chimes for ${testInfo.project.name}`;
  const hash = createHash("sha256").update(`sfx\0${description.toLowerCase()}`).digest("hex");
  const relativePath = `sfx/generated/${hash}.mp3`;
  const audioUrl = `/api/game-assets/file/${relativePath}`;
  const cacheDirectory = resolve(
    ".tmp/playwright-data",
    testInfo.project.name.includes("mobile") ? "mobile" : "desktop",
    "game-assets/sfx/generated",
  );
  mkdirSync(cacheDirectory, { recursive: true });
  // A short PCM tone exercises browser playback from the cached file. No audio
  // provider is contacted; the synthetic connection also uses a reserved domain.
  const wave = Buffer.alloc(44 + 1600);
  wave.write("RIFF");
  wave.writeUInt32LE(wave.length - 8, 4);
  wave.write("WAVEfmt ", 8);
  wave.writeUInt32LE(16, 16);
  wave.writeUInt16LE(1, 20);
  wave.writeUInt16LE(1, 22);
  wave.writeUInt32LE(8000, 24);
  wave.writeUInt32LE(16000, 28);
  wave.writeUInt16LE(2, 32);
  wave.writeUInt16LE(16, 34);
  wave.write("data", 36);
  wave.writeUInt32LE(1600, 40);
  for (let sample = 0; sample < 800; sample++)
    wave.writeInt16LE(Math.round(Math.sin((sample * Math.PI) / 8) * 2000), 44 + sample * 2);
  const cachePath = resolve(cacheDirectory, `${hash}.mp3`);
  writeFileSync(cachePath, wave);
  const provider = createServer(async (incoming, response) => {
    if (incoming.method !== "POST") {
      incoming.resume();
      response.writeHead(404).end();
      return;
    }
    for await (const _chunk of incoming) {
      /* drain the local model request */
    }
    const content = `The bell rings. [sound: description="${description}"]`;
    response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
    response.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture did not bind");
  const fixture = await createFixture(request, `http://127.0.0.1:${address.port}/v1`, ["Alice"]);
  try {
    const audio = await request.post("/api/connections", {
      data: {
        name: "Cached sound fixture",
        provider: "audio",
        audioSource: "elevenlabs",
        apiKey: "synthetic-test-key",
        // Since #8167 only the canonical ElevenLabs address reuses the prompt-only cache that the hash above
        // names; the cached file answers, so nothing is sent there.
        baseUrl: "https://api.elevenlabs.io",
        audioSoundEffects: true,
      },
    });
    expect(audio.ok()).toBeTruthy();
    const audioId = (await audio.json()).id;
    fixture.resources.unshift(`/api/connections/${audioId}`);
    // Saving a speech row with sound effects on splits them into their own Music & sound effects Model.
    const connections = (await (await request.get("/api/connections")).json()) as Array<{
      id: string;
      audioGenerationLegacyConnectionId?: string | null;
    }>;
    const soundId = connections.find((row) => row.audioGenerationLegacyConnectionId === audioId)?.id;
    if (!soundId) throw new Error("The speech row was not split into a Music & sound effects Model");
    fixture.resources.unshift(`/api/connections/${soundId}`);
    await request.patch(`/api/chats/${fixture.chat.id}/metadata`, {
      data: {
        roleplayCommandsEnabled: true,
        roleplayCommandToggles: { sound: true },
        roleplaySoundConnectionId: audioId,
      },
    });
    await openChat(page, fixture.chat.id);
    const playbackRequest = page.waitForRequest((outgoing) => outgoing.url().endsWith(audioUrl));
    await page.locator("textarea[data-chat-composer]").fill("Ring the bell.");
    await page.locator(".mari-chat-send-btn").click();
    await playbackRequest;
    await page.getByRole("button", { name: "Alice used sound command!", exact: true }).click();
    await expect(page.locator(`[data-roleplay-command-results] audio[src="${audioUrl}"]`)).toBeVisible();
    await expect(page.locator("body")).toContainText("[sound:");
    const messages = await (await request.get(`/api/chats/${fixture.chat.id}/messages`)).json();
    const message = messages.filter((row: any) => row.role === "assistant").at(-1);
    expect(extra(message.extra).attachments).toMatchObject([{ roleplaySound: true, url: audioUrl }]);
    const swipes = await (await request.get(`/api/chats/${fixture.chat.id}/messages/${message.id}/swipes`)).json();
    expect(extra(swipes[0].extra).attachments).toMatchObject([{ roleplaySound: true, url: audioUrl }]);
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const section = page.locator('[data-chat-settings-section="roleplay-agents"]');
    const header = section.locator('[role="button"][aria-expanded]').first();
    if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
    const commands = page.locator("[data-roleplay-commands]");
    await commands.getByRole("button", { name: "Expand Commands", exact: true }).click();
    // The <select> became a ConnectionSelect in #8456. The old speech pick shows as its Music & sound effects Model.
    const soundConnection = commands.getByRole("button", { name: /^Sound effects account/u });
    await expect(soundConnection).toHaveAttribute("data-connection-value", soundId);
    await soundConnection.click();
    const picker = page.locator(".connection-picker-dialog");
    await expect(picker.getByRole("searchbox")).toBeVisible();
    // It offers the Music & sound effects Model, never the speech (TTS) row it came from.
    await expect(picker.locator(`[data-switcher-entry="${soundId}"]`).first()).toBeAttached();
    await expect(picker.locator(`[data-switcher-entry="${audioId}"]`)).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await chooseConnection(page, soundConnection, soundId);
    await expect(soundConnection).toHaveAttribute("data-connection-value", soundId);
  } finally {
    await fixture.cleanup();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
    rmSync(cachePath, { force: true });
  }
});

for (const [native, targetKind, modifier, dc] of [
  [true, "character", undefined, undefined],
  [false, "character", undefined, undefined],
  [true, "persona", 2, 7],
  [false, "persona-character", -6, 10],
] as const) {
  test(`Roleplay resolves a ${native ? "native" : "textual"} roll for ${targetKind} before continuing the streamed reply`, async ({
    page,
    request,
  }, testInfo) => {
    const prefix = native ? "<strong>I attempt the lock." : "**I attempt the lock.";
    const suffix = native ? "</strong>" : "**";
    let finishFollowup: (() => void) | undefined;
    let total = 0;
    let requestCount = 0;
    let firstStreamClosed = false;
    let firstRequestTools: string[] = [];
    let rollTargets: string[] = [];
    let rollProperties: Record<string, any> = {};
    let resolved: Record<string, any> = {};
    let resultMessageFound = false;
    let followupPrompt = "";
    const roller = targetKind === "character" ? "Alice" : "Narrator";
    const target = targetKind === "character" ? "Alice" : "Mari";
    const provider = createServer(async (incoming, response) => {
      if (incoming.method !== "POST") {
        incoming.resume();
        response.writeHead(404).end();
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      requestCount++;
      response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
      const write = (delta: unknown, finishReason: string | null = null) =>
        response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finishReason }] })}\n\n`);
      if (requestCount === 1) {
        firstRequestTools = (body.tools ?? []).map((tool: any) => tool.function?.name);
        rollProperties = body.tools?.[0]?.function?.parameters?.properties ?? {};
        rollTargets = rollProperties.character?.enum ?? [];
        write({ content: prefix });
        if (native) {
          write(
            {
              tool_calls: [
                {
                  index: 0,
                  id: "real-roll",
                  type: "function",
                  function: {
                    name: "roll_dice",
                    arguments: JSON.stringify({
                      notation: "1d6+3",
                      character: target,
                      attribute: "Strength",
                      modifier,
                      dc,
                    }),
                  },
                },
              ],
            },
            "tool_calls",
          );
          response.write(
            `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 44000, completion_tokens: 500, total_tokens: 44500, prompt_tokens_details: { cached_tokens: 40000 } } })}\n\n`,
          );
          response.end("data: [DONE]\n\n");
        } else {
          // Keep the provider streaming indefinitely. The engine must interrupt
          // as soon as the command is complete, discard invented outcomes, and resume.
          response.on("close", () => {
            firstStreamClosed = true;
          });
          write({ content: " [ro" });
          write({
            content: `ll: character="${target}" notation="1d6+3" attribute="Strength" reason="Try the lock"${modifier !== undefined ? ` modifier="${modifier}" dc="${dc}"` : ""}] INVENTED_OUTCOME`,
          });
        }
      } else {
        const resultMessage = body.messages.find((message: any) =>
          native
            ? message.role === "tool"
            : message.role === "user" &&
              typeof message.content === "string" &&
              message.content.includes("The engine resolved your roll request:"),
        );
        resultMessageFound = Boolean(resultMessage);
        followupPrompt = contentOf(body);
        try {
          const result = native
            ? JSON.parse(resultMessage?.content ?? "{}")
            : JSON.parse(resultMessage?.content?.split("\n")[1] ?? "{}");
          resolved = result;
          total = result.total ?? 0;
        } catch {
          total = 0; // Assert malformed results in the test body so its cleanup can finish the response.
        }
        response.flushHeaders();
        finishFollowup = () => {
          write({ content: ` The engine rolled ${total}; the attempt is resolved.${suffix}` }, "stop");
          response.write(
            `data: ${JSON.stringify({ choices: [], usage: { prompt_tokens: 45000, completion_tokens: 1500, total_tokens: 46500, prompt_tokens_details: { cached_tokens: 40000 } } })}\n\n`,
          );
          response.end("data: [DONE]\n\n");
        };
      }
    });
    await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
    const address = provider.address();
    if (!address || typeof address === "string") throw new Error("Fixture did not bind");
    const fixture = await createFixture(request, `http://127.0.0.1:${address.port}/v1`, [roller]);
    try {
      const rpgStats = { enabled: true, attributes: [{ name: "STR", value: 12 }], hp: { value: 10, max: 10 } };
      const characterData = { name: target, extensions: { rpgStats } };
      const path = targetKind === "persona" ? "/api/characters/personas" : "/api/characters";
      const stats =
        targetKind === "character"
          ? await request.patch(`${path}/${fixture.characters[0].id}`, { data: { data: characterData } })
          : await request.post(path, {
              data:
                targetKind === "persona"
                  ? { name: target, personaStats: JSON.stringify({ enabled: true, bars: [], rpgStats }) }
                  : { data: characterData },
            });
      expect(stats.ok(), await stats.text()).toBeTruthy();
      if (targetKind !== "character") {
        const identity = await stats.json();
        fixture.resources.push(`${path}/${identity.id}`);
        const selected = await request.patch(`/api/chats/${fixture.chat.id}`, {
          data: { [targetKind === "persona" ? "personaId" : "personaCharacterId"]: identity.id },
        });
        expect(selected.ok(), await selected.text()).toBeTruthy();
      }
      const metadataResponse = await request.patch(`/api/chats/${fixture.chat.id}/metadata`, {
        data: { roleplayCommandsEnabled: true, roleplayCommandToggles: { roll: true } },
      });
      expect(metadataResponse.ok(), await metadataResponse.text()).toBeTruthy();
      await openChat(page, fixture.chat.id, {
        theme: native && targetKind === "character" ? "dark" : "light",
        appAccentColor: "#3b9fe8",
        showTokenUsage: true,
      });
      await page.locator("textarea[data-chat-composer]").fill("Try the lock.");
      await page.locator(".mari-chat-send-btn").click();
      await expect.poll(() => Boolean(finishFollowup)).toBe(true);
      expect(firstRequestTools).toEqual(["roll_dice"]);
      expect(rollTargets).toContain(target);
      expect(rollProperties.modifier.type).toBe("integer");
      expect(rollProperties.dc.type).toBe("integer");
      expect(resolved.dc).toBe(dc);
      expect(resolved.success).toBe(dc !== undefined ? total >= dc : undefined);
      expect(resultMessageFound).toBe(true);
      expect(followupPrompt).not.toContain("INVENTED_OUTCOME");
      expect(total).toBeGreaterThanOrEqual(5 + (modifier ?? 0));
      expect(total).toBeLessThanOrEqual(10 + (modifier ?? 0));
      if (!native) await expect.poll(() => firstStreamClosed).toBe(true);
      await expect(page.getByText(`1d6+3: ${total}`, { exact: true })).not.toBeVisible();
      // WebKit can buffer these tiny SSE frames until the 15-second keepalive
      // while the synthetic follow-up deliberately sends no more content.
      await expect
        .poll(
          () =>
            page.evaluate(async () => {
              const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
              return { streaming: useChatStore.getState().isStreaming, text: useChatStore.getState().streamBuffer };
            }),
          { timeout: 20_000 },
        )
        .toEqual({ streaming: true, text: native ? prefix : prefix + " " });
      await expect(page.locator("body")).not.toContainText("INVENTED_OUTCOME");
      await testInfo.attach(`roleplay-roll-${native}-${testInfo.project.name}.png`, {
        body: await page.screenshot({ animations: "disabled", path: testInfo.outputPath("roleplay-roll.png") }),
        contentType: "image/png",
      });
      finishFollowup!();
      finishFollowup = undefined;
      await expect(
        page.getByText(new RegExp(`The engine rolled ${total}; the attempt is resolved\\.`, "u")),
      ).toBeVisible();
      const messages = await (await request.get(`/api/chats/${fixture.chat.id}/messages`)).json();
      const saved = messages.filter((message: any) => message.role === "assistant").at(-1);
      expect(saved.content).not.toContain("[roll");
      expect(saved.content).not.toContain("INVENTED_OUTCOME");
      expect(extra(saved.extra).diceRollResult).toBeNull();
      const activity = extra(saved.extra).roleplayCommandActivity;
      expect(activity).toHaveLength(1);
      expect(JSON.parse(activity[0].result).total).toBe(total);
      expect(JSON.parse(activity[0].result).modifier).toBe(4 + (modifier ?? 0));
      expect(JSON.parse(activity[0].result).dc).toBe(dc);
      expect(activity[0].command.modifier).toBe(modifier);
      expect(activity[0].command.dc).toBe(dc);
      expect(activity[0].contentOffset).toBe(prefix.length);
      const inlineDice = page.locator(`[data-message-id="${saved.id}"] [data-roleplay-inline-roll]`);
      await expect(inlineDice).toHaveCount(1);
      if (dc !== undefined) await expect(inlineDice.locator(".dice-roll-header")).toContainText(`DC ${dc}`);
      else await expect(inlineDice.locator(".dice-roll-header")).not.toContainText("DC");
      await expect(inlineDice.locator(".dice-roll-total")).toContainText(String(total));
      const formatted = page
        .locator(`[data-message-id="${saved.id}"] strong`)
        .filter({ has: page.locator("[data-roleplay-inline-roll]") });
      await expect(formatted).toContainText("I attempt the lock.");
      await expect(formatted).toContainText("the attempt is resolved.");
      await expect(inlineDice.locator(".dice-roll-card")).toHaveClass(/is-settled/u);
      await page.screenshot({ path: testInfo.outputPath("roleplay-inline-dice.png"), animations: "disabled" });
      // Since #8258 a roll with a DC takes the server's verdict as its tone (the per-chat setting defaults to
      // success and failure); a roll without a DC keeps the app accent.
      const tone = dc === undefined ? "var(--primary)" : TONE_ACCENT[resolved.success ? "success" : "failure"];
      const accent = await inlineDice.evaluate((element, color) => {
        const probe = document.createElement("span");
        probe.style.color = color;
        element.append(probe);
        const computed = getComputedStyle(probe).color;
        probe.remove();
        return computed;
      }, tone);
      await expect(inlineDice.locator(".dice-roll-breakdown")).toHaveCSS("color", accent);
      await expect(inlineDice.locator(".dice-roll-total")).toHaveCSS("color", accent);
      if (native) {
        expect(extra(saved.extra).generationInfo).toMatchObject({
          requestCount: 2,
          tokensPrompt: 89000,
          tokensCompletion: 2000,
          tokensLastRequestInput: 45000,
        });
        const bubble = page.locator(`[data-message-id="${saved.id}"]`);
        await expect(bubble.locator('[title*="2 requests: 89000→2000 tok total"]')).toBeVisible();
        if (testInfo.project.name.includes("mobile"))
          await bubble.getByText("I attempt the lock.", { exact: false }).tap();
        else await bubble.hover();
        await bubble.getByRole("button", { name: "Peek prompt", exact: true }).click();
        await expect(page.getByText("89,000 reported prompt tokens · 2 requests", { exact: false })).toBeVisible();
        await expect(
          page.getByText("Last request input: 45,000 tokens (including cached input, excluding output).", {
            exact: true,
          }),
        ).toBeVisible();
        await expect(page.getByText("Tool follow-ups send the conversation again.", { exact: false })).toBeVisible();
        await page.screenshot({ path: testInfo.outputPath("roleplay-tool-usage.png"), animations: "disabled" });
        await page.getByRole("button", { name: "Close assembled prompt", exact: true }).click();
      }
      const order = await inlineDice.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element.closest("strong")!);
        range.setEndBefore(element);
        const before = range.toString();
        range.selectNodeContents(element.closest("strong")!);
        range.setStartAfter(element);
        return { before, after: range.toString() };
      });
      expect(order.before).toContain("I attempt the lock.");
      expect(order.after).toContain("the attempt is resolved.");
      const diceBounds = await inlineDice.boundingBox();
      expect(diceBounds!.x).toBeGreaterThanOrEqual(0);
      expect(diceBounds!.x + diceBounds!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);
      const notice = page.locator('[data-roleplay-command="roll"]');
      await expect(notice).not.toContainText("1d6+3");
      await notice.getByRole("button", { name: `${roller} used roll command!`, exact: true }).click();
      await expect(notice).toContainText("1d6+3");
      await expect(notice).toContainText(String(total));
      expect(requestCount).toBe(2);
      await page.reload();
      await expect(inlineDice).toHaveCount(1);
      if (dc !== undefined) await expect(inlineDice.locator(".dice-roll-header")).toContainText(`DC ${dc}`);
      else await expect(inlineDice.locator(".dice-roll-header")).not.toContainText("DC");
      await expect(inlineDice.locator(".dice-roll-card")).toHaveClass(/is-settled/u);
      expect(
        (
          await request.patch(`/api/chats/${fixture.chat.id}/metadata`, {
            data: { translationDisplayOnly: true },
          })
        ).ok(),
      ).toBeTruthy();
      expect(
        (
          await request.patch(`/api/chats/${fixture.chat.id}/messages/${saved.id}/extra`, {
            data: {
              translation: "Próbuję otworzyć zamek. Wynik rzutu rozstrzyga próbę.",
              translationSource: saved.content,
            },
          })
        ).ok(),
      ).toBeTruthy();
      await page.reload();
      await expect(page.locator(`[data-message-id="${saved.id}"]`)).toContainText("Próbuję otworzyć zamek.");
      await expect(page.locator(`[data-message-id="${saved.id}"]`)).not.toContainText("I attempt the lock.");
      await expect(inlineDice).toHaveCount(1);
      if (dc !== undefined) await expect(inlineDice.locator(".dice-roll-header")).toContainText(`DC ${dc}`);
      else await expect(inlineDice.locator(".dice-roll-header")).not.toContainText("DC");
      await expect(inlineDice.locator(".dice-roll-total")).toContainText(String(total));
      await expect(inlineDice.locator(".dice-roll-card")).toHaveClass(/is-settled/u);
      expect(requestCount).toBe(2);
    } finally {
      finishFollowup?.();
      await request.post("/api/generate/abort", { data: { chatId: fixture.chat.id } });
      await fixture.cleanup();
      provider.closeAllConnections();
      await new Promise<void>((resolve) => provider.close(() => resolve()));
    }
  });
}

test("Roleplay commands require attached agents, enforce combat audience, and forward Illustrator settings and named avatars", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(90_000);
  let output = '[combat] [illustrate: subject="A duel" characters="Alice"]';
  const chatRequests: any[] = [],
    combatRequests: any[] = [],
    automaticIllustrations: any[] = [],
    illustrationPlans: any[] = [];
  const imageRequests: { url: string; data: Buffer }[] = [];
  const portrait: Buffer = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#cc4477" } })
    .png()
    .toBuffer();
  const provider = createServer(async (incoming, response) => {
    if (incoming.method !== "POST") {
      incoming.resume();
      response.writeHead(404).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    const data = Buffer.concat(chunks);
    if (incoming.url?.includes("/images/")) {
      imageRequests.push({ url: incoming.url, data });
      // Finish the automatic image after the command image to exercise the complete SSE tail.
      if (data.toString("utf8").includes("The quiet courtyard"))
        await new Promise((resolve) => setTimeout(resolve, 300));
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ data: [{ b64_json: portrait.toString("base64") }] }));
      return;
    }
    const body = JSON.parse(data.toString("utf8"));
    const prompt = contentOf(body);
    let content: string;
    if (prompt.includes("You are the Illustrator prompt writer")) {
      illustrationPlans.push(body);
      content = JSON.stringify({
        prompt: "Alice at the gate",
        style: "ink sketch",
        characters: ["Narrator"],
        aspectRatio: "square",
      });
    } else if (prompt.includes("CHAT_ILLUSTRATOR_MODE")) {
      automaticIllustrations.push(body);
      content = JSON.stringify({
        shouldGenerate: true,
        prompt: "The quiet courtyard",
        characters: [],
        aspectRatio: "square",
      });
    } else if (prompt.includes("COMBAT_FIXTURE")) {
      combatRequests.push(body);
      content = JSON.stringify({
        encounterActive: true,
        event: "start",
        combatants: [{ name: "Alice", hp: 10, maxHp: 10 }],
        roundNumber: 1,
      });
    } else {
      chatRequests.push(body);
      content = output;
    }
    if (body.stream) {
      response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
      response.end(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
      );
    } else {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }],
          usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
        }),
      );
    }
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture did not bind");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;
  const fixture = await createFixture(request, baseUrl, ["Alice", "Narrator"]);
  const alice = fixture.characters[0].id,
    narrator = fixture.characters[1].id;
  const avatarDirectory = resolve(
    ".tmp/playwright-data",
    testInfo.project.name.includes("mobile") ? "mobile" : "desktop",
    "avatars",
  );
  const avatarName = `roleplay-command-${alice}.png`;
  mkdirSync(avatarDirectory, { recursive: true });
  writeFileSync(resolve(avatarDirectory, avatarName), portrait);
  const create = async (path: string, data: unknown) => {
    const response = await request.post(path, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
    const row = await response.json();
    fixture.resources.unshift(`${path}/${row.id}`);
    return row;
  };
  const metadata = async (data: unknown) => {
    const response = await request.patch(`/api/chats/${fixture.chat.id}/metadata`, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
  };
  const generate = async (characterId: string) => {
    const response = await request.post("/api/generate", {
      data: { chatId: fixture.chat.id, forCharacterId: characterId },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    expect(await response.text()).not.toContain("event: error\n");
    const messages = await (await request.get(`/api/chats/${fixture.chat.id}/messages`)).json();
    return messages.filter((message: any) => message.role === "assistant").at(-1);
  };
  try {
    const connection = await create("/api/connections", {
      name: "Local image fixture",
      provider: "custom",
      model: "gpt-image-2",
      baseUrl,
      apiKey: "synthetic-test-key",
      treatAsLocalEndpoint: true,
      imageGenerationSource: "openai",
      imageService: "openai",
      imagePromptInstructions: "IMAGE_CONNECTION_OVERRIDE",
    });
    const chatConnection = fixture.chat.connectionId;
    let illustrator: any;
    for (const type of ["combat", "illustrator"]) {
      const agent = await create("/api/agents", {
        type,
        name: type,
        phase: "post_processing",
        connectionId: chatConnection,
        promptTemplate: type === "combat" ? "COMBAT_FIXTURE: Track the encounter as JSON." : "DEFAULT_ILLUSTRATOR_MODE",
        settings: {
          runInterval: 0,
          enabledTools: [],
          customCapabilities: { edit_trackers: true, trigger_image_generation: true },
          promptTemplates: [
            { id: "chat-mode", name: "Chat mode", promptTemplate: "CHAT_ILLUSTRATOR_MODE: Draw an ink sketch." },
          ],
          imagePositivePrompt: "POSITIVE_OVERRIDE",
          imageNegativePrompt: "NEGATIVE_OVERRIDE",
        },
      });
      if (type === "illustrator") illustrator = agent;
    }
    const avatarUpdate = await request.patch(`/api/characters/${alice}`, {
      data: { data: { name: "Alice" }, avatarPath: `/api/avatars/file/${avatarName}` },
    });
    expect(avatarUpdate.ok(), await avatarUpdate.text()).toBeTruthy();
    expect((await avatarUpdate.json()).avatarPath).toBe(`/api/avatars/file/${avatarName}`);
    expect((await request.get(`/api/avatars/file/${avatarName}`)).ok()).toBeTruthy();
    await metadata({
      roleplayCommandsEnabled: true,
      roleplayCommandToggles: { combat: true, illustrate: true },
      roleplayCommandNarratorId: narrator,
      roleplayCombatAudience: "narrator",
      activeAgentIds: [],
      encounterActive: false,
    });
    await generate(alice);
    expect(combatRequests).toHaveLength(0);
    expect(illustrationPlans).toHaveLength(0);
    expect(contentOf(chatRequests.at(-1))).not.toMatch(/\[combat\]|\[illustrate:/u);
    await metadata({
      activeAgentIds: ["combat", "illustrator"],
      illustratorImageConnectionId: connection.id,
      illustratorUseAvatarReferences: false,
      agentPromptTemplateIds: { illustrator: "chat-mode" },
    });
    output = "She waits. [combat]";
    await generate(alice);
    expect(combatRequests).toHaveLength(0);
    expect(contentOf(chatRequests.at(-1))).not.toContain("[combat]");
    await generate(narrator);
    expect(combatRequests).toHaveLength(1);
    expect(contentOf(combatRequests[0])).toContain("Combat starts now.");
    expect(extra((await (await request.get(`/api/chats/${fixture.chat.id}`)).json()).metadata).encounterActive).toBe(
      true,
    );
    await metadata({ encounterActive: false, roleplayCombatAudience: "all" });
    await generate(alice);
    expect(combatRequests).toHaveLength(2);
    await metadata({ encounterActive: false });
    output = 'She lifts her sword. [illustrate: subject="A duel" characters="Alice"]';
    const illustrated = await generate(alice);
    expect(illustrationPlans).toHaveLength(1);
    expect(contentOf(illustrationPlans[0])).toContain("CHAT_ILLUSTRATOR_MODE");
    expect(contentOf(illustrationPlans[0])).toContain("IMAGE_CONNECTION_OVERRIDE");
    expect(contentOf(illustrationPlans[0])).toContain("Involved characters: Alice");
    expect(imageRequests).toHaveLength(1);
    // Naming characters doesn't override the chat's reference switch, which is off here.
    expect(imageRequests[0]!.url).not.toContain("/images/edits");
    expect(imageRequests[0]!.data.includes(portrait)).toBe(false);
    const multipart = imageRequests[0]!.data.toString("utf8");
    expect(multipart).toContain("POSITIVE_OVERRIDE");
    expect(multipart).toContain("NEGATIVE_OVERRIDE");
    expect(extra(illustrated.extra).attachments).toHaveLength(1);
    expect(extra(illustrated.extra).roleplayCommandActivity[0].raw).toBe(
      '[illustrate: subject="A duel" characters="Alice"]',
    );

    const interval = async (runInterval: number) => {
      const response = await request.patch(`/api/agents/${illustrator.id}`, {
        data: { settings: { ...extra(illustrator.settings), runInterval } },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
    };
    await metadata({ enableAgents: true });
    await interval(3);
    output = "The courtyard falls quiet.";
    await generate(alice);
    await generate(alice);
    expect(automaticIllustrations).toHaveLength(0);
    await generate(alice);
    expect(automaticIllustrations).toHaveLength(1);
    await expect.poll(() => imageRequests.length).toBe(2);

    // A requested image bypasses the interval, and a due automatic image still runs on the same turn.
    // With the reference switch on, the named character's avatar goes along.
    await metadata({ illustratorUseAvatarReferences: true });
    output = 'She lifts her sword. [illustrate: subject="A duel" characters="Alice"]';
    await generate(alice);
    expect(automaticIllustrations).toHaveLength(1);
    expect(illustrationPlans).toHaveLength(2);
    await expect.poll(() => imageRequests.length).toBe(3);
    expect(imageRequests[2]!.url, imageRequests[2]!.data.toString("utf8")).toContain("/images/edits");
    expect(imageRequests[2]!.data.includes(portrait)).toBe(true);
    await metadata({ illustratorUseAvatarReferences: false });
    await interval(1);
    const combined = await generate(alice);
    expect(automaticIllustrations).toHaveLength(2);
    expect(illustrationPlans).toHaveLength(3);
    await expect.poll(() => imageRequests.length).toBe(5);
    expect(extra(combined.extra).attachments).toHaveLength(2);

    await interval(0);
    output = "She lowers her sword.";
    await generate(alice);
    expect(automaticIllustrations).toHaveLength(2);
    expect(imageRequests).toHaveLength(5);

    // This chat's Run interval wins over the agent's; clearing it goes back to the agent's.
    await metadata({ illustratorRunInterval: 1 });
    await generate(alice);
    expect(automaticIllustrations).toHaveLength(3);
    await expect.poll(() => imageRequests.length).toBe(6);
    await interval(1);
    await metadata({ illustratorRunInterval: 0 });
    await generate(alice);
    expect(automaticIllustrations).toHaveLength(3);
    await metadata({ illustratorRunInterval: null });
    await generate(alice);
    expect(automaticIllustrations).toHaveLength(4);
    await expect.poll(() => imageRequests.length).toBe(7);

    await page.route("**/api/capability-packages/agents", (route) =>
      route.fulfill({
        json: ["combat", "illustrator"].map((id) => ({
          id,
          name: id,
          description: "Fixture",
          author: "Fixture",
          phase: "post_processing",
          execution: "host",
          enabledByDefault: false,
          category: "misc",
          modeAllowlist: ["roleplay"],
          defaultPromptTemplate: "Fixture",
        })),
      }),
    );
    await openChat(page, fixture.chat.id);
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const section = page.locator('[data-chat-settings-section="roleplay-agents"]');
    const header = section.locator('[role="button"][aria-expanded]').first();
    if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
    const commands = page.locator("[data-roleplay-commands]");
    await commands.getByRole("button", { name: "Expand Commands", exact: true }).click();
    await expect(commands).toContainText(
      "Let characters request extra Illustrator images. Automatic runs still follow the agent's Run interval.",
    );
    await expect(commands.getByRole("switch", { name: /^Combat\b/u })).toBeChecked();
    await expect(commands.getByRole("switch", { name: /^Illustrations\b/u })).toBeChecked();
    const combatAudience = commands.getByRole("combobox", { name: "Who can start combat", exact: true });
    await chooseOption(page, combatAudience, "Narrator");
    for (const theme of ["dark", "light"] as const) {
      await page.evaluate(async (theme) => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setTheme(theme);
      }, theme);
      await combatAudience.scrollIntoViewIfNeeded();
      await testInfo.attach(`roleplay-command-agents-${theme}-${testInfo.project.name}.png`, {
        body: await page.screenshot({
          animations: "disabled",
          path: testInfo.outputPath(`roleplay-command-agents-${theme}.png`),
        }),
        contentType: "image/png",
      });
    }
  } finally {
    await fixture.cleanup();
    rmSync(resolve(avatarDirectory, avatarName), { force: true });
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});

test("Render in-line shows each illustrate command's images where the command was written", async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(90_000);
  const output = [
    "The campus is doing its best October impression.",
    '[illustrate: subject="A lecture hall filling up" characters="Alice"]',
    "The hall smells like radiator dust.",
    '[illustrate: subject="A phone showing a pigeon in a tiny hat"]',
    "She climbs the steps two at a time.",
  ].join("\n\n");
  const chatRequests: any[] = [];
  const colors = ["#d9822b", "#2b7ad9"];
  let images = 0;
  const provider = createServer(async (incoming, response) => {
    if (incoming.method !== "POST") {
      incoming.resume();
      response.writeHead(404).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    const data = Buffer.concat(chunks);
    if (incoming.url?.includes("/images/")) {
      const background = colors[images++ % colors.length];
      const image: Buffer = await sharp({ create: { width: 640, height: 400, channels: 3, background } })
        .png()
        .toBuffer();
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ data: [{ b64_json: image.toString("base64") }] }));
      return;
    }
    const body = JSON.parse(data.toString("utf8"));
    const prompt = contentOf(body);
    const content = prompt.includes("You are the Illustrator prompt writer")
      ? JSON.stringify({
          prompt: prompt.includes("A lecture hall filling up") ? "LECTURE_HALL_PROMPT" : "PIGEON_PHONE_PROMPT",
          style: "ink sketch",
          aspectRatio: "landscape",
        })
      : (chatRequests.push(body), output);
    if (body.stream) {
      response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
      response.end(
        `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
      );
    } else {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify({
          choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }],
          usage: { prompt_tokens: 10, completion_tokens: 10, total_tokens: 20 },
        }),
      );
    }
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture did not bind");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;
  const fixture = await createFixture(request, baseUrl, ["Alice"]);
  const alice = fixture.characters[0].id;
  const create = async (path: string, data: unknown) => {
    const response = await request.post(path, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
    const row = await response.json();
    fixture.resources.unshift(`${path}/${row.id}`);
    return row;
  };
  const metadata = async (data: unknown) => {
    const response = await request.patch(`/api/chats/${fixture.chat.id}/metadata`, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
  };
  const generate = async () => {
    const response = await request.post("/api/generate", { data: { chatId: fixture.chat.id, forCharacterId: alice } });
    expect(response.ok(), await response.text()).toBeTruthy();
    const stream = await response.text();
    expect(stream).not.toContain("event: error\n");
    expect(stream).not.toContain('"agent_error"');
    expect(stream).not.toContain('"roleplay_command_error"');
    const messages = await (await request.get(`/api/chats/${fixture.chat.id}/messages`)).json();
    return messages.filter((message: any) => message.role === "assistant").at(-1);
  };
  try {
    const connection = await create("/api/connections", {
      name: "Local image fixture",
      provider: "custom",
      model: "gpt-image-2",
      baseUrl,
      apiKey: "synthetic-test-key",
      treatAsLocalEndpoint: true,
      imageGenerationSource: "openai",
      imageService: "openai",
    });
    await create("/api/agents", {
      type: "illustrator",
      name: "illustrator",
      phase: "post_processing",
      connectionId: fixture.chat.connectionId,
      promptTemplate: "DEFAULT_ILLUSTRATOR_MODE",
      settings: { runInterval: 0, enabledTools: [], customCapabilities: { trigger_image_generation: true } },
    });
    await metadata({
      roleplayCommandsEnabled: true,
      roleplayCommandToggles: { illustrate: true },
      activeAgentIds: ["illustrator"],
      illustratorImageConnectionId: connection.id,
      illustratorUseAvatarReferences: false,
    });

    // Off: the prompt has no placement sentence and images keep no place in the text.
    const below = await generate();
    expect(contentOf(chatRequests.at(-1))).not.toContain("The image appears exactly where you write the command");
    expect(extra(below.extra).roleplayCommandActivity.map((item: any) => item.contentOffset)).toEqual([
      undefined,
      undefined,
    ]);
    expect(images).toBe(2);
    expect(extra(below.extra).attachments).toHaveLength(2);

    // On: each image records its command, and the command records where it was written.
    await metadata({ roleplayIllustrateInline: true });
    const inline = await generate();
    expect(contentOf(chatRequests.at(-1))).toContain("The image appears exactly where you write the command");
    const activity = extra(inline.extra).roleplayCommandActivity;
    expect(activity.map((item: any) => inline.content.slice(0, item.contentOffset).trim())).toEqual([
      "The campus is doing its best October impression.",
      "The campus is doing its best October impression.\n\nThe hall smells like radiator dust.",
    ]);
    // Both images run at once, so either can be saved first.
    expect(
      extra(inline.extra)
        .attachments.map((item: any) => item.roleplayCommandIndex)
        .sort(),
    ).toEqual([0, 1]);

    await openChat(page, fixture.chat.id, { theme: "dark" });
    const message = page.locator(`[data-message-id="${inline.id}"]`).first();
    await expect(message).toContainText("radiator dust", { timeout: 30_000 });
    const placed = message.locator("[data-roleplay-inline-illustration]");
    await expect(placed).toHaveCount(2);
    await expect(placed.locator("img")).toHaveCount(2);
    await expect(message.locator("p [data-roleplay-inline-illustration]")).toHaveCount(0);
    // Each image sits after the paragraph its command followed, inside the message text.
    const before = await placed.evaluateAll((elements) =>
      elements.map((element) => {
        const container = element.closest(".mari-message-content") ?? element.parentElement!;
        const range = document.createRange();
        range.setStart(container, 0);
        range.setEndBefore(element);
        return range.toString().trim();
      }),
    );
    expect(before[0]).toMatch(/October impression\.$/u);
    expect(before[1]).toMatch(/radiator dust\.$/u);
    await placed.first().scrollIntoViewIfNeeded();
    await testInfo.attach(`roleplay-inline-illustrations-${testInfo.project.name}.png`, {
      body: await page.screenshot({
        animations: "disabled",
        path: testInfo.outputPath("roleplay-inline-illustrations.png"),
      }),
      contentType: "image/png",
    });

    // Selecting each image still opens it with the prompt of the command written at its place.
    for (const [index, expected] of ["LECTURE_HALL_PROMPT", "PIGEON_PHONE_PROMPT"].entries()) {
      if (index > 0) await page.keyboard.press("Escape");
      await placed
        .nth(index)
        .getByRole("button", { name: /^Open /u })
        .click();
      // The preview's prompt reader starts collapsed (#9621).
      const viewer = page.getByRole("dialog", { name: "Image preview", exact: true });
      await viewer.getByRole("button", { name: "Expand panel", exact: true }).click();
      await expect(viewer.getByText(expected).first()).toBeVisible();
    }
    await testInfo.attach(`roleplay-inline-illustration-lightbox-${testInfo.project.name}.png`, {
      body: await page.screenshot({
        animations: "disabled",
        path: testInfo.outputPath("roleplay-inline-illustration-lightbox.png"),
      }),
      contentType: "image/png",
    });
    await page.keyboard.press("Escape");

    // Removing one keeps the other in its place.
    await placed.first().locator("img").hover();
    await page.getByRole("button", { name: "Picture options" }).click();
    await page.getByRole("button", { name: "Remove from message" }).click();
    await expect(page.getByText("It does not delete the picture from the Gallery.")).toBeVisible();
    await page.getByRole("button", { name: "Remove picture", exact: true }).click();
    await expect(placed).toHaveCount(1);
    await expect
      .poll(async () => {
        const messages = await (await request.get(`/api/chats/${fixture.chat.id}/messages`)).json();
        const saved = messages.find((item: any) => item.id === inline.id);
        return extra(saved.extra).attachments.map((item: any) => item.roleplayCommandIndex);
      })
      .toEqual([1]);

    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setShouldOpenSettings(true);
    });
    const section = page.locator('[data-chat-settings-section="roleplay-agents"]');
    const header = section.locator('[role="button"][aria-expanded]').first();
    if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
    const commands = page.locator("[data-roleplay-commands]");
    await commands.getByRole("button", { name: "Expand Commands", exact: true }).click();
    const toggle = commands.getByRole("switch", { name: /^Render in-line\b/u });
    await expect(toggle).toBeChecked();
    await toggle.scrollIntoViewIfNeeded();
    await testInfo.attach(`roleplay-inline-illustration-setting-${testInfo.project.name}.png`, {
      body: await page.screenshot({
        animations: "disabled",
        path: testInfo.outputPath("roleplay-inline-illustration-setting.png"),
      }),
      contentType: "image/png",
    });
  } finally {
    await fixture.cleanup();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});

test("Roleplay gates Soundtrack and Documents and uses the selected Music DJ source @desktop-only", async ({
  page,
  request,
}) => {
  const mainRequests: any[] = [],
    musicRequests: any[] = [];
  let agentEvents: any[] = [];
  const provider = createServer(async (incoming, response) => {
    if (incoming.method !== "POST") {
      incoming.resume();
      response.writeHead(404).end();
      return;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of incoming) chunks.push(Buffer.from(chunk));
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    const music = contentOf(body).includes("You are the Music DJ agent using");
    (music ? musicRequests : mainRequests).push(body);
    const content = music
      ? JSON.stringify({ action: "none", mood: "Fixture silence" })
      : 'The scene continues. [music: mood="COMMAND_MOOD"] [document: title="Letter" content="COMMAND_DOCUMENT"]';
    response.writeHead(200, { "content-type": body.stream ? "text/event-stream" : "application/json" });
    response.end(
      body.stream
        ? `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`
        : JSON.stringify({ choices: [{ message: { role: "assistant", content }, finish_reason: "stop" }] }),
    );
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture did not bind");
  const fixture = await createFixture(request, `http://127.0.0.1:${address.port}/v1`, ["Alice", "Narrator"]);
  const { chat, characters } = fixture;
  const metadata = async (data: unknown) => {
    const response = await request.patch(`/api/chats/${chat.id}/metadata`, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
  };
  const generate = async (characterId: string, musicPlayerSource = "spotify") => {
    const response = await request.post("/api/generate", {
      data: { chatId: chat.id, forCharacterId: characterId, musicPlayerSource, musicPlayerEnabled: true },
    });
    expect(response.ok(), await response.text()).toBeTruthy();
    const stream = await response.text();
    const events = stream
      .split("\n")
      .filter((line) => line.startsWith("data: {"))
      .map((line) => JSON.parse(line.slice(6)));
    expect(events.filter((event) => event.type === "error")).toEqual([]);
    agentEvents = events.filter((event) => event.type === "agent_result" && event.data.agentType === "spotify");
    const messages = await (await request.get(`/api/chats/${chat.id}/messages`)).json();
    return extra(messages.filter((message: any) => message.role === "assistant").at(-1).extra).roleplayCommandActivity;
  };
  try {
    const agentResponse = await request.post("/api/agents", {
      data: {
        type: "spotify",
        name: "Music DJ fixture",
        phase: "post_processing",
        connectionId: chat.connectionId,
        promptTemplate: 'Return JSON with action "none" and a mood.',
        settings: {
          runInterval: 0,
          musicProvider: "spotify",
          enabledTools: [],
          customCapabilities: { control_media: true },
        },
      },
    });
    expect(agentResponse.ok(), await agentResponse.text()).toBeTruthy();
    fixture.resources.unshift(`/api/agents/${(await agentResponse.json()).id}`);
    await metadata({
      roleplayCommandsEnabled: true,
      roleplayCommandToggles: { music: true, document: true },
      roleplayDocumentAudience: "narrator",
      roleplayCommandNarratorId: characters[1]!.id,
    });
    for (const settings of [
      { enableAgents: false, activeAgentIds: ["spotify"] },
      { enableAgents: true, activeAgentIds: [] },
    ]) {
      await metadata(settings);
      expect(await generate(characters[0]!.id)).toEqual([]);
      expect(contentOf(mainRequests.at(-1))).not.toContain("[music:");
      expect(contentOf(mainRequests.at(-1))).not.toContain("[document:");
      expect(musicRequests).toHaveLength(0);
    }
    await metadata({ enableAgents: true, activeAgentIds: ["spotify"] });
    for (const [source, label, resultType] of [
      ["spotify", "Spotify", "spotify_control"],
      ["youtube", "YouTube", "youtube_control"],
      ["custom", "Custom local music", "local_music_control"],
    ]) {
      const before = musicRequests.length;
      const activity = await generate(characters[1]!.id, source);
      expect(activity.map((item: any) => item.command.type)).toEqual(["music", "document"]);
      expect(musicRequests).toHaveLength(before + 1);
      const prompt = contentOf(musicRequests.at(-1));
      expect(prompt).toContain(`You are the Music DJ agent using ${label}`);
      expect(prompt).toContain("COMMAND_MOOD");
      expect(activity[0].error).toBeUndefined();
      expect(agentEvents.at(-1)?.data).toMatchObject({ resultType, success: true, data: { action: "none" } });
    }
    await metadata({ roleplayDocumentAudience: "all", enableAgents: false });
    expect((await generate(characters[0]!.id)).map((item: any) => item.command.type)).toEqual(["document"]);

    await page.route("**/api/capability-packages/agents", (route) =>
      route.fulfill({
        json: [
          {
            id: "spotify",
            name: "Music DJ",
            description: "Fixture",
            author: "Fixture",
            phase: "post_processing",
            execution: "host",
            enabledByDefault: false,
            category: "misc",
            modeAllowlist: ["roleplay"],
            defaultPromptTemplate: "Fixture",
          },
        ],
      }),
    );
    await openChat(page, chat.id);
    const openCommands = async () => {
      await page.evaluate(async () => {
        const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
        useChatStore.getState().setShouldOpenSettings(true);
      });
      const header = page
        .locator('[data-chat-settings-section="roleplay-agents"] [role="button"][aria-expanded]')
        .first();
      if ((await header.getAttribute("aria-expanded")) === "false") await header.click();
      const expand = page.getByRole("button", { name: "Expand Commands", exact: true });
      if (await expand.isVisible()) await expand.click();
    };
    for (const [enabled, activeAgentIds] of [
      [false, ["spotify"]],
      [true, []],
      [true, ["spotify"]],
    ] as const) {
      await metadata({ enableAgents: enabled, activeAgentIds });
      await page.reload();
      await openCommands();
      const commands = page.locator("[data-roleplay-commands]");
      const soundtrack = commands.getByRole("switch", { name: /^Soundtrack\b/u });
      if (enabled && activeAgentIds.length) await expect(soundtrack).toBeChecked();
      else {
        await expect(soundtrack).toBeDisabled();
        await expect(soundtrack).not.toBeChecked();
        await expect(commands).toContainText("Add the Music DJ agent to this Roleplay chat and enable agents");
      }
      await expect(commands).toContainText("Add the Combat agent to this Roleplay chat");
    }
  } finally {
    await fixture.cleanup();
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});

for (const theme of ONE_THEME) {
  test(`Roleplay documents use safe built-in styles in Classic and Visual novel (${theme})`, async ({
    page,
    request,
  }, info) => {
    const fixture = await createFixture(request, "http://127.0.0.1:9/v1", ["Alice"]);
    const kinds = ["note", "letter", "journal", "report", "poster", "terminal", "unknown"];
    const content = "Dear traveller,\n\nThe archive opens at dawn. Bring the brass key.\n\n— The keeper";
    const literalHtml = '<img src=x onerror="window.documentCommandExecuted=true"><style>body{display:none}</style>';
    const activity = [0, 1, 2].flatMap((style) =>
      kinds.map((kind) => ({
        documentStyle: style,
        command: {
          type: "document",
          documentType: kind,
          title: `Archive ${kind} (${style})`,
          content: kind === "terminal" ? literalHtml + "\n" + "0123456789".repeat(50) : content,
        },
        raw: `[document: kind="${kind}" title="Archive ${kind} (${style})" content="Original text"]`,
      })),
    );
    try {
      const legacy = await request.post(`/api/chats/${fixture.chat.id}/messages`, {
        data: {
          role: "assistant",
          characterId: fixture.characters[0].id,
          content: "An earlier letter.",
          extra: {
            roleplayDocuments: [{ type: "letter", title: "Saved letter", content: "A letter from an older save." }],
          },
        },
      });
      expect(legacy.ok(), await legacy.text()).toBeTruthy();
      const response = await request.post(`/api/chats/${fixture.chat.id}/messages`, {
        data: {
          role: "assistant",
          characterId: fixture.characters[0].id,
          content: "She places the papers on the desk.",
          extra: {
            roleplayCommandActivity: [
              ...activity,
              { ...activity[0], deleted: true },
              { ...activity[0], error: "Synthetic rejected document" },
            ],
          },
        },
      });
      expect(response.ok(), await response.text()).toBeTruthy();
      await openChat(page, fixture.chat.id, { theme });
      await expect(page.getByRole("article", { name: "Saved letter", exact: true })).toContainText(
        "A letter from an older save.",
      );
      for (const item of activity) {
        const kind = item.command.documentType;
        const article = page.getByRole("article", { name: item.command.title, exact: true });
        await expect(article).toHaveAttribute("data-roleplay-document-style", String(item.documentStyle));
        await expect(article).toHaveCount(1);
        await expect(article).toHaveAttribute("data-roleplay-document-kind", kind === "unknown" ? "document" : kind);
        expect(await article.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
      }
      for (const style of [0, 1, 2]) {
        for (const kind of ["letter", "poster", "terminal"]) {
          const article = page.getByRole("article", { name: `Archive ${kind} (${style})`, exact: true });
          await article.screenshot({
            path: info.outputPath(`document-${kind}-${style}-${theme}.png`),
            animations: "disabled",
          });
        }
      }
      const terminal = page.getByRole("article", { name: "Archive terminal (0)", exact: true });
      await expect(terminal).toContainText(literalHtml);
      await expect(terminal.locator("img, style, script")).toHaveCount(0);
      const letter = page.getByRole("article", { name: "Archive letter (0)", exact: true });
      await expect(letter.locator(".mari-roleplay-document-content")).toHaveCSS("white-space", "pre-wrap");
      await letter.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`document-classic-${theme}.png`), animations: "disabled" });
      await terminal.scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`document-terminal-${theme}.png`), animations: "disabled" });

      // #9649 renders a message's documents above its command notices, not inside them, so the letter's notice is
      // found by its place: the second (activity index 1) in the letter's message.
      const notice = page
        .locator("[data-roleplay-command-results]")
        .filter({ has: letter })
        .locator('[data-roleplay-command="document"]')
        .nth(1);
      await notice.getByRole("button", { name: "Alice used document command!", exact: true }).click();
      await notice.getByRole("button", { name: "Edit", exact: true }).click();
      const editor = page.locator('[data-component="ExpandedTextarea"]');
      await editor.locator("textarea").fill("The archive now opens at noon.\nBring the silver key.");
      await editor.getByRole("button", { name: "Save", exact: true }).click();
      await expect(editor).toBeHidden();
      await page.reload();
      await expect(letter).toContainText("The archive now opens at noon.");

      expect(
        (
          await request.patch(`/api/chats/${fixture.chat.id}/metadata`, {
            data: { roleplayDisplayStyle: "visual-novel" },
          })
        ).ok(),
      ).toBeTruthy();
      await page.reload();
      const paragraph = page.getByRole("region", { name: "Current paragraph" });
      await expect(paragraph.getByRole("article")).toHaveCount(activity.length);
      await expect(paragraph.getByRole("article", { name: "Archive letter (0)", exact: true })).toContainText(
        "Bring the silver key.",
      );
      await paragraph.getByRole("article", { name: "Archive letter (0)", exact: true }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`document-vn-${theme}.png`), animations: "disabled" });
      await expect(page.locator(".mari-chat-input textarea")).toBeInViewport();
      await notice.getByRole("button", { name: "Alice used document command!", exact: true }).click();
      await notice.getByRole("button", { name: "Delete", exact: true }).click();
      const saved = page.waitForResponse(
        (res) => res.request().method() === "PATCH" && res.url().includes("/extra?swipeIndex="),
      );
      await waitForPickerWindow(page.getByRole("dialog"));
      await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
      expect((await saved).ok()).toBeTruthy();
      await page.reload();
      await expect(paragraph.getByRole("article")).toHaveCount(activity.length - 1);
      await expect(paragraph.getByRole("article", { name: "Archive letter (0)", exact: true })).toHaveCount(0);
    } finally {
      await fixture.cleanup();
    }
  });
}
