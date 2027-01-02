import { expect, type Page, test } from "@playwright/test";
import { readFileSync, mkdirSync } from "node:fs";
import { SIDECAR_DEFAULT_CONFIG } from "@marinara-engine/shared";
import { prepareApp, seedUIState } from "./ui-state-fixture.js";
import { activeGame, createChat } from "./chat-fixture.js";
import { drawerToggle, openChatSettings } from "./chat-settings-tools.js";

const version = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

async function openWizard(page: Page) {
  await page.goto("/");
  await page.evaluate(async () => {
    const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
    useChatStore.getState().setShouldOpenWizard(true);
    useChatStore.getState().setShouldOpenSettings(true);
  });
  return page.locator('[data-component="ChatSetupWizard"]');
}

test("Conversation setup explains missing requirements and Main sidecar satisfies model readiness", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await page.route("**/api/connections", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/connection-accounts", (route) => route.fulfill({ json: [] }));
  await page.route("**/api/sidecar/status", (route) =>
    route.fulfill({
      json: {
        status: "stopped",
        config: { ...SIDECAR_DEFAULT_CONFIG, useAsMainDefault: false },
        modelDownloaded: false,
        modelDisplayName: null,
        modelSize: null,
        runtime: { installed: false, build: null, variant: null, backend: null },
        inferenceReady: false,
        logPath: null,
        platform: "linux",
        arch: "x64",
        curatedModels: [],
      },
    }),
  );
  await seedUIState(page, {
    hasCompletedOnboarding: true,
    sidebarOpen: false,
    rightPanelOpen: false,
    chatHelpSeenModes: ["conversation"],
    chatWizardDefaults: {},
  });
  const response = await request.post("/api/chats", {
    data: { name: "Setup readiness proof", mode: "conversation", characterIds: [] },
  });
  expect(response.ok()).toBeTruthy();
  const { id } = (await response.json()) as { id: string };
  await page.addInitScript(
    ({ id, version }) => {
      localStorage.setItem("marinara-active-chat-id", id);
      localStorage.setItem("marinara:whats-new:seen-version", version);
    },
    { id, version },
  );
  try {
    const wizard = await openWizard(page);
    await expect(wizard).toBeVisible();
    for (const heading of ["Prompt preset", "Persona & characters", "Automation"]) {
      await wizard.getByRole("button", { name: "Next", exact: true }).click();
      await expect(wizard.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    }
    await expect(wizard.getByRole("button", { name: "Start chatting", exact: true })).toBeDisabled();
    await expect(wizard.getByText("Complete the required setup before you start this chat.")).toBeVisible();
    const modelLink = wizard.getByRole("button", { name: "Set up a model", exact: true });
    await expect(modelLink).toBeVisible();
    await wizard.getByRole("button", { name: "Add a character", exact: true }).click();
    await expect(wizard.getByRole("heading", { name: "Persona & characters", exact: true })).toBeVisible();
    await page.evaluate(async () => {
      const { useSidecarStore } = await import("/src/stores/sidecar.store.ts" as string);
      // #8456: the built-in model satisfies Main only once it is downloaded.
      useSidecarStore.setState({
        config: { ...useSidecarStore.getState().config, useAsMainDefault: true },
        modelDownloaded: true,
      });
    });
    await wizard.getByRole("button", { name: "Next", exact: true }).click();
    await expect(wizard.getByRole("button", { name: "Start chatting", exact: true })).toBeDisabled();
    await expect(modelLink).toHaveCount(0);
    await expect(wizard.getByRole("button", { name: "Add a character", exact: true })).toBeVisible();
    mkdirSync(".tmp/chat-setup-readiness", { recursive: true });
    await page.screenshot({ path: ".tmp/chat-setup-readiness/missing-requirements-390.png" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    expect(errors).toEqual([]);
  } finally {
    await request.delete(`/api/chats/${id}`);
  }
});

test("setup retries a missing card and Chat settings reports failed card details after adding a character", async ({
  page,
  request,
}, info) => {
  test.skip(!info.project.name.includes("desktop"), "The desktop wizard and drawer share the card queries.");
  const suffix = Date.now().toString(36);
  const createCard = async (name: string) => {
    const response = await request.post("/api/characters", {
      data: { data: { name, first_mes: "Welcome aboard." } },
    });
    expect(response.ok()).toBeTruthy();
    return ((await response.json()) as { id: string }).id;
  };
  const existing = await createCard(`Captain ${suffix}`);
  const delayedName = `Pilot ${suffix}`;
  const delayed = await createCard(delayedName);
  const addedName = `Navigator ${suffix}`;
  const added = await createCard(addedName);
  const response = await request.post("/api/chats", {
    data: { name: "Retry card details", mode: "roleplay", characterIds: [existing] },
  });
  expect(response.ok()).toBeTruthy();
  const { id } = (await response.json()) as { id: string };
  let releaseDetails!: () => void;
  const details = new Promise<void>((resolve) => {
    releaseDetails = resolve;
  });
  try {
    await prepareApp(page, { chatId: id });
    const unavailable = new Set([existing, added]);
    await page.route("**/api/characters/*", async (route) => {
      const cardId = new URL(route.request().url()).pathname.split("/").at(-1)!;
      if (cardId === delayed) await details;
      return unavailable.has(cardId)
        ? route.fulfill({ status: 503, json: { error: "Card unavailable" } })
        : route.fallback();
    });
    const wizard = await openWizard(page);
    const next = wizard.getByRole("button", { name: "Next", exact: true });
    await next.click();
    await expect(wizard.getByRole("heading", { name: "Pick a preset" })).toBeVisible();
    await next.click();
    const choices = page.getByRole("dialog", { name: "Configure preset variables" });
    const participants = wizard.getByRole("heading", { name: "Persona & characters" });
    await expect(choices.or(participants)).toBeVisible();
    if (await choices.isVisible()) await choices.getByRole("button", { name: "Confirm choices", exact: true }).click();
    await expect(participants).toBeVisible();
    await expect(next).toBeDisabled();
    unavailable.delete(existing);
    await wizard.getByRole("button", { name: "Retry loading character details" }).click();
    await next.click();
    await expect(wizard.getByRole("heading", { name: "Attach lorebooks" })).toBeVisible();
    await wizard.getByRole("button", { name: "Skip", exact: true }).click();

    const drawer = page.locator(".mari-chat-settings-drawer");
    await drawer.getByText("Characters", { exact: true }).first().click();
    await drawer.getByRole("button", { name: "Add character", exact: true }).click();
    const picker = page.getByRole("dialog", { name: /^Characters( · \d+)?$/ });
    await expect(picker).toBeVisible();
    await picker.getByRole("searchbox", { name: "Search characters" }).fill(suffix);
    const loading = page.waitForRequest(`**/api/characters/${delayed}`);
    await picker.locator("[data-pick-row]", { hasText: delayedName }).click();
    await loading;
    await expect(picker.locator("[data-pick-row]", { hasText: addedName })).toBeDisabled();
    releaseDetails();
    const greeting = page.getByRole("dialog", { name: "Choose a greeting" });
    await expect(greeting).toContainText(delayedName);
    await greeting.getByRole("button", { name: "Skip", exact: true }).click();
    await drawer.getByRole("button", { name: "Add character", exact: true }).click();
    await picker.getByRole("searchbox", { name: "Search characters" }).fill(addedName);
    await picker.locator("[data-pick-row]", { hasText: addedName }).click();
    await expect(page.getByText("The character joined the chat, but the card details could not load.")).toBeVisible();
    await expect(picker).toBeHidden();
    await expect(page.getByRole("dialog", { name: "Choose a greeting" })).toHaveCount(0);
  } finally {
    releaseDetails();
    await request.delete(`/api/chats/${id}`);
    await Promise.all([existing, delayed, added].map((cardId) => request.delete(`/api/characters/${cardId}`)));
  }
});

test("Roleplay can start after a repeated 404 and offer a dropped card's greeting @desktop-only", async ({
  page,
  request,
}) => {
  const missing = "deleted-character";
  const response = await request.post("/api/characters", {
    data: { data: { name: "Pilot", first_mes: "Welcome aboard.", alternate_greetings: ["Ready to sail?"] } },
  });
  expect(response.ok()).toBeTruthy();
  const { id: pilot } = (await response.json()) as { id: string };
  const chat = await createChat(request, { name: "Missing card", mode: "roleplay", characterIds: [missing] });
  try {
    await prepareApp(page, { chatId: chat.id });
    await page.route(`**/api/characters/${missing}`, (route) =>
      route.fulfill({ status: 404, json: { error: "Card not found" } }),
    );
    const wizard = await openWizard(page);
    await wizard.getByRole("button", { name: /^(Use a profile|Profile)$/ }).click();
    const start = wizard.getByRole("button", { name: "Apply & start", exact: true });
    const retry = { name: "Retry loading character details" };
    await expect(start).toBeDisabled();
    const retried = page.waitForResponse(`**/api/characters/${missing}`);
    await wizard.getByRole("button", retry).click();
    expect((await retried).status()).toBe(404);
    await expect(start).toBeEnabled();
    await start.click();
    await expect(wizard).toHaveCount(0);

    const detailUrl = `**/api/characters/${pilot}`;
    await page.route(detailUrl, (route) => route.fulfill({ status: 503, json: { error: "Try again" } }));
    await page.evaluate(async (id) => {
      const { requestChatResourceAssignment } = await import("/src/lib/chat-resource-drag.ts" as string);
      requestChatResourceAssignment({ version: 1, kind: "character", ids: [id], label: "Pilot" });
    }, pilot);
    const drop = page.getByRole("dialog", { name: "Add Pilot to this chat" });
    const done = drop.getByRole("button", { name: "Done", exact: true });
    await expect(drop.getByRole("button", retry)).toBeVisible();
    await expect(done).toBeDisabled();
    await page.unroute(detailUrl);
    await drop.getByRole("button", retry).click();
    await expect(done).toBeEnabled();
    await drop.getByText("Ready to sail?").click();
    await done.click();
    await expect(drop).toHaveCount(0);
    const messages = await (await request.get(`/api/chats/${chat.id}/messages`)).json();
    expect(messages).toContainEqual(expect.objectContaining({ characterId: pilot, content: "Ready to sail?" }));
    const stored = await (await request.get(`/api/chats/${chat.id}`)).json();
    expect(typeof stored.characterIds === "string" ? JSON.parse(stored.characterIds) : stored.characterIds).toEqual([
      missing,
      pilot,
    ]);
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
    await request.delete(`/api/characters/${pilot}`);
  }
});

test("Chat settings retries only failed cast cards and keeps loaded controls available @desktop-only", async ({
  page,
  request,
}) => {
  const createCard = async (name: string) => {
    const extensions = {
      wardrobe: { items: [{ id: "coat", name: "Coat", mode: "outfit", prose: "A wool coat." }] },
      cardFieldAlternatives: [{ id: "port", field: "description", value: "At the harbor.", chatIds: [] }],
    };
    const response = await request.post("/api/characters", { data: { data: { name, extensions } } });
    expect(response.ok(), await response.text()).toBeTruthy();
    return ((await response.json()) as { id: string }).id;
  };
  const captain = await createCard("Captain");
  const pilot = await createCard("Pilot");
  const chat = await createChat(request, {
    name: "Crew settings",
    mode: "roleplay",
    characterIds: [captain, pilot],
    messages: [{ role: "assistant", content: "Welcome aboard." }],
  });
  try {
    let unavailable = true;
    const reads: string[] = [];
    await page.route("**/api/characters/*", (route) => {
      const id = new URL(route.request().url()).pathname.split("/").at(-1)!;
      if (id === captain || id === pilot) reads.push(id);
      return unavailable && id === pilot
        ? route.fulfill({ status: 503, json: { error: "Card unavailable" } })
        : route.fallback();
    });
    await prepareApp(page, { chatId: chat.id });
    await page.goto("/");
    const settings = await openChatSettings(page);
    const wardrobe = settings.locator('[data-chat-settings-section="wardrobe"]');
    const fields = settings.locator('[data-chat-settings-section="card-field-alternatives"]');
    for (const section of [wardrobe, fields]) {
      await drawerToggle(section).click();
      await expect(section.getByRole("combobox", { name: /for Captain$/ })).toBeEnabled();
      await expect(section.getByRole("combobox", { name: /for Pilot$/ })).toHaveCount(0);
    }
    const alert = settings.getByRole("alert").filter({ hasText: "Could not load the selected character details." });
    await expect(alert).toBeVisible();
    unavailable = false;
    reads.length = 0;
    await alert.getByRole("button", { name: "Retry loading character details" }).click();
    for (const section of [wardrobe, fields]) {
      await expect(section.getByRole("combobox", { name: /for Pilot$/ })).toBeEnabled();
      await expect(section.getByRole("combobox", { name: /for Captain$/ })).toBeEnabled();
    }
    await expect(alert).toBeHidden();
    expect(reads).toEqual([pilot]);
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
    await Promise.all([captain, pilot].map((id) => request.delete(`/api/characters/${id}`)));
  }
});

test("Game settings show field alternatives for a separate GM and a player moved into Characters @desktop-only", async ({
  page,
  request,
}) => {
  const gm = await request.post("/api/characters", { data: { data: { name: "Harbor Guide" } } });
  const player = await request.post("/api/characters/personas", { data: { name: "Harbor Pilot" } });
  expect(gm.ok() && player.ok()).toBeTruthy();
  const gmId = (await gm.json()).id;
  const playerId = (await player.json()).id;
  const chat = await createChat(request, {
    name: "Game card details",
    mode: "game",
    personaId: playerId,
    metadata: { ...activeGame("card-details"), gameGmCharacterId: gmId },
    messages: [{ role: "assistant", content: "The crew arrives." }],
  });
  try {
    const moved = await request.post(`/api/characters/${playerId}/move`, { data: { library: "character" } });
    expect(moved.ok(), await moved.text()).toBeTruthy();
    for (const id of [gmId, playerId]) {
      const cardFieldAlternatives = [{ id: "harbor", field: "description", value: "At sea.", chatIds: [] }];
      const saved = await request.patch(`/api/characters/${id}`, {
        data: { data: { extensions: { cardFieldAlternatives } } },
      });
      expect(saved.ok(), await saved.text()).toBeTruthy();
    }
    await prepareApp(page, { chatId: chat.id });
    await page.goto("/");
    const settings = await openChatSettings(page);
    const fields = settings.locator('[data-chat-settings-section="card-field-alternatives"]');
    await expect(fields).toBeVisible();
    await drawerToggle(fields).click();
    await expect(fields.getByText("Harbor Guide", { exact: true })).toBeVisible();
    await expect(fields.getByText("Harbor Pilot", { exact: true })).toBeVisible();
  } finally {
    await request.delete(`/api/chats/${chat.id}`);
    await Promise.all([gmId, playerId].map((id) => request.delete(`/api/characters/${id}`)));
  }
});
