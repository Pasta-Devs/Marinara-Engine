// Release channels of the desktop app (desktop/channel-list.mjs, desktop/channel-mode.mjs): a branch's copy is used only
// when every file of GitHub's archive is the one that GitHub's tree of the commit lists, with git's own hash, and a tree
// that GitHub cut short or that holds a link or a submodule is refused. The shell takes only a channel that the
// repository's list has, by the same branch-name rule as the server, and a switch that the Engine's server asks for
// changes nothing without a press in the shell's own question.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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
import { asStored, gitBlobHash, SourceError, unpackSource } from "../../../desktop/source-copy.mjs";
import { createServerRequests } from "../../../desktop/source-requests.mjs";
import { isSafeBranchName as serverIsSafeBranchName } from "../../../packages/server/src/services/updates/release-channels.ts";
import { runNamedCases, waitFor } from "../fixtures/named-cases.ts";
import { pieces, tar } from "../fixtures/source-mode-app.ts";

const repositoryRoot = resolve(import.meta.dirname, "../../..");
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
      name: "a switch that the server asks for happens only after a press, and only for a listed channel",
      run: async () => {
        const switched: string[] = [];
        let listed = true;
        let sourceOn = false;
        let turnedOff = 0;
        const asked: string[] = [];
        let press = true;
        const mode = {
          available: true,
          state: () => ({ channel: null }),
          working: () => false,
          isListed: async () => listed,
          notListed: () => "not listed",
          sourceModeGoesOff: () => "source mode goes off",
          question: () => ({ message: "Switch?", detail: "about" }),
          switchTo: async (to: { id: string }) => void switched.push(to.id),
        };
        const server = { connected: true, send: (_message: unknown, done: () => void) => done(), once() {} };
        const requests = createServerRequests({
          sourceMode: async () => ({ state: () => ({ on: sourceOn }), turnOff: () => void (turnedOff += 1) }) as never,
          channelMode: async () => mode as never,
          ask: async ({ detail }) => (asked.push(detail), press),
          busy: () => false,
          isServer: (child) => child === (server as never),
        });
        const answers: unknown[] = [];
        server.send = (message: { value?: unknown }, done: () => void) => (answers.push(message.value), done());
        let number = 0;
        const request = async (values: object) => {
          await waitFor(
            requests.receive(server as never, {
              type: "marinara:request",
              id: `${++number}`,
              name: "channel:switch",
              values,
            }),
            "the request is answered",
          );
          await new Promise((done) => setImmediate(done));
          return answers.at(-1);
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
        assert.deepEqual(await request({ id: "stable", branch: "main", label: "Latest Stable" }), { answer: "same" });
      },
    },
  ]);
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

// The hash helper is the one source-copy.mjs checks with.
assert.equal(createHash("sha1").update("blob 0\0").digest("hex"), gitBlobHash(Buffer.alloc(0)));
