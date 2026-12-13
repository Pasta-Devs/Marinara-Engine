// Vectors of picture files for an Embeddings model that reads pictures (Nemotron-3.5-Embed), kept in one JSON file
// by embedding space, file and the text embedded with the picture. A picture is read once, in the background, one at
// a time; until then callers rank by text alone. A file replaced under the same name waits for its new vector.
import { lstatSync, readFileSync, statSync } from "node:fs";
import { logger } from "../lib/logger.js";
import { writeFileAtomic } from "../utils/atomic-write.js";
import { embeddingPictureFromFile, PictureRetryDelays } from "./embedding-pictures.js";
import type { MemoryRecallEmbeddingSource } from "./memory-recall.js";

type Kept = { space: string; vectors: Record<string, { stamp: string; vector: number[] }> };

/** At most this many vectors are kept; the oldest go first. */
const MAX_KEPT = 5000;

export class EmbeddingPictureStore {
  private kept: Kept | null = null;
  private readonly unread = new PictureRetryDelays();
  private warming: Promise<void> | null = null;

  constructor(
    private readonly file: string,
    private readonly tag: string,
  ) {}

  /** The vector of `path` embedded with `text`, if one was made from the file as it is now. */
  vectorFor(space: string, path: string, text: string): number[] | null {
    const kept = this.load(space).vectors[keyOf(path, text)];
    return kept && kept.stamp === stampOf(path) ? kept.vector : null;
  }

  /** Read the pictures in `items` that have no vector yet, in the background. */
  warm(source: MemoryRecallEmbeddingSource, space: string, items: ReadonlyArray<{ path: string; text: string }>) {
    if (this.warming || !source.embedPictures) return;
    this.warming = (async () => {
      const store = this.load(space);
      let changed = false;
      for (const { path, text } of items) {
        const stamp = stampOf(path);
        const key = keyOf(path, text);
        if (!stamp || store.vectors[key]?.stamp === stamp) continue;
        const retryKey = `${space}:${key}:${stamp}`;
        if (this.unread.state(retryKey) === "waiting") continue;
        const picture = await embeddingPictureFromFile(path);
        if (!picture) {
          this.unread.failed(retryKey, Date.now(), true);
          continue;
        }
        const [vector] = (await source.embedPictures!([{ picture, text }])) ?? [];
        // Turned down: the rest wait for a later turn.
        if (!vector) {
          this.unread.failed(retryKey);
          break;
        }
        this.unread.read();
        delete store.vectors[key];
        store.vectors[key] = { stamp, vector: vector.map((value) => Math.round(value * 1e6) / 1e6) };
        changed = true;
        const keys = Object.keys(store.vectors);
        for (const old of keys.slice(0, Math.max(0, keys.length - MAX_KEPT))) delete store.vectors[old];
      }
      if (changed) await writeFileAtomic(this.file, JSON.stringify(store));
    })()
      .catch((error: unknown) => logger.warn(error, "[%s] Could not embed pictures", this.tag))
      .finally(() => {
        this.warming = null;
      });
  }

  /** Wait for reading in progress (regressions). */
  async settle(): Promise<void> {
    await this.warming;
  }

  private load(space: string): Kept {
    if (this.kept?.space === space) return this.kept;
    try {
      if (lstatSync(this.file, { throwIfNoEntry: false })?.isFile()) {
        const parsed = JSON.parse(readFileSync(this.file, "utf-8")) as Partial<Kept>;
        if (parsed.space === space && parsed.vectors && typeof parsed.vectors === "object") {
          return (this.kept = { space, vectors: parsed.vectors });
        }
      }
    } catch {
      // Missing or unreadable: made again.
    }
    return (this.kept = { space, vectors: {} });
  }
}

function keyOf(path: string, text: string): string {
  return `${path}\u0000${text}`;
}

function stampOf(path: string): string | null {
  try {
    const info = statSync(path);
    return info.isFile() ? `${info.size}:${Math.round(info.mtimeMs)}` : null;
  } catch {
    return null;
  }
}
