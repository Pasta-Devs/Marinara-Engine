// What the client leaves out on a phone (#11270), in Chromium and in WebKit: its screens on the on-device core, each
// opened in a page of its own. SCREENS names on each what a phone's core cannot do.
// - With the mark the app puts in the page (mobile/phone-client.mjs), at a phone's and at a tablet's size, none of
//   those entries is drawn, what the phone says in their place is, nothing is asked that only they need, and no request
//   fails.
// - The same build without the mark, as a computer serves it, draws every one of them and asks for it, and says nothing
//   a phone does.
// - Some screens open on what a computer's backup can leave in the core (`saved`): a job on the built-in model, a music
//   folder on the computer's disk, an agent the phone cannot run.
// - The settings such a backup saved for an agent stay as they are while the installed agents cannot be read, and once an
//   update lets the phone run it, and Agent organizer uninstalls such an agent. This runs on the core's own copy of the
//   agents (`restore`).
// - The switches of Settings > Advanced > Background requests go off and on again on a phone, take the notices off the
//   screen at once, and stay where they were when the phone cannot save them. A computer's client has none.
// - Custom script tools are off on a phone, and the tool editor names the switch in Settings. Once that is on, the
//   editor offers a script.
// - The button to the browser of shared cards is grey on a phone, and a tap says why. Professor Mari's introduction
//   names websites with cards there, still does when the app was closed in between, and shows how to import one.
// - The section of Settings that leads to another Engine is there on a phone, and in the phone app on a computer's
//   Engine (by the app's name in the User-Agent), and nowhere else.
// - The switch for Android's status bar is there in the old Android app (by that app's User-Agent), and nowhere else.
// - Every text about a restart for a package tells a phone to close the app and open it again, and a computer to
//   restart (RESTART_TEXTS), after each action in Agent organizer and in the update window.
// - Music DJ's YouTube: on a phone it plays while its player is on screen, large enough and uncovered, and only then. In
//   Chromium with a stand-in for YouTube's player, whose frame says where it plays, although the page itself says nothing:
//   a computer's address, or the app's own on a phone. In WebKit for the player the iPhone app shows over the page.
// - Import profile on a phone refuses a JSON above the phone's limit before it reads the file, and says which file to
//   use in its place; a JSON at the limit and a ZIP above it go on to the preview, as that JSON does on a computer.
import { createHash, randomBytes } from "node:crypto";
import AdmZip from "adm-zip";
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
  ACHIEVEMENT_DEFINITIONS,
  BUILTIN_EMBEDDING_CONNECTION_ID,
  DECISION_LOCAL_SLOT_IDS,
  DEFAULT_DECISION_CALIBRATION,
  LOCAL_SIDECAR_CONNECTION_ID,
} from "@marinara-engine/shared";
import { APP_CHANGE_ENGINE_URL, PHONE_PROFILE_JSON_LIMIT_BYTES } from "../../packages/client/src/lib/phone-app.ts";
import { settled } from "../settle.ts";
import { prepareApp, syncUISettingsWithServer, type UIStateSeed } from "../ui-state-fixture.ts";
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
  /** Runs in the page before the client, as the app's own script does. */
  script?: string;
  open?: (page: Page) => Promise<unknown>;
  /** Drawn on both, which shows that the screen is open. */
  stays: Find;
  /** Drawn on both too. */
  both?: Find[];
  /** Drawn on a computer and gone on a phone. */
  hidden?: Find[];
  /** Drawn on a phone and never on a computer: what it says in the place of what it left out. */
  says?: Find[];
  /** Drawn on neither. */
  absent?: Find[];
  /** What a computer's client asks the server here, and a phone's never. */
  asks?: string[];
};

const button = (name: string | RegExp): Find => {
  return (page) => page.getByRole("button", { name, exact: typeof name === "string" });
};
/** The link of Settings > Advanced that the app shows its first screen for. */
const changeEngine = (name: string): Find => {
  return (page) =>
    page.getByRole("link", { name, exact: true }).and(page.locator(`a[href="${APP_CHANGE_ENGINE_URL}"]`));
};
const NOTICES = "Marinara notices";
const MODEL_LISTS = "Background model list refresh";
const SCRIPTS = "Run custom script tools";
const STATUS_BAR = "Show Android status bar";
const switchOf = (name: string): Find => {
  return (page) => page.getByRole("switch", { name, exact: true });
};
const tab = (name: string): Find => {
  return (page) => page.getByRole("tab", { name, exact: true });
};
const text = (words: string | RegExp): Find => {
  return (page) => page.getByText(words, { exact: typeof words === "string" });
};
/** Where third-party extensions work. A quote in the pattern would break Playwright's selector, hence `don.t`. */
const extensionsOnPhone = text(/^Third-party extensions don.t run when the Engine is on this phone\./u);

/** Opens one of the panels: from More on a phone, from its own button in the top bar on a tablet. */
async function openPanel(page: Page, name: string) {
  await expect(page.getByRole("button", { name: "Start a new conversation" })).toBeVisible();
  await tapPanel(page, name);
}

async function tapPanel(page: Page, name: string) {
  const more = page.getByRole("button", { name: "More", exact: true });
  if (!(await more.isVisible())) {
    const own = page.getByRole("button", { name: new RegExp(`^${name}`, "u") }).first();
    return void (await own.click());
  }
  await more.click();
  // A tap while the menu still slides in can get lost, and the menu then stays open.
  const entry = page.getByRole("menuitem", { name, exact: true });
  await settled(entry);
  await entry.click();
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
const chatSettings = (page: Page) => page.getByRole("button", { name: "Chat settings", exact: true }).last().click();

/** The omnibar with `query` typed in it, from Professor Mari's window, since its shortcut differs between systems. */
const omnibar = (query: string) => async (page: Page) => {
  await page.getByRole("button", { name: "Ask Professor Mari", exact: true }).click();
  await page.getByRole("button", { name: "Back to Search", exact: true }).click();
  await page.locator('input[aria-label="Search Marinara"]').fill(query);
};
const settingsSearch: Find = (page) => page.getByRole("searchbox", { name: "Search all settings" });

/** One of Agent organizer's pages: from the chips above its list on a phone, from its sidebar on a tablet. */
const organizerPage = (name: string) => (page: Page) =>
  page
    .getByRole("button", { name: new RegExp(`^${name}\\s*\\d*$`, "u") })
    .filter({ visible: true })
    .click();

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
/** One with code for the Engine, which a phone's core does not run, and one that is text alone. */
const CATALOG = {
  schemaVersion: 1,
  generatedAt: "2026-12-01T00:00:00.000Z",
  packages: [agent("chess", "Chess", { server: "server.mjs" }), agent("combat", "Combat", {})],
};
/** What a phone says of a package it cannot run, of one that an update waiting for it lets it run, and an iPhone of one
 *  it did not download itself (#11634). */
const NO_PHONE_VERSION = text("No phone version yet");
const PHONE_VERSION_IN_UPDATE = text("Runs on a phone after this update");
const NOT_DOWNLOADED_HERE = text("Not downloaded on this device. Get it again to use it.");
const NOT_DOWNLOADED_HERE_GONE = text("Not downloaded on this device, and the catalog no longer has this version.");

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
const update = (id: string, name: string, restartRequired = false) => ({
  id,
  name,
  installedVersion: "1.0.0",
  version: "1.1.0",
  artifactSha256: "0".repeat(64),
  restartRequired,
});

const UPDATES_LEFT = [
  update("spotify", "Music DJ"),
  update("haptic", "Haptic Feedback"),
  update("chess", "Chess"),
  update("uno", "UNO", true),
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
/** The version before as a backup brings it, and the catalogue that still lists it, or its first version for phones. */
const ALMANAC_LEFT = {
  id: "almanac",
  version: "1.0.0",
  manifest: almanac("1.0.0", {}),
  installedAt: "2026-12-01T00:00:00.000Z",
  status: "active",
  readiness: "ready",
  error: null,
  legacy: false,
};
const almanacCatalog = (manifest: ReturnType<typeof almanac>) => ({
  ...CATALOG,
  packages: [...CATALOG.packages, { ...agent("almanac", "Almanac", {}), manifest }],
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

/** A version for phones, as an iPhone lists it that got it out of another iPhone's backup. */
const FROM_OTHER_IPHONE = {
  ...ALMANAC_LEFT,
  version: "1.1.0",
  manifest: UPDATE_WAITING.manifest,
  readiness: "pending",
  notDownloadedHere: true,
};

/** The button to the browser of shared cards, personas or lorebooks: grey on a phone, where a tap says why. */
const downloadButton = (name: "Characters" | "Personas" | "Lorebooks"): Find => {
  return (page) => page.locator(`[data-tour="download-${name.toLowerCase()}"]`);
};

/** The achievements, from the button of the bookmarks on a phone and from its own bookmark on a tablet. */
const achievements = async (page: Page) => {
  const bookmarks = page.getByRole("button", { name: "Open bookmarks", exact: true });
  const own = page.getByRole("button", { name: "Achievements", exact: true }).filter({ visible: true });
  await expect(bookmarks.or(own).first()).toBeVisible();
  if (await bookmarks.isVisible()) await bookmarks.click();
  await own.first().click();
};
const BADGES = ACHIEVEMENT_DEFINITIONS.length;
const counted = (unlocked: number, total: number) =>
  text(`${unlocked} of ${total} achievements unlocked in this profile.`);
const NOW = "2026-12-01T00:00:00.000Z";

const SCREENS: Screen[] = [
  {
    name: "Home",
    stays: button("Ask Professor Mari"),
    both: [text(/I can also create characters/u)],
    // The keys that open the search, and the link to Ko-fi.
    hidden: [text(/and type it\.$/u), (page) => page.locator('a[href*="ko-fi.com"]').filter({ visible: true })],
    asks: ["/api/sidecar/status", "/api/updates/channel", "/api/access/status", "/api/access/refusals"],
  },
  {
    // No link to Ko-fi, so no achievement for visiting it.
    name: "the achievements",
    open: achievements,
    stays: text(/achievements unlocked in this profile\.$/u),
    hidden: [counted(0, BADGES)],
    says: [counted(0, BADGES - 1)],
  },
  {
    name: "the achievements of somebody who has the one for visiting Ko-fi",
    saved: {
      "/api/achievements": {
        definitions: ACHIEVEMENT_DEFINITIONS,
        progress: [{ id: "based_backer", unlocked: true, unlockedAt: NOW, progress: 1, target: null }],
        unlockedCount: 1,
        totalCount: BADGES,
      },
    },
    open: achievements,
    stays: text("Based Backer"),
    both: [counted(1, BADGES)],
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
  ...(["Characters", "Personas", "Lorebooks"] as const).map((name): Screen => ({
    name: `the panel of ${name}`,
    open: (page) => openPanel(page, name),
    stays: downloadButton(name),
    says: [(page) => downloadButton(name)(page).and(page.locator('[aria-disabled="true"]'))],
  })),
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
    name: "a conversation",
    chat: "conversation",
    stays: button("Chat settings"),
    says: [button("Emoji, stickers & tools")],
    hidden: [button("Emoji, GIFs, stickers & tools")],
  },
  {
    name: "a conversation's emoji and stickers",
    chat: "conversation",
    open: (page) => page.getByRole("button", { name: /^Emoji, .*stickers & tools$/u }).click(),
    stays: tab("Stickers"),
    hidden: [tab("GIFs")],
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
    stays: text("Enable agents"),
    hidden: [text("Built-in model (Gemma)")],
  },
  {
    name: "a character's pictures",
    ui: (made) => ({ characterDetailId: made.characterId }),
    open: async (page) => {
      await page.getByRole("button", { name: "Sprites", exact: true }).click();
      await page.getByRole("button", { name: "Add sprites", exact: true }).click();
    },
    stays: text("Character sprites"),
    hidden: [button(/^Generate sprite/u)],
    asks: ["/api/sprites/capabilities"],
  },
  {
    name: "a new custom tool",
    ui: () => ({ toolDetailId: "__new__" }),
    stays: button(/^Webhook/u),
    both: [button(/^Script/u)],
    says: [
      text("Script tools are off."),
      text("Turn on Run custom script tools in Settings, under Advanced. Keep it off for untrusted or imported tools."),
    ],
  },
  {
    name: "a new agent",
    ui: () => ({ agentDetailId: "__new__" }),
    stays: text("Pipeline phase"),
  },
  {
    name: "a new agent, with the Decision model a computer left on its built-in one",
    ui: () => ({ agentDetailId: "__new__" }),
    saved: DECISION_ON_BUILT_IN,
    stays: text("Pipeline phase"),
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
    hidden: [text("Haptic Feedback"), text("Chess"), text(/ 1 needs a restart$/u), text("Restart")],
    says: [text(/ 1 is ready after you close the app and open it again$/u), text("Close and reopen")],
  },
  {
    name: "Home, with an app updated to its first version for phones",
    saved: { "/api/capability-packages/installed": [UPDATE_WAITING] },
    stays: button("Ask Professor Mari"),
    hidden: [tab("Almanac")],
    asks: ["/api/capability-packages/almanac/client"],
  },
  {
    name: "Home, with an app a computer left",
    saved: { "/api/capability-packages/installed": [ALMANAC_LEFT] },
    stays: button("Ask Professor Mari"),
    hidden: [tab("Almanac")],
    asks: ["/api/capability-packages/almanac/client"],
  },
  {
    name: "the app a computer left, in Agent organizer",
    ui: () => ({ agentCatalogOpen: true }),
    saved: {
      "/api/capability-packages/installed": [ALMANAC_LEFT],
      "/api/capability-packages/catalog": almanacCatalog(ALMANAC_LEFT.manifest),
    },
    open: organizerPage("Installed"),
    stays: button("More for Almanac"),
    hidden: [button("Open Almanac")],
    says: [NO_PHONE_VERSION],
    absent: [text(/restart/iu), text(/close the app/iu)],
  },
  {
    name: "the app a computer left, with its first version for phones waiting",
    ui: () => ({ agentCatalogOpen: true }),
    saved: {
      "/api/capability-packages/installed": [ALMANAC_LEFT],
      "/api/capability-packages/catalog": almanacCatalog(UPDATE_WAITING.manifest),
    },
    open: async (page) => {
      await organizerPage("Installed")(page);
      await page.getByRole("button", { name: /^Almanac/u }).click();
    },
    stays: (page) => page.getByRole("heading", { name: "Almanac", exact: true }),
    both: [button("Update Almanac"), text("1.1.0 is ready")],
    hidden: [button("Open")],
    says: [PHONE_VERSION_IN_UPDATE],
    absent: [NO_PHONE_VERSION],
  },
  {
    // Only an iPhone's core marks a package so, in the answer alone. The button would show on a computer too.
    name: "an app another iPhone downloaded, in Agent organizer",
    ui: () => ({ agentCatalogOpen: true }),
    saved: {
      "/api/capability-packages/installed": [FROM_OTHER_IPHONE],
      "/api/capability-packages/catalog": almanacCatalog(FROM_OTHER_IPHONE.manifest),
    },
    open: organizerPage("Installed"),
    stays: button("More for Almanac"),
    both: [button("Get Almanac")],
    says: [NOT_DOWNLOADED_HERE],
    absent: [button("Open Almanac"), button("Update Almanac"), NO_PHONE_VERSION],
  },
  // The three it cannot get again: it says why, and shows no button.
  ...(
    [
      ["that left the catalog", FROM_OTHER_IPHONE, CATALOG, NOT_DOWNLOADED_HERE_GONE],
      [
        "at a newer version than the catalog's",
        FROM_OTHER_IPHONE,
        almanacCatalog(ALMANAC_LEFT.manifest),
        NOT_DOWNLOADED_HERE_GONE,
      ],
      [
        "with no version for phones",
        { ...ALMANAC_LEFT, notDownloadedHere: true },
        almanacCatalog(ALMANAC_LEFT.manifest),
        NO_PHONE_VERSION,
      ],
    ] as const
  ).map(([which, installed, catalog, says]): Screen => ({
    name: `an app another iPhone downloaded, ${which}`,
    ui: () => ({ agentCatalogOpen: true }),
    saved: {
      "/api/capability-packages/installed": [installed],
      "/api/capability-packages/catalog": catalog,
    },
    open: organizerPage("Installed"),
    stays: button("More for Almanac"),
    says: [says],
    absent: [NOT_DOWNLOADED_HERE, button("Update Almanac")],
  })),
  {
    // It keeps its place in the catalogue, and the phone keeps the version it runs.
    name: "an agent a phone runs, whose next version it does not",
    ui: () => ({ agentCatalogOpen: true }),
    saved: {
      ...agentsFromBackup([{ id: "tides", name: "Tides", entrypoints: { ...SERVER, phoneServer: "phone.js" } }]),
      "/api/capability-packages/catalog": {
        ...CATALOG,
        packages: [
          {
            ...agent("tides", "Tides", SERVER, "1.1.0"),
            store: { section: "memory", tagline: "Remembers the sea" },
          },
        ],
      },
    },
    stays: text("Remembers the sea"),
    both: [(page) => page.getByRole("heading", { name: "Memory & lore", exact: true })],
    hidden: [button("Update Tides")],
    absent: [NO_PHONE_VERSION, PHONE_VERSION_IN_UPDATE],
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
    hidden: [button("Choose folder")],
    absent: [text("Game assets music folder")],
  },
  {
    name: "the agents to install",
    ui: () => ({ agentCatalogOpen: true }),
    stays: button("Get Combat"),
    both: [text("Chess")],
    hidden: [button("Get Chess")],
    says: [NO_PHONE_VERSION],
  },
  {
    name: "an agent to install that has no phone version",
    ui: () => ({ agentCatalogOpen: true }),
    open: (page) => page.getByRole("button", { name: /^Chess/u }).click(),
    stays: (page) => page.getByRole("heading", { name: "Chess", exact: true }),
    hidden: [button("Get Chess"), text("How to use it")],
    says: [NO_PHONE_VERSION],
  },
  {
    name: "the page of an agent that waits for its restart",
    ui: () => ({ agentDetailId: "chess" }),
    saved: (() => {
      const [installed, agents] = ["installed", "agents"].map((list) => `/api/capability-packages/${list}`);
      const left = agentsFromBackup([
        { id: "chess", name: "Chess", entrypoints: { ...SERVER, phoneServer: "phone.js" } },
      ]) as Record<string, Array<Record<string, unknown>>>;
      return {
        [installed!]: left[installed!]!.map((item) => ({ ...item, status: "restart-required" })),
        [agents!]: left[agents!]!.map((item) => ({ ...item, execution: "feature" })),
      };
    })(),
    stays: (page) => page.getByRole("heading", { name: "Chess", exact: true }),
    hidden: [text("Version 1.0.0 · Restart required")],
    says: [text("Version 1.0.0 · Close the app and open it again")],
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
    hidden: [(page) => page.locator("#omnibar-setting-mari-runtime"), text("Prof. Mari loves Dottore")],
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
  {
    name: "Settings, General",
    open: settings("General"),
    stays: text("Language"),
    absent: [switchOf(STATUS_BAR)],
  },
  {
    name: "Settings, Appearance",
    open: settings("Appearance"),
    stays: text("Visual style"),
    hidden: [button("Open fonts folder"), (page) => page.locator('[data-chat-widget-preset-option="dottore"]').first()],
  },
  {
    name: "Settings, Images & video",
    open: settings("Images & video"),
    stays: text("Video generation"),
    hidden: [
      text("Save generated images as WebP"),
      text("Conversation call clips"),
      text("Animated expression length"),
    ],
  },
  {
    name: "Settings, Addons",
    open: settings("Addons"),
    stays: text("Personal extensions"),
    both: [text("Ask Professor Mari to create an extension.")],
    says: [text("External extensions"), extensionsOnPhone],
  },
  {
    name: "Settings, Data",
    open: settings("Data"),
    stays: button(/^Download backup/u),
    hidden: [text("Import from SillyTavern folder")],
  },
  {
    name: "Settings, Advanced",
    open: settings("Advanced"),
    stays: text("Danger zone"),
    // The field comes with the limits, so it shows that the core answered with them.
    both: [
      text("Request timeouts"),
      (page) => page.getByRole("textbox", { name: "Text generation", exact: true }),
      (page) => page.getByRole("switch", { name: "Allow third-party extension imports", exact: true, disabled: true }),
    ],
    hidden: [
      text("Multiplayer"),
      text("Access"),
      text("Admin access"),
      (page) => page.getByRole("combobox", { name: "Release channel" }),
      button("Check for updates"),
      button("Restart server"),
      text(/^Restart to apply media/u),
      text(/^Third-party extensions run code in your browser or server\./u),
    ],
    says: [
      text(/^Close the app and open it again to apply media/u),
      switchOf(NOTICES),
      switchOf(MODEL_LISTS),
      switchOf(SCRIPTS),
      text("This phone runs its own Engine."),
      extensionsOnPhone,
      changeEngine("Connect to another device"),
    ],
    absent: [changeEngine("Switch Engine")],
    asks: ["/api/multiplayer/status"],
  },
  {
    name: "the settings a search finds",
    open: async (page) => {
      await openPanel(page, "Settings");
      await settingsSearch(page).fill("timeout");
    },
    stays: settingsSearch,
    both: [text("Request timeouts")],
  },
  {
    name: "the settings a search for notices finds",
    open: async (page) => {
      await openPanel(page, "Settings");
      await settingsSearch(page).fill("notices");
    },
    stays: settingsSearch,
    says: [text("Background requests")],
  },
  {
    name: "the settings a search for a script finds",
    open: async (page) => {
      await openPanel(page, "Settings");
      await settingsSearch(page).fill("custom script");
    },
    stays: settingsSearch,
    says: [text("Custom script tools")],
  },
  {
    name: "what the omnibar finds",
    open: omnibar("multiplayer"),
    stays: (page) => page.locator("#global-omnibar-results"),
    // The setting's own row, by its id: a guide that names the word is found on both.
    hidden: [(page) => page.locator('[id="omnibar-settings-section-detail:multiplayer"]')],
  },
  {
    name: "what the omnibar finds for the card browser",
    open: omnibar("card browser"),
    stays: (page) => page.locator("#global-omnibar-results"),
    hidden: [(page) => page.locator('[id^="omnibar-"][id$="card-browser"]')],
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

/**
 * Closes a page of the client, with its last save done. The client saves what is open on its screen as its page goes away,
 * and a closed page still does so after `page.close()` returned: over what the context's next page was seeded with, which
 * then drew the window the page before had open. A page that goes to an empty one saves before that page is there.
 */
async function leave(page: Page) {
  await page.goto("about:blank");
  await page.close();
}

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
  if (screen.script) await page.addInitScript(screen.script);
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

const toast = (page: Page) => page.locator("[data-sonner-toast]");

/** YouTube's player as a script of its own, which writes what it does on the page (`data-youtube`). */
const YOUTUBE_STAND_IN = `
window.YT = { Player: class {
  constructor(frame, { events }) {
    this.say = (words, data) => {
      document.documentElement.dataset.youtube = words + " " + this.id;
      setTimeout(() => events.onStateChange({ data }));
    };
    // Not at once, as YouTube's own: the test says when.
    window.youtubeReady = () => events.onReady();
  }
  loadVideoById(id) { this.id = id; this.say("playing", 1); }
  playVideo() { this.say("playing", 1); }
  pauseVideo() { this.say("paused", 2); }
  stopVideo() { this.say("stopped", 5); }
  setVolume() {}
  seekTo() {}
  destroy() {}
} };
window.onYouTubeIframeAPIReady();
`;
/**
 * The iPhone app's half of its player (mobile/core/ios-interface.js, YouTubePlayer.swift), which writes on the page what it
 * was asked: `data-youtube` as above, and where the player lies while it has a place (`data-place`).
 */
const IPHONE_YOUTUBE = `
window.marinaraYouTube = {
  heard: null,
  async ask({ what, id, video, place }) {
    const page = document.documentElement;
    if (what === "open") this.id = id;
    else if (what !== "place" && id !== this.id) return { ok: false };
    const say = (words, state) => {
      page.dataset.youtube = words + " " + this.video;
      setTimeout(() => this.heard({ id, state }));
    };
    if (video) this.video = video;
    if (what === "place") page.toggleAttribute("data-place", !!place);
    if (what === "place" && place) page.dataset.place = JSON.stringify(place);
    if (what === "open" && window.refusesPlayer) return { ok: (window.refusesPlayer = false) };
    if (what === "open") window.youtubeReady = () => this.heard({ id, ready: 1 });
    if (what === "load" || what === "play") say("playing", 1);
    if (what === "pause") say("paused", 2);
    if (what === "close") page.dataset.youtube = "stopped " + this.video;
    return { ok: true };
  },
};
`;
/** A roleplay whose next reply picks a song, for Music DJ on YouTube. */
const YOUTUBE: Screen = {
  name: "Music DJ on YouTube",
  ui: () => ({ musicPlayerSource: "youtube" }),
  chat: "music",
  saved: {
    ...agentsFromBackup([{ id: "spotify", name: "Music DJ", settings: { musicProvider: "youtube" } }]),
    "/iframe_api": (route: Route) => route.fulfill({ contentType: "text/javascript", body: YOUTUBE_STAND_IN }),
    "/embed/?*": (route: Route) => route.fulfill({ contentType: "text/html", body: "<title>YouTube</title>" }),
    "/api/youtube/search?*": { results: [{ videoId: "rain-1", title: "Rain", channel: "Weather", thumbnail: null }] },
    "/api/generate": (route: Route) =>
      route.fulfill({
        contentType: "text/event-stream",
        body: [
          { type: "youtube_command", data: { searchQuery: route.request().postDataJSON().userMessage } },
          { type: "done", data: {} },
        ]
          .map((event) => `data: ${JSON.stringify(event)}\n\n`)
          .join(""),
      }),
  },
  stays: (page) => page.locator(".mari-chat-input textarea"),
};

const askFor = async (page: Page, song: string) => {
  await page.locator(".mari-chat-input textarea").first().fill(song);
  await page.getByRole("button", { name: "Send", exact: true }).click();
};
/** Where the player's frame is, the origin its address names, and the page it is told it is on. */
async function toldYouTube(page: Page) {
  const frame = page.frames().find((one) => one.url().includes("/embed/?"));
  if (!frame) return null;
  const { origin, pathname, searchParams } = new URL(frame.url());
  const referrer = await frame.evaluate(() => document.referrer);
  return { at: `${origin}${pathname}`, origin: searchParams.get("origin"), referrer };
}

async function uninstall(page: Page, name: string) {
  await page.getByRole("button", { name: `More for ${name}`, exact: true }).click();
  await page.getByRole("menuitem", { name: "Uninstall", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Uninstall", exact: true }).click();
}

/** What a computer says about a restart for a package, and what a phone says in its place. */
const RESTART_TEXTS = {
  computer: {
    installed: "Agent installed. Restart Marinara Engine to finish setup.",
    severalInstalled: "1 agent installed. Restart Marinara Engine to finish setup.",
    row: "1.0.0 → 1.1.0 · Restart required",
    updated: "Agent updated. Restart Marinara Engine to finish setup.",
    severalUpdated: "Agent updates applied. Restart Marinara Engine to finish setup.",
    uninstalled: "Combat uninstalled. Restart Marinara Engine to finish removal.",
    severalUninstalled: "3 agents uninstalled. Restart Marinara Engine to finish removal.",
    window: "2 updated · Combat, Weather need a restart",
  },
  phone: {
    installed: "Agent installed. Close the app and open it again to finish setup.",
    severalInstalled: "1 agent installed. Close the app and open it again to finish setup.",
    row: "1.0.0 → 1.1.0Then close the app and open it again",
    updated: "Agent updated. Close the app and open it again to finish setup.",
    severalUpdated: "Agent updates applied. Close the app and open it again to finish setup.",
    uninstalled: "Combat uninstalled. Close the app and open it again to finish removal.",
    severalUninstalled: "3 agents uninstalled. Close the app and open it again to finish removal.",
    window: "2 updated · Combat, Weather are ready after you close the app and open it again",
  },
};

/**
 * Installs, updates and uninstalls agents one by one and several at once in Agent organizer, then in the update window,
 * and reads what each says. The server's answers are played: every install and removal waits for a restart.
 */
async function restartTexts(context: BrowserContext, started: Started, device: keyof typeof RESTART_TEXTS) {
  const says = RESTART_TEXTS[device];
  const packages = [
    agent("combat", "Combat", {}, "1.1.0"),
    agent("weather", "Weather", {}, "1.1.0"),
    agent("cooking", "Cooking", {}),
    agent("fishing", "Fishing", {}),
  ].map((entry) => ({ ...entry, manifest: { ...entry.manifest, restartRequired: true } }));
  const left = agentsFromBackup([
    { id: "combat", name: "Combat" },
    { id: "weather", name: "Weather" },
  ]);
  let installed: unknown[];
  const played = () => {
    const now = new Map<string, unknown>(
      left["/api/capability-packages/installed"].map((item) => [item.id, item] as const),
    );
    installed = [...now.values()];
    return {
      ...left,
      "/api/capability-packages/catalog": { ...CATALOG, packages },
      "/api/capability-packages/installed": (route: Route) => route.fulfill({ json: installed }),
      "/api/capability-packages/*/install": (route: Route) => {
        const id = new URL(route.request().url()).pathname.split("/").at(-2)!;
        const { manifest } = packages.find((entry) => entry.manifest.id === id)!;
        const item = { ...left["/api/capability-packages/installed"][0]!, id, version: manifest.version, manifest };
        now.set(id, { ...item, status: "restart-required" });
        installed = [...now.values()];
        return route.fulfill({ json: now.get(id) });
      },
      ...Object.fromEntries(
        packages.map(({ manifest: { id } }) => [
          `/api/capability-packages/${id}`,
          (route: Route) => {
            now.delete(id);
            installed = [...now.values()];
            return route.fulfill({ json: { restartRequired: true } });
          },
        ]),
      ),
    };
  };

  const { page } = await visit(context, started, {
    name: "Agent organizer",
    ui: () => ({ agentCatalogOpen: true }),
    saved: played(),
    stays: button("Get Cooking"),
  });
  const more = async (item: string) => {
    await page.getByRole("button", { name: "More actions", exact: true }).click();
    await page.getByRole("menuitem", { name: item, exact: true }).click();
  };
  const toasts = async (words: string) => {
    const said = toast(page).filter({ hasText: words });
    await expect(said).toHaveText(words);
    // It lies over the buttons in the header until it goes.
    await said.getByRole("button", { name: "Close toast" }).click();
  };
  await page.getByRole("button", { name: "Get Cooking", exact: true }).click();
  await toasts(says.installed);
  await more("Install 1 agent");
  await toasts(says.severalInstalled);
  await organizerPage("Updates")(page);
  const rows = page.getByRole("listitem").getByRole("button", { name: /for the test/u });
  await expect(rows).toHaveText([says.row, says.row].map((words) => new RegExp(`for the test\\.${words}$`, "u")));
  await page.getByRole("button", { name: "Update Combat", exact: true }).click();
  await toasts(says.updated);
  await more("Update 1 agent");
  await toasts(says.severalUpdated);
  await organizerPage("Installed")(page);
  await uninstall(page, "Combat");
  await toasts(says.uninstalled);
  await more("Uninstall all");
  await page.getByRole("dialog").getByRole("button", { name: "Uninstall all", exact: true }).click();
  await toasts(says.severalUninstalled);
  await leave(page);

  const updates = [update("combat", "Combat", true), update("weather", "Weather", true)];
  const home = await visit(context, started, {
    name: "Home",
    saved: { ...played(), "/api/capability-packages/updates/pending": updates },
    stays: text("Combat"),
  });
  const window = home.page.getByRole("dialog");
  await window.getByRole("button", { name: "Update all", exact: true }).click();
  await expect(window.getByRole("status").first()).toHaveText(says.window);
  await window.getByRole("button", { name: "Close", exact: true }).last().click();
  await expect(toast(home.page)).toHaveText(says.severalUpdated);
  await leave(home.page);
}

/** A profile with nothing in it, as Export profile writes one, and blanks after it up to `bytes`. */
const emptyProfile = (bytes = 0) =>
  Buffer.from(
    JSON.stringify({
      type: "marinara_profile",
      version: 1,
      exportedAt: "2026-12-01T00:00:00.000Z",
      data: { fileStorage: { version: 1, tables: {}, files: [] } },
    }).padEnd(bytes),
  );
/** Opens Settings > Data, for `pick`, which picks a file for Import profile. `sent` counts the profiles that went out. */
async function profileImport(context: BrowserContext, started: Started) {
  const { page, asked } = await visit(
    context,
    started,
    SCREENS.find(({ name }) => name === "Settings, Data")!,
  );
  const pick = async (name: string, buffer: Buffer) => {
    const chooser = page.waitForEvent("filechooser");
    await button("Import profile (JSON/ZIP)")(page).click();
    await (await chooser).setFiles({ name, mimeType: "", buffer });
  };
  const sent = () => asked.filter((path) => path === "/api/backup/import-profile").length;
  /** The preview's question came. It is answered with no. */
  const previewed = async () => {
    const question = page.getByRole("dialog", { name: "Import profile", exact: true });
    await expect(question).toContainText("Marinara saves a safety copy");
    await question.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(question).toHaveCount(0);
  };
  return { page, pick, sent, previewed };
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
        for (const find of [...(screen.both ?? []), ...(screen.says ?? [])]) {
          await expect.soft(find(page).first()).toBeVisible();
        }
        for (const find of [...(screen.hidden ?? []), ...(screen.absent ?? [])]) {
          await expect.soft(find(page)).toHaveCount(0);
        }
        const useless = SCREENS.flatMap(({ asks = [] }) => asks);
        expect.soft(asked.filter((path) => useless.includes(path))).toEqual([]);
        expect.soft(failed).toEqual([]);
        await leave(page);
      });
    }

    test("Agent organizer lists what the phone cannot run after what it can", async () => {
      const { page } = await visit(
        context,
        phone,
        SCREENS.find(({ name }) => name === "the agents to install")!,
      );
      const rows = page.getByRole("listitem").getByRole("button", { name: /for the test/u });
      await expect(rows).toHaveText([/^Combat/u, /^Chess.*No phone version yet$/u]);
      await leave(page);
    });

    test("a tap on Download for characters says that this app has no card browser", async () => {
      const { page } = await visit(
        context,
        phone,
        SCREENS.find(({ name }) => name === "the panel of Characters")!,
      );
      // Playwright does not tap what is announced as unavailable, unless it is made to.
      await downloadButton("Characters")(page).click({ force: true });
      await expect(toast(page)).toHaveText(/^Downloading cards isn't available in this version of the app/u);
      await expect(downloadButton("Characters")(page)).toBeVisible();
      await leave(page);
    });

    test("the introduction sends people to websites with cards, and shows how to import one", async ({ browser }) => {
      // The person goes to another app here, so the phone may close this one at any card. Its place is saved in the
      // page's storage and in the core's settings.
      const own = await browser.newContext({ viewport });
      await syncUISettingsWithServer(own);
      const ui: UIStateSeed = {
        aiIntroduction: { status: "running", card: "character-choice", choices: {}, made: {}, trail: [] },
      };
      await prepareApp(own, { chatId: null, ui, mode: "if-missing" });
      const sites = ["https://character-tavern.com/search/cards", "https://aicharactercards.com/"];
      for (const site of sites) await own.route(site, (route) => route.fulfill({ body: "A website with cards" }));
      const open = async () => {
        const page = await own.newPage();
        await page.goto(phone.bed.interfaceUrl);
        const card = page.locator('[data-component="AiIntroduction.Card"]');
        const press = (name: string) => card.getByRole("button", { name, exact: true }).click();
        return { page, card, press };
      };
      // On a phone a window slides up from below the screen. Its first two frames there look like rest to Playwright,
      // which then presses a button that moves on before the release, and the click is lost. Once some of the button
      // shows, the slide has begun, and settled() waits for its end.
      const pressInWindow = async (control: Locator) => {
        await expect(control).toBeInViewport();
        await settled(control);
        await control.click();
      };
      // From the open Characters panel to the place for files.
      const openImport = async (page: Page) => {
        await page.locator('[data-tour="import-characters"]').click();
        await pressInWindow(page.locator('[data-tour="import-choice"]'));
        const files = page.locator('[data-tour="character-files"]');
        const chooser = page.waitForEvent("filechooser");
        return { files, choose: async () => (await pressInWindow(files), await chooser) };
      };

      // A link is tapped as soon as the card is there, and the app is closed at once. The core has the place already,
      // also for a page that lost its own storage.
      let app = await open();
      const saved = app.page.waitForRequest(
        (request) =>
          request.method() === "PUT" &&
          request.url().endsWith("/api/app-settings/ui") &&
          request.postData()!.includes("pick-websites"),
      );
      await app.press("Pick one made by others");
      await app.card.getByRole("link").first().click();
      await app.page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      expect((await (await saved).response())!.ok()).toBe(true);
      await app.page.evaluate(() => localStorage.clear());
      await app.page.close();

      app = await open();
      await expect(app.card).toHaveAttribute("data-card", "pick-websites");
      await expect(app.card).toContainText("PNG or JSON");
      const links = app.card.getByRole("link");
      await expect(links).toHaveText(["Character Tavern", "AI Character Cards"]);
      for (const [index, site] of sites.entries()) {
        const link = links.nth(index);
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        const [website] = await Promise.all([own.waitForEvent("page"), link.click()]);
        await expect(website).toHaveURL(site);
        await website.close();
      }
      await expect(app.card).toHaveAttribute("data-card", "pick-websites");
      await expect(links).toHaveCount(2);

      // Closed on the import card. Back still goes the way the person came.
      await app.press("Next");
      await expect(app.card).toHaveAttribute("data-card", "pick-file");
      await app.page.close();
      app = await open();
      await expect(app.card).toHaveAttribute("data-card", "pick-file");
      await expect(app.card).toContainText("from Downloads, not from Photos");
      await app.press("Back");
      await expect(app.card).toHaveAttribute("data-card", "pick-websites");
      await app.press("Back");
      await expect(app.card).toHaveAttribute("data-card", "character-choice");
      await app.press("Pick one made by others");
      await app.press("Next");

      // Closed while the phone shows its files. The Characters panel is open again after the start.
      await tapPanel(app.page, "Characters");
      await (await openImport(app.page)).choose();
      await app.page.close();
      app = await open();
      await expect(app.card).toHaveAttribute("data-card", "pick-file");
      const { page, card } = app;
      const { files, choose } = await openImport(page);
      // The ring is on the place for files, and what the window then asks about the card comes into view.
      const rings = async (control: Locator) => {
        const ring = page.locator('[data-component="AiIntroduction.Spotlight"]');
        const middle = async (one: Locator) => {
          const box = await one.boundingBox();
          return box && box.y + box.height / 2;
        };
        await expect.poll(async () => Math.abs((await middle(ring))! - (await middle(control))!)).toBeLessThan(12);
      };
      await rings(files);
      const entries = [{ keys: ["lamp"], content: "It never goes out.", enabled: true, insertion_order: 0 }];
      const data = { name: "Zara", description: "Downloaded.", first_mes: "Hi.", character_book: { entries } };
      const json = { spec: "chara_card_v2", spec_version: "2.0", data };
      await (await choose()).setFiles({ name: "zara.json", mimeType: "", buffer: Buffer.from(JSON.stringify(json)) });
      await rings(page.locator('[data-tour="import-question"]'));
      await page.getByRole("button", { name: "Skip lorebook", exact: true }).click();
      await expect(card).toHaveAttribute("data-card", "pick-done");
      await expect(page.getByText("Zara").first()).toBeVisible();
      await leave(page);
      await own.close();
    });

    test("what it says about a restart for a package: to close the app and open it again", async () => {
      await restartTexts(context, phone, "phone");
    });

    test("the switches for notices and model lists: each goes off and on again, or stays when it cannot be saved", async () => {
      const route = "/api/admin/phone-switches";
      const saved = async () => (await fetch(new URL(route, phone.bed.interfaceUrl))).json();
      const notice = { id: "test", level: "warning", title: "A notice", text: "Read this.", action: "Do.", link: null };
      const { page } = await visit(context, phone, {
        ...SCREENS.find(({ name }) => name === "Settings, Advanced")!,
        // As the core answers once it has the file, which the bed does not reach.
        saved: {
          "/api/notices": async (asked: Route) =>
            asked.fulfill({ json: { notices: (await saved()).notices ? [notice] : [] } }),
        },
      });
      const both = { notices: true, modelListRefresh: true, customToolScripts: false };
      const banner = text(notice.title)(page);
      await expect(banner).toBeVisible();
      for (const [name, key, note] of [
        [NOTICES, "notices", /With notices off, Marinara cannot tell you about security fixes or required steps\.$/u],
        [MODEL_LISTS, "modelListRefresh", /Close the app and open it again to apply a change\./u],
      ] as const) {
        const one = switchOf(name)(page);
        await expect(one).toBeChecked();
        await expect(one).toHaveAccessibleDescription(note);
        await one.click();
        await expect(one).not.toBeChecked();
        expect(await saved()).toEqual({ ...both, [key]: false });
        await expect(banner).toHaveCount(key === "notices" ? 0 : 1);
        await one.click();
        await expect(one).toBeChecked();
        expect(await saved()).toEqual(both);
        await expect(banner).toBeVisible();
      }
      await page.route(`**${route}`, (asked) =>
        asked.fulfill({ status: 500, json: { error: "Internal Server Error" } }),
      );
      await switchOf(NOTICES)(page).click();
      await expect(toast(page)).toHaveText("Could not save this setting.");
      await expect(switchOf(NOTICES)(page)).toBeChecked();
      await leave(page);
    });

    test("Music DJ's YouTube plays while its player is seen, and only then", async ({ browserName }) => {
      const iPhone = browserName === "webkit";
      const { page } = await visit(context, phone, { ...YOUTUBE, script: iPhone ? IPHONE_YOUTUBE : undefined });
      const panel = page.locator('[data-component="YouTubeVideoPanel"][data-video-shown]');
      // The iPhone app shows the player over the part of the panel that is kept for it.
      const picture = iPhone ? panel.locator("> div").first() : panel.locator("iframe");
      const player = page.locator("html[data-youtube]");
      const composer = page.locator(".mari-chat-input textarea").first();
      await expect(player, "nothing loads before there is a track").toHaveCount(0);
      if (iPhone) {
        await askFor(page, "rain");
      } else {
        // YouTube's script does not load, as with no network: it says so, and Play asks for the script again.
        await page.route("**/iframe_api", (route) => route.abort("failed"), { times: 1 });
        await askFor(page, "rain");
        await expect(panel.getByText("YouTube's player did not load")).toBeVisible();
        await page.getByRole("button", { name: "Play", exact: true }).click();
        await expect(panel.getByText("YouTube's player did not load")).toHaveCount(0);
      }
      await expect(panel).toBeVisible();
      // The Android app answers this address itself, with a page around YouTube's player.
      const app = "https://net.marinaraengine.app";
      const interfacePage = `${new URL(phone.bed.interfaceUrl).origin}/`;
      await expect
        .poll(() => toldYouTube(page))
        .toEqual(iPhone ? null : { at: `${app}/embed/`, origin: app, referrer: interfacePage });

      /** The player that was asked for last is there, as soon as one was. */
      const playerReady = async () => {
        await page.waitForFunction(() => (window as unknown as { youtubeReady: unknown }).youtubeReady);
        await page.evaluate(() => {
          const here = window as unknown as { youtubeReady: (() => void) | null };
          here.youtubeReady!();
          here.youtubeReady = null;
        });
      };
      // Behind another app while the player is made, there is still only one.
      const goBehind = (state: "hidden" | "visible") =>
        page.evaluate((visibility) => {
          Object.defineProperty(document, "visibilityState", { value: visibility, configurable: true });
          document.dispatchEvent(new Event("visibilitychange"));
        }, state);
      await expect(picture).toHaveCount(1);
      await expect(page.getByRole("button", { name: "Pause", exact: true }), "nothing plays yet").toHaveCount(0);
      await goBehind("hidden");
      await goBehind("visible");
      await playerReady();
      await expect(player).toHaveAttribute("data-youtube", "playing rain-1");
      await expect(picture).toHaveCount(1);
      const [video, input] = [await picture.boundingBox(), await composer.boundingBox()];
      expect(video!.height).toBeGreaterThanOrEqual(viewport === TABLET ? 268 : 200);
      expect(video!.width).toBeGreaterThanOrEqual(viewport === TABLET ? 478 : 200);
      expect(video!.y + video!.height, "the text field is free").toBeLessThan(input!.y);
      await expect(page.getByLabel("YouTube volume"), "iOS lets no page set the volume").toHaveCount(iPhone ? 0 : 1);
      if (iPhone) {
        const { left, top, width, height, of } = JSON.parse((await player.getAttribute("data-place"))!);
        expect([left, top, width, height].map(Math.round)).toEqual(
          [video!.x, video!.y, video!.width, video!.height].map(Math.round),
        );
        expect(of).toBe(viewport.width);
      }
      const named = await page.getByText("Playing YouTube: rain").boundingBox();
      expect(named!.y, "the message that names the song is under the player").toBeGreaterThan(video!.y + video!.height);

      // Covered by the smallest button, and seen again.
      await page.evaluate(({ x, y }) => {
        const button = Object.assign(document.createElement("button"), { id: "small" });
        button.style.cssText = `position:fixed;z-index:99;left:${x + 48}px;top:${y + 48}px;width:28px;height:28px;border-radius:50%`;
        document.body.append(button);
      }, video!);
      await expect(player).toHaveAttribute("data-youtube", "paused rain-1");
      await page.evaluate(() => document.getElementById("small")!.remove());
      await expect(player).toHaveAttribute("data-youtube", "playing rain-1");

      // No room for the player, as with the keyboard open on a phone's side: nothing offers to play.
      const size = page.viewportSize()!;
      await page.setViewportSize({ ...size, height: 300 });
      await expect(player).toHaveAttribute("data-youtube", "paused rain-1");
      await expect(page.getByRole("button", { name: /^(Play|Pause|Show video|Pause and hide video)$/u })).toHaveCount(
        0,
      );
      await page.setViewportSize(size);
      await expect(player).toHaveAttribute("data-youtube", "playing rain-1");

      // On its side and upright again, twice: a phone's two layouts each have a player, and each takes the song over.
      const onItsSide = { width: size.height, height: size.width };
      for (const turned of viewport === PHONE ? [onItsSide, size, onItsSide, size] : []) {
        await page.evaluate(() => delete document.documentElement.dataset.youtube);
        await page.setViewportSize(turned);
        await expect(async () => {
          // A layout can still have its player from the turn before.
          await page.evaluate(() => {
            const here = window as unknown as { youtubeReady: (() => void) | null };
            here.youtubeReady?.();
            here.youtubeReady = null;
          });
          await expect(player).toHaveAttribute("data-youtube", "playing rain-1", { timeout: 500 });
        }).toPass({ timeout: 15_000 });
      }

      // Covered by a panel, and seen again.
      await tapPanel(page, "Settings");
      await expect(player).toHaveAttribute("data-youtube", "paused rain-1");
      await expect(page.locator("html[data-place]"), "the app has no place for the player then").toHaveCount(0);
      // The panel takes focus a moment after it opens, and closes on Escape only then.
      await expect(page.locator('[data-component="RightPanel"]')).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(player).toHaveAttribute("data-youtube", "playing rain-1");

      if (iPhone) {
        const appSays = (said: object) =>
          page.evaluate((what) => {
            const app = window as unknown as { marinaraYouTube: { id: number; heard: (said: object) => void } };
            app.marinaraYouTube.heard({ id: app.marinaraYouTube.id, ...what });
          }, said);
        // The app's own save dialog over the player.
        await appSays({ covered: 1 });
        await expect(player).toHaveAttribute("data-youtube", "paused rain-1");
        await appSays({ covered: 0 });
        await expect(player).toHaveAttribute("data-youtube", "playing rain-1");
        // Without a player, as with no network, Play asks for another until there is one, whatever covered the last.
        const notThere = panel.getByText("YouTube's player did not load");
        const play = page.getByRole("button", { name: "Play", exact: true });
        await appSays({ covered: 1 });
        await expect(player).toHaveAttribute("data-youtube", "paused rain-1");
        await appSays({ error: 0 });
        await expect(notThere).toBeVisible();
        await page.evaluate(() => Object.assign(window, { refusesPlayer: true }));
        await play.click();
        await page.waitForFunction(() => !(window as unknown as { refusesPlayer: boolean }).refusesPlayer);
        await expect(notThere).toBeVisible();
        await play.click();
        await expect(notThere).toHaveCount(0);
        await playerReady();
        await expect(player).toHaveAttribute("data-youtube", "playing rain-1");
      }

      // Behind another app.
      await goBehind("hidden");
      await expect(player).toHaveAttribute("data-youtube", "paused rain-1");
      await goBehind("visible");
      await expect(player).toHaveAttribute("data-youtube", "playing rain-1");

      // Paused by hand, it stays so when it is covered and seen again.
      await page.getByRole("button", { name: "Pause", exact: true }).click();
      await expect(player).toHaveAttribute("data-youtube", "paused rain-1");
      await goBehind("hidden");
      await goBehind("visible");
      await page.waitForTimeout(500);
      await expect(player).toHaveAttribute("data-youtube", "paused rain-1");
      // Asked for in other words, the same video plays again.
      await askFor(page, "more rain");
      await expect(player).toHaveAttribute("data-youtube", "playing rain-1");
      await page.getByRole("button", { name: "Pause", exact: true }).click();
      await expect(player).toHaveAttribute("data-youtube", "paused rain-1");

      // Hidden, and shown again by Play.
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await expect(player).toHaveAttribute("data-youtube", "playing rain-1");
      await page.getByRole("button", { name: "Pause and hide video", exact: true }).click();
      await expect(panel).toHaveCount(0);
      await expect(player).toHaveAttribute("data-youtube", "paused rain-1");
      if (viewport === PHONE) await page.locator('[data-component="MobileMusicWidgetLayer"] > div').first().click();
      await page.getByRole("button", { name: "Play", exact: true }).click();
      await expect(panel).toBeVisible();
      await expect(player).toHaveAttribute("data-youtube", "playing rain-1");

      await page.getByRole("button", { name: "Stop", exact: true }).click();
      await expect(panel).toHaveCount(0);
      await expect(player).toHaveAttribute("data-youtube", "stopped rain-1");

      // Stopped while it still looks for a track, it looks no more.
      const stopButton = page.getByRole("button", { name: "Stop", exact: true });
      let answer = () => {};
      await page.route("**/api/youtube/search?*", async (route) => {
        await new Promise<void>((resolve) => (answer = resolve));
        await route.fallback();
      });
      await askFor(page, "snow");
      await stopButton.click();
      await expect(stopButton).toHaveCount(0);
      const answered = page.waitForResponse("**/api/youtube/search?*");
      answer();
      await answered;
      await expect(stopButton).toHaveCount(0);
      await expect(panel).toHaveCount(0);
      await leave(page);
    });

    test("custom script tools: off at first, and once their switch is on, the tool editor offers a script", async () => {
      const { page } = await visit(
        context,
        phone,
        SCREENS.find(({ name }) => name === "Settings, Advanced")!,
      );
      const scripts = switchOf(SCRIPTS)(page);
      await expect(scripts).not.toBeChecked();
      await expect(scripts).toHaveAccessibleDescription(/Keep off for untrusted or imported tools\.$/u);
      await scripts.click();
      await expect(scripts).toBeChecked();
      await leave(page);
      const editor = await visit(
        context,
        phone,
        SCREENS.find(({ name }) => name === "a new custom tool")!,
      );
      await expect(button(/^Script/u)(editor.page)).toBeEnabled();
      await expect(text("Script tools are off.")(editor.page)).toHaveCount(0);
      await leave(editor.page);
      const off = await fetch(new URL("/api/admin/phone-switches", phone.bed.interfaceUrl), {
        method: "PUT",
        headers: { "content-type": "application/json", "x-marinara-csrf": "1" },
        body: JSON.stringify({ customToolScripts: false }),
      });
      expect(off.status).toBe(200);
    });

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
      await leave(page);
    });

    test("Import profile refuses a JSON too large for a phone unread, and takes a ZIP of that size", async () => {
      const { page, pick, sent, previewed } = await profileImport(context, phone);
      // Blanks alone are no JSON, so a client that read them would say that instead.
      await pick("marinara-profile.json", Buffer.alloc(PHONE_PROFILE_JSON_LIMIT_BYTES + 1, " "));
      const refused = page.getByRole("status").filter({ hasText: "Profile import failed" });
      await expect(refused).toContainText(/over 32 MB.*choose Download backup in Settings → Data/u);
      expect(sent()).toBe(0);

      await pick("marinara-profile.json", emptyProfile(PHONE_PROFILE_JSON_LIMIT_BYTES));
      await previewed();
      expect(sent()).toBe(1);

      const zip = new AdmZip();
      zip.addFile("marinara-profile.json", emptyProfile());
      zip.addFile("padding.bin", randomBytes(PHONE_PROFILE_JSON_LIMIT_BYTES));
      await pick("marinara-profile.zip", zip.toBuffer());
      await previewed();
      expect(sent()).toBe(2);
      await leave(page);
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
      await leave(page);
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
      await leave(page);
    });
  });
}

test.describe("an agent a phone cannot run, in the phone's own storage", () => {
  const LEFT = agentsFromBackup([
    { id: "haptic", name: "Haptic Feedback" },
    { id: "poker", name: "Poker", entrypoints: SERVER },
    { id: "uno", name: "UNO", entrypoints: SERVER },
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

  test("the installed agents cannot be read again: it stays hidden and keeps its settings", async () => {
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
    await leave(page);
  });

  test("an update lets the phone run it: it opens with its settings, and a save keeps them", async () => {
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
    await leave(page);
  });

  for (const { size, viewport, id, name } of [
    { size: "phone", viewport: PHONE, id: "poker", name: "Poker" },
    { size: "tablet", viewport: TABLET, id: "uno", name: "UNO" },
  ]) {
    test(`Agent organizer on a ${size} says why it is off, and uninstalls it`, async ({ browser }) => {
      const installed = async () => {
        const answer = await fetch(new URL("/api/capability-packages/installed", phone.bed.interfaceUrl));
        return ((await answer.json()) as Array<{ id: string }>).map((item) => item.id);
      };
      const before = await installed();
      expect(before).toContain(id);
      const own = await browser.newContext({ viewport });
      const { page } = await visit(own, phone, {
        name: "Agent organizer",
        ui: () => ({ agentCatalogOpen: true }),
        open: organizerPage("Installed"),
        stays: button(`More for ${name}`),
      });
      const row = page.getByRole("listitem").filter({ hasText: `${name}, for the test.` });
      await expect(NO_PHONE_VERSION(page).and(row.locator("span"))).toBeVisible();
      await uninstall(page, name);
      await expect(toast(page)).toHaveText(`${name} uninstalled. Close the app and open it again to finish removal.`);
      await expect(row).toHaveCount(0);
      expect(await installed()).toEqual(before.filter((left) => left !== id));
      await own.close();
    });
  }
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

  for (const screen of SCREENS.filter(
    ({ both, hidden, says, absent, asks }) => both || hidden || says || absent || asks,
  )) {
    test(`${screen.name}: everything the app leaves out`, async () => {
      const { page, asked } = await visit(context, computer, screen);
      for (const find of screen.both ?? []) await expect.soft(find(page).first()).toBeVisible();
      for (const find of screen.hidden ?? []) await expect.soft(find(page).first()).toBeVisible();
      for (const find of [...(screen.says ?? []), ...(screen.absent ?? [])]) {
        await expect.soft(find(page)).toHaveCount(0);
      }
      for (const path of screen.asks ?? []) expect.soft(asked).toContain(path);
      await leave(page);
    });
  }

  test("in the phone app: a way to another Engine in Settings, and in their search", async ({ browser }) => {
    const [plain] = context.pages();
    const page = plain ?? (await context.newPage());
    const userAgent = `${await page.evaluate(() => navigator.userAgent)} MarinaraEngineApp`;
    await page.close();
    const app = await browser.newContext({ viewport: PHONE, userAgent });
    const advanced = SCREENS.find(({ name }) => name === "Settings, Advanced")!;
    const { page: shown } = await visit(app, computer, advanced);
    // It is a computer's Engine all the same.
    for (const find of advanced.hidden!) await expect.soft(find(shown).first()).toBeVisible();
    await expect.soft(text("You are connected to an Engine on another device.")(shown)).toBeVisible();
    await expect.soft(changeEngine("Switch Engine")(shown)).toBeVisible();
    await expect.soft(changeEngine("Connect to another device")(shown)).toHaveCount(0);
    for (const find of advanced.says!) await expect.soft(find(shown)).toHaveCount(0);
    await settingsSearch(shown).fill("change server");
    await shown.getByRole("button", { name: /Engine in this app/u }).click();
    await expect.soft(changeEngine("Switch Engine")(shown)).toBeInViewport();
    await app.close();
  });

  test("YouTube is told which page its player is on", async () => {
    const { page } = await visit(context, computer, YOUTUBE);
    await askFor(page, "rain");
    const { origin } = new URL(computer.bed.interfaceUrl);
    const told = { at: "https://www.youtube.com/embed/", origin, referrer: `${origin}/` };
    await expect.poll(() => toldYouTube(page)).toEqual(told);
    await leave(page);
  });

  test("in the old Android app: the switch for the status bar in Settings, and in their search", async ({
    browser,
  }) => {
    const app = await browser.newContext({ viewport: PHONE, userAgent: "Mozilla/5.0 (Linux) MarinaraEngine/Android" });
    // What that app gives the page (MainActivity.java), as far as this switch needs it.
    await app.addInitScript(() => {
      let shown = false;
      const bridge = { isStatusBarVisible: () => shown, setStatusBarVisible: (next: boolean) => void (shown = next) };
      Object.assign(window, { MarinaraAndroid: bridge });
    });
    const { page } = await visit(
      app,
      computer,
      SCREENS.find(({ name }) => name === "Settings, General")!,
    );
    await switchOf(STATUS_BAR)(page).click();
    await expect.soft(switchOf(STATUS_BAR)(page)).toBeChecked();
    await settingsSearch(page).fill("status bar");
    await expect.soft(page.getByRole("button", { name: /Android status bar/u })).toBeVisible();
    await app.close();
  });

  test("Import profile takes a JSON too large for a phone", async () => {
    const { page, pick, previewed } = await profileImport(context, computer);
    await pick("marinara-profile.json", emptyProfile(PHONE_PROFILE_JSON_LIMIT_BYTES + 1));
    await previewed();
    await leave(page);
  });

  test("what it says about a restart for a package: to restart Marinara Engine", async () => {
    await restartTexts(context, computer, "computer");
  });
});
