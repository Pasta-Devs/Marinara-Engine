import { useUIStore } from "../stores/ui.store";

type UIState = ReturnType<typeof useUIStore.getState>;

/**
 * "Use SillyTavern keys": Enter sends in Roleplay and Left/Right Arrow move between swipes, the way SillyTavern
 * behaves. Both are ordinary settings (Settings › Chatting › Message box and Editing & swipes); this one-click row
 * (Settings › Chatting › Message box, and the SillyTavern import's checkbox) only sets those two and touches no
 * other mode's Send on Enter.
 */
export function sillyTavernKeysOn(state: Pick<UIState, "enterToSendRP" | "intuitiveSwipeNavigation">): boolean {
  return state.enterToSendRP && state.intuitiveSwipeNavigation;
}

export function applySillyTavernKeys(): void {
  const store = useUIStore.getState();
  store.setEnterToSendRP(true);
  store.setIntuitiveSwipeNavigation(true);
}

/** Turning the row off puts both back to Marinara's defaults: Enter adds a line in Roleplay, arrows don't swipe. */
export function clearSillyTavernKeys(): void {
  const store = useUIStore.getState();
  store.setEnterToSendRP(false);
  store.setIntuitiveSwipeNavigation(false);
}

export function setSillyTavernKeys(on: boolean): void {
  if (on) applySillyTavernKeys();
  else clearSillyTavernKeys();
}
