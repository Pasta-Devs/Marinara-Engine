// AIO is a tab of its own, so Sources > Chat picks which chat it reads (owner, Dec 2): the open chat by default, no
// chat for a free preview, or any chat, most recently active first.
import assert from "node:assert/strict";
import {
  NO_CHAT,
  OPEN_CHAT,
  chatPickerOptions,
  followedChatId,
} from "../../../packages/client/src/components/overhaul/prompt-viewer/prompt-viewer-console.js";
import { followedOpenChat } from "../../../packages/client/src/components/overhaul/prompt-viewer/followed-chat.js";

const chats = [
  { id: "old", name: "Old run", mode: "roleplay", lastMessageAt: "2026-11-01T10:00:00Z" },
  { id: "dm", name: "Quick question", mode: "conversation", lastMessageAt: "2026-12-02T10:00:00Z" },
  { id: "quest", name: "", mode: "game", updatedAt: "2026-11-20T10:00:00Z" },
];

assert.equal(followedChatId(null, "dm"), "dm", "by default it follows the chat open in the app");
assert.equal(followedChatId(null, null), null);
assert.equal(followedChatId("old", "dm"), "old", "a picked chat wins over the open one");
assert.equal(followedChatId(NO_CHAT, "dm"), null, "No chat ignores the open chat");

const options = chatPickerOptions(chats, "dm");
assert.deepEqual(
  options.map((option) => option.id),
  [OPEN_CHAT, NO_CHAT, "dm", "quest", "old"],
);
assert.equal(options[0].name, "Open chat (Quick question)", "the follow row names the open chat");
assert.equal(options[2].name, "Quick question · Conversation", "each chat shows its mode");
assert.equal(options[3].name, "Untitled chat · Game");
assert.equal(chatPickerOptions(chats, null)[0].name, "No chat open");
// QC panel 4 #34: after Home no chat is on screen, but the chat tab you were on last is what it follows.
assert.equal(chatPickerOptions(chats, "dm", true)[0].name, "Last chat you had open (Quick question)");
assert.equal(followedOpenChat("dm", ["old"], ["old"]).id, "dm", "the open chat wins");
assert.deepEqual(followedOpenChat(null, ["old", "dm"], ["dm", "old", "gone"]), { id: "old", viaTab: true });
assert.deepEqual(followedOpenChat(null, ["old", "dm"], []), { id: "dm", viaTab: true }, "else the last chat tab");
assert.deepEqual(followedOpenChat(null, [], ["gone"]), { id: null, viaTab: false }, "no chat tabs: none");

console.log("AIO chat picker: ok");
