// @ts-check
// The Android app as a debug APK: copy the connect screen into the Android project (cap sync) with its QR decoder
// (../scripts/build-qr-decoder.mjs) and the Engine's core and interface beside it (build-core.mjs and build-client.mjs,
// which need the root's `pnpm install`, `pnpm build:shared` and the client's build), write the notices of what is inside
// (build-notices.mjs), then build with Gradle (gradle.mjs says what that needs).
// `pnpm --dir mobile apk`. The APK is signed with the computer's debug key: fine to install for testing, not for a
// store.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { android, gradle } from "./gradle.mjs";

const here = dirname(fileURLToPath(import.meta.url));
/**
 * @param {string} command
 * @param {string[]} args
 * @param {string} cwd
 */
const run = (command, args, cwd) => execFileSync(command, args, { cwd, stdio: "inherit" });

run(process.execPath, [join(here, "node_modules/@capacitor/cli/bin/capacitor"), "sync", "android"], here);
// The connect screen's QR decoder, beside the files that the step before copied.
run(
  process.execPath,
  [join(here, "../scripts/build-qr-decoder.mjs"), join(android, "app/src/main/assets/public")],
  here,
);
// The Engine's core and its page, into the core web view's own assets folder.
run(process.execPath, [join(here, "build-core.mjs")], here);
// The Engine's interface, which the app answers from its own files.
run(process.execPath, [join(here, "build-client.mjs"), "android"], here);
// The licence notices of everything above and of the libraries the app links.
run(process.execPath, [join(here, "build-notices.mjs"), "android"], here);

gradle("assembleDebug");
console.log(`Built ${join(android, "app/build/outputs/apk/debug/app-debug.apk")}`);
