// The terminal the server's standard output may be attached to (#10605). lib/logger.ts decides what a closed
// terminal means for its log streams.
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
