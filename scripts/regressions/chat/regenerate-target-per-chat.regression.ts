// A swipe in one chat must not hide another chat's live reply. The live row of a reply shows only while its chat has
// no regenerate target, so a single app-wide target let chat B's swipe blank chat A's "Thinking..." row until A's
// reply arrived. The target is kept per chat, and opening a chat shows only that chat's own.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { useChatStore } = await import("../../../packages/client/src/stores/chat.store.js");

const replyChat = "regen-target-reply-chat";
const swipeChat = "regen-target-swipe-chat";
const swiped = "regen-target-swiped-message";
const state = () => useChatStore.getState();

// Chat A sends a reply and is still waiting on it.
state().setActiveChatId(replyChat);
state().setAbortController(replyChat, new AbortController());
state().setRegenerateMessageId(null, replyChat);

// Chat B swipes its last reply.
state().setActiveChatId(swipeChat);
state().setAbortController(swipeChat, new AbortController());
state().setRegenerateMessageId(swiped, swipeChat);
assert.equal(state().regenerateMessageId, swiped, "the open chat streams its swipe in place");

// Back to chat A: its live reply row needs no regenerate target.
state().setActiveChatId(replyChat);
assert.equal(state().regenerateMessageId, null, "another chat's swipe does not hide this chat's live reply");

// Back to chat B while its swipe still runs: the swipe stays in place.
state().setActiveChatId(swipeChat);
assert.equal(state().regenerateMessageId, swiped, "returning to the swiping chat restores its target");

// B's swipe ends while A is open: A stays clear and B's target is gone.
state().setActiveChatId(replyChat);
state().setRegenerateMessageId(null, swipeChat);
state().setAbortController(swipeChat, null);
assert.equal(state().regenerateMessageId, null, "a background swipe ending leaves the open chat alone");
assert.equal(state().regenerateMessageIds.has(swipeChat), false, "the finished swipe forgets its target");
state().setActiveChatId(swipeChat);
assert.equal(state().regenerateMessageId, null, "a chat with no running generation has no target");

// A chat without a running generation never inherits a stored target.
state().setRegenerateMessageId(swiped, swipeChat);
state().setActiveChatId(replyChat);
state().setActiveChatId(swipeChat);
assert.equal(state().regenerateMessageId, null, "a target needs a running generation to show");
state().setRegenerateMessageId(null, swipeChat);
state().setAbortController(replyChat, null);

// use-generate records and clears the target for its own chat, whichever chat is open.
// regression-layout: source-path use-generate is a React hook bound to the server stream; its store calls are the contract.
const generateSource = readFileSync(
  new URL("../../../packages/client/src/hooks/use-generate.ts", import.meta.url),
  "utf8",
);
assert.equal(
  (generateSource.match(/setRegenerateMessageId\(params\.regenerateMessageId \?\? null, params\.chatId\);/gu) ?? [])
    .length,
  1,
  "a generation records its target under its own chat",
);
assert.equal(
  (generateSource.match(/setRegenerateMessageId\(null, params\.chatId\);/gu) ?? []).length,
  2,
  "both teardown paths clear the target under their own chat",
);
assert.doesNotMatch(generateSource, /setRegenerateMessageId\((?:null|params\.regenerateMessageId \?\? null)\);/u);

console.log("regenerate-target-per-chat regression passed");
