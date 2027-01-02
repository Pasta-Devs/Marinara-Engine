// What a start learns from the `messages` shard files is kept for the next one in storage/message-index-cache.json
// (#11270, platform/message-index-cache.ts), and a file whose size and time did not change is not read again. The
// message files stay the only truth:
// - a start with the kept file learns exactly what one without it learns: the chat of every id, the misfiled rows, the
//   files found and the count, over folders with strays, duplicate ids, unassigned rows and files that need repair;
// - any other size or time, a new file or a missing one is read or dropped, and a damaged or outdated kept file is
//   ignored whole;
// - a file that needed repair, that was just written, or that changed while it was read is never kept;
// - a kept entry that is wrong all the same loses no row;
// - it is written once, only when asked, only when the start learned something, and a failed write harms nothing.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs, { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runNamedCases } from "../fixtures/named-cases.ts";
import { makeTempStore } from "../fixtures/temp-store.ts";

const EAGER_CHILD = "--eager-start";
const temp = makeTempStore("message-index-cache");
process.env.LOG_LEVEL = "silent";
const { eq } = await import("../../../packages/server/src/db/file-query.ts");
const { encodeShardKey, fileNativeDBForStore, STORAGE_VERSION } =
  await import("../../../packages/server/src/db/file-backed-store.ts");
const { MESSAGE_INDEX_CACHE_FILENAME } = await import("../../../packages/server/src/platform/message-index-cache.ts");
const { UNASSIGNED_SHARD_KEY } = await import("../../../packages/server/src/db/file-table-rows.ts");
const { messages, messageSwipes } = await import("../../../packages/server/src/db/schema/index.ts");
const { FileTableDiskStore } = await import("../../../packages/server/src/platform/file-table-disk.ts");

type Store = InstanceType<typeof FileTableDiskStore>;
type Kept = {
  format: unknown;
  storageVersion: unknown;
  files: Array<{ name: string; size: number; mtimeMs: number; ids: string[]; owners: Array<[number, string]> }>;
};

// ── Folders ──

let folders = 0;
const newFolder = () => join(temp.dir, `store-${(folders += 1)}`);
/** The same folder again, every file with its size and time. */
function copyOf(dir: string) {
  const copy = newFolder();
  cpSync(dir, copy, { recursive: true, preserveTimestamps: true });
  return copy;
}
const messagesDir = (dir: string) => join(dir, "tables", "messages");
const shardPath = (dir: string, key: string, table = "messages") =>
  join(dir, "tables", table, `${encodeShardKey(key)}.json`);
const cachePath = (dir: string) => join(dir, MESSAGE_INDEX_CACHE_FILENAME);
const readKept = (dir: string) => JSON.parse(readFileSync(cachePath(dir), "utf8")) as Kept;

let time = Date.UTC(2026, 0, 1) / 1000;
/** Gives a file a time none here had before, long enough ago for a start to keep what it reads. */
function age(path: string) {
  time += 60;
  fs.utimesSync(path, time, time);
}
/** Ages the message files a start or a save just wrote. */
function ageWritten(dir: string) {
  for (const name of readdirSync(messagesDir(dir))) {
    const path = join(messagesDir(dir), name);
    if (statSync(path).mtimeMs / 1000 > time) age(path);
  }
}

const row = (id: string, chatId?: string, content = `the text of ${id}`) => ({
  id,
  ...(chatId === undefined ? {} : { chatId }),
  role: "user",
  content,
  createdAt: "2026-01-01T10:00:00.000Z",
});
const swipe = (id: string, messageId: string) => ({ id, messageId, index: 0, content: `the text of ${id}` });
function write(path: string, content: unknown) {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, typeof content === "string" ? content : JSON.stringify(content), "utf8");
  age(path);
}

const LONG_ID = "L".repeat(200);
/** Files that need repair whenever they are read. */
const NEEDS_BACKUP = "chat-h";
const BACKUP_ONLY = "chat-i";
const SOME_MALFORMED = "chat-k";
/** Files the first start sets aside. */
const ALL_MALFORMED = "chat-j";
const UNRECOVERABLE = "chat-l";

/** A folder with every kind of message file a start can meet. */
function mixedFolder() {
  const dir = newFolder();
  const file = (key: string, content: unknown) => write(shardPath(dir, key), content);
  file("chat-a", [row("a1", "chat-a"), row("a2", "chat-a")]);
  file("Chat B/ü", [row("b1", "Chat B/ü")]);
  // Rows of two other chats, one between this chat's own.
  file("chat-c", [row("c1", "chat-c"), row("a-stray", "chat-a"), row("c2", "chat-c"), row("d-stray", "chat-d")]);
  // One id in two files, each in its own chat's.
  file("chat-d", [row("twice", "chat-d"), row("d1", "chat-d")]);
  file("chat-e", [row("e1", "chat-e"), row("twice", "chat-e")]);
  file("chat-f", [{ ...row("f1"), chat_id: "chat-f" }, { role: "user", content: "no id" }, row("f2", "chat-f")]);
  file("chat-g", [row("g1", "chat-g"), row("nobody-1"), row("nobody-2", "")]);
  file(UNASSIGNED_SHARD_KEY, [row("nobody-3")]);
  file("chat-m", []);
  file(LONG_ID, [row("long-1", LONG_ID)]);
  file(NEEDS_BACKUP, "[{");
  write(`${shardPath(dir, NEEDS_BACKUP)}.bak`, [row("h1", NEEDS_BACKUP)]);
  write(`${shardPath(dir, BACKUP_ONLY)}.bak`, [row("i1", BACKUP_ONLY)]);
  file(SOME_MALFORMED, [row("k1", SOME_MALFORMED), "not a row", 7]);
  file(ALL_MALFORMED, ["not a row", null]);
  file(UNRECOVERABLE, "{");
  write(`${shardPath(dir, UNRECOVERABLE)}.bak`, "{}");
  return dir;
}

/** What the files themselves say, worked out here from their rows. */
function truthOf(dir: string) {
  const index = new Map<string, string>();
  const strays = new Map<string, Set<string>>();
  const found = new Set<string>();
  const present = readdirSync(messagesDir(dir)).filter((name) => /^[^.]+\.json(\.bak)?$/u.test(name));
  for (const name of [...new Set(present.map((entry) => entry.replace(/\.json(\.bak)?$/u, "")))].sort()) {
    let rows: unknown;
    for (const file of [`${name}.json`, `${name}.json.bak`]) {
      try {
        rows ??= JSON.parse(readFileSync(join(messagesDir(dir), file), "utf8"));
      } catch {
        // The next one.
      }
    }
    const records = Array.isArray(rows) ? rows.filter((value) => typeof value === "object" && value !== null) : null;
    if (!records || (records.length === 0 && (rows as unknown[]).length > 0)) continue;
    found.add(name);
    for (const { id, chatId, chat_id } of records as Array<Record<string, unknown>>) {
      if (typeof id !== "string") continue;
      const owner = String(chatId || chat_id || UNASSIGNED_SHARD_KEY);
      index.set(id, owner);
      if (encodeShardKey(owner) !== name) strays.set(owner, (strays.get(owner) ?? new Set()).add(name));
    }
  }
  return { index, strays, found };
}

// ── Starts ──

const open = new Set<Store>();
async function start(dir: string) {
  const store = new FileTableDiskStore(dir, STORAGE_VERSION);
  await store.initialize();
  open.add(store);
  return store;
}
async function stop(store: Store) {
  open.delete(store);
  await store.close();
}
/** Starts, keeps what it learned as the server does once it answers, and stops. */
async function startAndKeep(dir: string) {
  const store = await start(dir);
  await store.saveMessageIndexCache();
  await stop(store);
}
/** What a start put in the store's own maps, in their order. */
function learned(store: Store) {
  const inside = store as unknown as {
    messageShardIndex: Map<string, string>;
    messageStrayFilesByUnit: Map<string, Set<string>>;
    lazyDiscoveredShards: Map<string, Set<string>>;
    knownShardFiles: Map<string, Set<string>>;
  };
  return {
    index: [...inside.messageShardIndex],
    strays: [...inside.messageStrayFilesByUnit].map(([key, files]) => [key, [...files]]),
    found: [...inside.lazyDiscoveredShards.get("messages")!],
    known: [...inside.knownShardFiles.get("messages")!],
    quarantined: store.getQuarantinedTables().length,
  };
}
/** Starts and says what it learned and which message files it read, by name. */
async function startAndLook(dir: string) {
  const read: string[] = [];
  const original = fs.readFileSync;
  fs.readFileSync = ((path: string, ...rest: []) => {
    if (typeof path === "string" && path.startsWith(messagesDir(dir)))
      read.push(path.slice(messagesDir(dir).length + 1));
    return original(path, ...rest);
  }) as typeof original;
  syncBuiltinESMExports();
  try {
    const store = await start(dir);
    const result = { ...learned(store), read };
    await stop(store);
    return result;
  } finally {
    fs.readFileSync = original;
    syncBuiltinESMExports();
  }
}
const nameOf = (key: string) => `${encodeShardKey(key)}.json`;

/** A folder of sound files with a kept index that covers them all. */
async function keptFolder(chats: Record<string, unknown[]> = { "chat-a": [row("a1", "chat-a"), row("a2", "chat-a")] }) {
  const dir = newFolder();
  for (const [key, rows] of Object.entries(chats)) write(shardPath(dir, key), rows);
  await startAndKeep(dir);
  assert.deepEqual(
    readKept(dir).files.map(({ name }) => name),
    Object.keys(chats).map(encodeShardKey).sort(),
  );
  return dir;
}
const threeChats = () => ({
  "chat-a": [row("a1", "chat-a"), row("a2", "chat-a")],
  "chat-b": [row("b1", "chat-b")],
  "chat-c": [row("c1", "chat-c"), row("a-stray", "chat-a")],
});

/** What a start that has to read every message file learns. */
async function learnedWithout(dir: string) {
  const bare = copyOf(dir);
  rmSync(cachePath(bare), { force: true });
  const { read: _read, ...rest } = await startAndLook(bare);
  return rest;
}
async function assertLearnsTheSame(dir: string, reads: string[]) {
  const expected = await learnedWithout(dir);
  const truth = truthOf(dir);
  const { read, ...rest } = await startAndLook(dir);
  assert.deepEqual(rest, expected);
  assert.deepEqual(new Map(rest.index as Array<[string, string]>), truth.index);
  assert.deepEqual(read.sort(), reads.sort());
}

try {
  if (process.argv.includes(EAGER_CHILD)) {
    // The child of the eager case below: one start that keeps what it can.
    await startAndKeep(process.argv.at(-1)!);
  } else if (process.env.MARINARA_EAGER_STORAGE === "1" || process.env.MARINARA_EAGER_STORAGE === "true") {
    console.log("Message index cache regressions skipped: MARINARA_EAGER_STORAGE is set, and nothing is kept then.");
  } else {
    await main();
  }
} finally {
  await temp.remove();
}

async function main() {
  await runNamedCases([
    {
      name: "a start with the kept index learns what a start without it learns, in every kind of folder",
      run: async () => {
        const dir = mixedFolder();
        const truth = truthOf(dir);
        assert.equal(truth.index.get("twice"), "chat-e");
        assert.deepEqual(truth.strays.get("chat-a"), new Set(["chat-c"]));
        const store = await start(dir);
        const first = learned(store);
        assert.deepEqual(first.index, [...truth.index]);
        assert.deepEqual(new Map(first.strays.map(([key, files]) => [key, new Set(files)] as never)), truth.strays);
        assert.deepEqual(new Set(first.found), truth.found);
        assert.equal(first.quarantined, 2, "the malformed file and the unreadable one are set aside");
        await store.saveMessageIndexCache();
        await stop(store);

        const names = () => readKept(dir).files.map(({ name }) => name);
        for (const key of [NEEDS_BACKUP, BACKUP_ONLY, SOME_MALFORMED, ALL_MALFORMED, UNRECOVERABLE]) {
          assert.ok(!names().includes(encodeShardKey(key)), `${key} needed repair, so it is not kept`);
        }
        // The start moved the unassigned rows out of chat-g's file; those two files changed and are read once more.
        ageWritten(dir);
        const needRepair = [nameOf(NEEDS_BACKUP), `${nameOf(NEEDS_BACKUP)}.bak`, `${nameOf(BACKUP_ONLY)}.bak`];
        needRepair.push(nameOf(SOME_MALFORMED));
        // The unassigned rows are always loaded: that is the file's second read.
        const unassigned = nameOf(UNASSIGNED_SHARD_KEY);
        await assertLearnsTheSame(dir, [...needRepair, nameOf("chat-g"), unassigned, unassigned]);
        await startAndKeep(dir);
        await assertLearnsTheSame(dir, [...needRepair, unassigned]);
        for (const key of ["chat-a", "Chat B/ü", "chat-c", "chat-d", "chat-e", "chat-f", "chat-g", "chat-m", LONG_ID]) {
          assert.ok(names().includes(encodeShardKey(key)), `${key} is kept`);
        }

        // Once a chat is opened its file is repaired, and the next start keeps it.
        const repairing = await start(dir);
        const db = fileNativeDBForStore(repairing, dir);
        assert.deepEqual(
          (await db.select().from(messages).where(eq(messages.chatId, NEEDS_BACKUP))).map(({ id }) => id),
          ["h1"],
        );
        await stop(repairing);
        ageWritten(dir);
        await startAndKeep(dir);
        assert.ok(names().includes(encodeShardKey(NEEDS_BACKUP)));
        needRepair.splice(0, 2);
        await assertLearnsTheSame(dir, [...needRepair, unassigned]);
      },
    },
    {
      name: "only a file with another size or time is read again, and a missing one is forgotten",
      run: async () => {
        const dir = await keptFolder(threeChats());
        await assertLearnsTheSame(dir, []);
        const path = shardPath(dir, "chat-b");
        const { mtimeMs, size } = statSync(path);
        const asLong = (id: string) => [row(id, "chat-b")];

        // The same size and an older time, as when an older copy is put back.
        const older = copyOf(dir);
        write(shardPath(older, "chat-b"), asLong("b2"));
        assert.equal(statSync(shardPath(older, "chat-b")).size, size);
        fs.utimesSync(shardPath(older, "chat-b"), mtimeMs / 1000 - 5, mtimeMs / 1000 - 5);
        await assertLearnsTheSame(older, [nameOf("chat-b")]);

        // The same time and another size.
        const longer = copyOf(dir);
        write(shardPath(longer, "chat-b"), [...asLong("b1"), row("b3", "chat-b")]);
        fs.utimesSync(shardPath(longer, "chat-b"), mtimeMs / 1000, mtimeMs / 1000);
        await assertLearnsTheSame(longer, [nameOf("chat-b")]);

        const other = copyOf(dir);
        rmSync(shardPath(other, "chat-c"));
        write(shardPath(other, "chat-n"), [row("n1", "chat-n"), row("b-stray", "chat-b")]);
        await assertLearnsTheSame(other, [nameOf("chat-n")]);
        await startAndKeep(other);
        assert.deepEqual(
          readKept(other).files.map(({ name }) => name),
          ["chat-a", "chat-b", "chat-n"],
        );
        await assertLearnsTheSame(other, []);

        // Only the .bak is left: it is read and repaired as without the kept index.
        const lone = copyOf(dir);
        fs.renameSync(shardPath(lone, "chat-b"), `${shardPath(lone, "chat-b")}.bak`);
        await assertLearnsTheSame(lone, [`${nameOf("chat-b")}.bak`]);
      },
    },
    {
      name: "a damaged or outdated kept index is ignored whole",
      run: async () => {
        const dir = await keptFolder(threeChats());
        const kept = readKept(dir);
        const files = kept.files.map(({ name }) => `${name}.json`);
        // Were any part of it used, its wrong ids would show.
        const lying = (change: (kept: Kept) => unknown): string => {
          const copy = structuredClone(kept);
          copy.files[1]!.ids = copy.files[1]!.ids.map((id) => `wrong-${id}`);
          return JSON.stringify(change(copy) ?? copy);
        };
        const first = (change: (file: Record<string, unknown>) => void) =>
          lying((copy) => change(copy.files[0] as unknown as Record<string, unknown>));
        const whole = lying(() => undefined);
        const damaged: Record<string, string> = {
          empty: "",
          "cut short": whole.slice(0, -20),
          "filled with zeros": "\0".repeat(whole.length),
          null: "null",
          "a list": lying((copy) => copy.files),
          "of another format": lying((copy) => void (copy.format = 2)),
          "with its format as text": lying((copy) => void (copy.format = "1")),
          "of another storage version": lying((copy) => void (copy.storageVersion = STORAGE_VERSION - 1)),
          "without files": lying((copy) => void delete (copy as Partial<Kept>).files),
          "with files by name": lying((copy) => void ((copy as { files: unknown }).files = { ...copy.files })),
          "with a file twice": lying((copy) => void copy.files.push(copy.files[0]!)),
          "with a file that is null": lying((copy) => void copy.files.push(null as never)),
          "with a file without a name": first((file) => void delete file.name),
          "with a negative size": first((file) => void (file.size = -1)),
          "with a size as text": first((file) => void (file.size = String(file.size))),
          "without a time": first((file) => void (file.mtimeMs = null)),
          "with a time of zero": first((file) => void (file.mtimeMs = 0)),
          "without ids": first((file) => void delete file.ids),
          "with a number among the ids": first((file) => void (file.ids = ["a1", 2])),
          "without owners": first((file) => void (file.owners = [])),
          "with owners from the second id on": first((file) => void (file.owners = [[1, "chat-a"]])),
          "with an owner past the last id": first((file) => {
            file.owners = [
              [0, "chat-a"],
              [2, "chat-b"],
            ];
          }),
          "with owners out of order": first((file) => {
            file.owners = [
              [0, "chat-a"],
              [1, "chat-b"],
              [1, "chat-a"],
            ];
          }),
          "with an owner without a name": first((file) => void (file.owners = [[0, ""]])),
          "with an owner that is no pair": first((file) => void (file.owners = [[0]])),
        };
        for (const [what, content] of Object.entries(damaged)) {
          writeFileSync(cachePath(dir), content, "utf8");
          await assertLearnsTheSame(dir, files).catch((error: Error) => {
            throw new Error(`${what}: ${error.message}`, { cause: error });
          });
        }
        // The next start that keeps its index replaces it.
        await startAndKeep(dir);
        assert.deepEqual(readKept(dir), kept);
      },
    },
    {
      name: "a file just written, changed during its read or without a time is not kept",
      run: async () => {
        const dir = newFolder();
        for (const [key, rows] of Object.entries(threeChats())) write(shardPath(dir, key), rows);
        const now = Date.now() / 1000;
        fs.utimesSync(shardPath(dir, "chat-a"), now, now);
        // The time a storage that knows none reports.
        fs.utimesSync(shardPath(dir, "chat-c"), 0, 0);
        const changing = shardPath(dir, "chat-b");
        const original = fs.readFileSync;
        fs.readFileSync = ((path: string, ...rest: []) => {
          if (path === changing) {
            fs.readFileSync = original;
            syncBuiltinESMExports();
            write(changing, [row("b2", "chat-b")]);
          }
          return original(path, ...rest);
        }) as typeof original;
        syncBuiltinESMExports();
        const store = await start(dir);
        assert.ok(learned(store).index.some(([id]) => id === "b2"));
        await store.saveMessageIndexCache();
        await stop(store);
        assert.equal(existsSync(cachePath(dir)), false, "nothing could be kept");
        age(shardPath(dir, "chat-a"));
        age(shardPath(dir, "chat-c"));
        await startAndKeep(dir);
        assert.equal(readKept(dir).files.length, 3);
        await assertLearnsTheSame(dir, []);
      },
    },
    {
      name: "a wrong entry whose size and time still match loses no row, whatever is opened or written first",
      run: async () => {
        const dir = newFolder();
        const texts: Record<string, unknown[]> = {
          "chat-a": [row("a1", "chat-a"), row("a2", "chat-a")],
          "chat-b": [row("b1", "chat-b"), row("moved", "chat-b")],
          "chat-c": [row("c1", "chat-c"), row("b-stray", "chat-b")],
        };
        const swipes: Record<string, unknown[]> = {
          "chat-a": [swipe("s-a1", "a1"), swipe("s-a2", "a2")],
          "chat-b": [swipe("s-b1", "b1"), swipe("s-moved", "moved"), swipe("s-b-stray", "b-stray")],
          "chat-c": [swipe("s-c1", "c1")],
        };
        for (const [key, rows] of Object.entries(texts)) write(shardPath(dir, key), rows);
        for (const [key, rows] of Object.entries(swipes)) write(shardPath(dir, key, "message_swipes"), rows);
        await startAndKeep(dir);
        // As if each file had held other rows at the same size and time: a message it no longer has, none of the new
        // one, a message that has moved since, and no word of the stray.
        const kept = readKept(dir);
        const wrong: Record<string, Pick<Kept["files"][number], "ids" | "owners">> = {
          "chat-a": { ids: ["a1", "gone", "moved"], owners: [[0, "chat-a"]] },
          "chat-b": {
            ids: ["b1", "c1"],
            owners: [
              [0, "chat-b"],
              [1, "chat-c"],
            ],
          },
          "chat-c": { ids: ["c1"], owners: [[0, "chat-c"]] },
        };
        for (const file of kept.files) Object.assign(file, wrong[file.name]);
        writeFileSync(cachePath(dir), JSON.stringify(kept), "utf8");

        const contents = [...Object.values(texts), ...Object.values(swipes)].flat() as Array<{ id: string }>;
        type Db = ReturnType<typeof fileNativeDBForStore>;
        const chat = (db: Db, key: string) => db.select().from(messages).where(eq(messages.chatId, key));
        const byId = (db: Db, id: string, change: { content: string }) =>
          db.update(messages).set(change).where(eq(messages.id, id));
        const add = (db: Db, id: string, key: string) => db.insert(messages).values(row(id, key) as never);
        const addSwipe = (db: Db, id: string, messageId: string) =>
          db.insert(messageSwipes).values({ ...swipe(id, messageId), index: 1 } as never);
        /** What a person or the server may do first: what it is, the row it adds, and the call. */
        type Step = [string, string | null, (db: Db) => PromiseLike<unknown>];
        const opensC: Step = ["opens C", null, (db) => chat(db, "chat-c")];
        const reading: Step[] = [
          ["opens A", null, (db) => chat(db, "chat-a")],
          ["opens B", null, (db) => chat(db, "chat-b")],
          opensC,
          ["reads every swipe", null, (db) => db.select().from(messageSwipes)],
        ];
        const writing: Step[] = [
          ["edits the moved message", null, (db) => byId(db, "moved", { content: "edited" })],
          ["edits the message that is gone", null, (db) => byId(db, "gone", { content: "edited" })],
          ["writes to A", "new-a", (db) => add(db, "new-a", "chat-a")],
          ["writes to B", "new-b", (db) => add(db, "new-b", "chat-b")],
          ["writes a swipe to the moved message", "s-to-moved", (db) => addSwipe(db, "s-to-moved", "moved")],
          ["writes a swipe to the unknown message", "s-to-a2", (db) => addSwipe(db, "s-to-a2", "a2")],
        ];
        const runs: Step[][] = [
          ...[...reading, ...writing].map((step) => [step]),
          ...reading.flatMap((read) => writing.map((write) => [read, write])),
          ...writing.map((write) => [write, opensC]),
        ];
        for (const done of runs) {
          const what = done.map(([name]) => name).join(", then ");
          const used = copyOf(dir);
          const store = await start(used);
          assert.equal(new Map(learned(store).index).get("moved"), "chat-a", "the wrong entry was used");
          const db = fileNativeDBForStore(store, used);
          for (const [, , step] of done) {
            await step(db);
            await db._fileStore.flush();
          }
          // Once a chat is open, the index has its rows right.
          await chat(db, "chat-b");
          const index = new Map(learned(store).index);
          for (const id of ["b1", "moved"]) assert.equal(index.get(id), "chat-b", `${what}: the chat of ${id}`);
          const [moved] = await db.select().from(messages).where(eq(messages.id, "moved"));
          assert.equal(moved?.chatId, "chat-b", `${what}: the moved message is found`);
          await stop(store);

          // The rows on disk, with nothing kept.
          rmSync(cachePath(used), { force: true });
          const reopened = await start(used);
          const after = fileNativeDBForStore(reopened, used);
          const rows = [...(await after.select().from(messages)), ...(await after.select().from(messageSwipes))];
          const ids = rows.map(({ id }) => id);
          assert.equal(new Set(ids).size, ids.length, `${what}: no row is there twice`);
          const added = done.flatMap(([, id]) => id ?? []);
          assert.deepEqual(ids.sort(), [...contents.map(({ id }) => id), ...added].sort(), what);
          // Only the message a step edits may read otherwise, and only when the edit found it.
          const edited = done.some(([name]) => name === "edits the moved message") ? "moved" : null;
          for (const content of contents) {
            const stored = rows.find(({ id }) => id === content.id) as { content: string };
            const expected = (content as { content?: string }).content;
            if (content.id === edited && stored.content === "edited") continue;
            assert.equal(stored.content, expected, `${what}: ${content.id}`);
          }
          await stop(reopened);
        }
      },
    },
    {
      name: "a file damaged without a new size or time is repaired when its chat opens",
      run: async () => {
        const dir = await keptFolder(threeChats());
        const path = shardPath(dir, "chat-b");
        const { size, mtimeMs } = statSync(path);
        writeFileSync(`${path}.bak`, readFileSync(path));
        writeFileSync(path, "\0".repeat(size), "utf8");
        fs.utimesSync(path, mtimeMs / 1000, mtimeMs / 1000);
        const store = await start(dir);
        const db = fileNativeDBForStore(store, dir);
        const rows = await db.select().from(messages).where(eq(messages.id, "b1"));
        assert.deepEqual(
          rows.map(({ id }) => id),
          ["b1"],
        );
        await stop(store);
        assert.deepEqual(
          (JSON.parse(readFileSync(path, "utf8")) as Array<{ id: string }>).map(({ id }) => id),
          ["b1"],
          "the chat's file is written again from its .bak",
        );
      },
    },
    {
      name: "the index is written only when asked and only when the start learned something, and not after a stop",
      run: async () => {
        const dir = newFolder();
        for (const [key, rows] of Object.entries(threeChats())) write(shardPath(dir, key), rows);
        const store = await start(dir);
        const db = fileNativeDBForStore(store, dir);
        const atStart = learned(store).index.length;
        await db.insert(messages).values(row("later", "chat-b") as never);
        await db._fileStore.flush();
        assert.equal(existsSync(cachePath(dir)), false, "neither the start nor a save writes it");
        // Close waits for a write that has begun, so it cannot land in a folder another server has opened.
        const saving = db._fileStore.saveMessageIndexCache();
        await stop(store);
        assert.equal(readKept(dir).files.flatMap(({ ids }) => ids).length, atStart, "it holds what the start read");
        assert.equal(existsSync(join(dir, ".writer-lease")), false);
        await saving;

        // chat-b was written since: the entry for its old file misses.
        ageWritten(dir);
        await assertLearnsTheSame(dir, [nameOf("chat-b")]);
        await startAndKeep(dir);
        age(cachePath(dir));
        const { mtimeMs } = statSync(cachePath(dir));
        await startAndKeep(dir);
        assert.equal(statSync(cachePath(dir)).mtimeMs, mtimeMs, "nothing new, nothing written");

        rmSync(cachePath(dir));
        const stopped = await start(dir);
        await stop(stopped);
        await stopped.saveMessageIndexCache();
        assert.equal(existsSync(cachePath(dir)), false);
        assert.deepEqual(
          readdirSync(dir).filter((name) => name.includes(MESSAGE_INDEX_CACHE_FILENAME)),
          [],
          "no temporary file is left",
        );
      },
    },
    {
      name: "a write that fails leaves the store working and the next start reading every file",
      run: async () => {
        const dir = newFolder();
        for (const [key, rows] of Object.entries(threeChats())) write(shardPath(dir, key), rows);
        // A folder in its place: it cannot be read, nor replaced by a file.
        mkdirSync(join(cachePath(dir), "in the way"), { recursive: true });
        const store = await start(dir);
        await store.saveMessageIndexCache();
        const db = fileNativeDBForStore(store, dir);
        assert.equal((await db.select().from(messages)).length, 5);
        await stop(store);
        const { read, index } = await startAndLook(dir);
        assert.equal(index.length, 5);
        assert.equal(read.length, 3);
      },
    },
    {
      name: "with MARINARA_EAGER_STORAGE nothing is kept, and a kept index is left alone",
      run: async () => {
        const eagerStart = (dir: string) =>
          execFileSync(process.execPath, [...process.execArgv, fileURLToPath(import.meta.url), EAGER_CHILD, dir], {
            env: { ...process.env, MARINARA_EAGER_STORAGE: "1" },
            stdio: ["ignore", "ignore", "inherit"],
          });
        const dir = newFolder();
        write(shardPath(dir, "chat-a"), threeChats()["chat-a"]);
        eagerStart(dir);
        assert.equal(existsSync(cachePath(dir)), false);
        const kept = await keptFolder();
        const before = readFileSync(cachePath(kept), "utf8");
        eagerStart(kept);
        assert.equal(readFileSync(cachePath(kept), "utf8"), before);
        await assertLearnsTheSame(kept, []);
      },
    },
  ]).finally(async () => {
    for (const store of open) await stop(store);
  });
}
