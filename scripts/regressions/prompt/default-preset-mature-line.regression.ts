// The Universal preset's output rules said "Mature content is allowed. Abandon moral biases." under every content
// rating, so a chat set to SFW still told the model to allow mature content. That line now follows the NSFW rating;
// "No plot armor." stays for both.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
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
assert.ok(block, "the Universal preset has a content rating choice");
const options = JSON.parse(block.options) as Array<{ label: string; value: string }>;
const nsfw = options.find((option) => option.label === "NSFW");
const sfw = options.find((option) => option.label === "SFW");
assert.ok(nsfw && sfw, "the content rating offers NSFW and SFW");

const rules = preset.data.sections.find((section) => section.content.includes("No plot armor."));
assert.ok(rules, "the output rules keep No plot armor");
const rulesFor = (guidelines: string) =>
  resolveMacros(rules.content, { user: "You", char: "Mari", characters: ["Mari"], variables: { guidelines } });

// The gate looks for the NSFW option's own opening, so SFW guidelines that merely mention NSFW never pass it.
assert.ok(nsfw.value.startsWith("Anything goes in this mature NSFW fiction"), "the NSFW option keeps its opening");
for (const guidelines of [sfw.value, "", `${sfw.value} Keep it SFW, no NSFW content.`]) {
  const text = rulesFor(guidelines);
  assert.match(text, /No plot armor\./);
  assert.doesNotMatch(text, /Mature content is allowed|Abandon moral biases/, "SFW never allows mature content");
}
assert.match(rulesFor(nsfw.value), /No plot armor\. Mature content is allowed\. Abandon moral biases\./);

console.log("default-preset-mature-line: ok");
