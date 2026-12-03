import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Panel 4 #9: the Library card menu's Export wrote a Marinara-only file with no format choice. It now opens the same
// export window as the editor (Native / Compatible JSON / Compatible PNG, with the linked-lorebook notes).

const { api } = await import("../../../packages/client/src/lib/api-client.js");
const { downloadCardExport, embeddedLorebookIdOf } =
  await import("../../../packages/client/src/components/characters/CardExportDialog.js");
const { unembeddedExportLorebooks } =
  await import("../../../packages/client/src/components/characters/character-export-lorebooks.js");

// Each choice downloads its own format (Compatible PNG for characters), the same for the editor and the card menu.
const downloads: string[] = [];
api.download = (async (path: string) => void downloads.push(path)) as typeof api.download;
downloadCardExport("character", "c1", "native");
downloadCardExport("character", "c1", "compatible");
downloadCardExport("character", "c1", "compatible-png");
downloadCardExport("persona", "p1", "compatible");
assert.deepEqual(downloads, [
  "/characters/c1/export?format=native",
  "/characters/c1/export?format=compatible",
  "/characters/c1/export-png",
  "/characters/personas/p1/export?format=compatible",
]);

// The linked-lorebook notes: a character lorebook could be embedded, a world one is offered as its own download, and
// the one already embedded in the card is not mentioned.
const books = [
  { id: "embedded", name: "In the card", category: "character", characterIds: ["c1"] },
  { id: "char", name: "Notes", category: "character", characterIds: ["c1"] },
  { id: "world", name: "The Reach", category: "world", characterIds: ["c1"] },
  { id: "other", name: "Not linked", category: "world", characterIds: ["c2"] },
];
const embeddedId = embeddedLorebookIdOf({ importMetadata: { embeddedLorebook: { lorebookId: "embedded" } } });
assert.equal(embeddedId, "embedded");
const notes = unembeddedExportLorebooks(books, "c1", embeddedId);
assert.equal(notes.embeddable, 1);
assert.deepEqual(
  notes.linkOnly.map((book) => book.id),
  ["world"],
);

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
assert.equal(en["ui.overhaul.card.exportMarinaraZip"], "Export (Marinara zip)");
console.log("card menu export formats: OK");
