// platform/local-models/builtin-tts.service.ts for the phone build (#11270). The built-in voice model is a local model,
// so the service answers as in the Lite build: not supported, nothing downloaded, nothing loaded. The voice-name
// helpers need no Node and come from the same file as on a computer.
import { BUILTIN_TTS_MODELS, BUILTIN_TTS_VOICES } from "@marinara-engine/shared";
import type * as Platform from "../../platform/local-models/builtin-tts.service.js";
import { refuse } from "../not-available.js";
import { smallModelsUnsupportedText } from "./local-embedder.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./builtin-tts.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

export { builtinTtsVoiceModel, normalizeBuiltinTtsVoice } from "../../services/sidecar/builtin-tts-voices.js";

const FEATURE = "The built-in voice model";

export const BUILTIN_TTS_IDLE_MS = 15 * 60_000;

const service: PublicPart<typeof Platform.builtinTtsService> = {
  isSupported: () => false,
  unsupportedText: () => smallModelsUnsupportedText("Choose a connection to a voice service instead."),
  getActiveModel: () => null,
  isDownloaded: () => false,
  getStatus: () => ({
    supported: false,
    models: BUILTIN_TTS_MODELS,
    installed: [],
    activeModelId: null,
    loaded: false,
    loading: false,
    error: null,
    download: null,
    voices: BUILTIN_TTS_VOICES,
    blends: [],
    settings: { language: "auto", latinLanguage: "en" },
  }),
  startDownload: () => refuse(FEATURE),
  /** Nothing is downloading, so there is nothing to cancel. */
  cancelDownload: () => {},
  useModel: async () => refuse(FEATURE),
  setSettings: () => refuse(FEATURE),
  ensureLoaded: async () => refuse(FEATURE),
  speak: async () => refuse(FEATURE),
  /** Nothing is loaded, so there is nothing to unload; app.ts unloads it at shutdown. */
  unload: async () => {},
  /** Nothing was downloaded, so there is nothing to remove. */
  remove: async () => {},
  saveBlend: () => refuse(FEATURE),
  deleteBlend: () => refuse(FEATURE),
};

export const builtinTtsService = service as typeof Platform.builtinTtsService;
