// #7034: Chat branches, Chat summary, Active context, Author's notes, Agent activity and Gallery moved from
// the chat's top buttons into Chat settings drawers, and Search messages sits under Profile setup.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { prepareApp, seedUIState } from "./ui-state-fixture.js";
import {
  chatSettingsDrawer,
  drawerToggle,
  openChatSettings,
  openChatSettingsTool,
  type ChatSettingsTool,
} from "./chat-settings-tools.js";
import { createChat as createApiChat, activeGame } from "./chat-fixture.js";

type ChatMode = "conversation" | "roleplay" | "game";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

async function createChat(request: APIRequestContext, mode: ChatMode) {
  const chat = await createApiChat(request, {
    name: `${mode} Chat settings tools`,
    mode,
    metadata:
      mode === "game" ? activeGame("chat-settings-tools-game") : mode === "roleplay" ? { enableAgents: true } : {},
    messages: mode === "game" ? [{ role: "assistant", content: "The tools test game begins." }] : [],
  });
  return { id: chat.id, mode };
}

async function setActiveChat(page: Page, chatId: string) {
  await page.evaluate(async (nextChatId) => {
    const module = (await import("/src/stores/chat.store.ts" as string)) as PageChatStoreModule;
    module.useChatStore.getState().setActiveChatId(nextChatId);
  }, chatId);
}

/** Top edge of each element, so the visual order (CSS `order`) can be compared. */
async function tops(locators: Locator[]) {
  return Promise.all(locators.map(async (locator) => (await locator.boundingBox())?.y ?? Number.NaN));
}

const TOOLS: Record<ChatMode, ChatSettingsTool[]> = {
  roleplay: ["chat-branches", "chat-summary", "active-context", "agent-activity", "author-notes", "gallery"],
  conversation: ["chat-branches", "active-context", "gallery"],
  game: ["chat-branches", "active-context", "gallery"],
};

// The removed top buttons, by their old accessible names.
const REMOVED_BUTTONS = [
  /^Switch branch/u,
  /^Chat summary/u,
  /^Active context$/u,
  /^Author.s notes$/u,
  /^Agents & Actions/u,
  /^Gallery$/u,
  /^Search messages$/u,
];

test("chat tools live in Chat settings in every mode and their top buttons are gone", async ({
  page,
  request,
}, testInfo) => {
  const mobile = testInfo.project.name.includes("mobile");
  const chats = [
    await createChat(request, "roleplay"),
    await createChat(request, "conversation"),
    await createChat(request, "game"),
  ];
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
    });
    await page.addInitScript(
      ({ chatId, version }) => {
        localStorage.setItem("marinara:whats-new:seen-version", version);
        localStorage.setItem("marinara-active-chat-id", chatId);
      },
      { chatId: chats[0]!.id, version: APP_VERSION },
    );
    await page.goto("/");

    for (const [index, chat] of chats.entries()) {
      if (index > 0) await setActiveChat(page, chat.id);
      const root = page.locator(`[data-chat-mode="${chat.mode}"]`);
      await expect(root).toBeVisible();

      // Phones have no chat menu any more: Chat settings is in the topbar, the rest are bubbles.
      if (mobile) {
        await expect(
          page.getByRole("button", { name: /^(More options|Game actions)$/u }).filter({ visible: true }),
        ).toHaveCount(0);
      }
      for (const name of REMOVED_BUTTONS) {
        await expect(page.getByRole("button", { name }).filter({ visible: true }), `${chat.mode}: ${name}`).toHaveCount(
          0,
        );
      }

      const settings = await openChatSettings(page);
      for (const name of REMOVED_BUTTONS) {
        await expect(root.getByRole("button", { name }).filter({ visible: true })).toHaveCount(0);
      }

      // Search messages: inline under Profile setup (Conversation and Roleplay only).
      const search = settings.locator("[data-chat-settings-search]");
      const chatName = settings.locator('[data-chat-settings-section="chat-name"]');
      const branches = chatSettingsDrawer(page, "chat-branches");
      if (chat.mode === "game") {
        await expect(search).toHaveCount(0);
      } else {
        const searchDrawer = chatSettingsDrawer(page, "message-search");
        const toggle = searchDrawer.locator(":scope > .mari-drawer__header [data-drawer-toggle]");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(search).toHaveCount(0);
        const help = searchDrawer.getByRole("button", { name: "Show help", exact: true });
        await help.click();
        await expect(
          page.getByText("Search for messages in the chat history, bookmarks, or removed messages.", { exact: true }),
        ).toBeVisible();
        await help.press("Escape");
        await openChatSettingsTool(page, "message-search");
        await expect(search.getByRole("searchbox", { name: "Search messages in this chat" })).toBeVisible();
        const [searchTop, nameTop] = await tops([search, chatName]);
        expect(searchTop, `${chat.mode}: Search sits above Chat name`).toBeLessThan(nameTop!);
      }

      // Chat branches directly under Chat name.
      const [nameTop, branchesTop] = await tops([chatName, branches]);
      expect(branchesTop, `${chat.mode}: Chat Branches under Chat name`).toBeGreaterThan(nameTop!);
      const nextAfterName = await chatName.evaluate((element) => {
        const siblings = Array.from(element.parentElement!.children).filter((child) => child.getClientRects().length);
        const sorted = siblings.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        const next = sorted[sorted.indexOf(element) + 1];
        return next?.getAttribute("data-drawer") ?? next?.querySelector("[data-drawer]")?.getAttribute("data-drawer");
      });
      expect(nextAfterName).toBe(`${chat.mode}-chat-branches`);

      // Chat summary under Lorebooks, Active context under Chat summary, then Agents, Agent activity (its own
      // section) and Author's notes.
      const lorebooks = settings.locator('[data-chat-settings-section="lorebooks"]');
      const activeContext = chatSettingsDrawer(page, "active-context");
      const gallery = chatSettingsDrawer(page, "gallery");
      if (chat.mode === "roleplay") {
        const summary = chatSettingsDrawer(page, "chat-summary");
        const agents = chatSettingsDrawer(page, "agents");
        const activity = chatSettingsDrawer(page, "agent-activity");
        const notes = chatSettingsDrawer(page, "author-notes");
        const order = await tops([lorebooks, summary, activeContext, agents, activity, notes, gallery]);
        expect(order, "roleplay drawer order").toEqual([...order].sort((a, b) => a - b));
      } else {
        await expect(chatSettingsDrawer(page, "chat-summary")).toHaveCount(0);
        await expect(chatSettingsDrawer(page, "author-notes")).toHaveCount(0);
        await expect(chatSettingsDrawer(page, "agent-activity")).toHaveCount(0);
        const order = await tops([lorebooks, activeContext, gallery]);
        expect(order, `${chat.mode} drawer order`).toEqual([...order].sort((a, b) => a - b));
      }

      // Each drawer opens its content and can pop out like the other sections (into a bubble on a phone).
      for (const tool of TOOLS[chat.mode]) {
        const drawer = await openChatSettingsTool(page, tool);
        await expect(drawer.locator(':scope > .mari-drawer__header [data-drawer-control="pop-out"]')).toHaveCount(1);
        const body = drawer.locator(":scope > .mari-drawer__body");
        await expect(body).toBeVisible();
        if (tool === "chat-branches") await expect(body.getByRole("button", { name: "Stats" })).toBeVisible();
        if (tool === "chat-summary") await expect(body).toContainText("Automatic summaries");
        if (tool === "author-notes") {
          await expect(body.getByRole("textbox", { name: "Author's notes", exact: true })).toBeVisible();
        }
        if (tool === "agent-activity") {
          // Not nested in Agents any more.
          await expect(chatSettingsDrawer(page, "agents").locator("[data-drawer$='-agent-activity']")).toHaveCount(0);
          await expect(body).toContainText("No agent activity yet");
        }
        if (tool === "gallery") {
          await expect(body.getByRole("searchbox", { name: "Search gallery images", exact: true })).toBeVisible();
        }
        if (tool === "active-context") await expect(body).not.toBeEmpty();
      }
      await page.screenshot({ path: testInfo.outputPath(`chat-tools-${chat.mode}.png`), animations: "disabled" });

      // The window reflows to its width: no sideways scroll in the narrowest Chat settings.
      const overflow = await settings.evaluate((element) => {
        const area = element.querySelector<HTMLElement>(".\\@container");
        return area ? area.scrollWidth - area.clientWidth : 0;
      });
      expect(overflow, `${chat.mode}: Chat settings scrolls sideways`).toBeLessThanOrEqual(1);
      await settings.locator('[data-window-control="close"]').click();
      await expect(settings).toHaveCount(0);
    }
  } finally {
    await Promise.all(chats.map((chat) => request.delete(`/api/chats/${chat.id}?force=true`)));
  }
});

// #7322: the Agent activity icon turns into a spinner while agents work, and a steady dot shows after one
// fails until Agent activity is opened. The failures stay there for Retry.
test("the Agent activity icon shows running and failed agents until it is opened", async ({ page, request }) => {
  const chat = await createChat(request, "roleplay");
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["roleplay"],
    });
    await page.addInitScript(
      ({ chatId, version }) => {
        localStorage.setItem("marinara:whats-new:seen-version", version);
        localStorage.setItem("marinara-active-chat-id", chatId);
      },
      { chatId: chat.id, version: APP_VERSION },
    );
    await page.goto("/");
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    await openChatSettings(page);
    const toggle = drawerToggle(chatSettingsDrawer(page, "agent-activity"));
    await toggle.scrollIntoViewIfNeeded();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    const icon = toggle.locator(".mari-agent-activity-icon");
    const dot = icon.locator(".mari-agent-activity-icon__dot");
    await expect(icon).toBeVisible();
    await expect(icon).not.toHaveAttribute("data-running");
    await expect(dot).toHaveCount(0);

    const agents = (action: "run" | "stop" | "fail") =>
      page.evaluate(
        async ({ chatId, action }) => {
          const module = (await import("/src/stores/agent.store.ts" as string)) as PageAgentStoreModule;
          const store = module.useAgentStore.getState();
          if (action === "fail") {
            store.setFailedAgentFailures(
              [
                {
                  agentType: "world-state",
                  agentName: "World State",
                  error: "Provider call failed",
                  reasonLabel: null,
                  retryTarget: null,
                },
              ],
              chatId,
            );
          } else store.setProcessing(action === "run", chatId);
        },
        { chatId: chat.id, action },
      );

    await agents("run");
    await expect(icon).toHaveAttribute("data-running", "true");
    await expect(toggle).toHaveAccessibleName(/Agents are running/u);
    await agents("fail");
    await agents("stop");
    await expect(icon).not.toHaveAttribute("data-running");
    await expect(dot).toBeVisible();
    await expect(toggle).toHaveAccessibleName(/1 agent failed/u);
    // The theme's accent held steady, so Accent Pulse never makes it flash.
    await expect(dot).toHaveCSS("animation-name", "none");

    await toggle.click();
    await expect(dot).toHaveCount(0);
    await expect(icon).not.toHaveAttribute("data-failed");
    const body = chatSettingsDrawer(page, "agent-activity").locator(":scope > .mari-drawer__body");
    await expect(body.getByRole("button", { name: /Retry failed agents/u })).toBeVisible();

    // A later failure shows the dot again while Agent activity is closed.
    await toggle.click();
    await agents("fail");
    await expect(dot).toBeVisible();
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});

// #11942: Backfill trackers, next to Re-run trackers.
test("Backfill trackers shows its cost and progress, saves nothing when stopped, and shows the end state", async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  /** Held steps, oldest first; each answers once it is called. */
  const held: Array<() => void> = [];
  const asked: string[] = [];
  const provider = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(Buffer.from(chunk));
    if (request.method !== "POST") {
      response.writeHead(404).end();
      return;
    }
    const body = JSON.parse(Buffer.concat(chunks).toString()) as { stream?: boolean; messages: unknown };
    asked.push(JSON.stringify(body.messages));
    await new Promise<void>((resolve) => held.push(resolve));
    const content = JSON.stringify({ location: `Harbor ${asked.length}`, weather: "Fog" });
    response.writeHead(200, { "content-type": body.stream ? "text/event-stream" : "application/json" });
    response.end(
      body.stream
        ? `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`
        : JSON.stringify({ choices: [{ message: { content }, finish_reason: "stop" }] }),
    );
  });
  await new Promise<void>((resolve) => provider.listen(0, "127.0.0.1", resolve));
  const { port } = provider.address() as { port: number };
  const post = async (path: string, data: unknown) => {
    const response = await request.post(`/api/${path}`, { data });
    expect(response.ok(), await response.text()).toBeTruthy();
    return (await response.json()) as { id: string };
  };
  const connection = await post("connections", {
    name: "Backfill stand-in",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${port}/v1`,
    model: "fixture",
    apiKey: "",
  });
  const trackers: Array<{ id: string }> = [];
  for (const [type, name] of [
    ["world-state", "World State"],
    ["quest", "Quest Tracker"],
  ]) {
    trackers.push(
      await post("agents", {
        type,
        name,
        phase: "post_processing",
        connectionId: connection.id,
        promptTemplate: "Return JSON.",
        settings: { customCapabilities: { edit_trackers: true } },
      }),
    );
  }
  const chat = await createApiChat(request, {
    name: "Backfill trackers",
    mode: "roleplay",
    connectionId: connection.id,
    metadata: { enableAgents: true, activeAgentIds: ["world-state", "quest"] },
    messages: Array.from({ length: 12 }, (_, index) => ({
      role: index % 2 === 0 ? ("user" as const) : ("assistant" as const),
      content: `Message ${index + 1}.`,
    })),
  });
  const location = async () =>
    ((await (await request.get(`/api/chats/${chat.id}/game-state`)).json()) as { location?: string } | null)
      ?.location ?? null;
  try {
    await prepareApp(page, { chatId: chat.id });
    await page.goto("/");
    const open = async (name: string) => {
      const activity = await openChatSettingsTool(page, "agent-activity");
      await activity.getByRole("button", { name, exact: true }).click();
      const dialog = page.getByRole("dialog", { name: "Backfill trackers" });
      await expect(dialog).toBeVisible();
      return dialog;
    };

    let dialog = await open("Backfill trackers");
    await expect(dialog.getByText("1 step, about 1 request.")).toBeVisible();
    await dialog.getByRole("checkbox", { name: "Quest Tracker" }).uncheck();
    await dialog.getByLabel("Messages per step").fill("5");
    await dialog.getByLabel("Messages per step").blur();
    await expect(dialog.getByText("3 steps, about 3 requests.")).toBeVisible();
    await expect(dialog.getByRole("checkbox", { name: "Keep values that are already filled in" })).toBeChecked();

    // Every control is a 44 px target on a phone.
    if (await page.evaluate(() => matchMedia("(max-width: 639px)").matches)) {
      const controls = dialog.locator("label:has(input), input[inputmode], .mari-modal-panel button:not([aria-label])");
      for (const box of await controls.evaluateAll((all) =>
        all.map((element) => element.getBoundingClientRect().height),
      ))
        expect(box).toBeGreaterThanOrEqual(44);
    }

    // It runs on with the dialog closed, holds the chat's agents busy, and Stop leaves the chat as it was.
    await dialog.getByRole("button", { name: "Start backfill" }).click();
    await expect(dialog.getByText("Reading messages 1–5 (step 1 of 3)")).toBeVisible();
    await expect.poll(() => held.length).toBe(1);
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toBeHidden();
    const activity = await openChatSettingsTool(page, "agent-activity");
    await expect(activity.getByRole("button", { name: "Running..." })).toBeDisabled();
    held.shift()!();
    dialog = await open("Show backfill progress");
    await expect(dialog.getByText("Reading messages 6–10 (step 2 of 3)")).toBeVisible();
    await expect(dialog.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "1");
    await dialog.getByRole("button", { name: "Stop", exact: true }).click();
    await expect(page.getByText("Backfill stopped. Nothing was saved.")).toBeVisible();
    expect(await location()).toBeNull();

    // Left to finish, it closes the dialog, also one that was opened again, and the trackers show the end of it.
    asked.length = 0;
    held.splice(0).forEach((answer) => answer());
    await dialog.getByRole("checkbox", { name: "Quest Tracker" }).uncheck();
    await dialog.getByRole("radio", { name: "Last messages" }).check();
    await dialog.getByRole("textbox", { name: "Last messages" }).fill("4");
    await expect(dialog.getByText("1 step, about 1 request.")).toBeVisible();
    await dialog.getByRole("button", { name: "Start backfill" }).click();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    // Leaving the chat and coming back shows it as busy until the end, and no longer.
    for (const id of [null, chat.id]) {
      await page.evaluate(async (chatId) => {
        const path = "/src/stores/chat.store.ts";
        const { useChatStore } = await import(path);
        useChatStore.getState().setActiveChatId(chatId);
      }, id);
    }
    await expect(page.getByRole("button", { name: "Stop generating" })).toBeVisible();
    dialog = await open("Show backfill progress");
    await expect.poll(() => held.length).toBeGreaterThan(0);
    held.splice(0).forEach((answer) => answer());
    await expect(page.getByText("The trackers caught up with the chat.")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Stop generating" })).toHaveCount(0);
    expect(asked[0]).toContain("Message 9.");
    expect(asked[0]).not.toContain("Message 8.");
    expect(await location()).toMatch(/^Harbor/u);
  } finally {
    held.splice(0).forEach((answer) => answer());
    await request.delete(`/api/chats/${chat.id}?force=true`);
    for (const tracker of trackers) await request.delete(`/api/agents/${tracker.id}`);
    await request.delete(`/api/connections/${connection.id}`);
    await new Promise<void>((resolve) => {
      provider.closeAllConnections();
      provider.close(() => resolve());
    });
  }
});
