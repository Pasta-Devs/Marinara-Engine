import assert from "node:assert/strict";
import { estimateTextTokens } from "../../../packages/shared/src/utils/token-estimator.js";
import {
  cardTokenTotal,
  characterTokenRows,
  largestGreetingTokens,
  personaTokenRows,
} from "../../../packages/client/src/lib/card-inspector.js";

// The editor Inspector (ultrawide) lists a card's prompt fields with their tokens. Empty fields stay out, the
// greetings are one row that counts all of them, and the total pays for one greeting: the longest.

const character = {
  name: "Wren",
  description: "A sharp-tongued cartographer.",
  personality: "sarcastic, loyal",
  scenario: "",
  first_mes: "Shut the door.",
  alternate_greetings: ["Oh. It's you, and you're late again, as always.", "  "],
  mes_example: "",
  system_prompt: "",
  post_history_instructions: "",
  extensions: { appearance: "Ink-stained fingers.", backstory: "", depth_prompt: { prompt: "Stay terse." } },
  character_book: { entries: [{ content: "The harbor watch changes at midnight." }, { content: "" }] },
};

const rows = characterTokenRows(character);
assert.deepEqual(
  rows.map((row) => row.id),
  ["description", "personality", "appearance", "greetings", "depth_prompt", "character_book"],
  "empty fields are left out and the rows keep the editor's order",
);
const greetings = rows.find((row) => row.id === "greetings");
assert.equal(greetings?.count, 2, "a blank alternate greeting is not counted");
assert.equal(
  greetings?.tokens,
  estimateTextTokens("Shut the door.") + estimateTextTokens("Oh. It's you, and you're late again, as always."),
);
assert.equal(rows.find((row) => row.id === "character_book")?.count, 2, "the embedded lorebook row counts its entries");

const largest = largestGreetingTokens(character);
assert.equal(largest, estimateTextTokens("Oh. It's you, and you're late again, as always."));
const withoutGreetings = rows.filter((row) => row.id !== "greetings").reduce((sum, row) => sum + row.tokens, 0);
assert.equal(cardTokenTotal(rows, largest), withoutGreetings + largest, "the total counts only the longest greeting");

assert.deepEqual(characterTokenRows({ name: "Blank" }), [], "a blank card has no rows");

const persona = {
  description: "A quiet dockhand.",
  personality: "",
  appearance: "Tall.",
  backstory: "",
  mes_example: "",
};
assert.deepEqual(
  personaTokenRows(persona).map((row) => [row.id, row.tokens]),
  [
    ["description", estimateTextTokens("A quiet dockhand.")],
    ["appearance", estimateTextTokens("Tall.")],
  ],
);

console.log("card inspector tokens: ok");
