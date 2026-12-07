// The "Failed · Retry" line under a message whose reply failed lived only in the sending device's memory, so a
// reload or another device lost it (QC panel 5, M15). The failure is saved on the message: the line comes back from
// the saved mark alone, and the mark is cleared once a reply follows or the line is dismissed.
import assert from "node:assert/strict";

const { resolveFailedReply, FAILED_REPLY_EXTRA_KEY } = await import("../../../packages/client/src/lib/failed-reply.js");

const user = (id: string, extra: Record<string, unknown> = {}) => ({ id, role: "user", extra });
const reply = (id: string) => ({ id, role: "assistant", extra: {} });
const idle = { liveReason: null, streaming: false, dismissedId: null };

// The sending device: a live failure is shown and saved on the message.
let state = resolveFailedReply([reply("a1"), user("u1")], { ...idle, liveReason: "Rate limited" });
assert.equal(state.messageId, "u1");
assert.deepEqual(state.persist, { messageId: "u1", reason: "Rate limited" });

// After a reload, or on another device: only the saved mark is there, and the line still shows.
state = resolveFailedReply([reply("a1"), user("u1", { [FAILED_REPLY_EXTRA_KEY]: "Rate limited" })], idle);
assert.equal(state.messageId, "u1", "the line survives a reload / shows on other devices");
assert.equal(state.reason, "Rate limited");
assert.equal(state.persist, null, "already saved");
assert.deepEqual(state.clear, []);

// While a retry streams, the line hides; nothing is saved on a message sent after the failure.
state = resolveFailedReply([user("u1", { [FAILED_REPLY_EXTRA_KEY]: "x" }), user("u2")], {
  ...idle,
  liveReason: "x",
  streaming: true,
});
assert.equal(state.messageId, null);
assert.equal(state.persist, null);

// A reply came after it: the line goes and the saved mark is cleared.
state = resolveFailedReply([user("u1", { [FAILED_REPLY_EXTRA_KEY]: "x" }), reply("a2")], idle);
assert.equal(state.messageId, null);
assert.deepEqual(state.clear, ["u1"]);

// Edited or deleted: dismissed, and the mark is cleared.
state = resolveFailedReply([user("u1", { [FAILED_REPLY_EXTRA_KEY]: "x" })], { ...idle, dismissedId: "u1" });
assert.equal(state.messageId, null);
assert.deepEqual(state.clear, ["u1"]);

// A plain last user message with no failure shows nothing.
assert.equal(resolveFailedReply([user("u1")], idle).messageId, null);

console.log("The failed reply line survives a reload and shows on other devices.");
