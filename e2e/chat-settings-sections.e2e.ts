// Chat settings shows the same sections, in the same order, in each chat mode, and each drawer section opens with
// content and no page error (the settings profiles bar isn't a drawer, so it is only listed). It guards the drawer split into one component per section (#9119; the rules are in
// packages/client/.instructions.md § Chat settings). It covers the sections this fixture turns on; sections that need other
// data (multiplayer, card field alternatives, scene instructions, a connected chat) need their own tests.
// A section added or removed on purpose updates its mode's list below. A renamed id is a real change: the id keys
// each person's remembered open and popped-out state, so a rename resets it.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import { chatSettingsWindow, drawerToggle, openChatSettings } from "./chat-settings-tools.js";
import { createChat as createApiChat, activeGame, openChat } from "./chat-fixture.js";

type ChatMode = "conversation" | "roleplay" | "game";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

// For a chat with two characters, one of them with a regex script of its own.
const EXPECTED_SECTIONS: Record<ChatMode, string[]> = {
  conversation: [
    "settings-profiles",
    "conversation-message-search",
    "chat-name",
    "conversation-chat-branches",
    "connection",
    "conversation-prompt",
    "advanced-parameters",
    "conversation-persona",
    "conversation-characters",
    "conversation-group-chat",
    "conversation-scoped-regex",
    "conversation-chat-variables",
    "conversation-connected-chats",
    "lorebooks",
    "conversation-active-context",
    "conversation-agents",
    "conversation-gallery",
    "conversation-memory-recall",
    "function-calling",
    "translation",
    "conversation-autonomous-messaging",
    "conversation-automatic-summarization",
  ],
  roleplay: [
    "settings-profiles",
    "roleplay-message-search",
    "chat-name",
    "roleplay-chat-branches",
    "connection",
    "prompt-preset",
    "preset-variables",
    "advanced-parameters",
    "roleplay-persona",
    "roleplay-characters",
    "roleplay-ruleset",
    "roleplay-group-chat",
    "roleplay-scoped-regex",
    "roleplay-chat-variables",
    "roleplay-connected-chats",
    "lorebooks",
    "roleplay-chat-summary",
    "roleplay-active-context",
    "roleplay-agents",
    "roleplay-agent-activity",
    "roleplay-author-notes",
    "roleplay-background",
    "roleplay-gallery",
    "impersonate",
    "roleplay-memory-recall",
    "function-calling",
    "translation",
  ],
  game: [
    "chat-name",
    "game-chat-branches",
    "connection",
    "game-prompt",
    "advanced-parameters",
    "game-party",
    "game-scoped-regex",
    "game-chat-variables",
    "game-connected-chats",
    "lorebooks",
    "game-active-context",
    "game-agents",
    "game-background",
    "game-gallery",
    "combat-style",
    "game-icons",
    "game-widgets",
    "game-memory-recall",
    "function-calling",
    "translation",
  ],
};

async function createCharacter(request: APIRequestContext, name: string) {
  const response = await request.post("/api/characters", { data: { data: { name, first_mes: "" } } });
  expect(response.ok()).toBeTruthy();
  return ((await response.json()) as { id: string }).id;
}

async function createChat(request: APIRequestContext, mode: ChatMode, characterIds: string[], promptPresetId?: string) {
  const chat = await createApiChat(request, {
    name: `${mode} Chat settings sections`,
    mode,
    characterIds,
    ...(promptPresetId ? { promptPresetId } : {}),
    metadata:
      mode === "game" ? activeGame("chat-settings-sections-game") : mode === "roleplay" ? { enableAgents: true } : {},
    messages: mode === "game" ? [{ role: "assistant", content: "The sections test game begins." }] : [],
  });
  return { id: chat.id, mode };
}

/**
 * Top-level Chat settings sections in on-screen order; drawers nested inside a section are left out. The settings
 * profiles bar isn't a drawer, so it has its own attribute.
 */
async function visibleSections(page: Page, order: "screen" | "code" = "screen") {
  return chatSettingsWindow(page).evaluate((root, sortByScreen) => {
    const blocks = Array.from(
      root.querySelectorAll<HTMLElement>("[data-drawer], [data-chat-settings-profiles]"),
    ).filter((element) => !element.parentElement?.closest("[data-drawer]") && element.getClientRects().length > 0);
    if (sortByScreen) blocks.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    return blocks.map((element) =>
      element.hasAttribute("data-chat-settings-profiles") ? "settings-profiles" : element.getAttribute("data-drawer")!,
    );
  }, order === "screen");
}

// Made once for the three tests: two characters, one with a regex script of its own, a preset with a choice block
// (Preset variables) for the roleplay chat, and a chat in each mode.
const fixture: {
  characterIds: string[];
  regexId?: string;
  presetId?: string;
  chats: Partial<Record<ChatMode, string>>;
} = { characterIds: [], chats: {} };

test.beforeAll(async ({ request }) => {
  fixture.characterIds = await Promise.all([
    createCharacter(request, "Section Ada"),
    createCharacter(request, "Section Bo"),
  ]);
  const [regexResponse, presetResponse] = await Promise.all([
    request.post("/api/regex-scripts", {
      data: {
        name: "Chat settings sections fixture",
        findRegex: "SECTIONS_FIXTURE",
        replaceString: "",
        placement: ["ai_output"],
        targetCharacterIds: [fixture.characterIds[0]],
      },
    }),
    request.post("/api/prompts", { data: { name: "Chat settings sections preset" } }),
  ]);
  expect(regexResponse.ok()).toBeTruthy();
  fixture.regexId = ((await regexResponse.json()) as { id: string }).id;
  expect(presetResponse.ok()).toBeTruthy();
  fixture.presetId = ((await presetResponse.json()) as { id: string }).id;
  // Every option needs an id, as the preset editor sends; the route answers 400 without one.
  const choiceBlockResponse = await request.post(`/api/prompts/${fixture.presetId}/variables`, {
    data: {
      variableName: "tone",
      question: "Tone",
      options: [
        { id: "tone_warm", label: "Warm", value: "warm" },
        { id: "tone_crisp", label: "Crisp", value: "crisp" },
      ],
    },
  });
  expect(choiceBlockResponse.ok(), await choiceBlockResponse.text()).toBeTruthy();
  const chats = await Promise.all([
    createChat(request, "conversation", fixture.characterIds),
    createChat(request, "roleplay", fixture.characterIds, fixture.presetId),
    createChat(request, "game", fixture.characterIds),
  ]);
  for (const chat of chats) fixture.chats[chat.mode] = chat.id;
});

test.afterAll(async ({ request }) => {
  await Promise.all(Object.values(fixture.chats).map((id) => request.delete(`/api/chats/${id}?force=true`)));
  if (fixture.presetId) await request.delete(`/api/prompts/${fixture.presetId}`);
  if (fixture.regexId) await request.delete(`/api/regex-scripts/${fixture.regexId}`);
  await Promise.all(fixture.characterIds.map((id) => request.delete(`/api/characters/${id}`)));
});

// One test per mode, each with its own time limit: the three modes open and close about 65 sections in all, which
// took close to a single test's 60 s on Linux WebKit (#10872).
for (const mode of Object.keys(EXPECTED_SECTIONS) as ChatMode[]) {
  test(`Chat settings shows every section for a ${mode} chat, in order, and each one opens`, async ({ page }) => {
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
      { chatId: fixture.chats[mode]!, version: APP_VERSION },
    );
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.goto("/");

    await expect(page.locator(`[data-chat-mode="${mode}"]`)).toBeVisible();
    const settings = await openChatSettings(page);
    // Sections that wait on data appear a moment later, so poll until the list settles.
    await expect
      .poll(() => visibleSections(page), { message: `${mode} Chat settings sections` })
      .toEqual(EXPECTED_SECTIONS[mode]);
    // Keyboard and screen readers follow the page's code order, so it must match what's on screen.
    expect(await visibleSections(page, "code"), `${mode} sections in reading order`).toEqual(EXPECTED_SECTIONS[mode]);
    // The code order alone places the sections this fixture shows; a CSS order on one would let the two drift.
    const reordered = await settings.evaluate((root) =>
      Array.from(root.querySelector("[data-chat-control-dock]")!.parentElement!.children)
        .filter((element) => getComputedStyle(element).order !== "0")
        .map((element) => element.outerHTML.slice(0, 120)),
    );
    expect(reordered, `${mode}: no section is moved by CSS order`).toEqual([]);

    // A section's body only renders while it is open, so open each one and check it has content. Each closes again
    // after its check: a section still loading (its code or its data) grows when it lands, and moves the next
    // section's header while that one is being clicked. A click scrolls its header into view by itself.
    for (const id of EXPECTED_SECTIONS[mode].filter((section) => section !== "settings-profiles")) {
      const drawer = settings.locator(`[data-drawer="${id}"]`);
      const toggle = drawerToggle(drawer);
      if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
      await expect(toggle, `${id} opens`).toHaveAttribute("aria-expanded", "true");
      await expect(drawer.locator(":scope > .mari-drawer__body"), `${id} has content`).not.toBeEmpty();
      await toggle.click();
      await expect(toggle, `${id} closes`).toHaveAttribute("aria-expanded", "false");
    }
    // Checked again after opening everything, so a section that shows up late fails too.
    expect(await visibleSections(page), `${mode} sections after opening each one`).toEqual(EXPECTED_SECTIONS[mode]);
    expect(pageErrors, `${mode}: no page errors`).toEqual([]);
  });
}

/**
 * The fields in `scope` that do not look like the app's text field (`.mari-chrome-field`). Each one is compared with
 * a plain field of the same kind and size beside it.
 */
const oddFields = (scope: Locator, size = "") =>
  scope.evaluate((root, modifier) => {
    const look = (field: Element) => {
      const style = getComputedStyle(field);
      return [
        style.fontFamily,
        style.fontSize,
        style.lineHeight,
        style.border,
        style.borderRadius,
        style.backgroundColor,
      ].join(", ");
    };
    return [...root.querySelectorAll<HTMLInputElement>("input, textarea, [role='combobox']")]
      .filter(
        (field) =>
          !field.matches("[type='checkbox'], [type='radio'], [type='range'], [type='file']") &&
          field.getClientRects().length > 0 &&
          !field.parentElement!.closest(".mari-chrome-field"),
      )
      .flatMap((field) => {
        const model = document.createElement(field.tagName);
        model.className = `mari-chrome-field ${modifier}`;
        field.after(model);
        const [actual, expected] = [look(field), look(model)];
        model.remove();
        const label = field.getAttribute("aria-label") || field.placeholder || field.value || field.textContent;
        return actual === expected ? [] : [`${label}: ${actual} instead of ${expected}`];
      });
  }, size);

test("the fields of Chat settings and the setup wizard share one look", async ({ page }) => {
  await openChat(page, fixture.chats.roleplay!, { chatHelpSeenModes: ["roleplay"] });
  const settings = await openChatSettings(page);
  for (const id of ["impersonate", "roleplay-author-notes", "roleplay-ruleset", "translation"]) {
    const drawer = settings.locator(`[data-drawer="${id}"]`);
    const toggle = drawerToggle(drawer);
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await expect(drawer.locator(".mari-chrome-field").first()).toBeVisible();
    await expect.poll(() => oddFields(drawer, "mari-chrome-field--compact"), { message: id }).toEqual([]);
    await toggle.click();
  }

  await page.evaluate(async () => {
    const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
    useChatStore.getState().setShouldOpenWizard(true);
    useChatStore.getState().setShouldOpenSettings(true);
  });
  const wizard = page.locator('[data-component="ChatSetupWizard"]');
  await expect(wizard.getByRole("textbox").first()).toBeVisible();
  await expect.poll(() => oddFields(wizard)).toEqual([]);
});
