import assert from "node:assert/strict";
import {
  markChatPictures,
  messagePictureSizes,
  pictureKey,
  pictureSizeToSlider,
  resolveChatPictureSize,
  sliderToPictureSize,
} from "../../../packages/client/src/lib/chat-picture-size.js";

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

// A percentage from the slider is kept within its range.
assert.equal(resolveChatPictureSize(65, "l"), 65);
assert.equal(resolveChatPictureSize(5000, "l"), 200);
assert.equal(resolveChatPictureSize(Number.NaN, "m"), "m");

// Every slider stop reads back as itself, and the last one is Full.
for (const phone of [false, true]) {
  for (const size of [25, 60, 100, "full"] as const) {
    assert.equal(sliderToPictureSize(pictureSizeToSlider(size, phone), phone), size);
  }
}
assert.equal(pictureSizeToSlider(150, true), 100, "a size from a computer is at most Large on a phone");

// A picture's own size comes from its message, and a broken entry is dropped.
const key = pictureKey("/a.png");
assert.notEqual(key, pictureKey("/b.png"));
const saved = messagePictureSizes([
  { id: "none", extra: {} },
  { id: "text", extra: JSON.stringify({ pictureSizes: { [key]: 40, broken: "huge" } }) },
]);
assert.deepEqual([...saved], [["text", { [key]: 40 }]]);
