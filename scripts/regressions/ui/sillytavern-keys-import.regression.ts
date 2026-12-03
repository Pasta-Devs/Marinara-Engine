// "Use SillyTavern keys" on the SillyTavern import: the defaults stay as they are (Enter adds a line in Roleplay,
// arrow-key swipes off), and applying it turns on exactly Enter sends in Roleplay and Left/Right Arrow swipes,
// leaving every other mode's Send on Enter alone.
import assert from "node:assert/strict";

const uiStorage = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => uiStorage.get(key) ?? null,
    setItem: (key: string, value: string) => uiStorage.set(key, value),
    removeItem: (key: string) => uiStorage.delete(key),
  },
});
const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");
const { applySillyTavernKeys } = await import("../../../packages/client/src/lib/sillytavern-keys.js");

const keys = () => {
  const s = useUIStore.getState();
  return {
    enterToSendRP: s.enterToSendRP,
    enterToSendConvo: s.enterToSendConvo,
    enterToSendGame: s.enterToSendGame,
    enterToSendProfessorMari: s.enterToSendProfessorMari,
    intuitiveSwipeNavigation: s.intuitiveSwipeNavigation,
  };
};

const before = keys();
assert.equal(before.enterToSendRP, false, "Enter adds a line in Roleplay by default");
assert.equal(before.intuitiveSwipeNavigation, false, "Arrow-key swipes are off by default");

// Someone who turned Enter off in Conversation keeps that choice.
useUIStore.getState().setEnterToSendConvo(false);
applySillyTavernKeys();
assert.deepEqual(keys(), {
  ...before,
  enterToSendConvo: false,
  enterToSendRP: true,
  intuitiveSwipeNavigation: true,
});

// Applying it twice changes nothing more.
applySillyTavernKeys();
assert.equal(keys().enterToSendRP, true);
assert.equal(keys().intuitiveSwipeNavigation, true);

console.log("sillytavern-keys-import: ok");
