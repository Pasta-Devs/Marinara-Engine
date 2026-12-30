import assert from "node:assert/strict";
import { resolveChatPictureSize } from "../../../packages/client/src/lib/chat-picture-size.js";

// The chat's own size wins, then the Settings default, then today's look.
assert.equal(resolveChatPictureSize("s", "full"), "s");
assert.equal(resolveChatPictureSize(undefined, "m"), "m");
assert.equal(resolveChatPictureSize("huge", "m"), "m");
assert.equal(resolveChatPictureSize(null, "nope"), "l");
