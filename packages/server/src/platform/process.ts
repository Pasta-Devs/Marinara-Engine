import { execFileSync } from "node:child_process";
import { createServer } from "node:net";

/** A free port on 127.0.0.1 for a child server, found by listening on port 0 and closing again. */
export function allocateLoopbackPort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close(() => reject(new Error("Failed to allocate a localhost port")));
        return;
      }
      const port = address.port;
      server.close((error) => (error ? reject(error) : resolvePort(port)));
    });
  });
}

/** What `git <args>` prints when run in `cwd`. Throws when git is missing or fails; its error output is dropped. */
export function gitOutputSync(args: string[], cwd: string): string {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
}
