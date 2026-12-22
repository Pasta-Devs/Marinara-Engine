// The checkout's commit, for the docs packs' build key (services/docs/docs-pack.service.ts). It runs git, so it is kept
// out of docs-files.ts, whose file work the phone build runs unchanged.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { getMonorepoRoot } from "../config/runtime-config.js";
import { getHostCapabilities } from "./host.js";

const execFileAsync = promisify(execFile);

/** The checkout's commit as `git rev-parse HEAD` prints it. Throws when git or the checkout is missing. */
export async function monorepoGitHead(): Promise<string> {
  if (!getHostCapabilities().sourceCheckout) throw new Error("This install is not a source checkout");
  const { stdout } = await execFileAsync("git", ["rev-parse", "HEAD"], {
    cwd: getMonorepoRoot(),
    timeout: 5_000,
  });
  return stdout;
}
