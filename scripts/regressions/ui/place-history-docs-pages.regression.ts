import assert from "node:assert/strict";

// Desktop Back in Docs (QC panel 7 p7-14): the guides index, then a guide picked from it in the same tab, then Back
// went past the index. Each Docs page is a step of its own: Back returns to the index, Forward to the guide.
const stored = new Map<string, string>();
const storage = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => stored.set(key, value),
  removeItem: (key: string) => stored.delete(key),
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};

const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const { useOverhaulStore } = await import("../../../packages/client/src/stores/overhaul.store.js");
const { usePlaceHistory, watchPlaceHistory, goBackPlace, goForwardPlace } =
  await import("../../../packages/client/src/components/overhaul/place-history.js");
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: {
    dispatchEvent: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
    location: { search: "" },
    history: { pushState: () => {}, back: () => {}, go: () => {}, state: null },
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
    localStorage: storage,
  },
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const docsPath = () => useOverhaulStore.getState().docsTabs["docs-1"];

useOverhaulStore.setState({ enabled: true, desktop: true });
const stop = watchPlaceHistory();
await settle();
useOverhaulStore.setState({ docsTabs: { "docs-1": null } as never, activeDocsTab: "docs-1" });
await settle();
useOverhaulStore.getState().setDocsPath("docs-1", "home/keyboard-shortcuts.md");
await settle();
useOverhaulStore.getState().setDocsPath("docs-1", "home/keyboard-shortcuts.md#tabs");
await settle();
const { entries } = usePlaceHistory.getState();
assert.deepEqual(
  entries.slice(-2).map((place) => (place ? `${place.kind}:${place.id}` : "home")),
  ["docs:docs-1|", "docs:docs-1|home/keyboard-shortcuts.md"],
  "the index and the guide are two steps; a heading in the guide is not a third",
);

assert.equal(goBackPlace(), true);
await settle();
assert.equal(docsPath(), null, "Back from the guide shows the guides index");
assert.equal(useOverhaulStore.getState().activeDocsTab, "docs-1");

assert.equal(goForwardPlace(), true);
await settle();
assert.equal(docsPath(), "home/keyboard-shortcuts.md", "Forward shows the guide again");
stop();
console.log("place-history-docs-pages: ok");
