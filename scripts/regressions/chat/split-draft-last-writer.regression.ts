// The split view's two sides (and two browser tabs) are separate windows of the app that save each chat's draft to
// the same storage. With both on one chat, the last one typed in wins: typing here is written even when it ends
// where this window last saved, while leaving the chat with its text shown leaves the other side's newer draft.
import assert from "node:assert/strict";

const DRAFTS_KEY = "marinara-input-drafts";
const stored = new Map<string, string>();
const storage = {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => void stored.set(key, value),
  removeItem: (key: string) => void stored.delete(key),
};
Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
Object.defineProperty(globalThis, "sessionStorage", {
  configurable: true,
  value: { getItem: () => null, setItem() {}, removeItem() {} },
});

const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");
const saved = (chatId: string) =>
  new Map(JSON.parse(stored.get(DRAFTS_KEY) ?? "[]") as Array<[string, string]>).get(chatId);
/** The other side saves its draft, as its own store does. */
function otherSideSaves(chatId: string, text: string | undefined) {
  const m = new Map(JSON.parse(stored.get(DRAFTS_KEY) ?? "[]") as Array<[string, string]>);
  if (text === undefined) m.delete(chatId);
  else m.set(chatId, text);
  stored.set(DRAFTS_KEY, JSON.stringify([...m]));
}

const store = () => useChatStore.getState();

store().setInputDraft("c1", "hello", { edited: true });
assert.equal(saved("c1"), "hello");

// The other side types after this one; leaving the chat here (its text unchanged) keeps theirs.
otherSideSaves("c1", "theirs");
store().setInputDraft("c1", "hello");
assert.equal(saved("c1"), "theirs", "leaving the chat doesn't write over the other side's newer draft");

// Typing here again, ending where this window last saved ("hello!" taken back between saves), is the last word.
store().setInputDraft("c1", "hello", { edited: true });
assert.equal(saved("c1"), "hello", "the last writer's text is saved");

// Emptying the box by typing clears the other side's newer draft too; closing an empty box doesn't.
store().clearInputDraft("c2");
otherSideSaves("c2", "their draft");
store().clearInputDraft("c2");
assert.equal(saved("c2"), "their draft", "an empty box left alone keeps the other side's draft");
store().clearInputDraft("c2", { edited: true });
assert.equal(saved("c2"), undefined, "emptying the box by typing is the last word");

// A real change saves as before.
otherSideSaves("c1", "theirs again");
store().setInputDraft("c1", "hello there");
assert.equal(saved("c1"), "hello there");
assert.equal(store().inputDrafts.get("c1"), "hello there");
console.log("split draft last writer regression passed");
