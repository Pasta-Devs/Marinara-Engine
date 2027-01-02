// platform/host.ts for the phone build (#11270). A phone has none of the capabilities: it runs no local models (no
// llama.cpp servers or ONNX Runtime for Node), and its app is no source checkout, so the core treats it like the
// installed desktop app there: no git updater, no build commit read with git, no program files for Professor Mari.
// It runs no Claude Code either, so nothing signs in through a browser. MARINARA_LITE and MARINARA_PACKAGED_APP change
// nothing here.
import type * as Platform from "../platform/host.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./host.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export const getHostCapabilities: typeof Platform.getHostCapabilities = () => ({
  // A web view starts no programs: no extension sandbox, no shell, no helper programs.
  childProcesses: false,
  localModels: false,
  sourceCheckout: false,
  engineSource: false,
  browserSignIn: false,
  // The build leaves Pi's packages out (scripts/web-core-switch.mjs), so Professor Mari answers on Classic.
  piRuntime: false,
  // Her file commands and shell refuse (workspace-change-files.ts, workspace-paths.ts). A `mari` command sent alone runs
  // in the core, as in the installed desktop app.
  mariWorkspace: false,
  // No sharp in the build either.
  imageProcessing: false,
});
