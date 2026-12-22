// platform/claude-code-download.ts for the phone build (#11270). Claude Code is a program on the computer, so there is
// no build for this device to download, and none was downloaded.
import type * as Platform from "../platform/claude-code-download.js";
import { NotAvailableOnDeviceError, refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./claude-code-download.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Claude Code";

/**
 * The reason there is no build to download, as on a computer with no build for its system.
 * services/llm/providers/claude-subscription/installed-cli.ts shows it as the connection's Claude Code status.
 */
export const claudeCodeBuild: typeof Platform.claudeCodeBuild = () => new NotAvailableOnDeviceError(FEATURE).message;
/** Null: nothing was downloaded. */
export const downloadedClaudeCode: typeof Platform.downloadedClaudeCode = () => null;
export const downloadClaudeCodeBuild: typeof Platform.downloadClaudeCodeBuild = async () => refuse(FEATURE);
