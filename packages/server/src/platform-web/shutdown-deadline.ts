// platform/shutdown-deadline.ts for the phone build (#11270). The deadline ends a server process whose shutdown hangs,
// before a supervisor kills it. A phone app has no such process: the system pauses and ends the app, and the host
// flushes storage when it is paused. The deadlines come from lib/shutdown-steps.ts, as the platform module's do.
import type * as Platform from "../platform/shutdown-deadline.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./shutdown-deadline.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export { SHUTDOWN_CONNECTION_DEADLINE_MS, SHUTDOWN_FORCE_EXIT_DEADLINE_MS } from "../lib/shutdown-steps.js";

/**
 * routes/updates.routes.ts arms it before an update restarts the server, which a phone never reaches. There is no
 * connection to sever and no process to end, so it arms nothing.
 */
export const armShutdownDeadline: typeof Platform.armShutdownDeadline = () => {};
