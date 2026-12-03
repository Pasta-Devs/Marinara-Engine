import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A reroll scans lorebooks from the timing before the reply it replaces, so every swipe of a reply sees the lore the
// first one saw (#10188). The timing in place follows the swipe on screen through swipe switches, deletes and the
// trash, a stopped reroll changes nothing, and a reply saved before replies kept a record keeps the old behaviour.
const dir = mkdtempSync(join(tmpdir(), "marinara-reroll-rewind-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.LOG_LEVEL = "silent";
const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify") as typeof import("fastify").default;
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { generateRoutes } = await import("../../../packages/server/src/routes/generate.routes.js");
const { createChatsStorage, withChatSwipeSelectionQueue } =
  await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createConnectionsStorage } =
  await import("../../../packages/server/src/services/storage/connections.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { createMessageTrashStorage } =
  await import("../../../packages/server/src/services/storage/message-trash.storage.js");
const { createLorebookTurn } =
  await import("../../../packages/server/src/services/generation/lorebook-generation-runtime.js");
const { diffLorebookRuntimeState, undoLorebookTimingChanges } =
  await import("../../../packages/shared/src/utils/lorebook-timing-changes.js");

let failNext = false;
let content = "The dragon circles.";
// Set to hold the next reply until `release` resolves; `heard` resolves once the request arrives.
let pause: { heard: () => void; release: Promise<void> } | null = null;
const provider = createServer(async (request, response) => {
  for await (const _chunk of request) void _chunk;
  if (pause) {
    const { heard, release } = pause;
    pause = null;
    heard();
    await release;
  }
  if (failNext) {
    failNext = false;
    response.writeHead(500, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { message: "fixture failure" } }));
    return;
  }
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.end(
    `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content }, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
  );
});
const db = await getDB();
const chats = createChatsStorage(db);
const lorebooks = createLorebooksStorage(db);
const trash = createMessageTrashStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(generateRoutes, { prefix: "/api/generate" });
try {
  await new Promise<void>((done) => provider.listen(0, "127.0.0.1", done));
  const address = provider.address();
  assert.ok(address && typeof address === "object");
  const connection = await createConnectionsStorage(db).create({
    name: "Local reroll rewind fixture",
    provider: "custom",
    baseUrl: `http://127.0.0.1:${address.port}/v1`,
    model: "fixture",
    apiKey: "fixture",
    maxContext: 32768,
  });
  const chat = (await chats.create({
    name: "Reroll lore rewind",
    mode: "roleplay",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: null,
  }))!;
  const book = (await lorebooks.create({ name: "Dragon lore" }))!;
  const ids: Record<string, string> = {};
  for (const [name, fields] of Object.entries({
    cool: { cooldown: 3 },
    stick: { sticky: 2 },
    late: { delay: 1 },
    // Only a reroll activates this one, so the two swipes of a reply leave different timing behind.
    swipeOnly: { cooldown: 2, generationTriggerFilterMode: "include", generationTriggerFilters: ["swipe"] },
  })) {
    const entry = await lorebooks.createEntry({
      lorebookId: book.id,
      name,
      content: `LORE_${name.toUpperCase()}`,
      keys: ["dragon"],
      ...fields,
    });
    ids[name] = entry!.id;
  }
  await chats.patchMetadata(chat.id, { enableAgents: false, enableTools: false, activeLorebookIds: [book.id] });

  const generate = async (payload: { regenerateMessageId?: string; continueMessageId?: string } = {}) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: chat.id, streaming: true, ...payload },
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.body;
  };
  const timing = async () => {
    const meta = JSON.parse((await chats.getById(chat.id))!.metadata);
    return { entryTimingStates: meta.entryTimingStates ?? {}, entryStateOverrides: meta.entryStateOverrides ?? {} };
  };
  const activated = async (messageId: string) =>
    (JSON.parse((await chats.getMessage(messageId))!.extra).lorebookScan?.activatedEntries ?? [])
      .map((entry: { id: string }) => Object.keys(ids).find((name) => ids[name] === entry.id))
      .sort();

  await chats.createMessage({ chatId: chat.id, role: "user", content: "A dragon lands on the tower." });
  const beforeTurn = await timing();
  assert.ok(!(await generate()).includes('"type":"error"'));
  const reply = (await chats.listMessages(chat.id)).at(-1)!;
  const afterTurn = await timing();
  const firstSet = await activated(reply.id);
  assert.deepEqual(firstSet, ["cool", "stick"], "Control: the turn activates the cooldown and the sticky entry");
  assert.ok(JSON.parse(reply.extra).lorebookTimingChanges, "The reply records what it did to the timing");

  // The reroll reads the timing as it was before the reply: the cooldown entry is not cooling down yet and the
  // delayed one is still delayed, so it sees the first swipe's lore plus the entry only a reroll triggers.
  assert.ok(!(await generate({ regenerateMessageId: reply.id })).includes('"type":"error"'));
  assert.equal((await chats.getMessage(reply.id))!.activeSwipeIndex, 1);
  assert.deepEqual(await activated(reply.id), ["cool", "stick", "swipeOnly"], "A reroll scans from before its reply");
  const afterReroll = await timing();
  assert.ok(afterReroll.entryTimingStates[ids.swipeOnly!], "The shown reroll's own timing is in place");
  for (const name of ["cool", "stick", "late"]) {
    assert.deepEqual(
      afterReroll.entryTimingStates[ids[name]!],
      afterTurn.entryTimingStates[ids[name]!],
      `The reroll advances ${name} once, as the turn did, not twice`,
    );
  }

  // Switching swipes puts each swipe's timing in place.
  await chats.setActiveSwipe(reply.id, 0);
  assert.deepEqual(await timing(), afterTurn, "Showing the first swipe brings back its timing");
  await chats.setActiveSwipe(reply.id, 1);
  assert.deepEqual(await timing(), afterReroll, "Showing the reroll again brings back its timing");

  // A reroll's commit and a swipe switch can meet. The chat holds the first swipe's timing while the new swipe is
  // already shown (the moment before the commit), and the user picks the first swipe again. Whichever lands first, the
  // timing ends as the first swipe's: the commit applies only while its swipe is shown.
  const rerollRecord = JSON.parse((await chats.getMessage(reply.id))!.extra).lorebookTimingChanges;
  const firstRecord = JSON.parse(
    (await chats.getSwipes(reply.id)).find((swipe) => swipe.index === 0)!.extra,
  ).lorebookTimingChanges;
  assert.ok(rerollRecord && firstRecord, "Control: both swipes carry a record");
  assert.equal(
    await chats.replayLorebookTimingChanges(chat.id, [rerollRecord], [firstRecord], {
      whileShown: { messageId: reply.id, swipeIndex: 0 },
    }),
    false,
    "A replay for a swipe that is not shown writes nothing",
  );
  assert.deepEqual(await timing(), afterReroll, "Control: the skipped replay left the timing alone");
  await chats.replayLorebookTimingChanges(chat.id, [rerollRecord], [firstRecord]);
  assert.deepEqual(await timing(), afterTurn, "Control: the chat holds the first swipe's timing, the reroll is shown");
  await Promise.all([
    chats.replayLorebookTimingChanges(chat.id, [firstRecord], [rerollRecord], {
      whileShown: { messageId: reply.id, swipeIndex: 1 },
    }),
    chats.setActiveSwipe(reply.id, 0),
  ]);
  assert.equal((await chats.getMessage(reply.id))!.activeSwipeIndex, 0);
  assert.deepEqual(await timing(), afterTurn, "A commit that meets a swipe switch leaves the shown swipe's timing");
  await chats.setActiveSwipe(reply.id, 1);
  assert.deepEqual(await timing(), afterReroll, "Control: back on the reroll");

  // A reroll that fails before its swipe is saved leaves the timing alone.
  failNext = true;
  await generate({ regenerateMessageId: reply.id });
  assert.equal((await chats.getSwipes(reply.id)).length, 2, "Control: the failed reroll saved no swipe");
  assert.deepEqual(await timing(), afterReroll, "A failed reroll writes no timing");

  // A Continue advances the timing and adds its change to the reply's record, so a reroll still starts from before.
  assert.ok(!(await generate({ continueMessageId: reply.id })).includes('"type":"error"'));
  const afterContinue = await timing();
  assert.ok(!(await generate({ regenerateMessageId: reply.id })).includes('"type":"error"'));
  assert.equal((await chats.getMessage(reply.id))!.activeSwipeIndex, 2);
  assert.deepEqual(
    await activated(reply.id),
    ["cool", "stick", "swipeOnly"],
    "A reroll of a continued reply still scans from before the reply",
  );
  assert.deepEqual(await timing(), afterReroll, "The reroll replaces the continued swipe's timing with its own");

  // Deleting the shown swipe shows the continued one again, with its timing.
  await chats.removeSwipe(reply.id, 2);
  assert.equal((await chats.getMessage(reply.id))!.activeSwipeIndex, 1);
  assert.deepEqual(await timing(), afterContinue, "Deleting the shown swipe brings back the next one's timing");

  // The user picks another swipe while a reroll runs. The reroll started on the first swipe; when it saves, the chat
  // holds the continued swipe's timing, so that is the one it replaces.
  assert.notDeepEqual(afterContinue, afterTurn, "Control: the continued swipe's timing differs from the first's");
  await chats.setActiveSwipe(reply.id, 0);
  assert.deepEqual(await timing(), afterTurn);
  let release!: () => void;
  const heard = new Promise<void>((resolve) => {
    pause = { heard: resolve, release: new Promise<void>((done) => (release = done)) };
  });
  const pausedReroll = generate({ regenerateMessageId: reply.id });
  await heard;
  // As the swipe route does: under the chat's swipe-selection queue.
  await withChatSwipeSelectionQueue(chat.id, () => chats.setActiveSwipe(reply.id, 1));
  assert.deepEqual(await timing(), afterContinue, "Control: the picked swipe's timing is in place mid-reroll");
  release();
  assert.ok(!(await pausedReroll).includes('"type":"error"'));
  assert.equal((await chats.getMessage(reply.id))!.activeSwipeIndex, 2);
  assert.deepEqual(await timing(), afterReroll, "A reroll replaces the timing of the swipe shown when it saves");
  await chats.removeSwipe(reply.id, 2);
  assert.equal((await chats.getMessage(reply.id))!.activeSwipeIndex, 1);
  assert.deepEqual(await timing(), afterContinue, "Control: back on the continued swipe");

  // A reroll saves its swipe and puts its timing in place under the chat's swipe-selection queue, so no swipe switch or
  // delete lands between the two. While a switch holds the queue, the finished reroll waits to save.
  let releaseQueue!: () => void;
  const queueTaken = new Promise<void>((taken) => {
    void withChatSwipeSelectionQueue(chat.id, async () => {
      taken();
      await new Promise<void>((done) => (releaseQueue = done));
    });
  });
  await queueTaken;
  const answered = new Promise<void>((resolve) => {
    pause = { heard: resolve, release: Promise.resolve() };
  });
  const queuedReroll = generate({ regenerateMessageId: reply.id });
  await answered;
  await new Promise((resolve) => setTimeout(resolve, 500));
  assert.equal((await chats.getSwipes(reply.id)).length, 2, "The reroll does not save while the queue is held");
  assert.deepEqual(await timing(), afterContinue, "Nor does its timing go in");
  releaseQueue();
  assert.ok(!(await queuedReroll).includes('"type":"error"'));
  assert.equal((await chats.getMessage(reply.id))!.activeSwipeIndex, 2);
  assert.deepEqual(await timing(), afterReroll, "Once the queue is free, the swipe and its timing go in together");
  await chats.removeSwipe(reply.id, 2);
  assert.deepEqual(await timing(), afterContinue, "Control: back on the continued swipe");

  // Deleting the reply takes its timing back; restoring it from the trash puts it back.
  assert.deepEqual(await trash.trashMessages(chat.id, [reply.id]), [reply.id]);
  for (const id of Object.values(ids)) {
    assert.equal((await timing()).entryTimingStates[id], beforeTurn.entryTimingStates[id], "Deleting takes it back");
  }
  const trashed = (await trash.list(chat.id)).find((entry) => entry.messageId === reply.id);
  assert.ok(trashed);
  assert.deepEqual((await trash.restore(chat.id, [trashed.id])).restoredMessageIds, [reply.id]);
  assert.deepEqual(await timing(), afterContinue, "Restoring the reply puts its timing back");

  // A reply saved before records were kept: the reroll keeps the chat's timing as it is (#10187).
  await chats.createMessage({ chatId: chat.id, role: "user", content: "The dragon roars." });
  assert.ok(!(await generate()).includes('"type":"error"'));
  const old = (await chats.listMessages(chat.id)).at(-1)!;
  await chats.updateMessageExtra(old.id, { lorebookTimingChanges: null });
  const beforeOldReroll = await timing();
  assert.ok(!(await generate({ regenerateMessageId: old.id })).includes('"type":"error"'));
  assert.deepEqual(await timing(), beforeOldReroll, "A reroll of an old reply leaves the timing as it is");
  assert.equal(
    JSON.parse((await chats.getMessage(old.id))!.extra).lorebookTimingChanges ?? null,
    null,
    "A reroll of an old reply records nothing it could later take back",
  );

  // A reroll of a reply that later replies followed would put its timing over theirs, so it keeps the chat's timing.
  const beforeEarlierReroll = await timing();
  assert.ok(!(await generate({ regenerateMessageId: reply.id })).includes('"type":"error"'));
  assert.equal((await chats.getSwipes(reply.id)).length, 3, "Control: the earlier reply got a new swipe");
  assert.deepEqual(await timing(), beforeEarlierReroll, "A reroll of an earlier reply leaves the timing as it is");

  // A reroll that answers with commands only saves a hidden command anchor as its swipe. It records and puts its
  // timing in place like a reroll with prose.
  const convo = (await chats.create({
    name: "Command-only reroll lore",
    mode: "conversation",
    characterIds: [],
    connectionId: connection.id,
    promptPresetId: null,
  }))!;
  await chats.patchMetadata(convo.id, { enableAgents: false, enableTools: false, activeLorebookIds: [book.id] });
  const convoTiming = async () => {
    const meta = JSON.parse((await chats.getById(convo.id))!.metadata);
    return { entryTimingStates: meta.entryTimingStates ?? {}, entryStateOverrides: meta.entryStateOverrides ?? {} };
  };
  const convoGenerate = async (regenerateMessageId?: string) => {
    const response = await app.inject({
      method: "POST",
      url: "/api/generate/",
      payload: { chatId: convo.id, streaming: true, regenerateMessageId },
    });
    assert.equal(response.statusCode, 200, response.body);
    assert.ok(!response.body.includes('"type":"error"'), response.body);
  };
  await chats.createMessage({ chatId: convo.id, role: "user", content: "A dragon lands on the tower." });
  await convoGenerate();
  const convoReply = (await chats.listMessages(convo.id)).at(-1)!;
  const convoAfterTurn = await convoTiming();
  assert.ok(convoAfterTurn.entryTimingStates[ids.cool!], "Control: the conversation turn scans the lorebook");
  content = '[react: emoji="🐉"]';
  try {
    await convoGenerate(convoReply.id);
  } finally {
    content = "The dragon circles.";
  }
  const anchored = (await chats.getMessage(convoReply.id))!;
  assert.equal(anchored.activeSwipeIndex, 1);
  assert.equal(JSON.parse(anchored.extra).commandOnly, true, "Control: the reroll saved a command-only anchor");
  assert.ok(JSON.parse(anchored.extra).lorebookTimingChanges, "The anchor's swipe records its timing");
  const convoAfterReroll = await convoTiming();
  assert.ok(convoAfterReroll.entryTimingStates[ids.swipeOnly!], "The command-only reroll's timing is in place");
  for (const name of ["cool", "stick", "late"]) {
    assert.deepEqual(
      convoAfterReroll.entryTimingStates[ids[name]!],
      convoAfterTurn.entryTimingStates[ids[name]!],
      `The command-only reroll advances ${name} once, not twice`,
    );
  }
  await chats.setActiveSwipe(convoReply.id, 0);
  assert.deepEqual(await convoTiming(), convoAfterTurn, "Showing the prose swipe brings back its timing");

  // One generation can save several replies (a group's responders): only the first after a scan gets the record, so
  // a later one has nothing to rewind and its reroll keeps the timing.
  const turn = createLorebookTurn({ chats, chatId: chat.id });
  await turn.persist({
    db,
    chats,
    chatId: chat.id,
    fallbackMeta: JSON.parse((await chats.getById(chat.id))!.metadata),
    entryTimingStates: (await timing()).entryTimingStates,
  });
  assert.deepEqual(await turn.record(), {}, "The first reply after a scan records it, even when nothing changed");
  assert.equal(await turn.record(), undefined, "A later reply of the same generation records nothing");

  // A missing ephemeral count falls back to the entry's own, an explicit null does not: the record keeps them apart.
  const unset = { entryTimingStates: {}, entryStateOverrides: { e: { enabled: true } } };
  const nulled = { entryTimingStates: {}, entryStateOverrides: { e: { enabled: true, ephemeral: null } } };
  const nullChange = diffLorebookRuntimeState(unset, nulled);
  assert.deepEqual(nullChange, { overrides: { e: [{ enabled: true }, { enabled: true, ephemeral: null }] } });
  assert.deepEqual(undoLorebookTimingChanges(nulled, [nullChange]), unset, "Undo brings the missing count back");
} finally {
  provider.closeAllConnections();
  await new Promise<void>((done) => provider.close(() => done()));
  await app.close();
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
console.log("Rerolls scan lorebooks from the timing before their reply, and the timing follows the swipe shown.");
