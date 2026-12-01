// A SillyTavern card's system prompt written as "... {{original}} ..." replaces the preset's Main prompt there,
// with {{original}} standing for the Main text. Marinara sent Main, then the card prompt again inside the card
// with a literal {{original}} (QC panel 3 p2-04).
import assert from "node:assert/strict";
import { closeDB, getDB } from "../../../packages/server/src/db/connection.js";
import { assemblePrompt, type AssemblerInput } from "../../../packages/server/src/services/prompt/index.js";
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";
import { createChatsStorage } from "../../../packages/server/src/services/storage/chats.storage.js";
import { promptSection } from "../fixtures/prompt-helpers.js";
import "../fixtures/regression-agent-definitions.js";

const db = await getDB();
const characters = createCharactersStorage(db);
const chats = createChatsStorage(db);

async function assembleFor(systemPrompt: string, options: { forbid?: boolean; characterCount?: number } = {}) {
  const ids: string[] = [];
  for (let index = 0; index < (options.characterCount ?? 1); index++) {
    const row = await characters.create({
      name: `Card ${index}`,
      description: `CARD_DESCRIPTION_${index}`,
      system_prompt: systemPrompt,
    } as Parameters<typeof characters.create>[0]);
    assert.ok(row);
    ids.push(row.id);
  }
  const chat = await chats.create({ name: "Original", mode: "roleplay", characterIds: ids } as never);
  assert.ok(chat);
  const sections: AssemblerInput["sections"] = [
    promptSection({
      id: "main",
      identifier: "main",
      name: "Main Prompt",
      content: "PRESET_MAIN",
      forbidOverrides: options.forbid ? "true" : "false",
    }),
    promptSection({
      id: "card",
      identifier: "card",
      name: "Character",
      isMarker: "true",
      markerConfig: JSON.stringify({ type: "character", characterFields: ["description", "system_prompt"] }),
    }),
    promptSection({
      id: "history",
      identifier: "history",
      name: "Chat History",
      isMarker: "true",
      markerConfig: JSON.stringify({ type: "chat_history" }),
    }),
  ];
  const result = await assemblePrompt({
    db,
    preset: {
      id: "card-original",
      name: "Card original",
      sectionOrder: JSON.stringify(sections.map((section) => section.id)),
      groupOrder: "[]",
      wrapFormat: "xml",
      parameters: "{}",
      variableGroups: "[]",
      variableValues: "{}",
    },
    sections,
    groups: [],
    choiceBlocks: [],
    chatChoices: {},
    chatId: chat.id,
    characterIds: ids,
    personaName: "Sam",
    personaDescription: "",
    chatMessages: [{ role: "user", content: "Hello." }],
    previewOnly: true,
  });
  return result.messages.map((message) => message.content).join("\n");
}

const count = (text: string, needle: string) => text.split(needle).length - 1;

try {
  const replaced = await assembleFor("CARD_RULES before {{original}} after");
  assert.equal(count(replaced, "PRESET_MAIN"), 1, "Main is sent once");
  assert.match(replaced, /CARD_RULES before PRESET_MAIN after/u, "the card prompt stands in for Main");
  assert.equal(count(replaced, "CARD_RULES"), 1, "the card prompt is not repeated inside the card");
  assert.ok(!replaced.includes("{{original}}"));
  assert.match(replaced, /CARD_DESCRIPTION_0/u, "the rest of the card is still sent");

  const plain = await assembleFor("PLAIN_CARD_RULES");
  assert.equal(count(plain, "PRESET_MAIN"), 1);
  assert.equal(count(plain, "PLAIN_CARD_RULES"), 1, "a card prompt without {{original}} keeps its place in the card");

  const forbidden = await assembleFor("CARD_RULES {{original}}", { forbid: true });
  assert.ok(!forbidden.includes("CARD_RULES PRESET_MAIN"), "a Main that forbids overrides is kept");

  const group = await assembleFor("GROUP_RULES {{original}}", { characterCount: 2 });
  assert.ok(!group.includes("GROUP_RULES PRESET_MAIN"), "a prompt for several cards keeps the preset's Main");
  console.log("card-original-main-prompt: ok");
} finally {
  await closeDB();
}
