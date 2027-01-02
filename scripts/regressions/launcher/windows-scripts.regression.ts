// Windows launcher and build scripts: start.bat detects Node by running it, reads the checkout's commit and cleans
// each workspace, and the build and update scripts never pass an argument array through a Windows shell.
// regression-layout: source-path the scripts' own text is checked: no call site may combine an argument array
// with shell: true.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORY_ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const windowsLauncherSource = readFileSync(join(REPOSITORY_ROOT, "start.bat"), "utf8");
assert.match(windowsLauncherSource, /node --version >nul 2>&1/u);
assert.doesNotMatch(windowsLauncherSource, /where node >nul 2>&1/u);
for (const workspace of ["shared", "server", "client"]) {
  assert.match(windowsLauncherSource, new RegExp(`--filter @marinara-engine/${workspace} run clean`, "u"));
}
for (const relativePath of [
  "packages/client/scripts/build.mjs",
  "packages/server/src/config/build-info.ts",
  "packages/server/src/platform/update-checkout.ts",
  "packages/server/src/services/mari-db/mari-db.service.ts",
  "scripts/check-tracked-installers.mjs",
  "scripts/ensure-native-deps.mjs",
]) {
  const source = readFileSync(join(REPOSITORY_ROOT, relativePath), "utf8");
  assert.doesNotMatch(
    source,
    /shell:\s*process\.platform\s*===\s*"win32"/u,
    `${relativePath} must not pass an argument array through shell: true on Windows`,
  );
}

// cmd splits an unquoted "=" inside a for /f command, which left the commit empty and skipped the stale-build check.
if (process.platform === "win32") {
  const commitLookup = windowsLauncherSource.split(/\r?\n/u).find((line) => line.includes('set "SOURCE_COMMIT='));
  assert.ok(commitLookup, "start.bat must look up the checkout's commit");
  const probeDir = mkdtempSync(join(tmpdir(), "marinara-launcher-commit-"));
  try {
    const probe = join(probeDir, "probe.bat");
    writeFileSync(probe, ["@echo off", commitLookup, "echo [%SOURCE_COMMIT%]", ""].join("\r\n"));
    const output = execFileSync("cmd.exe", ["/d", "/c", probe], { cwd: REPOSITORY_ROOT, encoding: "utf8" });
    const expected = execFileSync("git", ["rev-parse", "--short=12", "HEAD"], {
      cwd: REPOSITORY_ROOT,
      encoding: "utf8",
    });
    assert.equal(output.trim(), `[${expected.trim()}]`);
  } finally {
    rmSync(probeDir, { recursive: true, force: true });
  }
}
