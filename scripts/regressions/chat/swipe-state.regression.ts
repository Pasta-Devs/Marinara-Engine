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

  console.log("Swipe state: deleting a swipe moves every swipe-keyed row with it.");
} finally {
  closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}
