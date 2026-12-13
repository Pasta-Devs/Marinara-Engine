import assert from "node:assert/strict";

// Owner call O-03 (QC panel 8, p5-22): trying a catalog model showed a toast and the "Trying" note, and the note
// followed the chat to every device. Now the note is the only notice, shows only on the device that picked the model,
// and ends once the chat's next reply is done.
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

const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");
const notes = await import("../../../packages/client/src/lib/trying-model-notes.js");

const rows = [
  { id: "conn-a", accountId: "acct-1", model: "saved-model", provider: "openai" },
  { id: "conn-b", accountId: "acct-2", model: null, provider: "openai" },
];
assert.equal(notes.isTryPick({ connectionId: "conn-a", model: "catalog-model" }, rows), true, "a catalog model");
assert.equal(notes.isTryPick({ connectionId: "conn-a", model: "saved-model" }, rows), false, "a saved Model");
assert.equal(notes.isTryPick({ connectionId: "conn-a" }, rows), false, "a connection, no model");

// Another device (nothing noted here) shows no note.
assert.equal(notes.isTryNoteShown("chat-1", "catalog-model"), false);

let changes = 0;
notes.subscribeTryingModelNotes(() => (changes += 1));
notes.noteTryStarted("chat-1", "catalog-model");
assert.equal(notes.isTryNoteShown("chat-1", "catalog-model"), true, "the picking device shows it");
assert.equal(notes.isTryNoteShown("chat-1", "other-model"), false);
assert.equal(changes, 1);

// A reply in another chat leaves it; the chat's own reply ends it.
notes.watchRepliesForTryNotes();
useChatStore.setState({ isStreaming: true, streamingChatId: "chat-2" });
useChatStore.setState({ isStreaming: false, streamingChatId: null });
assert.equal(notes.isTryNoteShown("chat-1", "catalog-model"), true);
useChatStore.setState({ isStreaming: true, streamingChatId: "chat-1" });
assert.equal(notes.isTryNoteShown("chat-1", "catalog-model"), true, "still there while the reply streams");
useChatStore.setState({ isStreaming: false, streamingChatId: null });
assert.equal(notes.isTryNoteShown("chat-1", "catalog-model"), false, "gone after the next reply");

// × ends it too.
notes.noteTryStarted("chat-3", "m");
notes.endTryNote("chat-3");
assert.equal(notes.isTryNoteShown("chat-3", "m"), false);

console.log("trying model note per device ok");
