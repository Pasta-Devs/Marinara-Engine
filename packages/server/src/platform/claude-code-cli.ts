// The Claude Agent SDK's package files, the Claude Code build it brings, and the version a Claude Code program reports
// (#10605). services/llm/providers/claude-subscription/installed-cli.ts decides which Claude Code build to use.
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { access } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { getDataDir } from "../utils/data-dir.js";
import { dataPath } from "./data-layout.js";

const SDK = "@anthropic-ai/claude-agent-sdk";

/** Where downloaded Claude Code builds live, one folder per platform package and version, beside the other runtimes. */
export const CLAUDE_CODE_DOWNLOADS = dataPath(getDataDir(), "sidecarRuntime", "claude-code");

/** A JSON file at the root of the installed @anthropic-ai/claude-agent-sdk package, parsed. Throws when unreadable. */
export function readAgentSdkPackageFile(file: "manifest.json" | "package.json"): unknown {
  const req = createRequire(import.meta.url);
  return JSON.parse(readFileSync(join(dirname(req.resolve(SDK)), file), "utf8"));
}

/** What `<path> --version` prints. Throws when the program is missing, fails or takes over 5 seconds. */
export async function readCommandVersionOutput(path: string): Promise<string> {
  await access(path);
  const { stdout } = await promisify(execFile)(path, ["--version"], {
    timeout: 5_000,
    killSignal: "SIGKILL",
    maxBuffer: 64 * 1024,
  });
  return stdout;
}

/** Claude Code's file name inside a platform package. */
export function claudeCodeProgramName(platform: string = process.platform): string {
  return platform === "win32" ? "claude.exe" : "claude";
}

let musl: boolean | undefined;

/** The SDK's platform packages for this system, in the order its sdk.mjs looks for them. */
export function claudeCodePlatformPackages(platform: string = process.platform, arch: string = process.arch): string[] {
  if (platform === "android") return [`${SDK}-linux-${arch}-android`];
  if (platform !== "linux") return [`${SDK}-${platform}-${arch}`];
  if (musl === undefined) {
    // Like the SDK: the musl build first when Node's report shows no glibc.
    const report = process.report?.getReport() as { header?: { glibcVersionRuntime?: string } } | undefined;
    musl = report != null && report.header?.glibcVersionRuntime === undefined;
  }
  const glibc = `${SDK}-linux-${arch}`;
  return musl ? [`${glibc}-musl`, glibc] : [glibc, `${glibc}-musl`];
}

/**
 * The Claude Code program in the SDK's own platform package, found the way the SDK finds it, or null when this install
 * does not carry one (the packaged desktop app, an install without optional dependencies, Android). Never throws.
 */
export function bundledClaudeCodeExecutable(sdkEntry?: string): string | null {
  try {
    const req = createRequire(sdkEntry ?? createRequire(import.meta.url).resolve(SDK));
    for (const name of claudeCodePlatformPackages()) {
      try {
        const program = req.resolve(`${name}/${claudeCodeProgramName()}`);
        if (existsSync(program)) return program;
      } catch {
        // Not installed; try the next one.
      }
    }
  } catch {
    // No SDK at all.
  }
  return null;
}

/** The folder of a downloaded platform package, or null when it is not here. A folder appears only once complete. */
export function downloadedClaudeCodeFolder(
  name: string,
  version: string,
  root: string = CLAUDE_CODE_DOWNLOADS,
): string | null {
  const folder = join(root, `${name.slice(name.indexOf("/") + 1)}-${version}`);
  return existsSync(join(folder, "package.json")) ? folder : null;
}
