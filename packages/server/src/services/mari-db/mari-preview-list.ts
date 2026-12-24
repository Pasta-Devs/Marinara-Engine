// The list of the pictures Professor Mari made, `gallery/mari-images/manifest.json`. They have no gallery rows: the
// Engine shows, reuses and deletes one of them only while this list names it. mari-images.service.ts makes the pictures;
// platform/profile-import-staging.ts restores a profile's list with a profile import.
import type { ImagePromptKind, SceneIllustrationCharacterPrompt } from "@marinara-engine/shared";
import { logger } from "../../lib/logger.js";
import { dataPath } from "../../platform/data-layout.js";
import { pathExists, readTextFile } from "../../platform/files.js";
import { join } from "../../platform/host-path.js";
import { unlinkedAppFile, writeAppFile } from "../../platform/mari-image-files.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { withGalleryFileLifecycleLock } from "../image/gallery-file-lifecycle.js";
import type { ImageGenerationSize } from "../image/image-generation-settings.js";

/** Her pictures' folder in the gallery, which their addresses name in place of a chat. */
export const MARI_PREVIEW_CHAT_ID = "mari-images";
export const PREVIEW_DIR = join(dataPath(DATA_DIR, "gallery"), MARI_PREVIEW_CHAT_ID);
const PREVIEW_MANIFEST_PATH = join(PREVIEW_DIR, "manifest.json");
/** The list keeps the newest pictures; the file of one that falls off it stays. */
export const PREVIEW_LIST_LIMIT = 200;
/** A picture's own name: no folder, and never the list itself. */
const PICTURE_NAME = /^[^/\\:\0]+\.(?:avif|gif|jpe?g|png|webp)$/iu;

export type MariImageAsset = {
  id: string;
  filename: string;
  filePath: string;
  url: string;
  mimeType: string;
  ext: string;
  operation: "generate" | "edit" | "adjust";
  kind: ImagePromptKind;
  /** What the image model got. */
  prompt: string;
  negativePrompt: string;
  /** What Mari asked for, before any style profile (#9329). Absent on assets saved before it. */
  requestedPrompt?: string;
  requestedNegativePrompt?: string;
  styleMode?: "none" | "profile";
  styleProfileId?: string | null;
  styleProfileName?: string | null;
  width: number | null;
  height: number | null;
  requestSize?: ImageGenerationSize;
  connectionId: string;
  connectionName: string;
  provider: string;
  source: string;
  serviceHint: string;
  model: string;
  sourceImage?: string | null;
  nativeEditMode?: "img2img" | "infill";
  seed?: number;
  /** Per-character prompts she sent with --character-prompts. Absent when there were none. */
  characterPrompts?: SceneIllustrationCharacterPrompt[];
  createdAt: string;
};

/** Where the picture `filename` is: its path in the gallery folder and its address. */
export function previewLocation(filename: string): Pick<MariImageAsset, "filePath" | "url"> {
  return {
    filePath: `${MARI_PREVIEW_CHAT_ID}/${filename}`,
    url: `/api/gallery/file/${encodeURIComponent(MARI_PREVIEW_CHAT_ID)}/${encodeURIComponent(filename)}`,
  };
}

/** The list's entries, or null when `value` is no list. */
export function parseManifest(value: string): MariImageAsset[] | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(
      (item): item is MariImageAsset =>
        !!item && typeof item === "object" && typeof (item as Record<string, unknown>).id === "string",
    );
  } catch {
    return null;
  }
}

// Refused here, by the same rule as its write, before any image is saved or deleted beside it.
export async function readManifest(): Promise<MariImageAsset[]> {
  const path = unlinkedAppFile(PREVIEW_DIR, PREVIEW_MANIFEST_PATH);
  if (!pathExists(path)) return [];
  return parseManifest(await readTextFile(path)) ?? [];
}

export async function writeManifest(assets: MariImageAsset[]) {
  await writeAppFile(PREVIEW_DIR, PREVIEW_MANIFEST_PATH, JSON.stringify(assets, null, 2));
}

// Every change of the preview list goes through here, one at a time: `change` gets the list read again inside its turn,
// so two changes at once (Mari's picture and a Regenerate in the lightbox) both survive.
export function changeManifest<T>(change: (assets: MariImageAsset[]) => Promise<T>): Promise<T> {
  return withGalleryFileLifecycleLock(`${MARI_PREVIEW_CHAT_ID}/manifest.json`, async () =>
    change(await readManifest()),
  );
}

/**
 * Joins the list a profile import restores, or its undo puts back, with the one here. Call it once the pictures are in
 * place: an import leaves the pictures this install has and adds its own, so both sides' entries stay, each while its
 * picture is there. `first` says whose entries stay when the two hold more than the list keeps: the newest, those of
 * the restored list (an undo) or those here ("Keep my current versions", which has no undo).
 */
export async function restoreManifest(restored: string, first: "newest" | "restored" | "current"): Promise<void> {
  try {
    unlinkedAppFile(PREVIEW_DIR, PREVIEW_MANIFEST_PATH);
  } catch (error) {
    // No list is read or written there, so the pictures behind a link can't be shown anyway.
    logger.warn(error, "[mari-images] The restored list of her pictures was left out: her folder here is refused");
    return;
  }
  const incoming = parseManifest(restored) ?? [];
  await changeManifest(async (current) => {
    const byName = new Map<string, MariImageAsset>();
    for (const asset of first === "current" ? [...current, ...incoming] : [...incoming, ...current]) {
      // The profile may be someone else's: only a plain name of a picture that is there, at that picture's address.
      const { filename } = asset;
      if (typeof filename !== "string" || !PICTURE_NAME.test(filename) || byName.has(filename)) continue;
      if (pathExists(join(PREVIEW_DIR, filename))) byName.set(filename, { ...asset, ...previewLocation(filename) });
    }
    const newestFirst = (assets: MariImageAsset[]) =>
      assets.sort((a, b) => String(b.createdAt ?? "").localeCompare(String(a.createdAt ?? "")));
    const listed = first === "newest" ? newestFirst([...byName.values()]) : [...byName.values()];
    await writeManifest(newestFirst(listed.slice(0, PREVIEW_LIST_LIMIT)));
  });
}
