// platform/update-checkout.ts for the phone build (#11270). The in-app updater moves a git checkout and rebuilds it with
// pnpm. The app is not a checkout, so it answers as a computer does for an install that is not one: no branch, no
// commits behind and nothing it can apply. The constants are repeated, since the platform module cannot be imported
// without Node; scripts/regressions/server/web-core-off-switches.regression.ts keeps them equal.
import type * as Platform from "../platform/update-checkout.js";
import { BUILT_IN_UPDATE_CHANNELS, UPDATE_REMOTE } from "../services/updates/release-channels.js";
import { refuse } from "./not-available.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./update-checkout.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The in-app updater";

export { UPDATE_REMOTE };
export const UPDATE_CHANNELS: typeof Platform.UPDATE_CHANNELS = BUILT_IN_UPDATE_CHANNELS;
/** The phone follows no branch, so it offers the two built-in channels and reads no list. */
export const getUpdateChannels: typeof Platform.getUpdateChannels = () => [
  UPDATE_CHANNELS.stable,
  UPDATE_CHANNELS.staging,
];
export const refreshUpdateChannels: typeof Platform.refreshUpdateChannels = async () => getUpdateChannels();
export const findUpdateChannel: typeof Platform.findUpdateChannel = (id) =>
  getUpdateChannels().find((channel) => channel.id === id) ?? null;
export const DEFAULT_PNPM_DESCRIPTOR =
  "12.15.0+sha512.b3951d6d6ff4a9f13dc7cf56cd28d2b8eb37dbcc9c68e52e1e1191873ea9f82a017287ab50baadc5ccc494f036c67c0e47eb13608c2fa36f47711b61ea128e61";
export const STALE_SOURCE_CLEAN_PATHS = ["packages/shared/src", "packages/server/src", "packages/client/src"];

export const isGitInstall: typeof Platform.isGitInstall = () => false;
/** A phone is never a container, so an install that is not a checkout is a standalone one. */
export const getInstallType: typeof Platform.getInstallType = (gitInstall) => (gitInstall ? "git" : "standalone");
/** The channel a branch names, else stable, as for an install that is not a checkout. */
export const getUpdateChannelForCheckout: typeof Platform.getUpdateChannelForCheckout = async (_root, branch) =>
  branch === UPDATE_CHANNELS.staging.branch ? UPDATE_CHANNELS.staging : UPDATE_CHANNELS.stable;

/** No checkout on a phone: nothing it followed can be de-listed. */
export const isDelistedCheckout: typeof Platform.isDelistedCheckout = async () => false;
/** No checkout on a phone: nothing to remember, so the list may be refreshed. */
export const rememberFollowedBranch: typeof Platform.rememberFollowedBranch = async () => true;

/** Null, as when git cannot answer. */
export const resolveGitRef: typeof Platform.resolveGitRef = async () => null;
export const getCommitsBehind: typeof Platform.getCommitsBehind = async () => null;
/** Unverified, as when git cannot read the target's storage format. */
export const checkTargetStorageFormat: typeof Platform.checkTargetStorageFormat = async () => ({
  compatible: false,
  verified: false,
  onDiskFormat: null,
  targetFormat: null,
});
/** Null, as when git cannot say. */
export const targetSupportsLauncher: typeof Platform.targetSupportsLauncher = async () => null;
/** The default pnpm, as when the checkout's package.json cannot be read. */
export const getPinnedPnpmDescriptor: typeof Platform.getPinnedPnpmDescriptor = () => DEFAULT_PNPM_DESCRIPTOR;
export const getPinnedPnpmVersion: typeof Platform.getPinnedPnpmVersion = () =>
  DEFAULT_PNPM_DESCRIPTOR.slice(0, DEFAULT_PNPM_DESCRIPTOR.indexOf("+"));
/** False, as when git cannot read the checkout's commit. */
export const runningBuildIsCheckout: typeof Platform.runningBuildIsCheckout = async () => false;

/** Throws, as when git cannot run. */
export const getCurrentBranch: typeof Platform.getCurrentBranch = async () => refuse(FEATURE);
export const fetchUpdateRef: typeof Platform.fetchUpdateRef = async () => refuse(FEATURE);
export const runPinnedPnpm: typeof Platform.runPinnedPnpm = async () => refuse(FEATURE);
export const runPinnedBuild: typeof Platform.runPinnedBuild = async () => refuse(FEATURE);
export const moveCheckoutToUpdateTarget: typeof Platform.moveCheckoutToUpdateTarget = async () => refuse(FEATURE);
