// Active Context lists the Chat Summary entries the latest Roleplay reply used, and why (#11136).
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startFakeProvider } from "../fixtures/fake-provider.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-summary-active-context-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { resolveRoleplayChatSummaryForPrompt, resolveRoleplayChatSummaryPromptSource } =
  await import("../../../packages/server/src/services/generation/roleplay-summary-retrieval.js");
const { summaryPicksReaching } =
  await import("../../../packages/server/src/services/chat-summary/summary-active-context.js");
const { characterDataSchema, createChatSummaryEntry, createLegacyChatSummaryEntry } =
  await import("../../../packages/shared/dist/index.js");

type Pick = { id: string; reason: string; score?: number };
type ActiveContext = {
  status: string;
  entries: Array<{
    id: string;
    reason: string;
    score?: number;
    tokens: number;
    range: { start: number; end: number } | null;
    privateNotes: Array<{ characterIds: string[]; text: string }>;
  }>;
  totalTokens: number;
  enabledCount: number;
};

const entry = (id: string, content: string, rest: Record<string, unknown> = {}) =>
  createChatSummaryEntry({ id, title: id, content, enabled: true, ...rest });

// --- Selection: every branch says why each entry went in; the prompt text is what it always was ---
{
  const old = entry("old", "The dragon sleeps under the hill.", { rangeStartIndex: 1, rangeEndIndex: 2 });
  const middle = entry("middle", "They planted a garden.", { rangeStartIndex: 3, rangeEndIndex: 4 });
  const recent = entry("recent", "The ship left port.", { rangeStartIndex: 5, rangeEndIndex: 6 });
  const off = entry("off", "Turned off.", { enabled: false, rangeStartIndex: 7, rangeEndIndex: 8 });
  const summaryEntries = [old, middle, recent, off];
  const messages = [{ role: "user", content: "Where is the dragon?" }];
  // A query about the dragon points the same way as the dragon summary; everything else points elsewhere.
  const embeddingSource = {
    spaceId: "fake-space",
    cacheIdentity: "fake-cache",
    label: "fake",
    model: "fake",
    async embed(texts: string[]) {
      return texts.map((text) =>
        /dragon/iu.test(text) ? [1, 0, 0] : /garden|ship/iu.test(text) ? [0, 1, 0] : [0, 0, 1],
      );
    },
  };
  const select = async (meta: Record<string, unknown>, extra: Record<string, unknown> = {}) => {
    const args = {
      chatMode: "roleplay",
      chatMetadata: { summaryEntries, ...meta },
      messages,
      vectorizerAvailable: true,
      embeddingOptions: { embeddingSource },
      ...extra,
    };
    const source = await resolveRoleplayChatSummaryPromptSource({ ...args, includeHeaders: false });
    // Recording the picks changes nothing about the text the prompt gets.
    assert.equal(source.text, await resolveRoleplayChatSummaryForPrompt(args));
    return source.picks as Pick[];
  };

  assert.deepEqual(
    await select({}),
    [
      { id: "old", reason: "always" },
      { id: "middle", reason: "always" },
      { id: "recent", reason: "always" },
    ],
    "retrieval off: every enabled entry, always",
  );
  assert.deepEqual(
    (await select({}, { excludeMessageIds: ["m-swiped"] })).map((pick) => pick.id),
    ["old", "middle", "recent"],
  );
  const covered = entry("covered", "Covers the swiped reply.", { messageIds: ["m-swiped"] });
  assert.deepEqual(
    (await select({ summaryEntries: [...summaryEntries, covered] }, { excludeMessageIds: ["m-swiped"] })).map(
      (pick) => pick.id,
    ),
    ["old", "middle", "recent"],
    "a regenerate leaves out the entry covering the replaced reply",
  );

  const semantic = { semanticSummaryRetrievalEnabled: true, semanticSummaryRecentCount: 1 };
  const picks = await select(semantic);
  assert.deepEqual(
    picks.map(({ id, reason }) => ({ id, reason })),
    [
      { id: "old", reason: "recalled" },
      { id: "recent", reason: "recent" },
    ],
    "retrieval on: the newest kept as recent, the relevant older one recalled",
  );
  assert(typeof picks[0]!.score === "number" && picks[0]!.score > 0.9, `recalled score: ${picks[0]!.score}`);
  assert.equal(picks[1]!.score, undefined, "a recent entry has no score");

  assert.deepEqual(
    await select({ ...semantic, semanticSummaryOlderCount: 0 }),
    [{ id: "recent", reason: "recent" }],
    "no older ones asked for: the newest only",
  );
  assert.deepEqual(
    (await select({ ...semantic, semanticSummaryRecentCount: 5 })).map((pick) => pick.reason),
    ["recent", "recent", "recent"],
    "fewer entries than the recent count: every one is recent",
  );
  assert.deepEqual(
    (await select(semantic, { vectorizerAvailable: false })).map((pick) => pick.reason),
    ["always", "always", "always"],
    "retrieval can't choose without a vectorizer: every eligible entry",
  );
  const failing = {
    ...embeddingSource,
    cacheIdentity: "failing",
    embed: async () => Promise.reject(new Error("down")),
  };
  assert.deepEqual(
    (await select(semantic, { embeddingOptions: { embeddingSource: failing } })).map((pick) => pick.reason),
    ["always", "always", "always"],
    "an embedding failure keeps every eligible entry",
  );
  assert.deepEqual(
    (
      await resolveRoleplayChatSummaryPromptSource({
        chatMode: "conversation",
        chatMetadata: { summaryEntries },
        messages,
        vectorizerAvailable: false,
        includeHeaders: false,
      })
    ).picks,
    [],
    "not Roleplay: nothing recorded",
  );
  // A chat with only the old single-string summary sends that text, listed as the entry the panel shows for it.
  assert.deepEqual(
    await select({ summaryEntries: [], summary: "The old summary." }),
    [{ id: createLegacyChatSummaryEntry("The old summary.")!.id, reason: "always" }],
    "the old single-string summary is one always-sent entry",
  );
}

// --- A reply keeps only the entries whose text reached its readers ---
{
  const note = (characterIds: string[], text: string) => ({ characterIds, text });
  const shared = entry("shared", "Everyone saw the storm.");
  const notesOnly = entry("notes-only", "", { privateNotes: [note(["maukie"], "Maukie hid the key.")] });
  const byId = new Map([shared, notesOnly].map((item) => [item.id, item]));
  const picks = [
    { id: "shared", reason: "always" },
    { id: "notes-only", reason: "always" },
    { id: "deleted-since", reason: "always" },
  ];
  const kept = (readers: string[] | null) => summaryPicksReaching(picks, byId, readers).map((pick: Pick) => pick.id);
  assert.deepEqual(
    kept(["pantalone"]),
    ["shared", "deleted-since"],
    "a notes-only entry no note of reached is left out",
  );
  assert.deepEqual(kept(["maukie"]), ["shared", "notes-only", "deleted-since"]);
  assert.deepEqual(kept(["pantalone", "maukie"]), ["shared", "notes-only", "deleted-since"], "a merged turn");
  assert.deepEqual(kept(null), ["shared", "notes-only", "deleted-since"], "no known readers keeps every pick");
}

// --- A reply records its picks; the route lists them, newest information from the live entries ---
const replies: unknown[] = [];
const provider = await startFakeProvider(async (_request, response, raw) => {
  const body = JSON.parse(raw);
  replies.push(body.messages);
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: "A reply." } }] })}\n\n`);
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});
const db = await getDB();
const chats = createChatsStorage(db);
const app = Fastify();
app.decorate("db", db);
app.decorate("activeGenerations", new Map());
await app.register(generateRoutes, { prefix: "/api/generate" });
await app.register(chatsRoutes, { prefix: "/api/chats" });

try {
  const connection = await createConnectionsStorage(db).create({
    name: "Active context fixture",
    provider: "custom",
    baseUrl: `${provider.origin}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 131072,
    maxTokensOverride: 256,
  });
  assert(connection);
  const alice = await createCharactersStorage(db).create(characterDataSchema.parse({ name: "Alice" }));
  assert(alice);
  const presets = createPromptsStorage(db);
  const preset = await presets.create({ name: "Fixture", parameters: { maxTokens: 256 }, wrapFormat: "xml" });
  assert(preset);
  await presets.createSection({ presetId: preset.id, identifier: "rules", name: "Rules", content: "Be {{char}}." });
  await presets.createSection({
    presetId: preset.id,
    identifier: "history",
    name: "Chat History",
    isMarker: true,
    markerConfig: { type: "chat_history" },
  });
  const chat = await chats.create({
    name: "Active context",
    mode: "roleplay",
    characterIds: [alice.id],
    connectionId: connection.id,
    promptPresetId: preset.id,
  });
  assert(chat);
  const ids: string[] = [];
  for (let index = 1; index <= 4; index++) {
    const message = await chats.createMessage({
      chatId: chat.id,
      role: index % 2 ? "user" : "assistant",
      characterId: index % 2 ? null : alice.id,
      content: `Seed ${index}.`,
    });
    assert(message);
    ids.push(message.id);
  }
  const first = entry("first", "Alice met the Captain.", { messageIds: ids.slice(0, 2) });
  const second = entry("second", "They found the map.", {
    messageIds: ids.slice(2, 4),
    privateNotes: [{ characterIds: [alice.id], text: "Alice hid the key." }],
  });
  const disabled = entry("disabled", "Not sent.", { enabled: false });
  await chats.patchMetadata(chat.id, {
    enableAgents: false,
    enableTools: false,
    enableMemoryRecall: false,
    summaryEntries: [first, second, disabled],
  });

  const active = async (chatId = chat.id) => {
    const response = await app.inject({ method: "GET", url: `/api/chats/${chatId}/summaries/active` });
    assert.equal(response.statusCode, 200, response.body);
    return response.json() as ActiveContext;
  };
  const latestReplyExtra = async () => {
    const messages = await chats.listMessages(chat.id);
    const reply = [...messages].reverse().find((message) => message.role === "assistant");
    return JSON.parse(String(reply?.extra ?? "{}")) as Record<string, unknown>;
  };

  await chats.createMessage({ chatId: chat.id, role: "user", characterId: null, content: "Turn." });
  const generated = await app.inject({ method: "POST", url: "/api/generate/", payload: { chatId: chat.id } });
  assert.equal(generated.statusCode, 200, generated.body);
  assert(!generated.body.includes('"type":"error"'), generated.body);
  const prompt = JSON.stringify(replies.at(-1));
  assert(prompt.includes("Alice met the Captain.") && prompt.includes("They found the map."), "both were sent");
  assert.deepEqual(
    (await latestReplyExtra()).chatSummaryScan,
    {
      entries: [
        { id: "first", reason: "always" },
        { id: "second", reason: "always" },
      ],
    },
    "the reply saves ids and reasons only",
  );

  const recorded = await active();
  assert.equal(recorded.status, "recorded");
  assert.deepEqual(
    recorded.entries.map((row) => [row.id, row.reason]),
    [
      ["first", "always"],
      ["second", "always"],
    ],
  );
  assert.deepEqual(recorded.entries[0]!.range, { start: 1, end: 2 });
  assert.deepEqual(recorded.entries[1]!.privateNotes, [{ characterIds: [alice.id], text: "Alice hid the key." }]);
  assert(recorded.entries.every((row) => row.tokens > 0));
  assert.equal(recorded.totalTokens, recorded.entries[0]!.tokens + recorded.entries[1]!.tokens);
  assert.equal(recorded.enabledCount, 2);

  // Recalled (older) rows come above recent ones; an entry deleted since drops out.
  await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    characterId: alice.id,
    content: "Later reply.",
    extra: {
      chatSummaryScan: {
        entries: [
          { id: "second", reason: "recent" },
          { id: "first", reason: "recalled", score: 0.42 },
          { id: "gone", reason: "recalled", score: 0.9 },
        ],
      },
    },
  });
  const ordered = await active();
  assert.deepEqual(
    ordered.entries.map((row) => [row.id, row.reason, row.score]),
    [
      ["first", "recalled", 0.42],
      ["second", "recent", undefined],
    ],
  );

  // A reply that used none says so; one from before this feature gets an estimate.
  const reply = async (extra: Record<string, unknown> = {}) =>
    chats.createMessage({ chatId: chat.id, role: "assistant", characterId: alice.id, content: "Reply.", extra });
  await reply({ chatSummaryScan: { entries: [] } });
  assert.deepEqual(await active(), { status: "recorded", entries: [], totalTokens: 0, enabledCount: 2 });
  await reply();
  const estimate = await active();
  assert.equal(estimate.status, "estimate");
  assert.deepEqual(
    estimate.entries.map((row) => [row.id, row.reason]),
    [
      ["first", "always"],
      ["second", "always"],
    ],
  );
  await chats.patchMetadata(chat.id, { semanticSummaryRetrievalEnabled: true, semanticSummaryRecentCount: 1 });
  assert.deepEqual(
    (await active()).entries.map((row) => [row.id, row.reason]),
    [["second", "recent"]],
    "with Semantic retrieval the estimate lists the newest ones only",
  );
  await reply({ chatSummaryScan: { entries: [{ id: "renamed-by-import", reason: "always" }] } });
  assert.equal((await active()).status, "estimate", "a list naming no live entry falls back to the estimate");

  // Advanced Memory keeps the enabled entries as its own summaries: no rows, just how many it manages.
  await chats.patchMetadata(chat.id, { advancedMemory: { enabled: true } });
  assert.deepEqual(await active(), { status: "advanced-memory", entries: [], totalTokens: 0, enabledCount: 2 });

  // Neither a reply under Advanced Memory nor an impersonated user turn saves a list.
  const newMessagesAfter = async (generate: Record<string, unknown>) => {
    const before = (await chats.listMessages(chat.id)).length;
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, ...generate },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert(!response.body.includes('"type":"error"'), response.body);
    const added = (await chats.listMessages(chat.id)).slice(before);
    assert(added.length > 0, "the run saved a message");
    return added.map((message) => JSON.parse(String(message.extra ?? "{}")) as Record<string, unknown>);
  };
  await chats.createMessage({
    chatId: chat.id,
    role: "user",
    characterId: null,
    content: "Turn under Advanced Memory.",
  });
  for (const extra of await newMessagesAfter({})) {
    assert.equal(extra.chatSummaryScan, undefined, "a reply under Advanced Memory saves no list");
  }
  await chats.patchMetadata(chat.id, { advancedMemory: { enabled: false } });
  for (const extra of await newMessagesAfter({ impersonate: true })) {
    assert.equal(extra.chatSummaryScan, undefined, "an impersonated turn saves no list");
  }

  // The old single-string summary counts and joins like the panel's entry for it.
  const legacy = await chats.create({ name: "Legacy", mode: "roleplay", characterIds: [] });
  assert(legacy);
  await chats.patchMetadata(legacy.id, { summary: "The old summary." });
  const legacyId = createLegacyChatSummaryEntry("The old summary.")!.id;
  await chats.createMessage({
    chatId: legacy.id,
    role: "assistant",
    characterId: null,
    content: "Reply.",
    extra: { chatSummaryScan: { entries: [{ id: legacyId, reason: "always" }] } },
  });
  const legacyActive = await active(legacy.id);
  assert.deepEqual(
    [legacyActive.status, legacyActive.enabledCount, legacyActive.entries.map((row) => row.id)],
    ["recorded", 1, [legacyId]],
  );

  const conversation = await chats.create({ name: "Conversation", mode: "conversation", characterIds: [] });
  assert(conversation);
  assert.equal((await active(conversation.id)).status, "none");
  assert.equal((await app.inject({ method: "GET", url: "/api/chats/missing/summaries/active" })).statusCode, 404);
} finally {
  await app.close();
  await provider.close();
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}

console.info("Summary Active Context regression passed.");
