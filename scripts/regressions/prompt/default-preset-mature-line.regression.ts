// The Universal preset's output rules said "Mature content is allowed. Abandon moral biases." under every content
// rating, so a chat set to SFW still told the model to allow mature content. That line now follows the NSFW rating;
// "No plot armor." stays for both. The phone apps ship the preset without that rating (scripts/build-web-core.mjs): their
// prompt is a computer's without the Guidelines section, also for a chat that still has the choice saved.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assemblePrompt, type AssemblerInput } from "../../../packages/server/src/services/prompt/assembler.js";
import { resolveMacros } from "../../../packages/shared/src/utils/macro-engine.js";
import { phoneDefaultPreset } from "../../build-web-core.mjs";

const shipped = readFileSync(new URL("../../../packages/server/src/db/default-preset.json", import.meta.url), "utf-8");
const preset = JSON.parse(shipped) as {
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

type Preset = {
  data: { preset: AssemblerInput["preset"] & { defaultChoices: string } } & Pick<
    AssemblerInput,
    "sections" | "groups" | "choiceBlocks"
  >;
};
/** What the preset's own sections (no chat, card or lorebook) send for a chat with these choices saved. */
const prompt = async (json: string, chatChoices: Record<string, string>) => {
  const { data } = JSON.parse(json) as Preset;
  const { messages } = await assemblePrompt({
    ...data,
    sections: data.sections.filter((section) => section.isMarker !== "true"),
    db: undefined as unknown as AssemblerInput["db"],
    chatChoices: { ...(JSON.parse(data.preset.defaultChoices) as Record<string, string>), ...chatChoices },
    chatId: "phone-preset",
    characterIds: [],
    personaName: "You",
    personaDescription: "",
    chatMessages: [],
    disableLorebooks: true,
  });
  return messages.map(({ content }) => content).join("\n");
};
const onPhone = phoneDefaultPreset(shipped) as string;
const computer = await prompt(shipped, { guidelines: sfw.value });
const withoutRating = computer.replace(/<guidelines>.*?<\/guidelines>\n+/su, "");
assert.notEqual(withoutRating, computer, "a computer's prompt has the Guidelines section");
for (const chatChoices of [{}, { guidelines: nsfw.value }, { guidelines: sfw.value }] as Array<Record<string, string>>)
  assert.equal(await prompt(onPhone, chatChoices), withoutRating, "a phone's is the same without it");
assert.throws(() => phoneDefaultPreset(onPhone), /default-preset\.json/, "a preset without the choice stops the build");

console.log("default-preset-mature-line: ok");
