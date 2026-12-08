import assert from "node:assert/strict";
import { closeDB, getDB } from "../../../packages/server/src/db/connection.js";
import { importSTCharacter } from "../../../packages/server/src/services/import/st-character.importer.js";
import { syncCharacterBookFromLorebook } from "../../../packages/server/src/services/lorebook/character-book-sync.js";
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";
import { createLorebooksStorage } from "../../../packages/server/src/services/storage/lorebooks.storage.js";

const { QueryClient } =
  (await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js")) as typeof import("@tanstack/react-query");
const { omitUnchangedKeys } = await import("../../../packages/client/src/lib/form-rebase.js");
const { lorebookKeys, refreshCardsEmbedding } = await import("../../../packages/client/src/hooks/use-lorebooks.js");
const { characterKeys } = await import("../../../packages/client/src/hooks/use-characters.js");

// QC panel 6, p3-01: a card editor tab opened before its embedded lorebook was edited saved the card with the old
// character_book, overwriting the copy the lorebook save had synced into the card. The tab now leaves the book out of
// the save unless it changed it, and a lorebook save refreshes the cards that embed it.

type Book = { entries: Array<{ content: string }> };
type Card = { name: string; tags: string[]; character_book: Book | null };

// The save payload leaves an unchanged book out and keeps a changed one.
const loaded: Card = { name: "Wren", tags: [], character_book: { entries: [{ content: "a" }] } };
const tagsOnly = omitUnchangedKeys({ ...loaded, tags: ["sea"] }, loaded, ["character_book"]);
assert.equal("character_book" in tagsOnly, false, "an untouched book is not sent");
assert.deepEqual((tagsOnly as Card).tags, ["sea"]);
const bookEdit = omitUnchangedKeys({ ...loaded, character_book: null }, loaded, ["character_book"]);
assert.equal((bookEdit as Card).character_book, null, "a book this tab changed is sent");
assert.equal("character_book" in omitUnchangedKeys(loaded, null, ["character_book"]), true, "no base: send all");

const db = await getDB();
try {
  const imported = await importSTCharacter(
    {
      spec: "chara_card_v2",
      data: {
        name: "Wren",
        description: "A cartographer.",
        character_book: { name: "Wren lore", entries: [{ keys: ["harbor"], content: "Old entry." }] },
      },
    },
    db,
    { importEmbeddedLorebook: true },
  );
  assert.ok(imported.success && "characterId" in imported && imported.characterId);
  const id = imported.characterId!;
  const characters = createCharactersStorage(db);
  const readCard = async () => JSON.parse((await characters.getById(id))!.data) as Card;

  // The editor tab loads the card now.
  const tabBase = await readCard();
  const lorebookId = (
    tabBase as unknown as { extensions: { importMetadata: { embeddedLorebook: { lorebookId: string } } } }
  ).extensions.importMetadata.embeddedLorebook.lorebookId;

  // Another tab adds an entry to the linked lorebook and saves; the server syncs it into the card.
  await createLorebooksStorage(db).createEntry({
    lorebookId,
    name: "New",
    keys: ["tide"],
    content: "New entry.",
  } as never);
  await syncCharacterBookFromLorebook(db, lorebookId, { throwOnError: true });
  assert.equal((await readCard()).character_book?.entries.length, 2);

  // Back in the first tab: change the tags and save.
  const payload = omitUnchangedKeys({ ...tabBase, tags: ["sea"] }, tabBase, ["character_book"]);
  await characters.update(id, payload as never, undefined, { skipVersionSnapshot: true });
  const saved = await readCard();
  assert.deepEqual(saved.tags, ["sea"], "the tab's edit is saved");
  assert.equal(saved.character_book?.entries.length, 2, "the newer embedded book survives the stale tab's save");
  assert.ok(saved.character_book?.entries.some((entry) => entry.content === "New entry."));

  // A lorebook save refreshes the card that embeds it and the "in step" line.
  const qc = new QueryClient();
  qc.setQueryData(lorebookKeys.detail(lorebookId), { id: lorebookId, characterId: id, characterIds: [id] });
  qc.setQueryData(characterKeys.detail(id), { id });
  qc.setQueryData(characterKeys.detail("other"), { id: "other" });
  qc.setQueryData(lorebookKeys.embeddedStatus(id), { lorebookId, inStep: true });
  refreshCardsEmbedding(qc, lorebookId);
  assert.equal(qc.getQueryState(characterKeys.detail(id))?.isInvalidated, true, "the embedding card refetches");
  assert.equal(qc.getQueryState(characterKeys.detail("other"))?.isInvalidated, false, "other cards stay");
  assert.equal(qc.getQueryState(lorebookKeys.embeddedStatus(id))?.isInvalidated, true, "the in-step line refetches");
  qc.clear();
  console.log("embedded book stale tab: OK");
} finally {
  await closeDB();
}
