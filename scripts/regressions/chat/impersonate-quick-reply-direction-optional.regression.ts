// QC7 p11-07 / p4-06: the Quick replies Impersonate actions run from an empty box, as /impersonate does.
import assert from "node:assert/strict";
import {
  quickImpersonateAvailability,
  quickImpersonatePostCommand,
} from "../../../packages/client/src/lib/quick-impersonate.ts";

const messages = { noChat: "Open a chat first.", clearAttachments: "Clear attachments." };
const ready = { hasChat: true, isInputBusy: false, inputBusyReason: null, hasPendingAttachments: false };

// An empty box does not disable Impersonate: availability never asks for typed text.
assert.deepEqual(quickImpersonateAvailability(ready, messages), { disabled: false, disabledReason: undefined });
assert.deepEqual(quickImpersonateAvailability({ ...ready, hasChat: false }, messages), {
  disabled: true,
  disabledReason: messages.noChat,
});
assert.deepEqual(
  quickImpersonateAvailability({ ...ready, isInputBusy: true, inputBusyReason: "Wait for the stream." }, messages),
  { disabled: true, disabledReason: "Wait for the stream." },
);
assert.deepEqual(quickImpersonateAvailability({ ...ready, hasPendingAttachments: true }, messages), {
  disabled: true,
  disabledReason: messages.clearAttachments,
});

// The post result runs /impersonate_post with or without a direction.
assert.equal(quickImpersonatePostCommand(""), "/impersonate_post");
assert.equal(quickImpersonatePostCommand("   "), "/impersonate_post");
assert.equal(quickImpersonatePostCommand("  open the door "), "/impersonate_post open the door");
console.log("Quick reply Impersonate runs without a typed direction.");
