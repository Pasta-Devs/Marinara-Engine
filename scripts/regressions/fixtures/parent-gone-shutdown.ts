// A parent and the server-like child it starts with an IPC channel, the way the desktop app starts its server, for
// server/server-signal-shutdown.regression.ts. The child installs the server's own stop handlers
// (platform/shutdown-signals.ts) with a close that records its signal, takes a moment and exits, and it records when its
// channel closes. Like a listening server, it runs until something stops it. The parent prints the child's process id
// when it starts the child and again once the child is ready, then runs until the test kills it.
//
// node --import tsx/esm parent-gone-shutdown.ts parent <record file> [ask] [stop] [piped]
//   ask    the parent asks the child to stop with it (MARINARA_STOP_WITH_PARENT=true), as the desktop app does.
//   stop   the parent sends the stop message first, as Quit does, so its channel closes while the child is stopping.
//   piped  the parent copies the child's output into its own, as the packaged app does, and the child's close logs a
//          few lines and exits at once, as the server's close may.
import { fork } from "node:child_process";
import { appendFileSync } from "node:fs";

const [role, record = "", ...options] = process.argv.slice(2);
const runUntilStopped = () => setInterval(() => undefined, 60_000);

if (role === "parent") {
  const { MARINARA_STOP_WITH_PARENT: _inherited, ...env } = process.env;
  const piped = options.includes("piped");
  const child = fork(import.meta.filename, ["child", record, ...options], {
    env: options.includes("ask") ? { ...env, MARINARA_STOP_WITH_PARENT: "true" } : env,
    stdio: piped ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "inherit", "inherit", "ipc"],
    // As the desktop app does: Windows ends the children in a parent's job object together with the parent.
    detached: process.platform === "win32",
  });
  // Before readiness too, so the test can stop a child that never gets ready.
  process.stdout.write(`forked ${child.pid}\n`);
  child.stdout?.on("data", (chunk) => process.stdout.write(chunk));
  child.stderr?.on("data", (chunk) => process.stderr.write(chunk));
  child.once("message", () => {
    const ready = () => process.stdout.write(`child ${child.pid}\n`);
    if (options.includes("stop")) child.send({ type: "marinara:stop" }, ready);
    else ready();
  });
  runUntilStopped();
} else {
  const { createShutdownSignalController, installShutdownSignalHandlers } =
    await import("../../../packages/server/src/platform/shutdown-signals.js");
  const { logger } = await import("../../../packages/server/src/lib/logger.js");
  installShutdownSignalHandlers(
    createShutdownSignalController({
      onShutdown: (signal) => {
        appendFileSync(record, `${signal}\n`, "utf8");
        if (options.includes("piped")) {
          for (const step of ["saves written", "server closed", "stopped"]) logger.info("[shutdown] %s", step);
          process.exit(0);
        }
        // The close takes a while, so the channel can close during it.
        setTimeout(() => process.exit(0), 2_000);
      },
    }),
  );
  process.on("disconnect", () => appendFileSync(record, "disconnected\n", "utf8"));
  process.send?.({ type: "marinara:ready" });
  runUntilStopped();
}
