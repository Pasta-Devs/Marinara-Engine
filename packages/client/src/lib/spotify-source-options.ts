import type { SpotifySourceType } from "@marinara-engine/shared";

/** Where Music DJ picks Spotify tracks from, as the agent's setup and Chat Settings both offer it. */
export const SPOTIFY_SOURCE_OPTIONS: Array<{ id: SpotifySourceType; labelKey: string; descriptionKey: string }> = [
  { id: "liked", labelKey: "music.spotifySource.liked", descriptionKey: "music.spotifySource.likedHint" },
  { id: "playlist", labelKey: "music.spotifySource.playlist", descriptionKey: "music.spotifySource.playlistHint" },
  { id: "artist", labelKey: "music.spotifySource.artist", descriptionKey: "music.spotifySource.artistHint" },
  { id: "any", labelKey: "music.spotifySource.any", descriptionKey: "music.spotifySource.anyHint" },
];
