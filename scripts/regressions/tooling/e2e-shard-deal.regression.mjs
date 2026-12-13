import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dealShardFiles } from "../../e2e-shard.mjs";
import { fileTimesFromLog, medianOf } from "../../update-e2e-timings.mjs";

const files = ["a.e2e.ts", "b.e2e.ts", "c.e2e.ts", "d.e2e.ts", "e.e2e.ts"];
const weights = { "a.e2e.ts": 30, "b.e2e.ts": 4, "c.e2e.ts": 10, "d.e2e.ts": 2, "e.e2e.ts": 1 };

// Every file runs exactly once, whatever the shard count, so no spec can fall between shards.
for (const total of [1, 2, 3, 5, 8]) {
  const shards = dealShardFiles(files, weights, total);
  assert.equal(shards.length, total);
  assert.deepEqual(shards.flat().sort(), [...files].sort());
}

// Each heavy file goes onto the lightest shard, and the deal does not depend on the order the files arrived in.
const dealt = dealShardFiles(files, weights, 3);
assert.deepEqual(dealt, dealShardFiles([...files].reverse(), weights, 3));
assert.equal(
  dealt.filter((shard) => shard.includes("a.e2e.ts") && shard.includes("c.e2e.ts")).length,
  0,
  "the two heaviest files must not share a shard",
);
assert.equal(dealt[0][0], "a.e2e.ts", "the heaviest file is dealt first");

// A file with no recorded time counts as the median file (30 here, the only recorded time).
assert.deepEqual(dealShardFiles(["x.e2e.ts", "a.e2e.ts"], { "a.e2e.ts": 30 }, 2), [["a.e2e.ts"], ["x.e2e.ts"]]);

// The updater reads the list reporter's result lines, adds up a file's tests, and understands each unit.
const log = [
  "job\tUNKNOWN STEP\t2026-12-13T02:32:11Z   ✓    1 [mobile-chromium] › e2e/a.e2e.ts:38:5 › first (22.4s)",
  "job\tUNKNOWN STEP\t2026-12-13T02:32:12Z   ✓    2 [desktop-chromium] › e2e/a.e2e.ts:10:3 › second (500ms)",
  "job\tUNKNOWN STEP\t2026-12-13T02:32:13Z   ✓    3 [mobile-webkit] › e2e/b.e2e.ts › third (1.5m)",
  "job\tUNKNOWN STEP\t2026-12-13T02:32:14Z   -    4 [mobile-chromium] › e2e/c.e2e.ts › skipped",
].join("\r\n");
assert.deepEqual(Object.fromEntries(fileTimesFromLog(log)), {
  "mobile-chromium/a.e2e.ts": 22.4,
  "desktop-chromium/a.e2e.ts": 0.5,
  "mobile-webkit/b.e2e.ts": 90,
});

// The median across runs keeps one slow runner out of the weights: the middle value, not the average.
assert.deepEqual(
  Object.fromEntries(
    medianOf([new Map([["p/f.e2e.ts", 60]]), new Map([["p/f.e2e.ts", 5]]), new Map([["p/f.e2e.ts", 4]])]),
  ),
  { "p/f.e2e.ts": 5 },
);
assert.deepEqual(Object.fromEntries(medianOf([new Map([["p/g.e2e.ts", 1.234]])])), { "p/g.e2e.ts": 1.2 });

// The shard action deals with this module instead of Playwright's count split, and names the files on the command line.
const action = readFileSync(new URL("../../../.github/actions/playwright-shard/action.yml", import.meta.url), "utf8");
assert.match(action, /node scripts\/e2e-shard\.mjs/u);
assert.match(action, /"\$\{selection\[@\]\}"/u);
