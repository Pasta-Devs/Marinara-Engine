// Service: Local Embedder
// Runs a small sentence-transformer model (all-MiniLM-L6-v2, ~23MB)
// locally via ONNX Runtime for zero-cost, zero-config embeddings.
//
// Cross-platform:
//   - onnxruntime-node (native) when its platform binding is installed
//   - disabled gracefully elsewhere (incl. Termux/Android and mismatched
//     Apple Silicon/Rosetta installs)
//
// The model is downloaded once from HuggingFace Hub on first use
// and cached in data/models/.
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import type { SmallModelsUnsupported } from "@marinara-engine/shared";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../data-layout.js";
import { logger } from "../../lib/logger.js";
import { getHostCapabilities } from "../host.js";

const MODEL_ID = "Xenova/all-MiniLM-L6-v2";
const CACHE_DIR = dataPath(DATA_DIR, "models");
const hasLocalModels = getHostCapabilities().localModels;
const require = createRequire(import.meta.url);

// Singleton state
let pipeline: any = null;
let loadingPromise: Promise<any> | null = null;
let loadFailed = false;
let nativeBindingChecked = false;

export function resolveOnnxRuntimeBindingPath(): string | null {
  try {
    const packageJsonPath = require.resolve("onnxruntime-node/package.json");
    return join(dirname(packageJsonPath), "bin", "napi-v6", process.platform, process.arch, "onnxruntime_binding.node");
  } catch {
    return null;
  }
}

/** The devices that onnxruntime-node ships its add-on for. A regression compares them with the package's files. */
const ONNX_RUNTIME_DEVICES = ["darwin/arm64", "linux/arm64", "linux/x64", "win32/arm64", "win32/x64"];

/**
 * Why the small models that run inside the server (Marinara's own search, the built-in voices, Local Whisper and the
 * avatars' mood reader) can't run here, or null when they can. They all need ONNX Runtime's add-on. The larger built-in
 * models run as a separate program, so this says nothing about them. GET /api/local-models tells the client.
 */
export function smallModelsUnsupportedReason(
  bindingPath = resolveOnnxRuntimeBindingPath(),
): SmallModelsUnsupported | null {
  // First, so that a Lite build does not promise that a full install would run them on such a device.
  if (!ONNX_RUNTIME_DEVICES.includes(`${process.platform}/${process.arch}`)) return "device";
  if (!getHostCapabilities().localModels) return "lite";
  return bindingPath && existsSync(bindingPath) ? null : "install";
}

const UNSUPPORTED_TEXT: Record<SmallModelsUnsupported, string> = {
  device: "This device can't run the local model for this.",
  lite: "This is a Lite build of Marinara, and the local model for this needs a full install.",
  install:
    "This install of Marinara is missing the part that runs the local model for this. Reinstall Marinara to repair it.",
};

/** The same in plain words, for an error a person reads, with what to use instead. Null when the models can run. */
export function smallModelsUnsupportedText(instead: string): string | null {
  const reason = smallModelsUnsupportedReason();
  return reason && `${UNSUPPORTED_TEXT[reason]} ${instead}`;
}

function hasNativeOnnxRuntimeBinding(): boolean {
  if (smallModelsUnsupportedReason() === null) return true;

  if (!nativeBindingChecked) {
    nativeBindingChecked = true;
    logger.info(
      "[local-embedder] Local memory embeddings disabled: onnxruntime-node native binding is unavailable for %s/%s. Reinstall dependencies with the same Node architecture used to run Marinara.",
      process.platform,
      process.arch,
    );
  }

  return false;
}

/**
 * Lazy-load the feature-extraction pipeline.
 * Returns null if the library or model can't be loaded.
 */
async function getPipeline(): Promise<any> {
  if (pipeline) return pipeline;
  if (!hasLocalModels) return null;
  if (loadFailed) return null;
  if (!hasNativeOnnxRuntimeBinding()) {
    loadFailed = true;
    return null;
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      // Dynamic import — won't crash the server if package is missing
      const { pipeline: createPipeline, env } = await import("@huggingface/transformers");

      // Configure cache directory and disable remote model fetching checks
      env.cacheDir = CACHE_DIR;
      // Disable browser-specific features
      env.allowLocalModels = true;
      env.useBrowserCache = false;

      logger.info("[local-embedder] Loading model %s...", MODEL_ID);
      const start = Date.now();

      const p = await createPipeline("feature-extraction", MODEL_ID, {
        dtype: "q8", // quantized for speed + small size
        // By default ONNX Runtime starts a thread on every core, pins each one there and keeps them spinning between
        // runs, so the embeddings made after each reply could hold every core of a small board (#10197). Half the
        // cores, at least one, with idle threads asleep; giving a count also stops the pinning.
        session_options: {
          intraOpNumThreads: Math.max(1, Math.floor(availableParallelism() / 2)),
          extra: { session: { intra_op: { allow_spinning: "0" } } },
        },
      });

      const elapsed = Date.now() - start;
      logger.info("[local-embedder] Model loaded in %dms", elapsed);

      pipeline = p;
      return p;
    } catch (err) {
      loadFailed = true;
      logger.warn(err, "[local-embedder] Failed to load local embedding model");
      return null;
    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}

function isAborted(signal?: AbortSignal) {
  return signal?.aborted === true;
}

/**
 * Generate embeddings for one or more texts using the local model.
 * Returns an array of float vectors, or null if local embedding is unavailable.
 */
export async function localEmbed(texts: string[], signal?: AbortSignal): Promise<number[][] | null> {
  if (texts.length === 0) return [];
  if (isAborted(signal)) return null;

  const p = await getPipeline();
  if (!p) return null;
  if (isAborted(signal)) return null;

  try {
    const results: number[][] = [];
    // Process one at a time to keep memory usage predictable
    for (const text of texts) {
      if (isAborted(signal)) return null;
      const output = await p(text, { pooling: "mean", normalize: true });
      if (isAborted(signal)) return null;
      // output.tolist() returns [[...floats]]
      const arr: number[][] = output.tolist();
      results.push(arr[0]!);
    }
    return results;
  } catch (err) {
    logger.error(err, "[local-embedder] Embedding failed");
    return null;
  }
}

/**
 * Check if the local embedder is available (model loaded or loadable).
 */
export function isLocalEmbedderAvailable(): boolean {
  if (!hasLocalModels) return false;
  if (loadFailed) return false;
  return hasNativeOnnxRuntimeBinding();
}
