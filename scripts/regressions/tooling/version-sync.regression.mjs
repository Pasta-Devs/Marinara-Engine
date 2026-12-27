// `pnpm version:sync` and `pnpm version:check` (scripts/versioning.mjs) on a copy of the version files: the phone apps'
// version and build number (#11270), the Windows installer's version resource, and the Termux APK's lines as before.
// regression-layout: source-path the version-bearing files are what the sync writes, so the cases run it on copies.
import assert from "node:assert/strict";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  androidAppVersionCode,
  checkVersionDrift,
  phoneAppVersion,
  REPO_ROOT,
  syncVersionFiles,
} from "../../versioning.mjs";
import { runNamedCases } from "../fixtures/named-cases.ts";

const TERMUX = "android/app/build.gradle";
const ANDROID = "mobile/android/app/build.gradle";
const XCODE = "mobile/ios/App/App.xcodeproj/project.pbxproj";
const NSI = "win/installer/installer.nsi";
const FILES = [
  "package.json",
  "packages/client/package.json",
  "packages/server/package.json",
  "packages/shared/package.json",
  "packages/client/public/manifest.json",
  "packages/shared/src/constants/defaults.ts",
  NSI,
  "win/installer/install.bat",
  TERMUX,
  ANDROID,
  XCODE,
];

const read = (root, file) => readFile(join(root, file), "utf8");
const write = (root, file, content) => writeFile(join(root, file), content, "utf8");

async function withCopy(run) {
  const root = await mkdtemp(join(tmpdir(), "version-sync-"));
  try {
    for (const file of FILES) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await copyFile(join(REPO_ROOT, file), join(root, file));
    }
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

async function setVersion(root, version) {
  const packageJson = await read(root, "package.json");
  await write(root, "package.json", packageJson.replace(/"version": "[^"]+"/, `"version": "${version}"`));
}

async function snapshot(root) {
  return Promise.all(FILES.map((file) => read(root, file)));
}

// Each line that starts with a key (after its indentation) gets the new value; every other byte stays.
function withLines(content, replacements) {
  const counts = Object.fromEntries(Object.keys(replacements).map((key) => [key, 0]));
  const next = content
    .split("\n")
    .map((line) => {
      const key = Object.keys(replacements).find((name) => line.trimStart().startsWith(`${name} `));
      if (!key) return line;
      counts[key] += 1;
      return line.slice(0, line.indexOf(key)) + replacements[key];
    })
    .join("\n");
  return { next, counts };
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Replaces the nth `KEY = value;` of the project file.
function driftNth(content, key, nth, value) {
  let seen = -1;
  return content.replace(new RegExp(`${key} = [^;]*;`, "g"), (match) => {
    seen += 1;
    return seen === nth ? `${key} = ${value};` : match;
  });
}

await runNamedCases([
  {
    name: "a sync with a build number writes both phone apps' numbers and leaves every other byte",
    run: () =>
      withCopy(async (root) => {
        await setVersion(root, "9.8.7");
        const android = await read(root, ANDROID);
        const xcode = await read(root, XCODE);

        const result = await syncVersionFiles({ androidVersionCode: 77, root });
        assert.equal(result.androidVersionCode, 77);
        assert.ok(result.changed.includes(ANDROID) && result.changed.includes(XCODE), result.changed.join(", "));

        const expectedAndroid = withLines(android, { versionCode: "versionCode 77 * 100000 + workflowRun" });
        assert.equal(expectedAndroid.counts.versionCode, 1);
        assert.equal(await read(root, ANDROID), expectedAndroid.next);
        assert.match(await read(root, ANDROID), /^ {8}versionName engineVersion$/m);

        const expectedXcode = withLines(xcode, {
          MARKETING_VERSION: "MARKETING_VERSION = 9.8.7;",
          CURRENT_PROJECT_VERSION: "CURRENT_PROJECT_VERSION = 77;",
        });
        // The app's Debug and Release, and the UI tests' Debug and Release.
        assert.deepEqual(expectedXcode.counts, { MARKETING_VERSION: 4, CURRENT_PROJECT_VERSION: 4 });
        assert.equal(await read(root, XCODE), expectedXcode.next);

        assert.deepEqual((await syncVersionFiles({ root })).changed, []);
        assert.deepEqual((await checkVersionDrift({ root })).mismatches, []);
      }),
  },
  {
    name: "the Termux APK's two lines and its versionCode as the build number, as before",
    run: () =>
      withCopy(async (root) => {
        await setVersion(root, "9.8.7");
        const termux = await read(root, TERMUX);
        await syncVersionFiles({ androidVersionCode: 77, root });
        const expected = withLines(termux, { versionCode: "versionCode 77", versionName: 'versionName "9.8.7"' }).next;
        assert.equal(
          await read(root, TERMUX),
          expected.replace(/"MARINARA_RELEASE_TAG", "\\"v[^"]+\\""/, '"MARINARA_RELEASE_TAG", "\\"v9.8.7\\""'),
        );

        // Without the flag the build number is the Termux APK's versionCode, set by hand here.
        await write(root, TERMUX, (await read(root, TERMUX)).replace("versionCode 77", "versionCode 61"));
        assert.deepEqual((await checkVersionDrift({ root })).mismatches, [ANDROID, XCODE]);
        const result = await syncVersionFiles({ root });
        assert.equal(result.androidVersionCode, 61);
        assert.deepEqual(result.changed, [ANDROID, XCODE]);
        assert.match(await read(root, TERMUX), /versionCode 61\n/);
        assert.match(await read(root, ANDROID), /versionCode 61 \* 100000 \+ workflowRun\n/);
        assert.deepEqual((await read(root, XCODE)).match(/CURRENT_PROJECT_VERSION = [^;]*;/g), [
          "CURRENT_PROJECT_VERSION = 61;",
          "CURRENT_PROJECT_VERSION = 61;",
          "CURRENT_PROJECT_VERSION = 61;",
          "CURRENT_PROJECT_VERSION = 61;",
        ]);
      }),
  },
  {
    name: "the check names each drifting number by its file, one at a time",
    run: () =>
      withCopy(async (root) => {
        await syncVersionFiles({ androidVersionCode: 77, root });
        assert.deepEqual((await checkVersionDrift({ root })).mismatches, []);

        const drifts = [
          [ANDROID, (content) => content.replace("versionCode 77", "versionCode 1")],
          [TERMUX, (content) => content.replace(/versionName "[^"]+"/, 'versionName "0.0.1"')],
          [NSI, (content) => content.replace(/!define APP_VERSION "[^"]+"/, '!define APP_VERSION "0.0.1"')],
          // The version resource's four numbers, as three or as another version.
          [
            NSI,
            (content) =>
              content.replace(/!define APP_VERSION_NUMBERS "(\d+\.\d+\.\d+)\.0"/, '!define APP_VERSION_NUMBERS "$1"'),
          ],
          [
            NSI,
            (content) =>
              content.replace(/!define APP_VERSION_NUMBERS "[^"]+"/, '!define APP_VERSION_NUMBERS "0.0.1.0"'),
          ],
          [NSI, (content) => content.replace(/!define RELEASE_TAG "[^"]+"/, '!define RELEASE_TAG "v0.0.1"')],
        ];
        for (let nth = 0; nth < 4; nth += 1) {
          drifts.push([XCODE, (content) => driftNth(content, "MARKETING_VERSION", nth, "0.0.0")]);
          drifts.push([XCODE, (content) => driftNth(content, "CURRENT_PROJECT_VERSION", nth, "1")]);
        }
        for (const [file, drift] of drifts) {
          const before = await read(root, file);
          const drifted = drift(before);
          assert.notEqual(drifted, before);
          await write(root, file, drifted);
          assert.deepEqual((await checkVersionDrift({ root })).mismatches, [file]);
          await write(root, file, before);
        }
        assert.deepEqual((await checkVersionDrift({ root })).mismatches, []);
      }),
  },
  {
    name: "a project file without a version build setting, in all or one configuration, fails and the sync writes nothing",
    run: () =>
      withCopy(async (root) => {
        await setVersion(root, "9.8.7");
        const xcode = await read(root, XCODE);
        for (const key of ["MARKETING_VERSION", "CURRENT_PROJECT_VERSION"]) {
          const line = new RegExp(`^\\t*${key} = [^;]*;\\n`, "gm");
          const brokenFiles = [xcode.replace(line, "")];
          for (let nth = 0; nth < 4; nth += 1) {
            let seen = -1;
            brokenFiles.push(xcode.replace(line, (match) => ((seen += 1) === nth ? "" : match)));
          }
          const message = new RegExp(`^mobile/ios/App/App\\.xcodeproj/project\\.pbxproj: Could not find a ${key} `);
          for (const broken of brokenFiles) {
            assert.notEqual(broken, xcode);
            await write(root, XCODE, broken);
            const before = await snapshot(root);
            await assert.rejects(checkVersionDrift({ root }), { message });
            await assert.rejects(syncVersionFiles({ androidVersionCode: 77, root }), { message });
            assert.deepEqual(await snapshot(root), before);
          }
        }
      }),
  },
  {
    name: "the phone apps carry the version up to its first - or +, and every other file keeps it whole",
    run: () =>
      withCopy(async (root) => {
        const gradleCut = (await read(root, ANDROID)).match(/^def engineVersion = .*\.replaceFirst\(\/(.+)\/, ''\)$/m);
        assert.ok(gradleCut, "the Android app's engineVersion line cuts the version");
        let code = 77;
        for (const [version, cut] of [
          ["2.6.0-beta.1", "2.6.0"],
          ["2.6.0-beta.2", "2.6.0"],
          ["2.6.0+5", "2.6.0"],
          ["2.7.1-rc.1+build.7", "2.7.1"],
          ["2.5.4", "2.5.4"],
        ]) {
          assert.equal(phoneAppVersion(version), cut);
          // Gradle's replaceFirst with the same pattern gives the Android app's versionName.
          assert.equal(version.replace(new RegExp(gradleCut[1]), ""), cut);

          await setVersion(root, version);
          code += 1;
          await syncVersionFiles({ androidVersionCode: code, root });
          const xcode = await read(root, XCODE);
          assert.deepEqual(xcode.match(/MARKETING_VERSION = [^;]*;/g), Array(4).fill(`MARKETING_VERSION = ${cut};`));
          assert.deepEqual(
            xcode.match(/CURRENT_PROJECT_VERSION = [^;]*;/g),
            Array(4).fill(`CURRENT_PROJECT_VERSION = ${code};`),
          );
          assert.match(await read(root, ANDROID), new RegExp(`versionCode ${code} \\* 100000 \\+ workflowRun\\n`));
          assert.match(
            await read(root, "packages/client/package.json"),
            new RegExp(`"version": "${escapeRegExp(version)}"`),
          );
          assert.match(
            await read(root, "packages/shared/src/constants/defaults.ts"),
            new RegExp(`APP_VERSION = "${escapeRegExp(version)}";`),
          );
          assert.match(await read(root, NSI), new RegExp(`APP_VERSION "${escapeRegExp(version)}"`));
          assert.match(await read(root, NSI), new RegExp(`APP_VERSION_NUMBERS "${escapeRegExp(cut)}\\.0"`));
          assert.match(
            await read(root, "win/installer/install.bat"),
            new RegExp(`\\^\\|\\s+v${escapeRegExp(version)}\\s+\\^\\|`),
          );
          assert.match(await read(root, TERMUX), new RegExp(`versionName "${escapeRegExp(version)}"`));

          assert.deepEqual((await checkVersionDrift({ root })).mismatches, []);
          assert.deepEqual((await syncVersionFiles({ root })).changed, []);

          // An iPhone app that carries the whole version is drift.
          if (cut !== version) {
            await write(root, XCODE, driftNth(xcode, "MARKETING_VERSION", 0, version));
            assert.deepEqual((await checkVersionDrift({ root })).mismatches, [XCODE]);
            await write(root, XCODE, xcode);
          }
        }
      }),
  },
  {
    name: "a version that is not one to three whole numbers up to its first - or + fails, and the sync writes nothing",
    run: () =>
      withCopy(async (root) => {
        for (const [version, cut] of [
          ["1.2.3.4", "1.2.3.4"],
          ["1.2.3.4-beta.1", "1.2.3.4"],
          ["2.x", "2.x"],
          ["2.6a.0+5", "2.6a.0"],
          ["v2.6.0", "v2.6.0"],
          ["-beta.1", ""],
        ]) {
          assert.throws(() => phoneAppVersion(version));
          await setVersion(root, version);
          const message = new RegExp(
            `^mobile/ios/App/App\\.xcodeproj/project\\.pbxproj: The phone apps' version must be one to three whole ` +
              `numbers separated by periods .*and it is "${escapeRegExp(cut)}" \\(the root package\\.json version ` +
              `${escapeRegExp(version)} up to any - or \\+\\)$`,
          );
          const before = await snapshot(root);
          await assert.rejects(syncVersionFiles({ androidVersionCode: 77, root }), { message });
          await assert.rejects(checkVersionDrift({ root }), { message });
          assert.deepEqual(await snapshot(root), before);
        }
      }),
  },
  {
    name: "one, two or three whole numbers pass",
    run: async () => {
      // A fresh copy each: the Windows installer's banner takes only a three-part version once written.
      for (const version of ["3", "3.1", "3.1.4"]) {
        await withCopy(async (root) => {
          await setVersion(root, version);
          await syncVersionFiles({ root });
          assert.equal((await read(root, XCODE)).match(/MARKETING_VERSION = [^;]*;/g)?.length, 4);
          const numbers = [...version.split("."), "0", "0", "0"].slice(0, 4).join(".");
          assert.match(await read(root, NSI), new RegExp(`APP_VERSION_NUMBERS "${escapeRegExp(numbers)}"`));
          assert.doesNotMatch(await read(root, XCODE), new RegExp(`MARKETING_VERSION = (?!${escapeRegExp(version)};)`));
        });
      }
    },
  },
  {
    name: "the Android app's versionName must stay read from the root package.json without its suffix",
    run: () =>
      withCopy(async (root) => {
        const android = await read(root, ANDROID);
        const message = new RegExp(
          `^${escapeRegExp(
            `${ANDROID}: versionName must be read from the root package.json without its suffix ` +
              "(`rootProject.file('../../package.json')).version.replaceFirst(/[-+].*/, '')` and `versionName engineVersion`)",
          )}$`,
        );
        const cut = ".replaceFirst(/[-+].*/, '')";
        for (const broken of [
          android.replace("versionName engineVersion", 'versionName "2.5.4"'),
          android.replace("'../../package.json'", "'package.json'"),
          android.replace("versionName engineVersion", 'versionName engineVersion\n        versionName "2.5.4"'),
          android.replace(cut, ""),
          android.replace(cut, ".replaceFirst(/-.*/, '')"),
        ]) {
          assert.notEqual(broken, android);
          await write(root, ANDROID, broken);
          await assert.rejects(checkVersionDrift({ root }), { message });
          await assert.rejects(syncVersionFiles({ root }), { message });
        }
      }),
  },
  {
    name: "the Android app's versionCode is the build number, then five digits for the workflow's run, under Google's limit",
    run: () =>
      withCopy(async (root) => {
        assert.equal(androidAppVersionCode(53), 5_300_000);
        assert.equal(androidAppVersionCode(53, 12), 5_300_012);
        // A run is above the runs before it, and the next build number above every run of this one.
        assert.ok(androidAppVersionCode(53, 99_999) < androidAppVersionCode(54));
        assert.ok(androidAppVersionCode(20_999, 99_999) <= 2_100_000_000);
        for (const run of [-1, 1.5, 100_000, Number.NaN]) assert.throws(() => androidAppVersionCode(53, run));

        const message = new RegExp(`^${escapeRegExp(`${ANDROID}: the build number must be from 1 to 20999, `)}`);
        const before = await snapshot(root);
        await assert.rejects(syncVersionFiles({ androidVersionCode: 21_000, root }), { message });
        assert.deepEqual(await snapshot(root), before);
      }),
  },
  {
    name: "a versionCode of the Android app without room for the workflow's run fails, and the sync writes nothing",
    run: () =>
      withCopy(async (root) => {
        const android = await read(root, ANDROID);
        const message = new RegExp(`^${escapeRegExp(`${ANDROID}: versionCode must be the build number and the `)}`);
        for (const line of ["", "5300000", "53", "53 * 1000 + workflowRun", "53 * 100000"]) {
          const broken = android.replace(/^( *)versionCode .*$/m, line ? `$1versionCode ${line}` : "");
          assert.notEqual(broken, android);
          await write(root, ANDROID, broken);
          const before = await snapshot(root);
          await assert.rejects(checkVersionDrift({ root }), { message });
          await assert.rejects(syncVersionFiles({ androidVersionCode: 77, root }), { message });
          assert.deepEqual(await snapshot(root), before);
        }
      }),
  },
]);
