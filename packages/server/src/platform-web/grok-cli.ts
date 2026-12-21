// platform/grok-cli.ts for the phone build (#11270). The Grok CLI is a program on the computer.
import type * as Platform from "../platform/grok-cli.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./grok-cli.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The Grok CLI";

export const getGrokScratchDir: typeof Platform.getGrokScratchDir = async () => refuse(FEATURE);
export const runGrokCliCommand: typeof Platform.runGrokCliCommand = async () => refuse(FEATURE);
export const writeGrokPromptFile: typeof Platform.writeGrokPromptFile = async () => refuse(FEATURE);
/** Removing a prompt file is best effort on a computer too; none was written, so there is nothing to remove. */
export const removeGrokPromptFile: typeof Platform.removeGrokPromptFile = async () => {};
