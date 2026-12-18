import assert from "node:assert/strict";
import { MARI_PRESET_IDS } from "../../../packages/shared/src/types/professor-mari-workspace.ts";
import { prepare, score } from "../../mari-voice-eval.mjs";

// Exercise grading only. These strings are deliberately synthetic.
const rows = MARI_PRESET_IDS.flatMap((preset) =>
  [1, 2].map((repeat) => ({
    preset,
    repeat,
    task: "A",
    runtime: "synthetic",
    model: "fixture",
    question: "A neutral question",
    firstReply: repeat === 2 && preset === "party" ? "" : "A candidate",
    stateVerified: preset !== "basic" || repeat === 1,
    firstPass: preset !== "office" || repeat === 1,
  })),
);
assert.throws(() => prepare(rows.slice(1)), /Missing persona/);
assert.throws(() => prepare([...rows, rows[0]]), /Duplicate/);
const { key, review } = prepare(rows);
for (const card of review.cards) {
  assert.deepEqual(Object.keys(card).sort(), ["accurate", "answer", "goal", "guess", "id", "natural", "question"]);
  const trial = key.find((item) => item.id === card.id);
  card.guess = trial.preset === "golden" ? "office" : trial.preset;
  card.goal = true;
  card.accurate = true;
  card.natural = trial.preset !== "safari";
}
const results = score(review, key);
const item = (id) => results.find((row) => row.preset === id);
assert.equal(item("golden").guesses.office, 2);
assert.equal(item("golden").joint, 0);
assert.equal(item("office").taskPassed, 1);
assert.equal(item("basic").allRepeatsPassed, 0);
assert.equal(item("party").guesses.unanswered, 1);
assert.equal(item("raccoon").joint, 2);
assert.equal(item("raccoon").allRepeatsPassed, 1);
assert.equal(item("safari").joint, 0);
assert.throws(() => score({ cards: review.cards.slice(1) }, key));
