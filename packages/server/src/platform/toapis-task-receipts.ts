// ToAPIs task receipts on disk: one private JSON file per submitted task in the toapis-tasks data folder, kept so a paid
// task can be reconciled by hand. services/media/toapis-media.ts decides what a receipt says and when it is saved.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DATA_DIR } from "../utils/data-dir.js";
import { dataPath } from "./data-layout.js";

export async function createToAPIsTaskReceiptFolder(): Promise<void> {
  const dir = dataPath(DATA_DIR, "toapisTasks");
  await mkdir(dir, { recursive: true, mode: 0o700 });
}

export function writeToAPIsTaskReceipt(localId: string, receipt: Record<string, unknown>): Promise<void> {
  const path = join(dataPath(DATA_DIR, "toapisTasks"), `${localId}.json`);
  return writeFile(path, JSON.stringify(receipt, null, 2), { mode: 0o600 });
}
