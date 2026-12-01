// One naming rule for new chats (QC panel 3 #12): a chat started from Home or from a character's page is named after
// its characters, and a name another chat already has is numbered, so Recent chats no longer reads "Luna, Luna, Luna".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chatNameForCharacters, numberedChatName } from "../../../packages/client/src/lib/chat-naming";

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

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");
const startFromCharacter = read("hooks/use-start-chat-from-character.ts");
assert.doesNotMatch(
  startFromCharacter,
  /\$\{characterName\} - \$\{label\}/u,
  "the character page no longer adds the mode",
);
assert.match(startFromCharacter, /numberedChatName\(characterName,/u, "the character page numbers a taken name");
const wizard = read("components/chat/ChatSetupWizard.tsx");
assert.equal(
  wizard.match(/numberedChatName\(base, queryClient\.getQueryData<Chat\[\]>\(chatKeys\.list\(\)\), chat\)/gu)?.length,
  2,
);
console.log("New chats share one naming rule and number duplicates.");
