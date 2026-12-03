import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Panel 4 #9: the Library card menu's Export wrote a Marinara-only file with no format choice. It now opens the same
// export window as the editor (Native / Compatible JSON / Compatible PNG, with the linked-lorebook notes).

const read = (path: string) => readFileSync(new URL(`../../../packages/client/src/${path}`, import.meta.url), "utf8");

const gallery = read("components/overhaul/CardGallery.tsx");
assert.doesNotMatch(gallery, /export\?format=native/u, "a single card's Export no longer downloads Native directly");
assert.match(gallery, /onSelect: \(\) => cardExport\.open\(card\.id\)/u, "the card menu opens the export window");
assert.match(gallery, /\{cardExport\.dialog\}/u, "the gallery renders the export window");
assert.match(gallery, /ui\.overhaul\.card\.exportMarinaraZip/u, "the bulk export says it is a Marinara zip");

const dialog = read("components/characters/CardExportDialog.tsx");
assert.match(dialog, /unembeddedExportLorebooks\(/u, "the window works out the linked, not embedded lorebooks");
assert.match(dialog, /export-png/u, "characters can export a Compatible PNG");

for (const editor of ["components/characters/CharacterEditor.tsx", "components/personas/PersonaEditor.tsx"]) {
  assert.match(read(editor), /<CardExportDialog/u, `${editor} uses the shared export window`);
}

const en = JSON.parse(read("localization/locales/en.json")) as Record<string, string>;
assert.equal(en["ui.overhaul.card.exportMarinaraZip"], "Export (Marinara zip)");
