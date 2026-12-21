// platform/terminal.ts for the phone build (#11270). A web view has no terminal: standard output is no TTY, and a
// write to it goes nowhere and never fails, as on a computer whose output goes to /dev/null. lib/logger.ts then never
// watches for a closed terminal.
import type * as Platform from "../platform/terminal.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./terminal.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const isStdoutTerminal: typeof Platform.isStdoutTerminal = () => false;
export const probeStdoutWrite: typeof Platform.probeStdoutWrite = () => {};
