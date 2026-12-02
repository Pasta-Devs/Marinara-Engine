// ──────────────────────────────────────────────
// Game Assets: tag resolver
//
// Resolves a descriptive asset request (a GM tag such as "tense combat music", or a Roleplay
// [sound: description="..."]) to a real tag in the Game Assets manifest. Game Mode (client) and
// Roleplay sound cues (server) share it, so both pick the same library file for the same words.
// ──────────────────────────────────────────────

export type AssetTagCategory = "music" | "sfx" | "backgrounds" | "ambient";

/** A manifest entry as far as matching needs it: generated clips carry their prompt as `description`. */
export type AssetTagManifest = Record<string, { path: string; description?: string }>;

/** App setting ("on" / "off", missing = off): match Game Assets by meaning with the embedding model. */
export const ASSET_MEANING_MATCH_SETTINGS_KEY = "game-asset-meaning-match";

// Words that carry no sound or place. Left in, one would match a part that starts with it ("them" in `theme`).
const STOPWORDS = new Set([
  "the",
  "and",
  "with",
  "from",
  "into",
  "onto",
  "upon",
  "for",
  "its",
  "that",
  "this",
  "then",
  "than",
  "are",
  "was",
  "were",
  "has",
  "had",
  "have",
  "she",
  "him",
  "his",
  "her",
  "they",
  "them",
  "their",
  "our",
  "your",
  "you",
  "out",
  "off",
  "over",
  "some",
  "very",
]);

// A generated clip's file name is a prompt hash: its hex digits would match short words by chance ("bed", "fade").
const HASH_PART = /^[a-f0-9]{16,}$/;

function words(text: string, category: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && word !== category && !STOPWORDS.has(word));
}

/**
 * Score how well a prose description matches an asset tag by keyword overlap: the number of tag parts (and words of
 * the asset's description) that a word of the request starts with ("creaks" for `creak`), or that start with a request
 * word of four letters or more ("foot" for `footstep`). An overlap inside a word does not count: "pattering" does not
 * match `ring`, nor "bat" `combat`. The category word is excluded on both sides because it is the prefix of every
 * tag in the category, and would give every candidate a free point. Parts of one or two letters (the `ui` folder)
 * never count.
 */
export function assetKeywordScore(prose: string, tag: string, category: string, description?: string): number {
  const categoryLower = category.toLowerCase();
  const proseWords = words(prose, categoryLower);
  const parts = tag
    .toLowerCase()
    .split(/[:\-_]+/)
    .filter((part) => part.length > 2 && part !== categoryLower && !HASH_PART.test(part));
  if (description) {
    for (const word of words(description, categoryLower)) if (!parts.includes(word)) parts.push(word);
  }

  let score = 0;
  for (const part of parts) {
    for (const word of proseWords) {
      // ponytail: prefixes, not stems, so a longer word that starts with a part still counts ("castle" for `cast`).
      // A stemmer would be the upgrade.
      if (word.startsWith(part) || (word.length >= 4 && part.startsWith(word))) {
        score++;
        break;
      }
    }
  }
  return score;
}

/**
 * The fewest overlapping words a keyword match needs. Backgrounds need two so a new place with one word in common is
 * not pinned to a library image (it gets a generated background instead). Audio keeps one: a single word such as
 * "tense" or "door" is meaningful in the deeper audio folders, and no match there is silent.
 */
export function assetKeywordMinimum(category: AssetTagCategory): number {
  return category === "backgrounds" ? 2 : 1;
}

function bestKeywordMatch(prose: string, manifest: AssetTagManifest, category: AssetTagCategory): string | null {
  const minOverlap = assetKeywordMinimum(category);
  let best: string[] = [];
  let bestScore = minOverlap - 1;
  for (const [tag, entry] of Object.entries(manifest)) {
    if (!tag.startsWith(`${category}:`)) continue;
    const score = assetKeywordScore(prose, tag, category, entry.description);
    if (score < minOverlap) continue;
    if (score > bestScore) {
      bestScore = score;
      best = [tag];
    } else if (score === bestScore) {
      best.push(tag);
    }
  }
  return best.length > 0 ? best[Math.floor(Math.random() * best.length)]! : null;
}

/**
 * Whether a request needs a library search at all: not an exact tag, not a generated background's canonical tag (it
 * names a background that is still being made), and not the background off-switches.
 */
export function assetTagNeedsMatch(
  tag: string,
  category: AssetTagCategory,
  manifest: AssetTagManifest | null,
): boolean {
  const trimmed = tag.trim();
  if (!trimmed || manifest?.[trimmed]) return false;
  if (category === "backgrounds") {
    const lower = trimmed.toLowerCase();
    if (lower === "none" || lower === "black" || trimmed.startsWith("backgrounds:generated:")) return false;
  }
  return true;
}

/**
 * The library tag a request names, or null: the exact tag in this category, else the first of `ranked` (tags matched
 * by meaning, best first) that this manifest holds, else the best keyword overlap. Ties between keyword matches are
 * broken at random.
 */
export function matchAssetTag(
  tag: string,
  category: AssetTagCategory,
  manifest: AssetTagManifest | null,
  ranked?: readonly string[],
): string | null {
  if (!manifest) return null;
  // An exact tag counts only in its own category: a sound cue that names a background is not a sound.
  if (tag.startsWith(`${category}:`) && manifest[tag]) return tag;
  if (!assetTagNeedsMatch(tag, category, manifest)) return null;
  const byMeaning = ranked?.find((candidate) => candidate.startsWith(`${category}:`) && manifest[candidate]);
  return byMeaning ?? bestKeywordMatch(tag, manifest, category);
}

/**
 * Resolve a potentially descriptive asset tag to a real manifest tag. An exact tag is returned as is, and a background
 * off-switch ("none" or "black") in lower case. Otherwise the request is matched against the category (see
 * matchAssetTag). A background with no match falls through to the generated-background slug, which background
 * generation fills; any other category returns the request unchanged (it fails to play, without an error).
 */
export function resolveAssetTag(
  tag: string,
  category: AssetTagCategory,
  manifest: AssetTagManifest | null,
  ranked?: readonly string[],
): string {
  // The off-switches clear the background; GameSurface compares them exactly, so they are returned in lower case.
  if (category === "backgrounds" && /^\s*(none|black)\s*$/i.test(tag)) return tag.trim().toLowerCase();
  if (!manifest) return tag;
  if (manifest[tag]) return tag;
  // Generated background tags are already canonical even before the asset exists in the manifest.
  if (category === "backgrounds" && tag.startsWith("backgrounds:generated:")) return tag;

  const matched = matchAssetTag(tag, category, manifest, ranked);
  if (matched) return matched;

  if (category === "backgrounds") {
    const slug = tag
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      // The replace above turns each run of other characters into one dash, so each end has at most one dash to trim.
      .replace(/^-|-$/g, "")
      .slice(0, 50);
    return `backgrounds:generated:${slug}`;
  }
  return tag;
}
