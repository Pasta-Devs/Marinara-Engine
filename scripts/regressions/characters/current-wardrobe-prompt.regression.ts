import assert from "node:assert/strict";
import { CURRENT_WARDROBE_HEADER, currentWardrobeLines } from "../../../packages/shared/src/index.js";

// #10097: the narrator gets a <current_wardrobe> note after the chat history, so a worn outfit or Form isn't lost under
// an older Appearance line that still describes the default clothing.
const projected = (active: unknown) => ({ name: "Raven", extensions: { wardrobeActive: active } });
assert.deepEqual(currentWardrobeLines("Raven", {}), [], "nothing worn, no lines");
assert.deepEqual(
  currentWardrobeLines(
    "Raven",
    projected({
      form: { id: "f", name: "Possessed" },
      outfit: { id: "o", name: "White Raven", prose: "A white hooded cloak" },
    }),
  ),
  ['Raven has taken the "Possessed" form.', 'Raven is wearing the "White Raven" outfit: A white hooded cloak.'],
  "both kinds by their short text (#10255): a Form with none by name",
);
assert.deepEqual(
  currentWardrobeLines("Raven", projected({ form: null, outfit: { id: "o", name: "White Raven", prose: "" } })),
  ['Raven is wearing the "White Raven" outfit.'],
  "an Outfit without prose still names itself",
);

const { buildApp } = await import("../../../packages/server/src/app.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { resolveChatUserIdentity } = await import("../../../packages/server/src/services/chat-user-identity.js");
const { assemblePrompt } = await import("../../../packages/server/src/services/prompt/assembler.js");
const { characterDataSchema, setChatWardrobePick, CHAT_WARDROBE_METADATA_KEY } =
  await import("../../../packages/shared/src/index.js");
const app = await buildApp();
await app.ready();
try {
  async function request(method: "POST" | "PATCH" | "GET", url: string, payload?: unknown) {
    const response = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    assert.equal(response.statusCode, 200, `${method} ${url}: ${response.body}`);
    return response.json();
  }
  const character = await request("POST", "/api/characters", {
    data: characterDataSchema.parse({
      name: "Raven",
      extensions: {
        appearance: "She wears a hooded navy-blue cloak.",
        wardrobe: {
          items: [
            { id: "white", name: "White Raven", mode: "outfit", prose: "A white hooded cloak and leotard." },
            { id: "possessed", name: "Possessed", mode: "transformation", prose: "" },
            // #10176: a keyword-tagged outfit the preview's message names.
            {
              id: "rain",
              name: "Rain Gear",
              mode: "outfit",
              prose: "A yellow slicker.",
              tags: ["rain"],
              triggerTags: ["rain"],
            },
          ],
        },
      },
    }),
  });
  // A second cast member whose outfit prose uses {{char}} and a field macro: resolved as Crow, and in the note even on Raven's turn.
  const crow = await request("POST", "/api/characters", {
    data: characterDataSchema.parse({
      name: "Crow",
      personality: "Brooding",
      extensions: {
        wardrobe: {
          items: [{ id: "coat", name: "Coat", mode: "outfit", prose: "{{char}}'s long black coat, {{personality}}." }],
        },
      },
    }),
  });
  const persona = await request("POST", "/api/characters/personas", {
    name: "Fel",
    appearance: "Tall.",
    personality: "Cheerful",
  });
  await request("PATCH", `/api/characters/personas/${persona.id}`, {
    wardrobe: {
      items: [{ id: "suit", name: "Suit", mode: "outfit", prose: "{{char}}'s grey suit, {{personality}}." }],
    },
  });
  const makeChat = (name: string) =>
    request("POST", "/api/chats", {
      name,
      mode: "roleplay",
      characterIds: [character.id, crow.id],
      personaId: persona.id,
    });
  const dressed = await makeChat("Dressed");
  const plain = await makeChat("Plain");
  let metadata = setChatWardrobePick({}, "character", character.id, "outfit", "white");
  metadata = setChatWardrobePick(metadata, "character", character.id, "form", "possessed");
  metadata = setChatWardrobePick(metadata, "persona", persona.id, "outfit", "suit");
  metadata = setChatWardrobePick(metadata, "character", crow.id, "outfit", "coat");
  await request("PATCH", `/api/chats/${dressed.id}/metadata`, {
    [CHAT_WARDROBE_METADATA_KEY]: metadata[CHAT_WARDROBE_METADATA_KEY],
  });

  const storage = createCharactersStorage(await getDB());
  type ProofSection = { id: string; markerType: string; enabled?: boolean; groupId?: string | null; depth?: number };
  async function assembleFor(
    chat: { id: string; characterIds: string[] },
    proof: { sections?: ProofSection[]; groups?: Array<{ id: string; enabled: boolean }> } = {},
  ) {
    const proofSections = proof.sections ?? [{ id: "history", markerType: "chat_history" }];
    const fresh = await request("GET", `/api/chats/${chat.id}`);
    const identity = await resolveChatUserIdentity(storage, fresh);
    const assembled = await assemblePrompt({
      db: await getDB(),
      preset: {
        id: "wardrobe-proof",
        name: "Wardrobe proof",
        sectionOrder: JSON.stringify(proofSections.map((section) => section.id)),
        groupOrder: JSON.stringify((proof.groups ?? []).map((group) => group.id)),
        wrapFormat: "xml",
        parameters: "{}",
        variableGroups: "[]",
        variableValues: "{}",
      },
      sections: proofSections.map((section) => ({
        id: section.id,
        presetId: "wardrobe-proof",
        identifier: section.id,
        name: section.markerType === "current_wardrobe" ? "Current Wardrobe" : section.id,
        content: "",
        role: "system",
        enabled: section.enabled === false ? "false" : "true",
        isMarker: "true",
        groupId: section.groupId ?? null,
        markerConfig: JSON.stringify({ type: section.markerType }),
        injectionPosition: section.depth === undefined ? "relative" : "depth",
        injectionDepth: section.depth ?? 0,
        injectionOrder: 0,
        forbidOverrides: "false",
      })),
      groups: (proof.groups ?? []).map((group) => ({
        id: group.id,
        presetId: "wardrobe-proof",
        name: group.id,
        parentGroupId: null,
        order: 0,
        enabled: group.enabled ? "true" : "false",
        createdAt: "",
      })),
      choiceBlocks: [],
      chatChoices: {},
      chatId: chat.id,
      // An Individual turn: only Raven's card, the whole cast for the wardrobe note.
      characterIds: [character.id],
      groupCharacterIds: chat.characterIds,
      personaId: identity?.id ?? null,
      personaName: identity?.name ?? "User",
      personaDescription: identity?.description ?? "",
      personaFields: {
        appearance: identity?.appearance,
        personality: identity?.personality,
        currentWardrobe: identity?.currentWardrobe.join("\n"),
      },
      chatMessages: [{ role: "user", content: "Hello." }],
      disableLorebooks: true,
    });
    return assembled.messages;
  }

  const messages = await assembleFor(dressed);
  const last = messages.at(-1)!;
  assert.match(
    last.content,
    /<current_wardrobe>/,
    `the note comes after the chat history: ${JSON.stringify(messages)}`,
  );
  assert.match(last.content, /Raven has taken the "Possessed" form./);
  assert.equal(
    last.content.split(CURRENT_WARDROBE_HEADER).length - 1,
    1,
    "the replace rule is said once for everyone (#10170)",
  );
  assert.ok(
    last.content.indexOf(CURRENT_WARDROBE_HEADER) < last.content.indexOf('Raven has taken the "Possessed" form'),
    "before the lines",
  );
  assert.match(last.content, /Raven is wearing the "White Raven" outfit: A white hooded cloak and leotard\./);
  assert.match(
    last.content,
    /Fel is wearing the "Suit" outfit: Fel's grey suit, Cheerful\./,
    "the persona's outfit too, resolved with its own fields",
  );
  assert.match(
    last.content,
    /Crow is wearing the "Coat" outfit: Crow's long black coat, Brooding\./,
    "the rest of the cast too, with {{char}} and field macros resolved as that card",
  );
  const before = messages.findIndex((message) => message.content.includes("Hello."));
  const note = messages.findIndex((message) => message.content.includes("<current_wardrobe>"));
  assert.ok(before >= 0, "the chat history is in the prompt");
  assert.ok(note > before, "after the user's message");

  const plainText = (await assembleFor(plain)).map((message) => message.content).join("\n");
  assert.doesNotMatch(plainText, /current_wardrobe/, "a chat with nothing worn gets no note");

  // #10283: a Current Wardrobe marker places the note, and a hidden one leaves it out.
  const history = { id: "history", markerType: "chat_history" };
  const wardrobeMarker = { id: "wardrobe", markerType: "current_wardrobe" };
  const noteCount = (list: Array<{ content: string }>) =>
    list.filter((message) => message.content.includes("<current_wardrobe>")).length;
  const placed = await assembleFor(dressed, { sections: [wardrobeMarker, history] });
  assert.equal(noteCount(placed), 1, `a marker holds the note once: ${JSON.stringify(placed)}`);
  const placedAt = placed.findIndex((message) => message.content.includes("<current_wardrobe>"));
  assert.ok(placedAt < placed.findIndex((message) => message.content.includes("Hello.")), "where the marker sits");
  assert.match(placed[placedAt]!.content, /Crow is wearing the "Coat" outfit/, "the whole cast, as before");
  assert.match(placed[placedAt]!.content, /Fel is wearing the "Suit" outfit/, "and the persona");
  const twice = await assembleFor(dressed, { sections: [wardrobeMarker, history, { ...wardrobeMarker, id: "again" }] });
  assert.equal(noteCount(twice), 1, "a second marker adds nothing");
  const deep = await assembleFor(dressed, { sections: [history, { ...wardrobeMarker, depth: 0 }] });
  assert.equal(noteCount(deep), 1, "a depth marker holds it once");
  assert.ok(
    deep.findIndex((message) => message.content.includes("<current_wardrobe>")) >
      deep.findIndex((message) => message.content.includes("Hello.")),
    "at depth 0, after the history",
  );
  const hidden = await assembleFor(dressed, { sections: [history, { ...wardrobeMarker, enabled: false }] });
  assert.equal(noteCount(hidden), 0, `a hidden marker leaves the note out: ${JSON.stringify(hidden)}`);
  const hiddenGroup = await assembleFor(dressed, {
    sections: [history, { ...wardrobeMarker, groupId: "off" }],
    groups: [{ id: "off", enabled: false }],
  });
  assert.equal(noteCount(hiddenGroup), 0, "so does a marker in a hidden group");
  const nothingWorn = await assembleFor(plain, { sections: [wardrobeMarker, history] });
  assert.equal(noteCount(nothingWorn), 0, "nothing worn: the marker drops out");

  // #10170: a card's soft default outfit is worn in a chat that picks none, through the real storage projection,
  // and adds no note.
  const wren = await request("POST", "/api/characters", {
    data: characterDataSchema.parse({
      name: "Wren",
      extensions: {
        appearance: "Short and freckled.",
        wardrobe: {
          items: [
            { id: "casual", name: "Casual", mode: "outfit", prose: "A grey jumper.", default: true },
            { id: "gala", name: "Gala", mode: "outfit", prose: "A green gown." },
          ],
        },
      },
    }),
  });
  const wrenChat = await request("POST", "/api/chats", { name: "Wren", mode: "roleplay", characterIds: [wren.id] });
  const wrenData = (await storage.getById(wren.id, wrenChat.id))!.data;
  const wrenCard = typeof wrenData === "string" ? JSON.parse(wrenData) : wrenData;
  assert.equal(wrenCard.extensions.appearance, "Short and freckled.\n\nOutfit (Casual): A grey jumper.");
  const { collectCurrentWardrobeEntries } =
    await import("../../../packages/server/src/services/prompt/macro-context.js");
  assert.deepEqual(
    await collectCurrentWardrobeEntries(await getDB(), [wren.id], { chatId: wrenChat.id } as never, "xml"),
    [],
    "the default outfit adds no <current_wardrobe> note",
  );
  await request("PATCH", `/api/chats/${wrenChat.id}/metadata`, {
    [CHAT_WARDROBE_METADATA_KEY]: setChatWardrobePick({}, "character", wren.id, "outfit", "gala")[
      CHAT_WARDROBE_METADATA_KEY
    ],
  });
  assert.equal(
    (await collectCurrentWardrobeEntries(await getDB(), [wren.id], { chatId: wrenChat.id } as never, "xml")).length,
    1,
    "a picked outfit still gets it",
  );

  // The prompt preview (dry run) carries the note too: Roleplay through the preset assembler, Conversation and Game
  // with a selected preset outside it, and extension prompt parts honor their persona/character switches.
  const { createConnectionsStorage } =
    await import("../../../packages/server/src/services/storage/connections.storage.js");
  const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
  const db = await getDB();
  const connection = await createConnectionsStorage(db).create({
    name: "Wardrobe fixture",
    provider: "custom",
    model: "fixture",
    baseUrl: "http://127.0.0.1:9/v1",
    apiKey: "fixture",
  });
  const prompts = createPromptsStorage(db);
  const preset = await prompts.create({ name: "Wardrobe preview", wrapFormat: "xml" });
  assert.ok(connection && preset);
  await prompts.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  async function preview(
    mode: "roleplay" | "conversation" | "game",
    promptParts?: Record<string, unknown>,
    individual = false,
    options: { message?: string; payload?: Record<string, unknown> } = {},
  ) {
    const chat = await request("POST", "/api/chats", {
      name: `Preview ${mode}`,
      mode,
      characterIds: [character.id, crow.id],
      personaId: persona.id,
      connectionId: connection!.id,
      promptPresetId: preset!.id,
    });
    await request("PATCH", `/api/chats/${chat.id}/metadata`, {
      [CHAT_WARDROBE_METADATA_KEY]: metadata[CHAT_WARDROBE_METADATA_KEY],
      ...(individual ? { groupChatMode: "individual" } : {}),
    });
    await request("POST", `/api/chats/${chat.id}/messages`, {
      role: "user",
      content: options.message ?? "It starts to rain.",
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: {
        chatId: chat.id,
        returnPrompt: true,
        ...(promptParts ? { promptParts } : {}),
        ...(individual ? { forCharacterId: character.id } : {}),
        ...options.payload,
      },
    });
    assert.equal(response.statusCode, 200, response.body);
    const text = JSON.stringify(response.json().prompt);
    return { text, notes: text.split("<current_wardrobe>").length - 1 };
  }
  for (const mode of ["roleplay", "conversation", "game"] as const) {
    const { text, notes } = await preview(mode);
    assert.equal(notes, 1, `${mode} preview has the note once: ${text.slice(0, 2000)}`);
    for (const who of ["Raven is wearing", "Crow is wearing", "Fel is wearing"]) {
      assert.ok(text.includes(who), `${mode} preview names ${who}`);
    }
    // Each preview path hands the scanned messages to the note (#10176).
    assert.ok(text.includes("Saved outfits Raven owns"), `${mode} preview brings up Rain Gear`);
  }
  // The preview scans the narrator direction too, as the live route does (CodeRabbit on #10190).
  const guided = await preview("roleplay", undefined, false, {
    message: "Hello.",
    payload: { generationGuide: "It starts to rain.", generationGuideSource: "narrator" },
  });
  assert.ok(guided.text.includes("Saved outfits Raven owns"), "a keyword in the narrator direction brings it up");
  const unguided = await preview("roleplay", undefined, false, { message: "Hello." });
  assert.ok(!unguided.text.includes("Saved outfits Raven owns"), "without a keyword nothing is brought up");
  // An Individual reply previewed for Raven still shows what Crow and the persona wear.
  const individualTurn = await preview("roleplay", undefined, true);
  assert.equal(individualTurn.notes, 1, "the Individual preview has the note once");
  for (const who of ["Raven is wearing", "Crow is wearing", "Fel is wearing"]) {
    assert.ok(individualTurn.text.includes(who), `the Individual preview names ${who}`);
  }
  const noCharacters = await preview("roleplay", { includeCharacters: false });
  assert.ok(!noCharacters.text.includes("Raven is wearing") && !noCharacters.text.includes("Crow is wearing"));
  assert.ok(noCharacters.text.includes("Fel is wearing"), "without characters the persona's outfit stays");
  const noPersona = await preview("roleplay", { includePersona: false });
  assert.ok(!noPersona.text.includes("Fel is wearing"), "without the persona its outfit is left out");
  assert.ok(noPersona.text.includes("Crow is wearing"), "without the persona the cast's outfits stay");
} finally {
  await app.close();
}
console.log("current wardrobe prompt regression passed");
