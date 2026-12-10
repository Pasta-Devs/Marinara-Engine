import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// #10500: a built-in Agent's description and author come from its package manifest, never from the saved row.
const dataDir = mkdtempSync(join(tmpdir(), "marinara-builtin-agent-fields-"));
process.env.DATA_DIR = dataDir;
process.env.FILE_STORAGE_DIR = join(dataDir, "storage");
const { getDB, closeDB } = await import("../../../packages/server/src/db/connection.js");
const { agentConfigs } = await import("../../../packages/server/src/db/schema/index.js");
const { createAgentsStorage } = await import("../../../packages/server/src/services/storage/agents.storage.js");
const { replaceBuiltInAgentDefinitions, parseAgentSettingsRecord } =
  await import("../../../packages/shared/dist/index.js");

const manifest = {
  id: "persona-stats",
  name: "Persona Stats",
  description: "Tracks your persona's status bars, pools and outfit.",
  author: "Pasta Devs",
  phase: "post_processing" as const,
  enabledByDefault: false,
  category: "tracker" as const,
  defaultTools: [],
  defaultPromptTemplate: "Return JSON.",
};

try {
  replaceBuiltInAgentDefinitions([manifest]);
  const db = await getDB();
  const storage = createAgentsStorage(db);

  // A row saved by an older package version (or edited by hand) still carries its own text.
  const created = await storage.create({
    type: "persona-stats",
    name: "Persona Stats",
    description: "Satiety, Energy, Hygiene... old text",
    phase: "post_processing",
    promptTemplate: "",
    settings: { author: "Someone else", contextSize: 7 },
  });
  assert.ok(created);
  assert.equal(created.description, manifest.description, "create keeps the manifest description");
  assert.equal(parseAgentSettingsRecord(created.settings).author, manifest.author, "create stores the manifest author");

  await storage.update(created.id, { description: "", settings: { author: "Me", contextSize: 9 } });
  const raw = (await db.select().from(agentConfigs))[0]!;
  assert.equal(raw.description, manifest.description, "update ignores a built-in's description");
  const rawSettings = parseAgentSettingsRecord(raw.settings);
  assert.equal(rawSettings.author, manifest.author, "update stores the manifest author");
  assert.equal(rawSettings.contextSize, 9, "other settings still save");

  // A stale stored description is overlaid on every read, so a package update reaches existing installs.
  await db
    .update(agentConfigs)
    .set({ description: "stale", settings: JSON.stringify({ author: "Typed by hand", contextSize: 9 }) });
  const healed = await storage.getById(created.id);
  assert.equal(healed?.description, manifest.description);
  assert.equal(parseAgentSettingsRecord(healed?.settings).author, manifest.author, "reads heal a stored author");
  assert.equal(parseAgentSettingsRecord(healed?.settings).contextSize, 9, "reads keep the other settings");
  assert.equal((await storage.getByType("persona-stats"))?.description, manifest.description);
  assert.equal((await storage.list()).find((row) => row.id === created.id)?.description, manifest.description);

  // Custom Agents keep both fields editable.
  const custom = await storage.create({
    type: "my-dungeon-core",
    name: "Dungeon Core",
    description: "My notes",
    phase: "post_processing",
    promptTemplate: "",
    settings: { author: "Ylli" },
  });
  assert.ok(custom);
  await storage.update(custom.id, { description: "Changed", settings: { author: "Still me" } });
  const customRow = await storage.getById(custom.id);
  assert.equal(customRow?.description, "Changed");
  assert.equal(parseAgentSettingsRecord(customRow?.settings).author, "Still me");
} finally {
  replaceBuiltInAgentDefinitions([]);
  await closeDB();
  rmSync(dataDir, { recursive: true, force: true });
}

console.log("builtin-agent-manifest-fields regression passed");
