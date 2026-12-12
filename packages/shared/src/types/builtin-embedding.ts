/**
 * The built-in embedding model: a small search model Marinara downloads and runs itself, so semantic search
 * (lorebooks, Long-term memory, memory recall) needs no embedding server of the person's own.
 *
 * It runs as its own llama-server beside the built-in model and the decision model, on the llama.cpp runtime the
 * built-in model installs, and never shares or replaces either of them.
 */
import type { SidecarDownloadProgress } from "./sidecar.js";

/**
 * Pseudo-connection id for the built-in embedding model, wherever an embedding source is picked
 * (Connections > Embeddings, a Model's Embedding connection, a lorebook's Vectorize).
 * Distinct from LOCAL_SIDECAR_CONNECTION_ID, which embeds with the built-in chat model.
 */
export const BUILTIN_EMBEDDING_CONNECTION_ID = "__builtin_embedding__";

export type BuiltinEmbeddingModelId = "qwen3-embedding-0.6b" | "embeddinggemma-300m" | "nemotron-3.5-embed-1b";

/**
 * Which llama.cpp build runs a model: the one the built-in chat model installs (`chat`), or the newer build pinned
 * for decision models (`pinned`, llama.cpp b12503), which Marinara downloads with the model when it is missing.
 */
export type BuiltinEmbeddingRuntime = "chat" | "pinned";

/** A second file some models read pictures with (llama.cpp `--mmproj`). */
export interface BuiltinEmbeddingProjector {
  file: string;
  sha256: string;
  downloadSizeBytes: number;
}

export interface BuiltinEmbeddingModelInfo {
  id: BuiltinEmbeddingModelId;
  /** Display name, also the model name the embedding source reports (and that picks its query prefix). */
  label: string;
  /** HuggingFace repo and file. */
  repo: string;
  file: string;
  /** SHA-256 of the file (its LFS oid), checked after download. */
  sha256: string;
  downloadSizeBytes: number;
  /** Memory while working on long texts (weights, context and compute), measured on llama.cpp. */
  ramBytes: number;
  dimensions: number;
  /** llama.cpp pooling the model was trained with. */
  pooling: "last" | "mean";
  /** Tokens one text may have; longer texts are cut to fit. */
  contextSize: number;
  /**
   * llama.cpp physical batch. A model that reads a text both ways (mean pooling) needs the whole text in one batch;
   * a left-to-right model (last-token pooling) gives the same vector in smaller steps, with far less memory.
   */
  physicalBatch: number;
  license: string;
  /**
   * The Engine's own languages (UI_LANGUAGE_CODES) its makers name it as covering, or null when they give only a
   * count. Qwen3 names its 119 (Qwen3 Technical Report, Table 36 lists every Engine language); EmbeddingGemma's card
   * says "100+" and names none.
   */
  engineLanguages: readonly string[] | null;
  recommended: boolean;
  /** Which llama.cpp build runs it; the chat model's when unset. */
  runtime?: BuiltinEmbeddingRuntime;
  /** Reads pictures as well as text: the vision file downloaded beside the model. */
  projector?: BuiltinEmbeddingProjector;
}

/** Everything a model downloads: the model file and, for one that reads pictures, its vision file. */
export function builtinEmbeddingDownloadBytes(model: BuiltinEmbeddingModelInfo): number {
  return model.downloadSizeBytes + (model.projector?.downloadSizeBytes ?? 0);
}

export const BUILTIN_EMBEDDING_MODELS: readonly BuiltinEmbeddingModelInfo[] = [
  {
    id: "qwen3-embedding-0.6b",
    label: "Qwen3-Embedding-0.6B",
    repo: "Qwen/Qwen3-Embedding-0.6B-GGUF",
    file: "Qwen3-Embedding-0.6B-Q8_0.gguf",
    sha256: "06507c7b42688469c4e7298b0a1e16deff06caf291cf0a5b278c308249c3e439",
    downloadSizeBytes: 639_150_592,
    ramBytes: 2_000_000_000,
    dimensions: 1024,
    pooling: "last",
    contextSize: 4096,
    physicalBatch: 512,
    license: "Apache 2.0",
    engineLanguages: ["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pl", "pt-BR", "ru", "zh-Hans"],
    recommended: true,
  },
  {
    id: "embeddinggemma-300m",
    label: "EmbeddingGemma-300M",
    repo: "ggml-org/embeddinggemma-300M-GGUF",
    file: "embeddinggemma-300M-Q8_0.gguf",
    sha256: "b5ce9d77a3fc4b3b39ccb5643c36777911cc4eb46a66962eadfa3f5f60490d63",
    downloadSizeBytes: 333_590_944,
    ramBytes: 1_600_000_000,
    dimensions: 768,
    pooling: "mean",
    // It reads a whole text at once, so memory grows fast with length; 1024 tokens keeps it the lighter one.
    contextSize: 1024,
    physicalBatch: 1024,
    license: "Gemma",
    engineLanguages: null,
    recommended: false,
  },
  {
    // NVIDIA's text + picture search model (OpenMDW-1.1): finds document pages, pictures and text alike. Bigger and
    // slower than Qwen3, so it is a choice for searching pictures and file pages, not the default.
    id: "nemotron-3.5-embed-1b",
    label: "Nemotron-3.5-Embed-1B",
    repo: "maternion/Nemotron-3.5-Embed-1B-GGUF",
    file: "Nemotron-3.5-Embed-1B-Q8_0.gguf",
    sha256: "604ea36c087b51abd3e76f537fd2f302d3f154d0665332d644a3c06fb1102938",
    downloadSizeBytes: 1_220_295_616,
    // Measured on llama.cpp b12503 (CPU): 2.8 GB on long texts, up to 3.9 GB while reading a picture.
    ramBytes: 3_900_000_000,
    dimensions: 2048,
    pooling: "mean",
    // Reads a whole text (or picture) at once; a page picture is about 1,200 tokens, with room for its text.
    contextSize: 4096,
    physicalBatch: 4096,
    license: "OpenMDW-1.1",
    // The model card names its languages; of the Engine's, it leaves out Polish.
    engineLanguages: ["en", "ar", "de", "es", "fr", "hi", "ja", "ko", "pt-BR", "ru", "zh-Hans"],
    recommended: false,
    runtime: "pinned",
    projector: {
      file: "mmproj-Nemotron-3.5-Embed-1B-BF16.gguf",
      sha256: "fbd41e357248bdd4564228ffa0d661cfdeb913d5fb251e53dc1094c5b7b8cd09",
      downloadSizeBytes: 837_302_208,
    },
  },
];

/** Where the model runs: the GPU when the runtime has one (falling back to the CPU), or always the CPU. */
export type BuiltinEmbeddingDevice = "auto" | "cpu";

export interface BuiltinEmbeddingInstalledModel {
  file: string;
  bytes: number;
  downloadedAt: string;
}

export interface BuiltinEmbeddingStatus {
  /** False in Lite builds and on MLX-only setups, where there is no llama.cpp runtime. */
  supported: boolean;
  models: BuiltinEmbeddingModelInfo[];
  installed: Partial<Record<BuiltinEmbeddingModelId, BuiltinEmbeddingInstalledModel>>;
  /** The model embeddings use; always an installed one, or null. */
  activeModelId: BuiltinEmbeddingModelId | null;
  device: BuiltinEmbeddingDevice;
  /** The llama.cpp runtime the built-in model installs; models on the `chat` runtime borrow it. */
  runtimeInstalled: boolean;
  /** The active model reads pictures (its vision file is on disk). */
  readsPictures: boolean;
  running: boolean;
  starting: boolean;
  /** Process id while running, for measured memory. */
  pid: number | null;
  /** Resident memory of the running process, when the platform reports it. */
  memoryBytes: number | null;
  error: string | null;
  download: (SidecarDownloadProgress & { modelId: BuiltinEmbeddingModelId }) | null;
}
