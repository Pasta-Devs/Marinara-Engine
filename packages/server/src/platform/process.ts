import { execFileSync } from "node:child_process";
import { readdirSync, realpathSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join } from "node:path";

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

export interface NodeProgram {
  /** The program, with links resolved, so an OS sandbox profile can name the real file. */
  executable: string;
  /** What the child's environment needs on top of the caller's own entries. */
  env: Readonly<Record<string, string>>;
  /** Whether the server runs on Electron's Node (the desktop app). */
  electron: boolean;
}

/**
 * How this server starts a Node program of its own (#11270). The desktop app runs the server on Electron's Node, where
 * process.execPath is the Electron app: it runs a script as Node only while ELECTRON_RUN_AS_NODE is set, and without
 * it starts a second copy of the window app. Every child that runs process.execPath as Node starts from here, so an
 * allowlisted or cleaned environment cannot drop the variable.
 */
export function nodeProgram(): NodeProgram {
  const electron = typeof process.versions.electron === "string";
  return {
    executable: realpathSync(process.execPath),
    env: electron ? { ELECTRON_RUN_AS_NODE: "1" } : {},
    electron,
  };
}

/**
 * What the program reads to start, for an OS sandbox that grants nothing else. `files` are files and folders below
 * `root`. Node gets its install folder, as the sandboxes always gave it. Electron's program gets only what it loads:
 * on macOS the program file and the frameworks in Contents/Frameworks, elsewhere the files beside the program (its
 * libraries, ICU data and V8 snapshots). Neither gets the app's resources folder, which holds the Engine, nor
 * Electron's helper apps or locales.
 */
export function nodeProgramFiles(program: NodeProgram): { root: string; files: string[] } {
  const { executable } = program;
  if (!program.electron) {
    const root = dirname(dirname(executable));
    return { root, files: [root] };
  }
  if (process.platform === "darwin") {
    const root = dirname(dirname(executable));
    const frameworks = join(root, "Frameworks");
    const linked = readdirSync(frameworks).filter((name) => name.endsWith(".framework"));
    return { root, files: [executable, ...linked.map((name) => join(frameworks, name))] };
  }
  const root = dirname(executable);
  const besideIt = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isFile());
  return { root, files: besideIt.map((entry) => join(root, entry.name)) };
}
