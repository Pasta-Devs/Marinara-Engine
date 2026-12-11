import assert from "node:assert/strict";

// Owner's call on QC panel 7 (p2-04): in the new layout, New character / persona / lorebook / preset opens a draft
// editor (the item's detail id "__new__", NewItemDraft.tsx) instead of a create window, from every entry point that
// asked for the window (the Library pages, Search, the command center). Nothing is created until Save. The quick
// window stays only for a persona made from a chat's persona picker, which becomes that chat's persona in place.
// The classic layout keeps its windows.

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

const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const { useOverhaulStore } = await import("../../../packages/client/src/stores/overhaul.store.js");

const reset = () => {
  useUIStore.setState({
    modal: null,
    characterDetailId: null,
    personaDetailId: null,
    lorebookDetailId: null,
    presetDetailId: null,
    newDraftProps: null,
  });
};

useOverhaulStore.setState({ enabled: true });
const cases = [
  ["create-character", "characterDetailId"],
  ["create-persona", "personaDetailId"],
  ["create-lorebook", "lorebookDetailId"],
  ["create-preset", "presetDetailId"],
] as const;
for (const [modal, field] of cases) {
  reset();
  useUIStore.getState().openModal(modal, { defaultName: "Tess" });
  const state = useUIStore.getState();
  assert.equal(state.modal, null, `${modal} opens no window`);
  assert.equal(state[field], "__new__", `${modal} opens the draft editor`);
  assert.equal(state.newDraftProps?.defaultName, "Tess", `${modal} keeps the starting name`);
}

// A lorebook made from a character's editor stays linked to it.
reset();
useUIStore.getState().openModal("create-lorebook", { characterId: "c1", defaultCategory: "character" });
assert.equal(useUIStore.getState().newDraftProps?.characterId, "c1");

// The chat persona picker's quick window stays.
reset();
useUIStore.getState().openModal("create-persona", { forChatId: "chat1" });
assert.equal(useUIStore.getState().modal?.type, "create-persona");
assert.equal(useUIStore.getState().personaDetailId, null);

// Classic layout: the windows as before.
useOverhaulStore.setState({ enabled: false });
reset();
useUIStore.getState().openModal("create-character");
assert.equal(useUIStore.getState().modal?.type, "create-character");
assert.equal(useUIStore.getState().characterDetailId, null);

console.log("library new draft: ok");
