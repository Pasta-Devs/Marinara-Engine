import assert from "node:assert/strict";
import {
  defaultAvatarCrop,
  defaultCropPx,
  keyboardCropStep,
  MIN_CROP_SIZE_PX,
} from "../../../packages/client/src/lib/avatar-default-crop.js";

// A new tall avatar starts framed near its top (the head), not at its middle; a wide one stays centred; a square one
// needs no crop.
const tall = defaultAvatarCrop(600, 1000)!;
assert.ok(tall, "a tall picture gets a crop");
assert.equal(tall.srcX, 0);
assert.equal(tall.srcWidth, 1);
assert.equal(tall.srcHeight, 0.6);
assert.ok(tall.srcY > 0 && tall.srcY < 0.2, `near the top, not centred (0.2): ${tall.srcY}`);
const wide = defaultAvatarCrop(1000, 600)!;
assert.equal(wide.srcY, 0);
assert.equal(wide.srcX, 0.2, "a wide picture stays centred");
assert.equal(defaultAvatarCrop(512, 512), null);
assert.equal(defaultAvatarCrop(0, 10), null);
assert.deepEqual(defaultCropPx(300, 500), { x: 0, y: tall.srcY * 500, size: 300 });

// The crop square from the keyboard: arrows move it inside the picture, Shift+arrows resize it.
const start = { x: 20, y: 20, size: 100 };
assert.deepEqual(keyboardCropStep(start, 300, 500, "ArrowRight", false), { x: 26, y: 20, size: 100 });
assert.deepEqual(keyboardCropStep(start, 300, 500, "ArrowUp", false), { x: 20, y: 14, size: 100 });
assert.deepEqual(keyboardCropStep({ x: 0, y: 0, size: 100 }, 300, 500, "ArrowLeft", false), {
  x: 0,
  y: 0,
  size: 100,
});
assert.deepEqual(keyboardCropStep(start, 300, 500, "ArrowRight", true), { x: 20, y: 20, size: 106 });
assert.deepEqual(keyboardCropStep(start, 300, 500, "ArrowLeft", true), { x: 20, y: 20, size: 94 });
assert.equal(
  keyboardCropStep({ x: 0, y: 0, size: MIN_CROP_SIZE_PX }, 300, 500, "ArrowDown", true)?.size,
  MIN_CROP_SIZE_PX + 6,
);
assert.equal(keyboardCropStep({ x: 0, y: 0, size: MIN_CROP_SIZE_PX }, 300, 500, "ArrowUp", true)?.size, MIN_CROP_SIZE_PX);
// Never past the picture's edge.
assert.equal(keyboardCropStep({ x: 0, y: 0, size: 298 }, 300, 500, "ArrowRight", true)?.size, 300);
assert.equal(keyboardCropStep(start, 300, 500, "Enter", false), null);
