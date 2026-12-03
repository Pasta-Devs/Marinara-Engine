// Per-swipe state follows its swipe (#10178): deleting a swipe drops the rows saved for it and moves the rows of the
// later swipes down with them, in every table keyed by swipe.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-swipe-state-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { agentRuns } = await import("../../../packages/server/src/db/schema/index.js");
const { eq } = await import("../../../packages/server/src/db/file-query.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { createGameStoryboardsStorage } =
  await import("../../../packages/server/src/services/storage/game-storyboards.storage.js");

// Parity guard: every table with a swipe number is moved by swipe deletes or exempt with a reason, so a new one can't
// be forgotten the way agent runs and storyboards were (#10179).
const schema = await import("../../../packages/server/src/db/schema/index.js");
const { getFileTableConfig, isFileTable } = await import("../../../packages/server/src/db/file-schema.js");
const { SWIPE_KEYED_TABLES, SWIPE_INDEX_EXEMPT_TABLES } =
  await import("../../../packages/server/src/services/storage/swipe-state.js");
const swipeKeyed = new Set(SWIPE_KEYED_TABLES.map((table) => getFileTableConfig(table).name));
for (const table of Object.values(schema).filter(isFileTable)) {
  const { name, columns } = getFileTableConfig(table);
  const columnNames = new Set(columns.map((column) => column.name));
  if (!columnNames.has("swipe_index")) continue;
  assert.ok(
    swipeKeyed.has(name) || Object.hasOwn(SWIPE_INDEX_EXEMPT_TABLES, name),
    `${name} has a swipe_index column: add it to SWIPE_KEYED_TABLES or SWIPE_INDEX_EXEMPT_TABLES (swipe-state.ts)`,
  );
  if (!swipeKeyed.has(name))
    assert.ok(SWIPE_INDEX_EXEMPT_TABLES[name]?.trim(), `${name} is exempt from swipe deletes: say why`);
  if (swipeKeyed.has(name)) {
    for (const column of ["id", "chat_id", "message_id"])
      assert.ok(columnNames.has(column), `${name} needs ${column} to follow swipe deletes`);
  }
}
assert.ok(swipeKeyed.size >= 6, "the guard sees the registered tables");

const db = await getDB();
const chats = createChatsStorage(db);
const agents = createAgentsStorage(db);
const storyboards = createGameStoryboardsStorage(db);

try {
  const chat = await chats.create({ name: "Swipe state", mode: "game", characterIds: [] });
  assert.ok(chat);
  const config = await agents.create({
    type: "custom-swipe-state",
    name: "Swipe state",
    phase: "post_processing",
    promptTemplate: "",
    settings: {},
  });
  assert.ok(config);
  const reply = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "Telling 0" });
  assert.ok(reply);

  // Three tellings of one reply, each with its own agent run and storyboard.
  for (let index = 0; index < 3; index++) {
    if (index > 0) await chats.addSwipe(reply.id, `Telling ${index}`);
    await agents.saveRun({
      agentConfigId: config.id,
      chatId: chat.id,
      messageId: reply.id,
      result: {
        agentId: config.id,
        agentType: config.type,
        type: "context_injection",
        data: { text: `run of telling ${index}` },
        tokensUsed: 0,
        durationMs: 0,
        success: true,
        error: null,
      },
    });
    await storyboards.create({
      chatId: chat.id,
      messageId: reply.id,
      swipeIndex: index,
      title: `board of telling ${index}`,
      sourceNarration: `Telling ${index}`,
      sourceNarrationHash: `hash-${index}`,
    });
  }

  await chats.removeSwipe(reply.id, 1);

  const runs = (await db.select().from(agentRuns).where(eq(agentRuns.messageId, reply.id)))
    .map((run) => [run.swipeIndex, JSON.parse(run.resultData).text])
    .sort((a, b) => Number(a[0]) - Number(b[0]));
  assert.deepEqual(
    runs,
    [
      [0, "run of telling 0"],
      [1, "run of telling 2"],
    ],
    "the deleted telling's run goes, and the last telling's run moves to its new index",
  );
  const boards = async (index: number) =>
    (await storyboards.listForTurn(chat.id, reply.id, index)).map((board) => board.title);
  assert.deepEqual(await boards(0), ["board of telling 0"]);
  assert.deepEqual(await boards(1), ["board of telling 2"], "the deleted telling's storyboard goes");
  assert.deepEqual(await boards(2), [], "no storyboard is left at an index no swipe has");

  // A chat-variable record kept only on the shown swipe's row is undone when it leaves the screen, and must still be
  // there to redo when it comes back (the switch writes the message row's extra onto the outgoing swipe).
  const later = await chats.createMessage({ chatId: chat.id, role: "assistant", content: "Mood 0" });
  assert.ok(later);
  await chats.addSwipe(later.id, "Mood 1");
  await chats.setActiveSwipe(later.id, 0);
  await chats.updateSwipeExtra(later.id, 0, { macroVariableChanges: { mood: [null, "happy"] } });
  await chats.patchMetadata(chat.id, { macroVariables: { mood: "happy" } });
  const mood = async () => {
    const metadata = (await chats.getById(chat.id))?.metadata;
    return (typeof metadata === "string" ? JSON.parse(metadata) : (metadata ?? {})).macroVariables?.mood;
  };
  await chats.setActiveSwipe(later.id, 1);
  assert.equal(await mood(), undefined, "leaving the swipe takes its value back");
  await chats.setActiveSwipe(later.id, 0);
  assert.equal(await mood(), "happy", "showing the swipe again makes its change again");
  // The same when the message row says null rather than nothing.
  // (Patching the message row writes the shown swipe's row too, so the swipe's record is put back after it.)
  await chats.updateMessageExtra(later.id, { macroVariableChanges: null });
  await chats.updateSwipeExtra(later.id, 0, { macroVariableChanges: { mood: [null, "happy"] } });
  await chats.setActiveSwipe(later.id, 1);
  assert.equal(await mood(), undefined, "leaving the swipe takes its value back past a null on the message row");
  await chats.setActiveSwipe(later.id, 0);
  assert.equal(await mood(), "happy", "a null on the message row does not overwrite the swipe's own record");

  console.log("Swipe state: deleting a swipe moves every swipe-keyed row with it.");
} finally {
  closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
