// Illustrator background reuse: before painting a new place, look for a
// picture the background library already has for it.
//
// A library picture serves a place when its file name (without "generated-"
// and numbering) or one of its tags of two or more words appears in the
// place text, so "john-bedroom.png" serves "Smith House, John's bedroom".
// The most specific match (most words, then longest) wins.
import { isBackgroundWeatherVersionName, parseBackgroundWeatherVersionName } from "@marinara-engine/shared";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { listFolderSync, pathExists } from "../../platform/files.js";
import { extname } from "../../utils/posix-path.js";
import { resolveInside } from "../../utils/security.js";
import { readBackgroundMeta } from "../background-library-meta.js";
import { isUsableGeneratedImagePath } from "../game/game-asset-generation.js";

const LIBRARY_EXTS = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif"]);

export type BackgroundLibraryItem = { filename: string; tags?: readonly string[] };

/** Case, accents, apostrophes and possessives folded, so "John's Bedroom" and "john-bedroom" compare equal. */
export function normalizePlaceText(text: string | null | undefined): string {
  if (!text) return "";
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/gu, "")
    .toLowerCase()
    .replace(/[‘’ʼ`´]/gu, "'")
    .replace(/(\p{L})'s(?![\p{L}\p{N}])/gu, "$1")
    .replace(/(\p{L})s'(?![\p{L}\p{N}])/gu, "$1s")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** A library picture's place names: its file name and its tags of two or more words. */
function libraryPlaceNames(filename: string, tags: readonly string[]): string[] {
  const stem = filename
    .slice(0, filename.length - extname(filename).length)
    .replace(/^generated-/u, "")
    .replace(/[-_ ]\d+$/u, "");
  const names = [normalizePlaceText(stem.replace(/[-_]+/gu, " "))];
  // One-word tags ("interior", "night", "generated") say what a picture looks like, not which place it is.
  for (const tag of tags) {
    const name = normalizePlaceText(tag);
    if (name.includes(" ")) names.push(name);
  }
  return names.filter(Boolean);
}

/** A remade generated background is generated-<place>--N; the first picture is take 1. */
function generatedBackgroundTake(filename: string): number {
  const match = /^generated-.+--(\d{1,6})\.[a-z0-9]+$/iu.exec(filename);
  return match ? Number(match[1]) : 1;
}

/**
 * The best library picture whose place name is found, as whole words, in the place text; or null. Between pictures
 * of the same place name, the newest remake wins.
 */
export function matchLibraryBackgroundForPlace(
  place: string | null | undefined,
  library: readonly BackgroundLibraryItem[],
): string | null {
  const text = normalizePlaceText(place);
  if (!text) return null;
  let best: { filename: string; words: number; length: number; take: number } | null = null;
  for (const item of library) {
    const take = generatedBackgroundTake(item.filename);
    for (const name of libraryPlaceNames(item.filename, item.tags ?? [])) {
      if (!` ${text} `.includes(` ${name} `)) continue;
      const words = name.split(" ").length;
      if (
        !best ||
        words > best.words ||
        (words === best.words && name.length > best.length) ||
        (words === best.words && name.length === best.length && take > best.take)
      ) {
        best = { filename: item.filename, words, length: name.length, take };
      }
    }
  }
  return best?.filename ?? null;
}

/** Words too common in place names to say which place a picture is. */
const COMMON_PLACE_WORDS = new Set([
  "generated",
  "room",
  "house",
  "place",
  "area",
  "interior",
  "exterior",
  "night",
  "day",
]);

function placeWords(text: string): Set<string> {
  return new Set(
    normalizePlaceText(text)
      .split(" ")
      .filter((word) => word.length >= 4 && !COMMON_PLACE_WORDS.has(word)),
  );
}

/**
 * Library pictures worth looking at for a place no name matched: those sharing the most
 * words with it (file name and any tag), at most `limit`. None share a word: none returned,
 * so a library is never looked through blindly.
 */
export function libraryBackgroundCandidatesForLocation(
  location: string | null | undefined,
  library: ReadonlyArray<{ filename: string; tags?: readonly string[] }>,
  limit = 4,
): string[] {
  const wanted = placeWords(location ?? "");
  if (wanted.size === 0) return [];
  const scored: Array<{ filename: string; shared: number }> = [];
  for (const item of library) {
    const stem = item.filename.slice(0, item.filename.length - extname(item.filename).length).replace(/[-_]+/gu, " ");
    const words = placeWords([stem, ...(item.tags ?? [])].join(" "));
    let shared = 0;
    for (const word of wanted) if (words.has(word)) shared += 1;
    if (shared > 0) scored.push({ filename: item.filename, shared });
  }
  return scored
    .sort((a, b) => b.shared - a.shared || a.filename.localeCompare(b.filename))
    .slice(0, Math.max(0, limit))
    .map((entry) => entry.filename);
}

/** The chat background library (data/backgrounds) with each picture's tags; versions left out. */
export async function readBackgroundLibrary(dir = dataPath(DATA_DIR, "backgrounds")): Promise<BackgroundLibraryItem[]> {
  if (!pathExists(dir)) return [];
  // A missing or malformed meta.json only drops the tags, never the pictures.
  const meta: Record<string, { tags?: unknown } | undefined> = readBackgroundMeta(dir);
  try {
    const pictures = listFolderSync(dir).filter((file) => LIBRARY_EXTS.has(extname(file).toLowerCase()));
    const stems = new Set(pictures.map((file) => file.slice(0, file.length - extname(file).length)));
    const tagsOf = (file: string): unknown[] =>
      Array.isArray(meta[file]?.tags) ? (meta[file]?.tags as unknown[]) : [];
    // Weather and time of day versions belong to their plain picture, never serve a place themselves.
    // A name like "cabin--tod-night.png" is a version only when Illustrator recorded it as one or its
    // plain picture is here; an upload that just happens to be named that way still serves its place.
    const isVersion = (file: string): boolean => {
      if (!isBackgroundWeatherVersionName(file)) return false;
      const tags = tagsOf(file);
      if (tags.includes("weather version") || tags.includes("time version")) return true;
      return stems.has(parseBackgroundWeatherVersionName(file).baseStem);
    };
    // A remake that failed to save must not outrank the earlier picture of its place (see generatedBackgroundTake).
    const brokenRemakes = new Set<string>();
    for (const file of pictures) {
      if (generatedBackgroundTake(file) > 1 && !(await isUsableGeneratedImagePath(resolveInside(dir, file)))) {
        brokenRemakes.add(file);
      }
    }
    const isBrokenRemake = (file: string): boolean => brokenRemakes.has(file);
    return pictures
      .filter((file) => !isVersion(file) && !isBrokenRemake(file))
      .map((filename) => ({
        filename,
        tags: Array.isArray(meta[filename]?.tags)
          ? (meta[filename]?.tags as unknown[]).filter((tag): tag is string => typeof tag === "string")
          : [],
      }));
  } catch {
    return [];
  }
}
