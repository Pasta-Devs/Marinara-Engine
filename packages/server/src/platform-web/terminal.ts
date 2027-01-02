// platform/terminal.ts for the phone build (#11270). A web view has no terminal: standard output is no TTY, and a
// write to it goes nowhere and never fails, as on a computer whose output goes to /dev/null. lib/logger.ts then never
// watches for a closed terminal. A web view has no process that exits either, so it never asks for the last lines.
import type * as Platform from "../platform/terminal.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./terminal.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const isStdoutTerminal: typeof Platform.isStdoutTerminal = () => false;
export const probeStdoutWrite: typeof Platform.probeStdoutWrite = () => {};
export const isStdoutNonBlocking: typeof Platform.isStdoutNonBlocking = () => false;
export const writeStdoutNow: typeof Platform.writeStdoutNow = (bytes) => bytes.subarray(bytes.length);
export const writeStdoutUntil: typeof Platform.writeStdoutUntil = () => true;
export const awaitThreadPool: typeof Platform.awaitThreadPool = () => {};
