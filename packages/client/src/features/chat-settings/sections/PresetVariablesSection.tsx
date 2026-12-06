// ──────────────────────────────────────────────
// Preset Variables Chat Settings Section (#10344)
// Lets users adjust preset variables inline or pop them out into their own
// floating window / minimizable bubble alongside other chat controls.
// ──────────────────────────────────────────────
import { useCallback, useMemo, useState } from "react";
import { ListChecks, Save, Shuffle, ToggleLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ChoiceOptionsField } from "../../../components/presets/ChoiceOptionsField";
import { Spinner } from "../../../components/ui/Spinner";
import { useUpdateChatMetadata } from "../../../hooks/use-chats";
import { usePresetFull, useUpdatePreset } from "../../../hooks/use-presets";
import {
  parsePresetChoiceBlocks,
  parsePresetDefaultChoices,
  resolvePresetChoiceSelections,
  type PresetChoiceSelections,
} from "../../../lib/preset-choice-selection";
import { ChatSettingsSection } from "../ChatSettingsSection";

interface PresetVariablesSectionProps {
  chatId: string;
  presetId: string;
  existingChoices: PresetChoiceSelections;
}

export function PresetVariablesSection({ chatId, presetId, existingChoices }: PresetVariablesSectionProps) {
  const { t } = useTranslation();
  const { data } = usePresetFull(presetId);
  const isLoading = !data && !!presetId;
  const updateMetadata = useUpdateChatMetadata({ serialize: true });
  const updatePreset = useUpdatePreset();

  const variables = useMemo(() => parsePresetChoiceBlocks(data?.choiceBlocks), [data?.choiceBlocks]);
  const defaultChoices = useMemo(() => parsePresetDefaultChoices(data?.preset), [data?.preset]);
  // Match server prompt assembly for unset variables: saved preset default, then deterministic first option.
  const fallbackSelections = useMemo<PresetChoiceSelections>(
    () =>
      Object.fromEntries(
        variables.map((variable) => [
          variable.variableName,
          variable.multiSelect ? [] : (variable.options[0]?.value ?? ""),
        ]),
      ),
    [variables],
  );
  const resolved = useMemo(
    () =>
      resolvePresetChoiceSelections(variables, existingChoices, defaultChoices, fallbackSelections, {
        useSavedDefaultsForRandomPick: true,
      }),
    [variables, existingChoices, defaultChoices, fallbackSelections],
  );

  // Optimistic local override while a save is in flight so rapid clicks don't drop each other.
  const [pendingOverrides, setPendingOverrides] = useState<PresetChoiceSelections | null>(null);
  const selections = useMemo(
    () => (pendingOverrides ? { ...resolved, ...pendingOverrides } : resolved),
    [resolved, pendingOverrides],
  );

  const handleSelect = useCallback(
    (variableName: string, value: string | string[]) => {
      const next: PresetChoiceSelections = { ...selections, [variableName]: value };
      setPendingOverrides(next);
      updateMetadata.mutate(
        { id: chatId, presetChoices: next },
        {
          onSettled: () => {
            setPendingOverrides((current) => (current === next ? null : current));
          },
        },
      );
    },
    [chatId, selections, updateMetadata],
  );

  const handleSaveAsDefault = useCallback(() => {
    updatePreset.mutate(
      { id: presetId, defaultChoices: selections },
      {
        onSuccess: () => {
          toast.success(t("chat.settings.presetVariables.savedAsDefault"));
        },
      },
    );
  }, [presetId, selections, t, updatePreset]);

  return (
    <ChatSettingsSection
      id="preset-variables"
      label={t("ui.presets.presetvariableseditor.presetVariables")}
      icon={<ToggleLeft size="0.875rem" />}
      count={variables.length > 0 ? variables.length : undefined}
      help={t("chat.settings.presetVariables.help")}
    >
      {isLoading ? (
        <div className="flex items-center justify-center py-6">
          <Spinner size="md" className="text-[var(--primary)]" />
        </div>
      ) : (
        <div className="space-y-3" data-preset-variables-section>
          {variables.map((v) => (
            <div key={v.id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[var(--foreground)]">{v.question}</label>
                <div className="flex shrink-0 items-center gap-1">
                  {v.randomPick && !v.multiSelect && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-[var(--secondary)] px-1.5 py-0.5 text-[0.625rem] font-medium text-[var(--muted-foreground)]">
                      <Shuffle size="0.625rem" />
                      {t("ui.presets.choiceselectionmodal.randomPick")}
                    </span>
                  )}
                  {v.multiSelect && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-[var(--primary)]/10 px-1.5 py-0.5 text-[0.625rem] font-medium text-[var(--primary)]">
                      <ListChecks size="0.625rem" />
                      {t("ui.presets.choiceselectionmodal.multiSelect")}
                    </span>
                  )}
                </div>
              </div>
              <ChoiceOptionsField
                variable={v}
                selection={selections[v.variableName]}
                optionKey={(opt) => opt.value}
                ariaLabel={v.question}
                onChange={(val) => handleSelect(v.variableName, val)}
              />
            </div>
          ))}
          {variables.length > 0 && (
            <div className="flex justify-end border-t border-[var(--border)] pt-2">
              <button
                type="button"
                onClick={handleSaveAsDefault}
                disabled={updatePreset.isPending}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--secondary)] px-2.5 py-1 text-[0.6875rem] font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)] disabled:opacity-50"
              >
                <Save size="0.75rem" />
                {t("chat.settings.presetVariables.saveAsDefault")}
              </button>
            </div>
          )}
        </div>
      )}
    </ChatSettingsSection>
  );
}
