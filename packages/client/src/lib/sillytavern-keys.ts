import { useUIStore } from "../stores/ui.store";

/**
 * "Use SillyTavern keys" on the SillyTavern import: Enter sends in Roleplay and Left/Right Arrow move between swipes,
 * the way SillyTavern behaves. Both are ordinary settings (Settings › Chatting › Message box and Editing & swipes), so
 * this only turns them on; it changes no default and touches no other mode's Send on Enter.
 */
export function applySillyTavernKeys(): void {
  const store = useUIStore.getState();
  store.setEnterToSendRP(true);
  store.setIntuitiveSwipeNavigation(true);
}
