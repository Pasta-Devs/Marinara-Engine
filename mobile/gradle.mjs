// @ts-check
// Gradle for the Android project (android/), for build-apk.mjs and build-notices.mjs. Needs JDK 21 or newer (Capacitor
// 9 builds with Java 21; JAVA_HOME or `java` on the PATH) and the Android SDK (ANDROID_HOME, or Android Studio's
// default folder); loading this file ends the build when there is no SDK. The first run writes the Gradle wrapper with
// `gradle` from the PATH, at the version and checksum that android/gradle/wrapper/gradle-wrapper.properties pins.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const android = fileURLToPath(new URL("android", import.meta.url));
const windows = platform() === "win32";

const sdk =
  process.env.ANDROID_HOME ??
  process.env.ANDROID_SDK_ROOT ??
  [
    join(homedir(), "Library/Android/sdk"),
    join(homedir(), "Android/Sdk"),
    join(process.env.LOCALAPPDATA ?? "", "Android/Sdk"),
  ].find((folder) => existsSync(folder));
if (!sdk) {
  console.error("The Android SDK was not found. Install Android Studio, or set ANDROID_HOME to the SDK folder.");
  process.exit(1);
}
const env = { ...process.env, ANDROID_HOME: sdk };

/** @param {string} command @param {string[]} args */
const run = (command, args) => execFileSync(command, args, { cwd: android, env, stdio: "inherit", shell: windows });

/** Runs Gradle in android/. --no-daemon everywhere: no Gradle process stays behind. @param {string[]} args */
export function gradle(...args) {
  const gradlew = windows ? "gradlew.bat" : "./gradlew";
  if (!existsSync(join(android, gradlew))) {
    const wrapper = readFileSync(join(android, "gradle/wrapper/gradle-wrapper.properties"), "utf8");
    const version = /gradle-([\d.]+)-bin\.zip/.exec(wrapper)?.[1];
    const checksum = /^distributionSha256Sum=(\w+)$/m.exec(wrapper)?.[1];
    if (!version || !checksum) throw new Error("gradle-wrapper.properties names no Gradle version and checksum.");
    const pinned = ["--gradle-version", version, "--gradle-distribution-sha256-sum", checksum];
    try {
      run("gradle", ["wrapper", ...pinned, "--no-daemon"]);
    } catch {
      console.error(
        `Writing the Gradle wrapper needs Gradle on the PATH (any recent version; the wrapper pins ${version}).`,
      );
      process.exit(1);
    }
  }
  run(gradlew, [...args, "--no-daemon"]);
}
