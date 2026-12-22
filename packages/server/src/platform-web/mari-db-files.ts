// platform/mari-db-files.ts for the phone build (#11270). Professor Mari's `mari db` and `mari code` commands run git
// and pnpm, read files a command names and keep a change journal with its history and pending reviews in the data
// folder. A phone runs no programs and keeps no journal, so it has no history and no pending review files, and each
// command or write refuses. services/mari-db/mari-db.service.ts drops a history entry whose write is refused, and no
// review is made, because every change refuses at the journal before one could be.
import type * as Platform from "../platform/mari-db-files.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./mari-db-files.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Professor Mari's workspace";

// Running git, pnpm and the files a command names.
export const runProcess: typeof Platform.runProcess = async () => refuse(FEATURE);
export const runGit: typeof Platform.runGit = async () => refuse(FEATURE);
/** Null, as when the folder has no readable package.json. */
export const readPackageVersion: typeof Platform.readPackageVersion = async () => null;
// The folders a command runs in. There is no checkout or working folder to name, so these refuse rather than make one
// up; only the commands above use them.
export const mariCodeCwd: typeof Platform.mariCodeCwd = () => refuse(FEATURE);
export const mariCommandCwd: typeof Platform.mariCommandCwd = () => refuse(FEATURE);
export const resolveMariCommandPath: typeof Platform.resolveMariCommandPath = () => refuse(FEATURE);
export const readMariCommandFile: typeof Platform.readMariCommandFile = async () => refuse(FEATURE);

// The journal and its history. There is no journal folder to name.
export const mariDbJournalDir: typeof Platform.mariDbJournalDir = () => refuse(FEATURE);
export const mariDbStorageFolderName: typeof Platform.mariDbStorageFolderName = () => refuse(FEATURE);
/** No history file: services/mari-db/mari-db.service.ts then shows the history kept in memory, or none. */
export const mariDbHistoryExists: typeof Platform.mariDbHistoryExists = () => false;
export const readMariDbHistory: typeof Platform.readMariDbHistory = async () => refuse(FEATURE);
/** Clearing the history file: there is none, so nothing is cleared. */
export const clearMariDbHistory: typeof Platform.clearMariDbHistory = async () => {};
export const appendMariDbHistory: typeof Platform.appendMariDbHistory = async () => refuse(FEATURE);
export const writeMariDbJournal: typeof Platform.writeMariDbJournal = async () => refuse(FEATURE);

// The pending review files. None is ever written, so there is none to list, retire or remove.
export const pendingSidecarPath: typeof Platform.pendingSidecarPath = () => refuse(FEATURE);
export const writePendingSidecarFile: typeof Platform.writePendingSidecarFile = async () => refuse(FEATURE);
/** Best effort on a computer too; there is no file to remove. */
export const safeRm: typeof Platform.safeRm = () => {};
/** Null, as for a review whose file is not there. */
export const retirePendingSidecar: typeof Platform.retirePendingSidecar = () => null;
export const reactivatePendingSidecarFile: typeof Platform.reactivatePendingSidecarFile = () => refuse(FEATURE);
/**
 * Null, as when the pending folder does not exist. Deleting a Professor Mari chat (services/professor-mari/home-chats.ts)
 * and the approvals route read it to find her pending reviews.
 */
export const listPendingSidecarFiles: typeof Platform.listPendingSidecarFiles = () => null;
// Only for files the list above names, which is none.
export const pendingSidecarFilePath: typeof Platform.pendingSidecarFilePath = () => refuse(FEATURE);
export const pendingSidecarFileId: typeof Platform.pendingSidecarFileId = () => refuse(FEATURE);
export const readPendingSidecarFile: typeof Platform.readPendingSidecarFile = () => refuse(FEATURE);
