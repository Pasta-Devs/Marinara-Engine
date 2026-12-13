// The top bar's "Working" list: jobs show while they run and go when they end, a long poll answers when the list
// changes, a keyed job is listed once however often it starts and until its last run ends, and a job never heard
// from again is forgotten (until it reports again).
import assert from "node:assert/strict";
import { runNamedCases } from "../fixtures/named-cases.js";

const {
  beginBackgroundWork,
  listBackgroundWork,
  mediaJobStarted,
  pauseBackgroundWork,
  runAsMediaJob,
  waitForBackgroundWork,
  withBackgroundWorkContext,
} = await import("../../../packages/server/src/services/background-work.js");
const { LocalModelTurns } = await import("../../../packages/server/src/services/sidecar/local-model-priority.js");
const { reportBuiltInModelTurns } =
  await import("../../../packages/server/src/services/sidecar/built-in-model-work.js");
const { reportAddOnCall } =
  await import("../../../packages/server/src/services/capability-packages/capability-background-work.js");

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
  {
    name: "a picture waits for its turn, then runs; Stop aborts it; a call inside it stays one job",
    run: async () => {
      let started!: () => void;
      const providerCall = new Promise<void>((resolve) => (started = resolve));
      let seenSignal: AbortSignal | undefined;
      const outer = new AbortController();
      const run = withBackgroundWorkContext({ label: "Dana", chatId: "c1" }, () =>
        runAsMediaJob("image-generation", { using: "gpt-image", signal: outer.signal }, async (signal) => {
          seenSignal = signal;
          // A fallback hop inside the job is not a second job.
          await runAsMediaJob("image-generation", { signal }, async () => {
            assert.equal(listBackgroundWork().items.length, 1);
          });
          await providerCall;
          mediaJobStarted();
          await new Promise<void>((resolve, reject) => {
            signal!.addEventListener("abort", () => reject(signal!.reason), { once: true });
          });
        }),
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
      let [job] = listBackgroundWork().items;
      assert.equal(job?.kind, "image-generation");
      assert.equal(job?.label, "Dana", "named by the context it was asked for in");
      assert.equal(job?.chatId, "c1");
      assert.equal(job?.state, "waiting");
      assert.equal(job?.stops, true);
      started();
      await new Promise((resolve) => setTimeout(resolve, 0));
      [job] = listBackgroundWork().items;
      assert.equal(job?.state, undefined, "no longer waiting once the provider call starts");
      assert.equal(pauseBackgroundWork(job!.id), true);
      await assert.rejects(run);
      assert.equal(seenSignal?.aborted, true);
      assert.equal(outer.signal.aborted, false, "Stop cancels this job, not its caller's other work");
      assert.deepEqual(listBackgroundWork().items, []);
    },
  },
  {
    name: "the built-in model is listed only for work beside the reply, and says when a reply waits",
    run: async () => {
      const turns = new LocalModelTurns(() => 1, reportBuiltInModelTurns);
      let finishTracker!: () => void;
      const tracker = turns.run("turn", undefined, () => new Promise<void>((resolve) => (finishTracker = resolve)));
      let [job] = listBackgroundWork().items;
      assert.equal(job?.kind, "local-model");
      assert.equal(job?.running, 1);
      const reply = turns.run("reply", undefined, async () => {
        assert.equal(listBackgroundWork().items[0]?.state, undefined, "the reply running clears the note");
      });
      [job] = listBackgroundWork().items;
      assert.equal(job?.state, "reply-waiting");
      finishTracker();
      await Promise.all([tracker, reply]);
      // Lingers a moment so side work that starts again at once does not blink.
      assert.equal(listBackgroundWork().items.length, 1);
      await new Promise((resolve) => setTimeout(resolve, 3_100));
      assert.deepEqual(listBackgroundWork().items, []);
    },
  },
  {
    name: "an add-on's model call is listed under its name while it runs",
    run: async () => {
      const call = reportAddOnCall("Noodle", async (_messages: unknown, _options: { model?: string }) => {
        const job = listBackgroundWork().items.find((item) => item.kind === "addon");
        assert.equal(job?.label, "Noodle");
        assert.equal(job?.using, "glm-5");
        return "ok";
      });
      assert.equal(await call([], { model: "glm-5" }), "ok");
      assert.equal(listBackgroundWork().items.filter((item) => item.kind === "addon").length, 0);
    },
  },
]);

console.log("background-work regression passed");
