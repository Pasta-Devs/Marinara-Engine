// #11270: in the phone apps the Engine's core runs in a web view, where files can only be read asynchronously, while
// the table store reads a chat's shard files synchronously the first time the chat is touched. A host there gives the
// store a waitForShardFiles step, and the store waits for the files a load is about to read before it reads them.
//
// These cases run the real FileTableDiskStore with the step implemented by a test double: it records the files it is
// given, waits a tick, and only then lets them be read, for the synchronous stretch that follows. A guard on
// readFileSync fails every read of a shard file under tables/ that the double did not let through, the way a host's
// file stand-in would. Every kind of operation runs on chats that start on disk and unloaded, and each case checks
// that the files waited for are exactly the files read. A package's tables wait in the same way: registerTables answers
// a promise there, and a table is in no registry before its rows are in memory. The last case checks that a store without the step (Node)
// still loads synchronously, with not one asynchronous turn more than before the step existed.
import assert from "node:assert/strict";
import fs, { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { eq, inArray } from "../../../packages/server/src/db/file-query.js";
import {
  createFileNativeDB,
  encodeShardKey,
  FILE_BACKED_TABLES,
  fileNativeDBForStore,
  STORAGE_VERSION,
  type FileNativeDB,
} from "../../../packages/server/src/db/file-backed-store.js";
import { ShardFilesNotReadyError, type ShardFileRef } from "../../../packages/server/src/db/shard-file-wait.js";
import { type FileNativeStoreTestHooks } from "../../../packages/server/src/db/file-table-store.js";
import {
  advancedMemoryRecords,
  agentConfigs,
  agentRuns,
  chats,
  gameCheckpoints,
  memoryChunks,
  messages,
  spatialContextSnapshots,
} from "../../../packages/server/src/db/schema/index.js";
import { fileTable, text } from "../../../packages/server/src/db/file-schema.js";
import { FileTableDiskStore } from "../../../packages/server/src/platform/file-table-disk.js";
import { createAdvancedMemoryService } from "../../../packages/server/src/services/advanced-memory.js";
import {
  createChatsStorage,
  InvalidMessageCursorError,
} from "../../../packages/server/src/services/storage/chats.storage.js";
import { createMessageTrashStorage } from "../../../packages/server/src/services/storage/message-trash.storage.js";
import { runNamedCases, waitFor } from "../fixtures/named-cases.js";

if (process.env.MARINARA_EAGER_STORAGE === "1" || process.env.MARINARA_EAGER_STORAGE === "true") {
  // Eager storage reads every table at start-up, so nothing is read after it and there is nothing to wait for.
  console.log("Shard file wait regressions skipped: MARINARA_EAGER_STORAGE is set.");
  process.exit(0);
}

type Row = Record<string, unknown>;

const fileKey = (table: string, chatId: string) => `${table}/${encodeShardKey(chatId)}`;

// ── The guard: a shard file read is allowed only while the double has it marked readable ──

const guard = {
  tablesDir: "",
  readable: new Map<string, number>(),
  reads: [] as string[],
  violations: [] as string[],
  /** Files the host's storage refuses to read, by path. */
  refused: new Set<string>(),
};

const realReadFileSync = fs.readFileSync;
fs.readFileSync = function guardedReadFileSync(this: unknown, ...args: Parameters<typeof realReadFileSync>) {
  const [path] = args;
  if (guard.tablesDir && typeof path === "string" && path.startsWith(guard.tablesDir + sep)) {
    const [table, fileName] = relative(guard.tablesDir, path).split(sep);
    if (table && fileName) {
      const file = `${table}/${fileName.replace(/\.json(?:\.bak)?$/u, "")}`;
      if (!guard.readable.get(path)) {
        guard.violations.push(file);
        throw new ShardFilesNotReadyError(`Read without waiting for it: ${file}`);
      }
      guard.reads.push(file);
      if (guard.refused.has(path)) throw Object.assign(new Error(`EIO: i/o error, open '${path}'`), { code: "EIO" });
    }
  }
  return realReadFileSync.apply(this, args);
} as typeof fs.readFileSync;
syncBuiltinESMExports();

// ── Waiting: a case waits for events, never for a number of turns or milliseconds ──

const conditionChecks = new Set<() => void>();
/** Has every waitUntil check its condition again. Whatever changes something a case waits for calls it. */
const changed = () => conditionChecks.forEach((check) => check());

const nextTick = () => new Promise<void>((resolve) => setImmediate(resolve));

async function waitUntil(condition: () => boolean, label: string) {
  if (condition()) return;
  let check!: () => void;
  const met = new Promise<void>((resolve) => {
    check = () => {
      if (condition()) resolve();
    };
  });
  conditionChecks.add(check);
  try {
    await waitFor(met, label);
  } finally {
    conditionChecks.delete(check);
  }
  // The case goes on in a turn of its own, not in the middle of the step that called changed().
  await nextTick();
}

const closedGates = new Set<() => void>();
/** Holds a file or a write back until open() is called. A case that fails opens the gates it left closed. */
function gate() {
  let resolve!: () => void;
  const opened = new Promise<void>((onOpen) => (resolve = onOpen));
  const open = () => {
    closedGates.delete(open);
    resolve();
  };
  closedGates.add(open);
  return { open, opened };
}

/** The step's test double: records the files, waits a tick, then lets them be read until the next tick. */
class WaitingStore extends FileTableDiskStore {
  readonly prepared: string[] = [];
  waits = 0;
  readonly leftOut = new Set<string>();
  rejectNext: Error | null = null;
  private readonly holds = new Map<string, Promise<void>>();

  constructor(
    private readonly storageDir: string,
    testHooks?: FileNativeStoreTestHooks,
  ) {
    super(storageDir, STORAGE_VERSION, testHooks);
  }

  /** Keeps a file waiting until the returned function is called. */
  hold(file: string): () => void {
    const { open, opened } = gate();
    this.holds.set(file, opened);
    return () => {
      this.holds.delete(file);
      open();
    };
  }

  protected override async waitForShardFiles(files: readonly ShardFileRef[]): Promise<void> {
    const keys = files.map((file) => `${file.table}/${file.name}`);
    this.prepared.push(...keys);
    this.waits += 1;
    changed();
    await new Promise<void>((resolve) => setImmediate(resolve));
    await Promise.all(keys.map((key) => this.holds.get(key)));
    if (this.rejectNext) {
      const error = this.rejectNext;
      this.rejectNext = null;
      throw error;
    }
    const paths = files
      .filter((file) => !this.leftOut.has(`${file.table}/${file.name}`))
      .flatMap((file) => {
        const primary = join(this.storageDir, "tables", file.table, `${file.name}.json`);
        return [primary, `${primary}.bak`];
      });
    for (const path of paths) guard.readable.set(path, (guard.readable.get(path) ?? 0) + 1);
    // Readable only for the synchronous stretch after this promise resolves: a later read must wait again.
    setImmediate(() => {
      for (const path of paths) {
        const left = (guard.readable.get(path) ?? 1) - 1;
        if (left > 0) guard.readable.set(path, left);
        else guard.readable.delete(path);
      }
    });
  }
}

// ── Data that starts on disk ──

let seq = 0;
const at = () => `2026-12-21T10:00:${String(seq++).padStart(2, "0")}.000Z`;
const messageRow = (id: string, chatId: string, content: string) => ({
  id,
  chatId,
  role: "user",
  content,
  createdAt: at(),
});
const chunkRow = (id: string, chatId: string) => ({
  id,
  chatId,
  content: id,
  messageCount: 1,
  firstMessageAt: at(),
  lastMessageAt: at(),
  createdAt: at(),
});

const writeShard = (dir: string, table: string, key: string, rows: unknown[]) => {
  mkdirSync(join(dir, "tables", table), { recursive: true });
  writeFileSync(join(dir, "tables", table, `${encodeShardKey(key)}.json`), JSON.stringify(rows), "utf8");
};
const shardPath = (dir: string, table: string, key: string) =>
  join(dir, "tables", table, `${encodeShardKey(key)}.json`);
const readShardIds = (dir: string, table: string, key: string) =>
  existsSync(shardPath(dir, table, key))
    ? (JSON.parse(realReadFileSync(shardPath(dir, table, key), "utf8")) as Row[]).map((row) => row.id).sort()
    : [];
const readTableIds = (dir: string, table: string) =>
  readdirSync(join(dir, "tables", table))
    .filter((name) => name.endsWith(".json"))
    .flatMap((name) =>
      (JSON.parse(realReadFileSync(join(dir, "tables", table, name), "utf8")) as Row[]).map((row) => row.id),
    )
    .sort();
/** Each file of the table's folder with its text. */
const tableFiles = (dir: string, table: string) =>
  Object.fromEntries(
    readdirSync(join(dir, "tables", table)).map((name) => [
      name,
      realReadFileSync(join(dir, "tables", table, name), "utf8"),
    ]),
  );
/**
 * A package's table with rows an earlier start saved. A registered name stays for the whole process, so each case
 * brings its own.
 */
const packageTable = (name: string) => ({
  table: fileTable(name, { id: text("id").primaryKey(), body: text("body").notNull() }),
  seedMore: (dir: string) => {
    for (const id of ["one", "two"]) writeShard(dir, name, id, [{ id, body: `saved ${id}` }]);
  },
});
/** Every row a reopened store would load from the table: each shard's primary, or its .bak when there is none. */
const readTableIdsAsLoaded = (dir: string, table: string) =>
  [...new Set(readdirSync(join(dir, "tables", table)).map((name) => name.replace(/\.bak$/u, "")))]
    .filter((name) => name.endsWith(".json"))
    .flatMap((name) => {
      const primary = join(dir, "tables", table, name);
      const path = existsSync(primary) ? primary : `${primary}.bak`;
      return (JSON.parse(realReadFileSync(path, "utf8")) as Row[]).map((row) => row.id);
    })
    .sort();

/**
 * Chats a, b, c, d and x with their rows in several lazy tables; with `strays`, chats whose rows sit in other files,
 * and with `strayBackupOnly` as well, s2's memory file has lost its primary and only its `.bak` is left.
 */
function seed(dir: string, options: { strays?: boolean; strayBackupOnly?: boolean; manyChats?: number } = {}) {
  const many = Array.from({ length: options.manyChats ?? 0 }, (_, index) => `many-${index}`);
  const chatIds = ["a", "b", "c", "d", "x", ...(options.strays ? ["s1", "s2", "m1", "m2"] : []), ...many];
  for (const id of chatIds) writeShard(dir, "chats", id, [{ id, name: id, mode: "conversation" }]);
  for (const id of many) writeShard(dir, "messages", id, [messageRow(`m-${id}`, id, id)]);
  writeShard(dir, "messages", "a", [messageRow("m-a1", "a", "a one"), messageRow("m-a2", "a", "a two")]);
  writeShard(dir, "messages", "b", [messageRow("m-b1", "b", "b one")]);
  writeShard(dir, "messages", "c", [messageRow("m-c1", "c", "c one")]);
  writeShard(dir, "messages", "d", [messageRow("m-d1", "d", "d one")]);
  writeShard(dir, "messages", "x", [messageRow("m-x1", "x", "x one")]);
  writeShard(dir, "message_swipes", "a", [{ id: "s-a1", messageId: "m-a1", index: 0, content: "swipe a" }]);
  writeShard(dir, "message_swipes", "x", [{ id: "s-x1", messageId: "m-x1", index: 0, content: "swipe x" }]);
  writeShard(dir, "memory_chunks", "a", [chunkRow("c-a1", "a")]);
  writeShard(dir, "memory_chunks", "b", [chunkRow("c-b1", "b")]);
  const agentConfig = { id: "ag1", type: "custom", name: "Agent", phase: "parallel", createdAt: at(), updatedAt: at() };
  writeShard(dir, "agent_configs", "ag1", [agentConfig]);
  const runRow = (id: string, chatId: string, messageId: string) => ({
    id,
    agentConfigId: "ag1",
    chatId,
    messageId,
    resultType: "text",
    createdAt: at(),
  });
  writeShard(dir, "agent_runs", "a", [runRow("r-a1", "a", "m-a1")]);
  writeShard(dir, "agent_runs", "b", [runRow("r-b1", "b", "m-b1")]);
  writeShard(dir, "spatial_context_snapshots", "x", [
    { id: "sp-x1", chatId: "x", messageId: "m-x1", definitionRevision: 1, source: "test", createdAt: at() },
  ]);
  writeShard(dir, "game_checkpoints", "x", [
    {
      id: "gc-x1",
      chatId: "x",
      snapshotId: "gs-x1",
      spatialSnapshotId: "sp-x1",
      messageId: "m-x1",
      label: "save",
      triggerType: "manual",
      createdAt: at(),
    },
  ]);
  // Shards by target chat: chat x's influence on chat a sits in a's file, so deleting x has to read the whole table.
  writeShard(dir, "ooc_influences", "a", [
    { id: "oi-1", sourceChatId: "x", targetChatId: "a", content: "influence", createdAt: at() },
  ]);
  if (options.strays) {
    // s1's memory file holds a row of s2 (found only when the file is read); m1's messages file holds a message of
    // m2 (found at start-up, so m2's load reads m1's file too).
    writeShard(dir, "memory_chunks", "s1", [chunkRow("c-s1", "s1"), chunkRow("c-s2x", "s2")]);
    writeShard(dir, "memory_chunks", "s2", [chunkRow("c-s2", "s2")]);
    writeShard(dir, "messages", "m1", [messageRow("m-m1a", "m1", "m1 one"), messageRow("m-m2s", "m2", "m2 stray")]);
    writeShard(dir, "messages", "m2", [messageRow("m-m2a", "m2", "m2 one")]);
    if (options.strayBackupOnly) {
      const s2Path = shardPath(dir, "memory_chunks", "s2");
      fs.renameSync(s2Path, `${s2Path}.bak`);
    }
  }
}

const ROLEPLAY_CHAT = "rp";
const roleplayCursor = { id: "m-rp4", createdAt: "2026-12-21T11:00:04.000Z" };
/** A Roleplay with five messages in two memory scenes, the second one its last message, and one message in the trash. */
function seedRoleplay(dir: string) {
  const chatId = ROLEPLAY_CHAT;
  const createdAt = "2026-12-21T11:00:00.000Z";
  writeShard(dir, "chats", chatId, [{ id: chatId, name: chatId, mode: "roleplay", createdAt, updatedAt: createdAt }]);
  const rows = Array.from({ length: 5 }, (_, index) => ({
    ...messageRow(`m-rp${index + 1}`, chatId, `line ${index + 1}`),
    createdAt: `2026-12-21T11:00:0${index + 1}.000Z`,
  }));
  writeShard(dir, "messages", chatId, rows);
  const scene = (messageIds: string[], status: string) => ({
    id: `scene-${messageIds[0]}`,
    chatId,
    sceneId: `scene-${messageIds[0]}`,
    kind: "scene",
    status,
    startMessageId: messageIds[0],
    endMessageId: messageIds.at(-1),
    messageIds: JSON.stringify(messageIds),
    audienceCharacterIds: "[]",
    content: "",
    title: "Scene",
    sourceFingerprint: "",
    createdAt,
    updatedAt: createdAt,
  });
  const [last, ...earlier] = rows.map((row) => row.id).reverse();
  writeShard(dir, "advanced_memory_records", chatId, [scene(earlier.reverse(), "closed"), scene([last!], "open")]);
  writeShard(dir, "message_trash", chatId, [
    {
      id: "t-rp1",
      chatId,
      messageId: "m-rp0",
      role: "user",
      snapshot: "{}",
      messageCreatedAt: createdAt,
      deletedAt: new Date().toISOString(),
    },
  ]);
}

type Opened = { dir: string; store: WaitingStore; db: FileNativeDB; close: () => Promise<void> };

type OpenOptions = {
  strays?: boolean;
  strayBackupOnly?: boolean;
  manyChats?: number;
  /** Writes more data beside what seed() wrote, before the store opens. */
  seedMore?: (dir: string) => void;
  testHooks?: FileNativeStoreTestHooks;
};

async function openWaitingStore(name: string, options: OpenOptions = {}): Promise<Opened> {
  const dir = mkdtempSync(join(tmpdir(), `marinara-shard-wait-${name}-`));
  seed(dir, options);
  options.seedMore?.(dir);
  const store = new WaitingStore(dir, options.testHooks);
  // Start-up reads are out of scope (a host has those files ready before initialize, and the message index start-up
  // builds waits for each message shard in turn), so the guard and the counts start after it.
  await waitFor(store.initialize(), "the store opens");
  const db = fileNativeDBForStore(store, dir, options.testHooks);
  store.prepared.length = 0;
  store.waits = 0;
  guard.tablesDir = join(dir, "tables");
  guard.readable.clear();
  guard.reads.length = 0;
  guard.violations.length = 0;
  return {
    dir,
    store,
    db,
    async close() {
      try {
        await waitFor(db._fileStore.close(), "the store closes");
        assert.deepEqual(guard.violations, [], "closing read nothing it had not waited for");
      } finally {
        guard.tablesDir = "";
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}

const sorted = (values: Iterable<string>) => [...new Set(values)].sort();

/** No read went past the guard, and the files waited for are exactly the files read. */
function assertWaitedForExactlyWhatWasRead(store: WaitingStore, label: string) {
  assert.deepEqual(guard.violations, [], `${label}: every shard read was waited for`);
  assert.deepEqual(sorted(store.prepared), sorted(guard.reads), `${label}: the files waited for are the files read`);
}

const resident = (db: FileNativeDB) => db._fileStore.getResidentChatUnits();
const ids = (rows: Row[]) => rows.map((row) => row.id as string).sort();
const count = (values: string[], value: string) => values.filter((entry) => entry === value).length;

async function withWaitingStore(name: string, options: OpenOptions, run: (opened: Opened) => Promise<void>) {
  const opened = await openWaitingStore(name, options);
  try {
    await waitFor(run(opened), "the case goes on after an await that names nothing");
  } catch (error) {
    // The case may have failed while it held a flush or a read back. Closing waits for those, so they go on first, and
    // the case's own error is the one to report.
    for (const open of closedGates) open();
    await opened
      .close()
      .catch((closeError) => console.error("Closing the failed case's store failed too:", closeError));
    throw error;
  }
  await opened.close();
}

await runNamedCases([
  {
    name: "a read of one chat waits for that chat's files, then returns its rows",
    run: () =>
      withWaitingStore("read", {}, async ({ db, store }) => {
        const rows = await db.select().from(messages).where(eq(messages.chatId, "a"));
        assert.deepEqual(ids(rows), ["m-a1", "m-a2"]);
        assert.ok(resident(db).has("a"), "chat a is loaded");
        assert.ok(!resident(db).has("b"), "chat b is not");
        assert.deepEqual(
          sorted(guard.reads),
          sorted(
            ["messages", "message_swipes", "memory_chunks", "agent_runs", "ooc_influences"].map((table) =>
              fileKey(table, "a"),
            ),
          ),
          "the load read chat a's files and nothing else",
        );
        assertWaitedForExactlyWhatWasRead(store, "read");
      }),
  },
  {
    name: "a read over many chats waits for all of their files in one round",
    run: () =>
      withWaitingStore("many", { manyChats: 12 }, async ({ db, store }) => {
        const chatIds = Array.from({ length: 12 }, (_, index) => `many-${index}`);
        const rows = await db.select().from(messages).where(inArray(messages.chatId, chatIds));
        assert.equal(rows.length, 12);
        assert.equal(store.waits, 1, "one wait covered every chat");
        assertWaitedForExactlyWhatWasRead(store, "many");
      }),
  },
  {
    name: "joins wait for the files of the chat they name, on either side",
    run: () =>
      withWaitingStore("join", {}, async ({ db, store }) => {
        const runs = await db
          .select({ runId: agentRuns.id, agentName: agentConfigs.name })
          .from(agentRuns)
          .innerJoin(agentConfigs, eq(agentRuns.agentConfigId, agentConfigs.id))
          .where(eq(agentRuns.chatId, "b"));
        assert.deepEqual(runs, [{ runId: "r-b1", agentName: "Agent" }]);
        const joined = await db
          .select({ chatId: chats.id, messageId: messages.id })
          .from(chats)
          .innerJoin(messages, eq(messages.chatId, chats.id))
          .where(eq(messages.chatId, "c"));
        assert.deepEqual(joined, [{ chatId: "c", messageId: "m-c1" }]);
        assert.ok(resident(db).has("b") && resident(db).has("c"));
        assertWaitedForExactlyWhatWasRead(store, "join");
      }),
  },
  {
    name: "an update of an unloaded chat waits, changes it and keeps its other rows",
    run: () =>
      withWaitingStore("update", {}, async ({ db, dir, store }) => {
        await db.update(messages).set({ content: "edited" }).where(eq(messages.chatId, "c"));
        await db._fileStore.flush();
        const [row] = JSON.parse(realReadFileSync(shardPath(dir, "messages", "c"), "utf8")) as Row[];
        assert.equal(row?.content, "edited");
        assertWaitedForExactlyWhatWasRead(store, "update");
      }),
  },
  {
    name: "an update or upsert that moves a row into an unloaded chat waits for that chat before it writes its shard",
    run: () =>
      withWaitingStore("update-move", {}, async ({ db, dir, store }) => {
        await db.update(messages).set({ chatId: "d" }).where(eq(messages.id, "m-a1"));
        await db._fileStore.flush();
        assert.deepEqual(readShardIds(dir, "messages", "d"), ["m-a1", "m-d1"], "chat d keeps its own message");
        assert.deepEqual(readShardIds(dir, "messages", "a"), ["m-a2"], "the moved message left chat a's file");
        // An upsert whose conflict update moves the existing row: chat a is loaded, chat c is not.
        await db
          .insert(messages)
          .values(messageRow("m-a2", "a", "a two"))
          .onConflictDoUpdate({ target: messages.id, set: { chatId: "c" } });
        await db._fileStore.flush();
        assert.deepEqual(readShardIds(dir, "messages", "c"), ["m-a2", "m-c1"], "chat c keeps its own message");
        assert.deepEqual(readShardIds(dir, "messages", "a"), [], "the moved message left chat a's file");
        assertWaitedForExactlyWhatWasRead(store, "update-move");
      }),
  },
  {
    name: "an insert into an unloaded chat waits for it, so the rows already on disk survive the flush",
    run: () =>
      withWaitingStore("insert", {}, async ({ db, dir, store }) => {
        await db.insert(messages).values(messageRow("m-b2", "b", "b two"));
        await db._fileStore.flush();
        assert.deepEqual(readShardIds(dir, "messages", "b"), ["m-b1", "m-b2"]);
        assertWaitedForExactlyWhatWasRead(store, "insert");
      }),
  },
  {
    name: "deleting a chat waits for every file its cascades load before deleting anything",
    run: () =>
      withWaitingStore("delete-cascade", {}, async ({ db, dir, store }) => {
        await db.delete(chats).where(eq(chats.id, "x"));
        await db._fileStore.flush();
        for (const table of ["messages", "message_swipes", "spatial_context_snapshots", "game_checkpoints"]) {
          assert.equal(existsSync(shardPath(dir, table, "x")), false, `chat x's ${table} file is gone`);
        }
        assert.equal(existsSync(shardPath(dir, "ooc_influences", "a")), false, "x's influence on chat a is gone");
        assert.deepEqual(readShardIds(dir, "messages", "a"), ["m-a1", "m-a2"], "other chats are untouched");
        assertWaitedForExactlyWhatWasRead(store, "delete-cascade");
      }),
  },
  {
    name: "a delete with a set-null relation waits for the child's chat before the first row goes",
    run: () =>
      withWaitingStore("delete-set-null", {}, async ({ db, dir, store }) => {
        // By id: the snapshot's chat is unknown until its table is read, and the checkpoint's chat after that.
        await db.delete(spatialContextSnapshots).where(eq(spatialContextSnapshots.id, "sp-x1"));
        const [checkpoint] = await db.select().from(gameCheckpoints).where(eq(gameCheckpoints.id, "gc-x1"));
        assert.equal(checkpoint?.spatialSnapshotId, null, "the checkpoint no longer points at the deleted snapshot");
        await db._fileStore.flush();
        const [onDisk] = JSON.parse(realReadFileSync(shardPath(dir, "game_checkpoints", "x"), "utf8")) as Row[];
        assert.equal(onDisk?.spatialSnapshotId, null);
        assertWaitedForExactlyWhatWasRead(store, "delete-set-null");
      }),
  },
  {
    name: "a scan by chat waits for each batch's files and sees every row",
    run: () =>
      withWaitingStore("scan", {}, async ({ db, store }) => {
        const seen: string[] = [];
        const covered = await db._fileStore.scanLazyTablesByChat(["messages", "memory_chunks"], async (batch) => {
          for (const rows of batch.values()) seen.push(...rows.map((row) => row.id as string));
        });
        assert.deepEqual(sorted(covered), ["memory_chunks", "messages"]);
        assert.deepEqual(sorted(seen), ["c-a1", "c-b1", "m-a1", "m-a2", "m-b1", "m-c1", "m-d1", "m-x1"]);
        assertWaitedForExactlyWhatWasRead(store, "scan");
      }),
  },
  {
    name: "transactions wait inside the transaction, and a rollback keeps what was loaded",
    run: () =>
      withWaitingStore("transaction", {}, async ({ db, dir, store }) => {
        await db.transaction(async (tx) => {
          await tx.insert(messages).values(messageRow("m-c2", "c", "c two"));
          const rows = await tx.select().from(messages).where(eq(messages.chatId, "c"));
          assert.deepEqual(ids(rows), ["m-c1", "m-c2"]);
        });
        await assert.rejects(
          db.transaction(async (tx) => {
            await tx.insert(messages).values(messageRow("m-b2", "b", "rolled back"));
            throw new Error("roll back");
          }),
          /roll back/u,
        );
        assert.deepEqual(ids(await db.select().from(messages).where(eq(messages.chatId, "b"))), ["m-b1"]);
        await db._fileStore.flush();
        assert.deepEqual(readShardIds(dir, "messages", "c"), ["m-c1", "m-c2"]);
        assert.deepEqual(readShardIds(dir, "messages", "b"), ["m-b1"]);
        assertWaitedForExactlyWhatWasRead(store, "transaction");
      }),
  },
  {
    name: "an evicted chat waits for its files again before it reloads",
    run: () =>
      withWaitingStore("evict", {}, async ({ db, store }) => {
        for (const chatId of ["a", "b", "c", "d"]) await db.select().from(messages).where(eq(messages.chatId, chatId));
        await db._fileStore.trimResidentChatUnits(2);
        assert.ok(!resident(db).has("a"), "chat a, the least recently used, was evicted");
        const rows = await db.select().from(messages).where(eq(messages.chatId, "a"));
        assert.deepEqual(ids(rows), ["m-a1", "m-a2"]);
        assert.equal(count(store.prepared, fileKey("messages", "a")), 2, "the reload waited again");
        assert.equal(count(guard.reads, fileKey("messages", "a")), 2);
        assertWaitedForExactlyWhatWasRead(store, "evict");
      }),
  },
  {
    name: "a chat whose rows sit in another chat's file loads in a later round, also through start-up's stray index",
    run: () =>
      withWaitingStore("stray", { strays: true }, async ({ db, store }) => {
        const chunks = await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "s1"));
        assert.deepEqual(ids(chunks), ["c-s1"]);
        assert.ok(resident(db).has("s1") && resident(db).has("s2"), "the stray's chat loaded with it");
        assert.deepEqual(ids(await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "s2"))), [
          "c-s2",
          "c-s2x",
        ]);
        const strayMessages = await db.select().from(messages).where(eq(messages.chatId, "m2"));
        assert.deepEqual(ids(strayMessages), ["m-m2a", "m-m2s"]);
        assert.ok(resident(db).has("m1"), "the chat whose file holds the stray loaded too");
        assertWaitedForExactlyWhatWasRead(store, "stray");
      }),
  },
  {
    name: "a flush between two load rounds waits for the stray's chat instead of writing part of it",
    run: () =>
      withWaitingStore("stray-flush", { strays: true }, async ({ db, dir, store }) => {
        const s2File = fileKey("memory_chunks", "s2");
        const release = store.hold(s2File);
        // A query runs when it is awaited or then() is called.
        const reading = db
          .select()
          .from(memoryChunks)
          .where(eq(memoryChunks.chatId, "s1"))
          .then((rows) => rows);
        await waitUntil(() => count(store.prepared, s2File) >= 1, "the second round waits for s2's file");
        assert.ok(resident(db).has("s1") && !resident(db).has("s2"));
        let flushed = false;
        const flushing = db._fileStore.flush().then(() => {
          flushed = true;
          changed();
        });
        await waitUntil(() => flushed || count(store.prepared, s2File) >= 2, "the flush settles or waits for s2");
        // Whatever the flush did meanwhile, every row must still be in a file on disk.
        assert.deepEqual(readTableIds(dir, "memory_chunks"), ["c-a1", "c-b1", "c-s1", "c-s2", "c-s2x"]);
        release();
        await waitFor(Promise.all([flushing, reading]), "the flush and the read finish");
        assert.deepEqual(readTableIds(dir, "memory_chunks"), ["c-a1", "c-b1", "c-s1", "c-s2", "c-s2x"]);
        assert.deepEqual(readShardIds(dir, "memory_chunks", "s2"), ["c-s2", "c-s2x"]);
        assertWaitedForExactlyWhatWasRead(store, "stray-flush");
      }),
  },
  {
    name: "a flush leaves the marks of a failed whole-table read alone until their chats load",
    run: async () => {
      let pause: Promise<void> | null = null;
      let paused = false;
      const testHooks: FileNativeStoreTestHooks = {
        beforeTableWrite: async (label) => {
          if (label !== fileKey("memory_chunks", "a") || !pause) return;
          paused = true;
          changed();
          await pause;
        },
      };
      await withWaitingStore("hold-back", { strays: true, testHooks }, async ({ db, dir, store }) => {
        // The whole-table read reads a, b and s1 (whose file holds a row of s2), then fails on s2's file. Its rows
        // are dropped and its files count as unread again, but reading s1's file marked s1 and s2 for writing.
        store.leftOut.add(fileKey("memory_chunks", "s2"));
        await assert.rejects(async () => {
          await db.select().from(memoryChunks);
        }, ShardFilesNotReadyError);
        assert.deepEqual(guard.violations, [fileKey("memory_chunks", "s2")]);
        guard.violations.length = 0;
        store.leftOut.clear();
        await db.update(memoryChunks).set({ content: "edited" }).where(eq(memoryChunks.chatId, "a"));
        const { open: release, opened } = gate();
        pause = opened;
        const flushing = db._fileStore.flush();
        await waitUntil(() => paused, "the flush is writing chat a's memory file");
        // While that flush writes, s1 and s2 load. The flush must not take them for chats emptied by deletes.
        assert.deepEqual(ids(await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "s1"))), ["c-s1"]);
        release();
        await waitFor(flushing, "the flush finishes");
        assert.deepEqual(readTableIds(dir, "memory_chunks"), ["c-a1", "c-b1", "c-s1", "c-s2", "c-s2x"]);
        await db._fileStore.flush();
        assert.deepEqual(readShardIds(dir, "memory_chunks", "s1"), ["c-s1"]);
        assert.deepEqual(readShardIds(dir, "memory_chunks", "s2"), ["c-s2", "c-s2x"]);
        assertWaitedForExactlyWhatWasRead(store, "hold-back");
      });
    },
  },
  ...[false, true].map((loadsMidTable) => ({
    name: loadsMidTable
      ? "a stray's chat that loads while the flush writes its table still waits for the next flush"
      : "a flush that is writing when a stray turns up does not write the stray chat's shard from that row alone",
    run: async () => {
      // The flush stops before the labelled writes until the case lets it go on.
      const pauses = new Map<string, { reached: boolean; go: () => void; opened: Promise<void> }>();
      const pauseAt = (label: string) => {
        const { open, opened } = gate();
        const entry = { reached: false, go: open, opened };
        pauses.set(label, entry);
        return entry;
      };
      const testHooks: FileNativeStoreTestHooks = {
        beforeTableWrite: async (label) => {
          const entry = pauses.get(label);
          if (!entry) return;
          pauses.delete(label);
          entry.reached = true;
          changed();
          await entry.opened;
        },
      };
      const name = loadsMidTable ? "stray-loads-mid-table" : "stray-mid-flush";
      await withWaitingStore(name, { strays: true, strayBackupOnly: true, testHooks }, async ({ db, dir, store }) => {
        // Chat a has changes in messages (written before memory_chunks) and in memory_chunks, so the flush writes both.
        await db.update(messages).set({ content: "edited" }).where(eq(messages.chatId, "a"));
        await db.update(memoryChunks).set({ content: "edited" }).where(eq(memoryChunks.chatId, "a"));
        const atMessages = pauseAt(fileKey("messages", "a"));
        // Chat a's memory group comes before s2's, so this stop falls after the flush grouped memory_chunks' rows.
        const atChunks = loadsMidTable ? pauseAt(fileKey("memory_chunks", "a")) : null;
        const flushing = db._fileStore.flush();
        await waitUntil(() => atMessages.reached, "the flush is writing chat a's messages file");
        // While it writes, s1 loads: its file holds a row of s2, whose own memory file is only a .bak, held back here.
        const s2File = fileKey("memory_chunks", "s2");
        const releaseS2 = store.hold(s2File);
        const reading = db
          .select()
          .from(memoryChunks)
          .where(eq(memoryChunks.chatId, "s1"))
          .then((rows) => rows);
        await waitUntil(() => count(store.prepared, s2File) >= 1, "the second round waits for s2's file");
        atMessages.go();
        if (atChunks) {
          // The flush grouped s2's stray alone; s2 then loads whole before the flush reaches that group.
          await waitUntil(() => atChunks.reached, "the flush is writing chat a's memory file");
          releaseS2();
          assert.deepEqual(ids(await waitFor(reading, "the read finishes")), ["c-s1"]);
          assert.ok(resident(db).has("s2"));
          atChunks.go();
          await waitFor(flushing, "the flush finishes");
        } else {
          await waitFor(flushing, "the flush finishes while s2's file is held back");
          releaseS2();
          assert.deepEqual(ids(await waitFor(reading, "the read finishes")), ["c-s1"]);
        }
        // A store reopened now would load every row: s2's .bak was not hidden behind a primary with the stray alone.
        assert.deepEqual(readTableIdsAsLoaded(dir, "memory_chunks"), ["c-a1", "c-b1", "c-s1", "c-s2", "c-s2x"]);
        assert.deepEqual(ids(await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "s2"))), [
          "c-s2",
          "c-s2x",
        ]);
        await db._fileStore.flush();
        assert.deepEqual(readShardIds(dir, "memory_chunks", "s2"), ["c-s2", "c-s2x"]);
        assert.deepEqual(readTableIds(dir, "memory_chunks"), ["c-a1", "c-b1", "c-s1", "c-s2", "c-s2x"]);
        assertWaitedForExactlyWhatWasRead(store, name);
      });
    },
  })),
  {
    name: "a flush that waits for a stray's chat while the store closes joins the close instead of failing",
    run: () =>
      withWaitingStore("stray-close", { strays: true }, async ({ db, dir, store }) => {
        const s2File = fileKey("memory_chunks", "s2");
        const release = store.hold(s2File);
        const reading = db
          .select()
          .from(memoryChunks)
          .where(eq(memoryChunks.chatId, "s1"))
          .then((rows) => rows);
        await waitUntil(() => count(store.prepared, s2File) >= 1, "the second round waits for s2's file");
        // An autosave flush (the store's own call, as its timer makes it) starts now, loads the stray's chat first and
        // waits; the store starts closing meanwhile.
        const flushing = store.flush();
        await waitUntil(() => count(store.prepared, s2File) >= 2, "the flush waits for s2's file");
        const closing = db._fileStore.close();
        release();
        await waitFor(flushing, "the flush finishes");
        await waitFor(closing, "the store closes");
        assert.deepEqual(ids(await waitFor(reading, "the read finishes")), ["c-s1"]);
        assert.deepEqual(readShardIds(dir, "memory_chunks", "s2"), ["c-s2", "c-s2x"]);
        assert.deepEqual(readTableIds(dir, "memory_chunks"), ["c-a1", "c-b1", "c-s1", "c-s2", "c-s2x"]);
        assertWaitedForExactlyWhatWasRead(store, "stray-close");
      }),
  },
  {
    name: "many operations on one chat at once read each of its files once",
    run: () =>
      withWaitingStore("concurrent", {}, async ({ db, dir, store }) => {
        const [first, chunks, , , runs, second] = await Promise.all([
          db.select().from(messages).where(eq(messages.chatId, "a")),
          db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "a")),
          db.insert(messages).values(messageRow("m-a3", "a", "a three")),
          db.update(messages).set({ content: "edited" }).where(eq(messages.id, "m-a1")),
          db.select().from(agentRuns).where(eq(agentRuns.chatId, "a")),
          db.select().from(messages).where(eq(messages.chatId, "a")),
        ]);
        for (const rows of [first, second]) assert.ok(ids(rows).includes("m-a1") && ids(rows).includes("m-a2"));
        assert.deepEqual(ids(chunks), ["c-a1"]);
        assert.deepEqual(ids(runs), ["r-a1"]);
        for (const file of new Set(guard.reads)) assert.equal(count(guard.reads, file), 1, `${file} was read once`);
        await db._fileStore.flush();
        assert.deepEqual(readShardIds(dir, "messages", "a"), ["m-a1", "m-a2", "m-a3"]);
        assertWaitedForExactlyWhatWasRead(store, "concurrent");
      }),
  },
  {
    name: "a whole-table read waits for every file of the table",
    run: () =>
      withWaitingStore("whole-table", {}, async ({ db, store }) => {
        assert.deepEqual(ids(await db.select().from(memoryChunks)), ["c-a1", "c-b1"]);
        assert.ok(db._fileStore.getFullyResidentLazyTables().has("memory_chunks"));
        assert.deepEqual(sorted(guard.reads), [fileKey("memory_chunks", "a"), fileKey("memory_chunks", "b")]);
        assertWaitedForExactlyWhatWasRead(store, "whole-table");
      }),
  },
  {
    name: "a peeked shard file waits before it is read, and its chat stays unloaded",
    run: () =>
      withWaitingStore("peek", {}, async ({ db, store }) => {
        const [shard] = await db._fileStore.peekShardFiles("messages", { chatId: "a" });
        assert.ok(shard);
        assert.deepEqual(ids((await shard.read()) as Row[]), ["m-a1", "m-a2"]);
        assert.ok(!resident(db).has("a"));
        assertWaitedForExactlyWhatWasRead(store, "peek");
      }),
  },
  {
    name: "a count waits for the files it counts: one chat, an evicted chat and a whole table",
    run: () =>
      withWaitingStore("count", {}, async ({ db, store }) => {
        assert.equal(await db.count(messages, eq(messages.chatId, "a")), 2);
        assert.ok(resident(db).has("a") && !resident(db).has("b"), "only the counted chat is loaded");
        const waits = store.waits;
        assert.equal(await db.count(messages, eq(messages.chatId, "a")), 2);
        assert.equal(store.waits, waits, "a loaded chat is counted without another wait");
        for (const chatId of ["b", "c", "d"]) await db.select().from(messages).where(eq(messages.chatId, chatId));
        await db._fileStore.trimResidentChatUnits(2);
        assert.ok(!resident(db).has("a"), "chat a was evicted");
        assert.equal(await db.count(messages, eq(messages.chatId, "a")), 2, "counting it loads it again");
        assert.equal(await db.count(memoryChunks), 2, "a whole table");
        assertWaitedForExactlyWhatWasRead(store, "count");
      }),
  },
  {
    name: "a count of a chat known only from a row in another chat's file waits for the rest of it",
    run: () =>
      withWaitingStore("count-stray", { strays: true }, async ({ db, store }) => {
        const s2File = fileKey("memory_chunks", "s2");
        const release = store.hold(s2File);
        const reading = db
          .select()
          .from(memoryChunks)
          .where(eq(memoryChunks.chatId, "s1"))
          .then((rows) => rows);
        await waitUntil(() => count(store.prepared, s2File) >= 1, "s1's file is read and s2's is waited for");
        // One of chat s2's two rows is in memory now.
        let counted: number | null = null;
        const counting = (async () => {
          counted = await db.count(memoryChunks, eq(memoryChunks.chatId, "s2"));
        })();
        // A count that fails is reported by the Promise.all below, not as an unhandled rejection.
        counting.catch(() => {});
        for (let turn = 0; turn < 5; turn += 1) await nextTick();
        assert.equal(counted, null, "no number for a chat that is not fully read");
        release();
        await Promise.all([counting, reading]);
        assert.equal(counted, 2);
        assertWaitedForExactlyWhatWasRead(store, "count-stray");
      }),
  },
  {
    name: "a committed count that waits while a transaction is open leaves out what the transaction wrote",
    run: () =>
      withWaitingStore("count-committed", {}, async ({ db, dir, store }) => {
        const committed = (chatId: string) => db.readCommitted(() => db.count(messages, eq(messages.chatId, chatId)));
        await assert.rejects(
          db.transaction(async (tx) => {
            await tx.insert(messages).values([messageRow("m-b2", "b", "b two"), messageRow("m-b3", "b", "b three")]);
            assert.equal(await tx.count(messages, eq(messages.chatId, "b")), 3, "the transaction counts its own rows");
            const outside = db._fileStore.outsideTransaction(() => Promise.all([committed("b"), committed("a")]));
            assert.deepEqual(await outside, [1, 2], "chat a, loaded meanwhile, is counted whole");
            throw new Error("roll back");
          }),
          /roll back/u,
        );
        assert.equal(await db.count(messages, eq(messages.chatId, "b")), 1);
        assert.equal(await db.count(messages, eq(messages.chatId, "a")), 2, "the rollback keeps the loaded chat");
        await db._fileStore.flush();
        assert.deepEqual(readShardIds(dir, "messages", "a"), ["m-a1", "m-a2"]);
        assertWaitedForExactlyWhatWasRead(store, "count-committed");
      }),
  },
  // The callers of count(), each on a chat whose files are not read yet, as right after the app opens (#11389).
  ...(
    [
      {
        name: "the message count of a chat waits for its files",
        run: async ({ db }) => assert.equal(await createChatsStorage(db).countMessages(ROLEPLAY_CHAT), 5),
      },
      {
        name: "the newest page of a chat's messages waits for its files",
        run: async ({ db }) => {
          const page = await createChatsStorage(db).listMessagesPaginated(ROLEPLAY_CHAT, 2);
          assert.deepEqual(
            page.map((message) => [message.id, message.rowid]),
            [
              ["m-rp4", 4],
              ["m-rp5", 5],
            ],
          );
        },
      },
      {
        name: "an older page of a chat's messages waits for its files, and a cursor of no message is still refused",
        run: async ({ db }) => {
          const chatsStorage = createChatsStorage(db);
          const { id, createdAt } = roleplayCursor;
          const page = await chatsStorage.listMessagesPaginated(ROLEPLAY_CHAT, 2, `${createdAt}|${id}`);
          assert.deepEqual(
            page.map((message) => [message.id, message.rowid]),
            [
              ["m-rp2", 2],
              ["m-rp3", 3],
            ],
          );
          await assert.rejects(
            chatsStorage.listMessagesPaginated(ROLEPLAY_CHAT, 2, `${createdAt}|m-gone`),
            InvalidMessageCursorError,
          );
        },
      },
      {
        name: "the trash count of a chat waits for its files",
        run: async ({ db }) => assert.equal(await createMessageTrashStorage(db).count(ROLEPLAY_CHAT), 1),
      },
      {
        name: "deleting a message waits for the chat's memory records, and the memory is pruned with it",
        run: async ({ db }) => {
          const chatsStorage = createChatsStorage(db);
          await createAdvancedMemoryService(db).deleteMessages(ROLEPLAY_CHAT, () =>
            chatsStorage.removeMessage("m-rp5"),
          );
          assert.equal(await chatsStorage.getMessage("m-rp5"), null, "the message is gone");
          const records = await db
            .select()
            .from(advancedMemoryRecords)
            .where(eq(advancedMemoryRecords.chatId, ROLEPLAY_CHAT));
          assert.deepEqual(ids(records), ["scene-m-rp1"], "the scene left without a message keeps no record");
        },
      },
    ] satisfies { name: string; run: (opened: Opened) => Promise<void> }[]
  ).map(({ name, run }) => ({
    name,
    run: () =>
      withWaitingStore("count-callers", { seedMore: seedRoleplay }, async (opened) => {
        assert.ok(!resident(opened.db).has(ROLEPLAY_CHAT));
        await run(opened);
        assertWaitedForExactlyWhatWasRead(opened.store, name);
      }),
  })),
  {
    name: "a package's table is registered with the rows an earlier start saved, and a save keeps them",
    run: () => {
      const { table, seedMore } = packageTable("package_wait_rows");
      return withWaitingStore("package-rows", { seedMore }, async ({ db, dir, store }) => {
        const before = tableFiles(dir, "package_wait_rows");
        const registering = db._fileStore.registerTables([table]);
        assert.ok(registering instanceof Promise, "the call answers a promise");
        await registering;
        assertWaitedForExactlyWhatWasRead(store, "package rows");
        assert.deepEqual(await db.select().from(table).where(eq(table.id, "two")), [{ id: "two", body: "saved two" }]);
        await db.insert(table).values({ id: "three", body: "new" });
        await db._fileStore.flush();
        assert.deepEqual(readTableIds(dir, "package_wait_rows"), ["one", "three", "two"]);
        const { "one.json": one, "two.json": two } = tableFiles(dir, "package_wait_rows");
        assert.deepEqual({ "one.json": one, "two.json": two }, before, "the saved rows' files were not written");
      });
    },
  },
  {
    name: "a flush while a package table's files are read writes nothing over them, and the table is not there yet",
    run: () => {
      const { table, seedMore } = packageTable("package_wait_flush");
      return withWaitingStore("package-flush", { seedMore }, async ({ db, dir, store }) => {
        const before = tableFiles(dir, "package_wait_flush");
        const release = store.hold(fileKey("package_wait_flush", "two"));
        const registering = db._fileStore.registerTables([table]);
        await waitUntil(() => store.waits === 1, "the table's files are waited for");
        assert.ok(!FILE_BACKED_TABLES.includes("package_wait_flush"), "no registry has the table yet");
        // What a caller that did not await the promise gets.
        await assert.rejects(async () => {
          await db.insert(table).values({ id: "early", body: "too early" });
        }, /Unsupported table: package_wait_flush/u);
        await db.update(chats).set({ name: "renamed" }).where(eq(chats.id, "a"));
        await db._fileStore.flush();
        assert.deepEqual(tableFiles(dir, "package_wait_flush"), before);
        const manifest = JSON.parse(realReadFileSync(join(dir, "manifest.json"), "utf8")) as { tables: Row };
        assert.ok(!("package_wait_flush" in manifest.tables), "the manifest does not count it as empty");
        release();
        await registering;
        assert.deepEqual(ids(await db.select().from(table)), ["one", "two"]);
        await db._fileStore.flush();
        assert.deepEqual(tableFiles(dir, "package_wait_flush"), before);
        assertWaitedForExactlyWhatWasRead(store, "package flush");
      });
    },
  },
  {
    name: "one name registered twice at once gives one table, with the first definition",
    run: () => {
      const { table, seedMore } = packageTable("package_wait_twice");
      const other = fileTable("package_wait_twice", { id: text("id").primaryKey(), other: text("other") });
      return withWaitingStore("package-twice", { seedMore }, async ({ db, store }) => {
        const release = store.hold(fileKey("package_wait_twice", "one"));
        const registering = [table, other, table].map((definition) => db._fileStore.registerTables([definition]));
        await waitUntil(() => store.waits > 0, "the table's files are waited for");
        release();
        await Promise.all(registering);
        assert.equal(count([...FILE_BACKED_TABLES], "package_wait_twice"), 1);
        assert.equal(store.waits, 1, "the files were read once");
        assert.deepEqual(await db.select().from(table).where(eq(table.id, "one")), [{ id: "one", body: "saved one" }]);
        // A package started again, with the table in use.
        await db.insert(table).values({ id: "three", body: "new" });
        await db._fileStore.registerTables([table]);
        assert.deepEqual(ids(await db.select().from(table)), ["one", "three", "two"]);
        assert.equal(store.waits, 1);
      });
    },
  },
  ...(
    [
      {
        what: "the host cannot fetch",
        slug: "fetch",
        fail: (store) => (store.rejectNext = new Error("files unavailable")),
        error: /files unavailable/u,
      },
      {
        what: "the host left out",
        slug: "left_out",
        fail: (store) => store.leftOut.add(fileKey("package_wait_left_out", "two")),
        error: ShardFilesNotReadyError,
      },
      {
        what: "the host's storage refuses to read",
        slug: "refused",
        fail: (_, dir) => guard.refused.add(shardPath(dir, "package_wait_refused", "two")),
        error: /EIO/u,
      },
    ] satisfies {
      what: string;
      slug: string;
      fail: (store: WaitingStore, dir: string) => unknown;
      error: RegExp | typeof ShardFilesNotReadyError;
    }[]
  ).map(({ what, slug, fail, error }) => ({
    name: `a package table with a file ${what} stays unregistered, its files as they were, and a later call registers it`,
    run: () => {
      const name = `package_wait_${slug}`;
      const { table, seedMore } = packageTable(name);
      const [earlier, later] = ["before", "after"].map((at) => packageTable(`${name}_${at}`).table);
      const seedDamaged = (dir: string) => {
        seedMore(dir);
        // Read before the one that fails: alone it would be moved aside. The one that fails has a .bak.
        writeFileSync(shardPath(dir, name, "damaged"), "{not json", "utf8");
        writeFileSync(`${shardPath(dir, name, "two")}.bak`, JSON.stringify([{ id: "two", body: "older" }]), "utf8");
      };
      return withWaitingStore(`package-${slug}`, { seedMore: seedDamaged }, async ({ db, dir, store }) => {
        const before = tableFiles(dir, name);
        // `earlier` has no file, so nothing is waited for and `fail` meets the table's own wait.
        fail(store, dir);
        await assert.rejects(async () => db._fileStore.registerTables([earlier, table, later]), error);
        assert.ok(!FILE_BACKED_TABLES.includes(name), "the name is in no registry");
        assert.ok(FILE_BACKED_TABLES.includes(`${name}_before`), "the table before it is registered");
        assert.ok(!FILE_BACKED_TABLES.includes(`${name}_after`), "the one after it is not");
        await db._fileStore.flush();
        assert.deepEqual(tableFiles(dir, name), before, "no file was moved, written or removed");
        store.leftOut.clear();
        guard.refused.clear();
        guard.violations.length = 0;
        await db._fileStore.registerTables([table]);
        assert.deepEqual(ids(await db.select().from(table)), ["one", "two"]);
        assert.deepEqual(await db.select().from(table).where(eq(table.id, "two")), [{ id: "two", body: "saved two" }]);
        // Now the damaged file is moved aside, as on a computer.
        assert.deepEqual(
          db._fileStore.getQuarantinedTables().map((entry) => entry.table),
          [name],
        );
      });
    },
  })),
  {
    name: "a damaged package table file whose backup the host's storage refuses to read stays, and is recovered later",
    run: () => {
      const name = "package_wait_backup";
      const { table, seedMore } = packageTable(name);
      const seedDamaged = (dir: string) => {
        seedMore(dir);
        writeFileSync(shardPath(dir, name, "two"), "{not json", "utf8");
        writeFileSync(`${shardPath(dir, name, "two")}.bak`, JSON.stringify([{ id: "two", body: "older" }]), "utf8");
        // A sound file needs no backup, so a refused one does not keep the table out.
        writeFileSync(`${shardPath(dir, name, "one")}.bak`, "[]", "utf8");
        guard.refused.add(`${shardPath(dir, name, "one")}.bak`);
      };
      return withWaitingStore("package-backup", { seedMore: seedDamaged }, async ({ db, dir }) => {
        const before = tableFiles(dir, name);
        const backup = `${shardPath(dir, name, "two")}.bak`;
        guard.refused.add(backup);
        await assert.rejects(async () => db._fileStore.registerTables([table]), /EIO/u);
        assert.ok(!FILE_BACKED_TABLES.includes(name), "the name is in no registry");
        await db._fileStore.flush();
        assert.deepEqual(tableFiles(dir, name), before, "no file was moved, written or removed");
        guard.refused.delete(backup);
        await db._fileStore.registerTables([table]);
        assert.deepEqual(await db.select().from(table).where(eq(table.id, "two")), [{ id: "two", body: "older" }]);
        assert.deepEqual(ids(await db.select().from(table)), ["one", "two"]);
        assert.deepEqual(db._fileStore.getQuarantinedTables(), []);
        guard.refused.clear();
      });
    },
  },
  {
    name: "a package's table is checked before anything is waited for",
    run: () =>
      withWaitingStore("package-names", {}, async ({ db, dir, store }) => {
        const names = readdirSync(join(dir, "tables"));
        await db._fileStore.registerTables([
          fileTable("../chats", { id: text("id").primaryKey() }),
          fileTable("package_wait_keyless", { body: text("body").notNull() }),
          fileTable("messages", { id: text("id").primaryKey() }),
          "not a table",
        ]);
        assert.equal(store.waits, 0);
        assert.ok(!FILE_BACKED_TABLES.includes("../chats") && !FILE_BACKED_TABLES.includes("package_wait_keyless"));
        await db._fileStore.flush();
        assert.deepEqual(readdirSync(join(dir, "tables")), names);
      }),
  },
  {
    name: "a file the host did not make readable fails with the named error and leaves the chat unloaded",
    run: () =>
      withWaitingStore("left-out", {}, async ({ db, dir, store }) => {
        const chunkFile = fileKey("memory_chunks", "a");
        store.leftOut.add(chunkFile);
        await assert.rejects(async () => {
          await db.select().from(messages).where(eq(messages.chatId, "a"));
        }, ShardFilesNotReadyError);
        assert.ok(!resident(db).has("a"), "chat a is not marked loaded with its memory rows missing");
        // A flush would write chat a's shards: it has to load the chat whole first, and fails while it cannot.
        await assert.rejects(db._fileStore.flush(), ShardFilesNotReadyError);
        assert.deepEqual(guard.violations, [chunkFile, chunkFile], "only the left-out file was refused");
        guard.violations.length = 0;
        store.leftOut.clear();
        assert.deepEqual(ids(await db.select().from(memoryChunks).where(eq(memoryChunks.chatId, "a"))), ["c-a1"]);
        assert.deepEqual(ids(await db.select().from(messages).where(eq(messages.chatId, "a"))), ["m-a1", "m-a2"]);
        await db._fileStore.flush();
        assert.deepEqual(readShardIds(dir, "messages", "a"), ["m-a1", "m-a2"]);
        assert.deepEqual(readShardIds(dir, "memory_chunks", "a"), ["c-a1"]);
        assert.deepEqual(readShardIds(dir, "message_swipes", "a"), ["s-a1"]);
      }),
  },
  {
    name: "a wait that rejects reaches the caller and loads nothing",
    run: () =>
      withWaitingStore("rejected", {}, async ({ db, store }) => {
        store.rejectNext = new Error("files unavailable");
        await assert.rejects(async () => {
          await db.select().from(messages).where(eq(messages.chatId, "b"));
        }, /files unavailable/u);
        assert.ok(!resident(db).has("b"));
        assert.deepEqual(guard.reads, []);
        assert.deepEqual(ids(await db.select().from(messages).where(eq(messages.chatId, "b"))), ["m-b1"]);
      }),
  },
  {
    name: "a case waits out a slow write, and one that gets stuck while it holds a flush back says what it waited for",
    run: async () => {
      const held = gate();
      let writing = false;
      const testHooks: FileNativeStoreTestHooks = {
        beforeTableWrite: async () => {
          if (writing) return;
          // A slow disk. waitUntil gave up after 2,000 turns of the event loop, and closing the store then waited for
          // the flush the failed case still held back, so the process ended before the case's error was shown (#11270).
          await new Promise((resolve) => setTimeout(resolve, 200));
          writing = true;
          changed();
          await held.opened;
        },
      };
      await assert.rejects(
        withWaitingStore("held-flush", { testHooks }, async ({ db }) => {
          await db.update(messages).set({ content: "edited" }).where(eq(messages.chatId, "a"));
          const flushing = db._fileStore.flush();
          await waitUntil(() => writing, "the flush is writing");
          await waitFor(flushing, "the flush that is held back finishes");
        }),
        /could make this happen: the flush that is held back finishes$/u,
      );
      assert.equal(guard.tablesDir, "", "the failed case's store was closed");
    },
  },
  {
    name: "without the step a first touch reads at once, with no asynchronous turn more than before",
    run: async () => {
      assert.equal(Reflect.get(FileTableDiskStore.prototype, "waitForShardFiles"), undefined);
      const dir = mkdtempSync(join(tmpdir(), "marinara-shard-wait-node-"));
      process.env.FILE_STORAGE_DIR = dir;
      seed(dir);
      const { table, seedMore } = packageTable("package_wait_node");
      seedMore(dir);
      const db = await waitFor(createFileNativeDB(), "the store opens");
      try {
        // Packages built for older Engines do not await the call.
        assert.equal(db._fileStore.registerTables([table]), undefined);
        assert.equal(db.count(table), 2, "the table is there with its rows as the call returns");
        /** Microtask turns until the operation settles: the asynchronous steps it takes. */
        const turns = (operation: () => PromiseLike<unknown>) =>
          new Promise<number>((resolve, reject) => {
            let taken = 0;
            let settled = false;
            operation().then(
              () => (settled = true),
              (error: unknown) => {
                settled = true;
                reject(error);
              },
            );
            const step = () => {
              if (settled) return resolve(taken);
              // An operation that waits for more than microtasks would keep this loop going for ever.
              if (taken === 1_000) return resolve(Infinity);
              taken += 1;
              queueMicrotask(step);
            };
            queueMicrotask(step);
          });
        const measured = {
          selectFirst: await turns(() => db.select().from(messages).where(eq(messages.chatId, "a"))),
          selectAgain: await turns(() => db.select().from(messages).where(eq(messages.chatId, "a"))),
          insertFirst: await turns(() => db.insert(messages).values(messageRow("m-b2", "b", "b two"))),
          insertAgain: await turns(() => db.insert(messages).values(messageRow("m-b3", "b", "b three"))),
          updateFirst: await turns(() => db.update(messages).set({ content: "z" }).where(eq(messages.chatId, "c"))),
          updateAgain: await turns(() => db.update(messages).set({ content: "w" }).where(eq(messages.chatId, "c"))),
          deleteFirst: await turns(() => db.delete(messages).where(eq(messages.chatId, "d"))),
          deleteAgain: await turns(() => db.delete(messages).where(eq(messages.chatId, "d"))),
          transactionFirst: await turns(() =>
            db.transaction(async (tx) => {
              await tx.select().from(messages).where(eq(messages.chatId, "x"));
            }),
          ),
          transactionAgain: await turns(() =>
            db.transaction(async (tx) => {
              await tx.select().from(messages).where(eq(messages.chatId, "x"));
            }),
          ),
        };
        // Measured on staging before the step existed: a first touch takes as many turns as a chat already loaded.
        assert.deepEqual(measured, {
          selectFirst: 0,
          selectAgain: 0,
          insertFirst: 4,
          insertAgain: 4,
          updateFirst: 4,
          updateAgain: 4,
          deleteFirst: 4,
          deleteAgain: 4,
          transactionFirst: 5,
          transactionAgain: 5,
        });
        assert.equal(db.count(messages, eq(messages.chatId, "b")), 3, "count() loads synchronously");
      } finally {
        await waitFor(db._fileStore.close(), "the store closes");
        rmSync(dir, { recursive: true, force: true });
      }
    },
  },
]);

fs.readFileSync = realReadFileSync;
syncBuiltinESMExports();
