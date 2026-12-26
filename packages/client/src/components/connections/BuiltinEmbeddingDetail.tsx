// The built-in embedding model's page: a small search model the Engine downloads and runs itself, for semantic
// search (lorebooks, Long-term memory). Same anatomy as the built-in model's page: hero with state, labelled
// actions, one facts card, then its own controls.
import { useState } from "react";
import { HardDriveDownload, Power, PowerOff, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { toastError } from "../../lib/error-text";
import {
  BUILTIN_EMBEDDING_CONNECTION_ID,
  builtinEmbeddingDownloadBytes,
  UI_LANGUAGE_CODES,
  type BuiltinEmbeddingModelId,
  type BuiltinEmbeddingModelInfo,
} from "@marinara-engine/shared";
import { useDefaultEmbeddingConnection, useSetDefaultEmbeddingConnection } from "../../hooks/use-connections";
import {
  useBuiltinEmbedding,
  useCancelBuiltinEmbeddingDownload,
  useDownloadBuiltinEmbedding,
  useLoadBuiltinEmbedding,
  useRemoveBuiltinEmbeddingModel,
  useSetBuiltinEmbeddingDevice,
  useUnloadBuiltinEmbedding,
  useUseBuiltinEmbeddingModel,
} from "../../hooks/use-builtin-embedding";
import { useSmallModelsRun } from "../../hooks/use-local-models";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { JOB, jobLabelKey } from "../../lib/connection-jobs";
import { cn } from "../../lib/utils";
import { builtInNamed } from "../../lib/connection-filters";
import { useUIStore } from "../../stores/ui.store";
import { Select } from "../ui/Select";
import { Spinner } from "../ui/Spinner";
import {
  DETAIL_CARD_CLASS,
  DEVICE_FIELD,
  DetailHero,
  FactRow,
  formatBytes,
  SMALL_ACTION,
  StateWord,
  type EngineTone,
} from "./DeviceDetail";
import type { ConnectionExtraOption } from "./ConnectionSelect";
import { ProviderIcon } from "./ProviderIcon";
import { DownloadFailedNote } from "./DownloadFailedNote";
import { useLanguageName } from "./use-language-name";
import {
  confirmReplaceModel,
  LocalModelSlotNote,
  ModelPreviewNote,
  RemovePreviewedButton,
  ReplaceModelButton,
  UnloadWhenUnusedRow,
} from "./LocalModelShared";

/** The page's state as one coloured word, shared with the On this device rows. */
export function useBuiltinEmbeddingState(): { name: string; tone: EngineTone; state: string; detail: string } | null {
  const { t } = useTranslation();
  const { data } = useBuiltinEmbedding();
  if (!data?.supported) return null;
  const name = t("connections.builtinEmbedding.name");
  const active = data.models.find((model) => model.id === data.activeModelId);
  const detail = active?.label ?? "";
  const download = data.download;
  if (download?.status === "downloading") {
    const percent = download.total > 0 ? Math.round((download.downloaded / download.total) * 100) : 0;
    return { name, tone: "off", detail, state: t("connections.builtinEmbedding.downloadingPercent", { percent }) };
  }
  if (data.error && !data.running) return { name, tone: "warn", detail, state: t("connections.device.state.error") };
  if (!active) return { name, tone: "off", detail, state: t("connections.device.state.notDownloaded") };
  if (data.starting) return { name, tone: "off", detail, state: t("connections.device.state.starting") };
  if (data.running) return { name, tone: "ok", detail, state: t("connections.device.state.running") };
  return { name, tone: "ok", detail, state: t("connections.builtinEmbedding.state.ready") };
}

/**
 * The built-in embedding model as a choice in an embedding picker: offered once a model is downloaded, and kept
 * while it is the current value so the picker can still name it.
 */
export function useBuiltinEmbeddingOption(current?: string | null): ConnectionExtraOption | null {
  const { t } = useTranslation();
  const { data } = useBuiltinEmbedding();
  const active = data?.models.find((model) => model.id === data.activeModelId);
  if (!data?.supported || (!active && current !== BUILTIN_EMBEDDING_CONNECTION_ID)) return null;
  return {
    value: BUILTIN_EMBEDDING_CONNECTION_ID,
    // Like the built-in model's row beside it: "Built-in model", its model's name on line 2; one line in Now.
    label: active ? t("connections.add.device.builtIn") : t("connections.builtinEmbedding.name"),
    subtitle: active
      ? `${active.label} · ${t("connections.accounts.section.device")}`
      : t("connections.device.state.notDownloaded"),
    nowLabel: builtInNamed(t, active?.label, t("connections.builtinEmbedding.name")),
    icon: <ProviderIcon provider="builtin-embedding" size="sm" />,
  };
}

export function BuiltinEmbeddingDetail() {
  const { t, i18n } = useTranslation();
  const status = useBuiltinEmbedding();
  const embeddingDefault = useDefaultEmbeddingConnection();
  const ownSearchRuns = useSmallModelsRun();
  const setDefault = useSetDefaultEmbeddingConnection();
  const download = useDownloadBuiltinEmbedding();
  const cancel = useCancelBuiltinEmbeddingDownload();
  const useModel = useUseBuiltinEmbeddingModel();
  const load = useLoadBuiltinEmbedding();
  const unload = useUnloadBuiltinEmbedding();
  const remove = useRemoveBuiltinEmbeddingModel();
  const setDevice = useSetBuiltinEmbeddingDevice();
  const engine = useBuiltinEmbeddingState();
  const [picked, setPicked] = useState<BuiltinEmbeddingModelId | null>(null);
  const languageName = useLanguageName();

  const data = status.data;
  if (!data) {
    return status.isError ? (
      <p className="text-xs text-[var(--muted-foreground)]">{t("connections.builtinEmbedding.statusFailed")}</p>
    ) : (
      <Spinner size="sm" />
    );
  }
  const report = (error: unknown) => toastError(error, t("connections.builtinEmbedding.failed"));

  const active = data.models.find((model) => model.id === data.activeModelId) ?? null;
  const downloading = data.download?.status === "downloading" ? data.download : null;
  const failedDownload = data.download?.status === "error" ? data.download : null;
  const choice =
    data.models.find((model) => model.id === picked) ?? active ?? data.models.find((model) => model.recommended)!;
  // Another model picked while one is installed is only a preview: the page shows its facts, Replace makes it the
  // one in use (Dec 13). Picking the installed one again ends the preview.
  const preview = active && choice.id !== active.id ? choice : null;
  const shown = preview ?? active ?? choice;
  // A model on the pinned llama.cpp build brings that build itself; the others run on the built-in model's.
  const runtimeReady = (active ?? choice).runtime === "pinned" || data.runtimeInstalled;
  const isDefault = embeddingDefault.data?.connectionId === BUILTIN_EMBEDDING_CONNECTION_ID;
  const busy =
    download.isPending ||
    useModel.isPending ||
    load.isPending ||
    unload.isPending ||
    remove.isPending ||
    setDevice.isPending;

  const describe = (model: BuiltinEmbeddingModelInfo) =>
    [
      // Status and size are in the header, the dropdown and the Download button.
      model.recommended ? `${t("connections.builtinEmbedding.recommended")}.` : "",
      t(
        model.id === "qwen3-embedding-0.6b"
          ? "connections.builtinEmbedding.aboutQwen"
          : model.id === "nemotron-3.5-embed-1b"
            ? "connections.builtinEmbedding.aboutNemotron"
            : "connections.builtinEmbedding.aboutGemma",
        { dimensions: model.dimensions, license: model.license },
      ),
    ]
      .filter(Boolean)
      .join(" ");

  const languagesLine = (model: BuiltinEmbeddingModelInfo) => {
    if (!model.engineLanguages) return t("connections.builtinEmbedding.languagesUnnamed");
    const list = (codes: readonly string[]) => {
      const names = codes.map((code) => languageName(code));
      try {
        return new Intl.ListFormat(i18n.language, { type: "conjunction" }).format(names);
      } catch {
        return names.join(", ");
      }
    };
    const missing = UI_LANGUAGE_CODES.filter((code) => !model.engineLanguages?.includes(code));
    return missing.length === 0
      ? t("connections.builtinEmbedding.languagesAllEngine", { languages: list(model.engineLanguages) })
      : t("connections.builtinEmbedding.languagesSomeEngine", {
          languages: list(model.engineLanguages),
          missing: list(missing),
        });
  };

  const startDownload = async (model: BuiltinEmbeddingModelInfo) => {
    const confirmed = await showConfirmDialog({
      title: t("connections.builtinEmbedding.downloadTitle", { model: model.label }),
      message: t(
        model.projector
          ? "connections.builtinEmbedding.downloadBodyPictures"
          : "connections.builtinEmbedding.downloadBody",
        {
          size: formatBytes(builtinEmbeddingDownloadBytes(model)),
          memory: formatBytes(model.ramBytes),
          license: model.license,
        },
      ),
      confirmLabel: t("connections.device.download"),
    });
    if (!confirmed) return;
    download.mutate(model.id, { onError: report });
  };

  const replace = async () => {
    if (!active || !preview) return;
    const downloaded = !!data.installed[preview.id];
    const confirmed = await confirmReplaceModel(t, {
      from: active.label,
      to: preview.label,
      downloadBytes: downloaded ? null : builtinEmbeddingDownloadBytes(preview),
      keepsOld: true,
      notes: [t("connections.builtinEmbedding.switchBody")],
    });
    if (!confirmed) return;
    if (downloaded) useModel.mutate(preview.id, { onSuccess: () => setPicked(null), onError: report });
    else download.mutate(preview.id, { onError: report });
  };

  const removeFiles = async () => {
    if (!active) return;
    const other = data.models.find((model) => model.id !== active.id && data.installed[model.id]);
    const confirmed = await showConfirmDialog({
      title: t("connections.builtinEmbedding.removeTitle", { model: active.label }),
      message: other
        ? t("connections.builtinEmbedding.removeBodyOther", { other: other.label })
        : t(`connections.builtinEmbedding.${ownSearchRuns ? "removeBody" : "removeBodyNoSearch"}`),
      confirmLabel: t("connections.device.removeFiles"),
      tone: "destructive",
    });
    if (confirmed) remove.mutate(active.id, { onError: report });
  };

  const toggleLoad = () => {
    if (data.running) unload.mutate(undefined, { onError: report });
    else
      load.mutate(undefined, {
        onSuccess: () => toast.success(t("connections.builtinEmbedding.loaded")),
        onError: report,
      });
  };

  return (
    <div className="flex flex-col gap-3" data-component="BuiltinEmbeddingDetail">
      <DetailHero
        icon={<ProviderIcon provider="builtin-embedding" size="lg" />}
        title={t("connections.device.role.embeddings")}
      >
        {engine ? <StateWord tone={engine.tone} label={engine.state} /> : null}
        <span>· {t("connections.accounts.section.device")}</span>
      </DetailHero>

      {active && (
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={toggleLoad}
            disabled={busy || data.starting || !runtimeReady}
            className={SMALL_ACTION}
          >
            {load.isPending || unload.isPending || data.starting ? (
              <Spinner size="sm" />
            ) : data.running ? (
              <PowerOff size="0.75rem" />
            ) : (
              <Power size="0.75rem" />
            )}
            {load.isPending || data.starting
              ? t("connections.device.pleaseWait")
              : data.running
                ? t("connections.builtinEmbedding.unload")
                : t("connections.builtinEmbedding.load")}
          </button>
          {!isDefault && (
            <button
              type="button"
              disabled={setDefault.isPending}
              onClick={() =>
                setDefault.mutate(BUILTIN_EMBEDDING_CONNECTION_ID, {
                  onSuccess: () => toast.success(t("connections.builtinEmbedding.nowEmbeddings")),
                  onError: report,
                })
              }
              className={SMALL_ACTION}
            >
              {t("connections.builtinEmbedding.useForEmbeddings")}
            </button>
          )}
        </div>
      )}

      {!runtimeReady && (
        <div className="mari-device-warn rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/10 p-2.5 text-[0.6875rem]">
          <p className="text-[var(--foreground)]">{t("connections.builtinEmbedding.needsRuntime")}</p>
          <button
            type="button"
            onClick={() => useUIStore.getState().openConnectionDetail("device:local-model")}
            className={cn(SMALL_ACTION, "mt-2")}
          >
            {t("connections.builtinEmbedding.openBuiltInModel")}
          </button>
        </div>
      )}

      {data.error && !data.running && (
        <div
          role="alert"
          className="mari-device-warn rounded-lg border border-[var(--marinara-app-accent-static)]/20 bg-[var(--marinara-app-accent-static)]/5 p-2.5 text-[0.6875rem]"
        >
          <div className="font-medium text-[var(--marinara-app-accent-static)]">
            {t("connections.builtinEmbedding.didNotStart")}
          </div>
          <div className="mt-1 text-[var(--muted-foreground)] [overflow-wrap:anywhere]">{data.error}</div>
        </div>
      )}

      {active && <LocalModelSlotNote slot="embedding" />}

      <section className={DETAIL_CARD_CLASS}>
        <FactRow label={t("connections.device.fact.model")}>
          {/* A dropdown, not chips: a phone has room for the name on one line and little more. */}
          <Select
            value={shown.id}
            disabled={busy || !!downloading}
            onChange={(id) => setPicked(id === active?.id ? null : (id as BuiltinEmbeddingModelId))}
            label={t("connections.device.fact.model")}
            className={DEVICE_FIELD}
            options={data.models.map((model) => ({
              value: model.id,
              label: data.installed[model.id]
                ? model.label
                : t("connections.builtinEmbedding.optionToDownload", {
                    model: model.label,
                    size: formatBytes(builtinEmbeddingDownloadBytes(model)),
                  }),
            }))}
          />
          <span className="mt-1 block text-[0.6875rem] text-[var(--muted-foreground)]">{describe(shown)}</span>
          {preview && active && <ModelPreviewNote installed={active.label} />}
        </FactRow>
        {/* Its own row, like the voice page's (Nov 19): every Engine language it covers by name, and any it leaves out. */}
        <FactRow label={t("connections.builtinTts.languages")}>{languagesLine(shown)}</FactRow>
        <FactRow label={t("connections.builtinEmbedding.reads")}>
          {shown.projector
            ? t("connections.builtinEmbedding.readsTextAndPictures")
            : t("connections.builtinEmbedding.readsText")}
        </FactRow>
        <FactRow label={t("connections.device.fact.memory")}>
          {data.running && data.memoryBytes && !preview
            ? t("connections.builtinEmbedding.memoryNow", {
                now: formatBytes(data.memoryBytes),
                max: formatBytes(shown.ramBytes),
              })
            : t("connections.builtinEmbedding.memoryUpTo", { max: formatBytes(shown.ramBytes) })}
        </FactRow>
        {/* What uses the installed model; a previewed one is used by nothing yet. */}
        {!preview && (
          <FactRow label={t("connections.device.fact.usedBy")}>
            {isDefault ? t(jobLabelKey(JOB.embeddings)) : t("connections.device.usedBy.none")}
          </FactRow>
        )}
        <FactRow label={t("connections.builtinEmbedding.runsOn")}>
          <Select
            value={data.device}
            disabled={busy}
            onChange={(device) => setDevice.mutate(device, { onError: report })}
            label={t("connections.builtinEmbedding.runsOn")}
            className={DEVICE_FIELD}
            options={[
              { value: "auto" as const, label: t("connections.builtinEmbedding.device.auto") },
              { value: "cpu" as const, label: t("connections.builtinEmbedding.device.cpu") },
            ]}
          />
          {data.device === "auto" && (
            <span className="mt-1 block text-[0.6875rem] text-[var(--muted-foreground)]">
              {t("connections.builtinEmbedding.device.autoHint")}
            </span>
          )}
        </FactRow>
        {active && <UnloadWhenUnusedRow />}
      </section>

      {downloading ? (
        <div className="flex flex-col gap-1.5">
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--secondary)]">
            <div
              className="h-full rounded-full bg-[var(--primary)] transition-[width]"
              style={{
                width: `${downloading.total > 0 ? Math.min(100, Math.round((downloading.downloaded / downloading.total) * 100)) : 8}%`,
              }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[0.6875rem] text-[var(--muted-foreground)]">
            <span className="min-w-0 truncate">
              {t("connections.builtinEmbedding.downloadingOf", {
                model: downloading.label,
                done: formatBytes(downloading.downloaded),
                total: formatBytes(downloading.total),
              })}
            </span>
            <button
              type="button"
              onClick={() => cancel.mutate(undefined, { onError: report })}
              className={SMALL_ACTION}
            >
              <X size="0.75rem" />
              {t("connections.builtinEmbedding.cancel")}
            </button>
          </div>
        </div>
      ) : preview && active && !failedDownload ? (
        <ReplaceModelButton
          model={preview.label}
          downloadBytes={data.installed[preview.id] ? null : builtinEmbeddingDownloadBytes(preview)}
          disabled={busy}
          onClick={() => void replace()}
        />
      ) : !active && !failedDownload ? (
        // After a failed download its Retry (below) is the one Download button.
        <button
          type="button"
          onClick={() => void startDownload(choice)}
          disabled={busy}
          className="mari-chrome-control mari-chrome-control--primary w-full"
        >
          <HardDriveDownload size="0.8125rem" />
          {t("connections.builtinEmbedding.downloadModel", {
            model: choice.label,
            size: formatBytes(builtinEmbeddingDownloadBytes(choice)),
          })}
        </button>
      ) : null}

      {failedDownload && (
        <DownloadFailedNote
          error={failedDownload.error}
          retrying={busy}
          onRetry={() => download.mutate(choice.id, { onError: report })}
        />
      )}

      <p className="px-0.5 text-[0.6875rem] text-[var(--muted-foreground)]">
        {t("connections.builtinEmbedding.switchNote")}
      </p>

      {active && preview && data.installed[preview.id] && !downloading && (
        <RemovePreviewedButton
          model={preview.label}
          installed={active.label}
          disabled={busy}
          onRemove={() => remove.mutate(preview.id, { onSuccess: () => setPicked(null), onError: report })}
        />
      )}
      {active && !downloading && !preview && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void removeFiles()}
          className={cn(SMALL_ACTION, "mari-device-remove self-start")}
        >
          <Trash2 size="0.75rem" />
          {t("connections.device.removeFiles")}
        </button>
      )}
    </div>
  );
}
