// platform/server-restart.ts for the phone build (#11270). Nothing on a phone starts the server again after it exits,
// so the answer is the one an unmanaged server gives: no restart exit code, and Settings disables Restart Server.
import type * as Platform from "../platform/server-restart.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./server-restart.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Restarting the server";

/** index.ts hands in its shutdown at start-up; with no restart exit code it is never used, so it is not kept. */
export const setRestartHandler: typeof Platform.setRestartHandler = () => {};
export const restartExitCode: typeof Platform.restartExitCode = () => null;
export const isRestartPending: typeof Platform.isRestartPending = () => false;
export const scheduleRestart: typeof Platform.scheduleRestart = () => refuse(FEATURE);
