// Generated clips on disk (#10605): a folder per chat in the game-scene-videos media store.
// services/video/video-generation.ts checks the bytes before they are saved; the scene video routes serve them.
import { validateVideoAssetFile } from "../utils/media-file-security.js";
import { openMediaStore } from "./media-store.js";

const gameSceneVideos = openMediaStore("gameSceneVideos");

/** Saves a clip as `<chatId>/<filename>`, creating the chat's folder, and returns that path. */
export async function saveGameSceneVideo(chatId: string, filename: string, bytes: Uint8Array): Promise<string> {
  const path = `${chatId}/${filename}`;
  await gameSceneVideos.write(path, bytes);
  return path;
}

/** Deletes a saved clip by the path saveGameSceneVideo returned; a missing one is no error. */
export async function removeSavedVideoFromDisk(filePath: string): Promise<void> {
  gameSceneVideos.removeSync(filePath);
}

/** The chat's clip `filename`, checked as a video; null when there is none. The caller sends it and closes it. */
export function openGameSceneVideoFile(chatId: string, filename: string) {
  return validateVideoAssetFile(gameSceneVideos.pathOf(`${chatId}/${filename}`), filename);
}

/**
 * Deletes the chat's clip folder and everything in it. A folder that cannot be seen (missing or unreadable) is
 * skipped, as the existence check before it did; a failed removal throws.
 */
export async function removeChatGameSceneVideos(chatId: string): Promise<void> {
  if (gameSceneVideos.existsSync(chatId)) await gameSceneVideos.remove(chatId);
}
