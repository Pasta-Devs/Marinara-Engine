// DeviceDetail — the "On this device" engines in the Connections panel: Local Model, Text to
// Speech and Speech to Text. A row in the list once set up, and a detail page with the same anatomy as a
// Connection's: hero with state, labelled actions, one facts card, then the engine's own controls.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BrainCircuit, HardDriveDownload, Link, Power, PowerOff, RefreshCw, Settings2, Trash2, X } from "lucide-react";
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
import { useSmallModelsRun, useSmallModelsUnsupported } from "../../hooks/use-local-models";
import { useLocalVoiceReachable, useTTSConfig } from "../../hooks/use-tts";
import { sidecarDownloadPick, useSidecarStore } from "../../stores/sidecar.store";
import { useOverhaulLook } from "../../stores/overhaul.store";
import { useUIStore } from "../../stores/ui.store";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { JOB, JOBS, jobLabelKey } from "../../lib/connection-jobs";
import { cn } from "../../lib/utils";
import { DecisionModelModal } from "../modals/DecisionModelModal";
import { BuiltinEmbeddingDetail } from "./BuiltinEmbeddingDetail";
import { LocalModelUnavailable } from "./LocalModelUnavailable";
import { BuiltinDictationDetail } from "./BuiltinDictationDetail";
import { BuiltinEmotionDetail, useBuiltinEmotionState } from "./BuiltinEmotionDetail";
import { BuiltinTtsDetail, useBuiltinTtsState } from "./BuiltinTtsDetail";
import { ModelDownloadModal } from "../modals/ModelDownloadModal";
import {
  confirmReplaceModel,
  LocalModelSlotNote,
  ModelPreviewNote,
  ReplaceModelButton,
  UnloadWhenUnusedRow,
} from "./LocalModelShared";
import { hostOf } from "../modals/create-connection/shared";
import { ToggleSetting } from "../panels/settings/SettingControls";
import { ProviderIcon } from "./ProviderIcon";
import { DownloadFailedNote } from "./DownloadFailedNote";
import { closeIfClean, DictationSettings, VoiceJobSettings } from "./ConnectionDefaults";
import { ImageReadingSettings } from "./ImageReadingSettings";
import { Modal } from "../ui/Modal";
import { builtInModelName } from "../../lib/connection-filters";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";
import { HAS_LOCAL_MODELS } from "../../lib/build-flags";
import { IconButton } from "../ui/Button";

export const SMALL_ACTION = "mari-chrome-control px-2.5";
/** A dropdown or text field inside a facts row: the same size on every model's page. */
export const DEVICE_FIELD = "mari-chrome-field mari-chrome-field--compact w-full max-w-[18rem] pointer-coarse:min-h-11";
/** The facts and models card of a detail page, coloured from the Connections panel tokens. */
export const DETAIL_CARD_CLASS =
  "mari-device-card mari-panel-gradient--connections rounded-xl bg-[linear-gradient(135deg,color-mix(in_srgb,var(--mari-panel-gradient-start)_5%,transparent),color-mix(in_srgb,var(--mari-panel-gradient-end)_5%,transparent))] p-3";

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(0)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

/** The exact repair for an install that lost the speech runtime its computer does have. */
function speechRuntimeRepair(runtime: SidecarSpeechRuntimeDiagnostics, t: TFunction): string {
  const tuple = `${runtime.platform}/${runtime.arch}`;
  return runtime.packageFound
    ? t("connections.device.whisper.runtimeNotFound", { tuple })
    : t("connections.device.whisper.noPackage", { node: runtime.nodeVersion, tuple });
}

/** The message where Whisper would be turned on, with the exact repair where a new install would bring it back. */
export function WhisperUnavailable() {
  const { t } = useTranslation();
  const runtime = useSidecarStore((s) => s.speechRuntime);
  const repairable = useSmallModelsUnsupported() === "install";
  return (
    <LocalModelUnavailable use="dictation">
      {runtime && repairable && (
        <p className="mt-1 text-[var(--muted-foreground)] [overflow-wrap:anywhere]">
          {speechRuntimeRepair(runtime, t)}{" "}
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

/**
 * Every Download button of the built-in model (its page, its Connections row) asks first with the size, like the
 * voice model's, then fetches the variant picked on the page (Runtime settings share the pick). Retry skips the ask.
 */
async function downloadSidecar(t: TFunction, ask = true): Promise<void> {
  const sidecar = useSidecarStore.getState();
  const pick = sidecarDownloadPick(sidecar);
  if (!pick) return;
  if (ask) {
    const confirmed = await showConfirmDialog({
      title: t("connections.builtinEmbedding.downloadTitle", { model: pick.label }),
      message: t("connections.device.firstVariantConfirm", { size: formatBytes(pick.sizeBytes) }),
      confirmLabel: t("connections.device.download"),
    });
    if (!confirmed) return;
  }
  if (await sidecar.startDownload(pick.quantization))
    toast.success(t("ui.modals.modeldownloadmodal.localModelDownloadedCompletelyRestartMarinaraEngineBeforeUsing"));
}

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

export function FactRow({ label, children }: { label: string; children: ReactNode }) {
  // Label left on every screen size, so a page with a dropdown lines up with one without. The label sits on the
  // value's first line (a dropdown's text), not the middle of a value with notes under it (QC panel 4, p4-12).
  return (
    <div className="flex items-baseline gap-3 text-xs max-sm:py-2">
      <span className="w-24 shrink-0 text-[var(--muted-foreground)]">{label}</span>
      <span className="flex min-h-9 min-w-0 flex-1 flex-col justify-center max-sm:min-h-0">
        <span className="block">{children}</span>
      </span>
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
  const downloadProgress = useSidecarStore((s) => s.downloadProgress);
  const speechDownloaded = useSidecarStore((s) => s.speechModelDownloaded);
  const speechModels = useSidecarStore((s) => s.speechModels);
  const speechModelName = useSidecarStore((s) => s.speechModelDisplayName);
  const speechDownloading = useSidecarStore((s) => s.speechDownloadProgress?.status === "downloading");
  const { data: tts } = useTTSConfig();
  const builtinTts = useBuiltinTtsState();
  const emotions = useBuiltinEmotionState();
  const whisperAvailable = setup.stt.available;
  const whisperUnavailable = !useSmallModelsRun();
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
    const model = [builtInModelName(modelDisplayName), quantization ? QUANT_LABEL[quantization] : null]
      .filter(Boolean)
      .join(" ");
    const base = { item: "local-model" as const, name: t("connections.add.device.local_model"), detail: model };
    if (status === "server_error" || startupError) {
      engines.push({
        ...base,
        tone: "warn",
        state: t("connections.device.state.error"),
        fix: { label: t("connections.device.retry"), run: () => void sidecar.restartRuntime() },
      });
    } else if (downloadProgress?.status === "downloading") {
      const percent =
        downloadProgress.total > 0 ? Math.round((downloadProgress.downloaded / downloadProgress.total) * 100) : 0;
      engines.push({ ...base, tone: "off", state: t("connections.builtinEmbedding.downloadingPercent", { percent }) });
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
    } else if (downloadProgress?.status === "error") {
      // A failed download says so on the row too, with Retry, not "Not downloaded" as if nothing happened.
      engines.push({
        ...base,
        tone: "warn",
        state: t("connections.device.state.downloadFailed"),
        fix: { label: t("connections.device.retry"), run: () => void downloadSidecar(t, false) },
      });
    } else {
      // The same pick and the same question as the detail page's Download button.
      engines.push({
        ...base,
        tone: "off",
        state: t("connections.device.state.notDownloaded"),
        fix: { label: t("connections.device.download"), run: () => void downloadSidecar(t) },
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
      // The downloaded Whisper model's name, like the other rows; "Whisper" until one is downloaded.
      detail: speechModelName ?? "Whisper",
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
    // A server that does not answer says so, instead of "In use" while Preview fails (QC panel 8 V-54).
    const unreachable = voiceReach.data?.reachable === false;
    engines.push({
      item: "tts",
      name: t(`connections.device.ttsSource.${tts.source}`),
      tone: unreachable ? "warn" : "ok",
      state: unreachable ? t("connections.unreachable.label") : t("connections.device.state.inUse"),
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
  // The new layout on any screen size (phones get the same pages).
  const ovDesktop = useOverhaulLook();
  /** In the new layout, Runtime settings open as a section of this page instead of a pop-up. */
  const [inlineSettings, setInlineSettings] = useState(false);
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
    deleteModel,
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

  const [removing, setRemoving] = useState(false);
  const removeFiles = async () => {
    const confirmed = await showConfirmDialog({
      title: localizeUi("connections.device.removeFilesTitle"),
      message: localizeUi("connections.device.removeFilesBody"),
      confirmLabel: localizeUi("connections.device.removeFiles"),
      tone: "destructive",
    });
    if (!confirmed) return;
    setRemoving(true);
    try {
      await deleteModel();
      setInlineSettings(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : localizeUi("connections.device.removeFilesFailed"));
    } finally {
      setRemoving(false);
    }
  };

  const openLocalModelSettings = () => {
    void fetchStatus();
    if (ovDesktop) setInlineSettings((v) => !v);
    else setShowDownloadModal(true);
  };

  const pick = useSidecarStore((s) => sidecarDownloadPick(s));
  const setPicked = useSidecarStore((s) => s.setPickedQuantization);
  const cancelDownload = useSidecarStore((s) => s.cancelDownload);

  const variants = curatedModels.filter((model) => model.backend === config.backend);
  const installedVariant = variants.find((model) => model.quantization === config.quantization);
  // After the first download a chip only previews that file (Dec 13): its size and memory show here, and Replace
  // at the bottom swaps the file. Before it, a chip picks what Download fetches (shared with Runtime settings).
  const [previewQuant, setPreviewQuant] = useState<SidecarQuantization | null>(null);
  const preview =
    isDownloaded && previewQuant && previewQuant !== config.quantization
      ? (variants.find((model) => model.quantization === previewQuant) ?? null)
      : null;
  const active = preview ?? installedVariant;
  // "Gemma 4 E2B Q4": the file's name with its size class, so Replace names two different things.
  const variantName = (variant: { label: string; quantization: SidecarQuantization }) =>
    `${variant.label.split(" — ")[0]} ${QUANT_LABEL[variant.quantization]}`;
  const replaceVariant = async () => {
    if (!preview) return;
    const from = modelDisplayName ?? (installedVariant ? variantName(installedVariant) : "");
    const confirmed = await confirmReplaceModel(localizeUi, {
      from,
      to: variantName(preview),
      downloadBytes: preview.sizeBytes,
      keepsOld: false,
    });
    if (!confirmed) return;
    if (await startDownload(preview.quantization)) {
      setPreviewQuant(null);
      toast.success(
        localizeUi("ui.modals.modeldownloadmodal.localModelDownloadedCompletelyRestartMarinaraEngineBeforeUsing"),
      );
    }
  };

  const isDownloading = downloadProgress?.status === "downloading";
  const failedDownload = downloadProgress?.status === "error" ? downloadProgress : null;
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
          : failedDownload
            ? { tone: "warn", label: localizeUi("connections.device.state.downloadFailed") }
            : { tone: "off", label: localizeUi("connections.device.state.notDownloaded") };

  return (
    <div className="flex flex-col gap-3">
      <DetailHero
        icon={<ProviderIcon provider="local-model" size="lg" />}
        title={localizeUi("connections.device.role.sidecar")}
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
        <button
          type="button"
          onClick={openLocalModelSettings}
          className={cn(SMALL_ACTION, inlineSettings && "mari-device-active")}
          aria-expanded={ovDesktop ? inlineSettings : undefined}
        >
          <Settings2 size="0.75rem" />
          {localizeUi("connections.device.runtimeSettings")}
        </button>
      </div>

      {failed && (
        <div
          className="mari-device-warn rounded-lg border border-[var(--marinara-app-accent-static)]/20 bg-[var(--marinara-app-accent-static)]/5 p-2.5"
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
            {preview
              ? variantName(preview)
              : (modelDisplayName ??
                (pick ?? variants[0])?.label.split(" — ")[0] ??
                localizeUi("connections.device.state.notDownloaded"))}
          </span>
          {variants.length > 1 && (
            <span className="mt-1 flex flex-wrap gap-1">
              {variants.map((variant) => {
                // Before the first download a chip picks what Download fetches; after it, it previews that file.
                const current = isDownloaded
                  ? variant.quantization === (preview?.quantization ?? config.quantization)
                  : variant.quantization === pick?.quantization;
                return (
                  <button
                    key={variant.quantization}
                    type="button"
                    aria-pressed={current}
                    disabled={isDownloading}
                    onClick={() =>
                      isDownloaded ? setPreviewQuant(variant.quantization) : setPicked(variant.quantization)
                    }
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
          {preview && (
            <ModelPreviewNote installed={modelDisplayName ?? (installedVariant ? variantName(installedVariant) : "")} />
          )}
        </FactRow>
        {(active || modelSize) && (
          <FactRow label={localizeUi("connections.device.fact.memory")}>
            {active
              ? localizeUi("connections.device.memory", { size: formatBytes(active.ramBytes), backend: backendLabel })
              : localizeUi("connections.device.sizeBackend", { size: formatBytes(modelSize!), backend: backendLabel })}
          </FactRow>
        )}
        {/* What uses the installed file; a previewed one is used by nothing yet. */}
        {!preview && (
          <FactRow label={localizeUi("connections.device.fact.usedBy")}>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>{usedBy.length ? usedBy.join(", ") : localizeUi("connections.device.usedBy.none")}</span>
              <span className="w-full text-[0.6875rem] text-[var(--muted-foreground)]">
                {localizeUi("connections.device.notForRoleplay")}
              </span>
            </span>
          </FactRow>
        )}
        {isDownloaded && <UnloadWhenUnusedRow />}
      </section>
      {preview && !isDownloading && (
        <ReplaceModelButton
          model={variantName(preview)}
          downloadBytes={preview.sizeBytes}
          onClick={() => void replaceVariant()}
        />
      )}
      {preview ? null : isDownloaded ? (
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={() => void handleAssignTrackersToLocal()}
            disabled={assigningTrackers}
            className="mari-device-link flex w-full items-center justify-between gap-3 rounded-lg border border-[var(--border)] px-3 py-2 text-left transition-colors hover:bg-[var(--sidebar-accent)] disabled:opacity-50"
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
            {localizeUi("connections.device.trackersUsingBuiltIn", {
              using: trackerLocalCount,
              count: trackerAgents.length,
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
      ) : isDownloading || (ovDesktop && inlineSettings) ? null : (
        // One Download button: with Runtime settings open, their own Download (same pick) is the one shown.
        <button
          type="button"
          onClick={() => void downloadSidecar(localizeUi)}
          disabled={!pick}
          className="mari-chrome-control mari-chrome-control--primary w-full"
        >
          <HardDriveDownload size="0.8125rem" aria-hidden />
          {pick
            ? localizeUi("connections.device.downloadModel", { model: pick.label, size: formatBytes(pick.sizeBytes) })
            : localizeUi("connections.device.downloadNow")}
        </button>
      )}
      {/* Progress and Cancel, like the voice model's download. */}
      {isDownloading && downloadProgress && (
        <div className="flex flex-col gap-1.5" data-sidecar-download-progress>
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--secondary)]">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-[width]"
              style={{
                width: `${downloadProgress.total > 0 ? Math.min(100, Math.round((downloadProgress.downloaded / downloadProgress.total) * 100)) : 8}%`,
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[0.6875rem] text-[var(--muted-foreground)]">
            <span className="min-w-0 truncate">
              {downloadProgress.total > 0
                ? localizeUi("connections.builtinEmbedding.downloadingOf", {
                    model: downloadProgress.label ?? pick?.label ?? "",
                    done: formatBytes(downloadProgress.downloaded),
                    total: formatBytes(downloadProgress.total),
                  })
                : localizeUi("connections.device.downloading")}
            </span>
            <button type="button" onClick={() => void cancelDownload()} className={SMALL_ACTION}>
              <X size="0.75rem" aria-hidden />
              {localizeUi("connections.builtinEmbedding.cancel")}
            </button>
          </div>
        </div>
      )}
      {failedDownload && (
        <DownloadFailedNote error={failedDownload.error} onRetry={() => void downloadSidecar(localizeUi, false)} />
      )}
      {/* The decision sidecar is its own model and its own process, so it does not wait for a chat model.
          Picking it for Decision is the Decision job's; this is where it is installed and run.
          The new layout lists it as its own entry beside this one, so it is not repeated here. */}
      {!ovDesktop && (
        <section className={DETAIL_CARD_CLASS}>
          <DecisionModelModal />
        </section>
      )}
      {/* The built-in embedding model is its own process too; the new layout lists it as its own entry. */}
      {!ovDesktop && (
        <section className={DETAIL_CARD_CLASS}>
          <BuiltinEmbeddingDetail />
        </section>
      )}
      {ovDesktop && inlineSettings ? (
        <section className="mari-device-runtime">
          <h4>{localizeUi("connections.device.runtimeSettings")}</h4>
          <ModelDownloadModal embedded open onClose={() => setInlineSettings(false)} />
        </section>
      ) : null}
      {/* Same as the decision model's page: the downloaded files can be removed from here. */}
      {isDownloaded && !isDownloading && !preview && (
        <button
          type="button"
          disabled={removing}
          onClick={() => void removeFiles()}
          className={cn(SMALL_ACTION, "mari-device-remove self-start")}
        >
          <Trash2 size="0.75rem" />
          {localizeUi("connections.device.removeFiles")}
        </button>
      )}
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
  const unavailable = !useSmallModelsRun();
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
              className="mari-chrome-field mari-chrome-field--compact w-full min-w-0 pointer-coarse:min-h-11"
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
        title={engine?.name ?? t(item === "tts" ? "connections.add.device.tts" : "connections.add.device.stt")}
      >
        {engine ? (
          <StateWord tone={engine.tone} label={engine.state} />
        ) : (
          <StateWord tone="off" label={t("connections.accounts.state.off")} />
        )}
        <span>· {t("connections.accounts.section.device")}</span>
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

/**
 * Voice, Dictation or Image reading settings on their own, for the character editor's "Open settings", device
 * links and the Image reading picker. Classic layout only: the new layout opens the job's Connections page.
 */
export function JobSettingsWindow({ job, onClose }: { job: "voice" | "stt" | "vision"; onClose: () => void }) {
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
        ) : job === "stt" ? (
          <DictationSettings />
        ) : (
          <ImageReadingSettings />
        )}
      </div>
    </Modal>
  );
}
