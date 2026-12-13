// Rewrites scripts/e2e-timings.json from full Regression Checks runs' shard logs. Only the result lines the list
// reporter prints count, summed per project and spec file; the median across runs prices the next shard deal.

import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const TIMINGS_FILE = path.join(repositoryRoot, "scripts", "e2e-timings.json");

// A list-reporter result line: "✘  1 [mobile-chromium] › e2e/file.e2e.ts:38:5 › a title (22.4s)".
const RESULT_LINE =
  /\[(desktop-chromium|mobile-chromium|mobile-webkit)\] › e2e\/([^\s:›]+\.e2e\.ts)(?::\d+:\d+)? › .*?\(([\d.]+)(ms|s|m)\)\s*$/u;

/** Seconds per "<project>/<file>" in one run's log. Every test of the file adds up, and so does a retry. */
export function fileTimesFromLog(log) {
  const times = new Map();
  for (const line of String(log).split(/\r?\n/u)) {
    const match = RESULT_LINE.exec(line);
    if (!match) continue;
    const [, project, file, amount, unit] = match;
    const seconds = Number(amount) * (unit === "ms" ? 0.001 : unit === "m" ? 60 : 1);
    const key = `${project}/${file}`;
    times.set(key, (times.get(key) ?? 0) + seconds);
  }
  return times;
}

/** The median of each key's seconds across runs, rounded to one decimal. A key missing from a run does not count. */
export function medianOf(runs) {
  const values = new Map();
  for (const run of runs) {
    for (const [key, seconds] of run) {
      const list = values.get(key) ?? [];
      list.push(seconds);
      values.set(key, list);
    }
  }
  const out = new Map();
  for (const [key, list] of values) {
    list.sort((a, b) => a - b);
    out.set(key, Math.round(list[list.length >> 1] * 10) / 10);
  }
  return out;
}

function gh(args, options = {}) {
  return execFileSync("gh", args, { encoding: "utf8", maxBuffer: 1024 * 1024 * 1024, ...options });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = new Map();
  for (const arg of process.argv.slice(2)) {
    const [key, value] = arg.replace(/^--/u, "").split("=");
    args.set(key, value);
  }
  const limit = Number(args.get("limit") ?? 5);
  const branch = args.get("branch") ?? "staging";
  const repo = gh(["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]).trim();
  const candidates = gh([
    "run",
    "list",
    "--repo",
    repo,
    "--workflow",
    "playwright.yml",
    "--event",
    "workflow_dispatch",
    "--branch",
    branch,
    "--limit",
    String(limit * 4),
    "--json",
    "databaseId,conclusion",
    "--jq",
    '.[] | select(.conclusion != "cancelled") | .databaseId',
  ])
    .trim()
    .split("\n")
    .filter(Boolean)
    .slice(0, limit);

  const runs = [];
  for (const run of candidates) {
    console.log(`Reading run ${run}…`);
    // One log per job: gh refuses a whole run's logs as too many API requests.
    const jobs = gh([
      "api",
      `repos/${repo}/actions/runs/${run}/jobs`,
      "--paginate",
      "--jq",
      '.jobs[] | select(.name | test("^(desktop-chromium|mobile-chromium|mobile-webkit) [0-9]+/[0-9]+$")) | .id',
    ])
      .trim()
      .split("\n")
      .filter(Boolean);
    const times = new Map();
    for (const job of jobs) {
      let log;
      try {
        log = gh(["run", "view", "--repo", repo, "--job", job, "--log"]);
      } catch (err) {
        // An expired or unreadable job log only costs that job's times.
        console.warn(`Skipped job ${job}: ${err.stderr?.toString().trim() || err.message}`);
        continue;
      }
      for (const [key, seconds] of fileTimesFromLog(log)) {
        times.set(key, (times.get(key) ?? 0) + seconds);
      }
    }
    runs.push(times);
  }

  const timings = {};
  for (const [key, seconds] of [...medianOf(runs)].sort()) {
    const slash = key.indexOf("/");
    const project = key.slice(0, slash);
    const file = key.slice(slash + 1);
    // A renamed or deleted spec keeps a stale entry only until the next run; dropping it here keeps the file honest.
    if (!existsSync(path.join(repositoryRoot, "e2e", file))) continue;
    (timings[project] ??= {})[file] = seconds;
  }
  writeFileSync(TIMINGS_FILE, `${JSON.stringify(timings, null, 2)}\n`);
  const count = Object.values(timings).reduce((total, files) => total + Object.keys(files).length, 0);
  console.log(`Wrote ${count} file times from ${runs.length} runs to ${path.relative(repositoryRoot, TIMINGS_FILE)}`);
}
