// ──────────────────────────────────────────────
// Derives the back-dismissable layer stack from store state.
//
// Read-only over `ui.store` / `dialog.store`; no overlay component has to know
// this file exists. Ordered outermost → innermost — `back-navigation.ts` closes
// the last entry.
// ──────────────────────────────────────────────
import { isMobileShellViewport, selectSidebarShown, useUIStore } from "../stores/ui.store";
import { TRACKER_PANEL_BUBBLE_ID, useFloatingWindowStore } from "../stores/floating-window.store";
import { closeTrackerPanel } from "./tracker-panel-surface";
import { useDialogStore } from "../stores/dialog.store";
import { dismissActiveDialog, showConfirmDialog } from "./app-dialogs";
import { translate } from "../localization/i18n";
import { batchBackLayers, type BackLayer } from "./back-navigation";
import { afterHeldEditorLeave, hasEditorLeaveHandler, heldEditorLeaves } from "./editor-leave";
import { useOverhaulStore } from "../stores/overhaul.store";
import { useChatStore } from "../stores/chat.store";
import { CHAT_SETTINGS_WINDOW_ID } from "../stores/floating-window.store";
import { useMobileChatSettingsNav } from "../features/chat-settings/mobile-nav";
import { requestCloseChatSettingsSubpage, useChatSettingsSubpage } from "../features/chat-settings/subpage";
import { SPLIT_PANE } from "./split-view-env";
import { requestCloseChatSettings } from "./chat-settings-close";
import { isTouchDevice } from "./touch-device";

/**
 * The shell docks the sidebar / right panel / tracker panel on a desktop-sized
 * viewport and floats them over the content below it (`AppShell.tsx`'s
 * `shellOverlayMode`). Only the floating form is something back should dismiss:
 * a docked panel is layout, not an overlay, and treating it as one would leave
 * a desktop browser permanently unable to navigate away.
 */
function isShellOverlayMode() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return isMobileShellViewport();
}

let detailCloseInFlight = false;

/**
 * Runs `close` for the open full-page surfaces behind the unsaved-changes confirm, so neither hardware back nor the
 * on-screen buttons can discard an edit silently. An editor with a leave handler saves itself on the way out
 * (the store's `set` routes the leave through it), so only an editor without one is asked.
 */
async function requestSurfaceClose(close: () => void): Promise<boolean> {
  if (detailCloseInFlight) return false;
  const ui = useUIStore.getState();
  if (!ui.hasAnyDetailOpen()) return true;

  if (ui.editorDirty && !hasEditorLeaveHandler(ui)) {
    detailCloseInFlight = true;
    try {
      const discard = await showConfirmDialog({
        title: translate("ui.layout.chatsidebar.unsavedChanges"),
        message: translate("ui.layout.chatsidebar.youHaveUnsavedChangesDiscardAndContinue"),
        confirmLabel: translate("ui.agents.agenteditor.discard"),
        tone: "destructive",
      });
      if (!discard) return false;
    } finally {
      detailCloseInFlight = false;
    }
  }

  const held = heldEditorLeaves();
  close();
  const closed = () => !useUIStore.getState().hasAnyDetailOpen();
  // An editor that saves itself holds the close until its save lands: report it then, and never if the save fails
  // (the editor stays, so what the caller does after a close mustn't run).
  if (heldEditorLeaves() !== held) return new Promise((resolve) => afterHeldEditorLeave(() => resolve(closed())));
  return closed();
}

/** Closes the front-most surface the way the on-screen Back button does: one step back through the surfaces opened before it. */
function requestCloseDetails() {
  return requestSurfaceClose(() => closeThenLibraryList(() => useUIStore.getState().closeTopMainSurface()));
}

/** A Library section picked from the phone's Library list is open (its page, or an editor opened from it). */
function libraryHubShowing() {
  const overhaul = useOverhaulStore.getState();
  return overhaul.libraryHubReturn && (!!overhaul.libraryPage || useUIStore.getState().hasAnyDetailOpen());
}

/**
 * Runs a back close. When it closes the last thing opened from the Library list page, the list slides back over in
 * the same step (QC Nov 22): the `library-hub` layer becomes the `side-page` layer, so history needs no change.
 */
function closeThenLibraryList(close: () => void) {
  if (!libraryHubShowing()) {
    close();
    return;
  }
  batchBackLayers(() => {
    close();
    const overhaul = useOverhaulStore.getState();
    if (overhaul.libraryPage || useUIStore.getState().hasAnyDetailOpen()) return;
    overhaul.setSidePane("library");
    // Opening the page clears the return flag too.
    overhaul.setMobileSidePageOpen(true);
  });
}

/**
 * A section picked from the Library list leaves nothing behind to come back to once it is closed some other way (its
 * own Back button, Home): the flag goes with it. Checked a moment later, so the in-between states of one tap (the
 * list closing before the section opens) don't clear it.
 */
export function watchLibraryHubReturn() {
  let queued = false;
  const check = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      const overhaul = useOverhaulStore.getState();
      if (overhaul.libraryHubReturn && !libraryHubShowing() && !overhaul.mobileSidePageOpen)
        overhaul.setLibraryHubReturn(false);
    });
  };
  const unsubscribeOverhaul = useOverhaulStore.subscribe(check);
  const unsubscribeUI = useUIStore.subscribe(check);
  return () => {
    unsubscribeOverhaul();
    unsubscribeUI();
  };
}

/** Closes the top full-page surface the way Back does (staging name). */
export function requestCloseTopSurface() {
  return requestCloseDetails();
}

/**
 * Closes every open full-page surface at once, straight to the chat (or Home), through the same unsaved-changes guard.
 * Resolves true once none is open (also when none was).
 */
export function requestCloseAllSurfaces() {
  return requestSurfaceClose(() => useUIStore.getState().closeAllDetails());
}

/**
 * New layout on the phone shell, or on any touch device (an iPad or Android tablet held sideways shows the desktop
 * shell): something other than Home fills the screen (a chat, Docs, Professor Mari, an app, a Library page). Safari's
 * back and the left-edge swipe go there one level up, like every iOS app, instead of leaving the app (QC panels
 * Nov 21 MOB1, Nov 22). A desktop browser with a mouse never gets these layers, so its back is never trapped.
 */
function phonePageLayers(layers: BackLayer[]) {
  const overhaul = useOverhaulStore.getState();
  if (!overhaul.enabled || SPLIT_PANE || (overhaul.desktop && !isTouchDevice())) return;
  const awayFromHome =
    !!useChatStore.getState().activeChatId ||
    !!overhaul.activeDocsTab ||
    overhaul.activeMari ||
    overhaul.activeSchedules ||
    overhaul.activePromptViewer ||
    !!overhaul.activeApp;
  if (awayFromHome)
    layers.push({
      id: "phone-home",
      close: () => {
        window.dispatchEvent(new Event("marinara:home-professor-mari-close"));
        const state = useOverhaulStore.getState();
        state.leaveDocs();
        state.setLibraryPage(null);
        useChatStore.getState().setActiveChatId(null);
      },
    });
  // Picked from the Library list page: one more step back, to that list (it replaces this layer when it opens).
  if (!overhaul.desktop && libraryHubShowing())
    layers.push({ id: "library-hub", close: () => useOverhaulStore.getState().setLibraryHubReturn(false) });
  // A Library section's page (Settings among them) sits over whatever was on screen: back shows that again.
  if (overhaul.libraryPage)
    layers.push({
      id: "library-page",
      close: () => closeThenLibraryList(() => useOverhaulStore.getState().setLibraryPage(null)),
    });
}

/**
 * How many places the desktop's Back can step to, and how it steps (place-history.ts registers this while it records
 * places; kept out of this file so the stores-only lanes don't load the top bar).
 */
export type PlaceSteps = { back: number; goBack: () => void; goForward: () => void };
let readPlaceSteps: (() => PlaceSteps) | null = null;

export function registerPlaceSteps(read: () => PlaceSteps): () => void {
  readPlaceSteps = read;
  return () => {
    if (readPlaceSteps === read) readPlaceSteps = null;
  };
}

/**
 * Desktop shell: show the place before the one on screen, as the top bar's ← does. False when Back has no place to go
 * to (or doesn't step through places here: phones, a split side), so the caller does what it did before.
 */
export function showPreviousPlace(): boolean {
  const overhaul = useOverhaulStore.getState();
  if (!readPlaceSteps || !overhaul.enabled || !overhaul.desktop || SPLIT_PANE) return false;
  const steps = readPlaceSteps();
  if (steps.back < 1) return false;
  steps.goBack();
  return true;
}

/**
 * True where the browser's own Back and Forward step through places (see `desktopPlaceLayers`). Not while a split is
 * open: the second side is a same-origin frame that shares this window's history and keeps entries for its own
 * editors and windows, so place entries here would be popped by its Back and its entries by ours.
 */
export function browserBackStepsPlaces(): boolean {
  const overhaul = useOverhaulStore.getState();
  return overhaul.enabled && overhaul.desktop && !SPLIT_PANE && overhaul.split === null && !isTouchDevice();
}

/**
 * New layout in a desktop browser with a mouse: the browser's Back (and the mouse's back button, and Forward after it)
 * steps through the places you visited, the same as Alt+← and the top bar's ← (owner's call, Nov 29). One entry per
 * place there is to go back to, pushed when a place is visited (inside that click), so nothing is ever pushed
 * without a tap. With nothing to go back to there is no entry, so Back leaves the app as it always did.
 * An editor is a place of its own, so this replaces the "detail" layers there: one Back for both, never a close that
 * records a new place and then a Back that reopens the editor (ping-pong).
 * Returns true when it applies.
 */
function desktopPlaceLayers(layers: BackLayer[]): boolean {
  if (!readPlaceSteps || !browserBackStepsPlaces()) return false;
  const steps = readPlaceSteps();
  for (let index = 0; index < steps.back; index += 1)
    layers.push({ id: index === 0 ? "place" : `place-${index}`, close: steps.goBack, reopen: steps.goForward });
  return true;
}

/** The phone's Chats / Library page and All tabs grid: both slide over the page, so back closes them. */
function phoneSheetLayers(layers: BackLayer[]) {
  const overhaul = useOverhaulStore.getState();
  if (!overhaul.enabled) return;
  const chatSettingsOpen = useFloatingWindowStore.getState().open[CHAT_SETTINGS_WINDOW_ID] === true;
  if (overhaul.desktop) {
    // Touch desktop shell (a tablet held sideways): Chat settings is one accordion with no drill views, so back closes
    // it, or first its editor page. Kept in the same place as the phone sheet's layer, so rotating with it open
    // pushes and pops nothing.
    if (isTouchDevice() && !SPLIT_PANE && chatSettingsOpen) chatSettingsLayers(layers, false);
    return;
  }
  if (overhaul.mobileSidePageOpen)
    layers.push({ id: "side-page", close: () => useOverhaulStore.getState().setMobileSidePageOpen(false) });
  if (overhaul.allTabsOpen)
    layers.push({ id: "all-tabs", close: () => useOverhaulStore.getState().setAllTabsOpen(false) });
  // Chat settings as a sheet: back goes from an editor page to its section, from a section's page to the list
  // it came from, then closes the sheet.
  if (chatSettingsOpen) chatSettingsLayers(layers, true);
}

/** How many Chat settings levels a page opened from Chat settings returns to (0: none, or Chat settings is open). */
function chatSettingsReturnLevels(ui: ReturnType<typeof useUIStore.getState>): number {
  // While the page is open, then for the moment between leaving it and Chat settings reopening.
  const back = ui.hasAnyDetailOpen() ? ui.chatSettingsReturn : ui.chatSettingsRequest;
  const overhaul = useOverhaulStore.getState();
  if (!back || !overhaul.enabled || SPLIT_PANE) return 0;
  if (useFloatingWindowStore.getState().open[CHAT_SETTINGS_WINDOW_ID] === true) return 0;
  if (useChatStore.getState().activeChatId !== back.chatId) return 0;
  if (overhaul.desktop) return isTouchDevice() ? 1 : 0;
  const place = back.mobileNav;
  if (!place) return 1;
  return (
    1 +
    (place.view === "all" || (place.view === "page" && place.back === "all") ? 1 : 0) +
    (place.view === "page" ? 1 : 0)
  );
}

/**
 * Chat settings, one back entry per level, so each back (and each Safari swipe) steps up exactly one: the sheet,
 * All settings, a section's page, an editor page (Chat Variables, Memories…). An entry pushed when a level opens
 * stays inside the tap that opened it, where Safari keeps it. Unsaved edits on an editor page are asked about
 * before leaving it, and closing the sheet goes through the same question (QC panel 3, Nov 22).
 */
function chatSettingsLayers(layers: BackLayer[], drill: boolean) {
  layers.push({ id: "chat-settings", close: () => void requestCloseChatSettings() });
  if (drill) {
    // Reopening on a remembered page (back from Agent Organizer): count its levels before the sheet shows it.
    const state = useMobileChatSettingsNav.getState();
    const nav = state.pendingPlace ?? state;
    if (nav.view === "all" || (nav.view === "page" && nav.back === "all"))
      layers.push({ id: "chat-settings-all", close: () => useMobileChatSettingsNav.getState().showQuick() });
    if (nav.view === "page")
      layers.push({ id: "chat-settings-page", close: () => useMobileChatSettingsNav.getState().goBack() });
  }
  if (useChatSettingsSubpage.getState().subpage)
    layers.push({ id: "chat-settings-sub", close: () => void requestCloseChatSettingsSubpage() });
}

export function getStoreBackLayers(): BackLayer[] {
  const ui = useUIStore.getState();
  const dialog = useDialogStore.getState();
  const layers: BackLayer[] = [];

  phonePageLayers(layers);
  const places = desktopPlaceLayers(layers);

  if (isShellOverlayMode()) {
    if (selectSidebarShown(ui))
      layers.push({ id: "sidebar", close: () => useUIStore.getState().setSidebarOpen(false) });
    if (ui.rightPanelOpen) layers.push({ id: "right-panel", close: () => useUIStore.getState().closeRightPanel() });
    // The chat's panel preference leaves a button on screen; only the open panel is a layer.
    const trackerPanelShowing =
      ui.trackerPanelEnabled &&
      ui.trackerPanelOpen &&
      useFloatingWindowStore.getState().open[TRACKER_PANEL_BUBBLE_ID] === true;
    if (trackerPanelShowing) layers.push({ id: "tracker-panel", close: () => closeTrackerPanel() });
  }

  // One layer per full-page surface on the stack (Wren's editor over Characters is two), because back steps through
  // them one at a time. A single layer for the stack had to re-push its entry after each press without a tap, which
  // Safari and Chrome skip, so the next swipe left the app (QC Nov 22, the "unexplained exit").
  // A page opened from Chat settings (Agent Organizer, a new agent): back from it reopens Chat settings where it was.
  // Its levels keep their history entries underneath, so that reopening pushes nothing (an entry pushed without a
  // tap is one Safari and Chrome skip).
  {
    const levels = chatSettingsReturnLevels(ui);
    for (let index = 0; index < levels; index += 1)
      layers.push({ id: index === 0 ? "chat-settings-return" : `chat-settings-return-${index}`, close: () => {} });
  }
  if (ui.hasAnyDetailOpen() && !places) {
    for (let index = 0; index <= ui.mainSurfaceHistory.length; index += 1)
      layers.push({
        id: index === 0 ? "detail" : `detail-${index}`,
        close: () => {
          void requestCloseDetails();
        },
      });
  }

  phoneSheetLayers(layers);

  // Store-driven modals also register themselves through `Modal`; the two
  // handful that render their own shell are only reachable via this entry.
  if (ui.modal) layers.push({ id: "modal", close: () => useUIStore.getState().closeModal() });

  // Dismissing must go through `app-dialogs`, not `closeDialog()` — the store
  // holds no resolver, so closing it directly would hang the awaiting caller.
  if (dialog.dialog) layers.push({ id: "dialog", close: dismissActiveDialog });

  return layers;
}
