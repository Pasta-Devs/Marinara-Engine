import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { keepSessionOrder } from "../../../packages/client/src/lib/panel-sort.js";

// Panel 4 #49: turning a lorebook on or off saved it with a newer time, and the Recent sort moved it to the top.
// The Lorebooks list keeps its order for the session until the sort changes or rows come or go.

const a = { id: "a" };
const b = { id: "b" };
const c = { id: "c" };
const previous = { sortKey: "recent", ids: ["a", "b", "c"] };

assert.deepEqual(
  keepSessionOrder(previous, [c, a, b], "recent").map((row) => row.id),
  ["a", "b", "c"],
  "a toggle",
);
assert.deepEqual(
  keepSessionOrder(previous, [c, a, b], "name-asc").map((row) => row.id),
  ["c", "a", "b"],
  "new sort",
);
assert.deepEqual(
  keepSessionOrder(previous, [a, c], "recent").map((row) => row.id),
  ["a", "c"],
  "a row went away",
);
assert.deepEqual(
  keepSessionOrder(previous, [{ id: "d" }, a, c], "recent").map((row) => row.id),
  ["d", "a", "c"],
  "a different row set re-sorts",
);
assert.deepEqual(
  keepSessionOrder(null, [c, a], "recent").map((row) => row.id),
  ["c", "a"],
  "first render",
);
const fresh = { id: "b", enabled: false };
assert.equal(keepSessionOrder(previous, [c, a, fresh], "recent")[1], fresh, "rows carry their new contents");

const tables = readFileSync(
  new URL("../../../packages/client/src/components/overhaul/LibraryTables.tsx", import.meta.url),
  "utf8",
);
assert.match(tables, /keepSessionOrder\(lorebookOrderRef\.current, sorted, sort\)/u);
