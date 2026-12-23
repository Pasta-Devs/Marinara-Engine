// Work the Engine does that nobody is waiting on: reading pictures for search, making files searchable by page,
// lorebook vectors, memory upkeep after a reply, model downloads, pictures and videos being made, add-ons writing
// with a model, the built-in model busy with side work, characters writing on their own, summaries catching up,
// automatic backups and updates. Each kind reports here while it runs, so the top bar can say what is using the
// computer instead of the Engine just feeling slow.
import { createAsyncContext } from "../platform/async-context.js";

export type BackgroundWorkKind =
  | "background-pictures"
  | "sticker-pictures"
  | "asset-pictures"
  | "file-pages"
  | "lorebook-vectors"
  | "memory-upkeep"
  | "download"
  | "image-generation"
  | "video-generation"
  | "addon"
  | "local-model"
  | "autonomous-message"
  | "conversation-summaries"
  | "backup"
  | "engine-update"
  | "package-install";

/** What a job is doing right now, when that is not its kind's own title. */
export type BackgroundWorkState = "waiting" | "reply-waiting";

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
  /** Pause stops the job for good (a picture or video being made): the list says Stop. */
  stops?: boolean;
  chatId?: string;
  state?: BackgroundWorkState;
  /** Built-in model: requests running and waiting beside the reply. */
  running?: number;
  queued?: number;
}

export interface BackgroundWorkHandle {
  readonly id: string;
  update(
    patch: Partial<Pick<BackgroundWorkItem, "label" | "using" | "done" | "total" | "state" | "running" | "queued">>,
  ): void;
  end(): void;
}

/**
 * `owners`: runs sharing one key (two overlapping warm-ups of one library); the entry goes when the last one ends.
 * `held`: one awaited call (runAsBackgroundWork) whose end always comes, so it is never forgotten while it runs.
 */
type Entry = { item: BackgroundWorkItem; onPause?: () => void; touched: number; owners: number; held?: boolean };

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
  held = false,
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
      held,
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
      // An empty patch only says the job is alive: nothing on the list changed.
      if (jobs.get(id) === mine && Object.keys(patch).length > 0) changed();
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
    if (!entry.held && now - entry.touched > FORGET_AFTER_MS) {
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

/**
 * Who a piece of work is for, carried through the async calls under it: a picture made inside an add-on's call or
 * a selfie command is listed under that add-on or chat without every caller passing it down.
 */
export interface BackgroundWorkContext {
  /** An add-on's name, or what the work is for ("Selfie for Dana"). */
  label?: string;
  chatId?: string;
}

const workContext = createAsyncContext<BackgroundWorkContext>();

export function withBackgroundWorkContext<T>(context: BackgroundWorkContext, fn: () => T): T {
  const outer = workContext.getStore();
  return workContext.run({ label: context.label ?? outer?.label, chatId: context.chatId ?? outer?.chatId }, fn);
}

export function currentBackgroundWorkContext(): BackgroundWorkContext | undefined {
  return workContext.getStore();
}

/**
 * Report one async call as a job for as long as it runs. `stop` lists Stop on it: the job's own abort controller is
 * handed to `run`, linked to `signal`, so Stop cancels it the way its caller would.
 */
export async function runAsBackgroundWork<T>(
  init: Omit<BackgroundWorkItem, "id" | "startedAt" | "canPause" | "stops">,
  run: (job: BackgroundWorkHandle, signal: AbortSignal | undefined) => Promise<T>,
  options: { stop?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  let controller: AbortController | null = null;
  let unlink = () => {};
  if (options.stop) {
    const own = new AbortController();
    controller = own;
    const outer = options.signal;
    if (outer?.aborted) own.abort(outer.reason);
    else if (outer) {
      const forward = () => own.abort(outer.reason);
      outer.addEventListener("abort", forward, { once: true });
      unlink = () => outer.removeEventListener("abort", forward);
    }
  }
  // Held: a backup, render or update install can run past FORGET_AFTER_MS without reporting, and its end is certain.
  const job = beginBackgroundWork(
    {
      ...init,
      stops: !!controller,
      onPause: controller
        ? () => controller!.abort(new DOMException("Stopped from the Working list", "AbortError"))
        : undefined,
    },
    true,
  );
  try {
    return await run(job, controller ? controller.signal : options.signal);
  } finally {
    unlink();
    job.end();
  }
}

const mediaJob = createAsyncContext<BackgroundWorkHandle>();

/**
 * A picture or video being made: listed from the moment it is asked for, "waiting for its turn" until the provider
 * call starts (see mediaJobStarted), with Stop. A call made inside one (a video's picture fallback, a retry on the
 * fallback connection) stays part of the outer job.
 */
export function runAsMediaJob<T>(
  kind: "image-generation" | "video-generation",
  details: { using?: string; chatId?: string; signal?: AbortSignal },
  run: (signal: AbortSignal | undefined) => Promise<T>,
): Promise<T> {
  const outer = mediaJob.getStore();
  if (outer) {
    // A fallback hop waits for its own turn again: the list says so until its provider call starts.
    // A fallback hop names its own model.
    const using = details.using?.trim();
    outer.update(using ? { state: "waiting", using } : { state: "waiting" });
    return run(details.signal);
  }
  const context = workContext.getStore();
  return runAsBackgroundWork(
    {
      kind,
      label: context?.label,
      using: details.using?.trim() || undefined,
      chatId: details.chatId ?? context?.chatId,
      state: "waiting",
    },
    (job, signal) => mediaJob.run(job, () => run(signal)),
    { stop: true, signal: details.signal },
  );
}

/** The provider call of the current picture or video has started: it no longer waits for its turn. */
export function mediaJobStarted(): void {
  const job = mediaJob.getStore();
  if (job) job.update({ state: undefined });
}
