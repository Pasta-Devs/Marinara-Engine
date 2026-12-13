// The saved parameter refusals, parameter-refusals.json in the data folder. services/llm/parameter-refusals.ts checks
// what it holds and decides what to keep.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { writeFileAtomicSync } from "../utils/atomic-write.js";
import { getDataDir } from "../utils/data-dir.js";

function storePath(): string {
  return join(getDataDir(), "parameter-refusals.json");
}

/** The saved refusals as parsed JSON, or undefined when none are saved. Throws when the file cannot be read. */
export function readParameterRefusalsFile(): unknown {
  const path = storePath();
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : undefined;
}

export function writeParameterRefusalsFile(entries: Record<string, unknown>): void {
  const path = storePath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileAtomicSync(path, JSON.stringify(entries, null, 2));
}
