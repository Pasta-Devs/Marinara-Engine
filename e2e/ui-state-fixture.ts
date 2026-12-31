import { readFileSync } from "node:fs";
import type { BrowserContext, Page, Route } from "@playwright/test";
import { FIRST_START_STORAGE } from "../scripts/first-start-terms.mjs";
import type { pickPersistedUIState } from "../packages/client/src/stores/ui.store.js";
import { UI_PERSISTENCE } from "../packages/client/src/lib/ui-persistence.js";
import {
  CONVERSATION_MESSAGE_ACTION_IDS,
  ROLEPLAY_MESSAGE_ACTION_IDS,
} from "../packages/client/src/lib/message-action-pins.js";

type PersistedUIState = ReturnType<typeof pickPersistedUIState>;
/** Persisted preferences for a test to seed. */
export type UIStateSeed = Partial<PersistedUIState>;

/** The app's version, which the What's New notice compares with the last one seen. */
export const APP_VERSION = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/**
 * The themes for a theme loop whose tests check no colour: dark, the app's default, alone, because a light run would
 * repeat the same checks. A test that checks a colour, a contrast or a theme token loops over ["dark", "light"].
 */
export const ONE_THEME = ["dark"] as const;

const silencedContexts = new WeakSet<BrowserContext>();
const isolatedContexts = new WeakSet<BrowserContext>();
const syncedContexts = new WeakSet<BrowserContext>();

const UI_SETTINGS_URL = /\/api\/app-settings\/(?:ui|mari-season-[a-z]+)$/;
// One handler for every context, so syncUISettingsWithServer can remove it. A test's own page route still answers
// first: Playwright tries page routes before context routes.
const serveNoSavedUISettings = (route: Route) => route.fulfill({ json: { value: "" } });

/**
 * Runs before the app in every page of a seeded context, so a local run stays quiet on WebKit too (it has no mute
 * switch). The browser mutes every media element while `muted` still reads what the app or a test set, and Web Audio
 * reaches the speakers only through a gain of 0. Playback, its events and play() spies behave as before.
 */
function keepAudioSilent() {
  const media = HTMLMediaElement.prototype;
  const muted = Object.getOwnPropertyDescriptor(media, "muted")!;
  const wanted = new WeakMap<HTMLMediaElement, boolean>();
  const silence = (element: HTMLMediaElement) => {
    if (!wanted.has(element)) wanted.set(element, muted.get!.call(element));
    muted.set!.call(element, true);
  };
  Object.defineProperty(media, "muted", {
    ...muted,
    get(this: HTMLMediaElement) {
      return wanted.has(this) ? wanted.get(this) : muted.get!.call(this);
    },
    set(this: HTMLMediaElement, value: unknown) {
      wanted.set(this, Boolean(value));
      muted.set!.call(this, true);
    },
  });
  const play = media.play;
  media.play = function (this: HTMLMediaElement) {
    silence(this);
    return play.call(this);
  };
  // Elements in the page can start by themselves (autoplay) without play().
  for (const type of ["loadstart", "play"]) {
    window.addEventListener(type, (event) => event.target instanceof HTMLMediaElement && silence(event.target), true);
  }
  // Some WebKit test runtimes have no Web Audio API; media elements are already muted above.
  if (typeof AudioNode === "undefined") return;
  const connect = AudioNode.prototype.connect as (this: AudioNode, ...args: unknown[]) => unknown;
  const zeroGains = new WeakMap<BaseAudioContext, GainNode>();
  AudioNode.prototype.connect = function (this: AudioNode, target: unknown, ...rest: unknown[]) {
    const { context } = this;
    // An offline context renders into a buffer, never to the speakers.
    if (target !== context.destination || context instanceof OfflineAudioContext) {
      return connect.call(this, target, ...rest);
    }
    let zero = zeroGains.get(context);
    if (!zero) {
      zero = context.createGain();
      zero.gain.value = 0;
      connect.call(zero, context.destination);
      zeroGains.set(context, zero);
    }
    connect.call(this, zero, ...rest);
    return target;
  } as typeof AudioNode.prototype.connect;
}

/**
 * Seed current persisted preferences. Migration tests should keep their explicit legacy payloads.
 *
 * The whole browser context is also kept off the UI settings saved on the shared e2e server, as
 * isolateSyncedUISettings does for one page: a test about settings sync calls syncUISettingsWithServer.
 */
export async function seedUIState(
  page: Page | BrowserContext,
  state: UIStateSeed,
  mode: "replace" | "merge" | "if-missing" = "replace",
) {
  // On the context, so pages a test opens later stay quiet too.
  const context = "context" in page ? page.context() : page;
  if (!silencedContexts.has(context)) {
    silencedContexts.add(context);
    await context.addInitScript(keepAudioSilent);
  }
  // ponytail: covers only contexts a test seeds, and it answers before a context route the test added earlier. A
  // custom `test` with a context fixture would cover every page; until then an unseeded page calls
  // isolateSyncedUISettings.
  if (!isolatedContexts.has(context) && !syncedContexts.has(context)) {
    isolatedContexts.add(context);
    await context.route(UI_SETTINGS_URL, serveNoSavedUISettings);
  }
  await page.addInitScript(
    ({ name, version, state, mode, firstStart }) => {
      // The server has the answers too (global-setup.mjs), but a test may answer for the server.
      for (const [key, answer] of Object.entries(firstStart)) localStorage.setItem(key, answer);
      const stored = localStorage.getItem(name);
      if (mode === "if-missing" && stored) return;
      let previous = {};
      if (mode === "merge" && stored) {
        try {
          previous = JSON.parse(stored).state;
        } catch {
          // A fresh fixture can replace malformed browser-local preferences.
        }
      }
      localStorage.setItem(name, JSON.stringify({ state: { ...previous, ...state }, version }));
    },
    // Keep unrelated proofs clear of surprise visits, the one-time chat introduction, the question about the
    // introduction to AI roleplay after the tour (#11696), on its holiday the seasonal theme greeting, and the reply
    // pings. Every message action sits on the bar, as it did before More (#10502), so a
    // spec clicks an action directly. A spec about one of these turns it back on.
    {
      ...UI_PERSISTENCE,
      state: {
        chibiProfessorMariEnabled: false,
        chatWindowIntroDismissed: true,
        aiIntroduction: { status: "no", card: null, choices: {}, made: {}, trail: [] },
        seasonalThemesDisabled: true,
        convoNotificationSound: false,
        rpNotificationSound: false,
        gameNotificationSound: false,
        messageActionPins: {
          roleplay: [...ROLEPLAY_MESSAGE_ACTION_IDS],
          conversation: [...CONVERSATION_MESSAGE_ACTION_IDS],
        },
        ...state,
      },
      mode,
      firstStart: FIRST_START_STORAGE,
    },
  );
}

/**
 * Seed a returning user before the app loads: onboarding done, both side panels shut, every chat mode's first-visit
 * help seen and this version's What's New read. `ui` adds to or overrides those preferences, and `mode` is
 * seedUIState's. `chatId` opens that chat; null opens none, even after a reload.
 */
export async function prepareApp(
  target: Page | BrowserContext,
  {
    chatId,
    ui = {},
    mode,
  }: { chatId?: string | null; ui?: UIStateSeed; mode?: Parameters<typeof seedUIState>[2] } = {},
) {
  await seedUIState(
    target,
    {
      hasCompletedOnboarding: true,
      sidebarOpen: false,
      rightPanelOpen: false,
      chatHelpSeenModes: ["conversation", "roleplay", "game"],
      ...ui,
    },
    mode,
  );
  await target.addInitScript(
    ({ chatId, version }) => {
      localStorage.setItem("marinara:whats-new:seen-version", version);
      if (chatId) localStorage.setItem("marinara-active-chat-id", chatId);
      else if (chatId === null) localStorage.removeItem("marinara-active-chat-id");
    },
    { chatId, version: APP_VERSION },
  );
}

/**
 * Keep this page off the UI settings saved on the shared e2e server. Every test in a shard talks to one
 * server, so settings an earlier test synced (onboarding, Mari packs, accent) would otherwise override
 * what this test seeded. The app finds nothing saved, and its own write-back goes nowhere.
 * seedUIState already does this for its whole context; this is for a page that opens the app unseeded.
 */
export async function isolateSyncedUISettings(page: Page | BrowserContext) {
  await page.route(UI_SETTINGS_URL, serveNoSavedUISettings);
}

/**
 * For a test about settings sync: this page's context reads and saves the shared server's UI settings, or what a
 * context route the test adds serves, despite seedUIState (called before or after). Call it before the app opens,
 * and clear what earlier tests saved there first.
 */
export async function syncUISettingsWithServer(page: Page | BrowserContext) {
  const context = "context" in page ? page.context() : page;
  syncedContexts.add(context);
  if (isolatedContexts.delete(context)) await context.unroute(UI_SETTINGS_URL, serveNoSavedUISettings);
}

/** Keep access notices from obscuring controls in specs unrelated to access configuration. */
export async function mockLoopbackAccess(page: Page | BrowserContext) {
  await page.route("**/api/access/status", (route) =>
    route.fulfill({
      json: {
        loopbackOnly: true,
        host: "127.0.0.1",
        phoneOrigins: [],
        docker: false,
        basicAuth: false,
        loginSource: null,
        loginUser: null,
        adminSecret: true,
        allowlist: false,
        trustedAuthProxy: false,
        passwordlessPeers: [],
        loginKeepsOpen: [],
        viaProxy: false,
        needsCurrentPassword: false,
      },
    }),
  );
}
