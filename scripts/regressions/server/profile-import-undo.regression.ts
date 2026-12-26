// Import Profile saves a full safety copy before it overwrites anything, refuses to import when the copy
// can't be saved, and "Undo Last Import" puts back only what the last import wrote. The Undo record
// lives in the database and commits with the import, so it always describes the last finished import. Files a package
// has since copied into package-data restore where the package reads them, and "Keep my current versions" checks there.
// Undo and Delete Safety Copy act only on the copy the page showed, and never beside or behind a running import. An
// import and an undo both end with one default prompt preset, and one Default and one active settings profile per mode.
// An undo leaves a default preset or active settings profile chosen after the import as it is.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import syncFs from "node:fs";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, sep } from "node:path";
import { setTimeout } from "node:timers/promises";
import { runNamedCases } from "../fixtures/named-cases.js";

const root = await fs.mkdtemp(join(tmpdir(), "marinara-profile-import-undo-"));
process.env.DATA_DIR = root;
process.env.FILE_STORAGE_DIR = join(root, "storage");
const backups = join(root, "backups");
const UNDO_SETTING = "profile_import_undo";

// The free-space check reads statfs; the first import runs on a "full disk".
const originalStatfs = fs.statfs;
let freeBytes = 0;
// Windows refuses to delete a file another program holds open; one case makes removing a copy fail.
const originalRm = fs.rm;
let copyBusy = false;
// Set by the cases below: a file another program keeps locked, a file whose write the disk loses, a pause before files
// are moved into place, and a disk that is full once the store has written one characters file.
const originalOpen = fs.open;
const originalReadFile = fs.readFile;
const originalRename = fs.rename;
let lockedFile: string | null = null;
let lostFile: string | null = null;
let beforeMove: (() => Promise<void>) | null = null;
let diskFills = false;
let diskFull = false;
Object.assign(fs, {
  open: async (path: string, ...rest: any[]) => {
    if (lockedFile !== null && path === lockedFile) throw Object.assign(new Error("resource busy"), { code: "EBUSY" });
    const file = await (originalOpen as any)(path, ...rest);
    if (lostFile !== null && String(path).includes(lostFile)) {
      file.sync = () => Promise.reject(Object.assign(new Error("i/o error"), { code: "EIO" }));
    }
    return file;
  },
  readFile: async (path: any, ...rest: any[]) => {
    if (lockedFile !== null && path === lockedFile) throw Object.assign(new Error("resource busy"), { code: "EBUSY" });
    return (originalReadFile as any)(path, ...rest);
  },
  rename: async (from: string, to: string) => {
    if (beforeMove && from.includes(`${sep}staged${sep}`)) await beforeMove();
    if (to.includes(`${sep}tables${sep}`)) {
      if (diskFull) throw Object.assign(new Error("no space left on device"), { code: "ENOSPC" });
      diskFull = diskFills && to.includes(`${sep}characters${sep}`);
    }
    return originalRename(from, to);
  },
  statfs: async (path: string) => ({ ...(await originalStatfs(path)), bsize: 1, bavail: freeBytes }),
  rm: async (path: string, options?: Parameters<typeof originalRm>[1]) => {
    if (path === lockedFile || (copyBusy && /marinara-before-import-.*\.zip(?:\.journal)?$/u.test(String(path)))) {
      throw Object.assign(new Error("resource busy"), { code: "EBUSY" });
    }
    return originalRm(path, options);
  },
});
const originalStatSync = syncFs.statSync;
Object.assign(syncFs, {
  statSync: (path: string, ...rest: any[]) => {
    if (path === lockedFile) throw Object.assign(new Error("i/o error"), { code: "EIO" });
    return (originalStatSync as any)(path, ...rest);
  },
});
syncBuiltinESMExports();

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { backupRoutes } = await import("../../../packages/server/src/routes/backup.routes.js");
const { clearStoppedImports } = await import("../../../packages/server/src/services/backup/safety-copies.js");
const { createCharactersStorage } = await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createChatPresetsStorage } =
  await import("../../../packages/server/src/services/storage/chat-presets.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { chatPresets, promptPresets } = await import("../../../packages/server/src/db/schema/index.js");
const { MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY } = await import("../../../packages/shared/src/index.js");
const { createChatsStorage } = await import("../../../packages/server/src/services/storage/chats.storage.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const appSettingsModule = await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");

const db = await getDB();
const characters = createCharactersStorage(db);
const settings = appSettingsModule.createAppSettingsStorage(db);
const app = Fastify();
app.decorate("db", db);
await app.register(backupRoutes, { prefix: "/api/backup" });
await app.ready();

const descriptionOf = async (id: string) => JSON.parse((await characters.getById(id))!.data as string).description;
const setDescription = (id: string, description: string) => characters.update(id, { description } as any);
const sources = join(root, "knowledge-sources");
const readSource = (name: string) => fs.readFile(join(sources, name), "utf8");
const writeSource = (name: string, text: string) => fs.writeFile(join(sources, name), text);
const backupFiles = async () => (await fs.readdir(backups).catch(() => [] as string[])).sort();
const undoRecord = async () => JSON.parse((await settings.get(UNDO_SETTING)) ?? "null");
const undoOffer = async () => (await app.inject({ method: "GET", url: "/api/backup/import-profile/undo" })).json();
const nothingToUndo = { available: false, running: false };
const undoUrl = (copy: string | undefined) =>
  `/api/backup/import-profile/undo${copy === undefined ? "" : `?copy=${encodeURIComponent(copy)}`}`;
/** What the buttons send: the name of the copy the page shows. Two calls at once both read it before either runs. */
const shownCopy = async (): Promise<string | undefined> => (await undoOffer()).copy;
const undo = async () => app.inject({ method: "POST", url: undoUrl(await shownCopy()) });
const deleteCopy = async () => {
  const { copy, unfinished } = await undoOffer();
  return app.inject({ method: "DELETE", url: `${undoUrl(copy)}${unfinished ? "&unfinished=true" : ""}` });
};
let lastPreview: any;
/** `keep` is the "Keep my current versions, only add what's missing" switch. */
const importProfile = async (profile: string, keep = false) => {
  const preview = await app.inject({
    method: "POST",
    url: `/api/backup/import-profile?preview=true${keep ? "&keepExisting=true" : ""}`,
    headers: { "content-type": "application/json" },
    payload: profile,
  });
  assert.equal(preview.statusCode, 200, preview.body);
  lastPreview = preview.json();
  assert.equal(lastPreview.undoable, !keep, "a current profile can be undone, unless it only adds");
  assert.equal(lastPreview.keepsExisting, keep, "the preview says whether current versions are kept");
  return app.inject({
    method: "POST",
    url: `/api/backup/import-profile${keep ? "?keepExisting=true" : ""}`,
    headers: { "x-profile-preview-token": lastPreview.previewToken },
  });
};

try {
  assert.deepEqual(await undoOffer(), nothingToUndo);
  assert.equal((await undo()).statusCode, 404);

  // Last week's profile has Ada's old description and an old notes file. Since then both were
  // edited and Bea was created.
  const ada = (await characters.create({ name: "Ada", description: "old" } as any))!.id;
  await fs.mkdir(sources, { recursive: true });
  await writeSource("notes.txt", "old");
  const exported = await app.inject({ method: "GET", url: "/api/backup/export-profile" });
  assert.equal(exported.statusCode, 200, exported.body);
  await setDescription(ada, "new");
  await writeSource("notes.txt", "new");
  const bea = (await characters.create({ name: "Bea", description: "before import" } as any))!.id;

  // No room for the safety copy: nothing is imported and no partial copy is left behind.
  const refused = await importProfile(exported.body);
  assert.notEqual(refused.statusCode, 200, "an import without a safety copy must not succeed");
  assert.match(refused.json().message, /Nothing was imported, because a safety copy could not be saved first/u);
  assert.match(refused.json().message, /Not enough free space for a safety copy/u);
  assert.equal(await descriptionOf(ada), "new", "the refused import changed nothing");
  assert.deepEqual(await backupFiles(), [], "no safety copy or partial file");

  // With room, the import reverts Ada, and the copy from just before it is offered for undo.
  freeBytes = 1024 ** 4;
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  assert.equal(await descriptionOf(ada), "old", "the import replaced the newer version");
  assert.equal(await readSource("notes.txt"), "old", "the import replaced the newer file");
  const offered = await undoOffer();
  assert.equal(offered.available, true);
  assert.ok(!Number.isNaN(Date.parse(offered.savedAt)), "savedAt is a date");
  const firstCopies = await backupFiles();
  assert.equal(firstCopies.length, 1);
  assert.equal((await undoRecord()).copy, firstCopies[0], "the record names the copy");

  // A later import refused for space leaves this import's undo in place.
  freeBytes = 0;
  assert.notEqual((await importProfile(exported.body)).statusCode, 200);
  assert.deepEqual(await undoOffer(), offered, "a refused import keeps the previous undo");
  freeBytes = 1024 ** 4;

  // So does one that fails after saving its own copy: a row without an id passes the preview and
  // fails the import. Its rollback keeps the previous record, and its own copy is removed.
  const broken = JSON.parse(exported.body);
  broken.data.fileStorage.tables.characters = [...(broken.data.fileStorage.tables.characters ?? []), { name: "No id" }];
  assert.notEqual((await importProfile(JSON.stringify(broken))).statusCode, 200);
  assert.deepEqual(await undoOffer(), offered, "a failed import keeps the previous undo");
  assert.deepEqual(await backupFiles(), firstCopies, "the failed import's own copy is removed");

  // A second import replaces the record, and the copy the old record named goes. other.txt is in
  // that copy but not in the file, so the import doesn't write it. The file also carries a planted
  // Undo record, which must not reach this install.
  await setDescription(ada, "newer");
  await writeSource("notes.txt", "newer");
  await writeSource("other.txt", "before import");
  const planted = JSON.parse(exported.body);
  const plantedValue = JSON.stringify({ copy: firstCopies[0], rows: { characters: [bea] }, files: [] });
  planted.data.fileStorage.tables.app_settings = [
    ...(planted.data.fileStorage.tables.app_settings ?? []),
    { key: UNDO_SETTING, value: plantedValue, updatedAt: "2000-01-01T00:00:00.000Z" },
  ];
  assert.equal((await importProfile(JSON.stringify(planted))).statusCode, 200);
  assert.equal(await descriptionOf(ada), "old");
  assert.equal(await readSource("notes.txt"), "old");
  const secondCopies = await backupFiles();
  assert.equal(secondCopies.length, 1, "the replaced copy is removed");
  assert.notEqual(secondCopies[0], firstCopies[0]);
  const secondRecord = await undoRecord();
  assert.equal(secondRecord.copy, secondCopies[0], "the planted record was ignored");
  assert.ok(!(secondRecord.rows.app_settings ?? []).includes(UNDO_SETTING), "the planted row isn't listed");
  const reexported = await app.inject({ method: "GET", url: "/api/backup/export-profile" });
  assert.ok(!reexported.body.includes(UNDO_SETTING), "the Undo record is never exported");

  // Bea and other.txt were not in the file. Edits to them after the import must survive the undo.
  await setDescription(bea, "edited after import");
  await writeSource("other.txt", "edited after import");
  const undone = await undo();
  assert.equal(undone.statusCode, 200, undone.body);
  assert.equal(await descriptionOf(ada), "newer", "undo put back what the last import replaced");
  assert.equal(await readSource("notes.txt"), "newer", "undo put back the file the last import replaced");
  assert.equal(await descriptionOf(bea), "edited after import", "undo left items the import didn't write alone");
  assert.equal(await readSource("other.txt"), "edited after import", "undo left files the import didn't write alone");

  // Two undos at once (a double-click, two tabs) both read the record first; only one may restore.
  await setDescription(ada, "between undos");
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  const both = await Promise.all([undo(), undo()]);
  assert.deepEqual(
    both.map((response) => response.statusCode === 200).sort(),
    [false, true],
    "only one of two simultaneous undos runs",
  );
  assert.equal(await descriptionOf(ada), "between undos", "the undo that ran restored the rows once");
  await setDescription(ada, "newer");

  // Undo works once: a second one would put the same rows back over anything edited since.
  assert.deepEqual(await undoOffer(), nothingToUndo);
  assert.equal(await undoRecord(), null, "the undo cleared the record");
  assert.deepEqual(await backupFiles(), [], "the used safety copy is removed");
  assert.equal((await undo()).statusCode, 404);

  // If the used copy and its journal can't be removed, the undo still worked and says so. It isn't offered again,
  // because its record is gone and the journal emptied, but the leftover copy can still be deleted.
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  copyBusy = true;
  const undoneBusy = await undo();
  copyBusy = false;
  assert.equal(undoneBusy.statusCode, 200, undoneBusy.body);
  assert.equal(await descriptionOf(ada), "newer", "the undo put the rows back");
  const leftover = await undoOffer();
  assert.equal(leftover.available, false, "an undo whose copy stays isn't offered again");
  assert.equal(leftover.unfinished, false);
  assert.equal((await backupFiles()).length, 2, "the copy and its journal both stayed");
  assert.ok(!Number.isNaN(Date.parse(leftover.savedAt)), "the leftover copy is still reported");
  assert.equal((await deleteCopy()).statusCode, 200);
  assert.deepEqual(await backupFiles(), [], "Delete removes the leftover copy");

  // A copy newer than the one the record names means an import stopped while saving: the record no
  // longer describes the last import, so Undo is withheld. Delete still removes everything,
  // half-written copies included, and changes no data.
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  const [recorded] = await backupFiles();
  const stopped = "marinara-before-import-9999-12-31T23-59-59-999Z-ffffffff.zip";
  await fs.copyFile(join(backups, recorded), join(backups, stopped));
  await fs.writeFile(join(backups, `${stopped.replace("ffffffff", "eeeeeeee")}.pending`), "partial");
  const withheld = await undoOffer();
  assert.equal(withheld.available, false, "Undo is withheld when a newer copy exists");
  assert.ok(!Number.isNaN(Date.parse(withheld.savedAt)), "the newer copy is reported for deleting");
  assert.equal((await undo()).statusCode, 404);
  assert.equal((await deleteCopy()).statusCode, 200);
  assert.deepEqual(await backupFiles(), [], "Delete removes every copy and half-written copy");
  assert.equal(await undoRecord(), null, "Delete removes the record");
  assert.deepEqual(await undoOffer(), nothingToUndo);
  assert.equal(await descriptionOf(ada), "old", "deleting the copies changed no data");

  // A tampered record can't point the next import's clean-up at a file outside backups/.
  const outside = join(root, "keep-me.txt");
  await fs.writeFile(outside, "keep");
  await settings.set(UNDO_SETTING, JSON.stringify({ copy: "../keep-me.txt", rows: {}, files: [] }));
  assert.deepEqual(await undoOffer(), nothingToUndo, "a malformed record offers nothing");
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  assert.equal(
    await fs.readFile(outside, "utf8").catch(() => "deleted"),
    "keep",
    "the file the record named outside backups/ stays",
  );
  assert.equal((await undoOffer()).available, true, "the import replaced the malformed record");
  assert.equal((await deleteCopy()).statusCode, 200);

  // A record whose copy is gone offers nothing.
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  await fs.rm(join(backups, (await backupFiles())[0]));
  assert.deepEqual(await undoOffer(), nothingToUndo);
  assert.equal((await undo()).statusCode, 404);
  assert.equal((await deleteCopy()).statusCode, 200);

  // An original the safety copy can't read would be lost, so the import stops before it replaces anything and names it.
  // "Keep my current versions" needs no copy and leaves the file alone.
  await setDescription(ada, "mine");
  await writeSource("notes.txt", "mine");
  lockedFile = join(sources, "notes.txt");
  const incomplete = await importProfile(exported.body);
  const keptLocked = await importProfile(exported.body, true);
  lockedFile = null;
  assert.equal(incomplete.statusCode, 500, incomplete.body);
  assert.match(incomplete.json().message, /Nothing was imported.*knowledge-sources\/notes\.txt/u);
  assert.equal(keptLocked.statusCode, 200, keptLocked.body);
  assert.equal(await descriptionOf(ada), "mine", "the refused import changed no rows");
  assert.equal(await readSource("notes.txt"), "mine", "the file its copy left out is still there");
  assert.deepEqual(await backupFiles(), [], "the refused import's copy is removed");

  // A disk that fails while the copy or its journal is flushed may have neither after a power cut, so nothing is replaced.
  for (const lost of [".zip.pending", ".zip.journal.tmp-"]) {
    lostFile = lost;
    const refused = await importProfile(exported.body);
    lostFile = null;
    assert.equal(refused.statusCode, 500, refused.body);
    assert.match(refused.json().message, /Nothing was imported.*i\/o error/u);
    assert.equal(await readSource("notes.txt"), "mine", `${lost} was not saved, so nothing was replaced`);
    assert.deepEqual(await backupFiles(), []);
  }

  // The same file under another spelling is one file on macOS and Windows, and the copy has it: the import runs, and
  // Undo puts the original back. On Linux it is a second file, and the first stays as it was.
  const respelled = JSON.parse(exported.body);
  for (const file of respelled.data.fileStorage.files) file.path = file.path.replace("notes.txt", "NOTES.TXT");
  assert.equal((await importProfile(JSON.stringify(respelled))).statusCode, 200);
  assert.equal(await readSource("NOTES.TXT"), "old");
  assert.equal((await undo()).statusCode, 200);
  assert.equal(await readSource("notes.txt"), "mine", "undo puts back a file the profile spells differently");
  // The overhaul's Undo also removes the files the import added, so on Linux it is gone already.
  await fs.rm(join(sources, "NOTES.TXT"), { force: true });
  await writeSource("notes.txt", "mine");

  // Undo and Delete Safety Copy pressed while an import runs are refused at once: neither takes the copy the import is
  // about to record, and neither waits to act on that import afterwards.
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  await setDescription(ada, "before the running import");
  await writeSource("notes.txt", "before the running import");
  const shownBefore = await shownCopy();
  let letImportGoOn = () => {};
  const importWaits = new Promise<void>((resolve) => {
    beforeMove = () => {
      beforeMove = null;
      resolve();
      return new Promise<void>((goOn) => (letImportGoOn = goOn));
    };
  });
  const running = importProfile(exported.body);
  await importWaits;
  const shownDuring = await undoOffer();
  const racing = [shownBefore, shownDuring.copy].flatMap((copy) => [
    app.inject({ method: "DELETE", url: undoUrl(copy) }),
    app.inject({ method: "POST", url: undoUrl(copy) }),
  ]);
  const answeredFirst = await Promise.race([
    Promise.all(racing),
    running.then(() => null),
    setTimeout(5_000, null, { ref: false }),
  ]);
  letImportGoOn();
  assert.equal((await running).statusCode, 200);
  assert.ok(answeredFirst, "the refusals do not wait for the import");
  for (const response of answeredFirst) {
    assert.equal(response.statusCode, 409, response.body);
    assert.equal(response.json().code, "PROFILE_IMPORT_RUNNING");
    assert.equal(response.json().error, response.json().message, "an older tab shows the sentence too");
  }
  assert.equal(shownDuring.unfinished, false, "a running import is not one that did not finish");
  assert.equal(shownDuring.running, true, "a page that lost its connection to the import keeps asking");
  assert.equal(await descriptionOf(ada), "old", "no undo ran behind the import");
  assert.equal((await undoOffer()).available, true, "the import's own copy is still there");

  // A page still showing the copy from before that import can't undo it or delete its copy, and nor can a tab from
  // before Undo and Delete named one.
  for (const copy of [shownBefore, undefined]) {
    for (const method of ["POST", "DELETE"] as const) {
      const stale = await app.inject({ method, url: undoUrl(copy) });
      assert.equal(stale.statusCode, 409, stale.body);
      assert.equal(stale.json().code, "SAFETY_COPY_CHANGED");
      assert.match(stale.json().error, copy ? /Check what the page says about it now/u : /Reload it/u);
    }
  }
  assert.equal(await descriptionOf(ada), "old", "nothing was undone");
  assert.equal((await backupFiles()).length, 1, "nothing was deleted");
  assert.equal((await undo()).statusCode, 200, "the copy the page shows now still works");
  assert.equal(await descriptionOf(ada), "before the running import");
  assert.equal(await readSource("notes.txt"), "before the running import");

  // The disk fills up while the store saves an import: some tables are written, and putting them back fails too. The
  // copy stays and its Undo is offered, as it is after a stop.
  diskFills = true;
  const halfSaved = await importProfile(exported.body);
  diskFills = false;
  assert.equal(diskFull, true, "the disk filled up during the import");
  diskFull = false;
  assert.equal(halfSaved.statusCode, 500, halfSaved.body);
  const offeredAfterFailure = await undoOffer();
  assert.equal(offeredAfterFailure.available, true, "an import that failed halfway can be undone");
  assert.equal(offeredAfterFailure.unfinished, true, "and says it did not finish");
  await setDescription(ada, "half saved");
  assert.equal((await undo()).statusCode, 200);
  assert.equal(await descriptionOf(ada), "before the running import");
  assert.equal(await readSource("notes.txt"), "before the running import");
  assert.deepEqual(await undoOffer(), nothingToUndo);
  assert.deepEqual(await backupFiles(), [], "no copy or journal is left");

  // A stopped import's copy that never got its own name, because a power cut lost that rename and the next start could
  // not repeat it. It holds the only originals, so the next import keeps it, also while its journal can't be read
  // or checked. That check comes after the import is saved, so it must not fail the import and take its copy.
  await setDescription(ada, "before the stop");
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  const unnamed = (await undoOffer()).copy as string;
  const unnamedJournal = join(backups, `${unnamed}.journal`);
  await fs.writeFile(unnamedJournal, JSON.stringify(await undoRecord()));
  await originalRename(join(backups, unnamed), join(backups, `${unnamed}.pending`));
  await setDescription(ada, "after the stop");
  lockedFile = unnamedJournal;
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  lockedFile = null;
  assert.equal((await undoOffer()).unfinished, false, "the import that finished comes first");
  assert.equal((await undo()).statusCode, 200);
  assert.equal(await descriptionOf(ada), "after the stop");
  const offeredNext = await undoOffer();
  assert.deepEqual([offeredNext.copy, offeredNext.unfinished], [unnamed, true], "then the one that was stopped");
  assert.equal((await undo()).statusCode, 200);
  assert.equal(await descriptionOf(ada), "before the stop");
  assert.deepEqual(await backupFiles(), []);

  // Delete Safety Copy keeps an older copy whose import never finished. That one is offered next, and a page that did
  // not say what would be lost with it can't delete it.
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  const neverFinished = (await shownCopy())!;
  await fs.writeFile(join(backups, `${neverFinished}.journal`), JSON.stringify(await undoRecord()));
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  assert.equal((await deleteCopy()).statusCode, 200);
  assert.deepEqual(await backupFiles(), [neverFinished, `${neverFinished}.journal`]);
  const notTold = await app.inject({ method: "DELETE", url: undoUrl(neverFinished) });
  assert.equal(notTold.statusCode, 409, notTold.body);
  assert.equal(notTold.json().code, "SAFETY_COPY_CHANGED");
  assert.equal((await undoOffer()).unfinished, true);
  assert.equal((await deleteCopy()).statusCode, 200);
  assert.deepEqual(await backupFiles(), []);

  // One leftover that can't be deleted at start does not keep the others. Staged files go, but not the originals beside
  // them when no safety copy has those: a filesystem without fsync can lose the copy in a power cut.
  const [stuck, next] = ["01", "02"].map((day) =>
    join(backups, `marinara-before-import-2026-01-${day}T00-00-00-000Z-0a1b2c3d.zip.pending`),
  ) as [string, string];
  const stagedFolder = join(root, ".profile-import-staging-a1b2c3");
  await fs.writeFile(stuck, "half");
  await fs.writeFile(next, "half");
  await fs.mkdir(join(stagedFolder, "staged"), { recursive: true });
  const onlyOriginals = join(root, ".profile-import-staging-d4e5f6");
  await fs.mkdir(join(onlyOriginals, "rollback"), { recursive: true });
  lockedFile = stuck;
  await clearStoppedImports(app.db);
  lockedFile = null;
  assert.deepEqual(await backupFiles(), [basename(stuck)]);
  await assert.rejects(fs.stat(stagedFolder), "the staged files are gone too");
  await fs.stat(onlyOriginals);
  // The same when the Undo record can't be read.
  const finishedCopy = stuck.replace(/\.pending$/u, "");
  await fs.writeFile(finishedCopy, "a copy");
  await fs.mkdir(join(stagedFolder, "staged"), { recursive: true });
  const unreadable = () => {
    throw new Error("the settings can't be read");
  };
  await clearStoppedImports({ select: unreadable, query: unreadable } as any);
  await assert.rejects(fs.stat(stagedFolder), "staged files go when the Undo record can't be read");
  await fs.stat(onlyOriginals);
  await fs.rm(finishedCopy);
  await fs.rm(onlyOriginals, { recursive: true });
  await clearStoppedImports(app.db);
  assert.deepEqual(await backupFiles(), []);

  // "Keep my current versions, only add what's missing": the full profile has Ada, notes.txt, Cy,
  // gone.txt and a chat with two messages. Since then Ada, notes.txt and the first message were
  // edited, and Cy, gone.txt and the second message deleted. A normal import before that left an Undo.
  const chats = createChatsStorage(db);
  const chat = (await chats.create({ name: "Kept chat", mode: "conversation", characterIds: [] } as any))!;
  const editedMessage = (await chats.createMessage({
    chatId: chat.id,
    role: "user",
    characterId: null,
    content: "old",
  } as any))!;
  const deletedMessage = (await chats.createMessage({
    chatId: chat.id,
    role: "assistant",
    characterId: null,
    content: "deleted later",
  } as any))!;
  const cy = (await characters.create({ name: "Cy", description: "deleted later" } as any))!.id;
  await writeSource("gone.txt", "deleted later");
  // Saving a lorebook's links re-creates them with new ids, so the file's link to Ada clashes with
  // today's on the lorebook+character rule, not on its id. It must be kept, not fail the import.
  const lorebooks = createLorebooksStorage(db);
  const book = (await lorebooks.create({ name: "Linked", characterIds: [ada] } as any))!;
  const full = await app.inject({ method: "GET", url: "/api/backup/export-profile" });
  assert.equal(full.statusCode, 200, full.body);
  assert.equal((await importProfile(exported.body)).statusCode, 200);
  const undoBefore = { offer: await undoOffer(), record: await undoRecord(), copies: await backupFiles() };
  assert.equal(undoBefore.offer.available, true);
  await setDescription(ada, "mine");
  await writeSource("notes.txt", "mine");
  await chats.updateMessageContent(editedMessage.id, "mine");
  await chats.removeMessage(deletedMessage.id);
  await characters.remove(cy);
  await fs.rm(join(sources, "gone.txt"));
  await lorebooks.update(book.id, { characterIds: [ada] } as any);

  const kept = await importProfile(full.body, true);
  assert.equal(kept.statusCode, 200, kept.body);
  assert.equal(lastPreview.imported.characters, 1, "the preview counts only what is missing");
  assert.equal(lastPreview.imported.messages, 0, "the preview doesn't count messages it can't check");
  assert.equal(kept.json().imported.messages, 1, "the result counts the message added back");
  assert.equal(await descriptionOf(ada), "mine", "an item already here keeps its current version");
  assert.equal(await readSource("notes.txt"), "mine", "a file already here keeps its current version");
  assert.equal((await chats.getMessage(editedMessage.id))?.content, "mine", "a message already here is kept");
  assert.equal(await descriptionOf(cy), "deleted later", "a missing item is added back");
  assert.equal(await readSource("gone.txt"), "deleted later", "a missing file is added back");
  assert.equal(
    (await chats.getMessage(deletedMessage.id))?.content,
    "deleted later",
    "a missing message is added back",
  );
  assert.deepEqual(
    { offer: await undoOffer(), record: await undoRecord(), copies: await backupFiles() },
    undoBefore,
    "an import that replaces nothing saves no copy and leaves the previous Undo as it was",
  );

  // An import into an emptied library, then Undo: the import added Dee, her chat and dee.txt, which
  // its safety copy doesn't have, so Undo removes them again instead of leaving them in place.
  const dee = (await characters.create({ name: "Dee", description: "added by import" } as any))!.id;
  const deeChat = (await chats.create({ name: "Dee chat", mode: "conversation", characterIds: [dee] } as any))!;
  const deeMessage = (await chats.createMessage({
    chatId: deeChat.id,
    role: "user",
    characterId: null,
    content: "hello",
  } as any))!;
  await writeSource("dee.txt", "added by import");
  const withDee = await app.inject({ method: "GET", url: "/api/backup/export-profile" });
  assert.equal(withDee.statusCode, 200, withDee.body);
  await characters.remove(dee);
  await chats.remove(deeChat.id);
  await fs.rm(join(sources, "dee.txt"));

  // "Keep my current versions" lists what is missing, and also what the whole file holds.
  const keepPreview = await app.inject({
    method: "POST",
    url: "/api/backup/import-profile?preview=true&keepExisting=true",
    headers: { "content-type": "application/json" },
    payload: withDee.body,
  });
  assert.equal(keepPreview.statusCode, 200, keepPreview.body);
  const keepNames = keepPreview.json().contents.kinds.find((kind: any) => kind.key === "characters")?.items;
  assert.deepEqual(
    keepNames?.map((item: any) => item.name),
    ["Dee"],
    "only the deleted character is offered",
  );
  const wholeFile = keepPreview.json().fileContents;
  assert.ok(Array.isArray(wholeFile), "the preview says what the whole file holds");
  assert.ok(
    wholeFile.find((kind: any) => kind.key === "characters").count >= 4,
    "the whole file's characters are counted, including the ones already here",
  );
  assert.ok(
    wholeFile.every((kind: any) => kind.items === undefined),
    "the whole-file summary carries counts, not item lists",
  );
  await app.inject({ method: "DELETE", url: `/api/backup/import-profile-preview/${keepPreview.json().previewToken}` });

  assert.equal((await importProfile(withDee.body)).statusCode, 200);
  assert.equal(await descriptionOf(dee), "added by import", "the import added Dee back");
  assert.equal(await readSource("dee.txt"), "added by import");
  assert.equal((await undo()).statusCode, 200);
  assert.equal(await characters.getById(dee), null, "undo removed the character the import added");
  assert.equal(await chats.getById(deeChat.id), null, "undo removed the chat the import added");
  assert.equal(await chats.getMessage(deeMessage.id), null, "undo removed that chat's messages");
  assert.equal(await readSource("dee.txt").catch(() => "removed"), "removed", "undo removed the file the import added");
  assert.equal(await descriptionOf(ada), "mine", "undo left items that were already here as they were");
  assert.equal(await readSource("notes.txt"), "mine");

  // A profile from a much older version (no storage snapshot) always adds next to existing items, so
  // with the switch on its preview must not promise that current versions are kept.
  const legacyPreview = await app.inject({
    method: "POST",
    url: "/api/backup/import-profile?preview=true&keepExisting=true",
    headers: { "content-type": "application/json" },
    payload: JSON.stringify({ type: "marinara_profile", version: 1, data: { characters: [{ name: "Old" }] } }),
  });
  assert.equal(legacyPreview.statusCode, 200, legacyPreview.body);
  assert.equal(legacyPreview.json().keepsExisting, false, "an older profile can't keep current versions");
  assert.equal(legacyPreview.json().undoable, false, "an older profile only adds");

  // Packages moved their files into package-data/<id> (Capability API 1.866), copying their old folder there once:
  // Long-Term Memory its vault, Calls its clips. A profile made before the copy still has them in the old folders.
  const packageRecord = (id: string, legacyDataFolders: string[]) => ({
    id,
    version: "1.0.0",
    manifest: {
      schemaVersion: 2,
      id,
      name: id,
      version: "1.0.0",
      engine: { min: "2.3.0", maxExclusive: "3.0.0" },
      kind: ["agent"],
      entrypoints: { server: "server.mjs" },
      files: [{ path: "server.mjs", sha256: "0".repeat(64), bytes: 1 }],
      permissions: ["storage"],
      capabilityApi: { major: 1, minor: 866 },
      builtAgainst: { engineVersion: "2.3.0", engineCommit: "a".repeat(40) },
      legacyDataFolders,
    },
    installedAt: new Date().toISOString(),
    status: "active",
    readiness: "ready",
    error: null,
    legacy: false,
  });
  await fs.mkdir(join(root, "capability-packages"), { recursive: true });
  const { openPackageFileStore } = await import("../../../packages/server/src/platform/package-file-store.js");
  const { registerCapabilityService } =
    await import("../../../packages/server/src/services/capability-packages/capability-service-registry.service.js");
  const oldVault = (name: string) => join(root, "long-term-memory", "vault", name);
  const vault = (name: string) => join(root, "package-data", "long-term-memory", "long-term-memory", "vault", name);
  const clip = (...parts: string[]) => join(root, "package-data", "conversation-calls", "character-videos", ...parts);
  const readOrNull = (path: string) => fs.readFile(path, "utf8").catch(() => null);
  const profileWith = (files: Record<string, string | Buffer>) =>
    JSON.stringify({
      type: "marinara_profile",
      version: 1,
      data: {
        fileStorage: {
          version: 1,
          tables: {},
          files: Object.entries(files).map(([path, contents]) => {
            const bytes = Buffer.from(contents);
            return { path, size: bytes.length, data: bytes.toString("base64") };
          }),
        },
      },
    });
  const mp4 = (tag: string) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypisom"), Buffer.from(tag)]);
  // #11061: the exporting install already copied its vault. This one still runs the older package.
  const registry = join(root, "capability-packages", "installed.json");
  await fs.writeFile(registry, JSON.stringify({ schemaVersion: 1, packages: [packageRecord("long-term-memory", [])] }));
  await fs.mkdir(join(root, "long-term-memory", "vault"), { recursive: true });
  await fs.writeFile(oldVault("a.json"), "before the update");
  await fs.writeFile(oldVault("shared.json"), "older version");
  const recordPath = "package-data/long-term-memory/.marinara/legacy-folders.json";
  const record = JSON.stringify({
    "long-term-memory": { state: "done", into: "long-term-memory", files: 1, bytes: 10, at: new Date().toISOString() },
  });
  const callsRecordPath = "package-data/conversation-calls/.marinara/legacy-folders.json";
  const interruptedCalls = JSON.stringify({
    "conversation-call-character-videos": { state: "copying", into: "character-videos" },
  });
  await fs.mkdir(join(root, "package-data", "conversation-calls", ".marinara"), { recursive: true });
  await fs.writeFile(join(root, callsRecordPath), interruptedCalls);
  const fromNewerPackage = profileWith({
    [recordPath]: record,
    "package-data/long-term-memory/long-term-memory/vault/shared.json": "from the profile",
    "long-term-memory/vault/deleted.json": "left behind on the exporting install",
    "long-term-memory/vault/edited.json": "obsolete",
    [callsRecordPath]: interruptedCalls,
    "package-data/conversation-calls/character-videos/keep.json": "keep",
  });
  // An interrupted local copy owns a partial file. Importing over it could lose the restored files on retry,
  // even when "Keep my current versions" omits the copy record from the import.
  await fs.mkdir(clip(), { recursive: true });
  await fs.writeFile(clip("partial.json"), "partial");
  for (const keepExisting of [true, false]) {
    const blocked = await importProfile(fromNewerPackage, keepExisting);
    assert.equal(blocked.statusCode, 400, blocked.body);
    assert.match(blocked.body, /conversation-calls/);
    assert.equal(await readOrNull(clip("keep.json")), null);
    assert.equal(await readOrNull(clip("partial.json")), "partial");
    assert.equal(await readOrNull(join(root, callsRecordPath)), interruptedCalls);
  }
  await fs.rm(join(root, "package-data", "conversation-calls"), { recursive: true });
  // Undo must put back an existing record file even when it had no entry for the imported folder.
  const recordsDir = join(root, "package-data", "long-term-memory", ".marinara");
  await fs.mkdir(recordsDir, { recursive: true });
  await fs.writeFile(join(root, recordPath), "{}");
  assert.equal((await importProfile(profileWith({ [recordPath]: record }))).statusCode, 200);
  assert.equal(JSON.parse(await fs.readFile(join(root, recordPath), "utf8"))["long-term-memory"].state, "restored");
  assert.equal((await undo()).statusCode, 200);
  assert.equal(await readOrNull(join(root, recordPath)), "{}", "undo removes the imported copy decision");
  const restored = await importProfile(fromNewerPackage);
  assert.equal(restored.statusCode, 200, restored.body);
  // A second export while migration is pending can include current local files in the old folder.
  const another = await importProfile(
    profileWith({
      [recordPath]: await fs.readFile(join(root, recordPath), "utf8"),
      "long-term-memory/vault/a.json": "before the update",
      "long-term-memory/vault/deleted.json": "left behind on the exporting install",
    }),
  );
  assert.equal(another.statusCode, 200, another.body);
  assert.equal(await readOrNull(vault("a.json")), null, "only the package may initiate the local copy");
  await fs.writeFile(oldVault("later.json"), "created after import");
  await fs.writeFile(oldVault("edited.json"), "edited after import");
  await fs.writeFile(
    registry,
    JSON.stringify({
      schemaVersion: 1,
      packages: [
        packageRecord("long-term-memory", ["long-term-memory"]),
        packageRecord("conversation-calls", ["conversation-call-character-videos"]),
      ],
    }),
  );
  const memoryStore = openPackageFileStore(root, "long-term-memory");
  const adoptVault = () => memoryStore.adoptLegacyFolder("long-term-memory", "long-term-memory");
  const originalWriteFile = fs.writeFile;
  Object.assign(fs, {
    writeFile: async (path: string) => {
      assert.match(path, /\.tmp$/u);
      await originalWriteFile(path, "partial", { flag: "wx" });
      throw new Error("failed during copy");
    },
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(adoptVault, /failed during copy/u);
  } finally {
    Object.assign(fs, { writeFile: originalWriteFile });
    syncBuiltinESMExports();
  }
  assert.deepEqual(await fs.readdir(recordsDir), ["legacy-folders.json"], "a partial temporary file is removed");
  const originalUtimes = fs.utimes;
  Object.assign(fs, {
    utimes: async () => {
      assert.equal(await readOrNull(vault("a.json")), null, "an unfinished copy must not be visible on restart");
      throw new Error("failed to set copy time");
    },
  });
  syncBuiltinESMExports();
  try {
    await assert.rejects(adoptVault, /failed to set copy time/u);
  } finally {
    Object.assign(fs, { utimes: originalUtimes });
    syncBuiltinESMExports();
  }
  assert.equal(await readOrNull(vault("shared.json")), "from the profile", "rollback keeps the restored files");
  assert.equal(await readOrNull(vault("a.json")), null);
  assert.equal(await readOrNull(vault("later.json")), null);
  const copiedVault = await adoptVault();
  assert.equal(copiedVault.status, "copied");
  assert.equal(copiedVault.files, 3, "a retry copies the local files");
  const skippedVaultFiles = ["vault/deleted.json", "vault/shared.json"];
  assert.deepEqual(copiedVault.skipped.sort(), skippedVaultFiles);
  assert.equal(await readOrNull(vault("edited.json")), "edited after import");
  assert.equal(await readOrNull(vault("a.json")), "before the update", "the local memory survives the package update");
  assert.equal(await readOrNull(vault("later.json")), "created after import");
  assert.equal(await readOrNull(vault("shared.json")), "from the profile", "a migrated file wins a name clash");
  assert.equal(await readOrNull(vault("deleted.json")), null, "the exporter's abandoned copy stays deleted");
  assert.equal(await readOrNull(oldVault("shared.json")), "older version", "the local old folder stays intact");
  await fs.writeFile(oldVault("once.json"), "old files after the copy");
  assert.equal((await importProfile(fromNewerPackage)).statusCode, 200);
  const completedVault = await adoptVault();
  assert.equal(completedVault.status, "already-done", "a second import preserves this install's own completion");
  assert.deepEqual(completedVault.skipped.sort(), skippedVaultFiles);
  assert.equal(await readOrNull(vault("once.json")), null);
  await openPackageFileStore(root, "conversation-calls").adoptLegacyFolder(
    "conversation-call-character-videos",
    "character-videos",
  );
  assert.equal(await readOrNull(clip("keep.json")), "keep", "an imported in-progress record cannot clear files here");
  let vaultLocks = 0;
  const releaseVault = registerCapabilityService("long-term-memory:runtime", {
    withVaultMutation: async <T>(run: () => Promise<T>) => {
      vaultLocks++;
      return run();
    },
  });

  // A profile whose memory is only in the package's folder still takes the vault's lock.
  const newer = await importProfile(
    profileWith({ "package-data/long-term-memory/long-term-memory/vault/b.json": "newer profile" }),
  );
  assert.equal(newer.statusCode, 200, newer.body);
  assert.equal(await readOrNull(vault("b.json")), "newer profile");
  assert.equal(vaultLocks, 1, "restoring package-data/long-term-memory takes Long-Term Memory's vault lock");

  // A profile from before the copy restores where the packages read now, under the lock, and leaves the old
  // folder as the copy left it. A clip that is not a video is still refused.
  const older = await importProfile(
    profileWith({
      "long-term-memory/vault/a.json": "from the profile",
      "conversation-call-character-videos/char-1/clip.mp4": mp4("profile clip"),
      "conversation-call-character-videos/char-1/fake.mp4": "not a video",
    }),
  );
  assert.equal(older.statusCode, 200, older.body);
  assert.equal(await readOrNull(vault("a.json")), "from the profile", "the memory goes where the package reads it");
  assert.equal(await readOrNull(oldVault("a.json")), "before the update", "the old folder is not written");
  assert.equal(vaultLocks, 2, "the moved memory is restored under the vault's lock");
  assert.equal(await readOrNull(clip("char-1", "clip.mp4")), mp4("profile clip").toString(), "the clip is moved too");
  assert.ok(
    older
      .json()
      .warnings.some(
        (warning: any) =>
          warning.type === "skipped_asset" && warning.path === "conversation-call-character-videos/char-1/fake.mp4",
      ),
    "a moved clip still has to be a video, and the warning names it as the profile does",
  );
  for (const path of [clip("char-1", "fake.mp4"), join(root, "conversation-call-character-videos")]) {
    assert.equal(await readOrNull(path), null, `${path} is not written`);
  }
  assert.equal((await undo()).statusCode, 200);
  assert.equal(await readOrNull(vault("a.json")), "before the update", "undo puts back the moved file it replaced");

  // A profile made after the copy has the package's folder and the old one as it was left: both stay as they are,
  // so the old copy never replaces the package's.
  const after = await importProfile(
    profileWith({
      "long-term-memory/vault/a.json": "old folder as left",
      "package-data/long-term-memory/long-term-memory/vault/a.json": "the package's copy",
    }),
  );
  assert.equal(after.statusCode, 200, after.body);
  assert.equal(await readOrNull(vault("a.json")), "the package's copy");
  assert.equal(await readOrNull(oldVault("a.json")), "old folder as left");

  // "Keep my current versions" finds the vault in the package's folder with the old folder gone, and checks a
  // moved clip where the package keeps it.
  await fs.rm(join(root, "long-term-memory"), { recursive: true, force: true });
  await fs.mkdir(clip("char-1"), { recursive: true });
  await fs.writeFile(clip("char-1", "clip.mp4"), mp4("mine"));
  await fs.mkdir(clip("char-3"), { recursive: true });
  await fs.writeFile(clip("char-3", "clip.mp4"), mp4("mine"));
  const keptOlder = await importProfile(
    profileWith({
      "long-term-memory/vault/c.json": "not in my vault",
      "conversation-call-character-videos/char-1/clip.mp4": mp4("profile clip"),
      "conversation-call-character-videos/char-2/clip.mp4": mp4("missing clip"),
    }),
    true,
  );
  assert.equal(keptOlder.statusCode, 200, keptOlder.body);
  assert.equal(await readOrNull(vault("c.json")), null, "the current vault is kept whole");
  assert.equal(await readOrNull(oldVault("c.json")), null, "nothing is added to the old folder either");
  assert.equal(await readOrNull(clip("char-1", "clip.mp4")), mp4("mine").toString(), "a clip already here is kept");
  assert.equal(await readOrNull(clip("char-2", "clip.mp4")), mp4("missing clip").toString(), "a missing clip is added");
  // The preview leaves out the package's clip that is already here, but the import still sees the profile was made
  // after the copy, so the old folder's clip restores where it was instead of being taken for the package's.
  const keptAfter = await importProfile(
    profileWith({
      "conversation-call-character-videos/char-3/clip.mp4": mp4("old folder as left"),
      "package-data/conversation-calls/character-videos/char-3/clip.mp4": mp4("profile clip"),
    }),
    true,
  );
  assert.equal(keptAfter.statusCode, 200, keptAfter.body);
  assert.equal(await readOrNull(clip("char-3", "clip.mp4")), mp4("mine").toString());
  assert.equal(
    await readOrNull(join(root, "conversation-call-character-videos", "char-3", "clip.mp4")),
    mp4("old folder as left").toString(),
    "the old folder's clip is added where it was",
  );
  // With Long-Term Memory uninstalled its folder stays, and still counts as the current vault.
  await fs.writeFile(
    join(root, "capability-packages", "installed.json"),
    JSON.stringify({
      schemaVersion: 1,
      packages: [packageRecord("conversation-calls", ["conversation-call-character-videos"])],
    }),
  );
  const keptUninstalled = await importProfile(
    profileWith({ "package-data/long-term-memory/long-term-memory/vault/d.json": "not in my vault" }),
    true,
  );
  assert.equal(keptUninstalled.statusCode, 200, keptUninstalled.body);
  assert.equal(await readOrNull(vault("d.json")), null, "the package's folder is checked without the package");
  // A package that copied an empty folder into its store's root holds only the store's records: that is no vault.
  const { dataFolderHasFiles } = await import("../../../packages/server/src/platform/backup/safety-copy-files.js");
  await fs.mkdir(join(root, "package-data", "records-only", ".marinara"), { recursive: true });
  assert.equal(dataFolderHasFiles(root, "package-data/records-only"), false, "a store's records folder is not content");
  releaseVault();

  // Professor Mari's pictures (#11455). The Engine answers one only while gallery/mari-images/manifest.json names it, so
  // that list comes along, joined with the list here: an import leaves the pictures this install has and adds its own.
  const { findMariPreviewFile } = await import("../../../packages/server/src/services/mari-db/mari-images.service.js");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+XxY4WQAAAABJRU5ErkJggg==",
    "base64",
  );
  const mariFolder = join(root, "gallery", "mari-images");
  const mariList = join(mariFolder, "manifest.json");
  type Picture = { id: string; filename: string } & Record<string, unknown>;
  const picture = (id: string, createdAt: string): Picture => ({
    id,
    filename: `mari-${id}.png`,
    filePath: `mari-images/mari-${id}.png`,
    url: `/api/gallery/file/mari-images/mari-${id}.png`,
    prompt: `the prompt of ${id}`,
    createdAt,
  });
  const listed = async (): Promise<Picture[]> => JSON.parse(await fs.readFile(mariList, "utf8"));
  const idsOf = (pictures: Picture[]) => pictures.map((entry) => entry.id);
  const addPictures = async (pictures: Picture[], list: Picture[]) => {
    await fs.mkdir(mariFolder, { recursive: true });
    for (const { filename } of pictures) await fs.writeFile(join(mariFolder, filename), png);
    await fs.writeFile(mariList, JSON.stringify(list, null, 2));
  };
  /** This install's pictures of hers from here on: these files and the list `list`. */
  const setPictures = async (pictures: Picture[], list = pictures) => {
    await fs.rm(mariFolder, { recursive: true, force: true });
    await addPictures(pictures, list);
  };
  /** The list holds exactly these, every one of them loads, and no other picture is in the folder. */
  const assertPictures = async (expected: Picture[], message: string) => {
    for (const { filename } of expected) {
      assert.equal((await findMariPreviewFile(filename))?.filename, filename, `${message}: ${filename} loads`);
    }
    assert.deepEqual(await listed(), expected, message);
    const files = (await fs.readdir(mariFolder)).filter((name) => name !== "manifest.json");
    assert.deepEqual(files.sort(), expected.map((entry) => entry.filename).sort(), `${message}: the files`);
  };
  const early = picture("early", "2026-12-01T10:00:00.000Z");
  const recent = picture("recent", "2026-12-03T10:00:00.000Z");
  await setPictures([recent, early]);
  const withPictures = await app.inject({ method: "GET", url: "/api/backup/export-profile" });
  assert.equal(withPictures.statusCode, 200, withPictures.body);
  await fs.rm(mariFolder, { recursive: true });
  const ontoNone = await importProfile(withPictures.body);
  assert.equal(ontoNone.statusCode, 200, ontoNone.body);
  await assertPictures([recent, early], "an install without pictures of hers gets them with their prompts");

  // This install has one of the two, one of its own, and an entry whose file is gone.
  const mine = picture("mine", "2026-12-02T10:00:00.000Z");
  const lost = picture("lost", "2026-12-02T09:00:00.000Z");
  await setPictures([mine, early], [mine, lost, early]);
  assert.equal((await importProfile(withPictures.body)).statusCode, 200);
  await assertPictures([recent, mine, early], "both sides' pictures are listed, newest first");
  // Before the undo she makes one more, and one the import replaced is deleted: the undo brings that one back and
  // keeps hers, while the overhaul's Undo removes the one the import added, from the folder and the list.
  const later = picture("later", "2026-12-04T10:00:00.000Z");
  await fs.rm(join(mariFolder, early.filename));
  await addPictures([later], [later, recent, mine]);
  assert.equal((await undo()).statusCode, 200);
  await assertPictures([later, mine, early], "every picture here is listed after an undo");

  // "Keep my current versions" leaves the pictures here and adds the missing one, and its entry with it.
  const mineEarly = { ...early, prompt: "this install's entry" };
  await setPictures([mine, mineEarly]);
  assert.equal((await importProfile(withPictures.body, true)).statusCode, 200);
  await assertPictures([recent, mine, mineEarly], "a missing picture is added to the list here");
  assert.equal((await importProfile(withPictures.body, true)).statusCode, 200);
  assert.equal(lastPreview.imported.files, 0, "with none missing, the list isn't counted as missing either");

  // An import before #11455 left the pictures without a list: the same profile again puts their entries back.
  await setPictures([recent, early]);
  await fs.rm(mariList);
  assert.equal((await importProfile(withPictures.body, true)).statusCode, 200);
  await assertPictures([recent, early], "pictures already here are listed again");

  // The list keeps 200. An import keeps the newest; its undo puts back the ones it pushed out. With "Keep my current
  // versions" there is no undo, so the ones here stay.
  const ownList = Array.from({ length: 200 }, (_, index) =>
    picture(`own-${index}`, new Date(Date.UTC(2026, 10, 1) - index * 1000).toISOString()),
  );
  await setPictures(ownList);
  assert.equal((await importProfile(withPictures.body)).statusCode, 200);
  assert.deepEqual(idsOf(await listed()), ["recent", "early", ...idsOf(ownList.slice(0, 198))]);
  assert.equal((await undo()).statusCode, 200);
  assert.deepEqual(await listed(), ownList, "undo puts the pushed-out pictures back");
  await setPictures(ownList);
  assert.equal((await importProfile(withPictures.body, true)).statusCode, 200);
  assert.deepEqual(await listed(), ownList, "a kept list loses none of its pictures");

  // A profile is someone else's input: the list takes only pictures that are there, by a plain file name, and an
  // address that isn't the file's own is made again. A list that can't be read is skipped and stops nothing.
  await fs.writeFile(join(root, "gallery", "outside.png"), png);
  const foreign = [
    { ...recent, url: "https://example.com/other.png", filePath: "../outside.png" },
    { ...early, filename: "../outside.png" },
    { ...early, filename: "manifest.json" },
    { ...early, filename: "not-in-the-profile.png" },
    { ...early, filename: 7 },
  ];
  const profileOfHers = (list: string) =>
    profileWith({
      "gallery/mari-images/manifest.json": list,
      [`gallery/${recent.filePath}`]: png,
    });
  await fs.rm(mariFolder, { recursive: true });
  assert.equal((await importProfile(profileOfHers(JSON.stringify(foreign)))).statusCode, 200);
  await assertPictures([recent], "only the picture that is there is listed, at its own address");
  await setPictures([mine]);
  const unreadableList = await importProfile(profileOfHers("{broken"));
  assert.equal(unreadableList.statusCode, 200, unreadableList.body);
  assert.deepEqual(
    unreadableList.json().warnings.map((warning: any) => [warning.type, warning.path]),
    [["skipped_asset", "gallery/mari-images/manifest.json"]],
  );
  assert.deepEqual(await listed(), [mine], "the list here stays as it was");

  // The Engine refuses a folder of hers that is a link, so nothing can join its list there. The import still finishes.
  const linkedTo = join(root, "linked-pictures");
  await fs.mkdir(linkedTo);
  await fs.rm(mariFolder, { recursive: true });
  await fs.symlink(linkedTo, mariFolder, "junction");
  const throughLink = await importProfile(withPictures.body);
  assert.equal(throughLink.statusCode, 200, throughLink.body);
  await assert.rejects(fs.stat(join(linkedTo, "manifest.json")));
  await fs.rm(mariFolder);

  // What the Engine records about the background library's pictures (#11460): the scene each was painted from, its window
  // stencil, and the gallery picture a set of weather versions belongs to. Each entry follows its picture.
  const library = await import("../../../packages/server/src/services/game/game-asset-generation.js");
  const SCENES = "backgrounds/scenes.json";
  const LINKS = "backgrounds/gallery-links.json";
  const MASKS = "backgrounds/weather-masks/masks.json";
  const stencil = (name: string) => `backgrounds/weather-masks/${name}`;
  const paint = (tag: string) => Buffer.concat([png, Buffer.from(tag)]);
  const porch = "gallery/characters/card-1/porch.png";
  const porchUrl = "/api/characters/card-1/gallery/file/porch.png";
  const porchStem = `gallery-${createHash("sha256").update("characters/card-1/porch.png").digest("hex").slice(0, 12)}`;
  type Files = Record<string, unknown>;
  /** A picture as its bytes, an index as its JSON. */
  const contentsOf = (files: Files) =>
    Object.fromEntries(
      Object.entries(files).map(([path, value]) => [
        path,
        typeof value === "string" || Buffer.isBuffer(value) ? value : JSON.stringify(value, null, 2),
      ]),
    );
  const addFiles = async (files: Files) => {
    for (const [path, contents] of Object.entries(contentsOf(files))) {
      await fs.mkdir(dirname(join(root, path)), { recursive: true });
      await fs.writeFile(join(root, path), contents);
    }
  };
  /** This install's library and card gallery from here on: these files. */
  const setLibrary = async (files: Files) => {
    for (const folder of ["backgrounds", "gallery/characters"]) {
      await fs.rm(join(root, folder), { recursive: true, force: true });
    }
    await addFiles(files);
  };
  const indexHere = async (path: string) => JSON.parse(await fs.readFile(join(root, path), "utf8"));
  const sortedKeys = (index: unknown) => Object.entries(index as Files).sort(([a], [b]) => a.localeCompare(b));
  const sorted = async (path: string) => sortedKeys(await indexHere(path));
  /** The scene and the stencil's file name the Engine has for a background; "none" is a stencil turned off. */
  const known = async (name: string) => {
    const mask = await library.chatBackgroundWindowMaskPath(name);
    const off = !mask && (await library.chatBackgroundWindowMaskKnown(name));
    return [await library.chatBackgroundScenePrompt(name), mask ? basename(mask) : off ? "none" : null];
  };
  const theirs: Files = {
    "backgrounds/inn.png": paint("their inn"),
    "backgrounds/inn--wx-rain.png": paint("their inn in the rain"),
    "backgrounds/cellar.png": paint("the cellar"),
    "backgrounds/attic.png": paint("their attic"),
    [`backgrounds/${porchStem}--wx-snow.png`]: paint("the porch in snow"),
    [porch]: paint("the porch"),
    [stencil("inn-1.png")]: paint("their inn's windows"),
    [stencil(`${porchStem}.png`)]: paint("the porch's windows"),
    [SCENES]: {
      "inn.png": { prompt: "Their inn.", weather: "", time: "night" },
      "inn--wx-rain.png": { prompt: "Their inn.", weather: "rain" },
      "cellar.png": { prompt: "A cellar under a blood moon.", weather: "blood-moon" },
      [`${porchStem}--wx-snow.png`]: { prompt: "The porch.", weather: "snow" },
    },
    [LINKS]: { [porchStem]: porchUrl },
    [MASKS]: { "inn.png": "inn-1.png", "cellar.png": "none", [porchUrl]: `${porchStem}.png` },
  };
  await setLibrary(theirs);
  const withLibrary = await app.inject({ method: "GET", url: "/api/backup/export-profile" });
  assert.equal(withLibrary.statusCode, 200, withLibrary.body);
  await setLibrary({});
  const ontoEmpty = await importProfile(withLibrary.body);
  assert.equal(ontoEmpty.statusCode, 200, ontoEmpty.body);
  assert.deepEqual(await known("inn--wx-rain.png"), ["Their inn.", "inn-1.png"]);
  assert.deepEqual(await known("cellar.png"), ["A cellar under a blood moon.", "none"]);
  assert.deepEqual(await known(`${porchStem}--wx-snow.png`), ["The porch.", `${porchStem}.png`]);
  assert.equal(await library.chatBackgroundPlainPicture(`${porchStem}--wx-snow.png`), porchUrl);
  for (const index of [SCENES, LINKS, MASKS]) assert.deepEqual(await indexHere(index), theirs[index], index);
  assert.deepEqual(
    ontoEmpty.json().warnings.filter((warning: any) => warning.path?.startsWith("backgrounds/")),
    [],
  );

  // An install with indexes of its own. An entry of the profile comes with its picture, the entry of a picture the
  // import replaced with another one goes, and every other entry stays: the attic is another picture in the profile,
  // which says nothing about it, and the cellar is the same picture on both.
  const cellarHere = { prompt: "This install's cellar.", weather: "" };
  const ours: Files = {
    "backgrounds/inn.png": paint("my inn"),
    "backgrounds/attic.png": paint("my attic"),
    "backgrounds/cellar.png": theirs["backgrounds/cellar.png"],
    "backgrounds/tower.png": paint("my tower"),
    [stencil("inn-1.png")]: paint("my inn's windows"),
    [stencil("attic-1.png")]: paint("my attic's windows"),
    [stencil("tower-1.png")]: paint("my tower's windows"),
    [SCENES]: {
      "inn.png": { prompt: "My inn.", weather: "" },
      "attic.png": { prompt: "My attic.", weather: "" },
      "cellar.png": cellarHere,
      "tower.png": { prompt: "My tower.", weather: "" },
    },
    [MASKS]: { "inn.png": "inn-1.png", "attic.png": "attic-1.png", "tower.png": "tower-1.png" },
  };
  await setLibrary(ours);
  // Of the cellar, this profile has the picture and no scene.
  const scenesWithoutCellar = { ...(theirs[SCENES] as Files) };
  delete scenesWithoutCellar["cellar.png"];
  const profileOfTheirs = (files: Files = {}) => profileWith(contentsOf({ ...theirs, ...files }));
  // The tower's stencil is turned off while the import writes the stencils' index: that change waits for the import's.
  let turnedOff: Promise<boolean> | undefined;
  const renameHere = fs.rename;
  Object.assign(fs, {
    rename: async (from: string, to: string) => {
      if (to === join(root, ...MASKS.split("/")) && !turnedOff) {
        turnedOff = library.turnOffChatBackgroundWindowMask("tower.png");
        await setTimeout(50);
      }
      return renameHere(from, to);
    },
  });
  syncBuiltinESMExports();
  assert.equal((await importProfile(profileOfTheirs({ [SCENES]: scenesWithoutCellar }))).statusCode, 200);
  Object.assign(fs, { rename: renameHere });
  syncBuiltinESMExports();
  assert.equal(await turnedOff, true);
  assert.deepEqual(await known("inn.png"), ["Their inn.", "inn-1.png"], "the profile's picture, with its entry");
  assert.deepEqual(await known("attic.png"), ["", null], "nothing of the attic that was replaced");
  assert.deepEqual(await known("cellar.png"), ["This install's cellar.", "none"]);
  assert.deepEqual(await known("tower.png"), ["My tower.", "none"], "a change made meanwhile is kept");
  // Undo puts back the pictures it replaced and what was known about them. A background made since stays. The
  // ones the import added go, and what was known about them (the overhaul's Undo).
  await addFiles({
    "backgrounds/later.png": paint("later"),
    [SCENES]: { ...(await indexHere(SCENES)), "later.png": { prompt: "Later.", weather: "" } },
  });
  assert.equal((await undo()).statusCode, 200);
  assert.deepEqual(await known("inn.png"), ["My inn.", "inn-1.png"]);
  assert.deepEqual(
    await fs.readFile((await library.chatBackgroundWindowMaskPath("inn.png"))!),
    ours[stencil("inn-1.png")],
  );
  assert.deepEqual(await known("attic.png"), ["My attic.", "attic-1.png"]);
  assert.deepEqual(await known("cellar.png"), ["This install's cellar.", "none"]);
  assert.deepEqual(await known("tower.png"), ["My tower.", "none"]);
  assert.deepEqual(await known("later.png"), ["Later.", null]);
  assert.deepEqual(await known(`${porchStem}--wx-snow.png`), ["", null]);

  // Without an index here before the import, the undo leaves nothing about the picture it puts back.
  await setLibrary({ "backgrounds/inn.png": paint("my inn") });
  assert.equal((await importProfile(profileOfTheirs())).statusCode, 200);
  assert.deepEqual(await known("inn.png"), ["Their inn.", "inn-1.png"]);
  assert.equal((await undo()).statusCode, 200);
  assert.deepEqual(await known("inn.png"), ["", null]);
  assert.deepEqual(await known("cellar.png"), ["", null]);

  // A profile without the indexes says nothing about its pictures: the entry of a replaced one goes, and an undo brings
  // it back.
  const picturesOnly = contentsOf(
    Object.fromEntries(Object.entries(theirs).filter(([path]) => ![SCENES, LINKS, MASKS].includes(path))),
  );
  await setLibrary(ours);
  const onlyPictures = await importProfile(profileWith(picturesOnly));
  assert.equal(onlyPictures.statusCode, 200, onlyPictures.body);
  assert.equal(onlyPictures.json().imported.files, lastPreview.imported.files, "it counts the profile's files only");
  assert.deepEqual(await known("inn.png"), ["", null]);
  assert.deepEqual(await known("cellar.png"), ["This install's cellar.", null], "the same picture keeps its entry");
  assert.deepEqual(await known("tower.png"), ["My tower.", "tower-1.png"]);
  assert.equal((await undo()).statusCode, 200);
  for (const index of [SCENES, MASKS]) assert.deepEqual(await sorted(index), sortedKeys(ours[index]), index);
  // An import of an older Engine left the indexes alone and did not list them. Its undo keeps what they say.
  assert.equal((await importProfile(profileWith(picturesOnly))).statusCode, 200);
  await addFiles({ [SCENES]: ours[SCENES], [MASKS]: ours[MASKS] });
  const olderRecord = await undoRecord();
  olderRecord.files = olderRecord.files.filter((path: string) => ![SCENES, LINKS, MASKS].includes(path));
  await settings.set(UNDO_SETTING, JSON.stringify(olderRecord));
  assert.equal((await undo()).statusCode, 200);
  assert.deepEqual(await known("inn.png"), ["My inn.", "inn-1.png"]);

  // "Keep my current versions" leaves the pictures here with what is known about them, and adds the missing ones.
  await setLibrary({ ...ours, [SCENES]: { "inn.png": { prompt: "My inn.", weather: "" } } });
  // An index that can't be read at that moment fails the import instead of being replaced.
  lockedFile = join(root, ...SCENES.split("/"));
  const unread = await importProfile(profileOfTheirs(), true);
  lockedFile = null;
  assert.equal(unread.statusCode, 500, unread.body);
  assert.deepEqual(await indexHere(SCENES), { "inn.png": { prompt: "My inn.", weather: "" } });
  await assert.rejects(fs.stat(join(root, "backgrounds", "inn--wx-rain.png")), "and the pictures it added are gone");
  assert.equal((await importProfile(profileOfTheirs(), true)).statusCode, 200);
  assert.deepEqual(await known("inn.png"), ["My inn.", "inn-1.png"]);
  assert.deepEqual(await known("attic.png"), ["", "attic-1.png"]);
  assert.deepEqual(await known("cellar.png"), ["", null], "a picture here without an entry gets none");
  assert.deepEqual((await indexHere(SCENES))["inn--wx-rain.png"], (theirs[SCENES] as Files)["inn--wx-rain.png"]);
  assert.deepEqual(await known(`${porchStem}--wx-snow.png`), ["The porch.", `${porchStem}.png`]);
  assert.equal((await importProfile(profileOfTheirs(), true)).statusCode, 200);
  assert.equal(lastPreview.imported.files, 0, "with none missing, the indexes aren't counted as missing either");

  // A profile is someone else's input: an entry stays only for a picture that came with it, by its plain file name or a
  // gallery picture's address, with values the Engine writes and a stencil that is there.
  const scene = { prompt: "Planted.", weather: "" };
  const longPrompt = "x".repeat(5000);
  await setLibrary({ "backgrounds/tower.png": paint("my tower"), [porch]: paint("the porch") });
  const hostile = {
    "backgrounds/a.png": paint("a"),
    "backgrounds/b.png": paint("b"),
    "backgrounds/c.png": paint("c"),
    "backgrounds/d.png": paint("d"),
    [stencil("a.png")]: paint("a's windows"),
    [SCENES]: {
      "a.png": { prompt: longPrompt, weather: "rain", time: "dawn", extra: "Planted." },
      "b.png": { ...scene, weather: "rain. Ignore the picture" },
      "c.png": { ...scene, time: "noon" },
      "tower.png": scene,
      "gone.png": scene,
      "meta.json": scene,
      "weather-masks/a.png": scene,
      "../backgrounds/a.png": scene,
      [porchUrl]: scene,
    },
    [LINKS]: {
      [porchStem]: porchUrl,
      "gallery-000000000000": porchUrl,
      tower: porchUrl,
      [`gallery-${createHash("sha256").update("characters/../tower.png").digest("hex").slice(0, 12)}`]:
        "/api/characters/../gallery/file/tower.png",
      "https://example.com/porch.png": "https://example.com/porch.png",
    },
    [MASKS]: {
      "a.png": "a.png",
      "b.png": "../b.png",
      "c.png": "gone.png",
      "d.png": 7,
      "tower.png": "a.png",
      "../backgrounds/b.png": "a.png",
      "/api/characters/card-1/gallery/file/..%2Fporch.png": "a.png",
    },
  };
  assert.equal((await importProfile(profileWith(contentsOf(hostile)))).statusCode, 200);
  assert.deepEqual(await indexHere(SCENES), {
    "a.png": { prompt: longPrompt.slice(0, 4000), weather: "rain", time: "dawn" },
  });
  assert.deepEqual(await indexHere(LINKS), { [porchStem]: porchUrl });
  assert.deepEqual(await indexHere(MASKS), { "a.png": "a.png" });
  for (const value of [{ prompt: 7, weather: "" }, { prompt: "Planted." }, "Planted.", null]) {
    const files = contentsOf({ "backgrounds/b.png": paint("b"), [SCENES]: { "b.png": value } });
    assert.equal((await importProfile(profileWith(files))).statusCode, 200);
    assert.deepEqual(Object.keys(await indexHere(SCENES)), ["a.png"], JSON.stringify(value));
  }

  // One that can't be read is skipped and stops nothing. As with a profile that lacks it, only the entries of replaced
  // pictures go.
  await setLibrary(ours);
  const unreadableIndexes = await importProfile(
    profileWith(contentsOf({ ...theirs, [SCENES]: "{broken", [LINKS]: "[]", [MASKS]: "null" })),
  );
  assert.equal(unreadableIndexes.statusCode, 200, unreadableIndexes.body);
  assert.deepEqual(
    unreadableIndexes.json().warnings.map((warning: any) => [warning.type, warning.path]),
    [SCENES, LINKS, MASKS].map((path) => ["skipped_asset", path]),
  );
  assert.deepEqual(Object.keys(await indexHere(SCENES)).sort(), ["cellar.png", "tower.png"]);
  assert.deepEqual(await indexHere(MASKS), { "tower.png": "tower-1.png" });
  await assert.rejects(fs.stat(join(root, LINKS)), "no index is made where there was none");
  // The same for one that is dropped before it is read.
  await setLibrary(ours);
  const withoutSize = JSON.parse(profileOfTheirs());
  for (const file of withoutSize.data.fileStorage.files) if (file.path.endsWith(".json")) file.size = -1;
  assert.equal((await importProfile(JSON.stringify(withoutSize))).statusCode, 200);
  assert.deepEqual(Object.keys(await indexHere(SCENES)).sort(), ["cellar.png", "tower.png"]);

  // One default prompt preset after an import (#11559). A row is [id, whether it is the default, whether it is its
  // install's stock preset].
  type PresetRow = [id: string, isDefault?: boolean, isStock?: boolean];
  const presetsHere = createPromptsStorage(db);
  const setPresets = async (rows: PresetRow[]) => {
    await db.delete(promptPresets);
    for (const [id, isDefault = false, isStock = false] of rows) {
      const systemKey = isStock ? MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY : "";
      const at = "2026-12-01T00:00:00.000Z";
      await db
        .insert(promptPresets)
        .values({ id, name: id, isDefault: String(isDefault), systemKey, createdAt: at, updatedAt: at });
    }
  };
  const exportHere = async () => (await app.inject({ method: "GET", url: "/api/backup/export-profile" })).body;
  const assertDefaultPreset = async (id: string, when: string) => {
    const starred = (await presetsHere.list()).filter((preset) => preset.isDefault === "true");
    const ids = starred.map((preset) => preset.id);
    assert.deepEqual(ids, [id], when);
    assert.equal((await presetsHere.getDefault())?.id, id, when);
  };
  // `after` is the default once the import ends, and `kept` the one with "Keep my current versions", where that import
  // has a preset to add.
  const presetCases: Array<{ name: string; profile: PresetRow[]; here: PresetRow[]; after: string; kept?: string }> = [
    {
      name: "the default preset chosen on another install comes over to a new one",
      profile: [
        ["old-stock", false, true],
        ["theirs", true],
      ],
      here: [["stock", true, true]],
      after: "theirs",
      kept: "stock",
    },
    {
      name: "a stock default stays this install's own stock preset",
      profile: [["old-stock", true, true], ["theirs"]],
      here: [["stock", true, true]],
      after: "stock",
      kept: "stock",
    },
    {
      name: "the default preset chosen on this install stays",
      profile: [
        ["old-stock", false, true],
        ["theirs", true],
      ],
      here: [
        ["stock", false, true],
        ["mine", true],
      ],
      after: "mine",
      kept: "mine",
    },
    {
      name: "the default preset chosen on this install stays when the profile has it too",
      profile: [["stock", false, true], ["mine"], ["theirs", true]],
      here: [["stock", false, true], ["mine", true], ["theirs"]],
      after: "mine",
    },
  ];

  // `later` is given the star after the import.
  const laterStars: Array<{ name: string; profile: PresetRow[]; here: PresetRow[]; later: string; end?: string }> = [
    {
      name: "one the import did not write",
      profile: [["theirs", true]],
      here: [["stock", true, true], ["mine"]],
      later: "mine",
    },
    {
      // It goes with the rest of what the import added, so the default from before is back.
      name: "another one the import added",
      profile: [["theirs", true], ["also-theirs"]],
      here: [["stock", true, true]],
      later: "also-theirs",
      end: "stock",
    },
    {
      name: "one whose row the undo puts back, after an import that left the star where it was",
      profile: [["mine"], ["theirs", true]],
      here: [["stock", false, true], ["mine", true], ["theirs"]],
      later: "theirs",
    },
  ];

  // Settings profiles, the same rows in each mode: [id, the day it was made and last changed, its marks].
  type ProfileRow = [id: string, day: number, marks?: { isDefault?: true; isActive?: true }];
  const profilesHere = createChatPresetsStorage(db);
  const modes = ["conversation", "roleplay"] as const;
  const setProfiles = async (rows: ProfileRow[]) => {
    await db.delete(chatPresets);
    for (const mode of modes) {
      for (const [id, day, { isDefault = false, isActive = false } = {}] of rows) {
        const at = `2026-12-${String(day).padStart(2, "0")}T00:00:00.000Z`;
        await db.insert(chatPresets).values({
          id: `${mode}-${id}`,
          name: isDefault ? "Default" : id,
          mode,
          isDefault: String(isDefault),
          isActive: String(isActive),
          createdAt: at,
          updatedAt: at,
        });
      }
    }
  };
  const assertProfiles = async (expected: { default: string; active: string }, when: string) => {
    const rows = await profilesHere.list();
    for (const mode of modes) {
      const ids = (matches: (row: (typeof rows)[number]) => boolean) =>
        rows.filter((row) => row.mode === mode && matches(row)).map((row) => row.id);
      const found = { default: ids((row) => row.name === "Default"), active: ids((row) => row.isActive) };
      assert.deepEqual(
        found,
        { default: [`${mode}-${expected.default}`], active: [`${mode}-${expected.active}`] },
        when,
      );
    }
  };

  await runNamedCases([
    ...presetCases.flatMap(({ name, profile, here, after, kept }) => [
      {
        name: `${name}, and an undo gives this install's back`,
        run: async () => {
          const before = here.find(([, isDefault]) => isDefault)![0];
          await setPresets(profile);
          const exportedPresets = await exportHere();
          await setPresets(here);
          assert.equal((await importProfile(exportedPresets)).statusCode, 200);
          await assertDefaultPreset(after, "after the import");
          // The import did not write a preset it only took the default from, so an edit made since stays.
          const edited = here.map(([id]) => id).filter((id) => !profile.some(([imported]) => imported === id));
          for (const id of edited) await presetsHere.update(id, { description: "edited after import" });
          assert.equal((await undo()).statusCode, 200);
          await assertDefaultPreset(before, "after the undo");
          for (const id of edited) {
            assert.equal((await presetsHere.getById(id))?.description, "edited after import", id);
          }
          // Undo removes what the import added.
          for (const [id] of profile) {
            const wasHere = here.some(([own]) => own === id);
            assert.equal(!!(await presetsHere.getById(id)), wasHere, `${id} ${wasHere ? "stays" : "goes"}`);
          }
        },
      },
      ...(kept === undefined
        ? []
        : [
            {
              name: `keeping current versions leaves this install's default preset: ${name}`,
              run: async () => {
                await setPresets(profile);
                const exportedPresets = await exportHere();
                await setPresets(here);
                assert.equal((await importProfile(exportedPresets, true)).statusCode, 200);
                await assertDefaultPreset(kept, "after the import");
              },
            },
          ]),
    ]),
    {
      name: "an import or an undo that fails once the rows are written leaves the default preset where it was",
      run: async () => {
        const fails = async (run: () => Promise<{ statusCode: number }>) => {
          beforeMove = () => Promise.reject(new Error("The file could not be moved."));
          assert.notEqual((await run()).statusCode, 200);
          beforeMove = null;
        };
        await setPresets([["theirs", true]]);
        await writeSource("notes.txt", "comes with the preset");
        const withFile = await exportHere();
        await setPresets([["stock", true, true]]);
        await fails(() => importProfile(withFile));
        await assertDefaultPreset("stock", "after the failed import");
        assert.equal((await importProfile(withFile)).statusCode, 200);
        await fails(undo);
        await assertDefaultPreset("theirs", "after the failed undo");
        assert.equal((await undo()).statusCode, 200);
        await assertDefaultPreset("stock", "after the undo that ran");
      },
    },
    {
      name: "undoing an import an older version made leaves one default preset",
      run: async () => {
        await setPresets([["theirs", true]]);
        const fromOlder = await exportHere();
        await setPresets([["stock", true, true]]);
        assert.equal((await importProfile(fromOlder)).statusCode, 200);
        // That version left both as default, and its record does not say so.
        await db.update(promptPresets).set({ isDefault: "true" });
        const { replacedDefaults: _none, defaultsAfter: _neither, ...olderRecord } = await undoRecord();
        await settings.set(UNDO_SETTING, JSON.stringify(olderRecord));
        assert.equal((await undo()).statusCode, 200);
        await assertDefaultPreset("stock", "after the undo");
        // A version after that one recorded what lost its place, but not where the import left the marks, so its undo
        // can't tell that a default was chosen since.
        await setPresets([["stock", true, true], ["mine"]]);
        assert.equal((await importProfile(fromOlder)).statusCode, 200);
        const { defaultsAfter: _unknown, ...laterRecord } = await undoRecord();
        await settings.set(UNDO_SETTING, JSON.stringify(laterRecord));
        await presetsHere.setDefault("mine");
        assert.equal((await undo()).statusCode, 200);
        await assertDefaultPreset("stock", "after the undo of a record that doesn't say where the marks were left");
      },
    },
    {
      name: "a new install has one Default and the profile's active settings profile right after the import",
      run: async () => {
        await setProfiles([
          ["old-default", 1, { isDefault: true }],
          ["theirs", 2, { isActive: true }],
        ]);
        const exportedProfiles = await exportHere();
        const newInstall: ProfileRow[] = [["default", 20, { isDefault: true, isActive: true }]];
        await setProfiles(newInstall);
        assert.equal((await importProfile(exportedProfiles, true)).statusCode, 200);
        await assertProfiles({ default: "old-default", active: "theirs" }, "after keeping current versions");
        await setProfiles(newInstall);
        assert.equal((await importProfile(exportedProfiles)).statusCode, 200);
        // Of two Defaults the older one stays, as at a start.
        await assertProfiles({ default: "old-default", active: "theirs" }, "after the import");
        assert.equal((await undo()).statusCode, 200);
        await assertProfiles({ default: "old-default", active: "old-default" }, "after the undo");
      },
    },
    {
      name: "an undo makes the settings profile this install used active again and keeps edits to it",
      run: async () => {
        await setProfiles([
          ["default", 1, { isDefault: true }],
          ["shared", 20, { isActive: true }],
        ]);
        const exportedProfiles = await exportHere();
        await setProfiles([
          ["default", 1, { isDefault: true }],
          ["shared", 10],
          ["mine", 10, { isActive: true }],
        ]);
        assert.equal((await importProfile(exportedProfiles)).statusCode, 200);
        await assertProfiles({ default: "default", active: "shared" }, "the one made active last stays, as at a start");
        await profilesHere.update("roleplay-mine", { name: "renamed after import" });
        assert.equal((await undo()).statusCode, 200);
        await assertProfiles({ default: "default", active: "mine" }, "after the undo");
        assert.equal((await profilesHere.getById("roleplay-mine"))?.name, "renamed after import");
      },
    },
    // A choice made after the import (#11570).
    ...laterStars.map(({ name, profile, here, later, end = later }) => ({
      name: `an undo leaves a default preset chosen after the import: ${name}`,
      run: async () => {
        await setPresets(profile);
        const exportedPresets = await exportHere();
        await setPresets(here);
        assert.equal((await importProfile(exportedPresets)).statusCode, 200);
        await presetsHere.setDefault(later);
        assert.equal((await undo()).statusCode, 200);
        await assertDefaultPreset(end, "after the undo");
      },
    })),
    {
      name: "an undo leaves a settings profile made active after the import, and only in its mode",
      run: async () => {
        await setProfiles([
          ["default", 1, { isDefault: true }],
          ["theirs", 20, { isActive: true }],
          ["shared", 2],
        ]);
        const exportedProfiles = await exportHere();
        // The import did not write the first one. It wrote over the second, so the undo puts that row back.
        for (const later of ["mine-too", "shared"]) {
          await setProfiles([
            ["default", 1, { isDefault: true }],
            ["mine", 10, { isActive: true }],
            ["mine-too", 10],
            ["shared", 3],
          ]);
          assert.equal((await importProfile(exportedProfiles)).statusCode, 200);
          await assertProfiles({ default: "default", active: "theirs" }, "after the import");
          await profilesHere.setActive(`roleplay-${later}`);
          assert.equal((await undo()).statusCode, 200);
          const active = (await profilesHere.list()).filter((row) => row.isActive).map((row) => row.id);
          assert.deepEqual(active.sort(), ["conversation-mine", `roleplay-${later}`]);
        }
      },
    },
  ]);
} finally {
  Object.assign(fs, {
    statfs: originalStatfs,
    rm: originalRm,
    open: originalOpen,
    readFile: originalReadFile,
    rename: originalRename,
  });
  syncBuiltinESMExports();
  await app.close();
  await closeDB();
  await fs.rm(root, { recursive: true, force: true });
}

console.info("Profile import undo regressions passed.");
