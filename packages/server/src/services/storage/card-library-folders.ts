// Folders a card owns per library (#10015)
//
// A card's avatar models live in `avatar-models/<library>/<id>` and its uploaded gallery videos in
// `gallery/<library>-videos/<id>`, so a card that moves to the other library takes both folders along.
// Gallery images and sprites stay where they are: their paths are stored on the rows. The folder moves
// live in platform/card-folder-moves.ts.
import type { CardLibrary } from "@marinara-engine/shared";
import type { DB } from "../../db/connection.js";
import { eq } from "../../db/file-query.js";
import { characters } from "../../db/schema/index.js";
import { DATA_DIR } from "../../utils/data-dir.js";
import { dataPath } from "../../platform/data-layout.js";

export const CARD_LIBRARIES: readonly CardLibrary[] = ["character", "persona"];

/** Where each library's uploaded gallery videos live, one folder per card. */
export const GALLERY_VIDEO_ROOTS: Record<CardLibrary, string> = {
  character: dataPath(DATA_DIR, "gallery", "character-videos"),
  persona: dataPath(DATA_DIR, "gallery", "persona-videos"),
};

/** The video folder of a card filed in `library` (a missing or unknown library is "character"). */
export function galleryVideoRoot(library: string | null | undefined) {
  return GALLERY_VIDEO_ROOTS[library === "persona" ? "persona" : "character"];
}

/** Whether a card with this id is filed in `library`. Check it inside `withCardLock` before a folder write. */
export async function cardIsFiledIn(db: DB, id: string, library: CardLibrary) {
  const [row] = await db.select({ library: characters.library }).from(characters).where(eq(characters.id, id));
  return !!row && (row.library === "persona" ? "persona" : "character") === library;
}

const cardLocks = new Map<string, Promise<unknown>>();
const cardLockWaiters = new Map<string, number>();

/** How many tasks wait for this card's lock right now (diagnostics; regressions use it to see a queued read). */
export function cardLockWaiting(id: string) {
  return cardLockWaiters.get(id) ?? 0;
}

/**
 * Run `task` while nothing else changes this card's library or writes its per-library folders. Keyed by
 * card id only, so a move and a write that found the card under either library wait for each other: the
 * move holds it across the folder renames and the library write, and a writer resolves its folder from
 * the card's library inside it. Not reentrant; the avatar owner lock may be taken inside it, never around.
 */
export function withCardLock<T>(id: string, task: () => Promise<T>): Promise<T> {
  const previous = cardLocks.get(id);
  let next: Promise<T>;
  if (previous) {
    cardLockWaiters.set(id, (cardLockWaiters.get(id) ?? 0) + 1);
    next = previous
      .catch(() => undefined)
      .then(() => {
        const left = (cardLockWaiters.get(id) ?? 1) - 1;
        if (left > 0) cardLockWaiters.set(id, left);
        else cardLockWaiters.delete(id);
        return task();
      });
  } else {
    next = task();
  }
  cardLocks.set(id, next);
  void next
    .finally(() => {
      if (cardLocks.get(id) === next) cardLocks.delete(id);
    })
    .catch(() => undefined);
  return next;
}

/** A folder already exists on the other side of a move; nothing was renamed. */
export class CardFolderConflictError extends Error {
  readonly statusCode = 409 as const;
  constructor(message: string) {
    super(message);
    this.name = "CardFolderConflictError";
  }
}
