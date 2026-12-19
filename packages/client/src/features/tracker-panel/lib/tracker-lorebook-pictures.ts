import type { LorebookEntry } from "@marinara-engine/shared";

export interface TrackerLorebookPicture {
  path: string;
  entryName: string;
  caption: string;
}

/**
 * The pictures on a chat's lorebook entries, once each, with the entries that name the character first. An exact name
 * comes before an entry that only contains it, so "Gary" is above "Gary, Doug and Kevin".
 */
export function listTrackerLorebookPictures(
  entries: Array<Pick<LorebookEntry, "name" | "images">>,
  characterName: string,
): TrackerLorebookPicture[] {
  const character = characterName.trim().toLowerCase();
  const rank = (entryName: string) => {
    const name = entryName.trim().toLowerCase();
    if (!character || !name.includes(character)) return 2;
    return name === character ? 0 : 1;
  };
  const byPath = new Map<string, TrackerLorebookPicture>();
  for (const entry of [...entries].sort((left, right) => rank(left.name) - rank(right.name))) {
    for (const image of entry.images ?? []) {
      if (!byPath.has(image.path)) {
        byPath.set(image.path, { path: image.path, entryName: entry.name, caption: image.caption });
      }
    }
  }
  return [...byPath.values()];
}

/** Whether a picture's entry name or caption contains the search text, in any case. */
export function lorebookPictureMatchesSearch(picture: TrackerLorebookPicture, search: string): boolean {
  const query = search.trim().toLowerCase();
  return picture.entryName.toLowerCase().includes(query) || picture.caption.toLowerCase().includes(query);
}
