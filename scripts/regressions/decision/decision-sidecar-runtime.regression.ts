/**
 * The managed decision sidecar's lifecycle, preflight and Hub reading.
 *
 * Runs against a throwaway data directory with a fake `nvidia-smi` on PATH and a fake
 * Python that only announces an address, so every case is deterministic on a machine
 * with no GPU and nothing is downloaded.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startFakeProvider } from "../fixtures/fake-provider.js";

// Everything here covers the managed sidecar, which runs only on Linux x64, and its lifecycle cases need the fake
// nvidia-smi and Python below, /bin/sh scripts that Windows cannot run: there the real nvidia-smi answered instead,
// if the machine had one.
if (process.platform === "win32") {
  console.info(
    "Decision sidecar runtime regression skipped: the sidecar runs only on Linux x64, and its fake GPU and Python need a POSIX shell.",
  );
  process.exit(0);
}

const root = mkdtempSync(join(tmpdir(), "marinara-decision-runtime-"));
const dataDir = join(root, "data");
const binDir = join(root, "bin");
const spawnMarker = join(root, "spawned.log");
const gpuState = join(root, "gpu-state");
const noCapability = join(root, "no-compute-capability");
const slowGpu = join(root, "slow-gpu");
mkdirSync(dataDir, { recursive: true });
mkdirSync(binDir, { recursive: true });
process.env.DATA_DIR = dataDir;

// While the slowGpu file is there, nvidia-smi takes a second, so a start spends that long in its
// preflight: the window in which a stop used to find nothing to stop. Every other case gets its answer at once.
// Card size and used memory come from a file, so a case can model a smaller card or
// a running model's memory without another script.
writeFileSync(gpuState, "24463 14\n");
writeFileSync(
  join(binDir, "nvidia-smi"),
  `#!/bin/sh
if [ -e "${slowGpu}" ]; then sleep 1; fi
case "$1" in
  --query-compute-apps*) exit 0 ;;
esac
read total used < "${gpuState}"
# An old or odd driver that rejects the compute_cap column: the detailed query fails
# and only the fallback answers.
if [ -e "${noCapability}" ]; then
  case "$1" in *compute_cap*) exit 6 ;; esac
  echo "0, GPU-fake, NVIDIA Fake, $total, $used, 615.71.09"
  exit 0
fi
echo "0, GPU-fake, NVIDIA Fake, $total, $used, 615.71.09, 12.0"
`,
);
chmodSync(join(binDir, "nvidia-smi"), 0o755);
process.env.PATH = `${binDir}:${process.env.PATH ?? ""}`;

const {
  buildDecisionInstructions,
  DECISION_SIDECAR_DEFAULT_SETTINGS,
  parseDecisionSidecarSettings,
  SIDECAR_DECISION_MODELS,
} = await import("../../../packages/shared/src/index.js");
const { setDecisionSidecarSettingsReader } =
  await import("../../../packages/server/src/services/decision/decision-slots.js");
const { serializeDecisionRuntimeManifestStamp } =
  await import("../../../packages/server/src/services/sidecar/runtime-integrity-manifest.js");
const { artifactSnapshotPath, decisionRuntimeInstalled, decisionRuntimeService, inheritedEnv } =
  await import("../../../packages/server/src/platform/local-models/decision-runtime.service.js");
const { decisionProcessService, describeEarlyExit } =
  await import("../../../packages/server/src/platform/local-models/decision-process.service.js");
const { configuredCudaIndex, preflightDecisionModel } =
  await import("../../../packages/server/src/platform/local-models/decision-preflight.js");
const { hubRevisionUrl, isLoadableArtifactFile, listHubFiles } =
  await import("../../../packages/server/src/services/sidecar/decision-hub.js");
const { inspectDecisionRepo } = await import("../../../packages/server/src/services/sidecar/decision-byo.js");

const realFetch = globalThis.fetch;
const platformDescriptor = Object.getOwnPropertyDescriptor(process, "platform")!;
const archDescriptor = Object.getOwnPropertyDescriptor(process, "arch")!;
// The Open-Jev entry: these cases cover its Python runtime, fake GPU and manifest.
const model = structuredClone(SIDECAR_DECISION_MODELS.find((entry) => entry.runtime === "open_jev_torch")!);

// The address the fake Python announces: a stand-in decision server that records what
// it is asked and can hold an answer back, so a case can look at the engine while the
// warm-up request is still in flight.
const received: Array<{ path: string; body: Record<string, unknown> }> = [];
let held: { respond: (status: number) => void } | null = null;
let holdNext = false;
let arrived: (() => void) | null = null;
const fakeDecisionServer = await startFakeProvider((req, res, raw) => {
  received.push({ path: req.url ?? "", body: JSON.parse(raw || "{}") as Record<string, unknown> });
  const respond = (status: number) => {
    if (res.headersSent || res.destroyed) return;
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(status === 200 ? { answers: { "warm-up": { type: "noul", noul: 0.9 } } } : { error: "x" }));
  };
  arrived?.();
  if (holdNext) {
    holdNext = false;
    held = { respond };
  } else respond(200);
});
const fakeUrl = fakeDecisionServer.origin;
const nextRequest = () =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("the start never sent a warm-up request")), 10_000);
    arrived = () => {
      clearTimeout(timer);
      resolve();
    };
  });

try {
  // ── which files a repository may contain ──────────────────────────────────────

  // Recorded from the two pinned curated revisions. Every one of them
  // must pass, or the allowlist would break the shipped model.
  const curated = [
    "package/LICENSE",
    "package/LICENSE-CODE",
    "package/README.md",
    "package/UPSTREAM.md",
    "package/checkpoint/adapter/adapter_config.json",
    "package/checkpoint/adapter/adapter_model.safetensors",
    "package/checkpoint/head.pt",
    "package/checkpoint/model.json",
    "package/checkpoint/temperature.json",
    "package/manifest.json",
    "package/metrics.json",
    "package/provenance.json",
    ".gitattributes",
    "LICENSE",
    "README.md",
    "chat_template.jinja",
    "config.json",
    "merges.txt",
    "model.safetensors-00001-of-00001.safetensors",
    "model.safetensors.index.json",
    "preprocessor_config.json",
    "tokenizer.json",
    "tokenizer_config.json",
    "video_preprocessor_config.json",
    "vocab.json",
  ];
  for (const path of curated) assert.ok(isLoadableArtifactFile(path), `${path} is loadable`);
  for (const path of [
    "pytorch_model.bin",
    "package/checkpoint/adapter/adapter_model.bin",
    "package/checkpoint/other.pt",
    "package/checkpoint/extra/head.pt",
    "head.pt",
    "weights.pkl",
    "modeling_custom.py",
    "package/setup.sh",
  ])
    assert.equal(isLoadableArtifactFile(path), false, `${path} is refused`);

  // ── children get an allowlisted environment ───────────────────────────────────

  process.env.MARINARA_TEST_SECRET = "sk-should-not-leak";
  process.env.HTTPS_PROXY = "http://proxy.test:3128";
  assert.equal(inheritedEnv({ network: true }).MARINARA_TEST_SECRET, undefined, "a server secret is not passed on");
  assert.equal(inheritedEnv({ network: true }).HTTPS_PROXY, "http://proxy.test:3128", "uv still sees the proxy");
  assert.equal(inheritedEnv().HTTPS_PROXY, undefined, "the offline model process does not need it");
  assert.ok(inheritedEnv().PATH, "PATH is kept");
  process.env.LD_LIBRARY_PATH = "/run/opengl-driver/lib";
  process.env.CUDA_VISIBLE_DEVICES = "1";
  assert.equal(inheritedEnv().LD_LIBRARY_PATH, "/run/opengl-driver/lib", "the model process can find the CUDA driver");
  assert.equal(inheritedEnv().CUDA_VISIBLE_DEVICES, undefined, "device numbering stays the preflight's");
  delete process.env.LD_LIBRARY_PATH;
  delete process.env.CUDA_VISIBLE_DEVICES;
  delete process.env.MARINARA_TEST_SECRET;
  delete process.env.HTTPS_PROXY;

  // ── the revision URL keeps a slashed ref in one segment ───────────────────────

  assert.equal(
    hubRevisionUrl("owner/name", "refs/pr/1"),
    "https://huggingface.co/api/models/owner/name/revision/refs%2Fpr%2F1",
  );

  // ── a tree listing follows every page, and only on the Hub ────────────────────

  const treeRequests: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    treeRequests.push(url);
    if (url.includes("cursor=2"))
      return new Response(JSON.stringify([{ type: "file", path: "b.safetensors", lfs: { size: 20 } }]), {
        headers: { link: '<https://elsewhere.example/next>; rel="next"' },
      });
    return new Response(
      JSON.stringify([
        { type: "file", path: "a.json", size: 1 },
        { type: "directory", path: "sub" },
      ]),
      { headers: { link: '<https://huggingface.co/api/models/o/n/tree/rev?recursive=1&cursor=2>; rel="next"' } },
    );
  }) as typeof fetch;
  const listed = await listHubFiles("o/n", "rev");
  assert.deepEqual(listed, [
    { path: "a.json", size: 1 },
    { path: "b.safetensors", size: 20 },
  ]);
  assert.equal(treeRequests.length, 2, "the second page is read, and a next link off the Hub is not followed");

  // ── a pasted repository is refused for its files, and shows its licences ──────

  const baseRevision = "15852e8c16360a2fea060d615a32b45270f8a8fc";
  const pastedRevision = "0c7aa498b1627be8da4acf34c863ff0ee0a92785";
  const stubRepo = (checkpointFiles: string[]) =>
    (async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.endsWith("/release-manifest.json"))
        return Response.json({
          artifact_type: "qwen_lora_adapter_plus_scalar_decision_head",
          schema_version: 1,
          base_weights_included: false,
          base_model: "Qwen/Qwen3.5-2B",
          base_revision: baseRevision,
        });
      if (url.includes("/tree/") && url.includes("pasted/model"))
        return Response.json(checkpointFiles.map((path) => ({ type: "file", path, size: 100 })));
      if (url.includes("/tree/")) return Response.json([{ type: "file", path: "model.safetensors", size: 1000 }]);
      // The default branch says something else, so the test can tell which one was read.
      if (url.endsWith("/api/models/pasted/model")) return Response.json({ cardData: { license: "other" } });
      if (url.endsWith(`/api/models/pasted/model/revision/${pastedRevision}`))
        return Response.json({ cardData: { license: "mit" } });
      if (url.endsWith(`/api/models/Qwen/Qwen3.5-2B/revision/${baseRevision}`))
        return Response.json({ tags: ["license:apache-2.0"] });
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

  globalThis.fetch = stubRepo(["package/checkpoint/head.pt", "package/checkpoint/adapter/adapter_model.bin"]);
  assert.deepEqual(await inspectDecisionRepo("pasted/model", pastedRevision), { refusal: "unsupported_files" });

  globalThis.fetch = stubRepo(["package/checkpoint/head.pt", "package/checkpoint/model.json"]);
  const inspected = await inspectDecisionRepo("pasted/model", pastedRevision);
  assert.ok("model" in inspected, "a repository of loadable files is accepted");
  assert.deepEqual(
    inspected.model.licenses,
    ["mit (pasted/model)", "apache-2.0 (Qwen/Qwen3.5-2B)"],
    "licences are read at the pinned revisions, not the default branch",
  );

  // A listing that fails is its own refusal, not a verdict about the repository.
  const healthy = stubRepo(["package/checkpoint/model.json"]);
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes("/tree/")) return new Response("rate limited", { status: 429 });
    return healthy(input);
  }) as typeof fetch;
  assert.deepEqual(await inspectDecisionRepo("pasted/model", pastedRevision), { refusal: "listing_failed" });

  // A GGUF is judged by its header before anything downloads. A decision model the pinned llama.cpp is too old for
  // (Clef 2, Nemotron 3.5 Decision) is refused for that, a chat model for being none.
  const u32 = (value: number) => Buffer.from(new Uint32Array([value]).buffer);
  const u64 = (value: number) => Buffer.from(new BigUint64Array([BigInt(value)]).buffer);
  const str = (value: string) => Buffer.concat([u64(Buffer.byteLength(value)), Buffer.from(value)]);
  const gguf = (architecture: string, decisionType?: string) => {
    const keys: Array<[string, Buffer]> = [
      ["general.architecture", Buffer.concat([u32(8), str(architecture)])],
      [`${architecture}.context_length`, Buffer.concat([u32(4), u32(4096)])],
    ];
    if (decisionType) keys.push([`${architecture}.decision.type`, Buffer.concat([u32(8), str(decisionType)])]);
    return Buffer.concat([
      Buffer.from("GGUF"),
      ...[u32(3), u64(0), u64(keys.length)],
      ...keys.flatMap(([key, value]) => [str(key), value]),
    ]);
  };
  const ggufRepo = stubRepo(["model-Q4_K_M.gguf"]);
  const inspectGguf = async (header: Buffer) => {
    globalThis.fetch = (async (input: string | URL | Request) =>
      String(input).endsWith(".gguf") ? new Response(new Uint8Array(header)) : ggufRepo(input)) as typeof fetch;
    return inspectDecisionRepo("pasted/model", pastedRevision);
  };
  assert.ok("model" in (await inspectGguf(gguf("clef", "clef"))));
  assert.deepEqual(await inspectGguf(gguf("clef2", "clef")), { refusal: "needs_newer_runtime" });
  assert.deepEqual(await inspectGguf(gguf("mistral3", "nvidia-nemotron-decision")), { refusal: "needs_newer_runtime" });
  assert.deepEqual(await inspectGguf(gguf("mistral3")), { refusal: "not_decision_gguf" });

  // ── what gets downloaded is exactly what was described ────────────────────────

  const requested: string[] = [];
  const downloadStub = (describe: (wanted: string[]) => unknown[]) =>
    (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      requested.push(url);
      if (url.includes("/tree/"))
        return Response.json([
          { type: "file", path: "package/checkpoint/a b#1.json", size: 2 },
          { type: "file", path: "package/checkpoint/model.json", size: 2 },
        ]);
      if (url.includes("/paths-info/"))
        return Response.json(describe((JSON.parse(String(init?.body)) as { paths: string[] }).paths));
      return new Response("missing", { status: 404 });
    }) as typeof fetch;
  const single = { ...model, artifacts: [model.artifacts[0]!] };

  globalThis.fetch = downloadStub((wanted) => [{ type: "file", path: wanted[0], size: 2 }]);
  await assert.rejects(
    decisionRuntimeService.downloadModel(single),
    /Could not read file details for ZefanCai\/Open-Jev-2B: package\/checkpoint\/model\.json/u,
    "a paths-info reply that leaves a file out is refused instead of skipping it",
  );
  globalThis.fetch = downloadStub((wanted) => [
    ...wanted.map((path) => ({ type: "file", path, size: 2 })),
    { type: "file", path: wanted[0], size: 2 },
  ]);
  await assert.rejects(
    decisionRuntimeService.downloadModel(single),
    /Could not read file details/u,
    "or duplicates one",
  );

  requested.length = 0;
  globalThis.fetch = downloadStub((wanted) => wanted.map((path) => ({ type: "file", path, size: 2 })));
  await assert.rejects(decisionRuntimeService.downloadModel(single));
  assert.ok(
    requested.some((url) =>
      url.endsWith("/resolve/0c7aa498b1627be8da4acf34c863ff0ee0a92785/package/checkpoint/a%20b%231.json"),
    ),
    `each path segment is encoded, separators kept: ${requested.join(" ")}`,
  );

  // A restart resumes: a file already on disk, whole and verified, is not fetched again,
  // while one whose bytes do not match its digest is.
  const snapshotDir = artifactSnapshotPath(single.artifacts[0]!);
  const kept = "package/checkpoint/model.json";
  const stale = "package/checkpoint/temperature.json";
  mkdirSync(join(snapshotDir, "package/checkpoint"), { recursive: true });
  writeFileSync(join(snapshotDir, kept), "{}");
  writeFileSync(join(snapshotDir, stale), "[]");
  const digest = createHash("sha256").update("{}").digest("hex");
  requested.length = 0;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    requested.push(url);
    if (url.includes("/tree/")) return Response.json([kept, stale].map((path) => ({ type: "file", path, size: 2 })));
    if (url.includes("/paths-info/"))
      // Both claim the digest of "{}", so the stale "[]" fails its check.
      return Response.json(
        (JSON.parse(String(init?.body)) as { paths: string[] }).paths.map((path) => ({
          type: "file",
          path,
          size: 2,
          lfs: { oid: digest },
        })),
      );
    return new Response("missing", { status: 404 });
  }) as typeof fetch;
  await assert.rejects(decisionRuntimeService.downloadModel(single));
  const fetched = requested.filter((url) => url.includes("/resolve/"));
  assert.ok(!fetched.some((url) => url.endsWith(kept)), "a verified file already on disk is not fetched again");
  assert.ok(
    fetched.some((url) => url.endsWith(stale)),
    "a file of the right size with the wrong bytes is fetched again",
  );
  rmSync(join(snapshotDir, "package"), { recursive: true, force: true });
  globalThis.fetch = realFetch;

  // ── one download at a time ────────────────────────────────────────────────────

  let listings = 0;
  globalThis.fetch = (async () => {
    listings += 1;
    await new Promise((resolve) => setTimeout(resolve, 50));
    return Response.json([]);
  }) as typeof fetch;
  const first = decisionRuntimeService.downloadModel(model);
  const second = decisionRuntimeService.downloadModel(model);
  const other = decisionRuntimeService.downloadModel({ ...model, id: "another-model" });
  await assert.rejects(other, /Another decision model is already downloading/u);
  const settled = await Promise.allSettled([first, second]);
  assert.equal(listings, 1, "a second install of the same model joins the first instead of listing again");
  assert.deepEqual(
    settled.map((result) => result.status),
    ["rejected", "rejected"],
    "both callers see the one download's outcome",
  );
  globalThis.fetch = realFetch;

  // ── one bad stored entry does not reset the whole settings record ────────────

  const stored = (customModel: unknown) =>
    parseDecisionSidecarSettings(
      JSON.stringify({
        enabled: true,
        startPolicy: "with_marinara",
        confirmedAt: "2026-09-23",
        customModel,
        cudaDevice: 1,
      }),
    );
  const pasted = { ...model, id: "byo:pasted", label: "pasted/model" };
  for (const bad of [
    { ...pasted, artifacts: [null] },
    { ...pasted, artifacts: [{ ...pasted.artifacts[0], paths: [7] }] },
    { ...pasted, licenses: "MIT" },
    { ...pasted, licenses: [1] },
  ]) {
    const parsed = stored(bad);
    assert.equal(parsed.customModel, null, "the bad entry is dropped");
    assert.equal(parsed.enabled, true, "and the rest of the record survives");
    assert.equal(parsed.startPolicy, "with_marinara");
    assert.equal(parsed.confirmedAt, "2026-09-23");
  }
  assert.ok(stored(pasted).customModel, "a well-formed entry is kept");
  assert.equal(stored(pasted).cudaDevice, 1);
  assert.equal(parseDecisionSidecarSettings(JSON.stringify({ cudaDevice: -1 })).cudaDevice, null);
  assert.equal(parseDecisionSidecarSettings(JSON.stringify({ cudaDevice: 1.5 })).cudaDevice, null);

  // ── a fake installed runtime ──────────────────────────────────────────────────

  const runtime = decisionRuntimeService.getPaths();
  mkdirSync(join(runtime.pythonPath, ".."), { recursive: true });
  writeFileSync(
    runtime.pythonPath,
    `#!/bin/sh
echo started >> "${spawnMarker}"
echo '{"url": "${fakeUrl}"}'
exec sleep 30
`,
  );
  chmodSync(runtime.pythonPath, 0o755);
  mkdirSync(join(runtime.sourcePath, "jev"), { recursive: true });
  writeFileSync(join(runtime.sourcePath, "jev", "server.py"), "");
  writeFileSync(join(runtime.directoryPath, "runtime-stamp.txt"), `${serializeDecisionRuntimeManifestStamp()}\n`);
  mkdirSync(join(artifactSnapshotPath(model.artifacts[0]!), "package", "checkpoint"), { recursive: true });
  assert.ok(decisionRuntimeInstalled(), "the fake runtime reads as installed");

  // The fake CUDA/Python runtime represents its supported Linux x64 host too, even
  // when this regression runs on a Mac. Otherwise platform refusal hides every lifecycle case.
  Object.defineProperty(process, "platform", { ...platformDescriptor, value: "linux" });
  Object.defineProperty(process, "arch", { ...archDescriptor, value: "x64" });

  // ── free disk is not asked of a model already on disk ─────────────────────────

  // More disk than any machine has, so the only way past the disk check is not
  // being asked it.
  const huge = { ...model, diskBytes: Number.MAX_SAFE_INTEGER };
  assert.equal(
    (await preflightDecisionModel(huge, { fresh: true })).assessment.verdict,
    "not_enough_disk",
    "a model still to download needs the space",
  );
  // A capability the probe could not read refuses a download, not a launch.
  writeFileSync(noCapability, "");
  const unknownBefore = await preflightDecisionModel(model, { fresh: true });
  assert.equal(unknownBefore.assessment.verdict, "unsupported", "an unreadable capability refuses the download");
  assert.match(unknownBefore.reason ?? "", /Could not read this GPU's compute capability/u);
  for (const artifact of model.artifacts) {
    mkdirSync(artifactSnapshotPath(artifact), { recursive: true });
    writeFileSync(join(artifactSnapshotPath(artifact), ".marinara-download.json"), "{}");
  }
  const unknownAfter = await preflightDecisionModel(model, { fresh: true });
  assert.notEqual(unknownAfter.assessment.verdict, "unsupported", "and does not stop an installed model launching");
  rmSync(noCapability);
  const installed = await preflightDecisionModel(huge, { fresh: true });
  assert.notEqual(installed.assessment.verdict, "not_enough_disk", "an installed model reaches the memory check");
  assert.equal(installed.installable, true);
  // An update that pins a new runtime leaves the weights: reinstalling asks only the runtime's share of the disk.
  const stampPath = join(runtime.directoryPath, "runtime-stamp.txt");
  writeFileSync(stampPath, "{}\n");
  assert.equal(decisionRuntimeInstalled(), false, "a stale stamp reads as not installed");
  const weightsKept = {
    ...model,
    downloadSizeBytes: Number.MAX_SAFE_INTEGER - 1_000,
    diskBytes: Number.MAX_SAFE_INTEGER,
  };
  const staleRuntime = await preflightDecisionModel(weightsKept, { fresh: true });
  assert.notEqual(
    staleRuntime.assessment.verdict,
    "not_enough_disk",
    "kept weights are not counted as still to download",
  );
  assert.equal(staleRuntime.installable, true, "a stale runtime can be reinstalled");
  writeFileSync(stampPath, `${serializeDecisionRuntimeManifestStamp()}\n`);

  // ── a stop during a start's preflight cancels the start ───────────────────────

  writeFileSync(slowGpu, "");
  const starting = decisionProcessService.ensureRunning(model);
  await new Promise((resolve) => setTimeout(resolve, 100));
  await decisionProcessService.stop();
  assert.equal(await starting, null, "the start gives up");
  rmSync(slowGpu);
  assert.equal(existsSync(spawnMarker), false, "nothing was launched after the stop");
  assert.equal(decisionProcessService.getStatus().running, false);

  // Positive control, and proof a cancelled start does not leave a one-minute backoff.
  // The first request a freshly loaded model answers is slow (about 1.5 s on 2B against
  // 0.09 s after it), so a start sends one small question before it publishes the
  // address. While that answer is held, the process must not read as running yet.
  holdNext = true;
  const warming = nextRequest();
  const startingUp = decisionProcessService.ensureRunning(model);
  await warming;
  assert.equal(decisionProcessService.getStatus().running, false, "the address is not published during the warm-up");
  held!.respond(200);
  const url = await startingUp;
  assert.equal(url, fakeUrl, "an uninterrupted start launches straight away");
  assert.equal(readFileSync(spawnMarker, "utf8").trim(), "started");
  assert.equal(received.length, 1, "exactly one warm-up request before the address was published");
  assert.equal(received[0]!.path, "/v1/systemone");
  assert.equal(received[0]!.body.model, "jev-latest");
  assert.deepEqual(
    Object.values(received[0]!.body.questions as Record<string, { instructions: unknown }>).map((q) => q.instructions),
    [buildDecisionInstructions("The door is open.", model.calibration.questionShape)],
    "shaped like a real question for this model",
  );

  // ── the running model is counted once ─────────────────────────────────────────

  // An 8 GB card with this model already loaded on it. Counted twice it reads as
  // not fitting; counted once it fits with room to spare.
  writeFileSync(gpuState, `8192 ${Math.round(model.vramBytes / 1024 / 1024) + 14}\n`);
  const whileRunning = await preflightDecisionModel(model, { fresh: true });
  assert.equal(whileRunning.assessment.verdict, "recommended", "the running model is not counted twice");
  await decisionProcessService.stop();
  assert.equal(decisionProcessService.getStatus().running, false);
  writeFileSync(gpuState, "24463 14\n");

  // ── the warm-up never blocks a start, and a stop during it still wins ─────────

  // A failed warm-up is not a failed start: the model is loaded and serving, and only
  // the first real question pays the warm-up.
  holdNext = true;
  const failing = nextRequest();
  const afterFailedWarmUp = decisionProcessService.ensureRunning(model);
  await failing;
  held!.respond(500);
  assert.equal(await afterFailedWarmUp, fakeUrl, "a failed warm-up still publishes the address");
  await decisionProcessService.stop();

  // A stop that lands while the warm-up is in flight cancels the start, exactly as a
  // stop during loading does: the address of a process nobody wants is never handed out.
  holdNext = true;
  const stopping = nextRequest();
  const cancelledDuringWarmUp = decisionProcessService.ensureRunning(model);
  await stopping;
  // The held answer is never sent. The stop has to cancel the warm-up request itself,
  // not wait out its time limit, which the stand-in would hold open for the whole minute.
  await Promise.race([
    decisionProcessService.stop(),
    new Promise((_, reject) =>
      // Unref'd, here and below, so a timer that lost its race does not keep the finished file running.
      setTimeout(() => reject(new Error("the stop waited out the warm-up request")), 5000).unref(),
    ),
  ]);
  assert.equal(await cancelledDuringWarmUp, null, "a stop during the warm-up cancels the start");
  assert.equal(decisionProcessService.getStatus().running, false);
  assert.equal(decisionProcessService.getStatus().error, null, "a stop is not reported as a failure");

  // The warm-up is the model's first forward pass, where a CUDA failure shows up. A
  // process that dies there fails the start, and the panel must be told why rather
  // than showing a stopped sidecar and a minute of failed-open gates with no reason.
  holdNext = true;
  const crashing = nextRequest();
  const crashedDuringWarmUp = decisionProcessService.ensureRunning(model);
  await crashing;
  const crashedPid = decisionProcessService.getStatus().pid;
  assert.ok(crashedPid, "the process is up while it warms");
  process.kill(crashedPid, "SIGKILL");
  // The held warm-up answer is never sent: the exit itself has to end the start, not the
  // warm-up's one-minute limit.
  const crashResult = await Promise.race([
    crashedDuringWarmUp,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("the start waited out the warm-up after the exit")), 5000).unref(),
    ),
  ]);
  assert.equal(crashResult, null, "a process that exits during the warm-up is not published");
  assert.match(decisionProcessService.getStatus().error ?? "", /exited/u, "and the reason is kept for the panel");
  // Clears the one-minute backoff the failed start leaves.
  await decisionProcessService.stop();

  // ── the chosen GPU is the one weighed ─────────────────────────────────────────

  let settings = { ...DECISION_SIDECAR_DEFAULT_SETTINGS };
  setDecisionSidecarSettingsReader(() => settings);
  process.env.MARINARA_DECISION_CUDA_DEVICE = "3";
  assert.equal(configuredCudaIndex(), 3, "with no choice made, the environment variable still applies");
  settings = { ...settings, cudaDevice: 0 };
  assert.equal(configuredCudaIndex(), 0, "a choice in the panel wins over the environment");
  assert.notEqual((await preflightDecisionModel(model, { fresh: true })).assessment.verdict, "unsupported");
  settings = { ...settings, cudaDevice: 1 };
  const missing = await preflightDecisionModel(model, { fresh: true });
  assert.equal(missing.assessment.verdict, "unsupported", "a chosen card that is gone is not replaced by another");
  assert.match(missing.reason ?? "", /device 1\) is not present/u);
  delete process.env.MARINARA_DECISION_CUDA_DEVICE;

  // ── each runtime is refused where it cannot run, before anything downloads ────

  settings = { ...settings, cudaDevice: null };
  const catalogEntry = (id: string) => SIDECAR_DECISION_MODELS.find((entry) => entry.id === id)!;
  // The NVIDIA card picked in the panel has nothing to do with a llama.cpp model.
  settings = { ...settings, cudaDevice: 1 };
  assert.notEqual((await preflightDecisionModel(catalogEntry("jevk5-4b"))).assessment.verdict, "unsupported");
  settings = { ...settings, cudaDevice: null };
  // Winnow's build has code for RTX 50-series cards only. The fake card reports 12.0,
  // so what is left to refuse it here is the CUDA 13 libraries this machine lacks.
  const winnow = await preflightDecisionModel(catalogEntry("winnow-e4b"), { fresh: true });
  assert.equal(winnow.installable, false);
  // Or for the processor: its published build uses AVX-512, which most Intel chips lack.
  assert.match(winnow.reason ?? "", /AVX-512|libcudart\.so\.13|Could not check/u);
  assert.deepEqual(catalogEntry("winnow-e4b").requiredCpuFlags, ["avx512f"]);
  // A server that dies on an illegal instruction says why, not just "stopped".
  assert.equal(
    describeEarlyExit(catalogEntry("winnow-e4b"), { code: null, signal: "SIGILL" }),
    "crashed at start (illegal instruction): its build needs a processor with AVX-512",
  );
  assert.equal(describeEarlyExit(catalogEntry("winnow-e4b"), { code: 1, signal: null }), null);
  // A card of another generation is refused for the card, which no library fixes. The processor
  // requirement is dropped here: on a runner without AVX-512 it would be refused for that first.
  const older = { ...catalogEntry("winnow-e4b"), requiredCpuFlags: [], onlyComputeCapabilities: ["9.0"] };
  assert.match((await preflightDecisionModel(older, { fresh: true })).reason ?? "", /compute capability 9\.0/u);
  // Valen's runtime is a Linux x64 build: a Mac is refused before the download, while
  // JevK5 on the chat model's llama.cpp is offered there.
  Object.defineProperty(process, "platform", { ...platformDescriptor, value: "darwin" });
  Object.defineProperty(process, "arch", { ...archDescriptor, value: "arm64" });
  const valenOnMac = await preflightDecisionModel(catalogEntry("valen-decision-1.5-4b"));
  assert.equal(valenOnMac.installable, false);
  assert.match(valenOnMac.reason ?? "", /Requires Linux on a 64-bit Intel or AMD processor/u);
  assert.notEqual((await preflightDecisionModel(catalogEntry("jevk5-4b"))).assessment.verdict, "unsupported");
  Object.defineProperty(process, "platform", { ...platformDescriptor, value: "linux" });
  Object.defineProperty(process, "arch", { ...archDescriptor, value: "x64" });
  // A model larger than the computer's memory is refused, not left to fail at load.
  const hugeLlama = { ...catalogEntry("jevk5-4b"), vramBytes: Number.MAX_SAFE_INTEGER };
  const tooBig = await preflightDecisionModel(hugeLlama);
  assert.equal(tooBig.assessment.verdict, "wont_fit");
  assert.match(tooBig.reason ?? "", /GB of memory$/u);
} finally {
  globalThis.fetch = realFetch;
  // Released before the stop: a failed case can leave a warm-up held, and the stop
  // waits for the start that is waiting on it.
  held?.respond(200);
  await decisionProcessService.stop().catch(() => null);
  Object.defineProperty(process, "platform", platformDescriptor);
  Object.defineProperty(process, "arch", archDescriptor);
  await fakeDecisionServer.close();
  rmSync(root, { recursive: true, force: true });
}

console.log("decision-sidecar-runtime regression passed");
