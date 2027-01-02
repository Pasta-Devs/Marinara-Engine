// The data folder's layout (#10605): every sub-folder the server keeps in the data folder (DATA_DIR), named once,
// and which of them a backup copies. A native build supplies the same names and maps them to wherever the platform
// keeps its files. The caller passes the data folder, so a path is built when and from what it was before.
import { join } from "node:path";

/** Copied whole by every backup, in this order. Paths are relative to the data folder and use "/". */
const BACKED_UP_FOLDERS = {
  storage: "storage",
  avatars: "avatars",
  sprites: "sprites",
  avatarModels: "avatar-models",
  backgrounds: "backgrounds",
  gallery: "gallery",
  gameSceneVideos: "game-scene-videos",
  conversationCallCharacterVideos: "conversation-call-character-videos",
  fonts: "fonts",
  knowledgeSources: "knowledge-sources",
  gameAssets: "game-assets",
  customEmojis: "custom-emojis",
  customStickers: "custom-stickers",
  notificationSounds: "notification-sounds",
  lorebookImages: "lorebooks/images",
  promptImages: "prompts/images",
  agentImages: "agents/images",
  connectionImages: "connections/images",
  longTermMemory: "long-term-memory",
  // One folder per package, named for its id: the files a package keeps through api.files (Capability API 1.866).
  packageData: "package-data",
} as const;

/** The other folders. One inside a backed-up folder (avatars/npc) goes into a backup with it. */
const OTHER_FOLDERS = {
  agents: "agents",
  npcAvatars: "avatars/npc",
  globalGallery: "gallery/global",
  backgroundThumbnails: "backgrounds-thumbs",
  backgroundRemover: "background-remover",
  backups: "backups",
  capabilityPackages: "capability-packages",
  capabilityRuntimeSnapshots: "capability-runtime-snapshots",
  claudeSubscriptionScratch: "claude-subscription-scratch",
  diagnostics: "diagnostics",
  docPacks: "doc-packs",
  grokCliPrompts: "grok-cli-prompts",
  mariWorkspace: ".mari-workspace",
  models: "models",
  sidecarRuntime: "sidecar-runtime",
  decisionRuntime: "sidecar-runtime/decision",
  toapisTasks: "toapis-tasks",
  uiPacks: "ui-packs",
} as const;

/** Every data folder by name, as a path relative to the data folder with "/" between its parts. */
export const DATA_FOLDERS = { ...BACKED_UP_FOLDERS, ...OTHER_FOLDERS } as const;

export type DataFolder = keyof typeof DATA_FOLDERS;

/** The folders a backup copies, in the order it copies them. */
export const BACKUP_FOLDERS: readonly string[] = Object.values(BACKED_UP_FOLDERS);

const WRITER_LEASE_FOLDER = /^\.writer-lease(?:\.(?:stale|released)-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})?$/u;

/**
 * Whether an entry directly in the storage folder is the store's writer lease or a leftover of one: writer-lease.ts
 * renames a lease before it deletes it, and a process killed in between leaves the renamed folder (#11486). It says
 * which process held the store, so no backup takes it.
 */
export const isWriterLeaseFolder = (name: string) => WRITER_LEASE_FOLDER.test(name);

/** `folder` inside the data folder `root`, with `parts` below it. Joins the same parts `join` was given before. */
export function dataPath(root: string, folder: DataFolder, ...parts: string[]): string {
  return join(root, ...DATA_FOLDERS[folder].split("/"), ...parts);
}
