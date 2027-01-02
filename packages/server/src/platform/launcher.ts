// Which start script started this server (#11682). start.bat, start.sh and start-termux.sh each put their own file name
// in MARINARA_LAUNCHER; pnpm start, Docker, the desktop app and the phone apps set nothing. Version 3.0 is the last for
// these three ways of installing, so the owner is shown what takes their place.
const LAUNCHERS = ["start.bat", "start.sh", "start-termux.sh"] as const;
export type Launcher = (typeof LAUNCHERS)[number];

const REPOSITORY_URL = "https://github.com/Pasta-Devs/Marinara-Engine";
const DESKTOP_FILES: Record<string, string[]> = {
  "win32-x64": ["windows-x64.exe"],
  "darwin-arm64": ["macos-arm64.dmg"],
  "darwin-x64": ["macos-x64.dmg"],
  "linux-x64": ["linux-x64.deb", "linux-x64.AppImage"],
};

/** The start script that runs this server, or null. Any other value counts as none. */
export function getLauncher(): Launcher | null {
  return LAUNCHERS.find((name) => name === process.env.MARINARA_LAUNCHER) ?? null;
}

/**
 * What takes this install's place, where to get it and how the names of the files to pick end. Kept in sync with
 * launcherReplacement in scripts/launcher-notice.mjs, which prints it in the terminal (the server cannot import that
 * script); the retired-launcher regression compares the two.
 */
export function launcherReplacement(
  launcher: Launcher,
  platform: string = process.platform,
  arch: string = process.arch,
): { app: "android" | "desktop" | "docker"; url: string; files: string[] } {
  if (launcher === "start-termux.sh")
    return {
      app: "android",
      url: `${REPOSITORY_URL}/releases/latest/download/marinara-engine-android-app.apk`,
      files: [],
    };
  const files = DESKTOP_FILES[`${platform}-${arch}`];
  if (files) return { app: "desktop", url: `${REPOSITORY_URL}/releases/latest`, files };
  return { app: "docker", url: `${REPOSITORY_URL}/blob/main/docs/installation/containers.md`, files: [] };
}
