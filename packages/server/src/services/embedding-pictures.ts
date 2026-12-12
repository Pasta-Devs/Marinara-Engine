// ──────────────────────────────────────────────
// Pictures for an embedding model that reads them (Nemotron-3.5-Embed): read from disk, checked to be a picture,
// and shrunk to 768 px. Measured with Nemotron on 4 CPU cores: 768 px takes ~13 s a picture and ranks as well as
// 1,120 px, which takes ~35 s; 512 px is faster still but leaves small print on a page unreadable.
// ──────────────────────────────────────────────
import { readFile, stat } from "node:fs/promises";
import { logger } from "../lib/logger.js";
import { isAllowedImageBuffer } from "../utils/security.js";
import { getSharp } from "../utils/sharp.js";

const SIDE = 768;
const MAX_FILE_BYTES = 40 * 1024 * 1024;

/** A picture file as a JPEG data URL inside 768 px, or null when it is not a picture that can be read. */
export async function embeddingPictureFromFile(path: string): Promise<string | null> {
  try {
    const sharp = await getSharp();
    // Without sharp a picture can't be shrunk, and a full-size one takes minutes on a processor: leave it to text.
    if (!sharp) return null;
    if ((await stat(path)).size > MAX_FILE_BYTES) return null;
    const buffer = await readFile(path);
    const validated = isAllowedImageBuffer(buffer);
    if (!validated) return null;
    const out = await sharp(buffer, { animated: false })
      .rotate()
      .resize({ width: SIDE, height: SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82 })
      .toBuffer();
    return `data:image/jpeg;base64,${out.toString("base64")}`;
  } catch (error) {
    logger.debug(error, "[embedding-pictures] Could not read %s", path);
    return null;
  }
}

const FIRST_RETRY_MS = 30_000;
const LAST_RETRY_MS = 30 * 60_000;

/**
 * Pictures the model gave no vector for. Each waits before it is tried again, until another picture is read, which
 * shows the provider works, or until its wait is over; the wait doubles with every failure, from 30 s up to 30 min,
 * so a provider that was down reads it once it comes back. A pass tries such a picture after the others, and those
 * tried longest ago first, so one that keeps failing does not hold back the pictures after it.
 */
export class PictureRetryDelays {
  private readonly waits = new Map<string, { until: number; delay: number; at: number; file: boolean }>();

  /** "fresh": never failed; "waiting": failed and left for now; "due": failed, and its wait is over. */
  state(key: string, now = Date.now()): "fresh" | "waiting" | "due" {
    const wait = this.waits.get(key);
    if (!wait) return "fresh";
    return now < wait.until ? "waiting" : "due";
  }

  /**
   * `key` gave no vector: wait twice as long as the last time before trying it again. `file` marks a picture whose
   * file could not be prepared (too large, not a picture, no sharp): a read of another picture says nothing about it.
   */
  failed(key: string, now = Date.now(), file = false): void {
    const last = this.waits.get(key)?.delay;
    const delay = last === undefined ? FIRST_RETRY_MS : Math.min(last * 2, LAST_RETRY_MS);
    this.waits.set(key, { until: now + delay, delay, at: now, file });
  }

  /**
   * `items` in the order to try them: those tried longest ago first, so a picture that just failed again goes behind
   * the other pictures whose wait is over and cannot hold them back turn after turn.
   */
  oldestFirst<T>(items: readonly T[], keyOf: (item: T) => string | null): T[] {
    const tried = items.map((item) => {
      const key = keyOf(item);
      return { item, at: key === null ? 0 : (this.waits.get(key)?.at ?? 0) };
    });
    return tried.sort((a, b) => a.at - b.at).map(({ item }) => item);
  }

  /** A picture was read, so the provider works: the pictures it turned down are tried again. */
  read(): void {
    for (const [key, wait] of this.waits) if (!wait.file) this.waits.delete(key);
  }
}
