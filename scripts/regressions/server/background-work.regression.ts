// The top bar's "Working" list: jobs show while they run and go when they end, a long poll answers when the list
// changes, a keyed job is listed once however often it starts and until its last run ends, and a job never heard
// from again is forgotten (until it reports again).
import assert from "node:assert/strict";
import { runNamedCases } from "../fixtures/named-cases.js";

const { beginBackgroundWork, listBackgroundWork, pauseBackgroundWork, waitForBackgroundWork } =
  await import("../../../packages/server/src/services/background-work.js");

await runNamedCases([
  {
    name: "a job is listed while it runs, wakes a long poll, and pauses only when it can",
    run: async () => {
      const start = listBackgroundWork().version;
      const waiting = waitForBackgroundWork(start, 5000);
      let paused = 0;
      const job = beginBackgroundWork({ kind: "background-pictures", key: "pics", total: 3, onPause: () => paused++ });
      // Woken by the change, well before the 5 s the poll would wait otherwise.
      const woke = await Promise.race([
        waiting,
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error("the long poll was not woken")), 1000)),
      ]);
      assert.equal(woke.items.length, 1);
      assert.equal(woke.items[0]!.total, 3);

      // A second start with the same key is the same entry.
      const again = beginBackgroundWork({ kind: "background-pictures", key: "pics", total: 5 });
      assert.equal(again.id, job.id);
      assert.equal(listBackgroundWork().items.length, 1);
      assert.equal(listBackgroundWork().items[0]!.total, 5);

      assert.equal(pauseBackgroundWork(job.id), true);
      assert.equal(paused, 1);
      const download = beginBackgroundWork({ kind: "download", label: "model.gguf" });
      assert.equal(pauseBackgroundWork(download.id), false, "a download has no Pause");

      download.end();
      job.end();
      job.end();
      // Two runs share the key (overlapping warm-ups): the entry stays until the second one ends too.
      assert.equal(listBackgroundWork().items.length, 1, "the other run with the key is still going");
      again.end();
      assert.deepEqual(listBackgroundWork().items, []);
    },
  },
  {
    name: "a job not heard from for 15 minutes is taken off the list",
    run: async () => {
      const realNow = Date.now;
      try {
        const job = beginBackgroundWork({ kind: "memory-upkeep", chatId: "c1" });
        assert.equal(listBackgroundWork().items.length, 1);
        const later = realNow() + 16 * 60_000;
        Date.now = () => later;
        assert.deepEqual(listBackgroundWork().items, []);
        // Still running after a long step: its next update lists it again, and its end takes it off.
        job.update({ done: 1 });
        assert.equal(listBackgroundWork().items[0]?.done, 1, "a job that reports again is listed again");
        job.end();
        assert.deepEqual(listBackgroundWork().items, []);
      } finally {
        Date.now = realNow;
      }
    },
  },
]);

console.log("background-work regression passed");
