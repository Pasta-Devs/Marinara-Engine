import assert from "node:assert/strict";
import {
  assembleReferencePictures,
  fitReferencesToBudget,
  recordedReferenceIds,
  referencePictureRoom,
  type ReferencePicture,
} from "../../../packages/server/src/services/image/reference-budget.js";
import { DEFAULT_NOVELAI_DEFAULTS } from "../../../packages/shared/src/constants/image-generation-defaults.js";

// #10227: a NovelAI connection's reference budget, and the order a chat picture's references are cut in.

const picture = (name: string, kind: ReferencePicture["kind"], extra: Partial<ReferencePicture> = {}) =>
  ({ image: `img-${name}`, name, kind, ...extra }) satisfies ReferencePicture;
const names = (pictures: readonly ReferencePicture[]) => pictures.map((entry) => entry.name);

// Room: only NovelAI has a budget; its style reference takes one; 0 is no room at all.
{
  const novelai = (novelaiDefaults: Partial<typeof DEFAULT_NOVELAI_DEFAULTS>) => ({
    version: 1 as const,
    service: "novelai" as const,
    seed: -1,
    novelai: { ...DEFAULT_NOVELAI_DEFAULTS, ...novelaiDefaults },
  });
  assert.equal(referencePictureRoom(null), null);
  assert.equal(referencePictureRoom({ version: 1, service: "comfyui", seed: -1 }), null, "other services: no budget");
  assert.equal(referencePictureRoom(novelai({})), null, "an empty budget is no budget");
  assert.equal(referencePictureRoom(novelai({ referenceBudget: 3 })), 3);
  assert.equal(referencePictureRoom(novelai({ referenceBudget: 3, styleReferenceImage: "style" })), 2);
  assert.equal(referencePictureRoom(novelai({ referenceBudget: 1, styleReferenceImage: "style" })), 0);
  assert.equal(referencePictureRoom(novelai({ referenceBudget: 0, styleReferenceImage: "style" })), 0);
}

// Fit: order kept, lowest priority dropped first, the last of a kind when several tie.
{
  const all = [
    picture("location", "location"),
    picture("Kai", "cast"),
    picture("Raven", "requested"),
    picture("Raven outfit", "outfit"),
    picture("Raven form 2", "form"),
    picture("Fel", "persona"),
    picture("lore 1", "lorebook"),
    picture("lore 2", "lorebook"),
  ];
  assert.deepEqual(names(fitReferencesToBudget(all, null)), names(all), "no budget: everything");
  assert.deepEqual(names(fitReferencesToBudget(all, 7)), names(all.slice(0, 7)), "the last lorebook picture first");
  assert.deepEqual(
    names(fitReferencesToBudget(all, 4)),
    ["Kai", "Raven", "Raven outfit", "Fel"],
    "lorebook, then location, then a Form's later picture",
  );
  assert.deepEqual(names(fitReferencesToBudget(all, 3)), ["Kai", "Raven", "Fel"], "then Outfit pictures");
  assert.deepEqual(names(fitReferencesToBudget(all, 2)), ["Kai", "Raven"], "then the persona");
  assert.deepEqual(names(fitReferencesToBudget(all, 1)), ["Raven"], "a named character beats a prompt match");
  assert.deepEqual(fitReferencesToBudget(all, 0), []);
}

// Assemble: without a budget the list is as before the budget; with one, the fit picks and the lines follow.
{
  const cast = [
    picture("Raven", "requested", { wardrobePath: "/form.png", replacesId: "raven" }),
    picture("Kai", "cast"),
    picture("Raven outfit", "outfit", { wardrobePath: "/coat.png" }),
  ];
  const lore = [
    picture("Tower", "lorebook", { lorebookPath: "/tower.png" }),
    picture("Sword", "lorebook", { lorebookPath: "/sword.png" }),
    picture("Moon", "lorebook", { lorebookPath: "/moon.png" }),
  ];
  const rooms: number[] = [];
  const readLorebook = async (room: number) => {
    rooms.push(room);
    return lore.slice(0, room);
  };

  const before = await assembleReferencePictures({ location: "loc", cast, readLorebook, room: null });
  assert.deepEqual(before.images, ["loc", "img-Raven", "img-Kai", "img-Raven outfit", "img-Tower", "img-Sword"]);
  assert.equal(rooms.at(-1), 2, "lorebook pictures fill what six leaves");
  assert.equal(before.locationKept, true);
  assert.deepEqual(before.wardrobeImagePaths, ["/form.png", "/coat.png"]);
  assert.deepEqual(before.wardrobeReplacedIds, ["raven"]);
  assert.match(before.castLine ?? "", /of Raven, Kai, Raven outfit\./);
  assert.match(before.lorebookLine ?? "", /for Tower; Sword\./);

  const readsBefore = rooms.length;
  const budgeted = await assembleReferencePictures({ location: "loc", cast, readLorebook, room: 2 });
  assert.equal(rooms.length, readsBefore, "no room left: lorebook pictures aren't read at all");
  assert.deepEqual(budgeted.images, ["img-Raven", "img-Kai"], "main pictures stay, everything else goes");
  assert.equal(budgeted.locationKept, false, "no location line or record for a dropped location");
  assert.equal(budgeted.lorebookLine, null);
  assert.deepEqual(budgeted.lorebook, []);
  assert.deepEqual(budgeted.wardrobeImagePaths, ["/form.png"], "the record names only what went out");
  assert.match(budgeted.castLine ?? "", /of Raven, Kai\./);

  const roomy = await assembleReferencePictures({ location: "loc", cast, readLorebook, room: 5 });
  assert.deepEqual(roomy.images, ["loc", "img-Raven", "img-Kai", "img-Raven outfit", "img-Tower"]);
  assert.deepEqual(
    roomy.lorebook.map((entry) => entry.lorebookPath),
    ["/tower.png"],
  );

  const capped = await assembleReferencePictures({ location: null, cast, readLorebook, room: 12 });
  assert.equal(capped.images.length, 6, "a budget above six never sends more than six");

  const none = await assembleReferencePictures({ location: null, cast: [], readLorebook: null, room: 0 });
  assert.deepEqual(none.images, []);
  assert.equal(none.castLine, null);
}

// The record names only the faces that went out under a budget, so Regenerate brings back the named character, not
// whoever comes first in cast order (local CodeRabbit, #10228).
{
  const cast = [
    picture("A", "cast", { ownerId: "a" }),
    picture("B", "requested", { ownerId: "b" }),
    picture("Fel", "persona", { ownerId: "fel" }),
  ];
  const selected = { characterIds: ["a", "b"], personaId: "fel" };
  const budgeted = await assembleReferencePictures({ location: null, cast, room: 1 });
  assert.deepEqual(budgeted.keptCharacterIds, ["b"]);
  assert.equal(budgeted.personaKept, false);
  assert.deepEqual(recordedReferenceIds(budgeted, selected, 1), {
    referenceCharacterIds: ["b"],
    referencePersonaId: null,
  });
  const open = await assembleReferencePictures({ location: null, cast, room: null });
  assert.deepEqual(
    recordedReferenceIds(open, selected, null),
    { referenceCharacterIds: ["a", "b"], referencePersonaId: "fel" },
    "without a budget the record is as before",
  );
}
