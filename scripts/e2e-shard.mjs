// Deals the browser suite's spec files across shards by measured time. Playwright's --shard splits by test count in
// file order, so the slow game specs land together; this hands each shard the files the timings say fit it.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const TIMINGS_FILE = path.join(repositoryRoot, "scripts/e2e-timings.json");

/** The per-project seconds in the timings file, or an empty map when it does not exist yet. */
export function loadTimings(file = TIMINGS_FILE) {
  return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
}

/**
 * Files longest first, each onto the shard with the least time so far; ties go by path, then shard number, so every
 * shard job deals the same split whatever order the files were found in. A file with no recorded time counts as the
 * median file.
 */
export function dealShardFiles(files, weights = {}, total = 1) {
  const known = Object.values(weights).sort((a, b) => a - b);
  const fallback = known.length > 0 ? known[known.length >> 1] : 1;
  const shards = Array.from({ length: total }, () => ({ seconds: 0, files: [] }));
  const ordered = [...new Set(files)].sort(
    (a, b) => (weights[b] ?? fallback) - (weights[a] ?? fallback) || (a < b ? -1 : a > b ? 1 : 0),
  );
  for (const file of ordered) {
    let target = shards[0];
    for (const shard of shards) {
      if (shard.seconds < target.seconds) target = shard;
    }
    target.files.push(file);
    target.seconds += weights[file] ?? fallback;
  }
  return shards.map((shard) => shard.files);
}

/** Every spec file Playwright would run for the project, from its own listing so project filters stay in one place. */
export function listProjectFiles(project, cwd = repositoryRoot) {
  // The shard job exports PLAYWRIGHT_JSON_OUTPUT_FILE for its own reporter; inherited, it would send this listing's
  // JSON to that file and leave stdout empty.
  const env = { ...process.env, PLAYWRIGHT_SKIP_WEBSERVER: "true" };
  delete env.PLAYWRIGHT_JSON_OUTPUT_FILE;
  delete env.PLAYWRIGHT_JSON_OUTPUT_NAME;
  const output = execFileSync(
    process.execPath,
    [
      path.join(cwd, "node_modules", "@playwright", "test", "cli.js"),
      "test",
      "--list",
      `--project=${project}`,
      "--reporter=json",
    ],
    {
      cwd,
      encoding: "utf8",
      maxBuffer: 256 * 1024 * 1024,
      env,
    },
  );
  const files = new Set();
  const visit = (suite) => {
    if (suite.file) files.add(suite.file);
    for (const child of suite.suites ?? []) visit(child);
  };
  for (const suite of JSON.parse(output).suites ?? []) visit(suite);
  return [...files].sort();
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = new Map();
  for (const arg of process.argv.slice(2)) {
    const [key, value] = arg.replace(/^--/u, "").split("=");
    args.set(key, value);
  }
  const project = args.get("project");
  const shard = Number(args.get("shard"));
  const total = Number(args.get("total"));
  if (!project || !Number.isInteger(shard) || !Number.isInteger(total) || shard < 1 || shard > total) {
    console.error("Usage: node scripts/e2e-shard.mjs --project=<name> --shard=<i> --total=<n>");
    process.exit(2);
  }
  const files = listProjectFiles(project);
  // An empty listing means the listing itself broke, not that the project has no specs: fail rather than run nothing.
  if (files.length === 0) {
    console.error(`e2e-shard.mjs found no spec files for ${project}.`);
    process.exit(1);
  }
  const timings = loadTimings()[project] ?? {};
  for (const file of dealShardFiles(files, timings, total)[shard - 1]) {
    console.log(`e2e/${file}`);
  }
}
