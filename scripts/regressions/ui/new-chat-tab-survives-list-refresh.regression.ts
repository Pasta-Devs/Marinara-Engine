// After importing a second chat, the top bar kept the first chat's tab while the new chat showed (QC panel 3, p2-12).
// The new chat opened before the refreshed chat list had it, and the sweep that drops tabs of deleted chats closed
// its brand-new tab. The sweep now leaves the chat on screen alone.
import assert from "node:assert/strict";

const { deletedChatTabs } = await import("../../../packages/client/src/components/overhaul/deleted-chat-tabs.js");

const tabs = [
  { kind: "chat", id: "old" },
  { kind: "chat", id: "imported" },
  { kind: "chat", id: "deleted" },
  { kind: "character", id: "wren" },
];
const listBeforeRefresh = [{ id: "old" }];
assert.deepEqual(
  deletedChatTabs(tabs, listBeforeRefresh, "imported").map((tab) => tab.id),
  ["deleted"],
  "the deleted-chat sweep keeps the tab of the chat on screen",
);
assert.deepEqual(
  deletedChatTabs(tabs, [{ id: "old" }, { id: "imported" }], "old").map((tab) => tab.id),
  ["deleted"],
  "a deleted chat's tab still goes",
);
assert.deepEqual(deletedChatTabs(tabs, [], null), [], "nothing goes while the list is loading");
console.log("A chat opened before the list refreshes keeps its tab.");
