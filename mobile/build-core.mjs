// @ts-check
// The Engine's core for the Android app (#11270): writes the core's page into android/app/src/main/assets/core/, the
// folder the core's own web view serves (CoreView.java) and Capacitor's origin does not (it serves assets/public/).
// `pnpm --dir mobile build` and `pnpm --dir mobile apk` run it after `cap sync`. It runs the repository's own build of
// the phone bundle (scripts/build-web-core.mjs, which needs the root's `pnpm install` and `pnpm build:shared`) into
// core/web-core/, and copies the page beside it: index.html, its modules and the core's worker, the app's half of the HTTP at the same
// connect/host-http.mjs, and the Android embedder (core/android-embedder.mjs) as embedder.mjs. This project imports
// nothing from the root's workspace: it only runs the root's script.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(here, "android/app/src/main/assets/core");

/** The page's files: where each is served in the core's origin, from where in mobile/. */
const PAGE = {
  "index.html": "core/index.html",
  "core-page.mjs": "core/core-page.mjs",
  "core-worker.mjs": "core/core-worker.mjs",
  "core-hop.mjs": "core/core-hop.mjs",
  "android-sockets.mjs": "core/android-sockets.mjs",
  "strings.mjs": "core/strings.mjs",
  "relay-protocol.mjs": "core/relay-protocol.mjs",
  "device-files.mjs": "core/device-files.mjs",
  "connect/host-http.mjs": "connect/host-http.mjs",
  "embedder.mjs": "core/android-embedder.mjs",
};

rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "connect"), { recursive: true });
execFileSync(process.execPath, [join(root, "scripts/build-web-core.mjs"), "--out", join(out, "web-core")], {
  cwd: root,
  stdio: "inherit",
});
for (const [name, from] of Object.entries(PAGE)) copyFileSync(join(here, from), join(out, name));
// The storage format of this core's data, which the app compares with a channel's bundle before it switches
// (ChannelBundles.java).
copyFileSync(join(root, "storage-format.json"), join(out, "storage-format.json"));
console.log(`The core's page and bundle are in ${out}`);
