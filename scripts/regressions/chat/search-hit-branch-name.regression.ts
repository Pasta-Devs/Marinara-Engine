// Search all chats named a branch like the chat it was made from, so two hits read "Wren - smuggling run" (QC panel 4
// #28). A hit now carries its chat's group and branch name/number, and reads like the chat list: "… · branch 2".
import assert from "node:assert/strict";
import {
  getChatDisplayName,
  getSearchHitChatDisplayName,
  getSearchHitChatDisplayParts,
} from "../../../packages/client/src/lib/chat-display";

const base = { chatId: "root", chatName: "Wren - smuggling run" };
assert.equal(getSearchHitChatDisplayName(base), "Wren - smuggling run", "a chat that is no branch keeps its name");
const branch = {
  chatId: "b2",
  chatName: "Wren - smuggling run",
  chatGroupId: "g",
  chatBranchName: "New Branch",
  chatBranchNumber: 2,
};
assert.notEqual(getSearchHitChatDisplayName(branch), base.chatName, "an unnamed branch no longer reads as its parent");
assert.equal(
  getSearchHitChatDisplayName(branch),
  getChatDisplayName({ name: branch.chatName, metadata: { branchName: "New Branch", branchNumber: 2 } }),
  "it reads exactly like the branch's row in the chat list",
);
assert.equal(getSearchHitChatDisplayParts(base).suffix, "", "no branch, no kept-visible end");
assert.equal(
  getSearchHitChatDisplayName({ ...branch, chatBranchName: "Harbor ending" }),
  "Harbor ending",
  "a named branch shows its own name",
);
console.log("search hits name branches like the chat list: ok");
