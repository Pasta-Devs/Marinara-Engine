// Composer attachments in both composers (roleplay ChatInput, Conversation ConversationInput):
// pick, remove, refuse unsupported files, paste, send with an attachment through a fake provider, and /as posting
// the attached picture as the character.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { crc32, deflateSync } from "node:zlib";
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

/** The composer's chip for a file name (the chip row above the input, not the saved message's file chip). */
function chipFor(page: Page, name: string): Locator {
  return page.locator(`[data-composer-attachment="${name}"]`);
}

async function switchChat(page: Page, id: string) {
  await page.evaluate(async (chatId) => {
    const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
    useChatStore.getState().setActiveChatId(chatId);
  }, id);
}

/** A 240x160 two-tone PNG, big enough for the viewer to show it at a readable size. */
function testPicture(rgb: [number, number, number]): Buffer {
  const width = 240;
  const height = 160;
  const rows = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const row = y * (width * 3 + 1);
    for (let x = 0; x < width; x += 1) {
      const shade = x < width / 2 ? 1 : 0.55;
      rows[row + 1 + x * 3] = Math.round(rgb[0] * shade);
      rows[row + 2 + x * 3] = Math.round(rgb[1] * shade);
      rows[row + 3 + x * 3] = Math.round(rgb[2] * shade);
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const mode of MODES) {
  test.describe(`${mode} composer attachments`, () => {
    let provider: ReturnType<typeof createServer>;
    let connectionId = "";
    let characterId = "";
    let chatId = "";
    let providerCalls = 0;

    test.beforeEach(async ({ request }) => {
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
      const address = provider.address();
      if (!address || typeof address === "string") throw new Error("Attachment fixture provider did not bind");
      const connection = await request.post("/api/connections", {
        data: {
          name: "Attachment fixture",
          provider: "custom",
          baseUrl: `http://127.0.0.1:${address.port}/v1`,
          apiKey: "fixture",
          model: "fixture",
          maxContext: 32768,
        },
      });
      expect(connection.ok()).toBeTruthy();
      connectionId = (await connection.json()).id;
      const character = await request.post("/api/characters", {
        data: { data: { name: "Attach fixture", first_mes: "" } },
      });
      expect(character.ok()).toBeTruthy();
      characterId = (await character.json()).id;
      const chat = await request.post("/api/chats", {
        data: { name: `Attachments ${mode}`, mode, characterIds: [characterId], connectionId },
      });
      expect(chat.ok()).toBeTruthy();
      chatId = (await chat.json()).id;
      expect(
        (await request.patch(`/api/chats/${chatId}/metadata`, { data: { enableAgents: false } })).ok(),
      ).toBeTruthy();
    });

    test.afterEach(async ({ request }) => {
      await new Promise<void>((resolve) => provider.close(() => resolve()));
      if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
      if (characterId) await request.delete(`/api/characters/${characterId}`);
      if (connectionId) await request.delete(`/api/connections/${connectionId}`);
    });

    test("picks, removes and refuses files; paste adds a chip", async ({ page }) => {
      await openChat(page, chatId);
      const fileInput = page.locator('input[type="file"]').first();

      await fileInput.setInputFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello notes") });
      const chip = chipFor(page, "notes.txt");
      await expect(chip).toHaveCount(1);
      await chip.getByRole("button", { name: "Remove notes.txt" }).click();
      await expect(chipFor(page, "notes.txt")).toHaveCount(0);

      await fileInput.setInputFiles({
        name: "tool.exe",
        mimeType: "application/octet-stream",
        buffer: Buffer.from("MZ"),
      });
      await expect(page.getByText("tool.exe")).toHaveCount(0);
      await page.waitForTimeout(300);
      await expect(chipFor(page, "tool.exe")).toHaveCount(0);

      await page.locator("textarea[data-chat-composer]").evaluate((textarea) => {
        const data = new DataTransfer();
        data.items.add(new File(["pasted body"], "pasted.txt", { type: "text/plain" }));
        textarea.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      });
      await expect(chipFor(page, "pasted.txt")).toHaveCount(1);
    });

    test("an image chip shows its picture and opens the viewer", async ({ page }, info) => {
      await openChat(page, chatId);
      await page
        .locator('input[type="file"]')
        .first()
        .setInputFiles([
          { name: "photo-a.png", mimeType: "image/png", buffer: testPicture([230, 90, 120]) },
          { name: "photo-b.png", mimeType: "image/png", buffer: testPicture([90, 140, 230]) },
        ]);
      await expect(chipFor(page, "photo-a.png").locator("img")).toBeVisible();
      await expect(chipFor(page, "photo-b.png").locator("img")).toBeVisible();

      await page.getByRole("button", { name: "View photo-a.png" }).click();
      const close = page.getByRole("button", { name: "Close image" });
      await expect(close).toBeVisible();
      // Two pictures attached: the viewer can step to the other one.
      await expect(page.getByRole("button", { name: "Next image" }).first()).toBeVisible();
      const path = info.outputPath(`chip-viewer-${mode}.png`);
      await page.screenshot({ path, animations: "disabled" });
      await info.attach(`${mode} chip viewer`, { path, contentType: "image/png" });
      await page.keyboard.press("Escape");
      await expect(close).toBeHidden();
      await expect(chipFor(page, "photo-a.png")).toHaveCount(1);

      // Remove takes the chip away without opening the viewer.
      await page.getByRole("button", { name: "Remove photo-a.png" }).click();
      await expect(chipFor(page, "photo-a.png")).toHaveCount(0);
      await expect(close).toHaveCount(0);
      const chipsPath = info.outputPath(`chip-row-${mode}.png`);
      await chipFor(page, "photo-b.png").screenshot({ path: chipsPath });
      await info.attach(`${mode} image chip`, { path: chipsPath, contentType: "image/png" });
    });

    test("a chat keeps its files while another chat is open", async ({ page, request }) => {
      const other = await request.post("/api/chats", {
        data: { name: `Attachments ${mode} other`, mode, characterIds: [characterId], connectionId },
      });
      expect(other.ok()).toBeTruthy();
      const otherChatId = (await other.json()).id as string;
      try {
        await openChat(page, chatId);
        await page
          .locator('input[type="file"]')
          .first()
          .setInputFiles({ name: "kept.txt", mimeType: "text/plain", buffer: Buffer.from("kept body") });
        await expect(chipFor(page, "kept.txt")).toHaveCount(1);

        // The other chat starts without it, and coming back brings it back.
        await switchChat(page, otherChatId);
        await expect(page.locator("textarea[data-chat-composer]")).toBeVisible();
        await expect(chipFor(page, "kept.txt")).toHaveCount(0);
        await switchChat(page, chatId);
        await expect(chipFor(page, "kept.txt")).toHaveCount(1);

        // Removed files stay removed after another round trip.
        await page.getByRole("button", { name: "Remove kept.txt" }).click();
        await expect(chipFor(page, "kept.txt")).toHaveCount(0);
        await switchChat(page, otherChatId);
        await expect(page.locator("textarea[data-chat-composer]")).toBeVisible();
        await switchChat(page, chatId);
        await expect(page.locator("textarea[data-chat-composer]")).toBeVisible();
        await expect(chipFor(page, "kept.txt")).toHaveCount(0);
      } finally {
        await request.delete(`/api/chats/${otherChatId}?force=true`);
      }
    });

    test("send saves the attachment on the user message", async ({ page, request }) => {
      await openChat(page, chatId);
      await page
        .locator('input[type="file"]')
        .first()
        .setInputFiles({ name: "sent.txt", mimeType: "text/plain", buffer: Buffer.from("sent body") });
      await expect(chipFor(page, "sent.txt")).toHaveCount(1);
      await page.locator("textarea[data-chat-composer]").fill("Here is a file.");
      const send = page.locator(mode === "roleplay" ? "button.mari-chat-send-btn" : "button:has(svg.lucide-send)");
      await send.click();
      await expect(chipFor(page, "sent.txt")).toHaveCount(0);

      await expect
        .poll(async () => {
          const messages = (await (await request.get(`/api/chats/${chatId}/messages`)).json()) as Array<{
            role: string;
            content: string;
            extra?: unknown;
          }>;
          const user = messages.find(
            (message) => message.role === "user" && message.content.includes("Here is a file."),
          );
          if (!user) return null;
          const extra = typeof user.extra === "string" ? JSON.parse(user.extra) : user.extra;
          return (
            extra as { attachments?: Array<{ name?: string; filename?: string; type: string }> } | null
          )?.attachments?.map((attachment) => attachment.name ?? attachment.filename);
        })
        .toEqual(["sent.txt"]);
      // The server saves the files before it calls the provider, so the message can show up first.
      await expect.poll(() => providerCalls).toBeGreaterThan(0);
    });

    test("/as posts the attached picture as the character (#10674)", async ({ page, request }, info) => {
      await openChat(page, chatId);
      const composer = page.locator("textarea[data-chat-composer]");
      const send = page.locator(mode === "roleplay" ? "button.mari-chat-send-btn" : "button:has(svg.lucide-send)");
      const fileInput = page.locator('input[type="file"]').first();
      const characterMessages = async () => {
        const messages = (await (await request.get(`/api/chats/${chatId}/messages`)).json()) as Array<{
          role: string;
          content: string;
          characterId?: string | null;
          extra?: unknown;
        }>;
        return messages
          .filter((message) => message.role === "assistant" && message.characterId === characterId)
          .map((message) => {
            const extra = (typeof message.extra === "string" ? JSON.parse(message.extra) : message.extra) as {
              attachments?: Array<{ name?: string }>;
            } | null;
            return [message.content, extra?.attachments?.map((attachment) => attachment.name) ?? []];
          });
      };

      // With text: the character's message carries the picture.
      await fileInput.setInputFiles({ name: "sunset.png", mimeType: "image/png", buffer: testPicture([230, 120, 60]) });
      await expect(chipFor(page, "sunset.png")).toHaveCount(1);
      await composer.fill('/as "Attach fixture" Look what I found.');
      await send.click();
      await expect(chipFor(page, "sunset.png")).toHaveCount(0);
      await expect.poll(characterMessages).toEqual([["Look what I found.", ["sunset.png"]]]);

      // No text: the picture alone, posted as the character, and nobody is asked to reply.
      await fileInput.setInputFiles({ name: "ocean.png", mimeType: "image/png", buffer: testPicture([60, 130, 230]) });
      await expect(chipFor(page, "ocean.png")).toHaveCount(1);
      await composer.fill('/as "Attach fixture"');
      await send.click();
      await expect.poll(characterMessages).toEqual([
        ["Look what I found.", ["sunset.png"]],
        ["", ["ocean.png"]],
      ]);
      expect(providerCalls).toBe(0);
      expect(
        (await (await request.get(`/api/chats/${chatId}/messages`)).json()).some(
          (message: { role: string }) => message.role === "user",
        ),
      ).toBe(false);

      await page.waitForTimeout(600);
      const path = info.outputPath(`as-pictures-${mode}.png`);
      await page.screenshot({ path, animations: "disabled" });
      await info.attach(`${mode} /as pictures`, { path, contentType: "image/png" });
    });
  });
}
