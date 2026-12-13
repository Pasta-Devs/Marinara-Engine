// Storage format 12 (#10015): personas move from their own tables into the character tables. Starts
// from the exact files a format-11 install wrote (fixtures/storage-format-11-personas.ts) and checks
// that the persona API answers byte-for-byte as it did on format 11, that a true id collision blocks
// the start before anything is written, that a half-finished merge resumes, that profiles keep the
// format-11 persona tables both ways, and that a card can move between the libraries.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  FORMAT_11_GOLDEN,
  FORMAT_11_IDS,
  FORMAT_11_MEDIA_FILES,
  FORMAT_11_STORAGE_FILES,
} from "../fixtures/storage-format-11-personas.js";

type Json = Record<string, any>;

const dataDir = mkdtempSync(join(tmpdir(), "marinara-persona-library-"));
const storageDir = join(dataDir, "file-storage");
const scratchRoots: string[] = [];
const envKeys = ["DATA_DIR", "FILE_STORAGE_DIR", "MARINARA_FILE_STORAGE_DIR", "NODE_ENV", "MARINARA_LITE"] as const;
const previousEnv = envKeys.map((key) => [key, process.env[key]] as const);
let app: {
  db: any;
  close(): Promise<void>;
  ready(): Promise<unknown>;
  inject(options: Record<string, unknown>): Promise<any>;
} | null = null;

function writeFormat11(root: string, withMedia: string | null) {
  for (const [relative, content] of Object.entries(FORMAT_11_STORAGE_FILES)) {
    const path = join(root, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  if (!withMedia) return;
  for (const [relative, base64] of Object.entries(FORMAT_11_MEDIA_FILES)) {
    const path = join(withMedia, relative);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, Buffer.from(base64, "base64"));
  }
}

function scratchStorage() {
  const root = mkdtempSync(join(tmpdir(), "marinara-persona-library-case-"));
  scratchRoots.push(root);
  writeFormat11(root, null);
  return root;
}

const manifestVersion = (root: string) => JSON.parse(readFileSync(join(root, "manifest.json"), "utf8")).version;
const markerPath = (root: string) => join(root, "persona-library-merge.done");

/** Exports carry the time they were made; the golden replaced it. */
function stripExportedAt(value: any) {
  const copy = JSON.parse(JSON.stringify(value));
  if (copy.exportedAt) copy.exportedAt = "<exportedAt>";
  if (copy.extensions?.marinara?.exportedAt) copy.extensions.marinara.exportedAt = "<exportedAt>";
  return copy;
}

try {
  process.env.DATA_DIR = dataDir;
  process.env.FILE_STORAGE_DIR = storageDir;
  process.env.MARINARA_FILE_STORAGE_DIR = storageDir;
  process.env.NODE_ENV = "test";
  process.env.MARINARA_LITE = "true";

  const { createFileNativeDB, encodeShardKey } = await import("../../../packages/server/src/db/file-backed-store.js");
  const { StorageMigrationCollisionError } =
    await import("../../../packages/server/src/db/persona-library-migration.js");
  const { storageBlockedReason } = await import("../../../packages/server/src/platform/storage-blocked-server.js");
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");

  const shardFile = (root: string, table: string, id: string) =>
    join(root, "tables", table, `${encodeShardKey(id)}.json`);

  async function boot(root: string) {
    process.env.FILE_STORAGE_DIR = root;
    process.env.MARINARA_FILE_STORAGE_DIR = root;
    try {
      const db = await createFileNativeDB();
      await db._fileStore.close();
    } finally {
      process.env.FILE_STORAGE_DIR = storageDir;
      process.env.MARINARA_FILE_STORAGE_DIR = storageDir;
    }
  }

  // 1. A persona whose id a character already uses blocks the start, names both cards, and writes nothing.
  {
    const root = scratchStorage();
    const characterShard = shardFile(root, "characters", FORMAT_11_IDS.character);
    const [character] = JSON.parse(readFileSync(characterShard, "utf8")) as Json[];
    const clash = { ...character, id: FORMAT_11_IDS.rich };
    writeFileSync(shardFile(root, "characters", FORMAT_11_IDS.rich), JSON.stringify([clash]));
    const personaShard = readFileSync(shardFile(root, "personas", FORMAT_11_IDS.rich));

    let caught: unknown = null;
    try {
      await boot(root);
    } catch (error) {
      caught = error;
    }
    assert.ok(caught instanceof StorageMigrationCollisionError, `a collision stops the start: ${String(caught)}`);
    const reason = storageBlockedReason(caught) as Json | null;
    assert.equal(reason?.error, "storage-migration-id-collision", "the blocked page explains the collision");
    assert.equal(reason?.id, FORMAT_11_IDS.rich);
    assert.equal(reason?.personaName, "Aria Vale", "the blocked page names the persona");
    assert.equal(typeof reason?.characterName, "string", "the blocked page names the character");
    assert.equal(manifestVersion(root), 11, "nothing raised the manifest");
    assert.equal(existsSync(markerPath(root)), false, "no merge marker");
    assert.ok(
      readFileSync(shardFile(root, "personas", FORMAT_11_IDS.rich)).equals(personaShard),
      "the persona table is untouched",
    );
  }

  // 2. A merge stopped after some rows reached the character tables resumes: a destination row that is
  //    the same moved persona is not a collision.
  {
    const finished = scratchStorage();
    await boot(finished);
    const movedRow = readFileSync(shardFile(finished, "characters", FORMAT_11_IDS.rich));
    const root = scratchStorage();
    writeFileSync(shardFile(root, "characters", FORMAT_11_IDS.rich), movedRow);
    await boot(root);
    assert.equal(manifestVersion(root), 13, "the resumed merge finishes on the current format 13");
    assert.ok(existsSync(markerPath(root)), "and records its marker");
    process.env.FILE_STORAGE_DIR = root;
    const db = await createFileNativeDB();
    const personas = await createCharactersStorage(db).listPersonas();
    await db._fileStore.close();
    process.env.FILE_STORAGE_DIR = storageDir;
    assert.deepEqual(
      personas.map((persona: Json) => persona.id).sort(),
      [FORMAT_11_IDS.minimal, FORMAT_11_IDS.rich].sort(),
      "both personas, once each",
    );
  }

  // 3. The real install: format-11 files and media, then the app on top.
  writeFormat11(storageDir, dataDir);
  const { buildApp } = await import("../../../packages/server/src/app.js");
  app = (await buildApp()) as unknown as typeof app;
  await app!.ready();

  async function requestJson(method: string, url: string, payload?: unknown, status = 200) {
    const response = await app!.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    assert.equal(response.statusCode, status, `${method} ${url}: ${response.body}`);
    return response.json();
  }

  assert.equal(manifestVersion(storageDir), 13, "the install is on the current format 13");
  assert.ok(existsSync(markerPath(storageDir)), "the merge marker exists");
  for (const table of ["personas", "persona_card_versions", "persona_groups", "persona_images"]) {
    assert.ok(existsSync(join(storageDir, "tables", `${table}.pre-v12`)), `${table} is kept as ${table}.pre-v12`);
    assert.equal(existsSync(join(storageDir, "tables", table)), false, `${table} is no longer live`);
  }
  for (const id of [FORMAT_11_IDS.rich, FORMAT_11_IDS.minimal]) {
    const [row] = JSON.parse(readFileSync(shardFile(storageDir, "characters", id), "utf8")) as Json[];
    assert.equal(row.library, "persona", `${id} is filed in the persona library`);
  }

  // The native file keeps the persona under `data`; the compatible file is the persona itself.
  function wardrobeAsObject(row: Json): Json {
    return typeof row.wardrobe === "string" ? { ...row, wardrobe: JSON.parse(row.wardrobe) } : row;
  }
  function withoutNullDeletedAt(answer: unknown): unknown {
    if (Array.isArray(answer)) return answer.map(withoutNullDeletedAt);
    if (!answer || typeof answer !== "object") return answer;
    return Object.fromEntries(
      Object.entries(answer as Json)
        .filter(([key, value]) => !(key === "deletedAt" && value === null))
        .map(([key, value]) => [key, withoutNullDeletedAt(value)]),
    );
  }
  function withGroupParent(answer: unknown): unknown {
    return Array.isArray(answer) ? answer.map(withGroupParent) : { ...(answer as Json), parentId: null };
  }
  function exportedWardrobeAsObject(file: Json): Json {
    const withData = file.data && typeof file.data === "object" ? { ...file, data: wardrobeAsObject(file.data) } : file;
    return wardrobeAsObject(withData);
  }

  // 4. Every persona answer is what format 11 gave.
  for (const [key, expected] of Object.entries(FORMAT_11_GOLDEN)) {
    const [, path] = key.split(" ");
    const url = path.startsWith("/characters") ? `/api${path}` : `/api/characters${path}`;
    const actual = await requestJson("GET", url);
    // ui/kolacheee: a folder also carries its icon colour and cover picture (null in this upstream fixture).
    const withFolderLook = (group: Json) => ({ ...group, color: group.color ?? null, cover: group.cover ?? null });
    const expectedHere = path.startsWith("/persona-groups")
      ? Array.isArray(expected)
        ? (expected as Json[]).map(withFolderLook)
        : withFolderLook(expected as Json)
      : expected;
    // One deliberate change since format 11 (#10239): a persona file carries its wardrobe as an object, like a
    // character card, so its pictures can travel with it. Format 11 leaked the storage column's JSON string.
    // And one since #10402: persona groups nest, so a group answers with its parent (null at the top level).
    const want = path.includes("/export")
      ? exportedWardrobeAsObject(expectedHere)
      : path.startsWith("/persona-groups")
        ? withGroupParent(expectedHere)
        : expectedHere;
    // And one since QC panel 7 p2-01: a card row carries its Recently deleted mark, null on every card a list shows.
    const live = withoutNullDeletedAt(actual);
    assert.deepEqual(path.includes("/export") ? stripExportedAt(live) : live, want, `${key} is unchanged`);
  }

  // 5. Profiles keep the format-11 persona tables, so an older install can still import them.
  const exported = await requestJson("GET", "/api/backup/export-profile");
  const tables = exported.data?.fileStorage?.tables as Record<string, Json[]>;
  assert.ok(tables, "the profile carries its storage tables");
  assert.deepEqual(
    tables.personas.map((row) => row.id).sort(),
    [FORMAT_11_IDS.minimal, FORMAT_11_IDS.rich].sort(),
    "personas export in the persona table",
  );
  assert.equal(tables.persona_card_versions.length, 3, "persona versions export in their own table");
  assert.equal(tables.persona_groups.length, 1, "persona groups export in their own table");
  assert.equal(tables.persona_images.length, 1, "persona images export in their own table");
  assert.ok(
    tables.characters.every((row) => row.id !== FORMAT_11_IDS.rich && row.id !== FORMAT_11_IDS.minimal),
    "no persona in the characters table",
  );
  assert.ok(
    tables.characters.every((row) => !("library" in row)),
    "character rows keep the format-11 shape",
  );
  const exportedGroup = tables.persona_groups[0]!;
  assert.ok("personaIds" in exportedGroup, "a persona group keeps personaIds");

  // 6. Importing that profile back (an older install's profile, too) files the personas in the persona library.
  const removed = await app!.inject({ method: "DELETE", url: `/api/characters/personas/${FORMAT_11_IDS.minimal}` });
  assert.equal(removed.statusCode, 204, removed.body);
  // Delete goes to Recently deleted (QC panel 7 p2-01), where the row still holds its id: remove it for good.
  const purged = await app!.inject({ method: "DELETE", url: `/api/library-trash/persona/${FORMAT_11_IDS.minimal}` });
  assert.equal(purged.statusCode, 200, purged.body);
  await requestJson("GET", `/api/characters/personas/${FORMAT_11_IDS.minimal}`, undefined, 404);
  const imported = await app!.inject({
    method: "POST",
    url: "/api/backup/import-profile?keepExisting=true",
    payload: exported,
  });
  assert.equal(imported.statusCode, 200, imported.body);
  assert.deepEqual(
    await requestJson("GET", `/api/characters/personas/${FORMAT_11_IDS.minimal}`),
    FORMAT_11_GOLDEN[`GET /personas/${FORMAT_11_IDS.minimal}`],
    "the imported persona reads back as before",
  );
  const characterIds = ((await requestJson("GET", "/api/characters?limit=50")).items as Json[]).map(
    (row: Json) => row.id,
  );
  assert.ok(!characterIds.includes(FORMAT_11_IDS.minimal), "the imported persona is not listed as a character");

  // 6b. A profile persona whose id is a character here is skipped, and so are its gallery and versions:
  //     they must not hang off the character.
  {
    const clashTables = JSON.parse(JSON.stringify(tables)) as Record<string, Json[]>;
    const clashPersona = { ...clashTables.personas.find((row) => row.id === FORMAT_11_IDS.rich)! };
    clashPersona.id = FORMAT_11_IDS.character;
    const clashImage = { ...clashTables.persona_images[0]!, id: "clash-image", personaId: FORMAT_11_IDS.character };
    const clashVersion = {
      ...clashTables.persona_card_versions[0]!,
      id: "clash-version",
      personaId: FORMAT_11_IDS.character,
    };
    const clash = JSON.parse(JSON.stringify(exported));
    clash.data.fileStorage.tables = {
      personas: [clashPersona],
      persona_images: [clashImage],
      persona_card_versions: [clashVersion],
    };
    clash.data.fileStorage.files = [];
    const before = await requestJson("GET", `/api/characters/${FORMAT_11_IDS.character}`);
    const response = await app!.inject({ method: "POST", url: "/api/backup/import-profile", payload: clash });
    assert.equal(response.statusCode, 200, response.body);
    assert.deepEqual(
      await requestJson("GET", `/api/characters/${FORMAT_11_IDS.character}`),
      before,
      "the character is unchanged",
    );
    const gallery = (await requestJson("GET", `/api/characters/${FORMAT_11_IDS.character}/gallery`)) as Json[];
    assert.ok(!gallery.some((image) => image.id === "clash-image"), "the persona's image does not join its gallery");
    const versions = await requestJson("GET", `/api/characters/${FORMAT_11_IDS.character}/versions`);
    assert.ok(!JSON.stringify(versions).includes("clash-version"), "the persona's version does not join its history");
  }

  // 6b2. An imported character image whose id a persona's image already uses never overwrites it.
  {
    const [personaImage] = tables.persona_images;
    const clash = JSON.parse(JSON.stringify(exported));
    clash.data.fileStorage.tables = {
      character_images: [
        { ...personaImage, personaId: undefined, characterId: FORMAT_11_IDS.character, prompt: "overwritten" },
      ],
    };
    clash.data.fileStorage.files = [];
    const response = await app!.inject({ method: "POST", url: "/api/backup/import-profile", payload: clash });
    assert.equal(response.statusCode, 200, response.body);
    const gallery = (await requestJson("GET", `/api/characters/personas/${FORMAT_11_IDS.rich}/gallery`)) as Json[];
    const kept = gallery.find((image) => image.id === personaImage!.id);
    assert.ok(kept, "the persona keeps its image");
    assert.notEqual(kept!.prompt, "overwritten", "with its own data");
  }

  // 6c. Persona gallery routes never reach a character's image.
  {
    const { createPersonaGalleryStorage } =
      await import("../../../packages/server/src/services/storage/persona-gallery.storage.js");
    const { createCharacterGalleryStorage } =
      await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
    const characterImage = await createCharacterGalleryStorage(app!.db).create({
      characterId: FORMAT_11_IDS.character,
      filePath: "characters/fixture/one.png",
    });
    assert.ok(characterImage);
    assert.equal(
      await createPersonaGalleryStorage(app!.db).getById(characterImage.id),
      null,
      "the persona gallery does not see a character's image by id",
    );
    const deleted = await app!.inject({
      method: "DELETE",
      url: `/api/characters/personas/${FORMAT_11_IDS.character}/gallery/${characterImage.id}`,
    });
    assert.notEqual(deleted.statusCode, 200, deleted.body);
    assert.ok(await createCharacterGalleryStorage(app!.db).getById(characterImage.id), "the image is still there");
    assert.deepEqual(
      await createPersonaGalleryStorage(app!.db).listByPersonaId(FORMAT_11_IDS.character),
      [],
      "the persona gallery list never holds a character's images",
    );
    const { loadDescribablePictures } =
      await import("../../../packages/server/src/services/image/gallery-descriptions.js");
    assert.equal(
      (await loadDescribablePictures(app!.db, "persona", FORMAT_11_IDS.character, [characterImage.id])).size,
      0,
      "a persona-scope description request can't reach a character's image",
    );
    assert.equal(
      (await loadDescribablePictures(app!.db, "character", FORMAT_11_IDS.character, [characterImage.id])).size,
      1,
      "the character scope still can",
    );
  }

  // 6d. Renaming a persona version changes only its label; the stored card keeps every other field.
  {
    const { characterCardVersions } = await import("../../../packages/server/src/db/schema/index.js");
    const { eq } = await import("../../../packages/server/src/db/file-query.js");
    const versions = (await requestJson("GET", `/api/characters/personas/${FORMAT_11_IDS.rich}/versions`)) as Json[];
    const target = versions.find((version) => !String(version.id).startsWith("current:"))!;
    const [storedBefore] = await app!.db
      .select()
      .from(characterCardVersions)
      .where(eq(characterCardVersions.id, target.id));
    const cardBefore = JSON.parse(storedBefore.data);
    cardBefore.extensions = { ...(cardBefore.extensions ?? {}), regressionOnlyField: "kept" };
    await app!.db
      .update(characterCardVersions)
      .set({ data: JSON.stringify(cardBefore) })
      .where(eq(characterCardVersions.id, target.id));
    await createCharactersStorage(app!.db).renamePersonaVersion(FORMAT_11_IDS.rich, target.id, "renamed-label");
    const [storedAfter] = await app!.db
      .select()
      .from(characterCardVersions)
      .where(eq(characterCardVersions.id, target.id));
    const cardAfter = JSON.parse(storedAfter.data);
    assert.equal(cardAfter.character_version, "renamed-label");
    assert.equal(storedAfter.version, "renamed-label");
    assert.deepEqual(cardAfter, { ...cardBefore, character_version: "renamed-label" }, "nothing else changes");
  }

  // 7. A card moves between libraries with its avatar model folder; it leaves the old library's groups.
  const storage = createCharactersStorage(app!.db);
  const personaAvatar = join(dataDir, "avatar-models", "persona", FORMAT_11_IDS.rich);
  mkdirSync(personaAvatar, { recursive: true });
  writeFileSync(join(personaAvatar, "avatar.json"), "{}");
  const moved = await storage.moveCardToLibrary(FORMAT_11_IDS.rich, "character");
  assert.equal(moved?.library, "character", "the card is filed in the character library");
  assert.ok(existsSync(join(dataDir, "avatar-models", "character", FORMAT_11_IDS.rich, "avatar.json")));
  assert.equal(existsSync(personaAvatar), false, "the persona avatar folder moved");
  await requestJson("GET", `/api/characters/personas/${FORMAT_11_IDS.rich}`, undefined, 404);
  const group = await requestJson("GET", `/api/characters/persona-groups/${FORMAT_11_IDS.group}`);
  assert.ok(!group.personaIds.includes(FORMAT_11_IDS.rich), "it left the persona group");
  const nowCharacters = ((await requestJson("GET", "/api/characters?limit=50")).items as Json[]).map(
    (row: Json) => row.id,
  );
  assert.ok(nowCharacters.includes(FORMAT_11_IDS.rich), "it is listed as a character");
  await assert.rejects(storage.moveCardToLibrary("__professor_mari__", "persona"), /Professor Mari/);

  const back = await storage.moveCardToLibrary(FORMAT_11_IDS.rich, "persona");
  assert.equal(back?.library, "persona");
  assert.ok(existsSync(join(personaAvatar, "avatar.json")), "the avatar folder moves back with it");
  const restored = await requestJson("GET", `/api/characters/personas/${FORMAT_11_IDS.rich}`);
  assert.equal(restored.id, FORMAT_11_IDS.rich);

  console.log("Persona library migration regression passed.");
} finally {
  await app?.close().catch(() => undefined);
  for (const [key, value] of previousEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  rmSync(dataDir, { recursive: true, force: true });
  for (const root of scratchRoots) rmSync(root, { recursive: true, force: true });
}
