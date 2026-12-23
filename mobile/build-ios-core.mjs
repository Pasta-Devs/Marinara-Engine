// @ts-check
// Copies the core's page (core/) into the Xcode project (`pnpm build:ios`), which puts the folder into the app as core/
// (#11270). The app serves it at marinara-core://app (ios/App/EngineCore/). The page's embedder and the core bundle
// beside it come with the piece that starts the core.
import { cpSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const to = fileURLToPath(new URL("ios/App/App/core", import.meta.url));
rmSync(to, { recursive: true, force: true });
cpSync(fileURLToPath(new URL("core", import.meta.url)), to, {
  recursive: true,
  // Android's own files.
  filter: (file) => !/[\\/]android-[^\\/]*$/.test(file),
});
