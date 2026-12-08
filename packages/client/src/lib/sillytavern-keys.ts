import { useUIStore } from "../stores/ui.store";

type UIState = ReturnType<typeof useUIStore.getState>;

/**
 * "Use SillyTavern keys": Enter sends in Roleplay, Left/Right Arrow move between swipes, and Right Arrow on the newest
 * swipe makes a new one, the way SillyTavern behaves (the last is why people tick it: QC panel 5, M3). All three are
 * ordinary settings (Settings › Chatting › Message box and Editing & swipes); this one-click row (Settings › Chatting
 * › Message box, and the SillyTavern import's checkbox) only sets those and touches no other mode's Send on Enter.
 */
export function sillyTavernKeysOn(
  state: Pick<UIState, "enterToSendRP" | "intuitiveSwipeNavigation" | "intuitiveSwipeRerollLatest">,
): boolean {
  return state.enterToSendRP && state.intuitiveSwipeNavigation && state.intuitiveSwipeRerollLatest;
}

export function applySillyTavernKeys(): void {
  const store = useUIStore.getState();
  store.setEnterToSendRP(true);
  store.setIntuitiveSwipeNavigation(true);
  store.setIntuitiveSwipeRerollLatest(true);
}

/** Turning the row off puts all three back to Marinara's defaults: Enter adds a line in Roleplay, arrows don't swipe. */
export function clearSillyTavernKeys(): void {
  const store = useUIStore.getState();
  store.setEnterToSendRP(false);
  store.setIntuitiveSwipeNavigation(false);
  store.setIntuitiveSwipeRerollLatest(false);
}

export function setSillyTavernKeys(on: boolean): void {
  if (on) applySillyTavernKeys();
  else clearSillyTavernKeys();
}
