// What one reply did to its chat's lorebook timing (#10188): the sticky, cooldown and delay counters
// (`entryTimingStates`) and the ephemeral counts (`entryStateOverrides`). Saved on the reply's swipe, the way
// `macroVariableChanges` records chat variables, so a reroll can scan from the timing before its reply and a swipe
// switch or delete can put the shown swipe's timing in place.

import type { LorebookEntryTimingState } from "../types/lorebook.js";

/** Per-chat state of one entry: its ephemeral count and whether the chat turned it off. */
export type LorebookEntryStateOverride = { ephemeral?: number | null; enabled?: boolean };

/** The two per-chat maps a lorebook scan reads and advances, as stored in chat metadata. */
export type LorebookRuntimeState = {
  entryTimingStates: Record<string, LorebookEntryTimingState>;
  entryStateOverrides: Record<string, LorebookEntryStateOverride>;
};

type Change<T> = [before: T | null, after: T | null];

/** Entry id → [state before, state after]; null means the entry had no state. */
export type LorebookTimingChanges = {
  timing?: Record<string, Change<LorebookEntryTimingState>>;
  overrides?: Record<string, Change<LorebookEntryStateOverride>>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

/** Both maps from chat metadata, reading the older key names the stored metadata may still carry. */
export function readLorebookRuntimeState(meta: Record<string, unknown>): LorebookRuntimeState {
  const timing = meta.entryTimingStates ?? meta.lorebookEntryTimingStates;
  const overrides = meta.entryStateOverrides ?? meta.lorebookEntryStateOverrides;
  return {
    entryTimingStates: isRecord(timing) ? { ...(timing as LorebookRuntimeState["entryTimingStates"]) } : {},
    entryStateOverrides: isRecord(overrides) ? { ...(overrides as LorebookRuntimeState["entryStateOverrides"]) } : {},
  };
}

// Entry states are flat records of numbers, booleans and nulls, read back from JSON. A missing field and an explicit
// null differ: a missing `ephemeral` falls back to the entry's own count, a null one does not.
function sameState(a: unknown, b: unknown): boolean {
  if (!isRecord(a) || !isRecord(b)) return (a ?? null) === (b ?? null);
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((key) => Object.hasOwn(a, key) === Object.hasOwn(b, key) && a[key] === b[key]);
}

function diffMap<T>(before: Record<string, T>, after: Record<string, T>): Record<string, Change<T>> {
  // Entries, not assignment: a "__proto__" id must stay an own key.
  return Object.fromEntries(
    [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((id) => {
      const change: Change<T> = [
        Object.hasOwn(before, id) ? before[id]! : null,
        Object.hasOwn(after, id) ? after[id]! : null,
      ];
      return sameState(change[0], change[1]) ? [] : [[id, change]];
    }),
  );
}

/** The changes that turn `before` into `after`. */
export function diffLorebookRuntimeState(
  before: LorebookRuntimeState,
  after: LorebookRuntimeState,
): LorebookTimingChanges {
  const timing = diffMap(before.entryTimingStates, after.entryTimingStates);
  const overrides = diffMap(before.entryStateOverrides, after.entryStateOverrides);
  return {
    ...(Object.keys(timing).length ? { timing } : {}),
    ...(Object.keys(overrides).length ? { overrides } : {}),
  };
}

// Records are read back from message data, so anything malformed is skipped.
function readChanges(value: unknown, key: "timing" | "overrides"): Array<[string, Change<Record<string, unknown>>]> {
  const map = isRecord(value) ? value[key] : undefined;
  if (!isRecord(map)) return [];
  return Object.entries(map).filter(
    (entry): entry is [string, Change<Record<string, unknown>>] =>
      Array.isArray(entry[1]) &&
      entry[1].length === 2 &&
      entry[1].every((state: unknown) => state === null || isRecord(state)),
  );
}

/** Whether a reply carries a timing record at all; `{}` is a record of a scan that changed nothing. */
export const isLorebookTimingChanges = (value: unknown): value is LorebookTimingChanges => isRecord(value);

/** Add later changes of the same reply (a Continue): each entry keeps its first "before" and its last "after". */
export function mergeLorebookTimingChanges(earlier: unknown, later: LorebookTimingChanges): LorebookTimingChanges {
  const merged: LorebookTimingChanges = {};
  for (const key of ["timing", "overrides"] as const) {
    const changes = new Map(readChanges(earlier, key));
    for (const [id, [before, after]] of readChanges(later, key)) {
      changes.set(id, [changes.has(id) ? changes.get(id)![0] : before, after]);
    }
    const kept = [...changes].filter(([, [before, after]]) => !sameState(before, after));
    if (kept.length) merged[key] = Object.fromEntries(kept) as never;
  }
  return merged;
}

function replay(state: LorebookRuntimeState, records: unknown[], redo: boolean): LorebookRuntimeState {
  const next: LorebookRuntimeState = {
    entryTimingStates: { ...state.entryTimingStates },
    entryStateOverrides: { ...state.entryStateOverrides },
  };
  for (const record of records) {
    for (const [key, map] of [
      ["timing", next.entryTimingStates],
      ["overrides", next.entryStateOverrides],
    ] as const) {
      const target = map as Record<string, unknown>;
      for (const [id, [before, after]] of readChanges(record, key)) {
        const [expected, restored] = redo ? [before, after] : [after, before];
        // Someone changed it since (the user, a later reply, a deleted entry): their state stays.
        if (!sameState(Object.hasOwn(target, id) ? target[id] : null, expected)) continue;
        if (restored === null) delete target[id];
        else target[id] = restored;
      }
    }
  }
  return next;
}

/**
 * Put back the timing recorded replies replaced. Pass the records newest first.
 * An entry that no longer holds the state a reply left keeps its current state.
 */
export const undoLorebookTimingChanges = (state: LorebookRuntimeState, records: unknown[]) =>
  replay(state, records, false);

/** Apply recorded replies again, oldest first, wherever the state they replaced is still in place. */
export const redoLorebookTimingChanges = (state: LorebookRuntimeState, records: unknown[]) =>
  replay(state, records, true);

/** The entry ids a record touches, so a replay can leave out entries that no longer exist. */
export function lorebookTimingChangeIds(records: unknown[]): string[] {
  return [
    ...new Set(
      records.flatMap((record) =>
        [...readChanges(record, "timing"), ...readChanges(record, "overrides")].map(([id]) => id),
      ),
    ),
  ];
}

/** A record with only the entries `keep` accepts. */
export function pickLorebookTimingChanges(record: unknown, keep: (id: string) => boolean): LorebookTimingChanges {
  const picked: LorebookTimingChanges = {};
  for (const key of ["timing", "overrides"] as const) {
    const kept = readChanges(record, key).filter(([id]) => keep(id));
    if (kept.length) picked[key] = Object.fromEntries(kept) as never;
  }
  return picked;
}
