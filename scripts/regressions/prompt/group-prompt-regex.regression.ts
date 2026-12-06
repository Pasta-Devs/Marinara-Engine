import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-group-regex-"));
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
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { createRegexScriptsStorage } =
  await import("../../../packages/server/src/services/storage/regex-scripts.storage.js");
const { characterDataSchema } = await import("../../../packages/shared/dist/index.js");
type Message = { role: string; content: string };
const prompts: Message[][] = [];
let outputs: string[] = [];
const provider = createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  prompts.push(JSON.parse(Buffer.concat(chunks).toString()).messages);
  const content = outputs.shift();
  assert.notEqual(content, undefined, "unexpected provider request");
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});
const db = await getDB();
const chats = createChatsStorage(db);
const characters = createCharactersStorage(db);
const scripts = createRegexScriptsStorage(db);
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
    name: "Regex fixture",
    provider: "custom",
    model: "fixture",
    apiKey: "fixture",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    maxContext: 32768,
    maxTokensOverride: 256,
  });
  assert(connection);
  const [pantalone, maukie, narrator] = await Promise.all(
    ["Pantalone", "Maukie", "Narrator"].map((name) => characters.create(characterDataSchema.parse({ name }))),
  );
  assert(pantalone && maukie && narrator);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({
    name: "Regex fixture",
    parameters: { maxTokens: 256, maxContext: 32768 },
    wrapFormat: "xml",
  });
  assert(preset);
  await presets.createSection({
    presetId: preset.id,
    identifier: "rules",
    name: "Rules",
    content: "Respond as {{char}}. *PROMPT_RULE*",
  });
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  const chat = await chats.create({
    name: "Group regex proof",
    mode: "roleplay",
    characterIds: [pantalone.id, maukie.id, narrator.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  await chats.patchMetadata(chat.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    groupChatMode: "individual",
    groupResponseOrder: "manual",
  });
  const original = [
    await chats.createMessage({ chatId: chat.id, role: "user", content: "PERSONA_PUBLIC *PERSONA_THOUGHT*" }),
    await chats.createMessage({
      chatId: chat.id,
      role: "assistant",
      characterId: pantalone.id,
      content: "PANTALONE_PUBLIC *PANTALONE_THOUGHT*",
    }),
    await chats.createMessage({
      chatId: chat.id,
      role: "assistant",
      characterId: maukie.id,
      content: "MAUKIE_PUBLIC *MAUKIE_THOUGHT*",
    }),
  ];
  const hideThoughts = await scripts.create({
    name: "Hide thoughts",
    findRegex: "\\*[^*]*\\*",
    flags: "g",
    replaceString: "",
    enabled: true,
    placement: ["user_input"],
    applyMode: "prompt",
    targetCharacterIds: [pantalone.id, maukie.id],
  });
  assert(hideThoughts);
  const generate = async (forCharacterId: string | undefined, replies = ["A public reply."], extra = {}) => {
    outputs = [...replies];
    const start = prompts.length;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, forCharacterId, ...extra },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    assert.equal(outputs.length, 0);
    return prompts.slice(start);
  };
  const preview = async (forCharacterId: string, extra = {}): Promise<Message[]> => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/dryRun",
      payload: { chatId: chat.id, forCharacterId, returnPrompt: true, ...extra },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json().prompt.messages;
  };
  // Peek Prompt's live preview ("Show current context"): one prompt holding every card, with no responder picked.
  const peek = async () => {
    const response = await app.inject({
      method: "POST",
      url: `/api/chats/${chat.id}/peek-prompt`,
      payload: { current: true },
    });
    assert.equal(response.statusCode, 200, response.body);
    const body = response.json();
    assert.equal(body.source, "live_preview", "Peek builds a live preview");
    return { messages: body.messages as Message[], note: String(body.agentNote ?? "") };
  };
  const assertThoughts = (messages: Message[], target: string, scoped = true) => {
    const text = JSON.stringify(messages);
    const excluded = scoped && target === narrator.id;
    assert.equal(text.includes("PERSONA_THOUGHT"), excluded, "persona thoughts follow User Input");
    const ownMarker = target === pantalone.id ? "PANTALONE_PUBLIC" : target === maukie.id ? "MAUKIE_PUBLIC" : null;
    if (ownMarker) assert.equal(messages.find((message) => message.content.includes(ownMarker))?.role, "assistant");
    assert.equal(
      text.includes("PANTALONE_THOUGHT"),
      excluded || target === pantalone.id,
      "other character thoughts follow User Input; own thoughts stay AI Output",
    );
    assert.equal(
      text.includes("MAUKIE_THOUGHT"),
      excluded || target === maukie.id,
      "recipient gets their own perspective",
    );
    for (const marker of ["PERSONA_PUBLIC", "PANTALONE_PUBLIC", "MAUKIE_PUBLIC", "PROMPT_RULE"])
      assert(text.includes(marker));
  };
  for (const target of [maukie.id, pantalone.id, narrator.id]) {
    assertThoughts((await generate(target))[0]!, target);
    assertThoughts(await preview(target), target);
  }
  const handoff = await generate(maukie.id, ["@Narrator, continue.", "The narrator continues."]);
  assert.equal(handoff.length, 2);
  assertThoughts(handoff[0]!, maukie.id);
  assertThoughts(handoff[1]!, narrator.id);
  const rawPreview = JSON.stringify(await preview(maukie.id, { skipPreset: true }));
  assert(!rawPreview.includes("PANTALONE_THOUGHT") && rawPreview.includes("MAUKIE_THOUGHT"));

  await chats.patchMetadata(chat.id, { groupResponseOrder: "sequential" });
  const group = await generate(undefined, [
    "Pantalone speaks. *SAME_TURN_THOUGHT*",
    "Maukie replies.",
    "Narrator replies.",
  ]);
  assert.equal(group.length, 3);
  for (const [index, target] of [pantalone.id, maukie.id, narrator.id].entries()) assertThoughts(group[index]!, target);
  assert(!JSON.stringify(group[1]).includes("SAME_TURN_THOUGHT"));
  assert(
    JSON.stringify(group[2]).includes("SAME_TURN_THOUGHT"),
    "one recipient's regex never rewrites another's history",
  );

  // Global scripts need the same recipient-relative placement, applied once even with both placements.
  await scripts.update(hideThoughts.id, { targetCharacterIds: [] });
  await scripts.create({
    name: "Once",
    findRegex: "PUBLIC",
    replaceString: "PUBLIC_ONCE",
    placement: ["user_input", "ai_output"],
    applyMode: "prompt",
  });
  for (const target of [maukie.id, narrator.id]) {
    for (const messages of [(await generate(target))[0]!, await preview(target)]) {
      assertThoughts(messages, target, false);
      assert(JSON.stringify(messages).includes("PUBLIC_ONCE"));
      assert(!JSON.stringify(messages).includes("PUBLIC_ONCE_ONCE"));
    }
  }
  // Anchors still address message bodies, with wrappers preserved around rewritten history.
  const anchored = await scripts.create({
    name: "Anchored",
    findRegex: "^PERSONA_PUBLIC_ONCE",
    replaceString: "PERSONA_ANCHORED",
    placement: ["user_input"],
    applyMode: "prompt",
  });
  assert(anchored);
  for (const groupSpeakerNamesInHistory of [false, true]) {
    await chats.patchMetadata(chat.id, { groupSpeakerNamesInHistory });
    for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id)]) {
      const text = JSON.stringify(messages);
      assert(text.includes("PERSONA_ANCHORED"));
      assert(!text.includes("PERSONA_PUBLIC_ONCE"));
      assert(text.includes("<chat_history>"), "prompt wrappers survive history regexes");
      if (groupSpeakerNamesInHistory) {
        assert(text.includes("Pantalone: PANTALONE_PUBLIC_ONCE"));
        assert(text.includes("Maukie: MAUKIE_PUBLIC_ONCE"));
      }
    }
  }
  await chats.patchMetadata(chat.id, { groupSpeakerNamesInHistory: false });
  await scripts.remove(anchored.id);

  const inactiveReply = await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    characterId: maukie.id,
    content: "Regenerate this reply.",
  });
  assert(inactiveReply);
  await chats.patchMetadata(chat.id, { inactiveCharacterIds: [maukie.id], groupResponseOrder: "manual" });
  assertThoughts(
    (await generate(maukie.id, ["Regenerated."], { regenerateMessageId: inactiveReply.id }))[0]!,
    maukie.id,
    false,
  );
  await chats.patchMetadata(chat.id, { inactiveCharacterIds: [] });

  // AI Output uses the inverse perspective; display-only and wrong-preset rules stay out.
  await scripts.update(hideThoughts.id, { placement: ["ai_output"], targetCharacterIds: [maukie.id] });
  for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id)]) {
    const text = JSON.stringify(messages);
    assert(text.includes("PERSONA_THOUGHT") && text.includes("PANTALONE_THOUGHT"));
    assert(!text.includes("MAUKIE_THOUGHT"));
  }
  for (const change of [
    { applyMode: "display" as const },
    { applyMode: "prompt" as const, targetPromptPresetIds: ["other-preset"] },
  ]) {
    await scripts.update(hideThoughts.id, { placement: ["user_input"], ...change });
    for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id)]) {
      assert(JSON.stringify(messages).includes("PANTALONE_THOUGHT"));
    }
  }
  await scripts.update(hideThoughts.id, { targetPromptPresetIds: [preset.id], minDepth: 0, maxDepth: 0 });
  await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    characterId: pantalone.id,
    content: "Latest. *DEPTH_ZERO_THOUGHT*",
  });
  const depthPreview = JSON.stringify(await preview(maukie.id));
  const depthLive = JSON.stringify((await generate(maukie.id))[0]);
  for (const text of [depthPreview, depthLive]) {
    assert(!text.includes("DEPTH_ZERO_THOUGHT"), "depth zero is the latest history turn, not an injected instruction");
    assert(text.includes("PANTALONE_THOUGHT"), "older turns keep their thoughts outside the depth range");
  }
  await scripts.update(hideThoughts.id, {
    targetCharacterIds: [],
    targetPromptPresetIds: [],
    minDepth: null,
    maxDepth: null,
  });

  // Prompt-only rules do not rewrite stored history or outgoing character responses.
  const saved = await chats.listMessages(chat.id);
  for (const message of original) {
    assert(message);
    assert.equal(saved.find((row) => row.id === message.id)?.content, message.content);
  }
  assert(saved.some((message) => message.content.includes("SAME_TURN_THOUGHT")));

  // #9425: Others' Public Faces. Each responder gets the other active characters' Public Faces, resolved as
  // their owner. Pantalone's repeats his Appearance line verbatim, which per-responder scoping would strip
  // if the block were added before it.
  const verbatimAppearance = "A portly merchant in a velvet coat, rings on every finger.";
  await characters.update(pantalone.id, {
    extensions: { appearance: verbatimAppearance, publicFace: `${verbatimAppearance}\n{{char}} runs the bank.` },
  });
  await characters.update(maukie.id, { extensions: { publicFace: "MAUKIE_FACE: a cat the whole town feeds." } });
  await characters.update(narrator.id, { extensions: { publicFace: "NARRATOR_FACE" } });
  await chats.patchMetadata(chat.id, { inactiveCharacterIds: [narrator.id] });
  for (const enabled of [false, true]) {
    await chats.patchMetadata(chat.id, { groupPublicFacesEnabled: enabled });
    for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id)]) {
      const text = JSON.stringify(messages);
      assert.equal(text.includes("Pantalone runs the bank."), enabled, "the switch adds the others' Public Faces");
      assert.equal(text.includes(verbatimAppearance), enabled, "scoping does not strip a verbatim Appearance line");
      assert(!text.includes("Maukie runs the bank"), "a Public Face resolves {{char}} as its owner");
      assert(!text.includes("MAUKIE_FACE"), "the responder never gets its own Public Face");
      assert(!text.includes("NARRATOR_FACE"), "inactive characters are left out");
    }
    // Peek picks no responder, so it shows every active character's face, and its note says so.
    const peeked = await peek();
    const peekText = JSON.stringify(peeked.messages);
    for (const face of ["Pantalone runs the bank.", "MAUKIE_FACE"])
      assert.equal(peekText.includes(face), enabled, `Peek shows ${face} with the switch on`);
    assert(!peekText.includes("NARRATOR_FACE"), "Peek leaves out inactive characters");
    assert.equal(peeked.note.includes("Others' Public Faces"), enabled, "Peek's note explains the block");
  }
  assert(JSON.stringify((await generate(pantalone.id))[0]).includes("MAUKIE_FACE"), "each responder sees the others");
  const facesBlock = "What the rest of the scene";
  const hasFacesBlock = (messages: Message[]) => JSON.stringify(messages).includes(facesBlock);

  // A normal send: each character replies in turn and gets the others' Public Faces once, never its own.
  await chats.patchMetadata(chat.id, { groupResponseOrder: "sequential" });
  const turns = await generate(undefined, ["Pantalone speaks.", "Maukie replies."]);
  assert.equal(turns.length, 2);
  for (const [index, [own, other]] of [
    ["Pantalone runs the bank.", "MAUKIE_FACE"],
    ["MAUKIE_FACE", "Pantalone runs the bank."],
  ].entries()) {
    const text = JSON.stringify(turns[index]);
    assert.equal(text.split(other).length - 1, 1, "each turn gets the other's Public Face exactly once");
    assert(!text.includes(own), "and never its own");
  }
  await chats.patchMetadata(chat.id, { groupResponseOrder: "manual" });

  // #10253: a preset's Others' Public Faces marker places the block, here after the history in its own group.
  const castGroup = await presets.createGroup({ presetId: preset.id, name: "Cast group" });
  assert(castGroup);
  const facesMarker = await presets.createSection({
    presetId: preset.id,
    identifier: "faces",
    name: "Faces",
    isMarker: true,
    groupId: castGroup.id,
    markerConfig: { type: "other_public_faces" },
  });
  assert(facesMarker);
  const facesAt = (messages: Message[]) => messages.findIndex((message) => message.content.includes(facesBlock));
  const historyAt = (messages: Message[]) =>
    messages.findIndex((message) => message.content.includes("PERSONA_PUBLIC"));
  const castGroupSent = (messages: Message[]) => /cast[_ ]group/i.test(JSON.stringify(messages));
  const noSlot = (messages: Message[]) => !JSON.stringify(messages).includes("__MARINARA_OTHER_PUBLIC_FACES");
  for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id)]) {
    assert(historyAt(messages) >= 0 && facesAt(messages) > historyAt(messages), "the marker places the block");
    assert(/cast[_ ]group/i.test(messages[facesAt(messages)]!.content), "inside the marker's group");
    assert.equal(JSON.stringify(messages).split(facesBlock).length - 1, 1, "exactly once");
    assert(noSlot(messages));
  }
  const peekPlaced = (await peek()).messages;
  assert(/cast[_ ]group/i.test(peekPlaced[facesAt(peekPlaced)]?.content ?? ""), "Peek follows the marker");
  assert.equal(JSON.stringify(peekPlaced).split(facesBlock).length - 1, 1, "Peek shows the block once");
  assert(noSlot(peekPlaced), "Peek leaves no placeholder");
  // Every responder of a turn fills its own copy of the slot.
  await chats.patchMetadata(chat.id, { groupResponseOrder: "sequential" });
  const slotTurns = await generate(undefined, ["Pantalone speaks.", "Maukie replies."]);
  assert.equal(slotTurns.length, 2);
  for (const [index, other] of ["MAUKIE_FACE", "Pantalone runs the bank."].entries()) {
    const messages = slotTurns[index]!;
    assert(facesAt(messages) > historyAt(messages) && JSON.stringify(messages).includes(other));
    assert(noSlot(messages));
  }
  await chats.patchMetadata(chat.id, { groupResponseOrder: "manual" });
  // A hidden marker leaves the block in its default place, right after the first system message.
  await presets.updateSection(facesMarker.id, { enabled: false });
  for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id)]) {
    const at = facesAt(messages);
    assert(at >= 0 && at < historyAt(messages) && !castGroupSent(messages), "a hidden marker keeps the default place");
  }
  // The default place is after the first system section, not after every leading one: a second system section
  // follows the block. Peek merges system messages before it adds the block, so it needs the default slot for this.
  const scene = await presets.createSection({
    presetId: preset.id,
    identifier: "scene",
    name: "Scene",
    content: "SCENE_RULE",
  });
  assert(scene);
  const order = JSON.parse((await presets.getById(preset.id))!.sectionOrder as string) as string[];
  await presets.reorderSections(preset.id, [order[0]!, scene.id, ...order.slice(1).filter((id) => id !== scene.id)]);
  const defaultPlace = (messages: Message[], label: string) => {
    const text = JSON.stringify(messages);
    const at = text.indexOf(facesBlock);
    assert(text.indexOf("PROMPT_RULE") < at && at < text.indexOf("SCENE_RULE"), `${label}: after the first section`);
    assert(!castGroupSent(messages) && noSlot(messages), `${label}: not in the hidden marker's group`);
  };
  defaultPlace((await generate(maukie.id))[0]!, "a reply");
  defaultPlace((await peek()).messages, "Peek");
  await presets.update(preset.id, { parameters: { maxTokens: 256, maxContext: 32768, singleUserMessage: true } });
  defaultPlace((await peek()).messages, "Peek with Single User Message");
  await presets.update(preset.id, { parameters: { maxTokens: 256, maxContext: 32768, singleUserMessage: false } });
  // With no system section but one placed at a depth in the history, the block follows that one, in Peek too.
  const rules = (await presets.listSections(preset.id)).find((section) => section.identifier === "rules");
  assert(rules);
  await presets.updateSection(rules.id, { role: "user" });
  await presets.updateSection(scene.id, { injectionPosition: "depth", injectionDepth: 0 });
  for (const [label, messages] of [
    ["a reply", (await generate(maukie.id))[0]!],
    ["Peek", (await peek()).messages],
  ] as const) {
    const text = JSON.stringify(messages);
    assert(text.indexOf(facesBlock) > text.indexOf("SCENE_RULE"), `${label}: after a depth system section`);
    assert(noSlot(messages), `${label}: no placeholder`);
  }
  await presets.updateSection(rules.id, { role: "system" });
  await presets.removeSection(scene.id);
  await presets.updateSection(facesMarker.id, { enabled: true });
  // A duplicated marker: only the first one places the block, and the second sends nothing.
  const secondMarker = await presets.createSection({
    presetId: preset.id,
    identifier: "faces-again",
    name: "Faces again",
    isMarker: true,
    markerConfig: { type: "other_public_faces" },
  });
  assert(secondMarker);
  for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id), (await peek()).messages]) {
    assert.equal(JSON.stringify(messages).split(facesBlock).length - 1, 1, "one block for two markers");
    assert(/cast[_ ]group/i.test(messages[facesAt(messages)]!.content), "in the first marker's place");
    assert(noSlot(messages), "the second marker leaves no placeholder");
  }
  await presets.removeSection(secondMarker.id);

  // Peek resolves a face with the preset's own values, as a real reply does.
  await presets.update(preset.id, { variableValues: { presetVar: "PRESET_SET" } });
  await characters.update(maukie.id, { extensions: { publicFace: "MAUKIE_FACE: [{{presetVar}}]" } });
  for (const messages of [(await generate(pantalone.id))[0]!, (await peek()).messages]) {
    assert(JSON.stringify(messages).includes("MAUKIE_FACE: [PRESET_SET]"), "a face uses the preset's values");
  }
  await characters.update(maukie.id, { extensions: { publicFace: "MAUKIE_FACE: a cat the whole town feeds." } });

  // Turns written as the persona never get the block: impersonate (named or not) and a regenerated user message.
  const userTurn = await chats.createMessage({ chatId: chat.id, role: "user", content: "Regenerate me." });
  assert(userTurn);
  for (const messages of [
    (await generate(maukie.id, ["Public."], { impersonate: true }))[0]!,
    (await generate(undefined, ["Public."], { impersonate: true }))[0]!,
    await preview(maukie.id, { impersonate: true }),
    (await generate(undefined, ["Rewritten."], { regenerateMessageId: userTurn.id }))[0]!,
  ]) {
    assert(!hasFacesBlock(messages), "persona-writing turns stay unchanged");
    assert(noSlot(messages) && !castGroupSent(messages), "and their marker sends nothing");
  }

  // Merged mode ignores a switch left on from Individual mode.
  await chats.patchMetadata(chat.id, { groupChatMode: "merged" });
  for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id), (await peek()).messages]) {
    assert(!hasFacesBlock(messages), "Merged mode gets no block");
    assert(noSlot(messages) && !castGroupSent(messages));
  }
  await chats.patchMetadata(chat.id, { groupChatMode: "individual" });

  // A lone active character has nobody else to see, so neither its reply nor Peek gets the block.
  await chats.patchMetadata(chat.id, { inactiveCharacterIds: [narrator.id, pantalone.id] });
  const lonePeek = await peek();
  for (const messages of [(await generate(maukie.id))[0]!, lonePeek.messages]) {
    assert(!hasFacesBlock(messages), "one active character gets no block");
    assert(noSlot(messages) && !castGroupSent(messages));
  }
  assert(!lonePeek.note.includes("Others' Public Faces"), "and Peek adds no note");
  await chats.patchMetadata(chat.id, { inactiveCharacterIds: [narrator.id] });

  // The "none" wrap format names each face, since it has no labels.
  await presets.update(preset.id, { wrapFormat: "none" });
  assert(JSON.stringify(await preview(maukie.id)).includes(`Pantalone: ${verbatimAppearance}`));
  await presets.update(preset.id, { wrapFormat: "xml" });

  // A cast with only blank Public Faces adds nothing, not an empty block.
  for (const id of [pantalone.id, maukie.id]) await characters.update(id, { extensions: { publicFace: "" } });
  const blankPeek = await peek();
  for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id), blankPeek.messages]) {
    assert(!hasFacesBlock(messages), "no Public Faces, no block");
    assert(noSlot(messages) && !castGroupSent(messages), "and no empty group around the marker");
  }
  assert(!blankPeek.note.includes("Others' Public Faces"), "Peek adds no note without a block");
  await chats.patchMetadata(chat.id, { groupPublicFacesEnabled: false, inactiveCharacterIds: [] });
  for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id)]) {
    assert(noSlot(messages) && !castGroupSent(messages), "with the switch off the marker sends nothing");
  }
  await presets.removeSection(facesMarker.id);

  // Merged group and impersonation keep their existing stored-role placement.
  for (const [metadata, extra] of [
    [{ groupChatMode: "merged" }, {}],
    [{ groupChatMode: "individual" }, { impersonate: true }],
  ] as const) {
    await chats.patchMetadata(chat.id, metadata);
    for (const messages of [(await generate(maukie.id, ["Public."], extra))[0]!, await preview(maukie.id, extra)]) {
      const text = JSON.stringify(messages);
      assert(!text.includes("PERSONA_THOUGHT"));
      assert(text.includes("PANTALONE_THOUGHT") && text.includes("MAUKIE_THOUGHT"));
    }
  }
  await chats.update(chat.id, { characterIds: [maukie.id] });
  for (const messages of [(await generate(maukie.id))[0]!, await preview(maukie.id)]) {
    const text = JSON.stringify(messages);
    assert(!text.includes("PERSONA_THOUGHT"));
    assert(text.includes("PANTALONE_THOUGHT") && text.includes("MAUKIE_THOUGHT"));
  }
  console.log(
    "Group prompt regex passed: recipient placement, narrator exclusion, same-turn replies, preview parity, one pass and transcript preservation.",
  );
} finally {
  await app.close();
  provider.closeAllConnections();
  await new Promise<void>((done) => provider.close(() => done()));
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
