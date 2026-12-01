/**
 * Character ID macros in Conversation and Game chats (#6956): `{{<card ID>}}` becomes
 * the character's name in the sent prompt and in both previews, as in Roleplay. Only
 * the name: a card from outside the chat is not pulled into these modes.
 *
 * In an Individual Roleplay group each turn sends only its own card, while lorebook
 * entries and the Author's Note about another member stay (#9904), and a member's
 * `{{<card ID>}}` adds that member's card to the other turns (#9905). A reference adds a
 * card to exactly the turns that read it: a member's own card to that member's, a limited
 * entry or a hidden message to the turns that keep it, shared text such as the Author's
 * Note to all. Each turn gets one whole copy, never in an impersonated turn.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-id-macro-modes-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { characterDataSchema, createLorebookEntrySchema, createLorebookSchema } =
  await import("../../../packages/shared/dist/index.js");
const { buildReferencedCharacterContext } =
  await import("../../../packages/server/src/services/prompt/macro-context.js");

const sent: string[] = [];
const provider = createServer(async (request, response) => {
  let raw = "";
  for await (const chunk of request) raw += chunk;
  sent.push(JSON.stringify(JSON.parse(raw).messages));
  const chunk = { choices: [{ index: 0, delta: { content: "Hello there." }, finish_reason: null }] };
  const stop = { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] };
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(`data: ${JSON.stringify(chunk)}\n\ndata: ${JSON.stringify(stop)}\n\ndata: [DONE]\n\n`);
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });
try {
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  assert(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "ID macro fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 32768,
  });
  assert(connection);
  const characters = createCharactersStorage(db);
  const susie = await characters.create(characterDataSchema.parse({ name: "Susie", description: "SUSIE_CARD_TEXT" }));
  const mira = await characters.create(
    characterDataSchema.parse({ name: "Mira", description: `MIRA_CARD: an old friend of {{${susie.id}}}.` }),
  );
  assert(susie && mira);
  const check = (label: string, prompt: string) => {
    assert.match(prompt, /PROMPT_MARKER: Susie may visit\./u, `${label}: the chat's own prompt names the character`);
    assert.match(prompt, /Mira, have you seen Susie\?/u, `${label}: so does chat history`);
    assert.doesNotMatch(prompt, /\{\{[A-Za-z0-9_-]{21}\}\}/u, `${label}: no character ID macro is left`);
    assert.doesNotMatch(prompt, /SUSIE_CARD_TEXT/u, `${label}: only the name; the outside card is not pulled in`);
  };

  for (const mode of ["conversation", "game"] as const) {
    const chat = await chats.create({
      name: `ID macros in ${mode}`,
      mode,
      characterIds: [mira.id],
      connectionId: connection.id,
      promptPresetId: null,
    });
    assert(chat);
    await chats.patchMetadata(chat.id, {
      enableAgents: false,
      enableTools: false,
      enableMemoryRecall: false,
      // The chat's own system prompt (Conversation) or GM prompt (Game).
      [mode === "game" ? "gameSystemPrompt" : "customSystemPrompt"]: `PROMPT_MARKER: {{${susie.id}}} may visit.`,
    });
    await chats.createMessage({
      chatId: chat.id,
      role: "user",
      content: `{{${mira.id}}}, have you seen {{${susie.id}}}?`,
    });

    // Previews, before anything was sent. Peek Prompt's live fallback resolves the
    // chat's prompt but shows history as written, so only its prompt is checked.
    const peek = await app.inject({ method: "POST", url: `/api/chats/${chat.id}/peek-prompt`, payload: {} });
    assert.equal(peek.statusCode, 200, peek.body);
    assert.equal(peek.json().source, "live_preview");
    assert.match(JSON.stringify(peek.json().messages), /PROMPT_MARKER: Susie may visit\./u, `${mode} Peek Prompt`);
    const dryRun = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: chat.id, returnPrompt: true },
    });
    assert.equal(dryRun.statusCode, 200, dryRun.body);
    check(`${mode} dry run`, dryRun.body);

    const before = sent.length;
    const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: chat.id } });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    assert.equal(sent.length, before + 1, `${mode}: one model request`);
    check(`${mode} sent prompt`, sent.at(-1)!);
    assert.match(sent.at(-1)!, /MIRA_CARD: an old friend of Susie\./u, `${mode}: the chat member's card names her too`);
    const assistant = (await chats.listMessages(chat.id)).find((message) => message.role === "assistant");
    assert(assistant);
    assert.deepEqual(JSON.parse(assistant.extra).referencedCharacterIds, [], `${mode}: no Roleplay avatar extras`);
  }

  const kaelen = await characters.create(characterDataSchema.parse({ name: "Kaelen" }));
  const group = await chats.create({
    name: "Merged narrator references",
    mode: "roleplay",
    characterIds: [mira.id, kaelen.id],
    connectionId: connection.id,
    promptPresetId: null,
  });
  await chats.patchMetadata(group.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    groupChatMode: "merged",
    groupResponseOrder: "manual",
  });
  const groupInput = await chats.createMessage({
    chatId: group.id,
    role: "user",
    content: `We wait for {{${susie.id}}}.`,
  });
  const mergedResponse = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: group.id },
  });
  assert.equal(mergedResponse.statusCode, 200, mergedResponse.body);
  assert(!mergedResponse.body.includes('"type":"error"'), mergedResponse.body);
  const mergedMessage = (await chats.listMessages(group.id)).find((message) => message.role === "assistant");
  assert(mergedMessage);
  assert.deepEqual(JSON.parse(mergedMessage.extra).referencedCharacterIds, [susie.id]);

  const jules = await characters.create(characterDataSchema.parse({ name: "Jules" }));
  await characters.update(mira.id, { description: "MIRA_CARD: a resident." });
  await chats.updateMessageContent(groupInput.id, `We wait for {{${jules.id}}}.`);
  await chats.updateMessageExtraForSwipe(mergedMessage.id, 0, {
    referencedCharacterIds: [susie.id, susie.id, null, 7, {}, "invalid"],
  });
  const continuedResponse = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: group.id, continueMessageId: mergedMessage.id },
  });
  assert.equal(continuedResponse.statusCode, 200, continuedResponse.body);
  assert(!continuedResponse.body.includes('"type":"error"'), continuedResponse.body);
  assert.doesNotMatch(sent.at(-1)!, /Susie/u, "the continuation prompt no longer references the original guest");
  assert.deepEqual(
    JSON.parse((await chats.getMessage(mergedMessage.id))!.extra).referencedCharacterIds,
    [susie.id, jules.id],
    "a continuation retains valid prior references and adds current ones without duplicates",
  );

  await chats.patchMetadata(group.id, { groupChatMode: "individual" });
  const individualResponse = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: group.id, regenerateMessageId: mergedMessage.id, forCharacterId: mira.id },
  });
  assert.equal(individualResponse.statusCode, 200, individualResponse.body);
  assert(!individualResponse.body.includes('"type":"error"'), individualResponse.body);
  await chats.patchMetadata(group.id, { groupChatMode: "merged" });
  const swipes = await chats.getSwipes(mergedMessage.id);
  assert.deepEqual(
    JSON.parse(swipes[0]!.extra).referencedCharacterIds,
    [susie.id, jules.id],
    "the continued merged swipe retains its IDs",
  );
  assert.deepEqual(
    JSON.parse(swipes[1]!.extra).referencedCharacterIds,
    [],
    "the individual swipe clears inherited IDs",
  );
  assert.deepEqual(
    JSON.parse((await chats.getMessage(mergedMessage.id))!.extra).referencedCharacterIds,
    [],
    "switching back to merged mode cannot revive the individual swipe's stale references",
  );
  const mergedRegeneration = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: group.id, regenerateMessageId: mergedMessage.id },
  });
  assert.equal(mergedRegeneration.statusCode, 200, mergedRegeneration.body);
  assert(!mergedRegeneration.body.includes('"type":"error"'), mergedRegeneration.body);
  assert.deepEqual(
    JSON.parse((await chats.getMessage(mergedMessage.id))!.extra).referencedCharacterIds,
    [jules.id],
    "a merged regeneration starts fresh rather than retaining the original guest",
  );
  assert.deepEqual(JSON.parse((await chats.getById(group.id))!.characterIds), [mira.id, kaelen.id]);
  // A names-only pass names every referenced character, not just the first eight.
  const crowd = await Promise.all(
    Array.from({ length: 9 }, (_, index) =>
      characters.create(characterDataSchema.parse({ name: `Guest ${index + 1}` })),
    ),
  );
  const named = await buildReferencedCharacterContext({
    db,
    activeCharacterIds: [],
    sources: [crowd.map((guest) => `{{${guest!.id}}}`).join(" ")],
    chatMessages: [],
    macroCtx: {} as never,
    wrapFormat: "none",
    chatId: "",
    namesOnly: true,
  });
  assert.equal(Object.keys(named.references).length, 9, "every referenced character gets a name");
  // The card path (Roleplay with a preset) also names all nine, but adds at most eight cards.
  const withCards = await buildReferencedCharacterContext({
    db,
    activeCharacterIds: [],
    sources: [crowd.map((guest) => `{{${guest!.id}}}`).join(" ")],
    chatMessages: [],
    macroCtx: { user: "User", char: "Narrator" } as never,
    wrapFormat: "none",
    chatId: "",
  });
  assert.equal(Object.keys(withCards.references).length, 9, "the card path names every referenced character too");
  assert.match(withCards.content, /Guest 8/u, "the first eight cards are added");
  assert.doesNotMatch(withCards.content, /Guest 9/u, "a ninth card is not added");
  // In an Individual group a card for some turns takes a slot too, and more turns for a card added before take none.
  const perTurn = await buildReferencedCharacterContext({
    db,
    activeCharacterIds: [],
    sources: crowd.map((guest) => `{{${guest!.id}}}`),
    chatMessages: [],
    macroCtx: { user: "User", char: "Narrator" } as never,
    wrapFormat: "none",
    chatId: "",
    maxReferences: 7,
    cardTurns: {
      turnIds: ["ann", "ben"],
      sources: crowd.map((guest) => ({ text: `{{${guest!.id}}}`, readers: ["ben"] })),
      added: new Map([[crowd[0]!.id, [{ text: "an earlier copy", readers: ["ann"] }]]]),
    },
  });
  assert.deepEqual(
    perTurn.blocks.map((block) => [block.id, block.readers]),
    crowd.slice(0, 8).map((guest) => [guest!.id, ["ben"]]),
    "the first guest gains Ben's turn without a slot, and seven new cards fill the rest",
  );

  // An Individual Roleplay group with a preset builds one prompt for both turns, then scopes it per responder.
  const alice = await characters.create(
    characterDataSchema.parse({ name: "Alice", description: "ALICE_CARD: a cartographer from the coast." }),
  );
  const bob = await characters.create(
    characterDataSchema.parse({
      name: "Bob",
      description: "BOB_CARD: a smuggler who hides his debts.",
      system_prompt: "BOB_SYSTEM_PROMPT: write Bob in the first person.",
      extensions: { appearance: "BOB_LOOK: a scar over one eye." },
    }),
  );
  assert(alice && bob);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Individual cards", parameters: {}, wrapFormat: "xml" });
  assert(preset);
  await presets.createSection({
    presetId: preset.id,
    identifier: "cast",
    name: "Cast",
    content: `CAST_NOTE: {{${bob.id}}} works with {{${alice.id}}}. Bob looks like this: {{${bob.id}.appearance}}`,
  });
  for (const [identifier, type] of [
    ["character", "character"],
    ["lore", "lorebook"],
    ["history", "chat_history"],
  ] as const) {
    await presets.createSection({
      presetId: preset.id,
      identifier,
      name: identifier,
      isMarker: true,
      markerConfig: { type },
    });
  }
  const lorebooks = createLorebooksStorage(db);
  const lore = await lorebooks.create(createLorebookSchema.parse({ name: "Guild ledger", isGlobal: true }));
  await lorebooks.createEntry(
    createLorebookEntrySchema.parse({
      lorebookId: lore.id,
      name: "Bob's debts",
      content: "<Bob>\nBOB_LORE: Bob owes the guild forty crowns.\n</Bob>",
      constant: true,
    }),
  );
  const individual = await chats.create({
    name: "Individual cards",
    mode: "roleplay",
    characterIds: [alice.id, bob.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(individual);
  await chats.patchMetadata(individual.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
    authorNotes: "AUTHORS_NOTE: remember that BOB_CARD: a smuggler who hides his debts.",
  });
  await chats.createMessage({ chatId: individual.id, role: "user", content: "The ship docks." });
  const turnsBefore = sent.length;
  const individualTurns = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: individual.id },
  });
  assert.equal(individualTurns.statusCode, 200, individualTurns.body);
  assert(!individualTurns.body.includes('"type":"error"'), individualTurns.body);
  assert.equal(sent.length, turnsBefore + 2, "each member gets its own request");
  const [aliceTurn, bobTurn] = sent
    .slice(-2)
    .map((body) => (JSON.parse(body) as Array<{ content: string }>).map((message) => message.content).join("\n"));
  const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;
  for (const [label, turn] of [
    ["Alice's turn", aliceTurn!],
    ["Bob's turn", bobTurn!],
  ] as const) {
    assert.match(turn, /BOB_LORE: Bob owes the guild forty crowns\./u, `${label}: a lorebook entry about Bob stays`);
    assert.match(turn, /AUTHORS_NOTE: remember that BOB_CARD/u, `${label}: so does an Author's Note quoting his card`);
    assert.match(turn, /CAST_NOTE: Bob works with Alice\./u, `${label}: member IDs still name them`);
    assert.match(turn, /Bob looks like this: BOB_LOOK: a scar over one eye\./u, `${label}: a field selector`);
  }
  assert.equal(count(aliceTurn!, /ALICE_CARD/gu), 1, "Alice's own card, without a second copy from her ID");
  assert.match(
    aliceTurn!,
    /<character_id>\s*\S+\s*<\/character_id>[\s\S]*BOB_CARD/u,
    "Alice gets Bob's referenced card",
  );
  assert.equal(count(aliceTurn!, /BOB_CARD/gu), 2, "Bob's referenced card and the Author's Note, not his own card");
  assert.doesNotMatch(
    aliceTurn!,
    /BOB_SYSTEM_PROMPT/u,
    "neither Bob's card nor his referenced card sends his instructions",
  );
  assert.equal(count(bobTurn!, /BOB_CARD/gu), 2, "Bob's own card and the Author's Note, without his referenced card");
  assert.match(bobTurn!, /BOB_SYSTEM_PROMPT/u, "Bob's own card keeps his instructions");
  assert.equal(count(bobTurn!, /ALICE_CARD/gu), 1, "Bob gets Alice's referenced card");
  assert.doesNotMatch(bobTurn!, /<Alice>/u, "but not her own card");

  // A turn built for one responder holds no other card, so nothing is scoped away (Trigger Response, Regenerate).
  const narrowedBefore = sent.length;
  const narrowed = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: individual.id, forCharacterId: alice.id },
  });
  assert.equal(narrowed.statusCode, 200, narrowed.body);
  assert(!narrowed.body.includes('"type":"error"'), narrowed.body);
  assert.equal(sent.length, narrowedBefore + 1);
  const narrowedTurn = (JSON.parse(sent.at(-1)!) as Array<{ content: string }>).map((m) => m.content).join("\n");
  assert.match(narrowedTurn, /BOB_LORE: Bob owes the guild forty crowns\./u, "a narrowed turn keeps lore about Bob");
  assert.match(narrowedTurn, /BOB_CARD: a smuggler/u, "and gets Bob's referenced card");
  assert.doesNotMatch(narrowedTurn, /BOB_SYSTEM_PROMPT/u);
  const peekTurn = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: individual.id, forCharacterId: alice.id, returnPrompt: true },
  });
  assert.equal(peekTurn.statusCode, 200, peekTurn.body);
  assert.match(peekTurn.body, /BOB_LORE: Bob owes the guild forty crowns\./u, "the preview keeps lore about Bob too");
  assert.match(peekTurn.body, /BOB_CARD: a smuggler/u, "and shows Bob's referenced card");

  // Only text every member's turn keeps adds a member's card to an Individual group's shared prompt, and the
  // referenced cards a turn keeps reach it whole. The preset references Ben; Cara's own card references her and Ann.
  const ann = await characters.create(
    characterDataSchema.parse({
      name: "Ann",
      description: "ANN_SECRET: Ann is the hidden heir.",
      system_prompt: "ANN_RULES: write Ann tersely.\nNever speak for the user.",
    }),
  );
  const cara = await characters.create(characterDataSchema.parse({ name: "Cara" }));
  const ben = await characters.create(
    characterDataSchema.parse({
      name: "Ben",
      description: "BEN_CARD: Ben runs the ferry.",
      mes_example: "<START>\n{{char}}: BEN_EXAMPLE: all aboard.",
      extensions: { depth_prompt: { prompt: "Never speak for the user.", depth: 1, role: "system" } },
    }),
  );
  assert(ann && cara && ben);
  await characters.update(cara.id, {
    description: `CARA_SECRET: {{${cara.id}}} alone knows {{${ann.id}}} is the heir.`,
  });
  const trio = await presets.create({ name: "Individual trio", parameters: {}, wrapFormat: "xml" });
  assert(trio);
  await presets.createSection({
    presetId: trio.id,
    identifier: "rules",
    name: "Rules",
    content: "PRESET_RULE_A\nNever speak for the user.\nPRESET_RULE_B",
  });
  await presets.createSection({
    presetId: trio.id,
    identifier: "cast",
    name: "Cast",
    content: `CAST: {{${ben.id}}} sails tonight.`,
  });
  const trioMarkers: Record<string, string> = {};
  for (const [identifier, type] of [
    ["character", "character"],
    ["examples", "dialogue_examples"],
    ["lore", "lorebook"],
    ["history", "chat_history"],
  ] as const) {
    const section = await presets.createSection({
      presetId: trio.id,
      identifier,
      name: identifier,
      isMarker: true,
      markerConfig: { type },
    });
    trioMarkers[identifier] = section!.id;
  }
  const trioChat = await chats.create({
    name: "Individual trio",
    mode: "roleplay",
    characterIds: [ann.id, cara.id, ben.id],
    connectionId: connection.id,
    promptPresetId: trio.id,
  });
  assert(trioChat);
  await chats.patchMetadata(trioChat.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
  });
  await chats.createMessage({ chatId: trioChat.id, role: "user", content: "The ferry waits." });
  const trioTurns = async () => {
    const start = sent.length;
    const response = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: trioChat.id } });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    assert.equal(sent.length, start + 3, "each member gets its own request");
    return sent
      .slice(-3)
      .map((body) => (JSON.parse(body) as Array<{ content: string }>).map((message) => message.content).join("\n"));
  };
  const rule = /Never speak for the user\./gu;
  {
    const [annTurn, caraTurn, benTurn] = await trioTurns();
    for (const [label, turn] of [
      ["Ann's turn", annTurn!],
      ["Cara's turn", caraTurn!],
    ] as const) {
      assert.equal(count(turn, /BEN_CARD/gu), 1, `${label}: Ben's referenced card, not his own`);
      assert.match(
        turn,
        /<example_dialogue>[^<]*(?:<(?!\/example_dialogue>)[^<]*)*BEN_EXAMPLE/u,
        `${label}: Ben's referenced card keeps the example dialogue his own examples repeat`,
      );
      assert.equal(count(turn, /BEN_EXAMPLE/gu), 1, `${label}: and his own examples are gone`);
      assert.doesNotMatch(turn, /CARA_SECRET[^\n]*\n[\s\S]*CARA_SECRET/u);
    }
    assert.equal(count(annTurn!, rule), 2, "Ben's depth prompt goes, the same line in the preset and Ann's card stays");
    assert.match(annTurn!, /PRESET_RULE_A\s*Never speak for the user\.\s*PRESET_RULE_B/u);
    assert.doesNotMatch(annTurn!, /CARA_SECRET/u, "Cara's ID in her own card adds her card to no other turn");
    assert.match(caraTurn!, /CARA_SECRET: Cara alone knows Ann is the heir\./u, "member IDs in a card still name them");
    assert.equal(count(caraTurn!, /ANN_SECRET/gu), 1, "Ann's ID in Cara's own card adds Ann's card to Cara's turn");
    assert.doesNotMatch(caraTurn!, /ANN_RULES/u, "as the profile card, without Ann's instructions");
    assert.equal(count(annTurn!, /ANN_SECRET/gu), 1, "Ann's own turn has her card once");
    assert.doesNotMatch(benTurn!, /ANN_SECRET|CARA_SECRET/u, "neither reaches Ben's turn");
    assert.equal(count(benTurn!, /BEN_CARD/gu), 1, "Ben has his own card and no referenced copy");
    assert.equal(count(benTurn!, rule), 2, "and keeps his depth prompt");
    const annPeek = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: trioChat.id, forCharacterId: ann.id, returnPrompt: true },
    });
    assert.equal(annPeek.statusCode, 200, annPeek.body);
    assert.equal(count(annPeek.body, rule), 2, "Peek Prompt shows the same lines");
    assert.equal(count(annPeek.body, /BEN_EXAMPLE/gu), 1, "and Ben's example dialogue once");
    assert.doesNotMatch(annPeek.body, /CARA_SECRET/u, "and no card of Cara's");
    const caraPeek = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: trioChat.id, forCharacterId: cara.id, returnPrompt: true },
    });
    assert.equal(caraPeek.statusCode, 200, caraPeek.body);
    assert.equal(count(caraPeek.body, /ANN_SECRET/gu), 1, "Cara's preview shows Ann's card once");
  }

  // A lorebook entry limited to some members, or a message hidden from some, adds a card, a member's, an outside
  // character's or a persona's, to the turns that read it and no other.
  await characters.update(cara.id, { description: "CARA_SECRET: Cara keeps the light." });
  const zed = await characters.create(
    characterDataSchema.parse({ name: "Zed", description: "ZED_CARD: Zed is Ann's handler." }),
  );
  const pia = await characters.createPersona({
    persona: { name: "Pia", description: "PIA_CARD: Pia forges the ledger." },
  });
  assert(zed && pia);
  const outsideCards = /ZED_CARD|PIA_CARD/u;
  const limitedEntry = await lorebooks.createEntry(
    createLorebookEntrySchema.parse({
      lorebookId: lore.id,
      name: "Ann's ledger",
      content: `ANN_LORE: {{${cara.id}}} keeps a ledger for {{${zed.id}}} and {{persona-${pia.id}}}.`,
      constant: true,
      characterFilterMode: "include",
      characterFilterIds: [ann.id],
    }),
  );
  {
    const [annTurn, caraTurn, benTurn] = await trioTurns();
    assert.match(annTurn!, /ANN_LORE: Cara keeps a ledger for Zed and Pia\./u, "an entry limited to Ann names them");
    for (const card of [/CARA_SECRET/gu, /ZED_CARD/gu, /PIA_CARD/gu]) {
      assert.equal(count(annTurn!, card), 1, `the entry adds ${card.source} to Ann's turn once`);
    }
    assert.equal(count(caraTurn!, /CARA_SECRET/gu), 1, "Cara keeps only her own card");
    assert.doesNotMatch(benTurn!, /CARA_SECRET/u, "Ben gets no card of Cara's");
    for (const [label, turn] of [
      ["Cara's turn", caraTurn!],
      ["Ben's turn", benTurn!],
    ] as const) {
      assert.doesNotMatch(turn, outsideCards, `${label}: nor a card of the outside character or persona`);
    }
    // The lore marker indents both active entries inside its wrapper; the limited one still reaches only Ann.
    for (const [label, turn] of [
      ["Cara's turn", caraTurn!],
      ["Ben's turn", benTurn!],
    ] as const) {
      assert.doesNotMatch(turn, /ANN_LORE/u, `${label}: an entry limited to Ann stays out`);
      assert.match(turn, /BOB_LORE: Bob owes the guild forty crowns\./u, `${label}: the shared entry stays`);
    }
    const benPeek = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: trioChat.id, forCharacterId: ben.id, returnPrompt: true },
    });
    assert.equal(benPeek.statusCode, 200, benPeek.body);
    assert.doesNotMatch(benPeek.body, /ANN_LORE/u, "Ben's preview leaves the entry out too");
    assert.match(benPeek.body, /BOB_LORE/u);
    const annPeek = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: trioChat.id, forCharacterId: ann.id, returnPrompt: true },
    });
    assert.equal(annPeek.statusCode, 200, annPeek.body);
    assert.match(annPeek.body, /ANN_LORE: Cara keeps a ledger for Zed and Pia\./u, "Ann's preview names them");
    assert.match(annPeek.body, /ZED_CARD[\s\S]*PIA_CARD/u, "and shows the cards Ann's turn sends");
    assert.doesNotMatch(benPeek.body, outsideCards, "Ben's preview shows no outside card");
  }
  await lorebooks.updateEntry(limitedEntry!.id, { enabled: false });
  await chats.createMessage({
    chatId: trioChat.id,
    role: "user",
    content: `HIDDEN_NOTE: {{${cara.id}}} keeps a ledger for {{${zed.id}}}.`,
    extra: { hiddenFromAICharacterIds: [ben.id] },
  });
  {
    const [annTurn, caraTurn, benTurn] = await trioTurns();
    assert.match(annTurn!, /HIDDEN_NOTE: Cara keeps a ledger for Zed\./u, "a message hidden from Ben names them");
    assert.equal(count(annTurn!, /CARA_SECRET/gu), 1, "and adds Cara's card to Ann's turn");
    assert.equal(count(annTurn!, /ZED_CARD/gu), 1, "and Zed's");
    assert.equal(count(caraTurn!, /ZED_CARD/gu), 1, "Cara's turn reads the message too");
    assert.equal(count(caraTurn!, /CARA_SECRET/gu), 1, "and keeps her own card once");
    assert.doesNotMatch(benTurn!, /CARA_SECRET|HIDDEN_NOTE|ZED_CARD/u, "Ben's turn gets none of it");
    const benPeek = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: trioChat.id, forCharacterId: ben.id, returnPrompt: true },
    });
    assert.equal(benPeek.statusCode, 200, benPeek.body);
    assert.doesNotMatch(benPeek.body, /CARA_SECRET|ZED_CARD/u, "nor does Ben's preview");
  }

  // The Author's Note is added after the preset is assembled, and its ID macros work as the preset's do.
  const dax = await characters.create(
    characterDataSchema.parse({
      name: "Dax",
      description: "DAX_CARD: Dax rows the night boat.",
      extensions: { appearance: "DAX_LOOK: a red scarf." },
    }),
  );
  assert(dax);
  await chats.patchMetadata(trioChat.id, {
    authorNotes: `AUTHORS_NOTE: {{${dax.id}}} meets {{${cara.id}}} at the dock. Dax wears {{${dax.id}.appearance}}`,
  });
  const authorsNote = /AUTHORS_NOTE: Dax meets Cara at the dock\. Dax wears DAX_LOOK: a red scarf\./u;
  {
    const [annTurn, caraTurn, benTurn] = await trioTurns();
    for (const [label, turn] of [
      ["Ann's turn", annTurn!],
      ["Cara's turn", caraTurn!],
      ["Ben's turn", benTurn!],
    ] as const) {
      assert.match(turn, authorsNote, `${label}: the note's IDs become names and fields`);
      assert.match(turn, /DAX_CARD: Dax rows the night boat\./u, `${label}: and add the outside character's card`);
    }
    for (const turn of [annTurn!, benTurn!]) {
      assert.match(
        turn,
        /CARA_SECRET: Cara keeps the light\./u,
        "a member's ID in the note adds her card to the others",
      );
    }
    assert.equal(count(caraTurn!, /CARA_SECRET/gu), 1, "and Cara's own turn has her card once");
    assert.equal(count(annTurn!, /CARA_SECRET/gu), 1, "the note and the hidden message give Ann one copy");
    assert.doesNotMatch(benTurn!, /ZED_CARD/u, "Zed's card still reaches only the hidden message's readers");
    const annPeek = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: trioChat.id, forCharacterId: ann.id, returnPrompt: true },
    });
    assert.equal(annPeek.statusCode, 200, annPeek.body);
    assert.match(annPeek.body, authorsNote, "the preview resolves the note the same way");
    assert.match(annPeek.body, /DAX_CARD/u, "with the outside character's card");
    assert.match(annPeek.body, /CARA_SECRET/u, "and the member's card");
  }
  await chats.patchMetadata(trioChat.id, { authorNotes: "" });

  // Cara's own card asks for every field of Zed, the message hidden from Ben for his card, and a shared entry
  // found later for his card again: each turn gets one copy, at the fields its own text asks for.
  await characters.update(zed.id, { system_prompt: "ZED_RULES: Zed speaks in riddles." });
  await characters.update(cara.id, { description: `CARA_SECRET: Cara keeps the light for {{${zed.id}.all}}.` });
  const dockEntry = await lorebooks.createEntry(
    createLorebookEntrySchema.parse({
      lorebookId: lore.id,
      name: "The dock",
      content: `DOCK_LORE: {{${zed.id}}} watches the dock.`,
      constant: true,
    }),
  );
  {
    const [annTurn, caraTurn, benTurn] = await trioTurns();
    for (const [label, turn] of [
      ["Ann's turn", annTurn!],
      ["Ben's turn", benTurn!],
    ] as const) {
      assert.match(turn, /DOCK_LORE: Zed watches the dock\./u, `${label}: the shared entry names Zed`);
      assert.equal(count(turn, /ZED_CARD/gu), 1, `${label}: one copy of Zed's card`);
      assert.doesNotMatch(turn, /ZED_RULES/u, `${label}: the profile card`);
    }
    assert.equal(count(caraTurn!, /ZED_CARD/gu), 1, "Cara's turn has one copy too");
    assert.equal(count(caraTurn!, /ZED_RULES/gu), 1, "with every field, as her card asks");
    const caraPeek = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: trioChat.id, forCharacterId: cara.id, returnPrompt: true },
    });
    assert.equal(caraPeek.statusCode, 200, caraPeek.body);
    assert.equal(count(caraPeek.body, /ZED_RULES/gu), 1, "Cara's preview shows the same card");
    const benPeek = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: trioChat.id, forCharacterId: ben.id, returnPrompt: true },
    });
    assert.equal(benPeek.statusCode, 200, benPeek.body);
    assert.equal(count(benPeek.body, /ZED_CARD/gu), 1, "and so does Ben's");
    assert.doesNotMatch(benPeek.body, /ZED_RULES/u);
  }
  await lorebooks.updateEntry(dockEntry!.id, { enabled: false });
  await characters.update(cara.id, { description: "CARA_SECRET: Cara keeps the light." });

  const peek = async (characterId: string) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: trioChat.id, forCharacterId: characterId, returnPrompt: true },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.body;
  };
  // Each entry keeps its own references. Once the preset names Ann, an entry limited to Ben reads the same as one
  // limited to Cara that references her, but adds Ann's card to no turn, and a later one takes none from Cara's.
  const rollSection = await presets.createSection({
    presetId: trio.id,
    identifier: "roll",
    name: "Roll",
    content: `ROLL: {{${ann.id}.name}} keeps the roll.`,
  });
  const gate = (characterId: string, content: string, order: number) =>
    lorebooks.createEntry(
      createLorebookEntrySchema.parse({
        lorebookId: lore.id,
        name: `Gate ${order}`,
        content,
        constant: true,
        order,
        characterFilterMode: "include",
        characterFilterIds: [characterId],
      }),
    );
  const caraGate = await gate(cara.id, `GATE: {{${ann.id}}} guards the gate.`, 10);
  const benGate = await gate(ben.id, "GATE: Ann guards the gate.", 20);
  for (const benText of [null, `GATE: {{${ann.id}.name}} guards the gate.`]) {
    if (benText) await lorebooks.updateEntry(benGate!.id, { content: benText });
    const label = benText ? "a later entry naming Ann" : "an entry with Ann's name";
    const [annTurn, caraTurn, benTurn] = await trioTurns();
    for (const turn of [caraTurn!, benTurn!]) assert.match(turn, /GATE: Ann guards the gate\./u);
    assert.equal(count(caraTurn!, /ANN_SECRET/gu), 1, `${label}: Cara's entry adds Ann's card to her turn`);
    assert.doesNotMatch(benTurn!, /ANN_SECRET/u, `${label}: Ben's adds none to his`);
    assert.equal(count(annTurn!, /ANN_SECRET/gu), 1, `${label}: Ann keeps her own card once`);
    assert.equal(count(await peek(cara.id), /ANN_SECRET/gu), 1, `${label}: Cara's preview shows the card`);
    assert.doesNotMatch(await peek(ben.id), /ANN_SECRET/u, `${label}: Ben's preview does not`);
  }
  await lorebooks.updateEntry(caraGate!.id, { enabled: false });
  await lorebooks.updateEntry(benGate!.id, { enabled: false });
  await presets.updateSection(rollSection!.id, { enabled: false });

  // {{random}} over card IDs rolls once, so a turn gets the card of the character its text shows and no ID macro
  // is left. Math.random alternates, so a second, separate roll of the same entry would pick the other card.
  const yan = await characters.create(
    characterDataSchema.parse({ name: "Yan", description: "YAN_CARD: Yan pours the drinks." }),
  );
  const rex = await characters.create(
    characterDataSchema.parse({ name: "Rex", description: "REX_CARD: Rex sweeps the floor." }),
  );
  assert(yan && rex);
  const patron = await lorebooks.createEntry(
    createLorebookEntrySchema.parse({
      lorebookId: lore.id,
      name: "The patron",
      content: `PATRON: {{random::{{${yan.id}}}::{{${rex.id}}}}} sits at the bar.`,
      constant: true,
    }),
  );
  const watch = await lorebooks.createEntry(
    createLorebookEntrySchema.parse({
      lorebookId: lore.id,
      name: "The watch",
      content: `WATCH: {{random::{{${ann.id}}}::{{${cara.id}}}}} keeps the watch.`,
      constant: true,
      characterFilterMode: "include",
      characterFilterIds: [ben.id],
    }),
  );
  const shows = (label: string, prompt: string, line: RegExp, cards: Record<string, RegExp>) => {
    const shown = prompt.match(line)?.[1] ?? "";
    assert(Object.hasOwn(cards, shown), `${label}: the line names one of them`);
    for (const [name, card] of Object.entries(cards)) {
      assert.equal(count(prompt, card), name === shown ? 1 : 0, `${label}: ${name}'s card follows the name shown`);
    }
    assert.doesNotMatch(prompt, /\{\{[A-Za-z0-9_-]{21}(?:\.\w+)?\}\}/u, `${label}: no ID macro is left`);
  };
  const realRandom = Math.random;
  let rolls = 0;
  Math.random = () => (rolls++ % 2 === 0 ? 0.25 : 0.75);
  try {
    const patrons = { Yan: /YAN_CARD/gu, Rex: /REX_CARD/gu };
    const [annTurn, caraTurn, benTurn] = await trioTurns();
    const benPeek = await peek(ben.id);
    for (const [label, prompt] of [
      ["Ann's turn", annTurn!],
      ["Cara's turn", caraTurn!],
      ["Ben's turn", benTurn!],
      ["Ann's preview", await peek(ann.id)],
      ["Ben's preview", benPeek],
    ] as const) {
      shows(label, prompt, /PATRON: (\w+) sits at the bar\./u, patrons);
    }
    const watchers = { Ann: /ANN_SECRET/gu, Cara: /CARA_SECRET/gu };
    shows("Ben's turn", benTurn!, /WATCH: (\w+) keeps the watch\./u, watchers);
    shows("Ben's preview", benPeek, /WATCH: (\w+) keeps the watch\./u, watchers);
  } finally {
    Math.random = realRandom;
  }
  await lorebooks.updateEntry(patron!.id, { enabled: false });
  await lorebooks.updateEntry(watch!.id, { enabled: false });

  // The "none" format has no labels, so a card's lines are the same lines its referenced card holds.
  await presets.update(trio.id, { wrapFormat: "none" });
  await presets.updateSection(trioMarkers.examples!, { enabled: false });
  {
    const [annTurn, caraTurn] = await trioTurns();
    for (const turn of [annTurn!, caraTurn!]) {
      assert.equal(count(turn, /BEN_CARD/gu), 1, "the none format keeps Ben's referenced card");
      assert.equal(count(turn, /BEN_EXAMPLE/gu), 1, "with his example dialogue");
    }
  }
  await presets.update(trio.id, { wrapFormat: "xml" });
  await presets.updateSection(trioMarkers.examples!, { enabled: true });

  // An impersonated turn writes as the persona: a member's ID adds no card, so a Public Face keeps the rest out.
  await characters.update(ben.id, { extensions: { publicFace: "BEN_FACE: Ben waves everyone aboard." } });
  await chats.patchMetadata(trioChat.id, { groupPublicFacesEnabled: true });
  await lorebooks.createEntry(
    createLorebookEntrySchema.parse({
      lorebookId: lore.id,
      name: "The baker",
      content: `BAKER_LORE: the baker is {{${ben.id}}}.`,
      constant: true,
    }),
  );
  const impersonated = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId: trioChat.id, impersonate: true, impersonatePublicFaces: true },
  });
  assert.equal(impersonated.statusCode, 200, impersonated.body);
  assert(!impersonated.body.includes('"type":"error"'), impersonated.body);
  assert.match(sent.at(-1)!, /BAKER_LORE: the baker is Ben\./u, "the impersonated turn names Ben");
  assert.doesNotMatch(sent.at(-1)!, /BEN_CARD/u, "but sends no referenced card of his");
  const impersonatedPeek = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: trioChat.id, impersonate: true, impersonatePublicFaces: true, returnPrompt: true },
  });
  assert.equal(impersonatedPeek.statusCode, 200, impersonatedPeek.body);
  assert.doesNotMatch(impersonatedPeek.body, /BEN_CARD/u, "and neither does its preview");

  // A limited entry that repeats lines of its member's card fields leaves those cards whole for the other turns.
  await characters.update(ann.id, {
    description: "ANN_SECRET_1: Ann is the hidden heir.\nAnn is secretly a vampire.\nANN_SECRET_3: she never sleeps.",
    extensions: {
      depth_prompt: { prompt: "ANN_DEPTH: she hunts at night.\nAnn is secretly a vampire.", depth: 2, role: "system" },
    },
  });
  await lorebooks.createEntry(
    createLorebookEntrySchema.parse({
      lorebookId: lore.id,
      name: "Ann's bite",
      content: "Ann is secretly a vampire.",
      constant: true,
      characterFilterMode: "include",
      characterFilterIds: [ann.id],
    }),
  );
  for (const wrapFormat of ["none", "markdown"] as const) {
    await presets.update(trio.id, { wrapFormat });
    const [annTurn, caraTurn, benTurn] = await trioTurns();
    assert.match(
      annTurn!,
      /ANN_SECRET_1[^\n]*\n\s*Ann is secretly a vampire\.\s*ANN_SECRET_3/u,
      `${wrapFormat}: Ann's card`,
    );
    assert.match(annTurn!, /ANN_DEPTH: she hunts at night\.\s*Ann is secretly a vampire\./u, "and depth prompt");
    for (const [label, turn] of [
      ["Cara's turn", caraTurn!],
      ["Ben's turn", benTurn!],
    ] as const) {
      assert.doesNotMatch(turn, /ANN_SECRET|ANN_DEPTH|secretly a vampire/u, `${wrapFormat}, ${label}: none of them`);
    }
    assert.match(benTurn!, /BEN_CARD: Ben runs the ferry\./u, `${wrapFormat}: Ben keeps his own card`);
  }

  // Outside an Individual group, an entry's bare ID still adds the card when the preset only named that card with
  // `.name`, a character's or a persona's, in the sent prompt and its preview.
  const quinn = await characters.create(
    characterDataSchema.parse({ name: "Quinn", description: "QUINN_CARD: Quinn keeps the lighthouse." }),
  );
  const vera = await characters.createPersona({
    persona: { name: "Vera", description: "VERA_CARD: Vera charts the reefs." },
  });
  assert(quinn && vera);
  const namedOnly = await presets.create({ name: "Named only", parameters: {}, wrapFormat: "xml" });
  assert(namedOnly);
  await presets.createSection({
    presetId: namedOnly.id,
    identifier: "cast",
    name: "Cast",
    content: `CAST: {{${quinn.id}.name}} and {{persona-${vera.id}.name}} wait.`,
  });
  for (const [identifier, type] of [
    ["character", "character"],
    ["lore", "lorebook"],
    ["history", "chat_history"],
  ] as const) {
    await presets.createSection({
      presetId: namedOnly.id,
      identifier,
      name: identifier,
      isMarker: true,
      markerConfig: { type },
    });
  }
  await lorebooks.createEntry(
    createLorebookEntrySchema.parse({
      lorebookId: lore.id,
      name: "The beacon",
      content: `BEACON_LORE: {{${quinn.id}}} lights the beacon for {{persona-${vera.id}}}.`,
      constant: true,
    }),
  );
  for (const [label, characterIds, groupChatMode] of [
    ["one character", [alice.id], null],
    ["a Merged group", [alice.id, bob.id], "merged"],
  ] as const) {
    const chat = await chats.create({
      name: `Named only, ${label}`,
      mode: "roleplay",
      characterIds: [...characterIds],
      connectionId: connection.id,
      promptPresetId: namedOnly.id,
    });
    assert(chat);
    await chats.patchMetadata(chat.id, {
      enableAgents: false,
      enableTools: false,
      enableMemoryRecall: false,
      ...(groupChatMode ? { groupChatMode, groupResponseOrder: "manual" } : {}),
    });
    await chats.createMessage({ chatId: chat.id, role: "user", content: "The fog rolls in." });
    const before = sent.length;
    const live = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: chat.id } });
    assert.equal(live.statusCode, 200, live.body);
    assert(!live.body.includes('"type":"error"'), live.body);
    assert.equal(sent.length, before + 1, `${label}: one model request`);
    const preview = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: chat.id, returnPrompt: true },
    });
    assert.equal(preview.statusCode, 200, preview.body);
    for (const [where, prompt] of [
      ["sent prompt", sent.at(-1)!],
      ["preview", preview.body],
    ] as const) {
      assert.match(prompt, /CAST: Quinn and Vera wait\./u, `${label}, ${where}: the preset names them`);
      assert.match(prompt, /BEACON_LORE: Quinn lights the beacon for Vera\./u, `${label}, ${where}: so does the entry`);
      assert.equal(count(prompt, /QUINN_CARD/gu), 1, `${label}, ${where}: the entry's bare ID adds Quinn's card`);
      assert.equal(count(prompt, /VERA_CARD/gu), 1, `${label}, ${where}: and the persona's`);
    }
  }
  console.log("Character ID macros resolve to names in Conversation and Game chats.");
} finally {
  await app.close();
  provider.closeAllConnections();
  await new Promise<void>((done) => provider.close(() => done()));
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
