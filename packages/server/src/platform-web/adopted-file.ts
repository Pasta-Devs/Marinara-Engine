// platform/adopted-file.ts for the phone build (#11270), whose storage has no hard links and sets each file's time itself.
import type * as Platform from "../platform/adopted-file.js";
import { constants } from "./node/fs.js";
import { copyFile } from "./node/fs/promises.js";
import type * as Web from "./adopted-file.js";
import type { WebVersionOf } from "./shape.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/** The copy keeps the time it was made. */
export const keepFileTimes: typeof Platform.keepFileTimes = async () => undefined;

/**
 * An exclusive copy, which storage makes whole or not at all. device-files.ts refuses it with EEXIST when the core sees
 * anything at `target` as the call is made, or storage holds anything there in the copy's turn. No other process
 * writes in the app's folder, and what the core writes after the call reaches storage after the copy.
 */
export const publishFile: typeof Platform.publishFile = (staged, target) =>
  copyFile(staged, target, constants.COPYFILE_EXCL);
