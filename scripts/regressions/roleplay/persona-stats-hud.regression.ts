// Exercise the real mutation hook and rendered HUDs without inspecting application source.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type { CharacterStat, PersonaStatsField, PresentCharacter } from "@marinara-engine/shared";

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react");
const { renderToStaticMarkup } = requireClient("react-dom/server");
const { QueryClient, QueryClientProvider } =
  await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js");
const { I18nextProvider, initReactI18next } =
  await import("../../../packages/client/node_modules/react-i18next/dist/es/index.js");
const i18n = requireClient("i18next").createInstance();
await i18n.use(initReactI18next).init({
  lng: "en",
  keySeparator: false,
  resources: { en: { translation: requireClient("./src/localization/locales/en.json") } },
});
Object.assign(globalThis, { React });

const { useTrackerMutations } =
  await import("../../../packages/client/src/features/tracker-panel/hooks/use-tracker-mutations.js");
const { useGameStateStore } = await import("../../../packages/client/src/stores/game-state.store.js");
const {
  createEmptyGameState,
  discardPendingGameStatePatch,
  flushGameStatePatch,
  patchGameStateField,
  patchNpcPortrait,
} = await import("../../../packages/client/src/hooks/use-game-state-patcher.js");
const { usePersonaStatsFieldSettings } =
  await import("../../../packages/client/src/features/tracker-panel/hooks/use-persona-stats-field-settings.js");
const { PersonaStatsPanel, CombinedPlayerPanel } =
  await import("../../../packages/client/src/components/chat/RoleplayHUDPanels.js");
const { PersonaInventoryPanel } =
  await import("../../../packages/client/src/features/tracker-panel/components/sections/PersonaInventoryPanel.js");
const { TrackerWindowProvider } =
  await import("../../../packages/client/src/features/tracker-panel/components/TrackerWindowContext.js");
const { useStatIcons } = await import("../../../packages/client/src/features/tracker-panel/hooks/use-stat-icons.js");

const { toast } = await import("../../../packages/client/node_modules/sonner/dist/index.mjs");

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const noop = () => {};
function render(element: unknown): string {
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(TrackerWindowProvider, { host: {}, children: element }),
      ),
    ),
  );
}
const bar: CharacterStat = { name: "HUD resolve", value: 4, max: 10, color: "var(--primary)" };
const pool: CharacterStat = { name: "HUD mana", value: 7, max: 20, color: "var(--primary)" };
let mutations: ReturnType<typeof useTrackerMutations>;
let patch: { field: string; value: unknown } | undefined;
function MutationProbe() {
  mutations = useTrackerMutations({
    activeChatId: "persona-fields",
    customFields: [],
    personaStats: [bar],
    personaPools: [pool],
    presentCharacters: [],
    quests: [],
    patchField: (field, value) => {
      patch = { field, value };
    },
    patchPlayerStats: noop,
    removeFeaturedCharacterCard: noop,
  });
  return null;
}
render(React.createElement(MutationProbe));
useGameStateStore.setState({
  current: {
    ...createEmptyGameState("persona-fields"),
    personaStats: [bar],
    personaPools: [
      { ...pool, max: 30 },
      { ...pool, name: "HUD stamina" },
    ],
  },
});
mutations!.updatePersonaPools([{ ...pool, value: 9 }]);
assert.deepEqual(
  patch,
  {
    field: "personaPools",
    value: [
      { ...pool, max: 30, value: 9 },
      { ...pool, name: "HUD stamina" },
    ],
  },
  "a pool edit preserves newer maximums and agent-added rows, and patches the pool field",
);
assert.deepEqual(useGameStateStore.getState().current?.personaStats, [bar], "pool edits do not change bars");
useGameStateStore.setState({ current: null });
mutations!.updatePersonaPools([{ ...pool, value: 8 }]);
assert.deepEqual(
  patch,
  { field: "personaPools", value: [{ ...pool, value: 8 }] },
  "the rendered pools are the fallback",
);

let loadedFields: PersonaStatsField[] = [];
function SettingsProbe() {
  loadedFields = usePersonaStatsFieldSettings().fieldsOn;
  return null;
}
render(React.createElement(SettingsProbe));
assert.deepEqual(loadedFields, ["status", "stats"], "loading uses legacy defaults");

let icons: ReturnType<typeof useStatIcons>;
function IconProbe() {
  icons = useStatIcons({
    activeChatId: null,
    activePersona: { id: "persona" } as Parameters<typeof useStatIcons>[0]["activePersona"],
    trackerStatIconOverrides: {
      "persona:persona": [{ name: "Energy", occurrence: 0, icon: "heart" }],
      "persona:persona:pools": [{ name: "Energy", occurrence: 0, icon: "battery" }],
    },
    presentCharacters: [],
    characterProfileColorsById: {},
    resolveProfileCharacterId: () => null,
  });
  return null;
}
render(React.createElement(IconProbe));
assert.equal(icons!.resolvePersonaStatIcon("Energy", 0).value, "heart");
assert.equal(icons!.resolvePersonaStatIcon("Energy", 0, "pools").value, "battery", "pool icons have their own owner");

const optional = {
  personaPools: [pool],
  onUpdatePersonaPools: noop,
  personaOutfit: "HUD velvet coat",
  onUpdatePersonaOutfit: noop,
  personaCustomFields: [{ name: "HUD allegiance", value: "HUD guild" }],
  onUpdatePersonaCustomFields: noop,
};
const surfaces = [
  () => React.createElement(PersonaStatsPanel, { bars: [bar], onUpdate: noop, status: "HUD rested", ...optional }),
  () =>
    React.createElement(CombinedPlayerPanel, {
      showPersona: true,
      showCharacters: false,
      showQuests: false,
      showInventory: false,
      showCustomTracker: false,
      memoryNagPackageIds: [],
      chatId: "persona-fields",
      personaStats: [bar],
      onUpdatePersonaStats: noop,
      personaStatus: "HUD rested",
      characters: [],
      onUpdateCharacters: noop,
      quests: [],
      onUpdateQuests: noop,
      inventoryCurrencies: [],
      inventoryEquipped: [],
      inventory: [],
      onUpdateInventoryCurrencies: noop,
      onUpdateInventoryEquipped: noop,
      onUpdateInventory: noop,
      customTrackerFields: [],
      onUpdateCustomTracker: noop,
      onClose: noop,
      ...optional,
    }),
  () =>
    React.createElement(PersonaInventoryPanel, {
      persona: null,
      status: "HUD rested",
      trackerPanelSide: "right",
      statDisplayMode: "bars",
      resolveStatIcon: {
        resolvePersonaStatIcon: () => ({ value: null, displayIcon: null }),
        setPersonaStatIcon: noop,
        remapPersonaStatIcons: noop,
      },
      personaStats: [bar],
      personaPools: [pool],
      outfit: optional.personaOutfit,
      customFields: optional.personaCustomFields,
      onSaveStatus: noop,
      onUpdatePersonaStats: noop,
      onUpdatePersonaPools: noop,
      onSaveOutfit: noop,
      onUpdateCustomFields: noop,
      onAddPersonaStat: noop,
      deleteMode: false,
      addMode: false,
      queuePersonaPortraitSave: noop,
      flushPersonaPortraitSave: noop,
    }),
];
const markers: Record<PersonaStatsField, string> = {
  status: "HUD rested",
  stats: "HUD resolve",
  pools: "HUD mana",
  outfit: "HUD velvet coat",
  customFields: "HUD guild",
};
function settings(fieldsOn?: PersonaStatsField[]) {
  client.setQueryData(
    ["agents"],
    [{ type: "persona-stats", settings: JSON.stringify(fieldsOn ? { personaFieldsOn: fieldsOn } : {}) }],
  );
}
for (const surface of surfaces) {
  settings();
  const defaultMarkup = render(surface());
  settings(["status", "stats"]);
  assert.equal(render(surface()), defaultMarkup, "explicit defaults preserve the rendered markup");
  for (const [field, marker] of Object.entries(markers)) {
    assert.equal(
      defaultMarkup.includes(marker),
      field === "status" || field === "stats",
      `default visibility: ${field}`,
    );
  }
  for (const selected of Object.keys(markers) as PersonaStatsField[]) {
    settings([selected]);
    const markup = render(surface());
    for (const [field, marker] of Object.entries(markers)) {
      assert.equal(markup.includes(marker), field === selected, `only ${selected} is on: ${field}`);
    }
  }
  settings(Object.keys(markers) as PersonaStatsField[]);
  const allMarkup = render(surface());
  for (const marker of Object.values(markers))
    assert.ok(allMarkup.includes(marker), "all enabled fields render together");
  settings(["pools"]);
  const emptyPools = render(React.cloneElement(surface(), { personaPools: [] }));
  assert.ok(!emptyPools.includes(markers.pools), "empty pools do not render a pool row");
  settings([]);
  const hiddenMarkup = render(surface());
  for (const marker of Object.values(markers)) assert.ok(!hiddenMarkup.includes(marker), "all fields can be hidden");
}

// A custom agent of a tracker result type turns on that tracker's section, with its own persona fields (#11762).
{
  const { chatKeys } = await import("../../../packages/client/src/lib/chat-keys.js");
  const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");
  const { useTrackerPanelModel } =
    await import("../../../packages/client/src/features/tracker-panel/hooks/use-tracker-panel-model.js");
  const chatId = "custom-agents-only";
  // Server rendering reads the store's initial state.
  const initialChatState = useChatStore.getInitialState();
  initialChatState.activeChatId = chatId;
  const own = (type: string, resultType: string, extra: Record<string, unknown> = {}) => ({
    type,
    settings: JSON.stringify({
      resultType,
      customCapabilities: { edit_trackers: true },
      customAgentPermissionsExplicit: true,
      ...extra,
    }),
  });
  client.setQueryData(
    ["agents"],
    [
      { type: "persona-stats", settings: JSON.stringify({ personaFieldsOn: ["pools"] }) },
      own("own-persona", "persona_stats_update", { personaFieldsOn: ["outfit"] }),
      own("own-fields", "custom_tracker_update"),
      own("own-world", "game_state_update"),
      own("own-cast", "character_tracker_update"),
      own("own-items", "inventory_tracker_update"),
      own("powerless", "custom_tracker_update", { customCapabilities: {} }),
      own("own-imported", "custom_tracker_update", { customAgentImportSource: "file" }),
    ],
  );
  const openChat = (activeAgentIds: string[], enableAgents = true) =>
    client.setQueryData(chatKeys.detail(chatId), {
      id: chatId,
      mode: "roleplay",
      characterIds: [],
      metadata: { enableAgents, activeAgentIds },
    });
  const shownSections = () => {
    let sections: string[] = [];
    render(
      React.createElement(() => {
        sections = useTrackerPanelModel({
          activeChatId: chatId,
          presentCharacters: [],
          trackerPanelSectionOrder: ["world", "persona", "characters", "inventory", "quests", "custom"],
          trackerPanelUseExpressionSprites: false,
        }).orderedTrackerSections;
        return null;
      }),
    );
    return sections;
  };
  for (const [agent, section] of [
    ["own-world", "world"],
    ["own-persona", "persona"],
    ["own-cast", "characters"],
    ["own-items", "inventory"],
    ["own-fields", "custom"],
  ] as const) {
    openChat([agent]);
    assert.deepEqual(shownSections(), [section], `${agent} alone turns on its section`);
    openChat([agent], false);
    assert.deepEqual(shownSections(), [], `${agent} shows nothing with agents off`);
  }
  openChat(["powerless"]);
  assert.deepEqual(shownSections(), [], "an agent without Edit trackers turns nothing on");

  openChat(["own-imported"]);
  assert.deepEqual(shownSections(), ["custom"], "an imported agent turns its section on before the policy arrives");
  // Each server render mounts a new observer. Keep the failed result as a mounted panel would see it.
  const policyKey = ["agents", "policy", "import"];
  client.setQueryDefaults(policyKey, { retryOnMount: false });
  const failPolicyRequest = () =>
    client.prefetchQuery({
      queryKey: policyKey,
      queryFn: async () => {
        throw new Error("Policy unavailable");
      },
      retry: false,
      staleTime: 0,
    });
  await failPolicyRequest();
  assert.deepEqual(shownSections(), [], "an imported agent cannot turn on a section after the policy request fails");
  openChat(["own-imported", "own-world"]);
  assert.deepEqual(shownSections(), ["world"], "a local agent still turns on its section");
  openChat(["own-imported"]);
  for (const enabled of [true, false]) {
    client.setQueryData(policyKey, { enabled });
    assert.deepEqual(shownSections(), enabled ? ["custom"] : [], `imports ${enabled ? "on" : "off"}`);
    await failPolicyRequest();
    assert.equal(client.getQueryState(policyKey)?.status, "error");
    assert.deepEqual(shownSections(), enabled ? ["custom"] : [], "a failed refresh keeps the last import policy");
  }

  const rerunnable = () =>
    render(React.cloneElement(surfaces[0]!(), { onRerunSingleTracker: noop })).includes("Re-run persona tracker");
  openChat(["own-persona"]);
  for (const surface of surfaces) {
    const markup = render(surface());
    assert.ok(markup.includes(markers.outfit), "the custom agent's own persona fields show");
    assert.ok(!markup.includes(markers.pools), "the Persona Stats agent is off, so its fields do not decide");
  }
  assert.equal(rerunnable(), false, "there is no Persona Stats agent to run again");
  openChat(["persona-stats", "own-persona"]);
  for (const surface of surfaces) {
    const markup = render(surface());
    assert.ok(markup.includes(markers.pools) && !markup.includes(markers.outfit), "the Persona Stats agent decides");
  }
  assert.equal(rerunnable(), true, "the Persona Stats agent can run again");
  initialChatState.activeChatId = null;
}

// A picked NPC portrait is sent until the server confirms it.
{
  const chatId = "npc-picks";
  const npcs = [{ characterId: "npc-a", name: "Alice", mood: "calm" }];
  const sent: Array<Record<string, unknown>> = [];
  let answer: (status: number) => void = () => {};
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)));
    const status = await new Promise<number>((resolve) => (answer = resolve));
    return new Response("{}", { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const requests = async (count: number) => {
    const deadline = Date.now() + 10_000;
    while (sent.length < count && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(sent.length, count, "the edit was sent");
  };
  const picksIn = (index: number): Record<string, string> =>
    Object.fromEntries(sent[index]!.npcPortraitPicks as Array<[string, string]>);
  const edit = (mood: string) => patchGameStateField(chatId, "presentCharacters", [{ ...npcs[0], mood }]);
  try {
    // An edit made while the trackers update is based on values about to be replaced, so it is refused out loud.
    useGameStateStore.setState({ current: createEmptyGameState(chatId), isRefreshing: true });
    const shownToasts = () => toast.getToasts().map((shown: { id: unknown }) => shown.id);
    assert.deepEqual(shownToasts(), []);
    edit("lost");
    patchNpcPortrait(chatId, npcs, "Alice", "lost.png");
    await flushGameStatePatch(chatId);
    assert.deepEqual(useGameStateStore.getState().current?.presentCharacters, []);
    assert.equal(sent.length, 0, "a refused edit is not sent");
    assert.deepEqual(shownToasts(), ["tracker-edit-while-updating"], "one message for both edits");

    useGameStateStore.setState({ current: createEmptyGameState(chatId), isRefreshing: false });
    patchNpcPortrait(chatId, npcs, "Alice", "first.png");
    const firstFlush = flushGameStatePatch(chatId);
    await requests(1);
    assert.equal(picksIn(0).Alice, "first.png");
    edit("tired");
    answer(200);
    await firstFlush;
    const moodFlush = flushGameStatePatch(chatId);
    await requests(2);
    // The queue keeps an unconfirmed pick, which a reload would otherwise lose.
    assert.equal(picksIn(1).Alice, "first.png", "an edit made before the pick was confirmed repeats it");
    answer(200);
    await moodFlush;

    patchNpcPortrait(chatId, npcs, "Alice", "second.png");
    const failedFlush = flushGameStatePatch(chatId);
    await requests(3);
    patchNpcPortrait(chatId, npcs, "Bob", "bob.png");
    patchNpcPortrait(chatId, npcs, "__proto__", "odd.png");
    answer(500);
    await assert.rejects(failedFlush);
    const againFlush = flushGameStatePatch(chatId);
    await requests(4);
    assert.equal(picksIn(3).Alice, "second.png", "a failed pick is sent again");
    assert.equal(picksIn(3).Bob, "bob.png", "with a pick made meanwhile");
    assert.ok(JSON.stringify(sent[3]).includes('["__proto__","odd.png"]'), "for any name");
    answer(200);
    await againFlush;
  } finally {
    discardPendingGameStatePatch(chatId);
    globalThis.fetch = realFetch;
  }
}

// A reply lets go of its chat before its last tracker read. An empty answer must not end a tracker re-run's reload,
// or a portrait waiting for that reload finds no tracker to go to.
{
  // The hook and the game's audio player it loads expect a page.
  const page = new EventTarget();
  Object.assign(globalThis, {
    Audio: class extends EventTarget {},
    document: Object.assign(new EventTarget(), { visibilityState: "visible", hasFocus: () => true }),
    window: globalThis,
    location: { hostname: "localhost" },
    addEventListener: page.addEventListener.bind(page),
    removeEventListener: page.removeEventListener.bind(page),
    dispatchEvent: page.dispatchEvent.bind(page),
    requestAnimationFrame: (run: (time: number) => void) => setTimeout(() => run(Date.now()), 0),
    cancelAnimationFrame: clearTimeout,
  });
  const stored = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => void stored.set(key, value),
      removeItem: (key: string) => void stored.delete(key),
    },
  });
  const { useGenerate } = await import("../../../packages/client/src/hooks/use-generate.js");
  const { useDeleteMessage } = await import("../../../packages/client/src/hooks/use-chats.js");
  const { chatKeys } = await import("../../../packages/client/src/lib/chat-keys.js");
  const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");
  const chatId = "tracker-reads";
  const tracker = { ...createEmptyGameState(chatId), messageId: "reply" };
  client.setQueryData(chatKeys.detail(chatId), { id: chatId, mode: "roleplay", metadata: { enableAgents: true } });
  useChatStore.setState({ activeChatId: chatId });
  let hook!: ReturnType<typeof useGenerate>;
  render(
    React.createElement(() => {
      hook = useGenerate();
      return null;
    }),
  );
  const reads: Array<(body: unknown) => void> = [];
  const retries: Array<() => void> = [];
  const realFetch = globalThis.fetch;
  const edits: string[] = [];
  let editSaved = Promise.resolve();
  let editStatus = 200;
  let finishPortrait: ((path: string) => void) | undefined;
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (init?.method === "PATCH") {
      edits.push(String(init.body));
      await editSaved;
      return new Response("{}", { status: editStatus, headers: { "content-type": "application/json" } });
    }
    if (url.includes("/retry-agents")) {
      await new Promise<void>((resolve) => retries.push(resolve));
      return new Response('data: {"type":"done","data":null}\n\n', {
        headers: { "content-type": "text/event-stream" },
      });
    }
    if (url.endsWith("/api/generate")) {
      return new Response('data: {"type":"done","data":null}\n\n', {
        headers: { "content-type": "text/event-stream" },
      });
    }
    if (url.endsWith(`/avatars/npc/${chatId}/generate`)) {
      const avatarPath = await new Promise<string>((resolve) => (finishPortrait = resolve));
      return new Response(JSON.stringify({ avatarPath }), { headers: { "content-type": "application/json" } });
    }
    if (!url.includes("/game-state")) {
      const empty = url.includes("/messages") ? "[]" : "{}";
      return new Response(empty, { headers: { "content-type": "application/json" } });
    }
    const body = await new Promise<unknown>((resolve) => reads.push(resolve));
    return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const until = async (done: () => boolean, what: string) => {
    const deadline = Date.now() + 10_000;
    while (!done() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 5));
    assert.ok(done(), what);
  };
  try {
    useGameStateStore.setState({ current: tracker, isRefreshing: false });
    const reply = hook.generate({ chatId, connectionId: null });
    await until(() => reads.length === 1, "the reply reads the tracker last");
    const rerun = hook.retryAgents(chatId, ["character-tracker"]);
    await until(() => retries.length === 1, "the tracker runs");
    reads[0]!(null);
    await reply;
    const during = useGameStateStore.getState();
    assert.equal(during.isRefreshing, true, "an older read does not end the tracker's reload");
    assert.equal(during.current?.messageId, "reply", "or clear the tracker");
    retries[0]!();
    await until(() => reads.length === 2, "the tracker's re-run reads once more");
    reads[1]!({ ...tracker, location: "Harbor" });
    await rerun;
    const after = useGameStateStore.getState();
    assert.equal(after.isRefreshing, false);
    assert.equal(after.current?.location, "Harbor");

    // An edit made while a reply reads the tracker stays on screen, though that answer does not have it.
    const nextReply = hook.generate({ chatId, connectionId: null });
    await until(() => reads.length === 3, "the next reply reads the tracker last");
    patchGameStateField(chatId, "location", "Tower");
    let finishEdit = () => {};
    editSaved = new Promise<void>((resolve) => (finishEdit = resolve));
    reads[2]!({ ...tracker, location: "Harbor" });
    await until(() => edits.some((edit) => edit.includes("Tower")), "the edit is saved");
    // Nor does one made while the first is being saved.
    patchGameStateField(chatId, "time", "Dusk");
    finishEdit();
    await until(() => reads.length === 4, "it reads again");
    assert.equal(useGameStateStore.getState().current?.location, "Tower", "the older answer does not undo the edit");
    reads[3]!({ ...tracker, location: "Tower" });
    await until(() => reads.length === 5, "and once more for the second edit");
    assert.ok(edits.at(-1)?.includes("Dusk"), "which is saved by then");
    assert.equal(useGameStateStore.getState().current?.time, "Dusk", "nor the second edit");
    reads[4]!({ ...tracker, location: "Tower", time: "Dusk", weather: "Rain" });
    await nextReply;
    await until(() => useGameStateStore.getState().current?.weather === "Rain", "the later answer is shown");
    assert.equal(useGameStateStore.getState().current?.location, "Tower");

    // An edit that cannot be saved stays too, as no answer can have it.
    let lastReplyDone = false;
    const lastReply = hook.generate({ chatId, connectionId: null }).then(() => (lastReplyDone = true));
    await until(() => reads.length === 6, "the last reply reads the tracker");
    editStatus = 500;
    patchGameStateField(chatId, "location", "Cellar");
    reads[5]!({ ...tracker, location: "Tower" });
    await until(() => lastReplyDone || reads.length > 6, "the save fails");
    assert.equal(reads.length, 6, "the tracker is not read without the edit");
    await lastReply;
    assert.equal(useGameStateStore.getState().current?.location, "Cellar", "an unsaved edit stays on screen");
    discardPendingGameStatePatch(chatId);

    // Nor does a save the server never answers hold up the end of the reply.
    const stuckReply = hook.generate({ chatId, connectionId: null });
    await until(() => reads.length === 7, "the reply reads the tracker");
    editStatus = 200;
    editSaved = new Promise(() => {});
    const realSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = ((run: () => void, ms?: number) =>
      realSetTimeout(run, ms === 15_000 ? 100 : ms)) as typeof setTimeout;
    try {
      patchGameStateField(chatId, "location", "Attic");
      reads[6]!({ ...tracker, location: "Tower" });
      let finished = false;
      void stuckReply.then(() => (finished = true));
      await until(() => finished, "the reply finishes though the save does not");
    } finally {
      globalThis.setTimeout = realSetTimeout;
    }
    assert.equal(useGameStateStore.getState().current?.location, "Attic", "with the edit on screen");
    discardPendingGameStatePatch(chatId);
    editSaved = Promise.resolve();

    // A portrait on its way is left out of the reply a delete brings back, also when that reply's tracker is the newer.
    const npc = { characterId: "npc-a", name: "Alice", mood: "calm" } as PresentCharacter;
    const shown = { ...tracker, createdAt: "2026-01-01T00:00:00.000Z", presentCharacters: [npc] };
    useGameStateStore.setState({ current: shown, isRefreshing: false });
    let removeReply!: ReturnType<typeof useDeleteMessage>;
    let portraits!: ReturnType<typeof useTrackerMutations>;
    render(
      React.createElement(() => {
        removeReply = useDeleteMessage(chatId);
        portraits = useTrackerMutations({
          activeChatId: chatId,
          customFields: [],
          personaStats: [],
          personaPools: [],
          presentCharacters: [npc],
          quests: [],
          patchField: (field, value) => patchGameStateField(chatId, field, value),
          patchPlayerStats: noop,
          removeFeaturedCharacterCard: noop,
        });
        return null;
      }),
    );
    const drawing = portraits.generateAvatar(0, false);
    await until(() => !!finishPortrait, "the portrait is being made");
    await removeReply.mutateAsync("reply");
    await until(() => reads.length === 8, "the delete reads the tracker");
    reads[7]!({ ...shown, messageId: "reply-before", createdAt: "2026-01-02T00:00:00.000Z" });
    await until(() => useGameStateStore.getState().current?.messageId === "reply-before", "the reply before is shown");
    finishPortrait!(`/api/avatars/npc/${chatId}/alice.png`);
    await drawing;
    assert.equal(
      useGameStateStore.getState().current?.presentCharacters[0]?.avatarPath,
      undefined,
      "the reply before keeps its own picture",
    );
  } finally {
    globalThis.fetch = realFetch;
  }
}
client.clear();
console.log("persona-stats-hud regression passed");
