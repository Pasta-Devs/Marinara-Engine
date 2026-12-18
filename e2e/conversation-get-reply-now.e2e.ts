// Get reply now (#10980). A Conversation character who is offline leaves your message unanswered: the chat shows a
// row under it in place of the toast, with their activity and Get reply now. The row stays after a reload, and Get reply
// now asks for a reply despite the schedule, after which the row is gone.
import { expect, test, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

async function openChat(page: Page, chatId: string) {
  page.setDefaultTimeout(10_000);
  page.setDefaultNavigationTimeout(30_000);
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation"],
    enterToSendConvo: true,
    appAccentPulseMode: false,
  });
  await page.addInitScript(
    ({ id, version }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", version);
    },
    { id: chatId, version },
  );
  await page.goto("/");
}

test("Get reply now answers for an offline character", async ({ page, request }, info) => {
  const provider = createServer(async (incoming, response) => {
    for await (const _chunk of incoming) void _chunk;
    const content = "sorry, was asleep. hi!";
    response.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
    response.end(
      `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
    );
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const address = provider.address();
  if (!address || typeof address === "string") throw new Error("Fixture did not bind");
  const resources: string[] = [];
  const create = async (path: string, data: unknown) => {
    const response = await request.post(path, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
    const value = await response.json();
    resources.unshift(`${path}/${value.id}`);
    return value;
  };
  try {
    const connection = await create("/api/connections", {
      name: "Get reply now fixture",
      provider: "custom",
      baseUrl: `http://127.0.0.1:${address.port}/v1`,
      apiKey: "synthetic-test-key",
      model: "presence-fixture",
      maxContext: 32768,
      treatAsLocalEndpoint: true,
    });
    const character = await create("/api/characters", {
      data: {
        name: "Jubilee",
        extensions: {
          conversationStatusOverride: { status: "offline", activity: "sleeping", createdAt: new Date().toISOString() },
        },
      },
    });
    const chat = await create("/api/chats", {
      name: "Get reply now",
      mode: "conversation",
      characterIds: [character.id],
      connectionId: connection.id,
    });
    const metadata = await request.patch(`/api/chats/${chat.id}/metadata`, {
      data: { enableAgents: false, enableTools: false },
    });
    expect(metadata.ok(), await metadata.text()).toBeTruthy();

    await openChat(page, chat.id);
    const composer = page.locator("textarea[data-chat-composer]");
    await composer.fill("hey");
    await composer.press("Enter");
    const row = page.getByText("Jubilee is offline · sleeping", { exact: true });
    const button = page.getByRole("button", { name: "Get reply now", exact: true });
    await expect(row).toBeVisible();
    await expect(button).toBeVisible();
    await expect(page.getByText(/Offline; they can reply when they are back online/u)).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("offline-row.png"), animations: "disabled" });

    // The server marked the message, so the row is still there after a reload.
    await page.reload();
    await expect(row).toBeVisible();

    const generate = page.waitForRequest((req) => req.url().endsWith("/api/generate") && req.method() === "POST");
    await button.click();
    expect((await generate).postDataJSON()).toMatchObject({
      chatId: chat.id,
      presenceBypass: "reply-now",
      forCharacterId: character.id,
    });
    await expect(page.getByText("sorry, was asleep. hi!")).toBeVisible();
    await expect(row).toHaveCount(0);
    await expect(button).toHaveCount(0);
  } finally {
    for (const path of resources) await request.delete(path).catch(() => undefined);
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});
