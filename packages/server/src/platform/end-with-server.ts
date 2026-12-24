import { spawn, type ChildProcess } from "node:child_process";
import { logger } from "../lib/logger.js";

/** Whether any process of the group is left. The system keeps a group's number from new processes while one is. */
function groupRuns(leader: number) {
  try {
    process.kill(-leader, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ends `child` when this server is gone, as bubblewrap's --die-with-parent does on Linux (#11478, #11484). With `group`,
 * it ends the whole process group that `child` leads, so the child must have been started with `detached`.
 *
 * macOS has no such option, and a sandboxed process cannot be trusted with the check: extension code can clear its
 * timers, change its `process` object, or loop without ever giving a timer a turn. So a shell outside the sandbox waits
 * on a pipe that only this process holds. The system closes the pipe however the server ends. Until then the shell
 * sleeps in one read. It is detached so that Ctrl+C in a terminal does not end it first.
 *
 * The shell knows only a number, and the system may give that number to a new process once nothing here uses it. So the
 * shell goes as soon as nothing is left for it to end: with the child, or, for a group, with the child if nothing it
 * started is still there. A job left in the background keeps the shell until the caller has ended the group and calls
 * the function this returns.
 *
 * `warning` is logged when the shell cannot be started. The child then runs without it.
 */
export function endWithServer(child: ChildProcess, warning: string, { group = false } = {}): () => void {
  const { pid } = child;
  if (pid === undefined) return () => {};
  const warn = (error: unknown) => logger.warn(error, warning);
  let guard: ChildProcess;
  try {
    guard = spawn("/bin/sh", ["-c", 'read -r _; kill -KILL "$1"', "sh", String(group ? -pid : pid)], {
      detached: true,
      stdio: ["pipe", "ignore", "ignore"],
    });
  } catch (error) {
    // Most failures arrive as an event, but some throw (out of memory). The child already runs, and its caller has to
    // get it, or nothing would end it.
    warn(error);
    return () => {};
  }
  guard.once("error", warn);
  guard.unref();
  const stop = () => void guard.kill("SIGKILL");
  child.once("exit", () => {
    if (!group || !groupRuns(pid)) stop();
  });
  return stop;
}
