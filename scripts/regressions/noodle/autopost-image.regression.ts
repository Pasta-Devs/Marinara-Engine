import assert from "node:assert/strict";
import {
  noodleAccountSchedulerPatchSchema,
  noodleAutoPostingSettingsSchema,
  noodleGeneratedNoodlerPostSchema,
} from "../../../packages/shared/src/schemas/noodle.schema.js";

// NoodleR-owned image enablement is the single one-image policy on the autoPosting subtree.
const settings = noodleAutoPostingSettingsSchema.parse({ imagesEnabled: true });
assert.equal(settings.imagesEnabled, true);
assert.equal(noodleAutoPostingSettingsSchema.parse({}).imagesEnabled, false);
// The client patch carries only creator enablement and image preference.
assert.ok(noodleAccountSchedulerPatchSchema.parse({ autoPosting: { imagesEnabled: true } }));
// The removed per-run quota is rejected by the strict schema.
assert.throws(() => noodleAccountSchedulerPatchSchema.parse({ autoPosting: { maxImagesPerRun: 3 } }));

// The NoodleR generator surfaces its optional imagePrompt (no second text-model call) but
// never a poll.
const generated = noodleGeneratedNoodlerPostSchema.parse({
  title: "Studio day",
  content: "Behind the scenes.",
  imagePrompt: "a cozy studio corner",
  poll: null,
});
assert.equal(generated.imagePrompt, "a cozy studio corner");
assert.ok(!("poll" in generated));
assert.equal(noodleGeneratedNoodlerPostSchema.parse({ title: "x", content: "y" }).imagePrompt, null);

process.stdout.write("Noodle autopost image regression passed.\n");
