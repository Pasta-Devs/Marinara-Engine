// Work the Engine does that nobody is waiting on: reading pictures for search, making files searchable by page,
// lorebook vectors, memory upkeep after a reply, model downloads. Each kind reports here while it runs, so the top
// bar can say what is using the computer instead of the Engine just feeling slow.

export type BackgroundWorkKind =
  | "background-pictures"
  | "sticker-pictures"
  | "asset-pictures"
  | "file-pages"
  | "lorebook-vectors"
  | "memory-upkeep"
  | "download";

export interface BackgroundWorkItem {
  id: string;
  kind: BackgroundWorkKind;
  /** What the job works on, in the user's own words where there are some (a file, lorebook or model name). */
  label?: string;
  /** The model or service doing the work ("Nemotron-3.5-Embed-1B"). */
  using?: string;
  done?: number;
  total?: number;
  startedAt: number;
  canPause: boolean;
  chatId?: string;
}

export interface BackgroundWorkHandle {
  readonly id: string;
  update(patch: Partial<Pick<BackgroundWorkItem, "label" | "using" | "done" | "total">>): void;
  end(): void;
}

/** `owners`: runs sharing one key (two overlapping warm-ups of one library); the entry goes when the last one ends. */
type Entry = { item: BackgroundWorkItem; onPause?: () => void; touched: number; owners: number };

/**
 * A job not heard from for this long is taken off the list: one whose run ended without saying so (a crash between
 * steps) must not show "Working" forever. Every kind reports at least once per picture, batch or scene.
 */
const FORGET_AFTER_MS = 15 * 60_000;

const jobs = new Map<string, Entry>();
// Starts from the clock, so a page still holding the version of the Engine before a restart is not told "no change".
let version = Date.now();
let waiters: Array<() => void> = [];
let notifyTimer: ReturnType<typeof setTimeout> | null = null;
let counter = 0;

/** Wake the long polls; progress updates are batched so a fast job does not answer every poll on every step. */
function changed(now = false) {
  if (now) {
    if (notifyTimer) clearTimeout(notifyTimer);
    notifyTimer = null;
    version++;
    const wake = waiters;
    waiters = [];
    for (const resolve of wake) resolve();
    return;
  }
  if (notifyTimer) return;
  notifyTimer = setTimeout(() => changed(true), 500);
  notifyTimer.unref?.();
}

/**
 * Report a job while it runs. `key` keeps one entry for work that starts again and again (one run per picture
 * library): a second begin with the same key returns the job already listed. `onPause` makes the job pausable.
 */
export function beginBackgroundWork(
  init: Omit<BackgroundWorkItem, "id" | "startedAt" | "canPause"> & { key?: string; onPause?: () => void },
): BackgroundWorkHandle {
  const { key, onPause, ...fields } = init;
  const id = key ?? `${init.kind}:${++counter}`;
  let entry = jobs.get(id);
  if (entry) {
    Object.assign(entry.item, fields);
    entry.onPause = onPause ?? entry.onPause;
    entry.item.canPause = !!entry.onPause;
    entry.touched = Date.now();
    entry.owners++;
  } else {
    entry = {
      item: { ...fields, id, startedAt: Date.now(), canPause: !!onPause },
      onPause,
      touched: Date.now(),
      owners: 1,
    };
    jobs.set(id, entry);
  }
  const mine = entry;
  changed(true);
  let ended = false;
  return {
    id,
    update(patch) {
      if (ended) return;
      Object.assign(mine.item, patch);
      mine.touched = Date.now();
      // Taken off the list after a step longer than FORGET_AFTER_MS: still running, so it is listed again.
      if (!jobs.has(id)) {
        jobs.set(id, mine);
        changed(true);
        return;
      }
      if (jobs.get(id) === mine) changed();
    },
    end() {
      if (ended) return;
      ended = true;
      if (--mine.owners > 0) return;
      if (jobs.get(id) === mine) {
        jobs.delete(id);
        changed(true);
      }
    },
  };
}

export function listBackgroundWork(): { version: number; items: BackgroundWorkItem[] } {
  const now = Date.now();
  for (const [id, entry] of jobs) {
    if (now - entry.touched > FORGET_AFTER_MS) {
      jobs.delete(id);
      version++;
    }
  }
  return {
    version,
    items: [...jobs.values()].map(({ item }) => ({ ...item })).sort((a, b) => a.startedAt - b.startedAt),
  };
}

/** The list once it differs from `after`, or after `timeoutMs` (a long poll). */
export async function waitForBackgroundWork(after: number, timeoutMs: number, signal?: AbortSignal) {
  if (after !== version) return listBackgroundWork();
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      waiters = waiters.filter((waiter) => waiter !== done);
      resolve();
    };
    const timer = setTimeout(done, timeoutMs);
    timer.unref?.();
    signal?.addEventListener("abort", done, { once: true });
    waiters.push(done);
  });
  return listBackgroundWork();
}

/** Pause a pausable job; false when there is no such job or it cannot pause. */
export function pauseBackgroundWork(id: string): boolean {
  const entry = jobs.get(id);
  if (!entry?.onPause) return false;
  entry.onPause();
  return true;
}
