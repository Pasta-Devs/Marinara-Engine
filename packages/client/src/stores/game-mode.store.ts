import { applyGameWidgetUpdate } from "@marinara-engine/shared";
import { create } from "zustand";
import { isSameNpcAvatarResource, normalizeNpcAvatarName, withFreshNpcAvatarRevision } from "../lib/game-npc-avatar";
import { api } from "../lib/api-client";
import type {
  GameActiveState,
  GameMap,
  GameNpc,
  DiceRollResult,
  HudWidget,
  GameBlueprint,
  WidgetUpdate,
} from "@marinara-engine/shared";

interface GameModeStore {
  /** The active game ID (groupId that links all sessions). */
  activeGameId: string | null;
  /** Current session chat ID. */
  activeSessionChatId: string | null;
  /** Current game state. */
  gameState: GameActiveState;
  /** Current map. */
  currentMap: GameMap | null;
  /** All known maps for this game. */
  maps: GameMap[];
  /** ID of the map the party is currently on. */
  activeMapId: string | null;
  /** NPCs discovered in this game. */
  npcs: GameNpc[];
  /** Whether the setup wizard is showing. */
  isSetupActive: boolean;
  /** Rolls waiting for their own animation, in arrival order. */
  diceRollResults: DiceRollResult[];
  /** Character sheet modal state. */
  characterSheetOpen: boolean;
  characterSheetCharId: string | null;
  /** Session number. */
  sessionNumber: number;
  /** Model-designed HUD widgets. */
  hudWidgets: HudWidget[];
  /** Game blueprint from setup. */
  blueprint: GameBlueprint | null;

  // Actions
  setActiveGame: (gameId: string | null, sessionChatId?: string | null) => void;
  setGameState: (state: GameActiveState) => void;
  setCurrentMap: (map: GameMap | null) => void;
  setMaps: (maps: GameMap[], activeMapId?: string | null) => void;
  upsertMap: (map: GameMap, active?: boolean) => void;
  setNpcs: (npcs: GameNpc[]) => void;
  setSetupActive: (active: boolean) => void;
  setDiceRollResult: (result: DiceRollResult | null) => void;
  dismissDiceRollResult: () => void;
  openCharacterSheet: (charId: string) => void;
  closeCharacterSheet: () => void;
  setSessionNumber: (num: number) => void;
  setHudWidgets: (widgets: HudWidget[]) => void;
  applyWidgetUpdate: (update: WidgetUpdate) => HudWidget[];
  setBlueprint: (bp: GameBlueprint | null) => void;
  /** Patch avatarUrl on tracked NPCs after server-side image generation. */
  patchNpcAvatars: (avatars: Array<{ name: string; avatarUrl: string }>) => void;
  reset: () => void;
}

// Debounced widget persistence
let widgetPersistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingWidgetPersistence: { chatId: string; signature: string } | null = null;

export function getHudWidgetStateSignature(widgets: readonly HudWidget[]): string {
  return JSON.stringify(widgets);
}

export function getPendingHudWidgetPersistenceSignature(chatId: string): string | null {
  return pendingWidgetPersistence?.chatId === chatId ? pendingWidgetPersistence.signature : null;
}

export function registerPendingHudWidgetPersistence(chatId: string, widgets: readonly HudWidget[]) {
  pendingWidgetPersistence = { chatId, signature: getHudWidgetStateSignature(widgets) };
}

export function clearPendingHudWidgetPersist(chatId?: string, signature?: string) {
  const matchesChat = !chatId || pendingWidgetPersistence?.chatId === chatId;
  const matchesSignature = !signature || pendingWidgetPersistence?.signature === signature;
  if (matchesChat && widgetPersistTimer) {
    clearTimeout(widgetPersistTimer);
    widgetPersistTimer = null;
  }
  if (matchesChat && matchesSignature) {
    pendingWidgetPersistence = null;
  }
}

function debouncedPersistWidgets(chatId: string, widgets: HudWidget[]) {
  const signature = getHudWidgetStateSignature(widgets);
  pendingWidgetPersistence = { chatId, signature };
  if (widgetPersistTimer) clearTimeout(widgetPersistTimer);
  widgetPersistTimer = setTimeout(() => {
    widgetPersistTimer = null;
    api
      .put(`/game/${chatId}/widgets`, { widgets })
      .catch(() => {
        /* best-effort persistence */
      })
      .finally(() => {
        if (pendingWidgetPersistence?.chatId === chatId && pendingWidgetPersistence.signature === signature) {
          pendingWidgetPersistence = null;
        }
      });
  }, 1000);
}

function buildTrackedNpcStub(name: string, avatarUrl: string): GameNpc {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  return {
    id: slug || `npc-${Date.now()}`,
    name,
    emoji: "👤",
    description: "",
    location: "",
    reputation: 0,
    notes: [],
    avatarUrl,
  };
}

function slugifyMapId(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/** A map's id: its own, else a slug of its name, else `map-<position>`. Game Mode screens use it too. */
export function getMapId(map: GameMap | null | undefined, fallbackIndex = 0): string | null {
  if (!map) return null;
  const explicit = map.id?.trim();
  if (explicit) return explicit;
  return slugifyMapId(map.name || "") || `map-${fallbackIndex + 1}`;
}

function withMapId(map: GameMap, existingMaps: readonly GameMap[] = []): GameMap {
  const explicit = map.id?.trim();
  if (explicit) return explicit === map.id ? map : { ...map, id: explicit };

  const usedIds = new Set(existingMaps.map((entry, index) => getMapId(entry, index)).filter(Boolean) as string[]);
  const base = slugifyMapId(map.name || "") || "map";
  let id = base;
  let suffix = 2;
  while (usedIds.has(id)) {
    id = `${base}-${suffix++}`;
  }
  return { ...map, id };
}

function upsertMapList(maps: readonly GameMap[], map: GameMap): GameMap[] {
  const mapId = getMapId(map);
  if (!mapId) return [...maps, map];

  const index = maps.findIndex((entry, entryIndex) => getMapId(entry, entryIndex) === mapId);
  if (index < 0) return [...maps, map];

  const next = [...maps];
  next[index] = map;
  return next;
}

const INITIAL_STATE = {
  activeGameId: null,
  activeSessionChatId: null,
  gameState: "exploration" as GameActiveState,
  currentMap: null,
  maps: [],
  activeMapId: null,
  npcs: [],
  isSetupActive: false,
  diceRollResults: [],
  characterSheetOpen: false,
  characterSheetCharId: null,
  sessionNumber: 1,
  hudWidgets: [],
  blueprint: null,
};

export const useGameModeStore = create<GameModeStore>((set) => ({
  ...INITIAL_STATE,

  setActiveGame: (gameId, sessionChatId) =>
    set((state) => ({
      activeGameId: gameId,
      activeSessionChatId: sessionChatId ?? null,
      diceRollResults:
        gameId === state.activeGameId && (sessionChatId ?? null) === state.activeSessionChatId
          ? state.diceRollResults
          : [],
    })),
  setGameState: (state) => set({ gameState: state }),
  setCurrentMap: (map) =>
    set((s) => {
      if (!map) return { currentMap: null, activeMapId: null };
      const mapWithId = withMapId(map, s.maps);
      const mapId = getMapId(mapWithId);
      return {
        currentMap: mapWithId,
        maps: upsertMapList(s.maps, mapWithId),
        activeMapId: mapId,
      };
    }),
  setMaps: (maps, activeMapId) =>
    set((s) => {
      const normalizedMaps = maps.reduce<GameMap[]>((acc, map) => {
        const mapWithId = withMapId(map, acc);
        return upsertMapList(acc, mapWithId);
      }, []);
      const preferredId =
        activeMapId ??
        s.activeMapId ??
        getMapId(s.currentMap) ??
        (normalizedMaps[0] ? getMapId(normalizedMaps[0]) : null);
      const currentMap =
        normalizedMaps.find((map, index) => getMapId(map, index) === preferredId) ?? normalizedMaps[0] ?? null;
      return {
        maps: normalizedMaps,
        currentMap,
        activeMapId: currentMap ? getMapId(currentMap) : null,
      };
    }),
  upsertMap: (map, active = true) =>
    set((s) => {
      const mapWithId = withMapId(map, s.maps);
      const mapId = getMapId(mapWithId);
      return {
        maps: upsertMapList(s.maps, mapWithId),
        ...(active ? { currentMap: mapWithId, activeMapId: mapId } : {}),
      };
    }),
  setNpcs: (npcs) =>
    set((s) => {
      // Preserve existing avatarUrls: the incoming list may come from a stale
      // chat-metadata cache that predates a recent /generate-assets call. If
      // we already have an avatarUrl for an NPC and the incoming record is
      // missing one, keep ours rather than clobbering it to null.
      const existingByName = new Map<string, string>();
      for (const existing of s.npcs) {
        if (existing.avatarUrl && existing.name) {
          existingByName.set(normalizeNpcAvatarName(existing.name), existing.avatarUrl);
        }
      }
      const merged = npcs.map((npc) => {
        const preserved = existingByName.get(normalizeNpcAvatarName(npc.name ?? ""));
        if (!preserved) return npc;
        if (!npc.avatarUrl || isSameNpcAvatarResource(npc.avatarUrl, preserved)) {
          return { ...npc, avatarUrl: preserved };
        }
        return npc;
      });
      return { npcs: merged };
    }),
  patchNpcAvatars: (avatars) =>
    set((s) => {
      let modified = false;
      const nextNpcs = s.npcs.map((npc) => {
        const npcName = normalizeNpcAvatarName(npc.name);
        const match = avatars.find((avatar) => normalizeNpcAvatarName(avatar.name) === npcName);
        if (match) {
          const avatarUrl = withFreshNpcAvatarRevision(match.avatarUrl);
          modified = true;
          return { ...npc, avatarUrl };
        }
        return npc; // preserve reference — no churn
      });

      for (const avatar of avatars) {
        const avatarName = normalizeNpcAvatarName(avatar.name);
        const exists = nextNpcs.some((npc) => normalizeNpcAvatarName(npc.name) === avatarName);
        if (!exists) {
          nextNpcs.push(buildTrackedNpcStub(avatar.name, withFreshNpcAvatarRevision(avatar.avatarUrl)));
          modified = true;
        }
      }

      // Return the SAME state reference when nothing actually changed.
      // Zustand skips subscriber notification on reference equality, which
      // prevents infinite render loops caused by useEffect → store update →
      // useSyncExternalStore synchronous re-subscription → repeat.
      if (!modified) return s;
      return { npcs: nextNpcs };
    }),
  setSetupActive: (active) => set({ isSetupActive: active }),
  setDiceRollResult: (result) =>
    set((state) => ({ diceRollResults: result ? [...state.diceRollResults, result] : [] })),
  dismissDiceRollResult: () => set((state) => ({ diceRollResults: state.diceRollResults.slice(1) })),
  openCharacterSheet: (charId) => set({ characterSheetOpen: true, characterSheetCharId: charId }),
  closeCharacterSheet: () => set({ characterSheetOpen: false, characterSheetCharId: null }),
  setSessionNumber: (num) => set({ sessionNumber: num }),
  setHudWidgets: (widgets) => set({ hudWidgets: widgets }),
  applyWidgetUpdate: (update) => {
    let nextWidgets: HudWidget[] = [];
    set((s) => {
      const updatedWidgets = applyGameWidgetUpdate(s.hudWidgets, update);
      // Persist to server
      const chatId = s.activeSessionChatId;
      if (chatId) debouncedPersistWidgets(chatId, updatedWidgets);
      nextWidgets = updatedWidgets;
      return { hudWidgets: updatedWidgets };
    });
    return nextWidgets;
  },
  setBlueprint: (bp) => set({ blueprint: bp }),
  reset: () => set(INITIAL_STATE),
}));
