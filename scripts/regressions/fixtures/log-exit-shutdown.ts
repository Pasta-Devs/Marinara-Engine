// A server-like process that logs through the server's logger and exits, with its output going to a pipe, for
// server/server-signal-shutdown.regression.ts.
//
// node --import tsx/esm log-exit-shutdown.ts child <record file> <exit> <output> [slow-clock]
//   exit     how it ends: "exit" as a finished shutdown does, "forced" through the shutdown deadline, "uncaught" as the
//            server's uncaught exception handler does. "held" exits like "exit", from a timer that ends in the same
//            moment as the 100 ms after which the JSON format's stream tries a full pipe again.
//   output   "gone" logs its last lines only. "full" first logs more than a pipe holds and waits until the pipe is full.
//            "busy" is "full" with the thread pool taken by other work until the reader is back. "long" logs one line
//            longer than a pipe holds with its last lines.
//            "ended" keeps the thread pool busy, so the last lines wait for it, and is killed as soon as the logger's own
//            exit listener has run, the way the development watcher ends a server that asked it to stop.
//   slow-clock   from its exit on, the clock the logger measures its time limit with runs at a tenth of its speed.
//   The child waits for <record file>.go before its last lines, and records its process id, when it is ready, when its
//   exit begins, and "out of time" when the logger used up its time limit.
// node --import tsx/esm log-exit-shutdown.ts reader <record file> <exit> <output>
//   A process that starts that child and holds its pipe without reading it, until the test kills it.
import { spawn } from "node:child_process";
import { pbkdf2 } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const [role, record = "", exit, output, clock] = process.argv.slice(2);
const note = (text: string) => appendFileSync(record, `${text}\n`, "utf8");

if (role === "reader") {
  spawn(process.execPath, [...process.execArgv, import.meta.filename, "child", record, exit!, output!], {
    stdio: ["ignore", "pipe", "ignore"],
    // Windows ends the children in a parent's job object together with the parent.
    detached: process.platform === "win32",
  });
  setInterval(() => undefined, 60_000);
} else {
  note(`pid ${process.pid}`);
  // Like a listening server, it runs until its exit.
  setInterval(() => undefined, 60_000);
  const { logger, LOG_EXIT_FLUSH_MS } = await import("../../../packages/server/src/lib/logger.js");
  const { armShutdownDeadline } = await import("../../../packages/server/src/platform/shutdown-deadline.js");
  // Answers once the readable format's worker has started.
  await new Promise<void>((done) => logger.flush(() => done()));
  if (output === "full" || output === "busy") {
    for (let line = 0; line < 300; line++) logger.warn("filler %d %s end", line, "x".repeat(1_000));
    let flushed = false;
    logger.flush(() => (flushed = true));
    await sleep(300);
    // Only the logger's own stream waits until the lines are out. Pino's answer sooner: the one for JSON on Windows at
    // once, the readable format's when its worker has them.
    const waits = process.env.LOG_FORMAT === "json" && process.platform !== "win32";
    if (flushed && waits) throw new Error("flush() called back before the lines were out");
  }
  note("ready");
  while (!existsSync(`${record}.go`)) await sleep(10);
  // The first exit listener, before the logger takes the time. The last one below runs when the logger is done.
  let exitAt = 0;
  process.prependListener("exit", () => {
    note(`exiting ${Date.now()}`);
    const now = performance.now.bind(performance);
    exitAt = now();
    if (clock === "slow-clock") performance.now = () => exitAt + (now() - exitAt) / 10;
  });
  if (output === "ended") {
    process.once("exit", () => process.kill(process.pid, "SIGKILL"));
    // About 5 ms of work on a desktop computer: enough to be in the way, and far from the logger's bound on a busy one.
    pbkdf2("log", "exit", 10_000, 64, "sha512", () => undefined);
  } else {
    process.once("exit", () => {
      if (performance.now() - exitAt >= LOG_EXIT_FLUSH_MS) note("out of time");
    });
  }
  process.on("uncaughtException", (error) => {
    logger.error(error, "[process] Uncaught exception");
    process.exit(1);
  });
  const lastLines = () => {
    if (output === "long") logger.warn("filler 0 %s end", "x".repeat(300_000));
    for (const step of ["saves written", "server closed", "stopped"]) logger.warn("[shutdown] %s", step);
  };
  if (exit === "forced") {
    // The deadline logs its own line and exits; these come from the close it cuts short.
    setTimeout(lastLines, 20);
    armShutdownDeadline({ server: { closeAllConnections: () => undefined } }, "SIGTERM", {
      connectionDeadlineMs: 5,
      forceExitDeadlineMs: 20,
    });
  } else if (exit === "uncaught") {
    setImmediate(() => {
      lastLines();
      throw new Error("a fatal error");
    });
  } else {
    const end = () => {
      lastLines();
      process.exit(0);
    };
    // About 400 ms of work on a desktop computer.
    if (output === "busy") pbkdf2("log", "exit", 1_500_000, 64, "sha512", () => undefined);
    if (exit === "held") {
      // Both timers are over when the event loop runs again, and Node runs timers of the same length in turn.
      setTimeout(end, 100);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 150);
    } else end();
  }
}
