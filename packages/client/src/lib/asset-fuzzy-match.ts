// ──────────────────────────────────────────────
// Asset Fuzzy Matching
//
// Resolves descriptive asset tags from the GM model (e.g. "tense combat music") to real tags in the manifest. The
// matching itself is shared with the server (Roleplay sound cues), in @marinara-engine/shared. With "Match assets by
// meaning" on, the server ranks a request by meaning first; prefetchAssetMatches asks it before a turn's effects
// apply, and resolveAssetTag uses the answer.
// ──────────────────────────────────────────────
import {
  assetTagNeedsMatch,
  resolveAssetTag as resolveSharedAssetTag,
  type AssetTagCategory,
  type AssetTagManifest,
} from "@marinara-engine/shared";
import { api } from "./api-client";

export type AssetMatchRequest = { tag: string; category: AssetTagCategory };
type AssetEffects = {
  background?: string | null;
  music?: string | null;
  ambient?: string | null;
  sfx?: readonly string[] | null;
};

// Matches by meaning, best first, per category and request. An empty list means none (keywords decide).
const meaningMatches = new Map<string, string[]>();
// Requests whose ask failed or timed out (the server may still be vectorizing), and when they may be asked again.
const askAgainAt = new Map<string, number>();
const FAILED_MATCH_RETRY_MS = 60_000;
const inFlight = new Map<string, Promise<void>>();
const MAX_KEPT_MATCHES = 500;
// The server may vectorize a large library on its first match; a turn waits this long at most, then uses keywords.
const MEANING_MATCH_TIMEOUT_MS = 8_000;
let meaningMatchEnabled: boolean | null = null;
let meaningMatchSetting: Promise<void> | null = null;
// Advanced on every clear, so an ask still on its way when the setting changes or the library is rescanned is dropped.
let matchGeneration = 0;

const matchKey = (category: AssetTagCategory, tag: string) => `${category}\0${tag.trim()}`;

/** Record the "Match assets by meaning" setting as Settings reads or saves it; a change forgets the old matches. */
export function setAssetMeaningMatchEnabled(enabled: boolean): void {
  if (meaningMatchEnabled === enabled) return;
  meaningMatchEnabled = enabled;
  clearAssetMeaningMatches();
}

/** Forget matches by meaning, after the library changed. */
export function clearAssetMeaningMatches(): void {
  matchGeneration++;
  meaningMatches.clear();
  askAgainAt.clear();
}

// A read that fails or times out counts as off until Settings reads the setting.
function loadMeaningMatchSetting(signal: AbortSignal): Promise<void> {
  meaningMatchSetting ??= api
    .get<{ enabled: boolean }>("/game-assets/meaning-match", { signal })
    .then((response) => {
      meaningMatchEnabled ??= response.enabled === true;
    })
    .catch(() => {
      meaningMatchEnabled ??= false;
    });
  return meaningMatchSetting;
}

async function askServer(batch: readonly AssetMatchRequest[]): Promise<void> {
  // One deadline covers the setting read and the ask.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MEANING_MATCH_TIMEOUT_MS);
  if (meaningMatchEnabled === null) await loadMeaningMatchSetting(controller.signal);
  if (!meaningMatchEnabled) {
    clearTimeout(timer);
    return;
  }
  const generation = matchGeneration;
  let matches: unknown[] | null = null;
  try {
    const response = await api.post<{ enabled: boolean; matches: unknown[] }>(
      "/game-assets/resolve",
      { requests: batch.map((request) => ({ tag: request.tag.trim(), category: request.category })) },
      { signal: controller.signal },
    );
    // An answer to an ask from before the setting changed must not change it back.
    if (generation !== matchGeneration) return;
    // Turned off elsewhere: forget the answers kept while it was on, and drop this batch.
    if (response.enabled === false) setAssetMeaningMatchEnabled(false);
    else matches = Array.isArray(response.matches) ? response.matches : [];
  } catch (error) {
    console.warn("[asset-resolve] Matching by meaning failed; using keywords", error);
  } finally {
    clearTimeout(timer);
  }
  if (generation !== matchGeneration) return;
  if (meaningMatches.size + askAgainAt.size + batch.length > MAX_KEPT_MATCHES) {
    meaningMatches.clear();
    askAgainAt.clear();
  }
  batch.forEach((request, index) => {
    const key = matchKey(request.category, request.tag);
    // Only an answer is kept. A failed or timed-out ask uses keywords and is asked again after a minute, so turns are
    // not held up by it meanwhile and a library still being vectorized is matched by meaning once it is done.
    if (!matches) {
      askAgainAt.set(key, Date.now() + FAILED_MATCH_RETRY_MS);
      return;
    }
    const ranked = matches[index];
    askAgainAt.delete(key);
    meaningMatches.set(
      key,
      Array.isArray(ranked) ? ranked.filter((tag): tag is string => typeof tag === "string") : [],
    );
  });
}

/**
 * Ask the server to match these requests by meaning, when that setting is on, so resolveAssetTag can use the answers.
 * Returns null when there is nothing to wait for (the setting is off, or every request is exact, already answered or
 * failed less than a minute ago), so callers keep their timing; otherwise a promise that settles once the answers are
 * kept, or the ask failed. A request already on its way is waited for, not sent again.
 */
export function prefetchAssetMatches(
  requests: readonly AssetMatchRequest[],
  manifest: AssetTagManifest | null,
): Promise<void> | null {
  if (meaningMatchEnabled === false || !manifest) return null;
  const waits = new Set<Promise<void>>();
  const pending = new Map<string, AssetMatchRequest>();
  for (const request of requests) {
    const key = matchKey(request.category, request.tag);
    if (meaningMatches.has(key) || (askAgainAt.get(key) ?? 0) > Date.now()) continue;
    if (!assetTagNeedsMatch(request.tag, request.category, manifest)) continue;
    const running = inFlight.get(key);
    if (running) waits.add(running);
    else if (pending.size < 50) pending.set(key, request);
  }
  if (pending.size > 0) {
    const run: Promise<void> = askServer([...pending.values()]).finally(() => {
      for (const key of pending.keys()) if (inFlight.get(key) === run) inFlight.delete(key);
    });
    for (const key of pending.keys()) inFlight.set(key, run);
    waits.add(run);
  }
  return waits.size > 0 ? Promise.all(waits).then(() => undefined) : null;
}

/** The asset requests in GM tags, a scene analysis or its segment effects, for prefetchAssetMatches. */
export function assetMatchRequests(effects: readonly (AssetEffects | null | undefined)[]): AssetMatchRequest[] {
  const requests: AssetMatchRequest[] = [];
  for (const effect of effects) {
    if (!effect) continue;
    if (effect.background) requests.push({ tag: effect.background, category: "backgrounds" });
    if (effect.music) requests.push({ tag: effect.music, category: "music" });
    if (effect.ambient) requests.push({ tag: effect.ambient, category: "ambient" });
    for (const sfx of effect.sfx ?? []) if (sfx) requests.push({ tag: sfx, category: "sfx" });
  }
  return requests;
}

/**
 * Resolve a potentially descriptive asset tag to a real manifest tag. An exact tag is returned as is; otherwise the
 * best match by meaning (when prefetched) that this manifest holds, else the best keyword match in the category.
 */
export function resolveAssetTag(tag: string, category: AssetTagCategory, manifest: AssetTagManifest | null): string {
  const resolved = resolveSharedAssetTag(tag, category, manifest, meaningMatches.get(matchKey(category, tag)));
  if (manifest && resolved !== tag) console.debug(`[asset-resolve] "${tag}" → "${resolved}"`);
  return resolved;
}
