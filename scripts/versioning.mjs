import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = resolve(__dirname, "..");

async function readText(root, relativePath) {
  return readFile(resolve(root, relativePath), "utf8");
}

async function writeText(root, relativePath, content) {
  await writeFile(resolve(root, relativePath), content);
}

function replaceOrThrow(content, pattern, replacement, label) {
  if (!pattern.test(content)) {
    throw new Error(`Could not find ${label}`);
  }

  return content.replace(pattern, replacement);
}

function updateJsonVersion(content, version) {
  return replaceOrThrow(content, /"version":\s*"[^"]+"/, `"version": "${version}"`, "package version");
}

function updateWebManifestVersion(content, version) {
  if (/"version":\s*"[^"]+"/.test(content)) {
    return updateJsonVersion(content, version);
  }

  return replaceOrThrow(
    content,
    /("description":\s*"[^"]+",)/,
    `$1\n  "version": "${version}",`,
    "web manifest description",
  );
}

function updateSharedDefaults(content, version) {
  return replaceOrThrow(
    content,
    /export const APP_VERSION = "[^"]+";/,
    `export const APP_VERSION = "${version}";`,
    "APP_VERSION constant",
  );
}

// The version resource's numbers (VIProductVersion) are four whole numbers with no suffix: the version's leading
// numbers, padded with zeros, so 2.6.0-beta.1 gives 2.6.0.0. The whole version goes in APP_VERSION, which the
// ProductVersion and FileVersion strings show.
function updateInstallerNsi(content, version) {
  const numbers = [...(version.match(/^\d+(?:\.\d+)*/)?.[0].split(".") ?? []), "0", "0", "0", "0"].slice(0, 4);
  let next = replaceOrThrow(
    content,
    /!define APP_VERSION "[^"]+"/,
    `!define APP_VERSION "${version}"`,
    "NSIS APP_VERSION",
  );
  next = replaceOrThrow(
    next,
    /!define APP_VERSION_NUMBERS "[^"]+"/,
    `!define APP_VERSION_NUMBERS "${numbers.join(".")}"`,
    "NSIS APP_VERSION_NUMBERS",
  );
  return replaceOrThrow(next, /!define RELEASE_TAG "v[^"]+"/, `!define RELEASE_TAG "v${version}"`, "NSIS RELEASE_TAG");
}

// The banner's version may carry a suffix (v2.6.0-beta.1), so the next sync and check find the one this wrote.
function updateInstallerBat(content, version) {
  const next = replaceOrThrow(
    content,
    /(echo\s+\^\|\s+v)(\d+\.\d+\.\d+\S*)(\s+\^\|)/,
    `$1${version}$3`,
    "installer banner version",
  );
  return replaceOrThrow(next, /set "RELEASE_TAG=v[^"]+"/, `set "RELEASE_TAG=v${version}"`, "installer release tag");
}

function updateAndroidBuildGradle(content, version, androidVersionCode) {
  let next = replaceOrThrow(content, /versionName "[^"]+"/, `versionName "${version}"`, "Android versionName");

  next = replaceOrThrow(
    next,
    /buildConfigField "String", "MARINARA_RELEASE_TAG", "\\"v[^"]+\\""/,
    `buildConfigField "String", "MARINARA_RELEASE_TAG", "\\"v${version}\\""`,
    "Android MARINARA_RELEASE_TAG",
  );

  if (androidVersionCode != null) {
    next = replaceOrThrow(next, /versionCode \d+/, `versionCode ${androidVersionCode}`, "Android versionCode");
  }

  return next;
}

// The phone apps carry the Engine's version up to its first - or + (2.6.0-beta.1 and 2.6.0+5 are 2.6.0), because
// Apple accepts only one to three whole numbers separated by periods. Builds of one version differ by build number.
export function phoneAppVersion(version) {
  const cut = version.replace(/[-+].*/, "");
  if (!/^\d+(\.\d+){0,2}$/.test(cut)) {
    throw new Error(
      "The phone apps' version must be one to three whole numbers separated by periods (such as 2.5.4), the only " +
        `form Apple accepts, and it is "${cut}" (the root package.json version ${version} up to any - or +)`,
    );
  }
  return cut;
}

// The same cut as phoneAppVersion, which Gradle makes when it builds the Android app.
const GRADLE_ENGINE_VERSION = "rootProject.file('../../package.json')).version.replaceFirst(/[-+].*/, '')";

// The Android app's versionCode is the shared build number with five more digits: the run number of the workflow that
// built it, and 0 for every other build. Google Play wants a higher number for every upload and takes none above the
// limit. The Termux APK and the iPhone app keep the build number itself.
const WORKFLOW_RUNS = 100_000;
const GOOGLE_PLAY_LIMIT = 2_100_000_000;

export function androidAppVersionCode(buildNumber, workflowRun = 0) {
  if (!Number.isInteger(workflowRun) || workflowRun < 0 || workflowRun >= WORKFLOW_RUNS) {
    throw new Error(
      `The Android app's versionCode has room for run numbers from 0 to ${WORKFLOW_RUNS - 1}, and this run is ${workflowRun}`,
    );
  }
  const highest = Math.floor(GOOGLE_PLAY_LIMIT / WORKFLOW_RUNS) - 1;
  if (!Number.isInteger(buildNumber) || buildNumber < 1 || buildNumber > highest) {
    throw new Error(`the build number must be from 1 to ${highest}, and it is ${buildNumber}`);
  }
  return buildNumber * WORKFLOW_RUNS + workflowRun;
}

// The phone app (mobile/android) reads versionName from the root package.json and the run number from its workflow when
// Gradle builds it, so only the build number in its versionCode is written. A versionName that does not follow the
// Engine's version without its suffix fails here, and so does a versionCode that is not built as above.
function updateMobileAndroidBuildGradle(content, androidVersionCode) {
  const versionNames = content.match(/^\s*versionName\b.*$/gm) ?? [];
  const readsPackageJson =
    (content.match(/^def engineVersion = .*$/m)?.[0] ?? "").endsWith(GRADLE_ENGINE_VERSION) &&
    versionNames.length > 0 &&
    versionNames.every((line) => line.trim() === "versionName engineVersion");
  if (!readsPackageJson) {
    throw new Error(
      `versionName must be read from the root package.json without its suffix (\`${GRADLE_ENGINE_VERSION}\` ` +
        "and `versionName engineVersion`)",
    );
  }

  const versionCodes = content.match(/^\s*versionCode\b.*$/gm) ?? [];
  const wanted = new RegExp(`^versionCode \\d+ \\* ${WORKFLOW_RUNS} \\+ workflowRun$`);
  if (versionCodes.length !== 1 || !wanted.test(versionCodes[0].trim())) {
    throw new Error(
      `versionCode must be the build number and the workflow's run number (\`versionCode N * ${WORKFLOW_RUNS} + workflowRun\`)`,
    );
  }
  // Refuses a build number that leaves no room for a run number.
  androidAppVersionCode(androidVersionCode);
  return content.replace(/versionCode \d+/, `versionCode ${androidVersionCode}`);
}

// The iPhone app's Info.plist reads both build settings. Every build configuration of a target (the ones with a
// bundle id: the app's and the UI tests') must set both, so a project file that Xcode or Capacitor rewrote cannot
// leave one without a version and pass unchecked.
function updateXcodeProject(content, version, buildNumber) {
  const marketingVersion = phoneAppVersion(version);

  const targetConfigurations = (content.match(/buildSettings = \{[\s\S]*?\n\t\t\t\};/g) ?? []).filter((settings) =>
    settings.includes("\tPRODUCT_BUNDLE_IDENTIFIER = "),
  );
  for (const key of ["MARKETING_VERSION", "CURRENT_PROJECT_VERSION"]) {
    if (
      targetConfigurations.length === 0 ||
      !targetConfigurations.every((settings) => settings.includes(`\t${key} = `))
    ) {
      throw new Error(`Could not find a ${key} build setting in every target's build configurations`);
    }
  }

  return content
    .replace(/MARKETING_VERSION = [^;]*;/g, `MARKETING_VERSION = ${marketingVersion};`)
    .replace(/CURRENT_PROJECT_VERSION = [^;]*;/g, `CURRENT_PROJECT_VERSION = ${buildNumber};`);
}

export async function readCanonicalVersion(root = REPO_ROOT) {
  const packageJson = JSON.parse(await readText(root, "package.json"));
  if (typeof packageJson.version !== "string" || packageJson.version.length === 0) {
    throw new Error("Root package.json is missing a version");
  }
  return packageJson.version;
}

// The build number of every app: the Termux APK's versionCode, which --android-version-code sets. It moves to
// mobile/android/app/build.gradle when the Termux APK is removed (phase 5 of #11270).
export async function readAndroidVersionCode(root = REPO_ROOT) {
  const buildGradle = await readText(root, "android/app/build.gradle");
  const match = buildGradle.match(/versionCode (\d+)/);
  if (!match) {
    throw new Error("Could not read Android versionCode");
  }
  return Number.parseInt(match[1], 10);
}

const DERIVED_VERSION_FILES = [
  {
    path: "packages/client/package.json",
    render: (content, version) => updateJsonVersion(content, version),
  },
  {
    path: "packages/server/package.json",
    render: (content, version) => updateJsonVersion(content, version),
  },
  {
    path: "packages/shared/package.json",
    render: (content, version) => updateJsonVersion(content, version),
  },
  {
    path: "packages/client/public/manifest.json",
    render: (content, version) => updateWebManifestVersion(content, version),
  },
  {
    path: "packages/shared/src/constants/defaults.ts",
    render: (content, version) => updateSharedDefaults(content, version),
  },
  {
    path: "win/installer/installer.nsi",
    render: (content, version) => updateInstallerNsi(content, version),
  },
  {
    path: "win/installer/install.bat",
    render: (content, version) => updateInstallerBat(content, version),
  },
  {
    path: "android/app/build.gradle",
    render: (content, version, androidVersionCode) => updateAndroidBuildGradle(content, version, androidVersionCode),
  },
  {
    path: "mobile/android/app/build.gradle",
    render: (content, _version, androidVersionCode) => updateMobileAndroidBuildGradle(content, androidVersionCode),
  },
  {
    path: "mobile/ios/App/App.xcodeproj/project.pbxproj",
    render: (content, version, androidVersionCode) => updateXcodeProject(content, version, androidVersionCode),
  },
];

async function buildExpectedFiles(androidVersionCode, root) {
  const version = await readCanonicalVersion(root);
  const resolvedAndroidVersionCode = androidVersionCode ?? (await readAndroidVersionCode(root));
  const files = [];

  for (const spec of DERIVED_VERSION_FILES) {
    const current = await readText(root, spec.path);
    let expected;
    try {
      expected = spec.render(current, version, resolvedAndroidVersionCode);
    } catch (err) {
      throw new Error(`${spec.path}: ${err.message}`);
    }
    files.push({ path: spec.path, current, expected });
  }

  return { version, androidVersionCode: resolvedAndroidVersionCode, files };
}

export async function syncVersionFiles({ androidVersionCode, root = REPO_ROOT } = {}) {
  const state = await buildExpectedFiles(androidVersionCode, root);
  const changed = [];

  for (const file of state.files) {
    if (file.current === file.expected) continue;
    await writeText(root, file.path, file.expected);
    changed.push(file.path);
  }

  return {
    version: state.version,
    androidVersionCode: state.androidVersionCode,
    changed,
  };
}

export async function checkVersionDrift({ root = REPO_ROOT } = {}) {
  const state = await buildExpectedFiles(undefined, root);
  return {
    version: state.version,
    androidVersionCode: state.androidVersionCode,
    mismatches: state.files.filter((file) => file.current !== file.expected).map((file) => file.path),
  };
}
