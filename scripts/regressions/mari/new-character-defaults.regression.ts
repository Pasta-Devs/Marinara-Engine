import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFileNativeDB } from "../../../packages/server/src/db/file-backed-store.js";
import { MariDbService } from "../../../packages/server/src/services/mari-db/mari-db.service.js";

// A card Mari creates gets the same extension defaults as a card made in the editor, so the editor never
// reads a missing talkativeness as "NaN%". Values Mari did send are kept.
const previousDirectory = process.env.FILE_STORAGE_DIR;
const directory = mkdtempSync(join(tmpdir(), "marinara-new-character-defaults-"));
process.env.FILE_STORAGE_DIR = directory;
try {
  const db = await createFileNativeDB();
  try {
    const mari = new MariDbService(db);
    const read = async (id: string) => {
      const got = await mari.executeCli({ argv: ["db", "get", "--parsed", "characters", id] });
      assert.equal(got.ok, true, JSON.stringify(got));
      const row = got.output as { data: Record<string, unknown> | string };
      const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
      return data.extensions as Record<string, unknown>;
    };

    const created = await mari.executeAction({
      action: "character.create",
      characterId: "action-card",
      data: { name: "Action card" },
      apply: true,
    });
    assert.equal(created.ok, true, JSON.stringify(created));
    const ext = await read("action-card");
    assert.equal(ext.talkativeness, 0.5);
    assert.equal(ext.fav, false);
    assert.equal(ext.world, "");
    assert.deepEqual(ext.depth_prompt, { prompt: "", depth: 4, role: "system" });

    const kept = await mari.executeAction({
      action: "character.create",
      characterId: "kept-card",
      data: { name: "Kept card", extensions: { talkativeness: 0.8, fav: true } },
      apply: true,
    });
    assert.equal(kept.ok, true, JSON.stringify(kept));
    const keptExt = await read("kept-card");
    assert.equal(keptExt.talkativeness, 0.8);
    assert.equal(keptExt.fav, true);

    const cli = await mari.executeCli({
      argv: ["characters", "create", "--name", "CLI card", "--id", "cli-card", "--apply"],
    });
    assert.equal(cli.ok, true, JSON.stringify(cli));
    assert.equal((await read("cli-card")).talkativeness, 0.5);
  } finally {
    await db._fileStore.close();
  }
} finally {
  if (previousDirectory === undefined) delete process.env.FILE_STORAGE_DIR;
  else process.env.FILE_STORAGE_DIR = previousDirectory;
  rmSync(directory, { recursive: true, force: true });
}

console.log("new character defaults: OK");
