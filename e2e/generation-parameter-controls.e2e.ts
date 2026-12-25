import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { isolateSyncedUISettings, seedUIState } from "./ui-state-fixture.js";
import { openEditorSection } from "./editor-sections.js";
import { chatSettingsModelChooser, waitForChatSettingsModelChooser } from "./chat-settings-tools.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

test("Google lists Gemini Helium and saves Minimal reasoning @desktop-only", async ({ page, request }) => {
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript((value) => localStorage.setItem("marinara:whats-new:seen-version", value), version);
  const created = await request.post("/api/connections", { data: { name: "Helium fixture", provider: "google" } });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  const open = async () => {
    await page.evaluate(async (id) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openConnectionDetail(id);
    }, id);
    await expect(page.getByPlaceholder("Model name", { exact: true })).toHaveValue("Helium fixture");
  };
  try {
    // An empty provider list makes the picker use Marinara's built-in catalog.
    await page.route(`**/api/connections/${id}/models`, (route) => route.fulfill({ json: { models: [] } }));
    await page.goto("/");
    await open();
    await page.getByRole("searchbox", { name: "Search models or type a model ID" }).fill("helium");
    await page.locator('[data-model-id="gemini-helium"] [data-model-option]').click();
    const defaults = page.getByRole("switch", { name: "Use custom defaults for this model", exact: true });
    await defaults.scrollIntoViewIfNeeded();
    await defaults.press("Space");
    await expect(defaults).toBeChecked();
    const reasoning = page.getByText("Reasoning Effort", { exact: true }).locator("../../..");
    await expect(reasoning.locator("button[aria-pressed]")).toHaveText([
      "Minimal",
      "Low",
      "Medium",
      "High",
      "Extra high",
    ]);
    await expect(page.getByRole("textbox", { name: /^(Temperature|Top P|Top K)$/ })).toHaveCount(0);
    const minimal = reasoning.getByRole("button", { name: "Minimal", exact: true });
    await minimal.click();
    await expect(minimal).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect
      .poll(async () => {
        const row = await (await request.get(`/api/connections/${id}`)).json();
        return {
          model: row.model,
          maxContext: row.maxContext,
          effort: JSON.parse(row.defaultParameters)?.reasoningEffort,
        };
      })
      .toEqual({ model: "gemini-helium", maxContext: 1_048_576, effort: "minimal" });
    await page.reload();
    await open();
    await expect(minimal).toHaveAttribute("aria-pressed", "true");
  } finally {
    await page.close();
    await request.delete(`/api/connections/${id}`);
  }
});

test("provider-aware controls narrow to model capabilities while presets omit token limits @desktop-only", async ({
  page,
  request,
}, info) => {
  const connectionResponse = await request.post("/api/connections", {
    data: {
      name: "Parameter controls UI fixture",
      provider: "openrouter",
      model: "anthropic/claude-sonnet-4.5",
      baseUrl: "http://127.0.0.1:9/api/v1",
      apiKey: "synthetic-ui-fixture-key",
    },
  });
  expect(connectionResponse.ok()).toBeTruthy();
  const connection = await connectionResponse.json();
  const chatResponse = await request.post("/api/chats", {
    data: {
      name: "Parameter controls UI fixture",
      mode: "conversation",
      characterIds: [],
      connectionId: connection.id,
    },
  });
  expect(chatResponse.ok()).toBeTruthy();
  const chat = await chatResponse.json();
  const presetResponse = await request.post("/api/prompts", { data: { name: "Provider-less parameters UI fixture" } });
  expect(presetResponse.ok()).toBeTruthy();
  const preset = await presetResponse.json();

  try {
    await request.patch(`/api/chats/${chat.id}/metadata`, { data: { conversationSetupComplete: true } });
    await page.route(`**/api/connections/${connection.id}/models`, (route) =>
      route.fulfill({
        json: {
          models: [
            {
              id: connection.model,
              name: "Synthetic Claude Sonnet",
              capabilities: { supportedParameters: ["maxTokens", "reasoningEffort"] },
            },
          ],
        },
      }),
    );
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      rightPanelOpen: false,
      sidebarOpen: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
    });
    await page.addInitScript(
      ({ chatId, appVersion }) => {
        localStorage.setItem("marinara-active-chat-id", chatId);
        localStorage.setItem("marinara:whats-new:seen-version", appVersion);
      },
      { chatId: chat.id, appVersion: version },
    );
    await page.goto("/");

    await page.getByRole("button", { name: "Chat Settings", exact: true }).filter({ visible: true }).click();
    await page
      .locator('.mari-chat-settings-drawer [data-chat-settings-section="advanced-parameters"]')
      .getByText("Advanced Parameters", { exact: true })
      .click();

    const parameters = page.locator('[data-chat-settings-section="advanced-parameters"]');
    await expect(parameters.getByRole("textbox", { name: "Max Output Tokens", exact: true })).toBeVisible();
    await expect(parameters.getByRole("textbox", { name: "Temperature", exact: true })).toHaveCount(0);
    await expect(parameters.getByRole("textbox", { name: "Top P", exact: true })).toHaveCount(0);
    await expect(parameters.getByRole("textbox", { name: "Top K", exact: true })).toHaveCount(0);
    await expect(parameters.getByRole("textbox", { name: "Frequency", exact: true })).toHaveCount(0);

    await page.evaluate(async (presetId) => {
      const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
      useUIStore.getState().openPresetDetail(presetId);
    }, preset.id);
    const editor = page.locator(".mari-editor-shell");
    await expect(editor.locator(".mari-editor-title-input")).toBeVisible();
    await openEditorSection(page, "Parameters");
    const presetParameters = editor.locator('[data-editor-section="parameters"]');
    await expect(presetParameters.getByRole("textbox", { name: "Max Output Tokens", exact: true })).toHaveCount(0);
    await expect(presetParameters.getByRole("textbox", { name: "Temperature", exact: true })).toBeVisible();
    await expect(presetParameters.getByRole("textbox", { name: "Top K", exact: true })).toBeVisible();
    await expect(presetParameters.getByRole("textbox", { name: "Frequency", exact: true })).toBeVisible();
    await info.attach("generation-parameter-controls", {
      body: await page.screenshot({ animations: "disabled" }),
      contentType: "image/png",
    });
  } finally {
    await request.delete(`/api/prompts/${preset.id}`);
    await request.delete(`/api/chats/${chat.id}`);
    await request.delete(`/api/connections/${connection.id}`);
  }
});

test("game chat inherits connection send switches after editing another value and preserves explicit overrides", async ({
  page,
  request,
}, info) => {
  const connections = [];
  let chatId: string | undefined;
  const accountsBefore = new Set(
    ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>).map((a) => a.id),
  );
  try {
    for (const enabled of [true, false]) {
      const response = await request.post("/api/connections", {
        data: {
          name: `Inherited reasoning ${enabled}`,
          provider: "openai",
          model: "gpt-5.5",
          apiKey: "synthetic-ui-fixture-key",
          baseUrl: "http://127.0.0.1:9/v1",
        },
      });
      expect(response.ok()).toBeTruthy();
      const connection = await response.json();
      connections.push(connection);
      const defaults = await request.put(`/api/connections/${connection.id}/default-parameters`, {
        data: { reasoningEffort: enabled ? "high" : "low", enabledParameters: { reasoningEffort: enabled } },
      });
      expect(defaults.ok()).toBeTruthy();
    }
    const response = await request.post("/api/game/create", {
      data: {
        name: "Inherited reasoning game",
        connectionId: connections[0].id,
        setupConfig: {
          genre: "Fantasy",
          setting: "A quiet valley",
          tone: "Heroic",
          difficulty: "Normal",
          gmMode: "standalone",
          partyCharacterIds: [],
          gameStyle: "classic",
        },
      },
    });
    expect(response.ok()).toBeTruthy();
    const created = await response.json();
    chatId = created.sessionChat.id;
    expect(JSON.parse(created.sessionChat.metadata).chatParameters).toBeUndefined();
    await request.patch(`/api/chats/${chatId}/metadata`, {
      data: { gameSessionStatus: "active", gameIntroPresented: true },
    });
    // The drawer remembers which sections are open in the synced UI settings; an earlier run left Connection
    // open there, and the click below then folded it shut.
    await isolateSyncedUISettings(page);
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
      { id: chatId!, appVersion: version },
    );
    await page.goto("/");
    await page.getByRole("button", { name: "Chat Settings", exact: true }).filter({ visible: true }).click();
    const drawer = page.locator(".mari-chat-settings-drawer");
    const parameters = drawer.locator('[data-chat-settings-section="advanced-parameters"]');
    await parameters.getByText("Advanced Parameters", { exact: true }).click();
    const reasoning = parameters.getByRole("switch", { name: "Send Reasoning Effort parameter", exact: true });
    await expect(reasoning).toBeChecked();
    const output = parameters.getByRole("textbox", { name: "Max Output Tokens", exact: true });
    // Wait for the inherited value: on WebKit a fill that races it is appended to it ("409612000").
    await expect(output).toHaveValue("4096");
    await output.fill("12000");
    await output.press("Enter");
    await expect
      .poll(async () => {
        const saved = await (await request.get(`/api/chats/${chatId}`)).json();
        return saved.metadata.chatParameters;
      })
      .toEqual({ maxTokens: 12000 });
    await drawer.getByRole("button", { name: "Connection", exact: true }).click();
    // The chat's model field opens the composer's two-pane picker: the account on the left, its Models on the right.
    const field = drawer.locator("[data-chat-settings-model-field]");
    // The field's own button: the open picker's footer has a More button with aria-expanded too (#10475).
    const trigger = field.locator(":scope > button[aria-expanded]");
    const chooser = chatSettingsModelChooser(page);
    const choose = async (connection: { name: string; accountId: string }) => {
      await trigger.click();
      await waitForChatSettingsModelChooser(page);
      // A narrow drawer opens on one pane (the current account's); its back button returns to the account list.
      const account = chooser.locator(`[data-switcher-pane="${connection.accountId}"]`);
      const back = chooser.locator("[data-switcher-back]");
      await expect(account.or(back).filter({ visible: true }).first()).toBeVisible();
      if (await back.isVisible()) await back.click();
      await account.click();
      await chooser
        .locator("[data-switcher-pane-models] [data-switcher-row]")
        .filter({ hasText: connection.name })
        .first()
        .click();
      await expect(trigger).toContainText(connection.name);
    };
    await choose(connections[1]);
    await expect(reasoning).not.toBeChecked();
    await choose(connections[0]);
    await expect(reasoning).toBeChecked();
    await reasoning.locator("..").click();
    await expect(reasoning).not.toBeChecked();
    await choose(connections[1]);
    await choose(connections[0]);
    await expect(reasoning).not.toBeChecked();
    await info.attach("game-reasoning-inheritance", {
      body: await page.screenshot({ animations: "disabled" }),
      contentType: "image/png",
    });
  } finally {
    if (chatId) await request.delete(`/api/chats/${chatId}`);
    for (const connection of connections) await request.delete(`/api/connections/${connection.id}`);
    // The Models were linked to an account; one this test made goes with them.
    for (const accountId of new Set(connections.map((connection) => connection.accountId)))
      if (accountId && !accountsBefore.has(accountId)) await request.delete(`/api/connection-accounts/${accountId}`);
  }
});

test("an OpenAI-compatible server shows one Min P field, holding a custom min_p's value, and saves what is typed there", async ({
  page,
  request,
}) => {
  const definition = { id: "e2e-custom-min-p", name: "Min P", requestKey: "min_p", min: 0, max: 1 };
  const accountsBefore = new Set(
    ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>).map((a) => a.id),
  );
  const connectionResponse = await request.post("/api/connections", {
    data: {
      name: "Custom Min P fixture",
      provider: "custom",
      model: "llama-3.3-70b",
      baseUrl: "http://127.0.0.1:9/v1",
      apiKey: "synthetic-ui-fixture-key",
    },
  });
  expect(connectionResponse.ok()).toBeTruthy();
  const connection = await connectionResponse.json();
  const chatResponse = await request.post("/api/chats", {
    data: { name: "Custom Min P fixture", mode: "conversation", characterIds: [], connectionId: connection.id },
  });
  expect(chatResponse.ok()).toBeTruthy();
  const chat = await chatResponse.json();

  try {
    // The chat sends its custom min_p, as a chat saved before #9816 could.
    const metadata = await request.patch(`/api/chats/${chat.id}/metadata`, {
      data: {
        conversationSetupComplete: true,
        chatParameters: { managedCustomParameters: { [definition.id]: { enabled: true, value: 0.35 } } },
      },
    });
    expect(metadata.ok()).toBeTruthy();
    // Only this page sees the parameter, so specs running beside it keep their own controls.
    await page.route("**/api/app-settings/custom-generation-parameters", (route) =>
      route.fulfill({ json: { key: "custom-generation-parameters", value: JSON.stringify([definition]) } }),
    );
    await page.route(`**/api/connections/${connection.id}/models`, (route) =>
      route.fulfill({ json: { models: [{ id: connection.model, name: "Synthetic Llama" }] } }),
    );
    await isolateSyncedUISettings(page);
    await seedUIState(page, {
      hasCompletedOnboarding: true,
      rightPanelOpen: false,
      sidebarOpen: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
    });
    await page.addInitScript(
      ({ chatId, appVersion }) => {
        localStorage.setItem("marinara-active-chat-id", chatId);
        localStorage.setItem("marinara:whats-new:seen-version", appVersion);
      },
      { chatId: chat.id, appVersion: version },
    );
    await page.goto("/");
    await page.getByRole("button", { name: "Chat Settings", exact: true }).filter({ visible: true }).click();
    const parameters = page.locator('.mari-chat-settings-drawer [data-chat-settings-section="advanced-parameters"]');
    await parameters.getByText("Advanced Parameters", { exact: true }).click();

    // One Min P control, the built-in field, showing and editing the custom value the request carries. A second
    // control would fail these strict locators.
    const minP = parameters.getByRole("textbox", { name: "Min P", exact: true });
    await expect(minP).toHaveValue("0.35");
    await expect(parameters.getByText("Min P", { exact: true })).toBeVisible();
    await expect(parameters.getByRole("switch", { name: "Send Min P parameter", exact: true })).toBeChecked();

    const savedParameters = async () =>
      (await (await request.get(`/api/chats/${chat.id}`)).json()).metadata.chatParameters;
    // Another edit saves only that edit.
    const temperature = parameters.getByRole("textbox", { name: "Temperature", exact: true });
    await temperature.fill("0,7");
    await temperature.press("Enter");
    await expect
      .poll(savedParameters)
      .toEqual({ temperature: 0.7, managedCustomParameters: { [definition.id]: { enabled: true, value: 0.35 } } });

    await minP.fill("0,1");
    await minP.press("Enter");
    await expect
      .poll(savedParameters)
      .toEqual({ temperature: 0.7, managedCustomParameters: { [definition.id]: { enabled: true, value: 0.1 } } });
    await expect(minP).toHaveValue("0.1");
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
    await request.delete(`/api/connections/${connection.id}`);
    if (connection.accountId && !accountsBefore.has(connection.accountId))
      await request.delete(`/api/connection-accounts/${connection.accountId}`);
  }
});
