import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  LATEST_RELEASE_URL,
  checkForLauncherUpdate,
  getVersionFromReleaseUrl,
  isNewerStableVersion,
} from "../../check-launcher-update.mjs";
import {
  resolveLauncherDataDir,
  restoreLauncherDataIfMissing,
  snapshotLauncherData,
} from "../../protect-launcher-data.mjs";
import { workspaceLockfileMatches } from "../../check-workspace-install.mjs";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const releaseUrl = "https://github.com/Pasta-Devs/Marinara-Engine/releases/tag/v2.3.4";
const packageManifest = JSON.parse(readFileSync(join(repositoryRoot, "package.json"), "utf8"));
const pinnedPnpmDescriptor = packageManifest.packageManager?.split("@")[1];
const pinnedPnpmVersion = pinnedPnpmDescriptor?.split("+")[0];

assert.equal(pinnedPnpmVersion, "12.15.0", "The workspace must pin the patched pnpm release");
assert.equal(
  packageManifest.engines?.pnpm,
  "10.33.2 || >=10.34.5",
  "The previous launcher pin must be able to finish the handoff without permitting intermediate versions",
);
assert.equal(
  pinnedPnpmDescriptor,
  "12.15.0+sha512.b3951d6d6ff4a9f13dc7cf56cd28d2b8eb37dbcc9c68e52e1e1191873ea9f82a017287ab50baadc5ccc494f036c67c0e47eb13608c2fa36f47711b61ea128e61",
  "Corepack must verify the exact pnpm 12.15.0 release tarball",
);

const workspaceSource = readFileSync(join(repositoryRoot, "pnpm-workspace.yaml"), "utf8");
assert.match(
  workspaceSource,
  /^pmOnFail: download$/mu,
  "Plain pnpm fallbacks must delegate project commands to the packageManager pin",
);

for (const descriptorBearingPath of [
  "packages/server/src/platform/update-checkout.ts",
  "win/installer/installer.nsi",
]) {
  const descriptorBearingSource = readFileSync(join(repositoryRoot, descriptorBearingPath), "utf8");
  assert.ok(
    descriptorBearingSource.includes(pinnedPnpmDescriptor),
    `${descriptorBearingPath} must keep its compiled fallback aligned with package.json`,
  );
}

for (const versionBearingPath of [
  ".github/workflows/prealpha-platform-builds.yml",
  "Dockerfile.lite",
  "win/installer/installer.nsi",
]) {
  const versionBearingSource = readFileSync(join(repositoryRoot, versionBearingPath), "utf8");
  assert.ok(
    versionBearingSource.includes(pinnedPnpmVersion),
    `${versionBearingPath} must keep its derived version aligned with package.json`,
  );
}

for (const dynamicDescriptorPath of ["start-local.bat", "start.bat", "win/installer/install.bat"]) {
  const dynamicDescriptorSource = readFileSync(join(repositoryRoot, dynamicDescriptorPath), "utf8");
  assert.match(
    dynamicDescriptorSource,
    /packageManager\?\.replace\(\/\^\^pnpm@\//u,
    `${dynamicDescriptorPath} must preserve the anchored packageManager check through cmd parsing`,
  );
  assert.match(
    dynamicDescriptorSource,
    /set "PNPM_VERSION="[\s\S]*if not defined PNPM_VERSION/u,
    `${dynamicDescriptorPath} must reject descriptors that do not contain a version`,
  );
  assert.ok(
    !dynamicDescriptorSource.includes(pinnedPnpmDescriptor),
    `${dynamicDescriptorPath} must read the canonical descriptor instead of duplicating it`,
  );
}

for (const runtimePath of [
  ".github/workflows/prealpha-platform-builds.yml",
  "Dockerfile.lite",
  "packages/server/src/platform/update-checkout.ts",
  "start-local.bat",
  "start-termux.sh",
  "start.bat",
  "start.sh",
  "win/installer/install.bat",
  "win/installer/installer.nsi",
]) {
  const runtimeSource = readFileSync(join(repositoryRoot, runtimePath), "utf8");
  assert.doesNotMatch(runtimeSource, /10\.33\.2/u, `${runtimePath} must not retain the affected pnpm pin`);
}

const windowsInstallerSource = readFileSync(join(repositoryRoot, "win/installer/installer.nsi"), "utf8");
for (const variable of ["2", "3"]) {
  assert.match(
    windowsInstallerSource,
    new RegExp(`Pop \\$${variable}\\s+\\$\\{StrTrimNewLines\\} \\$${variable} "\\$${variable}"`, "u"),
    `The Windows installer must trim git commit output in $${variable} before exact comparison`,
  );
}
assert.match(
  windowsInstallerSource,
  /nsExec::ExecToStack 'cmd \/d \/c pnpm --version 2>nul'[\s\S]*\$\{StrTrimNewLines\} \$CURRENT_PNPM_VERSION "\$CURRENT_PNPM_VERSION"[\s\S]*\$\{If\} \$CURRENT_PNPM_VERSION == "\$\{PNPM_VERSION\}"/u,
  "The Windows installer must reject a global pnpm version that differs from the repository pin",
);
assert.equal(
  windowsInstallerSource.match(/confirmModulesPurge=false install --force --frozen-lockfile/gu)?.length,
  6,
  "Every NSIS installer dependency path must preserve the frozen lockfile",
);
// nsExec::ExecToLog in Unicode NSIS 3.05-3.12 (the installer is built with 3.10) overruns its buffer once a line
// passes 2048 characters, and it drops \r without ending the line. git clone's checkout progress is \r-separated,
// so a non-quiet clone crashed the installer (#10516). Run the installer's own clone commands with progress
// forced on and check the longest line nsExec would collect.
{
  const { spawnSync } = await import("node:child_process");
  const cloneCommands = [...windowsInstallerSource.matchAll(/nsExec::ExecToLog '(git clone [^']+)'/gu)].map(
    (match) => match[1],
  );
  assert.ok(cloneCommands.length > 0, "The Windows installer must clone the release with git");
  const cloneFixture = mkdtempSync(join(tmpdir(), "marinara-installer-clone-"));
  try {
    const gitConfig = join(cloneFixture, "gitconfig");
    writeFileSync(gitConfig, "", "utf8");
    const gitEnv = { ...process.env, GIT_CONFIG_GLOBAL: gitConfig, GIT_CONFIG_NOSYSTEM: "1", GIT_PROGRESS_DELAY: "0" };
    const git = (args, cwd) => {
      const result = spawnSync("git", args, { cwd, env: gitEnv, encoding: "utf8" });
      assert.equal(result.status, 0, `git ${args.join(" ")} failed: ${result.stderr}`);
      return result;
    };
    const sourceRepo = join(cloneFixture, "source");
    mkdirSync(sourceRepo);
    for (let index = 0; index < 200; index += 1) {
      writeFileSync(join(sourceRepo, `file-${index}.txt`), `${index}\n`, "utf8");
    }
    git(["init", "-q"], sourceRepo);
    git(["add", "."], sourceRepo);
    git(["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-q", "-m", "x"], sourceRepo);
    git(["tag", "v0.0.0"], sourceRepo);
    cloneCommands.forEach((command, index) => {
      const args = command
        .replaceAll("${RELEASE_TAG}", "v0.0.0")
        .replaceAll("${REPO_URL}", sourceRepo)
        .replaceAll("$CLONE_DIR", join(cloneFixture, `clone-${index}`))
        .match(/"[^"]*"|\S+/gu)
        .map((token) => token.replace(/^"(.*)"$/u, "$1"));
      assert.equal(args.shift(), "git");
      const result = git(args, cloneFixture);
      const longestLine = Math.max(
        ...`${result.stdout}${result.stderr}`.split("\n").map((line) => line.replaceAll("\r", "").length),
      );
      assert.ok(
        longestLine < 2048,
        `"${command}" printed a ${longestLine}-character line, which crashes nsExec::ExecToLog`,
      );
    });
  } finally {
    rmSync(cloneFixture, { recursive: true, force: true });
  }
}

const batchInstallerSource = readFileSync(join(repositoryRoot, "win/installer/install.bat"), "utf8");
const freshCloneStart = batchInstallerSource.indexOf('set "FRESH_CLONE_CREATED=0"');
const freshCloneCommand = batchInstallerSource.indexOf("git clone --branch", freshCloneStart);
const batchCommitPinGuard = batchInstallerSource.indexOf("if not defined MARINARA_RELEASE_COMMIT (");
const freshCloneAuthorization = batchInstallerSource.indexOf(
  'if not exist "%INSTALL_DIR%\\" set "FRESH_CLONE_CREATED=1"',
  freshCloneStart,
);
assert.ok(
  batchCommitPinGuard >= 0 && batchCommitPinGuard < freshCloneStart,
  "The standalone batch installer must require an exact release commit before any clone can begin",
);
assert.match(
  batchInstallerSource,
  /if not defined MARINARA_RELEASE_COMMIT \([\s\S]*goto :fatal[\s\S]*set "RELEASE_COMMIT=%MARINARA_RELEASE_COMMIT%"/u,
  "The standalone batch installer must stop instead of falling back to an unpinned release tag",
);
assert.match(
  windowsInstallerSource,
  /!ifndef RELEASE_COMMIT\s+!error "RELEASE_COMMIT must pin the exact release commit"\s+!endif\s+!if "\$\{RELEASE_COMMIT\}" == ""\s+!error "RELEASE_COMMIT must not be empty"\s+!endif/u,
  "Manual NSIS builds must fail unless RELEASE_COMMIT is a non-empty pin",
);
assert.doesNotMatch(
  windowsInstallerSource,
  /!define RELEASE_COMMIT ""/u,
  "The NSIS installer must not fall back to an unpinned release tag",
);
assert.ok(
  freshCloneStart >= 0 && freshCloneAuthorization >= freshCloneStart && freshCloneAuthorization < freshCloneCommand,
  "Fresh-clone cleanup must be authorized only when the install directory did not exist before cloning",
);
assert.equal(
  batchInstallerSource.match(/set "FRESH_CLONE_CREATED=1"/gu)?.length,
  1,
  "A successful clone into a pre-existing directory must not become cleanup-authorized",
);
assert.match(
  batchInstallerSource,
  /if not defined NEW_HEAD \(\s+call :discard_unverified_fresh_clone[\s\S]*if \/I not "!NEW_HEAD!"=="%RELEASE_COMMIT%" \(\s+set "RECEIVED_HEAD=[^\n]+\s+call :discard_unverified_fresh_clone/u,
  "The batch installer must discard an unverified fresh clone before either verification failure exits",
);
assert.match(
  batchInstallerSource,
  /:discard_unverified_fresh_clone[\s\S]*if not "!FRESH_CLONE_CREATED!"=="1" goto :eof[\s\S]*rmdir \/s \/q "%INSTALL_DIR%"/u,
  "Fresh-clone cleanup must be limited to the install tree created by this run",
);
assert.match(
  batchInstallerSource.slice(freshCloneCommand, batchInstallerSource.indexOf("cd /d", freshCloneCommand)),
  /if errorlevel 1 \(\s+call :discard_unverified_fresh_clone/u,
  "A failed clone must clean a partial tree when this installer created its target directory",
);
const batchInstallerDeps = batchInstallerSource.indexOf(":deps");
const batchInstallerDescriptorLookup = batchInstallerSource.indexOf("packageManager?.replace", batchInstallerDeps);
const batchInstallerInstall = batchInstallerSource.indexOf(
  "call :run_pnpm install --force --frozen-lockfile",
  batchInstallerDescriptorLookup,
);
assert.ok(batchInstallerDeps >= 0, "The batch installer must define its dependency-install phase");
assert.ok(
  batchInstallerDescriptorLookup > batchInstallerDeps,
  "The batch installer must read the pnpm descriptor from the checked-out release",
);
assert.ok(
  batchInstallerInstall > batchInstallerDescriptorLookup,
  "The batch installer must resolve the checked-out descriptor before its frozen dependency install",
);
const installNodeLabel = batchInstallerSource.indexOf("\n:install_node");
const nodeOkLabel = batchInstallerSource.indexOf("\n:node_ok", installNodeLabel);
assert.match(
  batchInstallerSource.slice(batchInstallerSource.indexOf(":: -- Node.js --"), installNodeLabel),
  /if !NODE_MAJOR! GEQ 27/u,
  "The batch installer must reject Node.js versions above the supported range before installation",
);
assert.match(
  batchInstallerSource.slice(batchInstallerSource.indexOf("call :refresh_path", installNodeLabel), nodeOkLabel),
  /if !NODE_MAJOR! GEQ 27/u,
  "The batch installer must reject Node.js versions above the supported range after installation",
);

const troubleshootingSource = readFileSync(join(repositoryRoot, "docs/TROUBLESHOOTING.md"), "utf8");
assert.match(troubleshootingSource, /npm install -g pnpm@12\.15\.0/u);
assert.match(
  troubleshootingSource,
  /older global pnpm does not need to be replaced first/u,
  "Troubleshooting must explain recovery without first replacing global pnpm",
);

assert.equal(getVersionFromReleaseUrl(releaseUrl), "2.3.4");
assert.equal(getVersionFromReleaseUrl(LATEST_RELEASE_URL), null);
assert.equal(getVersionFromReleaseUrl("https://example.com/releases/tag/v9.9.9"), null);
assert.equal(isNewerStableVersion("2.3.3", "2.3.4"), true);
assert.equal(isNewerStableVersion("2.3.4", "2.3.4"), false);
assert.equal(isNewerStableVersion("2.4.0", "2.3.4"), false);
assert.equal(isNewerStableVersion("development", "2.3.4"), false);

const reminder = await checkForLauncherUpdate({
  currentVersion: "2.3.3",
  fetchImpl: async (url, options) => {
    assert.equal(url, LATEST_RELEASE_URL);
    assert.equal(options.method, "HEAD");
    assert.equal(options.redirect, "follow");
    return { ok: true, url: releaseUrl };
  },
});
assert.match(reminder, /Marinara Engine v2\.3\.4 is available/);
assert.match(reminder, /installed: v2\.3\.3/);
assert.match(reminder, /Automatic updates are disabled/);
assert.match(reminder, new RegExp(releaseUrl.replaceAll(".", "\\.")));

const currentReminder = await checkForLauncherUpdate({
  currentVersion: "2.3.4",
  fetchImpl: async () => ({ ok: true, url: releaseUrl }),
});
assert.equal(currentReminder, null);

const unavailableReminder = await checkForLauncherUpdate({
  currentVersion: "2.3.3",
  fetchImpl: async () => ({ ok: false, url: LATEST_RELEASE_URL }),
});
assert.equal(unavailableReminder, null);

function assertPosixReminderRouting(launcherName) {
  const launcherSource = readFileSync(join(repositoryRoot, launcherName), "utf8");
  const updateBlockStart = launcherSource.indexOf("# ── Auto-update from Git ──");
  assert.notEqual(updateBlockStart, -1, `${launcherName} must define its update decision block`);

  const updateBlock = launcherSource.slice(updateBlockStart);
  const skipBranch = updateBlock.indexOf('if [ "$SKIP_UPDATE" = "1" ]; then');
  const disabledBranch = updateBlock.indexOf('elif [ "$AUTO_UPDATE_DISABLED" = "1" ]; then');
  const reminderInvocation = updateBlock.indexOf("node scripts/check-launcher-update.mjs");
  const enabledUpdateBranch = updateBlock.indexOf('elif [ -d ".git" ]; then');

  assert.ok(skipBranch >= 0, `${launcherName} must handle --skip-update first`);
  assert.ok(disabledBranch > skipBranch, `${launcherName} must keep the reminder after --skip-update`);
  assert.ok(
    reminderInvocation > disabledBranch,
    `${launcherName} must invoke the reminder only after automatic updates are found disabled`,
  );
  assert.ok(
    enabledUpdateBranch > reminderInvocation,
    `${launcherName} must keep the reminder out of the automatic-update-enabled branch`,
  );
  assert.equal(
    updateBlock.match(/node scripts\/check-launcher-update\.mjs/gu)?.length,
    1,
    `${launcherName} must have exactly one reminder invocation`,
  );
}

assertPosixReminderRouting("start.sh");
assertPosixReminderRouting("start-termux.sh");

const termuxLauncherSource = readFileSync(join(repositoryRoot, "start-termux.sh"), "utf8");
assert.match(
  termuxLauncherSource,
  /cd "\$\(dirname "\$0"\)"[\s\S]*?export GIT_TERMINAL_PROMPT=0/u,
  "The Termux launcher must disable interactive Git credential prompts before update checks",
);

const windowsLauncherSource = readFileSync(join(repositoryRoot, "start.bat"), "utf8");
assert.match(windowsLauncherSource, /check-launcher-update\.mjs/u);
assert.match(
  windowsLauncherSource,
  /if not exist "\.git" \(\s*echo  \[OK\] Not a Git checkout; automatic updates and commit-based stale-build checks are unavailable\. Version checks will still run\.\s*goto :skip_update\s*\)/u,
  "start.bat must distinguish unavailable Git checks from the retained version check",
);

for (const launcherName of ["start.sh", "start-termux.sh", "start.bat"]) {
  const launcherSource = readFileSync(join(repositoryRoot, launcherName), "utf8");
  assert.doesNotMatch(launcherSource, /pnpm install --force/u, `${launcherName} must not force dependency reinstalls`);
  assert.match(launcherSource, /install --frozen-lockfile --prefer-offline/u);
  assert.match(launcherSource, /protect-launcher-data\.mjs snapshot/u);
  assert.match(launcherSource, /protect-launcher-data\.mjs restore-if-missing/u);
  assert.match(launcherSource, /does not match required/u, `${launcherName} must reject a mismatched global pnpm`);
  assert.doesNotMatch(launcherSource, /10\.33\.2/u, `${launcherName} must not retain the affected pnpm pin`);
}

for (const launcherName of ["start.sh", "start-termux.sh"]) {
  const launcherSource = readFileSync(join(repositoryRoot, launcherName), "utf8");
  const updateSuccess = launcherSource.indexOf('echo "  [OK] Updated to');
  const refreshedRunner = launcherSource.indexOf("if ! resolve_pnpm_runner; then", updateSuccess);
  const refreshedInstall = launcherSource.indexOf("install_workspace_dependencies", refreshedRunner);
  const resolutionFailure = launcherSource.indexOf("PNPM_RESOLUTION_FAILED=1", updateSuccess);
  const dataRestore = launcherSource.indexOf("restore-if-missing", resolutionFailure);
  const resolutionAbort = launcherSource.indexOf('if [ "${PNPM_RESOLUTION_FAILED:-0}" = "1" ]', dataRestore);

  assert.ok(updateSuccess >= 0, `${launcherName} must identify a successful checkout update`);
  assert.ok(refreshedRunner > updateSuccess, `${launcherName} must reload the pnpm pin after updating the checkout`);
  assert.ok(
    refreshedInstall > refreshedRunner,
    `${launcherName} must refresh the pnpm runner before its first post-update dependency install`,
  );
  assert.ok(resolutionFailure > updateSuccess, `${launcherName} must record a post-update pnpm resolution failure`);
  assert.ok(dataRestore > resolutionFailure, `${launcherName} must restore protected data after resolution failure`);
  assert.ok(resolutionAbort > dataRestore, `${launcherName} must abort only after protected data is restored`);
}

{
  const updateSuccess = windowsLauncherSource.indexOf("echo  [OK] Updated to latest version");
  const refreshedRunner = windowsLauncherSource.indexOf("call :resolve_pnpm_runner", updateSuccess);
  const refreshedInstall = windowsLauncherSource.indexOf(
    "call :run_pnpm install --frozen-lockfile --prefer-offline",
    refreshedRunner,
  );
  const resolutionFailure = windowsLauncherSource.indexOf('set "PNPM_RESOLUTION_FAILED=1"', updateSuccess);
  const dataRestore = windowsLauncherSource.indexOf("restore-if-missing", resolutionFailure);
  const resolutionAbort = windowsLauncherSource.indexOf('if "!PNPM_RESOLUTION_FAILED!"=="1"', dataRestore);

  assert.ok(updateSuccess >= 0, "start.bat must identify a successful checkout update");
  assert.ok(refreshedRunner > updateSuccess, "start.bat must reload the pnpm pin after updating the checkout");
  assert.ok(
    refreshedInstall > refreshedRunner,
    "start.bat must refresh the pnpm runner before its first post-update dependency install",
  );
  assert.ok(resolutionFailure > updateSuccess, "start.bat must record a post-update pnpm resolution failure");
  assert.ok(dataRestore > resolutionFailure, "start.bat must restore protected data after resolution failure");
  assert.ok(resolutionAbort > dataRestore, "start.bat must abort only after protected data is restored");
}

const devSource = readFileSync(join(repositoryRoot, "scripts/dev.mjs"), "utf8");
assert.match(devSource, /check-workspace-install\.mjs/u);
assert.match(devSource, /\["install", "--frozen-lockfile"\]/u);
assert.match(devSource, /detached: process\.platform !== "win32"/u);
assert.match(devSource, /process\.kill\(-child\.pid, signal\)/u);
assert.match(devSource, /Reusing it and starting the client\./u);

// macOS's long per-user TMPDIR exceeds AF_UNIX's 103-byte path limit here.
// Keep this fixture short so it still exercises copying a real live socket.
const fixtureRoot = mkdtempSync(join(process.platform === "darwin" ? "/tmp" : tmpdir(), "marinara-launcher-data-"));
const fixtureBackupRoot = resolve(fixtureRoot, "..", `${basename(fixtureRoot)}-backups`);
try {
  const installFixtureRoot = join(fixtureRoot, "install-check");
  const installedLockfileDir = join(installFixtureRoot, "node_modules", ".pnpm");
  mkdirSync(installedLockfileDir, { recursive: true });
  assert.equal(workspaceLockfileMatches(installFixtureRoot), false);

  writeFileSync(join(installFixtureRoot, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  writeFileSync(join(installedLockfileDir, "lock.yaml"), "lockfileVersion: '9.0'\n");
  assert.equal(workspaceLockfileMatches(installFixtureRoot), true);

  writeFileSync(join(installFixtureRoot, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\r\n");
  assert.equal(workspaceLockfileMatches(installFixtureRoot), true);

  writeFileSync(join(installFixtureRoot, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\r");
  assert.equal(workspaceLockfileMatches(installFixtureRoot), true);

  writeFileSync(join(installedLockfileDir, "lock.yaml"), "lockfileVersion: '8.0'\n");
  assert.equal(workspaceLockfileMatches(installFixtureRoot), false);

  const workspaceStore = join(installFixtureRoot, ".pnpm");
  mkdirSync(workspaceStore);
  writeFileSync(join(workspaceStore, "lock.yaml"), "lockfileVersion: '9.0'\n");
  writeFileSync(
    join(installFixtureRoot, "pnpm-lock.yaml"),
    "---\nlockfileVersion: '9.0'\nimporters:\n  .:\n    packageManagerDependencies: {}\n---\nlockfileVersion: '9.0'\n",
  );
  assert.equal(workspaceLockfileMatches(installFixtureRoot), true, "pnpm 12 stores only the project lock document");
  writeFileSync(join(workspaceStore, "lock.yaml"), "lockfileVersion: '9.0'\npackages: { stale: {} }\n");
  assert.equal(
    workspaceLockfileMatches(installFixtureRoot),
    false,
    "A stale project store still requires installation",
  );

  const defaultDataDir = await resolveLauncherDataDir({ root: fixtureRoot, env: {} });
  mkdirSync(defaultDataDir, { recursive: true });
  writeFileSync(join(defaultDataDir, "characters.json"), '{"name":"Preserved"}\n');
  const capabilityPackagesDir = join(defaultDataDir, "capability-packages");
  const capabilityRuntimeDependencies = join(fixtureRoot, "runtime-node-modules");
  mkdirSync(capabilityPackagesDir, { recursive: true });
  mkdirSync(capabilityRuntimeDependencies, { recursive: true });
  writeFileSync(join(capabilityPackagesDir, "installed.json"), '{"preserved":true}\n');
  writeFileSync(join(capabilityRuntimeDependencies, "runtime.js"), "export {};\n");
  const runtimeSnapshots = join(defaultDataDir, "capability-runtime-snapshots");
  mkdirSync(runtimeSnapshots, { recursive: true });
  symlinkSync(
    capabilityRuntimeDependencies,
    join(runtimeSnapshots, "node_modules"),
    process.platform === "win32" ? "junction" : "dir",
  );
  for (const downloadableDir of ["models", "sidecar-runtime"]) {
    const path = join(defaultDataDir, downloadableDir);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, "downloaded.bin"), "downloaded runtime data\n");
  }
  const galleryDir = join(defaultDataDir, "gallery");
  mkdirSync(galleryDir, { recursive: true });
  writeFileSync(join(galleryDir, "selfie.png"), "irreplaceable user data\n");
  // #9861: the daily automatic backups are zips of the data itself; manual and
  // pre-import backups sit next to them and may be the only copy of older data.
  const userBackupsDir = join(defaultDataDir, "backups");
  const automaticBackupNames = [
    "marinara-automatic-backup.zip",
    "marinara-automatic-backup.zip.pending",
    "marinara-automatic-backup.zip.previous",
    "marinara-automatic-backup-2026-07-21T12-00-00-000Z-ab12cd34.zip",
  ];
  mkdirSync(join(userBackupsDir, "marinara-backup-2026-07-22_12-00-00"), { recursive: true });
  for (const name of automaticBackupNames) writeFileSync(join(userBackupsDir, name), "automatic backup\n");
  writeFileSync(join(userBackupsDir, "marinara-backup-2026-07-22_12-00-00", "marinara-profile.zip"), "manual backup\n");
  writeFileSync(
    join(userBackupsDir, "marinara-before-import-2026-07-22T12-00-00-000Z-ab12cd34.zip"),
    "pre-import backup\n",
  );
  // #6046: a server that is still running (or died without releasing its lease)
  // leaves the writer lease behind, including the live.sock liveness socket.
  // fs.cp cannot copy a socket, so the snapshot used to abort and the launcher
  // skipped the update. Unix sockets need a real listener; Windows has no
  // filesystem socket entry, so only the directory exclusion is exercised there.
  const storageDir = join(defaultDataDir, "storage");
  const writerLeaseDir = join(storageDir, ".writer-lease");
  mkdirSync(writerLeaseDir, { recursive: true });
  writeFileSync(join(storageDir, "characters.json"), '{"sharded":true}\n');
  writeFileSync(join(writerLeaseDir, "owner.json"), '{"pid":12,"hostId":null}\n');
  const livenessSocket = process.platform === "win32" ? null : createServer();
  if (livenessSocket) {
    await new Promise((resolvePromise, rejectPromise) => {
      livenessSocket.once("error", rejectPromise);
      livenessSocket.listen(join(writerLeaseDir, "live.sock"), resolvePromise);
    });
  }
  symlinkSync(
    capabilityRuntimeDependencies,
    join(capabilityPackagesDir, "node_modules"),
    process.platform === "win32" ? "junction" : "dir",
  );

  const snapshot = await snapshotLauncherData({
    root: fixtureRoot,
    backupRoot: fixtureBackupRoot,
    env: {},
    now: new Date("2026-07-23T12:00:00.000Z"),
  });
  assert.equal(snapshot.created, true);
  const snapshotCapabilityPackages = join(snapshot.backupDir, "data", "capability-packages");
  assert.equal(
    readFileSync(join(snapshotCapabilityPackages, "installed.json"), "utf8"),
    '{"preserved":true}\n',
    "Launcher snapshots must preserve installed capability-package metadata",
  );
  assert.equal(
    existsSync(join(snapshotCapabilityPackages, "node_modules")),
    false,
    "Launcher snapshots must omit the generated capability runtime junction",
  );
  assert.equal(
    existsSync(join(snapshot.backupDir, "data", "capability-runtime-snapshots")),
    false,
    "Launcher snapshots must omit verified runtime copies and native dependency links",
  );
  for (const downloadableDir of ["models", "sidecar-runtime"]) {
    assert.equal(
      existsSync(join(snapshot.backupDir, "data", downloadableDir)),
      false,
      `Launcher snapshots must omit re-downloadable ${downloadableDir} data`,
    );
  }
  assert.equal(
    readFileSync(join(snapshot.backupDir, "data", "gallery", "selfie.png"), "utf8"),
    "irreplaceable user data\n",
    "Launcher snapshots must keep user-created media",
  );
  assert.equal(
    readFileSync(join(snapshot.backupDir, "data", "storage", "characters.json"), "utf8"),
    '{"sharded":true}\n',
    "Launcher snapshots must keep sharded storage tables",
  );
  assert.equal(
    existsSync(join(snapshot.backupDir, "data", "storage", ".writer-lease")),
    false,
    "Launcher snapshots must omit the per-process storage writer lease (#6046)",
  );
  for (const name of automaticBackupNames) {
    assert.equal(
      existsSync(join(snapshot.backupDir, "data", "backups", name)),
      false,
      `Launcher snapshots must not copy the automatic backup ${name} (#9861)`,
    );
  }
  assert.equal(
    readFileSync(
      join(snapshot.backupDir, "data", "backups", "marinara-backup-2026-07-22_12-00-00", "marinara-profile.zip"),
      "utf8",
    ),
    "manual backup\n",
    "Launcher snapshots must keep manual backups",
  );
  assert.equal(
    readFileSync(
      join(snapshot.backupDir, "data", "backups", "marinara-before-import-2026-07-22T12-00-00-000Z-ab12cd34.zip"),
      "utf8",
    ),
    "pre-import backup\n",
    "Launcher snapshots must keep the pre-import backup behind Undo Last Import",
  );
  if (livenessSocket) {
    await new Promise((resolvePromise) => livenessSocket.close(resolvePromise));
  }

  rmSync(defaultDataDir, { recursive: true, force: true });
  const restore = await restoreLauncherDataIfMissing({ root: fixtureRoot, backupRoot: fixtureBackupRoot, env: {} });
  assert.equal(restore.restored, true);
  assert.equal(readFileSync(join(defaultDataDir, "characters.json"), "utf8"), '{"name":"Preserved"}\n');
  assert.equal(
    readFileSync(join(defaultDataDir, "capability-packages", "installed.json"), "utf8"),
    '{"preserved":true}\n',
  );
  assert.equal(existsSync(join(defaultDataDir, "capability-packages", "node_modules")), false);
  assert.equal(readFileSync(join(defaultDataDir, "gallery", "selfie.png"), "utf8"), "irreplaceable user data\n");
  assert.equal(existsSync(join(defaultDataDir, "models")), false);
  assert.equal(existsSync(join(defaultDataDir, "sidecar-runtime")), false);

  writeFileSync(join(fixtureRoot, ".env"), "DATA_DIR=../custom-data\n");
  assert.equal(
    await resolveLauncherDataDir({ root: fixtureRoot, env: {} }),
    resolve(fixtureRoot, "packages/server", "../custom-data"),
  );
} finally {
  rmSync(fixtureRoot, { recursive: true, force: true });
  rmSync(fixtureBackupRoot, { recursive: true, force: true });
}

// Issue #3997 — the run-directly guard must build its comparison URL with
// pathToFileURL. new URL(process.argv[1], "file:") parses a Windows drive
// prefix such as "D:" as the URL scheme, so fileURLToPath threw
// ERR_INVALID_URL_SCHEME at module load and the launcher skipped the update
// snapshot on Windows.
for (const script of ["scripts/protect-launcher-data.mjs", "scripts/read-launcher-env.mjs"]) {
  const source = readFileSync(resolve(repositoryRoot, script), "utf8");
  assert.doesNotMatch(
    source,
    /new URL\(process\.argv/u,
    `${script} must not parse process.argv[1] with new URL(..., "file:")`,
  );
  assert.match(
    source,
    /import\.meta\.url === pathToFileURL\(process\.argv\[1\]\)\.href/u,
    `${script} must compare import.meta.url against pathToFileURL(process.argv[1])`,
  );
}
{
  const { spawnSync } = await import("node:child_process");
  // Running the script directly must evaluate the guard without throwing and
  // reach main(), which rejects missing arguments with its usage error.
  const direct = spawnSync(process.execPath, [resolve(repositoryRoot, "scripts/protect-launcher-data.mjs")], {
    encoding: "utf8",
  });
  assert.equal(direct.status, 1, "Direct execution must reach main() and fail with the usage error");
  assert.match(direct.stderr + direct.stdout, /Usage: node scripts\/protect-launcher-data\.mjs/u);
  assert.doesNotMatch(direct.stderr, /ERR_INVALID_URL_SCHEME/u);
}

// A test branch rebased or force-pushed on GitHub moves forward on its own only when the local copy has
// no commits of its own (HEAD was once a GitHub tip of the branch); local commits keep the old "not updated" path.
for (const launcherName of ["start.sh", "start-termux.sh"]) {
  const launcherSource = readFileSync(join(repositoryRoot, launcherName), "utf8");
  const helper = launcherSource.match(/^head_only_has_remote_commits\(\) \{[\s\S]*?^\}$/mu)?.[0];
  assert.ok(helper, `${launcherName} must define head_only_has_remote_commits`);
  assert.match(launcherSource, /FEATURE_BRANCH_REWRITTEN=1[\s\S]*git reset --hard "\$TARGET_HEAD"/u);
  const work = mkdtempSync(join(tmpdir(), "marinara-rewrite-"));
  try {
    const script = `set -e
${helper}
g() { git -c user.name=t -c user.email=t@t -c commit.gpgsign=false "$@"; }
put() { echo "$1" > "$1.txt" && git add "$1.txt" && g commit -q -m "$1"; }
fetch_tester() { git fetch -q origin "+refs/heads/tester:refs/remotes/origin/tester"; }
cd "${work}"
git init -q --bare -b tester remote.git
git clone -q remote.git seed 2>/dev/null
cd seed && g checkout -q -b tester && put a && put b && g push -q origin tester && cd ..
git clone -q -b tester remote.git user
# Rebased on GitHub: the user's tip (b) is gone and its files differ from every new commit.
cd seed && g reset -q --hard HEAD~1 && put b2 && g push -q -f origin tester && cd ..
cd user && fetch_tester
if git merge-base --is-ancestor HEAD origin/tester; then echo "unexpected-ff"; exit 1; fi
head_only_has_remote_commits origin/tester tester && echo rebased-clean || echo rebased-blocked
put mine
head_only_has_remote_commits origin/tester tester && echo own-clean || echo own-blocked
cd ..
# Reworded on GitHub (same files, new commit ids), with no reflog to go by.
git clone -q -b tester remote.git user2
cd user2 && git reflog expire --expire=now --all
cd ../seed && g commit -q --amend -m b3 && g push -q -f origin tester && cd ../user2
fetch_tester && git reflog expire --expire=now --all
head_only_has_remote_commits origin/tester tester && echo reworded-clean || echo reworded-blocked
put mine2
head_only_has_remote_commits origin/tester tester && echo own2-clean || echo own2-blocked
`;
    const { spawnSync: runBash } = await import("node:child_process");
    const result = runBash("bash", ["-c", script], { encoding: "utf8" });
    assert.equal(result.status, 0, `${launcherName} rewrite check failed: ${result.stderr}${result.stdout}`);
    assert.match(result.stdout, /rebased-clean/u, `${launcherName} must follow a rewritten test branch`);
    assert.match(result.stdout, /own-blocked/u, `${launcherName} must never reset away local commits`);
    assert.match(result.stdout, /own2-blocked/u, `${launcherName} must never reset away local commits`);
    assert.match(result.stdout, /reworded-clean/u, `${launcherName} must follow a reworded history with the same files`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

console.log("Launcher update reminder regressions passed.");
