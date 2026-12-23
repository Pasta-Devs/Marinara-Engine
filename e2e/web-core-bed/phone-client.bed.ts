// What the client leaves out on a phone (#11270), in Chromium and in WebKit: its screens on the on-device core, each
// opened in a page of its own. SCREENS names on each what a phone's core cannot do.
// - With the mark the app puts in the page (mobile/phone-client.mjs), at a phone's and at a tablet's size, none of
//   those entries is drawn, nothing is asked that only they need, and no request fails.
// - The same build without the mark, as a computer serves it, draws every one of them and asks for it.
// - Some screens open on what a computer's backup can leave in the core (`saved`): a job on the built-in model, a music
//   folder on the computer's disk, an agent the phone cannot run.
// - The settings such a backup saved for an agent stay as they are while the installed agents cannot be read, and once an
//   update lets the phone run it. This runs on the core's own copy of the agents (`restore`).
import { createHash } from "node:crypto";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Locator,
  type Page,
  type Request,
  type Route,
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
  /** What a computer's backup left in the core: the answers it gives then, by path, or what answers in its place. */
  saved?: Record<string, unknown>;
  open?: (page: Page) => Promise<unknown>;
  /** Drawn on both, which shows that the screen is open. */
  stays: Find;
  /** Drawn on both too. */
  both?: Find[];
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
const agent = (id: string, name: string, entrypoints: Record<string, string>, version = "1.0.0") => ({
  manifest: {
    schemaVersion: 1,
    id,
    name,
    version,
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

/** The server code of an agent, which a phone runs only when the package brings a phone version of it. */
const SERVER = { server: "server.mjs" };

/** Installed agents, as the three routes that know them answer: the package, the agent in it and its saved settings. */
const agentsFromBackup = (
  agents: Array<{ id: string; name: string; settings?: unknown; entrypoints?: Record<string, string> }>,
) => ({
  "/api/capability-packages/installed": agents.map(({ id, name, entrypoints = {} }) => ({
    id,
    version: "1.0.0",
    manifest: agent(id, name, entrypoints).manifest,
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

/** The same agents in the phone's own storage, as the core finds them when it starts: the packages and their files. */
function restore(files: Bed["files"], left: ReturnType<typeof agentsFromBackup>) {
  const root = "capability-packages";
  const put = (path: string, json: unknown) => {
    const bytes = Buffer.from(JSON.stringify(json));
    const folders = path.split("/").slice(0, -1);
    folders.forEach((_, at) => files.folders.add(folders.slice(0, at + 1).join("/")));
    files.files.set(path, bytes);
    return { sha256: createHash("sha256").update(bytes).digest("hex"), bytes: bytes.byteLength };
  };
  const packages = left["/api/capability-packages/installed"].map((item, at) => {
    const { packageId: _, ...definition } = left["/api/capability-packages/agents"][at]!;
    const file = put(`${root}/versions/${item.id}/${item.version}/agents.json`, [definition]);
    return { ...item, manifest: { ...item.manifest, files: [{ path: "agents.json", ...file }] } };
  });
  put(`${root}/installed.json`, { schemaVersion: 1, packages });
}

/** What a computer's backup brought: an agent a phone runs, and three it does not. */
const AGENTS_LEFT = agentsFromBackup([
  { id: "spotify", name: "Music DJ" },
  { id: "haptic", name: "Haptic Feedback" },
  { id: "chess", name: "Chess", entrypoints: SERVER },
  { id: "uno", name: "UNO", entrypoints: SERVER },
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

const UPDATES_LEFT = [
  update("spotify", "Music DJ"),
  update("haptic", "Haptic Feedback"),
  update("chess", "Chess"),
  update("uno", "UNO"),
];
/** The versions they bring, as the catalogue lists them: UNO's is its first with a phone version of its server code. */
const UPDATES_CATALOG = {
  ...CATALOG,
  packages: [
    agent("spotify", "Music DJ", {}, "1.1.0"),
    agent("haptic", "Haptic Feedback", {}, "1.1.0"),
    agent("chess", "Chess", SERVER, "1.1.0"),
    agent("uno", "UNO", { ...SERVER, phoneServer: "phone.js" }, "1.1.0"),
  ],
};

/** An app with a tab on Home, whose version before had no phone version of its server code. */
const almanac = (version: string, entrypoints: Record<string, string>) => ({
  ...agent("almanac", "Almanac", { ...SERVER, client: "client.js", ...entrypoints }, version).manifest,
  contributions: { slots: ["home-browser-tab"], homeBrowserTab: { label: "Almanac" } },
});
/** Its update, installed and waiting for the next start: until then only a computer still runs the version before. */
const UPDATE_WAITING = {
  id: "almanac",
  version: "1.1.0",
  manifest: almanac("1.1.0", { phoneServer: "phone.js" }),
  previousVersion: "1.0.0",
  previousManifest: almanac("1.0.0", {}),
  installedAt: "2026-12-01T00:00:00.000Z",
  status: "restart-required",
  readiness: "pending",
  error: null,
  legacy: false,
};

const SCREENS: Screen[] = [
  {
    name: "Home",
    stays: button("Ask Professor Mari"),
    both: [text(/I can also create characters/u)],
    // The keys that open the search.
    hidden: [text(/and type it\.$/u)],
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
    hidden: [text("Haptic Feedback"), text("Chess"), text("UNO")],
  },
  {
    name: "the updates of the agents a computer left",
    saved: {
      ...AGENTS_LEFT,
      "/api/capability-packages/catalog": UPDATES_CATALOG,
      "/api/capability-packages/updates/pending": UPDATES_LEFT,
    },
    stays: text("Music DJ"),
    both: [text("UNO")],
    hidden: [text("Haptic Feedback"), text("Chess")],
  },
  {
    name: "Home, with an app updated to its first version for phones",
    saved: { "/api/capability-packages/installed": [UPDATE_WAITING] },
    stays: button("Ask Professor Mari"),
    hidden: [tab("Almanac")],
    asks: ["/api/capability-packages/almanac/client"],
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
    both: [tab("Changes"), button("Create a character"), button("Create a lorebook"), button("Create a persona")],
  },
  {
    name: "Professor Mari's own settings",
    open: async (page) => {
      await openPanel(page, "Settings");
      await page.getByRole("button", { name: "All settings", exact: true }).click();
      await page.getByRole("button", { name: "Open Search and Professor Mari settings", exact: true }).click();
    },
    stays: (page) => page.locator("#omnibar-setting-mari-permissions-mode"),
    both: [(page) => page.locator("#omnibar-setting-mari-skill-gate")],
    hidden: [(page) => page.locator("#omnibar-setting-mari-runtime")],
  },
  {
    name: "a search of the settings for her runtime",
    open: async (page) => {
      await openPanel(page, "Settings");
      await settingsSearch(page).fill("runtime");
    },
    stays: settingsSearch,
    hidden: [text("Professor Mari runtime")],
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
  {
    name: "Settings, Addons",
    open: settings("Addons"),
    stays: text("Personal Extensions"),
    both: [text("Ask Professor Mari to create an extension.")],
  },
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

/** A bed with a connection, a character and a chat of each mode in it, and the agents of a backup if it has one. */
async function start(browser: Browser, marked: boolean, left?: ReturnType<typeof agentsFromBackup>) {
  const bed = await startBed({ marked });
  if (left) restore(bed.files, left);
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

/** How Chromium and WebKit name a request the page cancelled itself, as for a query it replaced: that is no failure. */
const CANCELLED = /^net::ERR_ABORTED$|cancelled/u;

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
  page.on("requestfailed", (request) => {
    const why = request.failure()?.errorText ?? "failed";
    if (open.delete(request) && !CANCELLED.test(why)) {
      failed.push(`${why} ${request.method()} ${new URL(request.url()).pathname}`);
    }
  });
  page.on("response", (response) => {
    if (response.status() < 400) return;
    failed.push(`${response.status()} ${response.request().method()} ${new URL(response.url()).pathname}`);
  });
  page.on("pageerror", (error) => failed.push(error.message));
  await prepareApp(page, { chatId: screen.chat ? made.chats[screen.chat] : null, ui: screen.ui?.(made) });
  const answers: Record<string, unknown> = { "/api/capability-packages/catalog": CATALOG, ...screen.saved };
  for (const [path, json] of Object.entries(answers)) {
    await page.route(`**${path}`, (route) => (typeof json === "function" ? json(route) : route.fulfill({ json })));
  }
  await page.goto(bed.interfaceUrl);
  await screen.open?.(page);
  await expect(screen.stays(page).first(), "the screen is open").toBeVisible();
  /** Waits until all the page asked for has come and it asks for nothing more. */
  const settle = async () => {
    let count: number;
    do {
      count = asked.length;
      await page.waitForTimeout(700);
    } while (asked.length > count || open.size > 0);
  };
  await settle();
  return { page, asked, failed, settle };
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
        for (const find of screen.both ?? []) await expect.soft(find(page).first()).toBeVisible();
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

    test("the updates, while the catalogue cannot be read: none a phone cannot run", async () => {
      // The catalogue fails until the updates are asked for again.
      let asked = 0;
      const saved = {
        ...AGENTS_LEFT,
        "/api/capability-packages/updates/pending": (route: Route) => {
          asked++;
          return route.fulfill({ json: UPDATES_LEFT });
        },
        "/api/capability-packages/catalog": (route: Route) =>
          asked < 2
            ? route.fulfill({ status: 503, json: { error: "Not now" } })
            : route.fulfill({ json: UPDATES_CATALOG }),
      };
      const { page } = await visit(context, phone, { name: "Home", saved, stays: text("Music DJ") });
      for (const name of ["Haptic Feedback", "Chess"]) await expect.soft(text(name)(page)).toHaveCount(0);
      await page.close();
    });

    test("the updates that came out after Home read the catalogue: those a phone can run", async () => {
      let read = () => {};
      const before = new Promise<void>((resolve) => (read = resolve));
      let reads = 0;
      const saved = {
        ...AGENTS_LEFT,
        "/api/capability-packages/updates/pending": async (route: Route) => {
          await before;
          await route.fulfill({ json: UPDATES_LEFT });
        },
        "/api/capability-packages/catalog": async (route: Route) => {
          await route.fulfill({ json: reads++ ? UPDATES_CATALOG : CATALOG });
          // Long enough for the client to have taken it.
          setTimeout(read, 500);
        },
      };
      const { page } = await visit(context, phone, { name: "Home", saved, stays: text("UNO") });
      for (const name of ["Haptic Feedback", "Chess"]) await expect.soft(text(name)(page)).toHaveCount(0);
      await page.close();
    });
  });
}

test.describe("the saved settings of an agent a phone cannot run", () => {
  const LEFT = agentsFromBackup([
    { id: "haptic", name: "Haptic Feedback" },
    { id: "poker", name: "Poker", entrypoints: SERVER },
    { id: "chess", name: "Chess" },
  ]);
  /** What the computer had set, none of it what an agent starts with. */
  const SET = {
    phase: "post_processing",
    promptTemplate: "Follow the tide.",
    settings: {
      maxTokens: 777,
      batchWithOtherAgents: false,
      contextSources: { chatHistory: true, characters: true },
      promptTemplates: [{ id: "tide", name: "Tide", promptTemplate: "Rise and fall with the tide." }],
    },
  };
  let phone: Started;
  let context: BrowserContext;
  test.beforeAll(async ({ browser }) => {
    phone = await start(browser, true, LEFT);
    context = await browser.newContext({ viewport: PHONE });
    for (const { id, name } of LEFT["/api/capability-packages/agents"]) {
      await send(phone.bed, "POST", "/agents", { type: id, name: `My ${name}`, ...SET });
    }
  });
  test.afterAll(async () => {
    await context?.close();
    await phone?.close();
  });

  /** What the core holds for an agent, but for when it was saved. */
  const stored = async (type: string) => {
    const answer = await fetch(new URL("/api/agents", phone.bed.interfaceUrl));
    const row = ((await answer.json()) as Array<Record<string, string>>).find((agent) => agent.type === type)!;
    return { ...row, settings: JSON.parse(row.settings!) as unknown, updatedAt: null };
  };
  /** The Agents panel after Home read the installed agents (as `saved` gives them), which it reads again as `later`. */
  const openAgents = async (later: (route: Route) => unknown, saved?: Screen["saved"]) => {
    const home = await visit(context, phone, { name: "Home", saved, stays: button("Ask Professor Mari") });
    await home.page.route("**/api/capability-packages/installed", later);
    // The client takes a list for current for half a minute. The pages of a context share one clock.
    await home.page.clock.setFixedTime((await home.page.evaluate(() => Date.now())) + 31_000);
    await openPanel(home.page, "Agents");
    return home;
  };
  const rename = async (page: Page, agent: Locator) => {
    await agent.click();
    await page.getByPlaceholder("Agent name…").fill("Renamed");
    const saved = page.waitForResponse(
      (response) => response.request().method() !== "GET" && response.url().includes("/api/agents"),
    );
    await page.getByRole("button", { name: "Save", exact: true }).click();
    expect((await saved).ok()).toBe(true);
  };

  test("the installed agents cannot be read again: it stays hidden and keeps them", async () => {
    const before = await stored("haptic");
    let refused = 0;
    const { page, settle } = await openAgents((route) => {
      refused++;
      return route.fulfill({ status: 503, json: { error: "Not now" } });
    });
    // The client asks twice before it gives up.
    await expect.poll(() => refused).toBeGreaterThan(1);
    await settle();
    await expect(text("Chess")(page)).toBeVisible();
    const haptic = text(/Haptic Feedback$/u)(page);
    await expect.soft(haptic).toHaveCount(0);
    await expect.soft(text(/Poker$/u)(page)).toHaveCount(0);
    // A client that lists it opens it on what it starts with, and saving that is what loses them.
    if (await haptic.count()) await rename(page, haptic);
    expect(await stored("haptic")).toEqual(before);
    await page.close();
  });

  test("an update lets the phone run it: it opens with them, and a save keeps them", async () => {
    const before = await stored("chess");
    const path = "/api/capability-packages/installed";
    const [old, updated] = [SERVER, { ...SERVER, phoneServer: "phone.js" }].map((entrypoints) => {
      const chess = agent("chess", "Chess", entrypoints);
      return LEFT[path].map((item) => (item.id === "chess" ? { ...item, manifest: chess.manifest } : item));
    });
    const { page } = await openAgents((route) => route.fulfill({ json: updated }), { [path]: old });
    await rename(page, text("Chess")(page));
    // A save also writes down what the form shows and the row left out.
    expect(await stored("chess")).toMatchObject({ ...before, name: "Renamed" });
    await page.close();
  });
});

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

  for (const screen of SCREENS.filter(({ both, hidden, asks }) => both || hidden || asks)) {
    test(`${screen.name}: everything the app leaves out`, async () => {
      const { page, asked } = await visit(context, computer, screen);
      for (const find of screen.both ?? []) await expect.soft(find(page).first()).toBeVisible();
      for (const find of screen.hidden ?? []) await expect.soft(find(page).first()).toBeVisible();
      for (const find of screen.absent ?? []) await expect.soft(find(page)).toHaveCount(0);
      for (const path of screen.asks ?? []) expect.soft(asked).toContain(path);
      await page.close();
    });
  }
});
