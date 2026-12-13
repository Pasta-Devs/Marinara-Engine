// The Music DJ's music folder on the device: the audio files in a folder the user chose, found by walking it.
// services/agents/agent-executor.ts lists them for the agent.
import { existsSync, readdirSync, statSync, type Dirent } from "node:fs";
import { basename, extname, join, relative, resolve } from "node:path";
import { logger } from "../lib/logger.js";

const LOCAL_MUSIC_PATH_PREFIX = "local-music:";
const LOCAL_MUSIC_AUDIO_EXTENSIONS = new Set([".mp3", ".ogg", ".wav", ".flac", ".m4a", ".aac", ".webm"]);

function encodeLocalMusicPath(path: string): string {
  return Buffer.from(path, "utf8").toString("base64url");
}

export function normalizeExternalMusicFolder(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return resolve(trimmed);
}

export interface LocalMusicTrack {
  path: string;
  /** The file name without its extension. */
  name: string;
  tags: string;
}

export function collectExternalLocalMusicTracks(root: string, maxTracks = 120): LocalMusicTrack[] {
  const tracks: LocalMusicTrack[] = [];
  if (!existsSync(root)) return tracks;
  try {
    if (!statSync(root).isDirectory()) return tracks;
  } catch (error) {
    logger.debug(error, "[music-dj] Could not inspect custom music folder");
    return tracks;
  }

  const walk = (dir: string) => {
    if (tracks.length >= maxTracks) return;
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      logger.debug(error, "[music-dj] Could not read custom music folder");
      return;
    }

    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (tracks.length >= maxTracks || entry.name.startsWith(".")) continue;
      const entryPath = join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        walk(entryPath);
        continue;
      }
      if (!entry.isFile() || !LOCAL_MUSIC_AUDIO_EXTENSIONS.has(extname(entry.name).toLowerCase())) continue;
      const relativePath = relative(root, entryPath);
      tracks.push({
        path: `${LOCAL_MUSIC_PATH_PREFIX}${encodeLocalMusicPath(entryPath)}`,
        name: basename(entry.name, extname(entry.name)),
        tags: relativePath.split(/[\\/]/).slice(0, -1).filter(Boolean).join(", "),
      });
    }
  };

  walk(root);
  return tracks;
}
