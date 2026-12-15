import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Film, RotateCcw, Save, Trash2 } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import {
  DEFAULT_SCENE_SUMMARY_PROMPT,
  SCENE_SUMMARY_MAX_WORDS,
  type SceneSummaryPromptSettings,
} from "@marinara-engine/shared";
import { Modal } from "../ui/Modal";
import { Select } from "../ui/Select";
import { MacroTextarea } from "../ui/MacroTextarea";
import { DraftNumberInput } from "../ui/DraftNumberInput";
import { SHEET_BUTTON_PRIMARY, SHEET_BUTTON_QUIET } from "../ui/neutral-surface-styles";
import { AgentSettingsActionButton } from "./AgentSettingsControls";
import { showConfirmDialog, showPromptDialog } from "../../lib/app-dialogs";
import { toastError } from "../../lib/error-text";
import { generateClientId } from "../../lib/utils";
import {
  sceneSummaryPromptKeys,
  useSceneSummaryPromptSettings,
  useUpdateSceneSummaryPromptSettings,
} from "../../hooks/use-chat-summary-prompts";

/** The Select value for the built-in default, which the settings store as no template. */
const BUILT_IN_DEFAULT = "__builtin-default__";

/** The window End Scene opens: which Scene Summary prompt and word limit to use, then End Scene (#10854). */
export function EndSceneDialog({
  open,
  ending,
  onClose,
  onEnd,
}: {
  open: boolean;
  ending: boolean;
  onClose: () => void;
  onEnd: () => Promise<void>;
}) {
  const { t: localizeUi } = useUiTranslation();
  const qc = useQueryClient();
  const { data: settings } = useSceneSummaryPromptSettings();
  const update = useUpdateSceneSummaryPromptSettings();
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  // Whether the last save to finish failed, so End Scene does not write the summary on settings the screen does not
  // show. A later save that succeeds, such as End Scene's retry of the same edit, clears it.
  const saveFailed = useRef(false);
  // Unsaved edits to the selected template; null shows its saved text.
  const [draft, setDraft] = useState<string | null>(null);
  // Bumped when a Maximum words save fails, so the field shows the saved number again.
  const [maxWordsField, setMaxWordsField] = useState(0);
  const activeTemplate = settings?.templates.find((template) => template.id === settings.activeTemplateId) ?? null;
  const prompt = draft ?? activeTemplate?.prompt ?? DEFAULT_SCENE_SUMMARY_PROMPT;
  const disabled = !settings || ending;

  // Saves run one at a time, each on what the one before it saved, so End Scene can wait for all of them.
  const save = (change: (current: SceneSummaryPromptSettings) => SceneSummaryPromptSettings) => {
    const saved = saveQueue.current.then(async () => {
      const current = qc.getQueryData<SceneSummaryPromptSettings>(sceneSummaryPromptKeys.settings);
      if (!current) return false;
      try {
        await update.mutateAsync(change(current));
        saveFailed.current = false;
        return true;
      } catch (error) {
        saveFailed.current = true;
        toastError(error, localizeUi("chat.sceneSummary.saveFailed"));
        return false;
      }
    });
    saveQueue.current = saved.then(() => undefined);
    return saved;
  };

  const commitDraft = () => {
    const edited = draft;
    if (edited === null || !activeTemplate) return;
    // An empty template would not be kept, so clearing the field puts its saved text back.
    if (!edited.trim() || edited.trim() === activeTemplate.prompt) {
      setDraft(null);
      return;
    }
    const id = activeTemplate.id;
    const text = edited.trim();
    void save((current) => ({
      ...current,
      templates: current.templates.map((template) => (template.id === id ? { ...template, prompt: text } : template)),
    })).then((saved) => {
      // A failed save keeps the edit on screen; a saved one shows the saved text unless more was typed since.
      if (saved) setDraft((latest) => (latest === edited ? null : latest));
    });
  };

  const saveAsTemplate = async () => {
    const name = (
      await showPromptDialog({
        title: localizeUi("chat.sceneSummary.saveAsTemplate"),
        message: localizeUi("chat.sceneSummary.templateNameMessage"),
        defaultValue: localizeUi("chat.sceneSummary.templateDefaultName", {
          number: (settings?.templates.length ?? 0) + 1,
        }),
        confirmLabel: localizeUi("chat.sceneSummary.saveAsTemplate"),
      })
    )
      ?.trim()
      .slice(0, 80);
    if (!name) return;
    // A field cleared before clicking here copies the saved text, as leaving it would.
    const text = prompt.trim() || activeTemplate?.prompt || DEFAULT_SCENE_SUMMARY_PROMPT;
    const template = { id: generateClientId(), name, prompt: text };
    const edited = draft;
    const saved = await save((current) => ({
      ...current,
      templates: [...current.templates, template],
      activeTemplateId: template.id,
    }));
    // The new template shows its saved text; a failed save keeps the typed text on screen.
    if (saved) setDraft((latest) => (latest === edited ? null : latest));
  };

  const deleteTemplate = async () => {
    if (!activeTemplate) return;
    const confirmed = await showConfirmDialog({
      title: localizeUi("chat.sceneSummary.deleteTemplate"),
      message: localizeUi("chat.sceneSummary.deleteTemplateConfirmation", { name: activeTemplate.name }),
      confirmLabel: localizeUi("chat.sceneSummary.deleteTemplate"),
      tone: "destructive",
    });
    if (!confirmed) return;
    const id = activeTemplate.id;
    setDraft(null);
    await save((current) => ({
      ...current,
      templates: current.templates.filter((template) => template.id !== id),
      activeTemplateId: null,
    }));
  };

  const restoreDefaults = () => {
    setDraft(null);
    void save((current) => ({ ...current, activeTemplateId: null, maxWords: SCENE_SUMMARY_MAX_WORDS.DEFAULT }));
  };

  const end = async () => {
    // An edit still on screen saves first, retrying one that failed before. The summary waits for every save, and if
    // the last one failed, the window stays open with the edit on screen.
    saveFailed.current = false;
    commitDraft();
    await saveQueue.current;
    if (saveFailed.current) return;
    await onEnd();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={localizeUi("ui.chat.endscenebar.endScene")}
      width="max-w-lg"
      closeDisabled={ending}
      closeButtonClassName="max-sm:hidden"
      chatFloatingPanel
      footer={
        <>
          <button type="button" onClick={() => void end()} disabled={ending} className={SHEET_BUTTON_PRIMARY}>
            <Film size="0.875rem" />
            {ending ? localizeUi("ui.noodle.stageprofileform.saving") : localizeUi("ui.chat.endscenebar.endScene")}
          </button>
          <button type="button" onClick={onClose} disabled={ending} className={SHEET_BUTTON_QUIET}>
            {localizeUi("chat.delete.dialog.cancel")}
          </button>
        </>
      }
    >
      <div className="space-y-3 text-xs text-[var(--foreground)]">
        <p className="text-[var(--muted-foreground)]">{localizeUi("chat.sceneSummary.description")}</p>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{localizeUi("chat.sceneSummary.prompt")}</span>
            <Select
              label={localizeUi("chat.sceneSummary.template")}
              value={activeTemplate?.id ?? BUILT_IN_DEFAULT}
              options={[
                { value: BUILT_IN_DEFAULT, label: localizeUi("ui.chat.summarypopover.builtInDefault") },
                ...(settings?.templates ?? []).map((template) => ({ value: template.id, label: template.name })),
              ]}
              onChange={(next) => {
                setDraft(null);
                void save((current) => ({ ...current, activeTemplateId: next === BUILT_IN_DEFAULT ? null : next }));
              }}
              disabled={disabled}
              className="min-w-0 max-w-[55%] rounded-lg bg-[var(--secondary)] px-2 py-1 text-[0.6875rem] font-medium ring-1 ring-[var(--border)]"
            />
          </div>
          <MacroTextarea
            value={prompt}
            onChange={setDraft}
            onBlur={commitDraft}
            onExpandedClose={commitDraft}
            readOnly={disabled || !activeTemplate}
            showMacroReference={false}
            showTokenCount
            rows={7}
            title={localizeUi("chat.sceneSummary.prompt")}
            ariaLabel={localizeUi("chat.sceneSummary.prompt")}
            className="mari-editor-field w-full px-3 py-1.5 font-mono text-xs leading-relaxed read-only:opacity-70"
            spellCheck={false}
          />
          <p className="text-[0.6875rem] leading-snug text-[var(--muted-foreground)]">
            {activeTemplate
              ? localizeUi("chat.sceneSummary.promptHelp")
              : localizeUi("chat.sceneSummary.builtInDefaultHelp")}
          </p>
          <div className="flex flex-wrap items-center gap-1">
            <AgentSettingsActionButton onClick={() => void saveAsTemplate()} disabled={disabled}>
              <Save size="0.625rem" />
              {localizeUi("chat.sceneSummary.saveAsTemplate")}
            </AgentSettingsActionButton>
            {activeTemplate && (
              <AgentSettingsActionButton onClick={() => void deleteTemplate()} disabled={disabled} variant="danger">
                <Trash2 size="0.625rem" />
                {localizeUi("chat.sceneSummary.deleteTemplate")}
              </AgentSettingsActionButton>
            )}
            <AgentSettingsActionButton onClick={restoreDefaults} disabled={disabled}>
              <RotateCcw size="0.625rem" />
              {localizeUi("chat.sceneSummary.restoreDefaults")}
            </AgentSettingsActionButton>
          </div>
        </div>
        <label className="flex items-center justify-between gap-2">
          <span className="font-semibold">{localizeUi("chat.sceneSummary.maxWords")}</span>
          <DraftNumberInput
            key={maxWordsField}
            value={settings?.maxWords ?? SCENE_SUMMARY_MAX_WORDS.DEFAULT}
            min={SCENE_SUMMARY_MAX_WORDS.MIN}
            max={SCENE_SUMMARY_MAX_WORDS.MAX}
            onCommit={(maxWords) => {
              if (maxWords === settings?.maxWords) return;
              void save((current) => ({ ...current, maxWords })).then((saved) => {
                if (!saved) setMaxWordsField((field) => field + 1);
              });
            }}
            disabled={disabled}
            ariaLabel={localizeUi("chat.sceneSummary.maxWords")}
            className="mari-editor-field w-24 px-2 py-1 text-xs"
          />
        </label>
      </div>
    </Modal>
  );
}
