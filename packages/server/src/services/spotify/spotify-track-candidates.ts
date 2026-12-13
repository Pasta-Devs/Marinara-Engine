// Spotify tracks as candidates for a pick: read from a playlist or Liked Songs page, scored against a query and
// sampled evenly. Game music and the Music DJ's Spotify tools both use these.
import type { SceneSpotifyTrackCandidate } from "@marinara-engine/shared";
import { sha256Hex } from "../../utils/sha256.js";
import { normalizeSpotifyText } from "./spotify-query-tokens.js";

export type SpotifyTrackCandidate = {
  uri: string;
  name: string;
  artist: string;
  album: string;
  position: number;
  score?: number;
};

// /me/tracks wraps each track under `.track`, while /playlists/{id}/items wraps
// it under `.item` (the singular field, because an item may also be a podcast
// episode). Accept either shape so the same mapper covers both endpoints.
export type SpotifyTrackInner = {
  uri?: string;
  name?: string;
  artists?: Array<{ name?: string }>;
  album?: { name?: string };
};

function hashFraction(value: string): number {
  const hex = sha256Hex(value).slice(0, 8);
  return Number.parseInt(hex, 16) / 0xffffffff;
}

export function createSpotifySelectionVariant(): string {
  return `${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 10)}`;
}

export function scoreSpotifyCandidate(track: SceneSpotifyTrackCandidate, phrase: string, tokens: string[]): number {
  const name = normalizeSpotifyText(track.name);
  const artist = normalizeSpotifyText(track.artist);
  const album = normalizeSpotifyText(track.album ?? "");
  const haystack = `${name} ${artist} ${album}`;
  let score = 0;

  if (phrase && haystack.includes(phrase)) score += 35;
  for (const token of tokens) {
    if (name.includes(token)) score += 8;
    if (album.includes(token)) score += 4;
    if (artist.includes(token)) score += 2;
  }

  // Stable tiny jitter keeps equally scored tracks varied without random churn.
  return score + hashFraction(`${track.uri}:${phrase}`) * 0.01;
}

export function sampleSpotifyTracksEvenly<T extends { uri: string }>(tracks: T[], count: number, seed: string): T[] {
  if (tracks.length <= count) return tracks;
  const start = Math.floor(hashFraction(seed) * Math.max(1, Math.floor(tracks.length / count)));
  const step = tracks.length / count;
  const sampled: T[] = [];
  const seen = new Set<string>();

  for (let i = 0; sampled.length < count && i < count * 3; i++) {
    const index = Math.min(tracks.length - 1, Math.floor(start + i * step) % tracks.length);
    const track = tracks[index];
    if (track && !seen.has(track.uri)) {
      sampled.push(track);
      seen.add(track.uri);
    }
  }

  for (const track of tracks) {
    if (sampled.length >= count) break;
    if (!seen.has(track.uri)) {
      sampled.push(track);
      seen.add(track.uri);
    }
  }

  return sampled;
}

export function mapSpotifyTrackItems(
  items: Array<{ track?: SpotifyTrackInner | null; item?: SpotifyTrackInner | null }>,
  offset: number,
): SpotifyTrackCandidate[] {
  return items
    .map((item, index): SpotifyTrackCandidate | null => {
      const track = item.track ?? item.item;
      if (!track?.uri?.startsWith("spotify:track:")) return null;
      return {
        uri: track.uri,
        name: track.name || "Unknown track",
        artist:
          (track.artists ?? [])
            .map((a) => a.name)
            .filter(Boolean)
            .join(", ") || "Unknown artist",
        album: track.album?.name || "Unknown album",
        position: offset + index + 1,
      };
    })
    .filter((track): track is SpotifyTrackCandidate => Boolean(track));
}
