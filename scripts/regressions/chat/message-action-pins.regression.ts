// Message actions: saved pins per chat mode, and how a message splits its actions into the bar and More.
import assert from "node:assert/strict";
import {
  DEFAULT_MESSAGE_ACTION_PINS,
  normalizeMessageActionPins,
  reorderMessageActionPins,
  splitMessageActions,
  toggleMessageActionPin,
} from "../../../packages/client/src/lib/message-action-pins.js";

// Nothing saved yet: both modes get their defaults.
assert.deepEqual(normalizeMessageActionPins(undefined), DEFAULT_MESSAGE_ACTION_PINS);
assert.deepEqual(normalizeMessageActionPins("junk"), DEFAULT_MESSAGE_ACTION_PINS);
// Unknown ids, repeats and ids of the other mode go; the saved order stays.
assert.deepEqual(normalizeMessageActionPins({ roleplay: ["delete", "nope", "copy", "delete", "reply", 3] }), {
  roleplay: ["delete", "copy"],
  conversation: DEFAULT_MESSAGE_ACTION_PINS.conversation,
});
// An empty list means "everything in More" and is kept, not reset to the defaults.
assert.deepEqual(normalizeMessageActionPins({ roleplay: [], conversation: [] }), { roleplay: [], conversation: [] });
// The defaults are copies: editing one result never changes the next.
normalizeMessageActionPins(undefined).roleplay.push("translate");
assert.deepEqual(DEFAULT_MESSAGE_ACTION_PINS.roleplay, [
  "copy",
  "edit",
  "regenerate",
  "peekPrompt",
  "reasoning",
  "branch",
  "delete",
]);

const actions = (...ids: string[]) => ids.map((id) => ({ id }));
const ids = (list: { id: string }[]) => list.map((action) => action.id);

// The bar follows the saved order; a pinned action that doesn't apply leaves no gap.
{
  const { bar, more } = splitMessageActions(
    "roleplay",
    actions("copy", "translate", "edit", "reasoning", "regenerate", "delete"),
    ["delete", "rewrite", "copy"],
  );
  assert.deepEqual(ids(bar), ["delete", "copy"]);
  // More keeps the mode's own order, whatever order the actions arrived in.
  assert.deepEqual(ids(more), ["edit", "regenerate", "translate", "reasoning"]);
}
// Nothing pinned: every action is in More.
assert.deepEqual(ids(splitMessageActions("conversation", actions("copy", "reply"), []).more), ["reply", "copy"]);

// Pin goes to the end, unpin removes.
assert.deepEqual(toggleMessageActionPin(["copy", "edit"], "speak"), ["copy", "edit", "speak"]);
assert.deepEqual(toggleMessageActionPin(["copy", "edit"], "copy"), ["edit"]);

// Reordering counts insertion points among the pins this message shows (Alt+Up = at, Alt+Down = at + 2).
const pins = ["copy", "reasoning", "edit", "delete"];
const shown = ["copy", "edit", "delete"]; // this message has no reasoning
assert.deepEqual(reorderMessageActionPins(pins, shown, "delete", 0), ["delete", "reasoning", "copy", "edit"]);
assert.deepEqual(reorderMessageActionPins(pins, shown, "copy", 2), ["edit", "reasoning", "copy", "delete"]);
assert.deepEqual(reorderMessageActionPins(pins, shown, "copy", 3), ["edit", "reasoning", "delete", "copy"]);
// Past either end clamps; an id that isn't shown leaves the pins alone.
assert.deepEqual(reorderMessageActionPins(pins, shown, "edit", 99), ["copy", "reasoning", "delete", "edit"]);
assert.deepEqual(reorderMessageActionPins(pins, shown, "copy", -1), pins);
assert.deepEqual(reorderMessageActionPins(pins, shown, "reasoning", 0), pins);

console.log("message-action-pins: ok");
