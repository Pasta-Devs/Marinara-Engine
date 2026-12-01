import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CatalogSprite, CharacterSpriteCatalog } from "../../../packages/shared/src/index.js";

// #10076: a worn wardrobe item's sprite folder narrows what the Expression Engine may pick.
const directory = mkdtempSync(join(tmpdir(), "marinara-wardrobe-sprites-"));
process.env.DATA_DIR = join(directory, "data");

try {
  const { narrowSpritesToFolder } = await import("../../../packages/server/src/services/game/sprite.service.ts");
  const sprite = (expression: string, label: string, folderId: string | null): CatalogSprite => ({
    expression,
    label,
    folderId,
    filename: `${expression}.png`,
    url: `/sprites/x/${expression}.png`,
    folderName: null,
  });
  const catalog: CharacterSpriteCatalog = {
    folders: [
      { id: "pj", name: "Pyjamas", category: "expressions" },
      { id: "pj-body", name: "pyjamas", category: "full-body" },
      { id: "coat", name: "Coat", category: "expressions" },
      { id: "front", name: "Front view", category: "expressions" },
    ],
    sprites: [
      sprite("happy", "happy", null),
      sprite("happy_talk", "happy_talk", null),
      sprite("angry", "angry", null),
      sprite("happy_pajamas", "happy", "pj"),
      sprite("sad_pajamas", "sad", "pj"),
      sprite("happy_coat", "happy", "coat"),
      sprite("full_idle", "full_idle", null),
      sprite("full_wave", "full_wave", null),
      sprite("full_idle_pajamas", "full_idle", "pj-body"),
      sprite("surprised_front", "surprised", "front"),
    ],
  };
  const handles = (folderId: string | null | undefined) =>
    narrowSpritesToFolder(catalog, folderId)
      .map((entry) => entry.expression)
      .sort();

  assert.deepEqual(
    handles("pj"),
    ["angry", "full_idle_pajamas", "full_wave", "happy_pajamas", "sad_pajamas", "surprised_front"],
    "the folder's sprites, plain ones for what it lacks, a filed one only when no plain one exists, and the same-named body folder",
  );
  assert.equal(handles("pj").includes("happy_coat"), false, "another outfit's take on a covered expression stays out");
  assert.equal(
    handles("pj").includes("happy_talk"),
    false,
    "a covered expression drops its plain frames too, so faces don't mix outfits",
  );
  assert.deepEqual(
    handles("pj-body"),
    handles("pj"),
    "a link to the full-body folder finds the faces folder of the same name",
  );
  assert.deepEqual(
    handles("coat"),
    ["angry", "full_idle", "full_wave", "happy_coat", "sad_pajamas", "surprised_front"],
    "no full-body folder for the outfit: plain bodies win over another outfit's; with no plain sad, any folder's fills in",
  );
  // A sprite without a folderId field at all (not null) is unfiled too, also when the family has no folder.
  const loose = { ...sprite("full_jump", "full_jump", null), folderId: undefined } as unknown as CatalogSprite;
  assert.equal(
    narrowSpritesToFolder({ ...catalog, sprites: [...catalog.sprites, loose] }, "coat").includes(loose),
    true,
  );
  assert.equal(narrowSpritesToFolder(catalog, "gone"), catalog.sprites, "a folder that is gone means no folder");
  assert.equal(narrowSpritesToFolder(catalog, null), catalog.sprites, "nothing worn: every sprite");
} finally {
  rmSync(directory, { recursive: true, force: true });
}

console.log("wardrobe sprites regression passed");
