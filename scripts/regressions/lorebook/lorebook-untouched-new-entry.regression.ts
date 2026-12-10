// Panel 7 p5-15: New entry used to leave an empty, switched-on "New Entry" behind when you moved on without typing.
// The editor now takes such an entry away again; this pins which entries count as untouched, and what the editor's
// tracker does when another entry opens, another New entry starts or the editor closes.
import assert from "node:assert/strict";
import {
  createUntouchedNewEntryTracker,
  isUntouchedNewLorebookEntry,
} from "../../../packages/client/src/lib/lorebook-new-entry.ts";

const fresh = { name: "New Entry", content: "", description: "", keys: [], secondaryKeys: [] };
assert.equal(isUntouchedNewLorebookEntry(fresh), true, "an entry as New entry made it is untouched");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, keys: [""] }), true, "an empty key row is still untouched");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, name: "Harbor" }), false, "a renamed entry stays");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, content: "Gulls." }), false, "an entry with text stays");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, keys: ["gull"] }), false, "an entry with a key stays");
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, secondaryKeys: ["pier"] }), false);
assert.equal(isUntouchedNewLorebookEntry({ ...fresh, description: "Docks" }), false);

function editor(entries: Record<string, Partial<typeof fresh>>, drafts: string[] = []) {
  const removed: string[] = [];
  const tracker = createUntouchedNewEntryTracker({
    hasDraft: (id) => drafts.includes(id),
    findEntry: (id) => entries[id],
    remove: (id) => removed.push(id),
  });
  return { tracker, removed };
}

{
  const { tracker, removed } = editor({ e1: fresh });
  tracker.made("e1");
  tracker.discard("e1");
  assert.deepEqual(removed, [], "the new entry opening (it is the open one) keeps it");
  tracker.discard("e2");
  assert.deepEqual(removed, ["e1"], "opening another entry takes the untouched one away");
  tracker.discard();
  assert.deepEqual(removed, ["e1"], "it is taken away once");
}
{
  const { tracker, removed } = editor({ e1: fresh });
  tracker.made("e1");
  tracker.discard();
  assert.deepEqual(removed, ["e1"], "leaving the editor (or another New entry) takes it away");
}
{
  const { tracker, removed } = editor({ e1: fresh }, ["e1"]);
  tracker.made("e1");
  tracker.discard("e2");
  assert.deepEqual(removed, [], "an entry with unsaved typing is kept");
}
{
  const { tracker, removed } = editor({ e1: { ...fresh, name: "Harbor" }, e2: fresh });
  tracker.made("e1");
  tracker.discard("e2");
  assert.deepEqual(removed, [], "an entry that was filled in is kept");
  tracker.discard();
  assert.deepEqual(removed, [], "an entry New entry did not make is never taken");
}
console.log("lorebook untouched new entry: OK");
