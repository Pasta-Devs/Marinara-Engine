import assert from "node:assert/strict";

// A saved new-layout state whose lists are not lists (an older or damaged copy) loads with the defaults for those
// fields instead of crashing the app on the first `.filter` of them ("e.filter is not a function").
const memory = new Map<string, string>();
memory.set(
  "marinara-overhaul-layout",
  JSON.stringify({
    version: 4,
    state: {
      enabled: true,
      tabs: [{ kind: "chat", id: "a" }, null, { kind: "character" }],
      libraryFlatPages: { characters: true },
      tabGroups: [],
      docsTabs: "broken",
      sidePane: "library",
    },
  }),
);
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
    removeItem: (key: string) => memory.delete(key),
  },
});
// zustand's saved-state storage reads `window.localStorage`.
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { localStorage: globalThis.localStorage, addEventListener: () => {}, removeEventListener: () => {} },
});
const warn = console.warn;
console.warn = () => {};
try {
  const { useOverhaulStore } = await import("../../../packages/client/src/stores/overhaul.store.js");
  await useOverhaulStore.persist.rehydrate();
  const state = useOverhaulStore.getState();
  assert.deepEqual(
    state.tabs.map((tab) => tab.id),
    ["a"],
    "only well-formed tabs come back",
  );
  assert.ok(Array.isArray(state.libraryFlatPages));
  assert.ok(state.tabGroups && typeof state.tabGroups === "object" && !Array.isArray(state.tabGroups));
  assert.equal(typeof state.docsTabs, "object");
  assert.equal(state.sidePane, "library", "the well-formed fields are kept");

  // A whole saved copy that is not an object loads the defaults.
  memory.set("marinara-overhaul-layout", JSON.stringify({ version: 4, state: "nope" }));
  await useOverhaulStore.persist.rehydrate();
  assert.ok(Array.isArray(useOverhaulStore.getState().tabs));
} finally {
  console.warn = warn;
}
