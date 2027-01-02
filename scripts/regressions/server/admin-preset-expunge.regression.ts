import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isStockMarinaraUniversalPreset } from "../../../packages/shared/src/types/prompt.js";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-admin-preset-expunge-"));
const previousDataDir = process.env.DATA_DIR;
const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const previousMarinaraFileStorageDir = process.env.MARINARA_FILE_STORAGE_DIR;
const previousNodeEnv = process.env.NODE_ENV;
const previousLiteMode = process.env.MARINARA_LITE;

let app: {
  close(): Promise<void>;
  ready(): Promise<unknown>;
  inject(options: Record<string, unknown>): Promise<{ statusCode: number; json(): any }>;
} | null = null;

try {
  const fileStorageDir = join(dataDir, "file-storage");
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = fileStorageDir;
  process.env.MARINARA_FILE_STORAGE_DIR = fileStorageDir;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [
    { buildApp },
    { getDB },
    { createPromptsStorage },
    { createLibraryFoldersStorage },
    { createRegexScriptsStorage },
    { createCustomToolsStorage },
    { seedDefaultRegexScripts },
    { CLEAN_HTML_ID },
  ] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/services/storage/prompts.storage.js"),
    import("../../../packages/server/src/services/storage/library-folders.storage.js"),
    import("../../../packages/server/src/services/storage/regex-scripts.storage.js"),
    import("../../../packages/server/src/services/storage/custom-tools.storage.js"),
    import("../../../packages/server/src/db/seed-regex.js"),
    import("../../../packages/shared/src/index.js"),
  ]);

  app = await buildApp();
  await app.ready();

  const db = await getDB();
  const presets = createPromptsStorage(db);
  const folders = createLibraryFoldersStorage(db);
  const regexScripts = createRegexScriptsStorage(db);
  const customTools = createCustomToolsStorage(db);

  async function stockSnapshot() {
    const stockPreset = (await presets.list()).find(isStockMarinaraUniversalPreset);
    assert.ok(stockPreset, "startup must seed the stock Universal Preset");
    const [groups, sections, choiceBlocks] = await Promise.all([
      presets.listGroups(stockPreset.id),
      presets.listSections(stockPreset.id),
      presets.listChoiceBlocksForPreset(stockPreset.id),
    ]);
    return { preset: stockPreset, groups, sections, choiceBlocks };
  }

  async function createEditableFixture(label: string, makeDefault: boolean, imitateStock = false) {
    const preset = await presets.create({
      name: imitateStock ? "Marinara's Universal Preset" : `${label} preset`,
      description: "Must be deleted",
      author: imitateStock ? "Marinara" : undefined,
    });
    assert.ok(preset);
    const group = await presets.createGroup({
      presetId: preset.id,
      name: `${label} group`,
      parentGroupId: null,
      order: 100,
      enabled: true,
    });
    assert.ok(group);
    const section = await presets.createSection({
      presetId: preset.id,
      identifier: `${label}-section`,
      name: `${label} section`,
      content: "Editable prompt content",
      groupId: group.id,
    });
    assert.ok(section);
    const choiceBlock = await presets.createChoiceBlock({
      presetId: preset.id,
      variableName: `${label}_choice`,
      question: "Choose one",
      options: [{ id: `${label}-option`, label: "Option", value: "option" }],
      multiSelect: false,
      separator: ", ",
      randomPick: false,
      displayMode: "auto",
      optionSort: "manual",
    });
    assert.ok(choiceBlock);
    const folder = await folders.create("presets", { name: `${label} folder` });
    assert.ok(folder);
    await folders.moveItems("presets", { folderId: folder.id, itemIds: [preset.id] });
    if (makeDefault) await presets.setDefault(preset.id);
    return preset.id;
  }

  async function assertEditableFixtureDeleted(presetId: string) {
    assert.equal(await presets.getById(presetId), null, "editable preset row must be deleted");
    assert.deepEqual(await presets.listGroups(presetId), [], "editable preset groups must be deleted");
    assert.deepEqual(await presets.listSections(presetId), [], "editable preset sections must be deleted");
    assert.deepEqual(await presets.listChoiceBlocksForPreset(presetId), [], "editable preset choices must be deleted");
    assert.deepEqual(await folders.list("presets"), [], "editable preset folders must be deleted");
  }

  const scopedEditablePresetId = await createEditableFixture("scoped", true, true);
  const stockBeforeScopedExpunge = await stockSnapshot();
  const scopedResponse = await app.inject({
    method: "POST",
    url: "/api/admin/expunge",
    payload: { confirm: true, scopes: ["presets"] },
  });
  assert.equal(scopedResponse.statusCode, 200, "scoped preset expunge must succeed");
  const stockAfterScopedExpunge = await stockSnapshot();
  assert.deepEqual(stockAfterScopedExpunge.groups, stockBeforeScopedExpunge.groups);
  assert.deepEqual(stockAfterScopedExpunge.sections, stockBeforeScopedExpunge.sections);
  assert.deepEqual(stockAfterScopedExpunge.choiceBlocks, stockBeforeScopedExpunge.choiceBlocks);
  assert.deepEqual(stockAfterScopedExpunge.preset, {
    ...stockBeforeScopedExpunge.preset,
    isDefault: "true",
  });
  assert.equal(
    (await presets.getDefault())?.id,
    stockBeforeScopedExpunge.preset.id,
    "scoped preset expunge must restore the stock preset as default",
  );
  await assertEditableFixtureDeleted(scopedEditablePresetId);

  // The built-in preset is editable; clearing presets puts its bundled version back.
  const stockId = stockBeforeScopedExpunge.preset.id;
  const stockImageFile = join(dataDir, "prompts", "images", "built-in-picture.png");
  mkdirSync(join(dataDir, "prompts", "images"), { recursive: true });
  writeFileSync(stockImageFile, "picture");
  await presets.update(stockId, {
    description: "Edited built-in preset",
    imagePath: "/api/prompts/images/file/built-in-picture.png",
  });
  await presets.updateSection(stockBeforeScopedExpunge.sections[0]!.id, { content: "Edited built-in section" });
  const [choiceBlock] = stockBeforeScopedExpunge.choiceBlocks;
  assert.ok(choiceBlock);
  const [firstOption, ...otherOptions] = JSON.parse(String(choiceBlock.options)) as Array<{
    id: string;
    label: string;
    value: string;
  }>;
  assert.ok(firstOption);
  await presets.updateChoiceBlock(choiceBlock.id, {
    options: [{ ...firstOption, value: "Edited option" }, ...otherOptions],
  });
  const editedStockResponse = await app.inject({
    method: "POST",
    url: "/api/admin/expunge",
    payload: { confirm: true, scopes: ["presets"] },
  });
  assert.equal(editedStockResponse.statusCode, 200);
  const status = await app.inject({ method: "GET", url: "/api/admin/expunge/status" });
  assert.deepEqual(
    status.json().job.result.restoredStockPreset,
    { id: stockId, choiceRemaps: [[choiceBlock.variableName, [["Edited option", firstOption.value]]]] },
    "the clear tells the client which stored selections the restore moved",
  );
  const stockAfterEditedExpunge = await stockSnapshot();
  assert.equal(stockAfterEditedExpunge.preset.id, stockId, "the built-in preset keeps its id");
  assert.equal(stockAfterEditedExpunge.preset.isDefault, "true");
  assert.equal(stockAfterEditedExpunge.preset.description, stockBeforeScopedExpunge.preset.description);
  assert.deepEqual(
    stockAfterEditedExpunge.sections.map((section) => section.content).sort(),
    stockBeforeScopedExpunge.sections.map((section) => section.content).sort(),
    "clearing presets restores the built-in preset's sections",
  );
  assert.equal(stockAfterEditedExpunge.preset.imagePath, null);
  assert.equal(existsSync(stockImageFile), false, "clearing presets removes the built-in preset's uploaded picture");

  const clearAllEditablePresetId = await createEditableFixture("clear_all", false);
  const presetFolders = await folders.list("presets");
  const toolIds = new Map<string, string>();
  async function createRegexFolderFixture() {
    const script = await regexScripts.create({ name: "Reset test", findRegex: "TAG", placement: ["ai_output"] });
    assert.ok(script);
    const folder = await folders.create("regex", { name: "Paused pack" });
    assert.ok(folder);
    await folders.moveItems("regex", { folderId: folder.id, itemIds: [script.id] });
    await folders.update("regex", folder.id, { paused: true });
    const tool = await customTools.create({ name: "reset_test_tool", executionType: "static", staticResult: "ok" });
    assert.ok(tool);
    const toolFolder = await folders.create("functions", { name: "Paused tools" });
    assert.ok(toolFolder);
    await folders.moveItems("functions", { folderId: toolFolder.id, itemIds: [tool.id] });
    await folders.update("functions", toolFolder.id, { paused: true });
    toolIds.set(script.id, tool.id);
    return script.id;
  }

  const scopedRegexId = await createRegexFolderFixture();
  await regexScripts.remove(CLEAN_HTML_ID);
  const automationResponse = await app.inject({
    method: "POST",
    url: "/api/admin/expunge",
    payload: { confirm: true, scopes: ["automation"] },
  });
  assert.equal(automationResponse.statusCode, 200);
  assert.equal(await regexScripts.getById(scopedRegexId), null);
  await seedDefaultRegexScripts(db);
  assert.ok(await regexScripts.getById(CLEAN_HTML_ID), "a reset brings back a built-in script the user had deleted");
  assert.deepEqual(await folders.list("regex"), [], "automation expunge must clear the regex folders");
  assert.equal(await customTools.getById(toolIds.get(scopedRegexId)!), null);
  assert.deepEqual(await folders.list("functions"), [], "automation expunge must clear the function folders");
  assert.deepEqual(await folders.list("presets"), presetFolders, "automation expunge must preserve preset folders");

  // Clearing lorebooks clears their library folders and the saved lorebook sets (#9672) together.
  assert.ok(await folders.create("lorebooks", { name: "Lore folder" }));
  assert.ok(await folders.create("lorebook-sets", { name: "Lore set" }));
  const lorebookResponse = await app.inject({
    method: "POST",
    url: "/api/admin/expunge",
    payload: { confirm: true, scopes: ["lorebooks"] },
  });
  assert.equal(lorebookResponse.statusCode, 200);
  assert.deepEqual(await folders.list("lorebooks"), [], "lorebook expunge must clear the lorebook folders");
  assert.deepEqual(await folders.list("lorebook-sets"), [], "lorebook expunge must clear the saved lorebook sets");
  assert.deepEqual(await folders.list("presets"), presetFolders, "lorebook expunge must preserve preset folders");

  const clearAllRegexId = await createRegexFolderFixture();
  const stockBeforeClearAll = await stockSnapshot();
  const clearAllResponse = await app.inject({
    method: "POST",
    url: "/api/admin/clear-all",
    payload: { confirm: true },
  });
  assert.equal(clearAllResponse.statusCode, 200, "clear-all compatibility route must succeed");
  assert.equal(await regexScripts.getById(clearAllRegexId), null);
  assert.deepEqual(await folders.list("regex"), [], "clear-all must clear the regex folders");
  assert.deepEqual(await folders.list("functions"), [], "clear-all must clear the function folders");
  const stockAfterClearAll = await stockSnapshot();
  assert.deepEqual(stockAfterClearAll.groups, stockBeforeClearAll.groups);
  assert.deepEqual(stockAfterClearAll.sections, stockBeforeClearAll.sections);
  assert.deepEqual(stockAfterClearAll.choiceBlocks, stockBeforeClearAll.choiceBlocks);
  assert.deepEqual(stockAfterClearAll.preset, {
    ...stockBeforeClearAll.preset,
    isDefault: "true",
  });
  assert.equal(
    (await presets.getDefault())?.id,
    stockBeforeClearAll.preset.id,
    "clear-all must preserve a valid stock preset default",
  );
  await assertEditableFixtureDeleted(clearAllEditablePresetId);
  assert.deepEqual(
    (await presets.list()).map((preset) => preset.id),
    [stockBeforeClearAll.preset.id],
    "only the stock Universal Preset may remain after clear-all",
  );
} finally {
  await app?.close();
  if (previousDataDir === undefined) delete process.env.DATA_DIR;
  else process.env.DATA_DIR = previousDataDir;
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
  if (previousMarinaraFileStorageDir === undefined) delete process.env.MARINARA_FILE_STORAGE_DIR;
  else process.env.MARINARA_FILE_STORAGE_DIR = previousMarinaraFileStorageDir;
  if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = previousNodeEnv;
  if (previousLiteMode === undefined) delete process.env.MARINARA_LITE;
  else process.env.MARINARA_LITE = previousLiteMode;
  rmSync(dataDir, { recursive: true, force: true });
}

console.info("Admin preset expunge regression passed.");
