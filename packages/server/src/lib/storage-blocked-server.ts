// ──────────────────────────────────────────────
// Storage blocked: explain instead of exiting
//
// When this build cannot open the data directory (newer storage format, or no
// room to migrate), the server used to log one line and exit. The browser then
// showed nothing, the Android app kept spinning, and a container restarted in a
// loop. Instead the server answers every request with the reason, on the port
// the user already opens, and never touches storage.
// ──────────────────────────────────────────────
import { createServer as createHttpServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { createServer as createHttpsServer } from "node:https";
import { StorageFormatTooNewError } from "../db/file-backed-store.js";
import { StorageMigrationSpaceError } from "../db/migration-free-space.js";

export type StorageBlockedReason =
  | { error: "storage-format-too-new"; message: string; dataFormat: number; buildFormat: number }
  | { error: "storage-migration-no-space"; message: string; freeBytes: number; requiredBytes: number };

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
  return null;
}

const TITLES: Record<StorageBlockedReason["error"], string> = {
  "storage-format-too-new": "Your data is newer than this version of Marinara Engine",
  "storage-migration-no-space": "Not enough free space to update your data",
};

const NEXT_STEPS: Record<StorageBlockedReason["error"], string[]> = {
  "storage-format-too-new": [
    "Update Marinara Engine to the newest version. On Android, install the newest APK.",
    "Or restore the backup you made before updating, if you meant to go back to this version.",
    "Your data was not changed.",
  ],
  "storage-migration-no-space": [
    "Free up space on this device, then start Marinara Engine again.",
    "Your data was not changed.",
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
<style>
body{margin:0;padding:24px 16px;font:16px/1.5 system-ui,sans-serif;background:#1d1a1c;color:#eee}
main{max-width:640px;margin:0 auto}
h1{font-size:1.3rem;line-height:1.3}
p.detail{color:#bbb;font-size:.9rem}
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
