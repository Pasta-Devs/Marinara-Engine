// Vectors of picture files for an Embeddings model that reads pictures (Nemotron-3.5-Embed), kept in one JSON file
// by embedding space, file and the text embedded with the picture. A picture is read once, in the background, one at
// a time; until then callers rank by text alone. A file replaced under the same name waits for its new vector.
import { lstatSync, readFileSync, statSync } from "node:fs";
import { logger } from "../lib/logger.js";
import { writeFileAtomic } from "../platform/atomic-write.js";
import { embeddingPictureFromFile, PictureRetryDelays } from "./embedding-pictures.js";
import type { MemoryRecallEmbeddingSource } from "./memory-recall.js";
import { beginBackgroundWork, type BackgroundWorkKind } from "./background-work.js";

type Kept = { space: string; vectors: Record<string, { stamp: string; vector: number[] }> };

/** At most this many vectors are kept; the oldest go first. */
const MAX_KEPT = 5000;

export class EmbeddingPictureStore {
  private kept: Kept | null = null;
  private readonly unread = new PictureRetryDelays();
  private warming: Promise<void> | null = null;
  /** Vectors read but not written yet; kept across calls so a failed write is tried again. */
  private unsaved = false;

  constructor(
    private readonly file: string,
    private readonly tag: string,
    /** Listed under this kind in the top bar's background work while pictures are read. */
    private readonly workKind: BackgroundWorkKind,
  ) {}

  /** The vector of `path` embedded with `text`, if one was made from the file as it is now. */
  vectorFor(space: string, path: string, text: string): number[] | null {
    const kept = this.load(space).vectors[keyOf(path, text)];
    return kept && kept.stamp === stampOf(path) ? kept.vector : null;
  }

  /** Read the pictures in `all` (the first ones the store can keep) that have no vector yet, in the background. */
  warm(source: MemoryRecallEmbeddingSource, space: string, all: ReadonlyArray<{ path: string; text: string }>) {
    if (this.warming || !source.embedPictures) return;
    // No more than are kept: more would push out vectors this same pass still needs, and read them again each time.
    const items = all.slice(0, MAX_KEPT);
    let job: ReturnType<typeof beginBackgroundWork> | null = null;
    this.warming = (async () => {
      const store = this.load(space);
      const total = items.filter(({ path, text }) => {
        const stamp = stampOf(path);
        return stamp && store.vectors[keyOf(path, text)]?.stamp !== stamp;
      }).length;
      let done = 0;
      if (total > 0) {
        job = beginBackgroundWork({ kind: this.workKind, key: this.workKind, using: source.label, done, total });
      }
      const retryKeyOf = ({ path, text }: { path: string; text: string }) => {
        const stamp = stampOf(path);
        return stamp ? `${space}:${keyOf(path, text)}:${stamp}` : null;
      };
      // Pictures that failed before go after the rest, oldest attempt first, so one that keeps failing cannot hold
      // the others back turn after turn (as the library backgrounds do).
      pictures: for (const pass of ["fresh", "due"] as const) {
        const order = pass === "fresh" ? items : this.unread.oldestFirst(items, retryKeyOf);
        for (const { path, text } of order) {
          const stamp = stampOf(path);
          const key = keyOf(path, text);
          if (!stamp || store.vectors[key]?.stamp === stamp) continue;
          const retryKey = `${space}:${key}:${stamp}`;
          // The second pass also takes a picture whose wait a read in the first pass cleared.
          const state = this.unread.state(retryKey);
          if (pass === "fresh" ? state !== "fresh" : state === "waiting") continue;
          const picture = await embeddingPictureFromFile(path);
          if (!picture) {
            this.unread.failed(retryKey, Date.now(), true);
            continue;
          }
          // A failed request counts as turned down, so the picture waits its turn like one.
          const [vector] =
            (await source.embedPictures!([{ picture, text }]).catch((error: unknown) => {
              logger.warn(error, "[%s] Could not embed a picture", this.tag);
              return null;
            })) ?? [];
          // Turned down: the rest wait for a later turn.
          if (!vector) {
            this.unread.failed(retryKey);
            break pictures;
          }
          this.unread.read();
          delete store.vectors[key];
          store.vectors[key] = { stamp, vector: vector.map((value) => Math.round(value * 1e6) / 1e6) };
          this.unsaved = true;
          job?.update({ done: ++done });
          const keys = Object.keys(store.vectors);
          for (const old of keys.slice(0, Math.max(0, keys.length - MAX_KEPT))) delete store.vectors[old];
        }
      }
      if (this.unsaved) {
        await writeFileAtomic(this.file, JSON.stringify(store));
        this.unsaved = false;
      }
    })()
      .catch((error: unknown) => logger.warn(error, "[%s] Could not embed pictures", this.tag))
      .finally(() => {
        job?.end();
        this.warming = null;
      });
  }

  /**
   * Drop the vectors of pictures whose files are gone, in memory and in the file, right away (after a delete) instead
   * of leaving them until the store fills up.
   */
  async forgetMissing(): Promise<void> {
    const prune = (vectors: Kept["vectors"]) => {
      let changed = false;
      for (const key of Object.keys(vectors)) {
        if (!stampOf(pathOfKey(key))) {
          delete vectors[key];
          changed = true;
        }
      }
      return changed;
    };
    try {
      const inMemory = this.kept ? prune(this.kept.vectors) : false;
      const onDisk = this.readFile();
      if (!onDisk) return;
      if (this.kept && onDisk.space === this.kept.space) {
        // The file holds this space: write what is in memory, which also has any vectors not written yet.
        if (!inMemory && !prune(onDisk.vectors)) return;
        await writeFileAtomic(this.file, JSON.stringify(this.kept));
        this.unsaved = false;
      } else if (prune(onDisk.vectors)) {
        await writeFileAtomic(this.file, JSON.stringify(onDisk));
      }
    } catch (error) {
      logger.warn(error, "[%s] Could not drop vectors of deleted pictures", this.tag);
    }
  }

  /** Wait for reading in progress (regressions). */
  async settle(): Promise<void> {
    await this.warming;
  }

  private load(space: string): Kept {
    if (this.kept?.space === space) return this.kept;
    const parsed = this.readFile();
    if (parsed?.space === space) {
      // Pictures deleted while the app was closed (or before deletes dropped their vectors) are let go once here.
      for (const key of Object.keys(parsed.vectors)) {
        if (!stampOf(pathOfKey(key))) {
          delete parsed.vectors[key];
          this.unsaved = true;
        }
      }
      return (this.kept = { space, vectors: parsed.vectors });
    }
    return (this.kept = { space, vectors: {} });
  }

  private readFile(): Kept | null {
    try {
      if (lstatSync(this.file, { throwIfNoEntry: false })?.isFile()) {
        const parsed = JSON.parse(readFileSync(this.file, "utf-8")) as Partial<Kept>;
        if (typeof parsed.space === "string" && parsed.vectors && typeof parsed.vectors === "object") {
          return { space: parsed.space, vectors: parsed.vectors };
        }
      }
    } catch {
      // Missing or unreadable: made again.
    }
    return null;
  }
}

function keyOf(path: string, text: string): string {
  return `${path}\u0000${text}`;
}

function pathOfKey(key: string): string {
  const end = key.indexOf("\u0000");
  return end < 0 ? key : key.slice(0, end);
}

function stampOf(path: string): string | null {
  try {
    const info = statSync(path);
    return info.isFile() ? `${info.size}:${Math.round(info.mtimeMs)}` : null;
  } catch {
    return null;
  }
}
