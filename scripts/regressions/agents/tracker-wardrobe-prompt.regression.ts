// #10134: a tracker with "Change outfits from the story" on sees the chat characters' Wardrobe outfits and gets the
// outfit instruction after its own prompt (the default or the user's). Off, or with no outfits, it sees neither.
import assert from "node:assert/strict";
import {
  DEFAULT_TRACKER_WARDROBE_INSTRUCTION,
  DEFAULT_PERSONA_WARDROBE_INSTRUCTION,
  defaultWardrobeInstructionFor,
  readTrackerWardrobeChanges,
  serializeTrackerWardrobeSettings,
  wardrobeOutfitChoices,
} from "../../../packages/shared/src/index.js";
import { executeAgent, executeAgentBatch } from "../../../packages/server/src/services/agents/agent-executor.js";
import { loadCharacterPromptInfo } from "../../../packages/server/src/services/generation/character-prompt-context.js";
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
    name: "A card's long outfit look reaches the tracker whole",
    run: async () => {
      const prose = `${"A coat with silver thread. ".repeat(20)}The lining hides a map.`;
      const data = {
        name: "Raven",
        description: "A courier.",
        extensions: {
          wardrobe: { items: [{ id: "coat", name: "Coat", mode: "outfit", prose, description: "", imageTags: "" }] },
        },
      };
      const cast = await loadCharacterPromptInfo({
        chars: { getById: async () => ({ data: JSON.stringify(data) }) },
        characterIds: ["char-raven"],
        chatMode: "roleplay",
      });
      const text = await promptOf(tracker({ changeOutfitsFromStory: true }), cast);
      assert.ok(text.includes(`- Coat: ${prose}`), "the end of a long look is in the prompt");
    },
  },
  {
    name: "Forms are listed with the current one, also for a card with Forms only (#10153)",
    run: async () => {
      const wolf = { id: "wolf", name: "Wolf", description: "A grey wolf." };
      const text = await promptOf(tracker({ changeOutfitsFromStory: true }), [
        { ...raven, wardrobeForms: [wolf], wardrobeFormId: null },
        { ...crow, wardrobeForms: [wolf], wardrobeFormId: "wolf" },
      ]);
      assert.match(
        text,
        /Raven wears: Casual\n- Casual: Jeans and a hoodie\.\n- Swimsuit: A black one-piece\.\nRaven's form: none \(their usual self\)\n- Wolf: A grey wolf\.\nCrow's form: Wolf\n- Wolf: A grey wolf\.\n<\/wardrobe_options>/,
      );
      assert.doesNotMatch(text, /Crow wears/, "a card without outfits lists no outfit line");
    },
  },
  {
    name: "a soft default outfit is named as the default, not as a pick (#10170)",
    run: async () => {
      const text = await promptOf(tracker({ changeOutfitsFromStory: true }), [
        { ...raven, wardrobeOutfitIsDefault: true },
      ]);
      assert.match(text, /Raven wears: Casual \(their default, unless the story changed it\)\n- Casual: /);
    },
  },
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
    name: "a model's wardrobe answer survives the shared-request split and a root-level update envelope",
    run: async () => {
      const wardrobe = [{ character: "Raven", outfit: "Swimsuit" }];
      const batch = makeCapturingProvider(
        JSON.stringify({
          "character-tracker": { presentCharacters: [{ name: "Raven", outfit: "swimsuit" }], wardrobe },
          background: { chosen: null },
        }),
      );
      const results = await executeAgentBatch(
        [tracker({ changeOutfitsFromStory: true }), makeRegressionAgentConfig({ type: "background" })] as any,
        makeRegressionAgentContext({ characters: [raven] } as any),
        batch.provider as any,
        "m",
      );
      const trackerResult = results.find((entry) => entry.agentType === "character-tracker");
      assert.deepEqual((trackerResult?.data as { wardrobe?: unknown })?.wardrobe, wardrobe, "shared request");

      const single = makeCapturingProvider(
        JSON.stringify({ updates: [{ name: "Raven", outfit: "swimsuit" }], wardrobe }),
      );
      const result = await executeAgent(
        tracker({ changeOutfitsFromStory: true }) as any,
        makeRegressionAgentContext({ characters: [raven] } as any),
        single.provider as any,
        "m",
      );
      const data = result.data as { wardrobe?: unknown; presentCharacters?: unknown };
      assert.deepEqual(data.wardrobe, wardrobe, "root-level envelope keeps the wardrobe key");
      assert.ok(data.presentCharacters, "and its rows move under presentCharacters");
    },
  },
  {
    name: "a custom agent returning Character Tracker results gets the block and the instruction",
    run: async () => {
      const custom = makeRegressionAgentConfig({
        type: "my-dresser",
        name: "Dresser",
        isCustomAgent: true,
        promptTemplate: 'Return JSON: {"presentCharacters": []}',
        settings: {
          resultType: "character_tracker_update",
          customCapabilities: { edit_trackers: true },
          changeOutfitsFromStory: true,
        },
      });
      const text = await promptOf(custom as any);
      assert.match(text, /<wardrobe_options>/);
      assert.match(text, /Wardrobe: <wardrobe_options> lists the outfits/);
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
          wardrobeActive: { outfit: { id: "t", name: "Tagged" }, form: { id: "w", name: "Wolf" } },
        },
      };
      const choices = wardrobeOutfitChoices(card);
      assert.deepEqual(
        choices.outfits.map((outfit) => [outfit.id, outfit.description.length]),
        [
          ["a", 300],
          ["t", 9],
        ],
        "Forms are left out, long prose stays whole, tag-only outfits use their tags",
      );
      assert.equal(choices.wornOutfitId, "t");
      assert.deepEqual(
        choices.forms.map((form) => [form.id, form.description]),
        [["w", "Fur."]],
        "Forms come in their own list",
      );
      assert.equal(choices.wornFormId, "w");

      // #10155: a one-line description goes first; the schema cuts an over-long one instead of dropping the item.
      const described = wardrobeOutfitChoices({
        extensions: {
          wardrobe: {
            items: [
              { id: "robe", name: "Robe", mode: "outfit", prose: "A long paragraph.", description: "white bathrobe" },
              { id: "long", name: "Long", mode: "outfit", prose: "", description: "y".repeat(300) },
              { id: "bad", name: "Bad", mode: "outfit", prose: "Plain prose.", description: 42 },
              // A long description without prose goes whole.
              { id: "coat", name: "Coat", mode: "outfit", prose: "", description: `${"c".repeat(119)}🧥 and more` },
            ],
          },
        },
      });
      assert.deepEqual(
        described.outfits.map((outfit) => [
          outfit.id,
          outfit.description.length > 50 ? outfit.description.length : outfit.description,
        ]),
        [
          ["robe", "white bathrobe"],
          ["long", 120],
          ["bad", "Plain prose."],
          ["coat", 119],
        ],
        "description first, cut at 120 by the schema without splitting an emoji; a malformed one falls back to the prose",
      );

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
        readTrackerWardrobeChanges({
          wardrobe: [
            { character: "Raven", outfit: null },
            { character: "Raven", form: "Wolf", outfit: 5 },
            { character: "Raven", outfit: "  ", form: null },
            { character: "Raven", outfit: 5 },
          ],
        }),
        [
          { character: "Raven", outfit: null },
          { character: "Raven", form: "Wolf" },
          { character: "Raven", form: null },
        ],
        "null clears a slot; a blank or non-string slot is left out",
      );
      assert.deepEqual(
        readTrackerWardrobeChanges({ wardrobe: [{ character: "Rae &amp; Co", outfit: "Raven&apos;s Coat" }] }),
        [
          {
            character: "Rae & Co",
            outfit: "Raven's Coat",
            rawCharacter: "Rae &amp; Co",
            rawOutfit: "Raven&apos;s Coat",
          },
        ],
        "names echoed XML-escaped from <wardrobe_options> are read back plain",
      );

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
  {
    name: "Persona Stats with the setting on sees only the persona's outfits and gets the persona instruction (#10465)",
    run: async () => {
      const personaStats = (settings: Record<string, unknown>) =>
        makeRegressionAgentConfig({
          type: "persona-stats",
          name: "Persona Stats",
          promptTemplate: 'Return JSON: {"stats": []}',
          settings: { resultType: "persona_stats_update", ...settings },
        });
      const kit = {
        id: "persona-kit",
        kind: "persona",
        outfits: [
          { id: "uniform", name: "Uniform", description: "A navy uniform." },
          { id: "swim", name: "Swimsuit", description: "A red swimsuit." },
        ],
        outfitId: "uniform",
        outfitIsDefault: true,
        forms: [{ id: "fox", name: "Fox", description: "A red fox." }],
        formId: null,
      };
      const run = async (configs: unknown[], characters: unknown[] = [raven], wardrobe: unknown = kit) => {
        const capture = makeCapturingProvider("{}");
        const context = makeRegressionAgentContext({
          characters,
          persona: { name: "Kit", description: "The user.", ...(wardrobe ? { wardrobe } : {}) },
        } as any);
        await executeAgentBatch(configs as any, context, capture.provider as any, "m");
        return capture.calls[0]!.map((message: { content: string }) => message.content).join("\n");
      };

      const text = await run([personaStats({ changeOutfitsFromStory: true })]);
      assert.ok(text.includes(DEFAULT_PERSONA_WARDROBE_INSTRUCTION), "the persona's own instruction");
      assert.ok(!text.includes(DEFAULT_TRACKER_WARDROBE_INSTRUCTION));
      assert.match(
        text,
        /<wardrobe_options>\nThe user's persona is Kit\.\nKit wears: Uniform \(their default, unless the story changed it\)\n- Uniform: A navy uniform\.\n- Swimsuit: A red swimsuit\.\nKit's form: none \(their usual self\)\n- Fox: A red fox\.\n<\/wardrobe_options>/,
      );
      assert.doesNotMatch(text, /Raven wears/, "Persona Stats isn't shown the chat characters' outfits");

      assert.doesNotMatch(await run([personaStats({})]), /wardrobe_options/, "off: no block, no instruction");
      assert.doesNotMatch(
        await run([personaStats({ changeOutfitsFromStory: true })], [raven], null),
        /wardrobe_options/,
        "a persona without outfits or Forms gets neither",
      );
      assert.doesNotMatch(
        await run([personaStats({ changeOutfitsFromStory: true })], [{ ...raven, id: "persona-kit" }]),
        /wardrobe_options/,
        "a persona that is also a chat character is left to the Character Tracker",
      );

      const both = await run([
        tracker({ changeOutfitsFromStory: true }),
        personaStats({ changeOutfitsFromStory: true }),
      ]);
      assert.equal(both.split("<wardrobe_options>\n").length, 2, "one shared block");
      assert.match(
        both,
        /Raven wears: Casual[\s\S]*The user's persona is Kit\./,
        "it lists the characters and the persona",
      );
      assert.ok(
        both.includes(DEFAULT_TRACKER_WARDROBE_INSTRUCTION) && both.includes(DEFAULT_PERSONA_WARDROBE_INSTRUCTION),
      );

      // The answer keeps its wardrobe key in a shared request and in a root-level stats envelope.
      const wardrobe = [{ character: "Kit", outfit: "Swimsuit" }];
      const shared = makeCapturingProvider(
        JSON.stringify({ "persona-stats": { stats: [{ name: "Energy", value: 50 }], wardrobe }, background: {} }),
      );
      const results = await executeAgentBatch(
        [personaStats({ changeOutfitsFromStory: true }), makeRegressionAgentConfig({ type: "background" })] as any,
        makeRegressionAgentContext({
          characters: [raven],
          persona: { name: "Kit", description: "", wardrobe: kit },
        } as any),
        shared.provider as any,
        "m",
      );
      const personaResult = results.find((entry) => entry.agentType === "persona-stats");
      assert.deepEqual((personaResult?.data as { wardrobe?: unknown })?.wardrobe, wardrobe, "shared request");
      const single = makeCapturingProvider(JSON.stringify({ updates: [{ name: "Energy", value: 50 }], wardrobe }));
      const alone = await executeAgent(
        personaStats({ changeOutfitsFromStory: true }) as any,
        makeRegressionAgentContext({
          characters: [raven],
          persona: { name: "Kit", description: "", wardrobe: kit },
        } as any),
        single.provider as any,
        "m",
      );
      assert.deepEqual((alone.data as { wardrobe?: unknown }).wardrobe, wardrobe, "root-level envelope");

      assert.equal(defaultWardrobeInstructionFor("persona_stats_update"), DEFAULT_PERSONA_WARDROBE_INSTRUCTION);
      assert.equal(defaultWardrobeInstructionFor("character_tracker_update"), DEFAULT_TRACKER_WARDROBE_INSTRUCTION);
      assert.deepEqual(
        serializeTrackerWardrobeSettings({
          enabled: true,
          instruction: DEFAULT_PERSONA_WARDROBE_INSTRUCTION,
          defaultInstruction: DEFAULT_PERSONA_WARDROBE_INSTRUCTION,
        }),
        { changeOutfitsFromStory: true },
        "the persona's built-in instruction isn't saved as a custom one",
      );
    },
  },
]);
