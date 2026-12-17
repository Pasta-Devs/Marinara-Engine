import { trimmedStringOrNull } from "./trimmed-string.js";
/**
 * Optional image-prompt appearance override stored on a character/persona card.
 *
 * A card keeps its authored `appearance` text by default. When
 * `extensions.imageAppearanceEnabled` is true and `extensions.imageAppearance`
 * has content, that text replaces the authored appearance in image prompts.
 */

/**
 * Resolve the appearance text an image prompt should use for a card.
 *
 * Returns the trimmed override only when it is explicitly enabled and non-empty;
 * otherwise returns the normalized fallback (or null when neither is usable).
 */
export function readImageAppearanceOverride(
  extensions: Record<string, unknown> | undefined | null,
  fallbackAppearance: string | null | undefined,
): string | null {
  if (extensions && extensions.imageAppearanceEnabled === true) {
    const override = trimmedStringOrNull(extensions.imageAppearance);
    if (override) return override;
  }
  return trimmedStringOrNull(fallbackAppearance);
}

/**
 * Resolve the negative image tags for a card. They count under the same checkmark as
 * `imageAppearance`: returns the trimmed value only when it is enabled and non-empty.
 */
export function readImageNegativeTags(extensions: Record<string, unknown> | undefined | null): string | null {
  if (extensions && extensions.imageAppearanceEnabled === true)
    return trimmedStringOrNull(extensions.imageNegativeTags);
  return null;
}
