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
  | "chat-display"
  | "roleplay-tracker"
  | "roleplay-messages"
  | "game-presentation"
  | "motion-backgrounds"
  | "conversation-theme"
  | "chat-backgrounds"
  | "prompt-overrides"
  | "personal-extensions"
  | "extension-history"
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
  | "backup-export"
  | "storage-optimization"
  | "danger-zone";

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
    aliases: ["appearance", "style", "display", "font", "background", "themes", "custom css"],
  },
  {
    id: "generations",
    label: "Images & Video",
    description: "Image, video, asset, and prompt defaults.",
    aliases: ["generations", "generation", "image", "video", "assets", "prompts"],
  },
  {
    id: "addons",
    label: "Addons",
    description: "Personal and external extensions.",
    aliases: ["addons", "extensions"],
  },
  {
    id: "import",
    label: "Data",
    description: "Import, export, backups, storage, and game assets.",
    aliases: ["data", "imports", "import", "export", "restore", "profile", "transfer", "backup", "storage"],
  },
  {
    id: "advanced",
    label: "Advanced",
    description: "Updates, diagnostics, and tools.",
    aliases: ["advanced", "admin", "debug", "diagnostics"],
  },
];

export const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  {
    id: "application",
    tab: "general",
    label: "App Behavior",
    description: "Language, safety confirmations, achievements, music, and playful extras.",
    aliases: ["language", "delete", "confirm", "music", "achievements", "app"],
  },
  {
    // Shared by General and the settings view opened directly from Search or Mari.
    id: "omnibar",
    tab: "general",
    label: "Search and Professor Mari",
    description: "Search, quick answers, Professor Mari and her appearance.",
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
    label: "Input & Editing",
    description: "Message input behavior and fast edit controls.",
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
    id: "overall-generations",
    tab: "generations",
    label: "Overall Generations",
    description: "Shared behavior for image and video generation requests.",
    aliases: ["media", "image", "image generation", "video", "queue", "prompt review", "generation", "gallery"],
  },
  {
    id: "style-profiles",
    tab: "generations",
    label: "Style Profiles",
    description: "Reusable looks and tags for generated images.",
    aliases: ["image", "image generation", "art style", "positive tags", "negative tags", "prompt preview"],
  },
  {
    id: "image-canvases",
    tab: "generations",
    label: "Canvases",
    description: "Default sizes for generated images.",
    aliases: ["image", "image generation", "size", "resolution", "background", "portrait", "selfie", "illustration"],
  },
  {
    id: "video-generation",
    tab: "generations",
    label: "Video Generation",
    description: "Video duration, clip behavior, and reusable video settings.",
    aliases: ["video", "clip", "duration", "conversation call", "animated", "scene"],
  },
  {
    id: "backup-export",
    tab: "import",
    label: "Backup & Restore",
    description: "Download backups, export profiles, or restore Marinara data.",
    aliases: [
      "backup & export",
      "profile & marinara",
      "download backup",
      "export profile",
      "import profile",
      "archive",
      "automatic",
      "scheduled",
      "json",
      "zip",
    ],
  },
  {
    id: "game-assets",
    tab: "import",
    label: "Game Assets",
    description: "Asset folders for music, ambience, sprites, and backgrounds.",
    aliases: ["assets", "music", "ambient", "sfx", "sprites", "backgrounds", "folder"],
  },
  {
    id: "app-style",
    tab: "appearance",
    label: "App Style",
    description: "Theme family, color scheme, accent, and app chrome controls.",
    aliases: ["theme", "accent", "rgb", "cursor", "background", "style", "color scheme"],
  },
  {
    id: "theme-library",
    tab: "appearance",
    label: "Theme Library",
    description: "Synced themes and custom theme CSS.",
    aliases: ["themes", "custom css", "css", "library", "export theme"],
  },
  {
    id: "text-scale",
    tab: "appearance",
    label: "Text & Scale",
    description: "Fonts, display size, chat text colors, and legibility controls.",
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
      "text rules",
      "quotes",
      "bold",
      "latex",
      "symbols",
    ],
  },
  {
    id: "roleplay-tracker",
    tab: "appearance",
    label: "Tracker Panel",
    description: "Roleplay HUD tracker panel, card layout, and tracker portrait behavior.",
    aliases: ["roleplay", "tracker", "hud", "cards", "thoughts", "temperature", "portrait"],
  },
  {
    id: "chat-display",
    tab: "appearance",
    label: "Conversation Presentation",
    description: "Conversation layout, avatars, swipe controls, and backgrounds.",
    aliases: ["Conversation Display", "chat", "conversation", "messages", "timestamps", "token", "model", "grouping"],
  },
  {
    id: "roleplay-messages",
    tab: "appearance",
    label: "Roleplay Presentation",
    description: "Classic and Visual Novel display, avatars, sprites, and message opacity.",
    aliases: ["roleplay", "avatar", "sprite", "message", "bubble", "opacity", "portrait"],
  },
  {
    id: "game-presentation",
    tab: "appearance",
    label: "Game Presentation",
    description: "Game VN art scale and dialogue display.",
    aliases: [
      "game",
      "vn",
      "dialogue",
      "portrait",
      "sprite",
      "full body",
      "presentation",
      "playback",
      "auto play",
      "text speed",
    ],
  },
  {
    id: "motion-backgrounds",
    tab: "appearance",
    label: "Atmosphere",
    description: "Roleplay weather and atmospheric effects.",
    aliases: ["motion", "weather", "effects", "atmosphere", "rain", "snow", "fog", "roleplay"],
  },
  {
    id: "chat-backgrounds",
    tab: "appearance",
    label: "Backgrounds",
    description: "Chat background images, blur, chat list backgrounds, and the default Roleplay background.",
    aliases: ["background", "blur", "scene", "image", "roleplay background", "chat background"],
  },
  {
    id: "prompt-overrides",
    tab: "generations",
    label: "Prompt Overrides",
    description: "Reusable image and video prompt templates.",
    aliases: ["prompt", "template", "override", "video prompt", "image prompt"],
  },
  {
    id: "extension-history",
    tab: "addons",
    label: "Revision history",
    description: "Saved extension revisions and retention.",
    descriptionKey: "settings.sections.extensionHistory.searchDescription",
    aliases: ["extension", "history", "revisions", "retention", "prune"],
  },
  {
    id: "personal-extensions",
    tab: "addons",
    label: "Personal Extensions",
    description: "Sandboxed extension drafts authored by Professor Mari.",
    aliases: ["extensions", "addons", "local code", "browser", "server", "professor mari"],
  },
  {
    id: "sillytavern-import",
    tab: "import",
    label: "SillyTavern Import",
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
    id: "multiplayer",
    tab: "advanced",
    label: "Multiplayer",
    description: "Optional shared roleplay, conversation and game sessions.",
    aliases: ["party", "host", "join", "players", "invite", "shared", "online"],
  },
  {
    id: "features",
    tab: "advanced",
    label: "Features",
    description: "Optional server behaviours, all off by default.",
    aliases: ["features", "switches", "optional", "provider retry", "lorebook groups"],
  },
  {
    id: "updates",
    tab: "advanced",
    label: "Server & Updates",
    description: "Admin access, server restart, updates, and browser refresh.",
    descriptionKey: "settings.sections.updates.searchDescription",
    aliases: [
      "updates",
      "admin access",
      "admin secret",
      "restart server",
      "refresh app",
      "version",
      "release",
      "privacy policy",
    ],
  },
  {
    id: "support-diagnostics",
    tab: "advanced",
    label: "Debug & Support",
    description: "Open the server console, log model requests, time interactions, or copy support diagnostics.",
    descriptionKey: "settings.sections.diagnostics.searchDescription",
    aliases: ["support diagnostics", "debugging", "console", "logs", "system info", "gpu", "ticket", "bug report"],
  },
  {
    id: "request-timeouts",
    tab: "advanced",
    label: "Request timeouts",
    description: "Adjust how long text, agents and media wait for a slow backend.",
    aliases: ["timeout", "slow", "koboldcpp", "images", "video", "seconds", "backend"],
  },
  {
    id: "parameters",
    tab: "advanced",
    label: "Model Request Parameters",
    description: "Reusable numeric controls for provider-specific request fields.",
    aliases: [
      "parameters",
      "custom parameters",
      "generation",
      "provider",
      "api parameters",
      "connection parameters",
      "min p",
      "min_p",
    ],
  },
  {
    id: "message-tools",
    tab: "advanced",
    label: "Message Tools",
    description: "Message maintenance and repair utilities.",
    aliases: ["messages", "tools", "repair", "cleanup"],
  },
  {
    id: "storage-optimization",
    tab: "import",
    label: "Storage Optimization",
    description: "Find and remove abandoned avatar files.",
    aliases: ["storage", "avatar", "cleanup", "optimize", "orphan", "abandoned"],
  },
  {
    id: "danger-zone",
    tab: "advanced",
    label: "Danger Zone",
    description: "Destructive reset and expunge actions.",
    aliases: ["danger", "reset", "delete", "clear", "expunge", "destructive"],
  },
] as const;

// Keyed by plain string: lookups come from persisted UI state and omnibar rows,
// which are only strings until this map validates them.
export const SETTINGS_SECTION_BY_ID = new Map<string, SettingsSectionMeta>(
  SETTINGS_SECTIONS.map((section) => [section.id, section]),
);

// Older navigation requests still land on the topic that owns these controls.
SETTINGS_SECTION_BY_ID.set("text-rules", SETTINGS_SECTION_BY_ID.get("text-scale")!);
SETTINGS_SECTION_BY_ID.set("game-playback", SETTINGS_SECTION_BY_ID.get("game-presentation")!);
SETTINGS_SECTION_BY_ID.set("profile-marinara", SETTINGS_SECTION_BY_ID.get("backup-export")!);
SETTINGS_SECTION_BY_ID.set("conversation-theme", SETTINGS_SECTION_BY_ID.get("chat-display")!);
SETTINGS_SECTION_BY_ID.set("image-generation", SETTINGS_SECTION_BY_ID.get("style-profiles")!);
SETTINGS_SECTION_BY_ID.set("admin-access", SETTINGS_SECTION_BY_ID.get("updates")!);
