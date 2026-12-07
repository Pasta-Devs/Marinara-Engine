// Library page headers: one rule on every page and device. Secondary actions, then the primary action last; when the
// row runs out of room the secondary actions move into a ⋯ (least important first) instead of a lone button wrapping
// onto its own line, and Import keeps its word longest. The primary action only falls back to its short label once
// nothing else can go.
import assert from "node:assert/strict";

const { fitHeadActions, headActionsMinWidth } =
  await import("../../../packages/client/src/components/overhaul/head-actions-fit.js");

// Characters: New folder and Select (icons), Browse online, Import, then + New character.
const characters = {
  gap: 8,
  more: 40,
  items: [
    { width: 40, keep: 1 },
    { width: 40, keep: 1 },
    { width: 140, keep: 2 },
    { width: 100, keep: 3 },
  ],
  primary: 160,
  primaryShort: 80,
};
const rowWidth = 40 + 40 + 140 + 100 + 160 + 4 * 8;

// A computer: everything fits, nothing in the ⋯, the full label.
assert.deepEqual(fitHeadActions({ ...characters, available: rowWidth }), {
  shown: [true, true, true, true],
  short: false,
});

// A little narrower: the icon tools go first, the first on screen first, and the ⋯ takes their place (one icon
// swapped for the ⋯ saves nothing, so both go).
assert.deepEqual(fitHeadActions({ ...characters, available: rowWidth - 1 }).shown, [false, false, true, true]);
// With a narrower ⋯, one icon is enough.
assert.deepEqual(fitHeadActions({ ...characters, more: 30, available: rowWidth - 1 }).shown, [false, true, true, true]);

// A phone line: Browse online goes before Import, and + New character keeps its full label.
assert.deepEqual(fitHeadActions({ ...characters, available: 343 }), {
  shown: [false, false, false, true],
  short: false,
});

// Too narrow even for Import beside the ⋯ and + New character: everything in the ⋯ before the label shortens.
assert.deepEqual(fitHeadActions({ ...characters, available: 40 + 160 + 8 }), {
  shown: [false, false, false, false],
  short: false,
});
// Narrower still: the short label.
assert.deepEqual(fitHeadActions({ ...characters, available: 150 }), {
  shown: [false, false, false, false],
  short: true,
});
// With a short primary label as wide as the full one, nothing changes.
assert.deepEqual(fitHeadActions({ ...characters, primaryShort: 160, available: 150 }).short, false);

// A page with only the primary action never shows a ⋯.
assert.deepEqual(fitHeadActions({ gap: 8, more: 40, items: [], primary: 120, primaryShort: 120, available: 50 }), {
  shown: [],
  short: false,
});

// The narrowest row beside the title: the most important action, the ⋯ for the rest and the full primary label, so
// a phone puts the whole row on the next line instead of squeezing Import out beside the title.
assert.equal(headActionsMinWidth(characters), 100 + 40 + 160 + 2 * 8);
assert.equal(
  headActionsMinWidth({ gap: 8, more: 40, items: [{ width: 100, keep: 3 }], primary: 150, primaryShort: 60 }),
  258,
);
assert.equal(headActionsMinWidth({ gap: 8, more: 40, items: [], primary: 150, primaryShort: 60 }), 150);

console.log("head-actions: ok");

// A page whose ⋯ also holds its own actions (Agents) counts the ⋯ even when everything else fits.
assert.deepEqual(fitHeadActions({ ...characters, alwaysMore: true, available: rowWidth }), {
  shown: [false, true, true, true],
  short: false,
});
assert.deepEqual(fitHeadActions({ ...characters, alwaysMore: true, available: rowWidth + 40 + 8 }), {
  shown: [true, true, true, true],
  short: false,
});
