/**
 * Removing one downloaded decision model (Connections > Decisions, after Replace) keeps every file another
 * downloaded model still reads: JevK5 2B and 4B share one snapshot, so removing the 4B deletes only its own file,
 * and a model alone in its snapshot takes the whole snapshot with it.
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = mkdtempSync(join(tmpdir(), "marinara-decision-removal-"));
process.env.DATA_DIR = join(root, "data");
mkdirSync(process.env.DATA_DIR, { recursive: true });

const { SIDECAR_DECISION_MODELS } = await import("../../../packages/shared/src/index.js");
const { artifactSnapshotPath, decisionRuntimeService } =
  await import("../../../packages/server/src/platform/local-models/decision-runtime.service.js");

type Model = (typeof SIDECAR_DECISION_MODELS)[number];
const entry = (id: string) => SIDECAR_DECISION_MODELS.find((model) => model.id === id)!;

/** Puts a model's files on disk with the receipt a finished download writes. */
function plant(model: Model, files: string[]): string {
  const dir = artifactSnapshotPath(model.artifacts[0]!);
  mkdirSync(dir, { recursive: true });
  const receiptPath = join(dir, ".marinara-download.json");
  const receipt: Record<string, number> = existsSync(receiptPath) ? JSON.parse(readFileSync(receiptPath, "utf-8")) : {};
  for (const file of files) {
    writeFileSync(join(dir, file), "xy");
    receipt[file] = 2;
  }
  writeFileSync(receiptPath, JSON.stringify(receipt));
  return dir;
}

try {
  const jev2 = entry("jevk5-2b");
  const jev4 = entry("jevk5-4b");
  const liquid = entry("liquid-d1-3b");
  assert.equal(artifactSnapshotPath(jev2.artifacts[0]!), artifactSnapshotPath(jev4.artifacts[0]!));
  const jevDir = plant(jev2, [jev2.modelFile!]);
  plant(jev4, [jev4.modelFile!]);
  const liquidDir = plant(liquid, [liquid.modelFile!, liquid.projectorFile!]);
  assert.ok(decisionRuntimeService.modelDownloaded(jev2) && decisionRuntimeService.modelDownloaded(jev4));

  decisionRuntimeService.removeModelFiles(jev4, [jev2, liquid]);
  assert.equal(decisionRuntimeService.modelDownloaded(jev4), false, "the removed model is gone");
  assert.equal(decisionRuntimeService.modelDownloaded(jev2), true, "the model sharing its snapshot keeps its file");
  assert.ok(existsSync(join(jevDir, jev2.modelFile!)));

  decisionRuntimeService.removeModelFiles(liquid, [jev2]);
  assert.equal(existsSync(liquidDir), false, "a snapshot nothing else reads is deleted whole");
  assert.equal(decisionRuntimeService.modelDownloaded(jev2), true);
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log("decision-model-removal regression passed");
