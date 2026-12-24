// A process that stands in for the server, for checks that kill a server and look at what it had started.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import type { Readable } from "node:stream";
import { pathToFileURL } from "node:url";

const SERVER_PACKAGE = resolve(import.meta.dirname, "..", "..", "..", "packages", "server");

/** The address of one of the server's source files, for an import in a stand-in's source. */
export const serverModule = (path: string) => pathToFileURL(join(SERVER_PACKAGE, "src", path)).href;

/**
 * Runs `source`, an ES module, in a process of its own that lives until `kill`, which ends it with SIGKILL and waits
 * until it is gone. The process is ended however `use` goes. What `source` started is the caller's to end.
 */
export async function withStandInServer(
  source: string,
  use: (server: { stdout: Readable; closed: Promise<void>; kill: () => Promise<void> }) => Promise<void>,
) {
  const tsx = createRequire(join(SERVER_PACKAGE, "package.json")).resolve("tsx/esm");
  const server = spawn(process.execPath, ["--import", pathToFileURL(tsx).href, "--input-type=module", "-"], {
    stdio: ["pipe", "pipe", "inherit"],
  });
  const closed = new Promise<void>((resolveClosed) => server.once("close", () => resolveClosed()));
  const kill = () => {
    server.kill("SIGKILL");
    return closed;
  };
  try {
    server.stdin.end(`${source}\nsetInterval(() => {}, 60_000);\n`);
    await use({ stdout: server.stdout, closed, kill });
  } finally {
    await kill();
  }
}
