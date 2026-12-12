// ──────────────────────────────────────────────
// Library backgrounds ranked by what they show, for reuse by looking.
//
// When the Embeddings default reads pictures (Nemotron-3.5-Embed), each library background gets a vector from its
// picture once, kept in backgrounds/.picture-vectors.json by embedding space and file version. A place the
// Illustrator is about to paint is then compared with them, so a background whose name shares no word with the
// place can still be offered to the decision model that looks at it. Backgrounds not embedded yet are embedded in
// the background, one at a time, and count from the next turn.
// ──────────────────────────────────────────────
import { lstatSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import { writeFileAtomic } from "../../utils/atomic-write.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { embeddingPictureFromFile, PictureRetryDelays } from "../embedding-pictures.js";
import { cosineSimilarity } from "../lorebook/embeddings.js";
import { embedMemoryRecallTexts, type MemoryRecallEmbeddingSource } from "../memory-recall.js";
import { resolveDefaultEmbeddingSource } from "../memory-recall-embedding.js";
import { plainLibraryBackgrounds } from "./location-background-pins.js";

const BACKGROUNDS_DIR = join(DATA_DIR, "backgrounds");
const VECTORS_FILE = join(BACKGROUNDS_DIR, ".picture-vectors.json");

type Kept = { space: string; vectors: Record<string, { stamp: string; vector: number[] }> };
let kept: Kept | null = null;
/** Vectors in memory not written yet (a failed write or embedding left them): written with the next warm. */
let unsaved = false;
/** Pictures the model gave no vector for, tried again after a growing wait so they do not hold back the rest. */
const unreadPictures = new PictureRetryDelays();
let warming: Promise<void> | null = null;

function load(space: string): Kept {
  if (kept?.space === space) return kept;
  try {
    if (lstatSync(VECTORS_FILE, { throwIfNoEntry: false })?.isFile()) {
      const parsed = JSON.parse(readFileSync(VECTORS_FILE, "utf-8")) as Partial<Kept>;
      if (parsed.space === space && parsed.vectors && typeof parsed.vectors === "object") {
        return (kept = { space, vectors: parsed.vectors });
      }
    }
  } catch {
    // Missing or unreadable: made again.
  }
  return (kept = { space, vectors: {} });
}

function backgroundFile(filename: string): { path: string; stamp: string } | null {
  try {
    const path = realPathInAppFolder(BACKGROUNDS_DIR, join(BACKGROUNDS_DIR, filename));
    const info = statSync(path);
    return info.isFile() ? { path, stamp: `${info.size}:${Math.round(info.mtimeMs)}` } : null;
  } catch {
    return null;
  }
}

/** Embed the library backgrounds not embedded yet, one at a time; drops vectors of pictures that are gone. */
function warm(source: MemoryRecallEmbeddingSource, space: string, filenames: string[]): void {
  if (warming) return;
  warming = (async () => {
    const store = load(space);
    for (const filename of Object.keys(store.vectors)) {
      if (!filenames.includes(filename)) {
        delete store.vectors[filename];
        unsaved = true;
      }
    }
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
        store.vectors[filename] = { stamp: file.stamp, vector: vector.map((value) => Math.round(value * 1e6) / 1e6) };
        unsaved = true;
      }
    }
    if (unsaved) {
      await writeFileAtomic(VECTORS_FILE, JSON.stringify(store));
      unsaved = false;
    }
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
  const filenames = plainLibraryBackgrounds(library).map((item) => item.filename);
  warm(source, space, filenames);
  const store = load(space);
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
