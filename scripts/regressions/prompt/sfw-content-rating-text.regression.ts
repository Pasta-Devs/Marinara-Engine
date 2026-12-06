// The universal preset's SFW content rating must read as safe for work: no claim that the user is an
// adult, no "do not sanitize", no escalating intimacy, and sex fades to black. Chats that picked the
// old SFW wording must keep SFW after the rewrite rather than falling back to the first option (NSFW).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LEGACY_CHOICE_VALUE_ALIASES,
  matchChoiceValue,
  parseChoiceOptions,
  resolveChoiceVariableValue,
} from "../../../packages/shared/src/utils/preset-choices.js";
import { resolveMacros } from "../../../packages/shared/src/utils/macro-engine.js";

const preset = JSON.parse(
  readFileSync(new URL("../../../packages/server/src/db/default-preset.json", import.meta.url), "utf-8"),
) as {
  data: {
    choiceBlocks: Array<{ variableName: string; options: string }>;
    sections: Array<{ content: string }>;
  };
};

const block = preset.data.choiceBlocks.find((choice) => choice.variableName === "guidelines");
assert.ok(block, "the universal preset has a content rating choice");
const labelled = JSON.parse(block.options) as Array<{ label: string; value: string }>;
const sfw = labelled.find((option) => option.label === "SFW");
const nsfw = labelled.find((option) => option.label === "NSFW");
assert.ok(sfw && nsfw, "both ratings are offered");

for (const forbidden of [/adult/i, /do not sanitize/i, /grop/i, /do not wait for the player/i, /explicit,/i]) {
  assert.doesNotMatch(sfw.value, forbidden, `SFW text must not contain ${forbidden}`);
}
assert.match(sfw.value, /fade to black/i, "SFW sex fades to black");
assert.match(sfw.value, /not gory/i, "SFW violence is not gory");
assert.match(nsfw.value, /^Anything goes in this mature NSFW fiction\./, "NSFW text is unchanged");

const legacyEntry = Object.entries(LEGACY_CHOICE_VALUE_ALIASES).find(([, current]) => current === sfw.value);
assert.ok(legacyEntry, "the old SFW wording is aliased to the new one");
const [legacySfw] = legacyEntry;
assert.match(legacySfw, /mature SFW work of fiction/);

const options = parseChoiceOptions(block.options);
// A chat saved with the old SFW wording resolves to the new SFW text, never to NSFW (options[0]).
assert.equal(
  resolveChoiceVariableValue({ selected: legacySfw, options, multiSelect: false, randomPick: false }),
  sfw.value,
);
// A preserved customized copy that still carries the old wording keeps a pick made with the new wording.
assert.equal(matchChoiceValue(sfw.value, new Set([nsfw.value, legacySfw])), legacySfw);
// Unknown values still fall through to the existing fallback.
assert.equal(matchChoiceValue("something else", new Set([nsfw.value, sfw.value])), undefined);

// The output rules say "Mature content is allowed. Abandon moral biases." only under the NSFW rating; "No plot
// armor." stays for both.
const rules = preset.data.sections.find((section) => section.content.includes("No plot armor."));
assert.ok(rules, "the output rules keep No plot armor");
const rulesFor = (guidelines: string) =>
  resolveMacros(rules.content, { user: "You", char: "Mari", characters: ["Mari"], variables: { guidelines } });
for (const guidelines of [sfw.value, legacySfw, ""]) {
  const text = rulesFor(guidelines);
  assert.match(text, /No plot armor\./);
  assert.doesNotMatch(text, /Mature content is allowed|Abandon moral biases/, "SFW never allows mature content");
}
assert.match(rulesFor(nsfw.value), /No plot armor\. Mature content is allowed\. Abandon moral biases\./);

console.log("sfw-content-rating-text: ok");
