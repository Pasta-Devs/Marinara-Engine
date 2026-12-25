// Storage blocked: explain instead of exiting
//
// When this build cannot open the data directory (newer storage format, or no
// room to migrate), the server used to log one line and exit. The browser then
// showed nothing, the Android app kept spinning, and a container restarted in a
// loop. Instead the server answers every request with the reason, on the port
// the user already opens, and never touches storage.
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { getFileStorageDir, getHost, getPort } from "../config/runtime-config.js";
import { StorageFormatTooNewError } from "../db/file-backed-store.js";
import { logger } from "../lib/logger.js";
import { STANDALONE_PAGE_THEME } from "../lib/standalone-page-theme.js";
import { StorageMigrationSpaceError } from "../db/migration-free-space.js";
import { StorageMigrationCollisionError } from "../db/persona-library-migration.js";
import { onStopMessage, openedFolders } from "./shutdown-signals.js";

/** On Termux, how long the blocked server waits without a request before it exits. */
const STORAGE_BLOCKED_TERMUX_IDLE_MS = 15 * 60 * 1000;

export type StorageBlockedReason =
  | { error: "storage-format-too-new"; message: string; dataFormat: number; buildFormat: number }
  | { error: "storage-migration-no-space"; message: string; freeBytes: number; requiredBytes: number }
  | {
      error: "storage-migration-id-collision";
      message: string;
      table: string;
      id: string;
      personaName: string;
      characterName: string;
    };

function findError<T>(error: unknown, type: new (...args: never[]) => T): T | null {
  if (error instanceof type) return error;
  // Storage init wraps its own failure with a writer-lease cleanup failure.
  if (error instanceof AggregateError) {
    for (const inner of error.errors) {
      const found = findError(inner, type);
      if (found) return found;
    }
  }
  return null;
}

/** The reason to serve for a startup failure, or null when the failure is something else. */
export function storageBlockedReason(error: unknown): StorageBlockedReason | null {
  const tooNew = findError(error, StorageFormatTooNewError);
  if (tooNew) {
    return {
      error: "storage-format-too-new",
      message: tooNew.message,
      dataFormat: tooNew.onDiskVersion,
      buildFormat: tooNew.supportedVersion,
    };
  }
  const noSpace = findError(error, StorageMigrationSpaceError);
  if (noSpace) {
    return {
      error: "storage-migration-no-space",
      message: noSpace.message,
      freeBytes: noSpace.freeBytes,
      requiredBytes: noSpace.requiredBytes,
    };
  }
  const collision = findError(error, StorageMigrationCollisionError);
  if (collision) {
    return {
      error: "storage-migration-id-collision",
      message: collision.message,
      table: collision.table,
      id: collision.id,
      personaName: collision.incomingName,
      characterName: collision.existingName,
    };
  }
  return null;
}

const TITLES: Record<StorageBlockedReason["error"], string> = {
  "storage-format-too-new": "Your data is newer than this version of Marinara Engine",
  "storage-migration-no-space": "Not enough free space to update your data",
  "storage-migration-id-collision": "A persona and a character share an id",
};

const NEXT_STEPS: Record<StorageBlockedReason["error"], string[]> = {
  "storage-format-too-new": [
    "Update Marinara Engine to the newest version. On Android with Termux, install the newest APK, marinara-engine-android.apk.",
    "Or restore the backup you made before updating, if you meant to go back to this version.",
    "Then stop this server (close its window, or Ctrl+C in its terminal; on Android, exit the Marinara session in Termux) and start Marinara Engine again.",
    "Your data was not changed.",
  ],
  "storage-migration-no-space": [
    "Free up space on this device.",
    "Then stop this server (close its window, or Ctrl+C in its terminal; on Android, exit the Marinara session in Termux) and start Marinara Engine again.",
    "Your data is safe. The update picks up where it stopped.",
  ],
  "storage-migration-id-collision": [
    "This version files personas in the character library, and one persona has the same id as a character, so it can't move.",
    "Install the version of Marinara Engine you updated from again. Your data still opens there: nothing was changed.",
    "There, duplicate the persona or the character named below and delete the original (or delete one you no longer need).",
    "Then update again.",
  ],
};

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/gu, (char) => `&#${char.charCodeAt(0)};`);
}

/** The page a browser gets: plain HTML, no scripts, readable on a phone. */
export function storageBlockedPage(reason: StorageBlockedReason): string {
  const steps = NEXT_STEPS[reason.error].map((step) => `<li>${escapeHtml(step)}</li>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Marinara Engine can't open your data</title>
<style>${STANDALONE_PAGE_THEME}
body{margin:0;padding:24px 16px;font:16px/1.5 system-ui,sans-serif}
main{max-width:640px;margin:0 auto}
h1{font-size:1.3rem;line-height:1.3}
p.detail{color:var(--muted);font-size:.9rem}
</style>
</head>
<body>
<main>
<h1>${escapeHtml(TITLES[reason.error])}</h1>
<ul>${steps}</ul>
<p class="detail">${escapeHtml(reason.message)}</p>
</main>
</body>
</html>`;
}

function respond(reason: StorageBlockedReason) {
  return (request: IncomingMessage, response: ServerResponse) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("Retry-After", "30");
    const path = (request.url ?? "/").split("?")[0] ?? "/";
    if (path === "/api" || path.startsWith("/api/")) {
      response.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify(reason));
      return;
    }
    response.writeHead(503, { "Content-Type": "text/html; charset=utf-8" });
    response.end(request.method === "HEAD" ? undefined : storageBlockedPage(reason));
  };
}

/** A listener that answers every request with the reason; it never opens storage. */
export function createStorageBlockedServer(
  reason: StorageBlockedReason,
  tls?: { cert: Buffer; key: Buffer } | null,
): Server {
  const handler = respond(reason);
  return tls ? createHttpsServer(tls, handler) : createHttpServer(handler);
}

/**
 * This build can't open the data directory (newer storage format, or no room to migrate). Answer
 * every request with the reason instead of exiting, so the browser, the Android app and
 * `docker logs` all show it. Storage stays closed; a shutdown signal ends the process.
 */
export async function serveStorageBlocked(
  reason: StorageBlockedReason,
  tls: { cert: Buffer; key: Buffer } | null | undefined,
): Promise<void> {
  logger.error(
    { event: "startup.storage_blocked", reason: reason.error },
    "[startup] %s Serving this explanation instead of the app until Marinara Engine is updated or restarted.",
    reason.message,
  );
  const server = createStorageBlockedServer(reason, tls);
  const port = getPort();
  const host = getHost();
  try {
    await new Promise<void>((resolveListen, rejectListen) => {
      server.once("error", rejectListen);
      server.listen(port, host, () => {
        server.off("error", rejectListen);
        resolveListen();
      });
    });
  } catch (err) {
    logger.error(err, "[startup] Could not serve the storage explanation on port %d", port);
    process.exit(1);
  }
  logger.warn("[startup] Explaining the storage problem at %s://%s:%d", tls ? "https" : "http", host, port);
  const stop = () => {
    server.close();
    process.exit(1);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  onStopMessage(stop);
  // Termux holds an Android wake lock until the server exits, so an idle blocked server would keep
  // the phone awake. Exit once nobody has asked for the explanation for a while; the APK and the
  // browser already showed it.
  if (process.env.TERMUX_VERSION) {
    let idle: ReturnType<typeof setTimeout> | undefined;
    const armIdleExit = () => {
      if (idle) clearTimeout(idle);
      idle = setTimeout(() => {
        logger.warn(
          "[startup] No one asked for the storage explanation in 15 minutes; exiting to release the wake lock.",
        );
        stop();
      }, STORAGE_BLOCKED_TERMUX_IDLE_MS);
    };
    server.on("request", armIdleExit);
    armIdleExit();
  }
  // The launcher opens its browser on ready; here that shows the explanation. The desktop app reads `blocked` after it
  // moved the data folder, to go back to the old one. Nothing has reloaded the .env, so this is the store that did not open.
  if (process.connected) {
    const ready = { type: "marinara:ready", blocked: true, ...openedFolders(getFileStorageDir()) };
    process.send?.(ready, (error: Error | null) => {
      if (error) logger.warn(error, "[startup] Could not notify the launcher of readiness");
    });
  }
}
