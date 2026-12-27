/**
 * How Marinara shares this machine between its built-in models.
 *
 * - Turn order on the built-in chat model: before-reply agents, then the reply, then
 *   agents beside or after it, then everything else, with one slot kept for the first two.
 * - Auto picks one or two parallel slots from the memory the model lands on.
 * - An unused model is unloaded after the Engine-wide time, and a model about to load
 *   unloads idle ones that share its memory before it warns.
 * - The search model and Local Whisper let go of their memory when nothing has used them for a while, never while
 *   something does, and load again on the next use.
 * - A device with no ONNX Runtime, and the Lite build, say that they can't run the small models, and each of
 *   those refuses in plain words.
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  linkSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  mkdirSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mock } from "node:test";
import { pathToFileURL } from "node:url";

const root = mkdtempSync(join(tmpdir(), "marinara-local-models-"));
process.env.DATA_DIR = root;

const { LocalModelTurns, runWithLocalModelPriority, currentLocalModelPriority, lowerLocalModelPriorityAfterReply } =
  await import("../../../packages/server/src/services/sidecar/local-model-priority.js");
const { pickAutoParallel, isPhoneRuntime } =
  await import("../../../packages/server/src/services/sidecar/sidecar-parallel.js");
const { localModelManager, parseVmStat } =
  await import("../../../packages/server/src/services/sidecar/local-model-manager.js");

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const GB = 1_000_000_000;

try {
  // ── turn order ────────────────────────────────────────────────────────────
  {
    // One slot: whoever waits goes in level order, then first come.
    const turns = new LocalModelTurns(() => 1);
    const order: string[] = [];
    let releaseFirst!: () => void;
    const first = turns.run("background", undefined, () => new Promise<void>((done) => (releaseFirst = done)));
    await sleep(5);
    const queued = [
      turns.run("turn", undefined, async () => void order.push("turn")),
      turns.run("background", undefined, async () => void order.push("background")),
      turns.run("reply", undefined, async () => void order.push("reply")),
      turns.run("prepare", undefined, async () => void order.push("prepare")),
    ];
    await sleep(5);
    assert.deepEqual(order, [], "nothing overtakes a request already running on the only slot");
    releaseFirst();
    await first;
    await Promise.all(queued);
    assert.deepEqual(order, ["prepare", "reply", "turn", "background"], "before-reply agents first, then the reply");
  }

  {
    // Two slots: trackers and background work leave one free for the reply.
    const turns = new LocalModelTurns(() => 2);
    let releaseTracker!: () => void;
    const tracker = turns.run("turn", undefined, () => new Promise<void>((done) => (releaseTracker = done)));
    await sleep(5);
    let secondTrackerStarted = false;
    const secondTracker = turns.run("turn", undefined, async () => {
      secondTrackerStarted = true;
    });
    await sleep(5);
    assert.equal(secondTrackerStarted, false, "a second tracker waits instead of taking the reserved slot");
    let replyStarted = false;
    await turns.run("reply", undefined, async () => {
      replyStarted = true;
    });
    assert.equal(replyStarted, true, "the reply starts at once beside a running tracker");
    releaseTracker();
    await Promise.all([tracker, secondTracker]);
    assert.equal(secondTrackerStarted, true);

    // Before-reply agents may use both slots.
    let releaseA!: () => void;
    const prepA = turns.run("prepare", undefined, () => new Promise<void>((done) => (releaseA = done)));
    await sleep(5);
    let prepBStarted = false;
    const prepB = turns.run("prepare", undefined, async () => void (prepBStarted = true));
    await sleep(5);
    assert.equal(prepBStarted, true, "two before-reply agents run together");
    releaseA();
    await Promise.all([prepA, prepB]);
  }

  {
    // A request cancelled while it waits leaves the queue and does not take a slot.
    const turns = new LocalModelTurns(() => 1);
    let release!: () => void;
    const running = turns.run("reply", undefined, () => new Promise<void>((done) => (release = done)));
    await sleep(5);
    const abort = new AbortController();
    let ranWithSignalAborted = false;
    const cancelled = turns.run("background", abort.signal, async () => {
      ranWithSignalAborted = abort.signal.aborted;
    });
    abort.abort();
    await cancelled;
    assert.equal(ranWithSignalAborted, true, "a cancelled waiter returns at once");
    assert.equal(turns.snapshot().waiting.background, 0);
    release();
    await running;
    assert.equal(turns.busy(), false);
  }

  {
    // A held stream keeps its slot until released.
    const turns = new LocalModelTurns(() => 1);
    const release = await turns.acquire("reply", undefined);
    assert.equal(turns.snapshot().running.reply, 1);
    let waited = false;
    const next = turns.run("prepare", undefined, async () => void (waited = true));
    await sleep(5);
    assert.equal(waited, false);
    release();
    release();
    await next;
    assert.equal(waited, true);
    assert.equal(turns.snapshot().running.reply, 0, "releasing twice frees once");
  }

  // ── priority context ──────────────────────────────────────────────────────
  {
    assert.equal(currentLocalModelPriority(), "background", "outside a generation everything is background");
    await runWithLocalModelPriority("prepare", async () => {
      assert.equal(currentLocalModelPriority(), "prepare");
      await sleep(1);
      // A summary started during the reply keeps the context it was started in, and sees it lowered.
      lowerLocalModelPriorityAfterReply();
      assert.equal(currentLocalModelPriority(), "turn", "work after the reply ranks with the trackers");
    });
  }

  // ── Auto parallel ─────────────────────────────────────────────────────────
  {
    const base = { contextSize: 8192, phone: false, platform: "linux", arch: "x64" } as const;
    assert.equal(
      pickAutoParallel({ ...base, modelBytes: 5 * GB, placement: "gpu", gpuTotalBytes: 24 * GB }).jobs,
      2,
      "a 24 GB card has room for two",
    );
    assert.equal(
      pickAutoParallel({ ...base, modelBytes: 5.5 * GB, placement: "gpu", gpuTotalBytes: 8 * GB }).jobs,
      1,
      "an 8 GB card with a 5.5 GB model runs one",
    );
    assert.equal(
      pickAutoParallel({ ...base, modelBytes: 5 * GB, placement: "cpu", gpuTotalBytes: null, systemTotalBytes: 8 * GB })
        .jobs,
      1,
      "an 8 GB laptop on the CPU runs one",
    );
    assert.equal(
      pickAutoParallel({
        ...base,
        modelBytes: 5 * GB,
        placement: "cpu",
        gpuTotalBytes: null,
        systemTotalBytes: 32 * GB,
      }).jobs,
      2,
    );
    assert.equal(
      pickAutoParallel({
        ...base,
        modelBytes: 5 * GB,
        placement: "gpu",
        gpuTotalBytes: null,
        platform: "darwin",
        arch: "arm64",
        systemTotalBytes: 8 * GB,
      }).jobs,
      1,
      "an 8 GB Mac runs one",
    );
    assert.equal(
      pickAutoParallel({ ...base, modelBytes: 5 * GB, placement: "gpu", gpuTotalBytes: null }).jobs,
      2,
      "an unreadable card keeps the old default",
    );
    assert.equal(
      pickAutoParallel({ ...base, phone: true, modelBytes: 1 * GB, placement: "cpu", gpuTotalBytes: null }).jobs,
      1,
    );
    assert.equal(isPhoneRuntime({ PREFIX: "/data/data/com.termux/files/usr" }, "linux"), true);
    assert.equal(isPhoneRuntime({}, "linux"), false);
  }

  // ── macOS memory reading ──────────────────────────────────────────────────
  {
    const vmStat = `Mach Virtual Memory Statistics: (page size of 16384 bytes)
Pages free:                               10000.
Pages active:                            200000.
Pages inactive:                           50000.
Pages speculative:                         5000.
Pages purgeable:                           1000.`;
    assert.equal(parseVmStat(vmStat), (10000 + 50000 + 5000 + 1000) * 16384);
    assert.equal(parseVmStat("nonsense"), null);
  }

  // ── idle unload and making room ───────────────────────────────────────────
  {
    const loaded = new Map<string, boolean>([
      ["utility", true],
      ["embedding", true],
      ["decision", false],
    ]);
    const unloads: string[] = [];
    for (const id of ["utility", "embedding", "decision"] as const) {
      localModelManager.register({
        id,
        label: () => id,
        isLoaded: () => loaded.get(id) === true,
        footprintBytes: () => 2 * GB,
        placement: () => "gpu",
        unload: async (reason) => {
          unloads.push(`${id}:${reason}`);
          loaded.set(id, false);
        },
      });
    }

    // Making room: 3 GB free on a 12 GB card, the decision model wants 4.5 GB.
    let free = 3 * GB;
    localModelManager.setTestHooks({
      minuteMs: 20,
      readMemory: async () => ({ kind: "gpu", totalBytes: 12 * GB, availableBytes: free }),
    });
    // The embedding model is busy, so only the utility model may step aside.
    const endEmbedding = localModelManager.begin("embedding");
    const warning = await localModelManager.prepareToLoad("decision", 4.5 * GB, "gpu");
    assert.deepEqual(unloads, ["utility:memory"], "an idle model steps aside; a busy one never does");
    assert.equal(warning, null, "after unloading the utility model the decision model fits");
    assert.equal(localModelManager.slotStatus("utility")?.unloadedForMemoryAt !== null, true);

    // Nothing left to unload: it still loads, with a warning on its page.
    free = 1 * GB;
    loaded.set("utility", false);
    const tight = await localModelManager.prepareToLoad("decision", 4.5 * GB, "gpu");
    assert.match(tight ?? "", /needs about 4\.5 GB/u);
    assert.equal(localModelManager.getMemoryWarning("decision"), tight);
    const tooBig = await localModelManager.prepareToLoad("decision", 20 * GB, "gpu");
    assert.match(tooBig ?? "", /more than this machine/u);
    // A CPU model is not weighed against the card.
    unloads.length = 0;
    loaded.set("utility", true);
    await localModelManager.prepareToLoad("main", 30 * GB, "unknown");
    assert.deepEqual(unloads, [], "an unreadable placement never unloads anything");
    endEmbedding();

    // Idle unload: 5 "minutes" of 20 ms each.
    unloads.length = 0;
    loaded.set("utility", false);
    localModelManager.updateSettings({ idleUnloadMinutes: 5 });
    const saved = JSON.parse(readFileSync(join(root, "models", "local-models.json"), "utf8"));
    assert.equal(saved.idleUnloadMinutes, 5, "the setting is saved for the whole Engine");
    loaded.set("embedding", true);
    localModelManager.noteLoaded("embedding");
    const end = localModelManager.begin("embedding");
    await sleep(150);
    assert.deepEqual(unloads, [], "never unloaded mid-request");
    end();
    await sleep(60);
    assert.deepEqual(unloads, [], "the clock restarts after the last request");
    await sleep(100);
    assert.ok(unloads.includes("embedding:idle"), "unloaded once unused for the set time");
    assert.ok(localModelManager.slotStatus("embedding")?.unloadedForIdleAt, "the page can say why it stopped");

    // Never: nothing is unloaded. The save replaces the file whole, so a link to the old file
    // keeps the old setting (an in-place rewrite would change it too), and no temporary file is left.
    unloads.length = 0;
    const settingsPath = join(root, "models", "local-models.json");
    const oldSettings = join(root, "local-models.before.json");
    linkSync(settingsPath, oldSettings);
    localModelManager.updateSettings({ idleUnloadMinutes: 0 });
    assert.equal(JSON.parse(readFileSync(oldSettings, "utf8")).idleUnloadMinutes, 5, "the old file is never rewritten");
    assert.equal(JSON.parse(readFileSync(settingsPath, "utf8")).idleUnloadMinutes, 0, "the new setting reads back");
    assert.deepEqual(
      readdirSync(join(root, "models")).filter((name) => name.endsWith(".tmp")),
      [],
      "no temporary file is left",
    );
    loaded.set("embedding", true);
    localModelManager.noteLoaded("embedding");
    await sleep(150);
    assert.deepEqual(unloads, []);
    assert.throws(() => assert.equal(localModelManager.getSettings().idleUnloadMinutes, 7));
  }

  // ── the Auto migration of saved built-in model settings ───────────────────
  {
    mkdirSync(join(root, "models"), { recursive: true });
    writeFileSync(join(root, "models", "sidecar-config.json"), JSON.stringify({ maxParallelJobs: 2 }));
    const { sidecarModelService } =
      await import("../../../packages/server/src/services/sidecar/sidecar-model.service.js");
    assert.equal(sidecarModelService.getConfig().maxParallelJobs, 0, "the old default of 2 becomes Auto");
    sidecarModelService.updateConfig({ maxParallelJobs: 2 });
    const saved = JSON.parse(readFileSync(join(root, "models", "sidecar-config.json"), "utf8"));
    assert.equal(saved.maxParallelJobs, 2);
    assert.equal(saved.maxParallelJobsVersion, 2, "a 2 chosen after the migration stays 2");
  }

  // ── the search model and Local Whisper let go when idle (#11698) ──────────
  const { localEmbed: embedLocally, smallModelsUnsupportedReason: whyNoSmallModels } =
    await import("../../../packages/server/src/platform/local-models/local-embedder.js");
  if (whyNoSmallModels() !== null) {
    console.log("Skipped the idle unload of the small models: this computer cannot run them.");
  } else {
    // The local models inherit the stand-in for transformers.js through Node arguments, also in a child process.
    const whisperPidFile = join(root, "whisper-pid");
    const gates = join(root, "gates");
    mkdirSync(gates);
    const standIn = join(root, "transformers.mjs");
    writeFileSync(
      standIn,
      `import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
// Work named "hold" says that it began, and ends once the file "let-go" is there.
const held = async (name) => {
  const gate = (file) => join(${JSON.stringify(gates)}, file);
  if (!existsSync(gate("hold-" + name))) return;
  writeFileSync(gate("began-" + name), "");
  while (!existsSync(gate("let-go"))) await new Promise(setImmediate);
};
export const env = {};
globalThis.whisperLoaded = 0;
export const pipeline = async (task, model, options) => {
  if (task === "feature-extraction") {
    await held("load");
    return async (text) => {
      if (text === "hold") await held("embed");
      return { tolist: () => [[text.length, process.pid]] };
    };
  }
  writeFileSync(${JSON.stringify(whisperPidFile)}, String(process.pid));
  if (existsSync(join(${JSON.stringify(gates)}, "fail-load"))) throw new Error("Cannot load this model");
  if (!options.local_files_only) {
    options.progress_callback?.({status:"progress",loaded:17,total:20,file:"model.onnx"});
    mkdirSync(join(env.cacheDir, model), { recursive: true });
    writeFileSync(join(env.cacheDir, model, "model.onnx"), "a model");
  }
  globalThis.whisperLoaded += 1;
  let disposed = false;
  const hear = async (samples, options) => {
    if (!(samples instanceof Float32Array) || samples.length !== 16000 || options.task !== "transcribe") throw new Error("Wrong audio");
    if (existsSync(join(${JSON.stringify(gates)}, "fail-hear"))) throw new Error("Cannot hear this clip");
    await held("hear");
    if (disposed) throw new Error("The model was unloaded while it listened");
    return { text: " Shall we meet at four?" };
  };
  return Object.assign(hear, {
    dispose: async () => {
      disposed = true;
      globalThis.whisperLoaded -= 1;
    },
  });
};
`,
      "utf8",
    );
    const hooks = join(root, "hooks.mjs");
    writeFileSync(
      hooks,
      `import { registerHooks } from "node:module";
const standIn = { url: ${JSON.stringify(pathToFileURL(standIn).href)}, format: "module", shortCircuit: true };
registerHooks({
  resolve: (specifier, context, next) => (specifier === "@huggingface/transformers" ? standIn : next(specifier, context)),
});
`,
      "utf8",
    );
    const clearGates = () => readdirSync(gates).forEach((file) => rmSync(join(gates, file)));
    const gate = (file: string) => writeFileSync(join(gates, file), "");
    const realTimeout = globalThis.setTimeout;
    const until = async (happened: () => boolean, what: string) => {
      const deadline = Date.now() + 20_000;
      while (!happened()) {
        assert.ok(Date.now() < deadline, what);
        await new Promise((done) => realTimeout(done, 5));
      }
    };
    const began = (name: string) => until(() => existsSync(join(gates, `began-${name}`)), `${name} never began`);
    const runs = (pid: number) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    };
    const MINUTE = 60_000;

    await import(pathToFileURL(hooks).href);
    process.execArgv.push("--import", pathToFileURL(hooks).href);
    // The model's files come through the server's own fetch, so nothing is downloaded here.
    const fetched: string[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      fetched.push(url);
      return new Response("{}");
    }) as typeof fetch;
    mock.timers.enable({ apis: ["setTimeout"] });
    try {
      const embed = async (text: string) => {
        const vectors = await embedLocally([text]);
        assert.equal(vectors?.length, 1, `"${text}" has a vector`);
        const [length, pid] = vectors![0]!;
        assert.equal(length, text.length);
        return pid!;
      };

      const first = await embed("the letter in the drawer");
      assert.equal(fetched.length, 4, "the model's files are downloaded on its first use");
      mock.timers.tick(9 * MINUTE);
      assert.equal(await embed("the storm"), first);
      mock.timers.tick(9 * MINUTE);
      assert.equal(await embed("the lamp"), first, "each use starts the ten minutes again");

      gate("hold-embed");
      const slow = embed("hold");
      await began("embed");
      assert.equal(await embed("a second text beside it"), first);
      mock.timers.tick(60 * MINUTE);
      gate("let-go");
      assert.equal(await slow, first, "a text in progress is never cut off, also when another one ended meanwhile");
      clearGates();

      mock.timers.tick(10 * MINUTE);
      await until(() => !runs(first), "ten idle minutes end the search model's process");
      gate("hold-load");
      const reloading = embed("back again");
      await began("load");
      mock.timers.tick(60 * MINUTE);
      gate("let-go");
      const second = await reloading;
      assert.notEqual(second, first, "the next text loads it again, and a load in progress is not cut off either");
      clearGates();
      assert.equal(fetched.length, 4, "from the files it has");

      // A model that stops by itself costs the texts it had, not the ones after them.
      process.kill(second, "SIGKILL");
      await until(() => !runs(second), "the process is gone");
      const again = () => embedLocally(["after a crash"]);
      assert.ok((await again()) ?? (await again()), "at most the text that still went to the old process is lost");

      const { sidecarSpeechService: speech } =
        await import("../../../packages/server/src/platform/local-models/sidecar-speech.service.js");
      const { pcm16ToWav } = await import("../../../packages/server/src/utils/wav.js");
      const clip = pcm16ToWav(
        new Uint8Array(Int16Array.from({ length: 16_000 }, (_, i) => (i % 80) * 200).buffer),
        16_000,
      );
      const state = () => {
        const { status, modelDownloaded } = speech.getStatus();
        const loaded = (globalThis as { whisperLoaded?: number }).whisperLoaded;
        return { status, modelDownloaded, loaded };
      };
      const downloaded = { status: "downloaded", modelDownloaded: true, loaded: 0 };
      const ready = { status: "ready", modelDownloaded: true, loaded: 1 };
      const HEARD = "Shall we meet at four?";

      await speech.download("whisper_tiny");
      assert.deepEqual(state(), downloaded, "a download does not leave Whisper loaded, and the page says so");
      assert.equal(await speech.transcribeWav(clip), HEARD);
      assert.deepEqual(state(), ready);
      mock.timers.tick(14 * MINUTE);
      await speech.transcribeWav(clip);
      mock.timers.tick(14 * MINUTE);
      assert.deepEqual(state(), ready, "each transcription starts the fifteen minutes again");

      gate("hold-hear");
      const listening = speech.transcribeWav(clip);
      await began("hear");
      mock.timers.tick(60 * MINUTE);
      await speech.download("whisper_tiny");
      assert.deepEqual(state(), ready);
      gate("let-go");
      assert.equal(await listening, HEARD, "neither the time nor a download cuts a transcription off");
      clearGates();
      mock.timers.tick(15 * MINUTE);
      assert.deepEqual(state(), downloaded, "fifteen idle minutes unload it, and the page says so");
      assert.equal(await speech.transcribeWav(clip), HEARD, "the next call loads it again");
      assert.deepEqual(state(), ready);

      // Electron keeps the native model memory even after disposal. Its separate
      // process must end, whether it finishes a download, idles or loses the server.
      mock.timers.tick(15 * MINUTE);
      const whisperPid = () => Number(readFileSync(whisperPidFile, "utf8"));
      Object.defineProperty(process.versions, "electron", { value: "45.8.2", configurable: true });
      try {
        const progress: number[] = [];
        await speech.download("whisper_tiny", (update) => progress.push(update.downloaded));
        assert.deepEqual(progress, [17]);
        assert.notEqual(whisperPid(), process.pid, "desktop Whisper runs outside the server");
        await until(() => !runs(whisperPid()), "a finished download releases its process");

        gate("fail-load");
        await assert.rejects(speech.transcribeWav(clip), /Cannot load this model/);
        assert.equal(speech.getStatus().status, "error");
        clearGates();
        assert.deepEqual(await Promise.all([speech.transcribeWav(clip), speech.transcribeWav(clip)]), [HEARD, HEARD]);
        const worker = whisperPid();
        assert.notEqual(worker, process.pid);
        gate("fail-hear");
        await assert.rejects(speech.transcribeWav(clip), /Cannot hear this clip/);
        clearGates();
        gate("hold-hear");
        const held = speech.transcribeWav(clip);
        await began("hear");
        mock.timers.tick(60 * MINUTE);
        assert.equal(whisperPid(), worker);
        assert.ok(runs(worker), "an active transcription keeps its process");
        gate("let-go");
        assert.equal(await held, HEARD);
        clearGates();
        mock.timers.tick(15 * MINUTE);
        await until(() => !runs(worker), "idle desktop Whisper releases its process");
        assert.deepEqual(state(), downloaded);

        gate("hold-hear");
        const interrupted = speech.transcribeWav(clip);
        await began("hear");
        assert.notEqual(whisperPid(), process.pid);
        process.kill(whisperPid(), "SIGKILL");
        await assert.rejects(interrupted, /Whisper/);
        clearGates();
        assert.equal(await speech.transcribeWav(clip), HEARD, "the next transcription restarts after a crash");
        const previous = whisperPid();
        const switching = speech.download("whisper_base");
        await Promise.all([switching, speech.deleteModel("whisper_base")]);
        assert.equal(speech.getStatus().status, "downloaded", "the original model remains available");
        assert.ok(!runs(previous), "switching releases the previous worker");
        assert.ok(!runs(whisperPid()), "deletion waits for the download and releases its worker");
        assert.equal(await speech.transcribeWav(clip), HEARD);
        const removingAll = speech.deleteAllModels();
        // Removing the other model finishes before the active worker exits.
        await speech.deleteModel("whisper_base");
        await assert.rejects(speech.download("whisper_tiny"), /Whisper is being removed/);
        await assert.rejects(speech.transcribeWav(clip), /Whisper is being removed/);
        await removingAll;
        assert.equal(speech.getStatus().status, "not_downloaded");
        await until(() => !runs(whisperPid()), "deleting Whisper ends its process");
        await speech.download("whisper_tiny");
      } finally {
        delete (process.versions as Record<string, string | undefined>).electron;
      }

      // A program that has used both ends by itself: neither the timers nor the model's process hold it.
      const program = join(root, "uses-both.mjs");
      // regression-layout: source-path the program below imports these modules, nothing reads their text.
      const server = new URL("../../../packages/server/src/", import.meta.url).href;
      const clipFile = join(root, "clip.wav");
      writeFileSync(clipFile, clip);
      writeFileSync(
        program,
        `import { readFileSync } from "node:fs";
const { localEmbed } = await import(${JSON.stringify(`${server}platform/local-models/local-embedder.js`)});
const { sidecarSpeechService } = await import(${JSON.stringify(`${server}platform/local-models/sidecar-speech.service.js`)});
const [[, pid]] = await localEmbed(["a text"]);
Object.defineProperty(process.versions, "electron", { value: "45.8.2", configurable: true });
const heard = await sidecarSpeechService.transcribeWav(readFileSync(${JSON.stringify(clipFile)}));
console.log(JSON.stringify({ pid, heard }));
`,
        "utf8",
      );
      const ended = spawnSync(process.execPath, [...process.execArgv, program], { encoding: "utf8", timeout: 20_000 });
      assert.equal(ended.status, 0, `the program ends by itself: ${ended.error ?? ended.stderr}`);
      const used = JSON.parse(ended.stdout.trim().split("\n").at(-1)!) as { pid: number; heard: string };
      assert.equal(used.heard, HEARD);
      await until(() => !runs(whisperPid()), "desktop Whisper ends with the program that started it");
      await until(() => !runs(used.pid), "the search model's process ends with the program that started it");
    } finally {
      mock.timers.reset();
      globalThis.fetch = realFetch;
      process.execArgv.splice(-2);
    }
  }

  // ── the small models on a device that can't run them ──────────────────────
  {
    const requireServer = createRequire(new URL("../../../packages/server/package.json", import.meta.url));
    const Fastify = requireServer("fastify") as typeof import("fastify").default;
    const { localModelsRoutes } = await import("../../../packages/server/src/routes/local-models.routes.js");
    const { builtinTtsRoutes } = await import("../../../packages/server/src/routes/builtin-tts.routes.js");
    const { localEmbed, isLocalEmbedderAvailable, smallModelsUnsupportedReason } =
      await import("../../../packages/server/src/platform/local-models/local-embedder.js");
    const { localEmotionModelUnsupportedReason } =
      await import("../../../packages/server/src/platform/local-models/local-emotion-model.js");
    const { sidecarSpeechService } =
      await import("../../../packages/server/src/platform/local-models/sidecar-speech.service.js");
    const { ttsRoutes } = await import("../../../packages/server/src/routes/tts.routes.js");
    const { getDB } = await import("../../../packages/server/src/db/connection.js");
    const app = Fastify();
    app.decorate("db", await getDB());
    await app.register(ttsRoutes, { prefix: "/api/tts" });
    await app.register(localModelsRoutes, { prefix: "/api/local-models" });
    await app.register(builtinTtsRoutes, { prefix: "/api/builtin-tts" });

    const arch = Object.getOwnPropertyDescriptor(process, "arch")!;
    const lite = process.env.MARINARA_LITE;
    const plain = /^This device can't run the local model for this\. (Choose|Set up) /u;
    const answers = async () => {
      const get = async (url: string) => (await app.inject({ method: "GET", url })).json();
      return {
        why: (await get("/api/local-models")).smallModelsUnsupported,
        voices: (await get("/api/builtin-tts/status")).supported,
        whisper: sidecarSpeechService.getStatus().available,
        moods: localEmotionModelUnsupportedReason(),
        slots: (await get("/api/local-models")).slots.length,
      };
    };
    try {
      const here = await answers();
      assert.ok(here.slots > 0, "the models that run as a program of their own are listed");
      const runsHere = here.why === null;
      assert.deepEqual([here.voices, here.whisper], [runsHere, runsHere], "one fact decides for every small model");

      // The devices the package ships an add-on for are the ones where a missing add-on means a damaged install.
      const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
      const builds = join(requireServer.resolve("onnxruntime-node/package.json"), "..", "bin", "napi-v6");
      const shipped = readdirSync(builds).flatMap((os) => readdirSync(join(builds, os)).map((cpu) => [os, cpu]));
      try {
        const without = (os: string, cpu: string) => {
          Object.defineProperty(process, "platform", { ...platform, value: os });
          Object.defineProperty(process, "arch", { ...arch, value: cpu });
          return smallModelsUnsupportedReason(join(root, "no-add-on.node"));
        };
        assert.ok(shipped.length > 1);
        for (const [os, cpu] of shipped) assert.equal(without(os!, cpu!), "install", `${os}/${cpu}`);
        assert.equal(without("darwin", "x64"), "device", "no install runs them on a Mac with an Intel processor");
        assert.equal(without("android", "arm64"), "device");
      } finally {
        Object.defineProperty(process, "platform", platform);
        Object.defineProperty(process, "arch", arch);
      }

      // ONNX Runtime ships no add-on for this architecture, as it ships none for a Mac with an Intel processor.
      Object.defineProperty(process, "arch", { ...arch, value: "no-such-processor" });
      const missing = { why: "device", voices: false, whisper: false, moods: "no-runtime", slots: here.slots };
      assert.deepEqual(await answers(), missing, "no small model runs, and nothing is said about the larger ones");
      assert.equal(isLocalEmbedderAvailable(), false);
      assert.equal(await localEmbed(["a sentence"]), null, "memories get no vectors instead of an error");

      const post = (url: string, payload: object) => app.inject({ method: "POST", url, payload });
      const download = await post("/api/builtin-tts/download", { modelId: "kokoro-82m" });
      assert.equal(download.statusCode, 409);
      assert.match(download.json().error, plain);
      const spoken = await post("/api/builtin-tts/preview", { voice: "af_heart", text: "Hello." });
      assert.equal(spoken.statusCode, 400);
      assert.match(spoken.json().error, plain, "a voice chosen on another computer says why it stays silent");
      const voice = { ...(await app.inject({ method: "GET", url: "/api/tts/config" })).json(), enabled: true };
      await app.inject({ method: "PUT", url: "/api/tts/config", payload: { ...voice, source: "builtin" } });
      const own = "tts-source:builtin";
      const saved = await post("/api/tts/speak", { text: "Hello." });
      assert.match(saved.json().error, plain, "so does the built-in voice the Voice job still points at");
      for (const asked of [
        await post("/api/tts/speak", { text: "Hello.", audioConnectionId: own }),
        await app.inject({ method: "GET", url: `/api/tts/voices?connectionId=${own}` }),
        await app.inject({ method: "GET", url: `/api/tts/models?connectionId=${own}` }),
      ]) {
        assert.equal(asked.statusCode, 409);
        assert.match(asked.json().error, plain, "and when a request names it");
      }
      await assert.rejects(sidecarSpeechService.transcribeWav(Buffer.alloc(0)), { message: plain });
      await assert.rejects(sidecarSpeechService.download("whisper_tiny"), { message: plain });

      Object.defineProperty(process, "arch", arch);
      process.env.MARINARA_LITE = "true";
      // An install without the add-on on a device that has one: the Lite build is named first, as it needs no repair.
      assert.deepEqual(await answers(), { ...missing, why: "lite", moods: "lite" });
      await assert.rejects(sidecarSpeechService.transcribeWav(Buffer.alloc(0)), { message: /full install.* server/u });
    } finally {
      Object.defineProperty(process, "arch", arch);
      if (lite === undefined) delete process.env.MARINARA_LITE;
      else process.env.MARINARA_LITE = lite;
      await app.close();
    }
  }

  console.log("local model scheduling: ok");
} finally {
  rmSync(root, { recursive: true, force: true });
}
