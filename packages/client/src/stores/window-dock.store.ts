// ──────────────────────────────────────────────
// Store: docked windows (the columns beside the chat on a computer)
//
// The layout the user built is saved on this device (lib/window-dock-layout.ts explains it). Everything else is
// runtime: which dockable windows are open and how to name and close them, the pane elements docked windows draw
// into, the room beside the chat, an undo list, and the drag in progress.
// ──────────────────────────────────────────────
import { useMemo } from "react";
import type { ReactNode } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  EMPTY_DOCK_LAYOUT,
  dockChatMinWidth,
  findDockPlacement,
  fitDockLayout,
  parseDockLayout,
  visibleDockLayout,
  type DockLayout,
  type DockSide,
  type FittedDockLayout,
} from "../lib/window-dock-layout";

export interface DockWindowInfo {
  /** Plain text for menus and messages ("Stack below World state"). */
  name: string;
  title: ReactNode;
  icon?: ReactNode;
  /** What the window's own close button does. */
  close: () => void;
}

export type DockDropTarget =
  | { kind: "side"; side: DockSide }
  | { kind: "stack"; paneId: string; where: "above" | "below" }
  | { kind: "tab"; paneId: string; index?: number };

export interface DockDrag {
  windowId: string;
  /** Dragged by its tab (a docked window), not by a floating window's title bar. */
  fromTab: boolean;
  x: number;
  y: number;
  target: DockDropTarget | null;
}

const HISTORY_LIMIT = 30;

interface WindowDockState {
  layout: DockLayout;
  /** Windows the person took out of the dock: they float when they open again, instead of docking by default. */
  floated: string[];
  history: DockLayout[];
  /** Docking is on: a computer layout of the new UI with the chat showing. */
  available: boolean;
  /** The room between the sidebars that the chat and the columns share. */
  mainWidth: number;
  windows: Record<string, DockWindowInfo>;
  hosts: Record<string, HTMLElement>;
  drag: DockDrag | null;
  /** Changes the layout; `undoable: false` for steps the user can't undo one by one (a resize in progress). */
  setLayout: (next: DockLayout, options?: { undoable?: boolean }) => void;
  /** Saves the current layout as an undo step without changing it (before a resize). */
  checkpoint: () => void;
  undo: () => boolean;
  setAvailable: (available: boolean) => void;
  setMainWidth: (width: number) => void;
  registerWindow: (id: string, info: DockWindowInfo) => () => void;
  registerHost: (paneId: string, element: HTMLElement | null) => void;
  setDrag: (drag: DockDrag | null) => void;
  /** Notes that the person floated (true) or docked (false) a window themselves. */
  setFloated: (windowId: string, floated: boolean) => void;
}

export const useWindowDockStore = create<WindowDockState>()(
  persist(
    (set, get) => ({
      layout: EMPTY_DOCK_LAYOUT,
      floated: [],
      history: [],
      available: false,
      mainWidth: 0,
      windows: {},
      hosts: {},
      drag: null,
      setLayout: (next, options) =>
        set((state) =>
          next === state.layout
            ? state
            : {
                layout: next,
                history:
                  options?.undoable === false ? state.history : [...state.history, state.layout].slice(-HISTORY_LIMIT),
              },
        ),
      checkpoint: () => set((state) => ({ history: [...state.history, state.layout].slice(-HISTORY_LIMIT) })),
      undo: () => {
        const previous = get().history.at(-1);
        if (!previous) return false;
        set((state) => ({ layout: previous, history: state.history.slice(0, -1) }));
        return true;
      },
      setAvailable: (available) => set((state) => (state.available === available ? state : { available })),
      setMainWidth: (width) =>
        set((state) => (Math.abs(state.mainWidth - width) < 1 ? state : { mainWidth: Math.round(width) })),
      registerWindow: (id, info) => {
        set((state) => ({ windows: { ...state.windows, [id]: info } }));
        return () =>
          set((state) => {
            if (state.windows[id] !== info) return state;
            const windows = { ...state.windows };
            delete windows[id];
            return { windows };
          });
      },
      registerHost: (paneId, element) =>
        set((state) => {
          if ((state.hosts[paneId] ?? null) === element) return state;
          const hosts = { ...state.hosts };
          if (element) hosts[paneId] = element;
          else delete hosts[paneId];
          return { hosts };
        }),
      setDrag: (drag) => set({ drag }),
      setFloated: (windowId, floated) =>
        set((state) => {
          const has = state.floated.includes(windowId);
          if (has === floated) return state;
          return { floated: floated ? [...state.floated, windowId] : state.floated.filter((id) => id !== windowId) };
        }),
    }),
    {
      name: "marinara-window-dock",
      version: 1,
      partialize: (state) => ({ layout: state.layout, floated: state.floated }),
      merge: (persisted, current) => {
        const saved = persisted as { layout?: unknown; floated?: unknown } | undefined;
        return {
          ...current,
          layout: parseDockLayout(saved?.layout),
          floated: Array.isArray(saved?.floated)
            ? saved.floated.filter((id): id is string => typeof id === "string")
            : [],
        };
      },
    },
  ),
);

/** What is on screen: the open windows, fitted to the room there is. */
export function selectShownDockLayout(state: WindowDockState): FittedDockLayout {
  const visible = visibleDockLayout(state.layout, new Set(Object.keys(state.windows)));
  const viewport = typeof window === "undefined" ? 1440 : window.innerWidth;
  return fitDockLayout(visible, state.mainWidth, dockChatMinWidth(viewport));
}

export function useShownDockLayout(): FittedDockLayout {
  const layout = useWindowDockStore((state) => state.layout);
  const windows = useWindowDockStore((state) => state.windows);
  const mainWidth = useWindowDockStore((state) => state.mainWidth);
  const available = useWindowDockStore((state) => state.available);
  return useMemo(
    () =>
      available
        ? selectShownDockLayout({ ...useWindowDockStore.getState(), layout, windows, mainWidth })
        : { version: 1 as const, columns: [], folded: [] },
    [available, layout, windows, mainWidth],
  );
}

/** The pane a window is shown in right now, or null when it floats (or docking is off). */
export function useDockedPane(windowId: string): { paneId: string; active: boolean } | null {
  const shown = useShownDockLayout();
  return useMemo(() => {
    const placement = findDockPlacement(shown, windowId);
    return placement ? { paneId: placement.pane.id, active: placement.pane.active === windowId } : null;
  }, [shown, windowId]);
}

/** A docked window behaves pinned: a press in the chat beside it never closes it. */
export function isWindowDocked(windowId: string): boolean {
  const state = useWindowDockStore.getState();
  return state.available && findDockPlacement(state.layout, windowId) !== null;
}

/** The chat's width beside what is shown now. */
export function readDockChatWidth(state: WindowDockState = useWindowDockStore.getState()): number {
  const shown = selectShownDockLayout(state);
  return state.mainWidth - shown.columns.reduce((sum, column) => sum + column.width, 0);
}
