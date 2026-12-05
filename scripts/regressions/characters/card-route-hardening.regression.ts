// The card route takes and stores exactly what the persona route took and stored (#10321). Since the persona editor
// saves through `PATCH /api/characters/:id` (#10015 D4d-2a), a crafted request there could store a non-string
// `phoneticName`, non-string-array `nameAliases` / `savedStatusOptions`, or tracker numbers the persona route clamps.
// Each write door (create in both libraries, save, avatar upload with card data) refuses the bad types with a 400 that
// names the path, clears on `null` / `""`, stores JSON-text arrays decoded, and stores tracker numbers clamped. A resave
// of an older card whose stored values predate the checks still succeeds and makes no version.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-route-hardening-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: {
  close(): Promise<void>;
  ready(): Promise<unknown>;
  inject(options: object): Promise<any>;
  db: unknown;
} | null = null;

// A 1×1 PNG, for the avatar door.
const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const ext = (extensions: Record<string, unknown>) => ({ data: { extensions } });

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const { buildApp } = await import("../../../packages/server/src/app.js");
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");
  app = (await buildApp()) as unknown as NonNullable<typeof app>;
  await app.ready();
  const storage = createCharactersStorage(app.db as Parameters<typeof createCharactersStorage>[0]);

  const inject = (method: string, url: string, payload?: unknown) =>
    app!.inject({ method, url: `/api/characters${url}`, ...(payload === undefined ? {} : { payload }) });
  const ok = async (method: string, url: string, payload?: unknown) => {
    const res = await inject(method, url, payload);
    assert.ok(res.statusCode >= 200 && res.statusCode < 300, `${method} ${url} → ${res.statusCode} ${res.body}`);
    return res.json();
  };
  const refused = async (method: string, url: string, payload: unknown, pattern: RegExp, label: string) => {
    const res = await inject(method, url, payload);
    assert.equal(res.statusCode, 400, `${label}: ${res.body}`);
    if (pattern.source !== "(?:)") assert.match(res.json().error, pattern, label);
  };
  const extensionsOf = async (id: string) =>
    (JSON.parse((await ok("GET", `/${id}`)).data) as { extensions: Record<string, any> }).extensions;
  const newPersona = async () => (await ok("POST", "/personas", { name: "Pia", description: "Before." })).id as string;
  const newCharacter = async () =>
    (await ok("POST", "/", { data: { name: "Cara", description: "Before." } })).id as string;

  // ── Bad types are refused on a save, in both libraries, as the persona route refuses them ──
  const BAD: Array<[string, Record<string, unknown>, RegExp]> = [
    ["phoneticName a number", { phoneticName: 42 }, /^phoneticName: /u],
    ["phoneticName an object", { phoneticName: { text: "Pee" } }, /^phoneticName: /u],
    ["nameAliases with a number", { nameAliases: ["Bo", 3] }, /^nameAliases\.1: /u],
    ["nameAliases plain text", { nameAliases: "Bo" }, /^nameAliases: /u],
    ["savedStatusOptions an object", { savedStatusOptions: { busy: true } }, /^savedStatusOptions: /u],
    ["savedStatusOptions JSON text with a number", { savedStatusOptions: '["Busy", 1]' }, /^savedStatusOptions\.1: /u],
  ];
  const persona = await newPersona();
  const character = await newCharacter();
  for (const [label, extensions, pattern] of BAD) {
    await refused("PATCH", `/${persona}`, ext(extensions), pattern, `persona save, ${label}`);
    await refused("PATCH", `/${character}`, ext(extensions), pattern, `character save, ${label}`);
    await refused("PATCH", `/personas/${persona}`, extensions, /(?:)/u, `the persona route refuses ${label} too`);
  }
  for (const id of [persona, character]) {
    const stored = await extensionsOf(id);
    for (const key of ["phoneticName", "nameAliases", "savedStatusOptions"]) {
      assert.ok(!stored[key] || typeof stored[key] === "string" || Array.isArray(stored[key]), `${key} unchanged`);
    }
  }

  // ── …on a create, in both libraries, and on the avatar door ──
  await refused(
    "POST",
    "/",
    { data: { name: "New", extensions: { nameAliases: [1] } } },
    /^nameAliases\.0: /u,
    "create",
  );
  await refused(
    "POST",
    "/",
    { library: "persona", data: { name: "New", extensions: { phoneticName: 7 } } },
    /^phoneticName: /u,
    "persona create",
  );
  await refused(
    "POST",
    `/${character}/avatar`,
    { avatar: PNG, data: { extensions: { savedStatusOptions: "busy" } } },
    /^savedStatusOptions: /u,
    "avatar door",
  );

  // ── JSON-text arrays are taken and stored decoded; aliases cleaned ──
  for (const id of [persona, character]) {
    await ok("PATCH", `/${id}`, ext({ nameAliases: '[" Bo ", "bo", "Bee"]', savedStatusOptions: '["Busy"]' }));
    const stored = await extensionsOf(id);
    assert.deepEqual(stored.nameAliases, ["Bo", "Bee"], "aliases decoded and cleaned");
    assert.deepEqual(stored.savedStatusOptions, ["Busy"], "status options decoded");
  }

  // ── null and "" clear the key instead of storing it ──
  for (const id of [persona, character]) {
    await ok("PATCH", `/${id}`, ext({ phoneticName: "Pee-ah", nameAliases: ["Bo"], savedStatusOptions: ["Busy"] }));
    await ok("PATCH", `/${id}`, ext({ phoneticName: null, nameAliases: null, savedStatusOptions: null }));
    let stored = await extensionsOf(id);
    for (const key of ["phoneticName", "nameAliases", "savedStatusOptions"]) {
      assert.equal(Object.hasOwn(stored, key), false, `${key}: null clears`);
    }
    await ok("PATCH", `/${id}`, ext({ nameAliases: ["Bo"], savedStatusOptions: ["Busy"] }));
    await ok("PATCH", `/${id}`, ext({ nameAliases: "", savedStatusOptions: "" }));
    stored = await extensionsOf(id);
    for (const key of ["nameAliases", "savedStatusOptions"]) {
      assert.equal(Object.hasOwn(stored, key), false, `${key}: "" clears`);
    }
  }

  // ── Tracker numbers are clamped as the persona route clamps them ──
  const WILD = {
    mode: "custom",
    nameColor: "#123456",
    tintIntensity: 900,
    glowIntensity: -5,
    contrastIntensity: 33.6,
    nameColorOpacity: 50,
  };
  const CLAMPED = { tintIntensity: 100, glowIntensity: 0, contrastIntensity: 34, nameColorOpacity: 50 };
  const pick = (tracker: Record<string, unknown>) =>
    Object.fromEntries(Object.keys(CLAMPED).map((key) => [key, tracker[key]]));
  {
    const flatTwin = await newPersona();
    const cardTwin = await newPersona();
    await ok("PATCH", `/personas/${flatTwin}`, { trackerCardColors: WILD });
    await ok("PATCH", `/${cardTwin}`, ext({ trackerCardColors: WILD }));
    const viaFlat = (await extensionsOf(flatTwin)).trackerCardColors;
    const viaCard = (await extensionsOf(cardTwin)).trackerCardColors;
    assert.deepEqual(viaCard, viaFlat, "the card route stores the tracker the persona route stores");
    assert.deepEqual(pick(viaCard), CLAMPED, "clamped and rounded");
  }
  {
    // A character keeps its colours as JSON text; string numbers in it are read as the persona route reads them.
    await ok(
      "PATCH",
      `/${character}`,
      ext({ trackerCardColors: JSON.stringify({ mode: "custom", tintIntensity: "250", boxColorOpacity: 12.4 }) }),
    );
    const stored = (await extensionsOf(character)).trackerCardColors;
    assert.equal(typeof stored, "string", "still JSON text");
    assert.deepEqual(JSON.parse(stored), { mode: "custom", tintIntensity: 100, boxColorOpacity: 12 });
  }
  {
    const created = await ok("POST", "/", { data: { name: "New", extensions: { trackerCardColors: WILD } } });
    assert.deepEqual(pick((await extensionsOf(created.id)).trackerCardColors), CLAMPED, "a create clamps");
    const createdPersona = await ok("POST", "/", {
      library: "persona",
      data: { name: "New", extensions: { trackerCardColors: WILD, nameAliases: '["Nu"]' } },
    });
    const stored = await extensionsOf(createdPersona.id);
    assert.deepEqual(pick(stored.trackerCardColors), CLAMPED, "a persona create clamps");
    assert.deepEqual(stored.nameAliases, ["Nu"], "a persona create decodes");
    const cleared = await ok("POST", "/", {
      data: { name: "New", extensions: { phoneticName: null, nameAliases: "", savedStatusOptions: null } },
    });
    const clearedExtensions = await extensionsOf(cleared.id);
    for (const key of ["phoneticName", "nameAliases", "savedStatusOptions"]) {
      assert.equal(Object.hasOwn(clearedExtensions, key), false, `${key}: a create stores no cleared key`);
    }
    await ok("POST", `/${character}/avatar`, { avatar: PNG, data: { extensions: { trackerCardColors: WILD } } });
    assert.deepEqual(pick((await extensionsOf(character)).trackerCardColors), CLAMPED, "the avatar door clamps");
  }

  // ── An older card whose stored values predate the checks: sending them back unchanged is no edit ──
  {
    const id = await newPersona();
    const older = { phoneticName: 42, trackerCardColors: { ...WILD } };
    await storage.update(id, { extensions: older } as never, undefined, { skipVersionSnapshot: true });
    const before = (await ok("GET", `/${id}/versions`)).length;
    const stored = await extensionsOf(id);
    await ok(
      "PATCH",
      `/${id}`,
      ext({ phoneticName: stored.phoneticName, trackerCardColors: stored.trackerCardColors }),
    );
    const after = await extensionsOf(id);
    assert.equal(after.phoneticName, 42, "an unchanged old value is not refused");
    assert.equal(after.trackerCardColors.tintIntensity, 900, "an unchanged old tracker is not rewritten");
    assert.equal((await ok("GET", `/${id}/versions`)).length, before, "and the resave makes no version");
    // An edit next to them still saves.
    await ok("PATCH", `/${id}`, ext({ ...older, appearance: "Tall." }));
    assert.equal((await extensionsOf(id)).appearance, "Tall.");
  }

  console.log("card-route-hardening: ok");
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
