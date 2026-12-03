// QC panel 4, #6: a SillyTavern preset's response length and context size are not part of the preset (presets hold no
// token limits), but the import report now offers them for a Model: pick one (the Main model first) and Apply, which
// sets that Model's Max output override and context size, with Undo. Nothing is applied on its own.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const { presetSizesPatch, presetSizesUndoPatch } =
  await import("../../../packages/client/src/lib/st-import-report.js");

assert.equal(presetSizesPatch(undefined), null);
assert.equal(presetSizesPatch({ repetitionPenalty: 1.1 }), null, "no sizes, no row");
assert.deepEqual(presetSizesPatch({ maxTokens: 400 }), { maxTokensOverride: 400 });
assert.deepEqual(presetSizesPatch({ maxTokens: 400, maxContext: 16384.7 }), {
  maxTokensOverride: 400,
  maxContext: 16384,
});
assert.equal(presetSizesPatch({ maxTokens: 0 }), null, "a zero length is not applied");

// Undo puts back exactly the fields Apply changed.
assert.deepEqual(presetSizesUndoPatch({ maxTokensOverride: 400 }, { maxTokensOverride: null, maxContext: 32768 }), {
  maxTokensOverride: null,
});
assert.deepEqual(
  presetSizesUndoPatch({ maxTokensOverride: 400, maxContext: 8192 }, { maxTokensOverride: 2048, maxContext: 32768 }),
  { maxTokensOverride: 2048, maxContext: 32768 },
);

// The report row: inline (no window), a Model picker with the Main model first, Apply, and Undo.
const modal = readFileSync(
  new URL("../../../packages/client/src/components/modals/ImportPresetModal.tsx", import.meta.url),
  "utf8",
);
assert.match(modal, /presetSizesPatch\(data\.leftOutValues\)/);
assert.match(modal, /result\.sizes \? <PresetSizesApply patch=\{result\.sizes\} \/> : null/);
assert.match(modal, /isConnectionFlagTrue\(connection\.isDefault\)/);
assert.match(modal, /applySizes\.undo/);
console.log("preset-sizes-apply regression passed");
