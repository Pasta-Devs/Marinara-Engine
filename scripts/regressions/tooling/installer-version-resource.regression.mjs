// `pnpm version:sync` and `pnpm version:check` (scripts/versioning.mjs) on the version resource of the Windows
// installer (win/installer/installer.nsi), which SignPath's artifact configuration checks before it signs.
// regression-layout: source-path the version-bearing files are what the sync writes, so the cases run it on copies.
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { runNamedCases } from "../fixtures/named-cases.ts";

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const NSI = "win/installer/installer.nsi";
const BAT = "win/installer/install.bat";
// Every file the sync reads; the phone apps' files only where they exist.
const FILES = [
  "scripts/versioning.mjs",
  "package.json",
  "packages/client/package.json",
  "packages/server/package.json",
  "packages/shared/package.json",
  "packages/client/public/manifest.json",
  "packages/shared/src/constants/defaults.ts",
  NSI,
  BAT,
  "android/app/build.gradle",
  "mobile/android/app/build.gradle",
  "mobile/ios/App/App.xcodeproj/project.pbxproj",
].filter((file) => existsSync(join(REPO_ROOT, file)));

const read = (root, file) => readFile(join(root, file), "utf8");
const write = (root, file, content) => writeFile(join(root, file), content, "utf8");

// Runs the sync from a copy of the repository's version files, so the copy is what it writes.
async function withCopy(run) {
  const root = await mkdtemp(join(tmpdir(), "installer-version-"));
  try {
    for (const file of FILES) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await copyFile(join(REPO_ROOT, file), join(root, file));
    }
    const versioning = await import(pathToFileURL(join(root, "scripts/versioning.mjs")).href);
    await run(root, versioning);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function setVersion(root, version) {
  const packageJson = await read(root, "package.json");
  await write(root, "package.json", packageJson.replace(/"version": "[^"]+"/, `"version": "${version}"`));
}

const defines = (content) =>
  Object.fromEntries(
    [...content.matchAll(/^!define (APP_VERSION\w*|RELEASE_TAG) "([^"]*)"$/gm)].map((m) => [m[1], m[2]]),
  );

await runNamedCases([
  {
    name: "a version with a suffix keeps it in the product version and four whole numbers in the version numbers",
    run: async () => {
      for (const [version, numbers] of [
        ["2.6.0-beta.1", "2.6.0.0"],
        ["2.6.0+5", "2.6.0.0"],
        ["2.7.1-rc.1+build.7", "2.7.1.0"],
        ["3.1.4", "3.1.4.0"],
      ]) {
        await withCopy(async (root, { checkVersionDrift, syncVersionFiles }) => {
          const banner = await read(root, BAT);
          await setVersion(root, version);
          await syncVersionFiles({ androidVersionCode: 77 });
          assert.deepEqual(defines(await read(root, NSI)), {
            APP_VERSION: version,
            APP_VERSION_NUMBERS: numbers,
            RELEASE_TAG: `v${version}`,
          });
          const synced = await read(root, NSI);
          // install.bat's banner takes a suffix only until it has one (#11343 fixes that), so it goes back to its
          // first version here and the check reaches installer.nsi.
          await write(root, BAT, banner);
          assert.ok(
            !(await checkVersionDrift({})).mismatches.includes(NSI),
            `${NSI} drifts after a sync to ${version}`,
          );
          await syncVersionFiles({});
          assert.equal(await read(root, NSI), synced);
        });
      }
    },
  },
  {
    name: "a version line in installer.nsi edited by hand fails the check, and the sync puts it back",
    run: () =>
      withCopy(async (root, { checkVersionDrift, syncVersionFiles }) => {
        await setVersion(root, "9.8.7");
        await syncVersionFiles({ androidVersionCode: 77 });
        assert.deepEqual((await checkVersionDrift({})).mismatches, []);
        const synced = await read(root, NSI);
        for (const [key, value] of [
          ["APP_VERSION", "9.8.6"],
          ["APP_VERSION_NUMBERS", "9.8.6.0"],
          ["APP_VERSION_NUMBERS", "9.8.7"],
          ["RELEASE_TAG", "v9.8.6"],
        ]) {
          const edited = synced.replace(new RegExp(`^!define ${key} "[^"]*"$`, "m"), `!define ${key} "${value}"`);
          assert.notEqual(edited, synced);
          await write(root, NSI, edited);
          assert.deepEqual((await checkVersionDrift({})).mismatches, [NSI], `${key} "${value}"`);
          assert.deepEqual((await syncVersionFiles({})).changed, [NSI]);
          assert.equal(await read(root, NSI), synced);
        }
      }),
  },
]);
