import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { resolveScopedRegexMode } from "../../packages/shared/src/utils/regex-scoping.js";
import { MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY } from "../../packages/shared/src/types/prompt.js";
import { createPromptPresetSchema, updatePromptPresetSchema } from "../../packages/shared/src/schemas/prompt.schema.js";
import { createFileNativeDB } from "../../packages/server/src/db/file-backed-store.js";
import { createPromptsStorage } from "../../packages/server/src/services/storage/prompts.storage.js";
import { importMarinara } from "../../packages/server/src/services/import/marinara.importer.js";
import { promptsRoutes } from "../../packages/server/src/routes/prompts.routes.js";

const requireServer = createRequire(new URL("../../packages/server/package.json", import.meta.url));
const Fastify = requireServer("fastify");
const AdmZip = requireServer("adm-zip");

for (const mode of ["disabled", "exclusive", "chat"] as const) {
  assert.equal(resolveScopedRegexMode(undefined, mode), mode);
  assert.equal(resolveScopedRegexMode(null, mode), mode, "clearing the override restores inheritance");
  for (const override of ["disabled", "exclusive", "chat"] as const) {
    assert.equal(resolveScopedRegexMode(override, mode), override, "explicit chat choices always win");
  }
}
assert.equal(resolveScopedRegexMode(), "disabled", "legacy chats/presets stay opt-in");
assert.equal(resolveScopedRegexMode("invalid", "invalid"), "disabled");
assert.equal(createPromptPresetSchema.parse({ name: "Legacy" }).scopedRegexMode, "disabled");
assert.equal(updatePromptPresetSchema.safeParse({ scopedRegexMode: "invalid" }).success, false);
assert.equal(updatePromptPresetSchema.safeParse({ scopedRegexMode: null }).success, false);

const dir = mkdtempSync(join(tmpdir(), "marinara-preset-regex-"));
process.env.FILE_STORAGE_DIR = dir;
let db = await createFileNativeDB();
try {
  let presets = createPromptsStorage(db);
  const legacy = await presets.create({ name: "Legacy preset" });
  assert.equal(legacy?.scopedRegexMode, "disabled");
  assert.ok(legacy);
  await presets.update(legacy.id, { scopedRegexMode: "chat" });
  await db._fileStore.close();
  db = await createFileNativeDB();
  presets = createPromptsStorage(db);
  const saved = await presets.getById(legacy.id);
  assert.equal(saved?.scopedRegexMode, "chat", "preset mode survives storage restart");
  assert.equal((await presets.duplicate(legacy.id))?.scopedRegexMode, "chat", "duplicates retain the default");
  const imported = await importMarinara(
    {
      type: "marinara_preset",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: { preset: saved, sections: [], groups: [], choiceBlocks: [] },
    },
    db,
  );
  assert.equal(imported.success, true);
  assert.equal((await presets.getById(imported.id!))?.scopedRegexMode, "chat", "native imports retain the default");

  // Export then import keeps the preset's Parameters tab, without token limits (#10510).
  const app = Fastify();
  app.decorate("db", db);
  await app.register(promptsRoutes, { prefix: "/api/prompts" });
  const tuned = (await presets.create({
    name: "Tuned preset",
    parameters: { temperature: 0.7, topK: 40, singleUserMessage: true, stopSequences: ["\nUser:"], maxTokens: 777 },
  }))!;
  const exportResponse = await app.inject({ method: "GET", url: `/api/prompts/${tuned.id}/export` });
  assert.equal(exportResponse.statusCode, 200, exportResponse.body);
  const envelope = exportResponse.json();
  const exportedParameters = envelope.data.preset.parameters;
  assert.equal(exportedParameters?.temperature, 0.7, "single export carries the preset's parameters");
  assert.equal(exportedParameters.topK, 40);
  assert.equal(exportedParameters.singleUserMessage, true);
  assert.deepEqual(exportedParameters.stopSequences, ["\nUser:"]);
  for (const key of ["maxTokens", "maxContext", "useMaxContext"]) assert.equal(key in exportedParameters, false, key);
  assert.equal("systemKey" in envelope.data.preset, false);
  const bulkResponse = await app.inject({
    method: "POST",
    url: "/api/prompts/export-bulk",
    payload: { ids: [tuned.id] },
  });
  assert.equal(bulkResponse.statusCode, 200, bulkResponse.body);
  const [bulkEntry] = new AdmZip(bulkResponse.rawPayload).getEntries();
  assert.deepEqual(
    JSON.parse(bulkEntry.getData().toString("utf8")).config.data.preset.parameters,
    exportedParameters,
    "bulk export carries the same parameters",
  );
  const roundTrip = await importMarinara(envelope, db);
  assert.equal(roundTrip.success, true);
  assert.deepEqual(
    JSON.parse((await presets.getById(roundTrip.id!))!.parameters),
    exportedParameters,
    "importing the export restores its parameters",
  );
  const checked = await importMarinara(
    {
      ...envelope,
      data: {
        ...envelope.data,
        preset: { ...envelope.data.preset, parameters: { ...exportedParameters, temperature: 9, maxTokens: 313 } },
      },
    },
    db,
  );
  const checkedParameters = JSON.parse((await presets.getById(checked.id!))!.parameters);
  assert.equal("temperature" in checkedParameters, false, "out-of-range values are dropped on import");
  assert.equal("maxTokens" in checkedParameters, false, "token limits stay out of imported presets");
  assert.equal(checkedParameters.topK, 40, "valid values survive a bad neighbour");
  await presets.setSystemKey(tuned.id, MARINARA_UNIVERSAL_PRESET_SYSTEM_KEY);
  const stockExport = await app.inject({ method: "GET", url: `/api/prompts/${tuned.id}/export` });
  assert.equal("parameters" in stockExport.json().data.preset, false, "the built-in preset exports no parameters");
  await app.close();
} finally {
  await db._fileStore.close();
  rmSync(dir, { recursive: true, force: true });
}
console.info("Preset regex defaults: inheritance, validation, persistence, duplicate, import and export passed.");
