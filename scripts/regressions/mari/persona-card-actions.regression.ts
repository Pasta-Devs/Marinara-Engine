// #10015: Professor Mari's persona actions take and return the same card shape as `character.*`. A
// persona-only value is `patch.extensions.<key>` like any character extension (imageNegativeTags had no
// persona procedure before), the old flat keys still land in the card, "" clears, and extensions the
// persona does not know survive an update. Drives the REAL MariDbService against a file-native store.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { eq } from "../../../packages/server/src/db/file-query.js";
import { characters } from "../../../packages/server/src/db/schema/characters.js";
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";
import { selectPersonaRow, updatePersonaRow } from "../fixtures/persona-card-rows.js";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";

type Result = { ok?: boolean; error?: string; output?: unknown; readBack?: { status?: string } };
type Card = Record<string, unknown> & { extensions: Record<string, unknown> };

const previousFileStorageDir = process.env.FILE_STORAGE_DIR;
const dir = mkdtempSync(join(tmpdir(), "marinara-persona-card-actions-"));
process.env.FILE_STORAGE_DIR = dir;

try {
  const db = await createFileNativeDB();
  try {
    const mari = new MariDbService(db);
    const act = async (envelope: Record<string, unknown>): Promise<Result> => {
      try {
        return (await mari.executeAction(envelope)) as Result;
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    };
    const storedRow = async (id: string) => {
      const row = await selectPersonaRow(db, id);
      assert.ok(row, `persona ${id} exists`);
      return row;
    };
    const storedCard = async (id: string) => JSON.parse((await storedRow(id)).data) as Card;
    const readBackOf = (result: Result) =>
      result.readBack?.status ?? (result.output as { readBack?: { status?: string } } | undefined)?.readBack?.status;
    const update = (id: string, patch: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
      act({ action: "persona.update", personaId: id, patch, reason: "test", apply: true, ...extra });

    // 1. A card-shaped create: card keys in `data`, a persona-only value under `data.extensions`.
    const id = "card-ada";
    const created = await act({
      action: "persona.create",
      personaId: id,
      comment: "the countess",
      data: {
        name: "Ada",
        description: "A countess and mathematician.",
        creator_notes: "Plays best in Victorian scenes.",
        extensions: { backstory: "Raised on poetry and numbers.", imageNegativeTags: "lowres, blurry" },
      },
    });
    assert.equal(created.ok, true, `persona.create failed: ${created.error ?? ""}`);
    assert.equal(readBackOf(created), "verified", "the stored row equals what the create built");
    let card = await storedCard(id);
    assert.equal(card.name, "Ada");
    assert.equal(card.description, "A countess and mathematician.");
    assert.equal(card.creator_notes, "Plays best in Victorian scenes.");
    assert.equal(card.extensions.backstory, "Raised on poetry and numbers.");
    assert.equal(card.extensions.imageNegativeTags, "lowres, blurry");
    assert.equal((await storedRow(id)).comment, "the countess", "comment stays a row column");

    // 2. A read is the character shape: the card in `data`, record columns on the row, no embedding.
    const got = await act({ action: "persona.get", personaId: id });
    assert.equal(got.ok, true);
    const output = got.output as Record<string, unknown> & { data: Card };
    assert.deepEqual(Object.keys(output).sort(), ["avatarPath", "comment", "createdAt", "data", "id", "updatedAt"]);
    assert.equal(output.data.extensions.imageNegativeTags, "lowres, blurry");
    assert.equal(Object.hasOwn(output, "description"), false, "no flat persona columns in the read");
    const listed = await act({ action: "persona.list" });
    const items = (listed.output as { items: Array<Record<string, unknown>> }).items;
    assert.equal(items[0]?.name, "Ada", "list summaries read the name from the card");
    assert.ok(Object.hasOwn(items[0]!, "summary"), "list summaries match the character summaries");
    const found = await act({ action: "persona.search", query: "mathematician" });
    assert.equal((found.output as Array<{ id: string }>)[0]?.id, id, "search matches card text");
    const missing = await act({ action: "persona.get", personaId: "Ada" });
    assert.equal(missing.ok, false, "a name sent as the id is refused");
    assert.match(missing.error ?? "", /persona\.search/, "the refusal names the lookup");

    // 3. The create starts from the defaults the persona store always wrote (old CLI path for comparison).
    const cli = await mari.executeCli({ argv: ["personas", "create", "--id", "cli-min", "--name", "Min", "--apply"] });
    assert.equal(cli.ok, true, `personas create failed: ${cli.error ?? ""}`);
    const minimal = await act({ action: "persona.create", personaId: "card-min", data: { name: "Min" } });
    assert.equal(minimal.ok, true);
    assert.deepEqual(
      await storedCard("card-min"),
      await storedCard("cli-min"),
      "a minimal create stores the same card",
    );

    // 4. `patch.extensions.<key>` writes any extension; sibling extensions stay.
    const negative = await update(id, { extensions: { imageNegativeTags: "lowres, extra fingers" } });
    assert.equal(negative.ok, true, `extension update failed: ${negative.error ?? ""}`);
    assert.equal(readBackOf(negative), "verified");
    card = await storedCard(id);
    assert.equal(card.extensions.imageNegativeTags, "lowres, extra fingers");
    assert.equal(card.extensions.backstory, "Raised on poetry and numbers.", "siblings survive");
    // #11940: a persona's own tracker fields, with their tracking note.
    const trackerCustomFieldDefaults = [{ name: "Injuries", value: "None", trackingNote: "Only what still hurts." }];
    const tracked = await update(id, { extensions: { trackerCustomFieldDefaults } });
    assert.equal(readBackOf(tracked), "verified");
    assert.deepEqual((await storedCard(id)).extensions.trackerCustomFieldDefaults, trackerCustomFieldDefaults);

    // 5. The flat persona keys from before the card still land in it.
    const flat = await update(id, {
      image_negative_tags: "jpeg artifacts",
      imageAppearanceEnabled: "true",
      phoneticName: "Ay-da",
      nameAliases: "Countess, Lady Ada",
      convoBehavior: "Answers in formulas.",
      personaVersion: "2.0",
      publicFace: "A countess known for her lectures.",
    });
    assert.equal(flat.ok, true, `flat alias update failed: ${flat.error ?? ""}`);
    card = await storedCard(id);
    assert.equal(card.extensions.imageNegativeTags, "jpeg artifacts");
    assert.equal(card.extensions.imageAppearanceEnabled, true, "the flag is a boolean in the card");
    assert.equal(card.extensions.phoneticName, "Ay-da");
    assert.deepEqual(card.extensions.nameAliases, ["Countess", "Lady Ada"]);
    assert.deepEqual(card.extensions.convoBehavior, {
      instruction: "Answers in formulas.",
      insertionStrategy: "constant_after",
    });
    assert.equal(card.character_version, "2.0");
    assert.equal(card.extensions.publicFace, "A countess known for her lectures.");
    for (const key of ["imageNegativeTags", "image_negative_tags", "phoneticName", "nameAliases", "publicFace"]) {
      assert.equal(Object.hasOwn(card, key), false, `${key} is not left as a top-level card key`);
    }

    // 6. "" clears, alone or beside another field, as an alias or under extensions; a name never clears.
    const cleared = await update(id, { publicFace: "", description: "Mathematician." });
    assert.equal(cleared.ok, true, `clear failed: ${cleared.error ?? ""}`);
    assert.equal((await storedCard(id)).extensions.publicFace, "");
    await update(id, { extensions: { imageNegativeTags: "" }, name: "" });
    card = await storedCard(id);
    assert.equal(card.extensions.imageNegativeTags, "");
    assert.equal(card.name, "Ada", "an empty name keeps the old one");
    await update(id, { convoBehavior: "" });
    assert.equal(Object.hasOwn((await storedCard(id)).extensions, "convoBehavior"), false, '"" clears convoBehavior');
    await update(id, {}, { comment: "" });
    assert.equal((await storedRow(id)).comment, "", 'a persona comment clears with ""');
    await update(id, {}, { comment: "the countess" });
    const sameComment = await update(id, {}, { comment: "the countess" });
    assert.equal(sameComment.ok, true, `an unchanged comment-only update is a no-op: ${sameComment.error ?? ""}`);
    assert.match(JSON.stringify(sameComment), /No changes/);

    // 7. Extensions and card keys the persona does not know survive; record columns stay.
    const before = await storedRow(id);
    const foreignCard = JSON.parse(before.data) as Card;
    foreignCard.first_mes = "A greeting kept from a character copy.";
    foreignCard.extensions.someAgent = { mood: "curious", turns: 3 };
    await updatePersonaRow(db, id, {
      data: JSON.stringify(foreignCard),
      avatarPath: "/api/avatars/file/ada.png",
      embedding: "[0.5,0.25]",
    });
    const kept = await update(id, { scenario: "A salon in London." });
    assert.equal(kept.ok, true, `update failed: ${kept.error ?? ""}`);
    card = await storedCard(id);
    assert.equal(card.scenario, "A salon in London.");
    assert.deepEqual(card.extensions.someAgent, { mood: "curious", turns: 3 }, "a foreign extension survives");
    assert.equal(card.first_mes, "A greeting kept from a character copy.", "a card key the persona ignores survives");
    const after = await storedRow(id);
    assert.equal(after.avatarPath, "/api/avatars/file/ada.png");
    assert.equal(after.embedding, "[0.5,0.25]");
    assert.equal(after.createdAt, before.createdAt);

    // 8. The same update again changes nothing and makes no review card.
    const again = await update(id, { scenario: "A salon in London." });
    assert.equal(again.ok, true);
    assert.match(JSON.stringify(again), /No changes/, "a repeated update is a no-op");

    // 9. An update with no field is refused with the fields it takes.
    const empty = await update(id, {});
    assert.equal(empty.ok, false);
    assert.match(empty.error ?? "", /persona\.update needs a patch field/);

    // 10. The CLI reads match app_data.
    const cliGet = await mari.executeCli({ argv: ["personas", "get", id] });
    assert.equal(((cliGet.output as { data: Card }).data.extensions.someAgent as { mood: string }).mood, "curious");

    // 11. #10338: personas have folders too, kept apart from character folders.
    const groups = createCharactersStorage(db);
    const personaFolder = await groups.createPersonaGroup("Nobility", "", ["card-min"]);
    const otherPersonaFolder = await groups.createPersonaGroup("Scholars", "", []);
    const characterFolder = await groups.createGroup("Heroes", "", []);
    const personaFolders = (await act({ action: "persona.folder.list" })).output as Array<Record<string, unknown>>;
    assert.deepEqual(
      personaFolders.map((folder) => [folder.name, folder.personaIds]),
      [
        ["Nobility", ["card-min"]],
        ["Scholars", []],
      ],
      "persona.folder.list lists persona folders only, with their personaIds",
    );
    const characterFolders = (await act({ action: "character.folder.list" })).output as Array<{ name: string }>;
    assert.deepEqual(
      characterFolders.map((folder) => folder.name),
      ["Heroes"],
    );
    const move = (personaId: string, folder: Record<string, unknown>) =>
      act({ action: "persona.moveToFolder", personaId, ...folder, reason: "test", apply: true });
    const members = async (folderId: string) =>
      JSON.parse(String((await groups.getPersonaGroupById(folderId))!.personaIds)) as string[];
    const moved = await move("card-min", { folderName: "scholars" });
    assert.equal(moved.ok, true, `persona.moveToFolder failed: ${moved.error ?? ""}`);
    assert.deepEqual(await members(otherPersonaFolder!.id), ["card-min"]);
    assert.deepEqual(await members(personaFolder!.id), [], "the move takes it out of its other persona folder");
    const intoCharacterFolder = await move("card-min", { folderId: characterFolder!.id });
    assert.equal(intoCharacterFolder.ok, false, "a persona never joins a character folder");
    assert.match(intoCharacterFolder.error ?? "", /No persona folder has the id .*persona\.folder\.list/);
    const byCharacterName = await move("card-min", { folderName: "Heroes" });
    assert.match(
      byCharacterName.error ?? "",
      /No persona folder is named "Heroes"\. List folders with persona\.folder\.list/,
    );
    assert.deepEqual(await members(otherPersonaFolder!.id), ["card-min"], "a refused move changes nothing");
    // A persona's id is never looked up in the character library alone.
    const unknownPersona = await move("Pat", { folderName: "Scholars" });
    assert.equal(unknownPersona.ok, false);
    assert.match(unknownPersona.error ?? "", /persona\.search/, "a missed id points to the persona search too");

    // 12. An unknown persona action lists every persona action there is.
    const typo = await act({ action: "persona.wardrobe.gett", personaId: id });
    assert.equal(typo.ok, false);
    for (const action of ["folder.list", "moveToFolder", "wardrobe.get", "alternatives.update", "rulesetSheet.get"]) {
      assert.ok((typo.error ?? "").includes(action), `the unknown-action message names ${action}`);
    }

    // 13. A character takes the same comment and null rules as a persona: "" clears, null is no update.
    const hero = await act({
      action: "character.create",
      characterId: "hero",
      comment: "the hero",
      data: { name: "Hero", description: "Brave.", extensions: { backstory: "Farm boy." } },
    });
    assert.equal(hero.ok, true, `character.create failed: ${hero.error ?? ""}`);
    const heroRow = async () => (await db.select().from(characters).where(eq(characters.id, "hero")))[0]!;
    const heroCard = async () => JSON.parse((await heroRow()).data) as Card;
    const updateHero = (fields: Record<string, unknown>) =>
      act({ action: "character.update", characterId: "hero", ...fields, reason: "test", apply: true });
    const clearedComment = await updateHero({ comment: "" });
    assert.equal(clearedComment.ok, true, `a comment-only clear failed: ${clearedComment.error ?? ""}`);
    assert.equal((await heroRow()).comment, "", 'a character comment clears with ""');
    await updateHero({ comment: "the hero" });
    const sameHeroComment = await updateHero({ comment: "the hero" });
    assert.equal(
      sameHeroComment.ok,
      true,
      `an unchanged comment-only update is a no-op: ${sameHeroComment.error ?? ""}`,
    );
    assert.match(JSON.stringify(sameHeroComment), /No changes/);
    // A comment-only update leaves the card data as stored, even text an update would tidy.
    await db
      .update(characters)
      .set({ data: JSON.stringify({ ...(await heroCard()), summary: "  Brave.  " }) })
      .where(eq(characters.id, "hero"));
    const untidyComment = await updateHero({ comment: "the hero" });
    assert.match(JSON.stringify(untidyComment), /No changes/, "a comment-only update changes no card text");
    const newComment = await updateHero({ comment: "the farm hero" });
    assert.equal(newComment.ok, true, `comment change failed: ${newComment.error ?? ""}`);
    assert.equal((await heroCard()).summary, "  Brave.  ", "a comment change keeps the summary as stored");
    assert.equal((await heroRow()).comment, "the farm hero");
    const versionBefore = (await heroCard()).character_version;
    const nulls = await updateHero({
      patch: {
        description: null,
        backstory: null,
        character_version: 2,
        extensions: { appearance: null, publicFace: 7, phoneticName: null },
        personality: "Bold.",
      },
    });
    assert.equal(nulls.ok, true, `update failed: ${nulls.error ?? ""}`);
    const nulled = await heroCard();
    assert.equal(nulled.description, "Brave.", "a null description keeps the old text");
    assert.equal(nulled.extensions.backstory, "Farm boy.", "a null backstory keeps the old text");
    assert.equal(nulled.character_version, versionBefore, "a number in a text field is not stored");
    for (const key of ["appearance", "publicFace", "phoneticName"]) {
      assert.equal(Object.hasOwn(nulled.extensions, key), false, `a non-string ${key} is not stored`);
    }
    assert.equal(Object.hasOwn(nulled, "backstory"), false, "a null backstory is not left at data.backstory");
    assert.equal(nulled.personality, "Bold.", "the rest of the patch still saves");
    const onlyNull = await updateHero({ patch: { description: null } });
    assert.equal(onlyNull.ok, false, "a patch of nulls alone is refused as empty");
    assert.match(onlyNull.error ?? "", /character\.update needs a patch field/);
    // A null extensions record is no update either: before, it replaced every extension on the card.
    const nullExtensions = await updateHero({ patch: { extensions: null, personality: "Calm." } });
    assert.equal(nullExtensions.ok, true, `update failed: ${nullExtensions.error ?? ""}`);
    assert.equal((await heroCard()).extensions.backstory, "Farm boy.", "extensions: null keeps the extensions");

    // 14. A character never joins a persona folder.
    const heroIntoPersonaFolder = await act({
      action: "character.moveToFolder",
      characterId: "hero",
      folderName: "Nobility",
      reason: "test",
      apply: true,
    });
    assert.equal(heroIntoPersonaFolder.ok, false, "a character never joins a persona folder");
    assert.deepEqual(await members(personaFolder!.id), [], "the refused move changes nothing");
  } finally {
    await db._fileStore.close();
  }
} finally {
  if (previousFileStorageDir === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousFileStorageDir;
  rmSync(dir, { recursive: true, force: true });
}

console.log("Professor Mari persona card actions regression passed.");
