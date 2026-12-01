// Deleting several chats from Select chats offers the same Undo as deleting one (QC panel 3, p5-02): one shared
// "Deleted N chats · Undo" toast, every delete held until it closes, and the confirm says Undo is available.
// Reads component source until a test can drive the sidebar.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sidebar = readFileSync(
  new URL("../../../packages/client/src/components/layout/ChatSidebar.tsx", import.meta.url),
  "utf8",
);
const batch = sidebar.slice(sidebar.indexOf("const handleBatchDelete"), sidebar.indexOf("const handleBatchExport"));
assert.ok(batch.length > 0, "the batch delete handler exists");
assert.match(batch, /chat\.delete\.confirmManyWithUndo/u, "the confirm says the delete can be undone");
assert.match(batch, /tone: "destructive"/u, "the confirm uses the danger style");
assert.match(batch, /const wait = offerChatsDeleteUndo\(selectedChatIds\.size\)/u, "one Undo toast for the whole selection");
assert.match(batch, /deleteChat\.mutate\(\{ id, force: true, undo: \{[^}]*wait \} \}\)/u, "each delete waits on it");

const hooks = readFileSync(new URL("../../../packages/client/src/hooks/use-chats.ts", import.meta.url), "utf8");
assert.match(hooks, /await \(undo\.wait \?\? waitForChatDeleteUndo\(undo\.name\)\)/u, "a shared Undo replaces the per-chat toast");
assert.match(hooks, /chatsAwaitingDelete\.add\(id\)/u, "a held chat stays out of refetches");

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
);
for (const key of [
  "chat.delete.confirmManyWithUndo_one",
  "chat.delete.confirmManyWithUndo_other",
  "chat.delete.deletedChats_one",
  "chat.delete.deletedChats_other",
]) {
  assert.equal(typeof en[key], "string", `${key} is in the English locale`);
}

console.log("chat bulk delete undo regression passed");
