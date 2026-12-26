// ──────────────────────────────────────────────
// UI overhaul preview: layout state
//
// The overhaul layout (single tab bar, Library pane on the right, Library
// landing pages) is a preview that can be switched off in
// Settings > Appearance. The desktop shell gets the tab bar and side panes;
// phones and tablets get the mobile overhaul (top bar with the Library Stack,
// All Tabs viewer, long-press message sheet). Everything here is per device.
// ──────────────────────────────────────────────
import { useSyncExternalStore } from "react";
import { create, type StateCreator } from "zustand";
import { persist } from "zustand/middleware";
import type { SplitPage } from "../lib/split-view-env";
import { deferPageEditorLeave } from "../lib/editor-leave";
import type { MessageButtonId, MessageButtonMode } from "../components/overhaul/message-buttons";

export type OverhaulTabKind =
  | "chat"
  | "character"
  | "persona"
  | "lorebook"
  | "preset"
  | "connection"
  | "agent"
  | "regex"
  | "library"
  | "docs"
  | "mari"
  | "schedules"
  | "prompt-viewer"
  | "app";

/** `group` is the tab group (Vivaldi-style stack) the tab belongs to, if any. */
export type OverhaulTab = { kind: OverhaulTabKind; id: string; group?: string };

/** A closed tab, with where it sat in the strip and its group then, so reopening it puts it back there. */
export type ClosedOverhaulTab = OverhaulTab & { index?: number; groupInfo?: OverhaulTabGroup };

/** A tab group: its name, and the tab you were last on inside it (clicking the group opens that one). */
export type OverhaulTabGroup = { name: string; lastKey?: string };

/** Library sections shown in the right-hand Library pane. */
export type LibrarySection =
  | "characters"
  | "personas"
  | "lorebooks"
  | "presets"
  | "profiles"
  | "regex"
  | "connections"
  | "agents"
  | "tools"
  | "assets"
  | "rulesets"
  | "backgrounds"
  | "game-assets"
  | "settings"
  | "extensions"
  | "bot-browser"
  /** Recently deleted chats (QC panel 4 #1): a page with no row of its own in the Library list. */
  | "deleted-chats";

export type OverhaulSettingsTab =
  | "general"
  | "chatting"
  | "shortcuts"
  | "appearance"
  | "conversation"
  | "roleplay"
  | "game"
  | "media"
  | "data"
  | "advanced";

/** Chat settings drawer arrangement for one chat mode: section ids in order, and hidden ones. */
/**
 * Chat settings' Edit arrangement for one chat mode. `quick` lists the sections pinned to Quick (the phone's Quick
 * page, the Quick view on computers); unset means the built-in set (Connection, Prompt Preset, Persona, Lorebooks).
 */
export type OverhaulChatSettingsLayout = { order: string[]; hidden: string[]; quick?: string[] };

/** How big the Characters / Personas gallery cards are. */
export type GalleryCardSize = "small" | "medium" | "large";

export type OverhaulGamePaneTab = "party" | "inventory" | "journal" | "map" | "sessions" | "dm";

/** Split view: the page on the second side, the side it's on, and its share of the room (0.5 = half). */
export type OverhaulSplit = { page: SplitPage; side: "left" | "right"; size: number };

export function overhaulTabKey(tab: OverhaulTab) {
  return `${tab.kind}:${tab.id}`;
}

interface OverhaulState {
  /** Card size in the Characters / Personas galleries (this device). */
  galleryCardSize: GalleryCardSize;
  /** Characters / Personas: show the Library as a list (table) instead of the picture grid. */
  galleryListView: boolean;
  /** Library pages showing everything together instead of in folders ("characters", "lorebooks", ...). */
  libraryFlatPages: string[];
  setLibraryFlat: (page: string, flat: boolean) => void;
  /** Buttons shown on messages per chat mode (null: the defaults); the rest wait in the ⋯ menu. */
  messageButtons: Partial<Record<MessageButtonMode, MessageButtonId[]>> | null;
  setMessageButtons: (mode: MessageButtonMode, ids: MessageButtonId[] | null) => void;
  /** With a mouse: the message buttons always show, instead of only while the pointer is over a message. */
  messageButtonsAlways: boolean;
  setMessageButtonsAlways: (always: boolean) => void;
  /** The one sidebar (right side): which view it shows, Chats or the Library sections. */
  sidePane: OverhaulSidePane;
  setSidePane: (sidePane: OverhaulSidePane) => void;
  /** Phones and tablets: the sidebar as a page that slides over from the right (the Library button). */
  mobileSidePageOpen: boolean;
  setMobileSidePageOpen: (open: boolean) => void;
  /**
   * Phones and tablets: the open Library section was picked from the Library list page, so back returns to that list
   * (QC Nov 22). Cleared by any other way out. Not persisted.
   */
  libraryHubReturn: boolean;
  setLibraryHubReturn: (libraryHubReturn: boolean) => void;
  setGalleryCardSize: (size: GalleryCardSize) => void;
  setGalleryListView: (list: boolean) => void;
  /** The person's choice; on by default on this branch. */
  enabled: boolean;
  /** Set by AppShell: the desktop shell is showing (not the phone overlay shell). */
  desktop: boolean;
  tabs: OverhaulTab[];
  /** The Library landing page shown in the main area, when no editor is open. */
  libraryPage: LibrarySection | null;
  /** Which of the overhaul's Settings tabs is open. */
  settingsTab: OverhaulSettingsTab;
  setSettingsTab: (tab: OverhaulSettingsTab) => void;
  setEnabled: (enabled: boolean) => void;
  setDesktop: (desktop: boolean) => void;
  touchTab: (tab: OverhaulTab) => void;
  closeTab: (tab: OverhaulTab) => void;
  /** Tabs the person closed this session, newest last, for "Reopen closed tab" (Ctrl+Shift+T). */
  closedTabs: ClosedOverhaulTab[];
  /** Call before closing the tab: it notes where in the strip (and in which group) the tab was. */
  rememberClosedTab: (tab: OverhaulTab) => void;
  /** Takes the most recently closed tab off the list, or the closed tab with `key` when given. */
  takeClosedTab: (key?: string) => ClosedOverhaulTab | null;
  /** Opens a closed tab again where it was in the strip, in its group (made again if it closed with it). */
  restoreClosedTab: (tab: ClosedOverhaulTab) => void;
  /** Drag-to-reorder: put the tab with `key` at `index` in the strip. */
  moveTab: (key: string, index: number) => void;
  /** Tab groups by id. A group's tabs always sit next to each other in `tabs`. */
  tabGroups: Record<string, OverhaulTabGroup>;
  /** Put tabs in a new group (at the first tab's place); returns the group id. */
  createTabGroup: (keys: string[], name?: string) => string;
  /** Move a tab into a group (null = out of its group). `index` places it; by default it goes to the group's end. */
  setTabGroup: (key: string, groupId: string | null, index?: number) => void;
  /** Move a whole group so it starts at `index` in `tabs`. */
  moveTabGroup: (groupId: string, index: number) => void;
  renameTabGroup: (groupId: string, name: string) => void;
  /** Dissolve a group; its tabs stay open. */
  ungroupTabs: (groupId: string) => void;
  setTabGroupLastKey: (groupId: string, key: string) => void;
  /** Professor Mari's chat is the page on screen (her tab). */
  activeMari: boolean;
  openMari: () => void;
  /** An installed Home app (Noodle, Slurp...) is on screen in its own tab: its package id. */
  activeApp: string | null;
  openApp: (id: string) => void;
  /** The Character schedules page is on screen (its tab). */
  activeSchedules: boolean;
  /** Open the schedules page; with an id, on that character's schedule. */
  openSchedules: (characterId?: string) => void;
  /** The character the schedules page should show next (set by openSchedules, read once by the page). */
  schedulesCharacterId: string | null;
  setSchedulesCharacterId: (id: string | null) => void;
  /** The Prompt viewer (kolache's AIO) is the page on screen (its tab). */
  activePromptViewer: boolean;
  openPromptViewer: () => void;
  setLibraryPage: (section: LibrarySection | null) => void;
  /** Docs tabs: tab id -> open guide path (null = guide index). */
  docsTabs: Record<string, string | null>;
  /** The Docs tab showing in the main area, if any. */
  activeDocsTab: string | null;
  /** Open the docs in a tab. `newTab` gives the guide its own tab (Macro Reference). */
  openDocs: (path: string | null, options?: { newTab?: boolean }) => void;
  setDocsPath: (tabId: string, path: string | null) => void;
  leaveDocs: () => void;
  /** Chat settings drawer: per chat mode order/hidden sections (Edit mode). */
  chatSettingsLayouts: Record<string, OverhaulChatSettingsLayout>;
  setChatSettingsLayout: (mode: string, layout: OverhaulChatSettingsLayout | null) => void;
  /** Float the drawer as the movable, resizable window instead of docking it on the right. */
  chatSettingsFloating: boolean;
  setChatSettingsFloating: (floating: boolean) => void;
  chatSettingsEditing: boolean;
  setChatSettingsEditing: (editing: boolean) => void;
  /** Computers: Chat settings shows every section ("all") or only the ones pinned to Quick. */
  chatSettingsView: "all" | "quick";
  setChatSettingsView: (view: "all" | "quick") => void;
  /** Not kept: a section hidden in Edit that a search result showed for this visit. */
  chatSettingsRevealed: string | null;
  setChatSettingsRevealed: (id: string | null) => void;
  /** Game Mode's right pane (Party, Inventory, Journal, Map, Sessions). */
  gamePaneOpen: boolean;
  setGamePaneOpen: (open: boolean) => void;
  /** Not kept: the pane is open but folded away because the scene has no room beside it. */
  gamePaneMadeRoom: boolean;
  setGamePaneMadeRoom: (madeRoom: boolean) => void;
  /** Not kept: the player opened the pane again while there is no room, so it floats over the scene. */
  gamePaneForced: boolean;
  setGamePaneForced: (forced: boolean) => void;
  gamePaneTab: OverhaulGamePaneTab;
  setGamePaneTab: (tab: OverhaulGamePaneTab) => void;
  /** The DM tab shows the DM screen in a wide pane. */
  gamePaneWide: boolean;
  setGamePaneWide: (wide: boolean) => void;
  /** Where Chat settings shows the game's own tools (the game portals them in). */
  gameSettingsSlot: HTMLElement | null;
  setGameSettingsSlot: (element: HTMLElement | null) => void;
  /** Phones and tablets: the Safari-style All Tabs viewer is open. */
  allTabsOpen: boolean;
  setAllTabsOpen: (open: boolean) => void;
  /** Not kept: how many Message actions sheets are open. First-run tips wait while one covers the chat. */
  messageSheetOpen: number;
  changeMessageSheetOpen: (delta: 1 | -1) => void;
  /** Desktop split view: a second page beside the main one (null = one page). */
  split: OverhaulSplit | null;
  setSplit: (split: OverhaulSplit | null) => void;
  /** Not kept: the second side is on screen (a split needs room for two pages; phones never split). */
  splitShown: boolean;
  /** Not kept: there is room for two pages here and now. */
  splitRoom: boolean;
  /** Not kept: what is being dragged that can be dropped at a side of the page to split it. */
  splitDrag: SplitPage | null;
  setSplitDrag: (page: SplitPage | null) => void;
}

/** A group's tabs stay side by side: each group gathers at its first tab's place. */
function keepGroupsTogether(tabs: OverhaulTab[]): OverhaulTab[] {
  const out: OverhaulTab[] = [];
  const placed = new Set<string>();
  for (const tab of tabs) {
    if (!tab.group) out.push(tab);
    else if (!placed.has(tab.group)) {
      placed.add(tab.group);
      out.push(...tabs.filter((entry) => entry.group === tab.group));
    }
  }
  return out;
}

/** Drop groups that no longer have tabs, and group marks that point at a missing group. */
function withoutEmptyGroups(state: { tabs: OverhaulTab[]; tabGroups: Record<string, OverhaulTabGroup> }) {
  const used = new Set(state.tabs.map((tab) => tab.group).filter(Boolean) as string[]);
  const tabGroups = Object.fromEntries(Object.entries(state.tabGroups).filter(([id]) => used.has(id)));
  const tabs = state.tabs.map((tab) => (tab.group && !tabGroups[tab.group] ? { kind: tab.kind, id: tab.id } : tab));
  return { tabs, tabGroups };
}

export type OverhaulSidePane = "chats" | "library";

type OverhaulCreator = StateCreator<OverhaulState, [["zustand/persist", unknown]]>;

/**
 * A change that takes a page's open editor off screen (a Game assets file with unsaved edits) asks that editor first,
 * as the UI store does for item editors (lib/editor-leave). Hydration writes through the store itself, not this.
 */
const guardPageLeave =
  (creator: OverhaulCreator): OverhaulCreator =>
  (setState, get, api) =>
    creator(
      ((next: Partial<OverhaulState> | ((state: OverhaulState) => Partial<OverhaulState>)) => {
        const state = get();
        const patch = typeof next === "function" ? next(state) : next;
        const apply = () => setState(patch);
        if (!deferPageEditorLeave({ ...state, ...patch }, apply)) apply();
      }) as typeof setState,
      get,
      api,
    );

export const useOverhaulStore = create<OverhaulState>()(
  persist(
    guardPageLeave((set, get) => ({
      enabled: true,
      desktop: true,
      tabs: [],
      libraryPage: null,
      settingsTab: "general",
      setSettingsTab: (settingsTab) => set({ settingsTab }),
      setEnabled: (enabled) => set({ enabled }),
      setDesktop: (desktop) => set({ desktop }),
      touchTab: (tab) =>
        set((state) => {
          const key = overhaulTabKey(tab);
          if (state.tabs.some((existing) => overhaulTabKey(existing) === key)) return state;
          // No limit: tabs that don't fit the strip go to its overflow menu instead of being closed.
          return { tabs: [...state.tabs, { kind: tab.kind, id: tab.id }] };
        }),
      closedTabs: [],
      rememberClosedTab: (tab) =>
        set((state) => {
          const key = overhaulTabKey(tab);
          const index = state.tabs.findIndex((existing) => overhaulTabKey(existing) === key);
          const group = index >= 0 ? state.tabs[index]!.group : undefined;
          const closed: ClosedOverhaulTab = { kind: tab.kind, id: tab.id };
          if (index >= 0) closed.index = index;
          if (group && state.tabGroups[group]) {
            closed.group = group;
            closed.groupInfo = { name: state.tabGroups[group]!.name };
          }
          return {
            closedTabs: [...state.closedTabs.filter((existing) => overhaulTabKey(existing) !== key), closed].slice(-20),
          };
        }),
      takeClosedTab: (key) => {
        const closed = get().closedTabs;
        const index =
          key === undefined ? closed.length - 1 : closed.findIndex((entry) => overhaulTabKey(entry) === key);
        const tab = closed[index] ?? null;
        if (tab) set({ closedTabs: closed.filter((_, i) => i !== index) });
        return tab;
      },
      restoreClosedTab: (closed) =>
        set((state) => {
          const key = overhaulTabKey(closed);
          if (state.tabs.some((existing) => overhaulTabKey(existing) === key)) return state;
          const tab: OverhaulTab = { kind: closed.kind, id: closed.id };
          let tabGroups = state.tabGroups;
          if (closed.group) {
            tab.group = closed.group;
            // The group closed with its last tab: it comes back under its name.
            if (!tabGroups[closed.group])
              tabGroups = { ...tabGroups, [closed.group]: { name: closed.groupInfo?.name ?? "Group" } };
          }
          const tabs = [...state.tabs];
          tabs.splice(Math.max(0, Math.min(closed.index ?? tabs.length, tabs.length)), 0, tab);
          return { tabs: keepGroupsTogether(tabs), tabGroups };
        }),
      closeTab: (tab) =>
        set((state) =>
          withoutEmptyGroups({
            tabs: state.tabs.filter((existing) => overhaulTabKey(existing) !== overhaulTabKey(tab)),
            tabGroups: state.tabGroups,
          }),
        ),
      moveTab: (key, index) =>
        set((state) => {
          const from = state.tabs.findIndex((tab) => overhaulTabKey(tab) === key);
          if (from < 0) return state;
          const tabs = [...state.tabs];
          const [moved] = tabs.splice(from, 1);
          tabs.splice(Math.max(0, Math.min(index > from ? index - 1 : index, tabs.length)), 0, moved!);
          return { tabs };
        }),
      tabGroups: {},
      createTabGroup: (keys, name) => {
        const id = `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        set((state) => {
          const wanted = new Set(keys);
          const members = state.tabs.filter((tab) => wanted.has(overhaulTabKey(tab)));
          if (!members.length) return state;
          const at = state.tabs.findIndex((tab) => wanted.has(overhaulTabKey(tab)));
          const rest = state.tabs.filter((tab) => !wanted.has(overhaulTabKey(tab)));
          const before = state.tabs.slice(0, at).filter((tab) => !wanted.has(overhaulTabKey(tab))).length;
          rest.splice(before, 0, ...members.map((tab) => ({ ...tab, group: id })));
          const count = Object.keys(state.tabGroups).length + 1;
          return withoutEmptyGroups({
            tabs: rest,
            tabGroups: { ...state.tabGroups, [id]: { name: name?.trim() || `Group ${count}` } },
          });
        });
        return id;
      },
      setTabGroup: (key, groupId, index) =>
        set((state) => {
          const from = state.tabs.findIndex((tab) => overhaulTabKey(tab) === key);
          if (from < 0) return state;
          const moved: OverhaulTab = { ...state.tabs[from]!, group: groupId ?? undefined };
          if (!groupId) delete moved.group;
          const tabs = state.tabs.filter((_, i) => i !== from);
          let at: number;
          if (index !== undefined) at = index > from ? index - 1 : index;
          else if (groupId) {
            const last = tabs.map((tab) => tab.group).lastIndexOf(groupId);
            at = last >= 0 ? last + 1 : tabs.length;
          } else {
            // Leaving a group: land just after it.
            const oldGroup = state.tabs[from]!.group;
            const last = oldGroup ? tabs.map((tab) => tab.group).lastIndexOf(oldGroup) : -1;
            at = last >= 0 ? last + 1 : from;
          }
          tabs.splice(Math.max(0, Math.min(at, tabs.length)), 0, moved);
          return withoutEmptyGroups({ tabs: keepGroupsTogether(tabs), tabGroups: state.tabGroups });
        }),
      moveTabGroup: (groupId, index) =>
        set((state) => {
          const first = state.tabs.findIndex((tab) => tab.group === groupId);
          if (first < 0) return state;
          const members = state.tabs.filter((tab) => tab.group === groupId);
          const before = state.tabs.slice(0, index).filter((tab) => tab.group !== groupId).length;
          const rest = state.tabs.filter((tab) => tab.group !== groupId);
          rest.splice(before, 0, ...members);
          return { tabs: rest };
        }),
      renameTabGroup: (groupId, name) =>
        set((state) =>
          state.tabGroups[groupId]
            ? {
                tabGroups: {
                  ...state.tabGroups,
                  [groupId]: { ...state.tabGroups[groupId]!, name: name.trim() || state.tabGroups[groupId]!.name },
                },
              }
            : state,
        ),
      ungroupTabs: (groupId) =>
        set((state) => {
          const { [groupId]: _removed, ...tabGroups } = state.tabGroups;
          return {
            tabGroups,
            tabs: state.tabs.map((tab) => (tab.group === groupId ? { kind: tab.kind, id: tab.id } : tab)),
          };
        }),
      setTabGroupLastKey: (groupId, key) =>
        set((state) =>
          state.tabGroups[groupId] && state.tabGroups[groupId]!.lastKey !== key
            ? { tabGroups: { ...state.tabGroups, [groupId]: { ...state.tabGroups[groupId]!, lastKey: key } } }
            : state,
        ),
      activeMari: false,
      openMari: () =>
        set({
          activeMari: true,
          activeSchedules: false,
          activePromptViewer: false,
          activeDocsTab: null,
          libraryPage: null,
          activeApp: null,
          libraryHubReturn: false,
        }),
      activeApp: null,
      openApp: (activeApp) =>
        set({
          activeApp,
          activeMari: false,
          activeSchedules: false,
          activePromptViewer: false,
          activeDocsTab: null,
          libraryPage: null,
          libraryHubReturn: false,
        }),
      activeSchedules: false,
      openSchedules: (characterId) =>
        set({
          activeSchedules: true,
          activePromptViewer: false,
          schedulesCharacterId: characterId ?? null,
          activeMari: false,
          activeDocsTab: null,
          libraryPage: null,
          activeApp: null,
          libraryHubReturn: false,
        }),
      schedulesCharacterId: null,
      setSchedulesCharacterId: (schedulesCharacterId) => set({ schedulesCharacterId }),
      activePromptViewer: false,
      openPromptViewer: () =>
        set({
          activePromptViewer: true,
          activeSchedules: false,
          activeMari: false,
          activeDocsTab: null,
          libraryPage: null,
          activeApp: null,
          libraryHubReturn: false,
        }),
      setLibraryPage: (libraryPage) =>
        set(
          libraryPage
            ? {
                libraryPage,
                activeDocsTab: null,
                activeMari: false,
                activeSchedules: false,
                activePromptViewer: false,
                activeApp: null,
              }
            : { libraryPage },
        ),
      docsTabs: {},
      activeDocsTab: null,
      openDocs: (path, options) =>
        set((state) => {
          const tabId = options?.newTab && path ? path : "main";
          return {
            docsTabs: { ...state.docsTabs, [tabId]: path ?? state.docsTabs[tabId] ?? null },
            activeDocsTab: tabId,
            activeMari: false,
            activeSchedules: false,
            activePromptViewer: false,
            activeApp: null,
            libraryPage: null,
            libraryHubReturn: false,
          };
        }),
      setDocsPath: (tabId, path) => set((state) => ({ docsTabs: { ...state.docsTabs, [tabId]: path } })),
      leaveDocs: () =>
        set({
          activeDocsTab: null,
          activeMari: false,
          activeSchedules: false,
          activePromptViewer: false,
          activeApp: null,
        }),
      chatSettingsLayouts: {},
      setChatSettingsLayout: (mode, layout) =>
        set((state) => {
          const chatSettingsLayouts = { ...state.chatSettingsLayouts };
          if (layout) chatSettingsLayouts[mode] = layout;
          else delete chatSettingsLayouts[mode];
          return { chatSettingsLayouts };
        }),
      chatSettingsFloating: false,
      setChatSettingsFloating: (chatSettingsFloating) => set({ chatSettingsFloating }),
      chatSettingsEditing: false,
      setChatSettingsEditing: (chatSettingsEditing) => set({ chatSettingsEditing }),
      chatSettingsView: "all",
      setChatSettingsView: (chatSettingsView) => set({ chatSettingsView }),
      chatSettingsRevealed: null,
      setChatSettingsRevealed: (chatSettingsRevealed) => set({ chatSettingsRevealed }),
      gamePaneOpen: true,
      setGamePaneOpen: (gamePaneOpen) => set({ gamePaneOpen, ...(gamePaneOpen ? {} : { gamePaneForced: false }) }),
      gamePaneMadeRoom: false,
      setGamePaneMadeRoom: (gamePaneMadeRoom) => set({ gamePaneMadeRoom }),
      gamePaneForced: false,
      setGamePaneForced: (gamePaneForced) => set({ gamePaneForced }),
      gamePaneTab: "party",
      setGamePaneTab: (gamePaneTab) => set({ gamePaneTab }),
      gamePaneWide: true,
      setGamePaneWide: (gamePaneWide) => set({ gamePaneWide }),
      gameSettingsSlot: null,
      setGameSettingsSlot: (gameSettingsSlot) => set({ gameSettingsSlot }),
      allTabsOpen: false,
      setAllTabsOpen: (allTabsOpen) => set({ allTabsOpen }),
      messageSheetOpen: 0,
      changeMessageSheetOpen: (delta) =>
        set((state) => ({ messageSheetOpen: Math.max(0, state.messageSheetOpen + delta) })),
      split: null,
      setSplit: (split) => set({ split }),
      splitShown: false,
      splitRoom: false,
      splitDrag: null,
      setSplitDrag: (splitDrag) => set({ splitDrag }),
      galleryCardSize: "medium",
      setGalleryCardSize: (galleryCardSize) => set({ galleryCardSize }),
      galleryListView: false,
      setGalleryListView: (galleryListView) => set({ galleryListView }),
      libraryFlatPages: [],
      setLibraryFlat: (page, flat) =>
        set((state) => {
          const rest = state.libraryFlatPages.filter((item) => item !== page);
          return { libraryFlatPages: flat ? [...rest, page] : rest };
        }),
      messageButtons: null,
      setMessageButtons: (mode, ids) =>
        set((state) => {
          const next = { ...(state.messageButtons ?? {}) };
          if (ids) next[mode] = ids;
          else delete next[mode];
          return { messageButtons: Object.keys(next).length ? next : null };
        }),
      messageButtonsAlways: false,
      setMessageButtonsAlways: (messageButtonsAlways) => set({ messageButtonsAlways }),
      sidePane: "chats",
      setSidePane: (sidePane) => set({ sidePane }),
      mobileSidePageOpen: false,
      setMobileSidePageOpen: (mobileSidePageOpen) =>
        set(mobileSidePageOpen ? { mobileSidePageOpen, libraryHubReturn: false } : { mobileSidePageOpen }),
      libraryHubReturn: false,
      setLibraryHubReturn: (libraryHubReturn) => set({ libraryHubReturn }),
    })),
    {
      name: "marinara-overhaul-layout",
      version: 4,
      // v2: Library sections no longer get tabs (they are one click away in the Library pane).
      // v3: neither do the Docs (one click away on the Docs button).
      // v4: a tab group left with none of its tabs by that clean-up goes too.
      migrate: (persisted) => {
        const state = (persisted ?? {}) as { tabs?: OverhaulTab[]; tabGroups?: Record<string, OverhaulTabGroup> };
        const tabs = (state.tabs ?? []).filter((tab) => tab.kind !== "library" && tab.kind !== "docs");
        return { ...state, ...withoutEmptyGroups({ tabs, tabGroups: state.tabGroups ?? {} }) } as never;
      },
      // A saved layout from an older or damaged copy may hold a non-list where a list belongs; the app then crashed
      // on the first `.filter` of it (QC panel 5, p2-08). Such a value falls back to the default.
      merge: (persisted, current) => {
        const saved = (persisted && typeof persisted === "object" ? persisted : {}) as Partial<OverhaulState>;
        const next = { ...current, ...saved } as OverhaulState;
        if (!Array.isArray(next.tabs)) next.tabs = current.tabs;
        else next.tabs = next.tabs.filter((tab) => tab && typeof tab.kind === "string" && typeof tab.id === "string");
        if (!Array.isArray(next.libraryFlatPages)) next.libraryFlatPages = current.libraryFlatPages;
        const isRecord = (value: unknown) => !!value && typeof value === "object" && !Array.isArray(value);
        if (!isRecord(next.tabGroups)) next.tabGroups = current.tabGroups;
        if (!isRecord(next.docsTabs)) next.docsTabs = current.docsTabs;
        if (!isRecord(next.chatSettingsLayouts)) next.chatSettingsLayouts = current.chatSettingsLayouts;
        return next;
      },
      partialize: (state) => ({
        enabled: state.enabled,
        tabs: state.tabs,
        tabGroups: state.tabGroups,
        libraryPage: state.libraryPage,
        settingsTab: state.settingsTab,
        docsTabs: state.docsTabs,
        chatSettingsLayouts: state.chatSettingsLayouts,
        chatSettingsFloating: state.chatSettingsFloating,
        chatSettingsView: state.chatSettingsView,
        gamePaneOpen: state.gamePaneOpen,
        gamePaneTab: state.gamePaneTab,
        gamePaneWide: state.gamePaneWide,
        galleryCardSize: state.galleryCardSize,
        galleryListView: state.galleryListView,
        libraryFlatPages: state.libraryFlatPages,
        messageButtons: state.messageButtons,
        messageButtonsAlways: state.messageButtonsAlways,
        sidePane: state.sidePane,
        split: state.split,
      }),
    },
  ),
);

/**
 * The new layout's settings that follow you to every device (Settings sync, hooks/use-settings-sync.ts): Message
 * buttons, Chat settings' section order / hidden / Quick pins, and the Library pages' List view and Folders switch.
 * Tabs, split view, panes and where you are stay on each device.
 */
export function pickOverhaulPrefs(state: OverhaulState) {
  return {
    chatSettingsLayouts: state.chatSettingsLayouts,
    galleryListView: state.galleryListView,
    libraryFlatPages: state.libraryFlatPages,
    messageButtons: state.messageButtons,
    messageButtonsAlways: state.messageButtonsAlways,
  };
}

const stringList = (value: unknown): string[] | null =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : null;

/** Takes another device's new-layout settings; a value of the wrong shape is skipped. */
export function applyOverhaulPrefs(incoming: unknown): void {
  if (!incoming || typeof incoming !== "object" || Array.isArray(incoming)) return;
  const prefs = incoming as Record<string, unknown>;
  const next: Partial<OverhaulState> = {};
  if (
    prefs.chatSettingsLayouts &&
    typeof prefs.chatSettingsLayouts === "object" &&
    !Array.isArray(prefs.chatSettingsLayouts)
  ) {
    const layouts: Record<string, OverhaulChatSettingsLayout> = {};
    for (const [mode, raw] of Object.entries(prefs.chatSettingsLayouts as Record<string, unknown>)) {
      const layout = raw as Record<string, unknown> | null;
      const order = stringList(layout?.order);
      const hidden = stringList(layout?.hidden);
      if (!order || !hidden) continue;
      const quick = stringList(layout?.quick);
      layouts[mode] = quick ? { order, hidden, quick } : { order, hidden };
    }
    next.chatSettingsLayouts = layouts;
  }
  if (typeof prefs.galleryListView === "boolean") next.galleryListView = prefs.galleryListView;
  const flat = stringList(prefs.libraryFlatPages);
  if (flat) next.libraryFlatPages = flat;
  if (prefs.messageButtons === null) next.messageButtons = null;
  else if (prefs.messageButtons && typeof prefs.messageButtons === "object" && !Array.isArray(prefs.messageButtons)) {
    const buttons: Partial<Record<MessageButtonMode, MessageButtonId[]>> = {};
    for (const [mode, ids] of Object.entries(prefs.messageButtons as Record<string, unknown>)) {
      const list = stringList(ids);
      if (list) buttons[mode as MessageButtonMode] = list as MessageButtonId[];
    }
    next.messageButtons = buttons;
  }
  if (typeof prefs.messageButtonsAlways === "boolean") next.messageButtonsAlways = prefs.messageButtonsAlways;
  const current = pickOverhaulPrefs(useOverhaulStore.getState());
  if (
    Object.entries(next).some(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(current[key as keyof typeof current]),
    )
  )
    useOverhaulStore.setState(next);
}

/** True when the overhaul layout is on and the desktop shell is showing. */
export function useOverhaulActive() {
  return useOverhaulStore((state) => state.enabled && state.desktop);
}

/** True when the overhaul layout is on and the phone/tablet shell is showing (the mobile overhaul). */
/**
 * Messages use the long-press action menu: phones and tablets, and the desktop layout on a touch
 * screen (a tablet held sideways), where there is no hover to show the action row.
 */
const TOUCH_QUERY = "(hover: none) and (any-pointer: coarse)";

export function useOverhaulTouchMessages() {
  const enabled = useOverhaulStore((state) => state.enabled);
  const desktop = useOverhaulStore((state) => state.desktop);
  const touch = useSyncExternalStore(subscribeTouch, getTouch, () => false);
  return enabled && (!desktop || touch);
}
function subscribeTouch(onChange: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia(TOUCH_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}
function getTouch() {
  return (
    typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(TOUCH_QUERY).matches
  );
}

export function useOverhaulMobile() {
  return useOverhaulStore((state) => state.enabled && !state.desktop);
}

export function isOverhaulMobile() {
  const state = useOverhaulStore.getState();
  return state.enabled && !state.desktop;
}

export function isOverhaulActive() {
  const state = useOverhaulStore.getState();
  return state.enabled && state.desktop;
}

/**
 * True when the overhaul is on at any size. Pages and editors (Library, character/persona pages,
 * Home, the editors) use the overhaul look on desktop and mobile alike; only the shell differs.
 */
export function useOverhaulLook() {
  return useOverhaulStore((state) => state.enabled);
}

export function isOverhaulLook() {
  return useOverhaulStore.getState().enabled;
}
