import { isStockMarinaraUniversalPreset } from "@marinara-engine/shared";

export const MARINARA_UNIVERSAL_PRESET_ARTWORK = "/illustrations/marinara-universal-preset.webp";

const MARINARA_UNIVERSAL_PRESET_NAME = "Marinara's Universal Preset";
const MARINARA_UNIVERSAL_PRESET_AUTHOR = "Marinara";

export function resolvePresetArtwork(preset: {
  name: string;
  author?: string | null;
  imagePath?: string | null;
  systemKey?: unknown;
}): string | null {
  if (preset.imagePath) return preset.imagePath;
  // The built-in preset can be renamed now, so its key keeps its picture.
  if (
    isStockMarinaraUniversalPreset(preset) ||
    (preset.name === MARINARA_UNIVERSAL_PRESET_NAME && preset.author === MARINARA_UNIVERSAL_PRESET_AUTHOR)
  ) {
    return MARINARA_UNIVERSAL_PRESET_ARTWORK;
  }
  return null;
}
