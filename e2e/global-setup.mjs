import { mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { answerFirstStartOnServer } from "../scripts/first-start-terms.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = resolve(repoRoot, ".tmp/playwright-data");

export function resetPlaywrightData() {
  rmSync(dataDir, { recursive: true, force: true });
  mkdirSync(dataDir, { recursive: true });
}

/** @param {import("@playwright/test").FullConfig} config */
export default async function globalSetup(config) {
  // The web-server command resets this directory before the server opens it.
  // Removing a live file-backed store here races startup and leaves stale state
  // in memory, so global setup only guarantees that the directory exists.
  mkdirSync(dataDir, { recursive: true });

  // The servers run by now. Each keeps the answers to the first start's screen, so every page opens the app itself.
  // A CI shard may start only one of them (PLAYWRIGHT_ONLY_PROJECT).
  const servers = [...new Set(config.projects.map((project) => new URL(project.use.baseURL).origin))];
  const answers = await Promise.allSettled(servers.map(answerFirstStartOnServer));
  if (answers.every((answer) => answer.status === "rejected")) throw answers[0].reason;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  resetPlaywrightData();
}
