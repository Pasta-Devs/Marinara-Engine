// @ts-check
// The Engine's core for the iPhone app (#11270): writes the core's page into the Xcode project as core/, which the app
// serves at marinara-core://app (ios/App/EngineCore/). `pnpm --dir mobile build:ios` runs it after `cap sync`. It holds
// the page and its modules (core/ here, without Android's own), the iPhone's embedder (core/ios-embedder.mjs) as
// embedder.mjs, and in web-core/ the repository's own build of the phone bundle (scripts/build-web-core.mjs, which needs
// the root's `pnpm install` and `pnpm build:shared`). A debug build of the app carries it; a release build leaves it
// out (EXCLUDED_SOURCE_FILE_NAMES in the project).
import { execFileSync } from "node:child_process";
import { cpSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(here, "ios/App/App/core");

rmSync(out, { recursive: true, force: true });
cpSync(join(here, "core"), out, { recursive: true, filter: (file) => !/[\\/]android-[^\\/]*$/.test(file) });
renameSync(join(out, "ios-embedder.mjs"), join(out, "embedder.mjs"));
execFileSync(process.execPath, [join(root, "scripts/build-web-core.mjs"), "--out", join(out, "web-core")], {
  cwd: root,
  stdio: "inherit",
});
console.log(`The core's page and bundle are in ${out}`);
