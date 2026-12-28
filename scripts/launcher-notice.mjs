#!/usr/bin/env node
// The notice each start script prints before it starts the server (#11682): Marinara Engine is an app now, and this way
// of installing gets no version after 3.0. It names an address and a file and downloads nothing itself.
// `--retired` is what a start script adds after protect-launcher-data.mjs check-target refused the update because the
// newer version no longer has that start script.
// Text stays within 40 columns, the width of a phone's terminal. An address takes a line of its own and may be longer,
// so a terminal still sees it as one link. Plain ASCII: a Windows console may use a code page without the rest.
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LAUNCHERS } from "./protect-launcher-data.mjs";

const REPOSITORY_URL = "https://github.com/Pasta-Devs/Marinara-Engine";
export const MOVE_GUIDE_URL = `${REPOSITORY_URL}/blob/main/docs/UPGRADING.md#move-an-existing-install-into-an-app`;
const CONTAINER_GUIDE_URL = `${REPOSITORY_URL}/blob/main/docs/installation/containers.md`;
const COLUMNS = 40;

// The desktop installers carry the version in their names (installerName in desktop/updates.mjs), so the notice gives
// the latest release's page and how the right name ends. Other processors have no desktop app.
const DESKTOP_FILES = {
  "win32-x64": ["windows-x64.exe"],
  "darwin-arm64": ["macos-arm64.dmg"],
  "darwin-x64": ["macos-x64.dmg"],
  "linux-x64": ["linux-x64.deb", "linux-x64.AppImage"],
};
const SYSTEMS = { win32: "Windows", darwin: "this Mac", linux: "Linux" };

/**
 * What takes this install's place, where to get it and how the names of the files to pick end. The server's twin for
 * the app's banner is launcherReplacement in packages/server/src/platform/launcher.ts.
 */
export function launcherReplacement(launcher, platform = process.platform, arch = process.arch) {
  // The Android app's file has the same name in every release, so its address leads straight to it.
  if (launcher === "start-termux.sh")
    return {
      app: "android",
      url: `${REPOSITORY_URL}/releases/latest/download/marinara-engine-android-app.apk`,
      files: [],
    };
  const files = DESKTOP_FILES[`${platform}-${arch}`];
  if (files) return { app: "desktop", url: `${REPOSITORY_URL}/releases/latest`, files };
  return { app: "docker", url: CONTAINER_GUIDE_URL, files: [] };
}

function wrap(text) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const line = lines.at(-1);
    if (line && line.length + word.length + 3 > COLUMNS) lines.push(word);
    else lines[lines.length - 1] = line ? `${line} ${word}` : word;
  }
  return lines;
}

export function launcherNotice({ launcher, version, retired = false, platform = process.platform, arch }) {
  const { app, url, files } = launcherReplacement(launcher, platform, arch);
  const kinds =
    app === "android"
      ? "the Android app, the iPhone app, the desktop app and Docker"
      : "the desktop app, the Android app, the iPhone app and Docker";
  // The guide's own advice (docs/installation/desktop-app.md): on Ubuntu 24.04 the AppImage runs without its sandbox.
  const file = files.length > 1 ? `${files[0]} on Ubuntu and Debian, or ${files[1]} on other systems` : files[0];
  const getIt = {
    android: "Get the Android app:",
    desktop: `Get the desktop app for ${SYSTEMS[platform]}, the file ending in ${file}:`,
    docker: "There is no desktop app for this processor. Get Marinara with Docker:",
  }[app];
  // A computer also gets the address, unless the notice gives it below. Termux cannot run Docker.
  const headless = "Running it headless, for example on a server, stays supported with Docker";
  const rule = "=".repeat(COLUMNS - 2);
  return [
    "",
    rule,
    "Marinara Engine is an app now.",
    "Please switch to it.",
    "",
    ...wrap(
      retired
        ? `Newer versions no longer run from ${launcher}, so this copy stays on version ${version}. They come as ${kinds}.`
        : `Updates for this way of installing end after version 3.0. Later versions come as ${kinds}.`,
    ),
    ...(app === "desktop" ? [...wrap(`${headless}:`), CONTAINER_GUIDE_URL] : wrap(`${headless}.`)),
    ...wrap("Your data moves with you."),
    "",
    ...wrap(getIt),
    url,
    ...wrap("How to move your data:"),
    MOVE_GUIDE_URL,
    rule,
  ].map((line) => (line ? `  ${line}` : ""));
}

// The same question as in protect-launcher-data.mjs, which says why it resolves folder links (#11741).
function startedDirectly() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

/**
 * Whether the checkout is on a branch of its own (ui/kolacheee). The apps are built from the releases, so moving to one
 * would take that branch away. GET /api/updates/channel asks the same for the app's banner.
 */
function onOwnBranch() {
  try {
    const branch = readFileSync(new URL("../.git/HEAD", import.meta.url), "utf8").match(
      /^ref: refs\/heads\/(.+)$/m,
    )?.[1];
    return Boolean(branch) && branch !== "main" && branch !== "staging";
  } catch {
    return false;
  }
}

if (startedDirectly()) {
  const launcher = process.env.MARINARA_LAUNCHER;
  const retired = process.argv.includes("--retired");
  if (LAUNCHERS.includes(launcher) && (retired || !onOwnBranch())) {
    const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    console.log(launcherNotice({ launcher, version, retired }).join("\n"));
  }
}
