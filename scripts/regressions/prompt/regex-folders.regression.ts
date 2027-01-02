import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-regex-folders-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
process.env.NODE_ENV = "test";
process.env.MARINARA_LITE = "true";
process.env.AUTO_CREATE_DEFAULT_CONNECTION = "false";

const { buildApp } = await import("../../../packages/server/src/app.js");
const { createLibraryFoldersStorage } =
  await import("../../../packages/server/src/services/storage/library-folders.storage.js");
const { createRegexScriptsStorage, DELETED_BUILT_IN_REGEXES_KEY } =
  await import("../../../packages/server/src/services/storage/regex-scripts.storage.js");
const { createPromptsStorage } = await import("../../../packages/server/src/services/storage/prompts.storage.js");
const { createAppSettingsStorage } =
  await import("../../../packages/server/src/services/storage/app-settings.storage.js");
const { applyRegexScriptsToPromptText } =
  await import("../../../packages/server/src/services/regex/regex-application.js");
const { seedDefaultRegexScripts } = await import("../../../packages/server/src/db/seed-regex.js");
const { CLEAN_HTML_ID, COLLAPSE_NEWLINES_ID } = await import("../../../packages/shared/src/index.js");

const app = await buildApp();
try {
  await app.ready();
  const db = app.db;
  const folders = createLibraryFoldersStorage(db);
  const scripts = createRegexScriptsStorage(db);
  const defaults = { placement: ["ai_output"] as const, applyMode: "both" as const };
  const first = (await scripts.create({
    ...defaults,
    placement: [...defaults.placement],
    name: "First",
    findRegex: "ONE",
    replaceString: "TWO",
  }))!;
  const second = (await scripts.create({
    ...defaults,
    placement: [...defaults.placement],
    name: "Second",
    findRegex: "TWO",
    replaceString: "THREE",
  }))!;
  const disabled = (await scripts.create({
    ...defaults,
    placement: [...defaults.placement],
    name: "Disabled",
    findRegex: "THREE",
    replaceString: "FOUR",
    enabled: false,
  }))!;
  const scoped = (await scripts.create({
    ...defaults,
    placement: [...defaults.placement],
    name: "Scoped",
    findRegex: "ONE",
    replaceString: "SCOPED",
    targetCharacterIds: ["character"],
  }))!;
  const folder = (await folders.create("regex", { name: "Pack" }))!;
  const apply = async (targetCharacterId?: string) =>
    applyRegexScriptsToPromptText("ONE", await scripts.list(), "ai_output", 0, { targetCharacterId });

  assert.equal(await apply(), "THREE");
  await folders.moveItems("regex", { itemIds: [second.id, disabled.id, scoped.id, first.id], folderId: folder.id });
  assert.equal(await apply(), "THREE", "folder membership order must not change execution order");

  await folders.update("regex", folder.id, { paused: true });
  assert.equal(await apply(), "ONE", "pausing bypasses prompt application");
  assert.equal(await apply("character"), "SCOPED", "a character-scoped rule ignores library folder state");
  assert.equal((await scripts.getById(first.id))?.enabled, "true");
  assert.equal((await scripts.getById(disabled.id))?.enabled, "false");

  await folders.update("regex", folder.id, { paused: false });
  assert.equal(await apply(), "THREE", "resuming keeps the individual disabled rule off");
  assert.equal(await scripts.setEnabled([first.id, "missing"], false), false);
  assert.equal(await apply(), "THREE", "a failed bulk toggle makes no partial change");
  assert.equal(await scripts.setEnabled([first.id, second.id], false), true);
  assert.equal(await apply(), "ONE");
  await scripts.remove(first.id);
  assert.ok(!(await folders.getById("regex", folder.id))?.itemIds.includes(first.id));

  await scripts.setEnabled([second.id], true);
  await folders.update("regex", folder.id, { paused: true });
  const exported = await app.inject({ method: "GET", url: "/api/backup/export-profile" });
  assert.equal(exported.statusCode, 200, exported.body);
  const profile = exported.json();
  const savedFolder = profile.data.fileStorage.tables.library_folders.find(
    (row: { id: string }) => row.id === folder.id,
  );
  assert.equal(savedFolder.paused, "true");

  await folders.remove("regex", folder.id);
  for (const script of [second, disabled, scoped]) await scripts.remove(script.id);
  const preview = await app.inject({
    method: "POST",
    url: "/api/backup/import-profile?preview=true",
    payload: profile,
  });
  assert.equal(preview.statusCode, 200, preview.body);
  const restored = await app.inject({
    method: "POST",
    url: "/api/backup/import-profile",
    headers: { "x-profile-preview-token": preview.json().previewToken },
  });
  assert.equal(restored.statusCode, 200, restored.body);
  const restoredFolder = await folders.getById("regex", folder.id);
  assert.equal(restoredFolder?.paused, true);
  assert.deepEqual(restoredFolder?.itemIds, [second.id, disabled.id, scoped.id]);
  assert.equal((await scripts.list()).find(({ id }) => id === second.id)?.pausedByFolder, true);
  assert.equal(applyRegexScriptsToPromptText("TWO", await scripts.list(), "ai_output", 0), "TWO");

  // A whole file is imported in one request: large packs met the request limit one script at a time.
  const pack = Array.from({ length: 700 }, (_, index) => ({ ...defaults, name: `Pack ${index}`, findRegex: "x" }));
  const before = (await scripts.list()).length;
  const imported = await app.inject({
    method: "POST",
    url: "/api/regex-scripts/import",
    payload: [...pack.slice(0, 350), { name: "No pattern" }, ...pack.slice(350)],
  });
  assert.equal(imported.statusCode, 200, imported.body);
  const results = imported.json<Array<{ id?: string; details?: Array<{ path: string }> }>>();
  assert.equal(results.length, 701);
  assert.deepEqual(
    results.flatMap(({ id }, index) => (id ? [] : [index])),
    [350],
    "only the broken script is left out",
  );
  assert.equal(results[350]?.details?.[0]?.path, "findRegex");
  assert.equal((await scripts.list()).length, before + 700);
  assert.equal((await scripts.getById(results[700]!.id!))?.name, "Pack 699");

  // A file imported for one preset goes into the folder with that preset's name, which the preset's own import made.
  const importFor = async (presetId: string, ...names: string[]) => {
    const response = await app.inject({
      method: "POST",
      url: `/api/regex-scripts/import?presetId=${presetId}`,
      payload: names.map((name) => ({ ...defaults, name, findRegex: "x", targetPromptPresetIds: [presetId] })),
    });
    assert.equal(response.statusCode, 200, response.body);
    return response.json<Array<{ id: string }>>().map(({ id }) => id);
  };
  const foldersNamed = async (name: string) => (await folders.list("regex")).filter((row) => row.name === name);
  const presets = createPromptsStorage(db);
  const ownName = (await presets.create({ name: "Imported: Vivid" }))!;
  const firstIds = await importFor(ownName.id, "Panel", "Map");
  const [made, ...doubles] = await foldersNamed("Vivid");
  assert.deepEqual([made?.itemIds, made?.collapsed, doubles], [firstIds, true, []], "the folder is made, closed");
  await folders.update("regex", made!.id, { collapsed: false });
  const laterIds = await importFor(ownName.id, "Tabs");
  const reused = await foldersNamed("Vivid");
  assert.deepEqual(
    reused.map(({ itemIds, collapsed }) => ({ itemIds, collapsed })),
    [{ itemIds: [...firstIds, ...laterIds], collapsed: false }],
    "a later file joins the same folder, which stays open",
  );
  const folderCount = (await folders.list("regex")).length;
  await importFor("no-such-preset", "Loose");
  assert.equal((await folders.list("regex")).length, folderCount, "without the preset there is no folder");

  for (const row of await folders.list("regex")) await folders.remove("regex", row.id);
  const legacy = { id: "legacy-folder", name: "Legacy", sortOrder: 1, itemIds: [disabled.id] };
  const migrated = await app.inject({
    method: "POST",
    url: "/api/library-folders/regex/migrate",
    payload: { folders: [{ ...legacy, id: folder.id, itemIds: [second.id], paused: true }, legacy] },
  });
  assert.equal(migrated.statusCode, 200, migrated.body);
  assert.equal((await folders.getById("regex", folder.id))?.paused, true);
  const legacyFolder = await folders.getById("regex", legacy.id);
  assert.equal(legacyFolder?.paused, false);
  assert.deepEqual(legacyFolder?.itemIds, legacy.itemIds);
  assert.equal((await scripts.list()).find(({ id }) => id === second.id)?.pausedByFolder, true);

  // A built-in script the user deletes stays deleted when the server starts again.
  assert.ok(await scripts.getById(CLEAN_HTML_ID));
  const removed = await app.inject({ method: "DELETE", url: `/api/regex-scripts/${CLEAN_HTML_ID}` });
  assert.equal(removed.statusCode, 204, removed.body);
  await seedDefaultRegexScripts(db);
  assert.equal(await scripts.getById(CLEAN_HTML_ID), null, "a deleted built-in script must not come back");
  assert.ok(await scripts.getById(COLLAPSE_NEWLINES_ID), "the other built-in script stays");

  // An imported profile can carry a broken list. The server still starts, with the built-in scripts back.
  await createAppSettingsStorage(db).set(DELETED_BUILT_IN_REGEXES_KEY, "null");
  await seedDefaultRegexScripts(db);
  assert.ok(await scripts.getById(CLEAN_HTML_ID), "a broken list of deleted scripts counts as empty");
} finally {
  await app.close();
  rmSync(dataDir, { recursive: true, force: true });
}
