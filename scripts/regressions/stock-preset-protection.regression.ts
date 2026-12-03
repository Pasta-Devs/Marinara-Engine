import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seedDefaultPreset } from "../../packages/server/src/db/seed.js";
import { createFileNativeDB } from "../../packages/server/src/db/file-backed-store.js";
import { chatPresets } from "../../packages/server/src/db/schema/index.js";
import { createAppSettingsStorage } from "../../packages/server/src/services/storage/app-settings.storage.js";
import { createChatPresetsStorage } from "../../packages/server/src/services/storage/chat-presets.storage.js";
import { createChatsStorage } from "../../packages/server/src/services/storage/chats.storage.js";
import { createPromptsStorage } from "../../packages/server/src/services/storage/prompts.storage.js";
import { isStockMarinaraUniversalPreset } from "../../packages/shared/src/types/prompt.js";

const dir = mkdtempSync(join(tmpdir(), "marinara-stock-preset-"));
process.env.FILE_STORAGE_DIR = dir;
const db = await createFileNativeDB();

try {
  const storage = createPromptsStorage(db);
  const appSettings = createAppSettingsStorage(db);
  await seedDefaultPreset(db);
  const original = (await storage.list()).find(isStockMarinaraUniversalPreset);
  assert.ok(original, "a fresh profile receives the stock Marinara universal preset");

  await storage.setSystemKey(original.id, "");
  await seedDefaultPreset(db);
  assert.equal(
    (await storage.list()).find(isStockMarinaraUniversalPreset)?.id,
    original.id,
    "snapshot evidence migrates a genuine legacy stock preset to the reserved identity",
  );

  await storage.update(original.id, { name: "Default" });
  await appSettings.remove("seed:marinara-universal-preset:snapshot-sha256");
  await appSettings.set("seed:marinara-universal-preset:sha256", "outdated-seed-hash");
  await seedDefaultPreset(db);
  assert.equal(
    (await storage.getById(original.id))?.name,
    "Marinara's Universal Preset",
    "legacy display names are normalized before no-snapshot reconciliation returns",
  );

  const originalDescription = original.description;
  await storage.update(original.id, { description: "My customized universal preset" });
  await seedDefaultPreset(db);

  const afterCustomization = await storage.list();
  const restored = afterCustomization.find(isStockMarinaraUniversalPreset);
  const editableCopy = afterCustomization.find((preset) => preset.name === "Marinara's Universal Preset (Copy)");
  assert.equal(restored?.description, originalDescription, "startup restores the bundled stock preset contents");
  assert.equal(
    editableCopy?.description,
    "My customized universal preset",
    "startup preserves attempted stock edits in an editable copy",
  );
  assert.equal(editableCopy?.systemKey, "", "editable copies do not inherit the reserved stock identity");

  assert.ok(restored && editableCopy, "both the restored stock preset and editable copy exist");
  await storage.update(editableCopy.id, { name: restored.name });
  await storage.setDefault(editableCopy.id);
  const protectedCopy = await storage.setSystemKey(editableCopy.id, restored.systemKey);
  assert.ok(protectedCopy);
  const copySections = await storage.listSections(editableCopy.id);
  await seedDefaultPreset(db);
  assert.deepEqual(
    (await storage.list()).filter(isStockMarinaraUniversalPreset).map((preset) => preset.id),
    [restored.id],
    "startup keeps the verified stock row even when a protected copy is newer and chosen as the default",
  );
  assert.deepEqual(
    await storage.getById(editableCopy.id),
    { ...protectedCopy, systemKey: "" },
    "startup removes only the extra protection flag",
  );
  assert.deepEqual(await storage.listSections(editableCopy.id), copySections, "the copy keeps its sections and IDs");
  await seedDefaultPreset(db);
  assert.equal((await storage.getById(editableCopy.id))?.systemKey, "", "subsequent startups leave the copy editable");

  const matchingUserPreset = await storage.create(
    {
      name: "Marinara's Universal Preset",
      author: "Marinara",
      description: "User-owned matching preset",
    },
    { createdAt: "2026-03-04T14:46:18.499Z", updatedAt: "2026-03-04T14:46:18.499Z" },
  );
  assert.ok(matchingUserPreset, "the matching-name user preset fixture is created");
  await storage.setDefault(editableCopy.id);
  await storage.remove(restored.id);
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
    afterDeletion.find((preset) => preset.id === editableCopy.id)?.isDefault,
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
} finally {
  await db._fileStore.close();
  rmSync(dir, { recursive: true, force: true });
}

console.info("Stock preset protection regression checks passed.");
