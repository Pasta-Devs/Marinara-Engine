// Quick Switcher, #10468: one Starred order across accounts. Sorting follows the saved order and keeps unnamed stars
// after it; a move rewrites only the shown keys' places, keeps keys another list shows, and drops stale ones.
import assert from "node:assert/strict";

const { moveInStarOrder, sortByStarOrder, starOrderKey } =
  await import("../../../packages/client/src/lib/starred-order.js");

const nano = (model: string) => starOrderKey("nano", model);
const claude = (model: string) => starOrderKey("claude", model);
const same = (key: string) => key;

// Nothing saved: the list keeps the order it had (each account's stars as one block).
assert.deepEqual(sortByStarOrder([nano("a"), nano("b"), claude("x")], same, []), [nano("a"), nano("b"), claude("x")]);

// A saved order puts a Claude model above the NanoGPT ones; a new star follows the named ones.
assert.deepEqual(
  sortByStarOrder([nano("a"), nano("b"), nano("new"), claude("x")], same, [claude("x"), nano("b"), nano("a")]),
  [claude("x"), nano("b"), nano("a"), nano("new")],
);

// Moving across accounts: the last row (Claude) dragged to the top (gap 0).
assert.deepEqual(moveInStarOrder([], [nano("a"), nano("b"), claude("x")], 2, 0), [claude("x"), nano("a"), nano("b")]);

// Moving down one place is gap from + 2; dropping onto its own gaps moves nothing.
assert.deepEqual(moveInStarOrder([], [nano("a"), nano("b")], 0, 2), [nano("b"), nano("a")]);
assert.equal(moveInStarOrder([], [nano("a"), nano("b")], 0, 0), null);
assert.equal(moveInStarOrder([], [nano("a"), nano("b")], 0, 1), null);
assert.equal(moveInStarOrder([], [nano("a")], 1, 0), null);

// An account pane shows only its own stars: the Claude key keeps its place between them.
assert.deepEqual(moveInStarOrder([nano("a"), claude("x"), nano("b")], [nano("a"), nano("b")], 1, 0), [
  nano("b"),
  claude("x"),
  nano("a"),
]);

// Nothing saved, Starred shows [Claude x, Nano a, Nano b]: a move in the Nano pane names every star, so Claude x
// stays on top instead of falling below the newly named Nano keys.
const shownBefore = [claude("x"), nano("a"), nano("b")];
const fromNanoPane = moveInStarOrder([], [nano("a"), nano("b")], 1, 0, () => true, shownBefore);
assert.deepEqual(fromNanoPane, [claude("x"), nano("b"), nano("a")]);
assert.deepEqual(sortByStarOrder(shownBefore, same, fromNanoPane!), [claude("x"), nano("b"), nano("a")]);

// A key that is no longer starred goes; shown keys always stay.
assert.deepEqual(
  moveInStarOrder([nano("gone"), nano("a"), nano("b")], [nano("a"), nano("b")], 1, 0, (key) => key !== nano("gone")),
  [nano("b"), nano("a")],
);

console.log("starred-order regression passed");
