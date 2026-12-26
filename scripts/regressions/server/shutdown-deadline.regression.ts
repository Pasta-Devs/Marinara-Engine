// #5838: bounded graceful shutdown. Field case: SteamOS earlyoom sent SIGTERM
// and app.close() took 39 s waiting on a phone's open SSE connection - past
// earlyoom's ~10 s window (and Docker's), an orderly stop becomes a SIGKILL
// that drops the store's debounced writes. The deadline severs connections at
// 4 s so close can reach the flush, and force-exits at 8 s if close is stuck
// in the flush itself. Both behaviors are observed functionally in child
// processes - a lane cannot host a process.exit in-process.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const serverRequire = createRequire(join(repositoryRoot, "packages/server/package.json"));
const tsxCli = serverRequire.resolve("tsx/cli");
const helperUrl = pathToFileURL(join(repositoryRoot, "packages/server/src/platform/shutdown-deadline.ts")).href;
const signalsUrl = pathToFileURL(join(repositoryRoot, "packages/server/src/platform/shutdown-signals.ts")).href;

function runChild(body: string, timeoutMs: number) {
  const dir = mkdtempSync(join(tmpdir(), "shutdown-deadline-"));
  const script = join(dir, "child.ts");
  writeFileSync(script, body);
  const startedAt = Date.now();
  const result = spawnSync(process.execPath, [tsxCli, script], {
    cwd: repositoryRoot,
    encoding: "utf8",
    timeout: timeoutMs,
    windowsHide: true,
    // The children assert on logger.warn output, so their log level must not
    // inherit the invoking user's LOG_LEVEL (a documented knob) or the repo
    // .env - dotenv never overrides pre-set variables, so these win. And
    // NODE_ENV=production selects pino's synchronous stdout path instead of
    // the pino-pretty worker thread, which can drop lines emitted right
    // before process.exit().
    env: { ...process.env, LOG_LEVEL: "warn", NODE_ENV: "production" },
  });
  rmSync(dir, { recursive: true, force: true });
  return { ...result, elapsedMs: Date.now() - startedAt };
}

// Budget arithmetic: each of the seven children gets a 9 s spawnSync timeout, and an 8 s hang sentinel (exit 7) inside it
// where it waits for real timers, so worst-case children (63 s) report their own assertion messages before the lane
// runner would kill the lane tree bare: it gives this file 90 s (REGRESSION_TIMEOUTS_MS in scripts/run-regressions.mjs).
// The 9 s covers the start of Node with tsx and the helper's import too, so no child gets less: one that had 2 s was
// killed there (143 instead of its own code) on a busy CI runner (#11765).

// ── Stage 2: a close stuck past the force deadline exits 0 on its own ───────
{
  const child = runChild(
    `import { armShutdownDeadline } from ${JSON.stringify(helperUrl)};
setInterval(() => {}, 1_000); // a hung close keeps the event loop alive
armShutdownDeadline({ server: { closeAllConnections() {} } }, "lane stage2", {
  connectionDeadlineMs: 100,
  forceExitDeadlineMs: 400,
});
// If the deadline never fires, this converts the hang into a distinct code.
setTimeout(() => process.exit(7), 8_000);
`,
    9_000,
  );
  assert.equal(child.status, 0, `stage-2 force exit must exit 0 (got ${child.status}; stderr: ${child.stderr})`);
  assert.ok(child.elapsedMs < 7_500, `force exit must beat the 8 s hang sentinel (took ${child.elapsedMs} ms)`);
  assert.match(child.stdout, /forcing exit now/u, "the force exit is announced in the log");
}

// ── Stage 1 fires first and actually severs connections ─────────────────────
{
  const child = runChild(
    `import { armShutdownDeadline } from ${JSON.stringify(helperUrl)};
setInterval(() => {}, 1_000);
armShutdownDeadline(
  // A severed-connections close "completes": exiting 3 here proves stage 1
  // ran, and ran BEFORE the distant stage-2 exit(0) could.
  { server: { closeAllConnections() { process.exit(3); } } },
  "lane stage1",
  { connectionDeadlineMs: 100, forceExitDeadlineMs: 20_000 },
);
setTimeout(() => process.exit(7), 8_000);
`,
    9_000,
  );
  assert.equal(
    child.status,
    3,
    `stage 1 must sever connections before stage 2 (got ${child.status}; stderr: ${child.stderr})`,
  );
  assert.match(child.stdout, /severing open connections/u);
}

// ── An explicit exit preempts the armed watchdogs without delay ─────────────
// The force-exit timer is deliberately ref'd (a hung close with an empty loop
// must not let Node exit "clean" before the forced stamp is written), so the
// no-delay guarantee comes from callers exiting explicitly after close - the
// contract this child proves.
{
  const child = runChild(
    `import { armShutdownDeadline } from ${JSON.stringify(helperUrl)};
armShutdownDeadline({ server: { closeAllConnections() {} } }, "lane explicit-exit", {
  connectionDeadlineMs: 60_000,
  forceExitDeadlineMs: 120_000,
});
// Mirrors every production caller: close finished, exit explicitly.
process.exit(0);
`,
    9_000,
  );
  assert.equal(child.status, 0);
  assert.ok(child.elapsedMs < 7_500, `explicit exit must preempt the ref'd watchdog (took ${child.elapsedMs} ms)`);
}

// A managed restart still reaches its launcher if a close must be forced.
{
  const child = runChild(
    `import { armShutdownDeadline } from ${JSON.stringify(helperUrl)};
armShutdownDeadline({ server: { closeAllConnections() {} } }, "managed restart", {
  connectionDeadlineMs: 10,
  forceExitDeadlineMs: 40,
  exitCode: 75,
});
// Unref'd: only the deadline's own timer may keep this child running until it fires.
setTimeout(() => process.exit(7), 8_000).unref();
`,
    9_000,
  );
  assert.equal(child.status, 75, "A forced managed restart must retain the supervisor exit code");
}

// ── A process that stood still past both deadlines (#11765) ─────────────────
// Both timers are overdue when it goes on, and they run one straight after the other. A close that was only waiting for
// the connections must still get to write its last save; one that is stuck is still forced out.
for (const [close, status] of [
  ["saves", 3],
  ["stuck", 0],
] as const) {
  const child = runChild(
    `import { writeFile } from "node:fs/promises";
import { armShutdownDeadline } from ${JSON.stringify(helperUrl)};
const save = async () => {
  await writeFile(new URL("last-save.txt", import.meta.url), "saved", "utf8");
  process.exit(3);
};
armShutdownDeadline(
  { server: { closeAllConnections() { if (${close === "saves"}) void save(); } } },
  "lane held ${close}",
  { connectionDeadlineMs: 100, forceExitDeadlineMs: 400 },
);
setTimeout(() => process.exit(7), 8_000);
Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
`,
    9_000,
  );
  assert.equal(
    child.status,
    status,
    `held past both deadlines, a close that ${close}: exit ${child.status}\n${child.stdout}${child.stderr}`,
  );
  assert.match(child.stdout, /severing open connections/u);
}

// The grace such a process gets must end before something else ends the process: a launcher or Docker 10 s after the stop,
// Windows about 5 s after its console closed. The last log lines may take 500 ms of that. A made-up clock runs the timers
// here, so the times are exact on every platform: when the process goes on, and when its stuck close is forced out.
{
  const child = runChild(
    `import assert from "node:assert/strict";
import { armShutdownDeadline } from ${JSON.stringify(helperUrl)};
import { shutdownDeadlinesFor } from ${JSON.stringify(signalsUrl)};
let now = 0;
let timers = [];
let exits = [];
performance.now = () => now;
globalThis.setTimeout = (run, ms) => {
  timers.push({ run, at: now + Math.max(ms, 1) });
  return { unref() {} };
};
process.exit = () => exits.push(now);
for (const [signal, goesOnAt, forcedAt] of [
  ["SIGHUP", 0, 4_000],
  ["SIGHUP", 3_900, 4_000],
  ["SIGHUP", 4_050, 4_050],
  ["SIGHUP", 4_800, 4_800],
  ["SIGTERM", 0, 8_000],
  ["SIGTERM", 5_900, 8_000],
  ["SIGTERM", 7_900, 9_500],
  ["SIGTERM", 8_700, 9_500],
  ["SIGTERM", 9_600, 9_600],
]) {
  now = 0;
  timers = [];
  exits = [];
  armShutdownDeadline({ server: { closeAllConnections() {} } }, "lane clock", shutdownDeadlinesFor(signal, "win32"));
  now = goesOnAt;
  while (timers.length) {
    const next = timers.sort((a, b) => a.at - b.at).shift();
    now = Math.max(now, next.at);
    next.run();
  }
  assert.deepEqual(exits, [forcedAt], signal + " on Windows, standing still until " + goesOnAt + " ms");
}
`,
    9_000,
  );
  assert.equal(
    child.status,
    0,
    `the forced exit stays inside its stop's window: exit ${child.status}\n${child.stderr}`,
  );
}

// ── Source pins: every unbounded close path stays armed ─────────────────────
const readSource = (path: string) => readFileSync(join(repositoryRoot, path), "utf8");
const indexTs = readSource("packages/server/src/index.ts");
assert.match(
  indexTs,
  /isShuttingDown = true;[^]*?armShutdownDeadline\(app, signal, \{ \.\.\.shutdownDeadlinesFor\(stopSignal\), exitCode \}\);[^]*?await app\.close\(\);/u,
  "signal shutdown arms the deadline before awaiting close",
);
const updatesRoutes = readSource("packages/server/src/routes/updates.routes.ts");
assert.match(
  updatesRoutes,
  /armShutdownDeadline\(app, "update restart"\);\s*\n\s*await app\.close\(\);/u,
  "the update restart arms the deadline before awaiting close",
);
// The owning launcher now relaunches only after exit, so admin restart can
// use both deadline stages without leaving an orphan or losing the restart.
const adminRoutes = readSource("packages/server/src/routes/admin.routes.ts");
// The route hands its exit code to index.ts's shutdown, which arms the deadline checked above.
assert.match(adminRoutes, /scheduleRestart\(exitCode\)/u);
assert.doesNotMatch(adminRoutes, /\bspawn\(/u);
const helper = readSource("packages/server/src/platform/shutdown-deadline.ts");
// The deadlines live with the other shutdown timings, where the phone build loads them too (#11270).
const shutdownSteps = readSource("packages/server/src/lib/shutdown-steps.ts");
assert.match(shutdownSteps, /SHUTDOWN_CONNECTION_DEADLINE_MS = 4_000;/u);
assert.match(shutdownSteps, /SHUTDOWN_FORCE_EXIT_DEADLINE_MS = 8_000;/u);
assert.match(helper, /connectionTimer\.unref\(\);/u);
// The force-exit watchdog must stay referenced: with an empty event loop an
// unref'd timer never fires, Node exits naturally, and the postmortem stamps
// "clean" for a close that may have skipped the flush. Exactly ONE unref may
// exist in this file - the connection watchdog's.
assert.equal((helper.match(/\.unref\(\)/gu) ?? []).length, 1, "only the connection watchdog is unref'd");
// A forced exit may have truncated the flush, so it must never be stamped
// "clean": the honest kind is written before the exit, and the exit hook
// persists it.
assert.match(helper, /noteSessionExitKind\("forced"\);\s*process\.exit\(options\.exitCode \?\? 0\);/u);
const postmortem = readSource("packages/server/src/platform/session-postmortem.ts");
assert.match(postmortem, /"clean" \| "crash" \| "restart" \| "forced"/u);
const clientDiagnostics = readSource("packages/client/src/lib/support-diagnostics.ts");
assert.match(
  clientDiagnostics,
  /forced: "was stopped before its shutdown could finish/u,
  "the client renders the forced ending in plain words instead of falling back to raw text",
);

console.log("Shutdown deadline regressions passed.");
