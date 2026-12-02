// #10134: a tracker with "Change outfits from the story" on sees the chat characters' Wardrobe outfits and gets the
// outfit instruction after its own prompt (the default or the user's). Off, or with no outfits, it sees neither.
import assert from "node:assert/strict";
import {
  DEFAULT_TRACKER_WARDROBE_INSTRUCTION,
  readTrackerWardrobeChanges,
  serializeTrackerWardrobeSettings,
  wardrobeOutfitChoices,
} from "../../../packages/shared/src/index.js";
import { executeAgent, executeAgentBatch } from "../../../packages/server/src/services/agents/agent-executor.js";
import { runNamedCases } from "../fixtures/named-cases.js";
import {
  makeCapturingProvider,
  makeRegressionAgentConfig,
  makeRegressionAgentContext,
} from "../fixtures/prompt-helpers.js";
import "../fixtures/regression-agent-definitions.js";

const raven = {
  id: "char-raven",
  name: "Raven",
  description: "A courier.",
  wardrobeOutfits: [
    { id: "casual", name: "Casual", description: "Jeans and a hoodie." },
    { id: "swim", name: "Swimsuit", description: "A black one-piece." },
  ],
  wardrobeOutfitId: "casual",
};
const crow = { id: "char-crow", name: "Crow", description: "No wardrobe." };

function tracker(settings: Record<string, unknown>, type = "character-tracker") {
  return makeRegressionAgentConfig({
    type,
    name: "Character Tracker",
    promptTemplate: 'Return JSON: {"presentCharacters": []}',
    settings: { resultType: "character_tracker_update", ...settings },
  });
}

async function promptOf(config: ReturnType<typeof tracker>, characters: unknown[] = [raven, crow]) {
  const capture = makeCapturingProvider("{}");
  await executeAgent(config as any, makeRegressionAgentContext({ characters } as any), capture.provider as any, "m");
  return capture.calls[0]!.map((message: { content: string }) => message.content).join("\n");
}

await runNamedCases([
  {
    name: "on: the outfits, the worn one, and the default instruction after the agent's own prompt",
    run: async () => {
      const text = await promptOf(tracker({ changeOutfitsFromStory: true }));
      assert.match(
        text,
        /<wardrobe_options>\nRaven wears: Casual\n- Casual: Jeans and a hoodie\.\n- Swimsuit: A black one-piece\.\n<\/wardrobe_options>/,
      );
      assert.doesNotMatch(text, /Crow wears/, "a card without outfits is left out");
      const own = text.indexOf('{"presentCharacters": []}');
      const instruction = text.indexOf(DEFAULT_TRACKER_WARDROBE_INSTRUCTION.split("\n")[0]!);
      assert.ok(own >= 0 && instruction > own, "the instruction follows the agent's own prompt");
    },
  },
  {
    name: "a custom instruction replaces the default; off or no outfits sends neither",
    run: async () => {
      const custom = await promptOf(
        tracker({ changeOutfitsFromStory: true, wardrobeInstruction: "SWAP_OUTFITS_RULE" }),
      );
      assert.match(custom, /SWAP_OUTFITS_RULE/);
      assert.doesNotMatch(custom, /only when the latest message has one of those characters/i);

      for (const [label, text] of [
        ["off", await promptOf(tracker({}))],
        ["no outfits", await promptOf(tracker({ changeOutfitsFromStory: true }), [crow])],
      ] as const) {
        assert.doesNotMatch(text, /wardrobe_options/, label);
        assert.doesNotMatch(text, /Wardrobe: <wardrobe_options>/, label);
      }
    },
  },
  {
    name: "in a shared request only the tracker that changes outfits gets the instruction",
    run: async () => {
      const capture = makeCapturingProvider("{}");
      const other = makeRegressionAgentConfig({ type: "background", name: "Background" });
      await executeAgentBatch(
        [tracker({ changeOutfitsFromStory: true }), other] as any,
        makeRegressionAgentContext({ characters: [raven] } as any),
        capture.provider as any,
        "m",
      );
      const text = capture.calls[0]!.map((message: { content: string }) => message.content).join("\n");
      assert.equal(text.split("Wardrobe: <wardrobe_options>").length, 2, "the instruction appears once");
      assert.match(text, /<wardrobe_options>/);
    },
  },
  {
    name: "shared helpers: outfit choices, result parsing and saved settings",
    run: () => {
      const card = {
        extensions: {
          wardrobe: {
            items: [
              { id: "a", name: "Casual", mode: "outfit", prose: "x".repeat(300) },
              { id: "w", name: "Wolf", mode: "transformation", prose: "Fur." },
              { id: "t", name: "Tagged", mode: "outfit", prose: "", imageTagsEnabled: true, imageTags: "red dress" },
            ],
          },
          wardrobeActive: { outfit: { id: "t", name: "Tagged" } },
        },
      };
      const choices = wardrobeOutfitChoices(card, 200);
      assert.deepEqual(
        choices.outfits.map((outfit) => [outfit.id, outfit.description.length]),
        [
          ["a", 201],
          ["t", 9],
        ],
        "Forms are left out, long prose is cut, tag-only outfits use their tags",
      );
      assert.equal(choices.wornOutfitId, "t");

      assert.deepEqual(
        readTrackerWardrobeChanges({
          wardrobe: [
            { character: " Raven ", outfit: "Swimsuit" },
            { character: "Raven" },
            "bad",
            { character: "", outfit: "x" },
          ],
        }),
        [{ character: "Raven", outfit: "Swimsuit" }],
      );
      assert.deepEqual(readTrackerWardrobeChanges({ wardrobe: "Swimsuit" }), []);

      assert.deepEqual(
        serializeTrackerWardrobeSettings({ enabled: false, instruction: DEFAULT_TRACKER_WARDROBE_INSTRUCTION }),
        {},
      );
      assert.deepEqual(serializeTrackerWardrobeSettings({ enabled: true, instruction: " mine " }), {
        changeOutfitsFromStory: true,
        wardrobeInstruction: "mine",
      });
    },
  },
]);
