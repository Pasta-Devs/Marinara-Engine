import { isIosWebKitBrowser } from "./generation-stream-policy";

const DB_NAME = "marinara-tts-audio-cache";
const DB_VERSION = 2;
const STORE_NAME = "voiceLines";
const META_STORE_NAME = "voiceLineMeta";
const MAX_MEMORY_ENTRIES = 150;
// #5889: iOS WebKit deliberately has no persistent tier, so the memory tier
// is the ONLY tier there - and 150 entries with no byte bound can hold
// hundreds of MB of live blobs in the web-content process. The count cap
// stays; the byte cap is what actually protects Safari.
const MAX_MEMORY_BYTES = 64 * 1024 * 1024;
// Keep recent clips ready for replay. Only a confirmed copy in IndexedDB
// counts toward this smaller limit, so an unavailable or full store is safe.
const MAX_SAVED_CLIP_MEMORY_BYTES = 4 * 1024 * 1024;
const MAX_PERSISTENT_ENTRIES = 750;
const MAX_PERSISTENT_BYTES = 100 * 1024 * 1024;
const PERSISTENT_PRUNE_THROTTLE_MS = 30_000;
/** Keys under this prefix hold the Roleplay speaker extractor's answer for a message, kept beside its clips under
 *  the same limits. They are not clips, so the clip listings leave them out. */
export const TTS_SPEAKER_SEGMENTS_KEY_PREFIX = "tts-speaker-segments-v1:";
/** User-edited speaker scripts live under a dedicated prefix so Clear cached voice drops auto-extractions
 *  and audio clips without discarding manual script edits (#10313). */
export const TTS_EDITED_SPEAKER_SEGMENTS_KEY_PREFIX = "tts-edited-speaker-segments-v1:";
const isVoiceClip = ({ key }: { key: string }) =>
  !key.startsWith(TTS_SPEAKER_SEGMENTS_KEY_PREFIX) && !key.startsWith(TTS_EDITED_SPEAKER_SEGMENTS_KEY_PREFIX);

type CachedVoiceLine = {
  key: string;
  blob: Blob;
  createdAt: number;
  lastUsedAt: number;
  size: number;
};

type CachedVoiceLineMeta = Omit<CachedVoiceLine, "blob">;
export type CachedTTSAudioMeta = CachedVoiceLineMeta;
export type CachedTTSAudioExportEntry = CachedVoiceLineMeta & {
  blob: Blob;
};

type MemoryEntry = { blob: Blob; saved: boolean };
const memoryCache = new Map<string, MemoryEntry>();
let memoryCacheBytes = 0;
const inFlight = new Map<string, Promise<Blob>>();
// A cleared clip cannot be restored by its in-flight generation. Keep versions
// per key so clearing one message does not discard unrelated synthesis work.
const cachePurgeEpochs = new Map<string, number>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
let lastPersistentPruneAt = 0;

function cacheFamilyKey(key: string): string {
  if (key.startsWith("tts-request-v1:")) {
    try {
      const parts: unknown = JSON.parse(key.slice("tts-request-v1:".length));
      if (Array.isArray(parts) && typeof parts[0] === "string") return parts[0];
    } catch {
      // A caller's ordinary key may happen to start with the reserved prefix.
    }
  }
  return key;
}

export function shouldUsePersistentTTSAudioCache(userAgent: string, platform: string, maxTouchPoints: number): boolean {
  return !isIosWebKitBrowser(userAgent, platform, maxTouchPoints);
}

// One voice line is stored under its primary key AND alias keys, all sharing
// the same physical Blob - the byte budget must count each Blob once, or
// aliases would book a 10MB line as 30MB and evict real audio early. The
// reference scans are bounded by MAX_MEMORY_ENTRIES.
function blobReferencedByAnotherKey(key: string, blob: Blob): boolean {
  for (const [otherKey, { blob: otherBlob }] of memoryCache) {
    if (otherKey !== key && otherBlob === blob) return true;
  }
  return false;
}

function dropFromMemory(key: string) {
  const existing = memoryCache.get(key)?.blob;
  memoryCache.delete(key);
  if (existing && !blobReferencedByAnotherKey(key, existing)) memoryCacheBytes -= existing.size;
}

function rememberInMemory(key: string, entry: MemoryEntry) {
  const { blob, saved } = entry;
  if (saved && isVoiceClip({ key }) && blob.size > MAX_SAVED_CLIP_MEMORY_BYTES) return;
  dropFromMemory(key);
  // A single blob over the whole-tier budget must never enter the cache -
  // it would evict everything else and still bust the cap.
  if (blob.size > MAX_MEMORY_BYTES) return;
  if (!blobReferencedByAnotherKey(key, blob)) memoryCacheBytes += blob.size;
  memoryCache.set(key, entry);
  while (memoryCache.size > MAX_MEMORY_ENTRIES || memoryCacheBytes > MAX_MEMORY_BYTES) {
    const oldest = memoryCache.keys().next().value;
    if (!oldest) break;
    dropFromMemory(oldest);
  }
  if (saved) trimSavedClips();
}

function trimSavedClips() {
  if (memoryCacheBytes <= MAX_SAVED_CLIP_MEMORY_BYTES) return;

  let remaining = MAX_SAVED_CLIP_MEMORY_BYTES;
  const kept = new Set<Blob>();
  for (const [savedKey, { blob: clip, saved }] of [...memoryCache].reverse()) {
    if (!saved || !isVoiceClip({ key: savedKey }) || kept.has(clip)) continue;
    if (clip.size > remaining) {
      dropFromMemory(savedKey);
      continue;
    }
    remaining -= clip.size;
    kept.add(clip);
  }
}

/** The production memory read: a hit refreshes Map recency, making the tier LRU. */
function readFromMemory(key: string): Blob | null {
  const hit = memoryCache.get(key);
  if (!hit) return null;
  memoryCache.delete(key);
  memoryCache.set(key, hit);
  return hit.blob;
}

/** Test seams for the regression lane; production code never calls these. */
export function __rememberTTSAudioInMemoryForTests(key: string, blob: Blob) {
  rememberInMemory(key, { blob, saved: false });
}
export function __readTTSAudioFromMemoryForTests(key: string): Blob | null {
  return readFromMemory(key);
}
export function __ttsMemoryCacheStatsForTests(): { entries: number; bytes: number } {
  return { entries: memoryCache.size, bytes: memoryCacheBytes };
}
export function __resetTTSMemoryCacheForTests() {
  memoryCache.clear();
  memoryCacheBytes = 0;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function openDb(throwOnError = false): Promise<IDBDatabase | null> {
  if (
    typeof navigator !== "undefined" &&
    !shouldUsePersistentTTSAudioCache(navigator.userAgent, navigator.platform, navigator.maxTouchPoints)
  ) {
    return Promise.resolve(null);
  }
  // Private or sandboxed contexts can throw before there is an IDB request.
  let request: IDBOpenDBRequest;
  try {
    if (typeof indexedDB === "undefined") return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    request = indexedDB.open(DB_NAME, DB_VERSION);
  } catch (error) {
    if (throwOnError) throw error;
    return Promise.resolve(null);
  }

  dbPromise = new Promise((resolve) => {
    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.objectStoreNames.contains(STORE_NAME)
        ? request.transaction?.objectStore(STORE_NAME)
        : db.createObjectStore(STORE_NAME, { keyPath: "key" });

      if (store && !store.indexNames.contains("lastUsedAt")) {
        store.createIndex("lastUsedAt", "lastUsedAt", { unique: false });
      }
      const metaStore = db.objectStoreNames.contains(META_STORE_NAME)
        ? request.transaction?.objectStore(META_STORE_NAME)
        : db.createObjectStore(META_STORE_NAME, { keyPath: "key" });
      if (metaStore && !metaStore.indexNames.contains("lastUsedAt")) {
        metaStore.createIndex("lastUsedAt", "lastUsedAt", { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      resolve(null);
    };
    request.onblocked = () => {
      dbPromise = null;
      resolve(null);
    };
  });

  return dbPromise;
}

function hasMetadataStore(db: IDBDatabase): boolean {
  return db.objectStoreNames.contains(META_STORE_NAME);
}

async function touchPersistentBlobMeta(db: IDBDatabase, record: CachedVoiceLine): Promise<void> {
  if (!hasMetadataStore(db)) return;

  const now = Date.now();
  const tx = db.transaction(META_STORE_NAME, "readwrite");
  tx.objectStore(META_STORE_NAME).put({
    key: record.key,
    createdAt: record.createdAt || now,
    lastUsedAt: now,
    size: record.size || record.blob.size,
  } satisfies CachedVoiceLineMeta);
  await transactionDone(tx);
}

async function prunePersistentCache(db: IDBDatabase): Promise<void> {
  if (!hasMetadataStore(db)) return;

  const now = Date.now();
  if (now - lastPersistentPruneAt < PERSISTENT_PRUNE_THROTTLE_MS) return;
  lastPersistentPruneAt = now;

  const readTx = db.transaction(META_STORE_NAME, "readonly");
  const metas = await requestToPromise<CachedVoiceLineMeta[]>(readTx.objectStore(META_STORE_NAME).getAll());
  await transactionDone(readTx);

  const totalBytes = metas.reduce((sum, meta) => sum + Math.max(0, meta.size || 0), 0);
  const excessEntries = Math.max(0, metas.length - MAX_PERSISTENT_ENTRIES);
  const excessBytes = Math.max(0, totalBytes - MAX_PERSISTENT_BYTES);
  if (excessEntries === 0 && excessBytes === 0) return;

  const byOldest = [...metas].sort((a, b) => (a.lastUsedAt || a.createdAt) - (b.lastUsedAt || b.createdAt));
  const keysToDelete = new Set<string>();
  let bytesFreed = 0;
  for (const meta of byOldest) {
    if (keysToDelete.size >= excessEntries && bytesFreed >= excessBytes) break;
    keysToDelete.add(meta.key);
    bytesFreed += Math.max(0, meta.size || 0);
  }
  if (keysToDelete.size === 0) return;

  const deleteTx = db.transaction([STORE_NAME, META_STORE_NAME], "readwrite");
  const blobStore = deleteTx.objectStore(STORE_NAME);
  const metaStore = deleteTx.objectStore(META_STORE_NAME);
  for (const key of keysToDelete) {
    blobStore.delete(key);
    metaStore.delete(key);
    dropFromMemory(key);
  }
  await transactionDone(deleteTx);
}

async function getPersistentBlob(key: string): Promise<Blob | null> {
  const db = await openDb();
  if (!db) return null;

  try {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const record = await requestToPromise<CachedVoiceLine | undefined>(store.get(key));
    if (!record?.blob) return null;

    void transactionDone(tx).catch(() => {
      // A read that fails to settle still returned its blob.
    });
    void touchPersistentBlobMeta(db, record).catch(() => {
      // Only the last-used time is lost; pruning may drop this line a little early.
    });

    return record.blob;
  } catch {
    return null;
  }
}

async function storeBlob(key: string, blob: Blob, epoch: number, throwOnError = false): Promise<void> {
  // A separate write gets its own entry even when two keys share a Blob. A
  // failed write must keep its memory fallback if the other write succeeds.
  const entry = { blob, saved: false };
  rememberInMemory(key, entry);
  const db = await openDb(throwOnError);
  if (!db || epoch !== (cachePurgeEpochs.get(key) ?? 0)) return;

  try {
    const now = Date.now();
    const record = {
      key,
      blob,
      createdAt: now,
      lastUsedAt: now,
      size: blob.size,
    } satisfies CachedVoiceLine;
    const tx = db.transaction(hasMetadataStore(db) ? [STORE_NAME, META_STORE_NAME] : STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(record);
    if (hasMetadataStore(db)) {
      tx.objectStore(META_STORE_NAME).put({
        key,
        createdAt: now,
        lastUsedAt: now,
        size: blob.size,
      } satisfies CachedVoiceLineMeta);
    }
    await transactionDone(tx);
    entry.saved = true;
    trimSavedClips();
    void prunePersistentCache(db).catch(() => {
      // A save after the 30-second throttle prunes again.
    });
  } catch (err) {
    if (throwOnError) throw err;
    // Memory cache still protects this runtime even if IndexedDB is unavailable.
  }
}

export async function getCachedTTSAudioBlob(key: string): Promise<Blob | null> {
  const memoryHit = readFromMemory(key);
  if (memoryHit) return memoryHit;

  const epoch = cachePurgeEpochs.get(key) ?? 0;
  const family = cacheFamilyKey(key);
  const familyEpoch = cachePurgeEpochs.get(family) ?? 0;
  const persisted = await getPersistentBlob(key);
  const current = epoch === (cachePurgeEpochs.get(key) ?? 0) && familyEpoch === (cachePurgeEpochs.get(family) ?? 0);
  if (persisted && current) rememberInMemory(key, { blob: persisted, saved: true });
  return current ? persisted : null;
}

/** Write or replace a cached entry in both memory and persistent storage (for edited speaker scripts, #10313). */
export async function setCachedTTSAudioBlob(
  key: string,
  blob: Blob,
  options?: { throwOnPersistError?: boolean },
): Promise<void> {
  if (!key) return;
  const nextEpoch = (cachePurgeEpochs.get(key) ?? 0) + 1;
  cachePurgeEpochs.set(key, nextEpoch);
  inFlight.delete(key);
  await storeBlob(key, blob, nextEpoch, options?.throwOnPersistError === true);
}

function remapFamilyKey(key: string, fromFamily: string, toFamily: string): string | null {
  if (key === fromFamily) return toFamily;
  if (key.startsWith("tts-request-v1:")) {
    try {
      const parts: unknown = JSON.parse(key.slice("tts-request-v1:".length));
      if (Array.isArray(parts) && parts[0] === fromFamily && typeof parts[1] === "string") {
        return ttsRequestCacheKey(toFamily, parts[1]);
      }
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Move all cached blobs belonging to `fromFamily` (both bare family keys and identity-qualified
 * `tts-request-v1:` entries across memory and IndexedDB) to `toFamily`, then remove `fromFamily`.
 */
export async function moveCachedTTSAudioFamily(fromFamily: string, toFamily: string): Promise<void> {
  if (!fromFamily || !toFamily || fromFamily === toFamily) return;

  const moved = new Map<string, Blob>();
  for (const [key, { blob }] of memoryCache.entries()) {
    const target = remapFamilyKey(key, fromFamily, toFamily);
    if (target) moved.set(target, blob);
  }

  const db = await openDb();
  if (db) {
    try {
      const readTx = db.transaction(STORE_NAME, "readonly");
      const persistedKeys = await requestToPromise(readTx.objectStore(STORE_NAME).getAllKeys());
      await transactionDone(readTx);
      for (const key of persistedKeys) {
        if (typeof key !== "string") continue;
        const target = remapFamilyKey(key, fromFamily, toFamily);
        if (!target || moved.has(target)) continue;
        const blob = await getPersistentBlob(key);
        if (blob) moved.set(target, blob);
      }
    } catch {
      // Keep any in-memory blobs moved even if IndexedDB is unavailable.
    }
  }

  for (const [targetKey, blob] of moved) {
    await setCachedTTSAudioBlob(targetKey, blob);
  }
  await deleteCachedTTSAudioKeys([fromFamily]);
}

/** Every line that has a stored clip, by the key its request carries (the family of its identity-qualified keys). */
export async function listCachedTTSAudioFamilies(): Promise<Set<string>> {
  const families = new Set([...memoryCache.keys()].map(cacheFamilyKey));
  const db = await openDb();
  if (!db) return families;
  try {
    const tx = db.transaction(STORE_NAME, "readonly");
    const keys = await requestToPromise(tx.objectStore(STORE_NAME).getAllKeys());
    await transactionDone(tx);
    for (const key of keys) if (typeof key === "string") families.add(cacheFamilyKey(key));
  } catch {
    // The clips in memory still count when IndexedDB is unavailable.
  }
  return families;
}

export async function listCachedTTSAudioMeta(): Promise<CachedTTSAudioMeta[]> {
  const db = await openDb();
  if (!db || !hasMetadataStore(db)) return [];

  try {
    const tx = db.transaction(META_STORE_NAME, "readonly");
    const metas = await requestToPromise<CachedVoiceLineMeta[]>(tx.objectStore(META_STORE_NAME).getAll());
    await transactionDone(tx);
    return metas
      .filter(isVoiceClip)
      .sort((left, right) => (right.lastUsedAt || right.createdAt) - (left.lastUsedAt || left.createdAt));
  } catch {
    return [];
  }
}

export async function listCachedTTSAudioEntries(): Promise<CachedTTSAudioExportEntry[]> {
  const db = await openDb();
  if (!db) return [];

  try {
    const tx = db.transaction(STORE_NAME, "readonly");
    const records = await requestToPromise<CachedVoiceLine[]>(tx.objectStore(STORE_NAME).getAll());
    await transactionDone(tx);
    return records
      .filter((record) => record.blob instanceof Blob && isVoiceClip(record))
      .map((record) => ({
        key: record.key,
        blob: record.blob,
        createdAt: record.createdAt,
        lastUsedAt: record.lastUsedAt,
        size: record.size || record.blob.size,
      }))
      .sort((left, right) => (right.lastUsedAt || right.createdAt) - (left.lastUsedAt || left.createdAt));
  } catch {
    return [];
  }
}

/**
 * Remove the given clips from the memory and persistent tiers. Callers must
 * pass the alias keys too: a text-hash alias can still serve a clip whose
 * primary message key was already dropped, so deleting only the primary key
 * would leave the stale audio reachable.
 */
export async function deleteCachedTTSAudioKeys(keys: string[]): Promise<void> {
  const requested = new Set(keys.filter((key) => key.length > 0));
  if (requested.size === 0) return;
  const uniqueKeys = new Set(requested);
  for (const key of [...memoryCache.keys(), ...inFlight.keys()]) {
    if (requested.has(cacheFamilyKey(key))) uniqueKeys.add(key);
  }

  const purge = (key: string) => {
    cachePurgeEpochs.set(key, (cachePurgeEpochs.get(key) ?? 0) + 1);
    dropFromMemory(key);
    // Drop any generation still in flight for these keys, so the clip we are
    // deleting cannot be handed to a late joiner either.
    inFlight.delete(key);
  };
  for (const key of uniqueKeys) purge(key);

  const db = await openDb();
  if (!db) return;

  const readTx = db.transaction(STORE_NAME, "readonly");
  const persistedKeys = await requestToPromise(readTx.objectStore(STORE_NAME).getAllKeys());
  await transactionDone(readTx);
  for (const key of persistedKeys) {
    if (typeof key === "string" && requested.has(cacheFamilyKey(key)) && !uniqueKeys.has(key)) {
      uniqueKeys.add(key);
      purge(key);
    }
  }

  const hasMeta = hasMetadataStore(db);
  const tx = db.transaction(hasMeta ? [STORE_NAME, META_STORE_NAME] : STORE_NAME, "readwrite");
  const blobStore = tx.objectStore(STORE_NAME);
  const metaStore = hasMeta ? tx.objectStore(META_STORE_NAME) : null;
  for (const key of uniqueKeys) {
    blobStore.delete(key);
    metaStore?.delete(key);
  }
  await transactionDone(tx);
}

export function ttsRequestCacheKey(family: string, identity?: string): string {
  return identity === undefined ? family : `tts-request-v1:${JSON.stringify([family, identity])}`;
}

export async function getOrCreateCachedTTSAudioBlob(
  key: string,
  create: () => Promise<Blob>,
  aliases: string[] = [],
  identity?: string,
): Promise<Blob> {
  const families = [...new Set([key, ...aliases].filter(Boolean))];
  const keys = families.map((family) => ttsRequestCacheKey(family, identity));
  key = keys[0]!;
  const epochs = new Map([...families, ...keys].map((cacheKey) => [cacheKey, cachePurgeEpochs.get(cacheKey) ?? 0]));
  const isCurrent = (cacheKey: string) =>
    epochs.get(cacheKey) === (cachePurgeEpochs.get(cacheKey) ?? 0) &&
    families.every((family) => epochs.get(family) === (cachePurgeEpochs.get(family) ?? 0));

  const reuse = (cacheKey: string, blob: Blob) => {
    if (cacheKey !== key && isCurrent(key)) {
      // An alias can be read while its write is pending. Share that entry so
      // both keys follow the outcome. A disk-only hit is already saved.
      const source = memoryCache.get(cacheKey);
      rememberInMemory(key, source?.blob === blob ? source : { blob, saved: true });
    }
    return blob;
  };

  for (const cacheKey of keys) {
    const cached = await getCachedTTSAudioBlob(cacheKey);
    if (cached) return reuse(cacheKey, cached);
  }

  for (const cacheKey of keys) {
    const pending = inFlight.get(cacheKey);
    if (pending) return reuse(cacheKey, await pending);
  }

  const promise = (async () => {
    for (const cacheKey of keys) {
      const secondLook = await getCachedTTSAudioBlob(cacheKey);
      if (secondLook) return reuse(cacheKey, secondLook);
    }

    const blob = await create();
    // A purge that landed while this clip was synthesizing wins: re-writing the
    // blob now would put the deleted audio straight back into both tiers.
    for (const cacheKey of keys) {
      if (isCurrent(cacheKey)) {
        await storeBlob(cacheKey, blob, epochs.get(cacheKey)!);
      }
    }
    return blob;
  })().finally(() => {
    for (const cacheKey of keys) {
      if (inFlight.get(cacheKey) === promise) inFlight.delete(cacheKey);
    }
  });

  for (const cacheKey of keys) {
    // A purge may have happened while the first cache lookup was awaiting.
    if (isCurrent(cacheKey)) inFlight.set(cacheKey, promise);
  }
  return promise;
}
