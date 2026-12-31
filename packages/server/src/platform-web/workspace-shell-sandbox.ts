// platform/workspace-shell-sandbox.ts for the phone build (#11270). Professor Mari's shell runs bash in an OS sandbox,
// which a phone cannot start, so the sandbox is unavailable, as on a computer without a supported one, and everything
// that prepares, runs or checks a sandboxed command refuses.
import type * as Platform from "../platform/workspace-shell-sandbox.js";
import { NotAvailableOnDeviceError, refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./workspace-shell-sandbox.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Professor Mari's shell";

/** Her workspace status (services/professor-mari/workspace-agent.service.ts) shows it, with this reason. */
export const getWorkspaceShellSandboxStatus: typeof Platform.getWorkspaceShellSandboxStatus = () => ({
  available: false,
  backend: null,
  reason: new NotAvailableOnDeviceError(FEATURE).message,
});
/** No sandboxed process ever starts, so there is none to stop. */
export const killSandboxedProcessTree: typeof Platform.killSandboxedProcessTree = () => {};

// Only a sandboxed command's own preparation and aftermath use these.
export const sanitizeWorkspaceShellEnv: typeof Platform.sanitizeWorkspaceShellEnv = () => refuse(FEATURE);
export const workspaceShellRefusal: typeof Platform.workspaceShellRefusal = () => refuse(FEATURE);
export const packageStoreCacheCarveouts: typeof Platform.packageStoreCacheCarveouts = async () => refuse(FEATURE);
export const workspacePolicyPaths: typeof Platform.workspacePolicyPaths = async () => refuse(FEATURE);
export const snapshotSensitiveWorkspaceFiles: typeof Platform.snapshotSensitiveWorkspaceFiles = async () =>
  refuse(FEATURE);
export const restoreReplacedStoreLinks: typeof Platform.restoreReplacedStoreLinks = async () => refuse(FEATURE);
export const quarantineByRename: typeof Platform.quarantineByRename = async () => refuse(FEATURE);
export const quarantineNewRootSecrets: typeof Platform.quarantineNewRootSecrets = async () => refuse(FEATURE);
export const detectUnreviewedSensitiveChanges: typeof Platform.detectUnreviewedSensitiveChanges = async () =>
  refuse(FEATURE);
export const buildMacosWorkspaceShellProfile: typeof Platform.buildMacosWorkspaceShellProfile = async () =>
  refuse(FEATURE);
export const linuxBubblewrapArgs: typeof Platform.linuxBubblewrapArgs = async () => refuse(FEATURE);
export const spawnWorkspaceSandboxedProcess: typeof Platform.spawnWorkspaceSandboxedProcess = async () =>
  refuse(FEATURE);
export const spawnWorkspaceSandboxedShell: typeof Platform.spawnWorkspaceSandboxedShell = async () => refuse(FEATURE);
