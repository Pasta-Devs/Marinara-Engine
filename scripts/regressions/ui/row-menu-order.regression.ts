// Row ⋯ menus: every Library section, the chat list and the editors list the same actions in one order (QC panel 7,
// p2-08; panel 8, p2-05): Open, Rename, Tags, Duplicate, Move to folder, Favorite, defaults, the section's own actions, Export,
// Select, then Delete last, whatever order a page builds them in.
import assert from "node:assert/strict";

const { orderRowMenu, rowMenuSlot } =
  await import("../../../packages/client/src/components/overhaul/row-menu-order.js");

const keys = (list: { key: string }[]) => list.map((action) => action.key);

// Characters build Duplicate, Move, Tags, Favorite, Export, Select, Delete: Tags comes right after Rename.
assert.deepEqual(
  keys(
    orderRowMenu([
      { key: "dup" },
      { key: "move" },
      { key: "tags" },
      { key: "fav" },
      { key: "export" },
      { key: "select" },
      { key: "delete" },
    ]),
  ),
  ["tags", "dup", "move", "fav", "export", "select", "delete"],
);

// Chats build Pin first and Export before Move: Rename leads, Pin sits in the Favorite slot, Delete stays last.
assert.deepEqual(
  keys(
    orderRowMenu([
      { key: "pin" },
      { key: "rename" },
      { key: "tags" },
      { key: "export" },
      { key: "move" },
      { key: "delete" },
    ]),
  ),
  ["rename", "tags", "move", "pin", "export", "delete"],
);

// Assets built "use as default" and favorite first and Delete after Export; Rename now leads.
assert.deepEqual(
  keys(
    orderRowMenu([
      { key: "default" },
      { key: "favorite" },
      { key: "move" },
      { key: "rename" },
      { key: "export" },
      { key: "delete" },
    ]),
  ),
  ["rename", "move", "favorite", "default", "export", "delete"],
);

// Connections: Open first; the section's own action (Add to Shuffle) sits between the defaults and Export.
assert.deepEqual(
  keys(
    orderRowMenu([
      { key: "open" },
      { key: "default" },
      { key: "move-account" },
      { key: "move" },
      { key: "dup" },
      { key: "shuffle" },
      { key: "export" },
      { key: "delete" },
    ]),
  ),
  ["open", "dup", "move", "move-account", "default", "shuffle", "export", "delete"],
);

// Presets: a built-in preset offers Restore instead of Delete, after Select; Export for SillyTavern follows Export.
assert.deepEqual(
  keys(
    orderRowMenu([
      { key: "dup" },
      { key: "move" },
      { key: "export-st" },
      { key: "export" },
      { key: "select" },
      { key: "restore" },
    ]),
  ),
  ["dup", "move", "export", "export-st", "select", "restore"],
);

// Two of the section's own actions keep the order they came in, and nothing is dropped or added.
const own = [{ key: "delete" }, { key: "zeta" }, { key: "alpha" }, { key: "open" }];
assert.deepEqual(keys(orderRowMenu(own)), ["open", "zeta", "alpha", "delete"]);
assert.deepEqual(keys(own), ["delete", "zeta", "alpha", "open"], "the list it was given is not changed");
assert.ok(rowMenuSlot("delete") > rowMenuSlot("select") && rowMenuSlot("remove") === rowMenuSlot("delete"));
