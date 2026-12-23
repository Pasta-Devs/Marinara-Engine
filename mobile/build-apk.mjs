// @ts-check
// The Android app as a debug APK: copy the connect screen into the Android project (cap sync) and the Engine's core
// and interface beside it (build-core.mjs and build-client.mjs, which need the root's `pnpm install`,
// `pnpm build:shared` and the client's build), then build with Gradle.
// `pnpm --dir mobile apk`. Needs JDK 21 or newer (Capacitor 9 builds with Java 21; JAVA_HOME or `java` on the PATH)
// and the Android SDK (ANDROID_HOME, or Android Studio's default folder). The first run writes the Gradle wrapper with
// `gradle` from the PATH, at the version and checksum that android/gradle/wrapper/gradle-wrapper.properties pins.
// The APK is signed with the computer's debug key: fine to install for testing, not for a store.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const android = join(here, "android");
const windows = platform() === "win32";
/**
 * @param {string} command
 * @param {string[]} args
 * @param {string} cwd
 * @param {NodeJS.ProcessEnv} [env]
 */
const run = (command, args, cwd, env = process.env) =>
  execFileSync(command, args, { cwd, env, stdio: "inherit", shell: windows });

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

run(process.execPath, [join(here, "node_modules/@capacitor/cli/bin/capacitor"), "sync", "android"], here);
// The Engine's core and its page, into the core web view's own assets folder.
run(process.execPath, [join(here, "build-core.mjs")], here);
// The Engine's interface, which the app answers from its own files.
run(process.execPath, [join(here, "build-client.mjs"), "android"], here);

// --no-daemon everywhere: no Gradle process stays behind after the build.
const env = { ...process.env, ANDROID_HOME: sdk };
const gradlew = windows ? "gradlew.bat" : "./gradlew";
if (!existsSync(join(android, gradlew))) {
  const wrapper = readFileSync(join(android, "gradle/wrapper/gradle-wrapper.properties"), "utf8");
  const version = /gradle-([\d.]+)-bin\.zip/.exec(wrapper)?.[1];
  const checksum = /^distributionSha256Sum=(\w+)$/m.exec(wrapper)?.[1];
  if (!version || !checksum) throw new Error("gradle-wrapper.properties names no Gradle version and checksum.");
  const args = ["wrapper", "--gradle-version", version, "--gradle-distribution-sha256-sum", checksum, "--no-daemon"];
  try {
    run("gradle", args, android, env);
  } catch {
    console.error(
      `Writing the Gradle wrapper needs Gradle on the PATH (any recent version; the wrapper pins ${version}).`,
    );
    process.exit(1);
  }
}

run(gradlew, ["assembleDebug", "--no-daemon"], android, env);
console.log(`Built ${join(android, "app/build/outputs/apk/debug/app-debug.apk")}`);
