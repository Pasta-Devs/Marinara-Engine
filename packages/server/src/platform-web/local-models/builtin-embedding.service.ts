// platform/local-models/builtin-embedding.service.ts for the phone build (#11270). The built-in embedding model is a
// local model, so the service answers as in the Lite build: not supported, nothing downloaded, nothing running.
import { BUILTIN_EMBEDDING_MODELS } from "@marinara-engine/shared";
import type * as Platform from "../../platform/local-models/builtin-embedding.service.js";
import { refuse } from "../not-available.js";
import type { PublicPart, WebVersionOf } from "../shape.js";
import type * as Web from "./builtin-embedding.service.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

const FEATURE = "The built-in embedding model";

class OffBuiltinEmbeddingService implements PublicPart<Platform.BuiltinEmbeddingService> {
  isSupported() {
    return false;
  }
  getActiveModel() {
    return null;
  }
  readsPictures() {
    return false;
  }
  getStatus(): ReturnType<Platform.BuiltinEmbeddingService["getStatus"]> {
    return {
      supported: false,
      models: [...BUILTIN_EMBEDDING_MODELS],
      installed: {},
      activeModelId: null,
      device: "auto",
      runtimeInstalled: false,
      readsPictures: false,
      running: false,
      starting: false,
      pid: null,
      memoryBytes: null,
      error: null,
      download: null,
    };
  }
  startDownload(): never {
    return refuse(FEATURE);
  }
  async downloadModel() {
    refuse(FEATURE);
  }
  /** Nothing is downloading, so there is nothing to cancel. */
  cancelDownload() {}
  async useModel() {
    refuse(FEATURE);
  }
  /** Nothing was downloaded, so there is nothing to remove. */
  async removeModel() {}
  async setDevice() {
    refuse(FEATURE);
  }
  async ensureRunning(): Promise<never> {
    return refuse(FEATURE);
  }
  isLoaded() {
    return false;
  }
  placement() {
    return "cpu" as const;
  }
  footprintBytes() {
    return null;
  }
  /** Nothing runs, so there is nothing to stop; app.ts stops every local model at shutdown. */
  async stop() {}
  /** No texts need no model, as on a computer. */
  async embed(texts: string[]) {
    return texts.length === 0 ? [] : refuse(FEATURE);
  }
  async embedPictures(items: unknown[]) {
    return items.length === 0 ? [] : refuse(FEATURE);
  }
}

/** Constructing one gives another switched-off service. */
export const BuiltinEmbeddingService =
  OffBuiltinEmbeddingService as new () => PublicPart<Platform.BuiltinEmbeddingService> as typeof Platform.BuiltinEmbeddingService;
export const builtinEmbeddingService = new BuiltinEmbeddingService();

// Only the service's own downloads and its regression look models up by id, so this is not repeated here.
export const findBuiltinEmbeddingModel: typeof Platform.findBuiltinEmbeddingModel = () => refuse(FEATURE);

/**
 * The same message content as the platform module's, which services/memory-recall-embedding.ts sends to an embedding
 * connection. Repeated because that module cannot be imported without Node; scripts/regressions/server/
 * web-core-off-switches.regression.ts keeps the two equal.
 */
export const pictureEmbeddingContent: typeof Platform.pictureEmbeddingContent = (prefix, picture, text = "") => [
  ...(prefix.trim() ? [{ type: "text" as const, text: prefix.trim() }] : []),
  { type: "image_url" as const, image_url: { url: picture } },
  ...(text.trim() ? [{ type: "text" as const, text: text.trim() }] : []),
];
