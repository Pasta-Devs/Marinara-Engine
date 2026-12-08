// ──────────────────────────────────────────────
// Zustand Store: Game State Slice (RPG Companion)
// ──────────────────────────────────────────────
import { create } from "zustand";
import { coerceGameStateTextFields, type GameState } from "@marinara-engine/shared";

interface GameStateStore {
  current: GameState | null;
  isVisible: boolean;
  isRefreshing: boolean;
  refreshingChatId: string | null;
  expandedSections: Set<string>;
  /** Flushes any pending debounced game-state patch immediately. */
  flushPatch: (() => Promise<void>) | null;

  // Actions
  setGameState: (state: GameState | null) => void;
  setVisible: (visible: boolean) => void;
  setRefreshingChat: (chatId: string | null) => void;
  clearRefreshingChat: (chatId: string | null) => void;
  toggleSection: (section: string) => void;
  registerFlushPatch: (id: string, fn: () => Promise<void>) => () => void;
  reset: () => void;
}

const flushPatchCallbacks = new Map<string, () => Promise<void>>();

function normalizeGameState(state: GameState | null): GameState | null {
  if (!state) return null;
  return { ...state, ...coerceGameStateTextFields(state as unknown as Record<string, unknown>) };
}

function buildFlushPatch() {
  if (flushPatchCallbacks.size === 0) return null;
  return async () => {
    const callbacks = Array.from(flushPatchCallbacks.values());
    const results = await Promise.allSettled(callbacks.map((callback) => callback()));
    const failures = results.filter((result) => result.status === "rejected");
    if (failures.length > 0) {
      throw new Error(
        `Failed to flush ${failures.length} game-state patch callback${failures.length === 1 ? "" : "s"}.`,
      );
    }
  };
}

export const useGameStateStore = create<GameStateStore>((set) => ({
  current: null,
  isVisible: true,
  isRefreshing: false,
  refreshingChatId: null,
  expandedSections: new Set(["location", "characters", "stats"]),
  flushPatch: null,

  setGameState: (state) =>
    set((currentStore) => ({
      current: normalizeGameState(state),
      isRefreshing: currentStore.refreshingChatId !== null && currentStore.refreshingChatId === state?.chatId,
    })),
  setVisible: (visible) => set({ isVisible: visible }),
  setRefreshingChat: (chatId) =>
    set((currentStore) => ({
      refreshingChatId: chatId,
      isRefreshing: chatId !== null && chatId === currentStore.current?.chatId,
    })),
  clearRefreshingChat: (chatId) =>
    set((currentStore) => {
      if (!currentStore.refreshingChatId || currentStore.refreshingChatId !== chatId) return {};
      return { refreshingChatId: null, isRefreshing: false };
    }),
  registerFlushPatch: (id, fn) => {
    flushPatchCallbacks.set(id, fn);
    set({ flushPatch: buildFlushPatch() });
    return () => {
      flushPatchCallbacks.delete(id);
      set({ flushPatch: buildFlushPatch() });
    };
  },

  toggleSection: (section) =>
    set((s) => {
      const expanded = new Set(s.expandedSections);
      if (expanded.has(section)) expanded.delete(section);
      else expanded.add(section);
      return { expandedSections: expanded };
    }),

  reset: () => {
    flushPatchCallbacks.clear();
    set({
      current: null,
      isVisible: true,
      isRefreshing: false,
      refreshingChatId: null,
      expandedSections: new Set(["location", "characters", "stats"]),
      flushPatch: null,
    });
  },
}));

// Chats that answered "no game state yet" a moment ago. A chat without one left `current` empty, so every view that
// loads it on mount (the HUD, the Tracker panel) asked the server again, and opening Chat settings or another page
// over the chat fetched it once more (QC Dec 1 #24). For a short while the empty answer counts as loaded too; a
// generation's own refresh still brings in a state made later.
const EMPTY_GAME_STATE_TTL_MS = 30_000;
const emptyGameStateAt = new Map<string, number>();

/** Notes what a mount-time load of `chatId`'s game state returned. */
export function noteGameStateLoaded(chatId: string, state: GameState | null) {
  if (state) emptyGameStateAt.delete(chatId);
  else emptyGameStateAt.set(chatId, Date.now());
}

const gameStateLoads = new Map<string, Promise<GameState | null>>();

/**
 * A mount-time load of `chatId`'s game state, shared while it runs: the roleplay HUD and the Tracker panel mount
 * together when a chat opens and each asked the server for the same state.
 */
export function loadGameStateOnce(chatId: string, load: () => Promise<GameState | null>): Promise<GameState | null> {
  let pending = gameStateLoads.get(chatId);
  if (!pending) {
    pending = load()
      .then((state) => {
        noteGameStateLoaded(chatId, state ?? null);
        return state ?? null;
      })
      .finally(() => gameStateLoads.delete(chatId));
    gameStateLoads.set(chatId, pending);
  }
  return pending;
}

/** Whether `chatId`'s game state is already loaded (held in the store, or known to be empty a moment ago). */
export function isGameStateLoaded(chatId: string): boolean {
  const current = useGameStateStore.getState().current;
  if (current?.chatId === chatId) return true;
  // Another chat's state still in the store must be replaced, so that counts as not loaded.
  if (current) return false;
  const at = emptyGameStateAt.get(chatId);
  return at !== undefined && Date.now() - at < EMPTY_GAME_STATE_TTL_MS;
}
