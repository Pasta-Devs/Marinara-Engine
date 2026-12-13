// Pieces every built-in model's page shares: the Engine-wide "When unused" setting, a note that says why a
// model is not loaded right now or may not fit in memory, and the preview + Replace flow for picking another model.
import { AlertTriangle, ArrowLeftRight, HardDriveDownload, Trash2 } from "lucide-react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { toastError } from "../../lib/error-text";
import { LOCAL_MODEL_IDLE_UNLOAD_CHOICES, type LocalModelSlotId } from "@marinara-engine/shared";
import { useLocalModels, useUpdateLocalModelSettings } from "../../hooks/use-local-models";
import { showConfirmDialog } from "../../lib/app-dialogs";
import { Select } from "../ui/Select";
import { cn } from "../../lib/utils";
import { DEVICE_FIELD, FactRow, formatBytes, SMALL_ACTION } from "./DeviceDetail";

function choiceLabel(minutes: number, t: (key: string, values?: Record<string, unknown>) => string): string {
  if (minutes === 0) return t("connections.localModels.keepLoaded");
  if (minutes >= 60) return t("connections.localModels.unloadAfterHours", { count: minutes / 60 });
  return t("connections.localModels.unloadAfterMinutes", { count: minutes });
}

/** One setting for every built-in model, shown as a facts-card row on each of their pages. */
export function UnloadWhenUnusedRow() {
  const { t } = useTranslation();
  const { data } = useLocalModels();
  const update = useUpdateLocalModelSettings();
  if (!data) return null;
  const value =
    update.isPending && update.variables ? update.variables.idleUnloadMinutes : data.settings.idleUnloadMinutes;
  const label = t("connections.localModels.whenUnused");
  return (
    <FactRow label={label}>
      {/* The app's dropdown, like Runs on and Model above it (a native select drew a smaller arrow). */}
      <Select
        value={String(value)}
        disabled={update.isPending}
        onChange={(next) =>
          update.mutate(
            { idleUnloadMinutes: Number(next) },
            {
              onError: (error) => toastError(error, t("connections.localModels.saveFailed")),
            },
          )
        }
        label={label}
        className={DEVICE_FIELD}
        options={LOCAL_MODEL_IDLE_UNLOAD_CHOICES.map((minutes) => ({
          value: String(minutes),
          label: choiceLabel(minutes, t),
        }))}
      />
      <span className="mt-1 block text-[0.6875rem] text-[var(--muted-foreground)]">
        {t("connections.localModels.whenUnusedHint")}
      </span>
    </FactRow>
  );
}

/** Why this model is not loaded right now, or why it may not fit. Nothing when neither applies. */
export function LocalModelSlotNote({ slot }: { slot: LocalModelSlotId }) {
  const { t } = useTranslation();
  const { data } = useLocalModels();
  const status = data?.slots.find((entry) => entry.id === slot);
  if (!status) return null;
  if (status.memoryWarning) {
    return (
      <div
        role="alert"
        className="flex items-start gap-2 rounded-lg border border-[var(--warning)]/30 bg-[var(--warning)]/10 p-2.5 text-[0.6875rem]"
      >
        <AlertTriangle size="0.8125rem" className="mt-px shrink-0 text-[var(--warning)]" aria-hidden="true" />
        <span className="min-w-0 text-[var(--foreground)] [overflow-wrap:anywhere]">{status.memoryWarning}</span>
      </div>
    );
  }
  const reason = status.unloadedForMemoryAt
    ? t("connections.localModels.unloadedForMemory")
    : status.unloadedForIdleAt
      ? t("connections.localModels.unloadedForIdle")
      : null;
  if (!reason) return null;
  return <p className="px-0.5 text-[0.6875rem] text-[var(--muted-foreground)]">{reason}</p>;
}

/**
 * Picking another model in a built-in model's Model list only previews it (Dec 13): the page shows that model's
 * facts and this line says the installed one is still the one in use. Replace at the bottom makes the change.
 */
export function ModelPreviewNote({ installed }: { installed: string }) {
  const { t } = useTranslation();
  return (
    <span className="mt-1 block text-[0.6875rem] font-medium text-[var(--foreground)]" data-model-preview-note>
      {t("connections.device.previewing", { model: installed })}
    </span>
  );
}

/**
 * The one primary button while another model is previewed: "Replace with X (size)", or without a size when X is
 * already on this computer. Same look as the first-install Download button it stands in for.
 */
export function ReplaceModelButton({
  model,
  downloadBytes,
  disabled,
  onClick,
}: {
  model: string;
  /** What Replace downloads; null when the model is already downloaded. */
  downloadBytes: number | null;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="mari-chrome-control mari-chrome-control--primary w-full"
      data-replace-model
    >
      {downloadBytes == null ? (
        <ArrowLeftRight size="0.8125rem" aria-hidden />
      ) : (
        <HardDriveDownload size="0.8125rem" aria-hidden />
      )}
      {downloadBytes == null
        ? t("connections.device.replaceWithDownloaded", { model })
        : t("connections.device.replaceWith", { model, size: formatBytes(downloadBytes) })}
    </button>
  );
}

/**
 * "Replace [old] with [new]?": what it downloads (or that nothing is fetched), whether the old model's files stay,
 * then anything the page adds (a model's terms, a memory warning, what switching means for saved vectors).
 */
export function confirmReplaceModel(
  t: TFunction,
  options: {
    from: string;
    to: string;
    /** What Replace downloads; null when the new model is already downloaded. */
    downloadBytes: number | null;
    /** True when the old model's files stay on this computer; false when the new file takes their place. */
    keepsOld: boolean;
    notes?: Array<string | null | undefined | false>;
    tone?: "default" | "destructive";
  },
): Promise<boolean> {
  const { from, to, downloadBytes, keepsOld, notes = [], tone } = options;
  return showConfirmDialog({
    title: t("connections.device.replaceTitle", { from, to }),
    message: [
      [
        downloadBytes == null
          ? t("connections.device.replaceAlreadyDownloaded", { to })
          : t("connections.device.replaceDownloads", { size: formatBytes(downloadBytes) }),
        t(keepsOld ? "connections.device.replaceKeepsOld" : "connections.device.replaceDeletesOld", { from, to }),
      ].join(" "),
      ...notes.filter((note): note is string => !!note),
    ].join("\n\n"),
    confirmLabel: t("connections.device.replace"),
    ...(tone ? { tone } : {}),
  });
}

/**
 * Remove files for a previewed model that is downloaded but not in use (Dec 13): after Replace the old model keeps
 * its files, and this is how it goes. The installed model's own Remove files stays as it was.
 */
export function RemovePreviewedButton({
  model,
  installed,
  disabled,
  onRemove,
}: {
  model: string;
  installed: string;
  disabled?: boolean;
  onRemove: () => void | Promise<void>;
}) {
  const { t } = useTranslation();
  const ask = async () => {
    const confirmed = await showConfirmDialog({
      title: t("connections.builtinEmbedding.removeTitle", { model }),
      message: t("connections.device.removePreviewedBody", { model, installed }),
      confirmLabel: t("connections.device.removeFiles"),
      tone: "destructive",
    });
    if (confirmed) await onRemove();
  };
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => void ask()}
      className={cn(SMALL_ACTION, "mari-device-remove self-start")}
      data-remove-previewed
    >
      <Trash2 size="0.75rem" />
      {t("connections.device.removeFiles")}
    </button>
  );
}
