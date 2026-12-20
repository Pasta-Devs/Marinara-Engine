// Deals the browser suite's spec files across shards by measured time. Playwright's --shard splits by test count in
// file order, so the slow game specs land together; this hands each shard the files the timings say fit it. A file
// longer than one shard's even share comes in parts, as Playwright file:line filters, so it cannot hold one shard
// past its budget (core-flows.e2e.ts alone took 35 to 38 minutes of the 40).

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
 * median file. A file longer than the even share (all files' time over the shard count) whose test lines are known is
 * cut into as many parts as it needs, each a run of its test lines in source order, priced by its share of the lines.
 */
export function dealShardFiles(files, weights = {}, total = 1, testLines = {}) {
  const known = Object.values(weights).sort((a, b) => a - b);
  const fallback = known.length > 0 ? known[known.length >> 1] : 1;
  const unique = [...new Set(files)];
  const share = unique.reduce((sum, file) => sum + (weights[file] ?? fallback), 0) / total;
  const items = [];
  for (const file of unique) {
    const seconds = weights[file] ?? fallback;
    const lines = [...new Set(testLines[file] ?? [])].sort((a, b) => a - b);
    const parts = Math.min(lines.length, Math.ceil(seconds / share));
    if (parts < 2) {
      items.push({ file, entries: [file], seconds });
      continue;
    }
    for (let part = 0; part < parts; part++) {
      const slice = lines.slice(
        Math.floor((part * lines.length) / parts),
        Math.floor(((part + 1) * lines.length) / parts),
      );
      items.push({
        file,
        entries: slice.map((line) => `${file}:${line}`),
        seconds: (seconds * slice.length) / lines.length,
      });
    }
  }
  // A stable sort keeps a file's parts in source order when they tie.
  items.sort((a, b) => b.seconds - a.seconds || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  const shards = Array.from({ length: total }, () => ({ seconds: 0, entries: [] }));
  for (const item of items) {
    let target = shards[0];
    for (const shard of shards) {
      if (shard.seconds < target.seconds) target = shard;
    }
    target.entries.push(...item.entries);
    target.seconds += item.seconds;
  }
  return shards.map((shard) => shard.entries);
}

/**
 * Every spec file Playwright would run for the project, each with its tests' lines, from its own listing so project
 * filters stay in one place.
 */
export function listProjectTests(project, cwd = repositoryRoot) {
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
  const tests = new Map();
  for (const fileSuite of JSON.parse(output).suites ?? []) {
    const lines = [];
    const visit = (suite) => {
      for (const spec of suite.specs ?? []) lines.push(spec.file === fileSuite.file ? spec.line : null);
      for (const child of suite.suites ?? []) visit(child);
    };
    visit(fileSuite);
    // A line filter matches where a test was declared, so a file with a test declared in another file stays whole.
    tests.set(fileSuite.file, lines.includes(null) ? [] : lines);
  }
  return tests;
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
  const tests = listProjectTests(project);
  // An empty listing means the listing itself broke, not that the project has no specs: fail rather than run nothing.
  if (tests.size === 0) {
    console.error(`e2e-shard.mjs found no spec files for ${project}.`);
    process.exit(1);
  }
  const timings = loadTimings()[project] ?? {};
  for (const entry of dealShardFiles([...tests.keys()], timings, total, Object.fromEntries(tests))[shard - 1]) {
    console.log(`e2e/${entry}`);
  }
}
