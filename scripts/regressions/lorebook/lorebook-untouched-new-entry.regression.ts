// Panel 7 p5-15: New entry used to leave an empty, switched-on "New Entry" behind when you moved on without typing.
// The editor now takes such an entry away again; this pins which entries count as untouched, and that the editor
// wires the discard to opening another entry and to leaving.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isUntouchedNewLorebookEntry } from "../../../packages/client/src/lib/lorebook-new-entry.ts";

const fresh = { name: "New Entry", content: "", description: "", keys: [], secondaryKeys: [] };
assert.equal(isUntouchedNewLorebookEntry(fresh), true, "an entry as New entry made it is untouched");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, keys: [""] }), true, "an empty key row is still untouched");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, name: "Harbor" }), false, "a renamed entry stays");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, content: "Gulls." }), false, "an entry with text stays");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, keys: ["gull"] }), false, "an entry with a key stays");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, secondaryKeys: ["pier"] }), false);
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, description: "Docks" }), false);

const editor = readFileSync(
  new URL("../../../packages/client/src/components/lorebooks/LorebookEditor.tsx", import.meta.url),
  "utf8",
);
assert.match(editor, /discardUntouchedNewEntry\.current\(expandedEntryId\)/u, "opening another entry discards it");
assert.match(editor, /useEffect\(\(\) => \(\) => discardUntouchedNewEntry\.current\(\), \[\]\)/u, "leaving discards it");
assert.match(editor, /entryDraftsRef\.current\.has\(id\)\) return;/u, "an entry with unsaved typing is kept");
console.log("lorebook untouched new entry: OK");
