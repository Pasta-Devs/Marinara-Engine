import { logger } from "../lib/logger.js";
import { noteSessionExitKind } from "./session-postmortem.js";
import type { ShutdownDeadlineOptions } from "./shutdown-deadline.js";
import { UNBOUNDED_RUNTIME_STOP_BUDGET_MS } from "../lib/shutdown-steps.js";
import { DATA_DIR } from "../utils/data-dir.js";
import { realPathSync } from "./files.js";
import {
  getEnvFilePath,
  getShutdownRuntimeStopBudgetMs,
  isPackagedDesktopApp,
  isShutdownForceExitOnRepeatEnabled,
  isShutdownWindowsConsoleSignalsEnabled,
  isStopWithParentEnabled,
} from "../config/runtime-config.js";

/**
 * Which stop requests reach the graceful shutdown path. By default these are
 * exactly the signals index.ts always handled: SIGINT and SIGTERM everywhere,
 * plus SIGHUP off Windows.
 *
 * Opt-in (SHUTDOWN_WINDOWS_CONSOLE_SIGNALS): Windows maps console events onto
 * Node signals: Ctrl+C is SIGINT, Ctrl+Break is SIGBREAK and closing the
 * console window is SIGHUP. Without a listener the default action for SIGBREAK
 * and SIGHUP terminates the process at once, which drops the file store's
 * debounced writes. With the setting on, both start the graceful shutdown.
 */
export function shutdownSignalsFor(
  platform: NodeJS.Platform = process.platform,
  windowsConsoleSignals: boolean = isShutdownWindowsConsoleSignalsEnabled(),
): NodeJS.Signals[] {
  if (platform !== "win32") return ["SIGINT", "SIGTERM", "SIGHUP"];
  return windowsConsoleSignals ? ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"] : ["SIGINT", "SIGTERM"];
}

/**
 * Windows gives a process roughly five seconds after a console close before it
 * is terminated regardless of handlers, so that stop gets a tighter deadline:
 * sever connections quickly, give the runtime stops a shorter budget, and
 * leave the rest of the window (STORE_CLOSE_RESERVE_MS or more) to the store
 * close and its final flush. Every other stop keeps the #5838 deadlines.
 * No grace for a process that stood still: the last second is the log's and
 * the session stamp's (LOG_EXIT_FLUSH_MS in lib/logger.ts).
 */
export const WINDOWS_CONSOLE_CLOSE_DEADLINES: Required<
  Pick<ShutdownDeadlineOptions, "connectionDeadlineMs" | "forceExitDeadlineMs" | "stalledGraceMs">
> = {
  connectionDeadlineMs: 1_000,
  forceExitDeadlineMs: 4_000,
  stalledGraceMs: 0,
};
export const WINDOWS_CONSOLE_CLOSE_RUNTIME_STOP_BUDGET_MS = 1_000;

function isWindowsConsoleClose(signal: NodeJS.Signals, platform: NodeJS.Platform): boolean {
  return platform === "win32" && signal === "SIGHUP";
}

/** Options for armShutdownDeadline; empty (the defaults) for everything but a Windows console close. */
export function shutdownDeadlinesFor(
  signal: NodeJS.Signals,
  platform: NodeJS.Platform = process.platform,
): ShutdownDeadlineOptions {
  return isWindowsConsoleClose(signal, platform) ? { ...WINDOWS_CONSOLE_CLOSE_DEADLINES } : {};
}

/**
 * The runtime stop budget (see shutdown-steps.ts) for this stop. A Windows
 * console close (only handled with SHUTDOWN_WINDOWS_CONSOLE_SIGNALS on) gets
 * the short budget that fits its deadline. Every other stop uses
 * SHUTDOWN_RUNTIME_STOP_BUDGET_MS, and waits for every runtime as before when
 * that is unset.
 */
export function runtimeStopBudgetFor(
  signal: NodeJS.Signals,
  platform: NodeJS.Platform = process.platform,
  configuredBudgetMs: number = getShutdownRuntimeStopBudgetMs(),
): number {
  if (isWindowsConsoleClose(signal, platform)) return WINDOWS_CONSOLE_CLOSE_RUNTIME_STOP_BUDGET_MS;
  return configuredBudgetMs > 0 ? configuredBudgetMs : UNBOUNDED_RUNTIME_STOP_BUDGET_MS;
}

/**
 * Only a keypress (Ctrl+C is SIGINT, Ctrl+Break is SIGBREAK) is a person
 * asking to stop now. A later SIGHUP (the terminal tab closing after Ctrl+C)
 * or a supervisor repeating SIGTERM must not cut the close short before the
 * store flush and the writer lease release, so those repeats stay ignored.
 */
export const FORCE_EXIT_SIGNALS: ReadonlySet<NodeJS.Signals> = new Set(["SIGINT", "SIGBREAK"]);

/**
 * A repeated stop request only counts as "stop now" once this long has passed
 * since the first one. A single Ctrl+C commonly arrives twice (the terminal
 * signals the whole process group and the launcher forwards it as well), and
 * that duplicate must never cut off the flush.
 */
export const REPEATED_SIGNAL_GRACE_MS = 1_500;

export interface ShutdownSignalControllerOptions {
  /** Starts the graceful shutdown. Called once, for the first signal. */
  onShutdown(signal: NodeJS.Signals): void;
  /**
   * True when a close is already running that did not come from a signal.
   * The first signal then counts as a duplicate instead of starting a second
   * close; a later keypress can still force the exit.
   */
  alreadyStopping?(): boolean;
  /**
   * Whether a deliberate repeat keypress may force the exit. Defaults to the
   * SHUTDOWN_FORCE_EXIT_ON_REPEAT setting (off): every repeat is ignored and
   * the #5838 deadline bounds the close, as before.
   */
  forceExitOnRepeat?: boolean;
  /** Ends the process immediately. Defaults to process.exit(130). */
  forceExit?(signal: NodeJS.Signals): void;
  now?(): number;
  repeatGraceMs?: number;
}

export interface ShutdownSignalController {
  handle(signal: NodeJS.Signals): "shutdown" | "duplicate" | "forced";
  readonly shuttingDown: boolean;
}

/**
 * First signal: graceful shutdown (bounded by armShutdownDeadline). By
 * default every repeat is ignored, as before. With forceExitOnRepeat on, a
 * keypress repeat (SIGINT or SIGBREAK) after the grace window is a deliberate
 * second request from the user and forces the exit instead of making them
 * wait out the deadline; repeats inside the grace window (duplicate delivery)
 * and repeated SIGHUP and SIGTERM are still ignored.
 */
export function createShutdownSignalController(options: ShutdownSignalControllerOptions): ShutdownSignalController {
  const now = options.now ?? Date.now;
  const repeatGraceMs = options.repeatGraceMs ?? REPEATED_SIGNAL_GRACE_MS;
  const forceExitOnRepeat = options.forceExitOnRepeat ?? isShutdownForceExitOnRepeatEnabled();
  const forceExit =
    options.forceExit ??
    (() => {
      process.exit(130);
    });
  let firstSignalAt: number | null = null;
  let forced = false;

  return {
    get shuttingDown() {
      return firstSignalAt !== null;
    },
    handle(signal) {
      if (firstSignalAt === null) {
        firstSignalAt = now();
        if (options.alreadyStopping?.()) {
          logger.warn("Received %s while shutdown is already in progress", signal);
          return "duplicate";
        }
        options.onShutdown(signal);
        return "shutdown";
      }
      const elapsed = now() - firstSignalAt;
      if (!forceExitOnRepeat || forced || elapsed < repeatGraceMs || !FORCE_EXIT_SIGNALS.has(signal)) {
        logger.warn("Received %s while shutdown is already in progress", signal);
        return "duplicate";
      }
      forced = true;
      logger.warn(
        "Received %s again %d ms into shutdown; forcing exit now. Writes not yet flushed may be lost.",
        signal,
        elapsed,
      );
      noteSessionExitKind("forced");
      forceExit(signal);
      return "forced";
    },
  };
}

/**
 * A parent process that started this server with an IPC channel stops it with { type: "marinara:stop" }, the way
 * SIGTERM does. Windows has no signal a parent can send a child that has no console: kill() there ends the process
 * at once and drops the store's pending saves. The desktop app's server has no console.
 *
 * The channel also closes when the parent exits, crashed or killed too, and nothing else tells the server. When the
 * parent set MARINARA_STOP_WITH_PARENT=true in the server's environment, as the desktop app does, parentGone (stop by
 * default) runs then. It runs at once when the channel had already closed, because the parent went while the server
 * started. Other parents (the launchers, test harnesses, a process manager) leave it unset, and the server keeps
 * running when their channel closes.
 * Returns the listeners' removal.
 */
export function onStopMessage(stop: () => void, parentGone: () => void = stop): () => void {
  const listener = (message: unknown) => {
    if ((message as { type?: unknown } | null)?.type === "marinara:stop") stop();
  };
  process.on("message", listener);
  // process.send exists only in a process started with a channel, and stays after the channel closes.
  if (isStopWithParentEnabled() && process.send) {
    if (process.connected) process.once("disconnect", parentGone);
    else parentGone();
  }
  return () => {
    process.off("message", listener);
    process.off("disconnect", parentGone);
  };
}

/**
 * The other way on that channel: the folders this server opened, which its ready message tells the packaged desktop app.
 * The app refuses an update that would delete one of them (updateRefusal in desktop/main.mjs), and its own reading of
 * the .env can differ from what the server read. Any other parent's ready message stays without them, and no route has
 * them. `storageDir` is the store's folder as it was opened.
 */
export function openedFolders(storageDir: string) {
  if (!isPackagedDesktopApp()) return {};
  const real = (path: string) => {
    try {
      return realPathSync(path);
    } catch {
      // Not there, as a .env that could not be made: the app resolves the links above it.
      return path;
    }
  };
  return { folders: { dataDir: real(DATA_DIR), storageDir: real(storageDir), envFile: real(getEnvFilePath()) } };
}

export function installShutdownSignalHandlers(
  controller: ShutdownSignalController,
  platform: NodeJS.Platform = process.platform,
): () => void {
  const installed: Array<[NodeJS.Signals, () => void]> = [];
  for (const signal of shutdownSignalsFor(platform)) {
    const listener = () => {
      controller.handle(signal);
    };
    process.on(signal, listener);
    installed.push([signal, listener]);
  }
  const removeStopMessage = onStopMessage(
    () => {
      controller.handle("SIGTERM");
    },
    () => {
      // The parent asked for the stop before it went (the desktop app's quit on Linux sends SIGTERM and exits), so
      // the close is already running.
      if (controller.shuttingDown) return;
      logger.warn("[shutdown] The process that started this server is gone; shutting down");
      controller.handle("SIGTERM");
    },
  );
  return () => {
    for (const [signal, listener] of installed) process.off(signal, listener);
    removeStopMessage();
  };
}
