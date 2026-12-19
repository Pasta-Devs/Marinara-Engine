// Exercise the real mutation hook and rendered HUDs without inspecting application source.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import type { CharacterStat, PersonaStatsField } from "@marinara-engine/shared";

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

// A picked NPC portrait keeps its time when it is sent again, so the server can tell it from a newer pick.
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
  const picksIn = (index: number) =>
    sent[index]!.npcPortraitPicks as Record<string, { path: string; pickedAt: number }>;
  const edit = (mood: string) => patchGameStateField(chatId, "presentCharacters", [{ ...npcs[0], mood }]);
  try {
    useGameStateStore.setState({ current: createEmptyGameState(chatId), isRefreshing: false });
    patchNpcPortrait(chatId, npcs, "Alice", "first.png");
    const firstFlush = flushGameStatePatch(chatId);
    await requests(1);
    const { path, pickedAt } = picksIn(0).Alice!;
    assert.equal(path, "first.png");
    assert.ok(Math.abs(Date.now() - pickedAt) < 60_000, "a pick has its time");
    edit("tired");
    answer(200);
    await firstFlush;
    const moodFlush = flushGameStatePatch(chatId);
    await requests(2);
    // The queue keeps an unconfirmed pick, which a reload would otherwise lose.
    assert.deepEqual(picksIn(1), picksIn(0), "an edit made before the pick was confirmed repeats it unchanged");
    answer(200);
    await moodFlush;

    patchNpcPortrait(chatId, npcs, "Alice", "second.png");
    const failedFlush = flushGameStatePatch(chatId);
    await requests(3);
    patchNpcPortrait(chatId, npcs, "Bob", "bob.png");
    answer(500);
    await assert.rejects(failedFlush);
    const againFlush = flushGameStatePatch(chatId);
    await requests(4);
    assert.deepEqual(picksIn(3).Alice, picksIn(2).Alice, "a failed pick is sent again unchanged");
    assert.equal(picksIn(3).Bob!.path, "bob.png", "with a pick made meanwhile");
    answer(200);
    await againFlush;
  } finally {
    discardPendingGameStatePatch(chatId);
    globalThis.fetch = realFetch;
  }
}
client.clear();
console.log("persona-stats-hud regression passed");
