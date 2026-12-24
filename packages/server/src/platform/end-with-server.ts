import { spawn, type ChildProcess } from "node:child_process";
import { logger } from "../lib/logger.js";

const END_PROCESS = 'kill -KILL "$1"';
// macOS does not signal a process that is being forked while a group kill runs, so the kill is repeated until nothing
// is left to take it. The limit is for a process that the system cannot end.
const END_GROUP = 'n=0; while kill -KILL "$1" && [ $n -lt 100 ]; do n=$((n+1)); /bin/sleep 0.01; done';

function groupRuns(leader: number) {
  try {
    process.kill(-leader, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ends `child` when this server is gone, as bubblewrap's --die-with-parent does on Linux (#11478, #11484). With `group`
 * it ends every process in the group that `child` leads, so `child` must have been started with `detached`.
 *
 * macOS has no such option, and a sandboxed process cannot be trusted with the check: extension code can clear its
 * timers, change its `process` object, or loop without ever giving a timer a turn. So a shell outside the sandbox waits
 * on a pipe that only this process holds. The system closes the pipe however the server ends. Until then the shell
 * sleeps in one read. It is detached so that Ctrl+C in a terminal does not end it first.
 *
 * The shell knows only a number, which the system can give to a new process once nothing uses it. A process keeps its
 * number until this server has seen it exit, and a group keeps its number while any process is in it. So the shell ends
 * when `child` exits, unless `child` leaves a background job in its group. Then the caller ends the group and calls the
 * function this returns, which ends the shell.
 *
 * `warning` is logged when the shell cannot be started. `child` then runs on without it.
 */
export function endWithServer(child: ChildProcess, warning: string, { group = false } = {}): () => void {
  const { pid } = child;
  if (pid === undefined) return () => {};
  const warn = (error: unknown) => logger.warn(error, warning);
  let guard: ChildProcess;
  try {
    guard = spawn(
      "/bin/sh",
      ["-c", `read -r _; ${group ? END_GROUP : END_PROCESS}`, "sh", String(group ? -pid : pid)],
      { detached: true, stdio: ["pipe", "ignore", "ignore"] },
    );
  } catch (error) {
    // Most failures arrive as an event, but some throw (out of memory). `child` already runs, so the caller must still
    // get it: nothing else would end it.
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
