// Gallery background labels: a character's or persona's gallery picture can be labeled "background"
// with the places it shows, a chat picture can be assigned to a character or persona (label included,
// same file, no second copy), and the label survives deleting the chat picture.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import {
  galleryBackgroundPlaceList,
  isGalleryTagKind,
  normalizeGalleryBackgroundPlaces,
} from "../../../packages/shared/src/utils/gallery-tags.js";
import {
  buildChatImageGenerationRecord,
  parseChatImageGenerationRecord,
} from "../../../packages/shared/src/utils/chat-image-generation.js";
import { readGalleryTagPayload } from "../../../packages/server/src/services/image/gallery-tag-payload.js";

const storageRoot = mkdtempSync(join(tmpdir(), "marinara-gallery-labels-storage-"));
const galleryRoot = mkdtempSync(join(tmpdir(), "marinara-gallery-labels-files-"));
const previousStorageRoot = process.env.FILE_STORAGE_DIR;
process.env.FILE_STORAGE_DIR = storageRoot;

const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
const { assignChatPictureToGallery } =
  await import("../../../packages/server/src/services/image/assign-chat-gallery-image.js");
const { deleteChatGalleryImageEverywhere } =
  await import("../../../packages/server/src/services/image/chat-gallery-cascade-deletion.js");
const { createCharacterGalleryStorage } =
  await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
const { createGalleryStorage } = await import("../../../packages/server/src/services/storage/gallery.storage.js");
const { createPersonaGalleryStorage } =
  await import("../../../packages/server/src/services/storage/persona-gallery.storage.js");

// ── Labels ──
assert.equal(isGalleryTagKind("background"), true);
assert.equal(isGalleryTagKind("wallpaper"), false);
assert.equal(normalizeGalleryBackgroundPlaces("  John's bedroom,\n John's room \u0007"), "John's bedroom, John's room");
assert.equal(normalizeGalleryBackgroundPlaces("x".repeat(400)).length, 240);
assert.deepEqual(galleryBackgroundPlaceList("John's bedroom; John's room, John's bedroom,"), [
  "John's bedroom",
  "John's room",
]);

assert.deepEqual(
  readGalleryTagPayload({ customKind: "background", customName: " John's bedroom " }, { allowBackground: true }),
  {
    patch: { customKind: "background", customName: "John's bedroom" },
  },
);
assert.deepEqual(
  readGalleryTagPayload({ customKind: "background", customName: "" }, { allowBackground: true }),
  { patch: { customKind: "background", customName: null } },
  "a background may name no places",
);
assert.deepEqual(
  readGalleryTagPayload({ customKind: "background", customName: "x" }, { allowBackground: false }),
  { error: "Invalid customKind" },
  "galleries without backgrounds refuse the label",
);
assert.deepEqual(
  readGalleryTagPayload({ customKind: "emoji", customName: "wave", width: 64 }, { allowBackground: true }),
  {
    patch: { customKind: "emoji", customName: "wave", width: 64, height: undefined },
  },
);
assert.ok("error" in readGalleryTagPayload({ customKind: "emoji", customName: "Bad Name" }, { allowBackground: true }));
assert.ok(
  "error" in
    readGalleryTagPayload({ customKind: "sticker", customName: "big", width: 4096 }, { allowBackground: true }),
);
assert.deepEqual(readGalleryTagPayload({ customKind: null }, { allowBackground: true }), {
  patch: { customKind: null, customName: null },
});

// ── Assign a chat picture ──
const writeGalleryFile = (relativePath: string) => {
  const filePath = join(galleryRoot, relativePath);
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, "picture");
  return filePath;
};

const db = await createFileNativeDB();
try {
  const chatGallery = createGalleryStorage(db);
  const characterGallery = createCharacterGalleryStorage(db);
  const personaGallery = createPersonaGalleryStorage(db);
  const { characters } = await import("../../../packages/server/src/db/schema/index.js");
  for (const [id, library] of [
    ["john", "character"],
    ["alyssa", "persona"],
  ] as const) {
    await db.insert(characters).values({ id, data: JSON.stringify({ name: id }), library });
  }
  const filePath = "chat-1/bedroom.png";
  const file = writeGalleryFile(filePath);
  const picture = await chatGallery.create({
    chatId: "chat-1",
    filePath,
    prompt: "A cozy bedroom",
    provider: "image_generation",
    model: "regression-model",
    width: 1536,
    height: 1024,
  });
  assert.ok(picture);
  const tagged = await chatGallery.setTag(picture.id, "chat-1", {
    customKind: "background",
    customName: "John's bedroom, John's room",
  });
  assert.equal(tagged?.customKind, "background");
  assert.equal(tagged?.customName, "John's bedroom, John's room");

  const assigned = await assignChatPictureToGallery({
    image: tagged!,
    target: { type: "character", id: "john" },
    characterGallery,
    personaGallery,
    galleryRoot,
  });
  assert.equal(assigned.ok, true);
  const [johnRow] = await characterGallery.listByCharacterId("john");
  assert.equal(johnRow?.filePath, filePath, "the gallery row points at the same file (no copy)");
  assert.equal(johnRow?.customKind, "background", "the label comes along");
  assert.equal(johnRow?.customName, "John's bedroom, John's room");
  assert.equal(johnRow?.sourceChatImageId, null, "not linked to the chat picture");

  const again = await assignChatPictureToGallery({
    image: { ...tagged!, customName: "John's bedroom" },
    target: { type: "character", id: "john" },
    characterGallery,
    personaGallery,
    galleryRoot,
  });
  assert.equal(again.ok && again.alreadyThere, true);
  assert.equal(again.ok && again.labelUpdated, true, "a labeled re-assign reports the label update");
  const johnRows = await characterGallery.listByCharacterId("john");
  assert.equal(johnRows.length, 1, "assigning again never duplicates");
  assert.equal(johnRows[0]?.customName, "John's bedroom", "assigning again refreshes the label");

  const sameAgain = await assignChatPictureToGallery({
    image: { ...tagged!, customName: "John's bedroom" },
    target: { type: "character", id: "john" },
    characterGallery,
    personaGallery,
    galleryRoot,
  });
  assert.equal(sameAgain.ok && sameAgain.labelUpdated, false, "an unchanged label is not reported as updated");
  assert.equal((await characterGallery.listByCharacterId("john")).length, 1);

  // The chat picture's label was removed: re-assigning keeps the gallery's own label and says so
  // (the toast must not claim a label update).
  const reassignedGeneration = buildChatImageGenerationRecord({ prompt: "restored request", seed: 91 });
  const unlabeledAgain = await assignChatPictureToGallery({
    image: { ...tagged!, customKind: null, customName: null, generation: reassignedGeneration },
    target: { type: "character", id: "john" },
    characterGallery,
    personaGallery,
    galleryRoot,
  });
  assert.equal(unlabeledAgain.ok && unlabeledAgain.alreadyThere, true);
  assert.equal(unlabeledAgain.ok && unlabeledAgain.labelUpdated, false, "no label update is reported");
  const keptRows = await characterGallery.listByCharacterId("john");
  assert.equal(keptRows.length, 1, "still one row on that file");
  assert.equal(keptRows[0]?.customKind, "background", "the gallery keeps its own label");
  assert.deepEqual(parseChatImageGenerationRecord(keptRows[0]?.generation), reassignedGeneration);

  for (const [type, id] of [
    ["character", "john"],
    ["persona", "alyssa"],
  ] as const) {
    const target = { type, id };
    await assignChatPictureToGallery({
      image: { ...picture, generation: reassignedGeneration },
      target,
      characterGallery,
      personaGallery,
      galleryRoot,
    });
    const gallery = type === "character" ? characterGallery : personaGallery;
    const originalSetGeneration = gallery.setGeneration;
    const originalSetTag = gallery.setTag;
    let generationWrites = 0;
    let labelWrites = 0;
    gallery.setGeneration = async (...args) => {
      generationWrites++;
      return originalSetGeneration.apply(gallery, args);
    };
    gallery.setTag = async (...args) => {
      labelWrites++;
      return originalSetTag.apply(gallery, args);
    };
    try {
      const same = await assignChatPictureToGallery({
        image: { ...picture, generation: JSON.stringify({ ...reassignedGeneration, prompt: "  restored request  " }) },
        target,
        characterGallery,
        personaGallery,
        galleryRoot,
      });
      assert.equal(same.ok && same.alreadyThere, true);
      assert.equal(
        generationWrites,
        0,
        "an equal normalized record must not enter the gallery writer or reread the row",
      );
      assert.equal(labelWrites, 0, "an unlabeled reassignment keeps the existing label without a write");
      await assignChatPictureToGallery({
        image: { ...picture, generation: { ...reassignedGeneration, seed: 92 } },
        target,
        characterGallery,
        personaGallery,
        galleryRoot,
      });
      assert.equal(generationWrites, 1, "a different record refreshes the existing row");
    } finally {
      gallery.setGeneration = originalSetGeneration;
      gallery.setTag = originalSetTag;
    }
  }

  const toPersona = await assignChatPictureToGallery({
    image: { ...picture, customKind: null, customName: null },
    target: { type: "persona", id: "alyssa" },
    characterGallery,
    personaGallery,
    galleryRoot,
  });
  assert.equal(toPersona.ok, true);
  assert.equal(
    (await personaGallery.listByPersonaId("alyssa"))[0]?.customKind,
    null,
    "an unlabeled picture stays unlabeled",
  );

  const missing = await assignChatPictureToGallery({
    image: { ...picture, filePath: "chat-1/gone.png" },
    target: { type: "character", id: "john" },
    characterGallery,
    personaGallery,
    galleryRoot,
  });
  assert.deepEqual(missing, { ok: false, reason: "missing-file" });

  // Deleting the chat picture (even right after assigning, inside the legacy-copy window) keeps
  // the assigned rows and their file.
  await deleteChatGalleryImageEverywhere({ db, image: { ...picture, chatId: "chat-1" }, galleryRoot });
  assert.equal(await chatGallery.getById(picture.id, "chat-1"), null);
  assert.equal((await characterGallery.listByCharacterId("john")).length, 1, "the character keeps it");
  assert.equal((await personaGallery.listByPersonaId("alyssa")).length, 1, "the persona keeps it");
  assert.ok(existsSync(file), "the file stays while a gallery uses it");
} finally {
  await db._fileStore.close();
  if (previousStorageRoot === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousStorageRoot;
  rmSync(storageRoot, { recursive: true, force: true });
  rmSync(galleryRoot, { recursive: true, force: true });
}

console.log("gallery background labels regression passed");
