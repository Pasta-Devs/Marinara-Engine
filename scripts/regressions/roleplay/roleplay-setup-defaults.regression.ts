import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Panel p1-05: the Roleplay setup page started "The AI plays" on Game Master before a character was picked, and
// asked for the content rating every time. Driven through the setup page's own start rules.
const stored = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  },
});
const { buildBaseSelections, newChatStartHints, writeLastRating, STOCK_ROLE_QUESTION } =
  await import("../../../packages/client/src/components/presets/choice-selection-defaults.js");

const variable = (variableName: string, question: string, labels: string[]) => ({
  id: variableName,
  variableName,
  question,
  options: labels.map((label) => ({ label, value: label })),
  multiSelect: false,
  randomPick: false,
  displayMode: "auto" as const,
  optionSort: "manual" as const,
});
const role = variable("role", STOCK_ROLE_QUESTION, ["Game Master", "Roleplayer", "Writer"]);
const rating = variable("rating", "Choose between NSFW and SFW.", ["SFW", "NSFW"]);
const variables = [role, rating];
const fallback = { role: "Game Master", rating: "SFW" };
const start = (hints: { characterCount: number | undefined; lastRating: string | null }) =>
  buildBaseSelections(variables, {}, {}, fallback, false, hints.characterCount, hints.lastRating);

// A new roleplay with no character picked yet, or one, starts on Roleplayer; a group on Game Master.
assert.equal(start(newChatStartHints("p", false, 0)).role, "Roleplayer");
assert.equal(start(newChatStartHints("p", false, 1)).role, "Roleplayer");
assert.equal(start(newChatStartHints("p", false, 3)).role, "Game Master");
// Chat settings keeps what the chat has.
assert.equal(start(newChatStartHints("p", true, 1)).role, "Game Master");

// The rating is asked the first time, and starting a roleplay remembers the one picked.
assert.equal(start(newChatStartHints("p", false, 1)).rating, "", "the first setup asks for the rating");
writeLastRating("p", variables, { role: "Roleplayer", rating: "NSFW" });
assert.equal(start(newChatStartHints("p", false, 1)).rating, "NSFW", "the next setup starts on that rating");
assert.equal(start(newChatStartHints("other", false, 1)).rating, "", "per preset");
assert.equal(start(newChatStartHints("p", true, 1)).rating, "", "only a new chat's setup page reuses it");
// ...when the preset still offers it.
const sfwOnly = variable("rating", "Choose between NSFW and SFW.", ["SFW", "NSFW (soft)"]);
assert.equal(
  buildBaseSelections([sfwOnly], {}, {}, { rating: "SFW" }, false, 1, newChatStartHints("p", false, 1).lastRating)
    .rating,
  "",
);

// The random row says what it does.
const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
assert.equal(en["ui.chat.conversationquicksetup.addRandomCharacter"], "Add a random character");

console.info("Roleplay setup: role follows the mode and the last rating is reused.");
