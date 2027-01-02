import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  activeWardrobeReferenceImages,
  applyCardWardrobe,
  buildChatImageGenerationRecord,
  characterDataSchema,
  normalizeWardrobeItems,
} from "../../../packages/shared/src/index.js";
import { getDB, closeDB } from "../../../packages/server/src/db/connection.js";
import { lorebooksRoutes } from "../../../packages/server/src/routes/lorebooks.routes.js";
import { importMarinara } from "../../../packages/server/src/services/import/marinara.importer.js";
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";
import {
  lorebookImagesDirectory,
  readLorebookImageDataUrl,
} from "../../../packages/server/src/services/lorebook/lorebook-images.js";
import {
  embedCardReferenceImages,
  embedExportedWardrobeImages,
  restoreWardrobeImages,
} from "../../../packages/server/src/services/lorebook/wardrobe-images.js";
import { getDataDir } from "../../../packages/server/src/config/runtime-config.js";
import {
  readRecordedReferenceImages,
  readRecordedReferencePictures,
  recordedWardrobePathsFor,
  resolveIllustratorCharacterReferences,
} from "../../../packages/server/src/services/image/illustrator-references.js";
import {
  fitReferencesToBudget,
  wardrobeRecordOf,
} from "../../../packages/server/src/services/image/reference-budget.js";
import { saveLorebookImage } from "../../../packages/server/src/services/lorebook/lorebook-images.js";
import { collectWriterReferencePictures } from "../../../packages/server/src/services/image/writer-reference-pictures.js";
import Fastify from "../../../packages/server/node_modules/fastify/fastify.js";
import multipart from "../../../packages/server/node_modules/@fastify/multipart/index.js";

// #10096: wardrobe items carry reference pictures in the lorebook entry picture store.
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2jX8AAAAASUVORK5CYII=",
  "base64",
);
const goodPath = "/api/lorebooks/entry-images/11111111-2222-4333-8444-555555555555.png";

// Schema: lenient per picture, empty lists vanish, at most four.
const [lenient] = normalizeWardrobeItems({
  items: [
    {
      id: "coat",
      name: "Coat",
      mode: "outfit",
      images: [{ path: goodPath, caption: "front" }, { path: "/etc/passwd" }, "junk", { path: goodPath }],
    },
  ],
});
assert.deepEqual(
  lenient?.images,
  [
    { path: goodPath, caption: "front" },
    { path: goodPath, caption: "" },
  ],
  "a bad picture drops alone",
);
assert.equal(
  normalizeWardrobeItems({ items: [{ id: "a", name: "A", mode: "outfit", images: [] }] })[0]?.images,
  undefined,
  "an empty picture list is no list",
);
assert.equal(
  normalizeWardrobeItems({ items: [{ id: "a", name: "A", mode: "outfit", images: "nope" }] }).length,
  1,
  "a malformed list keeps the item",
);
assert.equal(
  normalizeWardrobeItems({
    items: [{ id: "a", name: "A", mode: "outfit", images: Array.from({ length: 6 }, () => ({ path: goodPath })) }],
  })[0]?.images?.length,
  4,
  "at most four pictures",
);

// Projection: the worn items' pictures reach wardrobeActive, Form first.
const card = {
  name: "Raven",
  extensions: {
    appearance: "Black hair.",
    wardrobe: {
      items: [
        { id: "coat", name: "White Raven", mode: "outfit", prose: "A white coat.", images: [{ path: goodPath }] },
        {
          id: "demon",
          name: "Demon",
          mode: "transformation",
          prose: "Horns.",
          images: [{ path: goodPath, caption: "x" }],
        },
        { id: "plain", name: "Plain", mode: "outfit", prose: "Jeans." },
      ],
    },
  },
};
assert.deepEqual(activeWardrobeReferenceImages(applyCardWardrobe(card, { formId: "demon", outfitId: "coat" })), [
  { mode: "transformation", name: "Demon", images: [{ path: goodPath, caption: "x" }] },
  { mode: "outfit", name: "White Raven", images: [{ path: goodPath, caption: "" }] },
]);
assert.deepEqual(
  activeWardrobeReferenceImages(applyCardWardrobe(card, { outfitId: "plain" })),
  [],
  "an item without pictures sends the usual reference",
);
assert.deepEqual(activeWardrobeReferenceImages(card), [], "nothing worn, nothing sent");

const db = await getDB();
const app = Fastify();
app.decorate("db", db);
await app.register(multipart);
await app.register(lorebooksRoutes, { prefix: "/api/lorebooks" });
const boundary = "marinara-wardrobe-picture-regression";
const upload = (buffer: Buffer) =>
  app.inject({
    method: "POST",
    url: "/api/lorebooks/entry-images",
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="ref.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      buffer,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  });
const fileOf = (path: string) => join(lorebookImagesDirectory(), path.slice(path.lastIndexOf("/") + 1));

try {
  // Upload: stored, attached to nothing, served by the entry picture route.
  const uploaded = await upload(png);
  assert.equal(uploaded.statusCode, 200, uploaded.body);
  const image = uploaded.json() as { path: string; caption: string };
  assert.match(image.path, /^\/api\/lorebooks\/entry-images\/[0-9a-f-]{36}\.png$/);
  assert.equal(image.caption, "");
  assert.ok(await readLorebookImageDataUrl(image.path), "the upload is readable");
  assert.equal((await app.inject(image.path)).statusCode, 200, "served like an entry picture");
  assert.equal((await upload(Buffer.from("not an image"))).statusCode, 400, "only PNG, JPEG or WebP");

  // Export embeds bytes; the import writes new files and keeps captions.
  const authored = characterDataSchema.parse({
    name: "Raven",
    extensions: {
      wardrobe: {
        items: [
          { id: "coat", name: "Coat", mode: "outfit", prose: "", images: [{ ...image, caption: "front" }] },
          { id: "bare", name: "Bare", mode: "outfit", prose: "" },
        ],
      },
    },
  });
  const exported = await embedCardReferenceImages(structuredClone(authored));
  const exportedImages = (exported.extensions.wardrobe as any).items[0]!.images as Array<Record<string, string>>;
  assert.match(exportedImages[0]!.dataUrl!, /^data:image\/png;base64,/);
  assert.equal(exportedImages[0]!.caption, "front");
  assert.equal(exportedImages[0]!.path, undefined, "no local path leaves the installation");

  const imported = await importMarinara(
    { type: "marinara_character", version: 1, data: { data: structuredClone(exported) } },
    db,
  );
  assert.equal(imported.success, true, JSON.stringify(imported));
  const row = await createCharactersStorage(db).getById(imported.id!);
  const items = normalizeWardrobeItems(JSON.parse(row!.data).extensions.wardrobe);
  const restored = items[0]!.images!;
  assert.equal(restored.length, 1);
  assert.notEqual(restored[0]!.path, image.path, "the import writes its own file");
  assert.equal(restored[0]!.caption, "front");
  assert.ok(existsSync(fileOf(restored[0]!.path)));
  assert.equal(items[1]!.images, undefined);

  // A persona file carries its wardrobe the same way (#10239): embedded on export, restored on import. The export's
  // flat row may hold the wardrobe as the storage column's JSON string.
  const personaRow = await embedExportedWardrobeImages({
    name: "Fel",
    wardrobe: JSON.stringify({
      items: [
        { id: "gown", name: "Gown", mode: "outfit", prose: "A red gown.", images: [{ ...image, caption: "side" }] },
      ],
    }),
  });
  const personaExportImages = (personaRow.wardrobe as any).items[0].images as Array<Record<string, string>>;
  assert.match(personaExportImages[0]!.dataUrl!, /^data:image\/png;base64,/, "the persona export embeds the picture");
  assert.equal(personaExportImages[0]!.path, undefined, "no local path leaves with the persona");
  const importedPersona = await importMarinara(
    { type: "marinara_persona", version: 1, data: structuredClone(personaRow) },
    db,
  );
  assert.equal(importedPersona.success, true, JSON.stringify(importedPersona));
  const persona = await createCharactersStorage(db).getPersona(importedPersona.id!);
  const personaItems = normalizeWardrobeItems((persona!.data as any).extensions.wardrobe);
  assert.deepEqual(
    personaItems.map((item) => [item.id, item.prose]),
    [["gown", "A red gown."]],
    "the persona's outfit is back",
  );
  assert.equal(personaItems[0]!.images![0]!.caption, "side");
  assert.ok(existsSync(fileOf(personaItems[0]!.images![0]!.path)), "its picture is in this installation's store");

  // An older persona export: the wardrobe as a JSON string, no pictures.
  const olderPersona = await importMarinara(
    {
      type: "marinara_persona",
      version: 1,
      data: { name: "Old", wardrobe: JSON.stringify({ items: [{ id: "cloak", name: "Cloak", mode: "outfit" }] }) },
    },
    db,
  );
  assert.equal(olderPersona.success, true, JSON.stringify(olderPersona));
  const older = await createCharactersStorage(db).getPersona(olderPersona.id!);
  assert.deepEqual(
    normalizeWardrobeItems((older!.data as any).extensions.wardrobe).map((item) => item.id),
    ["cloak"],
    "a string wardrobe from an older export imports too",
  );

  // A foreign path or broken data loses that item's pictures alone.
  const foreign = {
    extensions: {
      wardrobe: {
        items: [
          { id: "a", name: "A", mode: "outfit", images: [{ path: image.path, caption: "" }] },
          { id: "b", name: "B", mode: "outfit", images: [{ dataUrl: "data:image/png;base64,AAAA", caption: "" }] },
          { id: "c", name: "C", mode: "outfit", images: [{ dataUrl: exportedImages[0]!.dataUrl, caption: "ok" }] },
        ],
      },
    },
  };
  await restoreWardrobeImages(foreign);
  const [a, b, c] = foreign.extensions.wardrobe.items as Array<Record<string, unknown>>;
  assert.equal(a!.images, undefined, "a path from another installation is dropped");
  assert.equal(b!.images, undefined, "broken data is dropped");
  assert.equal((c!.images as Array<{ caption: string }>)[0]!.caption, "ok");

  // Sending: a Form's first picture replaces the main one, Outfit pictures follow every main picture.
  await mkdir(join(getDataDir(), "avatars"), { recursive: true });
  await writeFile(join(getDataDir(), "avatars", "wardrobe-raven.png"), png);
  await writeFile(join(getDataDir(), "avatars", "wardrobe-kai.png"), png);
  const coat = await saveLorebookImage(png);
  const horns = await saveLorebookImage(png);
  const wings = await saveLorebookImage(png);
  const ravenCard = {
    name: "Raven",
    extensions: {
      wardrobe: {
        items: [
          { id: "coat", name: "White Raven", mode: "outfit", prose: "", images: [{ ...coat, caption: "front" }] },
          { id: "demon", name: "Demon", mode: "transformation", prose: "Horns.", images: [horns, wings] },
        ],
      },
    },
  };
  const resolveFor = async (
    pick: { formId?: string; outfitId?: string },
    options: { maxReferences?: number; includeWardrobeExtras?: boolean; withKai?: boolean } = {},
  ) => {
    const rows = [
      { id: "raven", data: applyCardWardrobe(ravenCard, pick), avatarPath: "/api/avatars/file/wardrobe-raven.png" },
      ...(options.withKai
        ? [{ id: "kai", data: { name: "Kai", extensions: {} }, avatarPath: "/api/avatars/file/wardrobe-kai.png" }]
        : []),
    ];
    return resolveIllustratorCharacterReferences({
      charactersStore: { list: async () => rows },
      chatScope: {
        chatId: "chat",
        characterIds: rows.map((row) => row.id),
        getById: async (id) => rows.find((row) => row.id === id) ?? null,
      },
      chatCharacters: rows.map((row) => ({ id: row.id, name: row.data.name, avatarPath: row.avatarPath })),
      persona: null,
      requestedNames: rows.map((row) => row.data.name),
      promptText: "",
      includeReferenceImages: true,
      maxReferences: options.maxReferences ?? 6,
      includeWardrobeExtras: options.includeWardrobeExtras,
    });
  };

  const outfit = await resolveFor({ outfitId: "coat" });
  assert.deepEqual(outfit.referenceNames, ["Raven", "Raven (outfit: White Raven, front)"], "an Outfit goes along");
  assert.deepEqual(outfit.wardrobeImagePaths, [coat.path]);
  assert.deepEqual(outfit.wardrobeReplacedIds, []);
  assert.match(outfit.referenceLine ?? "", /Raven \(outfit: White Raven, front\)/);

  const form = await resolveFor({ formId: "demon", outfitId: "coat" });
  assert.deepEqual(
    form.referenceNames,
    ["Raven (form: Demon)", "Raven (form: Demon)", "Raven (outfit: White Raven, front)"],
    "a Form replaces the avatar; its other pictures and the Outfit follow",
  );
  assert.deepEqual(form.wardrobeImagePaths, [horns.path, wings.path, coat.path]);
  assert.deepEqual(form.wardrobeReplacedIds, ["raven"]);
  // #10227: each picture is tagged for a reference budget, and the record rebuilds from what went out.
  assert.deepEqual(
    form.referencePictures.map((picture) => picture.kind),
    ["requested", "form", "outfit"],
  );
  assert.deepEqual(
    form.referencePictures.map((picture) => picture.image),
    form.referenceImages,
  );
  assert.deepEqual(wardrobeRecordOf(form.referencePictures), {
    wardrobeImagePaths: form.wardrobeImagePaths,
    wardrobeReplacedIds: form.wardrobeReplacedIds,
  });
  assert.deepEqual(
    wardrobeRecordOf(fitReferencesToBudget(form.referencePictures, 2)),
    { wardrobeImagePaths: [horns.path, coat.path], wardrobeReplacedIds: ["raven"] },
    "a Form's later picture goes before the Outfit, and leaves the record",
  );

  const budget = await resolveFor({ outfitId: "coat" }, { maxReferences: 2, withKai: true });
  assert.deepEqual(budget.referenceNames, ["Raven", "Kai"], "main pictures first: an outfit never pushes a face out");
  assert.deepEqual(budget.wardrobeImagePaths, []);

  const drawsOver = await resolveFor({ formId: "demon", outfitId: "coat" }, { includeWardrobeExtras: false });
  assert.deepEqual(
    drawsOver.referenceNames,
    ["Raven (form: Demon)"],
    "a start-picture backend gets the main slot only",
  );

  const none = await resolveFor({});
  assert.deepEqual(none.referenceNames, ["Raven"], "nothing worn, as before");

  // #11975: with Send Avatar References off, only the sheet of a card that sends its own goes. A worn Form's picture
  // stands in for the sheet, so on its own the sheet would show the wrong shape.
  const sheetBytes = Buffer.concat([png, Buffer.from("sheet")]);
  await mkdir(join(getDataDir(), "gallery"), { recursive: true });
  await writeFile(join(getDataDir(), "gallery", "sheet.png"), sheetBytes);
  const sheetFields = { characterSheetImageId: "raven-sheet", useCharacterSheetAsReference: true };
  const sheetGallery = {
    getById: async (id: string) =>
      id === "raven-sheet"
        ? { characterId: "raven", filePath: "sheet.png" }
        : { personaId: "fel", filePath: "sheet.png" },
  };
  const sheetsFor = async (pick: { formId?: string; outfitId?: string }, sendsSheet = true) => {
    const rows = [
      {
        id: "raven",
        data: applyCardWardrobe(
          {
            ...ravenCard,
            extensions: {
              ...ravenCard.extensions,
              ...sheetFields,
              useCharacterSheetAsReference: sendsSheet,
            },
          },
          pick,
        ),
        avatarPath: "/api/avatars/file/wardrobe-raven.png",
      },
      { id: "kai", data: { name: "Kai", extensions: {} }, avatarPath: "/api/avatars/file/wardrobe-kai.png" },
    ];
    return resolveIllustratorCharacterReferences({
      charactersStore: { list: async () => rows },
      chatCharacters: rows.map((row) => ({ id: row.id, name: row.data.name, avatarPath: row.avatarPath })),
      persona: {
        id: "fel",
        name: "Fel",
        avatarPath: "/api/avatars/file/wardrobe-kai.png",
        characterSheetImageId: "fel-sheet",
        useCharacterSheetAsReference: sendsSheet,
      },
      requestedNames: ["Raven", "Kai", "Fel"],
      promptText: "",
      includeReferenceImages: "sheets",
      characterGallery: sheetGallery as never,
      personaGallery: sheetGallery as never,
    });
  };
  const sheets = await sheetsFor({ outfitId: "coat" });
  assert.deepEqual(sheets.referenceNames, ["Raven", "Fel"], "Kai's avatar and Raven's outfit picture stay home");
  assert.deepEqual(
    sheets.referenceImages,
    [sheetBytes, sheetBytes].map((bytes) => bytes.toString("base64")),
  );
  assert.deepEqual((await sheetsFor({ formId: "demon" })).referenceNames, ["Fel"], "not while a pictured Form is worn");
  assert.deepEqual((await sheetsFor({}, false)).referenceNames, [], "the card's switch is off: nothing goes");

  const personaForm = await resolveIllustratorCharacterReferences({
    charactersStore: { list: async () => [] },
    chatCharacters: [],
    persona: {
      id: "persona-fel",
      name: "Fel",
      avatarPath: "/api/avatars/file/wardrobe-kai.png",
      wardrobeImages: [{ mode: "transformation", name: "Wolf", images: [horns] }],
    },
    requestedNames: ["Fel"],
    promptText: "",
    includeReferenceImages: true,
  });
  assert.deepEqual(personaForm.referenceNames, ["Fel (form: Wolf)"], "personas wear Forms too");
  assert.deepEqual(personaForm.wardrobeReplacedIds, ["persona-fel"]);
  assert.deepEqual(
    personaForm.referencePictures.map(({ kind, replacesId }) => ({ kind, replacesId })),
    [{ kind: "persona", replacesId: "persona-fel" }],
  );

  // Regenerate: a replaced avatar stays out, the recorded pictures go again.
  const recorded = await readRecordedReferenceImages({
    characterIds: ["raven", "kai"],
    personaId: null,
    wardrobeImagePaths: [horns.path, coat.path],
    wardrobeReplacedIds: ["raven"],
    charactersStore: {
      getById: async (id) =>
        id === "kai" ? { id, data: { name: "Kai" }, avatarPath: "/api/avatars/file/wardrobe-kai.png" } : null,
      getPersona: async () => null,
    },
  });
  assert.equal(recorded.length, 3, "Kai's avatar plus the two recorded wardrobe pictures");
  const recordedPictures = await readRecordedReferencePictures({
    characterIds: ["raven", "kai"],
    personaId: null,
    wardrobeImagePaths: [horns.path, coat.path],
    wardrobeReplacedIds: ["raven"],
    lorebookImagePaths: [coat.path],
    charactersStore: {
      getById: async (id) =>
        id === "kai" ? { id, data: { name: "Kai" }, avatarPath: "/api/avatars/file/wardrobe-kai.png" } : null,
      getPersona: async () => null,
    },
  });
  assert.deepEqual(
    recordedPictures.map((picture) => picture.kind),
    ["cast", "cast", "outfit", "lorebook"],
    "Regenerate tags what it re-reads, so a budget can fit it again (#10227)",
  );

  // A Form picture goes back into its owner's slot, so the saved prompt's order still matches (Codex review).
  const formBytes = Buffer.concat([png, Buffer.from("form")]);
  const formPicture = await saveLorebookImage(formBytes);
  const ordered = await readRecordedReferenceImages({
    characterIds: ["raven", "kai"],
    personaId: null,
    wardrobeImagePaths: [formPicture.path, coat.path],
    wardrobeReplacedIds: ["raven"],
    charactersStore: {
      getById: async (id) =>
        id === "kai" ? { id, data: { name: "Kai" }, avatarPath: "/api/avatars/file/wardrobe-kai.png" } : null,
      getPersona: async () => null,
    },
  });
  assert.deepEqual(
    ordered.map((image) =>
      image === formBytes.toString("base64") ? "form" : image === png.toString("base64") ? "png" : "?",
    ),
    ["form", "png", "png"],
    "Raven's Form first, then Kai's avatar, then the outfit picture",
  );

  // Two copies wearing a Form with the same picture keep both paths, so each owner keeps its pairing (CodeRabbit).
  const shared = "/api/lorebooks/entry-images/shared.png";
  const coatPath = "/api/lorebooks/entry-images/coat.png";
  const sharedRecord = buildChatImageGenerationRecord({
    prompt: "two ravens",
    wardrobeImagePaths: [shared, shared, coatPath],
    wardrobeReplacedIds: ["raven", "raven-copy"],
  });
  assert.deepEqual(sharedRecord.references.wardrobeImagePaths, [shared, shared, coatPath]);
  // A start-picture connection replays only the Form pictures, never outfit extras.
  assert.deepEqual(recordedWardrobePathsFor([shared, shared, coatPath], ["raven", "raven-copy"], false), [
    shared,
    shared,
  ]);
  assert.deepEqual(recordedWardrobePathsFor([shared, coatPath], ["raven"], true), [shared, coatPath]);

  // Lorebook pictures follow "Reference pictures go to" to the writer too; wardrobe pictures ride along.
  const writerFor = (
    target: string,
    avatarReferences = true,
    entries = [{ id: "e1", name: "Fel's apartment", content: "", position: 0, images: [{ ...coat, caption: "door" }] }],
  ) =>
    collectWriterReferencePictures({
      agentSettings: null,
      chatMeta: { illustratorUseAvatarReferences: avatarReferences, illustratorReferencePictureTarget: target },
      imageConnection: { model: "gpt-image-1", imageService: "openai" },
      writer: { visionKey: `wardrobe-regression-${target}`, connectionId: "writer", imageInput: "reads" },
      namedCards: ["Raven"],
      cast: {
        chatCharacters: [{ id: "raven", name: "Raven", avatarPath: "/api/avatars/file/wardrobe-raven.png" }],
        persona: null,
      },
      references: {
        charactersStore: { list: async () => [] },
        chatScope: {
          chatId: "chat",
          characterIds: ["raven"],
          getById: async () => ({
            id: "raven",
            data: applyCardWardrobe(
              avatarReferences ? ravenCard : { ...ravenCard, extensions: { ...ravenCard.extensions, ...sheetFields } },
              { outfitId: "coat" },
            ),
            avatarPath: "/api/avatars/file/wardrobe-raven.png",
          }),
        },
        characterGallery: sheetGallery as never,
      },
      lorebookImageEntries: async () => entries,
    });
  const toWriter = await writerFor("writer");
  assert.deepEqual(
    toWriter?.pictures.map((picture) => picture.label),
    ["Raven", "Raven (outfit: White Raven, front)", "Fel's apartment: door"],
    "the writer gets the cast, the worn outfit and the activated entry's picture",
  );
  assert.equal(await writerFor("image"), null, '"Image model" keeps every picture away from the writer');
  const sheetToWriter = await writerFor("writer", false);
  assert.deepEqual(
    sheetToWriter?.pictures.map((picture) => picture.label),
    ["Raven"],
    "Send Avatar References off: only the sheet, when pictures go to the writer",
  );

  console.info("Wardrobe reference picture schema, projection, upload, export/import and sending regressions passed");
} finally {
  await app.close();
  await closeDB();
}
