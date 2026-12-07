import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  characterDataSchema,
  hasDeferredCharacterMacros,
  resolveDeferredCharacterMacros,
} from "../../../packages/shared/src/index.js";

// The bundled preset's Role choice names the players. With no other character in the chat, or no persona, the clause
// still reads as a sentence: no dangling ", and" or ": and".
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { assemblePrompt } = await import("../../../packages/server/src/services/prompt/assembler.js");
type AssemblerInput = Parameters<typeof assemblePrompt>[0];

const bundled = JSON.parse(
  readFileSync(new URL("../../../packages/server/src/db/default-preset.json", import.meta.url), "utf8"),
) as { data: { sections: AssemblerInput["sections"]; choiceBlocks: AssemblerInput["choiceBlocks"] } };
const roleBlock = bundled.data.choiceBlocks.find((block) => block.variableName === "role");
assert(roleBlock, "the bundled preset has a Role choice");
const roleSection = bundled.data.sections.find((section) => section.content.includes("{{role}}"));
assert(roleSection, "a bundled section uses {{role}}");
const options = JSON.parse(roleBlock.options) as Array<{ label: string; value: string }>;
const optionValue = (label: string) => {
  const option = options.find((entry) => entry.label === label);
  assert(option, `Role has a ${label} option`);
  return option.value;
};

const db = await getDB();
try {
  const characters = createCharactersStorage(db);
  const create = async (name: string) => (await characters.create(characterDataSchema.parse({ name }))).id;
  const wren = await create("Wren");
  const iris = await create("Iris");
  const bo = await create("Bo");
  const single = await create("W");

  async function roleLine(label: string, characterIds: string[], personaName: string, deferCharacterMacros = false) {
    const result = await assemblePrompt({
      db,
      preset: {
        id: roleSection!.presetId,
        name: "Bundled role",
        sectionOrder: JSON.stringify([roleSection!.id]),
        groupOrder: "[]",
        wrapFormat: "xml",
        parameters: "{}",
        variableGroups: "[]",
        variableValues: "{}",
      },
      sections: [{ ...roleSection!, enabled: "true", isMarker: "false", groupId: null, skipWrap: "true" }],
      groups: [],
      choiceBlocks: [roleBlock!],
      chatChoices: { role: optionValue(label) },
      chatId: "role-players",
      characterIds,
      personaName,
      personaDescription: "",
      chatMessages: [],
      disableLorebooks: true,
      deferCharacterMacros,
      individualGroupTurns: deferCharacterMacros,
    });
    return result.messages.map(({ content }) => content).join("\n");
  }

  const firstSentence = (text: string) => text.slice(0, text.indexOf(".") + 1);

  // One-on-one, with a persona and with none (the name falls back to "User").
  assert.equal(
    firstSentence(await roleLine("Game Master", [wren], "Sam")),
    "You are an excellent Game Master for the player Sam.",
  );
  assert.equal(
    firstSentence(await roleLine("Game Master", [single], "User")),
    "You are an excellent Game Master for the player User.",
  );
  assert.equal(
    firstSentence(await roleLine("Roleplayer", [wren], "Sam")),
    "You are Wren, a real person performing in this simulated world together with the other player, Sam.",
  );
  assert.equal(
    firstSentence(await roleLine("Roleplayer", [single], "User")),
    "You are W, a real person performing in this simulated world together with the other player, User.",
  );

  // Groups list the other characters, then the persona.
  assert.equal(
    firstSentence(await roleLine("Game Master", [wren, iris], "Sam")),
    "You are an excellent Game Master for the players: Iris and Sam.",
  );
  assert.equal(
    firstSentence(await roleLine("Roleplayer", [wren, iris, bo], "Sam")),
    "You are Wren, a real person performing in this simulated world together with the other players, Iris, Bo and Sam.",
  );

  // Individual group turns resolve the clause for each responder.
  const deferred = await roleLine("Roleplayer", [wren, iris, bo], "Sam", true);
  assert(hasDeferredCharacterMacros(deferred));
  assert.equal(
    firstSentence(
      resolveDeferredCharacterMacros(
        deferred,
        { name: "Iris" },
        {
          user: "Sam",
          char: "Iris",
          characters: ["Wren", "Iris", "Bo"],
        },
      ),
    ),
    "You are Iris, a real person performing in this simulated world together with the other players, Wren, Bo and Sam.",
  );
  const deferredAlone = await roleLine("Game Master", [wren], "Sam", true);
  assert.equal(
    firstSentence(
      resolveDeferredCharacterMacros(
        deferredAlone,
        { name: "Wren" },
        { user: "Sam", char: "Wren", characters: ["Wren"] },
      ),
    ),
    "You are an excellent Game Master for the player Sam.",
  );
} finally {
  await closeDB();
}

console.log("The bundled Role choice names the players in a readable clause with or without a group or persona.");
