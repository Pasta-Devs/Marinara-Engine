// A chat prepares memories only while something can read them. With Memory Recall off a reply chunks and embeds
// nothing; turning it on catches up in the background with what was written meanwhile, without a new reply.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startFakeProvider, writeEventStream } from "../fixtures/fake-provider.js";
import { makeTempStore } from "../fixtures/temp-store.js";

const store = makeTempStore("recall-off");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
delete process.env.MARINARA_LITE;

const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { getDB } = await import("../../../packages/server/src/db/connection.js");
const { memoryChunks } = await import("../../../packages/server/src/db/schema/index.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { chatsRoutes } = await import("../../../packages/server/src/routes/chats.routes.js");
const { chatPresetsRoutes } = await import("../../../packages/server/src/routes/chat-presets.routes.js");
const { chatMemoriesAreRead } = await import("../../../packages/server/src/services/chats/chat-memory-recall.js");
const { runWithRoomGeneration } =
  await import("../../../packages/server/src/services/multiplayer/generation-policy.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createChatPresetsStorage } =
  await import("../../../packages/server/src/services/storage/chat-presets.storage.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { withChatMetadataPatchQueue } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { runNamedCases } = await import("../fixtures/named-cases.js");
const { estimateTextTokens } = await import("../../../packages/shared/src/utils/token-estimator.js");

// ── A made-up service for the replies and the embeddings ──

const prompts: string[] = [];
/** The texts of each embedding request, except the one-text requests that search for the newest message. */
let embedRequests: string[][] = [];
let embedsAtOnce = 0;
let mostEmbedsAtOnce = 0;
/** Called before a request for memories is answered. A case holds the answer back by returning a promise. */
let beforeEmbeddingAnswer: () => Promise<void> | void = () => {};
/** The service then turns every request for memories down. */
let embedderDown = false;
const provider = await startFakeProvider(async (request, response, raw) => {
  const body = JSON.parse(raw);
  if (request.url?.endsWith("/embeddings")) {
    const texts: string[] = Array.isArray(body.input) ? body.input : [body.input];
    if (!texts.every((text) => text.startsWith("QUERY"))) {
      embedRequests.push(texts);
      mostEmbedsAtOnce = Math.max(mostEmbedsAtOnce, ++embedsAtOnce);
      await beforeEmbeddingAnswer();
      embedsAtOnce--;
      if (embedderDown) {
        response.writeHead(400, { "content-type": "application/json" });
        response.end(JSON.stringify({ error: { message: "The made-up embedder is down." } }));
        return;
      }
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ data: texts.map((_, index) => ({ index, embedding: [1, 0, 0] })) }));
    return;
  }
  prompts.push(JSON.stringify(body.messages));
  writeEventStream(response, [
    { choices: [{ index: 0, delta: { content: "The keeper answers." }, finish_reason: null }] },
    { choices: [{ index: 0, delta: {}, finish_reason: "stop" }] },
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
await app.register(chatPresetsRoutes, { prefix: "/api/chat-presets" });
const connections = createConnectionsStorage(db);
const connection = await connections.create({
  name: "Recall off fixture",
  provider: "custom",
  baseUrl: `${provider.origin}/v1`,
  model: "fixture",
  apiKey: "fixture",
  maxContext: 1_000_000,
  embeddingModel: "fixture-embedding",
});

// ── Made-up chats ──

let chatNumber = 0;
/** A Roleplay chat of `count` messages, numbered from 0. Roleplay has Memory Recall off unless it is turned on. */
async function makeChat(count: number, metadata: Record<string, unknown> = {}) {
  const name = `CHAT_${++chatNumber}`;
  const chat = await chats.create({ name, mode: "roleplay", characterIds: [], connectionId: connection.id });
  assert.ok(chat);
  await chats.patchMetadata(chat.id, { enableAgents: false, ...metadata });
  await writeMessages(chat.id, name, 0, count);
  return { id: chat.id, name };
}

async function writeMessages(chatId: string, name: string, from: number, count: number, minutesApart = 1) {
  await chats.createMessagesBatch(
    chatId,
    Array.from({ length: count }, (_, offset) => {
      const index = from + offset;
      return {
        role: index % 2 ? ("assistant" as const) : ("user" as const),
        characterId: null,
        content: `${name}_MESSAGE_${index}_END`,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, index * minutesApart)).toISOString(),
      };
    }),
  );
}

async function reply(chatId: string) {
  const response = await app.inject({
    method: "POST",
    url: "/api/generate/",
    payload: { chatId, userMessage: "QUERY: where is the lantern?" },
  });
  assert.equal(response.statusCode, 200, response.body);
  assert.ok(!response.body.includes('"type":"error"'), response.body);
}

async function saveMetadata(chatId: string, metadata: Record<string, unknown>) {
  const response = await app.inject({ method: "PATCH", url: `/api/chats/${chatId}/metadata`, payload: metadata });
  assert.equal(response.statusCode, 200, response.body);
}

/** The chat's memories in story order. */
const memoriesOf = (chatId: string) =>
  db.select().from(memoryChunks).where(eq(memoryChunks.chatId, chatId)).orderBy(memoryChunks.firstMessageAt);

/** The message numbers each memory holds. */
const messagesIn = (memories: Array<{ content: string }>) =>
  memories.map((memory) => [...memory.content.matchAll(/_MESSAGE_(\d+)_/g)].map((match) => Number(match[1])));

const groupsOfFive = (count: number, skip: number[] = []) => {
  const numbers = Array.from({ length: count }, (_, index) => index).filter((index) => !skip.includes(index));
  return Array.from({ length: Math.floor(numbers.length / 5) }, (_, group) => numbers.slice(group * 5, group * 5 + 5));
};

async function until(what: string, check: () => Promise<boolean> | boolean) {
  const end = Date.now() + 10_000;
  while (!(await check())) {
    assert.ok(Date.now() < end, `timed out waiting until ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const untilMemories = (chatId: string, count: number) =>
  until(`the chat has ${count} memories`, async () => (await memoriesOf(chatId)).length === count);

/** Lets the work after earlier replies end: another chat's reply starts after it, and its memory is awaited. */
async function letEarlierRepliesFinish() {
  const other = await makeChat(3, { enableMemoryRecall: true });
  await reply(other.id);
  await untilMemories(other.id, 1);
}

/** Catch-ups run one after another, so once a later one has ended the earlier ones have too. */
async function letEarlierCatchUpsFinish() {
  const other = await makeChat(5);
  await saveMetadata(other.id, { enableMemoryRecall: true });
  await untilMemories(other.id, 1);
}

const embeddedTextsOf = (name: string) => embedRequests.flat().filter((text) => text.includes(`${name}_`));

/** Holds back the answer to the embedding request `number` (from 1) until `release`. */
function holdEmbeddingRequest(number: number) {
  let release!: () => void;
  const released = new Promise<void>((resolve) => (release = resolve));
  let count = 0;
  beforeEmbeddingAnswer = () => (++count === number ? released : undefined);
  return { asked: () => until(`embedding request ${number} arrives`, () => count >= number), release };
}

const cases = [
  {
    name: "recall off: a reply prepares no memories and asks the embedder for nothing; recall on prepares them",
    async run() {
      const untouched = await makeChat(10);
      const switchedOff = await makeChat(10, { enableMemoryRecall: false });
      const switchedOn = await makeChat(10, { enableMemoryRecall: true });
      for (const chat of [untouched, switchedOff, switchedOn]) await reply(chat.id);
      await untilMemories(switchedOn.id, 2);
      await letEarlierRepliesFinish();
      assert.deepEqual(messagesIn(await memoriesOf(switchedOn.id)), groupsOfFive(10));
      for (const chat of [untouched, switchedOff]) {
        assert.deepEqual(await memoriesOf(chat.id), []);
        assert.deepEqual(embeddedTextsOf(chat.name), []);
      }
    },
  },
  {
    name: "turning recall on prepares the backlog without a reply, and the save does not wait for the embedder",
    async run() {
      const chat = await makeChat(400);
      const promptsBefore = prompts.length;
      const held = holdEmbeddingRequest(1);
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await held.asked();
      assert.deepEqual(await memoriesOf(chat.id), [], "the save was answered while the embedder still worked");
      held.release();
      await untilMemories(chat.id, 80);
      assert.deepEqual(messagesIn(await memoriesOf(chat.id)), groupsOfFive(400));
      assert.ok((await memoriesOf(chat.id)).every((memory) => memory.embedding));
      assert.equal(prompts.length, promptsBefore, "no reply was written");
      assert.ok(Math.max(...embedRequests.map((texts) => texts.length)) <= 64, "a long chat goes in several requests");
      assert.equal(embeddedTextsOf(chat.name).length, 80, "each memory is embedded once");
    },
  },
  {
    name: "memories from before recall went off are kept, and the catch-up adds only what is missing",
    async run() {
      const chat = await makeChat(10, { enableMemoryRecall: true });
      await reply(chat.id);
      await untilMemories(chat.id, 2);
      const before = await memoriesOf(chat.id);
      await saveMetadata(chat.id, { enableMemoryRecall: false });
      await reply(chat.id);
      await reply(chat.id);
      await letEarlierRepliesFinish();
      assert.deepEqual(await memoriesOf(chat.id), before);
      // Ten messages, then three replies of two messages each.
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await untilMemories(chat.id, 3);
      const after = await memoriesOf(chat.id);
      assert.deepEqual(after.slice(0, 2), before);
      assert.equal(embeddedTextsOf(chat.name).length, 2, "the older memories are not embedded again");
    },
  },
  {
    name: "messages edited and deleted while recall was off leave no stale memory",
    async run() {
      const chat = await makeChat(20);
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await untilMemories(chat.id, 4);
      await saveMetadata(chat.id, { enableMemoryRecall: false });
      const messages = await chats.listMessages(chat.id);
      const edited = await app.inject({
        method: "PATCH",
        url: `/api/chats/${chat.id}/messages/${messages[7]!.id}`,
        payload: { content: "EDITED_MESSAGE_7_END" },
      });
      assert.equal(edited.statusCode, 200, edited.body);
      const deleted = await app.inject({
        method: "DELETE",
        url: `/api/chats/${chat.id}/messages/${messages[12]!.id}`,
      });
      assert.ok(deleted.statusCode < 300, deleted.body);
      await writeMessages(chat.id, chat.name, 20, 6);
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await untilMemories(chat.id, 5);
      const memories = await memoriesOf(chat.id);
      assert.deepEqual(messagesIn(memories), groupsOfFive(26, [12]));
      const text = memories.map((memory) => memory.content).join("\n");
      assert.ok(text.includes("EDITED_MESSAGE_7_END"));
      assert.ok(!text.includes(`${chat.name}_MESSAGE_7_END`), "the old wording is in no memory");
      assert.ok(!text.includes("MESSAGE_12_"), "the deleted message is in no memory");
    },
  },
  {
    name: "a message edited while the embedder works on it is remembered with its new wording",
    async run() {
      const chat = await makeChat(20);
      const held = holdEmbeddingRequest(1);
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await held.asked();
      const messages = await chats.listMessages(chat.id);
      await chats.updateMessageContent(messages[7]!.id, "EDITED_MESSAGE_7_END");
      held.release();
      await untilMemories(chat.id, 4);
      const memories = await memoriesOf(chat.id);
      assert.deepEqual(messagesIn(memories), groupsOfFive(20));
      assert.ok(memories[1]!.content.includes("EDITED_MESSAGE_7_END"));
    },
  },
  {
    name: "a reply during a catch-up recalls what is ready, and the two never prepare the chat side by side",
    async run() {
      const chat = await makeChat(400, { enableMemoryRecallWholeChat: true });
      mostEmbedsAtOnce = 0;
      const held = holdEmbeddingRequest(2);
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await held.asked();
      assert.equal((await memoriesOf(chat.id)).length, 64, "the first part is saved before the second is embedded");
      await reply(chat.id);
      assert.match(prompts.at(-1)!, /recalled fragments/);
      held.release();
      await untilMemories(chat.id, 80);
      await letEarlierRepliesFinish();
      assert.deepEqual(messagesIn(await memoriesOf(chat.id)), groupsOfFive(400));
      assert.equal(embeddedTextsOf(chat.name).length, 80, "nothing is embedded twice");
      assert.equal(mostEmbedsAtOnce, 1);
    },
  },
  {
    name: "turning recall off again stops a catch-up and keeps what it prepared; the next one goes on from there",
    async run() {
      const chat = await makeChat(400);
      const held = holdEmbeddingRequest(1);
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await held.asked();
      await saveMetadata(chat.id, { enableMemoryRecall: false });
      held.release();
      await untilMemories(chat.id, 64);
      await letEarlierCatchUpsFinish();
      assert.equal((await memoriesOf(chat.id)).length, 64);
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await untilMemories(chat.id, 80);
      assert.deepEqual(messagesIn(await memoriesOf(chat.id)), groupsOfFive(400));
      assert.equal(embeddedTextsOf(chat.name).length, 80, "nothing is embedded twice");
    },
  },
  {
    name: "turning recall off also stops a catch-up that waits for its turn on the chat",
    async run() {
      const chat = await makeChat(400, { enableMemoryRecall: true });
      const held = holdEmbeddingRequest(1);
      await reply(chat.id);
      await held.asked();
      await saveMetadata(chat.id, { enableMemoryRecall: false });
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await new Promise((resolve) => setTimeout(resolve, 100));
      await saveMetadata(chat.id, { enableMemoryRecall: false });
      held.release();
      await untilMemories(chat.id, 64);
      await letEarlierCatchUpsFinish();
      assert.equal(embeddedTextsOf(chat.name).length, 64);
    },
  },
  {
    name: "an embedder that is replaced during a catch-up gets no more of the chat",
    async run() {
      const chat = await makeChat(400);
      const held = holdEmbeddingRequest(1);
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await held.asked();
      await connections.update(connection.id, { embeddingModel: "another-embedding" });
      held.release();
      await untilMemories(chat.id, 64);
      await letEarlierCatchUpsFinish();
      await connections.update(connection.id, { embeddingModel: "fixture-embedding" });
      assert.equal(embeddedTextsOf(chat.name).length, 64);
    },
  },
  {
    name: "a part of the catch-up does not end between messages written at the same time",
    async run() {
      const chat = await makeChat(0);
      await writeMessages(chat.id, chat.name, 0, 325, 0);
      await saveMetadata(chat.id, { enableMemoryRecall: true });
      await untilMemories(chat.id, 65);
    },
  },
  {
    name: "a rebuild that fails after a message changed says so",
    async run() {
      const chat = await makeChat(20);
      const held = holdEmbeddingRequest(1);
      const rebuild = app.inject({ method: "POST", url: `/api/chats/${chat.id}/memories/refresh` });
      await held.asked();
      await chats.updateMessageContent((await chats.listMessages(chat.id))[12]!.id, "EDITED_MESSAGE_12_END");
      beforeEmbeddingAnswer = () => {
        embedderDown = true;
      };
      held.release();
      const { statusCode } = await rebuild;
      embedderDown = false;
      assert.ok(statusCode >= 400, `the rebuild answered ${statusCode}`);
      assert.deepEqual(messagesIn(await memoriesOf(chat.id)), groupsOfFive(10));
    },
  },
  {
    name: "a settings profile that has recall on starts the catch-up",
    async run() {
      const profile = await createChatPresetsStorage(db).create({
        name: "Recall on",
        mode: "roleplay",
        settings: { metadata: { enableMemoryRecall: true } },
      });
      assert.ok(profile);
      const chat = await makeChat(10);
      const applied = await app.inject({
        method: "POST",
        url: `/api/chat-presets/${profile.id}/apply/${chat.id}`,
        payload: { keepModel: true },
      });
      assert.equal(applied.statusCode, 200, applied.body);
      await untilMemories(chat.id, 2);
      assert.equal(embeddedTextsOf(chat.name).length, 2);

      // The switch goes off while the profile waits to be applied: the profile turns it on again.
      const raced = await makeChat(10, { enableMemoryRecall: true });
      let applying!: Promise<{ statusCode: number }>;
      await withChatMetadataPatchQueue(raced.id, async () => {
        applying = app
          .inject({
            method: "POST",
            url: `/api/chat-presets/${profile.id}/apply/${raced.id}`,
            payload: { keepModel: true },
          })
          .then((response) => response);
        await new Promise((resolve) => setTimeout(resolve, 100));
        await chats.patchMetadata(raced.id, { enableMemoryRecall: false }, { metadataQueueHeld: true });
      });
      assert.equal((await applying).statusCode, 200);
      await untilMemories(raced.id, 2);
    },
  },
  {
    name: "recall that comes on without a save of the switch catches up after the next reply",
    async run() {
      const chat = await makeChat(9);
      await chats.patchMetadata(chat.id, { enableMemoryRecall: true });
      await reply(chat.id);
      await untilMemories(chat.id, 2);
    },
  },
  {
    name: "recall off: an agent of the chat that is given recalled memories keeps them prepared, another does not",
    async run() {
      const agents = createAgentsStorage(db);
      const makeAgent = (type: string, recalledMemories: boolean) =>
        agents.create({
          type,
          name: type,
          phase: "pre_generation",
          connectionId: connection.id,
          promptTemplate: "AGENT_TASK",
          settings: {
            resultType: "context_injection",
            customCapabilities: { access_vectors: true },
            contextSources: { recalledMemories },
          },
        });
      const reader = await makeAgent("custom-memory-reader", true);
      const other = await makeAgent("custom-other-vectors", false);
      assert.ok(reader && other);
      const read = await makeChat(10, { enableAgents: true, activeAgentIds: [reader.type] });
      const unread = await makeChat(10, { enableAgents: true, activeAgentIds: [other.type] });
      const agentsOff = await makeChat(10, { enableAgents: false, activeAgentIds: [reader.type] });
      for (const chat of [read, unread, agentsOff]) await reply(chat.id);
      await untilMemories(read.id, 2);
      await letEarlierRepliesFinish();
      assert.deepEqual(await memoriesOf(unread.id), []);
      assert.deepEqual(await memoriesOf(agentsOff.id), []);
      await reply(read.id);
      assert.ok(
        prompts.some((prompt) => prompt.includes("AGENT_TASK") && prompt.includes(`${read.name}_MESSAGE_0_END`)),
      );

      // Agents that a reply leaves out read nothing: a multiplayer room blocks custom ones, and one can be removed.
      const isRead = () => chatMemoriesAreRead(db, chats, read.id);
      assert.equal(await isRead(), true);
      const room = { roomId: "room", chatId: read.id } as Parameters<typeof runWithRoomGeneration>[0];
      assert.equal(await runWithRoomGeneration(room, isRead), false);
      const settings = JSON.parse(reader.settings as string) as Record<string, unknown>;
      await agents.update(reader.id, { settings: { ...settings, deletedFromLibrary: true } });
      assert.equal(await isRead(), false);
      await agents.update(reader.id, { settings });

      // The agent leaves the chat while a long backlog is prepared for it.
      const left = await makeChat(400, { enableAgents: true, activeAgentIds: [reader.type] });
      const held = holdEmbeddingRequest(1);
      await reply(left.id);
      await held.asked();
      await saveMetadata(left.id, { activeAgentIds: [] });
      held.release();
      await untilMemories(left.id, 64);
      await letEarlierRepliesFinish();
      assert.equal(embeddedTextsOf(left.name).length, 64);
    },
  },
  {
    name: "recalled memories keep to the window of a model outside the catalog, and to the agent's window on a retry",
    async run() {
      // Marinara leaves the parameters of such a model alone. The window set on its connection still counts.
      const unlisted = await connections.create({
        name: "Unlisted model",
        provider: "openai",
        baseUrl: `${provider.origin}/v1`,
        model: "unlisted-fixture",
        apiKey: "fixture",
        maxContext: 32_768,
        embeddingModel: "fixture-embedding",
      });
      const reader = await createAgentsStorage(db).create({
        type: "custom-window-reader",
        name: "Window reader",
        phase: "pre_generation",
        connectionId: unlisted!.id,
        promptTemplate: "WINDOW_AGENT_TASK",
        settings: {
          resultType: "context_injection",
          customCapabilities: { access_vectors: true },
          contextSources: { recalledMemories: true },
        },
      });
      const chat = await makeChat(0, { enableMemoryRecall: true, enableMemoryRecallWholeChat: true });
      await chats.update(chat.id, { connectionId: unlisted!.id });
      const story = "The tide turned slowly under the pier. ".repeat(120);
      await chats.createMessagesBatch(
        chat.id,
        Array.from({ length: 60 }, (_, index) => ({
          role: index % 2 ? ("assistant" as const) : ("user" as const),
          characterId: null,
          content: story,
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(),
        })),
      );
      await reply(chat.id);
      await until("the chat has memories", async () => (await memoriesOf(chat.id)).length >= 12);

      // Eight long memories together: about 24,000 tokens, where 15% of the window is 4,915.
      const checkRecalled = (prompt: string | undefined) => {
        const text = (JSON.parse(prompt ?? "[]") as Array<{ content: string }>)
          .map(({ content }) => content)
          .join("\n");
        const memories =
          /--- Memory 1 ---[\s\S]*?<\/|<recalled_chat_memories>[\s\S]*?<\/recalled_chat_memories>/u.exec(text)?.[0] ??
          "";
        const tokens = estimateTextTokens(memories);
        assert.ok(tokens > 2_000 && tokens < 5_100, `${tokens} tokens of recalled memories`);
      };
      await reply(chat.id);
      checkRecalled(prompts.at(-1));
      await chats.patchMetadata(chat.id, { enableAgents: true, activeAgentIds: [reader!.type] });
      const retried = await app.inject({
        method: "POST",
        url: "/api/generate/retry-agents",
        payload: { chatId: chat.id, agentTypes: [reader!.type] },
      });
      assert.equal(retried.statusCode, 200, retried.body);
      checkRecalled(prompts.findLast((prompt) => prompt.includes("WINDOW_AGENT_TASK")));
    },
  },
];

try {
  await runNamedCases(
    cases.map(({ name, run }) => ({
      name,
      run: async () => {
        embedRequests = [];
        beforeEmbeddingAnswer = () => {};
        embedderDown = false;
        await run();
      },
    })),
  );
} finally {
  await provider.close();
  await app.close();
  await store.remove();
}
