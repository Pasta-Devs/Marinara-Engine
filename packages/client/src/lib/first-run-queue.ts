// ──────────────────────────────────────────────
// One first-run surface at a time
//
// Tours, tips and the chat help each open by themselves the first time. On
// their own each is fine; together they stacked up (QC panel Nov 21, MOB12 and
// ONB-2): the mode help opened over an open Chat settings sheet, and an offer
// popped up right after a tip. Every surface that opens by itself takes the one
// slot here first and gives it back when it closes, and none of them opens
// while a sheet, page or window covers the chat.
// ──────────────────────────────────────────────
import { create } from "zustand";
import { useUIStore } from "../stores/ui.store";
import { useOverhaulStore } from "../stores/overhaul.store";
import { useDialogStore } from "../stores/dialog.store";
import { CHAT_SETTINGS_WINDOW_ID, useFloatingWindowStore } from "../stores/floating-window.store";
import { useChatStore } from "../stores/chat.store";
import { isAnyLayerOpen } from "./layer-stack";

/** Surfaces that open by themselves. */
export type FirstRunSurface =
  "chat-settings-tip" | "chat-help" | "hold-tip" | "rp-enter-tip" | "ai-basics-offer" | "device-tour";

export const useFirstRunQueue = create<{ showing: FirstRunSurface | null }>(() => ({ showing: null }));

/**
 * The device walkthrough was tapped past before it started: it waits for the next visit, or for Settings > Replay,
 * which clears this.
 */
export const useDeviceTourPutOff = create<{ putOff: boolean }>(() => ({ putOff: false }));

/**
 * Tips that open by themselves after a reply. One of them per chat per session: on a phone the "settings live here"
 * tip and the "Hold a message for more" tip came one after the other over the first reply (QC panel Dec 1, #6). The
 * other waits for another chat or a later visit.
 */
const CHAT_TIPS: ReadonlySet<FirstRunSurface> = new Set(["chat-settings-tip", "hold-tip"]);
/** Chat id -> the chat tip it showed. That tip may come back there (after the keyboard or a sheet); the other waits. */
const chatsWithTip = new Map<string, FirstRunSurface>();

/**
 * Takes the slot for `id`. False while another surface holds it, while a menu, popover or window is open (a tip
 * opened beside the persona picker and both were half hidden, QC panel Dec 1, p1-08), or, for a chat tip, when this
 * chat already showed one this session.
 */
export function claimFirstRunSlot(id: FirstRunSurface): boolean {
  const { showing } = useFirstRunQueue.getState();
  if (showing === id) return true;
  if (showing) return false;
  if (isAnyLayerOpen()) return false;
  if (CHAT_TIPS.has(id)) {
    const chatId = useChatStore.getState().activeChatId;
    const shown = chatId ? chatsWithTip.get(chatId) : undefined;
    if (shown && shown !== id) return false;
    if (chatId) chatsWithTip.set(chatId, id);
  }
  useFirstRunQueue.setState({ showing: id });
  return true;
}

export function releaseFirstRunSlot(id: FirstRunSurface) {
  if (useFirstRunQueue.getState().showing === id) useFirstRunQueue.setState({ showing: null });
}

/** True while another surface than `id` is showing. */
export function useFirstRunSlotTaken(id: FirstRunSurface): boolean {
  return useFirstRunQueue((state) => state.showing !== null && state.showing !== id);
}

/**
 * True while something covers the chat: the Chat settings sheet or window, a page (an editor, a Library page,
 * Settings), the phone's Chats / Library page or All tabs, the Message actions sheet, a window or a dialog. A first-run surface waits for it.
 */
export function useChatCovered(): boolean {
  const settingsOpen = useFloatingWindowStore((s) => s.open[CHAT_SETTINGS_WINDOW_ID] === true);
  const detailOpen = useUIStore((s) => s.hasAnyDetailOpen());
  const modalOpen = useUIStore((s) => s.modal !== null);
  const dialogOpen = useDialogStore((s) => s.dialog !== null);
  const sidePage = useOverhaulStore((s) => s.mobileSidePageOpen || s.allTabsOpen || s.libraryPage !== null);
  // The Message actions sheet (from a hold or the ⋯ button) is modal: nothing may open over it (QC panel 4 #11).
  const messageSheet = useOverhaulStore((s) => s.messageSheetOpen > 0);
  return settingsOpen || detailOpen || modalOpen || dialogOpen || sidePage || messageSheet;
}
