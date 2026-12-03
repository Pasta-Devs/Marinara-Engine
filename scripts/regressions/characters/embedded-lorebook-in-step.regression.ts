import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { closeDB, getDB } from "../../../packages/server/src/db/connection.js";
import { importSTCharacter } from "../../../packages/server/src/services/import/st-character.importer.js";
import { embeddedBookInStep } from "../../../packages/server/src/services/lorebook/character-book-sync.js";
import { createCharactersStorage } from "../../../packages/server/src/services/storage/characters.storage.js";

const requireClient = createRequire(new URL("../../../packages/client/package.json", import.meta.url));
const React = requireClient("react") as typeof import("react");
const { renderToStaticMarkup } = requireClient("react-dom/server") as typeof import("react-dom/server");
(globalThis as { React?: unknown }).React = React;
const { QueryClient, QueryClientProvider } =
  (await import("../../../packages/client/node_modules/@tanstack/react-query/build/modern/index.js")) as typeof import("@tanstack/react-query");
const { lorebookKeys } = await import("../../../packages/client/src/hooks/use-lorebooks.js");
const { LorebookAssignmentSection } =
  await import("../../../packages/client/src/components/lorebooks/LorebookAssignmentSection.js");

// Panel 4 #49: the embedded-lorebook row offered "Update card from library" and "Overwrite library copy from card"
// at all times while the help said edits sync on their own. The row now shows one state line, and "Update card from
// library" only when the card's copy differs from the Lorebooks copy; the rest is in the row's ⋯ menu.

const db = await getDB();
try {
  const imported = await importSTCharacter(
    {
      spec: "chara_card_v2",
      data: {
        name: "Wren",
        description: "A cartographer.",
        character_book: {
          name: "Wren lore",
          entries: [{ keys: ["harbor"], content: "The watch changes at midnight." }],
        },
      },
    },
    db,
    { importEmbeddedLorebook: true },
  );
  assert.ok(imported.success && "characterId" in imported && imported.characterId);
  const id = imported.characterId!;
  const fresh = await embeddedBookInStep(db, id);
  assert.ok(fresh?.lorebookId, "the import made a linked Lorebooks copy");
  assert.equal(fresh.inStep, true, "a fresh import is in step");

  const characters = createCharactersStorage(db);
  const row = await characters.getById(id);
  const data = JSON.parse(row!.data) as { character_book: { entries: Array<{ content: string }> } };
  data.character_book.entries[0]!.content = "Edited on the card only.";
  await characters.update(id, { character_book: data.character_book } as never, undefined, {
    skipVersionSnapshot: true,
  });
  assert.equal((await embeddedBookInStep(db, id))?.inStep, false, "a card-only edit shows the copies differ");

  // The row as the editor shows it: a state line, "Update card from library" only while the copies differ, and the
  // other actions behind a ⋯ button rather than on the row.
  const renderRow = (inStep: boolean) => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(lorebookKeys.list(), [
      { id: fresh.lorebookId, name: "Wren lore", category: "character", characterIds: [id], personaIds: [] },
    ]);
    queryClient.setQueryData([...lorebookKeys.all, "embedded-status", id], { lorebookId: fresh.lorebookId, inStep });
    return renderToStaticMarkup(
      React.createElement(
        QueryClientProvider,
        { client: queryClient },
        React.createElement(LorebookAssignmentSection, {
          ownerType: "character",
          ownerId: id,
          ownerName: "Wren",
          embeddedLorebookId: fresh.lorebookId,
        } as never),
      ),
    );
  };
  const same = renderRow(true);
  assert.match(same, /lorebookassignmentsection\.embeddedInStep/u);
  assert.doesNotMatch(same, /updateCardFromLibrary/u, "no Update card from library while the copies agree");
  assert.match(same, /lorebookassignmentsection\.embeddedMore/u, "the embedded row's other actions are in a ⋯ menu");
  assert.doesNotMatch(same, /reimportEmbeddedLorebook|lorebookassignmentsection\.unlink/u, "not on the row itself");
  assert.doesNotMatch(same, /mari-row-control--badge bg-emerald-500\/15/u, "no button-like Embedded chip");
  const differs = renderRow(false);
  assert.match(differs, /lorebookassignmentsection\.embeddedDiffers/u);
  assert.match(differs, /updateCardFromLibrary/u, "Update card from library once the copies differ");
  console.log("embedded lorebook in step: OK");
} finally {
  await closeDB();
}
