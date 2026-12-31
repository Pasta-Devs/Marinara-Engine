import { professorMariSeenRunSettingsKey, type ChatMode, type TTSSource } from "@marinara-engine/shared";

// Query key tables for data that has no hook module of its own, or whose owner is a component or a heavy hook. They
// live in this light module so any file can read or refresh them without loading the owner.

export const accessKeys = {
  status: ["access-status"] as const,
  refusals: ["access-refusals"] as const,
  setupCode: ["access-setup-code"] as const,
  sessions: ["access-sessions"] as const,
};

export const appUpdateKeys = {
  channel: ["update-channel"] as const,
  check: (channel: string) => ["update-check", channel] as const,
};

export const backgroundKeys = {
  all: ["backgrounds"] as const,
  folders: ["background-folders"] as const,
};

export const backupKeys = {
  all: ["backups"] as const,
  automatic: () => [...backupKeys.all, "automatic"] as const,
  importProfileUndo: () => [...backupKeys.all, "import-profile-undo"] as const,
  exportProfile: () => [...backupKeys.all, "export-profile"] as const,
};

/**
 * The character and persona galleries. `characterKeys` points at these, and use-gallery.ts refreshes them from here
 * without importing use-characters.ts, which would pull the whole client into the e2e type check.
 */
export const cardGalleryKeys = {
  characterRoot: ["characters", "gallery"] as const,
  character: (id: string) => [...cardGalleryKeys.characterRoot, id] as const,
  /** Every character's pictures labeled "background" (the background library's All characters). */
  characterBackgrounds: ["characters", "gallery-backgrounds"] as const,
  personaRoot: ["persona-gallery"] as const,
  persona: (id: string) => [...cardGalleryKeys.personaRoot, id] as const,
};

export const chatWindowDefaultKeys = {
  mode: (mode: ChatMode) => ["chat-window-default", mode] as const,
};

export const conversationCallKeys = {
  status: (chatId: string) => ["conversation-calls", "status", chatId] as const,
};

export const customFontKeys = {
  all: ["custom-fonts"] as const,
};

/** Game art and map packs, under the "game" root of `gameKeys`. */
export const gamePackKeys = {
  creatures: ["game", "creature-pack"] as const,
  board: (pack: string, environment: string) => ["game", "board-art", pack, environment] as const,
  art: (kind: string, pack?: string) =>
    pack ? (["game", "art-pack", kind, pack] as const) : (["game", "art-pack", kind] as const),
  iconLibrary: ["game", "art-pack", "icons", "library"] as const,
  map: (packageId: string | null) => ["game", "map-pack", packageId] as const,
};

export const generationStatusKeys = {
  chat: (chatId: string) => ["generation-status", chatId] as const,
};

export const healthKeys = {
  all: ["health"] as const,
};

export const homeBrowserKeys = {
  customWidgets: ["home-custom-widgets"] as const,
  agentWidget: (agentId: string, widgetId: string) => ["agent-home-widget", agentId, widgetId] as const,
  noodleRefreshIndicator: (version: string) => ["home-browser", "noodle-refresh-indicator", version] as const,
};

export const phoneSwitchKeys = {
  all: ["phone-switches"] as const,
};

export const sourceModeKeys = {
  state: ["source-mode"] as const,
};

export const desktopChannelKeys = {
  state: ["desktop-channel"] as const,
};

export const appChannelKeys = {
  state: ["app-channel"] as const,
};

export const professorMariKeys = {
  docs: ["professor-mari", "docs"] as const,
  /** Settings' support snapshot. Its own entry, apart from `professorMariWorkspaceStatusKeys.all`'s polling. */
  settingsStatus: ["professor-mari", "workspace-status"] as const,
  imageAsset: (assetId: string | null) => ["mari-image-asset", assetId] as const,
  seenRun: (chatId: string) => ["app-settings", professorMariSeenRunSettingsKey(chatId)] as const,
};

export const spotifyKeys = {
  status: ["spotify", "status"] as const,
  player: ["spotify", "player"] as const,
  devices: ["spotify", "devices"] as const,
  playlists: (limit: number) => ["spotify", "playlists", limit] as const,
};

export const ttsKeys = {
  config: ["tts", "config"] as const,
  voicesRoot: ["tts", "voices"] as const,
  modelsRoot: ["tts", "models"] as const,
  // The Audio connection ID keeps two connections on the same adapter and address apart.
  voices: (source: TTSSource, baseUrl: string, connectionId: string) =>
    [...ttsKeys.voicesRoot, source, baseUrl, connectionId] as const,
  models: (source: TTSSource, baseUrl: string, connectionId: string) =>
    [...ttsKeys.modelsRoot, source, baseUrl, connectionId] as const,
  sourceVoices: (connectionId: string) => [...ttsKeys.voicesRoot, "by-connection", connectionId] as const,
  reachable: (source: string, baseUrl: string) => ["tts", "reachable", source, baseUrl] as const,
};
