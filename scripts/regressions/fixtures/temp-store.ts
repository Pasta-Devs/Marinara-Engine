// A throwaway data folder for a node regression. Call makeTempStore before the file's first import of server code,
// since the server reads DATA_DIR and FILE_STORAGE_DIR when its modules load.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function makeTempStore(name: string) {
  const dir = mkdtempSync(join(tmpdir(), `marinara-${name}-`));
  process.env.DATA_DIR = dir;
  process.env.FILE_STORAGE_DIR = join(dir, "storage");
  return {
    dir,
    // Closes the database before deleting the folder: Windows cannot delete a file that is still open.
    async remove() {
      const { closeDB } = await import("../../../packages/server/src/db/connection.js");
      await closeDB();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
