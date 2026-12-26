// Character cards through the real character and import routes, on the runner's throwaway data folder:
// - a PNG card carries the character's sprites, and importing it puts them under the new character;
// - a sprite set too large for a PNG card is refused, and an oversized sprite is never read into memory;
// - replacing the avatar with a card's data waits for an edit in progress, and drops another character's
//   gallery image;
// - a .charx is not refused for holding many or large files;
// - a Compatible file (JSON, PNG, .charx or a bulk ZIP) brings the Title / comment back, and an update from one does not.
import assert from "node:assert/strict";
import fs from "node:fs";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

process.env.NODE_ENV = "test";
process.env.LOG_LEVEL = "silent";
const dataDir = process.env.DATA_DIR!;
assert.ok(dataDir, "the regression runner provides a throwaway DATA_DIR");

const { default: Fastify } = await import("../../../packages/server/node_modules/fastify/fastify.js");
const { default: multipart } = await import("../../../packages/server/node_modules/@fastify/multipart/index.js");
const { default: AdmZip } = await import("../../../packages/server/node_modules/adm-zip/adm-zip.js");
const { characterDataSchema } = await import("../../../packages/shared/src/index.ts");
const { MAX_FILE_SIZES } = await import("../../../packages/shared/src/constants/defaults.ts");
const { closeDB, getDB } = await import("../../../packages/server/src/db/connection.js");
const { errorHandler } = await import("../../../packages/server/src/middleware/error-handler.js");
const { charactersRoutes } = await import("../../../packages/server/src/routes/characters.routes.js");
const { importRoutes } = await import("../../../packages/server/src/routes/import.routes.js");
const { createCharactersStorage, withCharacterUpdateQueue } =
  await import("../../../packages/server/src/services/storage/characters.storage.js");
const { createCharacterGalleryStorage } =
  await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
const { listSpriteCatalog } = await import("../../../packages/server/src/services/sprites/sprite-catalog.ts");

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aU1cAAAAASUVORK5CYII=",
  "base64",
);
const db = await getDB();
const app = Fastify();
app.decorate("db", db);
app.setErrorHandler(errorHandler);
await app.register(multipart);
await app.register(charactersRoutes, { prefix: "/api/characters" });
await app.register(importRoutes, { prefix: "/api/import" });
const upload = (filename: string, bytes: Buffer, url = "/api/import/st-character") => {
  const boundary = "marinara-png-card";
  return app.inject({
    method: "POST",
    url,
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
          "Content-Type: application/octet-stream\r\n\r\n",
      ),
      bytes,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  });
};
const characters = createCharactersStorage(db);
const cardData = async (id: string) => JSON.parse((await characters.getById(id))!.data);
try {
  // A PNG card carries the sprites, and its import restores them under the new character.
  const owner = (await characters.create(characterDataSchema.parse({ name: "Sprite Card" })))!;
  const spriteDir = join(dataDir, "sprites", owner.id);
  mkdirSync(spriteDir, { recursive: true });
  const happy = Buffer.concat([png, Buffer.from("happy")]);
  const sad = Buffer.concat([png, Buffer.from("sad")]);
  writeFileSync(join(spriteDir, "happy.png"), happy);
  writeFileSync(join(spriteDir, "sad.png"), sad);
  // Compatible PNG leaves the sprites out unless asked (panel 7 p10-07); the window reads what they would add.
  const plain = await app.inject({ method: "GET", url: `/api/characters/${owner.id}/export-png` });
  assert.equal(plain.statusCode, 200, plain.body);
  const plainImport = await upload("Sprite Card.png", plain.rawPayload);
  assert.equal(plainImport.statusCode, 200, plainImport.body);
  assert.deepEqual((await listSpriteCatalog(plainImport.json().characterId as string)).sprites, []);
  const estimate = await app.inject({ method: "GET", url: `/api/characters/${owner.id}/export-png/sprites` });
  assert.equal(estimate.statusCode, 200, estimate.body);
  assert.equal(estimate.json().count, 2);
  assert.ok(estimate.json().bytes >= happy.length + sad.length, estimate.body);
  const exported = await app.inject({ method: "GET", url: `/api/characters/${owner.id}/export-png?sprites=1` });
  assert.equal(exported.statusCode, 200, exported.body);
  const imported = await upload("Sprite Card.png", exported.rawPayload);
  assert.equal(imported.statusCode, 200, imported.body);
  const importedId = imported.json().characterId as string;
  assert.ok(importedId && importedId !== owner.id, imported.body);
  assert.deepEqual(
    (await listSpriteCatalog(importedId)).sprites.map((sprite) => sprite.expression).sort(),
    ["happy", "sad"],
    "the imported character has the card's sprites",
  );
  assert.deepEqual(readFileSync(join(dataDir, "sprites", importedId, "happy.png")), happy);
  assert.deepEqual(readFileSync(join(dataDir, "sprites", importedId, "sad.png")), sad);

  // A sprite over the PNG card limit is refused before it is read.
  writeFileSync(join(spriteDir, "huge.png"), Buffer.concat([png, Buffer.alloc(MAX_FILE_SIZES.SPRITE)]));
  const read: string[] = [];
  const readFile = fs.promises.readFile;
  fs.promises.readFile = ((path: Parameters<typeof readFile>[0], ...rest: unknown[]) => {
    read.push(String(path));
    return (readFile as (...args: unknown[]) => unknown)(path, ...rest);
  }) as typeof readFile;
  syncBuiltinESMExports();
  try {
    const refused = await app.inject({ method: "GET", url: `/api/characters/${owner.id}/export-png?sprites=1` });
    assert.equal(refused.statusCode, 413, refused.body);
    assert.equal(refused.json().error, "Sprite collection exceeds compatible PNG export limits");
  } finally {
    fs.promises.readFile = readFile;
    syncBuiltinESMExports();
  }
  assert.ok(!read.some((path) => path.endsWith("huge.png")), "the oversized sprite is never read");

  // Replacing the avatar with a card's data keeps only this character's own gallery images.
  const other = (await characters.create(characterDataSchema.parse({ name: "Other" })))!;
  const gallery = createCharacterGalleryStorage(db);
  const ownImage = await gallery.create({ characterId: owner.id, filePath: `characters/${owner.id}/own.png` });
  const otherImage = await gallery.create({ characterId: other.id, filePath: `characters/${other.id}/other.png` });
  const replaceAvatar = (description: string, characterSheetImageId: string) =>
    app.inject({
      method: "POST",
      url: `/api/characters/${owner.id}/avatar`,
      payload: {
        avatar: `data:image/png;base64,${png.toString("base64")}`,
        data: { description, extensions: { characterSheetImageId, useCharacterSheetAsReference: true } },
      },
    });
  const own = await replaceAvatar("Own sheet", ownImage.id);
  assert.equal(own.statusCode, 200, own.body);
  assert.equal((await cardData(owner.id)).extensions.characterSheetImageId, ownImage.id, "its own image is kept");
  const foreign = await replaceAvatar("Foreign sheet", otherImage.id);
  assert.equal(foreign.statusCode, 200, foreign.body);
  const afterForeign = await cardData(owner.id);
  assert.equal(afterForeign.description, "Foreign sheet");
  assert.equal(afterForeign.extensions.characterSheetImageId, null, "another character's image is dropped");
  assert.equal(afterForeign.extensions.useCharacterSheetAsReference, false);

  // An edit already in progress for this character finishes before the card is written.
  const avatarsDir = join(dataDir, "avatars");
  const avatarCount = readdirSync(avatarsDir).length;
  let release!: () => void;
  const edit = withCharacterUpdateQueue(owner.id, () => new Promise<void>((resolve) => (release = resolve)));
  const queued = replaceAvatar("Queued", ownImage.id);
  for (let waited = 0; readdirSync(avatarsDir).length === avatarCount; waited += 10) {
    assert.ok(waited < 5_000, "the route saves the new avatar file");
    await delay(10);
  }
  await delay(200);
  assert.equal((await cardData(owner.id)).description, "Foreign sheet", "the card waits for the edit in progress");
  release();
  await edit;
  assert.equal((await queued).statusCode, 200);
  assert.equal((await cardData(owner.id)).description, "Queued");

  // A .charx is not refused for holding many files, or a large one.
  const charx = new AdmZip();
  charx.addFile(
    "card.json",
    Buffer.from(JSON.stringify({ spec: "chara_card_v3", spec_version: "3.0", data: { name: "Big Archive" } })),
  );
  for (let index = 0; index < 600; index++) charx.addFile(`assets/other/image/${index}.png`, png);
  charx.addFile("assets/other/image/large.png", Buffer.concat([png, Buffer.alloc(65 * 1024 * 1024)]));
  const archive = await upload("Big Archive.charx", charx.toBuffer());
  assert.equal(archive.statusCode, 200, archive.body);
  assert.equal(archive.json().success, true, archive.body);
  assert.equal((await cardData(archive.json().characterId)).name, "Big Archive");

  // The Title / comment sits beside the card. Every Compatible file carries the row's own, and its import puts it back
  // beside the new card, never inside it (#11584).
  const title = "Modern AU version";
  const titled = (await characters.create(
    characterDataSchema.parse({ name: "Titled", extensions: { marinara: { kept: true, comment: "Stale" } } }),
    undefined,
    null,
    title,
  ))!;
  const titledPersona = (await characters.createPersona({ data: { name: "Titled persona" }, comment: title }))!;
  const importedRow = async (response: Awaited<ReturnType<typeof upload>>) => {
    const result = response.json().results?.[0] ?? response.json();
    assert.equal(result.success, true, response.body);
    return (await characters.getById(result.characterId))!;
  };
  const compatible = await app.inject({ method: "GET", url: `/api/characters/${titled.id}/export?format=compatible` });
  const titledPng = await app.inject({ method: "GET", url: `/api/characters/${titled.id}/export-png` });
  const personaPng = await app.inject({ method: "GET", url: `/api/characters/${titledPersona.id}/export-png` });
  const titledCharx = new AdmZip();
  titledCharx.addFile("card.json", compatible.rawPayload);
  const bulkFile = async (url: string, id: string, format: string) => {
    const zip = await app.inject({ method: "POST", url, payload: { ids: [id], format } });
    assert.equal(zip.statusCode, 200, zip.body);
    const [entry] = new AdmZip(zip.rawPayload).getEntries();
    return { filename: entry!.entryName, bytes: entry!.getData() };
  };
  const characterFiles = [
    { filename: "titled.json", bytes: compatible.rawPayload },
    { filename: "titled.png", bytes: titledPng.rawPayload },
    { filename: "titled.charx", bytes: titledCharx.toBuffer() },
    await bulkFile("/api/characters/export-bulk", titled.id, "compatible"),
    await bulkFile("/api/characters/export-bulk", titled.id, "compatible-png"),
  ];
  // With a sprite too large for a PNG card, the bulk ZIP still holds a PNG: sprites travel only when asked for.
  mkdirSync(join(dataDir, "sprites", titled.id), { recursive: true });
  writeFileSync(join(dataDir, "sprites", titled.id, "huge.png"), Buffer.alloc(MAX_FILE_SIZES.SPRITE + 1));
  const fallback = await bulkFile("/api/characters/export-bulk", titled.id, "compatible-png");
  assert.match(fallback.filename, /\.png$/);
  for (const { filename, bytes } of [...characterFiles, fallback]) {
    const row = await importedRow(await upload(filename, bytes));
    assert.equal(row.comment, title, `${filename} brings the Title / comment back`);
    assert.deepEqual(
      JSON.parse(row.data).extensions.marinara,
      { kept: true },
      `${filename} leaves no copy in the card`,
    );
  }
  for (const { filename, bytes } of [
    { filename: "persona.png", bytes: personaPng.rawPayload },
    await bulkFile("/api/characters/personas/export-bulk", titledPersona.id, "compatible-png"),
  ]) {
    const row = await importedRow(await upload(filename, bytes, "/api/import/st-character/batch?library=persona"));
    assert.equal(row.library, "persona");
    assert.equal(row.comment, title, `${filename} brings the persona's Title / comment back`);
  }

  // The file is somebody else's: only text is a title, and no format leaves a copy in the card.
  const importCard = (payload: Record<string, unknown>) =>
    app.inject({ method: "POST", url: "/api/import/st-character", payload });
  const foreignCard = (comment: unknown) => ({
    spec: "chara_card_v2",
    spec_version: "2.0",
    data: { name: "Foreign", extensions: { marinara: { comment } } },
  });
  for (const comment of [42, true, null, ["a"], { text: "a" }, ""]) {
    const row = await importedRow(await importCard(foreignCard(comment)));
    assert.equal(row.comment, "", `${JSON.stringify(comment)} is no title`);
    assert.deepEqual(JSON.parse(row.data).extensions.marinara ?? {}, {});
  }
  const long = "x".repeat(20_000);
  assert.equal((await importedRow(await importCard(foreignCard(long)))).comment, long, "no schema limits its length");
  const rootExtensions = await importedRow(
    await importCard({ type: "character", data: { name: "Risu" }, extensions: { marinara: { comment: title } } }),
  );
  assert.equal(rootExtensions.comment, title);
  assert.deepEqual(JSON.parse(rootExtensions.data).extensions.marinara ?? {}, {});
  // A card without the key gets no title, whatever else it calls a comment.
  for (const card of [
    { name: "Flat", comment: "Not ours", extensions: { comment: "Not ours", chub: { id: 1 } } },
    { spec: "chara_card_v3", spec_version: "3.0", data: { name: "V3", comment: "Not ours", extensions: {} } },
  ]) {
    const row = await importedRow(await importCard(card));
    assert.equal(row.comment, "");
    assert.equal(Object.hasOwn(JSON.parse(row.data).extensions, "marinara"), false);
  }

  // An update from a card file keeps the title the character has, an empty one included.
  for (const own of ["My own title", ""]) {
    const target = (await characters.create(characterDataSchema.parse({ name: "Mine" }), undefined, null, own))!;
    const row = await importedRow(await importCard({ ...foreignCard("From the file"), updateCharacterId: target.id }));
    assert.equal(row.id, target.id);
    assert.equal(JSON.parse(row.data).name, "Foreign", "the card itself is updated");
    assert.equal(row.comment, own);
    assert.deepEqual(JSON.parse(row.data).extensions.marinara ?? {}, {});
  }
  console.info("Character card and avatar routes keep sprites, titles, limits, gallery owners and edit order.");
} finally {
  await app.close();
  await closeDB();
}
