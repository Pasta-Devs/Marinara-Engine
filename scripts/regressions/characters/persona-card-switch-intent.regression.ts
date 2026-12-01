// Intent tests for the persona storage switch to card rows (D2). Written before the change:
// each block states behaviour the switch is meant to bring, so it is expected to FAIL until then.
// The blocks run independently and every failure is collected, so one does not hide another.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-persona-card-switch-intent-"));
const previousDataDir = process.env.DATA_DIR;
const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const previousMarinaraFileStorageDir = process.env.MARINARA_FILE_STORAGE_DIR;

let app: {
  close(): Promise<void>;
  ready(): Promise<unknown>;
  inject(options: Record<string, unknown>): Promise<any>;
} | null = null;

const failures: string[] = [];

async function intent(label: string, run: () => Promise<void>) {
  try {
    await run();
    console.info(`[intent] PASS ${label}`);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.info(`[intent] FAIL ${label}: ${message}`);
    failures.push(`${label}: ${message}`);
  }
}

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
    { createCharactersStorage },
    { resolveChatUserIdentity },
    { createCapabilityResourceHost },
  ] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/services/storage/characters.storage.js"),
    import("../../../packages/server/src/services/chat-user-identity.js"),
    import("../../../packages/server/src/services/capability-packages/capability-resources.service.js"),
  ]);

  app = await buildApp();
  await app.ready();
  const db = await getDB();

  async function requestJson(method: string, url: string, payload?: unknown): Promise<any> {
    const response = await app!.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    assert.equal(response.statusCode, 200, `${method} ${url}: ${response.body}`);
    return response.json();
  }

  // Setup runs outside the intent blocks: a failure here is a broken test, not an unmet intent.
  const persona = await requestJson("POST", "/api/characters/personas", {
    name: "Intent Persona",
    comment: "Intent comment",
    description: "Intent description",
    backstory: "Intent backstory",
    appearance: "Intent appearance",
    tags: ["a", "b"],
  });
  const personaId = persona.id as string;
  assert.deepEqual(persona.tags, ["a", "b"], "setup: the REST API already decodes the tags");
  const chat = await requestJson("POST", "/api/chats", {
    name: "Intent chat",
    mode: "conversation",
    personaId,
  });
  const charactersStorage = createCharactersStorage(db);

  // ── (a) Chat user identity carries the persona's tags ──
  // Today the storage row holds `tags` as a JSON string, so `Array.isArray(persona.tags)` is false
  // and the identity gets [].

  await intent("(a1) chat user identity tags, persona resolved from the list (no chat id)", async () => {
    const identity = await resolveChatUserIdentity(charactersStorage, { mode: "conversation", personaId });
    assert.equal(identity?.id, personaId);
    assert.equal(identity?.source, "persona");
    assert.deepEqual(identity?.tags, ["a", "b"], "the identity must carry the persona's tags");
  });

  await intent("(a2) chat user identity tags, persona read for a chat (chat id)", async () => {
    const identity = await resolveChatUserIdentity(charactersStorage, {
      id: chat.id as string,
      mode: "conversation",
      personaId,
    });
    assert.equal(identity?.id, personaId);
    assert.equal(identity?.source, "persona");
    assert.deepEqual(identity?.tags, ["a", "b"], "the identity must carry the persona's tags");
  });

  // ── (b) Capability resources return personas as card records ──
  // Personas should come back like character records, with the card in `data` (asserted here as a
  // decoded object; the character records of this host carry it as a JSON string):
  // { id, data: <CharacterData card>, comment, avatarPath, isActive, createdAt, updatedAt }.
  // Today `data` is the whole flat storage row. The host has no `getPersona`; `listPersonas([id])`
  // is its by-id read.

  function assertPersonaCardRecord(record: Record<string, unknown> | undefined, label: string) {
    assert.ok(record, `${label}: the persona is returned`);
    assert.equal(record.id, personaId);
    const card = record.data as Record<string, any>;
    assert.equal(
      card !== null && typeof card === "object" && !Array.isArray(card),
      true,
      `${label}: data is an object`,
    );
    assert.equal(card.name, "Intent Persona");
    assert.equal(card.description, "Intent description");
    assert.deepEqual(card.tags, ["a", "b"], `${label}: card tags are a decoded array`);
    assert.equal(
      card.extensions !== null && typeof card.extensions === "object",
      true,
      `${label}: data is a CharacterData card with an extensions bag`,
    );
    assert.equal(card.extensions.backstory, "Intent backstory");
    assert.equal(card.extensions.appearance, "Intent appearance");
    assert.equal("backstory" in card, false, `${label}: the card has no flat persona columns`);
    // Packages that still read the flat row (Quartermaster 0.1.34) find the portrait at data.avatarPath.
    assert.equal(card.avatarPath, record.avatarPath, `${label}: data.avatarPath mirrors the record`);
    assert.equal(record.isActive, "false", `${label}: isActive is the stored text flag`);
    assert.deepEqual(
      Object.keys(record).sort(),
      ["avatarPath", "comment", "createdAt", "data", "id", "isActive", "updatedAt"],
      `${label}: record metadata sits beside the card, not inside it`,
    );
    assert.equal(record.comment, "Intent comment");
    assert.equal(record.avatarPath, null);
    assert.equal(record.createdAt, persona.createdAt);
    assert.equal(record.updatedAt, persona.updatedAt);
  }

  const resources = createCapabilityResourceHost(db);

  await intent("(b1) capability listPersonas() returns card records", async () => {
    const records = (await resources.listPersonas()) as unknown as Array<Record<string, unknown>>;
    assertPersonaCardRecord(
      records.find((record) => record.id === personaId),
      "listPersonas()",
    );
  });

  await intent("(b3) capability createPersona keeps avatarPath beside the card", async () => {
    const created = (await resources.createPersona!({
      name: "Package Persona",
      description: "Made by a package",
      avatarPath: "/api/avatars/package.png",
    })) as unknown as Record<string, any>;
    assert.equal(created.avatarPath, "/api/avatars/package.png");
    assert.equal(created.data.name, "Package Persona");
    assert.equal(created.data.avatarPath, "/api/avatars/package.png");
    const [found] = (await resources.listPersonas([created.id])) as unknown as Array<Record<string, any>>;
    assert.equal(found?.avatarPath, "/api/avatars/package.png");
    assert.equal(found?.data.avatarPath, "/api/avatars/package.png");
  });

  await intent("(b2) capability listPersonas([id]) returns the card record", async () => {
    const records = (await resources.listPersonas([personaId])) as unknown as Array<Record<string, unknown>>;
    assert.equal(records.length, 1);
    assertPersonaCardRecord(records[0], "listPersonas([id])");
  });

  // ── (c) A duplicate keeps card extensions the persona editor does not own ──
  // Before the switch a save rebuilt the card from the flat row, so a tool's extension was lost.
  await intent("(c) duplicatePersona keeps foreign card extensions", async () => {
    await charactersStorage.updatePersona(personaId, { data: { extensions: { otherTool: { keep: 1 } } } });
    const copy = (await charactersStorage.duplicatePersona(personaId)) as Record<string, any> | null;
    assert.ok(copy, "the duplicate is created");
    assert.notEqual(copy.id, personaId);
    assert.deepEqual(copy.data.extensions.otherTool, { keep: 1 }, "the foreign extension survives");
    assert.equal(copy.data.extensions.backstory, "Intent backstory");
    assert.equal(copy.data.name, "Intent Persona (Copy)");
  });
} finally {
  await app?.close();
  for (const [key, previous] of [
    ["DATA_DIR", previousDataDir],
    ["FILE_STORAGE_DIR", previousFileStorageDir],
    ["MARINARA_FILE_STORAGE_DIR", previousMarinaraFileStorageDir],
  ] as const) {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  }
  rmSync(dataDir, { recursive: true, force: true });
}

if (failures.length > 0) {
  throw new Error(`${failures.length} persona card switch intent(s) not met:\n- ${failures.join("\n- ")}`);
}

console.info("Persona card switch intent regression passed.");
