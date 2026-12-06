import { useId } from "react";
import { useTranslation } from "react-i18next";
import { normalizeAdvancedMemorySettings } from "@marinara-engine/shared";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import { useAdvancedMemoryAction, useAdvancedMemoryStatus } from "../../hooks/use-advanced-memory";
import { SettingsChoiceRow } from "../panels/settings/SettingControls";
import { OvRow } from "../overhaul/EditorChrome";
import { OvSeg } from "../overhaul/LoreEntryParts";
import { memoryModeOf, memoryModeSaves, type MemoryMode } from "../../lib/memory-mode";

/**
 * Memory: Off / Simple / Advanced (p2-02). It replaces the two switches that turned each other off. Each pick writes
 * the same fields those switches did, so nothing is migrated: Simple turns Memory Recall on (which turns Advanced
 * off, as before), Advanced turns Advanced Memory Recall on (which turns Memory Recall off), and Off turns both off.
 * Memories either one prepared are kept. Advanced is offered only where it exists (Roleplay and Game).
 */
export function MemoryModeChoice({
  chatId,
  metadata,
  advancedAvailable,
  simpleByDefault,
  variant = "drawer",
}: {
  chatId: string;
  metadata: Record<string, any>;
  advancedAvailable: boolean;
  /** Memory Recall's default while the chat has never set it: on in Conversation and in an active scene. */
  simpleByDefault: boolean;
  /** "page": the new-chat setup page's label-left row. */
  variant?: "drawer" | "wizard" | "page";
}) {
  const { t } = useTranslation();
  const labelId = useId();
  const updateMeta = useUpdateChatMetadata();
  const status = useAdvancedMemoryStatus(chatId, advancedAvailable);
  const action = useAdvancedMemoryAction(chatId);
  const advancedEnabled = (status.data?.settings ?? normalizeAdvancedMemorySettings(metadata.advancedMemory)).enabled;
  const state = {
    advancedAvailable,
    advancedEnabled,
    enableMemoryRecall: metadata.enableMemoryRecall,
    simpleByDefault,
  };
  const mode = memoryModeOf(state);
  // As the Advanced switch was: no turning it on before its state loads, or while its preparation runs.
  const advancedBlocked = status.isLoading || status.isError || status.data?.job.status === "running";
  const pick = (next: MemoryMode) => {
    if (action.isPending || (next === "advanced" && advancedBlocked)) return;
    const saves = memoryModeSaves(next, state);
    if (saves.advancedEnabled !== undefined)
      action.mutate({ action: "settings", settings: { enabled: saves.advancedEnabled } });
    if (saves.enableMemoryRecall !== undefined)
      updateMeta.mutate({ id: chatId, enableMemoryRecall: saves.enableMemoryRecall });
  };
  const options = [
    { value: "off" as const, label: t("chat.memoryMode.off"), description: t("chat.memoryMode.offDescription") },
    {
      value: "simple" as const,
      label: t("chat.memoryMode.simple"),
      description: t("chat.memoryMode.simpleDescription"),
    },
    ...(advancedAvailable
      ? [
          {
            value: "advanced" as const,
            label: t("chat.memoryMode.advanced"),
            description: t("chat.memoryMode.advancedDescription"),
          },
        ]
      : []),
  ];
  const disabled = action.isPending;
  const description = options.find((option) => option.value === mode)?.description;
  // Advanced can't be picked while its state failed to load: say so here, since its settings show only once it is on.
  const failed = advancedAvailable && mode !== "advanced" && status.isError && (
    <p role="alert" className="px-1 text-xs text-[var(--destructive)]">
      {t("chat.advancedMemory.failed", { message: status.error.message })}{" "}
      <button type="button" className="underline" onClick={() => void status.refetch()}>
        {t("chat.advancedMemory.retry")}
      </button>
    </p>
  );
  if (variant === "page") {
    return (
      <div data-memory-mode={mode}>
        <OvRow label={<span id={labelId}>{t("chat.memoryMode.label")}</span>} hint={description}>
          <OvSeg value={mode} options={options} onChange={pick} labelledBy={labelId} disabled={disabled} />
        </OvRow>
        {failed}
      </div>
    );
  }
  return (
    <div data-memory-mode={mode} className="space-y-1">
      <SettingsChoiceRow
        label={t("chat.memoryMode.label")}
        value={mode}
        options={options}
        onChange={pick}
        disabled={disabled}
        className="rounded-md bg-[var(--secondary)] px-3 py-2.5"
      />
      {failed}
    </div>
  );
}
