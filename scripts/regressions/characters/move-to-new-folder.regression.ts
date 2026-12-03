import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Panel 4 #49: "Move to folder" listed only the folders and a disabled "No folder", a dead end with no folders yet.
// Its submenu now starts with "New folder…", which asks for a name (empty, with a "Folder name" placeholder), makes
// the folder and moves the items into it.

const kit = readFileSync(
  new URL("../../../packages/client/src/components/overhaul/LibraryKit.tsx", import.meta.url),
  "utf8",
);
assert.match(kit, /createAndMove\?: \(itemIds: string\[\]\) => void;/u, "folders can make one and move items in");
assert.match(kit, /label: "New folder…",[\s\S]{0,200}folders\.createAndMove\?\.\(itemIds\(\)\)/u, "the submenu item");
assert.equal((kit.match(/createAndMove: \(itemIds\) =>/gu) ?? []).length, 2, "library folders and card folders");
assert.match(
  kit,
  /defaultValue: "",\s*\/\/[^\n]*\n?\s*placeholder: localize\("Folder name"\)|defaultValue: "",\s*placeholder: localize\("Folder name"\)/u,
);

const en = JSON.parse(
  readFileSync(new URL("../../../packages/client/src/localization/locales/en.json", import.meta.url), "utf8"),
) as Record<string, string>;
assert.ok(Object.values(en).includes("New folder…"), "the label has a translation key");
