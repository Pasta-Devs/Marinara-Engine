// #10479: Persona Stats fields in the Roleplay HUD. With RPG pools, Outfit and Custom fields switched on, the
// persona shows its live pools under the bars (behind a thin divider), an outfit line and its custom fields, in
// both tracker styles: the Tracker Panel and the Tracker window. With the default switches none of them show,
// even when the chat holds their values.
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const ALL_FIELDS_ON = {
  personaFieldsOn: ["status", "stats", "pools", "outfit", "customFields"],
  personaCustomFields: ["Reputation"],
};

async function createPersonaChat(request: APIRequestContext) {
  const response = await request.post("/api/chats", {
    data: { name: "Persona fields chat", mode: "roleplay", characterIds: [] },
  });
  expect(response.ok()).toBeTruthy();
  const chat = (await response.json()) as { id: string };
  const metadata = await request.patch(`/api/chats/${chat.id}/metadata`, {
    data: { enableAgents: true, activeAgentIds: ["persona-stats"] },
  });
  expect(metadata.ok()).toBeTruthy();
  const state = await request.patch(`/api/chats/${chat.id}/game-state`, {
    data: {
      manual: true,
      personaStats: [{ name: "Stamina", value: 6, max: 10, color: "#22c55e" }],
      personaPools: [
        { name: "HP", value: 35, max: 100, color: "#ef4444" },
        { name: "MP", value: 120, max: 350, color: "#3b82f6" },
      ],
      playerStats: {
        stats: [],
        attributes: null,
        skills: {},
        inventory: [],
        activeQuests: [],
        status: "Catching her breath",
        personaOutfit: "Travel cloak over leather armor",
        personaCustomFields: [{ name: "Reputation", value: "Feared in the harbor" }],
      },
    },
  });
  expect(state.ok()).toBeTruthy();
  return chat;
}

/** Serve the real agent list with the Persona Stats switches set, so the HUD reads them as saved settings. */
async function serveFieldSettings(page: Page, settings: Record<string, unknown> | null) {
  if (!settings) return;
  await page.route("**/api/agents", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch();
    const agents = (await response.json()) as Array<Record<string, unknown>>;
    const found = agents.some((agent) => agent.type === "persona-stats");
    const next = found
      ? agents.map((agent) =>
          agent.type === "persona-stats"
            ? { ...agent, settings: { ...((agent.settings as object) ?? {}), ...settings } }
            : agent,
        )
      : [...agents, { id: "e2e-persona-stats", type: "persona-stats", name: "Persona Stats", enabled: true, settings }];
    await route.fulfill({ response, json: next });
  });
}

async function prepare(page: Page, chatId: string, ui: Record<string, unknown>) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    chatSettingsMoveTipDismissed: true,
    ...ui,
  });
  await page.addInitScript(
    ({ chatId, version }) => {
      localStorage.setItem("marinara:whats-new:seen-version", version);
      localStorage.setItem("marinara-active-chat-id", chatId);
    },
    { chatId, version: APP_VERSION },
  );
}

async function openTrackerPanel(page: Page, isMobile: boolean) {
  await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible({ timeout: 30_000 });
  if (isMobile) await page.locator('.mari-window-bubble[data-tracker-panel-toggle="bubble"]').click();
  const panel = page.locator('[data-component="TrackerDataSidebar"]:visible');
  await expect(panel).toBeVisible();
  return panel;
}

for (const theme of ["dark", "light"] as const) {
  test(`the Tracker Panel shows the switched-on persona fields in ${theme} mode`, async ({ page, request }, info) => {
    const chat = await createPersonaChat(request);
    try {
      await serveFieldSettings(page, ALL_FIELDS_ON);
      await prepare(page, chat.id, {
        theme,
        trackerPanelEnabled: true,
        trackerPanelOpen: true,
        trackerPanelOpenByChatId: { [chat.id]: true },
      });
      await page.goto("/");
      const panel = await openTrackerPanel(page, info.project.name.includes("mobile"));
      await expect(panel.getByText("Stamina", { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(panel.getByText("MP", { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(panel.getByText("Travel cloak over leather armor").filter({ visible: true }).first()).toBeVisible();
      await expect(panel.getByText("Reputation", { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(panel.getByText("Feared in the harbor").filter({ visible: true }).first()).toBeVisible();
      await panel.getByText("MP", { exact: true }).filter({ visible: true }).first().scrollIntoViewIfNeeded();
      await page.screenshot({ path: info.outputPath(`persona-fields-panel-${theme}.png`), animations: "disabled" });
    } finally {
      await request.delete(`/api/chats/${chat.id}?force=true`);
    }
  });
}

test("with the default switches the Tracker Panel shows only the status and bars", async ({ page, request }, info) => {
  const chat = await createPersonaChat(request);
  try {
    await prepare(page, chat.id, {
      trackerPanelEnabled: true,
      trackerPanelOpen: true,
      trackerPanelOpenByChatId: { [chat.id]: true },
    });
    await page.goto("/");
    const panel = await openTrackerPanel(page, info.project.name.includes("mobile"));
    await expect(panel.getByText("Stamina", { exact: true }).filter({ visible: true }).first()).toBeVisible();
    // Saved values stay in the chat, but switched-off fields are not shown.
    await expect(panel.getByText("Travel cloak over leather armor").filter({ visible: true })).toHaveCount(0);
    await expect(panel.getByText("Feared in the harbor").filter({ visible: true })).toHaveCount(0);
    await expect(panel.getByText("MP", { exact: true }).filter({ visible: true })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("persona-fields-panel-defaults.png"), animations: "disabled" });
  } finally {
    await request.delete(`/api/chats/${chat.id}?force=true`);
  }
});

for (const theme of ["dark", "light"] as const) {
  test(`the Tracker window's persona drawer shows the switched-on fields in ${theme} mode`, async ({
    page,
    request,
  }, info) => {
    test.skip(info.project.name.includes("mobile"), "the Tracker window is the desktop style");
    const chat = await createPersonaChat(request);
    try {
      await serveFieldSettings(page, ALL_FIELDS_ON);
      await prepare(page, chat.id, { theme, trackerPanelEnabled: false, trackerPanelOpen: false });
      await page.goto("/");
      const bubble = page.locator('.mari-window-bubble[data-window="trackers"]');
      await expect(bubble).toBeVisible({ timeout: 30_000 });
      await bubble.click();
      const drawer = page.locator('.mari-window[data-window="trackers"] [data-drawer="tracker-persona"]');
      await expect(drawer).toBeVisible();
      await expect(drawer.getByText("MP", { exact: true }).filter({ visible: true }).first()).toBeVisible();
      await expect(drawer.getByRole("button", { name: "Travel cloak over leather armor" })).toBeVisible();
      await expect(drawer.getByRole("button", { name: "Feared in the harbor" })).toBeVisible();
      await drawer.screenshot({ path: info.outputPath(`persona-fields-window-${theme}.png`), animations: "disabled" });
    } finally {
      await request.delete(`/api/chats/${chat.id}?force=true`);
    }
  });
}
