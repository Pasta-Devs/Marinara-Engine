// Composer menu: saved pins per chat mode, and how the plus menu splits its rows into the top level and More.
import assert from "node:assert/strict";
import {
  DEFAULT_COMPOSER_MENU_PINS,
  normalizeComposerMenuPins,
  reorderComposerMenuPins,
  splitComposerMenuRows,
  toggleComposerMenuPin,
} from "../../../packages/client/src/lib/composer-menu-pins.js";

const rows = (...ids: string[]) => ids.map((id) => ({ id }));
const ids = (list: { id: string }[]) => list.map((row) => row.id);

// Nothing saved, or junk: every row stays pinned in its default order, in both modes.
assert.deepEqual(normalizeComposerMenuPins(undefined), DEFAULT_COMPOSER_MENU_PINS);
assert.deepEqual(normalizeComposerMenuPins("junk"), DEFAULT_COMPOSER_MENU_PINS);
assert.deepEqual(
  normalizeComposerMenuPins({ roleplay: { order: "x", unpinned: 3 }, conversation: [] }),
  DEFAULT_COMPOSER_MENU_PINS,
);
// Repeats and non-strings go; what is kept keeps its order.
assert.deepEqual(
  normalizeComposerMenuPins({
    conversation: { order: ["roll", 4, "help", "roll"], unpinned: ["status", "status", null] },
  }),
  { roleplay: { order: [], unpinned: [] }, conversation: { order: ["roll", "help"], unpinned: ["status"] } },
);
// The defaults are copies: editing one result never changes the next.
normalizeComposerMenuPins(undefined).roleplay.order.push("roll");
assert.deepEqual(DEFAULT_COMPOSER_MENU_PINS.roleplay.order, []);

// A new row shows at the top level: with no saved pins everything is pinned, in default order.
{
  const { pinned, more } = splitComposerMenuRows(rows("selfie", "video", "roll"), { order: [], unpinned: [] });
  assert.deepEqual(ids(pinned), ["selfie", "video", "roll"]);
  assert.deepEqual(more, []);
}
// Pinned rows follow the saved order; ids the chat doesn't offer drop; rows missing from the order follow in default order.
{
  const { pinned, more } = splitComposerMenuRows(rows("selfie", "video", "roll", "help"), {
    order: ["help", "gone", "selfie"],
    unpinned: ["video"],
  });
  assert.deepEqual(ids(pinned), ["help", "selfie", "roll"]);
  // More keeps the default order, whatever the pins say.
  assert.deepEqual(ids(more), ["video"]);
}
// A row both ordered and unpinned lives in More only.
assert.deepEqual(ids(splitComposerMenuRows(rows("a", "b"), { order: ["a", "b"], unpinned: ["a"] }).pinned), ["b"]);

const available = ["selfie", "video", "roll", "help"];
// Unpinning moves a row to More and keeps the others where they were shown.
{
  const unpinned = toggleComposerMenuPin({ order: [], unpinned: [] }, available, "video");
  assert.deepEqual(unpinned, { order: ["selfie", "roll", "help"], unpinned: ["video"] });
  assert.deepEqual(ids(splitComposerMenuRows(rows(...available), unpinned).pinned), ["selfie", "roll", "help"]);
  // Re-pinning puts it at the end of the pinned rows.
  const repinned = toggleComposerMenuPin(unpinned, available, "video");
  assert.deepEqual(repinned, { order: ["selfie", "roll", "help", "video"], unpinned: [] });
  assert.deepEqual(ids(splitComposerMenuRows(rows(...available), repinned).pinned), [
    "selfie",
    "roll",
    "help",
    "video",
  ]);
}
// A row the chat doesn't offer can't be toggled; ids of rows it doesn't offer stay in the order for the chats that do.
assert.deepEqual(toggleComposerMenuPin({ order: ["x"], unpinned: [] }, available, "nope"), {
  order: ["x"],
  unpinned: [],
});
assert.deepEqual(toggleComposerMenuPin({ order: ["x", "roll"], unpinned: [] }, available, "help").order, [
  "x",
  "roll",
  "selfie",
  "video",
]);

// Reordering counts insertion points among one section's pinned rows (Alt+Up = at, Alt+Down = at + 2) and leaves the
// other rows' slots alone.
{
  const pins = { order: [], unpinned: [] };
  // Fun = selfie, video, roll; Chat = help. Move roll before selfie.
  assert.deepEqual(reorderComposerMenuPins(pins, available, ["selfie", "video", "roll"], "roll", 0).order, [
    "roll",
    "selfie",
    "video",
    "help",
  ]);
  // Moving help (alone in its section) goes nowhere; past either end clamps.
  assert.deepEqual(reorderComposerMenuPins(pins, available, ["help"], "help", 0).order, available);
  assert.deepEqual(reorderComposerMenuPins(pins, available, ["selfie", "video", "roll"], "selfie", 99).order, [
    "video",
    "roll",
    "selfie",
    "help",
  ]);
  // An id that isn't shown leaves the order alone; unpinned rows are never touched.
  const withMore = { order: [], unpinned: ["video"] };
  assert.deepEqual(reorderComposerMenuPins(withMore, available, ["selfie", "roll"], "video", 0).order, [
    "selfie",
    "roll",
    "help",
  ]);
  assert.deepEqual(reorderComposerMenuPins(withMore, available, ["selfie", "roll"], "roll", 0), {
    order: ["roll", "selfie", "help"],
    unpinned: ["video"],
  });
}

console.log("composer-menu-pins: ok");

// A row this chat doesn't offer keeps its place in the saved order when a pin changes here.
{
  const saved = { order: ["a", "gone", "b", "c"], unpinned: [] as string[] };
  const after = toggleComposerMenuPin(saved, ["a", "b", "c"], "c");
  assert.deepEqual(after.order.indexOf("gone"), 1);
  assert.deepEqual(after.unpinned, ["c"]);
}
