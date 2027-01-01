// NovelAI V5 Precise Reference per picture (#10229): an avatar goes with "Prefer same outfit" off so the prompt dresses
// the character, a worn outfit's picture with it on, an outfit worn by someone else as NovelAI's Outfit type, and the
// connection can drop the art style (Character instead of Character & Style).
import assert from "node:assert/strict";
import { promises as dns } from "node:dns";
import { mock } from "node:test";
import {
  generateImage,
  resolveNovelAiReferenceCaption,
} from "../../../packages/server/src/services/image/image-generation.js";
import {
  assembleReferencePictures,
  referenceRoleOf,
  type ReferencePicture,
} from "../../../packages/server/src/services/image/reference-budget.js";
import { getSharp } from "../../../packages/server/src/services/image/sharp-runtime.js";
import {
  DEFAULT_NOVELAI_DEFAULTS,
  normalizeImageGenerationProfile,
} from "../../../packages/shared/src/constants/image-generation-defaults.js";
import { wardrobePictureMarks } from "../../../packages/shared/src/utils/wardrobe.js";
import { wardrobeItemSchema } from "../../../packages/shared/src/schemas/wardrobe.schema.js";

// The caption table, as NovelAI's own client sends it (network tab).
const caption = resolveNovelAiReferenceCaption;
assert.equal(caption("identity", "character&style"), "character&style_anyoutfit");
assert.equal(caption("outfit", "character&style"), "character&style");
assert.equal(caption("identity", "character"), "character");
assert.equal(caption("outfit", "character"), "character_mainoutfit");
assert.equal(caption("outfit-only", "character"), "costume");
assert.equal(caption("outfit-only", "character&style"), "costume");
// No role: today's Character & Style with the outfit kept, whatever the connection's type.
assert.equal(caption(undefined, "character"), "character&style");
assert.equal(caption(undefined, "character&style", false), "character&style_anyoutfit");
// No role with the outfit off (the avatar route's likeness pictures, Otome Hearth's people): the connection's type
// holds, so Character drops the art style (Agents #2719).
assert.equal(caption(undefined, "character", false), "character");
// A caller that turns the outfit off (avatar route) turns it off for an outfit picture too; Outfit has no box.
assert.equal(caption("outfit", "character", false), "character");
assert.equal(caption("outfit-only", "character", false), "costume");

// The connection setting defaults to Character & Style and reads back only known values.
assert.equal(DEFAULT_NOVELAI_DEFAULTS.referenceType, "character&style");
const readType = (referenceType: unknown) =>
  normalizeImageGenerationProfile({ version: 1, service: "novelai", novelai: { referenceType } }, "novelai").profile
    .novelai?.referenceType;
assert.equal(readType("character"), "character");
assert.equal(readType("costume"), "character&style");
assert.equal(readType(undefined), "character&style");

// The reference strength defaults to 1 and stays within V5's 0 to 5.
const readStrength = (referenceStrength: unknown) =>
  normalizeImageGenerationProfile({ version: 1, service: "novelai", novelai: { referenceStrength } }, "novelai").profile
    .novelai?.referenceStrength;
assert.deepEqual([undefined, "x", 2.5, 9, -1].map(readStrength), [1, 1, 2.5, 5, 0]);

// On the wire: roles follow their pictures past the style plate and a duplicate, and V4.5 ignores them.
{
  const sharp = await getSharp();
  const sent: Array<Record<string, any>> = [];
  const dnsMock = mock.method(dns, "lookup", async () => [{ address: "8.8.8.8", family: 4 }]);
  const picture = async (r: number) =>
    (
      await sharp({ create: { width: 64, height: 96, channels: 4, background: { r, g: 40, b: 90, alpha: 1 } } })
        .png()
        .toBuffer()
    ).toString("base64");
  const [avatar, outfit, stranger, location, style] = await Promise.all([10, 60, 110, 160, 210].map(picture));
  const output = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#fff" } })
    .png()
    .toBuffer();
  const fetchMock = mock.method(globalThis, "fetch", async (_input: string | URL | Request, init?: RequestInit) => {
    const form = init?.body;
    assert.ok(form instanceof FormData);
    sent.push(JSON.parse(await (form.get("request") as Blob).text()).parameters);
    return new Response(new Uint8Array(output), { status: 200, headers: { "content-type": "image/png" } });
  });
  const captions = () => sent.at(-1)!.director_reference_descriptions.map((entry: any) => entry.caption.base_caption);
  const paint = (model: string, novelai: Record<string, unknown> = {}) =>
    generateImage("novelai", "https://image.novelai.net", "synthetic", "novelai", {
      prompt: "1boy, 1girl, white tank top",
      model,
      referenceImages: [avatar, outfit, avatar, stranger, location],
      referenceRoles: ["identity", "outfit", "identity", "outfit-only", null],
      imageDefaults: { version: 1, service: "novelai", seed: 7, novelai: { ...DEFAULT_NOVELAI_DEFAULTS, ...novelai } },
    });
  try {
    await paint("nai-diffusion-5-full", { styleReferenceImage: style });
    assert.deepEqual(captions(), [
      "style",
      "character&style_anyoutfit",
      "character&style",
      "costume",
      "character&style",
    ]);
    await paint("nai-diffusion-5-full", { referenceType: "character" });
    assert.deepEqual(captions(), ["character", "character_mainoutfit", "costume", "character&style"]);
    assert.deepEqual(sent.at(-1)!.director_reference_strength_values, [1, 1, 1, 1]);
    // A raised strength reaches every picture but the style plate; V4.5 takes at most 1.
    await paint("nai-diffusion-5-full", { styleReferenceImage: style, referenceStrength: 2.5 });
    assert.deepEqual(sent.at(-1)!.director_reference_strength_values, [0.6, 2.5, 2.5, 2.5, 2.5]);
    await paint("nai-diffusion-4-5-full", { referenceStrength: 2.5 });
    assert.deepEqual(sent.at(-1)!.director_reference_strength_values, [1, 1, 1, 1]);
    await paint("nai-diffusion-4-5-full", { referenceType: "character" });
    assert.deepEqual(captions(), ["character&style", "character&style", "character&style", "character&style"]);
  } finally {
    fetchMock.mock.restore();
    dnsMock.mock.restore();
  }
}

// A wardrobe picture keeps "Only the outfit"; anything but true reads as unset, and the picture survives.
{
  const path = "/api/lorebooks/entry-images/0f8fad5b-d9cb-469f-a165-70867728950e.png";
  const item = (outfitOnly: unknown) =>
    wardrobeItemSchema.parse({
      id: "o1",
      name: "Borrowed coat",
      mode: "outfit",
      images: [{ path, caption: "", outfitOnly }],
    }).images;
  assert.deepEqual(item(true), [{ path, caption: "", outfitOnly: true }]);
  for (const value of ["yes", false, undefined]) {
    const [kept] = item(value) ?? [];
    assert.equal(kept?.path, path);
    assert.equal(kept?.outfitOnly, undefined);
  }
}

// Chat pictures: main and Form pictures are who the character is, a worn outfit keeps its clothes, location and
// lorebook pictures get no role. The roles stay with their pictures through a budget cut.
{
  assert.equal(referenceRoleOf({ kind: "requested" }), "identity");
  assert.equal(referenceRoleOf({ kind: "cast" }), "identity");
  assert.equal(referenceRoleOf({ kind: "persona" }), "identity");
  assert.equal(referenceRoleOf({ kind: "form" }), "identity");
  assert.equal(referenceRoleOf({ kind: "outfit" }), "outfit");
  assert.equal(referenceRoleOf({ kind: "outfit", outfitOnly: true }), "outfit-only");
  assert.equal(referenceRoleOf({ kind: "location" }), null);
  assert.equal(referenceRoleOf({ kind: "lorebook" }), null);

  const cast: ReferencePicture[] = [
    { image: "ava", name: "Ava", kind: "cast" },
    { image: "coat", name: "Ava coat", kind: "outfit", outfitOnly: true },
    { image: "ben", name: "Ben", kind: "requested" },
  ];
  const lore = async () => [{ image: "sword", name: "sword", kind: "lorebook" as const }];
  const all = await assembleReferencePictures({ location: "inn", cast, readLorebook: lore, room: null });
  assert.deepEqual(all.images, ["inn", "ava", "coat", "ben", "sword"]);
  assert.deepEqual(all.roles, [null, "identity", "outfit-only", "identity", null]);
  const cut = await assembleReferencePictures({ location: "inn", cast, readLorebook: lore, room: 3 });
  assert.deepEqual(cut.images, ["ava", "coat", "ben"]);
  assert.deepEqual(cut.roles, ["identity", "outfit-only", "identity"]);
}

// Regenerate re-reads wardrobe pictures by path; the card says which are "Only the outfit" (a Form never is).
{
  const pic = (n: number) => `/api/lorebooks/entry-images/0f8fad5b-d9cb-469f-a165-7086772895${n}0.png`;
  const card = {
    extensions: {
      wardrobe: {
        items: [
          { id: "a", name: "Coat", mode: "outfit", images: [{ path: pic(1), outfitOnly: true }, { path: pic(2) }] },
          { id: "b", name: "Wolf", mode: "transformation", images: [{ path: pic(3), outfitOnly: true }] },
        ],
      },
    },
  };
  assert.deepEqual(wardrobePictureMarks(card), { formPaths: [pic(3)], outfitOnlyPaths: [pic(1)] });
  assert.deepEqual(wardrobePictureMarks({}), { formPaths: [], outfitOnlyPaths: [] });
}

console.log("novelai-prompt-outfit regression passed");
