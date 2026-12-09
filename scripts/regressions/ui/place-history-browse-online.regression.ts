import assert from "node:assert/strict";

// Desktop Back (QC panel 5 p1-01): Docs, then Home, then "Find characters" (Browse online), then Back landed on Docs,
// because Browse online over Home was recorded as Home. Browse online is a place of its own; Back returns to Home.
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
const { goHome } = await import("../../../packages/client/src/components/overhaul/OverhaulTopBar.js");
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
const keys = () => {
  const { entries, index } = usePlaceHistory.getState();
  return { places: entries.map((place) => (place ? `${place.kind}:${place.id}` : "home")), index };
};

useOverhaulStore.setState({ enabled: true, desktop: true });
const stop = watchPlaceHistory();
await settle();
useOverhaulStore.setState({
  docsTabs: { ...useOverhaulStore.getState().docsTabs, "home/index.md": "home/index.md" } as never,
  activeDocsTab: "home/index.md",
});
await settle();
goHome();
await settle();
useUIStore.getState().openBotBrowser();
await settle();
assert.equal(useUIStore.getState().botBrowserOpen, true);
assert.deepEqual(keys().places.slice(-3), ["docs:home/index.md|home/index.md", "home", "library:browse-online:cards"]);
assert.equal(usePlaceHistory.getState().canBack, true, "Back is on while Browse online is shown");

assert.equal(goBackPlace(), true);
await settle();
assert.equal(useUIStore.getState().botBrowserOpen, false, "Back closes Browse online");
assert.equal(useOverhaulStore.getState().activeDocsTab, null, "and lands on Home, not Docs");
assert.equal(keys().places[keys().index], "home");

assert.equal(goForwardPlace(), true);
await settle();
assert.equal(useUIStore.getState().botBrowserOpen, true, "Forward opens Browse online again");
stop();
console.log("place-history-browse-online: ok");
