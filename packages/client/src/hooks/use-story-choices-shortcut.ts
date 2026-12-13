// Alt+V (#10344): opens Chat settings at the prompt preset's Story choices, so reply length and the preset's other
// questions are one key away. The overhaul answers them inline under the preset picker (no window of their own); a
// person who wants them always in view pops out the Prompt preset section.
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { usePresetFull } from "./use-presets";
import { isPresetVariablesShortcut, shortcutKeyTypesText } from "../lib/keyboard-shortcuts";
import { isModalOverlayOpen } from "../lib/layer-stack";
import { useUIStore } from "../stores/ui.store";
import { isOverhaulMobile } from "../stores/overhaul.store";
import { jumpToChatSettings } from "../features/chat-settings/ChatSettingsFind";
import { PRESET_STORY_CHOICES_SECTION_ID } from "../features/chat-settings/sections/PromptPresetSection";

const PROMPT_PRESET_SECTION_ID = "prompt-preset";
const STORY_CHOICES_TITLE = "chat.settings.promptPreset.storyChoices.title";

export function useStoryChoicesShortcut(chat: { id: string; mode?: string | null; promptPresetId?: string | null } | null) {
  const { t } = useTranslation();
  const roleplay = chat?.mode === "roleplay";
  const presetId = roleplay ? (chat?.promptPresetId ?? null) : null;
  const { data: preset, isLoading } = usePresetFull(presetId);
  const hasChoices = (preset?.choiceBlocks?.length ?? 0) > 0;
  const chatId = roleplay ? (chat?.id ?? null) : null;
  // Still loading the preset: wait rather than say it has none.
  const known = !presetId || !isLoading;

  useEffect(() => {
    if (!chatId || !known) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || !isPresetVariablesShortcut(event)) return;
      if (shortcutKeyTypesText(event)) return;
      const ui = useUIStore.getState();
      if (ui.omnibarOpen || ui.modal || isModalOverlayOpen()) return;
      event.preventDefault();
      // No preset, or one that asks nothing: say so instead of doing nothing (QC panel 8, p7-11).
      if (!presetId || !hasChoices) {
        toast(t("chat.settings.promptPreset.storyChoices.none"), { id: "story-choices-none" });
        return;
      }
      ui.setChatSettingsSectionExpanded(PRESET_STORY_CHOICES_SECTION_ID, true);
      useUIStore.setState({
        chatSettingsRequest: {
          chatId,
          section: PROMPT_PRESET_SECTION_ID,
          mobileNav: isOverhaulMobile() ? { view: "page", page: PROMPT_PRESET_SECTION_ID, back: "all" } : undefined,
        },
      });
      const label = t(STORY_CHOICES_TITLE);
      requestAnimationFrame(() => {
        void jumpToChatSettings(
          { sectionId: PROMPT_PRESET_SECTION_ID, setting: { label, card: "story-choices" } },
          (key, options) => t(key, options ?? {}),
          { mode: "roleplay", opening: true },
        );
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chatId, hasChoices, known, presetId, t]);
}
