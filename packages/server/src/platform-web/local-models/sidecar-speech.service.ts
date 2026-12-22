// platform/local-models/sidecar-speech.service.ts for the phone build (#11270). Speech recognition runs a local model,
// so the service answers as in the Lite build: not available, nothing downloaded.
import { SIDECAR_SPEECH_MODELS } from "@marinara-engine/shared";
import type * as Platform from "../../platform/local-models/sidecar-speech.service.js";
import { refuse } from "../not-available.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./sidecar-speech.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "Local speech recognition";

const service: PublicPart<typeof Platform.sidecarSpeechService> = {
  getStatus: () => ({
    status: "not_downloaded",
    config: { modelId: null },
    available: false,
    modelDownloaded: false,
    modelDisplayName: null,
    modelSize: null,
    models: SIDECAR_SPEECH_MODELS,
    downloadProgress: null,
    error: null,
    platform: process.platform,
    arch: process.arch,
    runtime: {
      packageFound: false,
      bindingFound: false,
      expectedBindingPath: null,
      installedBindingArchs: [],
      platform: process.platform,
      arch: process.arch,
      // There is no Node on a phone.
      nodeVersion: "",
      nodeExecPath: "",
      liteMode: true,
    },
  }),
  download: async () => refuse(FEATURE),
  // Nothing was downloaded, so there is nothing to delete. Uninstalling a package calls deleteAllModels.
  deleteModel: async () => {},
  deleteAllModels: async () => {},
  transcribeWav: async () => refuse(FEATURE),
};

export const sidecarSpeechService = service as typeof Platform.sidecarSpeechService;
