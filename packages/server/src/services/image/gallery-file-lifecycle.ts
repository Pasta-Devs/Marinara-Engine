import { basename, dirname, relative, resolve } from "../../platform/host-path.js";
import type { DB } from "../../db/connection.js";
import { eq } from "../../db/file-query.js";
import { encodeShardKey, isLazyUnitTable } from "../../db/file-backed-store.js";
import { characterImages, chatImages, chats, globalImages } from "../../db/schema/index.js";
import { logger } from "../../lib/logger.js";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { MediaFolderEscapeError, openMediaStore } from "../../platform/media-store.js";
import { readImageDimensionsFromFile } from "../../utils/image-metadata.js";
import { resolveInside } from "../../utils/security.js";

export type StoredGalleryFile = {
  /** Relative to the gallery folder, with "/" between folders: the path its media store takes. */
  path: string;
  absolutePath: string;
  directory: string;
  filename: string;
};

const galleryLifecycleQueues = new Map<string, Promise<void>>();

function normalizedGalleryPath(filePath: string): string {
  return filePath.replace(/\\/g, "/");
}

/** Decode one URL path segment while rejecting separators and traversal names. */
export function decodeSafePathSegment(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const decoded = decodeURIComponent(value);
    return decoded &&
      !decoded.includes("/") &&
      !decoded.includes("\\") &&
      !decoded.includes("\0") &&
      decoded !== "." &&
      decoded !== ".."
      ? decoded
      : null;
  } catch {
    return null;
  }
}

function galleryFileLifecycleKey(filePath: string, galleryRoot?: string): string {
  return `${resolve(galleryRoot ?? dataPath(DATA_DIR, "gallery"))}\0${normalizedGalleryPath(filePath)}`;
}

/** Return the filename portion of a platform-neutral stored gallery path. */
export function storedGalleryFilename(filePath: string): string {
  return basename(normalizedGalleryPath(filePath));
}

/** Resolve a stored gallery-relative path without permitting root escape. */
export function resolveStoredGalleryFile(
  filePath: string,
  galleryRoot = dataPath(DATA_DIR, "gallery"),
): StoredGalleryFile | null {
  if (!filePath || filePath.includes("\0")) return null;
  try {
    const path = normalizedGalleryPath(filePath);
    const absolutePath = resolveInside(galleryRoot, path);
    return {
      path,
      absolutePath,
      directory: dirname(absolutePath),
      filename: basename(absolutePath),
    };
  } catch {
    return null;
  }
}

/** Read image dimensions through a path held inside the real gallery folder. */
export async function readStoredGalleryImageDimensions(
  file: StoredGalleryFile,
  galleryRoot = dataPath(DATA_DIR, "gallery"),
) {
  try {
    return await readImageDimensionsFromFile(realPathInAppFolder(galleryRoot, file.absolutePath));
  } catch {
    return null;
  }
}

/**
 * Prefer an owner-local gallery file while supporting canonical shared files
 * referenced by owner-scoped URLs.
 */
export function resolveOwnedGalleryPath(galleryRoot: string, ownerRoot: string, filename: string): string {
  const gallery = openMediaStore("gallery", galleryRoot);
  const ownedPath = resolveInside(ownerRoot, filename);
  if (gallery.existsSync(relative(galleryRoot, ownedPath))) return ownedPath;
  const sharedRoot = resolveInside(galleryRoot, "shared");
  const sharedPath = resolveInside(sharedRoot, filename);
  return gallery.existsSync(relative(galleryRoot, sharedPath)) ? sharedPath : ownedPath;
}

/** Find the metadata row represented by an owner-scoped filename URL. */
export function findGalleryRowByFilename<T extends { filePath: string }>(
  rows: readonly T[],
  filename: string,
): T | null {
  return rows.find((row) => storedGalleryFilename(row.filePath) === filename) ?? null;
}

/**
 * Every filePath recorded in one chat_images shard file, read without loading
 * the unit. Returns null when the file cannot be ruled out — unreadable,
 * non-array root, or any row whose filePath cannot be read (the serializer
 * writes camelCase; the loader also accepts dbName form, so both spellings
 * are checked before giving up on a row). Target-independent so results are
 * cacheable across calls.
 */
async function peekShardFilePaths(readShard: () => Promise<unknown>): Promise<ReadonlySet<string> | null> {
  try {
    const parsed = await readShard();
    if (!Array.isArray(parsed)) return null;
    const paths = new Set<string>();
    for (const row of parsed) {
      if (!row || typeof row !== "object") return null;
      const candidate = row as { filePath?: unknown; file_path?: unknown };
      const rowPath =
        typeof candidate.filePath === "string"
          ? candidate.filePath
          : typeof candidate.file_path === "string"
            ? candidate.file_path
            : null;
      if (rowPath === null) return null;
      paths.add(normalizedGalleryPath(rowPath));
    }
    return paths;
  } catch {
    return null;
  }
}

/**
 * Memo of the disk pass. The chats.storage deletion flows call the reference
 * check once or twice per image, and re-reading every cold shard per call is
 * a real event-loop cost on image-heavy installs — so peek results are kept
 * across calls and reused while nothing could have changed them: a shard
 * file on disk only changes through a flush of dirty state, dirtying bumps
 * the table's write generation first, and eviction (the only way a resident
 * unit's answer moves from memory to disk) changes the resident set. Same
 * generation + same resident set ⇒ every non-resident shard file is
 * byte-identical to when it was peeked.
 */
let diskScanCache: {
  /** One process can host stores with different roots (test harnesses do). */
  storageRootDir: string;
  tableGeneration: number;
  residentFingerprint: string;
  byShard: Map<string, ReadonlySet<string> | null>;
} | null = null;

function residentFingerprint(units: ReadonlySet<string>): string {
  return [...units].sort().join("\0");
}

/**
 * The chat_images half of the reference check. The question is cross-chat by
 * design ("does ANY chat still reference this physical file?"), so the naive
 * filePath query cannot be scoped and permanently converted the whole table
 * to fully resident on the first image deletion (#5613). Instead: every
 * non-resident unit's shard file is read directly off disk (sound because a
 * non-resident unit can hold no unflushed state — #5616's invariant), a
 * shard the peek cannot interpret is handed to the real loader by key
 * (recovered from the filename, or by matching the encoding over the eager
 * chats table when the filename is the hash form), and everything resident
 * is answered LAST by one scan over the store's in-memory rows — which sees
 * every row regardless of its chatId shape (null and malformed owner keys
 * live in the pinned UNASSIGNED unit, unreachable by any per-key query) and
 * makes memory authoritative in both directions: an unflushed new row
 * counts, an unflushed delete does not resurrect through its stale shard
 * file. Running the memory scan last also makes mid-call interleavings safe:
 * anything a concurrent request writes or leases during this function's
 * awaits lands in memory and is seen. Only a shard that is unreadable AND
 * unattributable to any unit is assumed referenced, and only after the rest
 * of the sweep found nothing — the safe direction, since a false positive
 * keeps a file on disk while a false negative would delete a file another
 * chat still shows.
 */
// Excluding a chat is precise after its gallery has been loaded (as in explicit image deletion).
// An excluded chat still on disk may conservatively retain a file or legacy copy.
export async function chatImagesReferenceFile(db: DB, filePath: string, excludedChatId?: string): Promise<boolean> {
  filePath = normalizedGalleryPath(filePath);
  const store = db._fileStore;
  if (!isLazyUnitTable("chat_images") || store.getFullyResidentLazyTables().has("chat_images")) {
    // Eager mode or an already-leased table: every row is in memory, so the
    // plain query is complete and leases nothing new.
    const rows = await db.select({ chatId: chatImages.chatId, filePath: chatImages.filePath }).from(chatImages);
    return rows.some(
      (row) =>
        (excludedChatId === undefined || row.chatId !== excludedChatId) &&
        normalizedGalleryPath(row.filePath) === filePath,
    );
  }

  // A sweep is only sound if no unit LEFT residency while it ran: the disk
  // pass skips resident units' shards on the promise that the memory scan
  // will answer for them, and a flush-tail eviction interleaving with an
  // awaited handoff would break that promise (the unit's rows leave memory
  // after its shard was skipped). Additions mid-sweep are safe — the memory
  // scan runs last and sees them. Today's storage awaits resolve without
  // yielding to timers, so the retry is a guard rail for future async steps
  // rather than a live path; if residency will not hold still, fall back to
  // the safe answer.
  for (let attempt = 0; attempt < 3; attempt++) {
    const verdict = await sweepChatImagesOnce(db, filePath, excludedChatId);
    if (verdict !== null) return verdict;
  }
  logger.warn(
    "[image-gallery] residency kept changing during the reference sweep; treating %s as still referenced",
    filePath,
  );
  return true;
}

/**
 * One full sweep. Returns true/false when the sweep is conclusive, or null
 * when a unit left residency mid-sweep and the result cannot be trusted.
 */
async function sweepChatImagesOnce(db: DB, filePath: string, excludedChatId?: string): Promise<boolean | null> {
  const store = db._fileStore;
  const startResident = store.getResidentChatUnits();
  const tableGeneration = store.getTableWriteGeneration("chat_images");
  const fingerprint = residentFingerprint(startResident);
  if (
    diskScanCache === null ||
    diskScanCache.storageRootDir !== store.rootDir ||
    diskScanCache.tableGeneration !== tableGeneration ||
    diskScanCache.residentFingerprint !== fingerprint
  ) {
    diskScanCache = {
      storageRootDir: store.rootDir,
      tableGeneration,
      residentFingerprint: fingerprint,
      byShard: new Map(),
    };
  }
  const { byShard } = diskScanCache;

  // Disk pass first, so any loader handoff below happens before the memory
  // scan reads the final resident state (a handoff can pull misfiled stray
  // rows into their owning units, which the memory scan must then see).
  const handoffKeys = new Set<string>();
  let unattributableShard: string | null = null;
  let chatIdsByShardName: Map<string, string> | null = null;
  // Sorted, so scan order — and therefore which unit a handoff touches first —
  // is deterministic across filesystems. Resident units are left out: the
  // memory scan answers for them.
  for (const shard of await store.peekShardFiles("chat_images", { skip: startResident })) {
    let peeked: ReadonlySet<string> | null;
    if (shard.backupOnly) {
      // A lone .bak is an interrupted flush; only the loader can arbitrate
      // what the rows are.
      peeked = null;
    } else {
      const cached = byShard.get(shard.name);
      peeked = cached !== undefined ? cached : await peekShardFilePaths(shard.read);
      if (cached === undefined) byShard.set(shard.name, peeked);
    }
    if (peeked !== null) {
      if (peeked.has(filePath)) return true;
      continue;
    }
    // Untrusted shard: find its unit so the real loader can arbitrate. The
    // store names the chat only when the file name round-trips, so the loader
    // is never handed a key whose canonical file is a DIFFERENT shard.
    if (shard.chatId !== null) {
      handoffKeys.add(shard.chatId);
      continue;
    }
    // Hash-form or non-canonical name: the filename cannot name the unit,
    // but the eager chats table can — match the encoding over known ids.
    if (chatIdsByShardName === null) {
      const chatRows = await db.select({ id: chats.id }).from(chats);
      chatIdsByShardName = new Map(chatRows.map((row) => [encodeShardKey(row.id), row.id]));
    }
    const matched = chatIdsByShardName.get(shard.name);
    if (matched !== undefined) {
      handoffKeys.add(matched);
      continue;
    }
    unattributableShard = shard.name;
  }

  // Loader handoffs: load exactly the untrusted units through the full
  // recovery ladder, one at a time, stopping at the first hit so one corrupt
  // shard does not drag every other untrusted shard into memory.
  for (const unitKey of handoffKeys) {
    const recovered = await db
      .select({ chatId: chatImages.chatId, filePath: chatImages.filePath })
      .from(chatImages)
      .where(eq(chatImages.chatId, unitKey));
    if (
      recovered.some(
        (row) =>
          (excludedChatId === undefined || row.chatId !== excludedChatId) &&
          normalizedGalleryPath(row.filePath) === filePath,
      )
    )
      return true;
  }

  // Memory scan, last: one pass over every in-memory row — the resident
  // units, the handoff loads, stray rows pinned during those loads, and the
  // UNASSIGNED unit's rows whatever their chatId shape.
  for (const row of store.getResidentLazyRows("chat_images")) {
    if (excludedChatId !== undefined && (row.chatId ?? row.chat_id) === excludedChatId) continue;
    const rowPath = row.filePath ?? row.file_path;
    if (typeof rowPath === "string" && normalizedGalleryPath(rowPath) === filePath) return true;
  }

  // Soundness gate: a negative answer is only conclusive if every unit whose
  // shard the disk pass skipped is still resident, so the memory scan really
  // did answer for it. (Handoffs only ADD residency; eviction is the only
  // remover, and it can run at a flush tail during the awaits above.)
  const endResident = store.getResidentChatUnits();
  for (const unitKey of startResident) {
    if (!endResident.has(unitKey)) return null;
  }

  if (unattributableShard !== null) {
    // An unreadable shard no unit claims: nothing else references the path,
    // so the conservative answer decides. The worst case is an orphan file
    // kept on disk until the shard is repaired or removed.
    logger.warn(
      "[image-gallery] chat_images shard %s is unreadable and matches no known chat; treating %s as still referenced",
      unattributableShard,
      filePath,
    );
    return true;
  }
  return false;
}

/** Check every gallery metadata table for a live reference to one file path. */
export async function galleryFileHasReferences(db: DB, filePath: string): Promise<boolean> {
  if (await chatImagesReferenceFile(db, filePath)) return true;

  const characterReference = await db
    .select({ id: characterImages.id })
    .from(characterImages)
    .where(eq(characterImages.filePath, filePath));
  // Persona gallery rows are in character_images too since storage format 12 (#10015).
  if (characterReference.length > 0) return true;

  const globalReference = await db
    .select({ id: globalImages.id })
    .from(globalImages)
    .where(eq(globalImages.filePath, filePath));
  return globalReference.length > 0;
}

/**
 * Serialize reference creation and final-release cleanup for one physical
 * gallery path. The optional root keeps isolated regression files independent.
 */
export async function withGalleryFileLifecycleLock<T>(
  filePath: string,
  operation: () => Promise<T> | T,
  galleryRoot?: string,
  signal?: AbortSignal,
): Promise<T> {
  return withGalleryLifecycleLock(`file\0${galleryFileLifecycleKey(filePath, galleryRoot)}`, operation, signal);
}

async function waitForGalleryLifecycleTurn(previous: Promise<void>, signal?: AbortSignal): Promise<void> {
  if (!signal) {
    await previous.catch(() => undefined);
    return;
  }

  signal.throwIfAborted();
  let rejectAbort!: () => void;
  const aborted = new Promise<never>((_, reject) => {
    rejectAbort = () => reject(signal.reason ?? new DOMException("This operation was aborted", "AbortError"));
    signal.addEventListener("abort", rejectAbort, { once: true });
  });
  try {
    if (signal.aborted) rejectAbort();
    await Promise.race([previous.catch(() => undefined), aborted]);
    signal.throwIfAborted();
  } finally {
    signal.removeEventListener("abort", rejectAbort);
  }
}

async function withGalleryLifecycleLock<T>(
  key: string,
  operation: () => Promise<T> | T,
  signal?: AbortSignal,
): Promise<T> {
  const previous = galleryLifecycleQueues.get(key) ?? Promise.resolve();
  let releaseCurrent!: () => void;
  const current = new Promise<void>((resolveCurrent) => {
    releaseCurrent = resolveCurrent;
  });
  const tail = previous.catch(() => undefined).then(() => current);
  galleryLifecycleQueues.set(key, tail);
  void tail.then(() => {
    if (galleryLifecycleQueues.get(key) === tail) galleryLifecycleQueues.delete(key);
  });

  try {
    await waitForGalleryLifecycleTurn(previous, signal);
    return await operation();
  } finally {
    releaseCurrent();
  }
}

/**
 * Serialize durable-reference creation and metadata deletion for Global Gallery
 * image ids. Sorting makes multi-image writes acquire locks deterministically.
 */
export async function withGlobalGalleryImageLifecycleLocks<T>(
  imageIds: readonly string[],
  operation: () => Promise<T> | T,
): Promise<T> {
  const ids = Array.from(new Set(imageIds.filter((imageId) => imageId.length > 0))).sort();
  const acquire = (index: number): Promise<T> => {
    const imageId = ids[index];
    return imageId === undefined
      ? Promise.resolve(operation())
      : withGalleryLifecycleLock(`global-image\0${imageId}`, () => acquire(index + 1));
  };
  return acquire(0);
}

/**
 * Remove the physical file only after every gallery has released its metadata
 * reference. Invalid paths and cleanup failures leave at worst an orphan file,
 * never a broken live reference.
 */
export async function unlinkGalleryFileIfUnreferenced(input: {
  db: DB;
  filePath: string;
  /** Test-only filesystem override. */
  galleryRoot?: string;
}): Promise<boolean> {
  return withGalleryFileLifecycleLock(
    input.filePath,
    async () => {
      if (await galleryFileHasReferences(input.db, input.filePath)) return false;

      const storedFile = resolveStoredGalleryFile(input.filePath, input.galleryRoot);
      if (!storedFile) {
        logger.warn("[image-gallery] Skipped cleanup for unsafe gallery path %s", input.filePath);
        return false;
      }

      // The name is removed in its folder's real path, held to the real gallery folder: a link at the name is removed,
      // never followed, and a folder that is a link (or sits behind one) keeps its file, an orphan at worst.
      try {
        return await openMediaStore("gallery", input.galleryRoot).removeName(storedFile.path);
      } catch (error) {
        if (error instanceof MediaFolderEscapeError) {
          logger.warn(
            "[image-gallery] Skipped cleanup for gallery path %s outside the real gallery folder",
            input.filePath,
          );
          return false;
        }
        logger.warn(error, "[image-gallery] Could not remove unreferenced gallery file %s", input.filePath);
        return false;
      }
    },
    input.galleryRoot,
  );
}
