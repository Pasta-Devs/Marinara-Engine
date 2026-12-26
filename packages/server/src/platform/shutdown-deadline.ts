import { logger } from "../lib/logger.js";
import {
  SHUTDOWN_CONNECTION_DEADLINE_MS,
  SHUTDOWN_FORCE_EXIT_DEADLINE_MS,
  STORE_CLOSE_RESERVE_MS,
} from "../lib/shutdown-steps.js";
import { noteSessionExitKind } from "./session-postmortem.js";

/**
 * #5838 field finding: a SteamOS box's earlyoom sent SIGTERM and our graceful
 * shutdown took 39 seconds, because shutdown() awaits app.close() without any
 * bound and Fastify's close waits for open connections - a phone browser
 * holding an SSE stream is enough. earlyoom gives roughly 10 seconds before
 * treating the stop as failed; Docker and systemd have their own stop
 * timeouts. Past any of them, an orderly stop becomes a SIGKILL that drops
 * the store's debounced writes.
 *
 * Two stages, mirroring the pattern admin.routes.ts already used for its
 * restart: first sever open connections so close() can proceed to the onClose
 * flush (the gentle remedy for the observed hang), then - only if close is
 * still stuck, e.g. inside the flush itself - exit outright, because whatever
 * has not finished by then is exactly what the supervisor was about to
 * SIGKILL anyway, except we leave on our own terms with the session exit
 * stamp already recorded. The two deadlines live in lib/shutdown-steps.ts, which the phone build loads too (#11270).
 */
export { SHUTDOWN_CONNECTION_DEADLINE_MS, SHUTDOWN_FORCE_EXIT_DEADLINE_MS };

export interface ShutdownDeadlineOptions {
  connectionDeadlineMs?: number;
  forceExitDeadlineMs?: number;
  /**
   * How long past forceExitDeadlineMs a process that stood still past both deadlines may still finish its close. Only a
   * deadline pair with that much time left before the process is ended from outside can give any.
   */
  stalledGraceMs?: number;
  /** Managed restarts signal the owning launcher only after this process exits. */
  exitCode?: number;
}

export function armShutdownDeadline(
  app: { server: { closeAllConnections(): void } },
  context: string,
  options: ShutdownDeadlineOptions = {},
): void {
  const connectionDeadlineMs = options.connectionDeadlineMs ?? SHUTDOWN_CONNECTION_DEADLINE_MS;
  const forceExitDeadlineMs = options.forceExitDeadlineMs ?? SHUTDOWN_FORCE_EXIT_DEADLINE_MS;
  const armedAt = performance.now();
  // By default 9.5 s after the stop: of a supervisor's 10 s, the log's last lines may take the rest (LOG_EXIT_FLUSH_MS).
  const lastExitAt = armedAt + forceExitDeadlineMs + (options.stalledGraceMs ?? STORE_CLOSE_RESERVE_MS);
  let severedAt = -Infinity;

  const connectionTimer = setTimeout(() => {
    severedAt = performance.now();
    logger.warn(
      "Graceful shutdown (%s) still waiting after %d ms; severing open connections so the close can finish",
      context,
      connectionDeadlineMs,
    );
    try {
      app.server.closeAllConnections();
    } catch (err) {
      logger.warn(err, "Could not sever open connections during shutdown");
    }
  }, connectionDeadlineMs);

  const forceExit = () => {
    logger.warn(
      "Graceful shutdown (%s) exceeded %d ms; forcing exit now, before a supervisor escalates to SIGKILL",
      context,
      forceExitDeadlineMs,
    );
    // Exit 0 for a normal stop, or the owning launcher's managed restart code.
    // The postmortem stamp, however, must NOT read "clean":
    // a close cut short here may have truncated the store flush, and a user
    // pasting Support Diagnostics after losing a message needs the record to
    // say the shutdown was forced - not to alibi it. Last-write-wins, so a
    // forced update-restart is stamped forced too, which is the truth that
    // matters for triage. The process "exit" hook writes the stamp.
    noteSessionExitKind("forced");
    process.exit(options.exitCode ?? 0);
  };
  // This timer is deliberately REFERENCED - no handle kept, no unref
  // (#5863): a pending await app.close() does not keep the event
  // loop alive, so a never-settling onClose hook that has already released
  // its handles would otherwise let Node exit naturally before this fires -
  // recording a "clean" exit for a close that may have skipped the flush,
  // the exact lie the "forced" stamp exists to prevent. Successful shutdowns
  // are unaffected: every caller ends with an explicit process.exit right
  // after close, which preempts this timer.
  setTimeout(() => {
    // A process that stood still past both deadlines (#11765: a machine short of memory, a suspended one) runs both
    // timers in one turn: connections cut and the exit forced a moment later, with the saves still in memory. When the
    // close has had less than half of its time after the cut, it gets the grace, as long as that is not over as well. A
    // close that finishes exits by itself, in a few milliseconds.
    const now = performance.now();
    if (now >= lastExitAt || now - severedAt >= (forceExitDeadlineMs - connectionDeadlineMs) / 2) forceExit();
    else setTimeout(forceExit, lastExitAt - now);
  }, forceExitDeadlineMs);

  // The connection watchdog is advisory: if the loop empties there are no
  // connections left to sever, so it must never hold the process open.
  connectionTimer.unref();
}
