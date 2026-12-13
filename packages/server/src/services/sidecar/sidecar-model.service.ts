// Sidecar Local Model - Model Lifecycle Service
//
// Owns the persisted sidecar config plus local
// model download/list/delete flows for curated
// and custom HuggingFace models, including the
// Apple Silicon MLX-native path.

import { basename, isAbsolute, join, relative, resolve, sep } from "node:path";
import { sleep } from "../../utils/sleep.js";
import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, unlinkSync } from "node:fs";
import {
  SIDECAR_DEFAULT_CONFIG,
  SIDECAR_EMBEDDING_POOLING_TYPES,
  SIDECAR_RUNTIME_PREFERENCES,
  SIDECAR_MLX_MODELS,
  SIDECAR_MODELS,
  type DecisionThinkingMode,
  type SidecarBackend,
  type SidecarConfig,
  type SidecarCustomModelEntry,
  type SidecarDownloadProgress,
  type SidecarModelInfo,
  type SidecarQuantization,
  type SidecarStatus,
  type SidecarStatusResponse,
} from "@marinara-engine/shared";
import { getDataDir } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { downloadFileWithProgress, fetchJson, isAbortError } from "./sidecar-download.js";
import { mlxRuntimeService } from "./mlx-runtime.service.js";
import { sidecarRuntimeService } from "./sidecar-runtime.service.js";
import {
  assertSupportedLlamaCppModelPath,
  isSupportedLlamaCppModelFilename,
  validateLocalGgufPath,
} from "./sidecar-model-files.js";
import { logger } from "../../lib/logger.js";
import { writeFileAtomicSync } from "../../utils/atomic-write.js";

export const MODELS_DIR = dataPath(getDataDir(), "models");
export const CUSTOM_MODELS_DIR = join(MODELS_DIR, "custom");
export const CONFIG_PATH = join(MODELS_DIR, "sidecar-config.json");
export const LEGACY_RUNTIME_STAMP_PATH = join(MODELS_DIR, "sidecar-runtime-stamp.txt");

type ProgressCallback = (progress: SidecarDownloadProgress) => void;

interface HuggingFaceTreeEntry {
  type?: string;
  path?: string;
  size?: number;
  lfs?: { size?: number };
}

interface HuggingFaceModelApiResponse {
  id?: string;
  library_name?: string | null;
  tags?: string[];
  gguf?: unknown;
  safetensors?: { total?: number } | null;
  config?: {
    quantization_config?: {
      bits?: number;
    };
  } | null;
}

function normalizeRepoPath(repo: string): string {
  return repo.trim().replace(/^\/+|\/+$/g, "");
}

function isValidRepoPath(repo: string): boolean {
  return /^[^/\s]+\/[^/\s]+$/.test(repo);
}

function buildHuggingFaceDownloadUrl(repo: string, modelPath: string): string {
  const encodedPath = modelPath
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `https://huggingface.co/${repo}/resolve/main/${encodedPath}`;
}

function slugifyRepo(repo: string): string {
  return repo.replace(/[^A-Za-z0-9._-]+/g, "__");
}

function extractQuantizationLabel(filename: string): string | null {
  const stem = basename(filename, ".gguf");
  const match = stem.match(/(?:^|[-_.])(IQ\d+(?:_[A-Z0-9]+)*|Q\d+(?:_[A-Z0-9]+)*)(?:$|[-_.])/i);
  return match?.[1]?.toUpperCase() ?? null;
}

function ensureWithinModelsDir(targetPath: string): string {
  const resolvedRoot = resolve(MODELS_DIR);
  const resolvedTarget = resolve(targetPath);
  if (resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + sep)) {
    throw new Error("Resolved model path escaped the sidecar models directory");
  }
  return resolvedTarget;
}

function isMacAppleSilicon(): boolean {
  return process.platform === "darwin" && process.arch === "arm64";
}

function repoLeaf(repo: string): string {
  return repo.split("/").filter(Boolean).pop() ?? repo;
}

function isRuntimePreference(value: unknown): value is SidecarConfig["runtimePreference"] {
  return typeof value === "string" && (SIDECAR_RUNTIME_PREFERENCES as readonly string[]).includes(value);
}

function isEmbeddingPooling(value: unknown): value is SidecarConfig["embeddingPooling"] {
  return typeof value === "string" && (SIDECAR_EMBEDDING_POOLING_TYPES as readonly string[]).includes(value);
}

function normalizeIntegerSetting(value: unknown, fallback: number, min: number, max?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  const rounded = Math.max(min, Math.round(value));
  return max === undefined ? rounded : Math.min(max, rounded);
}

function normalizeFloatSetting(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function normalizeBooleanSetting(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

class SidecarModelService {
  private loadedConfig: SidecarConfig | null = null;
  private currentStatus: SidecarStatus = "not_downloaded";
  private downloadAbort: AbortController | null = null;
  private progressListeners = new Set<ProgressCallback>();

  /** Creates the model folders and reads the config on first use, so importing this module does no disk work. */
  private ensureLoaded(): SidecarConfig {
    if (!this.loadedConfig) {
      mkdirSync(MODELS_DIR, { recursive: true });
      mkdirSync(CUSTOM_MODELS_DIR, { recursive: true });
      this.loadedConfig = this.loadConfig();
      this.currentStatus = this.detectStatus();
    }
    return this.loadedConfig;
  }

  private get config(): SidecarConfig {
    return this.ensureLoaded();
  }

  private set config(next: SidecarConfig) {
    this.ensureLoaded();
    this.loadedConfig = next;
  }

  private get status(): SidecarStatus {
    this.ensureLoaded();
    return this.currentStatus;
  }

  private set status(next: SidecarStatus) {
    this.ensureLoaded();
    this.currentStatus = next;
  }

  private loadConfig(): SidecarConfig {
    let nextConfig: SidecarConfig = { ...SIDECAR_DEFAULT_CONFIG };
    let shouldRewrite = false;

    try {
      if (existsSync(CONFIG_PATH)) {
        const raw = JSON.parse(readFileSync(CONFIG_PATH, "utf-8")) as Partial<SidecarConfig>;
        nextConfig = { ...SIDECAR_DEFAULT_CONFIG, ...raw };
        nextConfig.contextSize = normalizeIntegerSetting(
          nextConfig.contextSize,
          SIDECAR_DEFAULT_CONFIG.contextSize,
          512,
        );
        nextConfig.maxTokens = normalizeIntegerSetting(nextConfig.maxTokens, SIDECAR_DEFAULT_CONFIG.maxTokens, 64);
        nextConfig.temperature = normalizeFloatSetting(
          nextConfig.temperature,
          SIDECAR_DEFAULT_CONFIG.temperature,
          0,
          2,
        );
        nextConfig.topP = normalizeFloatSetting(nextConfig.topP, SIDECAR_DEFAULT_CONFIG.topP, Number.EPSILON, 1);
        nextConfig.topK = normalizeIntegerSetting(nextConfig.topK, SIDECAR_DEFAULT_CONFIG.topK, 0, 500);
        // Before Auto existed every config carried the old default of 2. Those become Auto, which still
        // picks 2 wherever the second slot fits; a 2 chosen after this point is kept.
        if (raw.maxParallelJobsVersion !== 2) {
          if (raw.maxParallelJobs === 2 || raw.maxParallelJobs === undefined) nextConfig.maxParallelJobs = 0;
          nextConfig.maxParallelJobsVersion = 2;
          shouldRewrite = true;
        }
        nextConfig.maxParallelJobs = normalizeIntegerSetting(
          nextConfig.maxParallelJobs,
          SIDECAR_DEFAULT_CONFIG.maxParallelJobs,
          0,
          16,
        );
        nextConfig.gpuLayers = normalizeIntegerSetting(
          nextConfig.gpuLayers,
          SIDECAR_DEFAULT_CONFIG.gpuLayers,
          -1,
          1024,
        );
        if (!["f16", "q8_0", "q4_0"].includes(nextConfig.kvCacheType ?? "")) {
          nextConfig.kvCacheType = "f16";
          shouldRewrite = true;
        }
        if (
          nextConfig.externalModelPath &&
          (typeof nextConfig.externalModelPath !== "string" || !isAbsolute(nextConfig.externalModelPath))
        ) {
          nextConfig.externalModelPath = null;
          shouldRewrite = true;
        }
        nextConfig.enableNativeToolCalls = normalizeBooleanSetting(
          nextConfig.enableNativeToolCalls,
          SIDECAR_DEFAULT_CONFIG.enableNativeToolCalls,
        );
        nextConfig.embeddingBatchSize = normalizeIntegerSetting(
          nextConfig.embeddingBatchSize,
          SIDECAR_DEFAULT_CONFIG.embeddingBatchSize,
          128,
          32768,
        );

        if (!isEmbeddingPooling(nextConfig.embeddingPooling)) {
          nextConfig.embeddingPooling = SIDECAR_DEFAULT_CONFIG.embeddingPooling;
          shouldRewrite = true;
        }

        if (!isRuntimePreference(nextConfig.runtimePreference)) {
          nextConfig.runtimePreference = SIDECAR_DEFAULT_CONFIG.runtimePreference;
          shouldRewrite = true;
        }

        // v1.5.x configs only tracked the curated quantization. Migrate them to an explicit model ref.
        if (!nextConfig.modelPath && !nextConfig.modelRepo && nextConfig.quantization) {
          const curated = SIDECAR_MODELS.find((model) => model.quantization === nextConfig.quantization);
          nextConfig.modelPath = curated?.filename ?? null;
          nextConfig.backend = "llama_cpp";
          shouldRewrite = true;
        }

        if (nextConfig.modelPath && !this.isSafeRelativeModelPath(nextConfig.modelPath)) {
          nextConfig.modelPath = null;
          nextConfig.quantization = null;
          nextConfig.customModelRepo = null;
          shouldRewrite = true;
        }

        const resolvedBackend = this.resolveBackend(nextConfig);
        if (nextConfig.backend !== resolvedBackend) {
          nextConfig.backend = resolvedBackend;
          shouldRewrite = true;
        }

        if (resolvedBackend === "llama_cpp" && nextConfig.modelRepo) {
          nextConfig.modelRepo = null;
          shouldRewrite = true;
        }

        if (resolvedBackend === "mlx" && nextConfig.modelPath) {
          nextConfig.modelPath = null;
          shouldRewrite = true;
        }
      }
    } catch {
      shouldRewrite = true;
      nextConfig = { ...SIDECAR_DEFAULT_CONFIG };
    }

    if (shouldRewrite) {
      this.writeConfig(nextConfig);
    }

    return nextConfig;
  }

  private writeConfig(config: SidecarConfig): void {
    writeFileAtomicSync(CONFIG_PATH, JSON.stringify(config, null, 2));
  }

  private saveConfig(): void {
    this.writeConfig(this.config);
  }

  private detectStatus(): SidecarStatus {
    return this.hasConfiguredModel() ? "downloaded" : "not_downloaded";
  }

  private isSafeRelativeModelPath(modelPath: string): boolean {
    try {
      const resolved = this.resolveModelPath(modelPath);
      const rel = relative(resolve(MODELS_DIR), resolved);
      return rel !== "" && !rel.startsWith("..") && !rel.split(/[\\/]/).includes("..");
    } catch {
      return false;
    }
  }

  private resolveModelPath(modelPath: string): string {
    return ensureWithinModelsDir(join(MODELS_DIR, modelPath));
  }

  private resolveBackend(config: SidecarConfig = this.config): SidecarBackend {
    if (config.modelPath || config.externalModelPath) {
      return "llama_cpp";
    }
    if (config.backend === "mlx" && isMacAppleSilicon()) {
      return "mlx";
    }
    if (config.modelRepo && isMacAppleSilicon()) {
      return "mlx";
    }
    return isMacAppleSilicon() ? "mlx" : "llama_cpp";
  }

  private getCuratedModelsForCurrentPlatform(): SidecarModelInfo[] {
    return isMacAppleSilicon() ? SIDECAR_MLX_MODELS : SIDECAR_MODELS;
  }

  private getModelFilePathForConfig(config: SidecarConfig = this.config): string | null {
    if (config.externalModelPath) {
      return existsSync(config.externalModelPath) ? config.externalModelPath : null;
    }
    if (!config.modelPath) return null;
    const resolved = this.resolveModelPath(config.modelPath);
    return existsSync(resolved) ? resolved : null;
  }

  private getConfiguredModelFileTarget(config: SidecarConfig): string | null {
    if (config.externalModelPath) return config.externalModelPath;
    if (!config.modelPath) return null;
    try {
      return this.resolveModelPath(config.modelPath);
    } catch {
      return null;
    }
  }

  private hasConfiguredModel(config: SidecarConfig = this.config): boolean {
    return this.resolveBackend(config) === "mlx"
      ? mlxRuntimeService.hasModelCache(config.modelRepo)
      : this.getModelFilePathForConfig(config) !== null;
  }

  private cachedModelSize: { key: string; size: number | null; at: number } | null = null;

  /**
   * The configured model's size, read at most every ten seconds. Called on request paths
   * (the slot count and memory checks), where a file stat on every call is not wanted.
   */
  getCachedModelSize(): number | null {
    const key = `${this.config.backend}:${this.config.modelPath ?? ""}:${this.config.externalModelPath ?? ""}:${this.config.modelRepo ?? ""}`;
    const now = Date.now();
    if (this.cachedModelSize && this.cachedModelSize.key === key && now - this.cachedModelSize.at < 10_000) {
      return this.cachedModelSize.size;
    }
    const size = this.getConfiguredModelSize();
    this.cachedModelSize = { key, size, at: now };
    return size;
  }

  private getConfiguredModelSize(config: SidecarConfig = this.config): number | null {
    if (this.resolveBackend(config) === "mlx") {
      const curated = this.getCuratedModelsForCurrentPlatform().find(
        (model) => model.repoId === config.modelRepo || model.quantization === config.quantization,
      );
      return curated?.sizeBytes ?? null;
    }

    const modelPath = this.getModelFilePathForConfig(config);
    if (!modelPath) {
      return null;
    }

    try {
      return statSync(modelPath).size;
    } catch {
      return null;
    }
  }

  private isUsableModelFile(path: string, expectedSize: number | null | undefined): boolean {
    try {
      const actualSize = statSync(path).size;
      if (actualSize <= 0) {
        return false;
      }
      return typeof expectedSize === "number" && expectedSize > 0 ? actualSize === expectedSize : true;
    } catch {
      return false;
    }
  }

  private getExactDownloadSize(modelInfo: SidecarModelInfo): number | null {
    return typeof modelInfo.downloadSizeBytes === "number" && modelInfo.downloadSizeBytes > 0
      ? modelInfo.downloadSizeBytes
      : null;
  }

  private removeInvalidModelFile(path: string): void {
    try {
      unlinkSync(path);
    } catch {
      // Best-effort cleanup; the follow-up download will surface persistent filesystem errors.
    }
  }

  private getModelDisplayName(config: SidecarConfig = this.config): string | null {
    if (this.resolveBackend(config) === "mlx") {
      if (!config.modelRepo) {
        return null;
      }

      const curated = this.getCuratedModelsForCurrentPlatform().find((model) => model.repoId === config.modelRepo);
      return curated?.label ?? repoLeaf(config.modelRepo);
    }

    const modelPath = this.getModelFilePathForConfig(config);
    return modelPath ? basename(modelPath) : null;
  }

  private cleanupPreviousModel(previousConfig: SidecarConfig, nextConfig: SidecarConfig): void {
    if (previousConfig.externalModelPath) return;
    const previousBackend = this.resolveBackend(previousConfig);
    const nextBackend = this.resolveBackend(nextConfig);

    if (previousBackend === "mlx") {
      if (previousConfig.modelRepo && previousConfig.modelRepo !== nextConfig.modelRepo) {
        mlxRuntimeService.clearModelCache(previousConfig.modelRepo);
      }
      return;
    }

    const previousPath = this.getConfiguredModelFileTarget(previousConfig);
    if (!previousPath || !existsSync(previousPath)) {
      return;
    }

    if (nextBackend === "llama_cpp") {
      const nextPath = this.getConfiguredModelFileTarget(nextConfig);
      if (nextPath === previousPath) {
        return;
      }
    }

    unlinkSync(previousPath);
  }

  private async fetchRepoInfo(repo: string): Promise<HuggingFaceModelApiResponse> {
    return await fetchJson<HuggingFaceModelApiResponse>(`https://huggingface.co/api/models/${repo}`);
  }

  private inferMlxQuantizationLabel(info: HuggingFaceModelApiResponse, entries: HuggingFaceTreeEntry[]): string | null {
    const quantizationBits = info.config?.quantization_config?.bits;
    if (typeof quantizationBits === "number" && Number.isFinite(quantizationBits)) {
      return `${quantizationBits}-bit MLX`;
    }

    const tag = info.tags?.find((value) => /^\d+-bit$/i.test(value));
    if (tag) {
      return `${tag} MLX`;
    }

    const hasOptiqMetadata = entries.some((entry) => entry.path?.toLowerCase().endsWith("optiq_metadata.json"));
    if (hasOptiqMetadata) {
      return "OptiQ MLX";
    }

    return "MLX";
  }

  private inferMlxRepoSize(info: HuggingFaceModelApiResponse, entries: HuggingFaceTreeEntry[]): number | null {
    const safetensorsTotal = info.safetensors?.total;
    if (typeof safetensorsTotal === "number" && Number.isFinite(safetensorsTotal) && safetensorsTotal > 0) {
      return safetensorsTotal;
    }

    const total = entries.reduce((sum, entry) => {
      const isWeightFile = entry.path?.toLowerCase().endsWith(".safetensors");
      if (!isWeightFile) {
        return sum;
      }
      return sum + (entry.size ?? entry.lfs?.size ?? 0);
    }, 0);
    return total > 0 ? total : null;
  }

  private isMlxRepo(info: HuggingFaceModelApiResponse, entries: HuggingFaceTreeEntry[]): boolean {
    const tags = new Set((info.tags ?? []).map((tag) => tag.toLowerCase()));
    if (info.gguf || tags.has("gguf")) {
      return false;
    }

    if ((info.library_name ?? "").toLowerCase() === "mlx" || tags.has("mlx")) {
      return true;
    }

    const files = entries.map((entry) => entry.path?.toLowerCase() ?? "");
    if (files.some((path) => path.endsWith(".gguf"))) {
      return false;
    }

    const hasConfig = files.some((path) => path.endsWith("config.json"));
    const hasTokenizer = files.some((path) => path.endsWith("tokenizer.json") || path.endsWith("tokenizer.model"));
    const hasSafetensors = files.some((path) => path.endsWith(".safetensors"));
    return hasConfig && hasTokenizer && hasSafetensors;
  }

  private async resolveCustomMlxRepo(repo: string): Promise<SidecarCustomModelEntry> {
    const info = await this.fetchRepoInfo(repo);
    const tags = new Set((info.tags ?? []).map((tag) => tag.toLowerCase()));
    const isClearlyGguf = Boolean(info.gguf) || tags.has("gguf");
    const isClearlyMlx = (info.library_name ?? "").toLowerCase() === "mlx" || tags.has("mlx");
    const entries = isClearlyMlx || isClearlyGguf ? [] : await this.fetchRepoTree(repo);

    if (!this.isMlxRepo(info, entries)) {
      throw new Error(
        "That repository does not look like an MLX model repo. On Apple Silicon, custom HuggingFace models must be MLX-native repos, not GGUF repos.",
      );
    }

    return {
      path: repo,
      filename: repo,
      sizeBytes: this.inferMlxRepoSize(info, entries),
      quantizationLabel: this.inferMlxQuantizationLabel(info, entries),
      downloadUrl: `https://huggingface.co/${repo}`,
    };
  }

  private emitProgress(progress: SidecarDownloadProgress, inline?: ProgressCallback): void {
    try {
      inline?.(progress);
    } catch (error) {
      logger.warn(error, "[sidecar] Inline progress listener failed");
    }
    for (const listener of this.progressListeners) {
      try {
        listener(progress);
      } catch (error) {
        logger.warn(error, "[sidecar] Progress listener failed");
      }
    }
  }

  private buildModelErrorProgress(error: unknown): SidecarDownloadProgress {
    return {
      phase: "model",
      status: "error",
      downloaded: 0,
      total: 0,
      speed: 0,
      error: error instanceof Error ? error.message : "Model download failed",
    };
  }

  getStatus(): SidecarStatusResponse {
    const backend = this.resolveBackend();
    const runtime =
      backend === "mlx"
        ? mlxRuntimeService.getStatus()
        : {
            ...sidecarRuntimeService.getStatus(this.config.runtimePreference),
            backend: "llama_cpp" as const,
          };

    return {
      status: this.status,
      config: { ...this.config, backend },
      modelDownloaded: this.hasConfiguredModel(),
      modelDisplayName: this.getModelDisplayName(),
      modelSize: this.getConfiguredModelSize(),
      runtime,
      logPath: sidecarRuntimeService.getLogPath(),
      platform: process.platform,
      arch: process.arch,
      curatedModels: this.getCuratedModelsForCurrentPlatform(),
      runtimeDiagnostics: backend === "mlx" ? undefined : sidecarRuntimeService.getDiagnostics(),
    };
  }

  getConfig(): SidecarConfig {
    return { ...this.config, backend: this.resolveBackend() };
  }

  isEnabled(): boolean {
    return this.config.useForGameScene || this.config.useForTrackers;
  }

  getResolvedBackend(): SidecarBackend {
    return this.resolveBackend();
  }

  /**
   * Record how this slot's model may answer an activation question.
   *
   * The operator's own choice, and only theirs: when Auto finds that the loaded model
   * cannot answer in one token, that verdict goes in the decision backend's per-model
   * cache rather than being written back over this setting.
   */
  setDecisionThinking(decisionThinking: DecisionThinkingMode): void {
    if (this.config.decisionThinking === decisionThinking) return;
    this.config = { ...this.config, decisionThinking };
    this.saveConfig();
  }

  getConfiguredModelRef(): string | null {
    return this.resolveBackend() === "mlx"
      ? mlxRuntimeService.hasModelCache(this.config.modelRepo)
        ? this.config.modelRepo
        : null
      : this.getModelFilePath();
  }

  getModelFilePath(): string | null {
    return this.getModelFilePathForConfig();
  }

  getModelRelativePath(): string | null {
    return this.getModelFilePath() ? this.config.modelPath : null;
  }

  isReady(): boolean {
    return this.status === "ready" || this.status === "downloaded" || this.status === "starting_server";
  }

  updateConfig(
    partial: Partial<
      Pick<
        SidecarConfig,
        | "useForTrackers"
        | "useAsAgentsDefault"
        | "useAsMainDefault"
        | "useForGameScene"
        | "contextSize"
        | "maxTokens"
        | "temperature"
        | "topP"
        | "topK"
        | "maxParallelJobs"
        | "gpuLayers"
        | "kvCacheType"
        | "enableNativeToolCalls"
        | "embeddingPooling"
        | "embeddingBatchSize"
        | "runtimePreference"
        | "decisionThinking"
      >
    >,
  ): SidecarConfig {
    this.config = { ...this.config, ...partial };
    this.saveConfig();
    if (this.status === "not_downloaded" && this.hasConfiguredModel()) {
      this.status = "downloaded";
    }
    return { ...this.config, backend: this.resolveBackend() };
  }

  selectLocalModel(filePath: string): void {
    if (this.status.startsWith("downloading"))
      throw new Error("Wait for the current download before switching models.");
    const selected = validateLocalGgufPath(filePath);
    // An existing file is borrowed, including files selected from data/models.
    // Do not clean up either it or the previously selected download when switching here.
    const nextConfig: SidecarConfig = {
      ...this.config,
      backend: "llama_cpp",
      modelPath: null,
      externalModelPath: selected,
      modelRepo: null,
      customModelRepo: null,
      quantization: null,
    };
    this.writeConfig(nextConfig);
    this.config = nextConfig;
    this.status = "downloaded";
  }

  async download(quantization: SidecarQuantization, onProgress?: ProgressCallback): Promise<void> {
    const modelInfo = this.getCuratedModelsForCurrentPlatform().find((model) => model.quantization === quantization);
    if (!modelInfo) {
      throw new Error(`Unknown sidecar quantization: ${quantization}`);
    }

    const previousConfig = { ...this.config };

    if (modelInfo.backend === "mlx") {
      const repoId = modelInfo.repoId ?? modelInfo.filename;
      const nextConfig: SidecarConfig = {
        ...previousConfig,
        backend: "mlx",
        modelPath: null,
        externalModelPath: null,
        modelRepo: repoId,
        quantization,
        customModelRepo: null,
      };
      this.status = "downloading_model";
      try {
        await mlxRuntimeService.downloadModel(repoId, modelInfo.label, modelInfo.sizeBytes, (progress) =>
          this.emitProgress(progress, onProgress),
        );
      } catch (error) {
        this.status = this.detectStatus();
        this.emitProgress(this.buildModelErrorProgress(error), onProgress);
        throw error;
      }
      this.cleanupPreviousModel(previousConfig, nextConfig);
      this.config = nextConfig;
      this.saveConfig();
      this.status = "downloaded";
      return;
    }

    const relativePath = modelInfo.filename;
    const destination = this.resolveModelPath(relativePath);
    if (
      previousConfig.externalModelPath &&
      existsSync(destination) &&
      existsSync(previousConfig.externalModelPath) &&
      realpathSync(destination) === realpathSync(previousConfig.externalModelPath)
    ) {
      throw new Error("This file is already selected from disk. Keep that selection or choose a different download.");
    }
    const expectedBytes = this.getExactDownloadSize(modelInfo);
    const nextConfig: SidecarConfig = {
      ...previousConfig,
      backend: "llama_cpp",
      modelPath: relativePath,
      externalModelPath: null,
      modelRepo: null,
      quantization,
      customModelRepo: null,
    };
    if (existsSync(destination) && this.isUsableModelFile(destination, expectedBytes)) {
      this.cleanupPreviousModel(previousConfig, nextConfig);
      this.config = nextConfig;
      this.saveConfig();
      this.status = "downloaded";
      const downloadedBytes = expectedBytes ?? statSync(destination).size;
      this.emitProgress(
        {
          phase: "model",
          status: "complete",
          downloaded: downloadedBytes,
          total: downloadedBytes,
          speed: 0,
          label: modelInfo.label,
        },
        onProgress,
      );
      return;
    }
    if (existsSync(destination)) {
      this.removeInvalidModelFile(destination);
    }

    if (!modelInfo.downloadUrl) {
      throw new Error(`The ${modelInfo.label} preset is missing a download URL.`);
    }

    await this.downloadModelFile(
      {
        url: modelInfo.downloadUrl,
        relativePath,
        label: modelInfo.label,
        expectedBytes,
      },
      onProgress,
    );

    this.cleanupPreviousModel(previousConfig, nextConfig);
    this.config = nextConfig;
    this.saveConfig();
    this.status = "downloaded";
  }

  async listHuggingFaceModels(repoInput: string): Promise<SidecarCustomModelEntry[]> {
    const repo = normalizeRepoPath(repoInput);
    if (!isValidRepoPath(repo)) {
      throw new Error("Repository must be in owner/repo format");
    }

    if (isMacAppleSilicon()) {
      return [await this.resolveCustomMlxRepo(repo)];
    }

    const entries = await this.fetchRepoTree(repo);
    const ggufEntries = entries.filter(
      (entry) => entry.type === "file" && entry.path && isSupportedLlamaCppModelFilename(entry.path),
    );
    if (ggufEntries.length === 0) {
      return [];
    }

    return ggufEntries
      .map((entry) => {
        const path = entry.path!;
        return {
          path,
          filename: basename(path),
          sizeBytes: entry.size ?? entry.lfs?.size ?? null,
          quantizationLabel: extractQuantizationLabel(path),
          downloadUrl: buildHuggingFaceDownloadUrl(repo, path),
        } satisfies SidecarCustomModelEntry;
      })
      .sort((a, b) => a.filename.localeCompare(b.filename));
  }

  async downloadCustomModel(
    repoInput: string,
    modelPath?: string,
    onProgress?: ProgressCallback,
  ): Promise<SidecarCustomModelEntry> {
    const repo = normalizeRepoPath(repoInput);
    if (!isValidRepoPath(repo)) {
      throw new Error("Repository must be in owner/repo format");
    }

    const previousConfig = { ...this.config };

    if (isMacAppleSilicon()) {
      const selected = await this.resolveCustomMlxRepo(repo);
      const nextConfig: SidecarConfig = {
        ...previousConfig,
        backend: "mlx",
        modelPath: null,
        externalModelPath: null,
        modelRepo: repo,
        quantization: null,
        customModelRepo: repo,
      };
      this.status = "downloading_model";
      try {
        await mlxRuntimeService.downloadModel(repo, selected.filename, selected.sizeBytes, (progress) =>
          this.emitProgress(progress, onProgress),
        );
      } catch (error) {
        this.status = this.detectStatus();
        this.emitProgress(this.buildModelErrorProgress(error), onProgress);
        throw error;
      }
      this.cleanupPreviousModel(previousConfig, nextConfig);
      this.config = nextConfig;
      this.saveConfig();
      this.status = "downloaded";
      return selected;
    }

    const models = await this.listHuggingFaceModels(repo);
    const selected = models.find((entry) => entry.path === modelPath || entry.filename === modelPath);
    if (!selected) {
      throw new Error("Selected GGUF was not found in that repository");
    }
    assertSupportedLlamaCppModelPath(selected.path);

    const relativePath = join("custom", `${slugifyRepo(repo)}__${selected.filename}`).replace(/\\/g, "/");
    const destination = this.resolveModelPath(relativePath);
    if (
      previousConfig.externalModelPath &&
      existsSync(destination) &&
      existsSync(previousConfig.externalModelPath) &&
      realpathSync(destination) === realpathSync(previousConfig.externalModelPath)
    ) {
      throw new Error("This file is already selected from disk. Keep that selection or choose a different download.");
    }
    const nextConfig: SidecarConfig = {
      ...previousConfig,
      backend: "llama_cpp",
      modelPath: relativePath,
      externalModelPath: null,
      modelRepo: null,
      quantization: null,
      customModelRepo: repo,
    };
    if (existsSync(destination) && !this.isUsableModelFile(destination, selected.sizeBytes)) {
      this.removeInvalidModelFile(destination);
    }

    if (!existsSync(destination)) {
      await this.downloadModelFile(
        {
          url: selected.downloadUrl,
          relativePath,
          label: selected.filename,
          expectedBytes: selected.sizeBytes,
        },
        onProgress,
      );
    } else {
      this.emitProgress(
        {
          phase: "model",
          status: "complete",
          downloaded: selected.sizeBytes ?? 0,
          total: selected.sizeBytes ?? 0,
          speed: 0,
          label: selected.filename,
        },
        onProgress,
      );
    }

    this.cleanupPreviousModel(previousConfig, nextConfig);
    this.config = nextConfig;
    this.saveConfig();
    this.status = "downloaded";
    return selected;
  }

  private async fetchRepoTree(repo: string): Promise<HuggingFaceTreeEntry[]> {
    const attempts = [
      `https://huggingface.co/api/models/${repo}/tree/main?recursive=1`,
      `https://huggingface.co/api/models/${repo}/tree/master?recursive=1`,
    ];

    let lastError: unknown;
    for (const url of attempts) {
      try {
        return await fetchJson<HuggingFaceTreeEntry[]>(url);
      } catch (error) {
        lastError = error;
      }
    }

    throw lastError instanceof Error ? lastError : new Error("Failed to load HuggingFace repository tree");
  }

  private async downloadModelFile(
    input: { url: string; relativePath: string; label: string; expectedBytes?: number | null },
    onProgress?: ProgressCallback,
  ): Promise<void> {
    if (this.downloadAbort) {
      throw new Error("Another sidecar download is already in progress");
    }

    this.status = "downloading_model";
    this.downloadAbort = new AbortController();
    const destination = this.resolveModelPath(input.relativePath);

    try {
      await downloadFileWithProgress({
        url: input.url,
        destPath: destination,
        signal: this.downloadAbort.signal,
        expectedBytes: input.expectedBytes,
        progress: {
          phase: "model",
          label: input.label,
        },
        onProgress: (progress) => this.emitProgress(progress, onProgress),
      });
    } catch (error) {
      this.status = this.detectStatus();
      if (isAbortError(error)) {
        throw new Error("Download cancelled");
      }

      const progress = this.buildModelErrorProgress(error);
      this.emitProgress(progress, onProgress);
      throw error;
    } finally {
      this.downloadAbort = null;
    }
  }

  cancelDownload(): void {
    this.downloadAbort?.abort();
    this.downloadAbort = null;
  }

  private async removeModelFileWithRetry(modelPath: string): Promise<void> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        unlinkSync(modelPath);
        return;
      } catch (error) {
        const code = error instanceof Error && "code" in error ? String((error as NodeJS.ErrnoException).code) : "";
        const canRetry = (code === "EBUSY" || code === "EPERM") && attempt < 4;
        if (!canRetry) {
          logger.warn(error, "[sidecar] Failed to remove local model file %s", modelPath);
          return;
        }
        await sleep(250);
      }
    }
  }

  async deleteModel(): Promise<void> {
    if (this.resolveBackend() === "mlx") {
      mlxRuntimeService.clearModelCache();
    } else {
      const modelPath = this.getModelFilePath();
      if (modelPath && !this.config.externalModelPath && existsSync(modelPath)) {
        await this.removeModelFileWithRetry(modelPath);
      }
    }

    this.config = {
      ...this.config,
      backend: isMacAppleSilicon() ? "mlx" : "llama_cpp",
      modelPath: null,
      externalModelPath: null,
      modelRepo: null,
      quantization: null,
      customModelRepo: null,
      useAsMainDefault: false,
    };
    this.saveConfig();
    this.status = "not_downloaded";
  }

  addProgressListener(callback: ProgressCallback): void {
    this.progressListeners.add(callback);
  }

  removeProgressListener(callback: ProgressCallback): void {
    this.progressListeners.delete(callback);
  }

  setStatus(status: SidecarStatus): void {
    this.status = status;
  }

  /** Whether the config has been read, which also created the model folders. */
  isConfigLoaded(): boolean {
    return this.loadedConfig !== null;
  }

  emitExternalProgress(progress: SidecarDownloadProgress): void {
    this.emitProgress(progress);
  }

  clearLegacyRuntimeStamp(): void {
    try {
      if (existsSync(LEGACY_RUNTIME_STAMP_PATH)) {
        unlinkSync(LEGACY_RUNTIME_STAMP_PATH);
      }
    } catch {
      // Best-effort cleanup for v1.5.x build stamp residue.
    }
  }
}

export const sidecarModelService = new SidecarModelService();
