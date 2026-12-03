import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import type { Character } from "@marinara-engine/shared";

// #10015 D4c: the editors' Move action. The store persists, which needs storage.
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
});
const repoRoot = fileURLToPath(new URL("../../..", import.meta.url));
const clientRequire = createRequire(join(repoRoot, "packages/client/package.json"));
const { QueryClient } = clientRequire("@tanstack/react-query");
const { applyMovedCard, folderReturns, foldersHolding } =
  await import("../../../packages/client/src/hooks/use-move-card.js");
const { characterKeys } = await import("../../../packages/client/src/hooks/use-characters.js");
const { flushEditorSave, registerEditorLeaveHandler } =
  await import("../../../packages/client/src/lib/editor-leave.js");

// Folders: the ones holding the card, and what puts it back. Both member encodings occur (JSON text, array).
const characterFolders = [
  { id: "f1", characterIds: JSON.stringify(["ava", "ben"]) },
  { id: "f2", characterIds: ["ben"] },
  { id: "f3", characterIds: ["ava"] },
];
assert.deepEqual(foldersHolding(characterFolders, "ava", "character"), ["f1", "f3"]);
assert.deepEqual(foldersHolding([{ id: "p1", personaIds: '["ava"]' }], "ava", "persona"), ["p1"]);
assert.deepEqual(foldersHolding([{ id: "bad", characterIds: "not json" }], "ava", "character"), []);
assert.deepEqual(
  folderReturns(
    [
      { id: "f1", characterIds: JSON.stringify(["ben"]) },
      { id: "f3", characterIds: ["ava"] },
    ],
    "ava",
    "character",
    ["f1", "f3", "deleted"],
  ),
  [{ id: "f1", memberIds: ["ben", "ava"] }],
  "back into the folders it left; one that still holds it or was deleted since is left alone",
);

// The caches: the card leaves the old list and is in the new one before the editor is handed over.
function card(library: "character" | "persona"): Character {
  return {
    id: "ava",
    library,
    data: JSON.stringify({ name: "Ava", description: "", extensions: {} }),
    comment: "",
    avatarPath: null,
    spriteFolderPath: null,
    createdAt: "2026-12-03T00:00:00.000Z",
    updatedAt: "2026-12-03T00:00:00.000Z",
  } as unknown as Character;
}
const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
const other = { id: "ben" };
qc.setQueryData(characterKeys.list(), [card("character"), other]);
qc.setQueryData(characterKeys.listWithBuiltIns(), [card("character"), other]);
qc.setQueryData(characterKeys.personas, [{ id: "pat" }]);
const routed: Array<{ id: string; library: string; personaListIds: string[] }> = [];
await applyMovedCard(qc, card("persona"), (id: string, library: string) => {
  const personas = qc.getQueryData(characterKeys.personas) as Array<{ id: string }>;
  routed.push({ id, library, personaListIds: personas.map((p) => p.id) });
});
assert.deepEqual(routed, [{ id: "ava", library: "persona", personaListIds: ["ava", "pat"] }]);
assert.deepEqual(
  (qc.getQueryData(characterKeys.list()) as Array<{ id: string }>).map((c) => c.id),
  ["ben"],
  "the character list no longer holds the card",
);
assert.deepEqual(
  (qc.getQueryData(characterKeys.listWithBuiltIns()) as Array<{ id: string }>).map((c) => c.id),
  ["ben"],
);
assert.equal((qc.getQueryData(characterKeys.detail("ava")) as Character).library, "persona");
assert.equal((qc.getQueryData(characterKeys.personaDetail("ava")) as { name: string }).name, "Ava");

// And back: the persona list drops it, the character list leads with it.
routed.length = 0;
await applyMovedCard(qc, card("character"), (id: string, library: string) => {
  routed.push({ id, library, personaListIds: [] });
});
assert.deepEqual(
  routed.map(({ id, library }) => ({ id, library })),
  [{ id: "ava", library: "character" }],
);
assert.deepEqual(
  (qc.getQueryData(characterKeys.personas) as Array<{ id: string }>).map((p) => p.id),
  ["pat"],
);
assert.deepEqual(
  (qc.getQueryData(characterKeys.list()) as Array<{ id: string }>).map((c) => c.id),
  ["ava", "ben"],
);
qc.clear();

// Save first: only the open editor of that card is asked, and its failed save stops the move.
assert.equal(await flushEditorSave("characterDetailId:ava"), true, "no editor open: nothing to save");
let flushed = 0;
const unregister = registerEditorLeaveHandler({
  key: "characterDetailId:ava",
  request: () => false,
  flush: async () => {
    flushed += 1;
    return false;
  },
});
assert.equal(await flushEditorSave("personaDetailId:ava"), true, "another editor is open: not asked");
assert.equal(flushed, 0);
assert.equal(await flushEditorSave("characterDetailId:ava"), false, "a failed save says so");
assert.equal(flushed, 1);
unregister();

process.stdout.write("Card move client regression passed.\n");
