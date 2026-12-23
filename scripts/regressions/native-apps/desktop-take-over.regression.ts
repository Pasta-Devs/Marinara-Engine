// The desktop app's first run (desktop/take-over.mjs, #11270): the copy of an old install into the app's data folder.
// The old install must stay as it was, the app's own log and settings must survive whatever happens to the copy, a
// cancel must keep the copy out, and every failure before the copy must be a refusal the app can explain.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs, {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { parseEnv } from "node:util";
import {
  copyFolderOf,
  copyOldInstall,
  findOldInstall,
  planCopy,
  prepare,
  putCopyInPlace,
  removeLeftoverCopy,
  settingsFor,
} from "../../../desktop/take-over.mjs";
import { startFakeProvider } from "../fixtures/fake-provider.ts";
import { runNamedCases } from "../fixtures/named-cases.ts";

const repositoryRoot = resolve(import.meta.dirname, "../../..");
const format = JSON.parse(readFileSync(join(repositoryRoot, "storage-format.json"), "utf8")).storageFormat as number;
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "marinara-desktop-take-over-")));

// A stand-in for the old install's address: not an Engine, unless a case gives it something else to do.
let onHealth = () => {};
const address = await startFakeProvider((_request, response) => {
  onHealth();
  response.writeHead(404, { "content-type": "application/json" });
  response.end('{ "error": "not an Engine" }');
});

let made = 0;
/** An old install as a checkout, with its data in packages/server/data, a log there and these lines in its .env. */
function oldInstall(envLines = "") {
  const root = join(scratch, `old-${++made}`);
  const data = join(root, "packages", "server", "data");
  mkdirSync(join(data, "storage"), { recursive: true });
  mkdirSync(join(data, "logs"));
  writeFileSync(join(root, "packages", "server", "package.json"), '{ "name": "@marinara-engine/server" }\n');
  writeFileSync(join(root, ".env"), `PORT=${address.port}\n${envLines}`);
  writeFileSync(join(data, "storage", "manifest.json"), JSON.stringify({ version: format }));
  writeFileSync(join(data, "storage", "chats.json"), JSON.stringify([{ id: "chat", name: "A chat" }]));
  writeFileSync(join(data, ".encryption-key"), "a key\n");
  writeFileSync(join(data, "logs", "server.log"), "The old install's log.\n");
  return { root, data };
}

/** The app's data folder before its first run: its own .env and the log of this start. */
function appFolder() {
  const appDataDir = join(scratch, `app-${++made}`, "data");
  mkdirSync(join(appDataDir, "logs"), { recursive: true });
  writeFileSync(join(appDataDir, ".env"), "PORT=7999\n");
  writeFileSync(join(appDataDir, "logs", "server.log"), "The app's log.\n");
  return appDataDir;
}

/** Every file and folder below a folder, files with their size, time and bytes. */
function contents(top: string) {
  const entries = new Map<string, string>();
  for (const name of readdirSync(top, { recursive: true }) as string[]) {
    const path = join(top, name);
    const stats = statSync(path);
    entries.set(
      relative(top, path),
      stats.isDirectory()
        ? "folder"
        : `${stats.size} ${stats.mtimeMs} ${createHash("sha256").update(readFileSync(path)).digest("hex")}`,
    );
  }
  return entries;
}

async function prepared(root: string, appDataDir: string) {
  const result = await prepare(root, { appDataDir, appRoot: repositoryRoot });
  assert.ok(!("refusal" in result), JSON.stringify(result));
  return result;
}

const signal = () => new AbortController().signal;

try {
  await runNamedCases([
    {
      name: "a takeover leaves the old install as it was and keeps the app's own log and settings",
      run: async () => {
        const old = oldInstall();
        const appDataDir = appFolder();
        const before = contents(old.root);
        await copyOldInstall(await prepared(old.root, appDataDir), { appDataDir, signal: signal() });
        putCopyInPlace(appDataDir);
        assert.deepEqual(contents(old.root), before, "nothing in the old install changed");
        assert.equal(
          readFileSync(join(appDataDir, "storage", "chats.json"), "utf8"),
          readFileSync(join(old.data, "storage", "chats.json"), "utf8"),
        );
        assert.equal(
          readFileSync(join(appDataDir, "logs", "server.log"), "utf8"),
          "The app's log.\n",
          "the app's log is kept, not the old one",
        );
        assert.equal(parseEnv(readFileSync(join(appDataDir, ".env"), "utf8")).PORT, "7999", "the app's own line wins");
        assert.equal(existsSync(copyFolderOf(appDataDir)), false);
        assert.equal(existsSync(`${appDataDir}.previous`), false, "nothing is left beside the data folder");
      },
    },
    {
      name: "a final rename that fails puts the app's data folder back as it was",
      run: () => {
        const appDataDir = appFolder();
        const staging = copyFolderOf(appDataDir);
        mkdirSync(join(staging, "storage"), { recursive: true });
        const before = contents(appDataDir);
        // A scanner that holds a file of the copy on Windows past the retries: the rename into place fails.
        const rename = fs.renameSync;
        fs.renameSync = (from, to) => {
          if (from === staging) throw Object.assign(new Error(`EBUSY: rename '${from}'`), { code: "EBUSY" });
          rename(from, to);
        };
        syncBuiltinESMExports();
        try {
          assert.throws(() => putCopyInPlace(appDataDir), { code: "EBUSY" });
        } finally {
          fs.renameSync = rename;
          syncBuiltinESMExports();
        }
        assert.deepEqual(contents(appDataDir), before, "the app's .env and log are still there");
        assert.equal(existsSync(`${appDataDir}.previous`), false);
      },
    },
    {
      name: "after a crash between the two renames, the next first run puts the app's settings back",
      run: () => {
        const appDataDir = appFolder();
        rmSync(join(appDataDir, ".env"));
        const previous = `${appDataDir}.previous`;
        mkdirSync(join(previous, "logs"), { recursive: true });
        writeFileSync(join(previous, ".env"), "PORT=7999\n");
        writeFileSync(join(previous, ".env.timeouts.json"), "{}\n");
        mkdirSync(join(copyFolderOf(appDataDir), "storage"), { recursive: true });
        assert.equal(removeLeftoverCopy(appDataDir), true, "the copy was there");
        assert.equal(readFileSync(join(appDataDir, ".env"), "utf8"), "PORT=7999\n");
        assert.equal(readFileSync(join(appDataDir, ".env.timeouts.json"), "utf8"), "{}\n");
        assert.equal(readFileSync(join(appDataDir, "logs", "server.log"), "utf8"), "The app's log.\n");
        assert.equal(existsSync(previous), false);
        assert.equal(existsSync(copyFolderOf(appDataDir)), false);

        // A folder there with Engine data in it is not the app's: it stays as it is.
        const other = appFolder();
        rmSync(join(other, ".env"));
        const notOurs = `${other}.previous`;
        mkdirSync(join(notOurs, "storage"), { recursive: true });
        writeFileSync(join(notOurs, "storage", "manifest.json"), JSON.stringify({ version: format }));
        writeFileSync(join(notOurs, ".env"), "PORT=7998\n");
        const before = contents(notOurs);
        assert.equal(removeLeftoverCopy(other), false);
        assert.deepEqual(contents(notOurs), before, "a folder holding Engine data is left alone");
        assert.equal(existsSync(join(other, ".env")), false);
      },
    },
    {
      name: "an app .env that cannot be read stops the copy and keeps it out",
      run: async () => {
        const old = oldInstall();
        const appDataDir = appFolder();
        rmSync(join(appDataDir, ".env"));
        mkdirSync(join(appDataDir, ".env"));
        const before = contents(old.root);
        const ready = await prepared(old.root, appDataDir);
        await assert.rejects(copyOldInstall(ready, { appDataDir, signal: signal() }), { code: "EISDIR" });
        assert.equal(existsSync(copyFolderOf(appDataDir)), false, "the copy is removed");
        assert.equal(existsSync(join(appDataDir, "storage")), false);
        assert.deepEqual(contents(old.root), before, "nothing in the old install changed");
      },
    },
    {
      name: "a cancel during the last look for a running Engine keeps the copy out",
      run: async () => {
        const old = oldInstall();
        const appDataDir = appFolder();
        const before = contents(old.root);
        const ready = await prepared(old.root, appDataDir);
        const cancel = new AbortController();
        onHealth = () => cancel.abort();
        try {
          await assert.rejects(copyOldInstall(ready, { appDataDir, signal: cancel.signal }), { name: "AbortError" });
        } finally {
          onHealth = () => {};
        }
        assert.equal(existsSync(copyFolderOf(appDataDir)), false, "the copy is removed");
        assert.equal(existsSync(join(appDataDir, "storage")), false, "nothing reached the data folder");
        assert.deepEqual(contents(old.root), before, "nothing in the old install changed");
      },
    },
    {
      name: "free space that cannot be read is a refusal",
      run: async () => {
        const old = oldInstall();
        const appDataDir = join(scratch, "no-such-folder", "data");
        const result = await prepare(old.root, { appDataDir, appRoot: repositoryRoot });
        assert.ok("refusal" in result, JSON.stringify(result));
        assert.equal(result.refusal.reason, "room-unknown");
      },
    },
    {
      name: "a file setting named without a folder is the old server folder's; a program stays for PATH",
      run: async () => {
        const old = oldInstall(
          "U2NET_PATH=u2net.onnx\nU2NETP_PATH=u2netp.onnx\n" +
            "MARINARA_ANDROID_SECRET_FILE=android-secret\nFFMPEG_PATH=ffmpeg\n",
        );
        const install = findOldInstall(old.root);
        await planCopy(install);
        const { text, stillInOld } = settingsFor(install, join(scratch, "app-settings", "data"), "");
        const settings = parseEnv(text);
        const server = join(old.root, "packages", "server");
        assert.equal(settings.U2NET_PATH, join(server, "u2net.onnx"));
        assert.equal(settings.U2NETP_PATH, join(server, "u2netp.onnx"));
        assert.equal(settings.MARINARA_ANDROID_SECRET_FILE, join(server, "android-secret"));
        assert.equal(settings.FFMPEG_PATH, "ffmpeg");
        assert.deepEqual(stillInOld.sort(), ["MARINARA_ANDROID_SECRET_FILE", "U2NETP_PATH", "U2NET_PATH"]);
      },
    },
  ]);
} finally {
  await address.close();
  rmSync(scratch, { recursive: true, force: true, maxRetries: 10 });
}
