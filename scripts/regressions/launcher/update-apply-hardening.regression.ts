import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  isChannelCheckoutBranch,
  isGitUpdateApplyAllowed,
  isUpdateChannelSwitch,
  resolveDockerChannelImageTags,
} from "../../../packages/server/src/services/updates/update-apply-policy.js";
import {
  getManualGitApplyCommand,
  getManualUpdateHint,
  getUpdateInstallStep,
} from "../../../packages/server/src/services/updates/update-check.js";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// ── #5646: the hard-disable wins over every apply path ──
assert.equal(
  isGitUpdateApplyAllowed({
    updatesApplyEnabled: true,
    localChannelSwitchRequested: true,
    updatesApplyHardDisabled: true,
  }),
  false,
  "UPDATES_APPLY_DISABLED must beat the enabled flag AND the loopback channel-switch bypass",
);
assert.equal(
  isGitUpdateApplyAllowed({ updatesApplyEnabled: true, localChannelSwitchRequested: false }),
  true,
  "the opt-in enabled flag must keep working when not hard-disabled",
);
assert.equal(
  isGitUpdateApplyAllowed({ updatesApplyEnabled: false, localChannelSwitchRequested: true }),
  true,
  "the loopback channel-switch bypass must keep working when not hard-disabled",
);
assert.equal(
  isGitUpdateApplyAllowed({ updatesApplyEnabled: false, localChannelSwitchRequested: false }),
  false,
  "no flag, no switch, no apply",
);

// ── #5646: development branches are not channel branches ──
for (const branch of ["main", "master", "staging"]) {
  assert.equal(isChannelCheckoutBranch(branch), true, `${branch} is a channel branch`);
}
assert.equal(isChannelCheckoutBranch(null), true, "detached checkouts stay allowed (stable launcher pins them)");
assert.equal(isChannelCheckoutBranch(undefined), true, "unknown branch state must not block ordinary installs");
assert.equal(isChannelCheckoutBranch(""), true, "empty branch output reads as detached");
for (const branch of ["fix/5641-guarded-cache-writers", "feat/thing", "staging-experiment", "ui/other"]) {
  assert.equal(isChannelCheckoutBranch(branch), false, `${branch} is a development checkout`);
}
// A branch that release-channels.json lists is a channel branch too; the others stay development checkouts.
assert.equal(isChannelCheckoutBranch("ui/kolacheee", ["main", "staging", "ui/kolacheee"]), true);
assert.equal(isChannelCheckoutBranch("feat/thing", ["main", "staging", "ui/kolacheee"]), false);

// ── #5645: the manual command is a complete recipe that starts with cd ──
const stagingChannel = {
  id: "staging",
  branch: "staging",
  targetRef: "origin/staging",
  fetchRef: "+refs/heads/staging:refs/remotes/origin/staging",
  // The route's channel objects carry more fields; the command builder only
  // reads the four above.
} as never;

const windowsCommand = getManualGitApplyCommand(stagingChannel, "windows", "corepack pnpm", "D:\\Marinara-Engine");
assert.ok(
  windowsCommand.startsWith('cd /d "D:\\Marinara-Engine" && '),
  "the Windows recipe must lead with a drive-crossing cd into the detected install folder",
);
const linuxCommand = getManualGitApplyCommand(stagingChannel, "linux", "corepack pnpm", "/home/user/marinara");
assert.ok(linuxCommand.startsWith('cd "/home/user/marinara" && '), "POSIX recipes must lead with a plain quoted cd");
for (const command of [windowsCommand, linuxCommand]) {
  assert.match(command, /git fetch /u, "the recipe must still fetch");
  assert.match(command, /--filter @marinara-engine\/shared build/u, "the recipe must still build");
}
assert.ok(
  !getManualGitApplyCommand(stagingChannel, "linux", "corepack pnpm", null).startsWith("cd "),
  "a null root must fall back to the bare command instead of a broken cd",
);

// The UI overhaul channel attaches the named branch, like staging (never a detached checkout).
const overhaulCommand = getManualGitApplyCommand(
  {
    id: "overhaul",
    branch: "ui/kolacheee",
    targetRef: "origin/ui/kolacheee",
    fetchRef: "+refs/heads/ui/kolacheee:refs/remotes/origin/ui/kolacheee",
  } as never,
  "linux",
  "corepack pnpm",
  "/home/user/marinara",
);
assert.match(overhaulCommand, /git fetch origin \+refs\/heads\/ui\/kolacheee:refs\/remotes\/origin\/ui\/kolacheee/u);
assert.match(overhaulCommand, /git checkout -b ui\/kolacheee origin\/ui\/kolacheee/u);
assert.doesNotMatch(overhaulCommand, /--detach/u);

// ── #7214: Termux installs without --force, exactly like start-termux.sh ──
// --force skips pnpm's platform filter and pulled every platform's binaries
// (about 1.7 GB) onto phones. Other platforms keep the forced frozen install.
const androidInstall = getUpdateInstallStep("android-termux");
assert.deepEqual(
  androidInstall,
  { env: { SHARP_IGNORE_GLOBAL_LIBVIPS: "1" }, args: ["install", "--frozen-lockfile", "--prefer-offline"] },
  "the Android in-app update must install without --force",
);
for (const platform of ["windows", "macos", "linux", "unknown"] as const) {
  assert.deepEqual(
    getUpdateInstallStep(platform),
    { env: {}, args: ["install", "--force", "--frozen-lockfile"] },
    `${platform} in-app updates must keep the forced frozen install`,
  );
}
const termuxLauncherLines = readFileSync(join(repositoryRoot, "start-termux.sh"), "utf8")
  .split(/\r?\n/u)
  .map((line) => line.trim());
assert.ok(
  termuxLauncherLines.includes(`SHARP_IGNORE_GLOBAL_LIBVIPS=1 run_pnpm ${androidInstall.args.join(" ")}`),
  "the Android in-app install must match start-termux.sh's install_workspace_dependencies",
);
const androidCommand = getManualGitApplyCommand(stagingChannel, "android-termux", "corepack pnpm", "/data/marinara");
assert.match(
  androidCommand,
  / && SHARP_IGNORE_GLOBAL_LIBVIPS=1 corepack pnpm --config\.trustPolicy=off --config\.confirmModulesPurge=false install --frozen-lockfile --prefer-offline && /u,
  "the Android manual recipe must use the same install as the in-app update",
);
assert.doesNotMatch(androidCommand, /--force/u, "the Android manual recipe must not force a reinstall");
for (const command of [windowsCommand, linuxCommand]) {
  assert.match(
    command,
    / && corepack pnpm --config\.trustPolicy=off --config\.confirmModulesPurge=false install --force --frozen-lockfile && /u,
    "desktop manual recipes must keep the forced frozen install",
  );
}

// ── #5645: Windows users are told which shell can actually run it ──
const windowsHint = getManualUpdateHint("git", "windows", stagingChannel);
assert.match(windowsHint, /Command Prompt/u, "the Windows hint must name a shell that accepts && chains");
assert.match(windowsHint, /PowerShell/u, "the Windows hint must warn about the default shell");
const linuxHint = getManualUpdateHint("git", "linux", stagingChannel);
assert.ok(!/PowerShell/u.test(linuxHint), "POSIX platforms must not carry the Windows shell warning");
const windowsStableHint = getManualUpdateHint("git", "windows");
assert.match(
  windowsStableHint,
  /\.\/start\.bat/u,
  "the Git Bash instruction for the stable recipe must include ./start.bat - bash does not resolve a bare batch file",
);

// A failed leading cd (or fetch) must abort the staging recipe outright: the
// alternation is parenthesized so its || can only capture the show-ref probe,
// never a cd/fetch failure falling through into checkout -b in the wrong cwd.
assert.match(
  windowsCommand,
  / && \(git show-ref --verify --quiet [^&]+ && \(git checkout [^)]+\) \|\| git checkout -b [^)]+\) && /u,
  "the staging alternation must be scoped in parentheses",
);

// ── source pins: the wiring stays in place ──
const devLauncherSource = readFileSync(join(repositoryRoot, "scripts/dev.mjs"), "utf8").replace(/\r\n/gu, "\n");
assert.match(
  devLauncherSource,
  /process\.env\.UPDATES_APPLY_DISABLED = "true"/u,
  "pnpm dev must hard-disable server-side update application (#5646)",
);
const e2eLauncherSource = readFileSync(join(repositoryRoot, "e2e/start-servers.mjs"), "utf8").replace(/\r\n/gu, "\n");
assert.match(
  e2eLauncherSource,
  /UPDATES_APPLY_DISABLED: "true"/u,
  "the e2e servers must hard-disable server-side update application (#5646)",
);
// The route, the update check it reports from, and the checkout work it applies with.
const updatesRoutesSource = [
  "packages/server/src/routes/updates.routes.ts",
  "packages/server/src/services/updates/update-check.ts",
  "packages/server/src/platform/update-checkout.ts",
]
  .map((path) => readFileSync(join(repositoryRoot, path), "utf8"))
  .join("\n")
  .replace(/\r\n/gu, "\n");
assert.match(
  updatesRoutesSource,
  /const applyHardDisabled = isUpdatesApplyHardDisabled\(\);\s*const devBranchCheckout =\s*!channelDelisted && !isChannelCheckoutBranch\(currentBranch, listedChannelBranches\(\)\);\s*if \(applyHardDisabled \|\| devBranchCheckout\) \{/u,
  "the apply route must hard-refuse BEFORE the ordinary gate so no bypass can reach a dev checkout",
);
assert.match(
  updatesRoutesSource,
  /const installStep = getUpdateInstallStep\(serverPlatform\);\s*await runPinnedPnpm\(root, installStep\.args, 300_000, installStep\.env\);/u,
  "the apply route must run the platform's install step (#7214)",
);
assert.match(
  updatesRoutesSource,
  /env: \{ \.\.\.process\.env, \.\.\.env \},/u,
  "runPinnedPnpm must pass the install step's environment to pnpm (#7214)",
);
assert.match(
  updatesRoutesSource,
  /"hard-disabled"[\s\S]{0,80}"dev-branch"/u,
  "the reason union must carry both refusal reasons",
);
assert.match(
  updatesRoutesSource,
  /gitInstall \? currentBranch : null/u,
  "the check route must thread the branch into the availability preview (#5646)",
);
assert.match(
  updatesRoutesSource,
  /if \(hardDisabled \|\| \(!delisted && !isChannelCheckoutBranch\(currentBranch, listedChannelBranches\(\)\)\)\)/u,
  "the preview must use the apply route's refusal precedence (hard-disabled first)",
);
const settingsPanelSource = readFileSync(
  join(repositoryRoot, "packages/client/src/components/panels/SettingsPanel.tsx"),
  "utf8",
).replace(/\r\n/gu, "\n");
assert.match(
  settingsPanelSource,
  /applyUnavailableReason === "hard-disabled"/u,
  "the client must explain the hard-disabled refusal instead of suggesting UPDATES_APPLY_ENABLED=true",
);
assert.match(
  settingsPanelSource,
  /applyUnavailableReason === "dev-branch"/u,
  "the client must explain the development-branch refusal",
);

assert.equal(isUpdateChannelSwitch("docker", "stable", "staging"), true);
assert.equal(isUpdateChannelSwitch("docker", "staging", "staging"), false);
assert.equal(isUpdateChannelSwitch("git", "stable", "staging"), true);
assert.equal(isUpdateChannelSwitch("standalone", "stable", "staging"), false);
assert.equal(isUpdateChannelSwitch("git", "overhaul", "staging"), true);
assert.deepEqual(resolveDockerChannelImageTags("ghcr.io/pasta-devs/marinara-engine", "2.4.3", "overhaul"), {
  dockerImage: "ghcr.io/pasta-devs/marinara-engine",
  dockerImageTag: null,
  dockerLiteImageTag: null,
});
assert.deepEqual(resolveDockerChannelImageTags("ghcr.io/pasta-devs/marinara-engine", "2.4.3", "stable"), {
  dockerImage: "ghcr.io/pasta-devs/marinara-engine",
  dockerImageTag: "ghcr.io/pasta-devs/marinara-engine:2.4.3",
  dockerLiteImageTag: "ghcr.io/pasta-devs/marinara-engine:2.4.3-lite",
});
assert.deepEqual(resolveDockerChannelImageTags("ghcr.io/pasta-devs/marinara-engine", "2.4.3", "staging"), {
  dockerImage: "ghcr.io/pasta-devs/marinara-engine",
  dockerImageTag: "ghcr.io/pasta-devs/marinara-engine:staging",
  dockerLiteImageTag: null,
});
// No image follows a channel other than the built-in two.
assert.deepEqual(resolveDockerChannelImageTags("ghcr.io/pasta-devs/marinara-engine", "2.4.3", "overhaul"), {
  dockerImage: "ghcr.io/pasta-devs/marinara-engine",
  dockerImageTag: null,
  dockerLiteImageTag: null,
});
assert.equal(isGitUpdateApplyAllowed({ updatesApplyEnabled: false, localChannelSwitchRequested: false }), false);
assert.equal(isGitUpdateApplyAllowed({ updatesApplyEnabled: false, localChannelSwitchRequested: true }), true);
assert.equal(isGitUpdateApplyAllowed({ updatesApplyEnabled: true, localChannelSwitchRequested: false }), true);

console.log("Update-apply hardening regression checks passed.");
