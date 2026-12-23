// What the client leaves out on a phone (#11270), in Chromium and in WebKit: its screens on the on-device core, each
// opened in a page of its own. SCREENS names on each what a phone's core cannot do.
// - With the mark the app puts in the page (mobile/phone-client.mjs), at a phone's and at a tablet's size, none of
//   those entries is drawn, nothing is asked that only they need, and no request fails.
// - The same build without the mark, as a computer serves it, draws every one of them and asks for it.
// - Some screens open on what a computer's backup can leave in the core (`saved`): a job on the built-in model, a music
//   folder on the computer's disk, an agent the phone cannot run.
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type Request,
} from "@playwright/test";
import {
  BUILTIN_EMBEDDING_CONNECTION_ID,
  DECISION_LOCAL_SLOT_IDS,
  DEFAULT_DECISION_CALIBRATION,
  LOCAL_SIDECAR_CONNECTION_ID,
} from "@marinara-engine/shared";
import { prepareApp, type UIStateSeed } from "../ui-state-fixture.ts";
import { startBed, type Bed } from "./bed.ts";

const PHONE = { width: 390, height: 844 };
const TABLET = { width: 820, height: 1180 };

/** The chats a bed holds, by their mode; `music` is a roleplay with Music DJ switched on. */
type Chats = Record<"conversation" | "roleplay" | "game" | "music", string>;
type Made = { characterId: string; connectionId: string; chats: Chats };
type Find = (page: Page) => Locator;
type Screen = {
  name: string;
  /** The saved state the page starts with, and the chat it opens. */
  ui?: (made: Made) => UIStateSeed;
  chat?: keyof Made["chats"];
  /** What a computer's backup left in the core: the answers it gives then, by path. */
  saved?: Record<string, unknown>;
  open?: (page: Page) => Promise<unknown>;
  /** Drawn on both, which shows that the screen is open. */
  stays: Find;
  /** Drawn on a computer and gone on a phone. */
  hidden?: Find[];
  /** Drawn on neither. */
  absent?: Find[];
  /** What a computer's client asks the server here, and a phone's never. */
  asks?: string[];
};

const button = (name: string | RegExp): Find => {
  return (page) => page.getByRole("button", { name, exact: typeof name === "string" });
};
const tab = (name: string): Find => {
  return (page) => page.getByRole("tab", { name, exact: true });
};
const text = (words: string | RegExp): Find => {
  return (page) => page.getByText(words, { exact: typeof words === "string" });
};

/** Opens one of the panels: from More on a phone, from its own button in the top bar on a tablet. */
async function openPanel(page: Page, name: string) {
  const more = page.getByRole("button", { name: "More", exact: true });
  await expect(page.getByRole("button", { name: "Start a new conversation" })).toBeVisible();
  if (!(await more.isVisible())) {
    const own = page.getByRole("button", { name: new RegExp(`^${name}`, "u") }).first();
    return void (await own.click());
  }
  await more.click();
  await page.getByRole("menuitem", { name, exact: true }).click();
}

/** A tab of Settings with every section of it open. */
const settings = (name: string) => async (page: Page) => {
  await openPanel(page, "Settings");
  await page.getByRole("tab", { name, exact: true }).click();
  await page.getByRole("button", { name: "All settings", exact: true }).click();
};

const connections = (section: "Accounts" | "Jobs") => async (page: Page) => {
  await openPanel(page, "Connections");
  await page.getByRole("tab", { name: section, exact: true }).click();
};

const chatSettingsWindow: Find = (page) => page.locator('[data-window="chat-settings"]');
const chatSettings = (page: Page) => page.getByRole("button", { name: "Chat Settings", exact: true }).last().click();

/** The omnibar with `query` typed in it, from Professor Mari's window, since its shortcut differs between systems. */
const omnibar = (query: string) => async (page: Page) => {
  await page.getByRole("button", { name: "Ask Professor Mari", exact: true }).click();
  await page.getByRole("button", { name: "Back to Search", exact: true }).click();
  await page.locator('input[aria-label="Search Marinara"]').fill(query);
};
const settingsSearch: Find = (page) => page.getByRole("searchbox", { name: "Search all settings" });

/** An agent as the catalogue on GitHub lists it, which the bed does not reach. */
const agent = (id: string, name: string, entrypoints: Record<string, string>) => ({
  manifest: {
    schemaVersion: 1,
    id,
    name,
    version: "1.0.0",
    description: `${name}, for the test.`,
    engine: { min: "2.3.0", maxExclusive: "4.0.0" },
    kind: ["agent"],
    entrypoints: { agents: "agents.json", ...entrypoints },
    files: [],
    permissions: ["agent-runtime"],
    restartRequired: false,
  },
  category: "misc",
  artifact: { url: `https://agents.test/${id}.zip`, sha256: "0".repeat(64), bytes: 1 },
});
/** One that is text alone, and one with code for the Engine, which a phone's core does not run. */
const CATALOG = {
  schemaVersion: 1,
  generatedAt: "2026-12-01T00:00:00.000Z",
  packages: [agent("combat", "Combat", {}), agent("chess", "Chess", { server: "server.mjs" })],
};

/** Jobs a computer left on the models it runs itself, none of them downloaded here. */
const JOBS_ON_BUILT_IN = {
  "/api/app-settings/feature-model-connections": {
    omnibarAsideConnectionId: LOCAL_SIDECAR_CONNECTION_ID,
    impersonateConnectionId: LOCAL_SIDECAR_CONNECTION_ID,
  },
  "/api/app-settings/default-embedding-connection": { connectionId: BUILTIN_EMBEDDING_CONNECTION_ID },
};
const DECISION_ON_BUILT_IN = {
  "/api/decision/options": {
    selected: DECISION_LOCAL_SLOT_IDS.primary,
    options: [
      {
        id: DECISION_LOCAL_SLOT_IDS.primary,
        label: "Built-in model",
        group: "local",
        slot: "primary",
        selected: true,
        unavailable: "no_model",
      },
    ],
    calibration: DEFAULT_DECISION_CALIBRATION,
    reads: ["text"],
  },
};

/** Installed agents, as the three routes that know them answer: the package, the agent in it and its saved settings. */
const agentsFromBackup = (agents: Array<{ id: string; name: string; settings?: unknown; server?: true }>) => ({
  "/api/capability-packages/installed": agents.map(({ id, name, server }) => ({
    id,
    version: "1.0.0",
    manifest: agent(id, name, server ? { server: "server.mjs" } : {}).manifest,
    installedAt: "2026-12-01T00:00:00.000Z",
    status: "active",
    error: null,
    legacy: false,
  })),
  "/api/capability-packages/agents": agents.map(({ id, name }) => ({
    id,
    packageId: id,
    name,
    description: `${name}, for the test.`,
    author: "Pasta Devs",
    category: "misc",
    phase: "post_processing",
    execution: "host",
    enabledByDefault: false,
    modeAllowlist: ["roleplay", "game"],
    defaultPromptTemplate: "For the test.",
  })),
  "/api/agents": [...agents, { id: "custom-lantern", name: "Lantern Keeper", settings: {} }].map(
    ({ id, name, settings = {} }) => ({
      id: `saved-${id}`,
      type: id,
      name,
      description: "",
      phase: "post_processing",
      enabled: "true",
      connectionId: null,
      imagePath: null,
      promptTemplate: "For the test.",
      settings: JSON.stringify(settings),
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
    }),
  ),
});

/** What a computer's backup brought: an agent a phone runs, and two it does not. */
const AGENTS_LEFT = agentsFromBackup([
  { id: "spotify", name: "Music DJ" },
  { id: "haptic", name: "Haptic Feedback" },
  { id: "chess", name: "Chess", server: true },
]);
/** An update of an installed agent, as the server offers it. */
const update = (id: string, name: string) => ({
  id,
  name,
  installedVersion: "1.0.0",
  version: "1.1.0",
  artifactSha256: "0".repeat(64),
  restartRequired: false,
});

const UPDATES_LEFT = [update("spotify", "Music DJ"), update("haptic", "Haptic Feedback"), update("chess", "Chess")];

const SCREENS: Screen[] = [
  {
    name: "Home",
    stays: button("Ask Professor Mari"),
    hidden: [text(/I can also create characters/u)],
    asks: ["/api/sidecar/status", "/api/updates/channel", "/api/access/status", "/api/access/refusals"],
  },
  {
    name: "the FAQ on Home",
    open: (page) => page.getByRole("button", { name: /^Read FAQ/u }).click(),
    stays: text("How do I connect Marinara to a model?"),
    hidden: [
      text(/Startup with max GPU offload failed/u),
      text(/antivirus/u),
      text("How do I generate character sprites?"),
    ],
  },
  {
    name: "the Documentation",
    open: (page) =>
      page
        .getByRole("button", { name: /^Documentation/u })
        .first()
        .click(),
    stays: text("Upgrading Marinara Engine"),
    hidden: [text("Also on disk at:")],
  },
  {
    name: "Connections",
    open: connections("Accounts"),
    stays: button("Add account"),
    hidden: [tab("Built-in")],
    asks: ["/api/builtin-tts/status", "/api/builtin-embedding/status", "/api/avatar-classify/model"],
  },
  {
    name: "the services to add",
    open: async (page) => {
      await connections("Accounts")(page);
      await page.getByRole("button", { name: "Add account", exact: true }).click();
    },
    stays: text("OpenRouter"),
    hidden: [text("OpenAI (ChatGPT)"), text("Claude (Subscription)"), text("Grok CLI (Subscription)")],
  },
  {
    name: "the jobs",
    open: connections("Jobs"),
    stays: text("Quick answers"),
    hidden: [button(/^Quick answers: Built-in model/u), button("Set up")],
  },
  {
    name: "the jobs a computer left on its built-in models",
    saved: { ...JOBS_ON_BUILT_IN, ...DECISION_ON_BUILT_IN },
    open: connections("Jobs"),
    stays: button(/^Impersonate: Built-in model/u),
    hidden: [button(/^Quick answers: Built-in model/u), button(/^Decision: Built-in model/u), button("Set up")],
  },
  {
    name: "a connection",
    ui: (made) => ({ connectionDetailId: made.connectionId }),
    stays: text("Max context window"),
  },
  {
    name: "a conversation's settings",
    chat: "conversation",
    open: chatSettings,
    stays: chatSettingsWindow,
  },
  {
    name: "a roleplay's settings",
    chat: "roleplay",
    open: chatSettings,
    stays: chatSettingsWindow,
  },
  {
    name: "a game's settings",
    chat: "game",
    open: async (page) => {
      await chatSettings(page);
      await chatSettingsWindow(page).getByRole("button", { name: "Agents", exact: true }).click();
    },
    stays: text("Enable Agents"),
    hidden: [text("Built-in model (Gemma)")],
  },
  {
    name: "a character's pictures",
    ui: (made) => ({ characterDetailId: made.characterId }),
    open: async (page) => {
      await page.getByRole("button", { name: "Sprites", exact: true }).click();
      await page.getByRole("button", { name: "Add sprites", exact: true }).click();
    },
    stays: text("Character Sprites"),
    hidden: [button(/^Generate Sprite/u)],
    asks: ["/api/sprites/capabilities"],
  },
  {
    name: "a new custom tool",
    ui: () => ({ toolDetailId: "__new__" }),
    stays: button(/^Webhook/u),
    hidden: [button(/^Script/u)],
  },
  {
    name: "a new agent",
    ui: () => ({ agentDetailId: "__new__" }),
    stays: text("Pipeline Phase"),
  },
  {
    name: "a new agent, with the Decision model a computer left on its built-in one",
    ui: () => ({ agentDetailId: "__new__" }),
    saved: DECISION_ON_BUILT_IN,
    stays: text("Pipeline Phase"),
    hidden: [(page) => page.getByRole("textbox", { name: "Question", disabled: false })],
  },
  {
    name: "the agents a computer left",
    saved: AGENTS_LEFT,
    open: (page) => openPanel(page, "Agents"),
    stays: text("Lantern Keeper"),
    hidden: [text("Haptic Feedback"), text("Chess")],
  },
  {
    name: "the updates of the agents a computer left",
    saved: { ...AGENTS_LEFT, "/api/capability-packages/updates/pending": UPDATES_LEFT },
    stays: text("Music DJ"),
    hidden: [text("Haptic Feedback"), text("Chess")],
  },
  {
    name: "Music DJ on a folder of the computer",
    ui: () => ({ musicPlayerSource: "custom" }),
    chat: "music",
    saved: agentsFromBackup([
      {
        id: "spotify",
        name: "Music DJ",
        settings: {
          musicProvider: "custom",
          customMusicSource: "folder",
          customMusicExternalFolder: "/home/ada/music",
        },
      },
    ]),
    open: async (page) => {
      await chatSettings(page);
      await chatSettingsWindow(page).getByRole("button", { name: "Agents", exact: true }).click();
    },
    stays: (page) => page.getByRole("combobox", { name: "Custom music source" }),
    hidden: [button("Choose Folder")],
    absent: [text("Game Assets music folder")],
  },
  {
    name: "the agents to install",
    ui: () => ({ agentCatalogOpen: true }),
    stays: text("Combat"),
    hidden: [text("Chess")],
  },
  {
    name: "the game assets",
    ui: () => ({ gameAssetsBrowserOpen: true }),
    stays: button("Rescan"),
    hidden: [button("Open in system folder")],
  },
  {
    name: "Professor Mari",
    open: (page) => page.getByRole("button", { name: "Ask Professor Mari", exact: true }).click(),
    stays: button("What can you do?"),
    hidden: [tab("Changes"), button("Create a character"), button("Create a lorebook"), button("Create a persona")],
  },
  { name: "Settings, General", open: settings("General"), stays: text("Language") },
  {
    name: "Settings, Appearance",
    open: settings("Appearance"),
    stays: text("Visual Style"),
    hidden: [button("Open Fonts Folder")],
  },
  {
    name: "Settings, Images & Video",
    open: settings("Images & Video"),
    stays: text("Video Generation"),
    hidden: [
      text("Save generated images as WebP"),
      text("Conversation call clips"),
      text("Animated expression length"),
    ],
  },
  { name: "Settings, Addons", open: settings("Addons"), stays: text("Personal Extensions") },
  {
    name: "Settings, Data",
    open: settings("Data"),
    stays: button(/^Download Backup/u),
    hidden: [text("Import from SillyTavern Folder")],
  },
  {
    name: "Settings, Advanced",
    open: settings("Advanced"),
    stays: text("Danger Zone"),
    hidden: [
      text("Multiplayer"),
      text("Access"),
      text("Admin Access"),
      (page) => page.getByRole("combobox", { name: "Release Channel" }),
      button("Check for Updates"),
      button("Restart Server"),
      text("Request timeouts"),
      text("Allow third-party extension imports"),
    ],
    asks: ["/api/admin/request-timeouts", "/api/multiplayer/status"],
  },
  {
    name: "the settings a search finds",
    open: async (page) => {
      await openPanel(page, "Settings");
      await settingsSearch(page).fill("timeout");
    },
    stays: settingsSearch,
    hidden: [text("Request timeouts")],
  },
  {
    name: "what the omnibar finds",
    open: omnibar("multiplayer"),
    stays: (page) => page.locator("#global-omnibar-results"),
    // The setting's own row, by its id: a guide that names the word is found on both.
    hidden: [(page) => page.locator('[id="omnibar-settings-section-detail:multiplayer"]')],
  },
];

async function send(bed: Bed, method: string, path: string, body: unknown) {
  const response = await fetch(new URL(`/api${path}`, bed.interfaceUrl), {
    method,
    headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
    body: JSON.stringify(body),
  });
  const answer = await response.text();
  expect(response.ok, `${method} ${path}: ${response.status} ${answer.slice(0, 200)}`).toBe(true);
  return JSON.parse(answer) as { id: string };
}

/** A bed with a connection, a character and a chat of each mode in it. */
async function start(browser: Browser, marked: boolean) {
  const bed = await startBed({ marked });
  const context = await browser.newContext();
  const core = await context.newPage();
  await core.goto(bed.coreUrl);
  await expect(core.locator("#state")).toHaveText(/^The Engine's core is ready /u);
  const connection = await send(bed, "POST", "/connections", {
    name: "Stand-in",
    provider: "custom",
    baseUrl: `${bed.provider.origin}/v1`,
    apiKey: "none",
    model: "stand-in",
    isDefault: true,
  });
  const character = await send(bed, "POST", "/characters", {
    data: { name: "Ada", description: "Keeps the lighthouse." },
  });
  const chats: Chats = { conversation: "", roleplay: "", game: "", music: "" };
  for (const kind of Object.keys(chats) as Array<keyof Chats>) {
    const mode = kind === "music" ? "roleplay" : kind;
    const chat = { name: `Ada - ${kind}`, mode, characterIds: [character.id], connectionId: connection.id };
    chats[kind] = (await send(bed, "POST", "/chats", chat)).id;
    const message = { role: "assistant", content: "Hello from the phone.", characterId: character.id };
    await send(bed, "POST", `/chats/${chats[kind]}/messages`, message);
  }
  // A game that is under way, past its introduction.
  const game = { gameId: "game", gameSessionStatus: "active", gameSessionNumber: 1, gameIntroPresented: true };
  await send(bed, "PATCH", `/chats/${chats.game}/metadata`, game);
  await send(bed, "PATCH", `/chats/${chats.music}/metadata`, { enableAgents: true, activeAgentIds: ["spotify"] });
  const made: Made = { characterId: character.id, connectionId: connection.id, chats };
  return { bed, made, close: () => context.close().finally(() => bed.close()) };
}
type Started = Awaited<ReturnType<typeof start>>;

/** Opens `screen` in a page of its own, waits until all it asked for has come, and gives what it asked. */
async function visit(context: BrowserContext, { bed, made }: Started, screen: Screen) {
  const page = await context.newPage();
  const asked: string[] = [];
  const failed: string[] = [];
  const open = new Set<Request>();
  page.on("request", (request) => {
    asked.push(new URL(request.url()).pathname);
    if (request.url().startsWith(bed.interfaceUrl)) open.add(request);
  });
  page.on("requestfinished", (request) => open.delete(request));
  page.on("requestfailed", (request) => open.delete(request));
  page.on("response", (response) => {
    if (response.status() < 400) return;
    failed.push(`${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`);
  });
  page.on("pageerror", (error) => failed.push(error.message));
  await prepareApp(page, { chatId: screen.chat ? made.chats[screen.chat] : null, ui: screen.ui?.(made) });
  const answers = { "/api/capability-packages/catalog": CATALOG, ...screen.saved };
  for (const [path, json] of Object.entries(answers)) await page.route(`**${path}`, (route) => route.fulfill({ json }));
  await page.goto(bed.interfaceUrl);
  await screen.open?.(page);
  await expect(screen.stays(page).first(), "the screen is open").toBeVisible();
  let count: number;
  do {
    count = asked.length;
    await page.waitForTimeout(700);
  } while (asked.length > count || open.size > 0);
  return { page, asked, failed };
}

for (const { size, viewport } of [
  { size: "phone", viewport: PHONE },
  { size: "tablet", viewport: TABLET },
]) {
  test.describe(`the app's client on a ${size}`, () => {
    let phone: Started;
    let context: BrowserContext;
    test.beforeAll(async ({ browser }) => {
      phone = await start(browser, true);
      context = await browser.newContext({ viewport });
    });
    test.afterAll(async () => {
      await context?.close();
      await phone?.close();
    });

    for (const screen of SCREENS) {
      test(`${screen.name}: nothing a phone cannot do`, async () => {
        const { page, asked, failed } = await visit(context, phone, screen);
        for (const find of [...(screen.hidden ?? []), ...(screen.absent ?? [])]) {
          await expect.soft(find(page)).toHaveCount(0);
        }
        const useless = SCREENS.flatMap(({ asks = [] }) => asks);
        expect.soft(asked.filter((path) => useless.includes(path))).toEqual([]);
        expect.soft(failed).toEqual([]);
        await page.close();
      });
    }

    test("Professor Mari's tabs: the arrow keys go from each to the next", async () => {
      const { page } = await visit(
        context,
        phone,
        SCREENS.find(({ name }) => name === "Professor Mari")!,
      );
      const tabs = page.getByRole("tablist", { name: "Professor Mari", exact: true }).getByRole("tab");
      const count = await tabs.count();
      expect(count).toBeGreaterThan(1);
      await tabs.first().focus();
      for (let next = 1; next <= count; next++) {
        await page.keyboard.press("ArrowRight");
        await expect(tabs.nth(next % count)).toBeFocused();
      }
      await page.close();
    });

    test("the updates, while the installed agents cannot be read: none a phone cannot run", async () => {
      const { "/api/capability-packages/installed": installed, ...saved } = AGENTS_LEFT;
      // The list of installed agents fails until the updates are asked for again.
      let asked = 0;
      await context.route("**/api/capability-packages/updates/pending", (route) => {
        asked++;
        return route.fulfill({ json: UPDATES_LEFT });
      });
      await context.route("**/api/capability-packages/installed", (route) =>
        asked < 2 ? route.fulfill({ status: 503, json: { error: "Not now" } }) : route.fulfill({ json: installed }),
      );
      const { page } = await visit(context, phone, { name: "Home", saved, stays: text("Music DJ") });
      for (const name of ["Haptic Feedback", "Chess"]) await expect.soft(text(name)(page)).toHaveCount(0);
      await page.close();
      await context.unrouteAll();
    });
  });
}

test.describe("the same build as a computer serves it", () => {
  let computer: Started;
  let context: BrowserContext;
  test.beforeAll(async ({ browser }) => {
    computer = await start(browser, false);
    context = await browser.newContext({ viewport: PHONE });
  });
  test.afterAll(async () => {
    await context?.close();
    await computer?.close();
  });

  for (const screen of SCREENS.filter(({ hidden, asks }) => hidden || asks)) {
    test(`${screen.name}: everything the app leaves out`, async () => {
      const { page, asked } = await visit(context, computer, screen);
      for (const find of screen.hidden ?? []) await expect.soft(find(page).first()).toBeVisible();
      for (const find of screen.absent ?? []) await expect.soft(find(page)).toHaveCount(0);
      for (const path of screen.asks ?? []) expect.soft(asked).toContain(path);
      await page.close();
    });
  }
});
