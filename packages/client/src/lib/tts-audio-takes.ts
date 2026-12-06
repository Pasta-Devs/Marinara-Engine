// ──────────────────────────────────────────────
// Per-line TTS audio takes store (#10313)
// Keeps multiple regenerated audio takes cached per voice line without
// discarding previous attempts, and selects which take Speak plays by default.
// ──────────────────────────────────────────────
import { deleteCachedTTSAudioKeys, getCachedTTSAudioBlob, setCachedTTSAudioBlob } from "./tts-audio-cache";
import type { CachedTTSVoiceRequest } from "./tts-dialogue";

const STORAGE_KEY = "marinara:tts-audio-takes-v1";
const MAX_TRACKED_LINES = 300;
export const TTS_AUDIO_TAKE_DELIMITER = ":take:";

export interface TTSLineTakeState {
  /** Available take indices, sorted ascending (e.g. [0, 1, 2]). */
  takes: number[];
  /** Selected take index (always present in `takes`). */
  activeTake: number;
}

type PersistedTakeMap = Record<string, TTSLineTakeState>;

const DEFAULT_TAKE_STATE: TTSLineTakeState = Object.freeze({ takes: [0], activeTake: 0 });
const listeners = new Set<() => void>();
let loaded = false;
let takeMap = new Map<string, TTSLineTakeState>();
let snapshotVersion = 0;

function normalizeTakeState(raw: unknown): TTSLineTakeState | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as { takes?: unknown; activeTake?: unknown };
  const takes = Array.isArray(record.takes)
    ? [
        ...new Set(record.takes.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0)),
      ].sort((a, b) => a - b)
    : [];
  if (takes.length === 0) return null;
  const activeTake =
    typeof record.activeTake === "number" && takes.includes(record.activeTake) ? record.activeTake : takes[0]!;
  if (takes.length === 1 && takes[0] === 0 && activeTake === 0) return null;
  return { takes, activeTake };
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    for (const [key, value] of Object.entries(parsed as PersistedTakeMap)) {
      const normalized = normalizeTakeState(value);
      if (normalized) takeMap.set(key, normalized);
    }
  } catch {
    // Ignore unreadable storage; fresh map still works in memory.
  }
}

function persistAndNotify(options?: { evict?: boolean; protectedKeys?: ReadonlySet<string> }) {
  const evictedAudioKeys: string[] = [];
  if (options?.evict && takeMap.size > MAX_TRACKED_LINES) {
    for (const [key, state] of takeMap) {
      if (takeMap.size <= MAX_TRACKED_LINES) break;
      if (options.protectedKeys?.has(key)) continue;
      takeMap.delete(key);
      for (const take of state.takes) {
        if (take > 0) evictedAudioKeys.push(takeCacheKey(key, take));
      }
    }
  }
  if (evictedAudioKeys.length > 0) {
    void deleteCachedTTSAudioKeys(evictedAudioKeys).catch(() => {});
  }
  snapshotVersion += 1;
  if (typeof window !== "undefined") {
    try {
      const out: PersistedTakeMap = {};
      for (const [key, value] of takeMap) out[key] = value;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
    } catch {
      // Storage quota or private-mode failure: keep in-memory state.
    }
  }
  for (const listener of listeners) listener();
}

export function subscribeTTSTakes(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTTSTakesSnapshotVersion(): number {
  ensureLoaded();
  return snapshotVersion;
}

export function takeCacheKey(baseKey: string, take: number): string {
  return take <= 0 ? baseKey : `${baseKey}${TTS_AUDIO_TAKE_DELIMITER}${take}`;
}

export function stripTakeFromCacheKey(cacheKey: string): string {
  const idx = cacheKey.lastIndexOf(TTS_AUDIO_TAKE_DELIMITER);
  if (idx < 0) return cacheKey;
  const suffix = cacheKey.slice(idx + TTS_AUDIO_TAKE_DELIMITER.length);
  return /^\d+$/.test(suffix) ? cacheKey.slice(0, idx) : cacheKey;
}

export function getLineTakeState(baseKey: string): TTSLineTakeState {
  ensureLoaded();
  const normalizedBase = stripTakeFromCacheKey(baseKey);
  return takeMap.get(normalizedBase) ?? DEFAULT_TAKE_STATE;
}

export function getActiveLineTake(baseKey: string): number {
  return getLineTakeState(baseKey).activeTake;
}

/**
 * Apply a specific take index to a keyed voice request.
 * Take 0 preserves the original key and text-hash aliases so existing caches stay valid;
 * Take 1+ uses a take-scoped key with no aliases so it never collides with Take 0.
 */
export function applyTakeToTTSVoiceRequest<T extends CachedTTSVoiceRequest>(request: T, take: number): T {
  const baseKey = stripTakeFromCacheKey(request.cacheKey);
  if (take <= 0) {
    return baseKey === request.cacheKey ? request : { ...request, cacheKey: baseKey };
  }
  return {
    ...request,
    cacheKey: takeCacheKey(baseKey, take),
    cacheAliases: [],
  };
}

/** Apply each line's selected active take to a message's keyed voice requests. */
export function applyActiveTTSTakes<T extends CachedTTSVoiceRequest>(requests: readonly T[]): T[] {
  ensureLoaded();
  return requests.map((request) => {
    const active = getActiveLineTake(request.cacheKey);
    return active > 0 ? applyTakeToTTSVoiceRequest(request, active) : request;
  });
}

/** Allocate and select a brand-new take index for a line without discarding earlier takes. */
export function allocateNextLineTake(baseKey: string): { nextTake: number; previousActiveTake: number } {
  ensureLoaded();
  const key = stripTakeFromCacheKey(baseKey);
  const current = takeMap.get(key) ?? DEFAULT_TAKE_STATE;
  const nextTake = Math.max(0, ...current.takes) + 1;
  const nextState: TTSLineTakeState = {
    takes: [...current.takes, nextTake],
    activeTake: nextTake,
  };
  takeMap.delete(key);
  takeMap.set(key, nextState);
  persistAndNotify({ evict: true, protectedKeys: new Set([key]) });
  return { nextTake, previousActiveTake: current.activeTake };
}

/**
 * Allocate brand-new takes for an entire batch of lines at once, protecting every line in the
 * batch from LRU eviction even on scripts larger than `MAX_TRACKED_LINES`.
 */
export function allocateNextLineTakes(
  baseKeys: readonly string[],
): Array<{ baseKey: string; nextTake: number; previousActiveTake: number }> {
  ensureLoaded();
  const protectedKeys = new Set<string>();
  const results: Array<{ baseKey: string; nextTake: number; previousActiveTake: number }> = [];
  for (const rawKey of baseKeys) {
    const key = stripTakeFromCacheKey(rawKey);
    protectedKeys.add(key);
    const current = takeMap.get(key) ?? DEFAULT_TAKE_STATE;
    const nextTake = Math.max(0, ...current.takes) + 1;
    takeMap.delete(key);
    takeMap.set(key, {
      takes: [...current.takes, nextTake],
      activeTake: nextTake,
    });
    results.push({ baseKey: key, nextTake, previousActiveTake: current.activeTake });
  }
  if (results.length > 0) {
    persistAndNotify({ evict: true, protectedKeys });
  }
  return results;
}

/**
 * Carry take inventory, active take selection, and Take 1+ cached audio blobs from old
 * index-keyed requests to new index-keyed requests when unchanged lines shift position
 * after a script edit (#10313).
 */
export async function migrateLineTakesForRequests(
  previousRequests: readonly CachedTTSVoiceRequest[],
  nextRequests: readonly CachedTTSVoiceRequest[],
): Promise<void> {
  ensureLoaded();
  if (previousRequests.length === 0 || nextRequests.length === 0) return;

  const exactMatchKeys = new Set<string>();
  const nextKeySet = new Set(nextRequests.map((req) => stripTakeFromCacheKey(req.cacheKey)));
  for (const prev of previousRequests) {
    const prevKey = stripTakeFromCacheKey(prev.cacheKey);
    if (nextKeySet.has(prevKey)) {
      exactMatchKeys.add(prevKey);
    }
  }

  // Group unmatched previous requests that have tracked takes by their content-hash alias.
  const unmatchedByAlias = new Map<string, Array<{ baseKey: string; state: TTSLineTakeState }>>();
  for (const prev of previousRequests) {
    const prevKey = stripTakeFromCacheKey(prev.cacheKey);
    if (exactMatchKeys.has(prevKey)) continue;
    const state = takeMap.get(prevKey);
    if (!state) continue;
    const alias = prev.cacheAliases?.[0];
    if (!alias) continue;
    const bucket = unmatchedByAlias.get(alias);
    const entry = { baseKey: prevKey, state: { takes: [...state.takes], activeTake: state.activeTake } };
    if (bucket) bucket.push(entry);
    else unmatchedByAlias.set(alias, [entry]);
  }
  if (unmatchedByAlias.size === 0) return;

  const protectedKeys = new Set<string>(nextKeySet);
  const oldKeysToDelete: string[] = [];
  let changed = false;

  for (const next of nextRequests) {
    const nextKey = stripTakeFromCacheKey(next.cacheKey);
    if (exactMatchKeys.has(nextKey)) continue;
    const alias = next.cacheAliases?.[0];
    if (!alias) continue;
    const bucket = unmatchedByAlias.get(alias);
    const matched = bucket?.shift();
    if (!matched) continue;

    for (const take of matched.state.takes) {
      if (take <= 0) continue;
      const oldTakeKey = takeCacheKey(matched.baseKey, take);
      const newTakeKey = takeCacheKey(nextKey, take);
      const blob = await getCachedTTSAudioBlob(oldTakeKey);
      if (blob) {
        await setCachedTTSAudioBlob(newTakeKey, blob);
      }
      oldKeysToDelete.push(oldTakeKey);
    }

    takeMap.delete(matched.baseKey);
    takeMap.set(nextKey, matched.state);
    changed = true;
  }

  if (oldKeysToDelete.length > 0) {
    await deleteCachedTTSAudioKeys(oldKeysToDelete);
  }
  if (changed) {
    persistAndNotify({ evict: false, protectedKeys });
  }
}

/** Switch which take is active (played by default by Speak) for a line. */
export function selectLineTake(baseKey: string, take: number): void {
  ensureLoaded();
  const key = stripTakeFromCacheKey(baseKey);
  const current = takeMap.get(key);
  if (!current || !current.takes.includes(take) || current.activeTake === take) return;
  takeMap.delete(key);
  takeMap.set(key, { takes: current.takes, activeTake: take });
  persistAndNotify();
}

/** Roll back an uncommitted take (for example when synthesis fails or is aborted). */
export function rollbackLineTake(baseKey: string, take: number, previousActiveTake: number): void {
  ensureLoaded();
  const key = stripTakeFromCacheKey(baseKey);
  const current = takeMap.get(key);
  if (!current) return;
  const remaining = current.takes.filter((entry) => entry !== take);
  if (remaining.length === 0 || (remaining.length === 1 && remaining[0] === 0)) {
    takeMap.delete(key);
  } else {
    const active = remaining.includes(previousActiveTake) ? previousActiveTake : remaining[remaining.length - 1]!;
    takeMap.set(key, { takes: remaining, activeTake: active });
  }
  persistAndNotify();
}

/** Delete one take's cached audio blob and remove it from the line's take list. */
export async function removeLineTake(
  baseKey: string,
  take: number,
  baseAliases: readonly string[] = [],
): Promise<void> {
  ensureLoaded();
  const key = stripTakeFromCacheKey(baseKey);
  const deleteKeys = [takeCacheKey(key, take), ...(take <= 0 ? baseAliases : [])];
  await deleteCachedTTSAudioKeys(deleteKeys);
  const current = takeMap.get(key);
  if (!current) return;
  const remaining = current.takes.filter((entry) => entry !== take);
  if (remaining.length === 0 || (remaining.length === 1 && remaining[0] === 0)) {
    takeMap.delete(key);
  } else {
    const active = remaining.includes(current.activeTake)
      ? current.activeTake
      : remaining[Math.max(0, remaining.length - 1)]!;
    takeMap.set(key, { takes: remaining, activeTake: active });
  }
  persistAndNotify();
}

/** Collect every take cache key (Take 0 + aliases + Take 1..N) so Clear cached voice removes all takes. */
export function collectAllTakeCacheRequests(
  requests: readonly CachedTTSVoiceRequest[],
): Array<Pick<CachedTTSVoiceRequest, "cacheKey" | "cacheAliases">> {
  ensureLoaded();
  const expanded: Array<Pick<CachedTTSVoiceRequest, "cacheKey" | "cacheAliases">> = [];
  for (const request of requests) {
    const baseKey = stripTakeFromCacheKey(request.cacheKey);
    expanded.push({ cacheKey: baseKey, cacheAliases: request.cacheAliases });
    const state = takeMap.get(baseKey);
    if (state) {
      for (const take of state.takes) {
        if (take > 0) expanded.push({ cacheKey: takeCacheKey(baseKey, take), cacheAliases: [] });
      }
    }
  }
  return expanded;
}

/** Clear take metadata for the given base keys (called after Clear cached voice). */
export function clearLineTakes(baseKeys: readonly string[]): void {
  ensureLoaded();
  let changed = false;
  for (const rawKey of baseKeys) {
    const key = stripTakeFromCacheKey(rawKey);
    if (takeMap.delete(key)) changed = true;
  }
  if (changed) persistAndNotify();
}

/** Test helper for resetting module state between assertions. */
export function __resetTTSTakesForTests() {
  takeMap = new Map();
  loaded = true;
  snapshotVersion = 0;
  listeners.clear();
}
