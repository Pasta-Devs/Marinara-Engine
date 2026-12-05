// Saved versions behave the same through both route families (#10015, one door). A version whose stored JSON can't
// be read (the format-12 migration kept such rows as they were) lists as an empty card, can be renamed and deleted,
// and refuses a restore instead of writing an empty card over the current one. A persona card restores through the
// card route the way the persona route always did: a version rebuilt from an old flat persona snapshot overlays only
// the persona's fields, so a greeting the version never held stays.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-version-history-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, { characterCardVersions }, { eq }, { cardFromPersonaSnapshot }] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/db/schema/index.js"),
    import("../../../packages/server/src/db/file-query.js"),
    import("../../../packages/server/src/db/persona-library-migration.js"),
  ]);
  app = await buildApp();
  await app.ready();
  const db = await getDB();

  const inject = (method: string, url: string, payload?: unknown) =>
    app!.inject({ method, url: `/api/characters${url}`, ...(payload === undefined ? {} : { payload }) });
  const ok = async (method: string, url: string, payload?: unknown) => {
    const res = await inject(method, url, payload);
    assert.ok(res.statusCode >= 200 && res.statusCode < 300, `${method} ${url} → ${res.statusCode} ${res.body}`);
    return res.statusCode === 204 ? null : res.json();
  };
  const card = async (id: string) => JSON.parse((await ok("GET", `/${id}`)).data);
  const plantVersion = async (ownerId: string, id: string, data: string, version: string) => {
    await db.insert(characterCardVersions).values({
      id,
      characterId: ownerId,
      data,
      comment: "",
      avatarPath: null,
      version,
      source: "manual",
      reason: "",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
  };

  // ── An unreadable version: listed, renamed by label only, never restored, deleted ──
  const characterId = (await ok("POST", "/", { data: { name: "Card", description: "Now." } })).id as string;
  const personaId = (await ok("POST", "/personas", { name: "Persona", description: "Now." })).id as string;
  for (const [ownerId, label] of [
    [characterId, "character"],
    [personaId, "persona"],
  ] as const) {
    const versionId = `unreadable-${label}`;
    await plantVersion(ownerId, versionId, "{not json", "0.9");
    const listed = (await ok("GET", `/${ownerId}/versions`)) as Array<{ id: string; data: { name: string } }>;
    assert.equal(listed.find((v) => v.id === versionId)?.data.name, "", `${label}: the card route lists it as empty`);

    await ok("PATCH", `/${ownerId}/versions/${versionId}`, { version: "0.9-old" });
    const [row] = await db.select().from(characterCardVersions).where(eq(characterCardVersions.id, versionId));
    assert.equal(row?.version, "0.9-old", `${label}: the label changes`);
    assert.equal(row?.data, "{not json", `${label}: the stored text stays`);
    if (label === "persona") {
      await ok("PATCH", `/personas/${ownerId}/versions/${versionId}`, { version: "0.9-older" });
      const [renamed] = await db.select().from(characterCardVersions).where(eq(characterCardVersions.id, versionId));
      assert.equal(renamed?.version, "0.9-older", "the persona route changes the label");
      assert.equal(renamed?.data, "{not json", "and keeps the stored text, so it stays unrestorable");
    }

    const before = await card(ownerId);
    const viaCard = await inject("POST", `/${ownerId}/versions/${versionId}/restore`);
    assert.equal(viaCard.statusCode, 409, `${label}: the card route refuses to restore it`);
    if (label === "persona") {
      const viaPersona = await inject("POST", `/personas/${ownerId}/versions/${versionId}/restore`);
      assert.equal(viaPersona.statusCode, 409, "the persona route refuses it too");
    }
    assert.deepEqual(await card(ownerId), before, `${label}: the card is untouched`);

    await ok("DELETE", `/${ownerId}/versions/${versionId}`);

    // A card without a string name can't be restored either (restore trims the name).
    await plantVersion(ownerId, `nameless-${label}`, JSON.stringify({ name: null }), "0.8");
    const nameless = await inject("POST", `/${ownerId}/versions/nameless-${label}/restore`);
    assert.equal(nameless.statusCode, 409, `${label}: a version with no name is refused, not a 500`);
    await ok("DELETE", `/${ownerId}/versions/nameless-${label}`);
  }

  // ── A rename changes the label only: the stored card gets no read-time defaults ──
  {
    await plantVersion(characterId, "bare", JSON.stringify({ name: "Bare" }), "0.7");
    await ok("PATCH", `/${characterId}/versions/bare`, { version: "0.7-b" });
    const [row] = await db.select().from(characterCardVersions).where(eq(characterCardVersions.id, "bare"));
    assert.deepEqual(JSON.parse(row!.data), { name: "Bare", character_version: "0.7-b" });
    await ok("DELETE", `/${characterId}/versions/bare`);
  }

  // ── A flat-built persona version restores through the card route without dropping the greeting ──
  {
    await ok("PATCH", `/${personaId}`, { data: { first_mes: "Hello there." } });
    const flatBuilt = cardFromPersonaSnapshot(
      { name: "Persona", description: "Long ago.", personaVersion: "0.5", versioningEnabled: "true" },
      personaId,
      "2026-01-01T00:00:00.000Z",
    );
    await plantVersion(personaId, "flat-built", flatBuilt, "0.5");
    await ok("POST", `/${personaId}/versions/flat-built/restore`);
    const restored = await card(personaId);
    assert.equal(restored.description, "Long ago.", "the persona fields come back");
    assert.equal(restored.first_mes, "Hello there.", "the greeting the version never held stays");
    const after = (await ok("GET", `/${personaId}`)) as { library: string };
    assert.equal(after.library, "persona");
  }

  // ── A character version restores whole, as before ──
  {
    await ok("PATCH", `/${characterId}`, { data: { description: "Later." } });
    const versions = (await ok("GET", `/${characterId}/versions`)) as Array<{ id: string; isCurrent: boolean }>;
    const older = versions.find((v) => !v.isCurrent)!;
    await ok("POST", `/${characterId}/versions/${older.id}/restore`);
    assert.equal((await card(characterId)).description, "Now.");
  }

  console.log("card version history regression passed");
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
