// ──────────────────────────────────────────────
// UI overhaul: which Settings tab holds which section
//
// Kept apart from the Settings page so navigation (omnibar, Mari, links) can
// pick the right tab without loading the page.
// ──────────────────────────────────────────────
import { SETTINGS_SECTIONS, type SettingsSectionId } from "@marinara-engine/shared";
import { hasSetting } from "../../lib/settings-registry";
import type { OverhaulSettingsTab } from "../../stores/overhaul.store";

type OverhaulSettingsTabEntry = {
  id: OverhaulSettingsTab;
  label: string;
  blurb: string;
  sections: SettingsSectionId[];
};

const ALL_TABS: OverhaulSettingsTabEntry[] = [
  {
    id: "general",
    label: "General",
    blurb: "Language, Home widgets, confirmations, extras, Professor Mari and notifications",
    sections: ["application", "home", "confirmations-help", "extras", "omnibar", "notifications"],
  },
  {
    id: "chatting",
    label: "Chatting",
    blurb: "Replies, the message box, editing and swipes, thinking, formatting and message info",
    sections: [
      "responses",
      "input-editing",
      "editing-swipes",
      "thinking",
      "text-rules",
      "message-tools",
      "message-buttons",
    ],
  },
  {
    id: "shortcuts",
    label: "Shortcuts",
    blurb: "Keyboard shortcuts and touch gestures",
    sections: ["keyboard-shortcuts", "touch-gestures"],
  },
  {
    id: "appearance",
    label: "Appearance",
    blurb: "Theme, fonts, text colors, layout, effects, backgrounds and CSS themes",
    sections: [
      "app-style",
      "theme-library",
      "text-scale",
      "accessibility",
      "text-colors",
      "layout",
      "motion-backgrounds",
      "chat-backgrounds",
      "chat-widgets",
    ],
  },
  {
    id: "conversation",
    label: "Conversation",
    blurb: "How Conversation chats look, and the schedules and time zone characters follow",
    sections: ["chat-display", "conversation-schedules", "conversation-theme"],
  },
  {
    id: "roleplay",
    label: "Roleplay",
    blurb: "The Tracker panel, Roleplay messages, avatars and Visual Novel",
    sections: ["roleplay-tracker", "roleplay-messages", "roleplay-avatars", "visual-novel"],
  },
  {
    id: "game",
    label: "Game",
    blurb: "Game Mode text, art and assets",
    sections: ["game-playback", "game-presentation", "game-assets"],
  },
  {
    id: "media",
    label: "Media",
    blurb: "Image and video generation",
    sections: ["overall-generations", "image-generation", "video-generation", "prompt-overrides"],
  },
  {
    id: "data",
    label: "Data",
    blurb: "Imports, backups, chat exports, storage and deleting data",
    sections: [
      "sillytavern-import",
      "backup-export",
      "profile-marinara",
      "recently-deleted",
      "chat-exports",
      "storage-optimization",
      "danger-zone",
    ],
  },
  {
    id: "advanced",
    label: "Advanced",
    blurb: "Updates, server, requests, lorebooks, security, multiplayer and troubleshooting",
    sections: [
      "app-engine",
      "updates",
      "server",
      "background-requests",
      "custom-script-tools",
      "request-timeouts",
      "parameters",
      "features",
      "admin-access",
      "access-status",
      "multiplayer",
      "source-mode",
      "support-diagnostics",
    ],
  },
];

/** Without the sections this device does not have: some are only in the phone apps, others need a computer. */
export const OVERHAUL_SETTINGS_TABS: OverhaulSettingsTabEntry[] = ALL_TABS.map((tab) => ({
  ...tab,
  sections: tab.sections.filter(hasSetting),
}));

/**
 * A tablet without a keyboard: no Shortcuts tab (there are no keys to look up, and the nine other tabs then fit one
 * row; owner's call Nov 29). Its Touch gestures go to the end of General instead.
 */
export const OVERHAUL_SETTINGS_TABS_NO_KEYBOARD: OverhaulSettingsTabEntry[] = OVERHAUL_SETTINGS_TABS.filter(
  (tab) => tab.id !== "shortcuts",
).map((tab) => (tab.id === "general" ? { ...tab, sections: [...tab.sections, "touch-gestures"] } : tab));

/**
 * A phone or tablet with a keyboard: Touch gestures stay at the end of General, as without one, and the Shortcuts tab
 * holds only the keys, named for them (QC panel 8, V-35: Touch gestures had two or three homes on touch screens).
 */
export const OVERHAUL_SETTINGS_TABS_TOUCH_KEYBOARD: OverhaulSettingsTabEntry[] = OVERHAUL_SETTINGS_TABS.map((tab) =>
  tab.id === "general"
    ? { ...tab, sections: [...tab.sections, "touch-gestures"] }
    : tab.id === "shortcuts"
      ? { ...tab, label: "Keyboard shortcuts", sections: ["keyboard-shortcuts"] }
      : tab,
);

/** The tabs a Settings page shows: computers keep the Shortcuts tab; touch screens keep Touch gestures in General. */
export function overhaulSettingsTabsFor(touchScreen: boolean, hasKeyboard: boolean): OverhaulSettingsTabEntry[] {
  if (!touchScreen) return OVERHAUL_SETTINGS_TABS;
  return hasKeyboard ? OVERHAUL_SETTINGS_TABS_TOUCH_KEYBOARD : OVERHAUL_SETTINGS_TABS_NO_KEYBOARD;
}

/**
 * What Settings search looks through: the tabs shown, then any section only a hidden tab holds (Keyboard shortcuts on
 * a tablet without a keyboard), which still opens on its own tab's page.
 */
export function overhaulSettingsSearchTabs(shown: readonly OverhaulSettingsTabEntry[]): OverhaulSettingsTabEntry[] {
  if (shown === OVERHAUL_SETTINGS_TABS) return OVERHAUL_SETTINGS_TABS;
  const covered = new Set(shown.flatMap((tab) => tab.sections));
  const hidden = OVERHAUL_SETTINGS_TABS.filter((tab) => !shown.some((item) => item.id === tab.id))
    .map((tab) => ({ ...tab, sections: tab.sections.filter((id) => !covered.has(id)) }))
    .filter((tab) => tab.sections.length);
  return [...shown, ...hidden];
}

/** The new layout's tab for a settings section, or null when the section lives on another page. */
export function overhaulSettingsTabFor(sectionId: string | null | undefined): OverhaulSettingsTab | null {
  if (!sectionId) return null;
  return OVERHAUL_SETTINGS_TABS.find((tab) => tab.sections.includes(sectionId as SettingsSectionId))?.id ?? null;
}

/** The new layout's tab for a classic Settings tab: the one holding that tab's first section. */
export function overhaulSettingsTabForClassicTab(tab: string): OverhaulSettingsTab | null {
  for (const section of SETTINGS_SECTIONS) {
    if (section.tab !== tab) continue;
    const found = overhaulSettingsTabFor(section.id);
    if (found) return found;
  }
  return null;
}

/** The new layout's tab label for a settings section ("Chatting" for Message buttons), or null. */
export function overhaulSettingsTabLabelFor(sectionId: string | null | undefined): string | null {
  const id = overhaulSettingsTabFor(sectionId);
  return id ? (OVERHAUL_SETTINGS_TABS.find((tab) => tab.id === id)?.label ?? null) : null;
}

/**
 * A jump to a setting lands on its section's title when the setting still shows whole below it, or sits in the top
 * third of the view: `below` is how far the setting starts under the title, `room` the height left under the tab strip.
 */
export function jumpLandsOnSection(below: number, height: number, room: number): boolean {
  return below + height <= room - 24 || below < room / 3;
}
