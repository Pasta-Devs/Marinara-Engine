/**
 * "Things to try" progress: tasks seen done (by the server, by the app, or ticked by hand), tasks skipped, and Explorer
 * achievements already sent. Once a task is seen done it stays done, so deleting the chat that showed it doesn't untick
 * it. Kept in this browser and on the server, merged, so every device shows the same count and the same next steps
 * (QC panel 4 #43: 7 of 10 on the computer, 4 of 10 on the tablet).
 */
import type { DiscoveryTrailId } from "@marinara-engine/shared";
import { markFeatureTipSeen, type FeatureTipId } from "./feature-tips";
import { THINGS_TO_TRY_BY_ID } from "./things-to-try";

const STORAGE_KEY = "marinara:things-to-try:v1";
export const THINGS_TO_TRY_CHANGED_EVENT = "marinara:things-to-try-changed";

export interface ThingsToTryState {
  /** Task id -> when it was first seen done (0 = already done the first time the list loaded). */
  done: Record<string, number>;
  /** Task ids ticked by hand, so Undo can untick them. */
  ticked: Record<string, number>;
  skipped: Record<string, number>;
  /** Trails whose Explorer achievement was sent. */
  explorer: Record<string, number>;
  /** Whether the first load has set the baseline. */
  started: boolean;
}

const EMPTY: ThingsToTryState = { done: {}, ticked: {}, skipped: {}, explorer: {}, started: false };

/** The in-place tips that name a task: finishing the task retires its tip. */
const TASK_TIPS: Partial<Record<string, FeatureTipId>> = {
  M1: "chatDefaultsConversation",
  M2: "settingsProfilesRoleplay",
  S1: "branches",
  S2: "peekPrompt",
};

const record = (value: unknown): Record<string, number> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, number>) : {};

export function readThingsToTry(): ThingsToTryState {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<ThingsToTryState> | null;
    if (!parsed) return { ...EMPTY };
    return {
      done: record(parsed.done),
      ticked: record(parsed.ticked),
      skipped: record(parsed.skipped),
      explorer: record(parsed.explorer),
      started: parsed.started === true,
    };
  } catch {
    return { ...EMPTY };
  }
}

function write(state: ThingsToTryState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or a full quota: progress shows again from the server's data next time.
  }
  window.dispatchEvent(new Event(THINGS_TO_TRY_CHANGED_EVENT));
}

function update(change: (state: ThingsToTryState) => boolean) {
  if (typeof window === "undefined") return;
  const state = readThingsToTry();
  if (change(state)) write(state);
}

/**
 * Records tasks seen done. The first call only sets the baseline (time 0), so an experienced user's
 * existing work doesn't count as "just done" and reorder the list.
 */
export function recordThingsDone(ids: Iterable<string>) {
  update((state) => {
    let changed = !state.started;
    const at = state.started ? Date.now() : 0;
    for (const id of ids) {
      if (!THINGS_TO_TRY_BY_ID.has(id) || state.done[id] !== undefined) continue;
      state.done[id] = at;
      const tip = TASK_TIPS[id];
      if (tip) markFeatureTipSeen(tip);
      changed = true;
    }
    state.started = true;
    return changed;
  });
}

/** An action that has no saved trace (opened a search result, Peek prompt) counts its task as done. */
export function markThingTried(id: string) {
  recordThingsDone([id]);
}

export function tickThing(id: string) {
  update((state) => {
    if (state.done[id] !== undefined) return false;
    state.done[id] = Date.now();
    state.ticked[id] = Date.now();
    delete state.skipped[id];
    const tip = TASK_TIPS[id];
    if (tip) markFeatureTipSeen(tip);
    return true;
  });
}

export function untickThing(id: string) {
  update((state) => {
    if (state.ticked[id] === undefined) return false;
    delete state.ticked[id];
    delete state.done[id];
    return true;
  });
}

export function skipThing(id: string) {
  update((state) => {
    state.skipped[id] = Date.now();
    return true;
  });
}

export function unskipThing(id: string) {
  update((state) => {
    if (state.skipped[id] === undefined) return false;
    delete state.skipped[id];
    return true;
  });
}

export function markExplorerSent(trail: DiscoveryTrailId) {
  update((state) => {
    if (state.explorer[trail] !== undefined) return false;
    state.explorer[trail] = Date.now();
    return true;
  });
}

const HOT_TRAIL_MS = 24 * 60 * 60 * 1000;

/** The trail of the task done most recently, for a day: its next step moves to the top. */
export function hotTrail(state: ThingsToTryState, now = Date.now()): DiscoveryTrailId | null {
  let best: { trail: DiscoveryTrailId; at: number } | null = null;
  for (const [id, at] of Object.entries(state.done)) {
    if (!at || now - at > HOT_TRAIL_MS) continue;
    const task = THINGS_TO_TRY_BY_ID.get(id);
    if (task && (!best || at > best.at)) best = { trail: task.trail, at };
  }
  return best?.trail ?? null;
}

// ── The same progress on every device ──

/** Where the server keeps it (the per-user app settings). */
export const THINGS_TO_TRY_SETTINGS_PATH = "/app-settings/things_to_try_progress";
const SYNC_DEBOUNCE_MS = 2000;

function earliest(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out = { ...a };
  for (const [id, at] of Object.entries(b)) {
    if (typeof at !== "number") continue;
    out[id] = out[id] === undefined ? at : Math.min(out[id]!, at);
  }
  return out;
}

/**
 * Two devices' progress as one: everything done or skipped on either, at the earlier time; a hand tick only where the
 * task is done; started once either has started (a merge never resets it).
 */
export function mergeThingsToTry(local: ThingsToTryState, remote: ThingsToTryState): ThingsToTryState {
  const done = earliest(local.done, remote.done);
  const ticked = Object.fromEntries(
    Object.entries(earliest(local.ticked, remote.ticked)).filter(([id]) => done[id] !== undefined),
  );
  return {
    done,
    ticked,
    skipped: earliest(local.skipped, remote.skipped),
    explorer: earliest(local.explorer, remote.explorer),
    started: local.started || remote.started,
  };
}

/** The server's copy as a state; anything unreadable is an empty one. */
export function parseThingsToTry(value: string | null | undefined): ThingsToTryState {
  try {
    const parsed = JSON.parse(value ?? "null") as Partial<ThingsToTryState> | null;
    if (!parsed || typeof parsed !== "object") return { ...EMPTY };
    return {
      done: record(parsed.done),
      ticked: record(parsed.ticked),
      skipped: record(parsed.skipped),
      explorer: record(parsed.explorer),
      started: parsed.started === true,
    };
  } catch {
    return { ...EMPTY };
  }
}

const sameState = (a: ThingsToTryState, b: ThingsToTryState) => JSON.stringify(a) === JSON.stringify(b);

let syncStarted = false;

/**
 * Once per window: merges the server's progress into this browser's, then sends this browser's back about two seconds
 * after each change. This browser's copy stays the offline cache.
 */
export function startThingsToTrySync(server: {
  get: () => Promise<{ value: string | null } | null | undefined>;
  put: (value: string) => Promise<unknown>;
}) {
  if (syncStarted || typeof window === "undefined") return;
  syncStarted = true;
  let timer = 0;
  let loaded = false;
  const push = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      void server.put(JSON.stringify(readThingsToTry())).catch(() => {
        /* offline: the next change or load sends it */
      });
    }, SYNC_DEBOUNCE_MS);
  };
  window.addEventListener(THINGS_TO_TRY_CHANGED_EVENT, () => {
    if (loaded) push();
  });
  void server
    .get()
    .then((response) => {
      const remote = parseThingsToTry(response?.value);
      const local = readThingsToTry();
      const merged = mergeThingsToTry(local, remote);
      loaded = true;
      if (!sameState(merged, local)) write(merged);
      if (!sameState(merged, remote)) push();
    })
    .catch(() => {
      // The server was not reached: keep this browser's progress and try again next load.
      loaded = true;
    });
}
