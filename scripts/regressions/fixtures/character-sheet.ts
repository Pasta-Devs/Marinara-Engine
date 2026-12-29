// Gives a character card a sheet that it sends as its likeness: a picture in the character's gallery, picked on the card
// with "Use as reference for illustrations" on.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { DB } from "../../../packages/server/src/db/connection.js";

export async function giveCharacterSheet(args: { db: DB; storeDir: string; characterId: string; picture: Buffer }) {
  // Read here, after the test has pointed the process at its temporary store.
  const { createCharacterGalleryStorage } =
    await import("../../../packages/server/src/services/storage/character-gallery.storage.js");
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");
  const filePath = `characters/${args.characterId}/sheet.png`;
  mkdirSync(join(args.storeDir, "gallery", "characters", args.characterId), { recursive: true });
  writeFileSync(join(args.storeDir, "gallery", filePath), args.picture);
  const sheet = await createCharacterGalleryStorage(args.db).create({
    characterId: args.characterId,
    filePath,
    prompt: "",
    provider: "upload",
    model: "",
  });
  assert.ok(sheet);
  await createCharactersStorage(args.db).update(args.characterId, {
    extensions: { characterSheetImageId: sheet.id, useCharacterSheetAsReference: true },
  });
  return sheet;
}
