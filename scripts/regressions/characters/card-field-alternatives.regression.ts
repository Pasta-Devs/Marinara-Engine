import assert from "node:assert/strict";
import {
  applyCharacterCardFieldAlternatives,
  applyPersonaCardFieldAlternatives,
  assignCardFieldAlternative,
  cardEntityBelongsToChat,
  cardFieldAlternativesSchema,
  readImageAppearanceOverride,
  readImageNegativeTags,
} from "../../../packages/shared/src/index.js";

const alternative = { id: "alt-1", field: "description" as const, value: "A CHAT DESCRIPTION", chatIds: ["chat-a"] };
assert.equal(cardFieldAlternativesSchema.safeParse([alternative]).success, true);
assert.equal(cardFieldAlternativesSchema.safeParse([alternative, { ...alternative, id: "alt-2" }]).success, false);
assert.equal(cardFieldAlternativesSchema.safeParse([{ ...alternative, field: "system_prompt" }]).success, false);
assert.equal(
  cardFieldAlternativesSchema.safeParse(
    Array.from({ length: 1200 }, (_, index) => ({ ...alternative, id: `alt-${index}`, chatIds: [] })),
  ).success,
  true,
);
// Names are trimmed and optional; an over-long imported name is cut instead of dropping the whole list.
assert.equal(cardFieldAlternativesSchema.parse([{ ...alternative, label: "  Young  " }])[0].label, "Young");
assert.equal(Object.hasOwn(cardFieldAlternativesSchema.parse([{ ...alternative, label: "   " }])[0], "label"), true);
assert.equal(cardFieldAlternativesSchema.parse([{ ...alternative, label: "   " }])[0].label, undefined);
assert.equal(cardFieldAlternativesSchema.parse([{ ...alternative, label: "x".repeat(80) }])[0].label, "x".repeat(60));
// The Chat Settings picker moves one chat between a field's alternatives and leaves other chats and fields alone.
const pickerAlternatives = [
  { id: "young", field: "backstory" as const, value: "Y", chatIds: ["chat-a", "chat-b"] },
  { id: "old", field: "backstory" as const, value: "O", chatIds: ["chat-c"] },
  { id: "look", field: "appearance" as const, value: "L", chatIds: ["chat-a"] },
];
const moved = assignCardFieldAlternative(pickerAlternatives, "backstory", "chat-a", "old");
assert.deepEqual(
  moved.map((entry) => entry.chatIds),
  [["chat-b"], ["chat-c", "chat-a"], ["chat-a"]],
);
assert.equal(cardFieldAlternativesSchema.safeParse(moved).success, true);
assert.deepEqual(
  assignCardFieldAlternative(moved, "backstory", "chat-a", null).map((entry) => entry.chatIds),
  [["chat-b"], ["chat-c"], ["chat-a"]],
);
assert.deepEqual(assignCardFieldAlternative(moved, "backstory", "chat-a", "old"), moved);
const card = {
  name: "A",
  description: "BASE",
  backstory: "LEGACY",
  extensions: {
    backstory: "BASE BACKSTORY",
    cardFieldAlternatives: [alternative, { id: "empty", field: "backstory", value: "", chatIds: ["chat-a"] }],
  },
};
const before = JSON.stringify(card);
const projected = applyCharacterCardFieldAlternatives(card, "chat-a");
assert.equal(projected.description, "A CHAT DESCRIPTION");
assert.equal(projected.extensions.backstory, "");
assert.equal(projected.backstory, "");
assert.equal(JSON.stringify(card), before);
assert.equal(applyCharacterCardFieldAlternatives(card, "chat-b"), card);
// Appearance alternatives carry their own image tags (#9605): a ticked alternative's tags win,
// an alternative without them falls back to its own prose, and the main tags never leak in.
const taggedAlternatives = [
  {
    id: "alter",
    field: "appearance" as const,
    value: "ALTER PROSE",
    imageAppearance: " alter, tags ",
    imageNegativeTags: " alter, negatives ",
    imageAppearanceEnabled: true,
    chatIds: ["chat-a"],
  },
  { id: "plain", field: "appearance" as const, value: "PLAIN PROSE", chatIds: ["chat-b"] },
  {
    id: "unticked",
    field: "appearance" as const,
    value: "UNTICKED PROSE",
    imageAppearance: "parked, tags",
    imageAppearanceEnabled: false,
    chatIds: ["chat-d"],
  },
];
assert.equal(cardFieldAlternativesSchema.safeParse(taggedAlternatives).success, true);
const taggedCard = {
  name: "T",
  extensions: {
    appearance: "MAIN PROSE",
    imageAppearance: "main, tags",
    imageNegativeTags: "main, negatives",
    imageAppearanceEnabled: true,
    cardFieldAlternatives: taggedAlternatives,
  },
};
const taggedBefore = JSON.stringify(taggedCard);
const imageAppearanceIn = (chatId: string) => {
  const projectedCard = applyCharacterCardFieldAlternatives(taggedCard, chatId);
  return readImageAppearanceOverride(projectedCard.extensions, projectedCard.extensions.appearance);
};
assert.equal(imageAppearanceIn("chat-a"), "alter, tags");
assert.equal(imageAppearanceIn("chat-b"), "PLAIN PROSE");
assert.equal(imageAppearanceIn("chat-d"), "UNTICKED PROSE");
assert.equal(imageAppearanceIn("chat-c"), "main, tags");
const negativeTagsIn = (chatId: string) =>
  readImageNegativeTags(applyCharacterCardFieldAlternatives(taggedCard, chatId).extensions);
assert.equal(negativeTagsIn("chat-a"), "alter, negatives");
assert.equal(negativeTagsIn("chat-b"), null, "an alternative without negatives never inherits the card's");
assert.equal(negativeTagsIn("chat-d"), null);
assert.equal(negativeTagsIn("chat-c"), "main, negatives");
assert.equal(readImageNegativeTags({ imageAppearanceEnabled: false, imageNegativeTags: "x" }), null);
assert.equal(readImageNegativeTags({ imageAppearanceEnabled: true, imageNegativeTags: "   " }), null);
assert.equal(readImageNegativeTags({ imageAppearanceEnabled: true }), null);
assert.equal(readImageNegativeTags(null), null);
assert.equal(JSON.stringify(taggedCard), taggedBefore);
// Stored persona rows keep the flag as a string and the alternatives serialized.
const personaRow = {
  appearance: "MAIN PROSE",
  imageAppearance: "main, tags",
  imageNegativeTags: "main, negatives",
  imageAppearanceEnabled: "true",
  cardFieldAlternatives: JSON.stringify(taggedAlternatives),
};
const alterRow = applyPersonaCardFieldAlternatives(personaRow, "chat-a");
assert.equal(alterRow.imageAppearance, " alter, tags ");
assert.equal(alterRow.imageAppearanceEnabled, "true");
assert.equal(alterRow.imageNegativeTags, " alter, negatives ");
const plainRow = applyPersonaCardFieldAlternatives(personaRow, "chat-b");
assert.equal(plainRow.appearance, "PLAIN PROSE");
assert.equal(plainRow.imageAppearanceEnabled, "false");
assert.equal(plainRow.imageAppearance, "");
assert.equal(plainRow.imageNegativeTags, "");
assert.equal(applyPersonaCardFieldAlternatives(personaRow, "chat-c"), personaRow);
// A projected persona object keeps a boolean flag.
assert.equal(
  applyPersonaCardFieldAlternatives({ ...personaRow, imageAppearanceEnabled: true }, "chat-b").imageAppearanceEnabled,
  false,
);
assert.equal(cardEntityBelongsToChat({ personaId: "p", characterIds: ["c"] }, "persona", "p"), true);
assert.equal(cardEntityBelongsToChat({ personaId: "p", personaCharacterId: "c" }, "persona", "p"), false);
assert.equal(cardEntityBelongsToChat({ personaCharacterId: "c" }, "character", "c"), true);
assert.equal(
  cardEntityBelongsToChat(
    { mode: "game", metadata: { gameSetupConfig: { personaId: "p", gmCharacterId: "gm", partyCharacterIds: ["pc"] } } },
    "character",
    "gm",
  ),
  true,
);
assert.equal(
  cardEntityBelongsToChat({ mode: "game", metadata: { gameSetupConfig: { personaId: "p" } } }, "persona", "p"),
  true,
);

assert.equal(
  cardEntityBelongsToChat(
    {
      mode: "game",
      metadata: {
        gamePartyCharacterIds: [],
        gameGmCharacterId: "new-gm",
        gameSetupConfig: { gmCharacterId: "old-gm", partyCharacterIds: ["removed"] },
      },
    },
    "character",
    "removed",
  ),
  false,
);
assert.equal(
  cardEntityBelongsToChat(
    { mode: "game", metadata: { gameGmCharacterId: "new-gm", gameSetupConfig: { gmCharacterId: "old-gm" } } },
    "character",
    "old-gm",
  ),
  false,
);

// API, persistence, and real prompt consumers are exercised below after the
// additive schema is registered. The runner supplies a disposable data root.
const { buildApp } = await import("../../../packages/server/src/app.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { createCharactersStorage, flatPersonaRow } =
  await import("../../../packages/server/src/services/storage/characters.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/src/index.js");
const app = await buildApp();
await app.ready();
try {
  async function request(method: "POST" | "PATCH" | "GET", url: string, payload?: unknown, expected = 200) {
    const response = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    assert.equal(response.statusCode, expected, `${method} ${url}: ${response.body}`);
    return response.json();
  }
  const character = await request("POST", "/api/characters", {
    data: characterDataSchema.parse({ name: "Alternative Subject", description: "BASE DESCRIPTION" }),
  });
  const persona = await request("POST", "/api/characters/personas", {
    name: "Alternative Persona",
    description: "BASE PERSONA",
  });
  const firstChat = await request("POST", "/api/chats", {
    name: "Alternative Alpha",
    mode: "roleplay",
    characterIds: [character.id],
    personaId: persona.id,
  });
  const secondChat = await request("POST", "/api/chats", {
    name: "Alternative Beta",
    mode: "roleplay",
    characterIds: [character.id],
    personaId: persona.id,
  });
  const unrelated = await request("POST", "/api/chats", { name: "Unrelated", mode: "roleplay", characterIds: [] });
  const characterAlternatives = [
    { ...alternative, label: "After the war", chatIds: [firstChat.id] },
    { id: "second", field: "appearance", value: "SECOND APPEARANCE", chatIds: [secondChat.id] },
  ];
  await request("PATCH", `/api/characters/${character.id}`, {
    data: { extensions: { cardFieldAlternatives: characterAlternatives } },
  });
  await request("PATCH", `/api/characters/personas/${persona.id}`, {
    cardFieldAlternatives: [
      { id: "persona-alt", field: "description", label: " Disguised ", value: "CHAT PERSONA", chatIds: [firstChat.id] },
    ],
  });
  assert.deepEqual(
    (await request("GET", `/api/characters/${character.id}/card-field-chats`)).map((chat: { id: string }) => chat.id),
    [firstChat.id, secondChat.id],
  );
  assert.deepEqual(
    (await request("GET", `/api/characters/personas/${persona.id}/card-field-chats`)).map(
      (chat: { id: string }) => chat.id,
    ),
    [firstChat.id, secondChat.id],
  );
  await request(
    "PATCH",
    `/api/characters/${character.id}`,
    {
      data: {
        extensions: {
          cardFieldAlternatives: [characterAlternatives[0], { ...characterAlternatives[0], id: "conflict" }],
        },
      },
    },
    400,
  );
  const storage = createCharactersStorage(await getDB());
  assert.equal(JSON.parse((await storage.getById(character.id, firstChat.id))!.data).description, "A CHAT DESCRIPTION");
  assert.equal(JSON.parse((await storage.getById(character.id, secondChat.id))!.data).description, "BASE DESCRIPTION");
  assert.equal(JSON.parse((await storage.getById(character.id, unrelated.id))!.data).description, "BASE DESCRIPTION");
  // An Appearance alternative's image tags survive the API and reach the chat-scoped read.
  await request("PATCH", `/api/characters/${character.id}`, {
    data: {
      extensions: {
        cardFieldAlternatives: [
          characterAlternatives[0],
          { ...characterAlternatives[1], imageAppearance: "second, tags", imageAppearanceEnabled: true },
        ],
      },
    },
  });
  const secondScoped = JSON.parse((await storage.getById(character.id, secondChat.id))!.data);
  assert.equal(secondScoped.extensions.appearance, "SECOND APPEARANCE");
  assert.equal(
    readImageAppearanceOverride(secondScoped.extensions, secondScoped.extensions.appearance),
    "second, tags",
  );
  assert.equal(JSON.parse((await storage.getById(character.id))!.data).extensions.imageAppearance, undefined);
  assert.equal((await storage.getPersona(persona.id, firstChat.id))!.data.description, "CHAT PERSONA");
  assert.equal((await storage.getPersona(persona.id, secondChat.id))!.data.description, "BASE PERSONA");
  assert.equal((await storage.getPersona(persona.id))!.data.description, "BASE PERSONA");
  assert.equal(JSON.parse((await storage.getById(character.id))!.data).description, "BASE DESCRIPTION");
  const duplicated = await request("POST", `/api/characters/${character.id}/duplicate`);
  assert.equal(
    JSON.parse((await storage.getById(duplicated.id))!.data).extensions.cardFieldAlternatives.every(
      (entry: { chatIds: string[] }) => entry.chatIds.length === 0,
    ),
    true,
  );
  const duplicatePersona = await request("POST", `/api/characters/personas/${persona.id}/duplicate`);
  assert.equal(duplicatePersona.cardFieldAlternatives[0].chatIds.length, 0);
  // Names survive saving and duplication; the server trims them.
  assert.equal(
    JSON.parse((await storage.getById(character.id))!.data).extensions.cardFieldAlternatives[0].label,
    "After the war",
  );
  assert.equal(
    JSON.parse((await storage.getById(duplicated.id))!.data).extensions.cardFieldAlternatives[0].label,
    "After the war",
  );
  assert.equal(
    JSON.parse(flatPersonaRow((await storage.getPersona(persona.id))!).cardFieldAlternatives)[0].label,
    "Disguised",
  );
  assert.equal(duplicatePersona.cardFieldAlternatives[0].label, "Disguised");
  // The picker's save: move this chat to another alternative without a version snapshot.
  const personaVersionsBefore = (await request("GET", `/api/characters/personas/${persona.id}/versions`)).length;
  const pickerPersonaAlternatives = [
    { id: "persona-alt", field: "description", label: "Disguised", value: "CHAT PERSONA", chatIds: [firstChat.id] },
    { id: "persona-alt-2", field: "description", value: "SECOND PERSONA", chatIds: [] },
  ] as const;
  await request("PATCH", `/api/characters/personas/${persona.id}`, {
    cardFieldAlternatives: pickerPersonaAlternatives,
    skipVersionSnapshot: true,
  });
  await request("PATCH", `/api/characters/personas/${persona.id}`, {
    cardFieldAlternatives: assignCardFieldAlternative(
      pickerPersonaAlternatives.map((entry) => ({ ...entry, chatIds: [...entry.chatIds] })),
      "description",
      firstChat.id,
      "persona-alt-2",
    ),
    skipVersionSnapshot: true,
  });
  assert.equal((await storage.getPersona(persona.id, firstChat.id))!.data.description, "SECOND PERSONA");
  assert.equal(
    (await request("GET", `/api/characters/personas/${persona.id}/versions`)).length,
    personaVersionsBefore,
    "picker saves must not snapshot a persona version",
  );
  // A branch keeps its source chat's picks, on the character and the persona alike, and leaves the source's alone.
  type StoredCard = { extensions: { cardFieldAlternatives: Array<{ chatIds: string[] }> } };
  const storedCharacter = async (): Promise<StoredCard> => JSON.parse((await storage.getById(character.id))!.data);
  const storedPersona = async () => (await storage.getPersona(persona.id))!.data as unknown as StoredCard;
  const characterBeforeBranch = await storedCharacter();
  const personaBeforeBranch = await storedPersona();
  const branch = await request("POST", `/api/chats/${firstChat.id}/branch`, {});
  // Only the branch id is added, next to the source chat's: other alternatives, other chats' picks and the
  // card's other settings stay exactly as they were.
  const withBranchPicks = (card: StoredCard) => ({
    ...card,
    extensions: {
      ...card.extensions,
      cardFieldAlternatives: card.extensions.cardFieldAlternatives.map((entry) =>
        entry.chatIds.includes(firstChat.id) ? { ...entry, chatIds: [...entry.chatIds, branch.id] } : entry,
      ),
    },
  });
  assert.deepEqual(await storedCharacter(), withBranchPicks(characterBeforeBranch));
  assert.deepEqual(await storedPersona(), withBranchPicks(personaBeforeBranch));
  assert.equal(JSON.parse((await storage.getById(character.id, branch.id))!.data).description, "A CHAT DESCRIPTION");
  assert.equal((await storage.getPersona(persona.id, branch.id))!.data.description, "SECOND PERSONA");
  assert.equal(JSON.parse((await storage.getById(character.id, firstChat.id))!.data).description, "A CHAT DESCRIPTION");
  assert.equal((await storage.getPersona(persona.id, firstChat.id))!.data.description, "SECOND PERSONA");
  assert.equal(
    (await request("GET", `/api/characters/personas/${persona.id}/versions`)).length,
    personaVersionsBefore,
    "copying picks to a branch must not snapshot a persona version",
  );
  // A save that skips the card queue and lands between the copy's read and its write keeps its change.
  const racing = createCharactersStorage(await getDB());
  const realUpdate = racing.update.bind(racing);
  racing.update = async (...args: Parameters<typeof realUpdate>) => {
    if (args[0] === character.id) await realUpdate(character.id, { extensions: { talkativeness: 0.123 } });
    return realUpdate(...args);
  };
  await racing.copyCardFieldAlternativePicks(firstChat.id, "racing-chat");
  const afterRace = await storedCharacter();
  assert.equal((afterRace.extensions as Record<string, unknown>).talkativeness, 0.123);
  assert.ok(afterRace.extensions.cardFieldAlternatives.some((entry) => entry.chatIds.includes("racing-chat")));
  // The real assembler reads the same scoped cards for normal markers,
  // custom macros, and referenced cards. Summary stays library metadata.
  const { CARD_FIELD_KEYS } = await import("../../../packages/shared/src/index.js");
  const { resolveChatUserIdentity } = await import("../../../packages/server/src/services/chat-user-identity.js");
  const { assemblePrompt } = await import("../../../packages/server/src/services/prompt/assembler.js");
  const { buildPromptMacroContext } = await import("../../../packages/server/src/services/prompt/macro-context.js");
  const { loadCharacterPromptInfo } =
    await import("../../../packages/server/src/services/generation/character-prompt-context.js");
  const allCharacterAlternatives = CARD_FIELD_KEYS.map((field) => ({
    id: `character-${field}`,
    field,
    label: `Character name ${field}`,
    value: `CHARACTER ALTERNATIVE ${field}`,
    chatIds: [firstChat.id],
  }));
  const allPersonaAlternatives = CARD_FIELD_KEYS.map((field) => ({
    id: `persona-${field}`,
    field,
    label: `Persona name ${field}`,
    value: `PERSONA ALTERNATIVE ${field}`,
    chatIds: [firstChat.id],
  }));
  await request("PATCH", `/api/characters/${character.id}`, {
    data: {
      summary: "BASE SUMMARY METADATA",
      mes_example: "BASE CHARACTER DIALOGUE",
      extensions: { cardFieldAlternatives: allCharacterAlternatives, publicFace: "BASE CHARACTER PUBLIC FACE" },
    },
  });
  await request("PATCH", `/api/characters/personas/${persona.id}`, {
    summary: "BASE PERSONA SUMMARY METADATA",
    mes_example: "BASE PERSONA DIALOGUE",
    publicFace: "BASE PERSONA PUBLIC FACE",
    cardFieldAlternatives: allPersonaAlternatives,
  });
  async function assembleFor(chat: typeof firstChat) {
    const identity = await resolveChatUserIdentity(storage, chat);
    const personaFields = {
      personality: identity?.personality,
      backstory: identity?.backstory,
      appearance: identity?.appearance,
      scenario: identity?.scenario,
      example: identity?.mesExample,
      publicFace: identity?.publicFace,
    };
    const sections = ["character", "persona"].map((type) => ({
      id: type,
      presetId: "alternative-proof",
      identifier: type,
      name: type,
      content: "",
      role: "system",
      enabled: "true",
      isMarker: "true",
      groupId: null,
      markerConfig: JSON.stringify({ type }),
      injectionPosition: "relative",
      injectionDepth: 0,
      injectionOrder: 0,
      forbidOverrides: "false",
    }));
    const assembled = await assemblePrompt({
      db: await getDB(),
      preset: {
        id: "alternative-proof",
        name: "Alternative proof",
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
      characterIds: chat.characterIds,
      personaId: identity?.source === "persona" ? identity.id : null,
      personaName: identity?.name ?? "User",
      personaDescription: identity?.description ?? "",
      personaFields,
      chatMessages: [],
      disableLorebooks: true,
    });
    return { text: assembled.messages.map((message) => message.content).join("\n"), identity, personaFields };
  }
  const scoped = await assembleFor(firstChat);
  // Summary is library metadata, and Public Face is only for prompts about others: neither is part of the own card.
  for (const field of CARD_FIELD_KEYS.filter((field) => field !== "summary" && field !== "publicFace")) {
    assert.ok(scoped.text.includes(`CHARACTER ALTERNATIVE ${field}`), `character marker must use ${field} replacement`);
    assert.ok(scoped.text.includes(`PERSONA ALTERNATIVE ${field}`), `persona marker must use ${field} replacement`);
  }
  assert.doesNotMatch(scoped.text, /ALTERNATIVE publicFace/, "Public Face must stay out of the own-card markers");
  assert.doesNotMatch(scoped.text, /BASE DESCRIPTION|BASE PERSONA|ALTERNATIVE summary|SUMMARY METADATA/);
  const other = await assembleFor(secondChat);
  assert.match(other.text, /BASE DESCRIPTION/);
  assert.match(other.text, /BASE PERSONA/);
  assert.doesNotMatch(other.text, /CHARACTER ALTERNATIVE|PERSONA ALTERNATIVE|SUMMARY METADATA|PUBLIC FACE/);
  const macroContext = await buildPromptMacroContext({
    db: await getDB(),
    characterIds: [character.id],
    chatId: firstChat.id,
    personaName: scoped.identity!.name,
    personaDescription: scoped.identity!.description,
    personaFields: scoped.personaFields,
  });
  assert.equal(macroContext.characterFields?.description, "CHARACTER ALTERNATIVE description");
  assert.equal(macroContext.characterFields?.example, "CHARACTER ALTERNATIVE mes_example");
  // A chat's Public Face alternative reaches the macros, for the character and the persona.
  const { resolveMacros } = await import("../../../packages/shared/src/index.js");
  assert.equal(
    resolveMacros("{{publicFace}} | {{personaPublicFace}}", macroContext),
    "CHARACTER ALTERNATIVE publicFace | PERSONA ALTERNATIVE publicFace",
  );
  assert.doesNotMatch(
    resolveMacros("{{persona}}", macroContext),
    /publicFace/,
    "{{persona}} must not join Public Face",
  );
  assert.equal(
    (
      await loadCharacterPromptInfo({
        chars: storage,
        characterIds: [character.id],
        chatId: firstChat.id,
        chatMode: "roleplay",
      })
    )[0].appearance,
    "CHARACTER ALTERNATIVE appearance",
  );
  const characterExport = await request("GET", `/api/characters/${character.id}/export`);
  const personaExport = await request("GET", `/api/characters/personas/${persona.id}/export`);
  assert.deepEqual(
    characterExport.data.data.extensions.cardFieldAlternatives.map((entry: { chatIds: string[] }) => entry.chatIds),
    CARD_FIELD_KEYS.map(() => []),
  );
  assert.deepEqual(
    personaExport.data.cardFieldAlternatives.map((entry: { chatIds: string[] }) => entry.chatIds),
    CARD_FIELD_KEYS.map(() => []),
  );
  assert.equal(personaExport.data.cardFieldAlternatives[0].value, allPersonaAlternatives[0].value);
  const importedCharacter = await request("POST", "/api/import/marinara", characterExport);
  const importedPersona = await request("POST", "/api/import/marinara", personaExport);
  assert.equal(importedCharacter.success, true);
  assert.equal(importedPersona.success, true);
  assert.equal(
    JSON.parse((await storage.getById(importedCharacter.id))!.data).extensions.publicFace,
    "BASE CHARACTER PUBLIC FACE",
  );
  assert.equal((await storage.getPersona(importedPersona.id))!.data.extensions.publicFace, "BASE PERSONA PUBLIC FACE");
  assert.deepEqual(
    JSON.parse((await storage.getById(importedCharacter.id))!.data).extensions.cardFieldAlternatives,
    allCharacterAlternatives.map((entry) => ({ ...entry, chatIds: [] })),
  );
  assert.deepEqual(
    JSON.parse(flatPersonaRow((await storage.getPersona(importedPersona.id))!).cardFieldAlternatives),
    allPersonaAlternatives.map((entry) => ({ ...entry, chatIds: [] })),
  );
  const versions = await request("GET", `/api/characters/personas/${persona.id}/versions`);
  const withAlternatives = versions.find(
    (version: { data: { cardFieldAlternatives?: string } }) =>
      version.data.cardFieldAlternatives === JSON.stringify(allPersonaAlternatives),
  );
  assert.ok(withAlternatives, "current version snapshots include alternatives");
  await request("PATCH", `/api/characters/personas/${persona.id}`, { cardFieldAlternatives: [] });
  const savedVersions = await request("GET", `/api/characters/personas/${persona.id}/versions`);
  const previousAlternatives = savedVersions.find(
    (version: { isCurrent?: boolean; data: { cardFieldAlternatives?: string } }) =>
      !version.isCurrent && version.data.cardFieldAlternatives === JSON.stringify(allPersonaAlternatives),
  );
  assert.ok(previousAlternatives, "editing alternatives must retain the prior version");
  await request("POST", `/api/characters/personas/${persona.id}/versions/${previousAlternatives.id}/restore`);
  assert.deepEqual(
    JSON.parse(flatPersonaRow((await storage.getPersona(persona.id))!).cardFieldAlternatives),
    allPersonaAlternatives,
  );
  await request("PATCH", `/api/chats/${firstChat.id}`, { personaCharacterId: character.id });
  const asUser = await resolveChatUserIdentity(storage, {
    ...firstChat,
    personaId: null,
    personaCharacterId: character.id,
  });
  assert.equal(asUser?.description, "CHARACTER ALTERNATIVE description");
  assert.equal(asUser?.mesExample, "CHARACTER ALTERNATIVE mes_example");
  assert.equal(JSON.parse((await storage.getById(character.id))!.data).description, "BASE DESCRIPTION");
  await request("PATCH", `/api/chats/${firstChat.id}`, { characterIds: [], personaId: null });
  assert.equal(JSON.parse((await storage.getById(character.id, firstChat.id))!.data).description, "BASE DESCRIPTION");
  assert.equal((await storage.getPersona(persona.id, firstChat.id))!.data.description, "BASE PERSONA");
  await request("PATCH", `/api/characters/${character.id}`, { data: { extensions: { cardFieldAlternatives: [] } } });
  assert.deepEqual(JSON.parse((await storage.getById(character.id))!.data).extensions.cardFieldAlternatives, []);
  console.info("Card field alternatives API and immutable storage projection passed.");
} finally {
  await app.close();
}
