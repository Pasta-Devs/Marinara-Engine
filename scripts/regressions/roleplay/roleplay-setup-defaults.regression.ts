import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Panel p1-05: the Roleplay setup page started "The AI plays" on Game Master before a character was picked,
// asked for the content rating every time, and its "Random · Dice pick" row read like something else.
const choices = readFileSync(
  new URL("../../../packages/client/src/components/presets/ChoiceSelectionModal.tsx", import.meta.url),
  "utf8",
);
const wizard = readFileSync(new URL("../../../packages/client/src/components/chat/ChatSetupWizard.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul.css", import.meta.url), "utf8");

assert.match(
  choices,
  /characterCount !== undefined && characterCount <= 1 && v\.question === STOCK_ROLE_QUESTION/u,
  "a new roleplay with no character picked yet, or one, starts on Roleplayer",
);
assert.match(choices, /saveOnChange \? undefined : characterCount/u, "Chat settings keeps what the chat has");
assert.match(choices, /writeLastRating\(presetId, variables, selections\);/u, "starting a roleplay remembers the rating picked");
assert.match(
  choices,
  /const last = lastRating \? sanitizeChoiceSelection\(v, lastRating\) : undefined;/u,
  "the next setup starts on that rating when the preset still offers it",
);
assert.match(choices, /saveOnChange \? null : readLastRating\(presetId\)/u, "only a new chat's setup page reuses it");
assert.doesNotMatch(wizard, /ui\.chat\.conversationquicksetup\.dicePick/u, "no bare Dice pick row");
assert.equal(
  (wizard.match(/ui\.chat\.conversationquicksetup\.addRandomCharacter/gu) ?? []).length,
  2,
  "Conversation and Roleplay both say Add a random character",
);
assert.match(
  css,
  /\.ov-setup \.ov-setup__field > :is\(select, button\[aria-haspopup\]:not\(\.ov-ideas\)\),\s*\.ov-setup \.ov-setup__choices \.ov-setup__field select:not\(\[multiple\]\) \{\s*width: 100%;\s*min-height: 2\.25rem;/u,
  "every picker row on a setup page shares one size",
);

console.info("Roleplay setup: role follows the mode, the last rating is reused, and the random row says what it does.");
