// Runs the test bed on its own (#11270), to look at the client on the on-device core by hand:
//   pnpm build:client && node e2e/web-core-bed/start.ts [--rebuild]
// It builds the core bundle when there is none (or with --rebuild), starts the bed and prints its two addresses: open
// the core's page first, in a browser of its own, then the interface in another. Ctrl+C stops it.
import { existsSync } from "node:fs";
import { buildCoreBundle, CORE_BUNDLE, startBed } from "./bed.ts";

if (process.argv.includes("--rebuild") || !existsSync(CORE_BUNDLE)) buildCoreBundle();
const bed = await startBed();
console.log(
  `The core's page: ${bed.coreUrl}\nThe interface:   ${bed.interfaceUrl}\nThe provider:    ${bed.provider.origin}/v1`,
);
process.on("SIGINT", () => void bed.close().then(() => process.exit(0)));
