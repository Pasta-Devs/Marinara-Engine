// Lorebook Outlets in a Conversation chat, through the real generate and dry-run routes on a fresh database (#10934):
// - the Conversation prompt's {{outlet::name}} gets the active Outlet entries, sent to the model and shown in the dry run;
// - an Outlet the prompt never places joins the Lore block instead of being lost;
// - in an Individual group each responder's prompt gets its own Outlet entries, not another character's;
// - Peek shows the filled Outlet, both the saved prompt and Show current context;
// - no placeholder or raw Outlet macro reaches the model.
// The same routes also show that Peek, the dry run and the reply pick the same text from other chats (#12153).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("conversation-outlets-route");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { promptPresets } = await import("../../../packages/server/src/db/schema/index.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { personaWriteFromEncoded } =
  await import("../../../packages/server/src/services/personas/persona-card-storage.js");
const { characterDataSchema, createLorebookEntrySchema, createLorebookSchema } =
  await import("../../../packages/shared/dist/index.js");

type PromptMessage = { role: string; content: unknown };
const requests: PromptMessage[][] = [];
const provider = await startFakeProvider(async (_request, response, raw) => {
  const body = JSON.parse(raw || "{}");
  const index = requests.push(body.messages ?? []) - 1;
  writeEventStream(response, [
    { choices: [{ index: 0, delta: { content: `Reply ${index}.` }, finish_reason: "stop" }] },
    "[DONE]",
  ]);
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });

const PROMPT = "CHAT_RULES for {{user}}.\n- {{outlet::persona_extras}}\nEND_RULES";
const text = (message: PromptMessage) =>
  typeof message.content === "string" ? message.content : JSON.stringify(message.content);
const joined = (messages: PromptMessage[]) => messages.map(text).join("\n");
const assertNoOutletLeft = (messages: PromptMessage[]) => {
  assert.doesNotMatch(joined(messages), /__MARINARA_OUTLET_|\{\{\s*outlet::/u, joined(messages));
};

try {
  const connection = await createConnectionsStorage(db).create({
    name: "Outlet fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 8192,
  });
  assert(connection);
  const characters = createCharactersStorage(db);
  const character = (name: string) =>
    characters.create(
      characterDataSchema.parse({
        name,
        description: `${name.toUpperCase()}_DESC`,
        extensions: { conversationStatusOverride: { status: "online", createdAt: new Date().toISOString() } },
      }),
    );
  const lorebooks = createLorebooksStorage(db);
  const lorebookFor = async (ownerId: string, entries: Array<Record<string, unknown>>) => {
    const book = await lorebooks.create(
      createLorebookSchema.parse({ name: `Book ${ownerId}`, characterIds: [ownerId] }),
    );
    assert(book);
    for (const entry of entries) {
      await lorebooks.createEntry(
        createLorebookEntrySchema.parse({ lorebookId: book.id, keys: [], constant: true, ...entry }),
      );
    }
  };
  const conversation = async (characterIds: string[], meta: Record<string, unknown> = {}) => {
    const chat = await chats.create({
      name: "Outlets",
      mode: "conversation",
      characterIds,
      connectionId: connection.id,
    });
    assert(chat);
    await chats.patchMetadata(chat.id, {
      enableAgents: false,
      enableTools: false,
      enableMemoryRecall: false,
      customSystemPrompt: PROMPT,
      ...meta,
    });
    return chat.id;
  };
  const send = async (chatId: string, extra: Record<string, unknown> = {}) => {
    requests.length = 0;
    const result = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId, userMessage: "Hello there.", streaming: true, ...extra },
    });
    assert.equal(result.statusCode, 200, result.body);
    assert(!result.body.includes('"type":"error"'), result.body);
    return [...requests];
  };

  // ── One character ────────────────────────────────────────────────────────────
  const mari = await character("Mari");
  assert(mari);
  await lorebookFor(mari.id, [
    { name: "World", content: "WORLD_LORE", position: 0 },
    { name: "Placed", content: "OUTLET_PLACED", position: 7, outletName: "persona_extras" },
    { name: "Unplaced", content: "OUTLET_UNPLACED", position: 7, outletName: "dream_log" },
  ]);
  const solo = await conversation([mari.id]);

  const [sent] = await send(solo);
  assert(sent, "the model got a request");
  const system = text(sent[0]!);
  assert.match(system, /CHAT_RULES[\s\S]*- OUTLET_PLACED\nEND_RULES/u, "the Outlet is filled where the prompt puts it");
  const lore = joined(sent).match(/<lore>([\s\S]*?)<\/lore>/u)?.[1];
  assert(lore?.includes("WORLD_LORE"), joined(sent));
  assert.match(lore, /OUTLET_UNPLACED/u, "an Outlet the prompt never places joins the Lore block");
  assert.equal(joined(sent).match(/OUTLET_PLACED/gu)?.length, 1, "a placed Outlet appears once");
  assert.doesNotMatch(lore, /OUTLET_PLACED/u, "a placed Outlet is not added to the Lore block too");
  assertNoOutletLeft(sent);
  // Peek shows the prompt saved with the reply.
  const peek = await app.inject({ method: "POST", url: `/api/chats/${solo}/peek-prompt`, payload: {} });
  assert.equal(peek.statusCode, 200, peek.body);
  assert.equal(peek.json().source, "cached", peek.body);
  const peekMessages = peek.json().messages as PromptMessage[];
  assert.match(joined(peekMessages), /- OUTLET_PLACED\nEND_RULES/u, "Peek shows the filled Outlet");
  assertNoOutletLeft(peekMessages);
  // Peek's Show current context builds the prompt again without sending it.
  const current = await app.inject({
    method: "POST",
    url: `/api/chats/${solo}/peek-prompt`,
    payload: { current: true },
  });
  assert.equal(current.statusCode, 200, current.body);
  assert.equal(current.json().source, "live_preview", current.body);
  const currentMessages = current.json().messages as PromptMessage[];
  assert.match(joined(currentMessages), /- OUTLET_PLACED\nEND_RULES/u, "Show current context fills the Outlet");
  assert.match(joined(currentMessages), /WORLD_LORE[\s\S]*OUTLET_UNPLACED/u, "and shows the Lore block");
  assert.equal(joined(currentMessages).match(/OUTLET_PLACED/gu)?.length, 1);
  assertNoOutletLeft(currentMessages);

  const preview = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: solo, returnPrompt: true, injectLorebook: true },
  });
  assert.equal(preview.statusCode, 200, preview.body);
  const previewMessages = preview.json().prompt.messages as PromptMessage[];
  assert.match(joined(previewMessages), /CHAT_RULES[\s\S]*- OUTLET_PLACED\nEND_RULES/u, "the dry run fills it too");
  assert.match(joined(previewMessages), /OUTLET_UNPLACED/u);
  assertNoOutletLeft(previewMessages);
  const previewWithoutLore = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: solo, returnPrompt: true },
  });
  assert.equal(previewWithoutLore.statusCode, 200, previewWithoutLore.body);
  assertNoOutletLeft(previewWithoutLore.json().prompt.messages as PromptMessage[]);
  // The extension preview (promptParts) runs its own lorebook step.
  const parts = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: solo, returnPrompt: true, promptParts: { includeLorebook: true, includeHistory: true } },
  });
  assert.equal(parts.statusCode, 200, parts.body);
  const partsMessages = parts.json().prompt.messages as PromptMessage[];
  assert.match(joined(partsMessages), /- OUTLET_PLACED\nEND_RULES/u, "the promptParts preview fills it too");
  assert.match(joined(partsMessages), /OUTLET_UNPLACED/u, "and puts the unplaced Outlet in its Lore block");
  assertNoOutletLeft(partsMessages);

  // An Outlet the prompt reaches through {{persona}} is filled there and not added to Lore as well.
  const persona = await characters.createPersona(
    personaWriteFromEncoded({ name: "Pat", description: "PERSONA_LIKES {{outlet::persona_extras}}" }),
  );
  assert(persona);
  const personaChat = await chats.create({
    name: "Persona outlet",
    mode: "conversation",
    characterIds: [mari.id],
    connectionId: connection.id,
    personaId: persona.id,
  });
  assert(personaChat);
  await chats.patchMetadata(personaChat.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    customSystemPrompt: "CHAT_RULES\n{{persona}}\nEND_RULES",
  });
  const personaParts = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: {
      chatId: personaChat.id,
      returnPrompt: true,
      promptParts: { includeLorebook: true, includeHistory: true },
    },
  });
  assert.equal(personaParts.statusCode, 200, personaParts.body);
  const personaPartsText = joined(personaParts.json().prompt.messages as PromptMessage[]);
  assert.match(personaPartsText, /PERSONA_LIKES OUTLET_PLACED/u, personaPartsText);
  assert.equal(personaPartsText.match(/OUTLET_PLACED/gu)?.length, 1, "the promptParts preview does not double it");
  const [personaSent] = await send(personaChat.id);
  assert(personaSent);
  assert.match(joined(personaSent), /PERSONA_LIKES OUTLET_PLACED/u);
  assert.equal(joined(personaSent).match(/OUTLET_PLACED/gu)?.length, 1, "a reply does not double it");

  // An Outlet inside {{#if lorebook}} is filled when that block is decoded, after the scan, and not moved into Lore.
  const conditional = await conversation([mari.id], {
    customSystemPrompt: "CHAT_RULES\n{{#if lorebook}}LORE_ON\n- {{outlet::persona_extras}}{{/if}}\nEND_RULES",
  });
  const [conditionalSent] = await send(conditional);
  assert(conditionalSent);
  assert.match(joined(conditionalSent), /LORE_ON\n- OUTLET_PLACED/u, joined(conditionalSent));
  assert.equal(joined(conditionalSent).match(/OUTLET_PLACED/gu)?.length, 1, "the Outlet appears once");
  assertNoOutletLeft(conditionalSent);

  // An {{#if}} that tests an Outlet is decided on the scanned text; a {{setvar}} saves the text, not a placeholder.
  const gated = await conversation([mari.id], {
    customSystemPrompt:
      "CHAT_RULES\n{{#if {{outlet::missing}}}}GATED_YES{{else}}GATED_NO{{/if}}\n{{#if {{outlet::persona_extras}}}}HAS_EXTRAS{{/if}}\n{{setvar::saved::{{outlet::persona_extras}}}}{{#if outlet::persona_extras == getvar::saved}}SAVED_MATCH{{else}}SAVED_MISMATCH{{/if}}\nEND_RULES",
  });
  const [gatedSent] = await send(gated);
  assert(gatedSent);
  assert.match(joined(gatedSent), /GATED_NO\nHAS_EXTRAS\nSAVED_MATCH\n/u, joined(gatedSent));
  assert.doesNotMatch(joined(gatedSent), /GATED_YES/u, "an inactive Outlet takes the {{else}} branch");
  assertNoOutletLeft(gatedSent);
  const gatedChat = await chats.getById(gated);
  const gatedMeta = typeof gatedChat?.metadata === "string" ? JSON.parse(gatedChat.metadata) : gatedChat?.metadata;
  assert.equal(gatedMeta?.macroVariables?.saved, "OUTLET_PLACED", JSON.stringify(gatedMeta?.macroVariables));
  // The next request reads the saved text, not an old request's placeholder.
  await chats.patchMetadata(gated, { customSystemPrompt: "CHAT_RULES\nSAVED=[{{getvar::saved}}]\nEND_RULES" });
  const [rereadSent] = await send(gated);
  assert(rereadSent);
  assert.match(joined(rereadSent), /SAVED=\[OUTLET_PLACED\]/u, joined(rereadSent));
  assertNoOutletLeft(rereadSent);
  await chats.patchMetadata(gated, {
    customSystemPrompt: gatedMeta.customSystemPrompt,
  });
  for (const payload of [{ current: true }]) {
    const gatedPeek = await app.inject({ method: "POST", url: `/api/chats/${gated}/peek-prompt`, payload });
    assert.equal(gatedPeek.statusCode, 200, gatedPeek.body);
    assert.match(
      joined(gatedPeek.json().messages),
      /GATED_NO\nHAS_EXTRAS\nSAVED_MATCH/u,
      "Show current context decides it the same way",
    );
  }
  const gatedPreview = await app.inject({
    method: "POST",
    url: "/api/generate/dryRun",
    payload: { chatId: gated, returnPrompt: true, injectLorebook: true },
  });
  assert.equal(gatedPreview.statusCode, 200, gatedPreview.body);
  assert.match(
    joined(gatedPreview.json().prompt.messages),
    /GATED_NO\nHAS_EXTRAS\nSAVED_MATCH/u,
    "and so does the dry run",
  );
  assertNoOutletLeft(gatedPreview.json().prompt.messages);

  // Show current context counts a depth entry from the chat messages, not the instructions and Lore.
  const eve = await character("Eve");
  assert(eve);
  await lorebookFor(eve.id, [
    { name: "Eve world", content: "EVE_WORLD", position: 0 },
    { name: "Eve deep", content: "EVE_DEPTH", position: 2, depth: 3 },
  ]);
  const deep = await conversation([eve.id]);
  await send(deep);
  const deepPeek = await app.inject({
    method: "POST",
    url: `/api/chats/${deep}/peek-prompt`,
    payload: { current: true },
  });
  assert.equal(deepPeek.statusCode, 200, deepPeek.body);
  const deepText = joined(deepPeek.json().messages as PromptMessage[]);
  assert(deepText.indexOf("EVE_DEPTH") > deepText.indexOf("EVE_WORLD"), deepText);
  assert(deepText.indexOf("EVE_WORLD") > deepText.indexOf("END_RULES"), deepText);

  // ── Individual group: each responder's own Outlet ───────────────────────────
  const cara = await character("Cara");
  const dov = await character("Dov");
  assert(cara && dov);
  await lorebookFor(cara.id, [{ name: "Cara", content: "CARA_OUTLET", position: 7, outletName: "persona_extras" }]);
  await lorebookFor(dov.id, [{ name: "Dov", content: "DOV_OUTLET", position: 7, outletName: "persona_extras" }]);
  const group = await conversation([cara.id, dov.id], {
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
  });
  const groupRequests = await send(group);
  assert.equal(groupRequests.length, 2, "both characters answer");
  const [caraPrompt, dovPrompt] = groupRequests.map(joined);
  assert.match(caraPrompt!, /- CARA_OUTLET\nEND_RULES/u);
  assert.doesNotMatch(caraPrompt!, /DOV_OUTLET/u, "a responder never gets another character's Outlet entry");
  assert.match(dovPrompt!, /- DOV_OUTLET\nEND_RULES/u);
  assert.doesNotMatch(dovPrompt!, /CARA_OUTLET/u);
  for (const request of groupRequests) assertNoOutletLeft(request);
  // One member asked for by name scans once before the prompt is built, not per responder.
  const targeted = await send(group, { forCharacterId: dov.id });
  assert.equal(targeted.length, 1, "only the asked-for character answers");
  assert.match(joined(targeted[0]!), /- DOV_OUTLET\nEND_RULES/u);
  assert.doesNotMatch(joined(targeted[0]!), /CARA_OUTLET/u, "another member's Outlet entry stays out");
  assertNoOutletLeft(targeted[0]!);

  // The same {{#if lorebook}} block in an Individual group is decoded per responder.
  const conditionalGroup = await conversation([cara.id, dov.id], {
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
    customSystemPrompt:
      "CHAT_RULES\n{{#if lorebook}}LORE_ON\n{{/if}}- {{outlet::persona_extras}}\n{{#if lorebook}}- {{outlet::persona_extras}}{{/if}}\nEND_RULES",
  });
  await lorebookFor(cara.id, [{ name: "Cara world", content: "CARA_WORLD", position: 0 }]);
  const conditionalRequests = await send(conditionalGroup);
  assert.equal(conditionalRequests.length, 2);
  // Only Cara has lore, so only her {{#if lorebook}} block is kept (the template takes over where Lore goes).
  const caraConditional = conditionalRequests.map(joined).find((prompt) => /CARA_OUTLET/u.test(prompt));
  const dovConditional = conditionalRequests.map(joined).find((prompt) => /DOV_OUTLET/u.test(prompt));
  assert(caraConditional && dovConditional, conditionalRequests.map(joined).join("\n=====\n"));
  assert.match(caraConditional, /LORE_ON\n- CARA_OUTLET\n- CARA_OUTLET\nEND_RULES/u, "in and out of her block");
  assert.doesNotMatch(caraConditional, /DOV_OUTLET/u);
  assert.match(dovConditional, /CHAT_RULES\n- DOV_OUTLET\n+END_RULES/u, "his block is dropped, his own line kept");
  assert.doesNotMatch(dovConditional, /CARA_OUTLET|LORE_ON/u);
  for (const request of conditionalRequests) assertNoOutletLeft(request);

  // An {{#if}} that tests an Outlet is decided per responder, on that responder's scan.
  const gatedGroup = await conversation([cara.id, dov.id], {
    groupChatMode: "individual",
    groupResponseOrder: "sequential",
    customSystemPrompt:
      'CHAT_RULES\n{{#if {{outlet::persona_extras}} contains "CARA"}}IS_CARA{{else}}NOT_CARA{{/if}}\n{{#if {{outlet::missing}}}}NO{{else}}IN_{{char}}:{{description}}{{/if}}|OUT_{{char}}\nEND_RULES',
  });
  const gatedRequests = (await send(gatedGroup)).map(joined);
  assert.equal(gatedRequests.length, 2);
  assert.equal(gatedRequests.filter((prompt) => /IS_CARA/u.test(prompt)).length, 1, gatedRequests.join("\n====\n"));
  assert.equal(gatedRequests.filter((prompt) => /NOT_CARA/u.test(prompt)).length, 1, gatedRequests.join("\n====\n"));
  for (const prompt of gatedRequests) assert.doesNotMatch(prompt, /__MARINARA_OUTLET_|MARINARA_DEFERRED/u, prompt);
  // A decoded branch names the responder, not the shared context's character.
  for (const [prompt, own] of gatedRequests.map((prompt) => [prompt, /IS_CARA/u.test(prompt) ? "Cara" : "Dov"])) {
    assert.match(prompt!, new RegExp(`IN_${own}:${own.toUpperCase()}_DESC\\|OUT_${own}`, "u"), prompt);
  }

  // ── Text from other chats: a linked Roleplay and Mari's other Conversation ───
  // Max tokens is as large as the window by default here, and the older preset's own Context size is one a reply
  // never uses: neither takes the text away. Where the window is too small for all of it, Peek and the dry run show the reply's
  // choice.
  const line = (label: string, index: number) => `${label}-${index} ${"The harbor lights go out. ".repeat(24)}`.trim();
  const linesOf = async (name: string, mode: "roleplay" | "conversation", label: string) => {
    const created = await chats.create({ name, mode, characterIds: [mari.id], connectionId: connection.id });
    assert(created);
    // Written a minute ago: awareness reads up to now, and messages saved in a burst get times just ahead of it.
    for (let index = 0; index < 12; index++)
      await chats.createMessage(
        { chatId: created.id, role: "user", characterId: null, content: line(label, index) },
        { createdAt: new Date(Date.now() - 60_000 + index).toISOString() },
      );
    return created.id;
  };
  const story = await linesOf("Harbor", "roleplay", "STORY");
  await linesOf("Mari's DM", "conversation", "OTHER");
  const smallPreset = await createPromptsStorage(db).create({ name: "Small" });
  assert(smallPreset);
  // Saving a preset drops its Context size, but one saved before that still has it.
  await db
    .update(promptPresets)
    .set({ parameters: JSON.stringify({ maxContext: 2048 }) })
    .where(eq(promptPresets.id, smallPreset.id));
  const picked = async (maxContext: number) => {
    await createConnectionsStorage(db).update(connection.id, { maxContext });
    const chatId = await conversation([mari.id]);
    await chats.update(chatId, { promptPresetId: smallPreset.id });
    await chats.connectChats(chatId, story);
    await chats.createMessage({ chatId, role: "user", characterId: null, content: "Hello there." });
    const post = async (url: string, payload: Record<string, unknown>) => {
      const result = await app.inject({ method: "POST", url, payload });
      assert.equal(result.statusCode, 200, result.body);
      return result.json();
    };
    const prompts = {
      peek: (await post(`/api/chats/${chatId}/peek-prompt`, { current: true })).messages,
      dryRun: (await post("/api/generate/dryRun", { chatId, returnPrompt: true })).prompt.messages,
      reply: (await send(chatId, { userMessage: null }))[0]!,
    };
    return Object.fromEntries(
      Object.entries(prompts).map(([name, messages]) => [
        name,
        ["STORY", "OTHER"].flatMap((label) =>
          Array.from({ length: 12 }, (_, index) => line(label, index)).filter((part) =>
            joined(messages).includes(part),
          ),
        ),
      ]),
    ) as Record<keyof typeof prompts, string[]>;
  };
  const roomy = await picked(32_768);
  assert.equal(roomy.reply.length, 24, "a window with room gets every line whole");
  const tight = await picked(8192);
  assert(tight.reply.length > 4 && tight.reply.length < 24, `a small window gets the newest: ${tight.reply.length}`);
  assert(tight.reply.includes(line("STORY", 11)) && tight.reply.includes(line("OTHER", 11)));
  for (const choice of [roomy, tight]) {
    assert.deepEqual(choice.peek, choice.reply, "Peek shows what the reply gets");
    assert.deepEqual(choice.dryRun, choice.reply, "so does the dry run");
  }

  console.log("Conversation outlets route regression passed.");
} finally {
  await app.close();
  await provider.close();
  await store.remove();
}
