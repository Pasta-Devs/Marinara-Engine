// Game Assets: matching by meaning (#10013)
//
// When "Match assets by meaning" is on, a request with no exact tag is ranked against its category by embedding
// similarity of each asset's category, folders, file name and notes, plus the keyword score. Vectors come from the
// app-wide embedding default (Connection defaults > Embeddings), else the built-in local embedder, as Lorebook
// semantic search and Memory Recall use them. They are kept in game-assets/.meaning-vectors.json by the hash of the
// text they were made from, so a rescan only embeds new or changed assets. When that embedding model reads pictures
// (Nemotron-3.5-Embed), a background is embedded as its picture together with that text, so it is found by what it
// shows even when its name and notes say little.
import { beginBackgroundWork } from "../background-work.js";
import { sha256Hex } from "../../utils/sha256.js";
import {
  ASSET_MEANING_MATCH_SETTINGS_KEY,
  assetKeywordScore,
  assetTagNeedsMatch,
  matchAssetTag,
  type AssetTagCategory,
} from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { logger } from "../../lib/logger.js";
import { realPathInAppFolder } from "../../utils/app-folder.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";
import { fileInfoSync, linkInfoSync, readTextFile } from "../../platform/files.js";
import { embeddingPictureFromFile, PictureRetryDelays } from "../embedding-pictures.js";
import { localEmbed } from "../../platform/local-models/local-embedder.js";
import {
  calibrateLorebookSimilarity,
  cosineSimilarity,
  lorebookSimilarityBaseline,
  SEMANTIC_CALIBRATION_TEXTS,
} from "../lorebook/embeddings.js";
import {
  DEFAULT_LOCAL_MEMORY_EMBEDDING_SPACE_ID,
  embedMemoryRecallTexts,
  type MemoryRecallEmbeddingInputType,
  type MemoryRecallEmbeddingSource,
} from "../memory-recall.js";
import { resolveDefaultEmbeddingSource } from "../memory-recall-embedding.js";
import { createAppSettingsStorage } from "../storage/app-settings.storage.js";
import {
  gameAssetEntry,
  realGameAssetPath,
  getAssetManifest,
  readGameAssetMeta,
  writeGameAssetFile,
  type AssetEntry,
  type AssetManifest,
  type GameAssetMeta,
} from "./asset-manifest.service.js";

const VECTORS_PATH = dataPath(DATA_DIR, "gameAssets", ".meaning-vectors.json");
const USER_BACKGROUNDS_DIR = dataPath(DATA_DIR, "backgrounds");
const USER_BACKGROUND_PREFIX = "__user_bg__/";
const MEANING_CATEGORIES: readonly AssetTagCategory[] = ["sfx", "ambient", "music", "backgrounds"];
const CATEGORY_WORDS: Record<AssetTagCategory, string> = {
  sfx: "sound effect",
  ambient: "ambient sound",
  music: "music",
  backgrounds: "background",
};
// Calibrated similarity on the 0–1 scale Lorebook semantic search uses (its default threshold is 0.3); below it an
// asset is unrelated, and the keyword match decides as it does with this setting off. Each overlapping word adds a
// little, so of two assets that mean the same, the one that also shares words wins.
// ponytail: fixed values; a "Minimum similarity" control in Game Assets is the upgrade path if libraries need tuning.
const MIN_SIMILARITY = 0.35;
const KEYWORD_WEIGHT = 0.1;
const MAX_RANKED = 5;

type MatchOptions = {
  signal?: AbortSignal;
  /** The source to embed with; undefined resolves the app-wide default. Regressions pass a fixture. */
  embeddingSource?: MemoryRecallEmbeddingSource | null;
  manifest?: AssetManifest;
};

export async function isAssetMeaningMatchEnabled(db: DB): Promise<boolean> {
  return (await createAppSettingsStorage(db).get(ASSET_MEANING_MATCH_SETTINGS_KEY)) === "on";
}

export async function setAssetMeaningMatchEnabled(db: DB, enabled: boolean): Promise<void> {
  await createAppSettingsStorage(db).set(ASSET_MEANING_MATCH_SETTINGS_KEY, enabled ? "on" : "off");
}

/** What an asset is matched by: category, folders and file name in words, then its folders' notes and its own. */
export function assetMeaningText(
  entry: Pick<AssetEntry, "tag" | "path" | "description">,
  meta: Record<string, GameAssetMeta>,
): string {
  const [category = "", ...names] = entry.tag.split(":");
  const words = names
    // A generated clip's file name is a hash of its prompt; the prompt is its description.
    .filter((name) => !/^(generated-)?[a-f0-9]{16,}$/.test(name))
    .map((name) => name.replace(/[-_]+/g, " ").trim())
    .filter(Boolean);
  const lines = [[CATEGORY_WORDS[category as AssetTagCategory] ?? category, ...words].join(" / ")];
  const folders = entry.path.split("/").slice(0, -1);
  for (let depth = 1; depth <= folders.length; depth++) {
    const note = meta[folders.slice(0, depth).join("/")]?.description;
    if (note) lines.push(note);
  }
  if (entry.description) lines.push(entry.description);
  return lines.join("\n");
}

type Embedder = { source: MemoryRecallEmbeddingSource | null; space: string };

async function resolveEmbedder(db: DB, override: MemoryRecallEmbeddingSource | null | undefined): Promise<Embedder> {
  let source = override ?? null;
  if (override === undefined) {
    try {
      source = await resolveDefaultEmbeddingSource(db);
    } catch (error) {
      logger.warn(error, "[game-assets] Could not resolve the default embedding source; using the built-in embedder");
    }
  }
  return {
    source,
    space: source ? (source.spaceId ?? `label:${source.label}`) : DEFAULT_LOCAL_MEMORY_EMBEDDING_SPACE_ID,
  };
}

async function embed(
  texts: string[],
  embedder: Embedder,
  inputType: MemoryRecallEmbeddingInputType,
  signal?: AbortSignal,
): Promise<number[][]> {
  try {
    return await embedMemoryRecallTexts(texts, {
      embeddingSource: embedder.source,
      localEmbedder: localEmbed,
      signal,
      inputType,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    logger.warn(error, "[game-assets] Embedding failed; assets are matched by keywords");
    return [];
  }
}

type VectorStore = { space: string; vectors: Record<string, number[]> };
let store: VectorStore | null = null;

// Read asynchronously: on a phone a synchronous read is refused for a file nothing made readable
// (platform-web/device-files.ts), and this would take that refusal for no vectors, embed every asset again and write
// over the file. Its callers take their turn in oneAtATime, so no two loads overlap.
async function loadVectors(space: string): Promise<VectorStore> {
  if (store?.space === space) return store;
  try {
    // Read only a plain file at the name, as the manifest is read.
    const path = gameAssetEntry(VECTORS_PATH);
    if (linkInfoSync(path)?.isFile) {
      const parsed = JSON.parse(await readTextFile(path)) as Partial<VectorStore>;
      if (parsed.space === space && parsed.vectors && typeof parsed.vectors === "object") {
        return (store = { space, vectors: parsed.vectors });
      }
    }
  } catch {
    // Missing, corrupt or refused: made again below.
  }
  // Vectors from another embedding model are discarded: they cannot be compared with this one's.
  return (store = { space, vectors: {} });
}

function textKey(text: string): string {
  return sha256Hex(text).slice(0, 32);
}

// One vectorizing run at a time, so a match that arrives while the library is being vectorized waits for it and
// reuses its vectors rather than embedding the same assets again.
let queue: Promise<unknown> = Promise.resolve();
function oneAtATime<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run);
  queue = next.catch(() => undefined);
  return next;
}

function pictureKey(text: string, entry: AssetEntry, picture: { stamp: string }): string {
  return textKey(`${text}\npicture:${entry.path}:${picture.stamp}`);
}

/**
 * Vectors of `entries` by tag, embedding the texts not kept yet. A background whose picture has no kept vector yet
 * goes by its text meanwhile (`picturesPending` says so): pictures are embedded only by the warm, one at a time,
 * since each can take seconds. `prune` drops kept vectors no entry uses, while `entries` are still what the library
 * holds.
 */
function assetVectors(
  entries: readonly AssetEntry[],
  embedder: Embedder,
  signal?: AbortSignal,
  prune = false,
): Promise<{ vectors: Map<string, number[]>; picturesPending: boolean; pictureStamps: Map<string, string> }> {
  return oneAtATime(async () => {
    signal?.throwIfAborted();
    const meta = readGameAssetMeta();
    const kept = await loadVectors(embedder.space);
    const readsPictures = !!embedder.source?.embedPictures;
    const keyed = entries.map((entry) => {
      const text = assetMeaningText(entry, meta);
      // A background's picture joins its text; its path, size and time stamp the key, so a replaced picture is read
      // again and two pictures that share their text keep their own vectors.
      const picture = readsPictures && entry.category === "backgrounds" ? backgroundFile(entry) : null;
      const key = picture ? pictureKey(text, entry, picture) : textKey(text);
      const byPicture = !!picture && !!kept.vectors[key];
      return {
        tag: entry.tag,
        text,
        key: picture && !byPicture ? textKey(text) : key,
        pending: !!picture && !byPicture,
        stamp: byPicture ? picture.stamp : null,
      };
    });
    const picturesPending = keyed.some((item) => item.pending);
    let changed = false;
    const missing = [...new Map(keyed.filter((item) => !kept.vectors[item.key]).map((i) => [i.key, i.text]))];
    if (missing.length > 0) {
      const vectors = await embed(
        missing.map(([, text]) => text),
        embedder,
        "document",
        signal,
      );
      if (vectors.length === missing.length) {
        missing.forEach(([key], index) => {
          kept.vectors[key] = vectors[index]!.map((value) => Math.round(value * 1e6) / 1e6);
        });
        changed = true;
        logger.debug("[game-assets] Vectorized %d asset(s) for matching by meaning", missing.length);
      }
    }
    // A rescan while this run waited its turn (a warm behind picture embeds, say) may have added assets these entries
    // do not list: pruning by them would drop the new vectors, so only entries the library still lists prune.
    if (prune && sameAssets(entries, meaningEntries(getAssetManifest()))) {
      const used = new Set(keyed.map((item) => item.key));
      for (const key of Object.keys(kept.vectors)) {
        if (used.has(key)) continue;
        delete kept.vectors[key];
        changed = true;
      }
    }
    if (changed) {
      try {
        writeGameAssetFile(VECTORS_PATH, JSON.stringify(kept));
      } catch (error) {
        logger.warn(error, "[game-assets] Kept asset vectors in memory only");
      }
    }
    return {
      vectors: new Map(keyed.flatMap((item) => (kept.vectors[item.key] ? [[item.tag, kept.vectors[item.key]!]] : []))),
      picturesPending,
      // The picture each picture vector was made from, checked again after the query wait.
      pictureStamps: new Map(keyed.flatMap((item) => (item.stamp ? [[item.tag, item.stamp]] : []))),
    };
  });
}

/** Pictures the model gave no vector for, tried again after a growing wait so they do not hold back the rest. */
const unreadPictures = new PictureRetryDelays();

/**
 * Embed the background pictures that have no kept vector, each in its own turn of the queue, so a match that comes
 * meanwhile waits for one picture at most. A server that turns pictures down leaves the rest to their text.
 */
async function embedMissingPictures(entries: readonly AssetEntry[], embedder: Embedder): Promise<void> {
  if (!embedder.source?.embedPictures) return;
  // Pictures that failed before go after the rest, once their wait is over.
  const backgrounds = entries.filter((entry) => entry.category === "backgrounds");
  const startMeta = readGameAssetMeta();
  const startKept = await loadVectors(embedder.space);
  const total = backgrounds.filter((entry) => {
    const picture = backgroundFile(entry);
    return picture && !startKept.vectors[pictureKey(assetMeaningText(entry, startMeta), entry, picture)];
  }).length;
  if (total === 0) return;
  let done = 0;
  const job = beginBackgroundWork({
    kind: "asset-pictures",
    key: "asset-pictures",
    using: embedder.source.label,
    done,
    total,
  });
  try {
    await embedPictureTurns(backgrounds, embedder, () => job.update({ done: ++done }));
  } finally {
    job.end();
  }
}

async function embedPictureTurns(
  backgrounds: readonly AssetEntry[],
  embedder: Embedder,
  onRead: () => void,
): Promise<void> {
  for (const pass of ["fresh", "due"] as const) {
    // Due pictures go oldest attempt first, so one that fails again cannot keep the others from their retry.
    let meta: ReturnType<typeof readGameAssetMeta> | undefined;
    const order =
      pass === "fresh"
        ? backgrounds
        : unreadPictures.oldestFirst(backgrounds, (entry) => {
            const picture = backgroundFile(entry);
            if (!picture) return null;
            meta ??= readGameAssetMeta();
            return `${embedder.space}:${pictureKey(assetMeaningText(entry, meta), entry, picture)}`;
          });
    for (const entry of order) {
      const goOn = await oneAtATime(async () => {
        const picture = backgroundFile(entry);
        if (!picture) return true;
        const kept = await loadVectors(embedder.space);
        const text = assetMeaningText(entry, readGameAssetMeta());
        const key = pictureKey(text, entry, picture);
        if (kept.vectors[key]) return true;
        const unread = `${embedder.space}:${key}`;
        // The second pass also takes a picture whose wait a read in the first pass cleared.
        const state = unreadPictures.state(unread);
        if (pass === "fresh" ? state !== "fresh" : state === "waiting") return true;
        const dataUrl = await embeddingPictureFromFile(picture.path);
        // Not prepared (no sharp, too large, not a picture): wait before reading the file again.
        if (!dataUrl) {
          unreadPictures.failed(unread, Date.now(), true);
          return true;
        }
        const [vector] = (await embedder.source!.embedPictures!([{ picture: dataUrl, text }])) ?? [];
        // Stop for this turn; the next one tries this picture after the rest.
        if (!vector) {
          unreadPictures.failed(unread);
          return false;
        }
        unreadPictures.read();
        kept.vectors[key] = vector.map((value) => Math.round(value * 1e6) / 1e6);
        onRead();
        try {
          writeGameAssetFile(VECTORS_PATH, JSON.stringify(kept));
        } catch (error) {
          logger.warn(error, "[game-assets] Kept asset vectors in memory only");
        }
        return true;
      });
      if (!goOn) return;
    }
  }
}

/** A background's file and a stamp of its version, or null when it is not there. */
function backgroundFile(entry: AssetEntry): { path: string; stamp: string } | null {
  try {
    // A user background is listed with a marker path; it lives in the app's own backgrounds folder.
    const path = entry.path.startsWith(USER_BACKGROUND_PREFIX)
      ? realPathInAppFolder(
          USER_BACKGROUNDS_DIR,
          dataPath(DATA_DIR, "backgrounds", entry.path.slice(USER_BACKGROUND_PREFIX.length)),
        )
      : realGameAssetPath(dataPath(DATA_DIR, "gameAssets", entry.path));
    const info = fileInfoSync(path);
    return info.isFile ? { path, stamp: `${info.size}:${Math.round(info.mtimeMs)}` } : null;
  } catch {
    return null;
  }
}

const baselines = new Map<string, number>();
let pictureWarm: Promise<void> | null = null;

/**
 * Tags of `category` that mean what `query` asks for, best first: calibrated similarity of at least MIN_SIMILARITY,
 * ranked with the keyword score added. Empty when nothing is close enough or no embedder is available.
 */
export async function rankAssetsByMeaning(
  db: DB,
  query: string,
  category: AssetTagCategory,
  options: MatchOptions = {},
): Promise<string[]> {
  const candidates = (options.manifest ?? getAssetManifest()).byCategory[category] ?? [];
  if (candidates.length === 0 || !query.trim()) return [];
  const embedder = await resolveEmbedder(db, options.embeddingSource);
  const { vectors, picturesPending, pictureStamps } = await assetVectors(candidates, embedder, options.signal);
  // Backgrounds whose pictures are not embedded yet went by their text; the pictures follow in the background.
  if (picturesPending && !pictureWarm) {
    pictureWarm = warmAssetMeaningVectors(db, options.embeddingSource)
      .catch((error: unknown) => logger.warn(error, "[game-assets] Could not vectorize assets"))
      .finally(() => {
        pictureWarm = null;
      });
  }
  if (vectors.size === 0) return [];

  const knownBaseline = baselines.get(embedder.space);
  const texts = knownBaseline === undefined ? [query, ...SEMANTIC_CALIBRATION_TEXTS] : [query];
  const queryVectors = await embed(texts, embedder, "query", options.signal);
  if (queryVectors.length !== texts.length) return [];
  const baseline = knownBaseline ?? lorebookSimilarityBaseline(queryVectors.slice(1));
  baselines.set(embedder.space, baseline);
  const queryVector = queryVectors[0]!;

  return candidates
    .flatMap((entry) => {
      const vector = vectors.get(entry.tag);
      if (!vector) return [];
      // A background replaced or removed while the query was embedded is not ranked by its old picture.
      const stamp = pictureStamps.get(entry.tag);
      if (stamp && backgroundFile(entry)?.stamp !== stamp) return [];
      const similarity = calibrateLorebookSimilarity(cosineSimilarity(queryVector, vector), baseline);
      if (similarity < MIN_SIMILARITY) return [];
      const keywords = Math.min(3, assetKeywordScore(query, entry.tag, category, entry.description));
      return [{ tag: entry.tag, score: similarity + KEYWORD_WEIGHT * keywords }];
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, MAX_RANKED)
    .map((match) => match.tag);
}

/**
 * The library asset a request names, found as Game Mode finds it: the exact tag, else the best match by meaning
 * when that is on, else the best keyword overlap. Null when the library has nothing that fits.
 */
export async function findLibraryAsset(
  db: DB,
  query: string,
  category: AssetTagCategory,
  options: MatchOptions = {},
): Promise<AssetEntry | null> {
  const manifest = options.manifest ?? getAssetManifest();
  const ranked =
    assetTagNeedsMatch(query, category, manifest.assets) && (await isAssetMeaningMatchEnabled(db))
      ? await rankAssetsByMeaning(db, query, category, { ...options, manifest })
      : undefined;
  const tag = matchAssetTag(query, category, manifest.assets, ranked);
  return tag ? (manifest.assets[tag] ?? null) : null;
}

function meaningEntries(manifest: AssetManifest): AssetEntry[] {
  return MEANING_CATEGORIES.flatMap((category) => manifest.byCategory[category] ?? []);
}

/** Two lists of the same assets at the same paths with the same descriptions, in any order. */
function sameAssets(left: readonly AssetEntry[], right: readonly AssetEntry[]): boolean {
  const named = (entries: readonly AssetEntry[]) =>
    entries
      .map((entry) => JSON.stringify([entry.tag, entry.path, entry.description ?? ""]))
      .sort()
      .join("\n");
  return left.length === right.length && named(left) === named(right);
}

/** Vectorize the audio and background assets not vectorized yet, and drop vectors of assets that are gone. */
export async function warmAssetMeaningVectors(db: DB, embeddingSource?: MemoryRecallEmbeddingSource | null) {
  if (!(await isAssetMeaningMatchEnabled(db))) return;
  const entries = meaningEntries(getAssetManifest());
  const embedder = await resolveEmbedder(db, embeddingSource);
  // Pictures first, so the text pass after them embeds as text only the backgrounds whose pictures were turned down.
  await embedMissingPictures(entries, embedder);
  await assetVectors(entries, embedder, undefined, true);
}

/** Start vectorizing without waiting, after the setting is turned on or the library is rescanned. */
export function warmAssetMeaningVectorsLater(db: DB): void {
  void warmAssetMeaningVectors(db).catch((error) => logger.warn(error, "[game-assets] Could not vectorize assets"));
}
