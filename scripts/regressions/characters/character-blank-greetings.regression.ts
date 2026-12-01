// A greeting added and left empty is dropped when the card is saved (QC panel 3, p3-13): stored cards and
// their exports never carry a blank swipe. Group-only greetings (V3) are kept otherwise.
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "marinara-blank-greetings-"));
process.env.DATA_DIR = dir;
process.env.FILE_STORAGE_DIR = join(dir, "storage");
process.env.LOG_LEVEL = "silent";
try {
  const { createFileNativeDB } = await import("../../../packages/server/src/db/file-backed-store.js");
  const { createCharactersStorage } =
    await import("../../../packages/server/src/services/storage/characters.storage.js");
  const { withoutBlankGreetings } = await import("../../../packages/shared/src/utils/card-greetings.js");
  const db = await createFileNativeDB();
  const storage = createCharactersStorage(db);

  const unchanged = { alternate_greetings: ["a"], group_only_greetings: ["b"] };
  assert.equal(withoutBlankGreetings(unchanged), unchanged, "nothing to drop keeps the same object");

  const created = await storage.create({
    name: "Blank Greetings",
    first_mes: "Hi",
    alternate_greetings: ["", "Second"],
    group_only_greetings: ["Group hello", " "],
  } as never);
  assert.ok(created);
  const read = async () => {
    const row = await storage.getById(created!.id);
    return (typeof row!.data === "string" ? JSON.parse(row!.data) : row!.data) as Record<string, unknown>;
  };
  let data = await read();
  assert.deepEqual(data.alternate_greetings, ["Second"]);
  assert.deepEqual(data.group_only_greetings, ["Group hello"], "group-only greetings are kept");

  await storage.update(created!.id, { alternate_greetings: ["Second", ""] } as never);
  data = await read();
  assert.deepEqual(data.alternate_greetings, ["Second"], "an empty greeting added in the editor is dropped on save");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log("character blank greetings regression passed");
