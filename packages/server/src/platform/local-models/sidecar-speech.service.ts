import { fork } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve, sep } from "node:path";
import {
  SIDECAR_SPEECH_DEFAULT_MODEL_ID,
  SIDECAR_SPEECH_MODELS,
  type SidecarDownloadProgress,
  type SidecarSpeechConfig,
  type SidecarSpeechModelId,
  type SidecarSpeechRuntimeDiagnostics,
  type SidecarSpeechStatus,
  type SidecarSpeechStatusResponse,
} from "@marinara-engine/shared";
import {
  audioStats,
  decodePcmWav,
  isLikelySilenceHallucination,
  resampleLinear,
} from "../../services/sidecar/sidecar-speech-audio.js";
import { logger } from "../../lib/logger.js";
import { writeFileAtomicSync } from "../atomic-write.js";
import { nodeProgram } from "../process.js";
import {
  createWhisperPipeline,
  type AsrPipeline,
  type SpeechLoadOptions,
  type TransformersProgress,
} from "./whisper-pipeline.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../data-layout.js";
import { isLiteBuild } from "../../config/runtime-config.js";
import {
  resolveOnnxRuntimeBindingPath,
  smallModelsUnsupportedReason,
  smallModelsUnsupportedText,
} from "./local-embedder.js";

const MODELS_DIR = dataPath(DATA_DIR, "models");
const SPEECH_CONFIG_PATH = join(MODELS_DIR, "sidecar-speech-config.json");
const TARGET_SAMPLE_RATE = 16_000;
const LONG_FORM_ASR_CHUNK_SECONDS = 30;
const LONG_FORM_ASR_STRIDE_SECONDS = 5;
/** As long as the built-in voices: a call can pause for a while. */
const IDLE_UNLOAD_MS = 15 * 60_000;
const require = createRequire(import.meta.url);
const isLite = isLiteBuild();

// A desktop model owns a single process. As with the local embedder, neither
// that process nor its IPC channel may keep an idle server running.
function startDesktopWhisper(
  repoId: string,
  options: SpeechLoadOptions,
  onLost: (pipeline: AsrPipeline, error: Error) => void,
): Promise<AsrPipeline> {
  const program = nodeProgram();
  const child = fork(
    new URL(`./whisper.child.${import.meta.url.endsWith(".ts") ? "ts" : "js"}`, import.meta.url),
    [MODELS_DIR, repoId, options.localFilesOnly ? "offline" : "download"],
    {
      execPath: program.executable,
      env: { ...process.env, ...program.env },
      serialization: "advanced", // Keep the Float32Array intact.
      stdio: ["ignore", "inherit", "inherit", "ipc"],
      windowsHide: true,
    },
  );
  type Output = Awaited<ReturnType<AsrPipeline>>;
  const pending = new Map<number, { resolve: (output: Output) => void; reject: (error: Error) => void }>();
  const closed = new Promise<void>((done) => child.once("close", () => done()));
  let nextId = 0;
  let disposing = false;
  let stopped: Error | null = null;
  const idle = () => {
    if (pending.size) return;
    if (disposing) {
      child.ref();
      child.kill("SIGKILL");
    } else {
      child.unref();
      child.channel?.unref();
    }
  };
  return new Promise((resolve, reject) => {
    const transcribe: AsrPipeline = (samples, options) =>
      new Promise((resolveCall, rejectCall) => {
        if (stopped || disposing) return rejectCall(stopped ?? new Error("Local Whisper is unloading"));
        const id = nextId++;
        child.ref();
        child.channel?.ref();
        try {
          child.send({ id, samples, options });
          pending.set(id, { resolve: resolveCall, reject: rejectCall });
        } catch (error) {
          idle();
          rejectCall(error);
        }
      });
    transcribe.dispose = () => {
      disposing = true;
      // Switching models must not cut off a transcription already under way.
      idle();
      return closed;
    };
    const lost = (error: Error) => {
      if (stopped) return;
      stopped = error;
      if (!disposing) onLost(transcribe, error);
      reject(error);
      for (const call of pending.values()) call.reject(error);
      pending.clear();
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    };
    child.on(
      "message",
      (message: {
        ready?: true;
        failed?: string;
        progress?: TransformersProgress;
        id?: number;
        output?: Output;
        error?: string;
      }) => {
        if (stopped) return;
        if (message.ready) {
          idle();
          resolve(transcribe);
        } else if (message.failed !== undefined) {
          lost(new Error(message.failed));
        } else if (message.progress) {
          options.progress?.(message.progress);
        } else if (message.id !== undefined) {
          const call = pending.get(message.id);
          pending.delete(message.id);
          if (message.output) call?.resolve(message.output);
          else call?.reject(new Error(message.error));
          idle();
        }
      },
    );
    child.on("error", lost);
    child.once("exit", (code, signal) => lost(new Error(`Local Whisper stopped (${signal ?? code})`)));
  });
}

function isSpeechModelId(value: unknown): value is SidecarSpeechModelId {
  return typeof value === "string" && SIDECAR_SPEECH_MODELS.some((model) => model.id === value);
}

function getSpeechModel(modelId: SidecarSpeechModelId) {
  return SIDECAR_SPEECH_MODELS.find((model) => model.id === modelId) ?? SIDECAR_SPEECH_MODELS[0]!;
}

function safeModelCachePath(repoId: string): string {
  const destination = join(MODELS_DIR, ...repoId.split("/").filter(Boolean));
  const resolvedRoot = resolve(MODELS_DIR);
  const resolvedDestination = resolve(destination);
  if (resolvedDestination !== resolvedRoot && !resolvedDestination.startsWith(resolvedRoot + sep)) {
    throw new Error("Resolved speech model cache path escaped the models directory");
  }
  return resolvedDestination;
}

function dirSize(path: string): number | null {
  if (!existsSync(path)) return null;
  try {
    const stat = statSync(path);
    if (stat.isFile()) return stat.size;
    if (!stat.isDirectory()) return null;
    return readdirSync(path).reduce((total, entry) => total + (dirSize(join(path, entry)) ?? 0), 0);
  } catch {
    return null;
  }
}

function resolveOnnxRuntimePackageDir(): string | null {
  try {
    return dirname(require.resolve("onnxruntime-node/package.json"));
  } catch {
    return null;
  }
}

function listInstalledOnnxRuntimeArchs(packageDir: string | null): string[] {
  if (!packageDir) return [];
  const platformDir = join(packageDir, "bin", "napi-v6", process.platform);
  if (!existsSync(platformDir)) return [];
  try {
    return readdirSync(platformDir)
      .filter((arch) => existsSync(join(platformDir, arch, "onnxruntime_binding.node")))
      .sort();
  } catch {
    return [];
  }
}

function getOnnxRuntimeDiagnostics(): SidecarSpeechRuntimeDiagnostics {
  const packageDir = resolveOnnxRuntimePackageDir();
  const expectedBindingPath = resolveOnnxRuntimeBindingPath();
  return {
    packageFound: Boolean(packageDir),
    bindingFound: Boolean(expectedBindingPath && existsSync(expectedBindingPath)),
    expectedBindingPath,
    installedBindingArchs: listInstalledOnnxRuntimeArchs(packageDir),
    platform: process.platform,
    arch: process.arch,
    nodeVersion: process.version,
    nodeExecPath: process.execPath,
    liteMode: isLite,
  };
}

class SidecarSpeechService {
  private loadedConfig: SidecarSpeechConfig | null = null;
  private status: SidecarSpeechStatus = "not_downloaded";
  private activeModelId: SidecarSpeechModelId | null = null;
  private pipeline: AsrPipeline | null = null;
  private loadingPromise: Promise<AsrPipeline> | null = null;
  /** Transcriptions in progress, the load they may be waiting for included. */
  private inFlight = 0;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private removalsInFlight = 0;
  private downloadProgress: SidecarDownloadProgress | null = null;
  private lastError: string | null = null;

  /**
   * Creates the models folder and reads the config on first use, so importing this module does no
   * disk work. The status needs no reading here: getStatus() detects it while nothing is in progress.
   */
  private ensureLoaded(): SidecarSpeechConfig {
    if (!this.loadedConfig) {
      mkdirSync(MODELS_DIR, { recursive: true });
      this.loadedConfig = this.loadConfig();
    }
    return this.loadedConfig;
  }

  private get config(): SidecarSpeechConfig {
    return this.ensureLoaded();
  }

  private set config(next: SidecarSpeechConfig) {
    this.ensureLoaded();
    this.loadedConfig = next;
  }

  private loadConfig(): SidecarSpeechConfig {
    try {
      if (!existsSync(SPEECH_CONFIG_PATH)) return { modelId: null };
      const raw = JSON.parse(readFileSync(SPEECH_CONFIG_PATH, "utf-8")) as Partial<SidecarSpeechConfig>;
      return { modelId: isSpeechModelId(raw.modelId) ? raw.modelId : null };
    } catch {
      return { modelId: null };
    }
  }

  private saveConfig(): void {
    writeFileAtomicSync(SPEECH_CONFIG_PATH, JSON.stringify(this.config, null, 2));
  }

  private requireSupport(): void {
    const text = smallModelsUnsupportedText("Set up a speech-to-text server in the Dictation settings instead.");
    if (text) throw new Error(text);
  }

  private getDownloadedModelId(): SidecarSpeechModelId | null {
    const configured = this.config.modelId;
    if (configured && this.isModelDownloaded(configured)) return configured;
    return SIDECAR_SPEECH_MODELS.find((model) => this.isModelDownloaded(model.id))?.id ?? null;
  }

  private detectStatus(): SidecarSpeechStatus {
    if (this.pipeline) return "ready";
    return this.getDownloadedModelId() ? "downloaded" : "not_downloaded";
  }

  private isModelDownloaded(modelId: SidecarSpeechModelId): boolean {
    const model = getSpeechModel(modelId);
    const path = safeModelCachePath(model.repoId);
    return Boolean(existsSync(path) && (dirSize(path) ?? 0) > 0);
  }

  private getModelSize(modelId: SidecarSpeechModelId | null): number | null {
    if (!modelId) return null;
    return dirSize(safeModelCachePath(getSpeechModel(modelId).repoId));
  }

  private createProgressCallback(
    modelId: SidecarSpeechModelId,
    onProgress?: (progress: SidecarDownloadProgress) => void,
  ) {
    const model = getSpeechModel(modelId);
    let lastReportAt = Date.now();
    let lastLoaded = 0;
    return (data: TransformersProgress) => {
      const label = data.file ? `${model.label}: ${data.file}` : model.label;
      if (data.status === "progress") {
        const now = Date.now();
        const elapsedSeconds = Math.max(0.001, (now - lastReportAt) / 1000);
        const loaded = Number(data.loaded ?? 0);
        const speed = Math.max(0, (loaded - lastLoaded) / elapsedSeconds);
        lastReportAt = now;
        lastLoaded = loaded;
        this.downloadProgress = {
          phase: "model",
          status: "downloading",
          downloaded: loaded,
          total: Number(data.total ?? model.sizeBytes),
          speed,
          label,
        };
        onProgress?.(this.downloadProgress);
        return;
      }
      if (data.status === "initiate" || data.status === "download") {
        this.downloadProgress = {
          phase: "model",
          status: "downloading",
          downloaded: 0,
          total: model.sizeBytes,
          speed: 0,
          label,
        };
        onProgress?.(this.downloadProgress);
      }
    };
  }

  private async disposeCurrentPipeline(): Promise<void> {
    const current = this.pipeline;
    this.pipeline = null;
    this.activeModelId = null;
    if (current?.dispose) {
      await current.dispose().catch((error) => logger.warn(error, "[sidecar-speech] Failed to dispose ASR pipeline"));
    }
  }

  private stopIdleTimer(): void {
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  /** Lets the model go unless something uses or loads it. The next transcription loads it from disk again. */
  private async unloadUnused(): Promise<void> {
    if (!this.pipeline || this.inFlight > 0 || this.loadingPromise || this.removalsInFlight > 0) return;
    this.stopIdleTimer();
    logger.info("[sidecar-speech] Unloading %s", this.activeModelId);
    // The pipeline is forgotten before the first await, so a transcription that arrives meanwhile loads a new one,
    // and getStatus() says "downloaded" at once.
    await this.disposeCurrentPipeline();
  }

  private async loadPipeline(modelId: SidecarSpeechModelId, options: SpeechLoadOptions): Promise<AsrPipeline> {
    this.requireSupport();
    if (this.removalsInFlight > 0) {
      throw new Error("Local Whisper is being removed.");
    }
    if (this.pipeline && this.activeModelId === modelId) return this.pipeline;
    if (this.loadingPromise) {
      if (this.activeModelId === modelId) return this.loadingPromise;
      await this.loadingPromise.catch(() => undefined);
      return this.loadPipeline(modelId, options);
    }

    // Publish the shared load before yielding, so simultaneous calls start only one process.
    const disposed = this.disposeCurrentPipeline();
    this.activeModelId = modelId;
    this.status = options.localFilesOnly ? "loading" : "downloading_model";
    this.lastError = null;

    this.loadingPromise = (async () => {
      const model = getSpeechModel(modelId);
      await disposed;
      logger.info("[sidecar-speech] Loading %s...", model.repoId);
      const startedAt = Date.now();
      const loaded = process.versions.electron
        ? await startDesktopWhisper(model.repoId, options, (pipeline, error) => {
            if (this.pipeline !== pipeline) return;
            this.stopIdleTimer();
            this.pipeline = null;
            this.activeModelId = null;
            this.status = "error";
            this.lastError = error.message;
            logger.warn(error, "[sidecar-speech] Local Whisper stopped and will restart on the next transcription");
          })
        : await createWhisperPipeline(MODELS_DIR, model.repoId, options);
      logger.info("[sidecar-speech] Loaded %s in %dms", model.repoId, Date.now() - startedAt);
      this.pipeline = loaded;
      this.status = "ready";
      this.config = { modelId };
      this.saveConfig();
      return loaded;
    })()
      .catch(async (error) => {
        await this.disposeCurrentPipeline();
        this.lastError = error instanceof Error ? error.message : "Local Whisper failed to load";
        this.status = "error";
        throw error;
      })
      .finally(() => {
        this.loadingPromise = null;
        this.downloadProgress = null;
      });
    return this.loadingPromise;
  }

  getStatus(): SidecarSpeechStatusResponse {
    const downloadedModelId = this.getDownloadedModelId();
    const activeModelId = this.config.modelId ?? downloadedModelId;
    const activeModel = activeModelId ? getSpeechModel(activeModelId) : null;
    const runtime = getOnnxRuntimeDiagnostics();
    const effectiveStatus =
      this.status === "downloading_model" || this.status === "loading" || this.status === "error"
        ? this.status
        : this.detectStatus();
    return {
      status: effectiveStatus,
      config: { ...this.config },
      available: smallModelsUnsupportedReason() === null,
      modelDownloaded: Boolean(downloadedModelId),
      modelDisplayName: activeModel && this.isModelDownloaded(activeModel.id) ? activeModel.label : null,
      modelSize: this.getModelSize(activeModelId),
      models: SIDECAR_SPEECH_MODELS,
      downloadedModelIds: SIDECAR_SPEECH_MODELS.filter((model) => this.isModelDownloaded(model.id)).map(
        (model) => model.id,
      ),
      downloadProgress: this.downloadProgress,
      error: this.lastError,
      platform: process.platform,
      arch: process.arch,
      runtime,
    };
  }

  async download(
    modelId: SidecarSpeechModelId = SIDECAR_SPEECH_DEFAULT_MODEL_ID,
    onProgress?: (progress: SidecarDownloadProgress) => void,
  ): Promise<void> {
    const progress = this.createProgressCallback(modelId, onProgress);
    await this.loadPipeline(modelId, { localFilesOnly: false, progress });
    // Loading it is how it downloads, but nobody has asked it for anything yet.
    await this.unloadUnused();
  }

  async deleteModel(modelId?: SidecarSpeechModelId | null): Promise<void> {
    const targetModelId = modelId ?? this.config.modelId ?? this.getDownloadedModelId();
    if (targetModelId) await this.removeModels(targetModelId);
  }

  async deleteAllModels(): Promise<void> {
    await this.removeModels(null);
  }

  private async removeModels(target: SidecarSpeechModelId | null): Promise<void> {
    this.removalsInFlight += 1;
    try {
      // A disconnected download request can still be finishing on the server.
      // Wait for it before removing the cache so it cannot recreate package-owned
      // Whisper files after Conversation Calls has been uninstalled.
      await this.loadingPromise?.catch(() => undefined);
      await this.disposeCurrentPipeline();
      for (const model of SIDECAR_SPEECH_MODELS) {
        if (target && target !== model.id) continue;
        rmSync(safeModelCachePath(model.repoId), { recursive: true, force: true });
      }
      if (!target) {
        rmSync(SPEECH_CONFIG_PATH, { force: true });
        this.config = { modelId: null };
      } else if (this.config.modelId === target) {
        this.config = { modelId: null };
        this.saveConfig();
      }
      this.status = this.detectStatus();
      this.lastError = null;
      this.downloadProgress = null;
    } finally {
      this.removalsInFlight -= 1;
    }
  }

  async transcribeWav(buffer: Buffer): Promise<string> {
    this.requireSupport();
    const configuredModelId = this.config.modelId;
    const modelId =
      configuredModelId && this.isModelDownloaded(configuredModelId)
        ? configuredModelId
        : (this.getDownloadedModelId() ?? SIDECAR_SPEECH_DEFAULT_MODEL_ID);
    if (!this.isModelDownloaded(modelId)) {
      throw new Error("Download Local Whisper from Connections before using it for call transcription.");
    }
    const decoded = decodePcmWav(buffer);
    const samples = resampleLinear(decoded.samples, decoded.sampleRate, TARGET_SAMPLE_RATE);
    const stats = audioStats(samples, TARGET_SAMPLE_RATE);
    const asrOptions =
      stats.durationSeconds > LONG_FORM_ASR_CHUNK_SECONDS
        ? {
            chunk_length_s: LONG_FORM_ASR_CHUNK_SECONDS,
            stride_length_s: LONG_FORM_ASR_STRIDE_SECONDS,
            task: "transcribe" as const,
          }
        : { task: "transcribe" as const };
    this.inFlight += 1;
    this.stopIdleTimer();
    let output: Awaited<ReturnType<AsrPipeline>>;
    try {
      const transcriber = await this.loadPipeline(modelId, { localFilesOnly: true });
      output = await transcriber(samples, asrOptions);
    } finally {
      this.inFlight -= 1;
      if (this.inFlight === 0) {
        this.idleTimer = setTimeout(() => void this.unloadUnused(), IDLE_UNLOAD_MS);
        // The unload never keeps the server running on its own.
        this.idleTimer.unref?.();
      }
    }
    const text = Array.isArray(output)
      ? output
          .map((item) => item.text ?? "")
          .join(" ")
          .trim()
      : (output.text ?? "").trim();
    if (isLikelySilenceHallucination(text, stats)) {
      logger.debug(
        "[sidecar-speech] Dropped likely silence hallucination transcript=%s duration=%d rms=%d peak=%d",
        text,
        stats.durationSeconds,
        stats.rms,
        stats.peak,
      );
      return "";
    }
    return text;
  }
}

export const sidecarSpeechService = new SidecarSpeechService();
