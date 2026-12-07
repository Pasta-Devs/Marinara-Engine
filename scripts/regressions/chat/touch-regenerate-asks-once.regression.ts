// Touch Regenerate and new swipes asked "Generate a new reply?" every time, while a computer never asks (QC panel 3,
// p2-13 and p5-09). It asks the first time only: picking Generate turns the question off, and Settings turns it back
// on. Only a swipe gesture past the newest reply asks: a labelled button ("Generate another swipe", Regenerate) is
// deliberate and never asks, on any device (QC panel 5, X13). Driven through the confirmation ChatArea runs before a
// regenerate, with the real stores and dialog.
import assert from "node:assert/strict";

const realWarn = console.warn;
console.warn = (...args: unknown[]) => {
  if (String(args[0]).includes("zustand persist")) return;
  realWarn(...args);
};
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
let coarse = true;
Object.defineProperty(globalThis, "window", {
  configurable: true,
  value: { matchMedia: (query: string) => ({ matches: query === "(pointer: coarse)" && coarse }) },
});

const { confirmTouchRegenerate } =
  await import("../../../packages/client/src/components/chat/touch-regenerate-confirm.js");
const { resolveActiveDialog } = await import("../../../packages/client/src/lib/app-dialogs.js");
const { useDialogStore } = await import("../../../packages/client/src/stores/dialog.store.js");
const { useUIStore } = await import("../../../packages/client/src/stores/ui.store.js");

const localize = (key: string) => key;
const ask = async (answer: string | null, source: "button" | "swipe-gesture" = "swipe-gesture") => {
  const pending = confirmTouchRegenerate(localize, source);
  await Promise.resolve();
  const dialog = useDialogStore.getState().dialog as { kind: string; choices?: { key: string }[] } | null;
  if (dialog) resolveActiveDialog(answer);
  return { asked: dialog, go: await pending };
};

useUIStore.getState().setConfirmTouchRegenerate(true);
let result = await ask(null, "button");
assert.equal(result.asked, null, "a tap on Generate another swipe or Regenerate never asks, even on touch");
assert.equal(result.go, true);
assert.equal(useUIStore.getState().confirmTouchRegenerate, true, "...and the swipe gesture still asks later");

result = await ask(null);
assert.ok(result.asked, "the first touch swipe past the newest reply asks");
assert.deepEqual(
  result.asked?.choices?.map((choice) => choice.key),
  ["generate"],
  "one Generate button, since it asks only once",
);
assert.equal(result.go, false, "dismissing it regenerates nothing");
assert.equal(useUIStore.getState().confirmTouchRegenerate, true, "...and it asks again next time");

result = await ask("generate");
assert.equal(result.go, true);
assert.equal(useUIStore.getState().confirmTouchRegenerate, false, "picking Generate turns the question off");
result = await ask("generate");
assert.equal(result.asked, null, "the next touch Regenerate does not ask");
assert.equal(result.go, true);

useUIStore.getState().setConfirmTouchRegenerate(true);
coarse = false;
result = await ask("generate");
assert.equal(result.asked, null, "a computer never asks");
assert.equal(result.go, true);

console.warn = realWarn;
console.log("Only a touch swipe gesture asks before a new reply, and only the first time.");
