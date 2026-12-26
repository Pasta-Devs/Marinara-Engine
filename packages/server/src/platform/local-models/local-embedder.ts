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
// and cached in data/models/. It runs in a process of its own
// (local-embedder.child.ts), which ends after ten idle minutes and
// starts again from the cached files on the next use.
import { fork } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import type { SmallModelsUnsupported } from "@marinara-engine/shared";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../data-layout.js";
import { logger } from "../../lib/logger.js";
import { getHostCapabilities } from "../host.js";
import { nodeProgram } from "../process.js";
import { downloadFileWithProgress } from "./sidecar-download.js";

const MODEL_ID = "Xenova/all-MiniLM-L6-v2";
/** What feature extraction with dtype q8 reads, in the folders where transformers.js looks for them. */
const MODEL_FILES = ["config.json", "tokenizer_config.json", "tokenizer.json", "onnx/model_quantized.onnx"];
const CACHE_DIR = dataPath(DATA_DIR, "models");
const IDLE_UNLOAD_MS = 10 * 60_000;
const hasLocalModels = getHostCapabilities().localModels;
const require = createRequire(import.meta.url);

/** The model in its own process. */
interface SearchModel {
  embed(text: string): Promise<number[]>;
  /** Whether a call waits for this process. Only then does it keep the server's Node running. */
  hold(held: boolean): void;
  end(): void;
}

// Singleton state
let model: SearchModel | null = null;
let loadingPromise: Promise<SearchModel | null> | null = null;
let loadFailed = false;
/** A model that ran before is worth another try: it must not stay off because one start after an idle spell failed. */
let hasLoaded = false;
/** Calls in progress, the load they may be waiting for included. */
let inFlight = 0;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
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
 * Why the small models that the server runs itself (Marinara's own search, the built-in voices, Local Whisper and the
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

async function downloadMissingFiles(): Promise<void> {
  for (const file of MODEL_FILES) {
    const destPath = join(CACHE_DIR, MODEL_ID, file);
    if (existsSync(destPath)) continue;
    await downloadFileWithProgress({
      url: `https://huggingface.co/${MODEL_ID}/resolve/main/${file}`,
      destPath,
      progress: { phase: "model", label: file },
    });
  }
}

/** Starts the model's process on the downloaded files and resolves once it can embed. */
function startModel(): Promise<SearchModel> {
  const program = nodeProgram();
  const child = fork(
    new URL(`./local-embedder.child.${import.meta.url.endsWith(".ts") ? "ts" : "js"}`, import.meta.url),
    [CACHE_DIR, MODEL_ID],
    {
      execPath: program.executable,
      env: { ...process.env, ...program.env },
      // Structured clones, so that a vector arrives exactly as it was made.
      serialization: "advanced",
      stdio: ["ignore", "inherit", "inherit", "ipc"],
      windowsHide: true,
    },
  );
  const waiting = new Map<number, { resolve: (vector: number[]) => void; reject: (error: Error) => void }>();
  let nextId = 0;
  return new Promise((resolve, reject) => {
    const started: SearchModel = {
      embed: (text) =>
        new Promise((resolveText, rejectText) => {
          const id = nextId++;
          waiting.set(id, { resolve: resolveText, reject: rejectText });
          child.send({ id, text });
        }),
      hold(held) {
        const change = held ? "ref" : "unref";
        child[change]();
        child.channel?.[change]();
      },
      end: () => void child.kill("SIGKILL"),
    };
    const lost = (error: Error) => {
      // Not when it was ended for being idle: the variable is empty by then, or holds a newer one.
      if (model === started) {
        model = null;
        logger.warn(error, "[local-embedder] The search model stopped; it loads again on its next use");
      }
      reject(error);
      for (const call of waiting.values()) call.reject(error);
      waiting.clear();
      started.end();
    };
    child.on(
      "message",
      (message: { ready?: true; failed?: string; id?: number; vector?: number[]; error?: string }) => {
        if (message.ready) {
          resolve(started);
        } else if (message.failed !== undefined) {
          lost(new Error(message.failed));
        } else if (message.id !== undefined) {
          const call = waiting.get(message.id);
          waiting.delete(message.id);
          if (message.vector) call?.resolve(message.vector);
          else call?.reject(new Error(message.error));
        }
      },
    );
    child.on("error", lost);
    child.on("exit", (code, signal) => lost(new Error(`The search model's process ended (${signal ?? code})`)));
  });
}

/**
 * Lazy-load the model.
 * Returns null if the library or model can't be loaded.
 */
async function getModel(): Promise<SearchModel | null> {
  if (model) return model;
  if (!hasLocalModels) return null;
  if (loadFailed) return null;
  if (!hasNativeOnnxRuntimeBinding()) {
    loadFailed = true;
    return null;
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      await downloadMissingFiles();

      logger.info("[local-embedder] Loading model %s...", MODEL_ID);
      const start = Date.now();

      model = await startModel();
      hasLoaded = true;

      const elapsed = Date.now() - start;
      logger.info("[local-embedder] Model loaded in %dms", elapsed);

      return model;
    } catch (err) {
      loadFailed = !hasLoaded;
      logger.warn(err, "[local-embedder] Failed to load local embedding model");
      return null;
    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}

function startUse(): void {
  inFlight += 1;
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = null;
  model?.hold(true);
}

function endUse(): void {
  inFlight -= 1;
  if (inFlight > 0 || !model) return;
  model.hold(false);
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (!model) return;
    model.end();
    model = null;
    logger.info("[local-embedder] Unloaded the search model after %d idle minutes", IDLE_UNLOAD_MS / 60_000);
  }, IDLE_UNLOAD_MS);
  // The unload never keeps the server running on its own.
  idleTimer.unref?.();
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

  startUse();
  try {
    const search = await getModel();
    if (!search) return null;
    if (isAborted(signal)) return null;

    const results: number[][] = [];
    // Process one at a time to keep memory usage predictable
    for (const text of texts) {
      if (isAborted(signal)) return null;
      const vector = await search.embed(text);
      if (isAborted(signal)) return null;
      results.push(vector);
    }
    return results;
  } catch (err) {
    logger.error(err, "[local-embedder] Embedding failed");
    return null;
  } finally {
    endUse();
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
