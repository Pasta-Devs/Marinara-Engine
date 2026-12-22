// Builds the core bundle once for the bed's checks, as the phone app gets it (#11270). The client's production build
// must already be there (pnpm build:client): the bed serves it as it is.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { buildCoreBundle, CLIENT_DIST } from "./bed.ts";

export default function globalSetup() {
  if (!existsSync(join(CLIENT_DIST, "index.html"))) {
    throw new Error(`No client build at ${CLIENT_DIST}: run pnpm build:client first`);
  }
  console.log(buildCoreBundle());
}
