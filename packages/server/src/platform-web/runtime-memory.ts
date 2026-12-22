// platform/runtime-memory.ts for the phone build (#11270). A web view does not tell a page how much memory it uses,
// so there is no snapshot to give and no heap to watch.
import type * as Platform from "../platform/runtime-memory.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./runtime-memory.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/** The snapshot's numbers have no "not known" value, so this refuses rather than make them up. */
export const getRuntimeMemorySnapshot: typeof Platform.getRuntimeMemorySnapshot = () =>
  refuse("Reading the server's memory use");

/** index.ts starts the monitor at start-up. There is nothing to read, so it starts nothing and stops nothing. */
export const startRuntimeMemoryMonitor: typeof Platform.startRuntimeMemoryMonitor = () => () => {};
