// DeviceDetail — the "On this device" engines in the Connections panel (decisions 32 + 33): Local Model, Text to
// Speech and Speech to Text. A row in the list once set up, and a detail page with the same anatomy as a
// Connection's: hero with state, labelled actions, one facts card, then the engine's own controls.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BrainCircuit, HardDriveDownload, Link, Power, PowerOff, RefreshCw, Settings2, Trash2 } from "lucide-react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import {
  BUILTIN_TTS_SOURCE,
  LOCAL_SIDECAR_CONNECTION_ID,
  getDefaultAgentPrompt,
  type SidecarQuantization,
  type SidecarSpeechModelId,
  type SidecarSpeechRuntimeDiagnostics,
} from "@marinara-engine/shared";
import { useAgentConfigs, useCreateAgent, useUpdateAgent } from "../../hooks/use-agents";
import {
  selectVisibleTrackerCapabilityAgents,
  useCapabilityAgentRegistry,
  useInstalledCapabilityPackages,
} from "../../hooks/use-capability-packages";
import { useFeatureModels } from "../../hooks/use-connection-accounts";
import { useDefaultEmbeddingConnection } from "../../hooks/use-connections";
import { useDecisionOptions } from "../../hooks/use-decision-model";
import { useDeviceSetup, type DeviceItem } from "../../hooks/use-device-setup";
import { useSmallModelsRun } from "../../hooks/use-local-models";
import { useLocalVoiceReachable, useTTSConfig } from "../../hooks/use-tts";
import { GEMMA_RESTART_MESSAGE, useSidecarStore } from "../../stores/sidecar.store";
import { useUIStore } from "../../stores/ui.store";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { JOB, JOBS, jobLabelKey } from "../../lib/connection-jobs";
import { cn } from "../../lib/utils";
import { DecisionModelModal } from "../modals/DecisionModelModal";
import { BuiltinEmbeddingDetail } from "./BuiltinEmbeddingDetail";
import { LocalModelSlotNote, UnloadWhenUnusedRow } from "./LocalModelShared";
import { LocalModelUnavailable } from "./LocalModelUnavailable";
import { BuiltinDictationDetail } from "./BuiltinDictationDetail";
import { BuiltinEmotionDetail, useBuiltinEmotionState } from "./BuiltinEmotionDetail";
import { BuiltinTtsDetail, useBuiltinTtsState } from "./BuiltinTtsDetail";
import { hostOf } from "../modals/create-connection/shared";
import { ToggleSetting } from "../panels/settings/SettingControls";
import { ProviderIcon } from "./ProviderIcon";
import { closeIfClean, DictationSettings, VoiceJobSettings } from "./ConnectionDefaults";
export { preloadConnectionEditor } from "./ConnectionDefaults";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";
import { HAS_LOCAL_MODELS } from "../../lib/build-flags";
import { Button, IconButton } from "../ui/Button";

export const SMALL_ACTION = "mari-chrome-control px-2.5";
/** A select or field on a built-in model page: one height and width on every page. */
export const DEVICE_FIELD = "mari-chrome-field h-8 w-full max-w-[18rem] px-2 text-xs max-md:h-11 max-sm:text-base";
/** The facts and models card of a detail page, coloured from the Connections panel tokens. */
export const DETAIL_CARD_CLASS =
  "@container mari-panel-gradient--connections rounded-xl bg-[linear-gradient(135deg,color-mix(in_srgb,var(--mari-panel-gradient-start)_5%,transparent),color-mix(in_srgb,var(--mari-panel-gradient-end)_5%,transparent))] p-3";

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

/** How to repair an install that lost the speech runtime this computer does have; null where there is none to have. */
function speechRuntimeRepair(runtime: SidecarSpeechRuntimeDiagnostics | null, t: TFunction): string | null {
  if (!runtime || runtime.liteMode) return null;
  // ONNX Runtime has no add-on for Android or a Mac with an Intel processor, so reinstalling would not help there.
  if (runtime.platform === "android" || (runtime.platform === "darwin" && runtime.arch === "x64")) return null;
  const tuple = `${runtime.platform}/${runtime.arch}`;
  return runtime.packageFound
    ? t("connections.device.whisper.runtimeNotFound", { tuple })
    : t("connections.device.whisper.noPackage", { node: runtime.nodeVersion, tuple });
}

/**
 * Whether Whisper can't run on this device. The server's one answer for the small models says it, or, until that is
 * in, the speech status once it has been read.
 */
export function useWhisperUnavailable(): boolean {
  const smallModelsRun = useSmallModelsRun();
  return useSidecarStore((s) => !smallModelsRun || (!!s.speechRuntime && !s.speechAvailable));
}

/** The message where Whisper would be turned on, with the repair for an install that should be able to run it. */
export function WhisperUnavailable() {
  const { t } = useTranslation();
  const runtime = useSidecarStore((s) => s.speechRuntime);
  const repair = speechRuntimeRepair(runtime, t);
  return (
    <LocalModelUnavailable use="dictation">
      {runtime && repair && (
        <p className="mt-1 text-[var(--muted-foreground)] [overflow-wrap:anywhere]">
          {repair}{" "}
          {t("connections.device.whisper.nodeAt", { version: runtime.nodeVersion, path: runtime.nodeExecPath })}
        </p>
      )}
    </LocalModelUnavailable>
  );
}

function formatRuntimeVariantLabel(variant: string | null): string | null {
  if (!variant) return null;
  return variant.replace(/-/g, " ");
}

const QUANT_LABEL: Record<SidecarQuantization, string> = { q4_k_m: "Q4", q8_0: "Q8" };

export type EngineTone = "ok" | "warn" | "off" | "error";
export const TONE_DOT: Record<EngineTone, string> = {
  ok: "bg-emerald-400",
  warn: "bg-amber-500",
  off: "bg-[var(--muted-foreground)]",
  error: "bg-[var(--marinara-app-accent-static)]",
};

/** A coloured dot and one word, the state on a row or a hero. */
export function StateWord({ tone, label }: { tone: EngineTone; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1",
        tone === "warn" && "text-[color-mix(in_srgb,var(--color-amber-500)_78%,var(--foreground)_22%)]",
        tone === "error" && "text-[var(--marinara-app-accent-static)]",
      )}
    >
      <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", TONE_DOT[tone])} />
      {label}
    </span>
  );
}

export function DetailHero({
  icon,
  title,
  children,
  dim = false,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
  dim?: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className={cn(dim && "opacity-50")}>{icon}</span>
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-semibold leading-tight [overflow-wrap:anywhere] text-[var(--foreground)]">
          {title}
        </h3>
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[0.6875rem] text-[var(--muted-foreground)]">
          {children}
        </div>
      </div>
    </div>
  );
}

/** `stack` puts the label above on a phone, for a dropdown that needs the whole width to show its choice. */
export function FactRow({ label, children, stack }: { label: string; children: ReactNode; stack?: boolean }) {
  return (
    <div
      className={cn(
        "flex min-h-9 items-center gap-3 text-xs",
        // In a narrow card (the Connections panel), the label sits above its value so the value keeps the width.
        "@max-xs:flex-col @max-xs:items-stretch @max-xs:gap-1 @max-xs:py-1",
        stack && "max-sm:flex-col max-sm:items-stretch max-sm:gap-1",
      )}
    >
      <span className={cn("w-24 shrink-0 text-[var(--muted-foreground)] @max-xs:w-auto", stack && "max-sm:w-auto")}>
        {label}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </div>
  );
}

export type DeviceEngine = {
  item: DeviceItem;
  name: string;
  tone: EngineTone;
  state: string;
  detail: string;
  fix?: { label: string; run: () => void };
};

/** The engines on this device, each with its state and its one action: the This device card's rows. */
/**
 * Marinara's own models first, then servers the user runs (a local voice server):
 * the built-in rows are one set and read as one, so nothing the user added sits
 * between them, whichever list shows them.
 */
export function builtInFirst<T>(rows: T[], itemOf: (row: T) => string): T[] {
  const server = (row: T) => itemOf(row) === "tts";
  return [...rows.filter((row) => !server(row)), ...rows.filter(server)];
}

export function useDeviceEngines(): DeviceEngine[] {
  const { t } = useTranslation();
  const setup = useDeviceSetup();
  const status = useSidecarStore((s) => s.status);
  const inferenceReady = useSidecarStore((s) => s.inferenceReady);
  const startupError = useSidecarStore((s) => s.startupError);
  const modelDisplayName = useSidecarStore((s) => s.modelDisplayName);
  const modelDownloaded = useSidecarStore((s) => s.modelDownloaded);
  const quantization = useSidecarStore((s) => s.config.quantization);
  const speechDownloaded = useSidecarStore((s) => s.speechModelDownloaded);
  const speechModels = useSidecarStore((s) => s.speechModels);
  const speechDownloading = useSidecarStore((s) => s.speechDownloadProgress?.status === "downloading");
  const { data: tts } = useTTSConfig();
  const builtinTts = useBuiltinTtsState();
  const emotions = useBuiltinEmotionState();
  const whisperAvailable = setup.stt.available;
  const whisperUnavailable = useWhisperUnavailable();
  const voiceReach = useLocalVoiceReachable(
    tts?.source,
    tts?.baseUrl,
    setup.tts.setUp && !!tts?.local && tts.source !== BUILTIN_TTS_SOURCE,
  );
  useEffect(() => {
    if (whisperAvailable && HAS_LOCAL_MODELS) void useSidecarStore.getState().fetchSpeechStatus();
  }, [whisperAvailable]);

  const engines: DeviceEngine[] = [];
  if (setup["local-model"].available) {
    const sidecar = useSidecarStore.getState();
    const model = [modelDisplayName, quantization ? QUANT_LABEL[quantization] : null].filter(Boolean).join(" ");
    const base = { item: "local-model" as const, name: t("connections.add.device.local_model"), detail: model };
    if (status === "server_error" || startupError) {
      engines.push({
        ...base,
        tone: "warn",
        state: t("connections.device.state.error"),
        fix: { label: t("connections.device.retry"), run: () => void sidecar.restartRuntime() },
      });
    } else if (status === "starting_server" || status === "downloading_model" || status === "downloading_runtime") {
      engines.push({ ...base, tone: "off", state: t("connections.device.state.starting") });
    } else if (inferenceReady) {
      engines.push({ ...base, tone: "ok", state: t("connections.device.state.running") });
    } else if (modelDownloaded) {
      engines.push({
        ...base,
        tone: "off",
        state: t("connections.device.state.notLoaded"),
        fix: {
          label: t("connections.device.load"),
          run: () =>
            void sidecar.loadModel().catch((error: unknown) => toastError(error, t("connections.device.loadFailed"))),
        },
      });
    } else {
      // The same default pick as the detail page's "Download now".
      const pick =
        sidecar.curatedModels.find((entry) => entry.quantization === "q4_k_m")?.quantization ??
        sidecar.curatedModels[0]?.quantization ??
        "q4_k_m";
      engines.push({
        ...base,
        tone: "off",
        state: t("connections.device.state.notDownloaded"),
        fix: {
          label: t("connections.device.download"),
          run: () => void sidecar.startDownload(pick).then((ok) => ok && toast.success(GEMMA_RESTART_MESSAGE)),
        },
      });
    }
  }
  // The voice model the Engine runs itself, beside the voice servers people host.
  if (builtinTts) engines.push({ item: "builtin-tts", ...builtinTts });
  if (whisperAvailable) {
    const first = speechModels[0]?.id;
    engines.push({
      item: "stt",
      name: t("connections.builtinDictation.name"),
      detail: "Whisper",
      ...(whisperUnavailable
        ? { tone: "off" as const, state: t("connections.device.state.cannotRun") }
        : speechDownloaded
          ? { tone: "ok" as const, state: t("connections.device.whisper.ready") }
          : speechDownloading
            ? { tone: "off" as const, state: t("connections.device.whisper.downloadingShort") }
            : {
                tone: "off" as const,
                state: t("connections.device.state.notDownloaded"),
                ...(first && {
                  fix: {
                    label: t("connections.device.download"),
                    run: () =>
                      void useSidecarStore
                        .getState()
                        .startSpeechDownload(first)
                        .then((ok) => ok && toast.success(t("connections.device.whisper.downloadedRestart"))),
                  },
                }),
              }),
    });
  }
  // A voice server the user hosts runs here; a cloud voice (ElevenLabs, OpenAI, xAI) shows on the Voice job row.
  // Only once it is the voice in use: a server Marinara does not ship (PocketTTS, a Kokoro at localhost:8880)
  // listed before anyone set one up read like a built-in model. Built-in model (TTS) is the one on offer.
  const localVoice = setup.tts.setUp && !!tts?.local;
  // The built-in voice model has a row of its own above.
  if (localVoice && tts.source !== BUILTIN_TTS_SOURCE) {
    // A server that does not answer says so, instead of "In use" while Preview fails.
    const unreachable = voiceReach.data?.reachable === false;
    engines.push({
      item: "tts",
      name: t(`connections.device.ttsSource.${tts.source}`),
      tone: unreachable ? "warn" : "ok",
      state: unreachable ? t("connections.device.state.unreachable") : t("connections.device.state.inUse"),
      // It shows its address, not a cloud name.
      detail: [t(jobLabelKey(JOB.voice)), hostOf(tts.baseUrl)].filter(Boolean).join(" · "),
    });
  }
  if (emotions) engines.push({ item: "emotions", ...emotions });
  return builtInFirst(engines, (engine) => engine.item);
}

/** The jobs the Local Model does now, as role labels: for its page and its row in the On this device card. */
export function useLocalModelUsedBy(): string[] {
  const { t } = useTranslation();
  const config = useSidecarStore((s) => s.config);
  const embeddingDefault = useDefaultEmbeddingConnection();
  const decisionOptions = useDecisionOptions();
  const featureModels = useFeatureModels();
  const decisionSlot = decisionOptions.data?.options.find((entry) => entry.selected)?.slot;
  return [
    // A feature runs on it when set to it, or when unset and it follows the built-in model (Quick answers).
    ...JOBS.filter((job) => {
      const value = job.feature ? (featureModels.data?.[job.feature] ?? null) : undefined;
      return value === LOCAL_SIDECAR_CONNECTION_ID || (value === null && job.follows === "sidecar");
    }).map((job) => t(jobLabelKey(job))),
    config.useAsAgentsDefault && t(jobLabelKey(JOB.agents)),
    config.useForTrackers && t("connections.device.usedBy.trackers"),
    config.useForGameScene && t("connections.device.usedBy.gameScene"),
    embeddingDefault.data?.connectionId === LOCAL_SIDECAR_CONNECTION_ID && t(jobLabelKey(JOB.embeddings)),
    decisionSlot === "primary" && t(jobLabelKey(JOB.decision)),
  ].filter((entry): entry is string => !!entry);
}

/** The Local Model's page: state, load, model variant, memory, what uses it, and its helper settings. */
function LocalModelDetail() {
  const { t: localizeUi } = useTranslation();
  const { data: agentConfigs } = useAgentConfigs();
  const { data: capabilityAgents } = useCapabilityAgentRegistry();
  const createAgent = useCreateAgent();
  const updateAgentConnection = useUpdateAgent();
  const usedBy = useLocalModelUsedBy();
  const {
    status,
    config,
    inferenceReady,
    modelDownloaded,
    modelDisplayName,
    modelSize,
    startupError,
    failedRuntimeVariant,
    curatedModels,
    downloadProgress,
    setShowDownloadModal,
    startDownload,
    loadModel,
    unloadModel,
    restartRuntime,
    updateConfig,
    fetchStatus,
  } = useSidecarStore();
  const isDownloaded = modelDownloaded;
  const [assigningTrackers, setAssigningTrackers] = useState(false);
  const [changingModelLoadState, setChangingModelLoadState] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const backendLabel = config.backend === "mlx" ? "MLX" : "GGUF";
  const trackerAgents = useMemo(() => selectVisibleTrackerCapabilityAgents(capabilityAgents), [capabilityAgents]);
  const trackerLocalCount = useMemo(() => {
    const configs = (agentConfigs ?? []) as Array<{ type: string; connectionId: string | null }>;
    const byType = new Map(configs.map((cfg) => [cfg.type, cfg.connectionId]));
    return trackerAgents.filter((agent) => byType.get(agent.id) === LOCAL_SIDECAR_CONNECTION_ID).length;
  }, [agentConfigs, trackerAgents]);

  // Fetch status on mount (handles HMR store resets and initial load)
  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleAssignTrackersToLocal = async () => {
    if (!isDownloaded || assigningTrackers) return;

    setAssigningTrackers(true);
    try {
      const configs = (agentConfigs ?? []) as Array<{
        id: string;
        type: string;
        connectionId: string | null;
      }>;
      const configByType = new Map(configs.map((cfg) => [cfg.type, cfg]));

      await Promise.all(
        trackerAgents.map(async (agent) => {
          const existing = configByType.get(agent.id);
          if (existing) {
            if (existing.connectionId === LOCAL_SIDECAR_CONNECTION_ID) return;
            await updateAgentConnection.mutateAsync({ id: existing.id, connectionId: LOCAL_SIDECAR_CONNECTION_ID });
            return;
          }

          await createAgent.mutateAsync({
            type: agent.id,
            name: agent.name,
            description: agent.description,
            phase: agent.phase,
            enabled: true,
            connectionId: LOCAL_SIDECAR_CONNECTION_ID,
            promptTemplate: getDefaultAgentPrompt(agent.id),
            settings: {},
          });
        }),
      );

      toast.success(localizeUi("connections.device.trackersAssigned"));
    } catch (error) {
      toastError(error, localizeUi("connections.device.trackersFailed"));
    } finally {
      setAssigningTrackers(false);
    }
  };

  const handleModelLoadToggle = async () => {
    if (changingModelLoadState) return;
    setChangingModelLoadState(true);
    try {
      if (inferenceReady) {
        await unloadModel();
        toast.success(localizeUi("connections.device.modelUnloaded"));
      } else {
        await loadModel();
        toast.success(localizeUi("connections.device.modelLoaded"));
      }
    } catch (error) {
      toastError(error, localizeUi("connections.device.loadFailed"));
    } finally {
      setChangingModelLoadState(false);
    }
  };

  const retry = async () => {
    if (retrying) return;
    setRetrying(true);
    try {
      await restartRuntime();
    } catch (error) {
      toastError(error, localizeUi("connections.device.retryFailed"));
    } finally {
      setRetrying(false);
    }
  };

  const openLocalModelSettings = () => {
    void fetchStatus();
    setShowDownloadModal(true);
  };

  const handleDownloadNow = async () => {
    const quantization =
      curatedModels.find((model) => model.quantization === "q4_k_m")?.quantization ??
      curatedModels[0]?.quantization ??
      "q4_k_m";
    if (await startDownload(quantization)) {
      toast.success(GEMMA_RESTART_MESSAGE);
    }
  };

  const variants = curatedModels.filter((model) => model.backend === config.backend);
  const active = variants.find((model) => model.quantization === config.quantization);
  const switchVariant = async (quantization: SidecarQuantization, sizeBytes: number) => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("connections.device.switchVariant", { variant: QUANT_LABEL[quantization] }),
      message: localizeUi("connections.device.switchVariantConfirm", { size: formatBytes(sizeBytes) }),
      confirmLabel: localizeUi("connections.device.download"),
    });
    if (confirmed && (await startDownload(quantization))) toast.success(GEMMA_RESTART_MESSAGE);
  };

  const isDownloading = downloadProgress?.status === "downloading";
  const busy = changingModelLoadState || status === "starting_server";
  const failed = status === "server_error" || !!startupError;
  const state: { tone: EngineTone; label: string } = failed
    ? { tone: "warn", label: localizeUi("connections.device.state.error") }
    : status === "starting_server"
      ? { tone: "off", label: localizeUi("connections.device.state.starting") }
      : inferenceReady
        ? { tone: "ok", label: localizeUi("connections.device.state.running") }
        : isDownloaded
          ? { tone: "off", label: localizeUi("connections.device.state.notLoaded") }
          : { tone: "off", label: localizeUi("connections.device.state.notDownloaded") };

  return (
    <div className="flex flex-col gap-3">
      <DetailHero
        icon={<ProviderIcon provider="local-model" size="lg" />}
        title={localizeUi("connections.add.device.local_model")}
      >
        <StateWord tone={state.tone} label={state.label} />
        <span>· {localizeUi("connections.accounts.section.device")}</span>
      </DetailHero>
      <div className="flex flex-wrap gap-1.5">
        {isDownloaded && (
          <button type="button" onClick={() => void handleModelLoadToggle()} disabled={busy} className={SMALL_ACTION}>
            {busy ? <Spinner size="sm" /> : inferenceReady ? <PowerOff size="0.75rem" /> : <Power size="0.75rem" />}
            {busy
              ? localizeUi("connections.device.pleaseWait")
              : inferenceReady
                ? localizeUi("connections.device.unloadModel")
                : localizeUi("connections.device.loadModel")}
          </button>
        )}
        {failed && (
          <button type="button" onClick={() => void retry()} disabled={retrying} className={SMALL_ACTION}>
            <RefreshCw size="0.75rem" className={cn(retrying && "animate-spin")} />
            {localizeUi("connections.device.retry")}
          </button>
        )}
        <button type="button" onClick={openLocalModelSettings} className={SMALL_ACTION}>
          <Settings2 size="0.75rem" />
          {localizeUi("connections.device.runtimeSettings")}
        </button>
      </div>

      {failed && (
        <div
          className="rounded-lg border border-[var(--marinara-app-accent-static)]/20 bg-[var(--marinara-app-accent-static)]/5 p-2.5"
          role="alert"
        >
          <div className="text-[0.6875rem] font-medium text-[var(--marinara-app-accent-static)]">
            {localizeUi("connections.device.runtimeUnavailable")}
          </div>
          <div className="mt-1 text-[0.6875rem] text-[var(--muted-foreground)]">
            {startupError ?? localizeUi("connections.device.keepsRunning")}
          </div>
          {failedRuntimeVariant && (
            <div className="mt-1 text-[0.6875rem] text-[var(--muted-foreground)]/80">
              {localizeUi("connections.device.runtimeVariant", {
                variant: formatRuntimeVariantLabel(failedRuntimeVariant),
              })}
            </div>
          )}
        </div>
      )}

      {isDownloaded && !failed && <LocalModelSlotNote slot="main" />}

      <section className={DETAIL_CARD_CLASS}>
        <FactRow label={localizeUi("connections.device.fact.model")}>
          {/* The header already says it isn't downloaded, so name the model it will download instead. */}
          <span className="block">
            {modelDisplayName ??
              (variants.find((variant) => variant.quantization === config.quantization) ?? variants[0])?.label.split(
                " — ",
              )[0] ??
              localizeUi("connections.device.state.notDownloaded")}
          </span>
          {variants.length > 1 && (
            <span className="mt-1 flex flex-wrap gap-1">
              {variants.map((variant) => {
                const current = variant.quantization === config.quantization;
                return (
                  <button
                    key={variant.quantization}
                    type="button"
                    aria-pressed={current}
                    disabled={current || isDownloading}
                    onClick={() => void switchVariant(variant.quantization, variant.sizeBytes)}
                    className={cn(
                      "rounded-lg border px-2 py-1 text-[0.6875rem] max-md:min-h-11",
                      current
                        ? "border-[var(--primary)]/50 bg-[var(--accent)] font-medium"
                        : "border-[var(--border)] text-[var(--muted-foreground)] hover:bg-[var(--sidebar-accent)]",
                    )}
                  >
                    {QUANT_LABEL[variant.quantization]} · {formatBytes(variant.sizeBytes)}
                  </button>
                );
              })}
            </span>
          )}
        </FactRow>
        {(active || modelSize) && (
          <FactRow label={localizeUi("connections.device.fact.memory")}>
            {active
              ? localizeUi("connections.device.memory", { size: formatBytes(active.ramBytes), backend: backendLabel })
              : localizeUi("connections.device.sizeBackend", { size: formatBytes(modelSize!), backend: backendLabel })}
          </FactRow>
        )}
        <FactRow label={localizeUi("connections.device.fact.usedBy")}>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{usedBy.length ? usedBy.join(", ") : localizeUi("connections.device.usedBy.none")}</span>
            <span className="w-full text-[0.6875rem] text-[var(--muted-foreground)]">
              {localizeUi("connections.device.notForRoleplay")}
            </span>
          </span>
        </FactRow>
        {isDownloaded && <UnloadWhenUnusedRow />}
      </section>

      {isDownloaded ? (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => void handleAssignTrackersToLocal()}
            disabled={assigningTrackers}
            className="flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border)] px-3 py-2 text-left transition-colors hover:bg-[var(--sidebar-accent)] disabled:opacity-50"
          >
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium">{localizeUi("connections.device.useForAllTrackers")}</div>
            </div>
            {assigningTrackers ? (
              <BrainCircuit size="0.875rem" className="animate-pulse text-[var(--muted-foreground)]" />
            ) : (
              <Link size="0.875rem" className="text-[var(--muted-foreground)]" />
            )}
          </button>
          <p className="px-0.5 text-[0.625rem] text-[var(--muted-foreground)]">
            {localizeUi("connections.device.trackersUsingLocal", {
              count: trackerLocalCount,
              total: trackerAgents.length,
            })}
          </p>
          <ToggleSetting
            label={localizeUi("connections.device.useForTrackers")}
            checked={config.useForTrackers}
            onChange={(checked) => updateConfig({ useForTrackers: checked })}
          />
          <ToggleSetting
            label={localizeUi("connections.device.useForGameScene")}
            checked={config.useForGameScene}
            onChange={(checked) => updateConfig({ useForGameScene: checked })}
          />
        </div>
      ) : (
        <Button onClick={handleDownloadNow} disabled={isDownloading} variant="primary" className="w-full">
          {isDownloading ? localizeUi("connections.device.downloading") : localizeUi("connections.device.downloadNow")}
        </Button>
      )}
      {/* The decision sidecar is its own model and its own process, so it does not wait for a chat model.
          Picking it for Decision is the Decision job's; this is where it is installed and run. */}
      <section className={DETAIL_CARD_CLASS}>
        <DecisionModelModal />
      </section>
      {/* The built-in embedding model is its own process too, installed and run from here. */}
      <section className={DETAIL_CARD_CLASS}>
        <BuiltinEmbeddingDetail />
      </section>
    </div>
  );
}

/** Local Whisper: the speech model Speech to Text can run on this device (Calls package only). */
export function LocalWhisper() {
  const { t: localizeUi } = useTranslation();
  const {
    speechStatus,
    speechAvailable,
    speechModelDownloaded,
    speechModelDisplayName,
    speechModelSize,
    speechModels,
    speechDownloadProgress,
    speechError,
    startSpeechDownload,
    deleteSpeechModel,
    fetchSpeechStatus,
  } = useSidecarStore();
  const unavailable = useWhisperUnavailable();
  const [speechModelChoice, setSpeechModelChoice] = useState<SidecarSpeechModelId>("whisper_tiny");
  const [deletingSpeechModel, setDeletingSpeechModel] = useState(false);

  useEffect(() => {
    if (HAS_LOCAL_MODELS) void fetchSpeechStatus();
  }, [fetchSpeechStatus]);

  useEffect(() => {
    const firstModel = speechModels[0]?.id;
    if (firstModel && !speechModels.some((model) => model.id === speechModelChoice)) {
      setSpeechModelChoice(firstModel);
    }
  }, [speechModelChoice, speechModels]);

  const handleDeleteSpeechModel = async () => {
    if (deletingSpeechModel) return;
    setDeletingSpeechModel(true);
    try {
      await deleteSpeechModel();
      toast.success(localizeUi("connections.device.whisper.deleted"));
    } catch (error) {
      toastError(error, localizeUi("connections.device.whisper.deleteFailed"));
    } finally {
      setDeletingSpeechModel(false);
    }
  };

  const speechDownloading = speechDownloadProgress?.status === "downloading" || speechStatus === "downloading_model";
  const activeSpeechModel = speechModels.find((model) => model.id === speechModelChoice) ?? speechModels[0];
  const speechStatusLabel = speechModelDownloaded
    ? [
        speechModelDisplayName ?? "Whisper",
        localizeUi(
          `connections.device.whisper.${speechStatus === "ready" || speechStatus === "loading" ? speechStatus : "downloaded"}`,
        ),
        ...(speechModelSize ? [formatBytes(speechModelSize)] : []),
      ].join(" • ")
    : unavailable
      ? localizeUi("connections.device.state.cannotRun")
      : localizeUi("connections.device.state.notDownloaded");

  const handleDownloadWhisper = async () => {
    if (!activeSpeechModel || speechDownloading) return;
    if (await startSpeechDownload(activeSpeechModel.id)) {
      toast.success(localizeUi("connections.device.whisper.downloadedRestart"));
    }
  };

  return (
    <section className={DETAIL_CARD_CLASS}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold text-[var(--foreground)]">
          {localizeUi("connections.device.whisper.title")}
        </div>
        {speechModelDownloaded && (
          <IconButton
            onClick={() => void handleDeleteSpeechModel()}
            disabled={deletingSpeechModel}
            size="small"
            className="p-1 max-md:min-h-11 max-md:min-w-11"
            label={localizeUi("connections.device.whisper.delete")}
          >
            {deletingSpeechModel ? <Spinner size="sm" /> : <Trash2 size="0.75rem" />}
          </IconButton>
        )}
      </div>
      <div className="mt-0.5 text-[0.6875rem] text-[var(--muted-foreground)]">{speechStatusLabel}</div>
      {unavailable && (
        <div className="mt-2">
          <WhisperUnavailable />
        </div>
      )}
      {!speechModelDownloaded && speechAvailable && !unavailable && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="relative">
            <Select
              value={speechModelChoice}
              onChange={(next) => setSpeechModelChoice(next as SidecarSpeechModelId)}
              className="mari-chrome-field h-8 w-full min-w-0 px-2.5 text-xs max-md:h-11"
              label={localizeUi("connections.device.whisper.title")}
              disabled={speechDownloading || speechModels.length === 0}
              options={speechModels.map((model) => ({ value: model.id, label: model.label }))}
            />
          </div>
          {activeSpeechModel && (
            <p className="text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
              {localizeUi("connections.device.whisper.modelInfo", {
                description: activeSpeechModel.description,
                size: formatBytes(activeSpeechModel.sizeBytes),
                ram: formatBytes(activeSpeechModel.ramBytes),
              })}
            </p>
          )}
          <button
            type="button"
            onClick={handleDownloadWhisper}
            disabled={speechDownloading || !activeSpeechModel}
            className={cn(SMALL_ACTION, "w-full")}
          >
            <HardDriveDownload size="0.8125rem" className={cn(speechDownloading && "animate-pulse")} />
            {speechDownloading
              ? localizeUi("connections.device.whisper.downloadingShort")
              : localizeUi("connections.device.whisper.download")}
          </button>
        </div>
      )}
      {speechDownloading && speechDownloadProgress && (
        <div className="mt-2">
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--secondary)]">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-[width]"
              style={{
                width: `${
                  speechDownloadProgress.total > 0
                    ? Math.min(
                        100,
                        Math.round((speechDownloadProgress.downloaded / speechDownloadProgress.total) * 100),
                      )
                    : 12
                }%`,
              }}
            />
          </div>
          <div className="mt-1 truncate text-[0.625rem] text-[var(--muted-foreground)]">
            {speechDownloadProgress.label ?? localizeUi("connections.device.whisper.downloading")}
          </div>
        </div>
      )}
      {speechError && (
        <div className="mt-2 rounded-md border border-[var(--marinara-app-accent-static)]/20 bg-[var(--marinara-app-accent-static)]/10 px-2 py-1.5 text-[0.625rem] text-[var(--marinara-app-accent-static)]">
          {speechError}
        </div>
      )}
    </section>
  );
}

/** One "On this device" engine's page. */
export function DeviceDetail({ item }: { item: DeviceItem }) {
  const { t } = useTranslation();
  const engine = useDeviceEngines().find((entry) => entry.item === item);
  const { data: installedPackages } = useInstalledCapabilityPackages();
  const callsInstalled = (installedPackages ?? []).some(
    (entry) => entry.status !== "error" && entry.manifest.kind.includes("conversation-calls"),
  );
  if (item === "local-model") return HAS_LOCAL_MODELS ? <LocalModelDetail /> : null;
  if (item === "builtin-tts") return <BuiltinTtsDetail />;
  if (item === "emotions") return <BuiltinEmotionDetail />;
  if (item === "stt" && callsInstalled) return <BuiltinDictationDetail engine={engine} />;
  const job = item === "tts" ? "voice" : "stt";
  const inUse = engine?.tone === "ok";
  // The same frame as the other models on this device: hero, one row of actions, then the facts card.
  return (
    <div className="flex flex-col gap-3">
      <DetailHero
        icon={<ProviderIcon provider={item} size="lg" />}
        title={t(item === "tts" ? "connections.add.device.tts" : "connections.add.device.stt")}
      >
        {engine ? (
          <StateWord tone={engine.tone} label={engine.state} />
        ) : (
          <StateWord tone="off" label={t("connections.accounts.state.off")} />
        )}
        <span>· {engine?.detail || t("connections.accounts.section.device")}</span>
      </DetailHero>
      <div className="flex flex-wrap gap-1.5">
        {engine?.fix && (
          <button type="button" onClick={engine.fix.run} className={SMALL_ACTION}>
            {engine.fix.label}
          </button>
        )}
        {/* The Voice and Dictation settings live in their jobs; this page keeps the engine. */}
        <button
          type="button"
          onClick={() => useUIStore.getState().openModal("job-settings", { job })}
          className={SMALL_ACTION}
        >
          <Settings2 size="0.75rem" />
          {t("connections.device.openJobSettings")}
        </button>
      </div>
      <section className={DETAIL_CARD_CLASS}>
        <FactRow label={t("connections.device.fact.model")}>{engine?.name ?? "—"}</FactRow>
        <FactRow label={t("connections.device.fact.usedBy")}>
          {inUse ? t(jobLabelKey(item === "tts" ? JOB.voice : JOB.stt)) : t("connections.device.usedBy.none")}
        </FactRow>
      </section>
    </div>
  );
}

/** The built-in model's page as a window, for links from outside the Connections panel. */
export function DeviceDetailWindow({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Modal open onClose={onClose} title={t("connections.add.device.local_model")} width="max-w-xl">
      {/* Lite has no built-in model, but the decision model still installs here. */}
      {HAS_LOCAL_MODELS ? <DeviceDetail item="local-model" /> : <DecisionModelModal />}
    </Modal>
  );
}

/** Voice or Dictation settings on their own, for the character editor's "Open settings" and device links. */
export function JobSettingsWindow({ job, onClose }: { job: "voice" | "stt"; onClose: () => void }) {
  const { t } = useTranslation();
  const connectionSaving = useUIStore((s) => s.connectionSaving);
  return (
    <Modal
      open
      onClose={() => void closeIfClean(onClose)}
      closeDisabled={connectionSaving}
      title={t("connections.defaults.settingsFor", { role: t(jobLabelKey(JOB[job])) })}
      width="max-w-xl"
    >
      <div className="flex flex-col gap-3">
        {job === "voice" ? (
          <VoiceJobSettings onChooseModel={() => useUIStore.getState().openModal("job-picker", { job })} />
        ) : (
          <DictationSettings />
        )}
      </div>
    </Modal>
  );
}
