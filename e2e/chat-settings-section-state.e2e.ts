// Chat settings sections keep their unsaved edits and save their own changes. The drawer is being split into one
// component per section (#9119): a draft must live in the section's always-mounted wrapper, never in its collapsible
// body, and a moved section must still save what it shows.
import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { seedUIState } from "./ui-state-fixture.js";
import { drawerToggle, openChatSettings } from "./chat-settings-tools.js";
import { createChat as createApiChat, activeGame } from "./chat-fixture.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

async function createCharacter(request: APIRequestContext, name: string) {
  const response = await request.post("/api/characters", { data: { data: { name, first_mes: "" } } });
  expect(response.ok()).toBeTruthy();
  return ((await response.json()) as { id: string }).id;
}

async function createChat(
  request: APIRequestContext,
  mode: "conversation" | "roleplay" | "game",
  characterIds: string[],
  name = `${mode} Chat settings state`,
) {
  const chat = await createApiChat(request, {
    name,
    mode,
    characterIds,
    ...(mode === "game"
      ? {
          metadata: activeGame("chat-settings-state-game"),
          messages: [{ role: "assistant", content: "The state test game begins." }],
        }
      : {}),
  });
  return chat.id;
}

async function readMetadata(request: APIRequestContext, chatId: string) {
  const stored = (await (await request.get(`/api/chats/${chatId}`)).json()) as {
    metadata: string | Record<string, unknown>;
  };
  return typeof stored.metadata === "string"
    ? (JSON.parse(stored.metadata) as Record<string, unknown>)
    : stored.metadata;
}

async function readConnectedChatId(request: APIRequestContext, chatId: string) {
  const stored = (await (await request.get(`/api/chats/${chatId}`)).json()) as { connectedChatId?: string | null };
  return stored.connectedChatId ?? null;
}

async function setActiveChat(page: Page, chatId: string) {
  await page.evaluate(async (nextChatId) => {
    const module = (await import("/src/stores/chat.store.ts" as string)) as {
      useChatStore: { getState(): { setActiveChatId(id: string): void } };
    };
    module.useChatStore.getState().setActiveChatId(nextChatId);
  }, chatId);
}

async function openApp(page: Page, chatId: string) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation", "roleplay", "game"],
  });
  await page.addInitScript(
    ({ id, version }) => {
      localStorage.setItem("marinara:whats-new:seen-version", version);
      localStorage.setItem("marinara-active-chat-id", id);
    },
    { id: chatId, version: APP_VERSION },
  );
  await page.goto("/");
}

async function setOpen(drawer: Locator, open: boolean) {
  const toggle = drawerToggle(drawer);
  await toggle.scrollIntoViewIfNeeded();
  if ((await toggle.getAttribute("aria-expanded")) !== String(open)) await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", String(open));
}

/** Pops a Chat settings section out into its own window and returns the section inside it. */
async function popOut(page: Page, drawer: Locator, id: string) {
  await drawer.locator(":scope > .mari-drawer__header [data-drawer-control='pop-out']").click();
  const popped = page.locator(`.mari-window[data-window="drawer:chat-settings:${id}"]`);
  await expect(popped).toHaveAttribute("data-detached", "true");
  return popped.locator(`.mari-drawer[data-drawer="${id}"]`);
}

test("Chat settings drafts survive collapsing and popping out their section", async ({ page, request }, testInfo) => {
  // Popping out is the desktop window; phones show sections as bubbles.
  const desktop = testInfo.project.name.includes("desktop");
  const characterIds = [await createCharacter(request, "State Ada"), await createCharacter(request, "State Bo")];
  const roleplayId = await createChat(request, "roleplay", characterIds);
  const gameId = await createChat(request, "game", characterIds);
  const sceneData = { sceneSystemPrompt: "The stored scene" };
  expect((await request.patch(`/api/chats/${roleplayId}/metadata`, { data: sceneData })).ok()).toBeTruthy();
  try {
    await openApp(page, roleplayId);
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    const settings = await openChatSettings(page);

    // Chat name: a new name typed but not saved. On desktop it also comes back from its own window.
    const typedName = "A name typed but not saved";
    const name = settings.locator('[data-drawer="chat-name"]');
    await setOpen(name, true);
    await name.getByRole("button", { name: "roleplay Chat settings state", exact: true }).click();
    await name.locator(":scope > .mari-drawer__body input").fill(typedName);
    await setOpen(name, false);
    await setOpen(name, true);
    await expect(name.locator(":scope > .mari-drawer__body input")).toHaveValue(typedName);
    if (desktop) {
      const popped = await popOut(page, name, "chat-name");
      await expect(popped.locator("input")).toHaveValue(typedName);
      await page
        .locator('.mari-window[data-window="drawer:chat-settings:chat-name"] [data-window-control="put-back"]')
        .click();
      await expect(name.locator(":scope > .mari-drawer__body input")).toHaveValue(typedName);
    }

    // Scene instructions: typed in the box, not saved. Clicking the toggle would leave the box, and leaving it saves
    // the text, so the section collapses through the store while the text is still only a draft.
    const sceneText = "A scene typed in the box";
    const scene = settings.locator('[data-drawer="scene-instructions"]');
    const sceneBox = scene.locator(":scope > .mari-drawer__body textarea");
    await setOpen(scene, true);
    await sceneBox.fill(sceneText);
    await page.evaluate(async () => {
      const module = (await import("/src/stores/ui.store.ts" as string)) as {
        useUIStore: { getState(): { setChatSettingsSectionExpanded(id: string, open: boolean): void } };
      };
      module.useUIStore.getState().setChatSettingsSectionExpanded("scene-instructions", false);
    });
    await expect(sceneBox).toHaveCount(0);
    await setOpen(scene, true);
    await expect(sceneBox).toHaveValue(sceneText);
    expect((await readMetadata(request, roleplayId)).sceneSystemPrompt).toBe("The stored scene");

    // Group chat's scenario override: typed, not yet saved by leaving the box.
    const scenarioText = "A harbour town at dusk, typed but not left yet";
    const group = settings.locator('[data-drawer="roleplay-group-chat"]');
    await setOpen(group, true);
    await group.locator(":scope > .mari-drawer__body textarea").first().fill(scenarioText);
    await setOpen(group, false);
    await setOpen(group, true);
    await expect(group.locator(":scope > .mari-drawer__body textarea").first()).toHaveValue(scenarioText);
    if (desktop) {
      const popped = await popOut(page, group, "roleplay-group-chat");
      await expect(popped.locator("textarea").first()).toHaveValue(scenarioText);
    }

    // Game widgets: an added widget stays unsaved until Save widgets.
    await setActiveChat(page, gameId);
    await expect(page.locator('[data-chat-mode="game"]')).toBeVisible();
    await openChatSettings(page);
    const widgets = settings.locator('[data-drawer="game-widgets"]');
    await setOpen(widgets, true);
    const widgetBody = widgets.locator(":scope > .mari-drawer__body");
    await expect(widgetBody.getByText("No widgets selected.", { exact: true })).toBeVisible();
    await widgetBody.getByRole("button", { name: "Add", exact: true }).click();
    await expect(widgetBody.getByRole("button", { name: "Save widgets", exact: true })).toBeEnabled();
    await setOpen(widgets, false);
    await setOpen(widgets, true);
    await expect(widgetBody.getByText("No widgets selected.", { exact: true })).toHaveCount(0);
    await expect(widgetBody.getByRole("button", { name: "Save widgets", exact: true })).toBeEnabled();
    if (desktop) {
      const popped = await popOut(page, widgets, "game-widgets");
      await expect(popped.getByRole("button", { name: "Save widgets", exact: true })).toBeEnabled();
    }
    // Nothing was saved: the drafts lived only in the sections.
    expect((await readMetadata(request, gameId)).gameWidgetState ?? []).toEqual([]);
  } finally {
    await Promise.all([roleplayId, gameId].map((id) => request.delete(`/api/chats/${id}?force=true`)));
    await Promise.all(characterIds.map((id) => request.delete(`/api/characters/${id}`)));
  }
});

// #9967: Chat settings stays open when another chat of the same mode opens, and each draft stays with its own chat.
test("Chat settings drafts stay with the chat they were typed in @desktop-only", async ({ page, request }) => {
  const characterIds = [await createCharacter(request, "Switch Ada"), await createCharacter(request, "Switch Bo")];
  const firstId = await createChat(request, "roleplay", characterIds, "Draft chat one");
  const secondId = await createChat(request, "roleplay", characterIds, "Draft chat two");
  const seed = async (chatId: string, data: Record<string, unknown>) =>
    expect((await request.patch(`/api/chats/${chatId}/metadata`, { data })).ok()).toBeTruthy();
  await seed(firstId, { groupScenarioText: "The first harbour", sceneSystemPrompt: "The first scene" });
  await seed(secondId, { sceneSystemPrompt: "The second scene" });
  try {
    await openApp(page, firstId);
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    const settings = await openChatSettings(page);
    const name = settings.locator('[data-drawer="chat-name"]');
    const group = settings.locator('[data-drawer="roleplay-group-chat"]');
    const scene = settings.locator('[data-drawer="scene-instructions"]');
    for (const section of [name, group, scene]) await setOpen(section, true);
    const nameInput = name.locator(":scope > .mari-drawer__body input");
    const scenarioBox = group.locator(":scope > .mari-drawer__body textarea").first();
    const sceneBox = scene.locator(":scope > .mari-drawer__body textarea");

    // The first chat's scenario and scene are saved by leaving their boxes; a new name is still being typed.
    await scenarioBox.fill("The first harbour, edited");
    await sceneBox.fill("The first scene, edited");
    await name.getByRole("button", { name: "Draft chat one", exact: true }).click();
    await nameInput.fill("A name for the first chat");
    await expect
      .poll(async () => {
        const metadata = await readMetadata(request, firstId);
        return [metadata.groupScenarioText, metadata.sceneSystemPrompt];
      })
      .toEqual(["The first harbour, edited", "The first scene, edited"]);

    await setActiveChat(page, secondId);
    await expect(name.getByRole("button", { name: "Draft chat two", exact: true })).toBeVisible();
    await expect(nameInput).toHaveCount(0);
    await expect(scenarioBox).toHaveValue("");
    await expect(sceneBox).toHaveValue("The second scene");

    // Leaving the second chat's boxes saves nothing of the first chat's into it. A save would be a PATCH sent after
    // the blur, so the test waits a moment for one before it reads the server.
    const straySave = page
      .waitForRequest(
        (sent) =>
          sent.method() === "PATCH" &&
          sent.url().endsWith(`/api/chats/${secondId}/metadata`) &&
          ["groupScenarioText", "sceneSystemPrompt"].some((key) => Object.hasOwn(sent.postDataJSON() ?? {}, key)),
        { timeout: 1_000 },
      )
      .then(
        () => true,
        () => false,
      );
    for (const box of [scenarioBox, sceneBox]) {
      await box.focus();
      await box.blur();
    }
    expect(await straySave, "leaving the second chat's boxes sends no save").toBe(false);
    const second = await readMetadata(request, secondId);
    expect([second.groupScenarioText ?? "", second.sceneSystemPrompt]).toEqual(["", "The second scene"]);

    // Back in the first chat, its own saved text shows again, and the unsaved name is gone.
    await setActiveChat(page, firstId);
    await expect(scenarioBox).toHaveValue("The first harbour, edited");
    await expect(sceneBox).toHaveValue("The first scene, edited");
    await expect(name.getByRole("button", { name: "Draft chat one", exact: true })).toBeVisible();
  } finally {
    await Promise.all([firstId, secondId].map((id) => request.delete(`/api/chats/${id}?force=true`)));
    await Promise.all(characterIds.map((id) => request.delete(`/api/characters/${id}`)));
  }
});

// #12052: the override used to show only in a group's Group chat section.
test("a Roleplay chat with one character has its own scenario override", async ({ page, request }) => {
  const characterId = await createCharacter(request, "Scenario Ada");
  const chatIds = [
    await createChat(request, "roleplay", [characterId]),
    await createChat(request, "conversation", [characterId]),
  ];
  try {
    await openApp(page, chatIds[0]!);
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    const settings = await openChatSettings(page);
    const override = settings.locator('[data-drawer="roleplay-scenario-override"]');
    await setOpen(override, true);
    await expect(settings.locator('[data-drawer="roleplay-group-chat"]')).toHaveCount(0);
    const box = override.getByRole("textbox", { name: "Chat scenario override", exact: true });
    await box.fill("A lighthouse in a storm");
    await box.blur();
    await expect
      .poll(async () => (await readMetadata(request, chatIds[0]!)).groupScenarioText)
      .toBe("A lighthouse in a storm");

    await setActiveChat(page, chatIds[1]!);
    await expect(page.locator('[data-chat-mode="conversation"]')).toBeVisible();
    await openChatSettings(page);
    await expect(settings.locator('[data-drawer="conversation-characters"]')).toBeVisible();
    await expect(settings.locator('[data-drawer$="-scenario-override"], [data-drawer$="-group-chat"]')).toHaveCount(0);
  } finally {
    await Promise.all(chatIds.map((id) => request.delete(`/api/chats/${id}?force=true`)));
    await request.delete(`/api/characters/${characterId}`);
  }
});

test("Chat settings saves the chat's lorebook choices", async ({ page, request }) => {
  const stamp = `Lore ${Date.now()}`;
  const characterId = await createCharacter(request, "Lore Keeper");
  const chatId = await createChat(request, "roleplay", [characterId]);
  const createBook = async (name: string, extra: Record<string, unknown> = {}) => {
    const response = await request.post("/api/lorebooks", { data: { name, ...extra } });
    expect(response.ok()).toBeTruthy();
    return ((await response.json()) as { id: string }).id;
  };
  const pinnedA = await createBook(`${stamp} Alpha`);
  const pinnedB = await createBook(`${stamp} Beta`);
  // Linked to the chat's character, so it is active without being pinned and can be disabled for this chat.
  const linked = await createBook(`${stamp} Linked`, { characterIds: [characterId] });
  try {
    await openApp(page, chatId);
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    const settings = await openChatSettings(page);
    const lorebooks = settings.locator('[data-drawer="lorebooks"]');
    await setOpen(lorebooks, true);
    const body = lorebooks.locator(":scope > .mari-drawer__body");
    const row = (name: string) => body.locator(`div:has(> div > span:text-is("${name}"))`);

    // Two quick picks both land: each toggle reads the latest saved list, not a stale copy.
    await body.getByRole("button", { name: "Add lorebook", exact: true }).click();
    await page.getByPlaceholder("Search lorebooks…").fill(stamp);
    await page.locator(`[data-pick-row][title="${stamp} Alpha"]`).click();
    await page.locator(`[data-pick-row][title="${stamp} Beta"]`).click();
    await expect
      .poll(async () => [...((await readMetadata(request, chatId)).activeLorebookIds as string[])].sort())
      .toEqual([pinnedA, pinnedB].sort());
    await page.keyboard.press("Escape");

    await row(`${stamp} Alpha`).getByRole("button", { name: "Remove from chat", exact: true }).click();
    await expect.poll(async () => (await readMetadata(request, chatId)).activeLorebookIds).toEqual([pinnedB]);

    await row(`${stamp} Linked`).getByRole("button", { name: "Disable in this chat", exact: true }).click();
    await expect.poll(async () => (await readMetadata(request, chatId)).excludedLorebookIds).toEqual([linked]);
    await row(`${stamp} Linked`).getByRole("button", { name: "Enable in this chat", exact: true }).click();
    await expect.poll(async () => (await readMetadata(request, chatId)).excludedLorebookIds).toEqual([]);
    // Disabling and enabling leaves the pinned list alone.
    expect((await readMetadata(request, chatId)).activeLorebookIds).toEqual([pinnedB]);

    const budget = body.locator('input[inputmode="numeric"]');
    await budget.fill("1234");
    await budget.press("Tab");
    await expect.poll(async () => (await readMetadata(request, chatId)).lorebookTokenBudget).toBe(1234);
  } finally {
    await request.delete(`/api/chats/${chatId}?force=true`);
    await Promise.all([pinnedA, pinnedB, linked].map((id) => request.delete(`/api/lorebooks/${id}`)));
    await request.delete(`/api/characters/${characterId}`);
  }
});

// A merged group with automation on shows every member control: the on/off eye, the pin, remove, and the name.
test("Chat settings switches, pins, removes and opens the chat's characters @desktop-only", async ({
  page,
  request,
}) => {
  const adaId = await createCharacter(request, "Cast Ada");
  const boId = await createCharacter(request, "Cast Bo");
  const cyId = await createCharacter(request, "Cast Cy");
  const chatId = await createChat(request, "roleplay", [adaId, boId, cyId]);
  const metadata = { groupChatMode: "merged", autoActiveCharacters: "decision" };
  expect((await request.patch(`/api/chats/${chatId}/metadata`, { data: metadata })).ok()).toBeTruthy();
  const readCharacterIds = async () =>
    ((await (await request.get(`/api/chats/${chatId}`)).json()) as { characterIds: string[] }).characterIds;
  try {
    await openApp(page, chatId);
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    const settings = await openChatSettings(page);
    const characters = settings.locator('[data-drawer="roleplay-characters"]');
    await setOpen(characters, true);
    const row = (id: string) => characters.locator(`[data-drag-kind="chat-settings-character"][data-drag-id="${id}"]`);

    // Switching a member off by hand while automation runs also pins them, so the next turn keeps the choice.
    await row(adaId).getByTitle("Disable in chat", { exact: true }).click();
    await expect.poll(async () => (await readMetadata(request, chatId)).inactiveCharacterIds).toEqual([adaId]);
    expect((await readMetadata(request, chatId)).autoActiveCharacterPins).toEqual([adaId]);
    await expect(row(adaId).getByRole("button", { name: /^Pinned, so automation/u })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await row(boId)
      .getByRole("button", { name: /^Pin this character so automation/u })
      .click();
    await expect.poll(async () => (await readMetadata(request, chatId)).autoActiveCharacterPins).toEqual([adaId, boId]);
    await row(adaId)
      .getByRole("button", { name: /^Pinned, so automation/u })
      .click();
    await expect.poll(async () => (await readMetadata(request, chatId)).autoActiveCharacterPins).toEqual([boId]);

    // The last active member can't be switched off.
    await row(boId).getByTitle("Disable in chat", { exact: true }).click();
    await expect.poll(async () => (await readMetadata(request, chatId)).inactiveCharacterIds).toEqual([adaId, boId]);
    await row(cyId).getByTitle("Disable in chat", { exact: true }).click();
    await expect(page.getByText("Keep one character active", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "OK", exact: true }).click();
    expect((await readMetadata(request, chatId)).inactiveCharacterIds).toEqual([adaId, boId]);

    // Removing a switched-off member also drops them from the switched-off list.
    await row(boId).locator('[data-chat-settings-remove-resource="character"]').click();
    await expect.poll(readCharacterIds).toEqual([adaId, cyId]);
    await expect.poll(async () => (await readMetadata(request, chatId)).inactiveCharacterIds).toEqual([adaId]);
    await expect(row(boId)).toHaveCount(0);

    // The name closes Chat settings and opens the full card on its Card tab.
    await row(cyId).getByTitle("Open character card", { exact: true }).click();
    await expect(settings).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const module = (await import("/src/stores/ui.store.ts" as string)) as {
            useUIStore: { getState(): { characterDetailId: string | null; characterDetailInitialTab: string | null } };
          };
          const state = module.useUIStore.getState();
          return [state.characterDetailId, state.characterDetailInitialTab];
        }),
      )
      .toEqual([cyId, "card"]);
  } finally {
    await request.delete(`/api/chats/${chatId}?force=true`);
    await Promise.all([adaId, boId, cyId].map((id) => request.delete(`/api/characters/${id}`)));
  }
});

test("Chat settings removes a Game party member and persona, and opens a member's card @desktop-only", async ({
  page,
  request,
}) => {
  const adaId = await createCharacter(request, "Party Ada");
  const boId = await createCharacter(request, "Party Bo");
  const chatId = await createChat(request, "game", [adaId, boId]);
  const personaResponse = await request.post("/api/characters/personas", { data: { name: "Party Hero" } });
  expect(personaResponse.ok()).toBeTruthy();
  const personaId = ((await personaResponse.json()) as { id: string }).id;
  expect((await request.patch(`/api/chats/${chatId}`, { data: { personaId } })).ok()).toBeTruthy();
  const readChat = async () =>
    (await (await request.get(`/api/chats/${chatId}`)).json()) as { characterIds: string[]; personaId: string | null };
  try {
    await openApp(page, chatId);
    await expect(page.locator('[data-chat-mode="game"]')).toBeVisible();
    const settings = await openChatSettings(page);
    const party = settings.locator('[data-drawer="game-party"]');
    await setOpen(party, true);
    const body = party.locator(":scope > .mari-drawer__body");
    await expect(body.getByText("Party Hero", { exact: true })).toBeVisible();

    await body.locator('[data-chat-settings-remove-resource="persona"]').click();
    await expect.poll(async () => (await readChat()).personaId).toBeNull();
    await expect(body.getByRole("button", { name: /Choose\s+Persona/u })).toBeVisible();

    const memberName = (name: string) =>
      body.getByTitle("Open character card", { exact: true }).filter({ hasText: name });
    // The row holding the name also holds the member's edit and remove buttons.
    await memberName("Party Bo").locator("xpath=..").getByTitle("Remove from party", { exact: true }).click();
    await expect.poll(async () => (await readChat()).characterIds).toEqual([adaId]);
    await expect(memberName("Party Bo")).toHaveCount(0);

    // The name closes Chat settings and opens the full card on its Card tab.
    await memberName("Party Ada").click();
    await expect(settings).toBeHidden();
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const module = (await import("/src/stores/ui.store.ts" as string)) as {
            useUIStore: { getState(): { characterDetailId: string | null; characterDetailInitialTab: string | null } };
          };
          const state = module.useUIStore.getState();
          return [state.characterDetailId, state.characterDetailInitialTab];
        }),
      )
      .toEqual([adaId, "card"]);
  } finally {
    await request.delete(`/api/chats/${chatId}?force=true`);
    await request.delete(`/api/characters/personas/${personaId}`);
    await Promise.all([adaId, boId].map((id) => request.delete(`/api/characters/${id}`)));
  }
});

// Playing as a character stores it in personaCharacterId; Remove leaves the chat with no persona of either kind.
test("Chat settings removes a played-as character persona @desktop-only", async ({ page, request }) => {
  const heroId = await createCharacter(request, "Played Hero");
  const partnerId = await createCharacter(request, "Played Partner");
  const chatId = await createChat(request, "roleplay", [partnerId]);
  expect((await request.patch(`/api/chats/${chatId}`, { data: { personaCharacterId: heroId } })).ok()).toBeTruthy();
  const readPersona = async () => {
    const stored = (await (await request.get(`/api/chats/${chatId}`)).json()) as {
      personaId: string | null;
      personaCharacterId: string | null;
    };
    return [stored.personaId ?? null, stored.personaCharacterId ?? null];
  };
  try {
    await openApp(page, chatId);
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    const settings = await openChatSettings(page);
    const persona = settings.locator('[data-drawer="roleplay-persona"]');
    await setOpen(persona, true);
    const body = persona.locator(":scope > .mari-drawer__body");
    await expect(body.getByTitle("Change persona", { exact: true })).toContainText("Played Hero");

    await body.locator('[data-chat-settings-remove-resource="persona"]').click();
    await expect.poll(readPersona).toEqual([null, null]);
    await expect(body.getByRole("button", { name: /Choose\s+Persona/u })).toBeVisible();
  } finally {
    await request.delete(`/api/chats/${chatId}?force=true`);
    await Promise.all([heroId, partnerId].map((id) => request.delete(`/api/characters/${id}`)));
  }
});

// Connected chats differs by mode: Conversation links to a Roleplay or Game chat and has Cross-chat awareness,
// Roleplay shows the linked conversation and has Allow character DMs, and Game can start the link from its side.
test("Chat settings links and unlinks chats from every mode", async ({ page, request }) => {
  const modeSwitches = async (section: Locator) => ({
    crossChat: await section.getByRole("switch", { name: /^Cross-chat awareness/u }).count(),
    dms: await section.getByRole("switch", { name: /^Allow character DMs/u }).count(),
  });
  // The link's choice (#11192) shows in both chats and is one value, saved on the Conversation.
  const linkChoice = (section: Locator) => section.getByRole("group", { name: "The Conversation is", exact: true });
  const picked = (section: Locator, name: string) =>
    expect(linkChoice(section).getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
  const readInStory = async () => {
    const chat = await (await request.get(`/api/chats/${conversationId}`)).json();
    return chat.metadata.linkedRoleplayInStory;
  };
  // So is Story details (#11206), on from the start.
  const shares = (section: Locator) => section.getByRole("switch", { name: /^Story details/u });
  const readShares = async () => {
    const chat = await (await request.get(`/api/chats/${conversationId}`)).json();
    return chat.metadata.linkedRoleplayStateShared;
  };
  const stamp = `Link ${Date.now()}`;
  const characterId = await createCharacter(request, "Link Keeper");
  const conversationId = await createChat(request, "conversation", [characterId], `${stamp} Talk`);
  const roleplayId = await createChat(request, "roleplay", [characterId], `${stamp} Quest`);
  const gameId = await createChat(request, "game", [characterId], `${stamp} Campaign`);
  // An already-linked pair: neither picker may offer them.
  const spareTalkId = await createChat(request, "conversation", [characterId], `${stamp} Spare Talk`);
  const spareQuestId = await createChat(request, "roleplay", [characterId], `${stamp} Spare Quest`);
  const pair = await request.post(`/api/chats/${spareTalkId}/connect`, { data: { targetChatId: spareQuestId } });
  expect(pair.ok()).toBeTruthy();
  try {
    await openApp(page, conversationId);
    await expect(page.locator('[data-chat-mode="conversation"]')).toBeVisible();
    const settings = await openChatSettings(page);

    // Conversation → Roleplay.
    const conversation = settings.locator('[data-drawer="conversation-connected-chats"]');
    await setOpen(conversation, true);
    expect(await modeSwitches(conversation)).toEqual({ crossChat: 1, dms: 0 });
    await expect(linkChoice(conversation), "no choice without a link").toHaveCount(0);
    await expect(shares(conversation)).toHaveCount(0);
    await conversation.getByRole("button", { name: "Link to roleplay or game" }).click();
    // The shared picker window (#9468), portaled out of the drawer.
    const conversationPicker = page.getByRole("dialog", { name: "Link to roleplay or game", exact: true });
    const search = conversationPicker.getByPlaceholder("Search roleplay or game chats");
    // The search narrows the list: the Game chat drops out while only the Roleplay chat's name matches.
    // Escape closes the window and hands focus back to its button.
    await page.keyboard.press("Escape");
    await expect(conversationPicker).toHaveCount(0);
    await expect(conversation.getByRole("button", { name: "Link to roleplay or game" })).toBeFocused();
    await conversation.getByRole("button", { name: "Link to roleplay or game" }).click();
    await search.fill(`${stamp} Quest`);
    await expect(conversationPicker.getByRole("button", { name: `${stamp} Quest`, exact: true })).toBeVisible();
    await expect(conversationPicker.getByRole("button", { name: `${stamp} Campaign`, exact: true })).toHaveCount(0);
    await search.fill(stamp);
    const questOption = conversationPicker.getByRole("button", { name: `${stamp} Quest`, exact: true });
    await expect(questOption, "the picker lists the Roleplay chat").toBeVisible();
    await expect(conversationPicker.getByRole("button", { name: `${stamp} Campaign`, exact: true })).toBeVisible();
    for (const hidden of ["Talk", "Spare Talk", "Spare Quest"]) {
      await expect(
        conversationPicker.getByRole("button", { name: `${stamp} ${hidden}`, exact: true }),
        `the Conversation picker leaves out ${hidden}: itself, other conversations and linked chats`,
      ).toHaveCount(0);
    }
    await waitForPickerWindow(conversationPicker);
    await questOption.click();
    await expect(conversationPicker).toHaveCount(0);
    await expect.poll(() => readConnectedChatId(request, conversationId)).toBe(roleplayId);
    await expect(conversation.getByText(`${stamp} Quest`, { exact: true })).toBeVisible();
    await picked(conversation, "Out of character");
    await expect(linkChoice(conversation)).toContainText("Texts from the story go to private chats.");
    await linkChoice(conversation).getByRole("button", { name: "Part of the story", exact: true }).click();
    await expect.poll(readInStory).toBe(true);
    await expect(linkChoice(conversation)).toContainText("You and the characters text each other in it");
    await expect(shares(conversation)).toBeChecked();
    await shares(conversation).click();
    await expect.poll(readShares).toBe(false);

    // Clicking the linked chat leaves Chat settings and opens it. The Roleplay shows the conversation and can unlink it.
    await conversation.getByRole("button", { name: `${stamp} Quest` }).click();
    await expect(page.locator('[data-chat-mode="roleplay"]')).toBeVisible();
    await expect(settings).toHaveCount(0);
    await openChatSettings(page);
    const roleplay = settings.locator('[data-drawer="roleplay-connected-chats"]');
    await setOpen(roleplay, true);
    await expect(roleplay.getByText(`${stamp} Talk`, { exact: true })).toBeVisible();
    expect(await modeSwitches(roleplay)).toEqual({ crossChat: 0, dms: 1 });
    await picked(roleplay, "Part of the story");
    await linkChoice(roleplay).getByRole("button", { name: "Out of character", exact: true }).click();
    await expect.poll(readInStory).toBe(false);
    await picked(roleplay, "Out of character");
    await expect(shares(roleplay)).not.toBeChecked();
    await shares(roleplay).click();
    await expect.poll(readShares).toBe(true);
    await expect(shares(roleplay)).toBeChecked();
    // Notes from Conversation shows only while a conversation is linked.
    const notes = settings.locator('[data-drawer="conversation-notes"]');
    await expect(notes).toBeVisible();
    await roleplay.getByRole("button", { name: "Disconnect", exact: true }).click();
    await expect.poll(() => readConnectedChatId(request, roleplayId)).toBeNull();
    await expect.poll(() => readConnectedChatId(request, conversationId)).toBeNull();
    await expect(notes).toHaveCount(0);
    // An unlinked Roleplay says where texts go and can start the link itself (#11234). A new link is out of character.
    await expect(roleplay.getByText(/^No Conversation is linked\./u)).toBeVisible();
    await roleplay.getByRole("button", { name: "Link to conversation" }).click();
    const roleplayPicker = page.getByRole("dialog", { name: "Link to conversation", exact: true });
    await roleplayPicker.getByPlaceholder("Search conversation chats").fill(stamp);
    const talkFromRoleplay = roleplayPicker.getByRole("button", { name: `${stamp} Talk`, exact: true });
    await expect(talkFromRoleplay, "the Roleplay picker lists the Conversation chat").toBeVisible();
    for (const hidden of ["Campaign", "Spare Talk", "Spare Quest"]) {
      await expect(
        roleplayPicker.getByRole("button", { name: `${stamp} ${hidden}`, exact: true }),
        `the Roleplay picker leaves out ${hidden}: Game chats and linked chats`,
      ).toHaveCount(0);
    }
    await waitForPickerWindow(roleplayPicker);
    await talkFromRoleplay.click();
    await expect.poll(() => readConnectedChatId(request, roleplayId)).toBe(conversationId);
    await expect.poll(() => readConnectedChatId(request, conversationId)).toBe(roleplayId);
    await picked(roleplay, "Out of character");
    await roleplay.getByRole("button", { name: `${stamp} Talk` }).click();
    await expect(page.locator('[data-chat-mode="conversation"]')).toBeVisible();
    await expect(settings).toHaveCount(0);
    await openChatSettings(page);
    await setOpen(conversation, true);
    await conversation.getByRole("button", { name: "Disconnect", exact: true }).click();
    await expect.poll(() => readConnectedChatId(request, roleplayId)).toBeNull();

    // Game → Conversation, from the unlinked variant; then the linked variant unlinks it.
    await setActiveChat(page, gameId);
    await expect(page.locator('[data-chat-mode="game"]')).toBeVisible();
    await openChatSettings(page);
    const game = settings.locator('[data-drawer="game-connected-chats"]');
    await setOpen(game, true);
    expect(await modeSwitches(game)).toEqual({ crossChat: 0, dms: 0 });
    await game.getByRole("button", { name: "Link to conversation" }).click();
    const gamePicker = page.getByRole("dialog", { name: "Link to conversation", exact: true });
    await gamePicker.getByPlaceholder("Search conversation chats").fill(stamp);
    const talkOption = gamePicker.getByRole("button", { name: `${stamp} Talk`, exact: true });
    await expect(talkOption, "the Game picker lists the Conversation chat").toBeVisible();
    for (const hidden of ["Quest", "Spare Talk", "Spare Quest"]) {
      await expect(
        gamePicker.getByRole("button", { name: `${stamp} ${hidden}`, exact: true }),
        `the Game picker leaves out ${hidden}: Roleplay chats and linked chats`,
      ).toHaveCount(0);
    }
    await waitForPickerWindow(gamePicker);
    await talkOption.click();
    await expect.poll(() => readConnectedChatId(request, gameId)).toBe(conversationId);
    // The section re-renders as linking lands, so retry until it shows the linked chat.
    await expect(async () => {
      await setOpen(game, true);
      await expect(game.getByText(`${stamp} Talk`, { exact: true })).toBeVisible({ timeout: 2000 });
    }).toPass();
    await expect(linkChoice(game), "a Game link has no choice").toHaveCount(0);
    await expect(shares(game)).toHaveCount(0);
    await game.getByRole("button", { name: "Disconnect", exact: true }).click();
    await expect.poll(() => readConnectedChatId(request, gameId)).toBeNull();
  } finally {
    await Promise.all(
      [conversationId, roleplayId, gameId, spareTalkId, spareQuestId].map((id) =>
        request.delete(`/api/chats/${id}?force=true`),
      ),
    );
    await request.delete(`/api/characters/${characterId}`);
  }
});

// A private chat that a Roleplay opened has Story details (#11206) without a link, until that Roleplay is gone.
test("Chat settings shows Story details in a Roleplay's private chat", async ({ page, request }) => {
  const characterId = await createCharacter(request, "Private Texter");
  const roleplayId = await createChat(request, "roleplay", [characterId]);
  const { id: privateId } = await createApiChat(request, {
    name: "DM with Private Texter",
    mode: "conversation",
    characterIds: [characterId],
    // Without a message it would be cleaned up as an empty private chat.
    messages: [{ role: "user", content: "Where are you?" }],
    metadata: { dmOriginChatId: roleplayId, dmTargetCharacterId: characterId, roleplayDmThread: true },
  });
  const openSection = async () => {
    await openApp(page, privateId);
    const section = (await openChatSettings(page)).locator('[data-drawer="conversation-connected-chats"]');
    await setOpen(section, true);
    await expect(section.getByRole("switch", { name: /^Cross-chat awareness/u })).toBeVisible();
    return section.getByRole("switch", { name: /^Story details/u });
  };
  try {
    const details = await openSection();
    await expect(details).toBeChecked();
    await details.click();
    await expect.poll(async () => (await readMetadata(request, privateId)).linkedRoleplayStateShared).toBe(false);
    await request.delete(`/api/chats/${roleplayId}?force=true`);
    await expect(await openSection()).toHaveCount(0);
  } finally {
    await Promise.all([privateId, roleplayId].map((id) => request.delete(`/api/chats/${id}?force=true`)));
    await request.delete(`/api/characters/${characterId}`);
  }
});

test("Chat settings applies the persona to earlier messages from the shared picker window", async ({
  page,
  request,
}, info) => {
  const characterId = await createCharacter(request, "Reassign Ada");
  const chatId = await createChat(request, "roleplay", [characterId]);
  const personaResponse = await request.post("/api/characters/personas", { data: { name: "Reassign Hero" } });
  expect(personaResponse.ok()).toBeTruthy();
  const personaId = ((await personaResponse.json()) as { id: string }).id;
  for (const content of ["First line", "Second line"]) {
    const sent = await request.post(`/api/chats/${chatId}/messages`, { data: { role: "user", content } });
    expect(sent.ok()).toBeTruthy();
  }
  expect((await request.patch(`/api/chats/${chatId}`, { data: { personaId } })).ok()).toBeTruthy();
  try {
    await openApp(page, chatId);
    const settings = await openChatSettings(page);
    const persona = settings.locator('[data-drawer="roleplay-persona"]');
    await setOpen(persona, true);
    const reassign = persona.getByRole("button", { name: "Apply persona to earlier messages…" });
    await reassign.click();
    // The shared picker window (#9468), not a dropdown drawn inside the drawer.
    const picker = page.getByRole("dialog", { name: "Messages to update", exact: true });
    await expect(picker).toBeVisible();
    const unassigned = picker.locator("[data-pick-row]").filter({ hasText: "Messages sent without a persona" });
    await expect(unassigned).toHaveAttribute("aria-current", "true");
    const all = picker.locator("[data-pick-row]").filter({ hasText: "All user messages in this chat" });
    await expect(all).toContainText("2");
    await waitForPickerWindow(picker);
    await all.click();
    await expect(all).toHaveAttribute("aria-current", "true");
    await picker.getByRole("button", { name: /^Update 2/u }).click();
    const confirm = page.getByRole("dialog", { name: "Apply persona to earlier messages?" });
    await page.screenshot({ path: info.outputPath("persona-reassign-confirm.png") });
    await waitForPickerWindow(confirm);
    await confirm.getByRole("button", { name: "Apply persona", exact: true }).click();
    await expect(picker).toHaveCount(0);
    await expect(reassign).toBeFocused();
    await expect
      .poll(async () => {
        const attributions = (await (
          await request.get(`/api/chats/${chatId}/messages/persona-attributions`)
        ).json()) as {
          identities: { personaId: string; count: number }[];
        };
        return attributions.identities.map(({ personaId, count }) => [personaId, count]);
      })
      .toEqual([[personaId, 2]]);

    // "Messages sent as" picks the persona in a Select inside the window; its own picker closes first on a pick.
    await reassign.click();
    await waitForPickerWindow(picker);
    await picker.locator("[data-pick-row]").filter({ hasText: "Messages sent as" }).click();
    const sentAs = picker.getByRole("combobox", { name: "Messages sent as…", exact: true });
    await expect(sentAs).toContainText("Reassign Hero (2)");
    await sentAs.click();
    const personas = page.getByRole("dialog", { name: "Messages sent as…", exact: true });
    await waitForPickerWindow(personas);
    await personas.locator("[data-pick-row]").filter({ hasText: "Reassign Hero (2)" }).click();
    await expect(personas).toHaveCount(0);
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("button", { name: /^Update 2/u })).toBeEnabled();
    await page.screenshot({ path: info.outputPath("persona-reassign-sent-as.png") });
    // Escape closes the window and hands focus back to its button.
    await page.keyboard.press("Escape");
    await expect(picker).toHaveCount(0);
    await expect(reassign).toBeFocused();
  } finally {
    await request.delete(`/api/chats/${chatId}`);
    await request.delete(`/api/characters/personas/${personaId}`);
    await request.delete(`/api/characters/${characterId}`);
  }
});
