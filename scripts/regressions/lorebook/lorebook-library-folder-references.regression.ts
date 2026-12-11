import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { createRequire } from "node:module";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-lorebook-library-folders-"));
const previous = {
  DATA_DIR: process.env.DATA_DIR,
  FILE_STORAGE_DIR: process.env.FILE_STORAGE_DIR,
  MARINARA_FILE_STORAGE_DIR: process.env.MARINARA_FILE_STORAGE_DIR,
};
let closeStorage: (() => Promise<void>) | null = null;
let closeApp: (() => Promise<void>) | null = null;

try {
  const fileStorageDir = join(dataDir, "file-storage");
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = fileStorageDir;
  process.env.MARINARA_FILE_STORAGE_DIR = fileStorageDir;

  const [
    { createFileNativeDB },
    { lorebooksRoutes },
    { libraryFoldersRoutes },
    { createLibraryFoldersStorage },
    { libraryFolders },
    { eq },
  ] = await Promise.all([
    import("../../../packages/server/src/db/file-backed-store.js"),
    import("../../../packages/server/src/routes/lorebooks.routes.js"),
    import("../../../packages/server/src/routes/library-folders.routes.js"),
    import("../../../packages/server/src/services/storage/library-folders.storage.js"),
    import("../../../packages/server/src/db/schema/index.js"),
    import("../../../packages/server/src/db/file-query.js"),
  ]);
  const { createLibraryTrash } = await import("../../../packages/server/src/services/storage/library-trash.js");
  const db = await createFileNativeDB();
  closeStorage = () => db._fileStore.close();
  const Fastify = createRequire(new URL("../../../packages/server/package.json", import.meta.url))("fastify");
  const app = Fastify();
  app.decorate("db", db);
  await app.register(lorebooksRoutes, { prefix: "/api/lorebooks" });
  await app.register(libraryFoldersRoutes, { prefix: "/api/library-folders" });
  closeApp = () => app.close();

  const request = async (method: string, url: string, payload?: unknown, status = 200): Promise<any> => {
    const response = await app.inject({ method, url, payload });
    assert.equal(response.statusCode, status, `${method} ${url} -> ${response.statusCode} ${response.body}`);
    return response.body ? response.json() : null;
  };
  // Delete goes to Recently deleted (QC panel 7 p2-01); folder references go when the book is removed for good.
  const deleteForGood = async (id: string) => {
    await request("DELETE", `/api/lorebooks/${id}`, undefined, 204);
    assert.equal(await createLibraryTrash(db).purge("lorebook", id), true);
  };

  const folderItems = async (scope: string, id: string): Promise<string[]> => {
    const folders = (await request("GET", `/api/library-folders/${scope}`)) as Array<{ id: string; itemIds: string[] }>;
    return folders.find((folder) => folder.id === id)!.itemIds;
  };

  const firstBook = await request("POST", "/api/lorebooks", { name: "First" });
  const secondBook = await request("POST", "/api/lorebooks", { name: "Second" });
  const thirdBook = await request("POST", "/api/lorebooks", { name: "Third" });
  const rootBook = await request("POST", "/api/lorebooks", { name: "Unfoldered" });
  const firstFolder = await request("POST", "/api/library-folders/lorebooks", { name: "One" });
  const secondFolder = await request("POST", "/api/library-folders/lorebooks", { name: "Two" });
  const presetFolder = await request("POST", "/api/library-folders/presets", { name: "Preset" });
  await request("PATCH", `/api/library-folders/lorebooks/${firstFolder.id}`, {
    itemIds: [secondBook.id, firstBook.id, thirdBook.id],
  });
  await request("PATCH", `/api/library-folders/lorebooks/${secondFolder.id}`, {
    itemIds: [thirdBook.id, firstBook.id],
  });
  await request("PATCH", `/api/library-folders/presets/${presetFolder.id}`, {
    itemIds: [firstBook.id, "preset-id"],
  });
  // A saved lorebook set (#9672) lists lorebooks that also sit in folders, and is not one of the panel's folders.
  const lorebookSet = await request("POST", "/api/library-folders/lorebook-sets", { name: "Northern AU" });
  await request("PATCH", `/api/library-folders/lorebook-sets/${lorebookSet.id}`, {
    itemIds: [thirdBook.id, firstBook.id, secondBook.id],
  });
  assert.equal(
    ((await request("GET", "/api/library-folders/lorebooks")) as Array<{ id: string }>).some(
      (folder) => folder.id === lorebookSet.id,
    ),
    false,
  );

  await deleteForGood(rootBook.id);
  assert.deepEqual(await folderItems("lorebooks", firstFolder.id), [secondBook.id, firstBook.id, thirdBook.id]);

  // Moving a lorebook between folders leaves the sets that list it alone.
  await request("POST", "/api/library-folders/lorebooks/move", { itemIds: [secondBook.id], folderId: secondFolder.id });
  assert.deepEqual(await folderItems("lorebooks", firstFolder.id), [firstBook.id, thirdBook.id]);
  assert.deepEqual(await folderItems("lorebook-sets", lorebookSet.id), [thirdBook.id, firstBook.id, secondBook.id]);
  await request("PATCH", `/api/library-folders/lorebooks/${firstFolder.id}`, {
    itemIds: [secondBook.id, firstBook.id, thirdBook.id],
  });
  await request("PATCH", `/api/library-folders/lorebooks/${secondFolder.id}`, {
    itemIds: [thirdBook.id, firstBook.id],
  });

  await deleteForGood(firstBook.id);
  assert.deepEqual(await folderItems("lorebooks", firstFolder.id), [secondBook.id, thirdBook.id]);
  assert.deepEqual(await folderItems("lorebooks", secondFolder.id), [thirdBook.id]);
  assert.deepEqual(await folderItems("lorebook-sets", lorebookSet.id), [thirdBook.id, secondBook.id]);
  assert.deepEqual(await folderItems("presets", presetFolder.id), [firstBook.id, "preset-id"]);
  // A set editor opened before the delete still holds the deleted lorebook; saving its picks doesn't put it back.
  const fourthBook = await request("POST", "/api/lorebooks", { name: "Fourth" });
  const savedSet = await request("PATCH", `/api/library-folders/lorebook-sets/${lorebookSet.id}`, {
    itemIds: [thirdBook.id, firstBook.id, secondBook.id, fourthBook.id],
  });
  assert.deepEqual(savedSet.itemIds, [thirdBook.id, secondBook.id, fourthBook.id]);
  assert.deepEqual(await folderItems("lorebook-sets", lorebookSet.id), [thirdBook.id, secondBook.id, fourthBook.id]);
  // A set editor sends only the lorebook it adds or removes, so a lorebook another window added since it opened stays.
  const fifthBook = await request("POST", "/api/lorebooks", { name: "Fifth" });
  const sixthBook = await request("POST", "/api/lorebooks", { name: "Sixth" });
  const setUrl = `/api/library-folders/lorebook-sets/${lorebookSet.id}`;
  await request("PATCH", setUrl, { itemIds: [thirdBook.id, secondBook.id, fourthBook.id, fifthBook.id] });
  await request("PATCH", setUrl, { removeItemIds: [secondBook.id] });
  assert.deepEqual(await folderItems("lorebook-sets", lorebookSet.id), [thirdBook.id, fourthBook.id, fifthBook.id]);
  // Picks sent at once each build on the list the other wrote, even when both read the set while a write was held
  // up, and a deleted lorebook still stays out.
  let releaseHeldWrite!: () => void;
  const heldWrite = db.transaction(() => new Promise<void>((resolve) => (releaseHeldWrite = resolve)));
  const picks = Promise.all([
    request("PATCH", setUrl, { addItemIds: [sixthBook.id, firstBook.id] }),
    request("PATCH", setUrl, { addItemIds: [secondBook.id], removeItemIds: [thirdBook.id] }),
  ]);
  await new Promise((resolve) => setTimeout(resolve, 100));
  releaseHeldWrite();
  await heldWrite;
  await picks;
  assert.deepEqual(
    (await folderItems("lorebook-sets", lorebookSet.id)).sort(),
    [fourthBook.id, fifthBook.id, sixthBook.id, secondBook.id].sort(),
  );
  const liveBookIds = new Set((await request("GET", "/api/lorebooks")).map((book: { id: string }) => book.id));
  assert.equal(liveBookIds.has(firstBook.id), false);
  assert.equal((await folderItems("lorebooks", firstFolder.id)).filter((id) => liveBookIds.has(id)).length, 2);

  await request("PATCH", `/api/library-folders/lorebooks/${firstFolder.id}`, {
    itemIds: ["missing-a", secondBook.id, "missing-b", thirdBook.id],
  });
  await request("PATCH", `/api/library-folders/lorebooks/${secondFolder.id}`, {
    itemIds: [thirdBook.id, "missing-a"],
  });
  const folders = createLibraryFoldersStorage(db);
  assert.equal(await folders.pruneMissingLorebookItemIds(), 2);
  assert.deepEqual(await folderItems("lorebooks", firstFolder.id), [secondBook.id, thirdBook.id]);
  assert.deepEqual(await folderItems("lorebooks", secondFolder.id), [thirdBook.id]);
  assert.deepEqual(await folderItems("presets", presetFolder.id), [firstBook.id, "preset-id"]);
  const generation = db._fileStore.getTableWriteGeneration("library_folders");
  assert.equal(await folders.pruneMissingLorebookItemIds(), 0);
  assert.equal(db._fileStore.getTableWriteGeneration("library_folders"), generation);

  // The startup prune drops a missing lorebook from saved sets as well. The set's PATCH already refuses one, so the
  // stale row is written straight to the table.
  await db
    .update(libraryFolders)
    .set({ itemIds: JSON.stringify(["missing-set", secondBook.id]) })
    .where(eq(libraryFolders.id, lorebookSet.id));
  assert.equal(await folders.pruneMissingLorebookItemIds(), 1);
  assert.deepEqual(await folderItems("lorebook-sets", lorebookSet.id), [secondBook.id]);
  assert.deepEqual(await folderItems("lorebooks", firstFolder.id), [secondBook.id, thirdBook.id]);
} finally {
  await closeApp?.();
  await closeStorage?.();
  for (const [key, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[key as keyof typeof previous];
    else process.env[key as keyof typeof previous] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
