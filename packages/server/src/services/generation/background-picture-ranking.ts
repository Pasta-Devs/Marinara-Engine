// Library backgrounds ranked by what they show, for reuse by looking.
//
// When the Embeddings default reads pictures (Nemotron-3.5-Embed), each library background gets a vector from its
// picture once, kept in backgrounds/.picture-vectors.json by embedding space and file version. A place the
// Illustrator is about to paint is then compared with them, so a background whose name shares no word with the
// place can still be offered to the decision model that looks at it. Backgrounds not embedded yet are embedded in
// the background, one at a time, and count from the next turn.
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import { writeFileAtomic } from "../../platform/atomic-write.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { fileInfoSync, linkInfoSync, readTextFile } from "../../platform/files.js";
import { embeddingPictureFromFile, PictureRetryDelays } from "../embedding-pictures.js";
import { cosineSimilarity } from "../lorebook/embeddings.js";
import { embedMemoryRecallTexts, type MemoryRecallEmbeddingSource } from "../memory-recall.js";
import { resolveDefaultEmbeddingSource } from "../memory-recall-embedding.js";

const BACKGROUNDS_DIR = dataPath(DATA_DIR, "backgrounds");
const VECTORS_FILE = dataPath(DATA_DIR, "backgrounds", ".picture-vectors.json");

type Kept = { space: string; vectors: Record<string, { stamp: string; vector: number[] }> };
let kept: Kept | null = null;
/** Changes to the vectors in memory, and how many of them the file has: the rest is written with the next warm. */
let changes = 0;
let written = 0;
/** Pictures the model gave no vector for, tried again after a growing wait so they do not hold back the rest. */
const unreadPictures = new PictureRetryDelays();
let warming: Promise<void> | null = null;
/** Reads and writes of the vectors file, one at a time, so two edits cannot each write over the other's. */
let fileTurn: Promise<unknown> = Promise.resolve();

function inFileTurn<T>(work: () => Promise<T>): Promise<T> {
  const run = fileTurn.then(work, work);
  fileTurn = run.catch(() => undefined);
  return run;
}

/** Write a snapshot; only the changes made before it count as written, so one made during the write stays pending. */
async function writeKept(store: Kept): Promise<void> {
  const upTo = changes;
  await writeFileAtomic(VECTORS_FILE, JSON.stringify(store));
  written = Math.max(written, upTo);
}

// Read asynchronously: on a phone a synchronous read is refused for a file nothing made readable
// (platform-web/device-files.ts), and this would take that refusal for no vectors, embed every picture again and
// write over the file.
async function readKept(space: string): Promise<Kept> {
  try {
    if (linkInfoSync(VECTORS_FILE)?.isFile) {
      const parsed = JSON.parse(await readTextFile(VECTORS_FILE)) as Partial<Kept>;
      if (parsed.space === space && parsed.vectors && typeof parsed.vectors === "object") {
        return { space, vectors: parsed.vectors };
      }
    }
  } catch {
    // Missing or unreadable: made again.
  }
  return { space, vectors: {} };
}

/**
 * The vectors of `space`, read from the file once. `prepare` changes them before an edit asked for after this call
 * does: right away when they are in memory, or as they are read. The read waits for the file's turn, so an edit asked
 * for meanwhile is applied to what it read (editKeptVectors).
 */
async function load(space: string, prepare?: (store: Kept) => void): Promise<Kept> {
  if (kept?.space === space) {
    prepare?.(kept);
    return kept;
  }
  return inFileTurn(async () => {
    const store = kept?.space === space ? kept : (kept = await readKept(space));
    prepare?.(store);
    return store;
  });
}

/**
 * Change the kept vectors right away, in memory and in the file, instead of waiting for the next reading pass: a
 * deleted picture leaves nothing behind, and a renamed one keeps its vector (renaming keeps its size and time).
 */
function editKeptVectors(edit: (vectors: Kept["vectors"]) => boolean): Promise<void> {
  // In memory right away, so a reading pass that starts meanwhile sees it; pending until written, so a failed write
  // is tried again with the next warm.
  const edited = kept;
  if (kept && edit(kept.vectors)) changes += 1;
  return inFileTurn(async () => {
    // Vectors loaded since this edit was asked for were read before its turn: they get it now.
    if (kept && kept !== edited && edit(kept.vectors)) changes += 1;
    let onDisk: Partial<Kept> | null = null;
    try {
      if (linkInfoSync(VECTORS_FILE)?.isFile) {
        onDisk = JSON.parse(await readTextFile(VECTORS_FILE)) as Partial<Kept>;
      }
    } catch {
      onDisk = null;
    }
    if (!onDisk?.vectors || typeof onDisk.vectors !== "object") return;
    if (kept && onDisk.space === kept.space) {
      // The file holds this space: write what is in memory, which also has any vectors not written yet.
      if (written === changes && !edit(onDisk.vectors)) return;
      await writeKept(kept);
    } else if (edit(onDisk.vectors)) {
      await writeFileAtomic(VECTORS_FILE, JSON.stringify(onDisk));
    }
  });
}

/** Drop the picture vectors of deleted backgrounds. */
export async function forgetBackgroundPictures(filenames: readonly string[]): Promise<void> {
  await editKeptVectors((vectors) => {
    let changed = false;
    for (const filename of filenames) {
      if (filename in vectors) {
        delete vectors[filename];
        changed = true;
      }
    }
    return changed;
  }).catch((error: unknown) => logger.warn(error, "[background-pictures] Could not drop deleted pictures' vectors"));
}

/** Keep a renamed background's picture vector under its new name. */
export async function moveBackgroundPictures(renamed: ReadonlyArray<readonly [string, string]>): Promise<void> {
  await editKeptVectors((vectors) => {
    let changed = false;
    for (const [from, to] of renamed) {
      const vector = vectors[from];
      if (!vector) continue;
      delete vectors[from];
      vectors[to] = vector;
      changed = true;
    }
    return changed;
  }).catch((error: unknown) => logger.warn(error, "[background-pictures] Could not move renamed pictures' vectors"));
}

function backgroundFile(filename: string): { path: string; stamp: string } | null {
  try {
    const path = realPathInAppFolder(BACKGROUNDS_DIR, dataPath(DATA_DIR, "backgrounds", filename));
    const info = fileInfoSync(path);
    return info.isFile ? { path, stamp: `${info.size}:${Math.round(info.mtimeMs)}` } : null;
  } catch {
    return null;
  }
}

/** Embed the library backgrounds not embedded yet, one at a time; drops vectors of pictures that are gone. */
function warm(source: MemoryRecallEmbeddingSource, space: string, filenames: string[]): void {
  if (warming) return;
  warming = (async () => {
    // Vectors of pictures gone from the library are dropped as the vectors are loaded, before a rename asked for
    // after this call moves one to a name this list doesn't have.
    const store = await load(space, (loaded) => {
      for (const filename of Object.keys(loaded.vectors)) {
        if (!filenames.includes(filename)) {
          delete loaded.vectors[filename];
          changes += 1;
        }
      }
    });
    // Pictures that failed before go after the rest, once their wait is over.
    pictures: for (const pass of ["fresh", "due"] as const) {
      // Due pictures go oldest attempt first, so one that fails again cannot keep the others from their retry.
      const order =
        pass === "fresh"
          ? filenames
          : unreadPictures.oldestFirst(filenames, (filename) => {
              const file = backgroundFile(filename);
              return file ? `${space}:${filename}:${file.stamp}` : null;
            });
      for (const filename of order) {
        const file = backgroundFile(filename);
        if (!file || store.vectors[filename]?.stamp === file.stamp) continue;
        const unread = `${space}:${filename}:${file.stamp}`;
        // The second pass also takes a picture whose wait a read in the first pass cleared.
        const state = unreadPictures.state(unread);
        if (pass === "fresh" ? state !== "fresh" : state === "waiting") continue;
        const picture = await embeddingPictureFromFile(file.path);
        // Not prepared (no sharp, too large, not a picture): wait before reading the file again.
        if (!picture) {
          unreadPictures.failed(unread, Date.now(), true);
          continue;
        }
        const [vector] = (await source.embedPictures?.([{ picture }])) ?? [];
        // Turned down: stop, and try the rest with a later turn, before this one.
        if (!vector) {
          unreadPictures.failed(unread);
          break pictures;
        }
        unreadPictures.read();
        // Deleted, renamed or replaced while it was read: its vector would no longer match a picture.
        if (backgroundFile(filename)?.stamp !== file.stamp) continue;
        store.vectors[filename] = { stamp: file.stamp, vector: vector.map((value) => Math.round(value * 1e6) / 1e6) };
        changes += 1;
      }
    }
    await inFileTurn(async () => {
      if (written !== changes) await writeKept(store);
    });
  })()
    .catch((error: unknown) => logger.warn(error, "[background-pictures] Could not embed library backgrounds"))
    .finally(() => {
      warming = null;
    });
}

/**
 * Library backgrounds whose pictures are closest to `place`, best first (at most `limit`). Empty when the Embeddings
 * default does not read pictures or nothing is embedded yet; starts embedding what is missing.
 */
export async function rankLibraryBackgroundsByPicture(
  db: DB,
  place: string,
  library: ReadonlyArray<{ filename: string }>,
  limit: number,
  signal?: AbortSignal,
  sourceOverride?: MemoryRecallEmbeddingSource | null,
): Promise<string[]> {
  if (!place.trim() || limit <= 0) return [];
  const source =
    sourceOverride === undefined ? await resolveDefaultEmbeddingSource(db).catch(() => null) : sourceOverride;
  if (!source?.embedPictures) return [];
  const space = source.spaceId ?? `label:${source.label}`;
  // readBackgroundLibrary already leaves weather and time of day versions out.
  const filenames = library.map((item) => item.filename);
  warm(source, space, filenames);
  const store = await load(space);
  // Only vectors of the picture as it is now, copied before the wait with their stamps: a replaced picture waits for
  // its new vector, and one removed meanwhile cannot break the ranking.
  const embedded: Array<{ filename: string; stamp: string; vector: number[] }> = [];
  for (const filename of filenames) {
    const kept = store.vectors[filename];
    if (kept && kept.stamp === backgroundFile(filename)?.stamp) {
      embedded.push({ filename, stamp: kept.stamp, vector: kept.vector });
    }
  }
  if (embedded.length === 0) return [];
  const [query] = await embedMemoryRecallTexts([`A picture of ${place.trim()}`], {
    embeddingSource: source,
    inputType: "query",
    signal,
  });
  if (!query) return [];
  // Checked again after the wait: a picture replaced or deleted while the place was embedded is left out.
  return embedded
    .filter(({ filename, stamp }) => backgroundFile(filename)?.stamp === stamp)
    .map(({ filename, vector }) => ({ filename, score: cosineSimilarity(query, vector) }))
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map((entry) => entry.filename);
}

/** Wait for embedding in progress (regressions). */
export async function settleBackgroundPictureRanking(): Promise<void> {
  await warming;
}
