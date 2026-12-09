// ──────────────────────────────────────────────
// UI overhaul: Back and Forward between the places you visited
//
// Every page change (a tab, Home, a Library section, the Docs, Professor Mari) is
// remembered in order, like a browser's history. Back (Alt+←, ⌘[ on a Mac, the
// mouse's back button, the top bar's ← arrow) returns to the place before; Forward
// goes the other way again. A new page change drops the places ahead of it.
//
// In a desktop browser with a mouse, the browser's own Back and Forward (and the
// mouse's side buttons) step through the same places: back-layers.ts keeps one
// history entry per place there is to go back to. The keys are taken only when
// there is a place to go to, so with nothing to go back to the browser does what it
// always does. Places whose tab has been closed since are skipped.
// ──────────────────────────────────────────────
import { create } from "zustand";
import { useChatStore } from "../../stores/chat.store";
import { overhaulTabKey, useOverhaulStore } from "../../stores/overhaul.store";
import { placeKey, recordPlace, type Place } from "../../lib/navigation-keys";
import { useUIStore } from "../../stores/ui.store";
import { SPLIT_PANE } from "../../lib/split-view-env";
import { activateTab, currentTabNow, goHome } from "./OverhaulTopBar";
import { registerPlaceSteps } from "../../lib/back-layers";
import { syncBackNavigation } from "../../lib/back-navigation";

type PlaceHistoryState = {
  entries: Place[];
  index: number;
  canBack: boolean;
  canForward: boolean;
};

export const usePlaceHistory = create<PlaceHistoryState>(() => ({
  entries: [],
  index: -1,
  canBack: false,
  canForward: false,
}));

/** Places drawn above Browse online, so they stay the place while it is open underneath. */
const OWN_PAGES = new Set(["docs", "mari", "schedules", "prompt-viewer", "app"]);
const BROWSE_ONLINE_PREFIX = "browse-online:";
/**
 * A Docs tab's place also names the page it shows: the guides index and each guide are steps of their own, so Back
 * from a guide returns to the index it was picked from (QC panel 7, p7-14: Back went from a guide straight past the
 * index). The id reads `<tab id>|<path>`, the path without its heading, and empty for the index.
 */
const DOCS_PAGE_MARK = "|";

function docsPlace(tabId: string, path: string | null | undefined): Place {
  return { kind: "docs", id: `${tabId}${DOCS_PAGE_MARK}${(path ?? "").split("#")[0]}` };
}

/** The Docs tab and page a Docs place names (a place without a page names the tab's current one). */
function docsPlaceParts(id: string): { tabId: string; path: string | null | undefined } {
  const at = id.indexOf(DOCS_PAGE_MARK);
  if (at < 0) return { tabId: id, path: undefined };
  return { tabId: id.slice(0, at), path: id.slice(at + 1) || null };
}

/**
 * The place to remember for the page on screen. An agent's page shares the Agents Library tab, but it is a step of its
 * own in the history: Back from it returns to the Agents list (with the filter it had), not past it (QC panel 4 #22).
 */
export function historyPlaceNow(): Place {
  const place = currentTabNow();
  const ui = useUIStore.getState();
  // Browse online covers the page under it (Home, a Library section or a chat): it is a step of its own, so Back from it
  // returns to where it was opened, Home included (QC panel 5 p1-01: Back from Find characters skipped Home).
  if (ui.botBrowserOpen && !OWN_PAGES.has(place?.kind ?? "")) {
    return {
      kind: "library",
      id: `${BROWSE_ONLINE_PREFIX}${ui.botBrowserKind === "lorebooks" ? "lorebooks" : "cards"}`,
    };
  }
  if (place?.kind === "docs") return docsPlace(place.id, useOverhaulStore.getState().docsTabs[place.id]);
  const agentId = ui.agentDetailId;
  if (place?.kind === "library" && place.id === "agents" && agentId) return { kind: "agent", id: agentId };
  return place;
}

/**
 * True when `place` can still be shown: Home, a Library section or an agent's page in it, an open Docs tab, or a tab
 * that is still open.
 */
export function placeStillThere(place: Place): boolean {
  if (!place) return true;
  const overhaul = useOverhaulStore.getState();
  if (place.kind === "library" || place.kind === "agent") return true;
  if (place.kind === "docs") return docsPlaceParts(place.id).tabId in overhaul.docsTabs;
  const key = overhaulTabKey(place);
  return overhaul.tabs.some((tab) => overhaulTabKey(tab) === key);
}

function nextIndex(entries: Place[], from: number, step: -1 | 1): number {
  for (let index = from + step; index >= 0 && index < entries.length; index += step) {
    if (placeStillThere(entries[index]!)) return index;
  }
  return -1;
}

function publish(entries: Place[], index: number) {
  usePlaceHistory.setState({
    entries,
    index,
    canBack: nextIndex(entries, index, -1) >= 0,
    canForward: nextIndex(entries, index, 1) >= 0,
  });
}

/** Set while Back or Forward is showing a place, so that change is not recorded as a new visit. */
let travelling: string | null = null;

function show(place: Place) {
  if (place?.kind === "library" && place.id.startsWith(BROWSE_ONLINE_PREFIX)) {
    const ui = useUIStore.getState();
    if (place.id.endsWith(":lorebooks")) ui.openLorebookBrowser();
    else ui.openBotBrowser();
    return;
  }
  if (place?.kind === "docs") {
    const { tabId, path } = docsPlaceParts(place.id);
    if (path !== undefined) useOverhaulStore.getState().setDocsPath(tabId, path);
    activateTab({ kind: "docs", id: tabId });
    return;
  }
  if (place) activateTab(place);
  else goHome();
}

function travel(step: -1 | 1): boolean {
  const { entries, index } = usePlaceHistory.getState();
  const target = nextIndex(entries, index, step);
  if (target < 0) return false;
  const place = entries[target]!;
  travelling = placeKey(place);
  publish(entries, target);
  show(place);
  return true;
}

export const goBackPlace = () => travel(-1);
export const goForwardPlace = () => travel(1);

/** How many places Back can still step to (closed tabs' places don't count). */
function placesBehind(): number {
  const { entries, index } = usePlaceHistory.getState();
  let count = 0;
  for (let at = nextIndex(entries, index, -1); at >= 0; at = nextIndex(entries, at, -1)) count += 1;
  return count;
}

/** The overhaul's Back and Forward apply on the desktop shell (also a tablet held sideways), not inside a split side. */
export function placeHistoryActive(): boolean {
  const overhaul = useOverhaulStore.getState();
  return overhaul.enabled && overhaul.desktop && !SPLIT_PANE;
}

/** Starts recording page changes. Returns the cleanup. */
export function watchPlaceHistory(): () => void {
  let queued = false;
  const check = () => {
    if (queued) return;
    queued = true;
    // One tap can change several stores (close the editor, then open the chat): record where it settles.
    queueMicrotask(() => {
      queued = false;
      if (!useOverhaulStore.getState().enabled) return;
      const place = historyPlaceNow();
      const key = placeKey(place);
      const { entries, index } = usePlaceHistory.getState();
      if (travelling !== null) {
        const arrived = travelling === key;
        travelling = null;
        // Arrived where Back/Forward was going: nothing new to record.
        if (arrived) {
          publish(entries, index);
          return;
        }
      }
      const next = recordPlace(entries, index, place);
      if (next.entries !== entries || next.index !== index) publish(next.entries, next.index);
      else publish(entries, index);
    });
  };
  check();
  const unsubscribers = [
    useUIStore.subscribe(check),
    useOverhaulStore.subscribe(check),
    useChatStore.subscribe(check),
    // The desktop browser's Back steps through these places too: one history entry per place behind (back-layers.ts).
    registerPlaceSteps(() => ({
      back: placesBehind(),
      goBack: () => void goBackPlace(),
      goForward: () => void goForwardPlace(),
    })),
    usePlaceHistory.subscribe(syncBackNavigation),
  ];
  syncBackNavigation();
  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
}
