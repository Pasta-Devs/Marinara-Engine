import type { ReactNode } from "react";
import { AlertTriangle, ChevronDown, FileText, Layers, ListChecks } from "lucide-react";
import { useTranslation, useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";
import { useUIStore } from "../../../stores/ui.store";
import { ChatSettingsSection } from "../ChatSettingsSection";
import { PresetPickerField, type LibraryPreset } from "../../../components/ui/LibraryPickers";

type PromptPresetOption = LibraryPreset;

// The native select's look (mari-preset-native-select gives the chrome field colours), on the picker's trigger.
const PROMPT_PRESET_TRIGGER_CLASS =
  "mari-preset-native-select w-full min-w-0 rounded-lg bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--foreground)] outline-none ring-1 ring-transparent transition-shadow focus-visible:ring-[var(--primary)]/40";
const QUICK_PRESET_EDITOR_SECTION_ID = "prompt-preset-editor";
export const PRESET_STORY_CHOICES_SECTION_ID = "prompt-preset-story-choices";

interface PromptPresetSectionProps {
  promptPresetId: string | null;
  presets: PromptPresetOption[];
  /** The preset's story choices, answered inline (null when the preset asks none). */
  storyChoices: ReactNode;
  quickEditor: ReactNode;
  showLorebookMarkerWarning: boolean;
  /** The preset has no Chat History section, so the chat's messages are not sent. */
  showChatHistoryMarkerWarning?: boolean;
  onPromptPresetChange: (presetId: string | null) => void;
}

export function PromptPresetSection({
  promptPresetId,
  presets,
  storyChoices,
  quickEditor,
  showLorebookMarkerWarning,
  showChatHistoryMarkerWarning = false,
  onPromptPresetChange,
}: PromptPresetSectionProps) {
  const { t: localizeUi } = useUiTranslation();
  const { t } = useTranslation();
  const storyChoicesExpanded = useUIStore(
    (state) => state.chatSettingsExpandedSections[PRESET_STORY_CHOICES_SECTION_ID] ?? false,
  );
  const quickEditorExpanded = useUIStore(
    (state) => state.chatSettingsExpandedSections[QUICK_PRESET_EDITOR_SECTION_ID] ?? false,
  );
  const setSectionExpanded = useUIStore((state) => state.setChatSettingsSectionExpanded);

  return (
    <ChatSettingsSection
      id="prompt-preset"
      label={localizeUi("ui.chatSettings.conversationpromptsection.promptPreset")}
      icon={<FileText size="0.875rem" />}
      summary={presets.find((preset) => preset.id === promptPresetId)?.name}
      // With no preset chosen the page would hold the picker alone: it sits on the row instead.
      mobileInline={!promptPresetId && !showLorebookMarkerWarning && !showChatHistoryMarkerWarning}
      help={localizeUi("ui.chatSettings.promptpresetsection.presetsControlHowTheSystemPromptIsStructuredAnd")}
    >
      <PresetPickerField
        value={promptPresetId ?? ""}
        presets={presets}
        ariaLabel={localizeUi("ui.chatSettings.conversationpromptsection.promptPreset")}
        triggerClassName={PROMPT_PRESET_TRIGGER_CLASS}
        onChange={(value) => onPromptPresetChange(value || null)}
      />
      {showChatHistoryMarkerWarning && (
        <div
          role="note"
          data-chat-history-marker-warning
          className="mt-2 flex items-start gap-2 rounded-lg bg-amber-400/10 px-3 py-2 text-[0.6875rem] text-amber-700 dark:text-amber-200 ring-1 ring-amber-400/25"
        >
          <AlertTriangle size="0.75rem" className="mt-[0.125rem] shrink-0" />
          <span>{localizeUi("ui.chatSettings.promptpresetsection.noChatHistoryMarker")}</span>
        </div>
      )}
      {showLorebookMarkerWarning && (
        <div className="mt-2 flex items-start gap-2 rounded-lg bg-amber-400/10 px-3 py-2 text-[0.6875rem] text-amber-700 dark:text-amber-200 ring-1 ring-amber-400/25">
          <AlertTriangle size="0.75rem" className="mt-[0.125rem] shrink-0" />
          <span>
            {localizeUi("ui.chatSettings.promptpresetsection.thisPresetHasActiveLorebooksAvailableButNoLorebook")}
          </span>
        </div>
      )}
      {promptPresetId && storyChoices ? (
        // The preset's questions (role, rating, narration…) are chat settings, so they open here, not in a window.
        <div data-prompt-preset-story-choices className="mt-2 overflow-hidden rounded-lg border border-[var(--border)]">
          <button
            type="button"
            aria-expanded={storyChoicesExpanded}
            onClick={() => setSectionExpanded(PRESET_STORY_CHOICES_SECTION_ID, !storyChoicesExpanded)}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)]/40"
          >
            <ListChecks size="0.75rem" className="shrink-0 text-[var(--primary)]" />
            <span className="min-w-0 flex-1 truncate">{t("chat.settings.promptPreset.storyChoices.title")}</span>
            <ChevronDown
              aria-hidden
              size="0.75rem"
              className={cn(
                "shrink-0 text-[var(--muted-foreground)] transition-transform",
                storyChoicesExpanded && "rotate-180",
              )}
            />
          </button>
          {storyChoicesExpanded && <div className="border-t border-[var(--border)] p-2">{storyChoices}</div>}
        </div>
      ) : null}
      {promptPresetId && (
        <div
          data-prompt-preset-quick-editor-disclosure
          className="mt-2 overflow-hidden rounded-lg border border-[var(--border)]"
        >
          <button
            type="button"
            aria-expanded={quickEditorExpanded}
            onClick={() => setSectionExpanded(QUICK_PRESET_EDITOR_SECTION_ID, !quickEditorExpanded)}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--accent)]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--primary)]/40"
          >
            <Layers size="0.75rem" className="shrink-0 text-[var(--primary)]" />
            {/* One name in both states; the chevron and aria-expanded say whether it is open. */}
            <span className="min-w-0 flex-1 truncate">{t("chat.settings.promptPreset.quickEdit.show")}</span>
            <ChevronDown
              aria-hidden
              size="0.75rem"
              className={cn(
                "shrink-0 text-[var(--muted-foreground)] transition-transform",
                quickEditorExpanded && "rotate-180",
              )}
            />
          </button>
          {quickEditorExpanded && (
            <div data-prompt-preset-quick-editor-content className="border-t border-[var(--border)] p-2">
              <p className="mb-2 px-1 text-[0.625rem] leading-relaxed text-[var(--muted-foreground)]">
                {t("chat.settings.promptPreset.quickEdit.autoSave")}
              </p>
              {quickEditor}
            </div>
          )}
        </div>
      )}
    </ChatSettingsSection>
  );
}
