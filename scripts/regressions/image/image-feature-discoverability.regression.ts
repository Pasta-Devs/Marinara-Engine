// Feature discoverability panel (Dec 2026): image features that were out of reach or unexplained.
// m-01 a started game with no downloaded agents still shows its Illustrator card (Game Illustrator switch), and
//      Game Assets says why Generate background is greyed out, with a link to that card.
// m-02 the chat Gallery shows Illustrate and Background greyed out with "Get Illustrator" instead of hiding them,
//      and an Installed search with no match offers the matches on Available.
// m-04 Gallery → Background ends with "Background generated.", not "Agent retry completed".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

await import("../fixtures/vite-module-shim.js");
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};
const clientRequire = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = clientRequire("react");
const { renderToStaticMarkup } = clientRequire("react-dom/server");
// The Node regression host compiles JSX in classic mode through this React; it keeps each button's click handler.
let buttons: Array<{ text: string; onClick?: unknown }> = [];
const textOf = (children: unknown[]): string =>
  children
    .flat(Infinity)
    .map((child) => (typeof child === "string" ? child : ""))
    .join("");
Object.assign(globalThis, {
  React: {
    ...React,
    createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => {
      if (type === "button") buttons.push({ text: textOf(children), onClick: props?.onClick });
      return React.createElement(type, props, ...children);
    },
  },
});
const { I18nextProvider } = await import("../../../packages/client/node_modules/react-i18next/dist/es/index.js");
const { QueryClient, QueryClientProvider } =
  await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
const i18n = clientRequire("i18next").createInstance();
await i18n.init({ lng: "en", keySeparator: false, nsSeparator: false, resources: { en: { translation: en } } });
const draw = (element: unknown, seed?: (client: InstanceType<typeof QueryClient>) => void) => {
  const client = new QueryClient();
  seed?.(client);
  buttons = [];
  return renderToStaticMarkup(
    React.createElement(I18nextProvider, { i18n }, React.createElement(QueryClientProvider, { client }, element)),
  ) as string;
};

// m-01: a game keeps its agent cards with nothing downloaded; a Roleplay chat shows the empty state.
{
  const { showsNoAgentsDownloaded } =
    await import("../../../packages/client/src/features/chat-settings/missing-agent.js");
  assert.equal(showsNoAgentsDownloaded(0, true), false, "a game never swaps its agent cards for the empty state");
  assert.equal(showsNoAgentsDownloaded(0, false), true);
  assert.equal(showsNoAgentsDownloaded(2, false), false);
}

// m-01: Game Assets says why Generate background is greyed out, and its link opens the Illustrator card.
{
  const { gameAssetsIllustratorHintKey, gameImageGenerationOn, openGameIllustratorSettings } =
    await import("../../../packages/client/src/components/game/game-illustrator-hint.js");
  const { CHAT_SETTINGS_SECTION_OPEN_REQUEST_EVENT } =
    await import("../../../packages/client/src/lib/chat-floating-ui-events.js");
  assert.equal(gameAssetsIllustratorHintKey({}, ""), "ui.game.gamesurfacecomponent.backgroundsNeedGameIllustrator");
  assert.equal(
    gameAssetsIllustratorHintKey({ enableSpriteGeneration: true, gameImageConnectionId: " " }, ""),
    "ui.game.gamesurfacecomponent.backgroundsNeedAnImageModel",
  );
  assert.equal(gameAssetsIllustratorHintKey({ enableSpriteGeneration: true, gameImageConnectionId: "img" }, ""), null);
  assert.equal(gameAssetsIllustratorHintKey({ enableSpriteGeneration: true }, "illustrator-img"), null);
  assert.equal(gameImageGenerationOn({ enableSpriteGeneration: true }, "illustrator-img"), true);
  assert.equal(gameImageGenerationOn({ gameImageConnectionId: "img" }, "illustrator-img"), false, "switch off");
  for (const key of [
    "ui.game.gamesurfacecomponent.backgroundsNeedGameIllustrator",
    "ui.game.gamesurfacecomponent.backgroundsNeedAnImageModel",
    "ui.game.gamesurfacecomponent.openIllustratorSettings",
  ])
    assert.ok(en[key], `${key} has English text`);
  const requests: unknown[] = [];
  const target = new EventTarget();
  target.addEventListener(CHAT_SETTINGS_SECTION_OPEN_REQUEST_EVENT, (event) =>
    requests.push((event as CustomEvent).detail),
  );
  (globalThis as { window?: unknown }).window = target;
  try {
    openGameIllustratorSettings("game-1");
  } finally {
    delete (globalThis as { window?: unknown }).window;
  }
  assert.deepEqual(requests, [{ chatId: "game-1", section: "agent:illustrator" }]);
}

// m-02: the Gallery without Illustrator shows Illustrate and Background greyed out, and "Get Illustrator".
{
  const { ChatGalleryPanel } = await import("../../../packages/client/src/features/chat-settings/ChatGalleryPanel.js");
  const { capabilityPackageKeys } = await import("../../../packages/client/src/hooks/use-capability-packages.js");
  const chat = (mode: string) => ({ id: `chat-${mode}`, mode, name: "Chat", metadata: {}, characterIds: [] });
  let asked = 0;
  const getIllustrator = () => void asked++;
  const gallery = (mode: string, loaded = true) =>
    draw(React.createElement(ChatGalleryPanel, { chat: chat(mode), onGetIllustrator: getIllustrator }), (client) => {
      if (loaded) client.setQueryData(capabilityPackageKeys.installed(), []);
    });
  const greyed = (html: string) =>
    [
      ...html.matchAll(
        /<button[^>]*disabled=""[^>]*title="([^"]*)"[^>]*>[\s\S]*?<span[^>]*>([^<]*)<\/span><\/button>/gu,
      ),
    ].map(([, title, label]) => `${label}: ${title}`);
  const roleplay = gallery("roleplay");
  const reason = en["ui.chat.chatgallery.needsTheIllustratorAgent"];
  assert.deepEqual(greyed(roleplay), [`Illustrate: ${reason}`, `Background: ${reason}`], "both stay in view, greyed");
  assert.ok(roleplay.includes(en["ui.chat.chatgallery.illustrateAndBackgroundNeedTheIllustratorAgent"]!));
  const get = buttons.find((button) => button.text === en["ui.chat.chatgallery.getIllustrator"]);
  assert.ok(get, "Get Illustrator is offered");
  (get.onClick as () => void)();
  assert.equal(asked, 1, "Get Illustrator runs the opener it was given");
  assert.deepEqual(greyed(gallery("game")), [`Illustrate: ${reason}`, `Background: ${reason}`]);
  assert.deepEqual(greyed(gallery("conversation")), [], "Conversation has no Illustrate or Background to miss");
  assert.ok(!buttons.some((button) => button.text === en["ui.chat.chatgallery.getIllustrator"]));
  assert.deepEqual(greyed(gallery("roleplay", false)), [], "nothing greyed out before the installed list loads");

  // Get Illustrator opens the agent catalog at Illustrator, beside the Agents panel on a computer.
  const { openIllustratorCatalog } =
    await import("../../../packages/client/src/features/chat-settings/missing-agent.js");
  const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
  openIllustratorCatalog();
  const ui = useUIStore.getState();
  assert.equal(ui.agentCatalogOpen, true);
  assert.equal(ui.agentCatalogInitialPackageId, "illustrator");
  assert.equal(ui.rightPanelOpen && ui.rightPanel, "agents");
}

// m-02: an Installed search with no match offers the matches on Available.
{
  const { availableSearchMatchCount } =
    await import("../../../packages/client/src/components/agents/organizer/organizer-model.js");
  const entry = (id: string, name: string, description: string, tagline?: string) =>
    ({ manifest: { id, name, description }, ...(tagline ? { store: { tagline } } : {}) }) as never;
  const entries = [
    entry("illustrator", "Illustrator", "Draws scenes from the chat."),
    entry("music-dj", "Music DJ", "Plays music.", "Picks a soundtrack"),
    entry("tracker", "Tracker", "Tracks the scene."),
  ];
  const installed = new Set(["tracker"]);
  assert.equal(availableSearchMatchCount(entries, installed, "illustr", "installed"), 1);
  assert.equal(availableSearchMatchCount(entries, installed, "soundtrack", "installed"), 1, "the tagline counts");
  assert.equal(availableSearchMatchCount(entries, installed, "scene", "installed"), 1, "installed ones don't count");
  assert.equal(availableSearchMatchCount(entries, installed, "illustr", "available"), 0, "only from Installed");
  assert.equal(availableSearchMatchCount(entries, installed, "", "installed"), 0, "only for a search");
  assert.ok(en["ui.agents.organizer.searchAvailableCount_other"]?.includes("{{count}}"));
}

// m-04: Gallery → Background ends with "Background generated."; other retries keep their notice.
{
  const { agentRetryNotice } = await import("../../../packages/client/src/lib/agent-retry-notice.js");
  const retry = {
    customLorebookBackfillEmpty: false,
    lorebookKeeperBackfill: false,
    customLorebookBackfill: false,
    agentResultCount: 1,
    isTrackerRetry: false,
    trackerPatchCount: 0,
    wardrobeChangeReceived: false,
    generatedBackground: null,
  };
  assert.deepEqual(agentRetryNotice({ ...retry, generatedBackground: "generated-cabin--2.png" }), {
    tone: "background",
    chosen: "generated-cabin--2.png",
  });
  assert.deepEqual(agentRetryNotice(retry), { tone: "success", message: "generation.agentRetry.done" });
  assert.equal(agentRetryNotice({ ...retry, agentResultCount: 0 })?.tone, "warning");
  assert.equal(agentRetryNotice({ ...retry, customLorebookBackfillEmpty: true }), null);
  assert.equal(en["ui.game.gamesurfacecomponent.backgroundGenerated"], "Background generated.");
}

console.log("image-feature-discoverability: ok");
