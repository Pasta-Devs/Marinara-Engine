// Scene illustrations the Game asset generator saved on disk (#10605): game-assets/backgrounds/illustrations/<slug>.<ext>.
// services/game/game-scene-media.ts copies them into a chat's gallery and hands them to video models.
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, extname, join } from "node:path";
import { GAME_ASSETS_DIR } from "../services/game/asset-manifest.service.js";

/** The extensions the Game asset generator saves a background in, in the order a lookup tries them. */
export const GENERATED_GAME_BACKGROUND_EXTS = ["png", "jpg", "jpeg", "webp", "avif", "gif"] as const;

/** The saved illustration for `slug`, in the first extension the generator saves; null when there is none. */
export function findGeneratedIllustrationFile(slug: string): string | null {
  return (
    GENERATED_GAME_BACKGROUND_EXTS.map((ext) =>
      join(GAME_ASSETS_DIR, "backgrounds", "illustrations", `${slug}.${ext}`),
    ).find((candidate) => existsSync(candidate)) ?? null
  );
}

/**
 * A saved illustration's bytes, with its extension lowercased and without the dot (png when it has none). Read
 * asynchronously: on a phone a synchronous read is refused for a file nothing made readable.
 */
export async function readGeneratedIllustrationFile(path: string): Promise<{ ext: string; bytes: Buffer }> {
  const ext = extname(path).toLowerCase().replace(/^\./, "") || "png";
  return { ext, bytes: await readFile(path) };
}

/** The last part of an illustration's path: its file name. */
export function illustrationFileName(path: string): string {
  return basename(path);
}
