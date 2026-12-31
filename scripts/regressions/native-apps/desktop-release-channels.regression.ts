// Release channels of the desktop app (desktop/channel-list.mjs, desktop/channel-mode.mjs): a branch's copy is used only
// when every file of GitHub's archive is the one that GitHub's tree of the commit lists, with git's own hash, and a tree
// that GitHub cut short or that holds a link or a submodule is refused. The shell takes only a channel that the
// repository's list has, by the same branch-name rule as the server, and a switch that the Engine's server asks for
// changes nothing without a press in the shell's own question.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable } from "node:stream";
import {
  dataFormat,
  isListed,
  isSafeBranchName,
  nodeFits,
  savedChannel,
  treeList,
} from "../../../desktop/channel-list.mjs";
import {
  asStored,
  gitBlobHash,
  placesIn,
  removeLeftovers,
  SourceError,
  unpackSource,
  writeRecord,
} from "../../../desktop/source-copy.mjs";
import { prepareMove } from "../../../desktop/move-data.mjs";
import { createServerRequests } from "../../../desktop/source-requests.mjs";
import { isSafeBranchName as serverIsSafeBranchName } from "../../../packages/server/src/services/updates/release-channels.ts";
import { runNamedCases, waitFor } from "../fixtures/named-cases.ts";
import { channelModeOf, pieces, tar } from "../fixtures/source-mode-app.ts";

const repositoryRoot = resolve(import.meta.dirname, "../../..");
const readdirOf = (folder: string) => readdirSync(folder).sort();
const scratch = mkdtempSync(join(tmpdir(), "marinara-release-channels-"));
const commit = "89abcdef0123456789abcdef0123456789abcdef";

/** What git would store for these files: its hash of each, as a tree lists it. */
function treeOf(files: Record<string, string>, extra: object[] = []) {
  return {
    sha: commit,
    truncated: false,
    tree: [
      { path: "packages", mode: "040000", type: "tree", sha: "0".repeat(40) },
      ...Object.entries(files).map(([path, text]) => ({
        path,
        mode: "100644",
        type: "blob",
        sha: gitBlobHash(Buffer.from(text)),
        size: Buffer.byteLength(text),
      })),
      ...extra,
    ],
  };
}

const FILES = {
  "package.json": '{ "name": "marinara-engine" }\n',
  "packages/server/index.ts": "export {};\n",
  "start.bat": "@echo off\nexit /b 0\n",
};
/** The archive as GitHub sends it: .gitattributes gives .bat files CRLF there. */
const archiveOf = (files: Record<string, string>) =>
  tar(
    [
      { path: "top/", type: "5" },
      ...Object.entries(files).map(([path, text]) => ({
        path: `top/${path}`,
        text: path.endsWith(".bat") ? text.replaceAll("\n", "\r\n") : text,
      })),
    ],
    commit,
  );

const unpacks = async (files: Record<string, string>, archive = archiveOf(files)) => {
  const folder = mkdtempSync(join(scratch, "copy-"));
  await unpackSource(Readable.from(pieces(archive)), treeList(treeOf(files), "staging", commit), folder);
  return folder;
};
const refused = async (work: Promise<unknown>, pattern: RegExp) =>
  assert.rejects(work, (error) => error instanceof SourceError && pattern.test(error.message));

// The channel mode of a packaged app (format 13), with a person's folder and a stand-in for GitHub.
const userData = join(scratch, "user data");
const answers = { list: '{ "channels": [] }' as string | null, commit: commit, asked: [] as string[] };
const { createChannelMode } = await channelModeOf(join(scratch, "app"), {
  list: { version: "2.5.4", commit, bytes: 0, hash: "sha256", files: {}, storageFormat: 13 } as never,
  userData,
  fetch: async (address: string) => {
    answers.asked.push(address);
    if (address.endsWith("release-channels.json")) {
      if (answers.list === null) throw new TypeError("offline");
      return new Response(answers.list);
    }
    if (address.includes("/commits/")) return new Response(answers.commit);
    return new Response(null, { status: 404 });
  },
});
const overhaul = { id: "overhaul", branch: "ui/kolacheee", label: "ui/kolacheee" };
const listing = JSON.stringify({ channels: [{ ...overhaul, warning: "Back up first." }] });
/** A copy of the channel at `at` that is built already, which writes storage format `format`. */
function builtCopy(at: string, format: number) {
  const places = placesIn(join(userData, "channels", `overhaul-${at.slice(0, 8)}`));
  mkdirSync(join(places.folder, "packages/server/dist"), { recursive: true });
  writeRecord(places, { version: "overhaul", commit: at, state: "ready" });
  writeFileSync(places.list, JSON.stringify({ version: "overhaul", commit: at, storageFormat: format }));
  return places;
}
/** A channel mode on the data in `dataDir`, whose store is `store`. */
function channelMode(channel: object, { dataDir = join(scratch, "data"), store = join(dataDir, "storage") } = {}) {
  const told: string[] = [];
  const asked: string[] = [];
  const shell = {
    settings: { channel: channel as never, sourceMode: false, checkForUpdates: true },
    unsaved: null as Error | null,
    saveSettings: () => shell.unsaved,
    tell: (message: string, detail: string) => void told.push(`${message} ${detail}`),
    choose: async ({ message }: { message: string }) => (asked.push(message), -1),
    progressWindow: async () => ({ show() {}, close() {} }),
    size: (bytes: number) => `${bytes} bytes`,
    count: String,
    logLocation: () => "",
    store: () => store,
    dataDir: () => dataDir,
    whenServerReady: (action: () => void) => action(),
    restartServer: async () => {},
    restartApp: () => {},
    blocked: () => false,
  };
  return { mode: createChannelMode(shell), shell, told, asked };
}

try {
  await runNamedCases([
    {
      name: "git's hash of a file is the one git itself gives it",
      run: () => {
        // `git hash-object` of "hello\n".
        assert.equal(gitBlobHash(Buffer.from("hello\n")), "ce013625030ba8dba906f756967f9e9ca394464a");
        assert.equal(String(asStored("start.bat", Buffer.from("a\r\nb\r\n"))), "a\nb\n");
        assert.equal(String(asStored("notes.txt", Buffer.from("a\r\n"))), "a\r\n");
      },
    },
    {
      name: "an archive whose every file matches the tree is unpacked, with .bat files as the archive has them",
      run: async () => {
        const folder = await unpacks(FILES);
        assert.equal(readFileSync(join(folder, "start.bat"), "utf8"), "@echo off\r\nexit /b 0\r\n");
        assert.equal(readFileSync(join(folder, "packages/server/index.ts"), "utf8"), "export {};\n");
      },
    },
    {
      name: "a changed, added or missing file in the archive is refused",
      run: async () => {
        const list = treeList(treeOf(FILES), "staging", commit);
        const into = () => mkdtempSync(join(scratch, "copy-"));
        const changed = archiveOf({ ...FILES, "packages/server/index.ts": "export {}; \n" });
        await refused(unpackSource(Readable.from(pieces(changed)), list, into()), /another hash|bytes instead/u);
        const added = archiveOf({ ...FILES, "extra.js": "1\n" });
        await refused(unpackSource(Readable.from(pieces(added)), list, into()), /not in the list/u);
        const { "start.bat": _, ...without } = FILES;
        await refused(unpackSource(Readable.from(pieces(archiveOf(without))), list, into()), /missing/u);
        // A .bat file with LF where the archive should have CRLF is stored the same, so it passes; one changed is not.
        const batChanged = archiveOf({ ...FILES, "start.bat": "@echo on\nexit /b 0\n" });
        await refused(unpackSource(Readable.from(pieces(batChanged)), list, into()), /another hash|bytes instead/u);
      },
    },
    {
      name: "a tree that GitHub cut short, or with a link, a submodule or a path that leaves the folder, is refused",
      run: () => {
        assert.throws(() => treeList({ ...treeOf(FILES), truncated: true }, "staging", commit), /part of the tree/u);
        assert.throws(() => treeList({ ...treeOf(FILES), sha: "f".repeat(40) }, "staging", commit), /no tree/u);
        const link = { path: "linked", mode: "120000", type: "blob", sha: "1".repeat(40), size: 4 };
        assert.throws(() => treeList(treeOf(FILES, [link]), "staging", commit), /no plain file/u);
        const submodule = { path: "vendor", mode: "160000", type: "commit", sha: "2".repeat(40) };
        assert.throws(() => treeList(treeOf(FILES, [submodule]), "staging", commit), /no plain file/u);
        const outside = { path: "../x", mode: "100644", type: "blob", sha: "3".repeat(40), size: 1 };
        assert.throws(() => treeList(treeOf(FILES, [outside]), "staging", commit), /no plain file/u);
        const list = treeList(treeOf(FILES, [{ ...outside, path: "run.sh", mode: "100755" }]), "staging", commit);
        assert.equal(list.hash, "git-blob");
        assert.deepEqual(Object.keys(list.files).sort(), [
          "package.json",
          "packages/server/index.ts",
          "run.sh",
          "start.bat",
        ]);
      },
    },
    {
      name: "the shell takes the same branch names as the server",
      run: () => {
        const names = [
          "main",
          "staging",
          "ui/kolacheee",
          "release/3.0",
          "-x",
          "/x",
          "x/",
          "x.",
          ".x",
          "a..b",
          "a//b",
          "a/.b",
          "a.lock",
          "a.lock/b",
          "HEAD",
          "a b",
          "a;b",
          "a~1",
          "",
          "x".repeat(101),
        ];
        for (const name of names) assert.equal(isSafeBranchName(name), serverIsSafeBranchName(name), name);
      },
    },
    {
      name: "only a channel that the repository's list has, on its branch, is taken",
      run: () => {
        const text = readFileSync(join(repositoryRoot, "release-channels.json"), "utf8");
        assert.ok(isListed(text, { id: "overhaul", branch: "ui/kolacheee" }));
        assert.ok(!isListed(text, { id: "overhaul", branch: "main" }));
        assert.ok(!isListed(text, { id: "someone", branch: "feature/x" }));
        // The built-in ones need no list, and keep their branches.
        assert.ok(isListed("", { id: "staging", branch: "staging" }));
        assert.ok(!isListed(text, { id: "staging", branch: "ui/kolacheee" }));
        assert.ok(!isListed("not json", { id: "overhaul", branch: "ui/kolacheee" }));
      },
    },
    {
      name: "the settings keep a channel only with a usable id, branch and label",
      run: () => {
        const channel = { id: "staging", branch: "staging", label: "Staging/UAT", commit };
        assert.deepEqual(savedChannel(channel), channel);
        assert.deepEqual(savedChannel({ ...channel, commit: "nope" }), {
          id: "staging",
          branch: "staging",
          label: "Staging/UAT",
        });
        assert.equal(savedChannel({ ...channel, id: "stable" }), undefined);
        assert.equal(savedChannel({ ...channel, branch: "../x" }), undefined);
        assert.equal(savedChannel({ ...channel, label: " " }), undefined);
        assert.equal(savedChannel(null), undefined);
      },
    },
    {
      name: "a branch's Node range is read as npm reads it",
      run: () => {
        assert.ok(nodeFits(">=24 <27", "24.11.1"));
        assert.ok(!nodeFits(">=24 <27", "22.20.0"));
        assert.ok(!nodeFits(">=24 <27", "27.0.0"));
        assert.ok(nodeFits("^22 || ^24", "24.1.0"));
        assert.ok(nodeFits(undefined, "24.1.0"));
        assert.ok(nodeFits("=24", "24.5.0"));
        // A partial version stands for all of its versions, as npm reads it.
        assert.ok(nodeFits("24.1", "24.1.2"));
        assert.ok(!nodeFits(">24", "24.1.2"));
        assert.ok(nodeFits("<=24", "24.9.0"));
      },
    },
    {
      name: "the data's storage format comes from the manifest, or its backup after a crash",
      run: () => {
        const store = join(scratch, "store");
        mkdirSync(store, { recursive: true });
        assert.equal(dataFormat(store), null);
        writeFileSync(join(store, "manifest.json.bak"), '{ "version": 13 }');
        assert.equal(dataFormat(store), 13);
        writeFileSync(join(store, "manifest.json"), '{ "version": 14 }');
        assert.equal(dataFormat(store), 14);
      },
    },
    {
      name: "a saved channel that the list no longer has does not run, and nothing of it is built",
      run: async () => {
        answers.asked = [];
        answers.list = '{ "channels": [] }';
        const gone = channelMode({ ...overhaul });
        await gone.mode.prepare();
        assert.equal(gone.mode.toStart(), null);
        assert.match(gone.mode.state().problem ?? "", /no longer a release channel/u);
        assert.match(gone.told.join("\n"), /Latest stable instead of ui\/kolacheee/u);
        assert.ok(!answers.asked.some((address) => address.includes("/commits/")), "no newer commit is looked for");
        // The list cannot be read: a copy that is built runs, and none is made.
        answers.list = null;
        const unread = channelMode({ ...overhaul });
        await unread.mode.prepare();
        assert.equal(unread.mode.toStart(), null);
        assert.ok(!answers.asked.some((address) => address.includes("/commits/")));
        const at = "1".repeat(40);
        const places = builtCopy(at, 13);
        const offline = channelMode({ ...overhaul, commit: at });
        await offline.mode.prepare();
        assert.equal(offline.mode.toStart()?.folder, places.folder);
        // Listed again, it runs.
        answers.list = listing;
        const back = channelMode({ ...overhaul, commit: at });
        await back.mode.prepare();
        assert.equal(back.mode.toStart()?.folder, places.folder);
      },
    },
    {
      name: "a newer commit of a channel that the list no longer has, or while it cannot be read, is not offered",
      run: async () => {
        const at = "4".repeat(40);
        const places = builtCopy(at, 13);
        /** A channel mode whose copy at `at` runs, while the branch has a newer commit. */
        const running = async () => {
          answers.list = listing;
          const one = channelMode({ ...overhaul, commit: at });
          await one.mode.prepare();
          assert.equal(one.mode.toStart()?.folder, places.folder);
          answers.commit = "5".repeat(40);
          return one;
        };
        // Listed: the newer commit is offered.
        const listedOne = await running();
        await listedOne.mode.check(false);
        assert.deepEqual(listedOne.asked, ["ui/kolacheee has an update"]);
        // No longer listed: nothing is offered, and the next start runs Latest Stable.
        const delisted = await running();
        answers.list = '{ "channels": [] }';
        await delisted.mode.check(false);
        assert.deepEqual(delisted.asked, []);
        assert.match(delisted.told.join("\n"), /ui\/kolacheee was not updated .*no longer a release channel/u);
        assert.match(delisted.mode.state().problem ?? "", /no longer a release channel/u);
        assert.equal(delisted.mode.toStart(), null);
        // The list cannot be read: nothing is offered. Asked for, the app says that it could not check.
        const unread = await running();
        answers.list = null;
        await unread.mode.check(false);
        assert.deepEqual(unread.asked, []);
        await unread.mode.check(true);
        assert.deepEqual(unread.asked, ["Marinara Engine could not check for updates"]);
        assert.equal(unread.mode.state().problem, null, "a copy that is built keeps running");
      },
    },
    {
      name: "a copy that is not built is not replaced while the data is in it",
      run: async () => {
        answers.list = listing;
        answers.commit = "6".repeat(40);
        const places = placesIn(join(userData, "channels", `overhaul-${answers.commit.slice(0, 8)}`));
        writeRecord(places, { version: "overhaul", commit: answers.commit, state: "building" });
        const store = join(places.folder, "storage");
        mkdirSync(store, { recursive: true });
        writeFileSync(join(store, "manifest.json"), '{ "version": 13 }');
        const inside = channelMode({ ...overhaul }, { dataDir: join(scratch, "data"), store });
        await inside.mode.prepare();
        assert.match(
          inside.mode.state().problem ?? "",
          /Move the data folder and the file storage folder out of .*overhaul-66666666/u,
        );
        assert.ok(existsSync(join(store, "manifest.json")), "the store stays");
        assert.ok(existsSync(places.record), "so does the copy's record");
        rmSync(places.folder, { recursive: true });
        rmSync(places.own, { recursive: true });
      },
    },
    {
      name: "after a switch for later, a restart of the Engine alone keeps the channel that runs",
      run: async () => {
        answers.list = listing;
        const at = "7".repeat(40);
        const places = builtCopy(at, 13);
        const later = channelMode({ ...overhaul, commit: at });
        await later.mode.prepare();
        assert.equal(later.mode.toStart()?.folder, places.folder);
        // Later: the restart question gets no yes.
        await later.mode.switchTo({ id: "staging", branch: "staging", label: "Staging" });
        assert.equal(later.mode.state().channel?.id, "staging", "Settings shows the switch for the next start");
        assert.equal(later.mode.toStart()?.folder, places.folder, "the Engine restarts on the channel it had");
        await later.mode.switchTo({ id: "stable", branch: "main", label: "Latest Stable" });
        assert.equal(later.mode.state().channel, null);
        assert.equal(later.mode.toStart()?.folder, places.folder);
        // The channel still runs, so source mode stays off until the next start of the app.
        assert.match(later.mode.sourceModeRefused() ?? "", /ui\/kolacheee/u);
        assert.equal(channelMode(undefined as never).mode.sourceModeRefused(), null);
      },
    },
    {
      name: "a commit that cannot be saved is not used",
      run: async () => {
        answers.list = listing;
        answers.commit = "2".repeat(40);
        builtCopy(answers.commit, 13);
        const unsaved = channelMode({ ...overhaul });
        unsaved.shell.unsaved = new Error("disk full");
        await unsaved.mode.prepare();
        assert.equal(unsaved.shell.settings.channel.commit, undefined, "the setting keeps what it had");
        assert.equal(unsaved.mode.toStart(), null);
        assert.match(unsaved.mode.state().problem ?? "", /could not save this setting.*disk full/u);
        const saved = channelMode({ ...overhaul });
        await saved.mode.prepare();
        assert.equal(saved.shell.settings.channel.commit, answers.commit);
      },
    },
    {
      name: "the backup before a newer format is a copy of the files, also through links and in the data folder itself",
      run: async () => {
        answers.list = listing;
        const at = "3".repeat(40);
        builtCopy(at, 14);
        const backupOf = (dataDir: string) => {
          const backups = join(dataDir, "storage-backups");
          const [only] = readdirOf(backups);
          return join(backups, only);
        };
        // A store that is a link to the data elsewhere, with a link inside it as well.
        const linked = join(scratch, "linked data");
        const real = join(scratch, "real store");
        const outside = join(scratch, "outside");
        mkdirSync(join(real, "chats"), { recursive: true });
        mkdirSync(outside, { recursive: true });
        mkdirSync(linked, { recursive: true });
        writeFileSync(join(real, "manifest.json"), '{ "version": 13 }');
        writeFileSync(join(outside, "image.png"), "image");
        symlinkSync(outside, join(real, "gallery"), "junction");
        symlinkSync(real, join(linked, "storage"), "junction");
        const throughLink = channelMode({ ...overhaul, commit: at }, { dataDir: linked });
        await throughLink.mode.prepare();
        assert.equal(throughLink.mode.state().problem, null);
        const backup = backupOf(linked);
        assert.equal(lstatSync(backup).isSymbolicLink(), false);
        assert.equal(lstatSync(join(backup, "gallery")).isSymbolicLink(), false);
        writeFileSync(join(outside, "image.png"), "changed");
        assert.equal(
          readFileSync(join(backup, "gallery", "image.png"), "utf8"),
          "image",
          "the linked folder's files too",
        );
        writeFileSync(join(real, "manifest.json"), '{ "version": 14 }');
        assert.equal(
          JSON.parse(readFileSync(join(backup, "manifest.json"), "utf8")).version,
          13,
          "a copy, not the data",
        );
        // FILE_STORAGE_DIR=.: the store is the data folder, which holds the backups too.
        const flat = join(scratch, "flat data");
        mkdirSync(flat, { recursive: true });
        writeFileSync(join(flat, "manifest.json"), '{ "version": 13 }');
        const same = channelMode({ ...overhaul, commit: at }, { dataDir: flat, store: flat });
        await same.mode.prepare();
        assert.equal(same.mode.state().problem, null);
        const copied = backupOf(flat);
        assert.equal(JSON.parse(readFileSync(join(copied, "manifest.json"), "utf8")).version, 13);
        assert.equal(existsSync(join(copied, "storage-backups")), false, "the backups stay out of the backup");
      },
    },
    {
      name: "a restart of the Engine alone on another store in another format waits for the app to start again",
      run: async () => {
        answers.list = listing;
        const at = "8".repeat(40);
        const places = builtCopy(at, 14);
        const dataDir = join(scratch, "store change");
        const first = join(dataDir, "storage");
        mkdirSync(first, { recursive: true });
        writeFileSync(join(first, "manifest.json"), '{ "version": 13 }');
        const changing = channelMode({ ...overhaul, commit: at }, { dataDir });
        await changing.mode.prepare();
        // The store that prepare() backed up runs, before the copy changes its format and after.
        assert.equal(changing.mode.toStart()?.folder, places.folder);
        writeFileSync(join(first, "manifest.json"), '{ "version": 14 }');
        assert.equal(changing.mode.toStart()?.folder, places.folder);
        // FILE_STORAGE_DIR now names another store, which no check looked at: one in the copy's format, or a new one, runs.
        const second = join(scratch, "other store");
        mkdirSync(second, { recursive: true });
        changing.shell.store = () => second;
        assert.equal(changing.mode.toStart()?.folder, places.folder, "an empty store has nothing to back up");
        writeFileSync(join(second, "manifest.json"), '{ "version": 14 }');
        assert.equal(changing.mode.toStart()?.folder, places.folder);
        writeFileSync(join(second, "manifest.json"), '{ "version": 13 }');
        assert.equal(changing.mode.toStart(), null, "an older store is not opened before it is backed up");
        assert.match(changing.mode.state().problem ?? "", /restart the app to back up that data/u);
        assert.equal(JSON.parse(readFileSync(join(second, "manifest.json"), "utf8")).version, 13);
      },
    },
    {
      name: "when a newer copy stops early on data it changed, the backup can come back before the built-in Engine starts",
      run: async () => {
        answers.list = listing;
        const at = "9".repeat(40);
        builtCopy(at, 14);
        for (const kind of [
          "later",
          "moved",
          "switched",
          "leased",
          "restored",
          "flat",
          "linked",
          "nested",
          "backups",
        ] as const) {
          // "linked": as "flat", with the data folder's storage-backups a link to another folder of the store. "nested": the
          // link leads into a folder of the store, which the backup leaves out and the restore cannot move.
          const flat = kind === "flat" || kind === "linked" || kind === "nested";
          // "restored" and "flat" press Restore, with the store in the data folder's storage folder or the folder itself.
          const dataDir = join(scratch, `restore ${kind}`);
          // "backups": FILE_STORAGE_DIR names the backups folder itself, which then holds the backup and the restore's folders.
          const store = flat ? dataDir : join(dataDir, kind === "backups" ? "storage-backups" : "storage");
          mkdirSync(join(store, "chats"), { recursive: true });
          writeFileSync(join(store, "manifest.json"), '{ "version": 13 }');
          writeFileSync(join(store, "chats", "old.json"), "old");
          if (kind === "linked" || kind === "nested") {
            const target = kind === "linked" ? join(store, "archives") : join(store, "media", "backups");
            mkdirSync(target, { recursive: true });
            if (kind === "nested") writeFileSync(join(store, "media", "keep.txt"), "kept");
            symlinkSync(target, join(dataDir, "storage-backups"), "junction");
          }
          const failing = channelMode({ ...overhaul, commit: at }, { dataDir, store });
          const questions: string[] = [];
          const press = kind === "later" ? 1 : 0;
          failing.shell.choose = async ({ message }: { message: string }) => (questions.push(message), press);
          await failing.mode.prepare();
          const backups = join(dataDir, "storage-backups");
          const backup = readdirOf(backups).find((name) => name.startsWith("before-"))!;
          // The copy changes the data to its format, writes, and stops early twice.
          const migrate = () => {
            failing.mode.toStart();
            writeFileSync(join(store, "manifest.json"), '{ "version": 14 }');
            writeFileSync(join(store, "chats", "new.json"), "new");
          };
          migrate();
          assert.equal(await failing.mode.stoppedEarly(false, 1), true);
          assert.deepEqual(questions, [], "the copy gets a second try first");
          migrate();
          const unchanged = (where: string) => {
            assert.equal(JSON.parse(readFileSync(join(where, "manifest.json"), "utf8")).version, 14);
            assert.equal(readFileSync(join(where, "chats", "new.json"), "utf8"), "new");
          };
          if (kind === "moved") {
            // FILE_STORAGE_DIR names another store in the copy's format: the backup is not that store's.
            const other = join(scratch, "restore other store");
            cpSync(store, other, { recursive: true });
            failing.shell.store = () => other;
            assert.equal(await failing.mode.stoppedEarly(false, 1), true);
            assert.deepEqual(questions, []);
            unchanged(other);
            continue;
          }
          if (kind === "switched") {
            // FILE_STORAGE_DIR changes while the question is open: the backup does not go into the other store.
            const other = join(scratch, "restore switched store");
            cpSync(store, other, { recursive: true });
            failing.shell.choose = async ({ message }: { message: string }) => {
              questions.push(message);
              failing.shell.store = () => other;
              return 0;
            };
            assert.equal(await failing.mode.stoppedEarly(false, 1), true);
            assert.equal(questions.length, 1);
            unchanged(other);
            unchanged(store);
            assert.match(failing.told.at(-1) ?? "", /could not be restored/u);
            continue;
          }
          // An Engine that holds the store, one whose lease has no record yet: nothing moves.
          if (kind === "leased") mkdirSync(join(store, ".writer-lease"));
          assert.equal(await failing.mode.stoppedEarly(false, 1), true);
          assert.match(questions[0] ?? "", /Restore your data from before ui\/kolacheee/u);
          if (kind === "nested") {
            assert.equal(readFileSync(join(backups, backup, "media", "keep.txt"), "utf8"), "kept");
            assert.equal(existsSync(join(backups, backup, "media", "backups")), false, "the backup holds no backups");
          }
          if (kind === "later" || kind === "leased" || kind === "nested") {
            unchanged(store);
            assert.equal(
              readdirOf(backups).some((name) => !name.startsWith("before-")),
              false,
              "nothing is left beside the backup",
            );
            if (kind !== "later") assert.match(failing.told.at(-1) ?? "", /could not be restored/u);
            continue;
          }
          assert.equal(JSON.parse(readFileSync(join(store, "manifest.json"), "utf8")).version, 13);
          assert.equal(existsSync(join(store, "chats", "new.json")), false);
          assert.equal(readFileSync(join(store, "chats", "old.json"), "utf8"), "old");
          const replaced = readdirOf(backups).find((name) => name.startsWith("replaced-"));
          assert.ok(replaced, "what the store held is kept");
          assert.equal(readFileSync(join(backups, replaced!, "chats", "new.json"), "utf8"), "new");
          assert.equal(existsSync(join(backups, replaced!, "storage-backups")), false);
          assert.ok(existsSync(join(backups, backup, "manifest.json")), "the backup stays as it was");
          // With the store in the backups folder, the store's own files are there too.
          const names = readdirOf(backups).filter(
            (name) => kind !== "backups" || /^(before|replaced|restoring)-/u.test(name),
          );
          assert.equal(names.length, 2, "the folder the restore came through is gone");
          assert.equal(existsSync(join(store, ".restore-in-progress.json")), false);
          assert.match(failing.told.at(-1) ?? "", /Your data was restored/u);
        }
        // A restore that a crash stopped halfway leaves its record: the next start says where the data is.
        const crashed = join(scratch, "restore crashed");
        mkdirSync(join(crashed, "storage"), { recursive: true });
        writeFileSync(
          join(crashed, "storage", ".restore-in-progress.json"),
          JSON.stringify({ backup: "/b/before-overhaul", kept: "/b/replaced-overhaul" }),
        );
        const next = channelMode({ ...overhaul, commit: at }, { dataDir: crashed });
        const said: string[] = [];
        next.shell.choose = async ({ message, detail }: { message: string; detail: string }) => (
          said.push(`${message} ${detail}`),
          0
        );
        await next.mode.prepare();
        assert.match(said[0] ?? "", /could not be restored.*stopped halfway.*replaced-overhaul/su);
      },
    },
    {
      name: "the cleanup beside the copies takes only what the app made, and never the data",
      run: async () => {
        const home = join(scratch, "cleanup");
        const data = join(home, ".new-0123456789ab");
        for (const name of [".new-data", ".new-aaaaaaaaaaaa", data])
          mkdirSync(resolve(home, name), { recursive: true });
        symlinkSync(join(scratch, "outside"), join(home, ".new-bbbbbbbbbbbb"), "junction");
        writeFileSync(join(home, ".new-cccccccccccc.tar.gz"), "a download");
        // The tools of a copy that is gone go. A folder that only ends in .tools stays, like one without the app's record.
        for (const name of [
          "overhaul-01234567.tools",
          "3.1.0-eeeeeeee.tools",
          "my-data.tools",
          "staging-89abcdef.tools",
        ])
          mkdirSync(join(home, name));
        for (const name of ["overhaul-01234567.tools", "3.1.0-eeeeeeee.tools", "my-data.tools"])
          writeFileSync(join(home, name, "copy.json"), "{}");
        // Source mode puts the download in before the record, and a stop in between leaves only that.
        mkdirSync(join(home, "3.2.0-beta.1-dddddddd.tools"));
        writeFileSync(join(home, "3.2.0-beta.1-dddddddd.tools", "source.tar.gz"), "a download");
        // A store given by a path through a link in a folder there: the folder holds it, wherever the link leads.
        const holder = join(home, ".new-dddddddddddd");
        mkdirSync(holder);
        symlinkSync(join(scratch, "outside"), join(holder, "storage"), "junction");
        await removeLeftovers(home, undefined, [data, join(holder, "storage")]);
        assert.deepEqual(readdirOf(home), [
          ".new-0123456789ab",
          ".new-bbbbbbbbbbbb",
          ".new-data",
          ".new-dddddddddddd",
          "my-data.tools",
          "staging-89abcdef.tools",
        ]);
        assert.ok(existsSync(join(scratch, "outside", "image.png")), "a link's folder stays");
        const refusal = await prepareMove(join(userData, "channels", "my data"), {
          ...{ dataDir: join(scratch, "data"), storageDir: join(scratch, "data", "storage") },
          ...{ programFolder: join(scratch, "app"), downloads: join(scratch, "downloads"), env: {} },
          copies: [join(userData, "channels")],
        });
        assert.equal("refusal" in refusal && refusal.refusal.reason, "in-copies");
      },
    },
    {
      name: "a switch that the server asks for happens only after a press, and only for a listed channel",
      run: async () => {
        const switched: string[] = [];
        let listed = true;
        let sourceOn = false;
        let sourceWorking = false;
        let turnedOff = 0;
        const notSaved: unknown[] = [];
        const asked: string[] = [];
        let press = true;
        let whileAsked = () => {};
        let whileSaving = () => {};
        const mode = {
          available: true,
          state: () => ({ channel: null }),
          working: () => false,
          isListed: async () => listed,
          notListed: () => "not listed",
          sourceModeGoesOff: () => "source mode goes off",
          sourceModeBusy: () => "source mode is busy",
          notSaved: (why: unknown) => void notSaved.push(why),
          question: () => ({ message: "Switch?", detail: "about" }),
          switchTo: async (to: { id: string }) => {
            switched.push(to.id);
            whileSaving();
          },
        };
        const server = { connected: true, send: (_message: unknown, done: () => void) => done(), once() {} };
        const requests = createServerRequests({
          sourceMode: async () =>
            ({
              state: () => ({ on: sourceOn }),
              working: () => sourceWorking,
              turnOff: () => void (turnedOff += 1),
            }) as never,
          channelMode: async () => mode as never,
          ask: async ({ detail }) => (asked.push(detail), whileAsked(), press),
          busy: () => false,
          isServer: (child) => child === (server as never),
        });
        // Each answer by the id of its request: a state read can be answered while a switch goes on.
        const answers = new Map<string, unknown>();
        server.send = (message: { id: string; value?: unknown }, done: () => void) => (
          answers.set(message.id, message.value),
          done()
        );
        let number = 0;
        const request = async (values: object) => {
          const id = `${++number}`;
          await waitFor(
            requests.receive(server as never, { type: "marinara:request", id, name: "channel:switch", values }),
            "the request is answered",
          );
          await new Promise((done) => setImmediate(done));
          return answers.get(id);
        };
        const overhaul = { id: "overhaul", branch: "ui/kolacheee", label: "ui/kolacheee", warning: "Back up first." };
        assert.deepEqual(await request({ ...overhaul, branch: "a..b" }), { answer: "refused" });
        assert.equal(asked.length, 0);
        listed = false;
        assert.deepEqual(await request(overhaul), { answer: "refused", message: "not listed" });
        assert.equal(asked.length, 0);
        listed = true;
        press = false;
        assert.deepEqual(await request(overhaul), { answer: "declined" });
        assert.deepEqual(switched, []);
        press = true;
        sourceOn = true;
        assert.deepEqual(await request(overhaul), { answer: "accepted" });
        assert.match(asked.at(-1) ?? "", /source mode goes off/u);
        assert.deepEqual(switched, ["overhaul"]);
        assert.equal(turnedOff, 1);
        // While source mode builds its copy no switch is asked, and one that it began while asked is not saved.
        sourceOn = false;
        sourceWorking = true;
        const askedBefore = asked.length;
        assert.deepEqual(await request(overhaul), { answer: "busy" });
        assert.equal(asked.length, askedBefore);
        sourceWorking = false;
        whileAsked = () => void (sourceWorking = true);
        assert.deepEqual(await request(overhaul), { answer: "accepted" });
        assert.deepEqual(switched, ["overhaul"], "the switch is not saved");
        assert.deepEqual(notSaved, ["source mode is busy"]);
        whileAsked = () => {};
        sourceWorking = false;
        // The state says whether the question of a switch is open, so that Settings stops following it once it closed.
        const stateNow = async () => {
          const id = `${++number}`;
          await requests.receive(server as never, { type: "marinara:request", id, name: "channel:state" });
          return answers.get(id) as { asking?: boolean };
        };
        let duringQuestion: Promise<{ asking?: boolean }> | null = null;
        whileAsked = () => void (duringQuestion = stateNow());
        press = false;
        assert.deepEqual(await request(overhaul), { answer: "declined" });
        assert.equal((await duringQuestion!)?.asking, true);
        whileAsked = () => {};
        press = true;
        assert.equal((await stateNow()).asking, false);
        // Accepted: the question counts as open until the switch is saved, so that no state in between looks settled.
        // Resolved by the save itself, so a switch that is never saved leaves nothing pending and fails the wait.
        const duringSave = new Promise<{ asking?: boolean }>((done) => {
          whileSaving = () => done(stateNow());
        });
        assert.deepEqual(await request({ ...overhaul, id: "other", branch: "ui/other" }), { answer: "accepted" });
        assert.equal((await waitFor(duringSave, "the switch is saved"))?.asking, true);
        whileSaving = () => {};
        assert.equal((await stateNow()).asking, false);
        assert.deepEqual(await request({ id: "stable", branch: "main", label: "Latest Stable" }), { answer: "same" });
      },
    },
  ]);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

// The hash helper is the one source-copy.mjs checks with.
assert.equal(createHash("sha1").update("blob 0\0").digest("hex"), gitBlobHash(Buffer.alloc(0)));
