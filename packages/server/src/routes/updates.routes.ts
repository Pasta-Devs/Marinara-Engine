import type { FastifyInstance } from "fastify";
import { logger } from "../lib/logger.js";
import { APP_VERSION } from "@marinara-engine/shared";
import {
  getMonorepoRoot,
  isUpdatesApplyEnabled,
  isUpdatesApplyHardDisabled,
  isUpdatesRemoteApplyAllowed,
} from "../config/runtime-config.js";
import { getBuildBranch, getBuildCommit, getBuildLabel } from "../config/build-info.js";
import { requirePrivilegedAccess } from "../middleware/privileged-gate.js";
import { isLoopbackRequest } from "../middleware/ip-allowlist.js";
import { UPDATE_CHANNEL_RATE_LIMIT } from "../middleware/rate-limit.js";
import { noteSessionExitKind } from "../platform/session-postmortem.js";
import { armShutdownDeadline } from "../platform/shutdown-deadline.js";
import { getLauncher, launcherReplacement } from "../platform/launcher.js";
import {
  isChannelCheckoutBranch,
  isGitUpdateApplyAllowed,
  isUpdateChannelSwitch,
} from "../services/updates/update-apply-policy.js";
import {
  DOCKER_UPDATE_COMMAND,
  getApplyAvailability,
  getCachedCommitsBehind,
  getClientPlatform,
  getGitLauncherCommand,
  getLatestRelease,
  getManualGitApplyCommand,
  getManualUpdateCommand,
  getManualUpdateHint,
  getServerPlatform,
  getUpdateInstallStep,
  isNewerVersion,
  listedChannelBranches,
  resolveUpdateChannel,
  serializeUpdateChannels,
  buildReleasePayload,
  type ApplyUnavailableReason,
} from "../services/updates/update-check.js";
import { isNoticeOwner } from "./notices.routes.js";
import {
  UPDATE_CHANNELS,
  type UpdateChannel,
  getCurrentBranch,
  getInstallType,
  getPinnedPnpmDescriptor,
  getPinnedPnpmVersion,
  getUpdateChannelForCheckout,
  isDelistedCheckout,
  rememberFollowedBranch,
  isGitInstall,
  refreshUpdateChannels,
  moveCheckoutToUpdateTarget,
  fetchUpdateRef,
  resolveGitRef,
  checkTargetStorageFormat,
  targetSupportsLauncher,
  runPinnedPnpm,
  runPinnedBuild,
  runningBuildIsCheckout,
} from "../platform/update-checkout.js";
import { beginBackgroundWork } from "../services/background-work.js";

let updateApplyInProgress = false;
// The followed branch is written and the channel list refreshed one at a time, and an update moves the checkout inside
// it too, so no check writes a branch the checkout has left or refreshes the list before an update has written its own.
let branchTurn: Promise<unknown> = Promise.resolve();
function inBranchTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = branchTurn.then(work, work);
  branchTurn = turn.catch(() => undefined);
  return turn;
}

type ApplyUpdateBody = {
  confirm?: boolean;
  channel?: UpdateChannel;
  currentVersion?: string;
  currentCommit?: string | null;
  targetRef?: string;
  targetCommit?: string;
};

export async function updatesRoutes(app: FastifyInstance) {
  // Local-only metadata stays available before (or after a failed) GitHub update check.
  app.get("/channel", { config: { rateLimit: UPDATE_CHANNEL_RATE_LIMIT } }, async (req) => {
    const root = getMonorepoRoot();
    const gitInstall = isGitInstall();
    const installType = getInstallType(gitInstall);
    const currentBranch = gitInstall ? await getCurrentBranch(root).catch(() => null) : getBuildBranch();
    const channel = await getUpdateChannelForCheckout(root, currentBranch);
    // The installed desktop app follows the releases, so it has no channel to choose. The settings screen reads the
    // install type here, because it asks /check only when someone clicks.
    if (installType === "desktop-app") return { channel: channel.id, currentBranch, channels: [], installType };
    // Which start script runs the server and on what system is the owner's to know, as in GET /api/notices (#11682).
    // A checkout on a branch of its own (ui/kolacheee) stays with its start script: the apps are built from the releases,
    // so moving to one would take that branch away.
    const onReleaseBranch = !currentBranch || currentBranch === "main" || currentBranch === "staging";
    const launcher = onReleaseBranch && isNoticeOwner(req) ? getLauncher() : null;
    return {
      channel: channel.id,
      currentBranch,
      channels: serializeUpdateChannels(installType),
      ...(installType === "docker" && { installType }),
      ...(launcher && { launcher: { name: launcher, ...launcherReplacement(launcher) } }),
    };
  });

  // Check for updates
  // GET /api/updates/check
  // Fetches the newest stable Git tag from GitHub, then hydrates it
  // with matching release metadata when that release exists.
  // For git installs, also checks if the local commit is behind the selected update channel.
  // The installed desktop app makes no request here: its shell looks for new versions itself (desktop/updates.mjs).
  app.get("/check", async (req, reply) => {
    const now = Date.now();
    const currentCommit = getBuildCommit();
    const currentBuild = getBuildLabel();
    const gitInstall = isGitInstall();
    const installType = getInstallType(gitInstall);
    const serverPlatform = getServerPlatform();
    const clientPlatform = getClientPlatform(req.headers["user-agent"]);
    const root = getMonorepoRoot();
    // A check is someone's click, so it reads the list of channels from GitHub too. The desktop app asks nothing here.
    const desktopApp = installType === "desktop-app";
    // The branch is remembered from the list this install has, before a newer list may leave it out. While an update
    // runs, the list it has is kept: the update remembers its own branch. The branch is read in the same turn, so the
    // answer describes the checkout as it is after any update that moved it.
    const { currentBranch, channel, currentChannel, channelDelisted, channels } = await inBranchTurn(async () => {
      const branch = gitInstall ? await getCurrentBranch(root).catch(() => null) : getBuildBranch();
      const remembered = !updateApplyInProgress && (!gitInstall || (await rememberFollowedBranch(root)));
      if (!desktopApp && remembered) await refreshUpdateChannels(now);
      const requested = (req.query as { channel?: unknown } | undefined)?.channel;
      return {
        currentBranch: branch,
        channel: await resolveUpdateChannel(root, requested, branch, !desktopApp && remembered),
        currentChannel: await getUpdateChannelForCheckout(root, branch),
        // A checkout left on a branch that the list dropped follows no channel: any listed one moves it off that branch.
        channelDelisted: gitInstall && (await isDelistedCheckout(root, branch)),
        // The list the answer offers is the one these were read from, whatever a later check refreshes.
        channels: serializeUpdateChannels(installType),
      };
    });
    const channelSwitch = channelDelisted || isUpdateChannelSwitch(installType, currentChannel.id, channel.id);
    const applyAvailability = getApplyAvailability(
      installType,
      serverPlatform,
      channel,
      channelSwitch && isLoopbackRequest(req),
      gitInstall ? currentBranch : null,
      channelDelisted,
    );

    if (installType === "desktop-app") {
      return {
        currentVersion: APP_VERSION,
        currentCommit,
        currentBuild,
        channel: currentChannel.id,
        channelLabel: currentChannel.label,
        currentBranch,
        channels: [],
        updateAvailable: false,
        channelSwitch: false,
        versionUpdate: false,
        commitsBehind: 0,
        installType,
        serverPlatform,
        clientPlatform,
        ...applyAvailability,
        targetCommit: null,
      };
    }

    let commitsBehind: number | null = null;
    if (gitInstall) {
      commitsBehind = await getCachedCommitsBehind(channel, now);
      // The count has just fetched the target. A target without this install's start script cannot be applied here, by
      // the browser or by the start script (#11682). Only the owner is told, since the answer names the way of
      // installing. The two refusals that protect a developer's checkout keep their own words. Null, as when the fetch
      // failed offline, changes nothing here: /apply fetches the target itself and asks again before it moves.
      const reason = applyAvailability.applyUnavailableReason;
      const launcher = isNoticeOwner(req) ? getLauncher() : null;
      if (
        launcher &&
        (reason === null || reason === "disabled") &&
        (await targetSupportsLauncher(root, channel.targetRef, launcher)) === false
      ) {
        Object.assign(applyAvailability, {
          applyAvailable: false,
          applyUnavailableReason: "launcher-retired" satisfies ApplyUnavailableReason,
          manualUpdateCommand: null,
          manualUpdateHint: null,
        });
      }
    }

    let release: Awaited<ReturnType<typeof getLatestRelease>> | null;
    try {
      release = await getLatestRelease(now);
    } catch (err: unknown) {
      // A checkout on a dropped branch can still move to a listed channel, which needs no release: it gets that answer.
      if (channelDelisted) release = null;
      else {
        const message = err instanceof Error ? err.message : String(err);
        return reply.status(502).send({
          error: `Failed to check for updates: ${message}`,
          currentVersion: APP_VERSION,
          currentCommit,
          currentBuild,
          channel: channel.id,
          channelLabel: channel.label,
          currentBranch,
          channelDelisted,
          channels,
          updateAvailable: channelSwitch || (commitsBehind != null && commitsBehind > 0),
          commitsBehind: commitsBehind ?? 0,
          installType,
          serverPlatform,
          clientPlatform,
          ...applyAvailability,
          // The route's own answer: applyAvailability's says only whether a local switch may skip the opt-in.
          channelSwitch,
        });
      }
    }

    const versionUpdate = release !== null && isNewerVersion(APP_VERSION, release.latestVersion);
    return {
      currentVersion: APP_VERSION,
      currentCommit,
      currentBuild,
      channel: channel.id,
      channelLabel: channel.label,
      currentBranch,
      channelDelisted,
      channels,
      ...(release ? buildReleasePayload(release, channel) : {}),
      updateAvailable:
        channelSwitch || (channel.id === "stable" && versionUpdate) || (commitsBehind != null && commitsBehind > 0),
      versionUpdate: channel.id === "stable" ? versionUpdate : false,
      commitsBehind: commitsBehind ?? 0,
      installType,
      serverPlatform,
      clientPlatform,
      ...applyAvailability,
      // The route's own answer: applyAvailability's says only whether a local switch may skip the opt-in.
      channelSwitch,
      targetRef: channel.targetRef,
      targetCommit: gitInstall ? await resolveGitRef(root, channel.targetRef) : null,
    };
  });

  // Apply update (git installs only)
  // POST /api/updates/apply
  // Fast-forwards to the selected update channel, installs, rebuilds, then signals the process to restart.
  app.post<{ Body: ApplyUpdateBody }>("/apply", async (req, reply) => {
    const gitInstall = isGitInstall();
    const installType = getInstallType(gitInstall);
    const serverPlatform = getServerPlatform();
    const root = getMonorepoRoot();
    let currentBranch: string | null = null;
    let channel = UPDATE_CHANNELS.stable;

    if (!gitInstall) {
      channel = await resolveUpdateChannel(root, req.body?.channel, null);
      const manualUpdateCommand = getManualUpdateCommand(installType, serverPlatform, channel);
      return reply.status(400).send({
        error: "Auto-update apply is unavailable for this install type",
        message:
          installType === "docker"
            ? `Container installs cannot update themselves from inside the browser. Run: ${DOCKER_UPDATE_COMMAND}`
            : installType === "desktop-app"
              ? "The desktop app updates itself. On the computer it runs on, choose Check for updates now in the menu of its tray icon."
              : "Auto-update is only available for git-based installs. Download the latest release or update the host manually.",
        installType,
        serverPlatform,
        applyUnavailableReason: installType === "docker" ? "container-install" : "unsupported-install",
        manualUpdateCommand,
        manualUpdateHint: getManualUpdateHint(installType, serverPlatform, channel),
      });
    }

    if (
      !requirePrivilegedAccess(req, reply, {
        feature: "Update apply",
        loopbackOnly: !isUpdatesRemoteApplyAllowed(),
      })
    ) {
      return;
    }

    if (updateApplyInProgress) {
      return reply.status(409).send({
        error: "Update already in progress",
        message: "Another update is already in progress. Wait for it to finish before trying again.",
      });
    }
    updateApplyInProgress = true;
    let shutdownScheduled = false;

    try {
      currentBranch = await getCurrentBranch(root);
      // The requested channel first: resolving it refreshes the list, so the current one is read from the same list and
      // an update of the branch the checkout is on never counts as a switch.
      channel = await inBranchTurn(async () =>
        resolveUpdateChannel(root, req.body?.channel, currentBranch, await rememberFollowedBranch(root)),
      );
      const currentChannel = await getUpdateChannelForCheckout(root, currentBranch);
      const channelDelisted = await isDelistedCheckout(root, currentBranch);
      const localChannelSwitchRequested =
        (channelDelisted || currentChannel.id !== channel.id) && isLoopbackRequest(req);
      const applyHardDisabled = isUpdatesApplyHardDisabled();
      const devBranchCheckout = !channelDelisted && !isChannelCheckoutBranch(currentBranch, listedChannelBranches());
      if (applyHardDisabled || devBranchCheckout) {
        // Hard refusals (#5646): a dev/e2e-launched server, or a checkout
        // sitting on a development branch, must never stash/checkout/rebuild
        // the repo it runs from - not even for a loopback channel switch.
        const reason: ApplyUnavailableReason = applyHardDisabled ? "hard-disabled" : "dev-branch";
        return reply.status(403).send({
          error: "Update apply is blocked for this server instance",
          message: applyHardDisabled
            ? "This server was started with UPDATES_APPLY_DISABLED (the dev and e2e launchers set it so a browser tab cannot rewrite a development checkout). Update the checkout manually if you really intend to - and commit or stash local work first, because the manual recipe deletes untracked files under packages/*/src."
            : `This checkout is on development branch "${currentBranch}", not a release channel branch, so applying updates from the browser is blocked to protect work in progress. Update the checkout manually if you really intend to - and commit or stash local work first, because the manual recipe deletes untracked files under packages/*/src.`,
          installType: "git",
          serverPlatform,
          applyUnavailableReason: reason,
          manualUpdateCommand: getManualUpdateCommand("git", serverPlatform, channel),
          manualUpdateHint: getManualUpdateHint("git", serverPlatform, channel),
        });
      }
      if (
        !isGitUpdateApplyAllowed({
          updatesApplyEnabled: isUpdatesApplyEnabled(),
          localChannelSwitchRequested,
          updatesApplyHardDisabled: applyHardDisabled,
        })
      ) {
        return reply.status(403).send({
          error: "Auto-update apply is disabled for this install",
          message: `Update manually with: ${getManualUpdateCommand("git", serverPlatform, channel) ?? getGitLauncherCommand(serverPlatform)}. Advanced git installs can enable server-side update application with UPDATES_APPLY_ENABLED=true.`,
          installType: "git",
          serverPlatform,
          applyUnavailableReason: "disabled",
          manualUpdateCommand: getManualUpdateCommand("git", serverPlatform, channel),
          manualUpdateHint: getManualUpdateHint("git", serverPlatform, channel),
        });
      }

      const body = req.body ?? {};
      if (body.confirm !== true) {
        return reply.status(400).send({ error: "Must send { confirm: true } to apply an update" });
      }
      if (body.currentVersion !== APP_VERSION) {
        return reply.status(409).send({ error: "Current version confirmation does not match the running server" });
      }
      const buildCommit = getBuildCommit();
      if (buildCommit && body.currentCommit && body.currentCommit !== buildCommit) {
        return reply.status(409).send({ error: "Current commit confirmation does not match the running server" });
      }
      if (body.targetRef && body.targetRef !== channel.targetRef) {
        return reply.status(400).send({ error: `Update target ref must be ${channel.targetRef}` });
      }
      const oldHead = await resolveGitRef(root, "HEAD");
      if (!oldHead) {
        throw new Error("Could not read the current git commit.");
      }

      await fetchUpdateRef(root, channel);
      const targetHead = await resolveGitRef(root, channel.targetRef);
      if (!targetHead) {
        throw new Error(`Could not resolve ${channel.targetRef}.`);
      }
      if (!body.targetCommit || body.targetCommit !== targetHead) {
        return reply.status(409).send({
          error: "Update target commit confirmation does not match the latest checked target",
          expectedTargetCommit: targetHead,
        });
      }

      // #4708: refuse to move onto a build whose storage format predates the
      // on-disk data — it would silently show empty chat history and could
      // write a conflicting old-format file. No override here: manual
      // downgrade steps live in docs/TROUBLESHOOTING.md.
      const formatCheck = await checkTargetStorageFormat(root, targetHead);
      if (!formatCheck.verified) {
        return reply.status(409).send({
          error:
            "Could not verify the selected version's storage format (git could not read storage-format.json " +
            "at the update target). This is not a downgrade block — try again, and check the server log if it persists.",
          applyUnavailableReason: "storage-format-unverified" as ApplyUnavailableReason,
        });
      }
      if (!formatCheck.compatible) {
        return reply.status(409).send({
          error:
            `The selected version only understands storage format ${formatCheck.targetFormat}, but your data ` +
            `is at format ${formatCheck.onDiskFormat}. Switching to it would hide your chat history. See ` +
            `docs/TROUBLESHOOTING.md ("Chats show no messages after switching to an older version") for ` +
            `manual downgrade steps.`,
          applyUnavailableReason: "storage-format-incompatible" as ApplyUnavailableReason,
        });
      }

      // #11682: a version without the start script that runs this server would leave nothing to start it with.
      const launcher = getLauncher();
      const launcherSupported = !launcher || (await targetSupportsLauncher(root, targetHead, launcher));
      if (!launcherSupported) {
        return reply.status(409).send(
          launcherSupported === null
            ? {
                error: `Could not verify that the selected version still runs from ${launcher} (git could not read it). Try again, and check the server log if it persists.`,
                applyUnavailableReason: "launcher-unverified" as ApplyUnavailableReason,
              }
            : {
                error: `No further updates for this way of installing: the selected version no longer runs from ${launcher}. Marinara Engine is an app now, see docs/UPGRADING.md ("Move an existing install into an app").`,
                applyUnavailableReason: "launcher-retired" as ApplyUnavailableReason,
              },
        );
      }

      // Remembers the listed branch the checkout is on now, so a later drop from the list is told apart.
      await inBranchTurn(async () => {
        await moveCheckoutToUpdateTarget(root, channel, currentBranch, oldHead, targetHead);
        // A busy git config (a lock another git holds) gets a few more tries. Should all fail, the next check tries again
        // before it refreshes, and keeps the list until it succeeds; after the restart the list is the new checkout's.
        for (let attempt = 0; !(await rememberFollowedBranch(root)); attempt++) {
          if (attempt === 2) {
            logger.warn("[Update] Could not remember the followed branch; the next check tries again");
            break;
          }
          await new Promise((done) => setTimeout(done, 500));
        }
      });

      const alreadyUpToDate = oldHead === targetHead;

      // If HEAD already matches the target channel, check if the source actually differs
      // from the running build (e.g. previous update pulled code but failed to build,
      // or the running dist is from a stale commit).
      if (alreadyUpToDate && (await runningBuildIsCheckout(root))) {
        return { status: "already_up_to_date", message: "Already on the latest version." };
      }

      // Step 2: pnpm install. Channel switches (stable <-> staging) force a
      // near-full dependency reinstall, so this step gets a generous budget.
      // Installing and building take minutes: the top bar's Working list shows them on every page.
      // Held: the install step can pass 15 minutes without a report, and the finally below always ends it.
      const updateJob = beginBackgroundWork({ kind: "engine-update", done: 0, total: 2 }, true);
      try {
        const installStep = getUpdateInstallStep(serverPlatform);
        await runPinnedPnpm(root, installStep.args, 300_000, installStep.env);

        // Step 3: Rebuild all packages
        updateJob.update({ done: 1 });
        await runPinnedBuild(root);
      } finally {
        updateJob.end();
      }

      // Step 4: Signal exit so the user can relaunch with the new version.
      // Send response first, then schedule exit.
      const result = {
        status: "updated",
        message: "Update applied successfully. Please relaunch the app to use the new version.",
      };

      // Give Fastify time to flush the response and clear the file-backed
      // store's write-back debounce window (SAVE_DEBOUNCE_MS = 750ms), then
      // shut down GRACEFULLY so pending dirty tables reach disk before exit.
      setTimeout(() => {
        void (async () => {
          try {
            // Mirror index.ts shutdown() (and the onClose hook in app.ts):
            // app.close() runs Fastify onClose -> closeDB() -> fileStore.close()
            // -> flush(true), plus stops the sidecar. A bare process.exit(0)
            // bypasses onClose/beforeExit and silently drops debounced writes.
            // #5506 diagnostics: name this ending so the next startup reports
            // an update restart instead of an external kill.
            noteSessionExitKind("restart");
            // #5838: the update relaunch relies on an external launcher
            // either way, so a close stuck on open connections or a hung
            // flush must not leave the old process running forever.
            armShutdownDeadline(app, "update restart");
            await app.close();
            logger.info("[Update] Shutting down after update...");
            process.exit(0);
          } catch (err) {
            // Flush/close failed: log it (process is being torn down for a
            // user-initiated relaunch, so still exit 0 rather than signal a
            // crash to any supervisor).
            logger.error(err, "[Update] Graceful shutdown failed; exiting anyway");
            process.exit(0);
          }
        })();
      }, 1_000);
      shutdownScheduled = true;

      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      const pnpmDescriptor = getPinnedPnpmDescriptor(root);
      const pnpmVersion = getPinnedPnpmVersion(root);
      const manualPnpmCommand = `corepack pnpm@${pnpmDescriptor}`;
      return reply.status(500).send({
        error: `Update failed: ${message}`,
        hint: `You can try running the update manually: ${getManualGitApplyCommand(channel, serverPlatform, manualPnpmCommand)}. If Corepack cannot launch pnpm ${pnpmVersion}, install the pinned version with npm install -g pnpm@${pnpmVersion} and rerun the command.`,
      });
    } finally {
      if (!shutdownScheduled) updateApplyInProgress = false;
    }
  });
}
