import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  discoverRegressions,
  REGRESSION_TIMEOUTS_MS,
  regressionMs,
  regressionTimeoutMs,
  shardOf,
  TIMINGS_FILE,
} from "../../run-regressions.mjs";
import { medianSeconds, timesFromLog } from "../../update-regression-timings.mjs";

assert.equal(regressionTimeoutMs("scripts/regressions/server/server-signal-shutdown.regression.ts"), 480_000);
assert.equal(regressionTimeoutMs("scripts/regressions/launcher/restart-supervisor.regression.ts"), 90_000);
assert.equal(regressionTimeoutMs("scripts/regressions/game-ruleset/ruleset-combat-director.regression.ts"), 300_000);
assert.equal(regressionTimeoutMs("scripts/regressions/native-export-memory.regression.ts"), 180_000);
assert.equal(regressionTimeoutMs("scripts/regressions/prompt/assembly.regression.ts"), 30_000);

// A moved or renamed file would silently lose its longer limit and time out under CI load.
const discovered = new Set(discoverRegressions());
for (const file of REGRESSION_TIMEOUTS_MS.keys()) {
  assert(discovered.has(file), `${file} has a time limit in run-regressions.mjs but names no regression`);
}

// Shards are dealt by the times in timings.json, read from CI logs: a file's first result line counts (a retry after
// the pool runs it again), and the result lines a test of the runner prints do not. A file not timed yet counts as the
// median file.
const log = [
  "2026-12-13T02:19:20.9152495Z [scripts/regressions/a.regression.ts] PASSED (2676ms)",
  "2026-12-13T02:19:21.0000000Z [scripts/regressions/tooling/t.regression.mjs] stdout: [scripts/regressions/b.regression.ts] PASSED (5ms)",
  "2026-12-13T02:19:22.0000000Z [scripts/regressions/c.regression.ts] PASSED (1249ms, shared process)",
  "2026-12-13T02:19:23.0000000Z [scripts/regressions/a.regression.ts] PASSED (900ms)",
].join("\r\n");
assert.deepEqual(Object.fromEntries(timesFromLog(log)), {
  "scripts/regressions/a.regression.ts": 2676,
  "scripts/regressions/c.regression.ts": 1249,
});
const runs = [{ x: 1000 }, { x: 3000, y: 2000 }, { x: 2600, y: 2500 }].map((run) => new Map(Object.entries(run)));
assert.deepEqual(medianSeconds(runs, ["x", "y", "z"]), { x: 2.6, y: 2.3 });
const timed = Object.keys(JSON.parse(readFileSync(TIMINGS_FILE, "utf8")))
  .map(regressionMs)
  .sort((a, b) => a - b);
assert.equal(regressionMs("scripts/regressions/not-timed-yet.regression.ts"), timed[timed.length >> 1]);

// The shard action runs on Ubuntu; native Windows checks do not require Bash.
if (process.platform !== "win32") {
  // Exercise the action's actual shell command; setup must consume the shard's budget too.
  const action = readFileSync(new URL("../../../.github/actions/playwright-shard/action.yml", import.meta.url), "utf8");
  const shardRun = action.match(/      run: (>-|\|)\n([\s\S]+?)(?=\n\n {4}\S|$)/u);
  assert(shardRun, "the shard action must expose its run command");
  const lines = shardRun[2]
    .trimEnd()
    .split("\n")
    .map((line) => line.replace(/^ {8}/u, ""));
  const shardScript = (shardRun[1] === ">-" ? lines.join(" ") : lines.join("\n"))
    .replaceAll("${{ inputs.project }}", "desktop-chromium")
    .replaceAll("${{ inputs.shard }}", "1")
    .replaceAll("${{ inputs.total-shards }}", "16");
  const runShard = (minutes, elapsedSeconds, extraEnv = {}) =>
    spawnSync(
      "bash",
      [
        "--noprofile",
        "--norc",
        "-e",
        "-o",
        "pipefail",
        "-c",
        `
    date() { printf '%s\\n' "$FIXTURE_NOW"; }
    node() { if [[ "\${FIXTURE_NODE_FAILS:-0}" == 1 ]]; then return 1; fi; if [[ "\${FIXTURE_BUILT:-0}" != 1 ]]; then printf 'listed before the shared build\\n' >&2; return 1; fi; if [[ "\${FIXTURE_NODE_EMPTY:-0}" == 1 ]]; then return 0; fi; printf '%s\\n' "e2e/fixture.e2e.ts"; }
    pnpm() { if [[ "$1" == "--filter" ]]; then FIXTURE_BUILT=1; printf 'built %s\\n' "$*" >&2; return 0; fi; printf 'skip-shared=%s\\n' "\${PLAYWRIGHT_SKIP_SHARED_BUILD:-}"; printf '%s\\n' "$@"; }
    ${shardScript}
  `,
      ],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          GLOBAL_TIMEOUT_MINUTES: String(minutes),
          PLAYWRIGHT_SHARD_STARTED_AT: "0",
          FIXTURE_NOW: String(elapsedSeconds),
          ...extraEnv,
        },
      },
    );
  for (const [minutes, elapsedSeconds, expectedMs] of [
    [40, 120, 2_280_000],
    [40, 2100, 300_000],
    [40, -120, 2_400_000],
    [0, 7200, 0],
  ]) {
    const result = runShard(minutes, elapsedSeconds);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(`--global-timeout=${expectedMs}\\n`, "u"));
    assert.match(result.stdout, /e2e\/fixture\.e2e\.ts\n/u, "the dealt files must reach Playwright");
    // The listing loads specs that import app code, so the shared package is built first (the listing stub fails
    // otherwise) and the servers skip it.
    assert.match(result.stderr, /built --filter @marinara-engine\/shared build:preserve\n/u);
    assert.match(result.stdout, /^skip-shared=true\n/u);
  }
  // Every shard must run the same deal: a listing failure fails the job rather than falling back to --shard, which
  // would skip the files the deal gave this shard and repeat files on another.
  const failedListing = runShard(40, 120, { FIXTURE_NODE_FAILS: "1" });
  assert.equal(failedListing.status, 1, "a failed listing must fail the shard");
  assert.equal(failedListing.stdout, "", "Playwright is not started without the deal's file list");
  // A deal with no files for this shard is idle, not broken: the project simply has fewer files than shards. It
  // finishes successfully, and Playwright is skipped so the empty selection cannot run the whole project.
  const emptyShard = runShard(40, 120, { FIXTURE_NODE_EMPTY: "1" });
  assert.equal(emptyShard.status, 0, "an empty deal leaves the shard with nothing to run");
  assert.doesNotMatch(emptyShard.stdout, /--project=/u, "an empty deal runs nothing instead of everything");
  assert.match(emptyShard.stdout + emptyShard.stderr, /no files/u);
  for (const elapsedSeconds of [2400, 2700]) {
    const result = runShard(40, elapsedSeconds);
    assert.equal(result.status, 1, "expired setup must fail, not turn Playwright timeout 0 into unlimited");
    assert.match(result.stderr, /budget.*exhausted/iu);
    assert.equal(result.stdout, "", "Playwright is not started after setup exhausted the budget");
  }
}

// An absolute path through a linked directory must still run the CLI, not exit successfully
// without running anything (for example, /tmp is a symlink to /private/tmp on macOS).
const scripts = fileURLToPath(new URL("../../", import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "marinara-runner-entry-"));
try {
  const linkedScripts = join(dir, "scripts");
  symlinkSync(scripts, linkedScripts, process.platform === "win32" ? "junction" : "dir");
  const list = (entry) => execFileSync(process.execPath, [entry, "--list"], { encoding: "utf8", timeout: 10_000 });
  const canonical = list(join(scripts, "run-regressions.mjs"));
  assert.match(canonical, /scripts\/regressions\/tooling\/regression-timeout-policy\.regression\.mjs/);
  assert.equal(list(join(linkedScripts, "run-regressions.mjs")), canonical);
  for (const count of ["0", "two"]) {
    const rejected = spawnSync(
      process.execPath,
      [join(scripts, "run-regressions.mjs"), "--list", "--concurrency", count],
      {
        encoding: "utf8",
        timeout: 10_000,
      },
    );
    assert.equal(rejected.status, 1, `--concurrency ${count} must be refused`);
    assert.match(rejected.stderr, /--concurrency <n>/u);
  }
  // Shards are disjoint, cover every file and each carry one of the slowest files.
  const everyFile = canonical.trim().split("\n");
  const deal = (files, total) =>
    Array.from({ length: total }, (_, offset) => shardOf(files, { index: offset + 1, total }));
  // The node-shards matrix in .github/workflows/playwright.yml.
  const shardCount = 8;
  const shards = Array.from({ length: shardCount }, (_, offset) => offset + 1).map((index) =>
    execFileSync(
      process.execPath,
      [join(scripts, "run-regressions.mjs"), "--list", "--shard", `${index}/${shardCount}`],
      {
        encoding: "utf8",
        timeout: 10_000,
      },
    )
      .trim()
      .split("\n"),
  );
  assert.deepEqual(shards.flat().sort(), everyFile);
  assert.equal(new Set(shards.flat()).size, everyFile.length, "a file must run in exactly one shard");
  assert.deepEqual(shards, deal(everyFile, shardCount), "each shard job deals as the runner does");
  const slowest = [...everyFile].sort((a, b) => regressionMs(b) - regressionMs(a)).slice(0, shardCount);
  for (const [index, shard] of shards.entries()) {
    assert.equal(
      shard.filter((file) => slowest.includes(file)).length,
      1,
      `shard ${index + 1} takes one of the slowest files`,
    );
  }
  // At any shard count every file runs exactly once, the deal is the same whatever order the files were found in, and
  // the longest shard is longer than the shortest by no more than the longest file.
  const longestFile = Math.max(...everyFile.map(regressionMs));
  for (const total of [1, 2, 3, 5, 8, 13]) {
    const dealt = deal(everyFile, total);
    assert.deepEqual(dealt.flat().sort(), everyFile, `${total} shards run every file exactly once`);
    assert.deepEqual(deal([...everyFile].reverse(), total), dealt, `${total} shards are dealt the same from any order`);
    const times = dealt.map((shard) => shard.reduce((sum, file) => sum + regressionMs(file), 0));
    assert.ok(Math.max(...times) - Math.min(...times) <= longestFile, `${total} shards: ${times.join(", ")} ms`);
  }
  // Files measured at 0 ms still spread over the shards instead of all landing on the first.
  const instant = everyFile.filter((file) => regressionMs(file) === 0);
  for (const total of [2, 3].filter((count) => count <= instant.length)) {
    assert.ok(
      deal(instant, total).every((shard) => shard.length > 0),
      `${total} shards each get a 0 ms file`,
    );
  }
  for (const value of ["0/4", "5/4", "1", "a/b"]) {
    const rejected = spawnSync(process.execPath, [join(scripts, "run-regressions.mjs"), "--list", "--shard", value], {
      encoding: "utf8",
      timeout: 10_000,
    });
    assert.equal(rejected.status, 1, `--shard ${value} must be refused`);
    assert.match(rejected.stderr, /--shard <i>\/<n>/u);
  }
  // Repeated --filter selects the union, and a miss names every filter.
  const filtered = (...filters) =>
    execFileSync(
      process.execPath,
      [join(scripts, "run-regressions.mjs"), "--list", ...filters.flatMap((filter) => ["--filter", filter])],
      { encoding: "utf8", timeout: 10_000 },
    )
      .trim()
      .split("\n");
  const [first, second] = ["regression-timeout-policy", "release-tag-version"];
  assert.deepEqual(filtered(first, second), [...filtered(first), ...filtered(second)].sort());
  const missed = spawnSync(
    process.execPath,
    [join(scripts, "run-regressions.mjs"), "--list", "--filter", "no-such-a", "--filter", "no-such-b"],
    { encoding: "utf8", timeout: 10_000 },
  );
  assert.equal(missed.status, 1, "filters that match nothing must fail");
  assert.match(missed.stderr, /no-such-a, no-such-b/u);
  const imported = execFileSync(process.execPath, ["--input-type=module", "-"], {
    input: `import { regressionTimeoutMs } from ${JSON.stringify(pathToFileURL(join(scripts, "run-regressions.mjs")).href)}; console.log(regressionTimeoutMs('scripts/regressions/prompt/assembly.regression.ts'));`,
    encoding: "utf8",
    timeout: 10_000,
  });
  assert.equal(imported.trim(), "30000", "importing from stdin must not run the CLI or require a filename");
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log("Scoped regression timeouts and absolute/symlink CLI entry passed.");
