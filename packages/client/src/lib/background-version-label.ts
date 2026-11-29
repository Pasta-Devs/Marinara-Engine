import {
  BACKGROUND_TIME_VERSIONS,
  BACKGROUND_WEATHER_VERSIONS,
  parseBackgroundWeatherVersionName,
} from "@marinara-engine/shared";

type Localize = (key: string, options?: Record<string, unknown>) => string;

/**
 * What a weather or time of day version shows, such as "rain at night" or "night". The weather is
 * the story's own word; the time words are localized. Empty for a plain picture.
 */
export function backgroundVersionLabel(filename: string, localizeUi: Localize): string {
  const { version, time } = parseBackgroundWeatherVersionName(filename);
  const weather = version.replace(/-/gu, " ");
  if (weather && time) return localizeUi(`ui.panels.backgroundpicker.versionWeatherAtTime.${time}`, { weather });
  if (time) return localizeUi(`ui.panels.backgroundpicker.versionTime.${time}`);
  return weather;
}

/** The version label as a name on its own: "Rain at night", "Night". Empty for a plain picture. */
export function backgroundVersionName(filename: string, localizeUi: Localize): string {
  const label = backgroundVersionLabel(filename, localizeUi);
  return label ? label.charAt(0).toUpperCase() + label.slice(1) : "";
}

type VersionedBackground = { id: string; filename: string; source?: string; versionOf?: string | null };

/** A library file's name for people: no extension, and a version reads as its picture's name and what it shows. */
export function backgroundDisplayTitle(
  background: { filename: string; tag?: string; versionOf?: string | null },
  localizeUi: Localize,
): string {
  const stem = (name: string) => name.replace(/\.[^.]+$/u, "");
  const version = background.versionOf ? backgroundVersionName(background.filename, localizeUi) : "";
  if (!version) return stem(background.filename) || background.tag || "Background";
  const { baseStem } = parseBackgroundWeatherVersionName(background.filename);
  // A gallery picture's versions live under an id ("gallery-3fa…"), which says nothing.
  return baseStem.startsWith("gallery-") ? version : `${baseStem} · ${version}`;
}

const WEATHER_ORDER: readonly string[] = ["", "clear", ...BACKGROUND_WEATHER_VERSIONS];
const TIME_ORDER: readonly string[] = ["", ...BACKGROUND_TIME_VERSIONS];

/** Versions in the order people think of them: by weather (none first), then by time of day from dawn to night. */
export function compareBackgroundVersions(a: { filename: string }, b: { filename: string }): number {
  const left = parseBackgroundWeatherVersionName(a.filename);
  const right = parseBackgroundWeatherVersionName(b.filename);
  const rank = (order: readonly string[], value: string) => {
    const index = order.indexOf(value);
    return index < 0 ? order.length : index;
  };
  return (
    rank(WEATHER_ORDER, left.version) - rank(WEATHER_ORDER, right.version) ||
    left.version.localeCompare(right.version) ||
    rank(TIME_ORDER, left.time) - rank(TIME_ORDER, right.time)
  );
}

/**
 * Library pictures grouped by plain picture: `versions` maps a plain picture to its weather and time of day
 * versions, and `baseOf` a version's id to its plain picture. The key is the library picture's id, or the gallery
 * address for a character's or persona's gallery picture (its versions live in the library as `gallery-…`). A
 * version whose plain picture was renamed or deleted stays a picture of its own.
 */
export function backgroundVersionGroups<T extends VersionedBackground>(backgrounds: readonly T[]) {
  const versions = new Map<string, T[]>();
  const baseOf = new Map<string, string>();
  const byFilename = new Map<string, T>();
  for (const background of backgrounds) {
    if (background.source !== "game_asset") byFilename.set(background.filename, background);
  }
  for (const background of backgrounds) {
    if (background.source === "game_asset" || !background.versionOf) continue;
    const plain = background.versionOf;
    const key = plain.startsWith("/api/") ? plain : byFilename.get(plain)?.id;
    if (!key) continue;
    baseOf.set(background.id, key);
    versions.set(key, [...(versions.get(key) ?? []), background]);
  }
  for (const list of versions.values()) list.sort(compareBackgroundVersions);
  return { versions, baseOf };
}
