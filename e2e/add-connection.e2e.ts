// Add connection redesign (decision 29): the empty new-chat gate opens the Add window at once; a failed test
// offers "Try again" and never "Choose models"; a passing test names how many models it found; on a first run
// the first pick becomes the Main model and "Start chatting" creates the chat with it. Add model on a card opens
// the same model screen alone, where a star adds a model (decisions 30 and 32).
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { seedUIState } from "./ui-state-fixture.js";
import { hideExistingItems, showConnectionsList } from "./connections-panel.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

type Row = { id: string; accountId?: string | null; isDefault?: unknown; defaultForAgents?: unknown };
const isTrue = (value: unknown) => value === true || value === "true";

/** A stand-in local server that lists two models. */
async function startProvider() {
  const server = createServer((req, res) => {
    if (req.url === "/v1/models") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          data: [
            { id: "local/alpha", name: "Alpha", context_length: 64_000 },
            { id: "local/beta", name: "Beta" },
          ],
        }),
      );
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing provider port");
  return {
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/** The shared test server has Connections; hiding them makes this a first run. */
async function hideExisting(page: Page, request: APIRequestContext) {
  const { items: rows, hidden: hiddenRows } = await hideExistingItems(page, request, "/api/connections");
  const { hidden: hiddenAccounts } = await hideExistingItems(page, request, "/api/connection-accounts");
  return { rows: rows as Row[], hiddenRows, hiddenAccounts };
}

test("a first run adds a connection from the empty new-chat gate and starts the chat @desktop-only", async ({
  page,
  request,
}) => {
  const provider = await startProvider();
  const { rows, hiddenRows, hiddenAccounts } = await hideExisting(page, request);
  const previousMain = rows.find((row) => isTrue(row.isDefault));
  const previousAgents = rows.find((row) => isTrue(row.defaultForAgents));
  let chatId: string | null = null;
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript((appVersion) => {
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
      localStorage.removeItem("marinara-active-chat-id");
    }, APP_VERSION);
    await page.goto("/");
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setPendingNewChatMode("conversation");
    });

    // No gate box: the Add window itself, and it names the chat that follows. Once a model is picked the
    // model screen has no back step, so the window takes its "Add models to …" heading as its title.
    const dialog = page.getByRole("dialog", { name: /^(New connection|Add models to )/ });
    await expect(dialog).toBeVisible();
    await expect(page.locator("[data-new-chat-connection-gate]")).toHaveCount(0);
    await expect(dialog.locator('[data-add-connection-service="openrouter"]')).toBeVisible();
    // Device engines (built-in model, Whisper, PocketTTS) are no longer tiles here: they live on the "On this device" card.
    await expect(dialog.locator('[data-add-connection-service="tts"]')).toHaveCount(0);

    // A rejected key gets a plain reason and Try again; no way on to the models.
    await page.route("**/api/connections/*/test", (route) =>
      route.fulfill({
        json: { success: false, message: "API returned 401: invalid key", latencyMs: 1, modelName: null },
      }),
    );
    // Stepped flow (decision 29b): screen 1 is the list alone, screen 2 the connect form alone, Back returns.
    await expect(dialog.getByLabel("API key", { exact: true })).toHaveCount(0);
    await dialog.locator('[data-add-connection-service="openrouter"]').click();
    await expect(dialog.locator('[data-add-connection-service="custom"]')).toHaveCount(0);
    await dialog.getByRole("button", { name: "Back", exact: true }).click();
    await expect(dialog.locator('[data-add-connection-service="custom"]')).toBeVisible();
    await expect(dialog.getByLabel("API key", { exact: true })).toHaveCount(0);
    await dialog.locator('[data-add-connection-service="openrouter"]').click();
    await expect(dialog.getByRole("link", { name: /Where do I find my key\?/ })).toHaveAttribute(
      "href",
      "https://openrouter.ai/keys",
    );
    await dialog.getByLabel("API key", { exact: true }).fill("sk-or-wrong");
    await dialog.locator("[data-add-connection-connect]").click();
    await expect(dialog.getByRole("status").filter({ hasText: "The key was not accepted." })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Try again", exact: true })).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Choose models", exact: true })).toHaveCount(0);
    await page.unroute("**/api/connections/*/test");

    // Back to the list (this throws the unused Connection away), then a local server.
    await dialog.getByRole("button", { name: "Back", exact: true }).click();
    await dialog.locator('[data-add-connection-service="custom"]').click();
    await dialog.getByLabel("Server address", { exact: true }).fill(`${provider.baseUrl}/offline`);
    await dialog.locator("[data-add-connection-connect]").click();
    await expect(dialog.locator('[data-add-connection-result="failed"]')).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Choose models", exact: true })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: "Continue anyway", exact: true })).toBeVisible();

    await dialog.getByLabel("Server address", { exact: true }).fill(provider.baseUrl);
    await dialog.locator("[data-add-connection-connect]").click();
    await expect(dialog.locator('[data-add-connection-step="3"]')).toBeVisible();
    await expect(dialog.getByRole("heading", { name: /^Add models to / })).toBeVisible();
    await dialog.locator('[data-model-id="local/alpha"] [data-model-option]').click();
    // Merely starring a model does not change Main before the explicit Ready choice.
    await expect(dialog.locator('[data-model-id="local/alpha"] [data-connection-role]')).toHaveCount(0);
    // A pick gets the star (decision 30).
    await expect(dialog.locator('[data-model-id="local/alpha"] [data-model-star]')).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(dialog.getByText("1 model added")).toBeVisible();
    // No Main model yet: the first model added is offered as Main, with its box on, under the list.
    await expect(dialog.locator("[data-add-connection-make-main]")).toBeChecked();
    const created = page.waitForResponse(
      (response) => response.request().method() === "POST" && new URL(response.url()).pathname === "/api/chats",
    );
    await dialog.getByRole("button", { name: "Start chatting", exact: true }).click();
    const chat = (await (await created).json()) as { id: string; connectionId: string | null };
    chatId = chat.id;
    await expect(dialog).toHaveCount(0);

    const after = (await (await request.get("/api/connections")).json()) as Array<Row & { model?: string }>;
    const added = after.filter((row) => !hiddenRows.has(row.id));
    expect(added.map((row) => row.model)).toEqual(["local/alpha"]);
    // The first model became Main (its box was ticked), so the chat follows Main.
    expect(isTrue(added[0]!.isDefault)).toBe(true);
    expect(chat.connectionId).toBeNull();
    // The OpenRouter try was thrown away when the user went back.
    const accountsAfter = (await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>;
    expect(accountsAfter.filter((account) => !hiddenAccounts.has(account.id))).toHaveLength(1);
  } finally {
    if (chatId) await request.delete(`/api/chats/${chatId}?force=true`).catch(() => undefined);
    // Models first: a Connection that still has Models cannot be deleted.
    const rowsAfter = (await (await request.get("/api/connections")).json()) as Row[];
    for (const row of rowsAfter.filter((item) => !hiddenRows.has(item.id))) {
      await request.delete(`/api/connections/${row.id}`).catch(() => undefined);
    }
    const after = (await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>;
    for (const account of after.filter((item) => !hiddenAccounts.has(item.id))) {
      await request.delete(`/api/connection-accounts/${account.id}`).catch(() => undefined);
    }
    // The first pick took the Main and Agents defaults; give them back.
    if (previousMain) await request.patch(`/api/connections/${previousMain.id}`, { data: { isDefault: true } });
    if (previousAgents)
      await request.patch(`/api/connections/${previousAgents.id}`, { data: { defaultForAgents: true } });
    await provider.close();
  }
});

test("Add model on a card opens the model screen; a star adds a model and taking it off removes it again @desktop-only", async ({
  page,
  request,
}) => {
  const provider = await startProvider();
  const created = (await (
    await request.post("/api/connection-accounts", {
      data: { provider: "custom", name: "E2E add model", baseUrl: provider.baseUrl, model: "local/alpha" },
    })
  ).json()) as { account: { id: string }; connectionId: string };
  const accountRows = async () =>
    (
      (await (await request.get("/api/connections")).json()) as Array<Row & { model?: string; pinnedModels?: string }>
    ).filter((row) => row.accountId === created.account.id);
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: true, rightPanel: "connections" });
    await page.addInitScript((appVersion) => {
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    }, APP_VERSION);
    await page.goto("/");

    // Add model sits in the Connection's ⋯ menu in the list.
    await page
      .locator(`[data-connection-account-id="${created.account.id}"]`)
      .getByRole("button", { name: "Actions for E2E add model", exact: true })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Add model", exact: true }).click();
    // With no back step, the heading is the window's title.
    const screen = page.getByRole("dialog", { name: "Add models to E2E add model", exact: true });
    await expect(screen.getByText("Add models to E2E add model")).toBeVisible();
    // No steps: the screen is the model list alone.
    await expect(screen.getByRole("button", { name: "Back", exact: true })).toHaveCount(0);

    const star = screen.locator('[data-model-id="local/beta"] [data-model-star]');
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "true");
    await expect(screen.getByText("1 model added")).toBeVisible();
    await expect.poll(async () => (await accountRows()).filter((row) => row.model === "local/beta").length).toBe(1);
    await expect
      .poll(async () => (await accountRows()).find((row) => row.id === created.connectionId)?.pinnedModels)
      .toBe('["local/beta"]');

    // Taking the star off a model added here removes it again (decision 30): it has no role and no settings of
    // its own, so it goes once the Undo toast closes.
    await star.click();
    await expect(star).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByText("Unstarred Beta")).toBeVisible();
    await expect
      .poll(async () => (await accountRows()).filter((row) => row.model === "local/beta").length, { timeout: 15_000 })
      .toBe(0);
    await screen.getByRole("button", { name: "Done", exact: true }).click();
    await expect(screen).toHaveCount(0);
  } finally {
    for (const row of await accountRows().catch(() => [])) {
      await request.delete(`/api/connections/${row.id}`).catch(() => undefined);
    }
    await request.delete(`/api/connection-accounts/${created.account.id}`).catch(() => undefined);
    await provider.close();
  }
});

test("the panel list shows each Connection's Models open, and its row or toggle folds them shut @desktop-only", async ({
  page,
  request,
}) => {
  const created = (await (
    await request.post("/api/connection-accounts", {
      data: { provider: "custom", name: "E2E open models", baseUrl: "http://127.0.0.1:9/v1", model: "local/open-one" },
    })
  ).json()) as { account: { id: string }; connectionId: string };
  try {
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, { hasCompletedOnboarding: true, rightPanelOpen: true, rightPanel: "connections" });
    await page.addInitScript((appVersion) => {
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
    }, APP_VERSION);
    await page.goto("/");

    const model = page.locator(`[data-connection-id="${created.connectionId}"]`).filter({ visible: true });
    await expect(model).toBeVisible();
    const toggle = page.locator(`[data-connections-toggle="${created.account.id}"]`).filter({ visible: true });
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(model).toHaveCount(0);
    await toggle.click();
    await expect(model).toBeVisible();

    // The Connection's row folds the same way; it opens no page of its own.
    const row = page.locator(`[data-connections-row="account:${created.account.id}"]`).filter({ visible: true });
    await row.click();
    await expect(model).toHaveCount(0);
    await row.click();
    await expect(model).toBeVisible();

    const panel = page.locator("[data-connections-panel]").filter({ visible: true });
    const search = panel.getByRole("searchbox", { name: "Search models and accounts" });
    await search.fill("E2E open models");
    await toggle.click();
    await expect(model).toHaveCount(0);
    await toggle.click();
    await expect(model).toBeVisible();
    // A connection whose final Model was deleted still shows, with its Add model action.
    await request.delete(`/api/connections/${created.connectionId}`);
    await page.reload();
    await expect(row).toBeVisible();
  } finally {
    await request.delete(`/api/connections/${created.connectionId}`);
    await request.delete(`/api/connection-accounts/${created.account.id}`);
  }
});

/** Opens the model screen ("Add model") of a new account that points at the custom server. */
async function openCustomSetup(page: Page, request: APIRequestContext, baseUrl: string) {
  const { account } = (await (
    await request.post("/api/connection-accounts", {
      data: { provider: "custom", name: "E2E setup", baseUrl, model: "local/seed" },
    })
  ).json()) as { account: { id: string } };
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript((appVersion) => {
    localStorage.setItem("marinara:whats-new:seen-version", appVersion);
  }, APP_VERSION);
  await page.goto("/");
  await page.evaluate(async (accountId) => {
    const { openAddModels } = await import("/src/lib/add-connection.ts" as string);
    openAddModels({ accountId });
  }, account.id);
  const dialog = page.getByRole("dialog", { name: "Add models to E2E setup", exact: true });
  await expect(dialog.locator('[data-model-id="local/alpha"]')).toBeVisible();
  return dialog;
}

/** Deletes the Models, then the Connections, the test made, and gives the Main and Agents defaults back. */
async function removeAdded(request: APIRequestContext, before: Row[]) {
  const known = new Set(before.map((row) => row.id));
  const accountsBefore = new Set(before.map((row) => row.accountId));
  const rows = (await (await request.get("/api/connections")).json()) as Row[];
  const added = rows.filter((row) => !known.has(row.id));
  for (const row of added) await request.delete(`/api/connections/${row.id}`).catch(() => undefined);
  for (const accountId of new Set(added.map((row) => row.accountId)))
    if (accountId && !accountsBefore.has(accountId))
      await request.delete(`/api/connection-accounts/${accountId}`).catch(() => undefined);
  const main = before.find((row) => isTrue(row.isDefault));
  const agents = before.find((row) => isTrue(row.defaultForAgents));
  if (main) await request.patch(`/api/connections/${main.id}`, { data: { isDefault: true } });
  if (agents) await request.patch(`/api/connections/${agents.id}`, { data: { defaultForAgents: true } });
}

const getRows = async (request: APIRequestContext) =>
  (await (await request.get("/api/connections")).json()) as Array<Row & { model?: string }>;

/** Gives the server a Main model when it has none, so Main shows as the quiet "Set as Main" link. Returns a cleanup. */
async function ensureMain(request: APIRequestContext) {
  if ((await getRows(request)).some((row) => isTrue(row.isDefault))) return async () => undefined;
  const created = await request.post("/api/connections", {
    data: { name: "E2E Main", provider: "custom", baseUrl: "http://127.0.0.1:9/v1", apiKey: "", model: "e2e-main" },
  });
  expect(created.ok()).toBeTruthy();
  const { id, accountId } = (await created.json()) as { id: string; accountId?: string | null };
  expect((await request.patch(`/api/connections/${id}`, { data: { isDefault: true } })).ok()).toBeTruthy();
  return async () => {
    await request.delete(`/api/connections/${id}`).catch(() => undefined);
    if (accountId) await request.delete(`/api/connection-accounts/${accountId}`).catch(() => undefined);
  };
}

for (const dismiss of ["Escape", "the close button"] as const) {
  test(`closing the model screen with ${dismiss} saves neither Main nor a new model as Main`, async ({
    page,
    request,
  }) => {
    const provider = await startProvider();
    const dropMain = await ensureMain(request);
    const before = await getRows(request);
    try {
      const dialog = await openCustomSetup(page, request, provider.baseUrl);
      await dialog.locator('[data-model-id="local/alpha"] [data-model-option]').click();
      // The shared server has a Main model, so Main is a quiet link that acts only when pressed.
      await expect(dialog.locator("[data-add-connection-set-main]")).toBeVisible();

      // Closing is blocked while the added model saves; a key press does not wait the way a click does.
      const close = dialog.getByRole("button", { name: "Close Add models to E2E setup", exact: true });
      await expect(close).toBeEnabled();
      if (dismiss === "Escape") await page.keyboard.press("Escape");
      else await close.click();
      await expect(dialog).toHaveCount(0);

      // The added model stays, but only Done or Set as Main changes Main.
      const after = await getRows(request);
      const added = after.filter((row) => !before.some((old) => old.id === row.id) && row.model === "local/alpha");
      expect(added).toHaveLength(1);
      expect(isTrue(added[0]!.isDefault)).toBe(false);
      expect(after.find((row) => isTrue(row.isDefault))?.id).toBe(before.find((row) => isTrue(row.isDefault))?.id);
    } finally {
      await removeAdded(request, before);
      await dropMain();
      await provider.close();
    }
  });
}

test("a failed Set as Main keeps the model screen open, and the next try works @desktop-only", async ({
  page,
  request,
}) => {
  const provider = await startProvider();
  const dropMain = await ensureMain(request);
  const before = await getRows(request);
  try {
    const dialog = await openCustomSetup(page, request, provider.baseUrl);
    await dialog.locator('[data-model-id="local/alpha"] [data-model-option]').click();
    const setMain = dialog.locator("[data-add-connection-set-main]");
    await expect(setMain).toBeVisible();

    await page.route("**/api/connections/*", (route) =>
      route.request().method() === "PATCH"
        ? route.fulfill({ status: 500, json: { error: "E2E refused" } })
        : route.fallback(),
    );
    await setMain.click();
    await expect(page.getByText(/Couldn't make it the default/)).toBeVisible();
    await expect(dialog.locator('[data-model-id="local/alpha"]')).toBeVisible();
    await expect(setMain).toBeEnabled();

    await page.unroute("**/api/connections/*");
    await setMain.click();
    await expect(dialog.getByText("Alpha is already your Main model.")).toBeVisible();
    await dialog.getByRole("button", { name: "Done", exact: true }).click();
    await expect(dialog).toHaveCount(0);

    const added = (await getRows(request)).filter(
      (row) => !before.some((old) => old.id === row.id) && row.model === "local/alpha",
    );
    expect(added.map((row) => [row.model, isTrue(row.isDefault)])).toEqual([["local/alpha", true]]);
  } finally {
    await removeAdded(request, before);
    await dropMain();
    await provider.close();
  }
});

test("unstarring the first model after starring a second keeps the model screen open; unstarring both and closing removes the new Connection", async ({
  page,
  request,
}) => {
  const provider = await startProvider();
  const before = await getRows(request);
  const accountIds = async () =>
    ((await (await request.get("/api/connection-accounts")).json()) as Array<{ id: string }>)
      .map((account) => account.id)
      .sort();
  const accountsBefore = await accountIds();
  const addedModels = async () =>
    (await getRows(request)).filter((row) => !before.some((old) => old.id === row.id)).map((row) => row.model);
  try {
    // A first run: the gate opens the Add window, and Connect goes on to the model screen.
    await hideExisting(page, request);
    await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
    await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
    await page.addInitScript((appVersion) => {
      localStorage.setItem("marinara:whats-new:seen-version", appVersion);
      localStorage.removeItem("marinara-active-chat-id");
    }, APP_VERSION);
    await page.goto("/");
    await page.evaluate(async () => {
      const { useChatStore } = await import("/src/stores/chat.store.ts" as string);
      useChatStore.getState().setPendingNewChatMode("conversation");
    });
    // The window is retitled "Add models to …" once a pick takes the model screen's back step away.
    const dialog = page.getByRole("dialog", { name: /^(New connection|Add models to )/ });
    await dialog.locator('[data-add-connection-service="custom"]').click();
    await dialog.getByLabel("Server address", { exact: true }).fill(provider.baseUrl);
    await dialog.locator("[data-add-connection-connect]").click();
    await expect(dialog.locator('[data-add-connection-step="3"]')).toBeVisible();
    // Alpha takes the new Connection's own Model; Beta gets a Model of its own.
    await dialog.locator('[data-model-id="local/alpha"] [data-model-option]').click();
    const alphaStar = dialog.locator('[data-model-id="local/alpha"] [data-model-star]');
    // A tap while Alpha still saves is ignored, so wait for its star.
    await expect(alphaStar).toHaveAttribute("aria-pressed", "true");
    const betaStar = dialog.locator('[data-model-id="local/beta"] [data-model-star]');
    await betaStar.click();
    await expect(betaStar).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByText("2 models added")).toBeVisible();

    // Taking Alpha's star off removes the Model the screen was opened on.
    await alphaStar.click();
    await expect(alphaStar).toHaveAttribute("aria-pressed", "false");
    await expect.poll(addedModels, { timeout: 15_000 }).toEqual(["local/beta"]);

    // The list stays on screen with Beta still starred, and the setup can go on.
    await expect(dialog.locator('[data-add-connection-step="3"]')).toBeVisible();
    await expect(betaStar).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByText("1 model added")).toBeVisible();

    // Beta goes too: nothing is added, so closing throws the new Connection away, even though the Model the
    // screen was opened on is already gone.
    await betaStar.click();
    await expect(betaStar).toHaveAttribute("aria-pressed", "false");
    await expect.poll(addedModels, { timeout: 15_000 }).toEqual(["local/beta"]);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect.poll(accountIds).toEqual(accountsBefore);
    expect(await addedModels()).toEqual([]);
  } finally {
    await removeAdded(request, before);
    await provider.close();
  }
});

/** Opens the app with the Add window closed and the panels shut. */
async function openApp(page: Page) {
  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(page, { hasCompletedOnboarding: true, sidebarOpen: false, rightPanelOpen: false });
  await page.addInitScript((appVersion) => {
    localStorage.setItem("marinara:whats-new:seen-version", appVersion);
  }, APP_VERSION);
  await page.goto("/");
}

test("the Add window lists providers by what they give; one search finds a provider by name or word, and no match offers a custom address", async ({
  page,
}) => {
  await openApp(page);
  await page.evaluate(async () => {
    const { openAddConnection } = await import("/src/lib/add-connection.ts" as string);
    openAddConnection();
  });
  const dialog = page.getByRole("dialog", { name: "New connection", exact: true });
  const tile = (id: string) => dialog.locator(`[data-add-connection-service="${id}"]`);

  // Before typing: one provider list, with type chips for what each one gives.
  const chips = dialog.getByRole("group", { name: "Filter services by kind" });
  await expect(chips.getByRole("button", { name: "All", exact: true })).toHaveAttribute("aria-pressed", "true");
  await chips.getByRole("button", { name: "Text", exact: true }).click();
  await expect(tile("openrouter")).toBeVisible();
  await expect(tile("anthropic")).toBeVisible();

  await chips.getByRole("button", { name: "All", exact: true }).click();
  const search = dialog.getByRole("searchbox");
  await search.fill("anthropic");
  await expect(tile("anthropic")).toBeVisible();
  await expect(tile("openrouter")).toHaveCount(0);

  // A word that is not in the name still finds it (Codex is the ChatGPT sign-in).
  await search.fill("codex");
  await expect(tile("openai_chatgpt")).toBeVisible();

  // AI Horde and BeaverNet are online OpenAI-compatible services: their tiles fill in the address, and AI Horde its
  // anonymous key, whose note goes away once the user pastes a key of their own.
  await page.route("**/api/connections/check", (route) => route.fulfill({ json: { supported: false } }));
  await search.fill("stable horde");
  await expect(tile("aihorde")).toContainText("Free models");
  await tile("aihorde").click();
  const key = dialog.getByLabel("API key", { exact: true });
  await expect(key).toHaveValue("0000000000");
  await expect(dialog.getByText(/The anonymous key is filled in/)).toBeVisible();
  await expect(dialog.getByLabel("Address", { exact: true })).toHaveValue("https://oai.aihorde.net/v1");
  await expect(dialog.getByRole("link", { name: /Where do I find my key\?/ })).toHaveAttribute(
    "href",
    "https://aihorde.net/register",
  );
  await key.fill("own-horde-key");
  await expect(dialog.getByText(/The anonymous key is filled in/)).toHaveCount(0);
  await dialog.getByRole("button", { name: "Back", exact: true }).click();
  await search.fill("beaver");
  await tile("beavernet").click();
  await expect(dialog.getByLabel("API key", { exact: true })).toHaveValue("");
  await expect(dialog.getByLabel("Address", { exact: true })).toHaveValue("https://net.beaverai.org/v1");
  await dialog.getByRole("button", { name: "Back", exact: true }).click();

  // No match says so and offers the custom address.
  await search.fill("zzzz");
  await expect(dialog.locator("[data-add-connection-no-match]")).toContainText("zzzz");
  await dialog.getByRole("button", { name: "Use any OpenAI-compatible address", exact: true }).click();
  await expect(dialog.getByLabel("Server address", { exact: true })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("Defaults: a catalog model picked for Main is saved and becomes Main, and Undo gives Main back @desktop-only", async ({
  page,
  request,
}) => {
  const provider = await startProvider();
  const dropMain = await ensureMain(request);
  const before = await getRows(request);
  const previousMain = before.find((row) => isTrue(row.isDefault))!;
  try {
    await request.post("/api/connection-accounts", {
      data: { provider: "custom", name: "E2E catalog", baseUrl: provider.baseUrl, model: "local/seed" },
    });
    await openApp(page);
    await showConnectionsList(page);
    const mainTile = page.locator('[data-defaults-tile="main"]').filter({ visible: true });
    if (!(await mainTile.count()))
      await page.locator('[data-connections-row="defaults"]').filter({ visible: true }).click();
    await mainTile.click();
    // The picker lists the account's catalog; a model nobody saved yet is saved under its account when picked.
    const dialog = page.getByRole("dialog", { name: "Model for Main" });
    await expect(dialog.locator("[data-switcher-search]")).toBeVisible();
    if (await dialog.locator("[data-switcher-back]").isVisible()) await dialog.locator("[data-switcher-back]").click();
    await dialog.locator("[data-switcher-pane]").filter({ hasText: "E2E catalog" }).click();
    await dialog.locator('[data-switcher-entry="local/alpha"]').click();
    await expect(dialog).toHaveCount(0);

    const toast = page.locator("[data-sonner-toast]").filter({ hasText: /Main now uses/ });
    await expect(toast).toBeVisible();
    const mainId = async () => (await getRows(request)).find((row) => isTrue(row.isDefault))?.id;
    const added = async () => (await getRows(request)).find((row) => row.model === "local/alpha")?.id;
    await expect.poll(async () => (await mainId()) === (await added())).toBe(true);

    // Undo acts on the list the panel shows, so let the tile show the new Main first.
    await expect(mainTile).toContainText(/alpha/i);
    await toast.getByRole("button", { name: "Undo", exact: true }).click();
    await expect.poll(mainId).toBe(previousMain.id);
  } finally {
    await removeAdded(request, before);
    await dropMain();
    await provider.close();
  }
});

test("Defaults: a Main pick whose save fails says so, not that Main now uses it (#10474) @desktop-only", async ({
  page,
  request,
}) => {
  const provider = await startProvider();
  const dropMain = await ensureMain(request);
  const before = await getRows(request);
  const previousMain = before.find((row) => isTrue(row.isDefault))!;
  try {
    await request.post("/api/connection-accounts", {
      data: { provider: "custom", name: "E2E catalog", baseUrl: provider.baseUrl, model: "local/seed" },
    });
    // The page's job saves fail; saving the picked model itself, and the test's own requests, still reach the server.
    await page.route("**/api/connections/*", (route) =>
      route.request().method() === "PATCH" ? route.fulfill({ status: 500, json: { error: "boom" } }) : route.continue(),
    );
    await openApp(page);
    await openJobsPage(page);
    await page.locator('[data-defaults-tile="main"]').filter({ visible: true }).click();
    const dialog = page.getByRole("dialog", { name: "Model for Main" });
    await expect(dialog.locator("[data-switcher-search]")).toBeVisible();
    if (await dialog.locator("[data-switcher-back]").isVisible()) await dialog.locator("[data-switcher-back]").click();
    await dialog.locator("[data-switcher-pane]").filter({ hasText: "E2E catalog" }).click();
    await dialog.locator('[data-switcher-entry="local/alpha"]').click();

    await expect(page.locator("[data-sonner-toast]").filter({ hasText: "Could not save." })).toBeVisible();
    // Counted once: an absence check that retries would only wait for an 8-second toast to expire.
    expect(
      await page
        .locator("[data-sonner-toast]")
        .filter({ hasText: /Main now uses/ })
        .count(),
    ).toBe(0);
    expect((await getRows(request)).find((row) => isTrue(row.isDefault))?.id).toBe(previousMain.id);
  } finally {
    await removeAdded(request, before);
    await dropMain();
    await provider.close();
  }
});
