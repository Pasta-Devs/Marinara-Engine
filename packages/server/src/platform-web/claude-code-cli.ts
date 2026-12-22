// platform/claude-code-cli.ts for the phone build (#11270). Claude Code is a program on the computer, and the Agent SDK
// that brings it is not in the phone build.
import type * as Platform from "../platform/claude-code-cli.js";
import { getDataDir } from "../utils/data-dir.js";
import { dataPath } from "../platform/data-layout.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./claude-code-cli.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Claude Code";

export const CLAUDE_CODE_DOWNLOADS = dataPath(getDataDir(), "sidecarRuntime", "claude-code");

/**
 * Throws, as on a computer without the SDK. services/llm/providers/claude-subscription/installed-cli.ts reads it at
 * load and catches it: no bundled version, and "unknown" for the SDK's.
 */
export const readAgentSdkPackageFile: typeof Platform.readAgentSdkPackageFile = () => refuse(FEATURE);
export const readCommandVersionOutput: typeof Platform.readCommandVersionOutput = async () => refuse(FEATURE);
export const runClaudeCodeCommand: typeof Platform.runClaudeCodeCommand = () => refuse(FEATURE);
// The names of Claude Code's packages. Only the download in platform/ and its regression use them, so they are not
// repeated here.
export const claudeCodeProgramName: typeof Platform.claudeCodeProgramName = () => refuse(FEATURE);
export const claudeCodePlatformPackages: typeof Platform.claudeCodePlatformPackages = () => refuse(FEATURE);
/** Null, as on an install without the SDK's platform package. */
export const bundledClaudeCodeExecutable: typeof Platform.bundledClaudeCodeExecutable = () => null;
/** Null: nothing was downloaded. */
export const downloadedClaudeCodeFolder: typeof Platform.downloadedClaudeCodeFolder = () => null;
