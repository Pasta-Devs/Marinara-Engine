// #4706: the sandbox IPC previously cost ~80 timer wakeups plus a flash write
// per second per running server extension, from boot. These regressions pin
// the adaptive-polling contracts:
//   - the per-MESSAGE size-cap semantics that make burst-after-silence safe
//     (several legal messages batched across an idle gap must not be killed
//     as one oversized message),
//   - the cadence constants and their floors (no high-frequency idle timer
//     can quietly return; heartbeat/staleness keep the same missed-beat
//     multiple),
//   - the host/runner constant pairing (the runner is a standalone .mjs that
//     cannot import server modules — the values are inlined there and pinned
//     here byte-for-byte),
//   - and a live end-to-end pass of the REAL runner under plain node:
//     handshake, log delivery, input pickup after silence, and clean stop,
//   - and that a runner always ends (#11478): when its folder is gone, when a
//     stop cannot be reported, and when the server that started it is gone.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { appendFile, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  estimateTextTokens,
  getSerializedTextTokenEstimator,
} from "../../../packages/shared/dist/utils/token-estimator.js";
import {
  extractProtocolLines,
  resolveSandboxPollDelay,
  SANDBOX_HEARTBEAT_INTERVAL_MS,
  SANDBOX_HEARTBEAT_STALE_MS,
  SANDBOX_HOST_IDLE_POLL_MS,
  SANDBOX_HOT_POLL_MS,
  SANDBOX_HOT_WINDOW_MS,
  SANDBOX_RUNNER_IDLE_POLL_MS,
  SANDBOX_WATCHDOG_INTERVAL_MS,
  shouldGrantSandboxResumeGrace,
} from "../../../packages/server/src/services/extensions/sandbox-protocol.js";
import { getPersonalExtensionSandboxStatus } from "../../../packages/server/src/platform/personal-extension-sandbox.js";
import { runNamedCases } from "../fixtures/named-cases.js";

const REPOSITORY_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const CAP = 64;
const extensionRuntimeSource = readFileSync(
  join(REPOSITORY_ROOT, "packages/server/src/services/extensions/personal-server-extension-runtime.ts"),
  "utf8",
);

assert.match(extensionRuntimeSource, /const tickGeneration = \+\+watchdogTickGeneration/u);
assert.match(
  extensionRuntimeSource,
  /if \(tickGeneration !== watchdogTickGeneration \|\| active\.expectedStop\) return;/u,
  "a delayed watchdog sample must not apply after a newer tick starts",
);

// ── Per-message cap semantics ──

const legalBurst = Buffer.from("aaaa\nbbbb\ncccc\n".repeat(20));
assert.ok(legalBurst.byteLength > CAP, "precondition: the burst exceeds the cap in total");
const burst = extractProtocolLines(legalBurst, CAP);
assert.equal(burst.oversized, false, "a burst of individually-legal messages is NOT one oversized message");
assert.equal(burst.lines.length, 60, "every message in the burst is extracted");
assert.equal(burst.rest.byteLength, 0, "nothing left over after a clean burst");

const oversizedComplete = extractProtocolLines(Buffer.from(`${"x".repeat(CAP + 1)}\nok\n`), CAP);
assert.equal(oversizedComplete.oversized, true, "a single complete message over the cap is oversized");

const oversizedResidual = extractProtocolLines(Buffer.from("y".repeat(CAP + 1)), CAP);
assert.equal(oversizedResidual.oversized, true, "an incomplete message already over the cap is oversized");

const partial = extractProtocolLines(Buffer.from("first\nsecond-par"), CAP);
assert.equal(partial.oversized, false);
assert.deepEqual(partial.lines, ["first"]);
assert.equal(partial.rest.toString("utf8"), "second-par", "the residual carries the incomplete message");
const continued = extractProtocolLines(Buffer.concat([partial.rest, Buffer.from("t\n")]), CAP);
assert.deepEqual(continued.lines, ["second-part"], "a message split across reads reassembles from the residual");

const blanks = extractProtocolLines(Buffer.from("\n\na\n\nb\n"), CAP);
assert.deepEqual(blanks.lines, ["a", "b"], "empty lines are dropped, order preserved");

// ── Cadence decisions and floors ──

assert.equal(
  resolveSandboxPollDelay({ now: 10_000, lastActivityAt: 0, settled: false, idlePollMs: 1_000 }),
  SANDBOX_HOT_POLL_MS,
  "an unsettled handshake always polls hot",
);
assert.equal(
  resolveSandboxPollDelay({ now: 10_000, lastActivityAt: 8_000, settled: true, idlePollMs: 1_000 }),
  SANDBOX_HOT_POLL_MS,
  "recent traffic keeps the hot cadence",
);
assert.equal(
  resolveSandboxPollDelay({ now: 10_000, lastActivityAt: 1_000, settled: true, idlePollMs: 1_000 }),
  1_000,
  "stale traffic drops to the idle cadence",
);

assert.ok(SANDBOX_HOST_IDLE_POLL_MS >= 1_000, "the host idle poll must stay human-timescale (#4706)");
assert.ok(SANDBOX_RUNNER_IDLE_POLL_MS >= 250, "the runner idle poll must not reintroduce a 25ms idle timer");
assert.ok(SANDBOX_HEARTBEAT_INTERVAL_MS >= 5_000, "heartbeat writes must stay at most one per 5s");
assert.equal(
  SANDBOX_HEARTBEAT_STALE_MS,
  5 * SANDBOX_HEARTBEAT_INTERVAL_MS,
  "the unresponsive threshold keeps the original five-missed-beats multiple",
);
assert.ok(SANDBOX_WATCHDOG_INTERVAL_MS >= 1_000, "the watchdog must not return to a 250ms cadence");
assert.equal(shouldGrantSandboxResumeGrace(2_000, 0), false, "two watchdog intervals do not imply suspension");
assert.equal(shouldGrantSandboxResumeGrace(2_001, 0), true, "a delayed watchdog tick grants resume grace");

// ── Host/runner constant pairing + no fixed-interval polling ──

const runnerSource = readFileSync(
  join(REPOSITORY_ROOT, "packages/server/src/assets/personal-extension-runner.mjs"),
  "utf8",
);
function runnerConstant(name: string): number {
  const match = runnerSource.match(new RegExp(`const ${name} = ([0-9_]+);`));
  assert.ok(match, `runner must define ${name}`);
  return Number(match![1].replace(/_/g, ""));
}
assert.equal(runnerConstant("HOT_POLL_MS"), SANDBOX_HOT_POLL_MS, "runner hot cadence matches the host contract");
assert.equal(runnerConstant("IDLE_POLL_MS"), SANDBOX_RUNNER_IDLE_POLL_MS, "runner idle cadence matches");
assert.equal(runnerConstant("HOT_WINDOW_MS"), SANDBOX_HOT_WINDOW_MS, "runner hot window matches");
assert.equal(
  runnerConstant("HEARTBEAT_INTERVAL_MS"),
  SANDBOX_HEARTBEAT_INTERVAL_MS,
  "runner heartbeat cadence matches",
);
// The forbidden shape is pinned by exact substring (regex negated classes
// cannot cross the ")" inside "() => void ..." — a lesson from this file's own
// review), and the REQUIRED shape is pinned positively: the chains must exist
// and their delay expressions must actually consult the idle constants.
assert.ok(
  !runnerSource.includes("setInterval(() => void pollInput()"),
  "the runner must not poll its input file on a fixed interval",
);
assert.match(
  runnerSource,
  /inputTimer = setTimeout\(/u,
  "the runner input poll must be a self-scheduling chain that reassigns its stored handle",
);
assert.match(
  runnerSource,
  /HOT_WINDOW_MS \? HOT_POLL_MS : IDLE_POLL_MS/u,
  "the runner's delay expression must actually fall back to the idle cadence",
);
const runtimeSource = readFileSync(
  join(REPOSITORY_ROOT, "packages/server/src/services/extensions/personal-server-extension-runtime.ts"),
  "utf8",
);
assert.ok(
  !runtimeSource.includes("setInterval(() => void pollOutput()"),
  "the host must not poll the output file on a fixed interval",
);
assert.match(
  runtimeSource,
  /active\.outputPoller = setTimeout\(/u,
  "the host output poll must be a self-scheduling chain that reassigns its stored handle",
);
assert.match(
  runtimeSource,
  /idlePollMs: SANDBOX_HOST_IDLE_POLL_MS/u,
  "the host's delay resolution must actually consult the idle constant",
);

// ── Live end-to-end: the real runner under plain node ──

const sleep = (ms: number) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
async function waitForLine(path: string, predicate: (line: string) => boolean, timeoutMs: number) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    const content = await readFile(path, "utf8").catch(() => "");
    const line = content.split("\n").find(predicate);
    if (line) return line;
    await sleep(50);
  }
  return null;
}

const sandboxDir = mkdtempSync(join(tmpdir(), "marinara-ipc-"));
const inputPath = join(sandboxDir, "input.jsonl");
const outputPath = join(sandboxDir, "output.jsonl");
const heartbeatPath = join(sandboxDir, "heartbeat");
writeFileSync(inputPath, "");
writeFileSync(outputPath, "");
writeFileSync(heartbeatPath, "");
const runnerPath = join(REPOSITORY_ROOT, "packages/server/src/assets/personal-extension-runner.mjs");
const child = spawn(process.execPath, [runnerPath, inputPath, outputPath, heartbeatPath], {
  stdio: ["ignore", "ignore", "pipe"],
});
let stderr = "";
child.stderr?.on("data", (chunk: Buffer) => {
  stderr += chunk.toString("utf8");
});
// Registered immediately so cleanup can await the real close event instead of
// guessing with a fixed delay — the child may still hold protocol-file
// handles, and rmSync on Windows refuses open files.
const childClosed = new Promise<void>((resolveClosed) => {
  if (child.exitCode !== null) {
    resolveClosed();
    return;
  }
  child.once("close", () => resolveClosed());
});

try {
  await appendFile(
    inputPath,
    `${JSON.stringify({
      type: "start",
      id: "ipc-regression",
      name: "IPC Regression",
      contentHash: "test",
      tokenEstimatorSource: getSerializedTextTokenEstimator(),
      source: `
        marinara.log.info("runner-alive");
        const samples = ["", "hello, world hi this is test", "안녕하세요", "漢字", "ひらがな", "カタカナ", "😀", "hello 안녕 漢あ", " abc "];
        marinara.log.info("token-counts", samples.map(text => marinara.estimateTextTokens(text)));
        let codeGenerationBlocked = false;
        try { marinara.estimateTextTokens.constructor("return process")(); }
        catch { codeGenerationBlocked = true; }
        marinara.log.info("estimator-isolated", codeGenerationBlocked);
      `,
    })}\n`,
  );
  assert.ok(
    await waitForLine(outputPath, (line) => line.includes('"ready"'), 10_000),
    `the runner completes the start handshake (stderr: ${stderr.slice(0, 300)})`,
  );
  assert.ok(
    await waitForLine(outputPath, (line) => line.includes("runner-alive"), 10_000),
    "extension log output reaches the output file",
  );

  const countsLine = await waitForLine(outputPath, (line) => line.includes("token-counts"), 10_000);
  assert.ok(countsLine);
  assert.deepEqual(
    JSON.parse(countsLine).args[1],
    [
      "",
      "hello, world hi this is test",
      "안녕하세요",
      "漢字",
      "ひらがな",
      "カタカナ",
      "😀",
      "hello 안녕 漢あ",
      " abc ",
    ].map(estimateTextTokens),
  );
  const isolatedLine = await waitForLine(outputPath, (line) => line.includes("estimator-isolated"), 10_000);
  assert.ok(isolatedLine);
  assert.equal(JSON.parse(isolatedLine).args[1], true);

  // Let the hot window lapse so the next message exercises the IDLE cadence,
  // then require pickup comfortably within one idle interval plus slack.
  await sleep(SANDBOX_HOT_WINDOW_MS + 500);
  const sentAt = Date.now();
  await appendFile(inputPath, `${JSON.stringify({ type: "stop" })}\n`);
  assert.ok(
    await waitForLine(outputPath, (line) => line.includes('"stopped"'), 10_000),
    "a stop sent after a silence is acknowledged",
  );
  const stopLatency = Date.now() - sentAt;
  assert.ok(
    stopLatency < SANDBOX_RUNNER_IDLE_POLL_MS * 4 + 1_000,
    `stop pickup after silence took ${stopLatency}ms — idle cadence should bound this near ${SANDBOX_RUNNER_IDLE_POLL_MS}ms`,
  );

  const exitCode = await new Promise<number | null>((resolveExit) => {
    if (child.exitCode !== null) {
      resolveExit(child.exitCode);
      return;
    }
    const timer = setTimeout(() => resolveExit(child.exitCode), 5_000);
    child.once("close", (code) => {
      clearTimeout(timer);
      resolveExit(code);
    });
  });
  assert.equal(exitCode, 0, `the runner exits cleanly after stop (stderr: ${stderr.slice(0, 300)})`);

  console.info("Extension IPC regressions passed.");
} finally {
  if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
  await Promise.race([childClosed, sleep(5_000)]);
  rmSync(sandboxDir, { recursive: true, force: true });
}

// ── A runner always ends (#11478) ──
// A runner that outlives its folder used to write to its error log without end and filled a disk, so these cases read
// error output from a pipe, keep only the start of it, and kill every process they started whatever happens.

const EXIT_SLACK_MS = 5_000;
const ERROR_OUTPUT_LIMIT = 2_000;

/** Runs `use` with a started runner on plain Node, and ends the runner afterwards however `use` went. */
async function withRunner(
  source: string,
  use: (runner: {
    dir: string;
    inputPath: string;
    outputPath: string;
    /** The exit code (null after a signal), or a failure when the runner is still there after `ms`. */
    exitWithin: (ms: number) => Promise<number | null>;
    errorOutput: () => { bytes: number; start: string };
  }) => Promise<void>,
) {
  const dir = mkdtempSync(join(tmpdir(), "marinara-extension-sandbox-"));
  const [input, output, beat] = ["input.jsonl", "output.jsonl", "heartbeat"].map((name) => join(dir, name)) as [
    string,
    string,
    string,
  ];
  for (const path of [input, output, beat]) writeFileSync(path, "");
  const runner = spawn(process.execPath, [runnerPath, input, output, beat], { stdio: ["ignore", "ignore", "pipe"] });
  const errors = { bytes: 0, start: "" };
  runner.stderr.on("data", (chunk: Buffer) => {
    errors.bytes += chunk.byteLength;
    if (errors.start.length < ERROR_OUTPUT_LIMIT) errors.start += chunk.toString("utf8", 0, ERROR_OUTPUT_LIMIT);
  });
  const closed = new Promise<number | null>((resolveClosed) => runner.once("close", (code) => resolveClosed(code)));
  try {
    await appendFile(input, `${JSON.stringify({ type: "start", id: "ends", name: "Ends", source })}\n`);
    assert.ok(
      await waitForLine(output, (line) => line.includes('"ready"'), 10_000),
      `the runner starts (${errors.start})`,
    );
    await use({
      dir,
      inputPath: input,
      outputPath: output,
      exitWithin: async (ms) => {
        const code = await Promise.race([closed, sleep(ms).then(() => "still running" as const)]);
        assert.notEqual(code, "still running", `the runner ends within ${ms} ms (${errors.bytes} bytes of errors)`);
        return code as number | null;
      },
      errorOutput: () => errors,
    });
  } finally {
    runner.kill("SIGKILL");
    await closed;
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Whether a process that is not this one's child still runs. A zombie waiting to be collected does not. */
function runs(pid: number) {
  const state = spawnSync("ps", ["-o", "stat=", "-p", String(pid)], { encoding: "utf8" }).stdout.trim();
  return state !== "" && !state.startsWith("Z");
}

await runNamedCases([
  {
    name: "a runner whose folder is removed ends with a failure and writes little",
    run: async () => {
      if (process.platform === "win32") {
        console.log("   skipped: Windows cannot remove a folder with open files, and runs no server extensions");
        return;
      }
      await withRunner("", async ({ dir, exitWithin, errorOutput }) => {
        rmSync(dir, { recursive: true, force: true });
        const code = await exitWithin(SANDBOX_HEARTBEAT_INTERVAL_MS + EXIT_SLACK_MS);
        assert.ok(code, `the exit code says that something failed, got ${code}`);
        assert.ok(errorOutput().bytes < ERROR_OUTPUT_LIMIT, `${errorOutput().bytes} bytes of errors`);
      });
    },
  },
  {
    name: "stop ends a runner that cannot write its output",
    run: () =>
      withRunner("", async ({ inputPath, outputPath, exitWithin, errorOutput }) => {
        // A folder in the file's place refuses every write, for root as well.
        rmSync(outputPath, { force: true });
        mkdirSync(outputPath);
        await appendFile(inputPath, `${JSON.stringify({ type: "stop" })}\n`);
        assert.ok(await exitWithin(EXIT_SLACK_MS), "the exit code says that something failed");
        assert.ok(errorOutput().bytes < ERROR_OUTPUT_LIMIT, `${errorOutput().bytes} bytes of errors`);
      }),
  },
  {
    name: "stop finishes after a clean-up fails with a value that has no text",
    run: () =>
      withRunner(
        `marinara.onCleanup(() => marinara.log.info("cleaned-up"));
         marinara.onCleanup(() => Promise.reject(Object.create(null)));`,
        async ({ inputPath, outputPath, exitWithin }) => {
          await appendFile(inputPath, `${JSON.stringify({ type: "stop" })}\n`);
          assert.equal(await exitWithin(EXIT_SLACK_MS), 0);
          const written = readFileSync(outputPath, "utf8");
          assert.ok(written.includes("cleaned-up"), "the other clean-up still runs");
          assert.ok(written.includes('"stopped"'), "the runner says that it stopped");
        },
      ),
  },
  {
    name: "a sandboxed runner ends with its server, even when its extension never yields",
    run: async () => {
      const status = getPersonalExtensionSandboxStatus();
      if (!status.available) {
        console.log(`   skipped: ${status.reason}`);
        return;
      }
      // A stand-in server: it starts a runner the way the real one does, says where, and lives until it is killed.
      const server = spawn(
        process.execPath,
        [
          "--import",
          pathToFileURL(createRequire(join(REPOSITORY_ROOT, "packages/server/package.json")).resolve("tsx/esm")).href,
          "--input-type=module",
          "-",
        ],
        { stdio: ["pipe", "pipe", "inherit"] },
      );
      const serverClosed = new Promise<void>((resolveClosed) => server.once("close", () => resolveClosed()));
      const sandboxModule = pathToFileURL(
        join(REPOSITORY_ROOT, "packages/server/src/platform/personal-extension-sandbox.ts"),
      ).href;
      server.stdin.end(`
        const { spawnSandboxedPersonalExtension } = await import(${JSON.stringify(sandboxModule)});
        const { child, protocol } = await spawnSandboxedPersonalExtension();
        process.stdout.write(JSON.stringify({ pid: child.pid, ...protocol }) + "\\n");
        setInterval(() => {}, 60_000);
      `);
      let sandboxed: { pid: number; inputPath: string; outputPath: string } | undefined;
      try {
        sandboxed = await Promise.race([
          new Promise<NonNullable<typeof sandboxed>>((resolveLine) => {
            let text = "";
            server.stdout.on("data", (chunk: Buffer) => {
              text += chunk.toString("utf8");
              if (text.includes("\n")) resolveLine(JSON.parse(text.slice(0, text.indexOf("\n"))));
            });
          }),
          serverClosed.then(() => undefined),
        ]);
        assert.ok(sandboxed, "the stand-in server starts a runner");
        // From its first timer on the extension holds the runner's only thread, so nothing inside it gets a turn.
        const source = `marinara.setTimeout(() => { for (;;) {} }, 200);`;
        await appendFile(
          sandboxed.inputPath,
          `${JSON.stringify({ type: "start", id: "ends", name: "Ends", source })}\n`,
        );
        assert.ok(await waitForLine(sandboxed.outputPath, (line) => line.includes('"ready"'), 10_000));
        await sleep(400);
        assert.ok(runs(sandboxed.pid), "the runner lives while its server does");
        server.kill("SIGKILL");
        await serverClosed;
        const killedAt = Date.now();
        while (runs(sandboxed.pid) && Date.now() - killedAt < EXIT_SLACK_MS) await sleep(50);
        assert.ok(!runs(sandboxed.pid), `the runner ends within ${EXIT_SLACK_MS} ms of its server`);
      } finally {
        server.kill("SIGKILL");
        await serverClosed;
        if (sandboxed) {
          if (runs(sandboxed.pid)) process.kill(sandboxed.pid, "SIGKILL");
          rmSync(dirname(sandboxed.inputPath), { recursive: true, force: true });
        }
      }
    },
  },
]);
