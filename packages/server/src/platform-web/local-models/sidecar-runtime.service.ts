// platform/local-models/sidecar-runtime.service.ts for the phone build (#11270). The llama.cpp runtime is a program on
// the computer, so it is not installed and finds no graphics card.
import type * as Platform from "../../platform/local-models/sidecar-runtime.service.js";
import { dataPath } from "../../platform/data-layout.js";
import { getDataDir } from "../../utils/data-dir.js";
import { refuse } from "../not-available.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./sidecar-runtime.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The llama.cpp runtime";

// The installer's record checks. Only the installer and its regression use them, so they are not repeated.
export const isLlamaRuntimeRecordCurrent: typeof Platform.isLlamaRuntimeRecordCurrent = () => refuse(FEATURE);
export const dependencyAssetDigestsMatch: typeof Platform.dependencyAssetDigestsMatch = () => refuse(FEATURE);

const service: PublicPart<typeof Platform.sidecarRuntimeService> = {
  /**
   * app.ts calls it at start-up when the host has local models. On a computer it makes the runtime folder and looks
   * for graphics cards in the background; here there is neither to do.
   */
  start: () => {},
  /** Where the runtime's log would be; services/sidecar/sidecar-model.service.ts shows it with the status. */
  getLogPath: () => dataPath(getDataDir(), "sidecarRuntime", "server.log"),
  /** Nothing is installing, so there is nothing to cancel. */
  cancelInstall: () => {},
  getStatus: () => ({
    installed: false,
    build: null,
    variant: null,
    backend: "llama_cpp",
    source: null,
    systemPath: null,
  }),
  /** No graphics card and no llama.cpp on the system, as on a computer without either. */
  getDiagnostics: () => ({
    gpuVendors: [],
    preferCuda: false,
    preferHip: false,
    preferRocm: false,
    preferSycl: false,
    preferVulkan: false,
    systemLlamaPath: null,
    launchCommand: null,
    launchBackend: null,
  }),
  setLaunchDiagnostics: () => refuse(FEATURE),
  getCurrentInstall: () => null,
  isGpuVariant: () => refuse(FEATURE),
  ensureInstalled: async () => refuse(FEATURE),
  /** Nothing was installed, so there is nothing to reset. */
  resetRuntime: () => {},
};

export const sidecarRuntimeService = service as typeof Platform.sidecarRuntimeService;
