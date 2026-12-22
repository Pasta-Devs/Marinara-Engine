// @ts-check
// Copies the core's page and the iPhone's page halves into the Xcode project (`pnpm build:ios`), which puts the folder
// into the app as core/ (#11270). The app serves it at marinara-core://app (ios/App/EngineCore/). The page's embedder and
// the core bundle beside it come with the piece that starts the core.
import { cpSync, mkdirSync, rmSync } from "node:fs";

const from = new URL("core/", import.meta.url);
const to = new URL("ios/App/App/core/", import.meta.url);
rmSync(to, { recursive: true, force: true });
mkdirSync(to);
for (const file of [
  "index.html",
  "core-page.mjs",
  "relay-protocol.mjs",
  "device-files.mjs",
  "ios-app.mjs",
  "ios-files.mjs",
]) {
  cpSync(new URL(file, from), new URL(file, to));
}
