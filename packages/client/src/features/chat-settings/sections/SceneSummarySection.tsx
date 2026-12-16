import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Film, RotateCcw, Save, Trash2 } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { ChatSettingsSection } from "../ChatSettingsSection";
import {
  CHAT_SUMMARY_PROMPT_MAX_LENGTH,
  DEFAULT_SCENE_SUMMARY_PROMPT,
  SCENE_SUMMARY_MAX_WORDS,
  type SceneSummaryPromptSettings,
} from "@marinara-engine/shared";
import { Select } from "../../../components/ui/Select";
import { MacroTextarea } from "../../../components/ui/MacroTextarea";
import { DraftNumberInput } from "../../../components/ui/DraftNumberInput";
import { AgentSettingsActionButton } from "../../../components/chat/AgentSettingsControls";
import { showConfirmDialog, showPromptDialog } from "../../../lib/app-dialogs";
import { toastError } from "../../../lib/error-text";
import { generateClientId } from "../../../lib/utils";
import {
  sceneSummaryPromptKeys,
  useSceneSummaryPromptSettings,
  useUpdateSceneSummaryPromptSettings,
} from "../../../hooks/use-chat-summary-prompts";

/** The Select value for the built-in default, which the settings store as no template. */
const BUILT_IN_DEFAULT = "__builtin-default__";

// Saves run one at a time across every open copy of the section, so End Scene can wait for all of them.
let sceneSummarySaveQueue: Promise<void> = Promise.resolve();
// Whether the last save to finish failed, so End Scene does not write the summary on settings the screen does not show.
let sceneSummarySaveFailed = false;
// Commits whatever is still being typed in the section, set while it is on screen.
let commitOpenDraft: (() => void) | null = null;

/**
 * End Scene waits here first: an edit still in the field saves, then every queued save lands. Returns false when the
 * last save failed, so the scene does not end on settings the screen does not show.
 */
export async function settleSceneSummarySettings(): Promise<boolean> {
  sceneSummarySaveFailed = false;
  commitOpenDraft?.();
  await sceneSummarySaveQueue;
  return !sceneSummarySaveFailed;
}

/**
 * Chat settings section for scene chats: which Scene Summary prompt and word limit End Scene uses (#10854). Staging
 * opened these in a window from End Scene; the overhaul keeps settings out of pop-up windows, so they live here and End
 * Scene asks inline.
 */
export function SceneSummarySection({ style }: { style?: CSSProperties }) {
  const { t: localizeUi } = useUiTranslation();
  const qc = useQueryClient();
  const { data: settings, refetch, isError } = useSceneSummaryPromptSettings();
  const update = useUpdateSceneSummaryPromptSettings();
  // Unsaved edits, kept with their template so they show and save only with it, even when another device selects a
  // different one; null shows the saved text.
  const [draft, setDraft] = useState<{ id: string; text: string } | null>(null);
  // Bumped when a Maximum words save fails, so the field shows the saved number again.
  const [maxWordsField, setMaxWordsField] = useState(0);
  // Saves still on their way that change the selected template: the text stays locked until they land, so typing meant
  // for one template cannot be saved into another.
  const [switching, setSwitching] = useState(0);
  // The settings are read again each time the section mounts, since another device may have changed them.
  const [refreshing, setRefreshing] = useState(false);
  const activeTemplate = settings?.templates.find((template) => template.id === settings.activeTemplateId) ?? null;
  const draftText = draft && draft.id === activeTemplate?.id ? draft.text : null;
  const prompt = draftText ?? activeTemplate?.prompt ?? DEFAULT_SCENE_SUMMARY_PROMPT;
  const disabled = !settings || refreshing;

  useEffect(() => {
    setRefreshing(true);
    // Queued behind the saves, so an older read cannot replace a newer save.
    sceneSummarySaveQueue = sceneSummarySaveQueue.then(async () => {
      await refetch();
      setRefreshing(false);
    });
  }, [refetch]);

  // Saves run one at a time, each on what the one before it saved, so End Scene can wait for all of them.
  const save = (change: (current: SceneSummaryPromptSettings) => SceneSummaryPromptSettings) => {
    const saved = sceneSummarySaveQueue.then(async () => {
      const current = qc.getQueryData<SceneSummaryPromptSettings>(sceneSummaryPromptKeys.settings);
      if (!current) return false;
      const next = change(current);
      // Compared here, against what the saves before it left, so a change back to the saved value still counts.
      if (next === current) return true;
      try {
        await update.mutateAsync(next);
        sceneSummarySaveFailed = false;
        return true;
      } catch (error) {
        sceneSummarySaveFailed = true;
        toastError(error, localizeUi("chat.sceneSummary.saveFailed"));
        return false;
      }
    });
    sceneSummarySaveQueue = saved.then(() => undefined);
    return saved;
  };

  const commitDraft = () => {
    const edited = draft;
    if (edited === null || edited.id !== activeTemplate?.id) return;
    // An empty template would not be kept, so clearing the field puts its saved text back.
    if (!edited.text.trim()) {
      setDraft(null);
      return;
    }
    const { id } = edited;
    const text = edited.text.trim();
    void save((current) =>
      current.templates.some((template) => template.id === id && template.prompt !== text)
        ? {
            ...current,
            templates: current.templates.map((template) =>
              template.id === id ? { ...template, prompt: text } : template,
            ),
          }
        : current,
    ).then((saved) => {
      // A failed save keeps the edit on screen; a saved one shows the saved text unless more was typed since.
      if (saved) setDraft((latest) => (latest === edited ? null : latest));
    });
  };

  const switchTemplate = (change: (current: SceneSummaryPromptSettings) => SceneSummaryPromptSettings) => {
    setSwitching((count) => count + 1);
    return save(change).finally(() => setSwitching((count) => count - 1));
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
    const saved = await switchTemplate((current) => ({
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
    const deleted = await switchTemplate((current) => ({
      ...current,
      templates: current.templates.filter((template) => template.id !== id),
      activeTemplateId: null,
    }));
    // Only the deleted template's edit goes; another template's failed edit stays with it.
    if (deleted) setDraft((latest) => (latest?.id === id ? null : latest));
  };

  const restoreDefaults = () => {
    void switchTemplate((current) => ({
      ...current,
      activeTemplateId: null,
      maxWords: SCENE_SUMMARY_MAX_WORDS.DEFAULT,
    }));
  };

  // End Scene commits the edit still in the field, so it is never left out of the summary.
  const commitRef = useRef(commitDraft);
  commitRef.current = commitDraft;
  useEffect(() => {
    const commit = () => commitRef.current();
    commitOpenDraft = commit;
    return () => {
      if (commitOpenDraft === commit) commitOpenDraft = null;
    };
  }, []);

  return (
    <ChatSettingsSection
      id="scene-summary"
      style={style}
      label={localizeUi("chat.sceneSummary.prompt")}
      icon={<Film size="0.875rem" />}
      help={localizeUi("chat.sceneSummary.description")}
    >
      <div className="space-y-3 text-xs text-[var(--foreground)]">
        {!settings && isError && (
          <div
            role="alert"
            className="flex items-center justify-between gap-2 text-[var(--marinara-app-accent-static)]"
          >
            <span>{localizeUi("chat.sceneSummary.loadFailed")}</span>
            <AgentSettingsActionButton onClick={() => void refetch()}>
              <RotateCcw size="0.625rem" />
              {localizeUi("chat.sceneSummary.retry")}
            </AgentSettingsActionButton>
          </div>
        )}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{localizeUi("chat.sceneSummary.template")}</span>
            <Select
              label={localizeUi("chat.sceneSummary.template")}
              value={activeTemplate?.id ?? BUILT_IN_DEFAULT}
              options={[
                { value: BUILT_IN_DEFAULT, label: localizeUi("ui.chat.summarypopover.builtInDefault") },
                ...(settings?.templates ?? []).map((template) => ({ value: template.id, label: template.name })),
              ]}
              // An edit whose save failed stays with its template and is back on screen when that template is picked again.
              onChange={(next) => {
                void switchTemplate((current) => ({
                  ...current,
                  activeTemplateId: next === BUILT_IN_DEFAULT ? null : next,
                }));
              }}
              disabled={disabled}
              className="min-w-0 max-w-[55%] rounded-lg bg-[var(--secondary)] px-2 py-1 text-[0.6875rem] font-medium ring-1 ring-[var(--border)]"
            />
          </div>
          <MacroTextarea
            // A new template remounts the field, closing an expanded editor still holding the old template's text.
            key={activeTemplate?.id ?? BUILT_IN_DEFAULT}
            value={prompt}
            // Text that matches what is shown is no edit: the expanded editor reports its text again as it closes.
            onChange={(text) => {
              if (activeTemplate && text !== prompt) setDraft({ id: activeTemplate.id, text });
            }}
            onBlur={commitDraft}
            onExpandedClose={commitDraft}
            readOnly={disabled || !activeTemplate || switching > 0}
            maxLength={CHAT_SUMMARY_PROMPT_MAX_LENGTH}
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
              void save((current) => (current.maxWords === maxWords ? current : { ...current, maxWords })).then(
                (saved) => {
                  if (!saved) setMaxWordsField((field) => field + 1);
                },
              );
            }}
            disabled={disabled}
            ariaLabel={localizeUi("chat.sceneSummary.maxWords")}
            className="mari-editor-field w-24 px-2 py-1 text-xs"
          />
        </label>
      </div>
    </ChatSettingsSection>
  );
}
