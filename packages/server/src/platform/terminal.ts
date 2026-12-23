// The server's standard output, and the terminal it may be attached to (#10605). lib/logger.ts decides what a closed
// terminal means for its log streams, and how long the last log lines may take at exit.
import { randomFill } from "node:crypto";
import { writeSync } from "node:fs";
import { isatty } from "node:tty";

export function isStdoutTerminal(): boolean {
  return isatty(1);
}

/**
 * Writes one ignorable NUL byte to standard output and throws when that fails. macOS can still report isatty(1) after
 * hangup, and zero-byte writes need not probe a PTY, so this exercises the actual descriptor.
 */
export function probeStdoutWrite(): void {
  writeSync(1, "\0");
}

const nothing = new Int32Array(new SharedArrayBuffer(4));
/** Blocks this thread for up to `ms`, without the event loop, which has stopped when a process exits. */
function pause(ms: number, deadline: number): void {
  Atomics.wait(nothing, 0, 0, Math.min(ms, Math.max(0, deadline - performance.now())));
}

/**
 * Writes `chunk` to standard output now, on this thread, for a process that is exiting: a full pipe is tried again until
 * `deadline` (on performance.now()'s clock), and an output that fails for good is given up at once. Returns whether all
 * of it was written.
 *
 * Node sets a pipe or terminal on standard output to non-blocking on macOS and Linux, so no single write waits there. On
 * Windows a write to a full pipe that is still held open waits for its reader, and nothing here can end that wait.
 */
export function writeStdoutUntil(chunk: string | Uint8Array, deadline: number): boolean {
  let rest = typeof chunk === "string" ? Buffer.from(chunk) : chunk;
  while (rest.length > 0) {
    if (performance.now() >= deadline) return false;
    try {
      rest = rest.subarray(writeSync(1, rest));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "EAGAIN" && code !== "EBUSY") return false;
      pause(10, deadline);
    }
  }
  return true;
}

/**
 * Waits until Node's thread pool has got past the work it holds now, an asynchronous write to standard output among it,
 * or until `deadline`. No callback can tell a process that is exiting, but the pool takes its work in order: once it has
 * filled this buffer, which another thread can watch, it took everything asked for earlier before that.
 */
export function awaitThreadPool(deadline: number): void {
  // ponytail: with several threads, an earlier write may in theory still be running when the buffer is full. Filling
  // 64 KiB takes far longer than one write that cannot wait, so a thread would have to be paused exactly between the
  // two. Upgrade path: none in Node, which cannot be asked about one file operation while the event loop stands still.
  const filled = new Int32Array(16 * 1024);
  randomFill(filled, () => undefined);
  while (Atomics.load(filled, filled.length - 1) === 0 && performance.now() < deadline) pause(0.1, deadline);
}
