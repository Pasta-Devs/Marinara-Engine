import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dealShardFiles, listProjectTests } from "../../e2e-shard.mjs";
import { fileTimesFromLog, medianOf } from "../../update-e2e-timings.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

const files = ["a.e2e.ts", "b.e2e.ts", "c.e2e.ts", "d.e2e.ts", "e.e2e.ts"];
const weights = { "a.e2e.ts": 30, "b.e2e.ts": 4, "c.e2e.ts": 10, "d.e2e.ts": 2, "e.e2e.ts": 1 };

await runNamedCases([
  {
    name: "every file runs exactly once at any shard count",
    run: () => {
      for (const total of [1, 2, 3, 5, 8]) {
        const shards = dealShardFiles(files, weights, total);
        assert.equal(shards.length, total);
        assert.deepEqual(shards.flat().sort(), [...files].sort());
      }
    },
  },
  {
    name: "the heaviest files spread and the deal ignores input order",
    run: () => {
      const dealt = dealShardFiles(files, weights, 3);
      assert.deepEqual(dealt, dealShardFiles([...files].reverse(), weights, 3));
      assert.equal(
        dealt.filter((shard) => shard.includes("a.e2e.ts") && shard.includes("c.e2e.ts")).length,
        0,
        "the two heaviest files must not share a shard",
      );
      assert.equal(dealt[0][0], "a.e2e.ts", "the heaviest file is dealt first");
    },
  },
  {
    name: "a file with no time counts as the median file",
    run: () => {
      assert.deepEqual(dealShardFiles(["x.e2e.ts", "a.e2e.ts"], { "a.e2e.ts": 30 }, 2), [["a.e2e.ts"], ["x.e2e.ts"]]);
    },
  },
  {
    name: "a file longer than a shard's share runs in parts, each test line once and on its own shard",
    run: () => {
      // 140 s over 3 shards is a 46.7 s share, so the 100 s file needs three parts. Line 9 holds two tests (a loop).
      const longWeights = { "long.e2e.ts": 100, "a.e2e.ts": 10, "b.e2e.ts": 10, "c.e2e.ts": 10, "d.e2e.ts": 10 };
      const lines = { "long.e2e.ts": [40, 9, 5, 9, 31, 20, 12], "a.e2e.ts": [3, 8] };
      const dealt = dealShardFiles(Object.keys(longWeights), longWeights, 3, lines);
      assert.deepEqual(dealt, dealShardFiles(Object.keys(longWeights).reverse(), longWeights, 3, lines));
      assert.deepEqual(
        dealt.flat().sort(),
        [
          ...["5", "9", "12", "20", "31", "40"].map((line) => `long.e2e.ts:${line}`),
          "a.e2e.ts",
          "b.e2e.ts",
          "c.e2e.ts",
          "d.e2e.ts",
        ].sort(),
      );
      const parts = dealt.map((shard) => shard.filter((entry) => entry.startsWith("long.e2e.ts:")));
      assert.ok(
        parts.every((part) => part.length === 2),
        `each shard gets one run of two lines: ${JSON.stringify(parts)}`,
      );
      assert.deepEqual(parts.flat(), [
        "long.e2e.ts:5",
        "long.e2e.ts:9",
        "long.e2e.ts:12",
        "long.e2e.ts:20",
        "long.e2e.ts:31",
        "long.e2e.ts:40",
      ]);
    },
  },
  {
    name: "a file within its share, or with no test lines known, stays whole",
    run: () => {
      assert.deepEqual(dealShardFiles(files, weights, 3, { "c.e2e.ts": [1, 2, 3] }), dealShardFiles(files, weights, 3));
      assert.ok(dealShardFiles(files, weights, 3, { "a.e2e.ts": [] }).flat().includes("a.e2e.ts"));
    },
  },
  {
    name: "the updater reads the list reporter's lines and takes the median of several runs",
    run: () => {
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
      // The median keeps one slow runner out of the weights: the middle value, not the average.
      assert.deepEqual(
        Object.fromEntries(
          medianOf([new Map([["p/f.e2e.ts", 60]]), new Map([["p/f.e2e.ts", 5]]), new Map([["p/f.e2e.ts", 4]])]),
        ),
        { "p/f.e2e.ts": 5 },
      );
      assert.deepEqual(Object.fromEntries(medianOf([new Map([["p/g.e2e.ts", 1.234]])])), { "p/g.e2e.ts": 1.2 });
    },
  },
  {
    name: "the listing keeps its JSON on stdout when the shard job exports a JSON output file",
    run: () => {
      // The action exports PLAYWRIGHT_JSON_OUTPUT_FILE for its own reporter; inherited, it would send the listing's
      // JSON there and leave stdout empty for the deal to parse.
      const previous = process.env.PLAYWRIGHT_JSON_OUTPUT_FILE;
      const dir = mkdtempSync(join(tmpdir(), "marinara-shard-listing-"));
      process.env.PLAYWRIGHT_JSON_OUTPUT_FILE = join(dir, "results.json");
      try {
        const listed = listProjectTests("desktop-chromium");
        assert.ok(listed.size > 0, "the listing names the project's spec files");
        assert.ok(
          [...listed.keys()].every((file) => file.endsWith(".e2e.ts")),
          [...listed.keys()].slice(0, 3).join(", "),
        );
        const lines = [...listed.values()].flat();
        assert.ok(lines.length > 0, "the listing gives the lines its tests are declared on");
        assert.ok(
          lines.every((line) => Number.isInteger(line) && line > 0),
          lines.slice(0, 3).join(", "),
        );
      } finally {
        if (previous === undefined) delete process.env.PLAYWRIGHT_JSON_OUTPUT_FILE;
        else process.env.PLAYWRIGHT_JSON_OUTPUT_FILE = previous;
        rmSync(dir, { recursive: true, force: true });
      }
    },
  },
]);
