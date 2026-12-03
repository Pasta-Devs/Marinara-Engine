import assert from "node:assert/strict";
import {
  cardTokenTotal,
  characterPromptTokenRows,
  estimateCharacterCardTokens,
  estimatePersonaTokens,
  largestGreetingTokens,
  personaPromptTokenRows,
} from "../../../packages/shared/src/utils/character-token-estimator.js";
import { estimateTextTokens } from "../../../packages/shared/src/utils/token-estimator.js";

// Panel 4 #24: the grid badge (server catalog), the ultrawide detail and the editor Inspector showed different
// numbers. A card's tokens are its prompt cost: every prompt field plus the longest greeting, the same everywhere.

const wren = {
  name: "Wren",
  description: "A sharp-tongued cartographer.",
  personality: "sarcastic, loyal",
  first_mes: "Shut the door.",
  alternate_greetings: ["Oh. It's you, and you're late again, as always."],
  creator_notes: "Made for the harbor campaign. Please credit me when you share this card anywhere at all.",
  extensions: { world: "The harbor city of Saltmarsh.", depth_prompt: { prompt: "Stay terse." } },
  character_book: {
    name: "Wren lore",
    entries: [{ name: "Watch", keys: ["watch", "guard"], content: "The watch changes at midnight." }],
  },
};

const total = estimateCharacterCardTokens(wren);
assert.equal(
  total,
  cardTokenTotal(characterPromptTokenRows(wren), largestGreetingTokens(wren)),
  "the grid number equals the Inspector total",
);
assert.equal(
  total,
  estimateTextTokens("A sharp-tongued cartographer.") +
    estimateTextTokens("sarcastic, loyal") +
    estimateTextTokens("The harbor city of Saltmarsh.") +
    estimateTextTokens("Oh. It's you, and you're late again, as always.") +
    estimateTextTokens("Stay terse.") +
    estimateTextTokens("The watch changes at midnight."),
  "prompt fields, the longest greeting and lorebook content only",
);
assert.equal(
  estimateCharacterCardTokens({ ...wren, name: "Wren (Copy)" }),
  total,
  "a copy's longer name doesn't change its tokens",
);
assert.equal(
  estimateCharacterCardTokens({ ...wren, creator_notes: "" }),
  total,
  "creator notes are not sent, so they don't count",
);
assert.ok(
  characterPromptTokenRows(wren).some((row) => row.id === "world"),
  "the World field is a prompt field and has its own row",
);

const persona = { description: "A quiet dockhand.", appearance: "Tall.", backstory: "" };
assert.equal(
  estimatePersonaTokens(persona),
  cardTokenTotal(personaPromptTokenRows(persona)),
  "a persona's Library number equals its Inspector total",
);
