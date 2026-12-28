/** The UI overhaul playtest branch on Pasta-Devs, offered as its own release channel. */

/**
 * Ordinary in-app updates remain opt-in. A deliberate release-channel switch
 * from a loopback browser is allowed because the channel selector is itself the
 * local user's explicit request to change the checkout. The hard-disable flag
 * (set by the dev/e2e launchers, #5646) wins over both: a server booted from a
 * developer's working repo must never rewrite it, no matter who asks.
 */
export function isGitUpdateApplyAllowed(options: {
  updatesApplyEnabled: boolean;
  localChannelSwitchRequested: boolean;
  updatesApplyHardDisabled?: boolean;
}): boolean {
  if (options.updatesApplyHardDisabled === true) return false;
  return options.updatesApplyEnabled || options.localChannelSwitchRequested;
}

/**
 * True when the checkout is on a branch server-side apply may manage. A
 * feature branch is a development checkout: applying an update there would
 * stash the developer's work and move HEAD (#5646). Detached checkouts
 * (null/empty) stay allowed - the stable launcher pins them deliberately.
 */
export function isChannelCheckoutBranch(
  branch: string | null | undefined,
  listedBranches: readonly string[] = [],
): boolean {
  if (!branch) return true;
  return branch === "main" || branch === "master" || branch === "staging" || listedBranches.includes(branch);
}

export type UpdateInstallType = "git" | "docker" | "standalone" | "desktop-app";
/** "stable", "staging", or the id of another channel in release-channels.json. */
export type UpdateChannelId = string;

export function isUpdateChannelSwitch(
  installType: UpdateInstallType,
  currentChannel: UpdateChannelId,
  selectedChannel: UpdateChannelId,
): boolean {
  return (installType === "git" || installType === "docker") && currentChannel !== selectedChannel;
}

export function resolveDockerChannelImageTags(image: string, latestVersion: string, channel: UpdateChannelId) {
  if (channel === "overhaul") {
    // No container image is published for the playtest branch.
    return { dockerImage: image, dockerImageTag: null, dockerLiteImageTag: null };
  }
  if (channel === "staging") {
    return {
      dockerImage: image,
      dockerImageTag: `${image}:staging`,
      dockerLiteImageTag: null,
    };
  }
  // No image follows the other channels.
  if (channel !== "stable") return { dockerImage: image, dockerImageTag: null, dockerLiteImageTag: null };

  return {
    dockerImage: image,
    dockerImageTag: `${image}:${latestVersion}`,
    dockerLiteImageTag: `${image}:${latestVersion}-lite`,
  };
}
