// Exercise the production entrypoint: a PID-targeted interrupt must reach the
// server even with a TTY, and duplicate terminal signals must not cut off close.
// First, on every system: a server whose parent asked for it stops when that
// parent is gone, and any other keeps running; and the log's last lines reach an
// output that takes them, and hold the exit for a moment at most when it does not.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { createConnection, createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const root = resolve(import.meta.dirname, "../../..");
const serverRequire = createRequire(join(root, "packages/server/package.json"));
// #8947: a pending notices lookup of raw.githubusercontent.com holds process.exit() until the resolver answers
// (~30 s on a stalled CI resolver). Every server below (spawn, PTY and Windows fixtures) inherits this.
process.env.MARINARA_NOTICES_ENABLED = "false";
const dir = mkdtempSync(join(tmpdir(), "marinara-signal-shutdown-"));

// #11270: the desktop app asks its server to stop when the app is gone (MARINARA_STOP_WITH_PARENT), which the server
// learns when its IPC channel to the app closes, also when the app was killed outright. Here a server-like child with
// the server's own stop handlers (fixtures/parent-gone-shutdown.ts) loses its parent. Asked, it stops the way SIGTERM
// stops it, once, also when the parent had asked it to stop before it went, as a graceful quit does, and when the parent
// had been reading its output, as the packaged app does. Not asked (the launchers, test harnesses, a process manager),
// it keeps running after its channel closes.
const isRunning = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};
async function loseParent(options: string[]) {
  const name = ["parent-gone", ...options].join("-");
  const record = join(dir, `${name}.txt`);
  const recorded = () => (existsSync(record) ? readFileSync(record, "utf8") : "");
  const { MARINARA_STOP_WITH_PARENT: _unset, ...env } = process.env;
  const parent = spawn(
    process.execPath,
    [
      "--import",
      pathToFileURL(serverRequire.resolve("tsx/esm")).href,
      join(root, "scripts/regressions/fixtures/parent-gone-shutdown.ts"),
      "parent",
      record,
      ...options,
    ],
    { env: { ...env, NODE_ENV: "production", LOG_LEVEL: "info", DATA_DIR: dir }, stdio: ["ignore", "pipe", "pipe"] },
  );
  let output = "";
  parent.stdout.on("data", (chunk) => (output += chunk));
  parent.stderr.on("data", (chunk) => (output += chunk));
  // "exit", not "close": the child writes to the same output and keeps it open.
  const parentExited = once(parent, "exit");
  let child = 0;
  try {
    for (let waited = 0; !child && parent.exitCode === null && waited < 60_000; waited += 50) {
      child = Number(/^child (\d+)$/mu.exec(output)?.[1] ?? 0);
      if (!child) await sleep(50);
    }
    assert.ok(child, `${name}: the child did not start:\n${output}`);
    // On Windows too, kill() ends this process only, as the task manager does.
    parent.kill("SIGKILL");
    await parentExited;
    if (!options.includes("ask")) {
      for (let waited = 0; !recorded().includes("disconnected") && waited < 10_000; waited += 50) await sleep(50);
      assert.match(recorded(), /disconnected/u, `${name}: the child's channel closed when its parent went:\n${output}`);
      await sleep(500);
      assert.equal(isRunning(child), true, `${name}: a child whose parent did not ask keeps running:\n${output}`);
      assert.equal(recorded(), "disconnected\n", `${name}: and it did not start to stop`);
      return;
    }
    for (let waited = 0; isRunning(child) && waited < 10_000; waited += 50) await sleep(50);
    assert.equal(isRunning(child), false, `${name}: a child whose parent asked stops when it goes:\n${output}`);
    // The piped child exits within its close, before its own listener records the closed channel.
    const stopped = options.includes("piped") ? "SIGTERM\n" : "SIGTERM\ndisconnected\n";
    assert.equal(recorded(), stopped, `${name}: once, the way SIGTERM stops it:\n${output}`);
    if (options.includes("stop")) {
      assert.doesNotMatch(
        output,
        /"level":(?:40|50|60)/u,
        `${name}: a graceful quit's closed channel warns of nothing`,
      );
    }
  } finally {
    // A failure before the kill leaves the parent running.
    if (parent.exitCode === null && parent.signalCode === null) parent.kill("SIGKILL");
    await parentExited;
    const forked = Number(/^forked (\d+)$/mu.exec(output)?.[1] ?? 0);
    if (forked && isRunning(forked)) process.kill(forked, "SIGKILL");
  }
}
// allSettled, so every case cleans up its processes before the first failure is thrown.
const lost = await Promise.allSettled([
  loseParent([]),
  loseParent(["ask"]),
  loseParent(["ask", "stop"]),
  loseParent(["ask", "piped"]),
]);
for (const result of lost) if (result.status === "rejected") throw result.reason;
console.log("A server-like child stopped with the parent that asked for it, once, and kept running for any other.");

// #11270: a server's log at exit (fixtures/log-exit-shutdown.ts), in both formats and through each way the server ends.
type LogFormat = "json" | "pretty";
type LogReader = "stalled" | "closed" | "killed" | "late" | "reading";
let logChildren = 0;
type LogExit = "exit" | "held" | "forced" | "uncaught";
async function exitWithLog(format: LogFormat, exit: LogExit, output: string, reader: LogReader) {
  const name = `log-exit-${format}-${exit}-${output}-${reader}`;
  const record = join(dir, `${name}-${++logChildren}.txt`);
  const recorded = (pattern: RegExp) =>
    pattern.exec(existsSync(record) ? readFileSync(record, "utf8") : "")?.[1] ?? null;
  const child = spawn(
    process.execPath,
    [
      "--import",
      pathToFileURL(serverRequire.resolve("tsx/esm")).href,
      join(root, "scripts/regressions/fixtures/log-exit-shutdown.ts"),
      reader === "killed" ? "reader" : "child",
      record,
      exit,
      output,
    ],
    {
      env: {
        ...process.env,
        NODE_ENV: "production",
        LOG_FORMAT: format,
        LOG_LEVEL: "warn",
        DATA_DIR: dir,
        MARINARA_ENV_FILE: join(dir, "log-exit.env"),
        // One thread, so a write waits its turn behind other work.
        ...(output === "ended" || output === "busy" ? { UV_THREADPOOL_SIZE: "1" } : {}),
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    },
  );
  let text = "";
  let errors = "";
  const closed = once(child, "close");
  const exited = once(child, "exit");
  const read = () => child.stdout.setEncoding("utf8").on("data", (chunk) => (text += chunk));
  child.stderr.on("data", (chunk) => (errors += chunk));
  if (reader === "closed") child.stdout.destroy();
  if (reader === "reading") read();
  let pid = 0;
  try {
    for (let waited = 0; !recorded(/^(ready)$/mu); waited += 20) {
      pid = Number(recorded(/^pid (\d+)$/mu));
      const started = child.exitCode === null && (!pid || isRunning(pid));
      assert.ok(waited < 60_000 && started, `${name}: the child did not start:\n${errors}`);
      await sleep(20);
    }
    pid = Number(recorded(/^pid (\d+)$/mu));
    if (reader === "killed") {
      child.kill("SIGKILL");
      await exited;
    }
    writeFileSync(`${record}.go`, "", "utf8");
    let startedAt = 0;
    while (!startedAt) {
      // Asked before the record is read: the "ended" child records its exit and is gone a few milliseconds later, which
      // on a busy Windows runner fits between the two.
      const running = isRunning(pid);
      startedAt = Number(recorded(/^exiting (\d+)$/mu) ?? 0);
      assert.ok(startedAt || running, `${name}: the child ended without an exit:\n${errors}`);
      await sleep(5);
    }
    if (reader === "late") {
      await sleep(100);
      read();
    }
    const running = () => (reader === "killed" ? isRunning(pid) : child.exitCode === null && child.signalCode === null);
    while (running() && Date.now() - startedAt < 9_000) await sleep(5);
    const elapsed = Date.now() - startedAt;
    assert.equal(running(), false, `${name}: still running ${elapsed} ms after process.exit()`);
    if (reader === "late" || reader === "reading") await closed;
    return { name, elapsed, code: child.exitCode, text, errors };
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    if (pid && isRunning(pid)) process.kill(pid, "SIGKILL");
  }
}

const logFormats = ["json", "pretty"] as const;
const logCases: Array<() => Promise<void>> = [];
let slowestEnded = 0;
// An output that takes nothing: the logger gives its last lines 500 ms (LOG_EXIT_FLUSH_MS), and a busy runner gets two
// seconds more to end the process. Before, these took ten seconds or never ended.
const logReaders: LogReader[] = ["closed", "killed"];
// Windows blocks a write to a full pipe until its reader reads or goes, and Node waits for that write before it ends.
if (process.platform === "win32")
  console.log("Skipped on Windows: a reader that holds a full pipe and never reads it.");
else logReaders.push("stalled");
for (const format of logFormats) {
  for (const exit of ["exit", "forced", "uncaught"] as const) {
    for (const reader of logReaders) {
      logCases.push(async () => {
        const result = await exitWithLog(format, exit, reader === "stalled" ? "full" : "gone", reader);
        assert.ok(result.elapsed < 2_500, `${result.name}: took ${result.elapsed} ms to end`);
        // The reader's own exit code is not the server's.
        if (reader !== "killed") {
          assert.equal(result.code, exit === "uncaught" ? 1 : 0, `${result.name}: the exit code\n${result.errors}`);
        }
      });
    }
  }
  // An output that takes them: every line arrives whole, once and in order, in each of these runs.
  const lastLines = ["saves written", "server closed", "stopped"];
  const linesArrive = async (exit: LogExit, output: string, reader: LogReader, fillers: number) => {
    const { name, text } = await exitWithLog(format, exit, output, reader);
    const line = /filler (\d+) (x+) end|\[shutdown\] ([a-z ]+)/gu;
    const arrived = [...text.matchAll(line)].map((match) => match[3] ?? `${match[1]}, ${match[2]!.length} long`);
    const size = output === "long" ? 300_000 : 1_000;
    const logged = [...Array.from({ length: fillers }, (_, filler) => `${filler}, ${size} long`), ...lastLines];
    assert.deepEqual(arrived, logged, `${name}: every line arrives, whole, once and in order`);
  };
  if (format === "json") {
    // One line that is longer than a pipe holds goes out in parts, and the process exits after the first of them.
    logCases.push(() => linesArrive("exit", "long", "reading", 1));
    // The reader comes back while the thread pool is still busy with other work. A line that waits there too would go
    // out after the exit began, unseen by the logger. On Windows a write waits in a full pipe, so none is tried again.
    if (process.platform !== "win32") logCases.push(() => linesArrive("held", "busy", "late", 300));
  }
  for (let run = 0; run < 12; run++) {
    // The pipe is full when the process exits, and its reader comes back 100 ms later. In every second run the exit falls
    // into the moment in which the stream tries the pipe again.
    logCases.push(() => linesArrive(run % 2 ? "held" : "exit", "full", "late", 300));
    // Something ends the process as soon as the logger's exit listener has run.
    logCases.push(async () => {
      const { name, elapsed, text } = await exitWithLog(format, "exit", "ended", "reading");
      slowestEnded = Math.max(slowestEnded, elapsed);
      const arrived = [...text.matchAll(/\[shutdown\] ([a-z ]+)/gu)].map((match) => match[1]);
      const message = `${name}: the last lines are out before the process is ended, after ${elapsed} ms:\n${text}`;
      assert.deepEqual(arrived, lastLines, message);
    });
  }
}
let nextLogCase = 0;
const logFailures: unknown[] = [];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (nextLogCase < logCases.length) await logCases[nextLogCase++]!().catch((error) => logFailures.push(error));
  }),
);
if (logFailures.length) throw new AggregateError(logFailures, `${logFailures.length} of ${logCases.length} failed`);
console.log(`The log let ${logCases.length} exits end in time, and every line reached an output that took it.`);
console.log(`The exits that something else ended took up to ${slowestEnded} ms.`);

const probe = createServer();
await new Promise<void>((done) => probe.listen(0, "127.0.0.1", done));
const address = probe.address();
assert.ok(address && typeof address !== "string");
const port = address.port;
await new Promise<void>((done) => probe.close(() => done()));
// PID-targeted kill is forceful on Windows. Exercise its actual console delivery instead.
if (process.platform === "win32") {
  try {
    execFileSync(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        join(root, "scripts/regressions/fixtures/windows-console-shutdown.ps1"),
        "-Root",
        root,
        "-Loader",
        pathToFileURL(serverRequire.resolve("tsx/esm")).href,
        "-DataDir",
        dir,
        "-Port",
        String(port),
      ],
      // The fixture compiles its console bindings (23 s on a cold runner), then allows 25 s for readiness and
      // 15 s for the exit; this caller must outlast all three, or it kills the run mid-shutdown.
      { stdio: "inherit", timeout: 90_000 },
    );
  } catch (error) {
    for (const name of ["progress.log", "stdout.log", "stderr.log"]) {
      try {
        process.stderr.write(`Windows console fixture ${name}:\n${readFileSync(join(dir, name), "utf8")}\n`);
      } catch {
        // A failure before process creation may leave no redirected output.
      }
    }
    throw error;
  } finally {
    // A server still closing keeps its files open on Windows for a moment; a failed cleanup must not replace the
    // fixture's own error.
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  process.exit(0);
}
const child = spawn(
  process.execPath,
  [
    // The CI runner has pipes, not a terminal; emulate its isTTY branch without
    // introducing a PTY dependency. Signals themselves target real process IDs.
    "--import",
    "data:text/javascript,Object.defineProperty(process.stdin,'isTTY',{value:true})",
    join(root, "scripts/run-server.mjs"),
    "--import",
    pathToFileURL(serverRequire.resolve("tsx/esm")).href,
    join(root, "packages/server/src/index.ts"),
  ],
  {
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: String(port),
      DATA_DIR: dir,
      FILE_STORAGE_DIR: join(dir, "storage"),
      NODE_ENV: "production",
      MARINARA_LITE: "true",
      LOG_LEVEL: "info",
      LOG_DISABLE_REQUEST_LOGGING: "false",
      AUTO_CREATE_DEFAULT_CONNECTION: "false",
      AUTO_OPEN_BROWSER: "false",
    },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let output = "";
child.stdout.on("data", (chunk) => {
  output += chunk;
});
child.stderr.on("data", (chunk) => {
  output += chunk;
});
const exited = new Promise<number | null>((done) => child.once("exit", done));
// Match the restart fixture's cold native-CI boot allowance without relaxing shutdown checks.
const startupTimeout = 60_000;
let deadline = setTimeout(() => child.kill("SIGKILL"), startupTimeout);
let serverPid: number | undefined;
let socket: ReturnType<typeof createConnection> | undefined;
async function waitFor(predicate: () => boolean, timeout = 8_000) {
  const started = Date.now();
  while (!predicate() && Date.now() - started < timeout && child.exitCode === null)
    await new Promise((done) => setTimeout(done, 25));
  assert.ok(predicate(), output);
}
try {
  await waitFor(() => output.includes("Marinara Engine server listening"), startupTimeout);
  clearTimeout(deadline);
  deadline = setTimeout(() => child.kill("SIGKILL"), 20_000);
  const readyLine = output.split("\n").find((line) => line.includes("Marinara Engine server listening"))!;
  serverPid = JSON.parse(readyLine).pid;
  assert.ok(serverPid);
  // Hold an actual in-flight request so both interrupts arrive while app.close
  // is pending; its existing deadline severs the socket and lets storage flush.
  socket = createConnection({ host: "127.0.0.1", port });
  socket.on("error", () => undefined);
  await new Promise<void>((done) => socket!.once("connect", done));
  socket.write(
    "POST /api/chats HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\nContent-Length: 10000\r\n\r\n{",
  );
  await waitFor(() => output.includes('"msg":"incoming request"'));
  child.kill("SIGINT");
  await waitFor(() => output.includes("Received SIGINT; shutting down"), 2_000);
  process.kill(serverPid, "SIGINT");
  assert.equal(await exited, 0, "A graceful server shutdown must not become a launcher error");
  assert.ok(output.includes("Shutdown complete"), `Repeated interrupts must finish graceful close: ${output}`);
  assert.ok(!output.includes("forcing exit now"), output);
  assert.throws(() => process.kill(serverPid!, 0), "No server may survive the launcher");
} finally {
  socket?.destroy();
  child.kill("SIGTERM");
  if (serverPid) {
    try {
      process.kill(serverPid, "SIGTERM");
    } catch {
      /* already stopped */
    }
  }
  await exited;
  clearTimeout(deadline);
  rmSync(dir, { recursive: true, force: true });
}
console.log("Production server PID-targeted TTY interrupt and duplicate-signal graceful shutdown passed.");

// A hung-up PTY returns EIO on stdout; an isTTY stub over pipes cannot test
// the logger's exit flush or the session stamp after the terminal disappears.
for (const nodeEnv of ["production", "development"]) {
  for (const mode of ["hangup", "signal", "busy-hangup"]) {
    execFileSync(
      "python3",
      [
        join(root, "scripts/regressions/fixtures/posix-terminal-shutdown.py"),
        root,
        process.execPath,
        pathToFileURL(serverRequire.resolve("tsx/esm")).href,
        mode,
        nodeEnv,
      ],
      // The fixture allows 60 s for the start and 12 s for the exit.
      { stdio: "inherit", timeout: 90_000 },
    );
  }
}
console.log("Real POSIX terminal hangup flushed confirmed saves, released the lease, and stamped a clean exit.");
