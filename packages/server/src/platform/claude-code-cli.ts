// The Claude Agent SDK's package files and the version a Claude Code program reports (#10605).
// services/llm/providers/claude-subscription/installed-cli.ts decides which Claude Code build to use.
import { execFile } from "node:child_process";
import { readFileSync } from "node:fs";
import { access } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

/** A JSON file at the root of the installed @anthropic-ai/claude-agent-sdk package, parsed. Throws when unreadable. */
export function readAgentSdkPackageFile(file: "manifest.json" | "package.json"): unknown {
  const req = createRequire(import.meta.url);
  return JSON.parse(readFileSync(join(dirname(req.resolve("@anthropic-ai/claude-agent-sdk")), file), "utf8"));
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
