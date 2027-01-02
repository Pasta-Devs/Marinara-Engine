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
const { cancelComfyUiPrompt, cancelComfyUiPromptOnAbort, comfyUiHasTargetedInterrupt } =
  await import("../../../packages/server/src/services/image/comfyui-cancel.js");
const { LocalModelTurns } = await import("../../../packages/server/src/services/sidecar/local-model-priority.js");
const { reportBuiltInModelTurns } =
  await import("../../../packages/server/src/services/sidecar/built-in-model-work.js");
const { reportAddOnCall, reportAddOnStream } =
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
    name: "a call listed for as long as it runs is not forgotten after 15 minutes without a report",
    run: async () => {
      const realNow = Date.now;
      let finish!: () => void;
      const run = runAsMediaJob("video-generation", {}, () => new Promise<void>((resolve) => (finish = resolve)));
      try {
        const later = realNow() + 16 * 60_000;
        Date.now = () => later;
        assert.equal(listBackgroundWork().items.length, 1, "a long render keeps its entry and its Stop");
      } finally {
        Date.now = realNow;
      }
      finish();
      await run;
      assert.deepEqual(listBackgroundWork().items, []);
    },
  },
  {
    name: "a fallback hop waits for its turn again until its provider call starts",
    run: async () => {
      await runAsMediaJob("video-generation", { using: "model-a" }, async (signal) => {
        mediaJobStarted();
        assert.equal(listBackgroundWork().items[0]?.state, undefined);
        await runAsMediaJob("image-generation", { using: "model-b", signal }, async () => {
          assert.equal(listBackgroundWork().items[0]?.state, "waiting", "the fallback is queued, not running");
          assert.equal(listBackgroundWork().items[0]?.using, "model-b", "the fallback names its own model");
          mediaJobStarted();
          assert.equal(listBackgroundWork().items[0]?.state, undefined);
        });
      });
    },
  },
  {
    name: "Stop takes a ComfyUI prompt off the queue, or interrupts it only while it is the one rendering",
    run: async () => {
      const calls: string[] = [];
      // A fake ComfyUI: `queues` are what each /queue read returns in turn (the last one repeats).
      const comfy =
        (queues: Array<{ running: string[]; pending: string[] }>, version = "0.3.60") =>
        async (url: string, init: RequestInit) => {
          const path = url.replace("http://comfy/api", "");
          calls.push(`${init.method ?? "GET"} ${path} ${init.body ?? ""}`.trim());
          if (path === "/system_stats") return Response.json({ system: { comfyui_version: version } });
          if (path === "/queue" && !init.method) {
            const { running, pending } = queues.length > 1 ? queues.shift()! : queues[0]!;
            const rows = (ids: string[]) => ids.map((id, index) => [index, id, {}, {}, []]);
            return Response.json({ queue_running: rows(running), queue_pending: rows(pending) });
          }
          return new Response("{}");
        };
      const pendingP1 = { running: ["p0"], pending: ["p1"] };
      const runningP1 = { running: ["p1"], pending: [] };
      const gone = { running: [], pending: [] };
      await cancelComfyUiPrompt("http://comfy", "p1", comfy([pendingP1, gone]));
      assert.deepEqual(calls, ["GET /queue", 'POST /queue {"delete":["p1"]}', "GET /queue"]);
      calls.length = 0;
      await cancelComfyUiPrompt("http://comfy", "p1", comfy([runningP1]));
      assert.deepEqual(calls, ["GET /queue", "GET /system_stats", 'POST /interrupt {"prompt_id":"p1"}']);
      calls.length = 0;
      // It started rendering between the queue read and the delete: the second read catches it.
      await cancelComfyUiPrompt("http://comfy", "p1", comfy([pendingP1, runningP1]));
      assert.deepEqual(calls, [
        "GET /queue",
        'POST /queue {"delete":["p1"]}',
        "GET /queue",
        "GET /system_stats",
        'POST /interrupt {"prompt_id":"p1"}',
      ]);
      calls.length = 0;
      await cancelComfyUiPrompt("http://comfy", "p1", comfy([{ running: ["someone-else"], pending: [] }]));
      assert.deepEqual(calls, ["GET /queue"], "never interrupts another prompt's render");
      calls.length = 0;
      // An older ComfyUI interrupts whatever renders, whatever prompt_id says: it is not asked to.
      await cancelComfyUiPrompt("http://comfy", "p1", comfy([runningP1], "0.3.56"));
      assert.deepEqual(calls, ["GET /queue", "GET /system_stats"]);
      calls.length = 0;
      // Stopped while ComfyUI still checks the workflow: not on the queue yet, so it is looked for until it arrives.
      await cancelComfyUiPrompt("http://comfy", "p1", comfy([gone, gone, pendingP1, gone]), { waitForQueueMs: 5_000 });
      assert.deepEqual(calls, [
        "GET /queue",
        "GET /queue",
        "GET /queue",
        'POST /queue {"delete":["p1"]}',
        "GET /queue",
      ]);
      calls.length = 0;
      await cancelComfyUiPrompt("http://comfy", "p1", comfy([gone]));
      assert.deepEqual(calls, ["GET /queue"], "without waitForQueueMs, a prompt not on the queue is done with");
      calls.length = 0;
      // A refused delete is not taken for done: nothing more is sent, and the failure is logged.
      const refusing = async (url: string, init: RequestInit) =>
        init.method ? new Response("busy", { status: 503 }) : comfy([pendingP1])(url, init);
      await cancelComfyUiPrompt("http://comfy", "p1", refusing);
      assert.deepEqual(calls, ["GET /queue"]);
      assert.equal(comfyUiHasTargetedInterrupt("0.3.57"), true);
      assert.equal(comfyUiHasTargetedInterrupt("v0.4.0"), true);
      assert.equal(comfyUiHasTargetedInterrupt("0.3.9"), false);
      assert.equal(comfyUiHasTargetedInterrupt(undefined), false);

      // Wired to the job's signal: an abort while waiting cancels the prompt; a finished wait leaves it alone.
      calls.length = 0;
      const stop = new AbortController();
      const waiting = cancelComfyUiPromptOnAbort(stop.signal, "http://comfy", "p1", comfy([runningP1]), async () => {
        await new Promise((_, reject) => stop.signal.addEventListener("abort", () => reject(stop.signal.reason)));
      });
      stop.abort();
      await assert.rejects(waiting);
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert.deepEqual(calls, ["GET /queue", "GET /system_stats", 'POST /interrupt {"prompt_id":"p1"}']);
      calls.length = 0;
      const after = new AbortController();
      await cancelComfyUiPromptOnAbort(after.signal, "http://comfy", "p1", comfy([runningP1]), async () => "done");
      after.abort();
      await new Promise((resolve) => setTimeout(resolve, 0));
      assert.deepEqual(calls, [], "a finished render is not cancelled afterwards");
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
      for (let waited = 0; waited < 5_000 && listBackgroundWork().items.length > 0; waited += 50) {
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      assert.deepEqual(listBackgroundWork().items, [], "gone once the linger ends");
    },
  },
  {
    name: "a queue listener that throws does not keep the built-in model's slot",
    run: async () => {
      const turns = new LocalModelTurns(
        () => 1,
        () => {
          throw new Error("listener failed");
        },
      );
      assert.equal(await turns.run("turn", undefined, async () => "first"), "first");
      assert.equal(await turns.run("turn", undefined, async () => "second"), "second", "the one slot was freed");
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
  {
    name: "an add-on's stream stays listed past 15 minutes while chunks keep coming",
    run: async () => {
      const realNow = Date.now;
      const start = realNow();
      const stream = reportAddOnStream("Noodle", async function* (_messages: unknown, _options: { model?: string }) {
        yield "a";
        yield "b";
        return "end";
      })([], { model: "glm-5" });
      const addOnJobs = () => listBackgroundWork().items.filter((item) => item.kind === "addon");
      try {
        Date.now = () => start;
        assert.equal((await stream.next()).value, "a");
        Date.now = () => start + 10 * 60_000;
        assert.equal((await stream.next()).value, "b");
        Date.now = () => start + 20 * 60_000;
        assert.equal(addOnJobs().length, 1, "a chunk ten minutes ago keeps it listed");
      } finally {
        Date.now = realNow;
      }
      assert.deepEqual(await stream.next(), { done: true, value: "end" });
      assert.equal(addOnJobs().length, 0);
    },
  },
]);

console.log("background-work regression passed");
