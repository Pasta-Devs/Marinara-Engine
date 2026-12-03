// Opening Professor Mari from Home (or any screen without a subject of its own) lands in the thread you were last in.
// Before: it picked the newest thread *about* "general", so when the latest thread began in an editor or a chat, Home
// opened an older one and kept opening it.
import assert from "node:assert/strict";
import {
  chooseMariThread,
  mariRequestWantsOwnThread,
  readMariThread,
} from "../../../packages/client/src/lib/mari-arrival.js";

const chat = (id: string, lastMessageAt: string | null, metadata: Record<string, unknown>) => ({
  id,
  lastMessageAt,
  createdAt: "2026-11-01T00:00:00.000Z",
  metadata: JSON.stringify({ internalAssistant: "professor-mari", ...metadata }),
});

const threads = [
  chat("old-general", "2026-11-10T10:00:00.000Z", { professorMariActive: false, professorMariArchived: true }),
  chat("newer-general", "2026-11-12T10:00:00.000Z", { professorMariActive: false, professorMariArchived: true }),
  chat("from-editor", "2026-11-20T10:00:00.000Z", {
    professorMariActive: true,
    professorMariArchived: false,
    mariContextKey: "character:elara",
  }),
].map(readMariThread);

assert.equal(threads[2]!.active, true);
// QC panel 4 #42 (owner call): the thread you were last in is about a card, so Home opens it with the choice to
// continue there or start a new chat, never silently in "About this character".
assert.deepEqual(chooseMariThread({ threads, contextKey: "general" }), { kind: "ask", recentChatId: "from-editor" });
// Once "Continue here" was picked for Home this session, it just continues.
assert.deepEqual(chooseMariThread({ threads, contextKey: "general", continuedThereId: "from-editor" }), {
  kind: "continue",
  chatId: "from-editor",
});

// Switched back to an older thread: that is where Home opens next.
const switched = threads.map((thread) => ({ ...thread, active: thread.id === "old-general" }));
assert.deepEqual(chooseMariThread({ threads: switched, contextKey: "general" }), {
  kind: "continue",
  chatId: "old-general",
});

// No active flag (an old install): the most recent conversation.
const none = threads.map((thread) => ({ ...thread, active: false }));
assert.deepEqual(chooseMariThread({ threads: none, contextKey: "general" }), {
  kind: "ask",
  recentChatId: "from-editor",
});
// A general thread you were last in still just continues.
const generalLast = threads.map((thread) => ({ ...thread, active: thread.id === "newer-general" }));
assert.deepEqual(chooseMariThread({ threads: generalLast, contextKey: "general" }), {
  kind: "continue",
  chatId: "newer-general",
});

// Screens with a subject keep their own thread, and ask when they have none.
assert.deepEqual(chooseMariThread({ threads: switched, contextKey: "character:elara" }), {
  kind: "continue",
  chatId: "from-editor",
});
assert.deepEqual(chooseMariThread({ threads, contextKey: "lorebook:eldoria" }), {
  kind: "ask",
  recentChatId: "from-editor",
});
// #9821: a screen with no thread of its own asks in the thread you had open, not the newest by its last message.
assert.deepEqual(chooseMariThread({ threads: switched, contextKey: "lorebook:eldoria" }), {
  kind: "ask",
  recentChatId: "old-general",
});
// A thread you started with "+" and left empty is not one to continue: her most recent conversation is.
const emptyActive = [
  ...none,
  readMariThread(chat("empty", null, { professorMariActive: true, professorMariArchived: false })),
];
assert.deepEqual(chooseMariThread({ threads: emptyActive, contextKey: "lorebook:eldoria" }), {
  kind: "ask",
  recentChatId: "from-editor",
});
assert.deepEqual(chooseMariThread({ threads: [], contextKey: "general" }), { kind: "new" });
// QC panel 3 #5 (p3-08): "Help me fill this" on another card continued the thread of the card asked about before, so
// Pell's request sat under Oskar's. A request about the screen's own card gets that card's thread, a new one the first
// time, and comes back to it on the next request about that card.
assert.deepEqual(chooseMariThread({ threads, contextKey: "character:pell", ownThread: true }), { kind: "new" });
assert.deepEqual(chooseMariThread({ threads, contextKey: "character:elara", ownThread: true }), {
  kind: "continue",
  chatId: "from-editor",
});
assert.deepEqual(chooseMariThread({ threads, contextKey: "character:pell" }).kind, "ask", "a plain arrival still asks");
// The omnibar asks for the card's own thread only for a request about the card the screen edits.
const fill = { context: { resource: { kind: "character", id: "pell" } } };
assert.equal(
  mariRequestWantsOwnThread(fill, "character:pell"),
  true,
  "a card's own handoff asks for that card's thread",
);
assert.equal(mariRequestWantsOwnThread(fill, "character:oskar"), false, "a request about another card does not");
assert.equal(
  mariRequestWantsOwnThread({ ...fill, submitDraft: true }, "character:pell"),
  false,
  "a sent draft stays put",
);
assert.equal(mariRequestWantsOwnThread({ context: {} }, "general"), false);
console.log("mari-arrival-thread: ok");
