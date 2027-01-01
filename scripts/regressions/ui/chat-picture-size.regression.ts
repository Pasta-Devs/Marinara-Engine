import assert from "node:assert/strict";
import {
  markChatPictures,
  messagePictureSizes,
  pictureKey,
  pictureSizeExtra,
  pictureSizeToSlider,
  resolveChatPictureSize,
  sliderToPictureSize,
} from "../../../packages/client/src/lib/chat-picture-size.js";
import { findAttachment, removeAttachmentMessageKey } from "../../../packages/client/src/lib/remove-attachment.js";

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
    assert.equal(sliderToPictureSize(pictureSizeToSlider(size, phone, 1, [28, 32]), phone), size);
  }
}
assert.equal(pictureSizeToSlider(150, true, 1, [20, 35]), 100, "a size from a computer is at most Large on a phone");

// From Small and Medium, a step down never draws the picture larger, whatever its shape.
for (const [phone, width, height] of [
  [true, 19.5, 35],
  [false, 28, 32],
] as const) {
  for (const [size, maxWidth, maxHeight] of [
    ["s", 14, 14],
    ["m", 20, 22],
  ] as const) {
    for (const ratio of [0.4, 0.5, 0.75, 1, 1.5, 3]) {
      const scale = (pictureSizeToSlider(size, phone, ratio, [width, height]) - 5) / 100;
      const now = Math.min(maxWidth, maxHeight * ratio, width);
      assert.ok(Math.min(width, height * ratio) * scale < now, `${size}, phone ${phone}, ratio ${ratio}`);
    }
  }
}

// A picture's own size comes from its message, and a broken entry is dropped.
const key = pictureKey("/a.png");
assert.notEqual(key, pictureKey("/b.png"));
const saved = messagePictureSizes([
  { id: "none", extra: {} },
  { id: "text", extra: JSON.stringify({ ...pictureSizeExtra(key, 40), ...pictureSizeExtra("broken", null) }) },
]);
assert.deepEqual([...saved], [["text", { [key]: 40 }]]);

// Only media in a Gallery survives its removal from a message.
const attached = { type: "image/png", data: "data:image/png;base64,AA" };
assert.equal(removeAttachmentMessageKey(attached), "chat.attachment.remove.picture.lost");
assert.equal(removeAttachmentMessageKey({ ...attached, galleryId: "g" }), "chat.attachment.remove.picture.kept");
assert.equal(removeAttachmentMessageKey({ type: "text/plain", data: "x" }), "chat.attachment.remove.file.lost");

// The attachment the user confirmed is removed, even if another one went or arrived meanwhile.
const other = { type: "image", url: "/api/gallery/file/b.png" };
assert.equal(findAttachment([attached, attached], attached, 1), 1, "of two equal pictures, the chosen one");
assert.equal(findAttachment([attached], attached, 1), 0);
assert.equal(findAttachment([other], attached, 0), -1, "an attachment that is already gone removes nothing");
const note = { type: "text/plain", data: "x", filename: "a.txt" };
assert.equal(findAttachment([note], { ...note, filename: "b.txt" }, 1), -1, "a file with the same text stays");
