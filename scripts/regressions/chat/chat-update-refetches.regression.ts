// Picking a character in a new chat's setup refetched the chat, the whole chat list, every branch group, the messages
// and the count, though the server's answer was already in the cache: 11-12 requests per pick (panel 4 #12). A new
// message refetched the whole chat list too. Now a chat update refetches only what the cache cannot know.
import assert from "node:assert/strict";

const { bumpChatRowForMessage, chatUpdateRefetches } =
  await import("../../../packages/client/src/lib/chat-update-cache.js");

assert.deepEqual(
  chatUpdateRefetches({ characterIds: ["luna"] }, { groupId: null }),
  ["messages", "messageCount"],
  "a pick with the server's chat in the cache refetches only the messages and their count (greetings)",
);
assert.deepEqual(
  chatUpdateRefetches({ characterIds: ["luna"] }, { groupId: "g1" }),
  ["messages", "messageCount", "group"],
  "a chat with branches refetches its own group, not every group",
);
assert.deepEqual(chatUpdateRefetches({}, { groupId: null }), [], "a rename already in the cache refetches nothing");
assert.deepEqual(
  chatUpdateRefetches({ personaId: "p1" }, { groupId: null }),
  ["messages", "messageCount", "messagePeek"],
  "a persona change refetches the messages, count and peeks, as before",
);
assert.deepEqual(
  chatUpdateRefetches({ characterIds: [] }, null),
  ["detail", "list", "messages", "messageCount", "groups"],
  "with no answer from the server, everything refetches as before",
);

const rows = [
  { id: "a", updatedAt: "2026-12-01T00:00:00.000Z", lastMessageAt: null },
  { id: "b", updatedAt: "2026-12-02T00:00:00.000Z", lastMessageAt: "2026-12-02T00:00:00.000Z" },
] as never[];
const bumped = bumpChatRowForMessage(rows, "a", "2026-12-03T00:00:00.000Z") as Array<Record<string, unknown>>;
assert.equal(bumped[0]!.lastMessageAt, "2026-12-03T00:00:00.000Z", "a new message sets its chat's last-message time");
assert.equal(bumped[0]!.updatedAt, "2026-12-03T00:00:00.000Z", "and its update time, as the server does");
assert.equal(bumped[1], rows[1], "other chats are left as they were");
assert.equal(bumpChatRowForMessage(rows, "zzz", "2026-12-03T00:00:00.000Z"), rows, "an unknown chat changes nothing");
assert.equal(bumpChatRowForMessage(undefined, "a", "2026-12-03T00:00:00.000Z"), undefined, "no list, nothing to bump");

console.log("A chat update refetches only what the cache cannot know, and a new message bumps its row.");
