#!/usr/bin/env node
// Writes scripts/regressions/timings.json, the seconds each Node regression took in CI, which scripts/run-regressions.mjs
// deals its shards by. Run it in the repository with gh signed in: node scripts/update-regression-timings.mjs
// It reads the node-regressions jobs of the last RUNS Regression Checks runs that passed on a push to staging (pushes
// never run isolated). A file's time is its median over those runs, so one busy runner does not decide it.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { discoverRegressions, TIMINGS_FILE } from "./run-regressions.mjs";

const RUNS = 5;
// A result line as the runner prints it, after the log's timestamp. What a regression prints itself starts with its own
// path and "stdout:", so the runner output that a test of the runner prints never counts.
const RESULT = /^(?:\S+Z )?\[(scripts\/regressions\/[^\]]+)\] [A-Z-]+ \((\d+)ms/u;

/** Milliseconds per file in one shard's log. A file retried after the pool keeps its first time, the one in the pool. */
export function timesFromLog(text) {
  const times = new Map();
  for (const line of text.split("\n")) {
    const match = RESULT.exec(line);
    if (match && !times.has(match[1])) times.set(match[1], Number(match[2]));
  }
  return times;
}

/** Seconds (one decimal) per file in `files`, the median of the runs that ran it; files no run ran are left out. */
export function medianSeconds(runs, files) {
  const timings = {};
  for (const file of files) {
    const times = runs.flatMap((run) => (run.has(file) ? [run.get(file)] : [])).sort((a, b) => a - b);
    if (times.length === 0) continue;
    const middle = times.length >> 1;
    const ms = times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2;
    timings[file] = Math.round(ms / 100) / 10;
  }
  return timings;
}

function main() {
  const gh = (...args) => execFileSync("gh", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const lines = (text) => text.split("\n").filter(Boolean);
  const list = "run list --workflow playwright.yml --branch staging --event push --status success --json databaseId";
  const runIds = lines(gh(...list.split(" "), "--limit", String(RUNS), "--jq", ".[].databaseId"));
  if (runIds.length === 0) throw new Error("No passed Regression Checks run on staging was found.");
  const runs = runIds.map((runId) => {
    const shardJobs = '.jobs[] | select(.name | startswith("node-regressions")) | .id';
    const jobIds = lines(gh("api", "--paginate", `repos/{owner}/{repo}/actions/runs/${runId}/jobs`, "--jq", shardJobs));
    const times = new Map();
    for (const jobId of jobIds) {
      const log = gh("api", `repos/{owner}/{repo}/actions/jobs/${jobId}/logs`);
      for (const [file, ms] of timesFromLog(log)) times.set(file, ms);
    }
    process.stdout.write(`Run ${runId}: ${times.size} files in ${jobIds.length} shards.\n`);
    return times;
  });
  const timings = medianSeconds(runs, discoverRegressions());
  // Write beside the file and rename over it, so a runner starting meanwhile never reads half a file.
  const temporary = `${TIMINGS_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(timings, null, 2)}\n`);
  fs.renameSync(temporary, TIMINGS_FILE);
  process.stdout.write(`Wrote ${Object.keys(timings).length} files' times to ${TIMINGS_FILE}.\n`);
}

if (
  process.argv[1] &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main();
}
