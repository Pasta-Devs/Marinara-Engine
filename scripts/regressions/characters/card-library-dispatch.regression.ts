// The card routes create, duplicate and export a card in its own library (#10015, one door). `POST /` with
// `library: "persona"` makes the persona `POST /personas` would; duplicating or exporting a persona card through the
// card routes gives what the persona routes give, so an export imports back as a persona. A bulk export of personas
// only is named like the persona route's; a mixed one like a character batch.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-library-dispatch-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const { buildApp } = await import("../../../packages/server/src/app.js");
  app = await buildApp();
  await app.ready();

  const send = (method: string, url: string, payload?: unknown) =>
    app!.inject({ method, url: `/api/characters${url}`, ...(payload === undefined ? {} : { payload }) });
  const ok = async (method: string, url: string, payload?: unknown) => {
    const res = await send(method, url, payload);
    assert.ok(res.statusCode >= 200 && res.statusCode < 300, `${method} ${url} → ${res.statusCode} ${res.body}`);
    return res;
  };
  const json = async (method: string, url: string, payload?: unknown) => (await ok(method, url, payload)).json();
  const persona = async (id: string) => {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = await json("GET", `/personas/${id}`);
    return rest;
  };
  const versionLabels = async (id: string) =>
    ((await json("GET", `/personas/${id}/versions`)) as Array<{ version: string }>).map((v) => v.version);
  const disposition = (res: { headers: Record<string, unknown> }) => String(res.headers["content-disposition"]);

  // ── Create ──
  const viaPersona = (await json("POST", "/personas", { name: "Pia", description: "Quiet." })).id as string;
  const created = await json("POST", "/", { library: "persona", data: { name: "Pia", description: "Quiet." } });
  assert.equal(created.library, "persona", "the card route answers with the card row");
  const viaCard = created.id as string;
  assert.deepEqual(await persona(viaCard), await persona(viaPersona), "the same persona as POST /personas makes");
  assert.deepEqual(await versionLabels(viaCard), await versionLabels(viaPersona));
  const listed = (await json("GET", "/personas/list")) as Array<{ id: string }>;
  assert.ok(
    listed.some((row) => row.id === viaCard),
    "it is filed with the personas",
  );

  const character = await json("POST", "/", { data: { name: "Bo" } });
  assert.equal(character.library, "character", "without a library, a character as before");
  assert.equal((await send("POST", "/", { library: "lorebook", data: { name: "X" } })).statusCode, 400);
  assert.equal((await send("POST", "/", { library: null, data: { name: "X" } })).statusCode, 400, "null is no library");
  const unsafe = await send("POST", "/", { data: { name: "X", extensions: { nameColor: "url(https://x)" } } });
  assert.equal(unsafe.statusCode, 400, "colours are checked on create too");

  // ── Duplicate ──
  const copyViaCard = await json("POST", `/${viaCard}/duplicate`);
  assert.equal(copyViaCard.library, "persona", "a persona card's copy stays a persona");
  const copyViaPersona = (await json("POST", `/personas/${viaPersona}/duplicate`)).id as string;
  assert.deepEqual(await persona(copyViaCard.id), await persona(copyViaPersona));
  assert.equal((await persona(copyViaCard.id)).name, "Pia (Copy)");
  assert.equal((await json("POST", `/${character.id}/duplicate`)).library, "character");

  // ── Export ──
  for (const format of ["compatible", "native"] as const) {
    const cardExport = await ok("GET", `/${viaCard}/export?format=${format}`);
    const personaExport = await ok("GET", `/personas/${viaCard}/export?format=${format}`);
    assert.equal(disposition(cardExport), disposition(personaExport), `${format}: the persona file name`);
    const stamp = (body: string) => body.replace(/"exportedAt":"[^"]*"/, "");
    assert.equal(stamp(cardExport.body), stamp(personaExport.body), `${format}: the persona export`);
  }
  const characterExport = await ok("GET", `/${character.id}/export?format=compatible`);
  assert.match(disposition(characterExport), /Bo\.json/);

  const onlyPersonas = await ok("POST", "/export-bulk", { ids: [viaCard, viaPersona] });
  assert.match(disposition(onlyPersonas), /marinara-personas\.zip/, "personas only: named like the persona route's");
  const mixed = await ok("POST", "/export-bulk", { ids: [viaCard, character.id], format: "compatible" });
  assert.match(disposition(mixed), /compatible-characters\.zip/, "a mixed batch: named like a character batch");
  assert.ok(mixed.rawPayload.includes(Buffer.from("Pia.json")), "the persona file keeps its persona name");
  assert.ok(mixed.rawPayload.includes(Buffer.from("Bo.json")));

  console.log("card library dispatch regression passed");
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
