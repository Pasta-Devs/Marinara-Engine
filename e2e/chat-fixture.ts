import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { prepareApp, type UIStateSeed } from "./ui-state-fixture.js";

export type ChatMode = "conversation" | "roleplay" | "game";

/** Game metadata for a session already under way, so the chat opens on the game rather than its setup. */
export const activeGame = (gameId: string) => ({
  gameId,
  gameSessionStatus: "active",
  gameSessionNumber: 1,
  gameIntroPresented: true,
});

/**
 * Create a chat through the API, then save `metadata` to it and post `messages` in order. Any other field goes to
 * the create request as it is (connectionId, personaId, promptPresetId). Returns the chat as the server created it.
 */
export async function createChat(
  request: APIRequestContext,
  {
    metadata = {},
    messages = [],
    ...fields
  }: {
    name: string;
    mode: ChatMode;
    characterIds?: string[];
    metadata?: Record<string, unknown>;
    messages?: Record<string, unknown>[];
    [field: string]: unknown;
  },
) {
  const created = await request.post("/api/chats", { data: { characterIds: [], ...fields } });
  expect(created.ok(), await created.text()).toBeTruthy();
  const chat = (await created.json()) as { id: string; metadata: Record<string, unknown> };
  if (Object.keys(metadata).length > 0) {
    const patched = await request.patch(`/api/chats/${chat.id}/metadata`, { data: metadata });
    expect(patched.ok(), await patched.text()).toBeTruthy();
  }
  for (const message of messages) {
    const posted = await request.post(`/api/chats/${chat.id}/messages`, { data: message });
    expect(posted.ok(), await posted.text()).toBeTruthy();
  }
  return chat;
}

/** Open the app on a chat as a returning user (see prepareApp) and wait for its message box. */
export async function openChat(page: Page, chatId: string, ui: UIStateSeed = {}) {
  await prepareApp(page, { chatId, ui });
  await page.goto("/");
  // The first load on a cold dev server compiles the app, which can outlast the default 10 s.
  await expect(page.locator("textarea[data-chat-composer]")).toBeVisible({ timeout: 30_000 });
}
