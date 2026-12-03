// Restoring a saved persona version (#10015, D4a). Persona versions are stored as whole cards since storage
// format 12. A version that holds more than the persona's flat fields restores the whole card, card-only
// fields included. A version that is exactly the card rebuilt from its flat fields (every version migrated
// from format 11) keeps the current card's card-only fields, as the format-11 restore did.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-persona-version-full-card-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, { characters, characterCardVersions }, { eq }, { cardFromPersonaSnapshot }] =
    await Promise.all([
      import("../../../packages/server/src/app.js"),
      import("../../../packages/server/src/db/connection.js"),
      import("../../../packages/server/src/db/schema/index.js"),
      import("../../../packages/server/src/db/file-query.js"),
      import("../../../packages/server/src/db/persona-library-migration.js"),
    ]);
  app = await buildApp();
  await app.ready();
  const db = await getDB();

  async function call(method: string, url: string, payload?: unknown) {
    const response = await app!.inject({ method, url, payload });
    assert.ok(response.statusCode < 300, `${method} ${url}: ${response.statusCode} ${response.body}`);
    return response.json();
  }
  async function card(id: string) {
    const [row] = await db.select().from(characters).where(eq(characters.id, id));
    return JSON.parse(row!.data) as Record<string, unknown>;
  }
  /** Change card-only fields straight on the stored card, as Mari's card actions can. */
  async function setCardOnly(id: string, fields: Record<string, unknown>) {
    await db
      .update(characters)
      .set({ data: JSON.stringify({ ...(await card(id)), ...fields }) })
      .where(eq(characters.id, id));
  }
  async function savedVersions(id: string) {
    const versions = (await call("GET", `/api/characters/personas/${id}/versions`)) as Array<{
      id: string;
      isCurrent: boolean;
    }>;
    return versions.filter((version) => !version.isCurrent);
  }

  // 1. A version holding card-only data restores it whole.
  {
    const persona = await call("POST", "/api/characters/personas", { name: "Lantern", description: "v1" });
    await setCardOnly(persona.id, { first_mes: "Hello from v1", alternate_greetings: ["Hi v1"] });
    await call("PATCH", `/api/characters/personas/${persona.id}`, { description: "v2" });
    await setCardOnly(persona.id, { first_mes: "Hello from v2", alternate_greetings: [] });
    const [v1] = await savedVersions(persona.id);
    const restored = await call("POST", `/api/characters/personas/${persona.id}/versions/${v1!.id}/restore`);
    assert.equal(restored.description, "v1", "the flat fields come back");
    const after = await card(persona.id);
    assert.equal(after.first_mes, "Hello from v1", "the card-only greeting comes back too");
    assert.deepEqual(after.alternate_greetings, ["Hi v1"]);
    const backups = (await savedVersions(persona.id)).length;
    assert.equal(backups, 2, "the replaced card was saved first");
  }

  // 2. A version that is only its flat fields (migrated from format 11) keeps the current card-only fields.
  {
    const persona = await call("POST", "/api/characters/personas", { name: "Migrated", description: "now" });
    const versionId = "persona-version-migrated-shape";
    const createdAt = "2026-10-01T00:00:00.000Z";
    await db.insert(characterCardVersions).values({
      id: versionId,
      characterId: persona.id,
      data: cardFromPersonaSnapshot(
        { name: "Migrated", description: "then", personaVersion: "1.0" },
        persona.id,
        createdAt,
      ),
      comment: "",
      avatarPath: null,
      version: "1.0",
      source: "manual",
      reason: "",
      createdAt,
    });
    await setCardOnly(persona.id, { first_mes: "Keep me" });
    const restored = await call("POST", `/api/characters/personas/${persona.id}/versions/${versionId}/restore`);
    assert.equal(restored.description, "then");
    assert.equal((await card(persona.id)).first_mes, "Keep me", "a flat-only version never blanks card-only fields");
  }

  // 3. Same flat fields but different card-only fields: the restore still saves the current card first.
  {
    const persona = await call("POST", "/api/characters/personas", { name: "Twin", description: "same" });
    await setCardOnly(persona.id, { first_mes: "Old greeting" });
    await call("PATCH", `/api/characters/personas/${persona.id}`, { description: "other" });
    await call("PATCH", `/api/characters/personas/${persona.id}`, { description: "same" });
    await setCardOnly(persona.id, { first_mes: "New greeting" });
    const versions = await savedVersions(persona.id);
    const before = versions.length;
    // The oldest saved version: description "same" with the old greeting, the flat fields of the current card.
    await call("POST", `/api/characters/personas/${persona.id}/versions/${versions[versions.length - 1]!.id}/restore`);
    assert.equal((await card(persona.id)).first_mes, "Old greeting");
    assert.equal((await savedVersions(persona.id)).length, before + 1, "the newer greeting was saved before");
  }

  console.info("Persona version full-card regression passed.");
} finally {
  try {
    await app?.close();
  } finally {
    for (const [key, previous] of previousEnv) {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    }
    rmSync(dataDir, { recursive: true, force: true });
  }
}
