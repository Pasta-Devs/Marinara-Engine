/**
 * Capability API 1.847 (Pasta-Devs/Marinara-Agents#2637): `runtime.resources.listLorebooks` tells packages which
 * folders are switched off, directly or through a parent, so a package building prompts from lorebook entries can skip
 * them as play does.
 */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-resources-lorebooks-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";

const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { createCapabilityResourceHost } =
  await import("../../../packages/server/src/services/capability-packages/capability-resources.service.js");
const { createLorebooksStorage } = await import("../../../packages/server/src/services/storage/lorebooks.storage.js");
const { supportedCapabilityApi } = await import("../../../packages/shared/src/schemas/capability-package.schema.js");

assert.ok(supportedCapabilityApi.major === 1 && supportedCapabilityApi.minor >= 847, "folder state ships as 1.847");

const db = await getDB();
try {
  const storage = createLorebooksStorage(db);
  const book = (await storage.create({ name: "World" })) as { id: string } | null;
  const plain = (await storage.create({ name: "Plain" })) as { id: string } | null;
  assert.ok(book && plain);
  const folder = async (name: string, enabled: boolean, parentFolderId: string | null = null) =>
    ((await storage.createFolder(book.id, { name, enabled, parentFolderId })) as { id: string }).id;
  const off = await folder("Off", false);
  const inside = await folder("Inside the off one", true, off);
  const on = await folder("On", true);
  await storage.createEntry({ lorebookId: book.id, name: "Hidden", content: "hidden", folderId: inside });
  await storage.createEntry({ lorebookId: book.id, name: "Shown", content: "shown", folderId: on });

  const host = createCapabilityResourceHost(db);
  const [world, other] = await host.listLorebooks!([book.id, plain.id]);
  assert.equal(world?.id, book.id);
  assert.deepEqual([...(world?.disabledFolderIds ?? [])].sort(), [inside, off].sort());
  assert.equal(world?.entries.length, 2, "entries are listed as before, folder state beside them");
  assert.deepEqual(other?.disabledFolderIds, [], "a lorebook without folders lists none");

  // Switching the parent back on frees the folder inside it too.
  await storage.updateFolder(off, { enabled: true }, book.id);
  const [reopened] = await host.listLorebooks!([book.id]);
  assert.deepEqual(reopened?.disabledFolderIds, []);

  console.info("Capability lorebook folder state regression passed.");
} finally {
  await closeDB();
  rmSync(dir, { recursive: true, force: true });
}
