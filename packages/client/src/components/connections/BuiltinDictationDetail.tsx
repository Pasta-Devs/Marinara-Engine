// Whisper's page: the speech model Calls and Videos turn speech into text with on this device (Calls package only).
// Same anatomy as the other models on this device: hero with state, labelled actions, one facts card, the download,
// Remove files.
import { useEffect, useState } from "react";
import { HardDriveDownload, Settings2, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import { SIDECAR_SPEECH_MODELS, type SidecarSpeechModelId } from "@marinara-engine/shared";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { cn } from "../../lib/utils";
import { useSidecarStore } from "../../stores/sidecar.store";
import { useUIStore } from "../../stores/ui.store";
import { Select } from "../ui/Select";
import {
  DETAIL_CARD_CLASS,
  DEVICE_FIELD,
  DetailHero,
  describeSpeechRuntimeUnavailable,
  FactRow,
  formatBytes,
  SMALL_ACTION,
  StateWord,
  type DeviceEngine,
} from "./DeviceDetail";
import { ProviderIcon } from "./ProviderIcon";
import { confirmReplaceModel, ModelPreviewNote, RemovePreviewedButton, ReplaceModelButton } from "./LocalModelShared";

export function BuiltinDictationDetail({ engine }: { engine?: DeviceEngine }) {
  const { t } = useTranslation();
  const {
    speechStatus,
    speechAvailable,
    speechModelDownloaded,
    speechModelDisplayName,
    speechModelSize,
    speechModels: listedModels,
    speechDownloadedModelIds,
    speechConfig,
    speechRuntime,
    speechDownloadProgress,
    speechError,
    startSpeechDownload,
    deleteSpeechModel,
    fetchSpeechStatus,
  } = useSidecarStore();
  // The server lists none where Whisper can't run; the page still names what it would download.
  const speechModels = listedModels.length > 0 ? listedModels : SIDECAR_SPEECH_MODELS;
  const [choice, setChoice] = useState<SidecarSpeechModelId | null>(null);
  const [removing, setRemoving] = useState(false);
  useEffect(() => {
    void fetchSpeechStatus();
  }, [fetchSpeechStatus]);

  const downloading = speechDownloadProgress?.status === "downloading" || speechStatus === "downloading_model";
  const installed = speechModelDownloaded
    ? (speechModels.find((model) => model.id === speechConfig.modelId) ??
      speechModels.find((model) => model.label === speechModelDisplayName) ??
      null)
    : null;
  const shown = speechModels.find((model) => model.id === choice) ?? installed ?? speechModels[0] ?? null;
  // Another model picked while one is installed is only a preview (Dec 13); Replace makes it the one in use.
  const preview = installed && shown && shown.id !== installed.id ? shown : null;
  const previewBytes = preview && !speechDownloadedModelIds.includes(preview.id) ? preview.sizeBytes : null;

  const download = async () => {
    if (!shown || downloading) return;
    if (await startSpeechDownload(shown.id)) toast.success(t("connections.device.whisper.downloadedRestart"));
  };
  const replace = async () => {
    if (!installed || !preview || downloading) return;
    const confirmed = await confirmReplaceModel(t, {
      from: installed.label,
      to: preview.label,
      downloadBytes: previewBytes,
      keepsOld: true,
    });
    if (!confirmed) return;
    if (await startSpeechDownload(preview.id)) {
      setChoice(null);
      toast.success(t("connections.device.whisper.downloadedRestart"));
    }
  };
  const remove = async () => {
    const confirmed = await showConfirmDialog({
      title: t("connections.builtinEmbedding.removeTitle", { model: speechModelDisplayName ?? "Whisper" }),
      message: t("connections.builtinDictation.removeBody"),
      confirmLabel: t("connections.device.removeFiles"),
      tone: "destructive",
    });
    if (!confirmed) return;
    setRemoving(true);
    try {
      await deleteSpeechModel();
      toast.success(t("connections.device.whisper.deleted"));
    } catch (error) {
      toastError(error, t("connections.device.whisper.deleteFailed"));
    } finally {
      setRemoving(false);
    }
  };
  const percent =
    speechDownloadProgress && speechDownloadProgress.total > 0
      ? Math.min(100, Math.round((speechDownloadProgress.downloaded / speechDownloadProgress.total) * 100))
      : 12;

  return (
    <div className="flex flex-col gap-3" data-component="BuiltinDictationDetail">
      <DetailHero icon={<ProviderIcon provider="stt" size="lg" />} title={t("connections.device.role.dictation")}>
        {engine ? <StateWord tone={engine.tone} label={engine.state} /> : null}
        <span>· {t("connections.accounts.section.device")}</span>
      </DetailHero>

      <div className="flex flex-wrap gap-1.5">
        {/* The Dictation settings live in its job; this page keeps the model. */}
        <button
          type="button"
          onClick={() => useUIStore.getState().openModal("job-settings", { job: "stt" })}
          className={SMALL_ACTION}
        >
          <Settings2 size="0.75rem" />
          {t("connections.device.openJobSettings")}
        </button>
      </div>

      {!speechAvailable && (
        <div className="mari-device-warn rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/10 p-2.5 text-[0.6875rem]">
          <p className="text-[var(--foreground)]">{describeSpeechRuntimeUnavailable(speechRuntime, t)}</p>
          {speechRuntime && (
            <p className="mt-1 text-[var(--muted-foreground)]">
              {t("connections.device.whisper.nodeAt", {
                version: speechRuntime.nodeVersion,
                path: speechRuntime.nodeExecPath,
              })}
            </p>
          )}
        </div>
      )}

      {speechError && (
        <p role="alert" className="text-[0.6875rem] text-[var(--marinara-app-accent-static)] [overflow-wrap:anywhere]">
          {speechError}
        </p>
      )}

      <section className={DETAIL_CARD_CLASS}>
        <FactRow label={t("connections.device.fact.model")}>
          {speechModelDownloaded && !installed ? (
            (speechModelDisplayName ?? "Whisper")
          ) : (
            <Select
              value={shown?.id ?? null}
              disabled={downloading || !speechAvailable}
              onChange={(id) => setChoice(id === installed?.id ? null : (id as SidecarSpeechModelId))}
              label={t("connections.device.fact.model")}
              className={DEVICE_FIELD}
              options={speechModels.map((model) => ({
                value: model.id as string,
                // Like the other model pages: a downloaded model by name, the others with their size.
                label:
                  model.id === installed?.id || speechDownloadedModelIds.includes(model.id)
                    ? model.label
                    : t("connections.builtinEmbedding.optionToDownload", {
                        model: model.label,
                        size: formatBytes(model.sizeBytes),
                      }),
              }))}
            />
          )}
          {shown && (
            <span className="mt-1 block text-[0.6875rem] text-[var(--muted-foreground)]">
              {[shown.description].filter(Boolean).join(" ")}
            </span>
          )}
          {preview && installed && <ModelPreviewNote installed={installed.label} />}
        </FactRow>
        {shown && (
          <FactRow label={t("connections.device.fact.memory")}>
            {t("connections.builtinEmbedding.memoryUpTo", { max: formatBytes(shown.ramBytes) })}
            {speechModelDownloaded && speechModelSize && !preview ? (
              <span className="block text-[0.6875rem] text-[var(--muted-foreground)]">
                {t("connections.builtinDictation.onDisk", { size: formatBytes(speechModelSize) })}
              </span>
            ) : null}
          </FactRow>
        )}
        {!preview && (
          <FactRow label={t("connections.device.fact.usedBy")}>
            {speechModelDownloaded ? t("connections.builtinDictation.usedBy") : t("connections.device.usedBy.none")}
          </FactRow>
        )}
      </section>

      {downloading ? (
        <div className="flex flex-col gap-1.5">
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--secondary)]">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-[width]"
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="truncate text-[0.6875rem] text-[var(--muted-foreground)]">
            {speechDownloadProgress?.label ?? t("connections.device.whisper.downloading")}
          </span>
        </div>
      ) : preview && installed && speechAvailable ? (
        <ReplaceModelButton model={preview.label} downloadBytes={previewBytes} onClick={() => void replace()} />
      ) : !speechModelDownloaded && speechAvailable && shown ? (
        <button
          type="button"
          onClick={() => void download()}
          className="mari-chrome-control mari-chrome-control--primary w-full"
        >
          <HardDriveDownload size="0.8125rem" />
          {t("connections.builtinEmbedding.downloadModel", { model: shown.label, size: formatBytes(shown.sizeBytes) })}
        </button>
      ) : null}

      {installed && preview && speechDownloadedModelIds.includes(preview.id) && !downloading && (
        <RemovePreviewedButton
          model={preview.label}
          installed={installed.label}
          disabled={removing}
          onRemove={async () => {
            setRemoving(true);
            try {
              await deleteSpeechModel(preview.id);
              setChoice(null);
              toast.success(t("connections.device.whisper.deleted"));
            } catch (error) {
              toastError(error, t("connections.device.whisper.deleteFailed"));
            } finally {
              setRemoving(false);
            }
          }}
        />
      )}
      {speechModelDownloaded && !downloading && !preview && (
        <button
          type="button"
          disabled={removing}
          onClick={() => void remove()}
          className={cn(SMALL_ACTION, "mari-device-remove self-start")}
        >
          <Trash2 size="0.75rem" />
          {t("connections.device.removeFiles")}
        </button>
      )}
    </div>
  );
}
