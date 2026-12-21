// platform/codex-auth-file.ts for the phone build (#11270). The Codex CLI's sign-in is a file in the computer's home
// folder, which the app cannot read.
import type * as Platform from "../platform/codex-auth-file.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./codex-auth-file.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Signing in with the Codex CLI";

/**
 * There is no home folder to put the file in, so this refuses rather than name a place. services/llm/
 * openai-chatgpt-auth.ts asks it first, so the sign-in fails with this refusal.
 */
export const getCodexAuthFilePath: typeof Platform.getCodexAuthFilePath = () => refuse(FEATURE);
export const readCodexAuthFileText: typeof Platform.readCodexAuthFileText = async () => refuse(FEATURE);
export const writeCodexAuthFile: typeof Platform.writeCodexAuthFile = async () => refuse(FEATURE);
