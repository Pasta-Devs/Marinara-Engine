// Storage bump safety (#10015, D3a): wherever this build meets data it cannot open, the user
// reads why instead of getting a dead app.
//   - newer-format data: the refusal carries both format numbers and releases the writer lease,
//   - the blocked responder answers /api/* with 503 JSON (the Android app reads it) and every
//     other path with a readable page (browser, Docker),
//   - a migration that the disk cannot hold is refused before it writes anything: no shard
//     directory, no sentinel, no .pre-v11 copy, the manifest untouched.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appSettings } from "../../../packages/server/src/db/schema/index.js";
import {
  MIGRATION_FREE_SPACE_HEADROOM_BYTES,
  setMigrationFreeSpaceProbeForTests,
  StorageMigrationSpaceError,
} from "../../../packages/server/src/db/migration-free-space.js";
import { completePersonaRow } from "../../../packages/server/src/services/personas/persona-card-storage.js";
import {
  createStorageBlockedServer,
  storageBlockedPage,
  storageBlockedReason,
  type StorageBlockedReason,
} from "../../../packages/server/src/lib/storage-blocked-server.js";

process.env.NODE_ENV = "production";
const { createFileNativeDB, encodeShardKey, STORAGE_VERSION, StorageFormatTooNewError } =
  await import("../../../packages/server/src/db/file-backed-store.js");

const previousStorageDir = process.env.FILE_STORAGE_DIR;
const roots: string[] = [];

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), "marinara-bump-safety-"));
  roots.push(root);
  process.env.FILE_STORAGE_DIR = root;
  return root;
}

const readManifest = (root: string) => JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const writeManifest = (root: string, manifest: unknown) =>
  writeFileSync(join(root, "manifest.json"), JSON.stringify(manifest, null, 2));

/** A real store's directory with one settings row, so the first flush writes a manifest. */
async function writeProfile() {
  const root = tempRoot();
  const db = await createFileNativeDB();
  await db.insert(appSettings).values({ key: "fixture", value: "bump", updatedAt: "2026-12-01" });
  await db._fileStore.close();
  return root;
}

async function caught(work: () => Promise<unknown>) {
  try {
    await work();
  } catch (error) {
    return error;
  }
  assert.fail("expected the store to refuse");
}

async function serve(reason: StorageBlockedReason) {
  const server = createStorageBlockedServer(reason);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { server, base: `http://127.0.0.1:${port}` };
}

try {
  // 1. Newer-format data: refused with both numbers, the lease released, nothing rewritten.
  {
    const root = await writeProfile();
    const manifest = readManifest(root);
    writeManifest(root, { ...manifest, version: STORAGE_VERSION + 1 });
    const before = readFileSync(join(root, "manifest.json"));
    const error = await caught(() => createFileNativeDB());
    assert.ok(error instanceof StorageFormatTooNewError, "a newer format is refused");
    assert.equal(error.onDiskVersion, STORAGE_VERSION + 1, "the refusal names the data's format");
    assert.equal(error.supportedVersion, STORAGE_VERSION, "and this build's");
    assert.equal(existsSync(join(root, ".writer-lease")), false, "the writer lease is released");
    assert.deepEqual(readFileSync(join(root, "manifest.json")), before, "the manifest is untouched");

    const reason = storageBlockedReason(error);
    assert.deepEqual(
      reason,
      {
        error: "storage-format-too-new",
        message: error.message,
        dataFormat: STORAGE_VERSION + 1,
        buildFormat: STORAGE_VERSION,
      },
      "the blocked reason carries the numbers",
    );
    assert.deepEqual(
      storageBlockedReason(new AggregateError([error, new Error("lease cleanup")], "wrapped")),
      reason,
      "a refusal wrapped with a lease-cleanup failure is still recognized",
    );
    assert.equal(storageBlockedReason(new Error("anything else")), null, "other startup failures still exit");

    // 2. The responder: JSON for the API (the Android app reads `error`), a page for the rest.
    const { server, base } = await serve(reason!);
    try {
      const challenge = await fetch(`${base}/api/android-auth/challenge`, { method: "POST", body: "{}" });
      assert.equal(challenge.status, 503, "the API answers 503");
      assert.equal(challenge.headers.get("cache-control"), "no-store");
      assert.deepEqual(await challenge.json(), reason, "with the reason as JSON");

      const page = await fetch(`${base}/`);
      assert.equal(page.status, 503, "the app page answers 503");
      assert.match(page.headers.get("content-type") ?? "", /text\/html/u);
      const html = await page.text();
      assert.match(html, /Your data is newer than this version of Marinara Engine/u, "a readable title");
      assert.match(html, /install the newest APK/u, "says what to do on Android");
      assert.match(
        html,
        /stop this server[\s\S]*start Marinara Engine again/u,
        "and that the old server must stop first",
      );
      assert.match(html, new RegExp(`storage format ${STORAGE_VERSION + 1}`, "u"), "and the exact reason");
      assert.doesNotMatch(html, /<script/iu, "no scripts on the page");

      const head = await fetch(`${base}/chats`, { method: "HEAD" });
      assert.equal(head.status, 503, "HEAD gets the status too");
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }

    assert.match(
      storageBlockedPage({ ...reason!, message: "<b>bold</b>" } as StorageBlockedReason),
      /&#60;b&#62;bold&#60;\/b&#62;/u,
      "the message is escaped",
    );
  }

  // 3. No room for the shard migration: refused before the sentinel; the monolith stays as it was.
  {
    const root = tempRoot();
    mkdirSync(join(root, "tables"), { recursive: true });
    const monolith = JSON.stringify([{ key: "fixture", value: "monolith", updatedAt: "2026-12-01" }]);
    writeFileSync(join(root, "tables", "app_settings.json"), monolith);
    let probes = 0;
    setMigrationFreeSpaceProbeForTests(() => {
      probes += 1;
      return MIGRATION_FREE_SPACE_HEADROOM_BYTES - 1;
    });
    const error = await caught(() => createFileNativeDB());
    setMigrationFreeSpaceProbeForTests(null);
    assert.equal(probes, 1, "refused by the up-front check, before any table's sentinel");
    assert.ok(error instanceof StorageMigrationSpaceError, "a full disk refuses the migration");
    assert.match(error.message, /Your data is safe/u, "and says the data is safe");
    assert.equal(existsSync(join(root, "tables", "app_settings")), false, "no shard directory or sentinel");
    assert.equal(readFileSync(join(root, "tables", "app_settings.json"), "utf8"), monolith, "monolith untouched");
    assert.equal(existsSync(join(root, ".writer-lease")), false, "the writer lease is released");
    assert.equal(storageBlockedReason(error)?.error, "storage-migration-no-space", "served as a blocked reason");

    // Many tiny rows: one file per row costs a disk block each, far more than the monolith. The
    // exact check refuses before any shard write and takes back its sentinel.
    {
      const many = tempRoot();
      mkdirSync(join(many, "tables"), { recursive: true });
      const rows = Array.from({ length: 2000 }, (_, i) => ({ key: `k${i}`, value: "v", updatedAt: "2026-12-01" }));
      const bytes = JSON.stringify(rows);
      writeFileSync(join(many, "tables", "app_settings.json"), bytes);
      // Enough for the monolith's bytes plus headroom, not for 2000 shard files.
      let manyProbes = 0;
      setMigrationFreeSpaceProbeForTests(() => {
        manyProbes += 1;
        return MIGRATION_FREE_SPACE_HEADROOM_BYTES + 4 * Buffer.byteLength(bytes);
      });
      const manyError = await caught(() => createFileNativeDB());
      setMigrationFreeSpaceProbeForTests(null);
      assert.ok(manyError instanceof StorageMigrationSpaceError, "per-file block costs are counted");
      assert.equal(manyProbes, 3, "up-front, pre-sentinel and per-file checks; only the last refuses");
      assert.equal(existsSync(join(many, "tables", "app_settings")), false, "sentinel and empty dir taken back");
      assert.equal(readFileSync(join(many, "tables", "app_settings.json"), "utf8"), bytes, "monolith untouched");
      process.env.FILE_STORAGE_DIR = root;
    }

    // With room, the same directory migrates as before.
    const db = await createFileNativeDB();
    await db._fileStore.close();
    assert.equal(existsSync(join(root, "tables", "app_settings.json")), false, "the monolith migrates with room");
  }

  // 4. No room for the persona library merge (format 12): nothing set aside, shard and manifest untouched.
  {
    const root = await writeProfile();
    const row = completePersonaRow({ id: "persona-full-disk", name: "Full", description: "Disk" });
    const shard = join(root, "tables", "personas", `${encodeShardKey(row.id)}.json`);
    mkdirSync(join(root, "tables", "personas"), { recursive: true });
    writeFileSync(shard, JSON.stringify([row], null, 2));
    const manifest = readManifest(root);
    writeManifest(root, { ...manifest, version: 10, tables: { ...manifest.tables, personas: 1 } });
    const shardBefore = readFileSync(shard);
    const manifestBefore = readFileSync(join(root, "manifest.json"));

    setMigrationFreeSpaceProbeForTests(() => 0);
    const error = await caught(() => createFileNativeDB());
    setMigrationFreeSpaceProbeForTests(null);
    assert.ok(error instanceof StorageMigrationSpaceError, "a full disk refuses the persona merge");
    assert.equal(existsSync(join(root, "tables", "personas.pre-v12")), false, "the persona tables are not set aside");
    assert.deepEqual(
      readdirSync(join(root, "tables", "personas")).filter((name) => name.includes(".pre-v1")),
      [],
      "no partial copy beside the persona shards",
    );
    assert.equal(existsSync(join(root, "persona-library-merge.done")), false, "no merge marker");
    assert.deepEqual(readFileSync(shard), shardBefore, "the persona shard is untouched");
    assert.deepEqual(readFileSync(join(root, "manifest.json")), manifestBefore, "the manifest still says 10");

    // A disk that cannot be read never blocks startup.
    setMigrationFreeSpaceProbeForTests(() => {
      throw new Error("statfs unavailable");
    });
    const db = await createFileNativeDB();
    await db._fileStore.close();
    setMigrationFreeSpaceProbeForTests(null);
    assert.equal(readManifest(root).version, STORAGE_VERSION, "an unreadable disk size still migrates");
  }

  console.log("storage-bump-safety: ok");
} finally {
  setMigrationFreeSpaceProbeForTests(null);
  if (previousStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorageDir;
  for (const root of roots) rmSync(root, { recursive: true, force: true });
}
