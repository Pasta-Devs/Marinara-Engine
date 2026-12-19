// Every list where you pick a prompt shows the prompt's description as a second line, and its search finds by it.
// Set PROMPT_SHOTS_DIR to save a picture of the open Prompt list per project and theme.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { createChat } from "./chat-fixture.js";
import { openChatSettings } from "./chat-settings-tools.js";
import { settled } from "./settle.js";
import { APP_VERSION, seedUIState } from "./ui-state-fixture.js";

const SHOTS_DIR = process.env.PROMPT_SHOTS_DIR;

const DEFAULT_DESCRIPTION = "Short, quick reactions in a stream of chat.";
/** The agent's prompts beyond Default: eight of them, so the list is long enough for a search box. */
const TEMPLATES = [
  { id: "ao3", name: "AO3 / Wattpad", description: "Comments with kudos and reader theories, like a fic site." },
  { id: "forum", name: "Forum thread", description: "Long replies, quotes and arguments, as on an old forum." },
  { id: "plain", name: "Plain" },
  { id: "news", name: "News ticker", description: "Short headlines that scroll past the scene." },
  { id: "fans", name: "Fan club", description: "Gushing posts from people who adore the cast." },
  { id: "critics", name: "Critics", description: "Sharp reviews that pick the scene apart." },
  { id: "lurkers", name: "Lurkers", description: "Mostly silent, with the odd short remark." },
  { id: "trolls", name: "Trolls", description: "Baiting jokes and bad takes." },
];
const PRESET = { name: "Prompt picker preset", description: "A quiet slice-of-life preset for cozy scenes." };

/** The agent as `/api/agents` returns it, with its prompts. */
function echoChamberConfig() {
  return {
    id: "config-echo-chamber",
    type: "echo-chamber",
    name: "echo-chamber",
    description: "",
    phase: "post_processing",
    enabled: "true",
    connectionId: null,
    imagePath: null,
    promptTemplate: "Default prompt.",
    settings: JSON.stringify({
      defaultPromptTemplateName: "Default",
      defaultPromptTemplateDescription: DEFAULT_DESCRIPTION,
      promptTemplates: TEMPLATES.map((template) => ({ ...template, promptTemplate: `${template.name} prompt.` })),
    }),
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

async function openApp(page: Page, chatId: string, theme: "dark" | "light") {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/capability-packages/agents", (route) =>
    route.fulfill({
      json: [
        {
          id: "echo-chamber",
          name: "Echo Chamber",
          category: "misc",
          phase: "post_processing",
          description: "Echo Chamber test agent.",
          author: "Pasta Devs",
          execution: "host",
          enabledByDefault: false,
          modeAllowlist: ["roleplay", "game"],
          defaultPromptTemplate: "Test prompt.",
        },
      ],
    }),
  );
  await page.route("**/api/capability-packages/installed", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/agents", (route) => route.fulfill({ json: [echoChamberConfig()] }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
    chatSettingsMoveTipDismissed: true,
    appAccentPulseMode: false,
    theme,
  });
  await page.addInitScript(
    ({ id, version }) => {
      localStorage.setItem("marinara:whats-new:seen-version", version);
      localStorage.setItem("marinara-active-chat-id", id);
    },
    { id: chatId, version: APP_VERSION },
  );
  await page.goto("/");
  await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
}

async function expand(drawer: Locator) {
  const toggle = drawer.locator(":scope > .mari-drawer__header [data-drawer-toggle]");
  await toggle.scrollIntoViewIfNeeded();
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
}

/** Opens the agent's Prompt list in Chat Settings and returns the list. */
async function openPromptList(page: Page, settings: Locator, chatId: string) {
  const agents = settings.locator('[data-drawer="roleplay-agents"]');
  await expand(agents);
  const card = agents.locator(`#chat-settings-agent-menu-${chatId}-echo-chamber`.replace(/[^a-zA-Z0-9_#-]/g, "-"));
  await card.scrollIntoViewIfNeeded();
  const cardToggle = card.locator("[aria-expanded]").first();
  if ((await cardToggle.getAttribute("aria-expanded")) !== "true") await cardToggle.click();
  const prompt = agents.getByRole("combobox", { name: "Prompt", exact: true });
  await prompt.scrollIntoViewIfNeeded();
  await prompt.click();
  const list = page.getByRole("dialog", { name: "Prompt", exact: true });
  await expect(list).toBeVisible();
  await settled(list);
  return list;
}

const row = (list: Locator, name: string) => list.locator("[data-pick-row]").filter({ hasText: name });

async function createChatForAgent(request: APIRequestContext) {
  const chat = await createChat(request, {
    name: "Prompt picker descriptions",
    mode: "roleplay",
    metadata: { enableAgents: true, activeAgentIds: ["echo-chamber"], chatSettingsHintDismissed: true },
  });
  return chat.id;
}

for (const theme of ["dark", "light"] as const) {
  test.describe(`prompt pickers in ${theme}`, () => {
    test("an agent's Prompt list shows each description and finds a prompt by it", async ({ page, request }, info) => {
      const chatId = await createChatForAgent(request);
      try {
        await openApp(page, chatId, theme);
        const list = await openPromptList(page, await openChatSettings(page), chatId);

        await expect(list.getByText(DEFAULT_DESCRIPTION, { exact: true })).toBeVisible();
        for (const template of TEMPLATES) {
          if (template.description) await expect(list.getByText(template.description, { exact: true })).toBeVisible();
        }
        // A prompt without a description is just its name, no empty second line.
        await expect(row(list, "Plain")).toHaveText("Plain");

        if (SHOTS_DIR) {
          mkdirSync(SHOTS_DIR, { recursive: true });
          await list.screenshot({ path: `${SHOTS_DIR}/${info.project.name}-${theme}.png`, animations: "disabled" });
        }

        // The list has enough prompts for a search box, which also reads the descriptions.
        await list.getByRole("searchbox").fill("kudos");
        await expect(list.locator("[data-pick-row]")).toHaveCount(1);
        await expect(row(list, "AO3 / Wattpad")).toBeVisible();
      } finally {
        await request.delete(`/api/chats/${chatId}?force=true`);
      }
    });

    test("the preset picker in Chat Settings shows a preset's description", async ({ page, request }, info) => {
      // The phone projects share one server and can run at the same time, so each names its own preset.
      const data = {
        name: `${PRESET.name} ${info.project.name}`,
        description: `${PRESET.description} (${info.project.name})`,
      };
      const created = await request.post("/api/prompts", { data });
      expect(created.ok(), await created.text()).toBeTruthy();
      const preset = (await created.json()) as { id: string };
      let chatId = "";
      try {
        chatId = await createChatForAgent(request);
        await openApp(page, chatId, theme);
        const settings = await openChatSettings(page);
        const drawer = settings.locator('[data-drawer$="prompt-preset"]');
        await expect(drawer).toHaveCount(1);
        await expand(drawer);
        await drawer.locator("[data-preset-picker-trigger]").click();
        const list = page.getByRole("dialog", { name: "Prompt Preset", exact: true });
        await expect(list.getByText(data.description, { exact: true })).toBeVisible();
        await expect(row(list, data.name)).toContainText(data.description);
      } finally {
        if (chatId) await request.delete(`/api/chats/${chatId}?force=true`);
        await request.delete(`/api/prompts/${preset.id}`);
      }
    });
  });
}
