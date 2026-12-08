// One naming rule for new chats (QC panel 3 #12): a chat started from Home or from a character's page is named after
// its characters, and a name another chat already has is numbered, so Recent chats no longer reads "Luna, Luna, Luna".
import assert from "node:assert/strict";
import {
  chatNameForCharacters,
  isPlaceholderChatName,
  newChatName,
  numberedChatName,
} from "../../../packages/client/src/lib/chat-naming";

assert.equal(chatNameForCharacters(["Luna"], "New Roleplay"), "Luna");
assert.equal(chatNameForCharacters(["Luna", null, " Sam "], "New Roleplay"), "Luna, Sam");
assert.equal(chatNameForCharacters([], "New Roleplay"), "New Roleplay");

assert.equal(numberedChatName("Luna", []), "Luna");
assert.equal(numberedChatName("Luna", [{ id: "a", name: "Sam" }]), "Luna");
assert.equal(numberedChatName("Luna", [{ id: "a", name: "Luna" }]), "Luna (2)");
assert.equal(
  numberedChatName("Luna", [
    { id: "a", name: "luna" },
    { id: "b", name: "Luna (2)" },
  ]),
  "Luna (3)",
);
// The chat being named, and its branches, don't count against it.
assert.equal(numberedChatName("Luna", [{ id: "self", name: "Luna" }], { id: "self" }), "Luna");
assert.equal(
  numberedChatName("Luna", [{ id: "branch", name: "Luna", groupId: "g" }], { id: "self", groupId: "g" }),
  "Luna",
);
// A gap is filled first.
assert.equal(
  numberedChatName("Luna", [
    { id: "a", name: "Luna" },
    { id: "c", name: "Luna (3)" },
  ]),
  "Luna (2)",
);

// Home's setup page and a character's page both use one rule: the characters' names, numbered, never the mode.
const taken = [{ id: "a", name: "Luna" }];
assert.equal(newChatName(["Luna"], "New Roleplay", taken), "Luna (2)", "a taken name is numbered");
assert.equal(newChatName([" Luna "], "New Roleplay", []), "Luna", "the character page no longer adds the mode");
assert.equal(newChatName(["Luna", "Sam"], "New Conversation", taken), "Luna, Sam");
assert.equal(newChatName([null], "New Roleplay", taken), "New Roleplay", "no character yet");
assert.equal(newChatName([""], "New Game", taken), "New Game");
assert.equal(newChatName(["Luna"], "New Roleplay", taken, { id: "a" }), "Luna", "renaming a chat keeps its own name");
// Numbers count within one mode (QC panel 4 #33): a Roleplay "Luna" leaves the first Conversation "Luna".
const mixed = [
  { id: "rp", name: "Luna", mode: "roleplay" },
  { id: "co", name: "Luna", mode: "conversation" },
];
assert.equal(newChatName(["Luna"], "New Conversation", [mixed[0]!], { mode: "conversation" }), "Luna");
assert.equal(newChatName(["Luna"], "New Conversation", mixed, { mode: "conversation" }), "Luna (2)");
assert.equal(newChatName(["Luna"], "New Game", mixed, { mode: "game" }), "Luna");
assert.equal(newChatName(["Luna"], "New Roleplay", mixed), "Luna (2)", "without a mode every chat counts");
console.log("New chats share one naming rule and number duplicates within their mode.");

// QC panel 6, p1-06: a chat still named "New Roleplay" takes its first character's name; a name the user gave it stays.
{
  const placeholders = ["New Roleplay", "New Conversation"];
  assert.equal(isPlaceholderChatName("New Roleplay", placeholders), true);
  assert.equal(isPlaceholderChatName("new roleplay (2)", placeholders), true);
  assert.equal(isPlaceholderChatName("  ", placeholders), true);
  assert.equal(isPlaceholderChatName("Kai's harbor night", placeholders), false);
  assert.equal(isPlaceholderChatName("New Roleplay with Kai", placeholders), false);
}
