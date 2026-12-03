import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isStockMarinaraUniversalPreset } from "../../packages/shared/src/types/prompt.js";

const Fastify = createRequire(new URL("../../packages/server/package.json", import.meta.url))("fastify");

const dir = mkdtempSync(join(tmpdir(), "marinara-stock-preset-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
const { restoreStockPresetDefaults, seedDefaultPreset } = await import("../../packages/server/src/db/seed.js");
const { createFileNativeDB } = await import("../../packages/server/src/db/file-backed-store.js");
const { chatPresets } = await import("../../packages/server/src/db/schema/index.js");
const { createAppSettingsStorage } = await import("../../packages/server/src/services/storage/app-settings.storage.js");
const { createChatPresetsStorage } = await import("../../packages/server/src/services/storage/chat-presets.storage.js");
const { createChatsStorage } = await import("../../packages/server/src/services/storage/chats.storage.js");
const { createPromptsStorage } = await import("../../packages/server/src/services/storage/prompts.storage.js");
const { promptsRoutes } = await import("../../packages/server/src/routes/prompts.routes.js");
const db = await createFileNativeDB();
const app = Fastify();
app.decorate("db", db);
await app.register(promptsRoutes, { prefix: "/api/prompts" });

const SEED_HASH_KEY = "seed:marinara-universal-preset:sha256";
const ONE_PIXEL_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

type FullPreset = {
  preset: { id: string; name: string; description: string; isDefault: string; imagePath: string | null };
  sections: { id: string; identifier: string; content: string }[];
  groups: { id: string; name: string }[];
  choiceBlocks: { id: string; question: string }[];
  stockCustomized?: boolean;
};

async function call(method: string, url: string, payload?: Record<string, unknown>) {
  const response = await app.inject({ method, url: `/api/prompts${url}`, payload });
  return { statusCode: response.statusCode as number, body: response.body as string, json: () => response.json() };
}

try {
  const storage = createPromptsStorage(db);
  const appSettings = createAppSettingsStorage(db);
  await seedDefaultPreset(db);
  const original = (await storage.list()).find(isStockMarinaraUniversalPreset);
  assert.ok(original, "a fresh profile receives the stock Marinara universal preset");
  const bundledSeedHash = await appSettings.get(SEED_HASH_KEY);

  await storage.setSystemKey(original.id, "");
  await seedDefaultPreset(db);
  assert.equal(
    (await storage.list()).find(isStockMarinaraUniversalPreset)?.id,
    original.id,
    "snapshot evidence migrates a genuine legacy stock preset to the reserved identity",
  );

  await storage.update(original.id, { name: "Default" });
  await appSettings.remove("seed:marinara-universal-preset:snapshot-sha256");
  await appSettings.set(SEED_HASH_KEY, "outdated-seed-hash");
  await seedDefaultPreset(db);
  assert.equal(
    (await storage.getById(original.id))?.name,
    "Marinara's Universal Preset",
    "legacy display names are normalized before no-snapshot reconciliation returns",
  );

  const full = async (): Promise<FullPreset> => {
    const response = await call("GET", `/${original.id}/full`);
    assert.equal(response.statusCode, 200, response.body);
    return response.json();
  };
  const pristine = await full();
  assert.equal(pristine.stockCustomized, false, "the bundled stock preset reads as unedited");
  assert.equal(pristine.preset.isDefault, "true");
  const [firstSection] = pristine.sections;
  const [firstChoice] = pristine.choiceBlocks;
  assert.ok(firstSection && firstChoice, "the bundled preset has sections and choice blocks");
  const sectionContent = (state: FullPreset) =>
    state.sections.find((section) => section.identifier === firstSection.identifier)?.content;

  // The stock preset is edited in place: preset fields, sections, groups and choice blocks.
  for (const [method, url, payload] of [
    // "Default" was the legacy stock name; a user who picks it keeps it.
    ["PATCH", `/${original.id}`, { name: "Default", description: "My customized universal preset" }],
    ["PATCH", `/${original.id}/sections/${firstSection.id}`, { content: "My own instructions" }],
    ["POST", `/${original.id}/groups`, { name: "My group" }],
    ["PATCH", `/${original.id}/variables/${firstChoice.id}`, { question: "My own question?" }],
  ] as const) {
    const response = await call(method, url, payload);
    assert.equal(response.statusCode, 200, `${method} ${url} edits the stock preset: ${response.body}`);
  }
  const edited = await full();
  assert.equal(edited.stockCustomized, true, "edits mark the stock preset as customized");
  assert.equal(edited.preset.id, original.id);

  await seedDefaultPreset(db);
  assert.equal(
    (await storage.getById(original.id))?.description,
    "My customized universal preset",
    "startup keeps edits in place",
  );
  assert.equal((await storage.getById(original.id))?.name, "Default", "startup keeps a user's rename to Default");
  assert.ok(
    (await storage.list()).every((preset) => !preset.name.endsWith("(Copy)")),
    "startup no longer moves edits to a copy",
  );

  await appSettings.set(SEED_HASH_KEY, "older-bundle");
  await seedDefaultPreset(db);
  const afterUpdate = await full();
  assert.equal(afterUpdate.preset.description, "My customized universal preset", "a bundled update keeps edits");
  assert.equal(afterUpdate.preset.name, "Default", "a bundled update keeps the user's name");
  assert.equal(sectionContent(afterUpdate), "My own instructions", "a bundled update keeps edited sections");
  assert.equal(await appSettings.get(SEED_HASH_KEY), bundledSeedHash, "the bundled update is recorded once");
  assert.equal(afterUpdate.stockCustomized, true, "the edited preset still offers Restore defaults after an update");

  const restoreResponse = await call("POST", `/${original.id}/restore-defaults`);
  assert.equal(restoreResponse.statusCode, 200, restoreResponse.body);
  const restored = await full();
  assert.equal(restored.preset.id, original.id, "restoring keeps the preset id");
  assert.equal(restored.preset.isDefault, "true", "restoring keeps the default star");
  assert.equal(restored.preset.name, pristine.preset.name, "restoring puts the bundled name back");
  assert.equal(restored.preset.description, pristine.preset.description, "restoring puts the bundled fields back");
  assert.equal(sectionContent(restored), firstSection.content, "restoring puts the bundled sections back");
  assert.deepEqual(
    restored.groups.map((group) => group.name),
    pristine.groups.map((group) => group.name),
  );
  assert.deepEqual(
    restored.choiceBlocks.map((choice) => choice.question).sort(),
    pristine.choiceBlocks.map((choice) => choice.question).sort(),
  );
  assert.equal(restored.stockCustomized, false, "a restored preset reads as unedited");

  const userPreset = await storage.create({ name: "My preset" });
  assert.ok(userPreset);
  assert.equal((await call("POST", `/${userPreset.id}/restore-defaults`)).statusCode, 409, "only stock restores");

  // An edit sent while a restore's transaction runs lands after it, and still reads as an edit rather than as the
  // defaults.
  const transaction = db.transaction;
  let typed: Promise<unknown> | undefined;
  db.transaction = (fn) => {
    db.transaction = transaction;
    const restoring = transaction(fn);
    typed = storage.update(original.id, { description: "Typed during restore" });
    return restoring;
  };
  await restoreStockPresetDefaults(db, original.id);
  assert.ok(typed, "the restore ran in a transaction");
  await typed;
  const editedDuringRestore = await full();
  assert.equal(editedDuringRestore.preset.description, "Typed during restore", "the edit lands after the restore");
  assert.equal(editedDuringRestore.stockCustomized, true, "the edit is not recorded as the stock defaults");

  // A picture counts as an edit, and deleting the stock preset restores it instead of removing it.
  const upload = await call("POST", `/${original.id}/image`, { image: ONE_PIXEL_PNG });
  assert.equal(upload.statusCode, 200, upload.body);
  const imagePath = (upload.json() as { imagePath: string }).imagePath;
  const imageFile = join(dir, "prompts", "images", imagePath.split("/").pop()!);
  assert.ok(existsSync(imageFile));
  assert.equal((await full()).stockCustomized, true, "a picture marks the stock preset as customized");
  const deleteResponse = await call("DELETE", `/${original.id}`);
  assert.equal(deleteResponse.statusCode, 200, deleteResponse.body);
  assert.equal((deleteResponse.json() as { id: string }).id, original.id, "the answer keeps the row");
  const afterDelete = await full();
  assert.equal(afterDelete.preset.imagePath, null, "deleting restores the built-in picture");
  assert.equal(afterDelete.stockCustomized, false, "deleting restores the defaults");
  assert.equal(existsSync(imageFile), false, "the replaced picture file is removed");

  // A picture uploaded after the route read the preset, but before the restore's transaction, is the one the restore
  // clears, so it is the file the restore removes.
  const firstUpload = await call("POST", `/${original.id}/image`, { image: ONE_PIXEL_PNG });
  assert.equal(firstUpload.statusCode, 200, firstUpload.body);
  let racedImageFile = "";
  const restoreTransaction = db.transaction;
  db.transaction = async (fn) => {
    db.transaction = restoreTransaction;
    const raced = await call("POST", `/${original.id}/image`, { image: ONE_PIXEL_PNG });
    assert.equal(raced.statusCode, 200, raced.body);
    racedImageFile = join(
      dir,
      "prompts",
      "images",
      (raced.json() as { imagePath: string }).imagePath.split("/").pop()!,
    );
    return restoreTransaction(fn);
  };
  const racedRestore = await call("POST", `/${original.id}/restore-defaults`);
  assert.equal(racedRestore.statusCode, 200, racedRestore.body);
  assert.ok(racedImageFile, "the upload ran before the restore's transaction");
  assert.equal((await full()).preset.imagePath, null);
  assert.equal(existsSync(racedImageFile), false, "the restore removes the picture uploaded just before it");

  const sectionIds = (state: FullPreset) => state.sections.map((section) => section.id).sort();
  await appSettings.set(SEED_HASH_KEY, "older-bundle");
  await seedDefaultPreset(db);
  const updated = await full();
  assert.notDeepEqual(sectionIds(updated), sectionIds(afterDelete), "an unedited preset takes the bundled version");
  assert.equal(await appSettings.get(SEED_HASH_KEY), bundledSeedHash);
  assert.equal(updated.stockCustomized, false);

  // Older profile imports could tag a second row as stock. Startup keeps the verified one.
  const copy = await storage.duplicate(original.id);
  assert.ok(copy);
  await storage.update(copy.id, { name: original.name, description: "My customized universal preset" });
  await storage.setDefault(copy.id);
  const protectedCopy = await storage.setSystemKey(copy.id, original.systemKey);
  assert.ok(protectedCopy);
  const copySections = await storage.listSections(copy.id);
  await seedDefaultPreset(db);
  assert.deepEqual(
    (await storage.list()).filter(isStockMarinaraUniversalPreset).map((preset) => preset.id),
    [original.id],
    "startup keeps the verified stock row even when a protected copy is newer and chosen as the default",
  );
  assert.deepEqual(
    await storage.getById(copy.id),
    { ...protectedCopy, systemKey: "" },
    "startup removes only the extra protection flag",
  );
  assert.deepEqual(await storage.listSections(copy.id), copySections, "the copy keeps its sections and IDs");
  await seedDefaultPreset(db);
  assert.equal((await storage.getById(copy.id))?.systemKey, "", "subsequent startups leave the copy editable");

  const matchingUserPreset = await storage.create(
    {
      name: "Marinara's Universal Preset",
      author: "Marinara",
      description: "User-owned matching preset",
    },
    { createdAt: "2026-03-04T14:46:18.499Z", updatedAt: "2026-03-04T14:46:18.499Z" },
  );
  assert.ok(matchingUserPreset, "the matching-name user preset fixture is created");
  await storage.setDefault(copy.id);
  // A raw delete (not the route, which restores) leaves no stock row until startup.
  await storage.remove(original.id);
  await seedDefaultPreset(db);

  const afterDeletion = await storage.list();
  assert.equal(
    afterDeletion.filter(isStockMarinaraUniversalPreset).length,
    1,
    "startup recovers a deleted stock preset",
  );
  assert.equal(
    afterDeletion.find((preset) => preset.id === matchingUserPreset.id)?.systemKey,
    "",
    "a user preset with matching editable fields is never claimed as stock",
  );
  assert.equal(
    afterDeletion.find((preset) => preset.id === copy.id)?.isDefault,
    "true",
    "recovering the stock preset preserves the user's chosen default",
  );

  // An update that rewrites an option's text keeps every stored selection on the option it chose. Chats and
  // profiles store the option's text, and text that matches no option falls back to the first one (SFW to NSFW).
  type Envelope = NonNullable<Parameters<typeof seedDefaultPreset>[1]>["envelope"];
  type Option = { id: string; label: string; value: string };
  const current = JSON.parse(
    readFileSync(new URL("../../packages/server/src/db/default-preset.json", import.meta.url), "utf8"),
  ) as Envelope;
  const rewritten = new Set(["role", "guidelines", "length"]);
  const older = structuredClone(current);
  for (const block of older.data.choiceBlocks ?? []) {
    if (!rewritten.has(String(block.variableName))) continue;
    const options = (typeof block.options === "string" ? JSON.parse(block.options) : block.options) as Option[];
    block.options = JSON.stringify(options.map((option) => ({ ...option, value: `older ${option.value}` })));
  }
  const optionValue = (envelope: Envelope, variableName: string, label: string) => {
    const block = envelope.data.choiceBlocks?.find((candidate) => candidate.variableName === variableName);
    const options = (typeof block?.options === "string" ? JSON.parse(block.options) : block?.options) as Option[];
    const value = options.find((option) => option.label === label)?.value;
    assert.ok(value, `${variableName} has a ${label} option`);
    return value;
  };
  const before = (variableName: string, label: string) => optionValue(older, variableName, label);
  const after = (variableName: string, label: string) => optionValue(current, variableName, label);

  await seedDefaultPreset(db, { hash: "older-bundle", envelope: older });
  const stock = (await storage.list()).find(isStockMarinaraUniversalPreset);
  assert.ok(stock);

  const chatsStorage = createChatsStorage(db);
  const chatWith = async (promptPresetId: string, presetChoices: Record<string, string | string[]>) => {
    const chat = await chatsStorage.create({
      name: "Preset choices",
      mode: "roleplay",
      characterIds: [],
      groupId: null,
      personaId: null,
      connectionId: null,
      promptPresetId,
    });
    assert.ok(chat);
    await chatsStorage.patchMetadata(chat.id, { presetChoices });
    return chat.id;
  };
  const choicesOf = async (chatId: string) =>
    JSON.parse((await chatsStorage.getById(chatId))!.metadata as string).presetChoices;
  const chosen = {
    role: before("role", "Roleplayer"),
    guidelines: before("guidelines", "SFW"),
    length: [before("length", "Chapter"), before("length", "Short")],
    narration: before("narration", "First Person"),
  };
  const kept = {
    guidelines: "",
    length: [],
    role: "A role that matches no option",
  };
  const chosenChat = await chatWith(stock.id, chosen);
  const keptChat = await chatWith(stock.id, kept);
  const otherPresetChat = await chatWith(matchingUserPreset.id, chosen);

  const profiles = createChatPresetsStorage(db);
  const profileFor = (presetId: string) =>
    profiles.create({
      name: "Preset choices",
      mode: "roleplay",
      settings: {
        promptPresetId: presetId,
        presetVariables: {
          presetId,
          choices: { guidelines: before("guidelines", "SFW"), role: [before("role", "Writer")] },
        },
      },
    });
  const stockProfile = await profileFor(stock.id);
  const otherProfile = await profileFor(matchingUserPreset.id);
  assert.ok(stockProfile && otherProfile);

  const setupDefaults = (presetId: string) => ({
    promptPresetId: presetId,
    metadata: { presetChoices: { guidelines: before("guidelines", "SFW") } },
  });
  await appSettings.set(
    "ui",
    JSON.stringify({
      chatWizardDefaults: { roleplay: setupDefaults(stock.id), conversation: setupDefaults(matchingUserPreset.id) },
      __updatedAt: 1,
    }),
  );

  // A startup that stops partway through the remap changes nothing, so the next one remaps everything.
  const presetCount = (await storage.list()).length;
  const stopping: typeof db = {
    ...db,
    update: (table) => {
      if (table === chatPresets) throw new Error("startup stopped");
      return db.update(table);
    },
    transaction: (fn) => db.transaction(() => fn(stopping)),
  };
  await assert.rejects(seedDefaultPreset(stopping), /startup stopped/);
  assert.deepEqual(await choicesOf(chosenChat), chosen, "a stopped remap leaves chats on their old text");

  await seedDefaultPreset(db);
  assert.equal((await storage.list()).length, presetCount, "the rerun is a plain update, not a restore with a copy");
  assert.deepEqual(
    await choicesOf(chosenChat),
    {
      role: after("role", "Roleplayer"),
      guidelines: after("guidelines", "SFW"),
      length: [after("length", "Chapter"), after("length", "Short")],
      narration: after("narration", "First Person"),
    },
    "a chat on the stock preset keeps the options it chose, single and listed",
  );
  assert.deepEqual(await choicesOf(keptChat), kept, "OFF and unknown selections stay as they were");
  assert.deepEqual(await choicesOf(otherPresetChat), chosen, "a chat on another preset is untouched");
  assert.deepEqual(
    (await profiles.getById(stockProfile.id))?.settings.presetVariables?.choices,
    { guidelines: after("guidelines", "SFW"), role: [after("role", "Writer")] },
    "a settings profile saved for the stock preset keeps the options it chose",
  );
  assert.deepEqual(
    (await profiles.getById(otherProfile.id))?.settings.presetVariables,
    otherProfile.settings.presetVariables,
    "a settings profile saved for another preset is untouched",
  );
  assert.deepEqual(
    JSON.parse((await appSettings.get("ui"))!),
    {
      chatWizardDefaults: {
        roleplay: {
          promptPresetId: stock.id,
          metadata: { presetChoices: { guidelines: after("guidelines", "SFW") } },
        },
        conversation: setupDefaults(matchingUserPreset.id),
      },
      __updatedAt: 1,
    },
    "saved chat setup defaults keep the options they chose, only for the stock preset",
  );

  // Restore defaults moves a selection of an option whose text the user edited back to the option's bundled text, while
  // a chat metadata patch races it. The restore holds every chat's metadata queue for that, taken before its
  // transaction: a patch holding a queue and waiting on its write would otherwise wait on the transaction.
  const guidelines = (await storage.listChoiceBlocksForPreset(stock.id)).find(
    (block) => block.variableName === "guidelines",
  );
  assert.ok(guidelines);
  const options = (
    typeof guidelines.options === "string" ? JSON.parse(guidelines.options) : guidelines.options
  ) as Option[];
  const sfw = after("guidelines", "SFW");
  await storage.updateChoiceBlock(guidelines.id, {
    options: options.map((option) => (option.value === sfw ? { ...option, value: "My own SFW text" } : option)),
  });
  await chatsStorage.patchMetadata(chosenChat, { presetChoices: { guidelines: "My own SFW text" } });
  const deadlock = setTimeout(() => assert.fail("Restore defaults and a chat metadata patch deadlocked"), 10_000);
  const [restoredWithRemap] = await Promise.all([
    restoreStockPresetDefaults(db, stock.id),
    chatsStorage.patchMetadata(chosenChat, { raced: true }),
  ]);
  clearTimeout(deadlock);
  const racedMetadata = JSON.parse((await chatsStorage.getById(chosenChat))!.metadata as string);
  assert.deepEqual(racedMetadata.presetChoices, { guidelines: sfw }, "the restore moves the edited text's selection");
  assert.equal(racedMetadata.raced, true, "the racing patch is kept");
  assert.deepEqual(
    restoredWithRemap.choiceRemaps,
    [["guidelines", [["My own SFW text", sfw]]]],
    "the restore answers the moves for the client",
  );
  const unchangedRestore = await call("POST", `/${stock.id}/restore-defaults`);
  assert.equal(unchangedRestore.statusCode, 200, unchangedRestore.body);
  assert.deepEqual(unchangedRestore.json().choiceRemaps, [], "restoring an unedited preset moves nothing");
} finally {
  await app.close();
  await db._fileStore.close();
  rmSync(dir, { recursive: true, force: true });
}

console.info("Stock preset protection regression checks passed.");
