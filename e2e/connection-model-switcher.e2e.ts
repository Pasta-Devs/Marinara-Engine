// #7098: the input-box Connections menu shows the chosen connection's models. Lists are saved on the
// connection, so reopening (even after a reload) does not ask the provider again; Refresh does. Models
// can be starred, typed by ID, and changed from Chat Settings → Connection too.
// Connections redesign (decisions 25/26): a catalog pick in the menu applies to this chat only and saves no Model;
// it never edits a saved Model. The toast offers Undo and "Make it my Main model"; Recent lists this chat's last
// two choices; the star saves a model and keeps it on top (decision 27); "Use default" follows the Main model again.
// Chat Settings → Connection works the same way.
import { expect, test, type APIRequestContext, type Locator, type Page, type TestInfo } from "@playwright/test";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { waitForPickerWindow } from "./character-picker.js";
import { ONE_THEME, seedUIState } from "./ui-state-fixture.js";
import {
  chatSettingsModelChooser,
  closeChatSettings,
  openChatSettings,
  waitForChatSettingsModelChooser,
} from "./chat-settings-tools.js";
import { acquireMariThreadLock, releaseMariThreadLock } from "./mari-thread-lock.js";
import { hideExistingItems, openJobSettings } from "./connections-panel.js";

const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

type CatalogModel = { id: string; name: string; context_length?: number; max_completion_tokens?: number };
const CATALOG: CatalogModel[] = [
  { id: "vendor/alpha", name: "Alpha", context_length: 64_000 },
  { id: "vendor/beta", name: "Beta", context_length: 96_000 },
  { id: "vendor/gamma", name: "Gamma", context_length: 200_000, max_completion_tokens: 8_192 },
  { id: "vendor/kappa", name: "Kappa" },
  ...Array.from({ length: 21 }, (_, index) => ({ id: `filler/model-${index}`, name: `Filler ${index}` })),
];

/** A stand-in provider whose /models calls are counted. */
async function startProvider() {
  const state = { calls: 0, catalog: [...CATALOG] };
  const server = createServer((req, res) => {
    if (req.url === "/v1/models") {
      state.calls++;
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ data: state.catalog }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing provider port");
  return {
    state,
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function setup(
  page: Page,
  request: APIRequestContext,
  testInfo: TestInfo,
  theme: "dark" | "light",
  ui: Record<string, unknown> = {},
  seedMode: "replace" | "if-missing" = "replace",
) {
  // The page sees only this test's Models and accounts: the shared server keeps other specs' ones, and a run that
  // timed out before its cleanup keeps its starred models, which would open the menu on Starred. A test running at
  // the same time (another worker, --repeat-each) adds its own while this one runs, so the lists keep only this
  // test's accounts and the Models under them; picks add Models there too.
  const ownRows = new Set<string>();
  const ownAccounts = new Set<string>();
  await hideExistingItems(
    page,
    request,
    "/api/connections",
    (row) => ownRows.has(row.id) || (typeof row.accountId === "string" && ownAccounts.has(row.accountId)),
  );
  await hideExistingItems(page, request, "/api/connection-accounts", (account) => ownAccounts.has(account.id));
  const provider = await startProvider();
  const suffix = `${testInfo.project.name} ${theme} ${Date.now()}`;
  const createConnection = async (name: string, model: string, baseUrl = provider.baseUrl, apiKey = "") => {
    const response = await request.post("/api/connections", {
      // A separate embedding model shows that a model pick leaves the connection's other models alone.
      data: {
        name,
        provider: "custom",
        baseUrl,
        apiKey,
        ...(model ? { model } : {}),
        maxContext: 8_000,
        embeddingModel: "fixture-embedding",
      },
    });
    expect(response.ok()).toBeTruthy();
    return (await response.json()) as { id: string };
  };
  const main = await createConnection(`Router ${suffix}`, "vendor/alpha");
  // Another key for the same server: a different key makes it a Connection of its own.
  const other = await createConnection(`Backup ${suffix}`, "vendor/kappa", provider.baseUrl, "fixture-other-key");
  // A custom endpoint whose model list cannot be read (its /models answers 404).
  const broken = await createConnection(`Offline ${suffix}`, "offline/unlisted", `${provider.baseUrl}/offline`);
  for (const row of await connectionRows(request)) {
    if (![main.id, other.id, broken.id].includes(row.id as string)) continue;
    ownRows.add(row.id as string);
    if (typeof row.accountId === "string") ownAccounts.add(row.accountId);
  }
  const chatResponse = await request.post("/api/chats", {
    data: { name: `Model switcher ${suffix}`, mode: "roleplay", characterIds: [] },
  });
  expect(chatResponse.ok()).toBeTruthy();
  const chat = (await chatResponse.json()) as { id: string };
  expect((await request.patch(`/api/chats/${chat.id}`, { data: { connectionId: main.id } })).ok()).toBeTruthy();

  await page.route("**/api/app-settings/ui", (route) => route.fulfill({ json: { value: "" } }));
  await seedUIState(
    page,
    {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      theme,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
      chatSettingsExpandedSections: { connection: true },
      ...ui,
    },
    seedMode,
  );
  await page.addInitScript(
    ({ chatId, version }) => {
      localStorage.setItem("marinara:whats-new:seen-version", version);
      localStorage.setItem("marinara-active-chat-id", chatId);
    },
    { chatId: chat.id, version: APP_VERSION },
  );
  const cleanup = async () => {
    await request.delete(`/api/chats/${chat.id}`);
    // Picks add Models under these Connections; remove them all, then the Connections.
    const rows = (await (await request.get("/api/connections")).json()) as Array<{ id: string; accountId?: string }>;
    const accountIds = new Set(
      rows.filter((row) => [main.id, other.id, broken.id].includes(row.id)).map((row) => row.accountId),
    );
    for (const row of rows) {
      if (row.accountId && accountIds.has(row.accountId)) await request.delete(`/api/connections/${row.id}`);
    }
    for (const accountId of accountIds) if (accountId) await request.delete(`/api/connection-accounts/${accountId}`);
    await provider.close();
  };
  return { provider, main, other, broken, chat, cleanup, suffix };
}

async function connectionRows(request: APIRequestContext) {
  return (await (await request.get("/api/connections")).json()) as Array<Record<string, unknown>>;
}

async function connectionRow(request: APIRequestContext, id: string) {
  return (await connectionRows(request)).find((row) => row.id === id) ?? null;
}

/** The saved Models of one Connection. */
async function accountRows(request: APIRequestContext, accountId: unknown) {
  return (await connectionRows(request)).filter((row) => row.accountId === accountId);
}

/** What the chat runs: its Model, and its per-chat catalog pick when it has one (decision 26). */
async function chatState(request: APIRequestContext, chatId: string) {
  const chat = (await (await request.get(`/api/chats/${chatId}`)).json()) as {
    connectionId?: string | null;
    metadata?: unknown;
  };
  const metadata = (typeof chat.metadata === "string" ? JSON.parse(chat.metadata || "{}") : (chat.metadata ?? {})) as {
    modelOverride?: Record<string, unknown> | null;
  };
  const override = metadata.modelOverride?.connectionId === chat.connectionId ? metadata.modelOverride : null;
  const row = chat.connectionId ? await connectionRow(request, chat.connectionId) : null;
  const model = (override?.model ?? row?.model ?? null) as string | null;
  return { connectionId: chat.connectionId ?? null, override, row, model };
}

const isPhone = (testInfo: TestInfo) => testInfo.project.name.includes("mobile");

async function openMenu(page: Page, testInfo: TestInfo): Promise<Locator> {
  const phone = isPhone(testInfo);
  await page.getByRole("button", { name: phone ? "Quick Switcher" : /^Model:/, exact: phone }).click();
  const menu = page.locator(phone ? "[data-quick-switcher-mobile-menu]" : "[data-quick-connection-menu]");
  await waitForPickerWindow(page.getByRole("dialog", { name: "Quick Switcher", exact: true }).or(menu).first());
  await expect(menu).toBeVisible();
  return menu;
}

/**
 * Every host shows accounts on the left and the chosen account's models on the right. A phone
 * shows one pane at a time and opens on the models, so Back leads to the accounts first.
 */
async function showModels(menu: Locator, testInfo: TestInfo, groupKey: string): Promise<Locator> {
  await expect(menu.locator("[data-switcher-search]")).toBeVisible();
  const back = menu.locator("[data-switcher-back]");
  if (await back.isVisible()) await back.click();
  await menu.locator(`[data-switcher-pane="${groupKey}"]`).click();
  const picker = menu.locator("[data-switcher-pane-models]");
  await expect(picker).toBeVisible();
  return picker;
}

const modelScreen = (page: Page) => page.locator("[data-quick-connection-menu], [data-quick-switcher-mobile-menu]");

const openModels = async (page: Page, testInfo: TestInfo, groupKey: string) =>
  showModels(await openMenu(page, testInfo), testInfo, groupKey);

async function closeMenu(page: Page) {
  const search = modelScreen(page).locator("[data-switcher-search]");
  if (await search.count()) await search.fill("");
  // Escape steps back from a phone's model pane first, then closes.
  for (let i = 0; i < 3 && (await modelScreen(page).count()); i++) await page.keyboard.press("Escape");
  await expect(modelScreen(page)).toHaveCount(0);
}

async function showNow(menu: Locator) {
  await expect(menu.locator("[data-switcher-search]")).toBeVisible();
  const back = menu.locator("[data-switcher-back]");
  if (await back.isVisible()) await back.click();
}

// A folded list keeps the account's saved Models in view under Saved; these tests read them with the rest.
const modelRow = (picker: Locator, section: "starred" | "all", id: string) =>
  picker.locator(
    section === "all"
      ? `:is([data-switcher-section="all"], [data-switcher-section="saved"]) [data-switcher-model="${id}"]`
      : `[data-switcher-section="${section}"] [data-switcher-model="${id}"]`,
  );

async function expectNoHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function capture(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path, animations: "disabled" });
  await testInfo.attach(name, { path, contentType: "image/png" });
}

// These tests read an account's whole model list. A long list below models of yours starts folded behind
// "Browse all N models" (covered in connections-quick-wins.e2e.ts), so it is opened whenever it shows folded.
test.beforeEach(async ({ page }) => {
  await page.addLocatorHandler(
    page.locator('[data-switcher-browse][aria-expanded="false"]').first(),
    async (browse) => {
      // It shows while a phone's sheet still slides up.
      const sheet = page.locator(".mari-modal-panel").filter({ has: page.locator("[data-switcher-browse]") });
      if (await sheet.count()) await expect(sheet).toHaveCSS("transform", "none");
      await browse.click();
    },
  );
});

test("quick picker lists scroll in chat and Professor Mari", async ({ page, request }, testInfo) => {
  await acquireMariThreadLock();
  let fixture: Awaited<ReturnType<typeof setup>> | undefined;
  const personas: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  try {
    fixture = await setup(page, request, testInfo, "dark");
    fixture.provider.state.catalog = Array.from({ length: 40 }, (_, index) => ({
      id: `scroll/model-${index}`,
      name: `Scroll model ${index}`,
    }));
    const accountId = (await connectionRow(request, fixture.main.id))!.accountId as string;
    const scrollRows: string[] = [];
    for (let index = 0; index < 18; index++) {
      const response = await request.post(`/api/connections/${fixture.main.id}/duplicate`);
      expect(response.ok()).toBeTruthy();
      const duplicate = (await response.json()) as { id: string; accountId: string };
      scrollRows.push(duplicate.id);
      expect(duplicate.accountId).toBe(accountId);
      const model = `scroll/model-${index}`;
      expect((await request.patch(`/api/connections/${duplicate.id}`, { data: { model } })).ok()).toBeTruthy();
      expect((await connectionRow(request, duplicate.id))?.model).toBe(model);
      const persona = await request.post("/api/characters/personas", { data: { name: `Scroll persona ${index}` } });
      expect(persona.ok()).toBeTruthy();
      personas.push((await persona.json()).id);
    }
    const mariConnectionId = fixture.main.id;
    await page.route("**/api/app-settings/feature-model-connections", (route) =>
      route.fulfill({ json: { mariConnectionId } }),
    );
    await page.goto("/");
    await expect(page.locator("[data-chat-composer]").first()).toBeVisible();
    const assertScroll = async (list: Locator, name: string) => {
      await expect(list).toBeVisible();
      await expect(list).toHaveCSS("overflow-y", "auto");
      const dimensions = await list.evaluate((element) => ({
        height: element.clientHeight,
        content: element.scrollHeight,
      }));
      expect(dimensions.height).toBeGreaterThan(40);
      expect(dimensions.content).toBeGreaterThan(dimensions.height);
      await list.evaluate((element) => element.scrollTo({ top: element.scrollHeight, behavior: "instant" }));
      await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
      const bounds = (await list.boundingBox())!;
      expect(bounds.y).toBeGreaterThanOrEqual(0);
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(page.viewportSize()!.height + 1);
      await capture(page, testInfo, name);
    };
    const menu = await openMenu(page, testInfo);
    const scrollRowSelector = scrollRows.map((id) => `[data-switcher-entry="${id}"]`).join(", ");
    const catalog = await showModels(menu, testInfo, accountId);
    await expect(catalog.locator(scrollRowSelector)).toHaveCount(18);
    await assertScroll(catalog.locator("[data-connection-switcher-scroll]"), "chat-catalog-scrolled");
    await closeMenu(page);
    if (isPhone(testInfo)) {
      const phoneMenu = await openMenu(page, testInfo);
      await phoneMenu.getByRole("button", { name: "Personas", exact: true }).click();
      await assertScroll(phoneMenu.locator("div.overflow-y-auto:visible"), "chat-personas-scrolled");
      await closeMenu(page);
    }
    const mariShortcut = await page.evaluate(async () => {
      const { isApplePlatform } = await import("/src/lib/command-center.ts" as string);
      return isApplePlatform() ? "Meta+j" : "Control+j";
    });
    await page.keyboard.press(mariShortcut);
    const mariPane = page.locator('[data-component="GlobalOmnibar.Mari"]');
    await expect(mariPane).toBeVisible();
    await mariPane.locator(".mari-workspace-composer__connection").click();
    // Phone mode renders the picker in Modal's body portal, outside the Mari pane.
    const mari = page.locator(".mari-connection-picker").last();
    await expect(mari).toBeVisible();
    if (isPhone(testInfo))
      await waitForPickerWindow(page.getByRole("dialog", { name: "Model for Prof. Mari", exact: true }));
    const mariCatalog = await showModels(mari, testInfo, accountId);
    await expect(mariCatalog.locator(scrollRowSelector)).toHaveCount(18);
    await assertScroll(mariCatalog.locator("[data-connection-switcher-scroll]"), "mari-catalog-scrolled");
    expect(errors).toEqual([]);
  } finally {
    try {
      for (const id of personas) await request.delete(`/api/characters/personas/${id}`).catch(() => undefined);
      await fixture?.cleanup().catch(() => undefined);
    } finally {
      releaseMariThreadLock();
    }
  }
});

test("provider model rows retain upstream routing details", async ({ page, request }, testInfo) => {
  const { provider, main, cleanup } = await setup(page, request, testInfo, "dark");
  provider.state.catalog.push({ id: "nanogpt/vendor/routed", name: "Routed model" });
  try {
    const account = (await connectionRow(request, main.id))!.accountId as string;
    await page.goto("/");
    await expect(page.locator("[data-chat-composer]").first()).toBeVisible();
    const picker = await openModels(page, testInfo, account);
    const routed = modelRow(picker, "all", "nanogpt/vendor/routed");
    await expect(routed).toContainText("via NanoGPT");
    await expect(routed).toHaveAccessibleName(/via NanoGPT/);
    await expect(routed.locator("[data-model-route]")).toHaveText("nanogpt/vendor/routed");
    await expect(routed).toHaveAccessibleName(/nanogpt\/vendor\/routed/);
    await expect(modelRow(picker, "all", "vendor/alpha").locator("[data-model-route]")).toHaveCount(0);
    await expect(modelRow(picker, "all", "vendor/alpha")).not.toContainText("via ");
    await routed.scrollIntoViewIfNeeded();
    await expectNoHorizontalScroll(page);
    await capture(page, testInfo, "provider-upstream-details");
    // The phone's sheet is not a menu surface.
    if (isPhone(testInfo)) return;
    // Under a theme that sets the text color of its windows, the route line takes the menu's gray, not the app's.
    await page.addStyleTag({
      content: ":root { --mari-window-bg: rgb(245 245 245); --mari-window-text: #111111; }",
    });
    const [route, gray] = await routed.locator("[data-model-route]").evaluate((line) => {
      const sample = line.appendChild(document.createElement("i"));
      sample.style.color = "var(--muted-foreground)";
      const colors = [getComputedStyle(line).color, getComputedStyle(sample).color];
      sample.remove();
      return colors;
    });
    expect(route).toBe(gray);
  } finally {
    await cleanup();
  }
});

test("Main's settings turn off the message after a chat's model pick (#10474)", async ({ page, request }, testInfo) => {
  // "if-missing": the reload below keeps the switch as the page saved it instead of seeding it again.
  const { main, chat, cleanup } = await setup(page, request, testInfo, "dark", {}, "if-missing");
  const notice = page.locator("[data-sonner-toast]").filter({ hasText: "This chat now uses" });
  try {
    const account = (await connectionRow(request, main.id))!.accountId as string;
    await page.goto("/");
    await expect(page.locator("[data-chat-composer]").first()).toBeVisible();
    const settings = await openJobSettings(page, "main");
    const toggle = settings.getByRole("switch", { name: /^Show model switch notice/ });
    await expect(toggle).toBeChecked();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await capture(page, testInfo, "main-settings-pick-message-off");

    // The page comes back with the panel closed; the switch stays off.
    await page.addInitScript(() => {
      const key = Object.keys(localStorage).find((name) => localStorage.getItem(name)?.includes('"rightPanelOpen"'));
      if (!key) return;
      const saved = JSON.parse(localStorage.getItem(key)!);
      if (saved?.state) saved.state.rightPanelOpen = false;
      localStorage.setItem(key, JSON.stringify(saved));
    });
    await page.goto("/");
    await expect(page.locator("[data-chat-composer]").first()).toBeVisible();
    const picker = await openModels(page, testInfo, account);
    await modelRow(picker, "all", "vendor/gamma").click();
    await expect(page.locator("[data-quick-connection-menu], [data-quick-switcher-mobile-menu]")).toHaveCount(0);
    await expect.poll(async () => (await chatState(request, chat.id)).model).toBe("vendor/gamma");
    // The pick is done and shows as current, with no message about it.
    const menu = await openMenu(page, testInfo);
    await expect(menu.locator('[data-switcher-section="now"]')).toContainText("Gamma");
    // Counted once: an absence check that retries would only wait for an 8-second toast to expire.
    expect(await notice.count()).toBe(0);
  } finally {
    await cleanup();
  }
});

test("the Connections menu lists, stars, picks, refreshes and types models without refetching (#7098)", async ({
  page,
  request,
}, testInfo) => {
  const { provider, main, other, broken, chat, cleanup } = await setup(page, request, testInfo, "dark");
  const chatModel = async () => (await chatState(request, chat.id)).model;
  const mainAccount = (await connectionRow(request, main.id))!.accountId as string;
  const otherAccount = ((await connectionRow(request, other.id))!.accountId as string) ?? other.id;
  const brokenGroup = ((await connectionRow(request, broken.id))!.accountId as string) ?? broken.id;
  const menuGone = () =>
    expect(page.locator("[data-quick-connection-menu], [data-quick-switcher-mobile-menu]")).toHaveCount(0);
  try {
    await page.goto("/");
    await expect(page.locator("[data-chat-composer]").first()).toBeVisible();

    // The first look fetches the list once and saves it on the connection.
    let menu = await openMenu(page, testInfo);
    // Nothing is starred yet, so the menu opens on the current model's account; a phone hides the
    // Now strip while it shows one pane.
    await expect(menu.locator('[data-switcher-section="now"]')).toHaveCount(1);
    await expect(menu.locator(`[data-switcher-pane="${mainAccount}"]`)).toHaveAttribute("aria-pressed", "true");
    await expect(menu.locator(`[data-switcher-pane="${otherAccount}"]`)).toHaveCount(1);
    let picker = await showModels(menu, testInfo, mainAccount);
    await expect(picker).toContainText("All models");
    // The current model's mark follows the app accent like the sibling panels' marks (#9053), not connection blue.
    // Since #10473 the mark is the row's accent bar, not a check. Read in one frame, because the accent may pulse.
    const currentRow = modelRow(picker, "all", "vendor/alpha");
    await expect(currentRow.locator("svg.lucide-check")).toHaveCount(0);
    const [barColor, accentColor] = await currentRow.evaluate((row) => {
      const box = row.closest(".mari-connection-model")!;
      const probe = document.createElement("span");
      probe.style.backgroundColor = "var(--marinara-chat-chrome-accent)";
      box.append(probe);
      const colors = [getComputedStyle(box, "::before").backgroundColor, getComputedStyle(probe).backgroundColor];
      probe.remove();
      return colors;
    });
    expect(barColor).toBe(accentColor);
    expect(barColor).not.toBe("rgb(56, 189, 248)");
    await expect(modelRow(picker, "all", "vendor/gamma")).toBeVisible();
    await expect(modelRow(picker, "all", "vendor/alpha")).toHaveAttribute("aria-current", "true");
    await expect(picker).not.toContainText("Applies to this chat");
    await expect(
      page.getByRole("dialog", { name: isPhone(testInfo) ? "Quick Switcher" : "Model for this chat", exact: true }),
    ).toBeVisible();
    // One saved list per Connection (Main and Other each load theirs once, for the cost facts); nothing re-asks later.
    expect(provider.state.calls).toBe(2);

    if (isPhone(testInfo)) {
      await expectNoHorizontalScroll(page);
      const sheetBox = (await modelScreen(page).boundingBox())!;
      expect(sheetBox.x).toBeGreaterThanOrEqual(0);
      expect(sheetBox.x + sheetBox.width).toBeLessThanOrEqual(page.viewportSize()!.width);
      for (const target of [
        picker.locator("[data-model-refresh]"),
        menu.locator("label:has([data-switcher-search])"),
        modelRow(picker, "all", "vendor/beta"),
        picker.locator('[data-switcher-star="vendor/beta"]'),
      ]) {
        await expect
          .poll(async () => (await target.boundingBox())?.height ?? 0, { message: `${target} touch target height` })
          .toBeGreaterThanOrEqual(44);
      }
      // Escape returns from the models to the account list; each account is a full-size target.
      await menu.locator("[data-switcher-search]").focus();
      await page.keyboard.press("Escape");
      await expect(picker).toBeHidden();
      for (const target of [menu.locator(`[data-switcher-pane="${mainAccount}"]`)]) {
        await expect(target).toBeVisible();
        expect((await target.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      picker = await showModels(menu, testInfo, mainAccount);
      await expect(modelRow(picker, "all", "vendor/beta")).toBeVisible();
    }

    // Starring moves a model into Starred; the star names its model, and it saves the model.
    await picker.getByRole("button", { name: "Star Beta", exact: true }).click();
    await expect(modelRow(picker, "starred", "vendor/beta")).toBeVisible();
    await expect(modelRow(picker, "all", "vendor/beta")).toHaveCount(0);
    await expect(picker.getByRole("button", { name: "Star Beta", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(picker.getByRole("button", { name: "Star Beta", exact: true })).toHaveAttribute(
      "title",
      "Unstar Beta",
    );
    await expect.poll(async () => (await connectionRow(request, main.id))?.pinnedModels).toBe('["vendor/beta"]');
    await expect
      .poll(async () => (await accountRows(request, mainAccount)).find((row) => row.model === "vendor/beta")?.name)
      .toBe("Beta");
    await capture(page, testInfo, isPhone(testInfo) ? "mobile-models-step-dark" : "desktop-models-menu-dark");

    // The star and the saved list survive a reload without asking the provider again.
    await page.reload();
    await expect(page.locator("[data-chat-composer]").first()).toBeVisible();
    picker = await openModels(page, testInfo, mainAccount);
    await expect(modelRow(picker, "starred", "vendor/beta")).toBeVisible();
    await expect(modelRow(picker, "all", "vendor/gamma")).toBeVisible();
    expect(provider.state.calls).toBe(2);

    // A catalog pick applies to this chat only: the chat keeps its Model and runs Gamma on it with the catalog's
    // context size and output limit. No Model is saved and the saved one does not change.
    const beforePick = (await connectionRow(request, main.id))!;
    const savedCount = (await accountRows(request, mainAccount)).length;
    await modelRow(picker, "all", "vendor/gamma").click();
    await menuGone();
    await expect.poll(chatModel).toBe("vendor/gamma");
    const picked = await chatState(request, chat.id);
    expect({ connectionId: picked.connectionId, override: picked.override }).toEqual({
      connectionId: main.id,
      override: {
        connectionId: main.id,
        model: "vendor/gamma",
        name: "Gamma",
        maxContext: 200_000,
        maxTokensOverride: 8_192,
      },
    });
    expect((await accountRows(request, mainAccount)).length).toBe(savedCount);
    expect(await connectionRow(request, main.id)).toEqual(beforePick);
    // The toast offers Undo and "Make it my Main model"; Undo puts the chat back.
    const toast = page.locator("[data-sonner-toast]").filter({ hasText: "This chat now uses Gamma" });
    await expect(toast.getByRole("button", { name: "Make it my Main model" })).toBeVisible();
    await toast.getByRole("button", { name: "Undo" }).click();
    await expect.poll(chatModel).toBe("vendor/alpha");
    expect((await chatState(request, chat.id)).override).toBeNull();

    picker = await openModels(page, testInfo, mainAccount);
    await modelRow(picker, "all", "vendor/gamma").click();
    await menuGone();
    await expect.poll(chatModel).toBe("vendor/gamma");
    // The pick shows as current, in the open group ("This chat only") and in the catalog.
    menu = await openMenu(page, testInfo);
    await expect(menu.locator('[data-switcher-section="now"]')).toContainText("Gamma");
    picker = await showModels(menu, testInfo, mainAccount);
    await expect(modelRow(picker, "all", "vendor/gamma")).toHaveAttribute("aria-current", "true");
    expect(provider.state.calls).toBe(2);

    // Refresh asks the provider again and shows what it reports now.
    provider.state.catalog = [...CATALOG, { id: "vendor/delta", name: "Delta" }];
    await picker.locator("[data-model-refresh]").click();
    await expect(modelRow(picker, "all", "vendor/delta")).toBeVisible();
    expect(provider.state.calls).toBe(3);

    // The search covers the open account and offers the typed text as a model ID below the matches.
    let search = modelScreen(page).locator("[data-switcher-search]");
    await search.fill("vendor/");
    await expect(modelScreen(page).locator('[data-switcher-results] [data-switcher-entry="vendor/"]')).toContainText(
      "Use “vendor/”",
    );

    if (!isPhone(testInfo)) {
      // Keys pressed while an input method is composing belong to the composition.
      for (const key of ["Enter", "Escape"]) {
        await search.evaluate((input, key) => {
          input.dispatchEvent(new KeyboardEvent("keydown", { key, isComposing: true, bubbles: true }));
        }, key);
      }
      await expect(modelScreen(page)).toBeVisible();
      expect(await chatModel()).toBe("vendor/gamma");
    }

    // A search with one match picks that model, and focus goes back to the menu button.
    // Enter acts on the highlighted row, and a row under the resting pointer takes the highlight when the list
    // renders under it; move the pointer off the list, then wait for the new results.
    await page.mouse.move(1, 1);
    await search.fill("kapp");
    await expect(
      modelScreen(page).locator("[data-switcher-results]").getByRole("button", { name: "Kappa", exact: true }),
    ).toBeVisible();
    await search.press("Enter");
    await menuGone();
    await expect.poll(chatModel).toBe("vendor/kappa");
    if (!isPhone(testInfo)) {
      await expect(page.getByRole("button", { name: /^Model:/ })).toBeFocused();
    }

    // A model's name, typed in any case, picks that model rather than saving the name as an ID.
    picker = await openModels(page, testInfo, mainAccount);
    search = modelScreen(page).locator("[data-switcher-search]");
    // As above: the account pane's press left the pointer where a phone draws the "Use “gamma”" row.
    await page.mouse.move(1, 1);
    await search.fill("gamma");
    await expect(
      modelScreen(page).locator("[data-switcher-results]").getByRole("button", { name: "Gamma", exact: true }),
    ).toBeVisible();
    await search.press("Enter");
    await menuGone();
    await expect.poll(chatModel).toBe("vendor/gamma");

    // A typed ID that matches nothing can be used with Enter.
    picker = await openModels(page, testInfo, mainAccount);
    search = modelScreen(page).locator("[data-switcher-search]");
    await search.fill("my-org/custom-model");
    await expect(
      modelScreen(page).locator('[data-switcher-results] [data-switcher-entry="my-org/custom-model"]'),
    ).toContainText("Use “my-org/custom-model”");
    await search.press("Enter");
    await menuGone();
    await expect.poll(chatModel).toBe("my-org/custom-model");
    // A typed ID is not in the catalog: the Now strip shows it.
    menu = await openMenu(page, testInfo);
    await expect(menu.locator('[data-switcher-section="now"]')).toContainText("my-org/custom-model");
    expect((await connectionRow(request, main.id))?.model).toBe("vendor/alpha");
    await closeMenu(page);

    // Kappa is one pick away in its account's list.
    picker = await openModels(page, testInfo, mainAccount);
    await modelRow(picker, "all", "vendor/kappa").click();
    await menuGone();
    await expect.poll(chatModel).toBe("vendor/kappa");

    // The star on the chat's catalog pick saves it as a Model, keeps it on top and points the chat at it.
    picker = await openModels(page, testInfo, mainAccount);
    await picker.locator('[data-switcher-star="vendor/kappa"]').first().click();
    await expect.poll(async () => (await chatState(request, chat.id)).override).toBeNull();
    await expect
      .poll(async () => (await connectionRow(request, main.id))?.pinnedModels)
      .toBe('["vendor/beta","vendor/kappa"]');
    const kappa = (await chatState(request, chat.id)).row!;
    expect({ model: kappa.model, name: kappa.name, accountId: kappa.accountId }).toEqual({
      model: "vendor/kappa",
      name: "Kappa",
      accountId: mainAccount,
    });
    await closeMenu(page);

    // Another Connection opens in place; a pick of its own saved model moves the chat to that Model.
    picker = await openModels(page, testInfo, otherAccount);
    await modelRow(picker, "all", "vendor/kappa").click();
    await menuGone();
    await expect.poll(async () => (await chatState(request, chat.id)).connectionId).toBe(other.id);
    expect((await chatState(request, chat.id)).override).toBeNull();
    expect((await connectionRow(request, other.id))?.model).toBe("vendor/kappa");
    expect(provider.state.calls).toBeLessThanOrEqual(3);

    // Any model in two moves: the search finds catalog models of every Connection, and Enter picks it for this chat.
    // The menu reopens on the account it was left in (#10468), which scopes the search, so start from Starred.
    menu = await openMenu(page, testInfo);
    await showNow(menu);
    await menu.locator('[data-switcher-pane="starred"]').click();
    const switcherSearch = menu.locator("[data-switcher-search]");
    await switcherSearch.fill("Delta");
    // Wait for the catalog hit (not just the typed custom-model fallback) before pressing Enter.
    const deltaResult = menu.locator('[data-switcher-results] [data-switcher-model="vendor/delta"]').first();
    await expect(deltaResult).toBeVisible();
    await expect(deltaResult).toContainText("Delta");
    await switcherSearch.press("Enter");
    await menuGone();
    // A phone shows the pick's toast over the top of the sheet, where "Use default" is; close it, as a user would.
    const deltaToast = page.locator("[data-sonner-toast]").filter({ hasText: "This chat now uses Delta" });
    await deltaToast.getByRole("button", { name: "Close toast", exact: true }).click();
    await expect(deltaToast).toHaveCount(0);
    await expect.poll(chatModel).toBe("vendor/delta");
    const delta = await chatState(request, chat.id);
    // Both Connections list Delta now; the first hit runs on one of their Models, and nothing is saved.
    expect([mainAccount, otherAccount]).toContain(delta.row?.accountId);
    expect(delta.override?.model).toBe("vendor/delta");
    for (const account of [mainAccount, otherAccount]) {
      expect((await accountRows(request, account)).some((row) => row.model === "vendor/delta")).toBe(false);
    }

    // "Use default" drops the chat's own pick: the chat follows the Main model again.
    menu = await openMenu(page, testInfo);
    await showNow(menu);
    await menu.locator("[data-switcher-default]").click();
    await menuGone();
    await expect(
      page.locator("[data-sonner-toast]").filter({ hasText: "This chat now follows your Main model" }),
    ).toBeVisible();
    await expect.poll(async () => (await chatState(request, chat.id)).connectionId).toBeNull();
    expect((await chatState(request, chat.id)).override).toBeNull();
    menu = await openMenu(page, testInfo);
    // Following Main shows on the footer's pressed button, and the Now row names the model's job.
    await expect(menu.locator("[data-switcher-default]")).toHaveAttribute("aria-pressed", "true");
    await closeMenu(page);

    // Back to the other Connection's own Model for the settings check below (this drops the catalog pick).
    expect((await request.patch(`/api/chats/${chat.id}`, { data: { connectionId: other.id } })).ok()).toBeTruthy();
    expect((await chatState(request, chat.id)).override).toBeNull();
    await page.reload();
    await expect(page.locator("[data-chat-composer]").first()).toBeVisible();
    const callsBeforeSettings = provider.state.calls;

    // Chat Settings → Connection has the same picker, and a pick there applies to this chat only too.
    const settings = await openChatSettings(page);
    // The first-run tips take a third of the window; the list can only fit once they are dismissed.
    const hideTips = settings.getByRole("button", { name: "Hide these tips for this chat" });
    if (await hideTips.count()) await hideTips.click();
    const field = settings.locator("[data-chat-settings-model-field]");
    await field.scrollIntoViewIfNeeded();
    if (isPhone(testInfo)) {
      expect((await field.locator("button[aria-expanded]").boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await field.locator("button[aria-expanded]").click();
    // Settings uses one field and the same chooser as the composer, with no competing native select.
    await expect(settings.locator('[data-chat-settings-section="connection"] select')).toHaveCount(0);
    const chooser = chatSettingsModelChooser(page);
    await expect(chooser.locator('[data-switcher-section="now"]')).toHaveCount(1);
    await waitForChatSettingsModelChooser(page);
    const settingsPicker = await showModels(chooser, testInfo, otherAccount);
    await expect(settingsPicker).not.toContainText("Model changes are saved to this connection.");
    if (isPhone(testInfo)) {
      // On a phone the chooser has the screen, so several models show at once (#11357): rows whose middle is in sight.
      await expect
        .poll(() =>
          settingsPicker.locator("[data-switcher-row]").evaluateAll(
            (rows) =>
              rows.filter((row) => {
                const box = row.getBoundingClientRect();
                return row.contains(document.elementFromPoint(box.x + box.width / 3, box.y + box.height / 2));
              }).length,
          ),
        )
        .toBeGreaterThanOrEqual(5);
      // The widest phones keep a small margin around the window, and it still takes the height inside that margin.
      const phoneSize = page.viewportSize()!;
      await page.setViewportSize({ width: 700, height: 800 });
      const chooserWindow = page.getByRole("dialog", { name: "Model for this chat" }).locator(".mari-modal-panel");
      await expect.poll(async () => (await chooserWindow.boundingBox())?.height).toBeGreaterThan(750);
      await page.setViewportSize(phoneSize);
    } else {
      // The opened list is scrolled into view inside Chat Settings (it can start near the window's bottom edge).
      await expect
        .poll(async () => {
          const [sheet, list] = [await settings.boundingBox(), await settingsPicker.boundingBox()];
          return !!sheet && !!list && list.y >= sheet.y - 1 && list.y + list.height <= sheet.y + sheet.height + 1;
        })
        .toBe(true);
    }
    // Stars belong to a Connection: Beta was starred on the first one, not on this one.
    await expect(modelRow(settingsPicker, "starred", "vendor/beta")).toHaveCount(0);
    await modelRow(settingsPicker, "all", "vendor/alpha").click();
    await expect(settingsPicker).toHaveCount(0);
    await expect(field.locator("button[aria-expanded]")).toContainText("Alpha");
    await expect.poll(chatModel).toBe("vendor/alpha");
    expect((await chatState(request, chat.id)).connectionId).toBe(other.id);
    expect((await connectionRow(request, other.id))?.model).toBe("vendor/kappa");
    expect(provider.state.calls).toBe(callsBeforeSettings);
    await expectNoHorizontalScroll(page);
    await closeChatSettings(page);

    // A custom endpoint whose list cannot be read says so plainly, shows no built-in catalog, and still
    // takes a typed model ID (for this chat).
    picker = await openModels(page, testInfo, brokenGroup);
    await expect(picker).toContainText("Couldn't load the model list. You can still type a model ID.");
    await expect(picker.locator('[data-switcher-entry^="gpt-"]')).toHaveCount(0);
    search = modelScreen(page).locator("[data-switcher-search]");
    await search.fill("local/my-model");
    await expect(
      modelScreen(page).locator('[data-switcher-results] [data-switcher-entry="local/my-model"]'),
    ).toContainText("Use “local/my-model”");
    await search.press("Enter");
    await expect.poll(chatModel).toBe("local/my-model");
    expect((await connectionRow(request, broken.id))?.model).toBe("offline/unlisted");
    await menuGone();
  } finally {
    await cleanup();
  }
});

test("the models menu reads in light theme too (#7098)", async ({ page, request }, testInfo) => {
  const { main, cleanup } = await setup(page, request, testInfo, "light");
  try {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect(page.locator("[data-chat-composer]").first()).toBeVisible();
    const groupKey = ((await connectionRow(request, main.id))?.accountId as string) ?? main.id;
    const picker = await openModels(page, testInfo, groupKey);
    await picker.getByRole("button", { name: "Star Gamma", exact: true }).click();
    await expect(modelRow(picker, "starred", "vendor/gamma")).toBeVisible();
    await expectNoHorizontalScroll(page);
    await capture(page, testInfo, isPhone(testInfo) ? "mobile-models-step-light" : "desktop-models-menu-light");
  } finally {
    await cleanup();
  }
});

// #8833: the menu floats over the chat background, so its paint lies on a solid layer and the busy
// background never shows through its text. A translucent custom color with Apply preset colors keeps its paint.
const BUSY_BACKGROUND = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="64"><rect width="96" height="64" fill="#ffd60a"/>' +
    '<rect width="32" height="64" fill="#0a84ff"/><text x="4" y="42" font-size="30" fill="#ff2d55">Model</text></svg>',
)}`;

/** The menu's computed paint: the desktop menu itself, or the phone's window around it. */
const menuPaint = (menu: Locator) =>
  menu.evaluate((element) => {
    const style = getComputedStyle(element.closest<HTMLElement>(".mari-modal-panel") ?? element);
    return { color: style.backgroundColor, image: style.backgroundImage };
  });

/** The alpha of a computed color: rgb() and other three-channel colors are opaque. */
const alphaOf = (color: string) => {
  const channels = color.match(/[\d.]+/g) ?? [];
  return channels.length === 4 ? Number(channels[3]) : 1;
};

for (const theme of ["dark", "light"] as const) {
  test(`the models menu stays opaque over a busy chat background in ${theme} theme (#8833)`, async ({
    page,
    request,
  }, testInfo) => {
    const { cleanup } = await setup(page, request, testInfo, theme, { defaultRoleplayBackground: BUSY_BACKGROUND });
    try {
      await page.goto("/");
      await expect(page.locator("[data-chat-composer]").first()).toBeVisible();
      const menu = await openMenu(page, testInfo);
      const paint = await menuPaint(menu);
      // The bottom layer is opaque, so the layers above it are too.
      expect(alphaOf(paint.color), paint.color).toBe(1);
      expect(paint.image).toContain("linear-gradient(");
      await capture(page, testInfo, `menu-over-busy-background-${theme}`);

      await page.evaluate(async () => {
        const { useUIStore } = await import("/src/stores/ui.store.ts" as string);
        useUIStore.getState().setChatWidgetBackgroundColor("rgba(20, 20, 32, 0.3)");
        useUIStore.getState().setChatWidgetApplyColors(true);
      });
      await expect(page.locator("html")).toHaveAttribute("data-chat-widget-apply-colors", "true");
      await expect.poll(async () => (await menuPaint(menu)).image).toContain("0.3)");
      const glass = await menuPaint(menu);
      expect(alphaOf(glass.color), glass.color).toBe(1);
      await capture(page, testInfo, `menu-over-busy-background-${theme}-custom-color`);
      await closeMenu(page);
    } finally {
      await cleanup();
    }
  });
}

test("reselecting Main keeps the chat following it, and unavailable search picks lead to repair", async ({
  page,
  request,
}, testInfo) => {
  const previousMain = (await connectionRows(request)).find(
    (row) => row.isDefault === true || row.isDefault === "true",
  );
  const { main, other, chat, cleanup } = await setup(page, request, testInfo, "dark");
  const mainAccount = (await connectionRow(request, main.id))!.accountId as string;
  const otherAccount = (await connectionRow(request, other.id))!.accountId as string;
  try {
    expect((await request.patch(`/api/connections/${main.id}`, { data: { isDefault: true } })).ok()).toBeTruthy();
    expect((await request.put(`/api/chats/${chat.id}/model`, { data: { connectionId: null } })).ok()).toBeTruthy();
    expect(
      (await request.patch(`/api/connection-accounts/${otherAccount}`, { data: { enabled: false } })).ok(),
    ).toBeTruthy();
    await page.goto("/");
    let menu = await openMenu(page, testInfo);
    await expect(menu.locator("[data-switcher-default]")).toHaveAttribute("aria-pressed", "true");
    await menu.locator("[data-switcher-search]").fill("vendor/alpha");
    const current = menu.locator("[data-switcher-results] [data-switcher-entry]").first();
    await expect(current).toHaveAttribute("data-switcher-entry", main.id);
    await expect(current).toHaveAttribute("aria-current", "true");
    await menu.locator("[data-switcher-search]").press("Enter");
    await expect(menu).toHaveCount(0);
    expect((await chatState(request, chat.id)).connectionId).toBeNull();

    menu = await openMenu(page, testInfo);
    const picker = await showModels(menu, testInfo, mainAccount);
    await expect(modelRow(picker, "all", "vendor/alpha")).toHaveAttribute("aria-current", "true");
    await modelRow(picker, "all", "vendor/alpha").click();
    await expect(menu).toHaveCount(0);
    expect((await chatState(request, chat.id)).connectionId).toBeNull();

    // A saved Model with its own settings stays a separate choice even when its provider model id is Main's.
    const duplicate = (await (await request.post(`/api/connections/${main.id}/duplicate`)).json()) as { id: string };
    expect(
      (await request.patch(`/api/connections/${duplicate.id}`, { data: { name: "Alpha with own settings" } })).ok(),
    ).toBeTruthy();
    await page.reload();
    menu = await openMenu(page, testInfo);
    await menu.locator(`[data-switcher-entry="${duplicate.id}"]`).click();
    await expect(menu).toHaveCount(0);
    await expect.poll(async () => (await chatState(request, chat.id)).connectionId).toBe(duplicate.id);
    menu = await openMenu(page, testInfo);
    await showNow(menu);
    await menu.locator("[data-switcher-default]").click();
    await expect(menu).toHaveCount(0);
    expect((await chatState(request, chat.id)).connectionId).toBeNull();

    menu = await openMenu(page, testInfo);
    await showNow(menu);
    await menu.locator('[data-switcher-pane="starred"]').click();
    await menu.locator("[data-switcher-search]").fill("vendor/kappa");
    await expect(menu.locator("[data-switcher-results] [data-switcher-entry]").first()).toHaveAttribute(
      "data-switcher-entry",
      other.id,
    );
    await menu.locator("[data-switcher-search]").press("Enter");
    await expect
      .poll(async () => {
        const accounts = (await (await request.get("/api/connection-accounts")).json()) as Array<{
          id: string;
          state: string;
        }>;
        return accounts.find((account) => account.id === otherAccount)?.state;
      })
      .toBe("ok");
    expect((await chatState(request, chat.id)).connectionId).toBeNull();
    await closeMenu(page);
  } finally {
    await cleanup();
    if (previousMain) await request.patch(`/api/connections/${previousMain.id}`, { data: { isDefault: true } });
  }
});

// #10800: a job that follows the Agents default names that Model in its picker, not Main, and Main stays pickable.
test("a job following the Agents default shows that Model as Now and can pick Main (#10800)", async ({
  page,
  request,
}, testInfo) => {
  // Defaults are kept per kind (image, video, audio, decision); restore the text one.
  const ownKinds = new Set(["image_generation", "video_generation", "audio_generation", "audio", "decision"]);
  const flagged = (flag: string) =>
    connectionRows(request).then((rows) =>
      rows.find((row) => (row[flag] === true || row[flag] === "true") && !ownKinds.has(String(row.provider))),
    );
  const previousMain = await flagged("isDefault");
  const previousAgents = await flagged("defaultForAgents");
  const { main, other, cleanup, suffix } = await setup(page, request, testInfo, "dark");
  let chat: { id: string } | null = null;
  const summaryConnectionId = async () => {
    const saved = (await (await request.get(`/api/chats/${chat!.id}`)).json()) as { metadata?: unknown };
    const metadata = (
      typeof saved.metadata === "string" ? JSON.parse(saved.metadata || "{}") : (saved.metadata ?? {})
    ) as { summaryConnectionId?: string | null };
    return metadata.summaryConnectionId ?? null;
  };
  try {
    // Automatic summaries live in a conversation chat's settings.
    const created = await request.post("/api/chats", {
      data: { name: `Summary picker ${suffix}`, mode: "conversation", characterIds: [] },
    });
    expect(created.ok()).toBeTruthy();
    chat = (await created.json()) as { id: string };
    expect((await request.patch(`/api/connections/${main.id}`, { data: { isDefault: true } })).ok()).toBeTruthy();
    expect(
      (await request.patch(`/api/connections/${other.id}`, { data: { defaultForAgents: true } })).ok(),
    ).toBeTruthy();
    await page.addInitScript((chatId) => localStorage.setItem("marinara-active-chat-id", chatId), chat.id);
    await page.goto("/");

    await page.getByRole("button", { name: "Chat Settings", exact: true }).filter({ visible: true }).click();
    const section = page
      .locator(".mari-chat-settings-drawer")
      .locator('[data-chat-settings-section="conversation-automatic-summarization"]');
    const sectionToggle = section.locator('[role="button"][aria-expanded]');
    if ((await sectionToggle.getAttribute("aria-expanded")) === "false") await sectionToggle.click();
    const field = section.locator("[data-connection-value]");
    await field.scrollIntoViewIfNeeded();
    await expect(field).toContainText(`Backup ${suffix}`);

    const openPicker = async () => {
      await field.click();
      const picker = page.getByRole("dialog", { name: "Model for Summary", exact: true });
      await expect(picker).toBeVisible();
      return picker;
    };
    let picker = await openPicker();
    // The Now row and the default button name the Agents Model, not Main.
    const now = picker.locator('[data-switcher-section="now"] [data-switcher-entry]');
    await expect(now).toHaveAttribute("data-switcher-entry", other.id);
    await expect(picker.locator("[data-switcher-default]")).toHaveAttribute("aria-pressed", "true");
    await expect(picker.locator("[data-switcher-default]")).toHaveAttribute("title", new RegExp(`^Backup ${suffix}`));
    await capture(page, testInfo, "summary-picker-follows-agents");

    // Main is not the current pick, so choosing it pins the job to Main.
    const mainAccount = (await connectionRow(request, main.id))!.accountId as string;
    const mainModels = await showModels(picker, testInfo, mainAccount);
    // A long list folds the saved Model under Saved; a short one keeps it in All models.
    const mainRow = mainModels
      .locator(`:is([data-switcher-section="saved"], [data-switcher-section="all"]) [data-switcher-entry="${main.id}"]`)
      .first();
    await expect(mainRow).not.toHaveAttribute("aria-current", "true");
    await mainRow.click();
    await expect(picker).toHaveCount(0);
    await expect.poll(summaryConnectionId).toBe(main.id);
    await expect(field).toContainText(`Router ${suffix}`);

    // And the default button follows the Agents default again.
    picker = await openPicker();
    await showNow(picker);
    await picker.locator("[data-switcher-default]").click();
    await expect(picker).toHaveCount(0);
    await expect.poll(summaryConnectionId).toBeNull();

    // With the on-device Local Model as the Agents default (stubbed: no model is downloaded here), it outranks the
    // flagged Agents row, as on the server: the field and the Now row name the Local Model.
    await page.route("**/api/sidecar/status", async (route) => {
      const response = await route.fetch();
      const json = (await response.json()) as { modelDownloaded: boolean; config: Record<string, unknown> };
      await route.fulfill({
        response,
        json: { ...json, modelDownloaded: true, config: { ...json.config, useAsAgentsDefault: true } },
      });
    });
    await page.reload();
    await page.getByRole("button", { name: "Chat Settings", exact: true }).filter({ visible: true }).click();
    if ((await sectionToggle.getAttribute("aria-expanded")) === "false") await sectionToggle.click();
    await field.scrollIntoViewIfNeeded();
    await expect(field).toContainText("Built-in model");
    picker = await openPicker();
    await expect(now).toHaveAttribute("data-switcher-entry", "__local_sidecar__");
    await expect(picker.locator("[data-switcher-default]")).toHaveAttribute("aria-pressed", "true");
    await capture(page, testInfo, "summary-picker-follows-local-model");
  } finally {
    if (chat) await request.delete(`/api/chats/${chat.id}`);
    await cleanup();
    if (previousMain) await request.patch(`/api/connections/${previousMain.id}`, { data: { isDefault: true } });
    if (previousAgents) {
      await request.patch(`/api/connections/${previousAgents.id}`, { data: { defaultForAgents: true } });
    }
  }
});

// Catalogs stay available even when a saved setting from the old chooser disables them.
for (const theme of ONE_THEME) {
  test(`catalog browsing survives a legacy disabled preference in ${theme} theme`, async ({
    page,
    request,
  }, testInfo) => {
    const { main, chat, cleanup } = await setup(page, request, testInfo, theme, {
      quickSwitcherShowModels: false,
    });
    try {
      await page.goto("/");
      const accountId = (await connectionRow(request, main.id))!.accountId as string;
      let picker = await openModels(page, testInfo, accountId);
      await expect(modelScreen(page).locator("[data-switcher-search]")).toBeVisible();
      await closeMenu(page);
      await page.reload();
      picker = await openModels(page, testInfo, accountId);
      await modelRow(picker, "all", "vendor/gamma").click();
      await expect.poll(async () => (await chatState(request, chat.id)).model).toBe("vendor/gamma");
      await expectNoHorizontalScroll(page);
    } finally {
      await cleanup();
    }
  });
}
