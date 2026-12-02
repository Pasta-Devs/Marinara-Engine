import { useCallback, useEffect } from "react";
import { selectPanelAsideDone, useUIStore, type AsidePanelId } from "../stores/ui.store";

/**
 * #10122: an editor opener for a library panel. An item opened from the panel while its window floats free or full
 * screen opens its editor, and the window steps into the sidebar so the editor is not hidden under it; the store
 * decides whether it steps aside (not from a dock or the sidebar).
 */
export function useAsideOpener<A extends unknown[]>(id: AsidePanelId, open: (...args: A) => void) {
  return useCallback(
    (...args: A) => {
      open(...args);
      useUIStore.getState().stepPanelAside(id);
    },
    [id, open],
  );
}

/** #10122: once the editor a library window stepped aside for has closed, the panel goes back onto its button. */
export function usePanelAsideReturn() {
  useEffect(
    () =>
      useUIStore.subscribe((state) => {
        if (selectPanelAsideDone(state)) state.returnPanelAside();
      }),
    [],
  );
}
