// Import Character: a file added while a card waits on a question (embedded lorebook, "Already in your library")
// or while files import waits its turn instead of replacing the waiting card, which then never imported and was
// never reported (QC panel 3, p2-01). Every round's results add up, so the summary counts all of them.
import assert from "node:assert/strict";
import { ImportRounds } from "../../../packages/client/src/lib/import-rounds.js";

const rounds = new ImportRounds<string, string>();

// Marlowe starts and stops on the lorebook question: the round stays open.
assert.equal(rounds.offer(["marlowe.png"]), "start");
rounds.begin();
// Professor is dropped before the question is answered: it waits.
assert.equal(rounds.offer(["professor.json"]), "queued");
assert.equal(rounds.queuedCount, 1);

// The answer imports Marlowe; the batch stays open for Professor.
rounds.begin();
assert.deepEqual(rounds.finish(["Imported Marlowe"]), ["Imported Marlowe"]);
assert.equal(rounds.offer(["late.json"]), "queued", "a file dropped before the queue starts waits too");
assert.deepEqual(rounds.takeQueued(), ["professor.json", "late.json"]);
assert.equal(rounds.queuedCount, 0);
rounds.begin();
assert.deepEqual(
  rounds.finish(["Imported Professor", "Imported Late"]),
  ["Imported Marlowe", "Imported Professor", "Imported Late"],
  "the summary counts every round",
);
assert.deepEqual(rounds.takeQueued(), []);

// Nothing open: a new drop starts a fresh batch with a fresh summary.
assert.equal(rounds.offer(["next.json"]), "start");
assert.deepEqual(rounds.results, []);

rounds.begin();
rounds.offer(["x.json"]);
rounds.reset();
assert.equal(rounds.queuedCount, 0, "closing the window forgets waiting files");
assert.equal(rounds.offer(["y.json"]), "start");

console.log("import character rounds regression passed");
