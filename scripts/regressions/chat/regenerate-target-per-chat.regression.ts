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

// A new run in the chat (an agent retry, say) retires an earlier swipe's target that its own cleanup skipped.
state().setActiveChatId(swipeChat);
state().setAbortController(swipeChat, new AbortController());
state().setRegenerateMessageId(swiped, swipeChat);
state().setAbortController(swipeChat, null);
state().setAbortController(swipeChat, new AbortController());
assert.equal(state().regenerateMessageIds.has(swipeChat), false, "a new run starts without the old swipe's target");
assert.equal(state().regenerateMessageId, null, "the open chat shows the new run as a new reply");
state().setActiveChatId(replyChat);
state().setActiveChatId(swipeChat);
assert.equal(state().regenerateMessageId, null, "reopening the chat does not bring the old target back");
state().setAbortController(swipeChat, null);

// use-generate records and clears the target for its own chat, whichever chat is open.
// regression-layout: source-path use-generate is a React hook bound to the server stream; its store calls are the contract.
const generateSource = readFileSync(
  new URL("../../../packages/client/src/hooks/use-generate.ts", import.meta.url),
  "utf8",
);
const targetCalls = [...generateSource.matchAll(/setRegenerateMessageId\(([^;]*)\);/gu)];
assert.deepEqual(
  targetCalls.map((call) => call[1]),
  ["params.regenerateMessageId ?? null, params.chatId", "null, params.chatId", "null, params.chatId"],
  "a generation records its target under its own chat, and both teardown paths clear it under that chat",
);
// Registering a controller retires the chat's target (see above), so a generation registers first, then records its own.
const controllerAt = generateSource.indexOf(
  "setAbortController(params.chatId, abortController, params.continueMessageId ?? params.regenerateMessageId);",
);
assert.ok(
  controllerAt >= 0 && controllerAt < targetCalls[0].index!,
  "a generation registers its controller before it records its target",
);
// Where the statement around a position starts: just after the previous `;`, `{` or `}`.
const statementStart = (source: string, index: number): number =>
  Math.max(source.lastIndexOf(";", index - 1), source.lastIndexOf("{", index - 1), source.lastIndexOf("}", index - 1)) +
  1;
// The `{` that opens the block closed at `close`.
const matchingOpen = (source: string, close: number): number => {
  let depth = 0;
  for (let i = close; i >= 0; i--) {
    if (source[i] === "}") depth++;
    else if (source[i] === "{" && --depth === 0) return i;
  }
  return -1;
};
// The head of the statement up to `at` (a call, or a block's `{`), then, while a head is an `else`, the heads of its
// `if` chain.
const headsWithIfChain = (source: string, at: number): string[] => {
  const heads = [source.slice(statementStart(source, at), at)];
  while (/^\s*else\b/u.test(heads.at(-1)!)) {
    // The `if` before an `else` ends in its block's `}`, or in the `;` of its unbraced statement.
    const previousEnd = statementStart(source, at) - 1;
    at = source[previousEnd] === "}" ? matchingOpen(source, previousEnd) : previousEnd;
    if (at < 0) break;
    heads.push(source.slice(statementStart(source, at), at));
  }
  return heads;
};
// The heads of the blocks that enclose a position, innermost first, each from its statement start so a multi-line
// `if (...) {` counts whole, and an `else` counts its `if` chain (string and comment braces are rare enough here).
const enclosingBlockHeads = (source: string, index: number): string[] => {
  const heads: string[] = [];
  let depth = 0;
  for (let i = index - 1; i >= 0; i--) {
    if (source[i] === "}") depth++;
    else if (source[i] === "{") {
      if (depth > 0) depth--;
      else heads.push(...headsWithIfChain(source, i));
    }
  }
  return heads;
};
for (const call of targetCalls) {
  const index = call.index!;
  // An unbraced `if (isActiveChat()) setRegenerateMessageId(...)` (or its `else`) guards the call in its own statement.
  const heads = [...headsWithIfChain(generateSource, index), ...enclosingBlockHeads(generateSource, index)];
  assert.equal(
    heads.find((head) => head.includes("isActiveChat()")),
    undefined,
    `setRegenerateMessageId(${call[1]}) runs whichever chat is open`,
  );
}

console.log("regenerate-target-per-chat regression passed");
