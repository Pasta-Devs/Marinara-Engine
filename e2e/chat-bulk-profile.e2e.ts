// The chats list's select mode applies a settings profile to many chats at once (#10603). A profile with autonomous
// messages and cross-chat awareness off turns both off in every picked chat, while each keeps its own Model.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { waitForPickerWindow } from "./character-picker.js";
import { waitForSidebar } from "./topbar-navigation.js";
import { chooseMoreAction } from "./library-toolbar.js";
import { seedUIState } from "./ui-state-fixture.js";
import { readFileSync } from "node:fs";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/** A fresh install greets with What's New, which would cover the sidebar. */
async function skipWhatsNew(page: Page) {
  await page.addInitScript((version) => localStorage.setItem("marinara:whats-new:seen-version", version), APP_VERSION);
}

/**
 * The server keeps one UI settings copy for every browser, and it wins over the seeded one. An earlier spec on the
 * same server can leave the sidebar closed there (avatar-preview seeds it closed), so this page reads none.
 */
const keepSeededUiSettings = (page: Page) =>
  page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));

type ChatRow = { id: string; connectionId: string | null; metadata: Record<string, unknown> | string };

const readChat = async (request: APIRequestContext, id: string) => {
  const chat = (await (await request.get(`/api/chats/${id}`)).json()) as ChatRow;
  const metadata = typeof chat.metadata === "string" ? JSON.parse(chat.metadata) : chat.metadata;
  return { ...chat, metadata: metadata as Record<string, unknown> };
};

/** The fixture's Model has no reachable address; the panels that list its models get an empty list. */
/** Screenshots wait for a window's open animation to end. */
const settled = (dialog: Locator) =>
  dialog.evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );

async function serveEmptyModelLists(page: Page) {
  await page.route("**/api/connections/*/models*", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ models: [] }) }),
  );
}

test("Profile in select mode turns the picked chats quiet and keeps their Model", async ({
  page,
  request,
}, testInfo) => {
  const connectionResponse = await request.post("/api/connections", {
    data: {
      name: "Bulk Profile Fixture",
      provider: "custom",
      baseUrl: "http://127.0.0.1:9/v1",
      model: "fixture",
      apiKey: "fixture",
    },
  });
  expect(connectionResponse.ok()).toBeTruthy();
  const connection = (await connectionResponse.json()) as { id: string };
  const names = ["Bulk Profile Busy One", "Bulk Profile Busy Two"];
  const chats: Array<{ id: string }> = [];
  // The two mobile projects share one server: each run gets its own profile name.
  const profileName = `Quiet chats ${testInfo.project.name} ${Math.random().toString(36).slice(2, 8)}`;
  const profileResponse = await request.post("/api/chat-presets", {
    data: {
      name: profileName,
      mode: "conversation",
      settings: { metadata: { autonomousMessages: false, crossChatAwareness: false } },
    },
  });
  expect(profileResponse.ok()).toBeTruthy();
  const profile = (await profileResponse.json()) as { id: string };
  try {
    for (const name of names) {
      const created = await request.post("/api/chats", {
        data: { name, mode: "conversation", characterIds: [], connectionId: connection.id },
      });
      expect(created.ok()).toBeTruthy();
      const chat = (await created.json()) as { id: string };
      chats.push(chat);
      expect((await request.patch(`/api/chats/${chat.id}`, { data: { connectionId: connection.id } })).ok()).toBe(true);
      expect(
        (
          await request.patch(`/api/chats/${chat.id}/metadata`, {
            data: { autonomousMessages: true, crossChatAwareness: true },
          })
        ).ok(),
      ).toBe(true);
    }
    for (const chat of chats) {
      const before = await readChat(request, chat.id);
      expect(before.connectionId).toBe(connection.id);
      expect(before.metadata.autonomousMessages).toBe(true);
    }

    await serveEmptyModelLists(page);
    await keepSeededUiSettings(page);
    await skipWhatsNew(page);
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: true });
    await page.addInitScript((activeChatId) => {
      localStorage.setItem("marinara-active-chat-id", activeChatId);
    }, chats[0]!.id);
    await page.goto("/");

    const sidebar = page.locator('[data-component="ChatSidebar"]');
    await expect(sidebar).toBeVisible();
    await waitForSidebar(page);
    await chooseMoreAction(sidebar, "Select chats");
    for (const chat of chats) await sidebar.locator(`[data-chat-id="${chat.id}"]`).click();

    const actionBar = sidebar.locator(".mari-selection-action-bar");
    await expect(actionBar).toContainText("2 selected");
    const profileAction = actionBar.getByRole("button", { name: "Profile", exact: true });
    await expect(profileAction).toBeEnabled();
    await actionBar.screenshot({ path: testInfo.outputPath("action-bar.png") });

    await profileAction.click();
    const picker = page.getByRole("dialog", { name: "Profile" });
    await expect(picker).toBeVisible();
    await settled(picker);
    await page.screenshot({ path: testInfo.outputPath("picker.png") });
    await waitForPickerWindow(picker);
    await picker.getByRole("button", { name: profileName, exact: true }).click();

    const confirm = page.getByRole("dialog", { name: `Apply ${profileName} to 2 chats?` });
    await expect(confirm).toBeVisible();
    const switchAll = confirm.getByRole("checkbox", {
      name: "Also switch their Model, prompt preset and persona to the profile's",
    });
    await expect(switchAll).not.toBeChecked();
    await settled(confirm);
    await page.screenshot({ path: testInfo.outputPath("confirm.png") });
    await waitForPickerWindow(confirm);
    await confirm.getByRole("button", { name: "Apply profile", exact: true }).click();

    await expect(page.getByText(`Applied ${profileName} to 2 chats`)).toBeVisible();
    for (const chat of chats) {
      await expect
        .poll(async () => {
          const { connectionId, metadata } = await readChat(request, chat.id);
          return {
            connectionId,
            autonomous: metadata.autonomousMessages,
            crossChat: metadata.crossChatAwareness,
          };
        })
        .toEqual({ connectionId: connection.id, autonomous: false, crossChat: false });
    }
    // Every chat applied, so select mode ends.
    await expect(actionBar).toBeHidden();
  } finally {
    await Promise.all(chats.map((chat) => request.delete(`/api/chats/${chat.id}`).catch(() => undefined)));
    await request.delete(`/api/connections/${connection.id}`).catch(() => undefined);
    await request.delete(`/api/chat-presets/${profile.id}`).catch(() => undefined);
  }
});

test("the Game tab keeps Move in the bottom row and has no Profile action @desktop-only", async ({ page, request }) => {
  // Not the open chat: an open new Game shows its setup window over the app.
  const created = await request.post("/api/chats", {
    data: { name: "Bulk Profile Game", mode: "game", characterIds: [] },
  });
  expect(created.ok()).toBeTruthy();
  const chat = (await created.json()) as { id: string };
  try {
    await keepSeededUiSettings(page);
    await skipWhatsNew(page);
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: true });
    await page.goto("/");
    const sidebar = page.locator('[data-component="ChatSidebar"]');
    await sidebar.locator('[data-chat-mode-tab="game"]').click();
    await expect(sidebar.locator(`[data-chat-id="${chat.id}"]`)).toBeVisible();
    await chooseMoreAction(sidebar, "Select chats");
    const actionBar = sidebar.locator(".mari-selection-action-bar");
    await expect(actionBar.getByRole("button", { name: "Move", exact: true })).toBeVisible();
    await expect(actionBar.getByRole("button", { name: "Profile", exact: true })).toHaveCount(0);
  } finally {
    await request.delete(`/api/chats/${chat.id}`).catch(() => undefined);
  }
});
