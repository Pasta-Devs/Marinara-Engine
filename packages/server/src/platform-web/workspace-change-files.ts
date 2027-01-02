// platform/workspace-change-files.ts for the phone build (#11270). Professor Mari's change review reads and writes files
// in her workspace and runs pnpm for an approved dependency. A phone has no workspace for her, so those refuse. Two
// names still work: the registry comes from the same Node-free file as the computer's, and a path resolves with the
// phone's own path rules, because her workspace service resolves its folder when it is made.
import type * as Platform from "../platform/workspace-change-files.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./workspace-change-files.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export { PUBLIC_NPM_REGISTRY } from "../services/professor-mari/workspace-change-policy.js";
/** services/professor-mari/workspace-change-review.service.ts resolves the workspace folder in its constructor. */
export { resolve as resolveWorkspacePath } from "./host-path.js";

const FEATURE = "Professor Mari's workspace";

// The access rules for a path in her workspace. Only her file tools and reviews ask, and those refuse on a phone.
export const normalizeRelativePath: typeof Platform.normalizeRelativePath = () => refuse(FEATURE);
export const workspacePathAccessPolicy: typeof Platform.workspacePathAccessPolicy = () => refuse(FEATURE);
export const isProtectedDataPath: typeof Platform.isProtectedDataPath = () => refuse(FEATURE);
export const isMariDataFolderPath: typeof Platform.isMariDataFolderPath = () => refuse(FEATURE);
export const isBuildOutputPath: typeof Platform.isBuildOutputPath = () => refuse(FEATURE);
export const isPackageStorePath: typeof Platform.isPackageStorePath = () => refuse(FEATURE);
export const workspaceRelativePath: typeof Platform.workspaceRelativePath = () => refuse(FEATURE);
export const realWriteTarget: typeof Platform.realWriteTarget = () => refuse(FEATURE);
export const realWorkspacePath: typeof Platform.realWorkspacePath = () => refuse(FEATURE);

export const readOptionalText: typeof Platform.readOptionalText = async () => refuse(FEATURE);
export const readWorkspaceText: typeof Platform.readWorkspaceText = async () => refuse(FEATURE);
export const writeWorkspaceText: typeof Platform.writeWorkspaceText = async () => refuse(FEATURE);
export const removeWorkspaceFile: typeof Platform.removeWorkspaceFile = async () => refuse(FEATURE);
export const writeApprovedFile: typeof Platform.writeApprovedFile = async () => refuse(FEATURE);
export const runPnpmDependencyInstall: typeof Platform.runPnpmDependencyInstall = async () => refuse(FEATURE);
