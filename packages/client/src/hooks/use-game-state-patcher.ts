import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import type { GameState, PlayerStats } from "@marinara-engine/shared";
import { ApiError, api } from "../lib/api-client";
import { translate } from "../localization/i18n";
import { readStoredJson, removeStoredValue, writeStoredJson } from "../lib/stored-settings";
import { useGameStateStore } from "../stores/game-state.store";
import { isJsonRecord } from "@marinara-engine/shared";

export type GameStatePatchField =
  | "date"
  | "time"
  | "location"
  | "weather"
  | "temperature"
  | "worldCustomFields"
  | "presentCharacters"
  | "playerStats"
  | "personaStats"
  | "personaPools"
  | "fieldLocks"
  | "hiddenTrackerFields"
  /** NPC portraits picked in this edit, name to avatar path. Only sent, never part of the shown state. */
  | "npcPortraitPicks"
  /** Whole live ruleset sheet state for the game, keyed by normalized card name. */
  | "rulesetLive";

type GameStatePatch = Partial<Record<GameStatePatchField, unknown>>;
type GameStatePatchTarget = {
  messageId?: string;
  swipeIndex?: number;
};
type QueuedGameStatePatch = {
  chatId: string;
  target: GameStatePatchTarget;
  fields: GameStatePatch;
  revision: number;
};
type InFlightGameStatePatch = {
  chatId: string;
  controller: AbortController;
  promise: Promise<void>;
  canceled: boolean;
};

const PATCH_DEBOUNCE_MS = 500;
const PATCH_QUEUE_STORAGE_KEY = "marinara:pending-game-state-patches:v1";
const pendingPatches = new Map<string, QueuedGameStatePatch>();
const durablePatches = new Map<string, QueuedGameStatePatch>();
const patchTimers = new Map<string, ReturnType<typeof setTimeout>>();
const inFlightPatches = new Map<string, InFlightGameStatePatch>();
let beforeUnloadListeners = 0;
let restoredStoredPatches = false;
let nextPatchRevision = 1;
let editCount = 0;

function createEmptyPlayerStats(): PlayerStats {
  return {
    stats: [],
    attributes: null,
    skills: {},
    inventory: [],
    activeQuests: [],
    status: "",
  };
}

export function createEmptyGameState(chatId: string): GameState {
  return {
    id: "",
    chatId,
    messageId: "",
    swipeIndex: 0,
    date: null,
    time: null,
    location: null,
    weather: null,
    temperature: null,
    worldCustomFields: [],
    presentCharacters: [],
    recentEvents: [],
    playerStats: null,
    personaStats: null,
    fieldLocks: null,
    hiddenTrackerFields: null,
    createdAt: "",
  };
}

function getCurrentGameStateForChat(chatId: string) {
  const current = useGameStateStore.getState().current;
  return current?.chatId === chatId ? current : null;
}

function getPatchTarget(state: GameState | null): GameStatePatchTarget {
  if (!state) return {};
  return {
    messageId: state.messageId || undefined,
    swipeIndex:
      typeof state.swipeIndex === "number" && Number.isInteger(state.swipeIndex) && state.swipeIndex >= 0
        ? state.swipeIndex
        : undefined,
  };
}

function getPatchKey(chatId: string, target: GameStatePatchTarget) {
  return `${chatId}\u0000${target.messageId ?? ""}\u0000${target.swipeIndex ?? ""}`;
}

function getNextPatchRevision() {
  const revision = nextPatchRevision;
  nextPatchRevision += 1;
  return revision;
}

function cloneQueuedPatch(queued: QueuedGameStatePatch): QueuedGameStatePatch {
  return {
    chatId: queued.chatId,
    target: { ...queued.target },
    fields: { ...queued.fields },
    revision: queued.revision,
  };
}

function validateStoredPatchEntry(value: unknown): [string, QueuedGameStatePatch] | null {
  if (!Array.isArray(value) || value.length !== 2 || typeof value[0] !== "string" || !isJsonRecord(value[1])) {
    return null;
  }

  const queued = value[1];
  if (typeof queued.chatId !== "string" || !isJsonRecord(queued.fields)) return null;
  const target = isJsonRecord(queued.target) ? queued.target : {};
  const messageId = typeof target.messageId === "string" ? target.messageId : undefined;
  const swipeIndex =
    typeof target.swipeIndex === "number" && Number.isInteger(target.swipeIndex) && target.swipeIndex >= 0
      ? target.swipeIndex
      : undefined;

  return [
    value[0],
    {
      chatId: queued.chatId,
      target: { messageId, swipeIndex },
      fields: queued.fields,
      revision: typeof queued.revision === "number" ? queued.revision : getNextPatchRevision(),
    },
  ];
}

function persistPendingPatches() {
  if (typeof window === "undefined") return;
  // Best effort only. The active in-memory queue remains authoritative.
  const entries = Array.from(durablePatches.entries()).filter(([, queued]) => Object.keys(queued.fields).length > 0);
  if (entries.length === 0) removeStoredValue(PATCH_QUEUE_STORAGE_KEY);
  else writeStoredJson(PATCH_QUEUE_STORAGE_KEY, entries);
}

function restorePendingPatchesFromStorage() {
  if (restoredStoredPatches || typeof window === "undefined") return;
  restoredStoredPatches = true;

  const parsed = readStoredJson(PATCH_QUEUE_STORAGE_KEY);
  if (!Array.isArray(parsed)) return;
  for (const rawEntry of parsed) {
    const entry = validateStoredPatchEntry(rawEntry);
    if (!entry) continue;
    const [key, queued] = entry;
    const existing = pendingPatches.get(key);
    const restored = {
      chatId: queued.chatId,
      target: queued.target,
      fields: {
        ...(existing?.fields ?? {}),
        ...queued.fields,
      },
      revision: getNextPatchRevision(),
    };
    pendingPatches.set(key, restored);
    durablePatches.set(key, cloneQueuedPatch(restored));
  }
  persistPendingPatches();
}

/** Later fields win; portrait picks merge by name, so a pick of one NPC does not drop another's. */
function mergePatchFields(earlier: GameStatePatch, later: GameStatePatch): GameStatePatch {
  const merged = { ...earlier, ...later };
  if (isJsonRecord(earlier.npcPortraitPicks) && isJsonRecord(later.npcPortraitPicks)) {
    merged.npcPortraitPicks = { ...earlier.npcPortraitPicks, ...later.npcPortraitPicks };
  }
  return merged;
}

function requeuePatch(key: string, queued: QueuedGameStatePatch) {
  const existing = pendingPatches.get(key);
  const next = {
    chatId: queued.chatId,
    target: queued.target,
    fields: mergePatchFields(queued.fields, existing?.fields ?? {}),
    revision: getNextPatchRevision(),
  };
  pendingPatches.set(key, next);
  durablePatches.set(key, cloneQueuedPatch(next));
  persistPendingPatches();
}

function buildPayload(queued: QueuedGameStatePatch) {
  const payload: GameStatePatch & GameStatePatchTarget = { ...queued.fields };
  if (queued.target.messageId) {
    payload.messageId = queued.target.messageId;
  }
  if (queued.target.swipeIndex !== undefined) {
    payload.swipeIndex = queued.target.swipeIndex;
  }
  // Pairs, as the server refuses a whole request with a key such as "__proto__", and names can be anything.
  if (isJsonRecord(payload.npcPortraitPicks)) payload.npcPortraitPicks = Object.entries(payload.npcPortraitPicks);

  return payload;
}

/** Goes up with every tracker edit, so a read can tell that one was made while it was under way. */
export function trackerEditCount() {
  return editCount;
}

function queuePatch(chatId: string, field: GameStatePatchField, value: unknown) {
  editCount += 1;
  const target = getPatchTarget(getCurrentGameStateForChat(chatId));
  const key = getPatchKey(chatId, target);
  const existingDurable = durablePatches.get(key);
  const queued = pendingPatches.get(key) ?? {
    chatId,
    target,
    fields: { ...(existingDurable?.fields ?? {}) },
    revision: getNextPatchRevision(),
  };
  queued.fields = mergePatchFields(queued.fields, { [field]: value });
  queued.revision = getNextPatchRevision();
  pendingPatches.set(key, queued);
  durablePatches.set(key, cloneQueuedPatch(queued));
  persistPendingPatches();

  const existingTimer = patchTimers.get(key);
  if (existingTimer) clearTimeout(existingTimer);

  patchTimers.set(
    key,
    setTimeout(() => {
      void flushGameStatePatch(chatId).catch((error) => {
        console.warn("[game-state] Failed to flush game-state patch", error);
      });
    }, PATCH_DEBOUNCE_MS),
  );
}

export async function flushGameStatePatch(chatId?: string) {
  const errors: unknown[] = [];
  const entries = Array.from(pendingPatches.entries()).filter(([, queued]) => !chatId || queued.chatId === chatId);

  for (const [key, queued] of entries) {
    const timer = patchTimers.get(key);
    if (timer) clearTimeout(timer);
    patchTimers.delete(key);

    if (Object.keys(queued.fields).length === 0) continue;
    const queuedSnapshot: QueuedGameStatePatch = {
      chatId: queued.chatId,
      target: { ...queued.target },
      fields: { ...queued.fields },
      revision: queued.revision,
    };
    pendingPatches.delete(key);
    durablePatches.set(key, cloneQueuedPatch(queuedSnapshot));
    persistPendingPatches();

    const previousInFlight = inFlightPatches.get(key);
    if (previousInFlight) {
      try {
        await previousInFlight.promise;
      } catch (error) {
        if (!previousInFlight.canceled) {
          requeuePatch(key, queuedSnapshot);
          errors.push(error);
          continue;
        }
        // Superseded/discarded writes should not block the queued replacement.
      }
    }

    const controller = new AbortController();
    const inFlightEntry: InFlightGameStatePatch = {
      chatId: queuedSnapshot.chatId,
      controller,
      promise: Promise.resolve(),
      canceled: false,
    };
    const request: Promise<void> = api
      .patch(
        `/chats/${queuedSnapshot.chatId}/game-state`,
        { ...buildPayload(queuedSnapshot), manual: true },
        { signal: controller.signal },
      )
      .then(() => undefined)
      .catch((error) => {
        const staleExplicitTarget =
          error instanceof ApiError &&
          error.status === 404 &&
          queuedSnapshot.target.messageId &&
          queuedSnapshot.target.swipeIndex !== undefined;
        if (!inFlightEntry.canceled && !staleExplicitTarget) {
          requeuePatch(key, queuedSnapshot);
        }
        if (staleExplicitTarget) {
          durablePatches.delete(key);
          pendingPatches.delete(key);
          persistPendingPatches();
        }
        throw error;
      })
      .finally(() => {
        if (inFlightPatches.get(key)?.promise === request) {
          inFlightPatches.delete(key);
        }
      });
    inFlightEntry.promise = request;
    inFlightPatches.set(key, inFlightEntry);

    try {
      await request;
      const durable = durablePatches.get(key);
      if (durable?.revision === queuedSnapshot.revision) {
        durablePatches.delete(key);
        persistPendingPatches();
      }
    } catch (error) {
      if (!inFlightEntry.canceled) errors.push(error);
    }
  }

  const inFlightResults = await Promise.allSettled(
    Array.from(inFlightPatches.values())
      .filter((entry) => !chatId || entry.chatId === chatId)
      .map((entry) => entry.promise),
  );
  for (const result of inFlightResults) {
    if (result.status === "rejected") errors.push(result.reason);
  }

  if (errors.length > 0) {
    throw new Error(`Failed to flush ${errors.length} game-state patch${errors.length === 1 ? "" : "es"}.`);
  }
}

export function discardPendingGameStatePatch(chatId?: string) {
  const keys = new Set([
    ...Array.from(pendingPatches.entries())
      .filter(([, queued]) => !chatId || queued.chatId === chatId)
      .map(([key]) => key),
    ...Array.from(durablePatches.entries())
      .filter(([, queued]) => !chatId || queued.chatId === chatId)
      .map(([key]) => key),
  ]);

  for (const key of keys) {
    const timer = patchTimers.get(key);
    if (timer) clearTimeout(timer);
    patchTimers.delete(key);
    pendingPatches.delete(key);
    durablePatches.delete(key);
  }
  persistPendingPatches();

  const inFlightKeys = Array.from(inFlightPatches.entries())
    .filter(([, entry]) => !chatId || entry.chatId === chatId)
    .map(([key]) => key);
  for (const key of inFlightKeys) {
    const entry = inFlightPatches.get(key);
    if (!entry) continue;
    entry.canceled = true;
    entry.controller.abort();
    inFlightPatches.delete(key);
  }

  if (!chatId) {
    restoredStoredPatches = false;
    nextPatchRevision = 1;
  }
}

function flushGameStatePatchOnUnload() {
  for (const [key, queued] of pendingPatches.entries()) {
    const timer = patchTimers.get(key);
    if (timer) clearTimeout(timer);
    patchTimers.delete(key);

    if (Object.keys(queued.fields).length === 0) continue;
    const queuedSnapshot = cloneQueuedPatch(queued);
    durablePatches.set(key, queuedSnapshot);
    const payload = buildPayload(queued);
    void api
      .patch(`/chats/${queued.chatId}/game-state`, { ...payload, manual: true }, { keepalive: true })
      .then(() => {
        if (pendingPatches.get(key)?.revision === queuedSnapshot.revision) {
          pendingPatches.delete(key);
        }
        if (durablePatches.get(key)?.revision === queuedSnapshot.revision) {
          durablePatches.delete(key);
          persistPendingPatches();
        }
      })
      .catch(() => {
        // The patch stays in durablePatches, so the next load sends it again.
      });
  }
  persistPendingPatches();
}

function retainBeforeUnloadFlush() {
  restorePendingPatchesFromStorage();
  if (pendingPatches.size > 0) {
    void flushGameStatePatch().catch((error) => {
      console.warn("[game-state] Failed to flush restored game-state patches", error);
    });
  }

  if (beforeUnloadListeners === 0) {
    window.addEventListener("beforeunload", flushGameStatePatchOnUnload);
  }
  beforeUnloadListeners += 1;

  return () => {
    beforeUnloadListeners = Math.max(0, beforeUnloadListeners - 1);
    if (beforeUnloadListeners === 0) {
      window.removeEventListener("beforeunload", flushGameStatePatchOnUnload);
    }
  };
}

/** Returns false when the trackers are updating: the edit is based on values that are about to be replaced. */
export function patchGameStateField(chatId: string, field: GameStatePatchField, value: unknown): boolean {
  const store = useGameStateStore.getState();
  if (store.isRefreshing) {
    toast.info(translate("chat.trackers.editWhileUpdating"), { id: "tracker-edit-while-updating" });
    return false;
  }
  const prev = getCurrentGameStateForChat(chatId);
  const nextState = { ...(prev ?? createEmptyGameState(chatId)), [field]: value } as GameState;
  store.setGameState(nextState);
  queuePatch(chatId, field, value);
  return true;
}

/**
 * Saves a picked NPC portrait, and tells the server it is a pick, so the chat can give it back when they return.
 */
export function patchNpcPortrait(chatId: string, presentCharacters: unknown, name: string, avatarPath: string) {
  if (!patchGameStateField(chatId, "presentCharacters", presentCharacters)) return;
  queuePatch(chatId, "npcPortraitPicks", { [name]: avatarPath });
}

export function patchPlayerStatsField(chatId: string, field: keyof PlayerStats, value: unknown) {
  const current = getCurrentGameStateForChat(chatId)?.playerStats ?? createEmptyPlayerStats();
  patchGameStateField(chatId, "playerStats", { ...current, [field]: value });
}

/**
 * Write several `playerStats` fields as one patch.
 *
 * Needed wherever editing one field implies changing another: equipping a carried
 * Inventory Tracker item both adds it to `inventoryTrackerEquipped` and removes it
 * from `inventoryTrackerInventory`. Two `patchPlayerStatsField` calls would queue two
 * patches built from the same stale snapshot, and the second would drop the first.
 */
export function patchPlayerStatsFields(
  chatId: string,
  patch: Partial<PlayerStats> | ((current: PlayerStats) => Partial<PlayerStats>),
) {
  const current = getCurrentGameStateForChat(chatId)?.playerStats ?? createEmptyPlayerStats();
  // Callers whose patch is *derived* from other fields must pass a function, so the
  // derivation reads the snapshot being written to rather than the one captured when
  // the component last rendered. Otherwise an agent write landing between render and
  // click would be overwritten by stale derived values.
  const resolved = typeof patch === "function" ? patch(current) : patch;
  if (Object.keys(resolved).length === 0) return;
  patchGameStateField(chatId, "playerStats", { ...current, ...resolved });
}

export function useGameStatePatcher(chatId: string | null, registrationId?: string) {
  const registerFlushPatch = useGameStateStore((s) => s.registerFlushPatch);

  const patchField = useCallback(
    (field: GameStatePatchField, value: unknown) => {
      if (!chatId) return;
      patchGameStateField(chatId, field, value);
    },
    [chatId],
  );

  const patchPlayerStats = useCallback(
    (field: keyof PlayerStats, value: unknown) => {
      if (!chatId) return;
      patchPlayerStatsField(chatId, field, value);
    },
    [chatId],
  );

  const patchPlayerStatsMany = useCallback(
    (patch: Partial<PlayerStats> | ((current: PlayerStats) => Partial<PlayerStats>)) => {
      if (!chatId) return;
      patchPlayerStatsFields(chatId, patch);
    },
    [chatId],
  );

  const flushPatch = useCallback(async () => {
    if (!chatId) return;
    await flushGameStatePatch(chatId);
  }, [chatId]);

  useEffect(() => retainBeforeUnloadFlush(), []);

  useEffect(() => {
    if (!registrationId) return;
    const unregister = registerFlushPatch(registrationId, flushPatch);
    return () => {
      unregister();
      void flushPatch().catch((error) => {
        console.warn("[game-state] Failed to flush game-state patch on cleanup", error);
      });
    };
  }, [flushPatch, registerFlushPatch, registrationId]);

  return { patchField, patchPlayerStats, patchPlayerStatsMany, flushPatch };
}
