// The Music DJ's music folder on the device: the audio files in a folder the user chose, found by walking it.
// services/agents/agent-executor.ts lists them for the agent; the game-assets routes pick the folder and open a track.
import { execFile } from "node:child_process";
import { existsSync, readdirSync, statSync, type Dirent } from "node:fs";
import { open, stat, type FileHandle } from "node:fs/promises";
import { platform } from "node:os";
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

const PICK_FOLDER_TIMEOUT_MS = 60_000;

/** Asks for a music folder in the desktop's own folder picker; null when none was chosen in time. */
export function pickMusicFolder(): Promise<string | null> {
  return new Promise((resolve) => {
    let resolved = false;
    const done = (val: string | null) => {
      if (resolved) return;
      resolved = true;
      resolve(val);
    };

    const timer = setTimeout(() => done(null), PICK_FOLDER_TIMEOUT_MS);
    const cleanup = () => clearTimeout(timer);
    const os = platform();

    if (os === "darwin") {
      execFile(
        "osascript",
        ["-e", 'POSIX path of (choose folder with prompt "Select your music folder")'],
        (err, stdout) => {
          cleanup();
          if (err) return done(null);
          const p = stdout.trim().replace(/\/$/, "");
          done(p || null);
        },
      );
    } else if (os === "win32") {
      const ps = [
        "-STA",
        "-NoProfile",
        "-Command",
        `Add-Type -AssemblyName System.Windows.Forms;` +
          `$f = New-Object System.Windows.Forms.Form;` +
          `$f.TopMost = $true;` +
          `$f.WindowState = 'Minimized';` +
          `$f.ShowInTaskbar = $false;` +
          `$f.Show();` +
          `$f.Hide();` +
          `$d = New-Object System.Windows.Forms.FolderBrowserDialog;` +
          `$d.Description = 'Select your music folder';` +
          `if ($d.ShowDialog($f) -eq 'OK') { $d.SelectedPath } else { '' };` +
          `$f.Dispose()`,
      ];
      execFile("powershell.exe", ps, (err, stdout) => {
        cleanup();
        if (err) return done(null);
        const p = stdout.trim();
        done(p || null);
      });
    } else {
      execFile("zenity", ["--file-selection", "--directory", "--title=Select your music folder"], (err, stdout) => {
        if (!err && stdout.trim()) {
          cleanup();
          return done(stdout.trim());
        }
        execFile("kdialog", ["--getexistingdirectory", ".", "--title", "Select your music folder"], (err2, stdout2) => {
          cleanup();
          if (err2) return done(null);
          const p = stdout2.trim();
          done(p || null);
        });
      });
    }
  });
}

/**
 * Opens the music file at `canonicalPath`, bound to its check: a link swapped in after the check would make the open
 * follow it, so the opened file must still be the one `recheck` finds at a path inside the folders (same device and
 * inode) (#8915). Null when it cannot be opened or is no longer that file; a failure in `recheck` closes it and throws.
 * `size` and `mtimeMs` are the opened file's, from the stat that check compared.
 */
export async function openUnchangedMusicFile(
  canonicalPath: string,
  recheck: (path: string) => Promise<string | null>,
): Promise<{ handle: FileHandle; size: number; mtimeMs: number } | null> {
  let handle: FileHandle;
  try {
    handle = await open(canonicalPath, "r");
  } catch {
    return null;
  }
  let file: { size: number; mtimeMs: number } | null = null;
  try {
    // A failure reading the folders is a server error, as at the first check; only the filesystem answers 404.
    const recheckPath = await recheck(canonicalPath);
    try {
      const [opened, current] = await Promise.all([handle.stat(), recheckPath ? stat(recheckPath) : null]);
      if (current && opened.isFile() && current.dev === opened.dev && current.ino === opened.ino) file = opened;
    } catch {
      file = null;
    }
  } catch (err) {
    await handle.close().catch(() => undefined);
    logger.error(err, "Music file recheck failed");
    throw err;
  }
  if (!file) {
    await handle.close().catch(() => undefined);
    return null;
  }
  return { handle, size: file.size, mtimeMs: file.mtimeMs };
}
