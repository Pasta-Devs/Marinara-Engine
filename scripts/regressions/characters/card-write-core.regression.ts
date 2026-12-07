// One write rule for every card, whatever its library (#10015, one door). A persona card saved through the card route
// (`PATCH /api/characters/:id`, card `data`) ends up as it would through the persona route (flat fields). Whole
// settings (tracker colours, status bars, ruleset sheets, …) are replaced, not merged into; null clears them. New
// colour values are checked for both libraries the way persona colours always were, without blocking a whole-card
// save of a value stored before the check. A blank version label counts as "1.0". A new avatar drops the old crop.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "marinara-card-write-core-"));
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: { close(): Promise<void>; ready(): Promise<unknown>; inject(options: object): Promise<any> } | null = null;

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const CROP = { srcX: 0.1, srcY: 0.1, srcWidth: 0.5, srcHeight: 0.5 };

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = join(dataDir, "file-storage");
  process.env.MARINARA_FILE_STORAGE_DIR = process.env.FILE_STORAGE_DIR;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const [{ buildApp }, { getDB }, { characters }, { eq }] = await Promise.all([
    import("../../../packages/server/src/app.js"),
    import("../../../packages/server/src/db/connection.js"),
    import("../../../packages/server/src/db/schema/index.js"),
    import("../../../packages/server/src/db/file-query.js"),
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
  const persona = async (id: string) => {
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = await ok("GET", `/personas/${id}`);
    return rest;
  };
  const versionLabels = async (id: string) =>
    ((await ok("GET", `/personas/${id}/versions`)) as Array<{ version: string }>).map((v) => v.version);
  const newPersona = async () =>
    (await ok("POST", "/personas", { name: "Twin", description: "Before.", appearance: "Plain." })).id as string;
  const newCharacter = async (extensions: Record<string, unknown> = {}) =>
    (await ok("POST", "/", { data: { name: "Card", description: "Before.", extensions } })).id as string;

  // ── The same edits through both doors give the same persona ──
  {
    const viaFlat = await newPersona();
    const viaCard = await newPersona();
    const bars = [{ name: "Energy", value: 40, max: 100, color: "#22c55e" }];
    // Overhaul: only a deliberate Save raises the version number, so both edits ask for it.
    await ok("PATCH", `/personas/${viaFlat}`, {
      bumpVersion: true,
      description: "After.",
      phoneticName: "Twin-ee",
      nameColor: "#ff0000",
      personaStats: { enabled: true, bars },
      convoBehavior: { instruction: "Be brief.", insertionStrategy: "constant_after" },
    });
    await ok("PATCH", `/${viaCard}`, {
      bumpVersion: true,
      data: {
        description: "After.",
        extensions: {
          phoneticName: "Twin-ee",
          nameColor: "#ff0000",
          personaStats: { enabled: true, bars },
          convoBehavior: { instruction: "Be brief.", insertionStrategy: "constant_after" },
        },
      },
    });
    assert.deepEqual(await persona(viaCard), await persona(viaFlat), "both doors give the same persona");
    const saved = await card(viaCard);
    assert.equal(saved.description, "After.");
    assert.equal(saved.extensions.phoneticName, "Twin-ee", "and both saved what was asked");
    assert.equal(saved.extensions.nameColor, "#ff0000");
    assert.deepEqual(saved.extensions.personaStats, { enabled: true, bars });
    assert.equal(saved.extensions.convoBehavior?.instruction, "Be brief.");
    assert.equal(saved.extensions.convoBehavior?.insertionStrategy, "constant_after");
    assert.deepEqual(await versionLabels(viaCard), await versionLabels(viaFlat), "and the same version history");
    assert.deepEqual(await versionLabels(viaCard), ["1.1", "1.0"]);

    // Clearing conversation behavior: null on both doors.
    await ok("PATCH", `/personas/${viaFlat}`, { convoBehavior: null });
    await ok("PATCH", `/${viaCard}`, { data: { extensions: { convoBehavior: null } } });
    assert.equal((await card(viaCard)).extensions.convoBehavior, undefined, "null clears conversation behavior");
    assert.deepEqual((await persona(viaCard)).convoBehavior, (await persona(viaFlat)).convoBehavior);
  }

  // ── Whole settings are replaced, not merged into; null clears them ──
  {
    const sheets = { "ruleset-a": { level: 1 }, "ruleset-b": { level: 2 } };
    const id = await newCharacter({ rulesetSheets: sheets, avatarCrop: CROP });
    await ok("PATCH", `/${id}`, { data: { extensions: { rulesetSheets: { "ruleset-a": { level: 3 } } } } });
    assert.deepEqual(
      (await card(id)).extensions.rulesetSheets,
      { "ruleset-a": { level: 3 } },
      "a dropped sheet is gone",
    );
    await ok("PATCH", `/${id}`, { data: { extensions: { rulesetSheets: null } } });
    assert.equal(Object.hasOwn((await card(id)).extensions, "rulesetSheets"), false, "null clears every sheet");

    const personaId = await newPersona();
    await ok("PATCH", `/personas/${personaId}`, { trackerCardColors: { mode: "custom", nameColor: "#00ff00" } });
    await ok("PATCH", `/${personaId}`, { data: { extensions: { trackerCardColors: { mode: "chat" } } } });
    assert.deepEqual((await card(personaId)).extensions.trackerCardColors, { mode: "chat" }, "no stale paint keys");

    await ok("PATCH", `/${id}`, { data: { extensions: { avatarCrop: null } } });
    assert.equal(Object.hasOwn((await card(id)).extensions, "avatarCrop"), false, "null clears the crop");
  }

  // ── Colours are checked for both libraries, only where the request changes them ──
  {
    const id = await newCharacter({ nameColor: "#123456" });
    const refused = await inject("PATCH", `/${id}`, {
      data: { extensions: { nameColor: "url(https://example.com/x)" } },
    });
    assert.equal(refused.statusCode, 400, "an unsafe character colour is refused");
    assert.equal((await card(id)).extensions.nameColor, "#123456", "and nothing is written");
    const badTracker = await inject("PATCH", `/${id}`, {
      data: { extensions: { trackerCardColors: JSON.stringify({ boxColor: "image-set(x)" }) } },
    });
    assert.equal(badTracker.statusCode, 400, "unsafe tracker paint in the card is refused");
    const badCrop = await inject("PATCH", `/${id}`, { data: { extensions: { avatarCrop: { zoom: -1 } } } });
    assert.equal(badCrop.statusCode, 400, "a malformed crop is refused");

    const personaId = await newPersona();
    const personaRefused = await inject("PATCH", `/${personaId}`, {
      data: { extensions: { boxColor: "red; background: url(x)" } },
    });
    assert.equal(personaRefused.statusCode, 400, "the card door refuses it for a persona too");

    // A value stored before the check doesn't block saving the whole card.
    const [row] = await db.select().from(characters).where(eq(characters.id, id));
    const stored = JSON.parse(row!.data);
    stored.extensions.dialogueColor = "url(legacy)";
    await db
      .update(characters)
      .set({ data: JSON.stringify(stored) })
      .where(eq(characters.id, id));
    const whole = await card(id);
    await ok("PATCH", `/${id}`, { data: { ...whole, description: "Saved whole." } });
    assert.equal((await card(id)).description, "Saved whole.");
  }

  // ── A blank version label counts as "1.0" ──
  {
    const id = await newCharacter();
    await ok("PATCH", `/${id}`, { data: { character_version: "" } });
    // Overhaul: a deliberate Save raises the number.
    await ok("PATCH", `/${id}`, { bumpVersion: true, data: { description: "Edited." } });
    assert.equal((await card(id)).character_version, "1.1", "a blank label bumps like 1.0");
    const versions = (await ok("GET", `/${id}/versions`)) as Array<{ version: string; isCurrent: boolean }>;
    assert.equal(versions.find((v) => !v.isCurrent)?.version, "1.0", "and is snapshotted as 1.0");
  }

  // ── Tracker colours by card id: paint or portrait, checked ──
  {
    const id = await newCharacter();
    await ok("PATCH", `/${id}/tracker-card-colors`, { paint: { mode: "custom", nameColor: "#abcdef" } });
    await ok("PATCH", `/${id}/tracker-card-colors`, {
      portrait: { portraitFocusX: 30, portraitFocusY: 60, portraitZoom: 1.5 },
    });
    const colors = JSON.parse((await card(id)).extensions.trackerCardColors);
    assert.equal(colors.nameColor, "#abcdef", "the paint stays");
    assert.deepEqual([colors.portraitFocusX, colors.portraitFocusY, colors.portraitZoom], [30, 60, 1.5]);
    const bad = await inject("PATCH", `/${id}/tracker-card-colors`, { paint: { nameColor: "url(x)" } });
    assert.equal(bad.statusCode, 400, "unsafe tracker paint is refused");
    const both = await inject("PATCH", `/${id}/tracker-card-colors`, { paint: {}, portrait: {} });
    assert.equal(both.statusCode, 400, "paint and portrait together are refused");
  }

  // ── A new avatar drops the old crop, unless the request sets one ──
  {
    const id = await newCharacter({ avatarCrop: CROP });
    await ok("POST", `/${id}/avatar`, { avatar: PNG });
    assert.equal(Object.hasOwn((await card(id)).extensions, "avatarCrop"), false, "upload clears the crop");
    await ok("POST", `/${id}/avatar`, { avatar: PNG, data: { extensions: { avatarCrop: CROP } } });
    assert.deepEqual((await card(id)).extensions.avatarCrop, CROP, "a crop sent with the upload is kept");
    await ok("DELETE", `/${id}/avatar`);
    assert.equal(Object.hasOwn((await card(id)).extensions, "avatarCrop"), false, "removing the avatar clears it");
    // A crop saved on a card without an avatar goes with "remove avatar" too.
    await ok("PATCH", `/${id}`, { data: { extensions: { avatarCrop: CROP } } });
    await ok("DELETE", `/${id}/avatar`);
    assert.equal(Object.hasOwn((await card(id)).extensions, "avatarCrop"), false, "no avatar, no crop");
  }

  // ── The New character window's first picture, framed near the top of a tall picture, is part of creating it ──
  {
    const id = await newCharacter();
    await ok("POST", `/${id}/avatar`, { avatar: PNG, data: { extensions: { avatarCrop: CROP } } });
    assert.deepEqual((await card(id)).extensions.avatarCrop, CROP, "the window's crop is kept with the picture");
    const versions = (await ok("GET", `/${id}/versions`)) as Array<{ isCurrent: boolean }>;
    assert.equal(versions.filter((v) => !v.isCurrent).length, 0, "no history entry for the card's first picture");
  }

  console.log("card write core regression passed");
} finally {
  await app?.close();
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
}
