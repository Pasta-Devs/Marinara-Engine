import assert from "node:assert/strict";

// #10015 D4c: the open card editor follows the card's library. The store persists, which needs storage.
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
});
const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const store = () => useUIStore.getState();

// A character editor whose card is filed under Personas swaps to the persona editor in place.
store().openPersonaDetail("other-persona");
store().openCharacterDetail("moved");
const historyBefore = store().mainSurfaceHistory.length;
store().routeCardEditorToLibrary("moved", "persona");
assert.equal(store().personaDetailId, "moved", "the persona editor holds the card");
assert.equal(store().characterDetailId, null, "the character editor is closed");
assert.equal(store().mainSurfaceHistory.length, historyBefore, "the swap adds no Back step");

// And back again.
store().routeCardEditorToLibrary("moved", "character");
assert.equal(store().characterDetailId, "moved");
assert.equal(store().personaDetailId, null);
assert.equal(store().mainSurfaceHistory.length, historyBefore);

// A card that is not the open one changes nothing.
store().routeCardEditorToLibrary("someone-else", "persona");
assert.equal(store().characterDetailId, "moved", "another card's library doesn't touch the open editor");
assert.equal(store().personaDetailId, null);

// With the card library open, its tab and selection follow the card.
useUIStore.setState({ characterLibraryOpen: true, cardLibraryKind: "characters" });
store().routeCardEditorToLibrary("moved", "persona");
assert.equal(store().cardLibraryKind, "personas");
assert.equal(store().personaLibrarySelectedId, "moved");

process.stdout.write("Card editor library routing regression passed.\n");
