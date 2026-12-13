// Generated clips on disk, in a folder per chat under game-scene-videos. services/video/video-generation.ts checks the
// bytes and saves them.
import { mkdir, unlink } from "node:fs/promises";
import { join } from "node:path";
import { DATA_DIR } from "../utils/data-dir.js";
import { assertInsideDir, resolveInside } from "../utils/security.js";
import { dataPath } from "./data-layout.js";

const GAME_SCENE_VIDEOS_DIR = dataPath(DATA_DIR, "gameSceneVideos");

/** Creates the chat's clip folder and returns where a clip named `filename` is saved in it. */
export async function gameSceneVideoSavePath(chatId: string, filename: string): Promise<string> {
  const dir = resolveInside(GAME_SCENE_VIDEOS_DIR, chatId);
  await mkdir(dir, { recursive: true });
  return assertInsideDir(GAME_SCENE_VIDEOS_DIR, join(dir, filename));
}

export async function removeSavedVideoFromDisk(filePath: string): Promise<void> {
  const fullPath = resolveInside(GAME_SCENE_VIDEOS_DIR, filePath);
  await unlink(fullPath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
  });
}
