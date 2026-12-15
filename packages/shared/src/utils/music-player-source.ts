// The music player's source: one of the Engine's own players, or a source a package registered through
// `__MARINARA_HOST__.services.audio.registerMusicSource` (Capability API 1.857). A package source is stored with a
// `package:` prefix so it can never collide with a built-in name or with a Music DJ `musicProvider` value.
import { z } from "zod";

export const BUILT_IN_MUSIC_PLAYER_SOURCES = ["spotify", "youtube", "custom"] as const;
export type BuiltInMusicPlayerSource = (typeof BUILT_IN_MUSIC_PLAYER_SOURCES)[number];

/** A source a package registered. The id after the prefix is the package's own source id and the Music DJ prompt
 *  template id that drives it. */
export type PackageMusicPlayerSource = `package:${string}`;

export type MusicPlayerSource = BuiltInMusicPlayerSource | PackageMusicPlayerSource;

/** A package source id: lowercase letters, digits, `_` or `-`, 1 to 40 characters. */
export const MUSIC_PACKAGE_SOURCE_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/;

export function isBuiltInMusicPlayerSource(value: unknown): value is BuiltInMusicPlayerSource {
  return value === "spotify" || value === "youtube" || value === "custom";
}

export function isPackageMusicPlayerSource(value: unknown): value is PackageMusicPlayerSource {
  return typeof value === "string" && musicPackageSourceId(value) !== null;
}

/** The package's own id behind a `package:` source, or null for anything else (including a malformed id). */
export function musicPackageSourceId(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("package:")) return null;
  const id = value.slice("package:".length);
  return MUSIC_PACKAGE_SOURCE_ID_PATTERN.test(id) ? id : null;
}

/** The stored player source for a package's source id, or null when the id is malformed or a built-in name. */
export function musicPlayerSourceForPackage(value: unknown): PackageMusicPlayerSource | null {
  if (typeof value !== "string" || !MUSIC_PACKAGE_SOURCE_ID_PATTERN.test(value)) return null;
  if (isBuiltInMusicPlayerSource(value)) return null;
  return `package:${value}`;
}

/** A stored or sent player source, with anything unrecognized read as Spotify (the historical default). */
export function normalizeMusicPlayerSource(value: unknown): MusicPlayerSource {
  if (isBuiltInMusicPlayerSource(value)) return value;
  if (isPackageMusicPlayerSource(value)) return value;
  return "spotify";
}

/**
 * The Music DJ `musicProvider` for a player source: the built-in name, or the package's source id. A package source
 * names its Music DJ prompt template the same way (`promptTemplates` option id).
 */
export function musicProviderForPlayerSource(value: unknown): string {
  return musicPackageSourceId(value) ?? (isBuiltInMusicPlayerSource(value) ? value : "spotify");
}

/** Whether a Music DJ provider is a package source (anything other than the Engine's own three). */
export function isPackageMusicProvider(value: unknown): value is string {
  return typeof value === "string" && !isBuiltInMusicPlayerSource(value) && MUSIC_PACKAGE_SOURCE_ID_PATTERN.test(value);
}

/** A request's player source: an Engine player or a registered package source; anything else reads as Spotify. */
export const musicPlayerSourceSchema = z
  .string()
  .max("package:".length + 40)
  .transform((value) => normalizeMusicPlayerSource(value));
