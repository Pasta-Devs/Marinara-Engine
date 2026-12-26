// Character cards in and out: merging an imported card into the saved one, the V2 export with its embedded sprites
// and their limits, gallery references on update, validating card data on save and on native import, and card JSON
// stored in compressed zTXt PNG chunks.
import assert from "node:assert/strict";
import { buildCompatibleCharacterExport } from "../../../packages/server/src/services/characters/card-export.js";
import { validateCharacterGalleryReferences } from "../../../packages/server/src/services/characters/card-extensions.js";
import {
  embeddedSpriteSizesAreWithinLimits,
  MAX_EMBEDDED_SPRITE_COUNT,
} from "../../../packages/server/src/services/import/marinara.importer.js";
import { takeEmbeddedMarinaraSprites } from "../../../packages/server/src/services/import/st-character.importer.js";
import { characterDataSchema, updateCharacterSchema } from "../../../packages/shared/src/schemas/character.schema.js";
import { MAX_FILE_SIZES } from "../../../packages/shared/src/constants/defaults.js";
import { normalizeNativeCharacterData } from "../../../packages/server/src/services/import/marinara.importer.js";
import {
  listEmbeddedCardChanges,
  mergeEmbeddedCharacterCardFields,
} from "../../../packages/client/src/lib/character-import.js";
import { type CharacterData } from "../../../packages/shared/src/index.js";

const existingCharacterCard = {
  name: "Old name",
  description: "Old description",
  personality: "Keep this personality",
  scenario: "Old scenario",
  first_mes: "Old greeting",
  mes_example: "Old example",
  creator_notes: "Old notes",
  system_prompt: "Old system prompt",
  post_history_instructions: "Old reminder",
  tags: ["old-tag"],
  creator: "Old creator",
  character_version: "1.0",
  alternate_greetings: ["Old alternate"],
  extensions: {
    talkativeness: 0.5,
    fav: true,
    world: "Old world",
    depth_prompt: { prompt: "Keep depth", depth: 4, role: "system" },
    backstory: "Old backstory",
    appearance: "Old appearance",
    nameColor: "#123456",
  },
  character_book: null,
} satisfies CharacterData;
const replacedCharacterCard = mergeEmbeddedCharacterCardFields(existingCharacterCard, {
  spec: "chara_card_v3",
  data: {
    name: "Updated name",
    description: "Updated description",
    scenario: "",
    tags: ["updated-tag"],
    extensions: { backstory: "Updated backstory", appearance: "Updated appearance" },
  },
});
assert.ok(replacedCharacterCard, "Embedded character metadata must be recognized during avatar replacement");
assert.equal(replacedCharacterCard.name, "Updated name");
assert.equal(replacedCharacterCard.description, "Updated description");
assert.equal(replacedCharacterCard.scenario, "", "Explicitly cleared card fields must stay cleared");
assert.deepEqual(replacedCharacterCard.tags, ["updated-tag"]);
assert.equal(replacedCharacterCard.extensions.backstory, "Updated backstory");
assert.equal(replacedCharacterCard.extensions.appearance, "Updated appearance");
assert.equal(replacedCharacterCard.personality, "Keep this personality", "Missing card fields must remain untouched");
assert.equal(replacedCharacterCard.extensions.nameColor, "#123456", "Local display extensions must be preserved");

// Avatar upload asks before applying an embedded card (#10056), and only when applying it would change something.
assert.deepEqual(
  listEmbeddedCardChanges(existingCharacterCard, {
    spec: "chara_card_v3",
    data: {
      name: "Updated name",
      description: "Updated description",
      scenario: "",
      tags: ["updated-tag"],
      extensions: { backstory: "Updated backstory", appearance: "Updated appearance" },
    },
  }),
  ["name", "description", "scenario", "tags", "backstory", "appearance"],
  "The question must list exactly the fields the card would change",
);
assert.deepEqual(
  listEmbeddedCardChanges(existingCharacterCard, {
    spec: "chara_card_v2",
    data: {
      name: "Old name",
      description: "Old description",
      tags: ["old-tag"],
      alternate_greetings: ["Old alternate"],
      extensions: { world: "Old world", depth_prompt: { prompt: "Keep depth", depth: 4, role: "system" } },
    },
  }),
  [],
  "Re-uploading the card's own picture must not ask",
);
assert.deepEqual(
  listEmbeddedCardChanges(existingCharacterCard, { char_name: "Old name", char_persona: "Legacy persona" }),
  ["description"],
  "Legacy V1 field names count as changes too",
);
assert.deepEqual(
  listEmbeddedCardChanges(existingCharacterCard, { spec: "chara_card_v2", data: { unrelated: true } }),
  [],
  "A card with no known fields changes nothing",
);
assert.deepEqual(
  listEmbeddedCardChanges(
    { ...existingCharacterCard, tags: ["old-tag", "my-own-tag"] },
    { spec: "chara_card_v2", data: { tags: ["old-tag"] } },
  ),
  [],
  "The card update keeps your own tags, so card tags you already have are no change",
);
const portableSprites = [
  { filename: "happy.png", data: "data:image/png;base64,iVBORw0KGgo=" },
  { filename: "full_idle.webp", data: "data:image/webp;base64,UklGRg==" },
];
const compatibleSpriteSource = {
  name: "Portable Sprite Card",
  extensions: {
    characterSheetImageId: "local-gallery-id",
    useCharacterSheetAsReference: true,
    marinara: { retained: true },
  },
};
const compatibleSpriteCard = buildCompatibleCharacterExport(compatibleSpriteSource, portableSprites);
const portableIdentitySource = {
  name: "Portable identity",
  description: "Original <description> & formatting.",
  extensions: { backstory: "A history.\nWith a second line.", appearance: "Silver hair.", retained: true },
};
const portableIdentity = buildCompatibleCharacterExport(portableIdentitySource);
assert.equal(
  portableIdentity.data.description,
  "Original <description> & formatting.\n\nBackstory:\nA history.\nWith a second line.\n\nAppearance:\nSilver hair.",
  "V2 JSON and PNG exports include Marinara-only identity fields in the standard description",
);
assert.equal(portableIdentity.data.extensions.backstory, undefined);
assert.equal(portableIdentity.data.extensions.appearance, undefined);
assert.equal(portableIdentity.data.extensions.retained, true);
assert.equal(portableIdentitySource.extensions.backstory, "A history.\nWith a second line.");
assert.equal(portableIdentitySource.description, "Original <description> & formatting.");
assert.equal(
  buildCompatibleCharacterExport(portableIdentity.data).data.description,
  portableIdentity.data.description,
  "re-exporting a compatible card must not duplicate the merged identity fields",
);
// The "Imported" / source tags an import adds are this library's bookkeeping: compatible cards leave them out.
{
  const imported = {
    name: "Wren",
    tags: ["fantasy", "Imported", "ST", "Chub", "tavern"],
    extensions: { importMetadata: { importedCreatorNotes: "" }, botBrowserSource: "chub:wren" },
  };
  assert.deepEqual(buildCompatibleCharacterExport(imported).data.tags, ["fantasy", "tavern"]);
  assert.deepEqual(imported.tags, ["fantasy", "Imported", "ST", "Chub", "tavern"], "the stored card keeps its tags");
  const madeHere = { name: "Notes", tags: ["ST", "Imported"], extensions: {} };
  assert.deepEqual(
    buildCompatibleCharacterExport(madeHere).data.tags,
    ["ST", "Imported"],
    "a card made in this library keeps the tags its author gave it",
  );
}
// A greeting added and left empty would be a blank swipe in other apps (QC panel 3, p3-13).
{
  const exported = buildCompatibleCharacterExport({
    description: "",
    alternate_greetings: ["Hello", "", "  \n"],
    group_only_greetings: ["", "Hi all"],
    extensions: {},
  }).data as Record<string, unknown>;
  assert.deepEqual(exported.alternate_greetings, ["Hello"], "blank alternate greetings stay out of exports");
  assert.deepEqual(exported.group_only_greetings, ["Hi all"], "blank group-only greetings stay out of exports");
}
assert.equal(
  buildCompatibleCharacterExport({ description: "Unchanged", extensions: {} }).data.description,
  "Unchanged",
);
{
  // A sprite set an older import left in the stored card stays home unless this export adds sprites (p10-07).
  const stale = buildCompatibleCharacterExport({
    description: "",
    extensions: {
      marinara: { sprites: [{ filename: "a.png", data: "data:image/png;base64,AA==" }], spriteCatalog: {} },
    },
  }).data.extensions.marinara as Record<string, unknown>;
  assert.equal(Object.hasOwn(stale, "sprites"), false, "stored embedded sprites are not exported again");
  assert.equal(Object.hasOwn(stale, "spriteCatalog"), false);
}
assert.equal(
  compatibleSpriteSource.extensions.characterSheetImageId,
  "local-gallery-id",
  "compatible export must not mutate local-only source extensions",
);
assert.equal(compatibleSpriteSource.extensions.useCharacterSheetAsReference, true);
assert.deepEqual(
  (compatibleSpriteCard.data.extensions.marinara as Record<string, unknown>).sprites,
  portableSprites,
  "compatible PNG metadata must carry the character sprite set",
);
// The Title / comment of the card's row is the only one an export sends (#11584).
const staleTitleSource = { name: "Title", extensions: { marinara: { comment: "Stale", retained: true } } };
const exportedMarinara = (comment?: string | null) =>
  buildCompatibleCharacterExport(staleTitleSource, [], { comment }).data.extensions.marinara;
const exportedBy = "marinara-engine";
assert.deepEqual(exportedMarinara("Modern AU version"), { comment: "Modern AU version", retained: true, exportedBy });
assert.deepEqual(
  exportedMarinara(""),
  { retained: true, exportedBy },
  "an empty title is not written, nor a stale one",
);
assert.deepEqual(exportedMarinara(), { retained: true, exportedBy });
assert.equal(staleTitleSource.extensions.marinara.comment, "Stale", "the export does not change the stored card");
assert.deepEqual(
  buildCompatibleCharacterExport({ name: "Plain", extensions: {} }).data.extensions.marinara,
  { exportedBy },
  "a card without a title or sprites carries only the export marker",
);
const importedSpriteCard = structuredClone(compatibleSpriteCard) as unknown as Record<string, unknown>;
assert.deepEqual(
  takeEmbeddedMarinaraSprites(importedSpriteCard),
  portableSprites,
  "Marinara must recover its embedded sprite set from a compatible PNG card",
);
const importedSpriteExtensions = (importedSpriteCard.data as Record<string, unknown>).extensions as Record<
  string,
  unknown
>;
assert.equal(
  Object.hasOwn(importedSpriteExtensions.marinara as Record<string, unknown>, "sprites"),
  false,
  "embedded sprite binaries must be removed before character metadata is stored",
);
assert.equal(embeddedSpriteSizesAreWithinLimits([MAX_FILE_SIZES.SPRITE]), true);
assert.equal(embeddedSpriteSizesAreWithinLimits([MAX_FILE_SIZES.SPRITE + 1]), false);
assert.equal(
  embeddedSpriteSizesAreWithinLimits(Array(4).fill(MAX_FILE_SIZES.SPRITE)),
  false,
  "aggregate sprite bytes must be limited independently of the per-sprite ceiling",
);
assert.equal(embeddedSpriteSizesAreWithinLimits(Array(MAX_EMBEDDED_SPRITE_COUNT + 1).fill(0)), false);
const ownedGalleryUpdate = {
  extensions: { characterSheetImageId: "owned-image", useCharacterSheetAsReference: true },
};
assert.equal(
  await validateCharacterGalleryReferences("character-a", ownedGalleryUpdate, async () => ({
    characterId: "character-a",
  })),
  ownedGalleryUpdate,
  "A character-owned gallery reference must remain unchanged",
);
const foreignGalleryUpdate = await validateCharacterGalleryReferences(
  "character-a",
  { extensions: { characterSheetImageId: "foreign-image", useCharacterSheetAsReference: true } },
  async () => ({ characterId: "character-b" }),
);
assert.deepEqual(
  foreignGalleryUpdate.extensions,
  { characterSheetImageId: null, useCharacterSheetAsReference: false },
  "A foreign gallery reference must be cleared before character data is persisted",
);
assert.deepEqual(
  updateCharacterSchema.parse({
    data: {
      extensions: { fav: true, depth_prompt: { prompt: "Updated only" } },
      character_book: { name: "Renamed" },
    },
  }).data,
  {
    extensions: { fav: true, depth_prompt: { prompt: "Updated only" } },
    character_book: { name: "Renamed" },
  },
  "Character PATCH parsing must not materialize omitted nested defaults",
);
assert.equal(
  characterDataSchema.parse({ name: "  Trimmed Character  " }).name,
  "Trimmed Character",
  "Character validation must trim leading and trailing name whitespace",
);
assert.equal(
  updateCharacterSchema.parse({ data: { name: "  Renamed Character  " } }).data.name,
  "Renamed Character",
  "Character rename validation must trim leading and trailing whitespace",
);
assert.equal(
  normalizeNativeCharacterData({}),
  null,
  "A native character import without the required name must fail before persistence",
);
const normalizedNativeCharacter = normalizeNativeCharacterData({
  name: "Legacy",
  character_book: {
    name: "Archive",
    custom_top_level_property: "preserved",
  },
});
assert.ok(normalizedNativeCharacter);
assert.equal(normalizedNativeCharacter.description, "");
assert.equal(normalizedNativeCharacter.character_book?.entries.length, 0);
assert.equal(
  (normalizedNativeCharacter.character_book as Record<string, unknown>).custom_top_level_property,
  "preserved",
  "Native import normalization must preserve unknown embedded-lorebook properties",
);

// Issue #4002 — Character Tavern stores card JSON in zTXt (zlib-compressed)
// PNG chunks; every card-parsing path must read them, and export must strip
// stale ones so re-exported cards cannot carry outdated compressed data.
{
  const { deflateSync, crc32: zlibCrc32 } = await import("node:zlib");
  const { parsePngCharacterCard } = await import("../../../packages/client/src/lib/png-parser.js");
  const { createMinimalPng, extractCharaFromPng, injectTextChunk } =
    await import("../../../packages/server/src/utils/png-chunks.js");

  const pngChunk = (type: string, data: Buffer) => {
    const typeBytes = Buffer.from(type, "ascii");
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlibCrc32(Buffer.concat([typeBytes, data])) >>> 0);
    return Buffer.concat([length, typeBytes, data, crc]);
  };
  const card = { spec: "chara_card_v3", spec_version: "3.0", data: { name: "Tavern Import", description: "zTXt" } };
  const base64Card = Buffer.from(JSON.stringify(card), "utf8").toString("base64");
  const ztxtData = Buffer.concat([
    Buffer.from("chara", "ascii"),
    Buffer.from([0, 0]),
    deflateSync(Buffer.from(base64Card, "ascii")),
  ]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = Buffer.from([0x78, 0x01, 0x62, 0x60, 0x60, 0x60, 0x60, 0x00, 0x00, 0x00, 0x05, 0x00, 0x01]);
  const ztxtPng = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("zTXt", ztxtData),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);

  const serverParsed = extractCharaFromPng(ztxtPng);
  assert.equal(
    (serverParsed as { data?: { name?: string } } | null)?.data?.name,
    "Tavern Import",
    "Server import must extract character JSON from zTXt chunks",
  );

  const clientParsed = await parsePngCharacterCard(
    new File([new Uint8Array(ztxtPng)], "card.png", { type: "image/png" }),
  );
  assert.equal(
    (clientParsed.json as { data?: { name?: string } }).data?.name,
    "Tavern Import",
    "Client Card Browser import must extract character JSON from zTXt chunks",
  );

  const largeCard = {
    ...card,
    data: {
      ...card.data,
      name: "Large Gallery Import",
      description: "x".repeat(100 * 1024),
    },
  };
  const largeCardText = Buffer.from(JSON.stringify(largeCard), "utf8").toString("base64");
  const largeZtxtData = Buffer.concat([
    Buffer.from("chara", "ascii"),
    Buffer.from([0, 0]),
    deflateSync(Buffer.from(largeCardText, "ascii")),
  ]);
  const largeZtxtPng = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", ihdr),
    pngChunk("zTXt", largeZtxtData),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
  assert.equal(
    (extractCharaFromPng(largeZtxtPng) as { data?: { description?: string } } | null)?.data?.description?.length,
    100 * 1024,
    "Server import must accept valid zTXt card metadata below the decompression limit",
  );
  const largeClientParsed = await parsePngCharacterCard(
    new File([new Uint8Array(largeZtxtPng)], "large-card.png", { type: "image/png" }),
  );
  assert.equal(
    (largeClientParsed.json as { data?: { description?: string } }).data?.description?.length,
    100 * 1024,
    "Client import must accept valid zTXt card metadata below the decompression limit",
  );

  const reExported = injectTextChunk(ztxtPng, "chara", Buffer.from(JSON.stringify({ fresh: true })).toString("base64"));
  assert.equal(
    reExported.includes(deflateSync(Buffer.from(base64Card, "ascii"))),
    false,
    "Export must strip stale zTXt chara chunks instead of shipping outdated data",
  );

  // A card written into the blank export picture reads back whole, and every chunk written carries zlib's CRC.
  const writtenPng = injectTextChunk(createMinimalPng(), "chara", base64Card);
  assert.deepEqual(extractCharaFromPng(writtenPng), card, "A written chara chunk must read back as the same card");
  for (let at = 8; at < writtenPng.length;) {
    const length = writtenPng.readUInt32BE(at);
    assert.equal(
      writtenPng.readUInt32BE(at + 8 + length),
      zlibCrc32(writtenPng.subarray(at + 4, at + 8 + length)),
      `The written ${writtenPng.toString("ascii", at + 4, at + 8)} chunk must carry a valid CRC`,
    );
    at += 12 + length;
  }

  // Issue #10438 — Batch ZIP exports (including binary PNG cards) round-trip through client ZIP unpacking,
  // while single .marinara packages (with data.json at root) are detected as packages rather than batch archives.
  const { singleChunk, streamExportZip } = await import("../../../packages/server/src/utils/export-stream.js");
  const { isMarinaraPackageZip, readFilesFromZip } = await import("../../../packages/client/src/lib/read-zip-text.js");
  const collectStream = async (readable: NodeJS.ReadableStream) => {
    const chunks: Buffer[] = [];
    for await (const chunk of readable) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    return Buffer.concat(chunks);
  };

  const batchZipBuffer = await collectStream(
    streamExportZip(
      (async function* () {
        yield { stem: "Alice", extension: "png", content: singleChunk(ztxtPng) };
        yield { stem: "Bob", extension: "json", content: singleChunk(JSON.stringify({ name: "Bob" })) };
      })(),
    ),
  );
  const batchZipFile = new File([new Uint8Array(batchZipBuffer)], "compatible-png-characters.zip", {
    type: "application/zip",
  });
  assert.equal(
    await isMarinaraPackageZip(batchZipFile),
    false,
    "A batch export ZIP without data.json at root must not be mistaken for a single .marinara package",
  );
  const unpacked = await readFilesFromZip(batchZipFile, [".json", ".png", ".charx", ".marinara"]);
  assert.deepEqual(
    unpacked.map((file) => file.name),
    ["Alice.png", "Bob.json"],
  );
  assert.deepEqual(
    Buffer.from(await unpacked[0]!.arrayBuffer()),
    ztxtPng,
    "Binary PNG card bytes must survive batch ZIP export and client unpack intact",
  );
  assert.deepEqual(JSON.parse(await unpacked[1]!.text()), { name: "Bob" });

  const packageZipBuffer = await collectStream(
    streamExportZip(
      (async function* () {
        yield {
          stem: "data",
          extension: "json",
          content: singleChunk(JSON.stringify({ version: 1, type: "marinara_character" })),
        };
      })(),
    ),
  );
  const packageZipFile = new File([new Uint8Array(packageZipBuffer)], "Alice.marinara", {
    type: "application/zip",
  });
  assert.equal(
    await isMarinaraPackageZip(packageZipFile),
    true,
    "A single .marinara package with a native envelope in data.json must be recognized as a package",
  );

  const batchWithDataCardBuffer = await collectStream(
    streamExportZip(
      (async function* () {
        yield { stem: "data", extension: "json", content: singleChunk(JSON.stringify({ name: "Data" })) };
        yield { stem: "Alice", extension: "json", content: singleChunk(JSON.stringify({ name: "Alice" })) };
      })(),
    ),
  );
  const batchWithDataCardFile = new File([new Uint8Array(batchWithDataCardBuffer)], "compatible-characters.zip", {
    type: "application/zip",
  });
  assert.equal(
    await isMarinaraPackageZip(batchWithDataCardFile),
    false,
    "A batch export ZIP containing a card named data.json must not be mistaken for a single .marinara package",
  );
}
