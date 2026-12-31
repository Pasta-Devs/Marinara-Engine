import type { ElementType } from "react";
import { Music, Image, Volume2, Wind, Smile } from "lucide-react";

/**
 * Map of category folder names to Lucide icons.
 *
 * Used in the sidebar tree and grid/list views to give each
 * top-level category (music, sfx, ambient, sprites, backgrounds)
 * a distinct visual identity.
 */
export const CATEGORY_ICONS: Record<string, ElementType> = {
  music: Music,
  sfx: Volume2,
  ambient: Wind,
  sprites: Smile,
  backgrounds: Image,
};

/**
 * Default folder descriptions keyed by relative path.
 *
 * The empty-string key represents the root "Game assets" folder.
 * These are shown as editable hints when a folder has no custom
 * description stored in `meta.json`.
 */
export const DEFAULT_DESCRIPTIONS: Record<string, string> = {
  "": "ui.gameAssets.defaultDescriptions.root",
  music: "ui.gameAssets.defaultDescriptions.music",
  sfx: "ui.gameAssets.defaultDescriptions.sfx",
  ambient: "ui.gameAssets.defaultDescriptions.ambient",
  sprites: "ui.gameAssets.defaultDescriptions.sprites",
  backgrounds: "ui.gameAssets.defaultDescriptions.backgrounds",
};
