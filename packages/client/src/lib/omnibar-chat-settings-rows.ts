/**
 * Ctrl+K's "This chat's settings" group: while a chat is open, the same catalog as Chat settings' Find a setting
 * answers from the sections that chat's mode showed last time. Enter opens Chat settings and lands on the setting.
 */
import { IS_LITE_BUILD } from "./build-flags";
import {
  readStoredKnownChatSettingsSections,
  searchChatSettings,
  type ChatSettingsMode,
} from "../features/chat-settings/chat-settings-find-catalog";
import type { OmnibarTranslate } from "./omnibar-entity-rows";
import type { OmnibarResult } from "./omnibar-search";

const MAX_ROWS = 5;
const CHAT_SETTINGS_ROW_SCORE = 120;
// Optional: regressions run this file outside Vite, where import.meta.env is not set.
const LITE = IS_LITE_BUILD;
/** Sections Ctrl+K already offers as chat tools ("Advanced Parameters", "Memory Recall"). */
const SECTIONS_WITH_OWN_ROW = ["advanced-parameters", "memory-recall"];
const MODES: readonly ChatSettingsMode[] = ["conversation", "roleplay", "game"];

export function buildOmnibarChatSettingsResults({
  query,
  activeChat,
  t,
}: {
  query: string;
  activeChat: { id: string; mode?: string } | null | undefined;
  t: OmnibarTranslate;
}): OmnibarResult[] {
  const trimmed = query.trim();
  if (!activeChat || trimmed.length < 2) return [];
  const mode = MODES.find((entry) => entry === activeChat.mode);
  if (!mode) return [];
  const sections = readStoredKnownChatSettingsSections()[mode] ?? [];
  if (sections.length === 0) return [];
  const localize = (key: string) => t(key, key);
  return searchChatSettings(trimmed, sections, localize, { mode, lite: LITE })
    .filter(
      (result) =>
        result.setting ||
        !SECTIONS_WITH_OWN_ROW.some((id) => result.sectionId === id || result.sectionId.endsWith(`-${id}`)),
    )
    .slice(0, MAX_ROWS)
    .map((result, index) => {
      const where = result.path.length > 0 ? result.path.join(" › ") : t("chat.settings.find.section", "Section");
      return {
        id: `chat-setting:${mode}:${result.key}`,
        title: result.label,
        description: result.setting?.shownBy
          ? t("chat.settings.find.shownWhen", "{{where}} · shows when {{switch}} is on", {
              where,
              switch: result.setting.shownBy,
            })
          : where,
        category: "settings",
        group: "chat-settings",
        score: CHAT_SETTINGS_ROW_SCORE - index,
        matchKind: "literal",
        kind: "action",
        icon: "settings",
        action: { kind: "open-chat-setting", chatId: activeChat.id, mode, result },
      } satisfies OmnibarResult;
    });
}
