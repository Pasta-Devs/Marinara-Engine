// platform/session-postmortem.ts for the phone build (#11270). The heartbeat that tells the next start how the last
// one ended is for a server process the system can kill from outside. The app has no such process, so there is no
// heartbeat and every answer about an earlier session is "unknown".
import type * as Platform from "../platform/session-postmortem.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./session-postmortem.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The session heartbeat";
const NO_HEARTBEAT = { status: "unknown", reason: "this device keeps no session heartbeat" } as const;

export const HEARTBEAT_INTERVAL_MS = 30_000;

/** The snapshot's numbers have no "not known" value, so this refuses rather than make them up. */
export const heartbeatMemorySnapshot: typeof Platform.heartbeatMemorySnapshot = () => refuse(FEATURE);
/** Null where the system gives no boot id, as on every system but Linux and Android. */
export const readBootId: typeof Platform.readBootId = () => null;
/** A web view cannot ask whether another process runs, and "no" would declare it dead, so this refuses. */
export const processIsAlive: typeof Platform.processIsAlive = () => refuse(FEATURE);
// The heartbeat's own parsing. Only the heartbeat and its regression use it, so it is not repeated here.
export const isValidHeartbeat: typeof Platform.isValidHeartbeat = (_value): _value is Platform.SessionHeartbeat =>
  refuse(FEATURE);
export const classifyPreviousSession: typeof Platform.classifyPreviousSession = () => refuse(FEATURE);
export const readUncleanExitHistory: typeof Platform.readUncleanExitHistory = () => refuse(FEATURE);

// index.ts calls these at start-up and on the way out, and updates.routes.ts before an update restarts the server.
// With no heartbeat there is nothing to read, stamp or start.
export const noteSessionExitKind: typeof Platform.noteSessionExitKind = () => {};
export const finalizeSessionExit: typeof Platform.finalizeSessionExit = () => {};
export const startSessionPostmortem: typeof Platform.startSessionPostmortem = () => NO_HEARTBEAT;

export const getPreviousSessionStatus: typeof Platform.getPreviousSessionStatus = () => NO_HEARTBEAT;
export const getUncleanExitHistory: typeof Platform.getUncleanExitHistory = () => [];
