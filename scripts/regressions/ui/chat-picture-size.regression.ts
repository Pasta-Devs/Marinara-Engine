import assert from "node:assert/strict";
import { markChatPictures, resolveChatPictureSize } from "../../../packages/client/src/lib/chat-picture-size.js";

// The chat's own size wins, then the Settings default, then today's look.
assert.equal(resolveChatPictureSize("s", "full"), "s");
assert.equal(resolveChatPictureSize(undefined, "m"), "m");
assert.equal(resolveChatPictureSize("huge", "m"), "m");
assert.equal(resolveChatPictureSize(null, "nope"), "l");

// Only an <img> the author did not style or class is marked, even with ">" inside a quoted value.
assert.equal(markChatPictures('<img src="a.png">'), '<img data-chat-picture src="a.png">');
for (const tag of ['<img style="width:1px" src="a">', '<img title="a > b" class="icon" src="a">']) {
  assert.equal(markChatPictures(tag), tag);
}
assert.ok(markChatPictures('<img alt="class=x" src="a">').includes("data-chat-picture"));
