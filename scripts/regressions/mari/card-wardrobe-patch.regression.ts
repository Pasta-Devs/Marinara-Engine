// #10163: Mari sent `wardrobe` at the top of a character.update patch. It was stored at data.wardrobe, which
// nothing reads, and the row-equality read-back still said "verified", so she told the user a Form was added that
// the card never showed. A top-level wardrobe now lands in extensions.wardrobe, and a write the card would not
// show (a stray top-level key, an item the schema drops, items a replacing list removes) comes back as a notice.
// Drives the REAL MariDbService app_data actions against a file-native store.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { characterDataSchema } from "../../../packages/shared/src/schemas/character.schema.js";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import { characters } from "../../../packages/server/src/db/schema/characters.js";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";

type Result = {
  ok?: boolean;
  error?: string;
  readBack?: { status?: string };
  validation?: { notices?: Array<{ message: string }> };
};

const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const dir = mkdtempSync(join(tmpdir(), "marinara-card-wardrobe-patch-"));
process.env.FILE_STORAGE_DIR = dir;

const casual = { id: "casual", name: "Casual", mode: "outfit", prose: "Jeans and a hoodie." };
const blush = { id: "ultra-blush", name: "Ultra-Blush", mode: "transformation", prose: "Glowing pink skin." };

try {
  const db = await createFileNativeDB();
  try {
    const mari = new MariDbService(db);
    const run = async (envelope: Record<string, unknown>) => {
      const result = (await mari.executeAction(envelope as never)) as Result;
      assert.equal(result.ok, true, `${String(envelope.action)} failed: ${String(result.error ?? "")}`);
      return { result, notices: (result.validation?.notices ?? []).map((notice) => notice.message) };
    };
    const readData = async (id: string) => {
      const [row] = await db.select().from(characters).where(eq(characters.id, id));
      assert.ok(row, `${id} exists`);
      return (typeof row.data === "string" ? JSON.parse(row.data) : row.data) as Record<string, unknown> & {
        extensions?: Record<string, unknown>;
      };
    };
    // What the card shows: the stored data through the card schema, which reads only extensions.wardrobe.
    const shownItems = async (id: string) =>
      (characterDataSchema.parse(await readData(id)).extensions.wardrobe?.items ?? []).map((item) => item.name);

    // An ordinary whole card carries no notice: the stray-key check must not nag on every save.
    const whole = await run({
      action: "character.create",
      characterId: "whole",
      data: {
        name: "Whole",
        summary: "A full card.",
        description: "A ranger.",
        personality: "Quiet.",
        scenario: "A forest.",
        firstMes: "Hello.",
        creatorNotes: "Notes.",
        backstory: "Grew up in the woods.",
        appearance: "Green cloak.",
        aboutMe: "Likes owls.",
        publicFace: "A ranger.",
        tags: ["ranger"],
        comment: "test",
        wardrobe: { items: [casual] },
      },
    });
    assert.deepEqual(whole.notices, [], `a whole card carries no notice: ${JSON.stringify(whole.notices)}`);
    assert.deepEqual(await shownItems("whole"), ["Casual"], "character.create routes a top-level wardrobe");

    const id = "jessica";
    await run({
      action: "character.create",
      characterId: id,
      data: { name: "Jessica", extensions: { wardrobe: { items: [casual] } } },
    });
    assert.deepEqual(await shownItems(id), ["Casual"], "the seeded outfit shows");

    // The live failure: the whole list, sent at the top of the patch.
    const added = await run({
      action: "character.update",
      characterId: id,
      patch: { wardrobe: { items: [casual, blush] } },
      reason: "Add the Ultra-Blush Form",
      apply: true,
    });
    assert.equal(added.result.readBack?.status, "verified");
    assert.deepEqual(await shownItems(id), ["Casual", "Ultra-Blush"], "a top-level wardrobe reaches the card");
    assert.equal(Object.hasOwn(await readData(id), "wardrobe"), false, "nothing is left at data.wardrobe");
    assert.deepEqual(added.notices, [], "a whole, valid list carries no notice");

    // The envelope's top level is read too, like backstory.
    await run({
      action: "character.update",
      characterId: id,
      wardrobe: { items: [casual, blush] },
      reason: "Envelope-level wardrobe",
      apply: true,
    });
    assert.deepEqual(await shownItems(id), ["Casual", "Ultra-Blush"], "an envelope-level wardrobe reaches the card");

    // The wardrobe record merges key by key: without items the stored list stays, and nothing is said.
    const noItems = await run({
      action: "character.update",
      characterId: id,
      patch: { extensions: { wardrobe: {} } },
      reason: "No items key",
      apply: true,
    });
    assert.deepEqual(await shownItems(id), ["Casual", "Ultra-Blush"], "a patch without items keeps the list");
    assert.deepEqual(noItems.notices, [], `no false empty-Wardrobe notice: ${JSON.stringify(noItems.notices)}`);

    // A bare list holding only the new item: routed, and the items it replaces are named.
    const replaced = await run({
      action: "character.update",
      characterId: id,
      patch: { wardrobe: [blush] },
      reason: "Only the Form",
      apply: true,
    });
    assert.deepEqual(await shownItems(id), ["Ultra-Blush"], "a bare item list is stored as {items}");
    assert.ok(
      replaced.notices.some((notice) => notice.includes('removes "Casual"')),
      `the replaced outfit is named: ${JSON.stringify(replaced.notices)}`,
    );

    // An item the schema drops verifies on the row, so it is said.
    const invalid = await run({
      action: "character.update",
      characterId: id,
      patch: { extensions: { wardrobe: { items: [blush, { name: "No Id", mode: "transformation" }] } } },
      reason: "Add an item without an id",
      apply: true,
    });
    assert.deepEqual(await shownItems(id), ["Ultra-Blush"]);
    assert.ok(
      invalid.notices.some((notice) => notice.includes('Wardrobe item "No Id" is dropped')),
      `the dropped item is named: ${JSON.stringify(invalid.notices)}`,
    );

    // A stray top-level key and the chat's worn pick.
    const stray = await run({
      action: "character.update",
      characterId: id,
      patch: { nameColor: "#ff00aa", avatarPath: "x.png", wardrobeActive: { form: { id: "ultra-blush" } } },
      reason: "Colour her name",
      apply: true,
    });
    const stored = await readData(id);
    assert.ok(
      stray.notices.some(
        (notice) => notice.includes("lands at data.nameColor") && notice.includes("extensions.nameColor"),
      ),
      JSON.stringify(stray.notices),
    );
    assert.ok(
      stray.notices.some((notice) => notice.includes("lands at data.avatarPath") && !notice.includes("extensions.")),
      `an unknown key is not sent to another unread place: ${JSON.stringify(stray.notices)}`,
    );
    assert.ok(stray.notices.some((notice) => notice.startsWith("wardrobeActive is not saved")));
    assert.equal(Object.hasOwn(stored, "wardrobeActive"), false, "wardrobeActive is not card data");
    assert.equal(Object.hasOwn(stored.extensions ?? {}, "wardrobeActive"), false);

    // Personas end in the same normalizer.
    const personaId = "ada";
    const persona = await run({
      action: "persona.create",
      personaId,
      data: {
        name: "Ada",
        creator: "me",
        personaVersion: "2",
        phoneticName: "Ay-da",
        convoBehavior: "Speak briefly.",
        nameAliases: ["Countess"],
        imageAppearanceEnabled: "true",
        wardrobe: { items: [casual] },
      },
    });
    assert.deepEqual(persona.notices, [], `a persona's flat keys carry no notice: ${JSON.stringify(persona.notices)}`);
    assert.deepEqual(await shownItems(personaId), ["Casual"], "persona.create routes a top-level wardrobe");
    await run({
      action: "persona.update",
      personaId,
      patch: { wardrobe: { items: [casual, blush] } },
      reason: "Add the Form",
      apply: true,
    });
    assert.deepEqual(await shownItems(personaId), ["Casual", "Ultra-Blush"], "persona.update routes it too");
  } finally {
    await db._fileStore.close();
  }
} finally {
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
  rmSync(dir, { recursive: true, force: true });
}

console.log("mari card wardrobe patch regression passed");
