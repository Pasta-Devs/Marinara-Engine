import assert from "node:assert/strict";

// QC panel 8 V-59 / owner call O-10 (option a): the top-bar Library button. From hidden it opens the sidebar on the
// Library; while the sidebar shows Chats it switches to the Library; only while the Library shows does it hide the
// sidebar. It is lit only while the Library shows.
const memory = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => void memory.set(key, value),
    removeItem: (key: string) => void memory.delete(key),
    clear: () => memory.clear(),
    key: () => null,
    length: 0,
  },
});

const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const { useOverhaulStore } = await import("../../../packages/client/src/stores/overhaul.store.js");
const { libraryButtonOn, pressLibraryButton } = await import(
  "../../../packages/client/src/components/overhaul/library-navigation.js"
);

const state = () => ({ open: useUIStore.getState().rightPanelOpen, pane: useOverhaulStore.getState().sidePane });
const lit = () => libraryButtonOn(state().open, state().pane);

useUIStore.getState().closeRightPanel();
useOverhaulStore.getState().setSidePane("chats");
assert.equal(lit(), false);

pressLibraryButton();
assert.deepEqual(state(), { open: true, pane: "library" }, "from hidden: the sidebar opens on the Library");
assert.equal(lit(), true);

useOverhaulStore.getState().setSidePane("chats");
assert.equal(lit(), false, "not lit while the sidebar shows Chats");
pressLibraryButton();
assert.deepEqual(state(), { open: true, pane: "library" }, "on Chats: switches to the Library, keeps the sidebar");

pressLibraryButton();
assert.equal(state().open, false, "on the Library: hides the sidebar");
assert.equal(lit(), false);

console.log("library button press ok");
