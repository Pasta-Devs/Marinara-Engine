// Choice Selection Modal
// Shows when a preset with variables is assigned
// to a chat — user picks option(s) per variable.
// Supports single-select and multi-select modes.
import { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { Modal } from "../ui/Modal";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";
import { usePresetFull, useUpdatePreset } from "../../hooks/use-presets";
import { useUpdateChatMetadata } from "../../hooks/use-chats";
import { ListChecks, Shuffle, Save } from "lucide-react";
import {
  arePresetChoiceSelectionsComplete,
  fallbackChoiceSelection,
  parsePresetChoiceBlocks,
  parsePresetDefaultChoices,
  resolvePresetChoiceSelections,
  type PresetChoiceSelections,
  type PresetVariableOptionData,
} from "../../lib/preset-choice-selection";
import { SettingsSwitch } from "../panels/settings/SettingControls";
import { ChoiceOptionsField, QUESTION_CARD_PACKING, QUESTION_DIALOG_WIDE } from "./ChoiceOptionsField";
import { useCardColumns, useCardPacking } from "../ui/card-packing";
import { useTranslation as useUiTranslation } from "react-i18next";
import { Spinner } from "../ui/Spinner";

interface ChoiceSelectionModalProps {
  open: boolean;
  onClose: () => void;
  presetId: string | null;
  chatId?: string;
  /** Draft setup has no chat yet; return choices without writing chat metadata. */
  onConfirm?: (choices: PresetChoiceSelections) => void;
  /** Existing selections to pre-populate (variableName → value or values) */
  existingChoices?: PresetChoiceSelections;
  chatFloatingPanel?: boolean;
}

export function ChoiceSelectionModal(props: ChoiceSelectionModalProps) {
  return <ChatChoiceSelectionModal key={`${props.chatId}:${props.presetId}`} {...props} />;
}

function ChatChoiceSelectionModal({
  open,
  onClose,
  presetId,
  chatId,
  onConfirm,
  existingChoices = {},
  chatFloatingPanel = false,
}: ChoiceSelectionModalProps) {
  const { t: localizeUi } = useUiTranslation();
  const { data } = usePresetFull(presetId);
  const isLoading = !data && !!presetId;
  const updateMetadata = useUpdateChatMetadata({ serialize: true });
  const updatePreset = useUpdatePreset();

  const [saveAsDefault, setSaveAsDefault] = useState(false);
  const fieldsRef = useRef<HTMLFieldSetElement>(null);

  const variables = useMemo<PresetVariableOptionData[]>(
    () => parsePresetChoiceBlocks(data?.choiceBlocks),
    [data?.choiceBlocks],
  );

  const defaultChoices = useMemo<PresetChoiceSelections>(() => parsePresetDefaultChoices(data?.preset), [data?.preset]);

  const fallbackSelections = useMemo(
    () =>
      Object.fromEntries(variables.map((variable) => [variable.variableName, fallbackChoiceSelection(variable) ?? ""])),
    [variables],
  );

  // Base selections derived from existing choices / defaults / first option.
  // Pure derivation — no setState, no flicker on open.
  const baseSelections = useMemo<PresetChoiceSelections>(
    () => resolvePresetChoiceSelections(variables, existingChoices, defaultChoices, fallbackSelections),
    [variables, existingChoices, defaultChoices, fallbackSelections],
  );

  // User overrides (only written when user clicks an option).
  // Reset when modal re-opens so stale overrides don't persist.
  const [overrides, setOverrides] = useState<Record<string, string | string[]>>({});
  const prevOpenRef = useRef(false);
  useEffect(() => {
    if (open && !prevOpenRef.current) {
      setOverrides({});
    }
    prevOpenRef.current = open;
  }, [open]);

  const autoClosedRef = useRef(false);
  useEffect(() => {
    if (!open) {
      autoClosedRef.current = false;
      return;
    }
    if (isLoading || autoClosedRef.current) return;
    if (!presetId || variables.length === 0) {
      // Closing can advance the setup wizard; do it only once, including StrictMode effects.
      autoClosedRef.current = true;
      if (onConfirm) onConfirm({});
      else onClose();
    }
  }, [open, isLoading, onClose, onConfirm, presetId, variables.length]);

  // Merged view: base + user overrides
  const selections = useMemo(() => ({ ...baseSelections, ...overrides }), [baseSelections, overrides]);

  const allSelected = arePresetChoiceSelectionsComplete(variables, selections);

  // Wide enough (it opens so on a computer, or was resized so), the variables sit in two columns.
  const columns = useCardColumns(fieldsRef, open && variables.length > 1);
  // Each opening packs afresh: its cards were unmounted while it was closed.
  useCardPacking(fieldsRef, columns, { ...QUESTION_CARD_PACKING, resetKey: open });

  const handleConfirm = useCallback(() => {
    // Save selections to chat metadata
    if (onConfirm) onConfirm(selections);
    else if (chatId) updateMetadata.mutate({ id: chatId, presetChoices: selections }, { onSuccess: () => onClose() });
    if (saveAsDefault && presetId) {
      updatePreset.mutate({ id: presetId, defaultChoices: selections });
    }
  }, [chatId, presetId, selections, saveAsDefault, updateMetadata, updatePreset, onClose, onConfirm]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={localizeUi("ui.presets.choiceselectionmodal.configurePresetVariables")}
      width={variables.length > 1 ? QUESTION_DIALOG_WIDE : "max-w-lg"}
      resizeKey={variables.length > 1 ? "preset-choices" : undefined}
      chatFloatingPanel={chatFloatingPanel}
      closeDisabled={updateMetadata.isPending}
      footer={
        variables.length > 0 ? (
          <>
            <button
              onClick={handleConfirm}
              disabled={!allSelected || updateMetadata.isPending}
              className={SHEET_BUTTON_PRIMARY}
            >
              {updateMetadata.isPending
                ? localizeUi("chat.settings.inlineEditor.saving")
                : localizeUi("ui.presets.choiceselectionmodal.confirmChoices")}
            </button>
            <button
              onClick={() => (onConfirm ? onConfirm(baseSelections) : onClose())}
              disabled={updateMetadata.isPending}
              className={SHEET_BUTTON_QUIET}
            >
              {localizeUi("onboarding.actions.skip")}
            </button>
          </>
        ) : undefined
      }
    >
      {variables.length === 0 ? (
        isLoading ? (
          <div className="flex items-center justify-center p-8">
            <Spinner size="lg" className="text-[var(--primary)]" />
          </div>
        ) : null
      ) : (
        <fieldset
          ref={fieldsRef}
          disabled={updateMetadata.isPending}
          data-question-columns={columns ? "" : undefined}
          className="min-w-0 space-y-4 p-4"
        >
          <p className="text-xs text-[var(--muted-foreground)]">
            {localizeUi("ui.presets.choiceselectionmodal.thisPresetHasConfigurableVariablesSelectOptionSFor")}
          </p>

          <div data-question-grid="" className="flex flex-col gap-4">
            {variables.map((v) => {
              return (
                <div key={v.id} className="rounded-xl border border-[var(--border)] bg-[var(--secondary)] p-3">
                  <h4 className="mb-1 text-xs font-semibold text-[var(--foreground)]">{v.question}</h4>
                  <div className="mb-2 flex items-center gap-2">
                    <p className="text-[0.625rem] text-[var(--muted-foreground)]">
                      {localizeUi("ui.presets.choiceselectionmodal.variable")}{" "}
                      <code className="text-[var(--foreground)]">{`{{${v.variableName}}}`}</code>
                    </p>
                    {v.options.length === 1 && !v.multiSelect && (
                      <span className="flex items-center gap-0.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[0.5625rem] font-medium text-[var(--foreground)]">
                        {localizeUi("ui.presets.choiceselectionmodal.booleanToggle")}
                      </span>
                    )}
                    {(v.multiSelect || v.randomPick) && (
                      <span className="flex items-center gap-0.5 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[0.5625rem] font-medium text-[var(--foreground)]">
                        {v.randomPick ? (
                          <>
                            <Shuffle size="0.5625rem" /> {localizeUi("ui.presets.choiceselectionmodal.randomPick")}
                          </>
                        ) : (
                          <>
                            <ListChecks size="0.5625rem" /> {localizeUi("ui.presets.choiceselectionmodal.multiSelect")}
                          </>
                        )}
                      </span>
                    )}
                  </div>
                  <ChoiceOptionsField
                    variable={v}
                    selection={selections[v.variableName]}
                    optionKey={(opt) => opt.value}
                    onChange={(next) => setOverrides((prev) => ({ ...prev, [v.variableName]: next }))}
                    ariaLabel={v.question}
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-1.5 text-[0.6875rem] text-[var(--muted-foreground)]">
              <SettingsSwitch
                ariaLabel={
                  saveAsDefault
                    ? localizeUi("ui.presets.choiceselectionmodal.doNotSaveChoicesAsDefault")
                    : localizeUi("ui.presets.choiceselectionmodal.saveChoicesAsDefault")
                }
                checked={saveAsDefault}
                onChange={setSaveAsDefault}
                className="p-0 hover:bg-transparent"
              />
              <Save size="0.75rem" />
              {localizeUi("ui.presets.choiceselectionmodal.saveAsDefault")}
            </div>
          </div>
        </fieldset>
      )}
    </Modal>
  );
}
