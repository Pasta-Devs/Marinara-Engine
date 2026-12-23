// An import, an undo or a backup that is cut short: the process is killed at one step, the Engine opens the same data
// folder again, and the person must have either everything as it was, or an Undo that puts back what was replaced.
// A child process runs each case on its own copy of one data folder and kills itself at the step the case names; the
// parent then opens that folder and looks at it as the Settings panel would. For each step it prints what is on disk
// after the stop, what Undo is offered, and what is there once it has run. The children run this file as one bundle:
// each would take two seconds to load the Engine's sources one by one.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync, writeSync } from "node:fs";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { runNamedCases } from "../fixtures/named-cases.js";

type Any = any;
const slashed = (path: unknown) => String(path).split(sep).join("/");
const STOPPED = "stopped at the step";

function useDataFolder(folder: string) {
  process.env.DATA_DIR = folder;
  process.env.FILE_STORAGE_DIR = join(folder, "storage");
}

/** The Engine's store and backup routes on `folder`, as a start opens them. */
async function openEngine(folder: string) {
  useDataFolder(folder);
  const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
  const { backupRoutes } = await import("../../../packages/server/src/routes/backup.routes.js");
  const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
  const db = await getDB();
  const app = Fastify();
  app.decorate("db", db);
  await app.register(backupRoutes, { prefix: "/api/backup" });
  await app.ready();
  const ask = async (method: "GET" | "POST" | "DELETE", url: string, payload?: string) => {
    const headers = payload === undefined ? {} : { "content-type": "application/json" };
    const response = await app.inject({ method, url: `/api/backup${url}`, headers, payload });
    return { status: response.statusCode, body: response.body, json: response.json() as Any };
  };
  return {
    db,
    ask,
    importProfile: (profile: string) => ask("POST", "/import-profile", profile),
    offer: async () => (await ask("GET", "/import-profile/undo")).json,
    /** Undo and Delete name the copy the panel showed. */
    undo: async (copy: string) => ask("POST", `/import-profile/undo?copy=${encodeURIComponent(copy)}`),
    deleteCopy: async (copy: string, unfinished: boolean) =>
      ask("DELETE", `/import-profile/undo?copy=${encodeURIComponent(copy)}&unfinished=${unfinished}`),
    close: async () => {
      await app.close();
      await closeDB();
    },
  };
}
type Engine = Awaited<ReturnType<typeof openEngine>>;

// ── The child: does one thing on one data folder and kills itself at one step ──

/** Ends the process as a power cut would: nothing after this line runs. */
function stop(): never {
  writeSync(1, `${STOPPED}\n`);
  process.kill(process.pid, "SIGKILL");
  for (;;) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
}

type FileCall = { name: string; from: string; to: string; when: "before" | "after" };
const UNDO_ROW = /\/tables\/app_settings\/profile%5Fimport%5Fundo\.json$/iu;
const count = (test: (call: FileCall) => boolean, times: number) => {
  let seen = 0;
  return (call: FileCall) => test(call) && ++seen === times;
};
const staged = (call: FileCall) => call.name === "rename" && call.from.includes("/staged/");
const tableFile = (call: FileCall) => call.name === "rename" && /\/tables\/[^/]+\/[^/]+\.json$/u.test(call.to);

/** The steps an import, an undo or a backup is stopped at, by the file call that begins or ends there. */
const STOPS: Record<string, () => (call: FileCall) => boolean> = {
  "while the safety copy is written": () => {
    let writing = false;
    const source = count((call) => writing && call.name === "open" && call.when === "before", 5);
    return (call) => {
      writing ||= call.name === "open" && call.when === "after" && call.from.endsWith(".zip.pending");
      return source(call);
    };
  },
  "after the safety copy is written": () => (call) =>
    call.name === "mkdtemp" && call.when === "before" && call.from.includes(".profile-import-"),
  "while files are staged": () =>
    count((call) => call.name === "writeFile" && call.when === "after" && call.from.includes("/staged/"), 2),
  "inside the transaction, rows written in memory": () => (call) => call.name === "insert messages",
  "before the first file is moved into place": () => (call) => staged(call) && call.when === "before",
  "after the first file is moved into place": () => (call) => staged(call) && call.when === "after",
  "after every file is moved into place": () => {
    let moved = false;
    return (call) => {
      moved ||= staged(call);
      return moved && call.when === "before" && tableFile(call);
    };
  },
  "while the store writes its table files": () => (call) =>
    call.when === "after" && tableFile(call) && call.to.includes("/tables/characters/"),
  "before the Undo record is on disk": () => (call) =>
    call.name === "rename" && call.when === "before" && UNDO_ROW.test(call.to),
  "after the Undo record is on disk, later tables not": () => (call) =>
    call.name === "rename" && call.when === "after" && UNDO_ROW.test(call.to),
  "after every table is on disk": () => {
    let saved = false;
    return (call) => {
      saved ||= call.name === "rename" && call.when === "after" && UNDO_ROW.test(call.to);
      return saved && (call.name === "rm" || call.from.endsWith(".journal")) && call.when === "before";
    };
  },
  "after the journal is emptied": () => (call) =>
    call.name === "rm" && call.when === "before" && /\.journal$|\/\.profile-import-/u.test(call.from),
  "after the Undo record is taken off the disk, later tables not": () => (call) =>
    call.name === "unlink" && call.when === "after" && UNDO_ROW.test(call.from),
  "before the restore notes are written": () => (call) =>
    call.name === "writeFile" && call.when === "before" && call.from.endsWith("/RESTORE.txt"),
  "while the data folders are copied": () => count((call) => call.name === "cp" && call.when === "before", 2),
};

async function runChild(action: string, step: string, folder: string, profileFile: string) {
  const engine = await openEngine(folder);
  const offer = await engine.offer();
  const isStop = STOPS[step]!();
  const watch = (call: FileCall) => {
    if (isStop(call)) stop();
  };
  const watched = ["open", "mkdtemp", "writeFile", "rename", "copyFile", "cp", "rm", "unlink"] as const;
  const original = Object.fromEntries(watched.map((name) => [name, (fs as Any)[name]]));
  Object.assign(
    fs,
    Object.fromEntries(
      watched.map((name) => [
        name,
        async (...args: Any[]) => {
          const call = { name, from: slashed(args[0]), to: slashed(args[1]) };
          watch({ ...call, when: "before" });
          const result = await original[name](...args);
          watch({ ...call, when: "after" });
          return result;
        },
      ]),
    ),
  );
  syncBuiltinESMExports();
  const { messages } = await import("../../../packages/server/src/db/schema/index.js");
  const insert = engine.db.insert;
  engine.db.insert = ((table: Any) => {
    if (table === messages) watch({ name: "insert messages", from: "", to: "", when: "before" });
    return insert(table);
  }) as typeof insert;

  const answer =
    action === "import"
      ? await engine.importProfile(readFileSync(profileFile, "utf8"))
      : action === "undo"
        ? await engine.undo(offer.copy)
        : await engine.ask("POST", "/");
  writeSync(1, `finished without reaching the step: ${answer.status} ${answer.body}\n`);
  process.exit(1);
}

// ── The parent ──

/** Runs `action` on `folder` in a child process that is killed at `step`. */
function cutShort(bundle: string, action: "import" | "undo" | "backup", step: string, folder: string, profile: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, [bundle, action, step, folder, profile], {
      // As an installed Engine runs: the development log needs a package the bundle leaves out.
      env: { ...process.env, NODE_ENV: "production", LOG_LEVEL: "silent" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.once("error", reject);
    child.once("close", () =>
      output.startsWith(STOPPED)
        ? resolve()
        : reject(new Error(`${action}, ${step}: the child was not stopped\n${output}`)),
    );
  });
}

async function main() {
  process.env.LOG_LEVEL = "silent";
  const root = await fs.mkdtemp(join(tmpdir(), "marinara-cut-short-"));
  const schema = await import("../../../packages/server/src/db/schema/index.js");
  const { eq } = await import("../../../packages/server/src/db/file-query.js");
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");
  const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");

  const ids = { ada: "", cy: "", message: "" };
  const files = ["a-notes.txt", "b-notes.txt", "c-notes.txt"];
  const sourceFile = (folder: string, name: string) => join(folder, "knowledge-sources", name);
  /** Puts `text` in every row and file the import replaces: a character, a message, a chat preset and three files. */
  const write = async (engine: Engine, folder: string, text: string) => {
    await createCharactersStorage(engine.db).update(ids.ada, { description: text } as Any);
    await createChatsStorage(engine.db).updateMessageContent(ids.message, text);
    await engine.db.update(schema.chatPresets).set({ name: text }).where(eq(schema.chatPresets.id, "preset"));
    for (const name of files) await fs.writeFile(sourceFile(folder, name), text);
  };
  /** What each of those holds now. */
  const read = async (engine: Engine, folder: string): Promise<Record<string, string>> => ({
    character: JSON.parse((await createCharactersStorage(engine.db).getById(ids.ada))!.data as string).description,
    message: (await createChatsStorage(engine.db).getMessage(ids.message))!.content,
    preset: (await engine.db.select().from(schema.chatPresets).where(eq(schema.chatPresets.id, "preset")))[0]!.name,
    ...Object.fromEntries(files.map((name) => [name, readFileSync(sourceFile(folder, name), "utf8")])),
  });
  const all = (text: string) =>
    Object.fromEntries(["character", "message", "preset", ...files].map((name) => [name, text]));
  const shown = (state: Record<string, string>) => {
    const values = [...new Set(Object.values(state))];
    if (values.length === 1) return `all "${values[0]}"`;
    return Object.entries(state)
      .map(([name, value]) => `${name} "${value}"`)
      .join(", ");
  };
  const backupFiles = (folder: string) =>
    existsSync(join(folder, "backups")) ? readdirSync(join(folder, "backups")).sort() : [];
  const stagingFolders = (folder: string) => readdirSync(folder).filter((name) => name.startsWith(".profile-import-"));

  try {
    // One data folder that every case copies. The profile holds "from the profile" everywhere, and Cy, whom the person
    // has deleted since. An import of it then finished over "before the first import", so its Undo is offered. Since
    // then the person has changed everything to "mine", and that is what the import that is cut short replaces.
    const base = join(root, "base");
    const profileFile = join(root, "profile.json");
    await fs.mkdir(join(base, "knowledge-sources"), { recursive: true });
    let engine = await openEngine(base);
    ids.ada = (await createCharactersStorage(engine.db).create({ name: "Ada", description: "" } as Any))!.id;
    ids.cy = (await createCharactersStorage(engine.db).create({ name: "Cy", description: "deleted since" } as Any))!.id;
    const chat = (await createChatsStorage(engine.db).create({
      name: "Chat",
      mode: "conversation",
      characterIds: [],
    } as Any))!;
    ids.message = (await createChatsStorage(engine.db).createMessage({
      chatId: chat.id,
      role: "user",
      characterId: null,
      content: "",
    } as Any))!.id;
    const now = new Date().toISOString();
    await engine.db
      .insert(schema.chatPresets)
      .values({ id: "preset", name: "", mode: "conversation", createdAt: now, updatedAt: now } as Any);
    await write(engine, base, "from the profile");
    const exported = await engine.ask("GET", "/export-profile");
    assert.equal(exported.status, 200, exported.body);
    await fs.writeFile(profileFile, exported.body);
    await write(engine, base, "before the first import");
    assert.equal((await engine.importProfile(exported.body)).status, 200);
    await write(engine, base, "mine");
    await createCharactersStorage(engine.db).remove(ids.cy);
    await engine.close();

    // The same folder once the second import has finished, for the undos that are cut short.
    const imported = join(root, "imported");
    cpSync(base, imported, { recursive: true });
    engine = await openEngine(imported);
    assert.equal((await engine.importProfile(exported.body)).status, 200);
    assert.deepEqual(await read(engine, imported), all("from the profile"));
    await engine.close();

    // Every case's child, four at a time. A case reads its folder afterwards, one after another.
    const cases: Array<{ action: "import" | "undo" | "backup"; step: string; from: string; folder: string }> = [
      ...[
        "while the safety copy is written",
        "after the safety copy is written",
        "while files are staged",
        "inside the transaction, rows written in memory",
        "before the first file is moved into place",
        "after the first file is moved into place",
        "after every file is moved into place",
        "while the store writes its table files",
        "before the Undo record is on disk",
        "after the Undo record is on disk, later tables not",
        "after every table is on disk",
        "after the journal is emptied",
      ].map((step) => ({ action: "import" as const, step, from: base })),
      ...[
        "after the first file is moved into place",
        "while the store writes its table files",
        "after the Undo record is taken off the disk, later tables not",
      ].map((step) => ({ action: "undo" as const, step, from: imported })),
      ...["before the restore notes are written", "while the data folders are copied"].map((step) => ({
        action: "backup" as const,
        step,
        from: base,
      })),
    ].map((entry, index) => ({ ...entry, folder: join(root, `case-${index}`) }));
    const bundle = join(root, "child.mjs");
    const { build } = await import("esbuild");
    await build({
      entryPoints: [fileURLToPath(import.meta.url)],
      bundle: true,
      platform: "node",
      format: "esm",
      outfile: bundle,
      external: ["esbuild", "sharp", "@huggingface/transformers"],
      // Bundled CommonJS packages call require for Node's own modules.
      banner: {
        js: 'import * as nodeModule from "node:module";\nconst require = nodeModule.createRequire(import.meta.url);',
      },
      logLevel: "error",
    });
    const outcomes = new Map<string, unknown>();
    const queue = [...cases];
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          cpSync(next.from, next.folder, { recursive: true });
          const { folder } = next;
          await cutShort(bundle, next.action, next.step, folder, profileFile).catch((error) =>
            outcomes.set(folder, error),
          );
        }
      }),
    );

    /** Opens the folder after the stop, looks, and does what a person would. Returns what the case's rules check. */
    const inspect = async (folder: string) => {
      const reopened = await openEngine(folder);
      try {
        const data = await read(reopened, folder);
        const offered = await reopened.offer();
        const onDisk = { backups: backupFiles(folder), staging: stagingFolders(folder) };
        const undone = offered.available ? await reopened.undo(offered.copy) : null;
        const afterUndo = undone ? await read(reopened, folder) : null;
        const next = await reopened.offer();
        const nextUndone = next.available ? await reopened.undo(next.copy) : null;
        const afterNext = nextUndone ? await read(reopened, folder) : null;
        const last = await reopened.offer();
        if (last.savedAt) await reopened.deleteCopy(last.copy, last.unfinished);
        return { data, offered, onDisk, undone, afterUndo, next, afterNext, left: backupFiles(folder) };
      } finally {
        await reopened.close();
      }
    };

    await runNamedCases(
      cases.map(({ action, step, folder }) => ({
        name: `${action} stopped ${step}`,
        run: async () => {
          if (outcomes.has(folder)) throw outcomes.get(folder);
          if (action === "backup") {
            const reopened = await openEngine(folder);
            const before = (await reopened.ask("GET", "/")).json as Array<{ name: string }>;
            const created = await reopened.ask("POST", "/");
            const listed = (await reopened.ask("GET", "/")).json as Array<{ name: string }>;
            await reopened.close();
            console.info(`   | listed after the stop: ${before.map((entry) => entry.name).join(", ") || "nothing"}`);
            assert.deepEqual(before, [], "a half-written backup is not offered as one");
            assert.equal(created.status, 200, created.body);
            assert.deepEqual(
              listed.map((entry) => entry.name),
              [created.json.backupName],
            );
            assert.deepEqual(
              backupFiles(folder).filter((name) => !name.startsWith("marinara-before-import-")),
              [created.json.backupName],
              "what the stop left is gone",
            );
            assert.ok(existsSync(join(folder, "backups", created.json.backupName, "RESTORE.txt")));
            assert.ok(existsSync(join(folder, "backups", created.json.backupName, "storage", "manifest.json")));
            return;
          }

          const seen = await inspect(folder);
          console.info(
            `   | on disk: ${shown(seen.data)}\n` +
              `   | Undo: ${seen.offered.available ? `offered${seen.offered.unfinished ? ", as an import that did not finish" : ""}` : seen.offered.savedAt ? "not offered, only Delete Safety Copy" : "not offered"}` +
              `${seen.afterUndo ? `, and leaves ${shown(seen.afterUndo)}` : ""}\n` +
              `   | then: ${seen.next.available ? "Undo is offered again" : "no Undo"}` +
              `${seen.afterNext ? `, and leaves ${shown(seen.afterNext)}` : ""}\n` +
              `   | files: ${seen.onDisk.backups.length} in backups, ${seen.onDisk.staging.length} staging folder(s); after Delete ${seen.left.length} in backups`,
          );
          const mine = all("mine");
          const replaced = JSON.stringify(seen.data) !== JSON.stringify(mine);
          assert.deepEqual(seen.onDisk.staging, [], "no staged files are left");
          assert.equal(seen.offered.available, true, "an Undo is offered");
          if (step === "after the journal is emptied") {
            assert.equal(seen.offered.unfinished, false, "this import finished");
            assert.deepEqual(seen.afterUndo, mine, "and its Undo works");
          } else if (action === "import" && !replaced && !seen.offered.unfinished) {
            // Nothing was replaced and nothing says otherwise: the Undo offered is still the first import's.
            assert.equal(seen.undone!.status, 200, seen.undone!.body);
            assert.deepEqual(seen.afterUndo, all("before the first import"), "the first import can still be undone");
          } else {
            assert.equal(seen.offered.unfinished, true, "the person is told the last import did not finish");
            assert.equal(seen.undone!.status, 200, seen.undone!.body);
            assert.deepEqual(seen.afterUndo, mine, "Undo puts back what the import had replaced");
          }
          if (action === "import" && seen.afterNext) {
            assert.deepEqual(seen.afterNext, all("before the first import"), "then the first import can be undone");
          }
          assert.deepEqual(seen.left, [], "Delete leaves nothing in backups");
        },
      })),
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
  console.info("Cut-short import and backup regressions passed.");
}

const [action, step, folder, profileFile] = process.argv.slice(2);
if (action) await runChild(action, step!, folder!, profileFile!);
else await main();
