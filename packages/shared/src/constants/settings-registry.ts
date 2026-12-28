/**
 * The single source of truth for settings navigation: every tab and section
 * the Settings panel exposes. Lives in `shared` (not just the client) so the
 * server can also point at a real setting label, e.g. for Professor Mari's
 * quick-answer docs grounding, without duplicating this list.
 *
 * Adding a setting: add it here and every surface that reads this finds it.
 */
export type SettingsTabId = "general" | "appearance" | "generations" | "addons" | "import" | "advanced";

export type SettingsSectionId =
  | "application"
  | "home"
  | "omnibar"
  | "notifications"
  | "responses"
  | "input-editing"
  | "text-rules"
  | "game-playback"
  | "overall-generations"
  | "image-generation"
  | "style-profiles"
  | "image-canvases"
  | "video-generation"
  | "game-assets"
  | "app-style"
  | "text-scale"
  | "accessibility"
  | "chat-display"
  | "roleplay-tracker"
  | "roleplay-messages"
  | "game-presentation"
  | "motion-backgrounds"
  | "conversation-theme"
  | "conversation-schedules"
  | "chat-backgrounds"
  | "prompt-overrides"
  | "personal-extensions"
  | "theme-library"
  | "profile-marinara"
  | "sillytavern-import"
  /** In the phone apps alone, so not in the lists below: the client adds them there (its lib/settings-registry.ts). */
  | "app-engine"
  | "background-requests"
  | "custom-script-tools"
  /** In the installed desktop app's own window alone, and added by the client the same way. */
  | "source-mode"
  | "access-status"
  | "admin-access"
  | "multiplayer"
  | "features"
  | "updates"
  | "support-diagnostics"
  | "request-timeouts"
  | "parameters"
  | "message-tools"
  | "message-buttons"
  | "keyboard-shortcuts"
  | "touch-gestures"
  | "backup-export"
  | "recently-deleted"
  | "storage-optimization"
  | "danger-zone"
  | "confirmations-help"
  | "extras"
  | "editing-swipes"
  | "thinking"
  | "text-colors"
  | "layout"
  | "chat-widgets"
  | "roleplay-avatars"
  | "visual-novel"
  | "chat-exports"
  | "server";

export type SettingsSectionMeta = {
  id: SettingsSectionId;
  tab: SettingsTabId;
  label: string;
  description: string;
  descriptionKey?: string;
  aliases: string[];
};

/**
 * Tab-level destinations. `SettingsPanel`'s own `TABS` owns the icon and the
 * i18n keys for rendering; this owns the id, the search copy and the aliases.
 * The panel pins its ids to this union with `satisfies`, so the two cannot
 * drift apart on ids.
 */
export const SETTINGS_TABS: readonly {
  id: SettingsTabId;
  label: string;
  description: string;
  aliases: readonly string[];
}[] = [
  {
    id: "general",
    label: "General",
    description: "Language, responses, input, notifications, and playback.",
    aliases: ["general", "application", "notifications", "responses", "input", "editing"],
  },
  {
    id: "appearance",
    label: "Appearance",
    description: "Theme, chat display, art, motion, and backgrounds.",
    aliases: ["appearance", "style", "display", "font", "background"],
  },
  {
    id: "generations",
    label: "Generations",
    description: "Image, video, asset, and prompt defaults.",
    aliases: ["generation", "image", "video", "assets", "prompts"],
  },
  {
    id: "addons",
    label: "Addons",
    description: "Personal extensions and custom themes.",
    aliases: ["addons", "extensions", "custom css", "themes"],
  },
  {
    id: "import",
    label: "Imports",
    description: "Profiles, assets, and data transfer.",
    aliases: ["import", "restore", "profile", "transfer"],
  },
  {
    id: "advanced",
    label: "Advanced",
    // Not "backups": they are under Data in the new layout, and the search led there (QC panel 8, p8-07).
    description: "Updates, server, requests, lorebooks, security, multiplayer and troubleshooting",
    aliases: ["advanced", "admin", "debug", "diagnostics"],
  },
];

export const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: "application",
    tab: "general",
    label: "Language",
    description: "The app's language and the documentation's language.",
    aliases: ["language", "delete", "confirm", "music", "achievements", "app"],
  },
  {
    // New layout: which widgets show on Home (the classic layout keeps Home's Widgets window).
    id: "home",
    tab: "general",
    label: "Home",
    description: "Which widgets show on Home.",
    aliases: ["home", "widgets", "home widgets", "dashboard", "clock", "calendar"],
  },
  {
    // Q2: lives in the omnibar's own settings view, not in this panel. General shows one row
    // that opens it, and every jump to this section or its controls opens the omnibar instead.
    // The new layout keeps these rows in Settings › General itself; the omnibar's gear goes there.
    id: "omnibar",
    tab: "general",
    label: "Professor Mari",
    description: "Search, quick answers, Professor Mari and her appearance. Opens in Search.",
    aliases: ["omnibar", "search", "command palette", "ctrl k", "quick answers", "professor mari", "mari", "mini mari"],
  },
  {
    id: "notifications",
    tab: "general",
    label: "Notifications",
    description: "Notification sounds and background notifications by mode.",
    aliases: ["notifications", "sound", "ping", "browser", "background replies", "conversation", "roleplay", "game"],
  },
  {
    id: "responses",
    tab: "general",
    label: "Responses",
    description: "How replies arrive, save, and paginate.",
    aliases: ["streaming", "speed", "messages", "pagination", "trim", "model endings"],
  },
  {
    id: "input-editing",
    tab: "general",
    label: "Message box",
    description: "Sending messages, quick replies and the microphone.",
    aliases: [
      "enter",
      "send",
      "microphone",
      "speech",
      "swipe",
      "reroll",
      "double click",
      "arrow up",
      "quick replies",
      "post only",
      "guide reply",
      "impersonate",
    ],
  },
  {
    id: "text-rules",
    tab: "general",
    label: "Text formatting",
    description: "Formatting applied to chat text.",
    aliases: ["quotes", "bold", "dialogue", "latex", "symbols", "typographic"],
  },
  {
    id: "game-playback",
    tab: "general",
    label: "Game text",
    description: "How Game Mode text appears, plays and moves on.",
    aliases: ["game", "text speed", "auto play", "middle mouse", "navigation", "vn"],
  },
  {
    id: "overall-generations",
    tab: "generations",
    label: "Generation defaults",
    description: "Behaviour shared by image and video generation.",
    aliases: ["media", "image", "video", "queue", "prompt review", "generation"],
  },
  {
    id: "image-generation",
    tab: "generations",
    label: "Image generation",
    description: "Image canvas defaults and style profiles.",
    aliases: ["image", "background", "portrait", "selfie", "style profiles"],
  },
  {
    id: "video-generation",
    tab: "generations",
    label: "Video generation",
    description: "Video duration, clip behavior, and reusable video settings.",
    aliases: ["video", "clip", "duration", "conversation call", "animated", "scene"],
  },
  {
    id: "game-assets",
    tab: "import",
    label: "Game assets",
    description: "Asset folders for music, ambience, sprites, and backgrounds.",
    aliases: ["assets", "music", "ambient", "sfx", "sprites", "backgrounds", "folder"],
  },
  {
    id: "app-style",
    tab: "appearance",
    label: "Theme",
    description: "Visual style, color scheme, and background and accent colors.",
    aliases: ["theme", "accent", "rgb", "cursor", "background", "style", "color scheme"],
  },
  {
    id: "text-scale",
    tab: "appearance",
    label: "Fonts & text size",
    description: "Font, display size and chat font size.",
    aliases: [
      "font",
      "google fonts",
      "display size",
      "chat font",
      "text",
      "stroke",
      "outline",
      "chrome text",
      "legibility",
    ],
  },
  {
    id: "accessibility",
    tab: "appearance",
    label: "Accessibility",
    description: "Line and letter spacing, focus rings, high contrast and a colour-blind-safe palette.",
    aliases: [
      "a11y",
      "accessibility",
      "dyslexia",
      "spacing",
      "line height",
      "letter spacing",
      "focus",
      "keyboard",
      "high contrast",
      "contrast",
      "colour blind",
      "color blind",
      "deuteranopia",
      "protanopia",
      "low vision",
    ],
  },
  {
    id: "chat-display",
    tab: "appearance",
    label: "Conversation layout",
    description: "Rows or bubbles, avatar shape, and profile pictures on phones.",
    aliases: [
      "chat",
      "conversation",
      "messages",
      "timestamps",
      "token",
      "model",
      "grouping",
      "avatar",
      "profile pictures",
      "pfp",
      "phone",
    ],
  },
  {
    id: "conversation-schedules",
    tab: "appearance",
    label: "Schedules & time zone",
    description: "The time zone every character's schedule follows, and the Character schedules page.",
    aliases: ["schedule", "schedules", "time zone", "timezone", "availability", "autonomous", "calendar", "routine"],
  },
  {
    id: "roleplay-tracker",
    tab: "appearance",
    label: "Tracker panel",
    description: "Roleplay HUD tracker panel, card layout, and tracker portrait behavior.",
    aliases: ["roleplay", "tracker", "hud", "cards", "thoughts", "temperature", "portrait"],
  },
  {
    id: "roleplay-messages",
    tab: "appearance",
    label: "Roleplay messages",
    description: "Chat position and width, message opacity and stretching.",
    aliases: ["roleplay", "avatar", "sprite", "message", "bubble", "opacity", "portrait"],
  },
  {
    id: "game-presentation",
    tab: "appearance",
    label: "Game art",
    description: "Portrait and sprite size in Game Mode.",
    aliases: ["game", "vn", "dialogue", "portrait", "sprite", "full body", "presentation"],
  },
  {
    id: "motion-backgrounds",
    tab: "appearance",
    label: "Effects",
    description: "Weather and animation effects.",
    aliases: ["motion", "weather", "effects", "atmosphere", "rain", "snow", "fog", "roleplay"],
  },
  {
    id: "conversation-theme",
    tab: "appearance",
    label: "Conversation background",
    description: "Background gradient for Conversation chats, per color scheme.",
    aliases: ["conversation", "gradient", "theme", "dark", "light"],
  },
  {
    id: "chat-backgrounds",
    tab: "appearance",
    label: "Backgrounds",
    description: "Chat background images, blur, and default roleplay background.",
    aliases: ["background", "blur", "scene", "image", "roleplay background", "chat background"],
  },
  {
    id: "prompt-overrides",
    tab: "generations",
    label: "Prompt overrides",
    description: "Reusable image and video prompt templates.",
    aliases: ["prompt", "template", "override", "video prompt", "image prompt"],
  },
  {
    id: "personal-extensions",
    tab: "addons",
    label: "Personal Extensions",
    description: "Sandboxed extension drafts authored by Professor Mari.",
    aliases: ["extensions", "addons", "local code", "browser", "server", "professor mari"],
  },
  {
    id: "theme-library",
    tab: "addons",
    label: "CSS themes",
    description: "Synced themes and custom theme CSS.",
    aliases: ["themes", "custom css", "css", "library", "export theme"],
  },
  {
    id: "profile-marinara",
    tab: "import",
    // The Import profile button inside Backup & restore: named as it reads there (QC panel 5 p6-24).
    label: "Import profile",
    description: "Restore a full backup ZIP or a profile JSON file, in Backup & restore.",
    aliases: ["profile", "import", "restore", "marinara", "json", "zip", "backup", "backup & restore"],
  },
  {
    id: "sillytavern-import",
    tab: "import",
    label: "SillyTavern import",
    description: "Bring over characters, chats, presets, and lorebooks.",
    aliases: ["sillytavern", "st", "character", "chat", "preset", "lorebook", "import"],
  },
  {
    id: "access-status",
    tab: "advanced",
    label: "Access",
    description: "Who can open Marinara without a password.",
    aliases: ["password", "login", "remote", "network", "security", "exposed", "phone", "tablet", "qr code", "address"],
  },
  {
    id: "admin-access",
    tab: "advanced",
    label: "Security",
    description: "Admin secret, what may be imported, and images from other websites.",
    aliases: ["admin", "secret", "access", "authorization"],
  },
  {
    id: "multiplayer",
    tab: "advanced",
    label: "Multiplayer",
    description: "Optional shared roleplay, conversation and game sessions.",
    aliases: ["party", "host", "join", "players", "invite", "shared", "online"],
  },
  {
    id: "features",
    tab: "advanced",
    label: "Lorebooks",
    description: "Optional lorebook behaviours, off by default.",
    aliases: ["features", "switches", "optional", "lorebook groups"],
  },
  {
    id: "updates",
    tab: "advanced",
    label: "Updates",
    description: "Version and update controls.",
    aliases: ["update", "version", "refresh", "release", "privacy policy"],
  },
  {
    id: "support-diagnostics",
    tab: "advanced",
    label: "Troubleshooting",
    description: "Debug mode, the console, and diagnostics for a support request.",
    aliases: ["support", "diagnostics", "system info", "gpu", "model", "ticket", "bug report"],
  },
  {
    id: "request-timeouts",
    tab: "advanced",
    label: "Timeouts & retries",
    description: "How long to wait for slow backends, and whether to retry failed calls.",
    aliases: ["timeout", "slow", "koboldcpp", "images", "video", "seconds", "backend", "retry", "weighted shuffle"],
  },
  {
    id: "parameters",
    tab: "advanced",
    label: "Custom request parameters",
    description: "Reusable numeric controls for provider-specific request fields.",
    aliases: ["custom parameters", "generation", "provider", "min p", "min_p"],
  },
  {
    id: "message-tools",
    tab: "advanced",
    label: "Message info",
    description: "What each message shows: time, model, tokens and numbers.",
    aliases: ["messages", "tools", "repair", "cleanup"],
  },
  {
    id: "message-buttons",
    tab: "advanced",
    label: "Message buttons",
    description: "Which buttons sit on each message, and which wait in the ⋯ menu.",
    aliases: ["buttons", "actions", "regenerate", "swipe", "speak", "menu", "three dots", "hover", "toolbar"],
  },
  {
    // New layout: the shortcut list as a Settings page (the classic layout keeps the "?" window).
    id: "keyboard-shortcuts",
    tab: "general",
    label: "Keyboard shortcuts",
    description: "Every keyboard shortcut: Search, Back and Forward, tabs, the message box and editors.",
    aliases: ["shortcuts", "hotkeys", "keybindings", "keys", "keyboard", "back", "forward", "tabs"],
  },
  {
    id: "touch-gestures",
    tab: "general",
    label: "Touch gestures",
    description: "Swipes and pulls on phones and tablets, and the switch for them.",
    aliases: ["gestures", "swipe", "pull", "touch", "edge swipe", "refresh", "back"],
  },
  {
    id: "backup-export",
    tab: "advanced",
    label: "Backup & restore",
    description: "Automatic and manual backups, profile export and restore.",
    aliases: ["backup", "export", "download", "automatic", "scheduled"],
  },
  {
    // Its own section in Data since QC panel 8, V-89 (it hid inside Backup & restore).
    id: "recently-deleted",
    tab: "advanced",
    label: "Recently deleted",
    description: "Chats, characters, personas, lorebooks and presets you delete wait here for 30 days.",
    aliases: [
      "recently deleted",
      "recover",
      "restore",
      "undelete",
      "trash",
      "bin",
      "deleted chats",
      "deleted messages",
    ],
  },
  {
    id: "storage-optimization",
    tab: "advanced",
    label: "Storage cleanup",
    description: "Find and remove abandoned avatar files.",
    aliases: ["storage", "avatar", "cleanup", "optimize", "orphan", "abandoned"],
  },
  {
    id: "danger-zone",
    tab: "advanced",
    label: "Delete data",
    description: "Permanently clear selected kinds of data. Professor Mari is always kept.",
    aliases: ["danger", "reset", "delete", "clear", "expunge", "destructive"],
  },
  {
    id: "confirmations-help",
    tab: "general",
    label: "Confirmations & help",
    description: "Delete confirmations and the chat Help button.",
    aliases: ["confirm", "delete", "help button"],
  },
  {
    id: "extras",
    tab: "general",
    label: "Extras",
    description: "Achievements, seasonal themes and the music player.",
    aliases: ["achievements", "seasonal", "music"],
  },
  {
    id: "editing-swipes",
    tab: "general",
    label: "Editing & swipes",
    description: "Editing messages, swiping between replies and the swipe menu.",
    aliases: ["edit", "swipe", "reroll", "double click", "arrow up", "swipe menu"],
  },
  {
    id: "thinking",
    tab: "general",
    label: "Thinking",
    description: "How the AI's reasoning shows in Roleplay messages.",
    aliases: ["thinking", "reasoning", "thoughts"],
  },
  {
    id: "text-colors",
    tab: "appearance",
    label: "Text colors",
    description: "Chat text, dialogue and chrome text colors, and text outline.",
    aliases: ["text color", "dialogue color", "outline", "stroke"],
  },
  {
    id: "layout",
    tab: "appearance",
    label: "Layout",
    description: "Sidebar width and the Android status bar.",
    aliases: ["sidebar", "width", "android", "status bar"],
  },
  {
    id: "chat-widgets",
    tab: "appearance",
    label: "Chat buttons & windows",
    description: "The look of the chat's movable buttons, windows and sections.",
    aliases: ["widget", "chat buttons", "windows", "shape"],
  },
  {
    id: "roleplay-avatars",
    tab: "appearance",
    label: "Avatars",
    description: "How portraits sit beside Roleplay messages, and their size.",
    aliases: ["avatar", "portrait", "narrator", "sprite"],
  },
  {
    id: "visual-novel",
    tab: "appearance",
    label: "Visual Novel",
    description: "Visual Novel display, auto-play and art size for Roleplay.",
    aliases: ["vn", "visual novel", "auto play"],
  },
  {
    id: "chat-exports",
    tab: "advanced",
    label: "Chat exports",
    description: "What goes into exported chats.",
    aliases: ["export", "reasoning", "private notes"],
  },
  {
    id: "server",
    tab: "advanced",
    label: "Server",
    description: "Restart Marinara's server.",
    aliases: ["restart", "server", "reboot"],
  },
] as const;

// Keyed by plain string: lookups come from persisted UI state and omnibar rows,
// which are only strings until this map validates them.
export const SETTINGS_SECTION_BY_ID = new Map<string, SettingsSectionMeta>(
  SETTINGS_SECTIONS.map((section) => [section.id, section]),
);
