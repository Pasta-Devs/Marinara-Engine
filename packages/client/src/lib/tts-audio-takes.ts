// Per-line TTS audio takes store (#10313)
// Keeps multiple regenerated audio takes cached per voice line without
// discarding previous attempts, and selects which take Speak plays by default.
import { deleteCachedTTSAudioKeys, listCachedTTSAudioFamilies, moveCachedTTSAudioFamily } from "./tts-audio-cache";
import type { CachedTTSVoiceRequest } from "./tts-dialogue";

const STORAGE_KEY = "marinara:tts-audio-takes-v1";
const MAX_TRACKED_LINES = 300;
const MAX_EARLIER_TAKES = 20;
export const TTS_AUDIO_TAKE_DELIMITER = ":take:";

/** A take of the line from before its text or voice changed, with all it needs to be read again as it was. */
export type TTSEarlierTake = Pick<
  CachedTTSVoiceRequest,
  "cacheKey" | "cacheAliases" | "text" | "voice" | "speaker" | "characterId" | "tone" | "narrator"
>;

export interface TTSLineTakeState {
  /** Available take indices, sorted ascending (e.g. [0, 1, 2]). */
  takes: number[];
  /** Selected take index (always present in `takes`). */
  activeTake: number;
  /** Takes from before the line changed, oldest first. */
  earlier?: TTSEarlierTake[];
  /** The `cacheKey` of the selected earlier take. While set, it plays instead of `activeTake`. */
  activeEarlier?: string;
}

type PersistedTakeMap = Record<string, TTSLineTakeState>;

const DEFAULT_TAKE_STATE: TTSLineTakeState = Object.freeze({ takes: [0], activeTake: 0 });
const listeners = new Set<() => void>();
let loaded = false;
let storageListenerAttached = false;
let takeMap = new Map<string, TTSLineTakeState>();
/** Keys modified locally whose changes have not yet been successfully persisted to localStorage. */
const pendingLocalKeys = new Set<string>();
let snapshotVersion = 0;

/** The same line with other takes; its earlier takes stay. */
function withTakes(state: TTSLineTakeState, takes: number[], activeTake: number, activeEarlier?: string) {
  const next: TTSLineTakeState = { takes, activeTake };
  if (state.earlier?.length) next.earlier = state.earlier;
  if (activeEarlier && state.earlier?.some((take) => take.cacheKey === activeEarlier)) {
    next.activeEarlier = activeEarlier;
  }
  return next;
}

/** A line with only its first take needs no record. */
function isUntracked(state: TTSLineTakeState): boolean {
  return state.takes.every((take) => take === 0) && !state.earlier?.length;
}

function isOptionalString(value: unknown): value is string | undefined {
  return value === undefined || typeof value === "string";
}

function isEarlierTake(value: unknown): value is TTSEarlierTake {
  if (!value || typeof value !== "object") return false;
  const take = value as Record<string, unknown>;
  return (
    typeof take.cacheKey === "string" &&
    typeof take.text === "string" &&
    (take.cacheAliases === undefined || Array.isArray(take.cacheAliases)) &&
    isOptionalString(take.voice) &&
    isOptionalString(take.speaker) &&
    isOptionalString(take.characterId) &&
    isOptionalString(take.tone)
  );
}

function earlierTakeOf(request: CachedTTSVoiceRequest, take: number): TTSEarlierTake {
  const { cacheKey, cacheAliases, text, voice, speaker, characterId, tone, narrator } = applyTakeToTTSVoiceRequest(
    request,
    take,
  );
  return { cacheKey, cacheAliases, text, voice, speaker, characterId, tone, narrator };
}

/** Audio keys of a line's clips. A first take is also stored under its aliases. */
const audioKeysOf = (clips: readonly Pick<CachedTTSVoiceRequest, "cacheKey" | "cacheAliases">[] = []): string[] =>
  clips.flatMap((clip) => [clip.cacheKey, ...(clip.cacheAliases ?? [])]);

function earlierTakeKeys(state: TTSLineTakeState | undefined): string[] {
  return audioKeysOf(state?.earlier);
}

function normalizeTakeState(raw: unknown): TTSLineTakeState | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as { takes?: unknown; activeTake?: unknown; earlier?: unknown; activeEarlier?: unknown };
  const takes = Array.isArray(record.takes)
    ? [
        ...new Set(record.takes.filter((n): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0)),
      ].sort((a, b) => a - b)
    : [];
  if (takes.length === 0) return null;
  const activeTake =
    typeof record.activeTake === "number" && takes.includes(record.activeTake) ? record.activeTake : takes[0]!;
  const earlier = Array.isArray(record.earlier) ? record.earlier.filter(isEarlierTake) : [];
  const state = withTakes(
    { takes, activeTake, earlier },
    takes,
    activeTake,
    typeof record.activeEarlier === "string" ? record.activeEarlier : undefined,
  );
  return isUntracked(state) ? null : state;
}

function parsePersistedTakeMap(raw: string | null): Map<string, TTSLineTakeState> | null {
  if (!raw) return new Map();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const map = new Map<string, TTSLineTakeState>();
    for (const [key, value] of Object.entries(parsed as PersistedTakeMap)) {
      const normalized = normalizeTakeState(value);
      if (normalized) map.set(key, normalized);
    }
    return map;
  } catch {
    return null;
  }
}

function readStorageTakeMap(): Map<string, TTSLineTakeState> | null {
  if (typeof window === "undefined") return null;
  try {
    return parsePersistedTakeMap(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function attachStorageListener() {
  if (storageListenerAttached || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    // Read the current stored value instead of event.newValue so a queued older storage event
    // cannot overwrite a newer take selection already persisted by this tab.
    const external = readStorageTakeMap();
    if (!external) return;
    if (pendingLocalKeys.size > 0) {
      const merged = new Map<string, TTSLineTakeState>();
      for (const [key, value] of external) {
        if (!pendingLocalKeys.has(key)) merged.set(key, value);
      }
      for (const key of pendingLocalKeys) {
        const local = takeMap.get(key);
        if (local) merged.set(key, local);
      }
      takeMap = merged;
    } else {
      takeMap = external;
    }
    snapshotVersion += 1;
    for (const listener of listeners) listener();
  });
}

function ensureLoaded() {
  attachStorageListener();
  if (loaded) return;
  loaded = true;
  const stored = readStorageTakeMap();
  if (stored) takeMap = stored;
}

/**
 * Merge the latest persisted map from localStorage before writing so updates to one message
 * in this tab never overwrite selections made for other messages in another tab.
 */
function mergeFromLatestStorage(touchedKeys: ReadonlySet<string>): void {
  const latest = readStorageTakeMap();
  if (!latest) return;
  const merged = new Map<string, TTSLineTakeState>();
  // Keep other tabs' entries for untouched keys in their latest order.
  for (const [key, value] of latest) {
    if (!touchedKeys.has(key)) merged.set(key, value);
  }
  // Apply this tab's exact state (present or deleted) for touched keys.
  for (const key of touchedKeys) {
    const local = takeMap.get(key);
    if (local) merged.set(key, local);
  }
  takeMap = merged;
}

function persistAndNotify(options?: {
  evict?: boolean;
  protectedKeys?: ReadonlySet<string>;
  touchedKeys?: ReadonlySet<string>;
}) {
  if (options?.touchedKeys) {
    for (const key of options.touchedKeys) pendingLocalKeys.add(key);
  }
  if (pendingLocalKeys.size > 0) {
    mergeFromLatestStorage(pendingLocalKeys);
  }
  const evictedAudioKeys: string[] = [];
  if (options?.evict && takeMap.size > MAX_TRACKED_LINES) {
    for (const [key, state] of takeMap) {
      if (takeMap.size <= MAX_TRACKED_LINES) break;
      if (options.protectedKeys?.has(key)) continue;
      takeMap.delete(key);
      pendingLocalKeys.add(key);
      for (const take of state.takes) {
        if (take > 0) evictedAudioKeys.push(takeCacheKey(key, take));
      }
      evictedAudioKeys.push(...earlierTakeKeys(state));
    }
  }
  if (evictedAudioKeys.length > 0) {
    void deleteCachedTTSAudioKeys(evictedAudioKeys).catch(() => {
      // The old audio stays cached until pruning drops it; a later take 1 of the same line may play it.
    });
  }
  snapshotVersion += 1;
  if (typeof window !== "undefined") {
    try {
      const out: PersistedTakeMap = {};
      for (const [key, value] of takeMap) out[key] = value;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
      pendingLocalKeys.clear();
    } catch {
      // Storage quota or private-mode failure: keep pendingLocalKeys so future merges preserve unpersisted takes.
    }
  } else {
    pendingLocalKeys.clear();
  }
  for (const listener of listeners) listener();
}

export function subscribeTTSTakes(listener: () => void): () => void {
  ensureLoaded();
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
    const state = getLineTakeState(request.cacheKey);
    const earlier = state.activeEarlier && state.earlier?.find((take) => take.cacheKey === state.activeEarlier);
    if (earlier) {
      // Named one by one: a stored take has no entry for what it did not set, and must not take that from the new line.
      const { cacheKey, cacheAliases, text, voice, speaker, characterId, tone, narrator } = earlier;
      return { ...request, cacheKey, cacheAliases, text, voice, speaker, characterId, tone, narrator };
    }
    return state.activeTake > 0 ? applyTakeToTTSVoiceRequest(request, state.activeTake) : request;
  });
}

/** A new take, and what was selected before it, for `rollbackLineTake`. */
type AllocatedLineTake = { nextTake: number; previousActiveTake: number; previousActiveEarlier?: string };

/** Allocate and select a brand-new take index for a line without discarding earlier takes. */
export function allocateNextLineTake(baseKey: string): AllocatedLineTake {
  ensureLoaded();
  const key = stripTakeFromCacheKey(baseKey);
  // Refresh from storage in case another tab allocated a take for this same line.
  const latest = readStorageTakeMap();
  const current = latest?.get(key) ?? takeMap.get(key) ?? DEFAULT_TAKE_STATE;
  const nextTake = Math.max(0, ...current.takes) + 1;
  const nextState = withTakes(current, [...current.takes, nextTake], nextTake);
  takeMap.delete(key);
  takeMap.set(key, nextState);
  const touched = new Set([key]);
  persistAndNotify({ evict: true, protectedKeys: touched, touchedKeys: touched });
  return { nextTake, previousActiveTake: current.activeTake, previousActiveEarlier: current.activeEarlier };
}

/**
 * Allocate brand-new takes for an entire batch of lines at once, protecting every line in the
 * batch from LRU eviction even on scripts larger than `MAX_TRACKED_LINES`.
 */
export function allocateNextLineTakes(baseKeys: readonly string[]): Array<AllocatedLineTake & { baseKey: string }> {
  ensureLoaded();
  const latest = readStorageTakeMap();
  const protectedKeys = new Set<string>();
  const results: Array<AllocatedLineTake & { baseKey: string }> = [];
  for (const rawKey of baseKeys) {
    const key = stripTakeFromCacheKey(rawKey);
    protectedKeys.add(key);
    const current = latest?.get(key) ?? takeMap.get(key) ?? DEFAULT_TAKE_STATE;
    const nextTake = Math.max(0, ...current.takes) + 1;
    takeMap.delete(key);
    takeMap.set(key, withTakes(current, [...current.takes, nextTake], nextTake));
    results.push({
      baseKey: key,
      nextTake,
      previousActiveTake: current.activeTake,
      previousActiveEarlier: current.activeEarlier,
    });
  }
  if (results.length > 0) {
    persistAndNotify({ evict: true, protectedKeys, touchedKeys: protectedKeys });
  }
  return results;
}

export interface MigrateLineTakesOptions {
  /**
   * Optional surviving-row mapping: `originIndices[nextIndex]` gives the index in `previousRequests`
   * that row `nextIndex` came from (or `undefined` for newly added rows). Disambiguates repeated
   * identical lines when an earlier copy is deleted.
   */
  originIndices?: readonly (number | undefined)[];
  /** Previous and next index of clips whose line goes on without them: that clip takes over their recorded takes. */
  merged?: readonly (readonly [number, number])[];
  /** Remove takes and Take 1+ cached audio for previous requests that did not carry over. */
  purgeObsolete?: boolean;
}

/**
 * Carry take inventory, active take selection, and Take 1+ cached audio blobs from old
 * index-keyed requests to new index-keyed requests when unchanged lines shift position
 * after a script edit (#10313). With `originIndices`, a line whose text or voice changed keeps its
 * recorded takes as earlier takes. Runs one at a time, so quick changes in a row build on each other.
 */
export function migrateLineTakesForRequests(
  previousRequests: readonly CachedTTSVoiceRequest[],
  nextRequests: readonly CachedTTSVoiceRequest[],
  options: MigrateLineTakesOptions = {},
): Promise<void> {
  const run = migrationQueue.then(() => migrateLineTakes(previousRequests, nextRequests, options));
  migrationQueue = run.catch(() => undefined);
  return run;
}

let migrationQueue: Promise<unknown> = Promise.resolve();

/** Resolves once the takes of every change so far are in place, so clearing them misses none. */
export async function settleLineTakeMigrations(): Promise<void> {
  await migrationQueue;
}

async function migrateLineTakes(
  previousRequests: readonly CachedTTSVoiceRequest[],
  nextRequests: readonly CachedTTSVoiceRequest[],
  options: MigrateLineTakesOptions,
): Promise<void> {
  ensureLoaded();
  if (previousRequests.length === 0) return;

  const latest = readStorageTakeMap();
  if (latest) {
    for (const [k, v] of latest) {
      if (!takeMap.has(k)) takeMap.set(k, v);
    }
  }

  const prevKeys = previousRequests.map((req) => stripTakeFromCacheKey(req.cacheKey));
  const nextKeys = nextRequests.map((req) => stripTakeFromCacheKey(req.cacheKey));

  // Build planned moves: (prevIndex -> nextIndex).
  const moves: Array<{ prevIndex: number; nextIndex: number }> = [];
  const consumedPrev = new Set<number>();
  const matchedNext = new Set<number>();
  // Lines that are still there but read another text or voice.
  const changedLines: Array<{ prevIndex: number; nextIndex: number }> = [];

  if (options.originIndices && options.originIndices.length === nextRequests.length) {
    for (let nextIndex = 0; nextIndex < nextRequests.length; nextIndex += 1) {
      const origin = options.originIndices[nextIndex];
      if (origin === undefined || origin < 0 || origin >= previousRequests.length || consumedPrev.has(origin)) continue;
      const prevReq = previousRequests[origin]!;
      const nextReq = nextRequests[nextIndex]!;
      // Only carry takes when the line's spoken content/voice signature stayed identical.
      const prevAlias = prevReq.cacheAliases?.[0];
      const nextAlias = nextReq.cacheAliases?.[0];
      if (prevKeys[origin] === nextKeys[nextIndex] || (prevAlias && prevAlias === nextAlias)) {
        consumedPrev.add(origin);
        matchedNext.add(nextIndex);
        moves.push({ prevIndex: origin, nextIndex });
      } else {
        consumedPrev.add(origin);
        changedLines.push({ prevIndex: origin, nextIndex });
      }
    }
    for (const [prevIndex, nextIndex] of options.merged ?? []) {
      if (consumedPrev.has(prevIndex)) continue;
      consumedPrev.add(prevIndex);
      changedLines.push({ prevIndex, nextIndex });
    }
  } else {
    // Fallback when no row-origin map is provided (for example Re-extract): exact key match first, then alias FIFO.
    const nextByKey = new Map<string, number[]>();
    nextKeys.forEach((key, idx) => {
      const list = nextByKey.get(key);
      if (list) list.push(idx);
      else nextByKey.set(key, [idx]);
    });
    for (let prevIndex = 0; prevIndex < previousRequests.length; prevIndex += 1) {
      const exactNext = nextByKey.get(prevKeys[prevIndex]!)?.shift();
      if (exactNext !== undefined) {
        consumedPrev.add(prevIndex);
        matchedNext.add(exactNext);
        moves.push({ prevIndex, nextIndex: exactNext });
      }
    }
    const unmatchedByAlias = new Map<string, number[]>();
    for (let prevIndex = 0; prevIndex < previousRequests.length; prevIndex += 1) {
      if (consumedPrev.has(prevIndex)) continue;
      const alias = previousRequests[prevIndex]!.cacheAliases?.[0];
      if (!alias) continue;
      const bucket = unmatchedByAlias.get(alias);
      if (bucket) bucket.push(prevIndex);
      else unmatchedByAlias.set(alias, [prevIndex]);
    }
    for (let nextIndex = 0; nextIndex < nextRequests.length; nextIndex += 1) {
      if (matchedNext.has(nextIndex)) continue;
      const alias = nextRequests[nextIndex]!.cacheAliases?.[0];
      if (!alias) continue;
      const prevIndex = unmatchedByAlias.get(alias)?.shift();
      if (prevIndex !== undefined) {
        consumedPrev.add(prevIndex);
        matchedNext.add(nextIndex);
        moves.push({ prevIndex, nextIndex });
      }
    }
  }

  // Snapshot previous states so cyclic/overlapping key renames (for example deleting row 0 of [A, A])
  // never overwrite a source entry before it is moved.
  const prevSnapshots = new Map<string, TTSLineTakeState>();
  for (const prevKey of prevKeys) {
    const state = takeMap.get(prevKey);
    if (state) prevSnapshots.set(prevKey, withTakes(state, [...state.takes], state.activeTake, state.activeEarlier));
  }

  const cachedFamilies = changedLines.length > 0 ? await listCachedTTSAudioFamilies() : new Set<string>();
  const carriedStates = changedLines.map(({ prevIndex, nextIndex }) => {
    const nextKey = nextKeys[nextIndex]!;
    const state = prevSnapshots.get(prevKeys[prevIndex]!) ?? DEFAULT_TAKE_STATE;
    const recorded = [
      ...(state.earlier ?? []),
      ...state.takes.map((take) => earlierTakeOf(previousRequests[prevIndex]!, take)),
    ].filter((take) => [take.cacheKey, ...(take.cacheAliases ?? [])].some((key) => cachedFamilies.has(key)));
    // Changed back to how it was: those takes are the line's own again.
    const own = recorded
      .filter((take) => stripTakeFromCacheKey(take.cacheKey) === nextKey)
      .map((take) => (take.cacheKey === nextKey ? 0 : Number(take.cacheKey.slice(take.cacheKey.lastIndexOf(":") + 1))));
    return {
      prevKey: prevKeys[prevIndex]!,
      nextKey,
      own,
      earlier: recorded.filter((take) => stripTakeFromCacheKey(take.cacheKey) !== nextKey),
    };
  });

  const touchedKeys = new Set<string>();
  const protectedKeys = new Set<string>(nextKeys);
  const stagingToken = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const stagedMoves: Array<{
    fromKey: string;
    toKey: string;
    tempKey: string;
    state: TTSLineTakeState;
  }> = [];

  for (const { prevIndex, nextIndex } of moves) {
    const fromKey = prevKeys[prevIndex]!;
    const toKey = nextKeys[nextIndex]!;
    const state = prevSnapshots.get(fromKey);
    if (!state || fromKey === toKey) continue;
    stagedMoves.push({
      fromKey,
      toKey,
      tempKey: `${fromKey}:migrate:${stagingToken}:${nextIndex}`,
      state,
    });
  }

  // Phase 1: move source Take 1+ blobs to temporary staging keys so overlapping targets cannot collide.
  for (const move of stagedMoves) {
    for (const take of move.state.takes) {
      if (take <= 0) continue;
      await moveCachedTTSAudioFamily(takeCacheKey(move.fromKey, take), takeCacheKey(move.tempKey, take));
    }
  }

  // Earlier recordings that lose their line. Another line can still have the same one, so they are deleted at the end.
  const droppedTakes: TTSEarlierTake[] = [];

  // Phase 2: purge obsolete (unmigrated) previous take families if requested.
  let changed = false;
  if (options.purgeObsolete) {
    for (let prevIndex = 0; prevIndex < previousRequests.length; prevIndex += 1) {
      if (consumedPrev.has(prevIndex)) continue;
      const obsoleteKey = prevKeys[prevIndex]!;
      const obsoleteState = prevSnapshots.get(obsoleteKey);
      if (!obsoleteState) continue;
      const deleteKeys = obsoleteState.takes.filter((take) => take > 0).map((take) => takeCacheKey(obsoleteKey, take));
      droppedTakes.push(...(obsoleteState.earlier ?? []));
      if (deleteKeys.length > 0) {
        await deleteCachedTTSAudioKeys(deleteKeys);
      }
      if (takeMap.delete(obsoleteKey)) {
        touchedKeys.add(obsoleteKey);
        changed = true;
      }
    }
  }

  for (const { prevKey } of carriedStates) {
    if (takeMap.delete(prevKey)) {
      touchedKeys.add(prevKey);
      changed = true;
    }
  }

  // Remove old keys of moved entries before writing their new keys.
  for (const move of stagedMoves) {
    if (takeMap.delete(move.fromKey)) {
      touchedKeys.add(move.fromKey);
      changed = true;
    }
  }

  // Phase 3: move staged blobs to their final target keys and record their new take state.
  for (const move of stagedMoves) {
    for (const take of move.state.takes) {
      if (take <= 0) continue;
      await moveCachedTTSAudioFamily(takeCacheKey(move.tempKey, take), takeCacheKey(move.toKey, take));
    }
    takeMap.set(move.toKey, move.state);
    touchedKeys.add(move.toKey);
    changed = true;
  }

  for (const { nextKey, own, earlier } of carriedStates) {
    // Read only now: a line that is gone or moved away no longer holds its takes under this key.
    const current = takeMap.get(nextKey);
    const takes = [...new Set([...own, ...(current?.takes ?? [])])].sort((a, b) => a - b);
    if (takes.length === 0) takes.push(0);
    const allEarlier = [...(current?.earlier ?? []), ...earlier];
    const kept = allEarlier.slice(-MAX_EARLIER_TAKES);
    // Over the limit the oldest ones go with their audio, or Clear all takes could not find it any more.
    droppedTakes.push(...allEarlier.slice(0, -MAX_EARLIER_TAKES));
    const state = withTakes(
      { takes, activeTake: 0, earlier: kept },
      takes,
      own.at(-1) ?? current?.activeTake ?? 0,
      own.length ? undefined : current?.activeEarlier,
    );
    if (isUntracked(state)) continue;
    takeMap.set(nextKey, state);
    touchedKeys.add(nextKey);
    changed = true;
  }

  if (droppedTakes.length > 0) {
    // An alias names only text and voice, so a line that stays can play a clip under it, now or as an earlier take.
    const usedKeys = new Set(audioKeysOf(nextRequests));
    for (const [key, state] of takeMap) {
      for (const take of state.takes) usedKeys.add(takeCacheKey(key, take));
      for (const earlierKey of earlierTakeKeys(state)) usedKeys.add(earlierKey);
    }
    await deleteCachedTTSAudioKeys(audioKeysOf(droppedTakes).filter((key) => !usedKeys.has(key)));
  }

  if (changed) {
    persistAndNotify({ evict: false, protectedKeys, touchedKeys });
  }
}

/** Switch which take is active (played by default by Speak) for a line. */
export function selectLineTake(baseKey: string, take: number): void {
  ensureLoaded();
  const key = stripTakeFromCacheKey(baseKey);
  const latest = readStorageTakeMap();
  const current = latest?.get(key) ?? takeMap.get(key);
  if (!current || !current.takes.includes(take) || (current.activeTake === take && !current.activeEarlier)) return;
  takeMap.delete(key);
  takeMap.set(key, withTakes(current, current.takes, take));
  persistAndNotify({ touchedKeys: new Set([key]) });
}

/** Play an earlier take of the line (see `TTSLineTakeState.earlier`) by default. */
export function selectEarlierLineTake(baseKey: string, earlierKey: string): void {
  ensureLoaded();
  const key = stripTakeFromCacheKey(baseKey);
  const current = readStorageTakeMap()?.get(key) ?? takeMap.get(key);
  if (!current?.earlier?.some((take) => take.cacheKey === earlierKey)) return;
  takeMap.delete(key);
  takeMap.set(key, withTakes(current, current.takes, current.activeTake, earlierKey));
  persistAndNotify({ touchedKeys: new Set([key]) });
}

/** Delete an earlier take of the line and its audio. The line's current version plays afterwards. */
export async function removeEarlierLineTake(baseKey: string, earlierKey: string): Promise<void> {
  ensureLoaded();
  const key = stripTakeFromCacheKey(baseKey);
  const stateNow = () => readStorageTakeMap()?.get(key) ?? takeMap.get(key);
  const removed = stateNow()?.earlier?.find((take) => take.cacheKey === earlierKey);
  if (!removed) return;
  await deleteCachedTTSAudioKeys([removed.cacheKey, ...(removed.cacheAliases ?? [])]);
  const current = stateNow();
  if (!current) return;
  const earlier = current.earlier?.filter((take) => take.cacheKey !== earlierKey);
  const next = withTakes({ ...current, earlier }, current.takes, current.activeTake, current.activeEarlier);
  if (isUntracked(next)) takeMap.delete(key);
  else takeMap.set(key, next);
  persistAndNotify({ touchedKeys: new Set([key]) });
}

/** Roll back an uncommitted take (for example when synthesis fails or is aborted). */
export function rollbackLineTake(
  baseKey: string,
  take: number,
  previousActiveTake: number,
  previousActiveEarlier?: string,
): void {
  ensureLoaded();
  const key = stripTakeFromCacheKey(baseKey);
  const latest = readStorageTakeMap();
  const current = latest?.get(key) ?? takeMap.get(key);
  if (!current) return;
  const remaining = current.takes.filter((entry) => entry !== take);
  // The current version always has a take to make, also when only earlier ones have audio.
  if (remaining.length === 0) remaining.push(0);
  if (!current.earlier?.length && remaining.every((entry) => entry === 0)) {
    takeMap.delete(key);
  } else {
    const active =
      current.activeTake !== take
        ? current.activeTake
        : remaining.includes(previousActiveTake)
          ? previousActiveTake
          : remaining[remaining.length - 1]!;
    // Another take picked in the meantime stays picked.
    const earlier = current.activeEarlier ?? (current.activeTake === take ? previousActiveEarlier : undefined);
    takeMap.set(key, withTakes(current, remaining, active, earlier));
  }
  persistAndNotify({ touchedKeys: new Set([key]) });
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
  const latest = readStorageTakeMap();
  const current = latest?.get(key) ?? takeMap.get(key);
  if (!current) return;
  const remaining = current.takes.filter((entry) => entry !== take);
  // The current version always has a take to make, also when only earlier ones have audio.
  if (remaining.length === 0) remaining.push(0);
  if (!current.earlier?.length && remaining.every((entry) => entry === 0)) {
    takeMap.delete(key);
  } else {
    const active = remaining.includes(current.activeTake)
      ? current.activeTake
      : remaining[Math.max(0, remaining.length - 1)]!;
    takeMap.set(key, withTakes(current, remaining, active, current.activeEarlier));
  }
  persistAndNotify({ touchedKeys: new Set([key]) });
}

/** Collect every take cache key (Take 0 + aliases + Take 1..N) so Clear cached voice removes all takes. */
export function collectAllTakeCacheRequests(
  requests: readonly CachedTTSVoiceRequest[],
): Array<Pick<CachedTTSVoiceRequest, "cacheKey" | "cacheAliases">> {
  ensureLoaded();
  const latest = readStorageTakeMap();
  const expanded: Array<Pick<CachedTTSVoiceRequest, "cacheKey" | "cacheAliases">> = [];
  for (const request of requests) {
    const baseKey = stripTakeFromCacheKey(request.cacheKey);
    expanded.push({ cacheKey: baseKey, cacheAliases: request.cacheAliases });
    const state = latest?.get(baseKey) ?? takeMap.get(baseKey);
    if (state) {
      for (const take of state.takes) {
        if (take > 0) expanded.push({ cacheKey: takeCacheKey(baseKey, take), cacheAliases: [] });
      }
      expanded.push(...(state.earlier ?? []));
    }
  }
  return expanded;
}

/** Clear take metadata for the given base keys (called after Clear cached voice). */
export function clearLineTakes(baseKeys: readonly string[]): void {
  ensureLoaded();
  const touched = new Set<string>();
  let changed = false;
  for (const rawKey of baseKeys) {
    const key = stripTakeFromCacheKey(rawKey);
    touched.add(key);
    if (takeMap.delete(key)) changed = true;
  }
  if (changed) persistAndNotify({ touchedKeys: touched });
}

/**
 * Clear all tracked takes (including those belonging to earlier edited script versions) for a
 * message and delete their Take 1+ cached audio clips (#10313).
 */
export async function clearLineTakesForMessage(messageId: string): Promise<void> {
  ensureLoaded();
  if (!messageId) return;
  const prefix = `chat-voice-line-v2:${messageId}:`;
  const latest = readStorageTakeMap();
  const combined = new Map<string, TTSLineTakeState>(latest ?? takeMap);
  for (const [k, v] of takeMap) combined.set(k, v);

  const deleteAudioKeys: string[] = [];
  const touched = new Set<string>();
  for (const [key, state] of combined) {
    if (!key.startsWith(prefix)) continue;
    touched.add(key);
    for (const take of state.takes) {
      if (take > 0) deleteAudioKeys.push(takeCacheKey(key, take));
    }
    deleteAudioKeys.push(...earlierTakeKeys(state));
    takeMap.delete(key);
  }
  if (deleteAudioKeys.length > 0) {
    await deleteCachedTTSAudioKeys(deleteAudioKeys);
  }
  if (touched.size > 0) {
    persistAndNotify({ touchedKeys: touched });
  }
}

/** Test helper for resetting module state between assertions. */
export function __resetTTSTakesForTests() {
  takeMap = new Map();
  pendingLocalKeys.clear();
  loaded = true;
  storageListenerAttached = false;
  snapshotVersion = 0;
  listeners.clear();
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors in tests.
    }
  }
}
