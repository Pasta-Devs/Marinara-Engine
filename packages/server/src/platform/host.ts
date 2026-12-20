// What this host can do (#10605), so code that depends on it asks one place. The Node server answers from its build
// flags; a native build supplies the same names with its own answers.
import { isLiteBuild } from "../config/runtime-config.js";

export interface HostCapabilities {
  /**
   * Local AI models: llama.cpp servers run as child processes (the chat, utility, decision and embedding models) and
   * ONNX models run in this process (voice input, the built-in voices, the local embedder, the emotion classifier).
   * The Lite build has none.
   */
  readonly localModels: boolean;
}

/** Read on every call, as isLiteBuild() is, so a module that reads it at import still does so then. */
export function getHostCapabilities(): HostCapabilities {
  return { localModels: !isLiteBuild() };
}
