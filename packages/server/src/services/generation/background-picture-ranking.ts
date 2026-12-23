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
import { fileInfoSync, linkInfoSync, readTextFile, readTextFileSync } from "../../platform/files.js";
import { embeddingPictureFromFile, PictureRetryDelays } from "../embedding-pictures.js";
import { cosineSimilarity } from "../lorebook/embeddings.js";
import { embedMemoryRecallTexts, type MemoryRecallEmbeddingSource } from "../memory-recall.js";
import { resolveDefaultEmbeddingSource } from "../memory-recall-embedding.js";
import { readBackgroundLibrary } from "./illustrator-background-reuse.js";
import { beginBackgroundWork, listBackgroundWork } from "../background-work.js";
import type { BackgroundAgentCandidate } from "./background-agent-candidates.js";

const BACKGROUNDS_DIR = dataPath(DATA_DIR, "backgrounds");
const VECTORS_FILE = dataPath(DATA_DIR, "backgrounds", ".picture-vectors.json");
const READING_FILE = dataPath(DATA_DIR, "backgrounds", ".picture-reading.json");

/** "auto": every picture is read once something needs them; "ask": only the pictures the user asks for. */
export type PictureReadingMode = "auto" | "ask";
let readingMode: PictureReadingMode | null = null;
/** Paused from the Backgrounds page or the top bar; asking to read pictures goes on again. Not kept over a restart. */
let paused = false;
/**
 * Pictures the user asked to read, by the embedding space asked for; they go first, and are the only ones read in
 * "ask" mode. A run with another space (the Embeddings default changed meanwhile) leaves them for a run with theirs.
 */
const requested = new Map<string, string>();
/**
 * The source of the last request, for a run in its space once a run in another space ends. Only the latest space
 * counts: the vectors file keeps one space, so a run for an earlier default would be thrown away by the next.
 */
let lastAsked: { source: MemoryRecallEmbeddingSource; space: string } | null = null;

export function pictureReadingMode(): PictureReadingMode {
  if (readingMode) return readingMode;
  try {
    const parsed = JSON.parse(readTextFileSync(READING_FILE)) as { mode?: unknown };
    readingMode = parsed.mode === "ask" ? "ask" : "auto";
  } catch {
    readingMode = "auto";
  }
  return readingMode;
}

export async function setPictureReadingMode(mode: PictureReadingMode): Promise<void> {
  await writeFileAtomic(READING_FILE, JSON.stringify({ mode }));
  readingMode = mode;
}

/** Stop after the picture being read; nothing more is read until the user asks again. */
export function pauseBackgroundPictureReading(): void {
  paused = true;
}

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
  if (warming || paused) return;
  let job: ReturnType<typeof beginBackgroundWork> | null = null;
  let wantedAtStart = new Set<string>();
  const asked = (filename: string) => requested.get(filename) === space;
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
    // Against the whole library: a caller ranking only some pictures must not drop requests for the others.
    const library = new Set((await readBackgroundLibrary()).map((item) => item.filename));
    for (const filename of requested.keys()) if (!library.has(filename)) requested.delete(filename);
    // Asked-for pictures first; in "ask" mode they are the only ones read.
    const wanted = [
      ...filenames.filter(asked),
      ...(pictureReadingMode() === "auto" ? filenames.filter((filename) => !asked(filename)) : []),
    ];
    const missing = () =>
      wanted.filter((filename) => {
        const file = backgroundFile(filename);
        return file && store.vectors[filename]?.stamp !== file.stamp;
      }).length;
    wantedAtStart = new Set(wanted);
    let total = missing();
    let done = 0;
    const listJob = () =>
      (job ??= beginBackgroundWork({
        kind: "background-pictures",
        key: "background-pictures",
        using: source.label,
        done,
        total,
        onPause: pauseBackgroundPictureReading,
      }));
    if (total > 0) listJob();
    // Pictures that failed before go after the rest, once their wait is over.
    pictures: for (const pass of ["fresh", "due"] as const) {
      // Due pictures go oldest attempt first, so one that fails again cannot keep the others from their retry.
      const order =
        pass === "fresh"
          ? wanted
          : unreadPictures.oldestFirst(wanted, (filename) => {
              const file = backgroundFile(filename);
              return file ? `${space}:${filename}:${file.stamp}` : null;
            });
      // Pictures asked for while this run goes on are read next, before the rest of the order. Not in the second
      // pass: there the oldest attempt goes first, asked for or not, so one failing again cannot hold back the others.
      const visited = new Set<string>();
      let cursor = 0;
      const next = () => {
        for (const [filename, wantedSpace] of pass === "fresh" ? requested : []) {
          if (wantedSpace === space && !visited.has(filename) && filenames.includes(filename)) return filename;
        }
        // Pictures are only ever added to `visited`, so the first one not visited yet never moves back.
        while (cursor < order.length && visited.has(order[cursor]!)) cursor++;
        return order[cursor];
      };
      for (let filename = next(); filename !== undefined; filename = next()) {
        visited.add(filename);
        if (paused) break pictures;
        if (!wantedAtStart.has(filename)) {
          wantedAtStart.add(filename);
          listJob().update({ total: ++total });
        }
        // Switched to "ask" while this run goes on: only the pictures asked for are read from now on.
        if (!asked(filename) && pictureReadingMode() === "ask") continue;
        const file = backgroundFile(filename);
        if (!file || store.vectors[filename]?.stamp === file.stamp) {
          if (asked(filename)) requested.delete(filename);
          continue;
        }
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
        // A failed request counts as turned down, so the picture waits its turn like one.
        const [vector] =
          (await source.embedPictures?.([{ picture }])?.catch((error: unknown) => {
            logger.warn(error, "[background-pictures] Could not embed a library background");
            return null;
          })) ?? [];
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
        if (asked(filename)) requested.delete(filename);
        listJob().update({ done: ++done });
      }
    }
    // Nothing new: no turn on the file, so a pass with nothing to read ends at once.
    if (written !== changes) {
      await inFileTurn(async () => {
        if (written !== changes) await writeKept(store);
      });
    }
  })()
    .catch((error: unknown) => logger.warn(error, "[background-pictures] Could not embed library backgrounds"))
    .finally(() => {
      job?.end();
      warming = null;
      // Pictures asked for while this run was going: one more run for them, in their own space.
      const filenamesOf = (items: Awaited<ReturnType<typeof readBackgroundLibrary>>) =>
        items.map((item) => item.filename);
      if ([...requested].some(([filename, wantedSpace]) => wantedSpace === space && !wantedAtStart.has(filename))) {
        void readBackgroundLibrary()
          .then((items) => warm(source, space, filenamesOf(items)))
          .catch((error: unknown) => logger.warn(error, "[background-pictures] Could not list library backgrounds"));
      } else if (lastAsked && lastAsked.space !== space && [...requested.values()].includes(lastAsked.space)) {
        const last = lastAsked;
        void readBackgroundLibrary()
          .then((items) => warm(last.source, last.space, filenamesOf(items)))
          .catch((error: unknown) => logger.warn(error, "[background-pictures] Could not list library backgrounds"));
      }
    });
}

/**
 * Read these library pictures now (all of them when `filenames` is null), first in line and also in "ask" mode.
 * Goes on after a pause. False when the Embeddings default does not read pictures.
 */
export async function readBackgroundPictures(
  db: DB,
  filenames: readonly string[] | null,
  sourceOverride?: MemoryRecallEmbeddingSource | null,
): Promise<boolean> {
  const source =
    sourceOverride === undefined ? await resolveDefaultEmbeddingSource(db).catch(() => null) : sourceOverride;
  if (!source?.embedPictures) return false;
  const library = (await readBackgroundLibrary()).map((item) => item.filename);
  const space = source.spaceId ?? `label:${source.label}`;
  for (const filename of filenames ?? library) if (library.includes(filename)) requested.set(filename, space);
  lastAsked = { source, space };
  paused = false;
  warm(source, space, library);
  return true;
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
  const scored = await scoreLibraryBackgroundsByPicture(db, place, library, limit, signal, sourceOverride);
  return scored.map((entry) => entry.filename);
}

/** {@link rankLibraryBackgroundsByPicture} with each background's similarity to `place` (cosine). */
export async function scoreLibraryBackgroundsByPicture(
  db: DB,
  place: string,
  library: ReadonlyArray<{ filename: string }>,
  limit: number,
  signal?: AbortSignal,
  sourceOverride?: MemoryRecallEmbeddingSource | null,
): Promise<Array<{ filename: string; score: number }>> {
  if (!place.trim() || limit <= 0) return [];
  const source =
    sourceOverride === undefined ? await resolveDefaultEmbeddingSource(db).catch(() => null) : sourceOverride;
  if (!source?.embedPictures) return [];
  const space = source.spaceId ?? `label:${source.label}`;
  // readBackgroundLibrary already leaves weather and time of day versions out.
  const filenames = library.map((item) => item.filename);
  warm(source, space, filenames);
  const embedded = await currentVectors(space, filenames);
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
    .slice(0, limit);
}

/**
 * Only vectors of the pictures as they are now, copied with their stamps: a replaced picture waits for its new
 * vector, and one removed meanwhile cannot break a ranking.
 */
async function currentVectors(space: string, filenames: readonly string[]) {
  const store = await load(space);
  const embedded: Array<{ filename: string; stamp: string; vector: number[] }> = [];
  for (const filename of filenames) {
    const kept = store.vectors[filename];
    if (kept && kept.stamp === backgroundFile(filename)?.stamp) {
      embedded.push({ filename, stamp: kept.stamp, vector: kept.vector });
    }
  }
  return embedded;
}

/**
 * Library backgrounds that show what `query` describes, for the Library's search: the pictures that stand out from the
 * rest of the library, near the best score. Measured with Nemotron on 18 pictures: a picture that shows the words
 * scored 0.15 to 0.26 above the library's median, while words no picture shows ("a dragon", "a hospital room") left
 * the best at most 0.09 above it; the right picture was within 0.08 of the best for 15 of 16 scene descriptions.
 * The median says nothing in a library of a few pictures, or of pictures that all show the same kind of place, so a
 * picture that clearly shows the words counts on its own score too: matches scored 0.43 to 0.64, while words no picture
 * shows ("a desert", "a swimming pool", "a spaceship interior") reached at most 0.41.
 */
export async function searchLibraryBackgroundsByPicture(
  db: DB,
  query: string,
  sourceOverride?: MemoryRecallEmbeddingSource | null,
): Promise<Array<{ filename: string; score: number }>> {
  const library = await readBackgroundLibrary();
  const scored = await scoreLibraryBackgroundsByPicture(db, query, library, library.length, undefined, sourceOverride);
  if (scored.length === 0) return [];
  // A median of fewer pictures than this is too close to the pictures themselves to stand out from.
  const median = scored.length >= PICTURE_SEARCH_MEDIAN_FROM ? scored[Math.floor(scored.length / 2)]!.score : null;
  const best = scored[0]!.score;
  return scored
    .filter(
      (entry) =>
        entry.score >= best - PICTURE_SEARCH_SPREAD &&
        (entry.score >= PICTURE_SEARCH_SHOWS || (median !== null && entry.score - median >= PICTURE_SEARCH_STANDS_OUT)),
    )
    .slice(0, PICTURE_SEARCH_LIMIT);
}

const PICTURE_SEARCH_LIMIT = 12;
const PICTURE_SEARCH_STANDS_OUT = 0.12;
const PICTURE_SEARCH_SHOWS = 0.45;
const PICTURE_SEARCH_MEDIAN_FROM = 5;
const PICTURE_SEARCH_SPREAD = 0.08;

/** Above this, two library pictures are most likely the same picture (measured: copies 0.98-0.99, others below 0.93). */
export const SAME_PICTURE_SIMILARITY = 0.96;

/**
 * Library backgrounds that look most like `filename`, best first (at most `limit`), or null when the Embeddings default
 * does not read pictures or `filename` has no vector yet. Starts embedding what is missing.
 */
export async function similarLibraryBackgrounds(
  db: DB,
  filename: string,
  limit: number,
  sourceOverride?: MemoryRecallEmbeddingSource | null,
): Promise<Array<{ filename: string; score: number }> | null> {
  const source =
    sourceOverride === undefined ? await resolveDefaultEmbeddingSource(db).catch(() => null) : sourceOverride;
  if (!source?.embedPictures) return null;
  const space = source.spaceId ?? `label:${source.label}`;
  const filenames = (await readBackgroundLibrary()).map((item) => item.filename);
  warm(source, space, filenames);
  const embedded = await currentVectors(space, filenames);
  const target = embedded.find((entry) => entry.filename === filename);
  if (!target) return null;
  return embedded
    .filter((entry) => entry.filename !== filename)
    .map((entry) => ({ filename: entry.filename, score: cosineSimilarity(target.vector, entry.vector) }))
    .sort((left, right) => right.score - left.score)
    .slice(0, Math.max(0, limit));
}

/**
 * Whether library backgrounds can be found by what they show, and how many pictures are read so far. Starts reading
 * the ones that are missing, so opening the Backgrounds page is enough to get them going.
 */
export async function libraryPictureSearchStatus(
  db: DB,
  sourceOverride?: MemoryRecallEmbeddingSource | null,
): Promise<{
  readsPictures: boolean;
  read: number;
  total: number;
  unread: string[];
  mode: PictureReadingMode;
  paused: boolean;
  reading: boolean;
}> {
  const filenames = (await readBackgroundLibrary()).map((item) => item.filename);
  const source =
    sourceOverride === undefined ? await resolveDefaultEmbeddingSource(db).catch(() => null) : sourceOverride;
  const settings = { mode: pictureReadingMode(), paused };
  if (!source?.embedPictures) {
    return { readsPictures: false, read: 0, total: filenames.length, unread: [], reading: false, ...settings };
  }
  const space = source.spaceId ?? `label:${source.label}`;
  warm(source, space, filenames);
  const read = new Set((await currentVectors(space, filenames)).map((entry) => entry.filename));
  return {
    readsPictures: true,
    read: read.size,
    total: filenames.length,
    unread: filenames.filter((filename) => !read.has(filename)),
    // A run with nothing to read ("ask" mode, nothing asked for) lists no job and is not reading.
    reading: warming !== null && listBackgroundWork().items.some((item) => item.kind === "background-pictures"),
    ...settings,
  };
}

/**
 * Kinds of place a background is compared with to say in words what it shows. Measured with Nemotron on the starter
 * backgrounds: the closest kind was right for all 13 (by the pictures; three file names are wrong), the second was a
 * fair second word, and later ones were noise.
 */
export const PICTURE_PLACE_KINDS = [
  "a library",
  "a bedroom",
  "a kitchen",
  "a living room",
  "a classroom",
  "a school hallway",
  "an office",
  "a cafe",
  "a bar or tavern",
  "a restaurant",
  "a shop",
  "a market square",
  "a castle",
  "a throne room",
  "a dungeon",
  "a church",
  "a temple",
  "a hospital",
  "a laboratory",
  "a train station",
  "a city street",
  "a city at night",
  "a rooftop",
  "an alley",
  "a park",
  "a garden",
  "a forest",
  "a dark forest",
  "a magical forest",
  "a jungle",
  "a meadow",
  "a field of flowers",
  "a farm",
  "a village",
  "a desert",
  "a beach",
  "the ocean",
  "a harbor",
  "a ship deck",
  "a lake",
  "a river",
  "a waterfall",
  "a cave",
  "mountains",
  "snowy mountains",
  "a valley",
  "a cliff",
  "a swamp",
  "a road",
  "a bridge",
  "a ruin",
  "a graveyard",
  "a battlefield",
  "outer space",
  "a spaceship",
  "a sunset",
  "a starry night sky",
  "a foggy landscape",
  "a rainy day",
  "a snowy landscape",
  "a moonlit night",
  "an island",
  "a tower",
  "a palace ballroom",
  "an arena",
  "a bathroom",
  "a pool",
  "a stage or concert",
  "a camp site",
] as const;

let placeKinds: { space: string; vectors: number[][] } | null = null;

/**
 * What library backgrounds show, in words read from their pictures ("a castle, a tower"), for the ones in `filenames`
 * that have a vector of the picture as it is now. Empty when the Embeddings default does not read pictures; starts
 * embedding the library's pictures that are missing, so the rest are described from a later turn.
 */
export async function describeLibraryBackgroundsByPicture(
  db: DB,
  filenames: readonly string[],
  signal?: AbortSignal,
  sourceOverride?: MemoryRecallEmbeddingSource | null,
): Promise<Map<string, string>> {
  const described = new Map<string, string>();
  if (filenames.length === 0) return described;
  const source =
    sourceOverride === undefined ? await resolveDefaultEmbeddingSource(db).catch(() => null) : sourceOverride;
  if (!source?.embedPictures) return described;
  const space = source.spaceId ?? `label:${source.label}`;
  warm(
    source,
    space,
    (await readBackgroundLibrary()).map((item) => item.filename),
  );
  const embedded = await currentVectors(space, filenames);
  if (embedded.length === 0) return described;
  if (placeKinds?.space !== space) {
    const vectors = await embedMemoryRecallTexts(
      PICTURE_PLACE_KINDS.map((kind) => `A picture of ${kind}`),
      { embeddingSource: source, inputType: "query", signal },
    );
    if (vectors.length !== PICTURE_PLACE_KINDS.length) return described;
    placeKinds = { space, vectors };
  }
  const kinds = placeKinds.vectors;
  for (const { filename, stamp, vector } of embedded) {
    // Checked again after the wait, as in scoring: a picture replaced or deleted meanwhile is left out.
    if (backgroundFile(filename)?.stamp !== stamp) continue;
    const closest = kinds
      .map((kind, index) => ({ index, score: cosineSimilarity(kind, vector) }))
      .sort((left, right) => right.score - left.score)
      .slice(0, 2)
      .map(({ index }) => PICTURE_PLACE_KINDS[index]);
    described.set(filename, closest.join(", "));
  }
  return described;
}

/** At most this many unlabelled backgrounds are added to the Background agent's list, to keep its prompt short. */
export const MAX_PICTURE_DESCRIBED_BACKGROUNDS = 40;

/**
 * The Background agent's list with the library backgrounds left out for having no tags and an unreadable name added
 * back, described by what their pictures show, when the Embeddings default reads pictures.
 */
export async function addPictureDescribedBackgrounds(
  db: DB,
  built: { candidates: BackgroundAgentCandidate[]; leftOut: string[] },
  signal?: AbortSignal,
  sourceOverride?: MemoryRecallEmbeddingSource | null,
): Promise<{ candidates: BackgroundAgentCandidate[]; leftOut: string[] }> {
  if (built.leftOut.length === 0) return built;
  // ponytail: the first 40 in file order, not the 40 closest to the scene; ranking by the reply would need its text.
  const described = await describeLibraryBackgroundsByPicture(
    db,
    built.leftOut.slice(0, MAX_PICTURE_DESCRIBED_BACKGROUNDS),
    signal,
    sourceOverride,
  ).catch((error: unknown) => {
    // Stopped: the list goes on as it was. Stopping only the agents must not end the reply, and a full stop is
    // noticed by the generation itself.
    if (!signal?.aborted) logger.warn(error, "[background-pictures] Could not describe unlabelled backgrounds");
    return new Map<string, string>();
  });
  if (described.size === 0) return built;
  const added: BackgroundAgentCandidate[] = [...described].map(([filename, looks]) => ({
    filename,
    tags: [],
    source: "user",
    description: `${looks} (read from the picture)`,
  }));
  return {
    candidates: [...built.candidates, ...added],
    leftOut: built.leftOut.filter((filename) => !described.has(filename)),
  };
}

/** Wait for embedding in progress (regressions). */
export async function settleBackgroundPictureRanking(): Promise<void> {
  await warming;
}
