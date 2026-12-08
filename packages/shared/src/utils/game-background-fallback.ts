// The background a game shows when the one it asked for is missing (a generated background that failed or whose file
// is gone): a library background that names the same place, or none at all. An unrelated scenic picture (a forest
// for a harbour) is worse than the neutral backdrop, so nothing is picked when no word matches.

const IGNORED_WORDS = new Set(["background", "backgrounds", "generated", "user"]);

/** Words of a tag or place name: lowercase letters and digits, three or more long, without the category words. */
function tagWords(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !IGNORED_WORDS.has(word));
}

/** Whether two words name the same thing: equal, or one the other's plural or longer form ("street", "streets"). */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  return short.length >= 4 && long.startsWith(short);
}

/** How well a background tag matches the requested one: the length of the requested words it names. */
export function gameBackgroundTagScore(requested: string, candidate: string): number {
  const parts = tagWords(candidate);
  let score = 0;
  for (const word of tagWords(requested)) {
    if (parts.some((part) => sameWord(word, part))) score += word.length;
  }
  return score;
}

/**
 * The library background ("backgrounds:…", not an illustration) that best matches a missing requested background,
 * or null when none shares a word with it: the game then shows its neutral backdrop instead of an unrelated scene.
 */
export function pickFallbackGameBackgroundTag(
  requested: string | undefined | null,
  tags: Iterable<string>,
): string | null {
  const cleaned = requested?.trim() ?? "";
  if (!cleaned) return null;
  let bestTag: string | null = null;
  let bestScore = 0;
  for (const tag of tags) {
    if (!tag.startsWith("backgrounds:") || tag.startsWith("backgrounds:illustrations:")) continue;
    const score = gameBackgroundTagScore(cleaned, tag);
    if (score > bestScore) {
      bestScore = score;
      bestTag = tag;
    }
  }
  return bestTag;
}
