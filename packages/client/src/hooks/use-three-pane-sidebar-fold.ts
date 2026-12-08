// ──────────────────────────────────────────────
// Hook: a 3-pane page folds the Library sidebar on a narrow window
//
// A page with its own list beside an editor (a Library viewer with an item open, the Lorebook and Preset editors,
// the Agent organizer, a chat with its Tracker panel) next to the one right sidebar left the editor about 470 px on a
// tablet held sideways (QC panel 5, X18). Below 1280 px such a page folds the sidebar when it opens, and the sidebar comes back when
// you leave it, unless you opened or closed it yourself in between. Opening it again on the page keeps it open.
// ──────────────────────────────────────────────
import { useEffect } from "react";
import { isOverhaulActive } from "../stores/overhaul.store";
import { useUIStore } from "../stores/ui.store";

/** Narrower than this, a 3-pane page folds the sidebar. */
export const THREE_PANE_FOLD_BELOW_PX = 1280;
const NARROW_QUERY = `(max-width: ${THREE_PANE_FOLD_BELOW_PX - 0.02}px)`;

// Shared by every 3-pane page, so going from one to another (Lorebook editor to a Preset) neither unfolds nor folds
// in between: the leaving page's release waits a frame and the next page takes it over.
let foldedByPage = false;
let releaseFrame = 0;
let activePages = 0;

function narrowDesktop() {
  return isOverhaulActive() && window.matchMedia(NARROW_QUERY).matches;
}

/**
 * Something that hid the sidebar for a while is about to bring it back (docked Chat settings closing, OverhaulTopBar).
 * On a 3-pane page in a narrow window it stays folded instead, and comes back when the page is left. True when held.
 */
export function holdSidebarForThreePane(): boolean {
  if (activePages === 0 || typeof window === "undefined" || !narrowDesktop()) return false;
  foldedByPage = true;
  return true;
}

function fold() {
  if (!narrowDesktop()) return;
  const ui = useUIStore.getState();
  if (!ui.rightPanelOpen) return;
  foldedByPage = true;
  ui.closeRightPanel();
}

export function useThreePaneSidebarFold(active: boolean) {
  useEffect(() => {
    if (!active || typeof window === "undefined") return;
    activePages += 1;
    if (releaseFrame) {
      window.cancelAnimationFrame(releaseFrame);
      releaseFrame = 0;
    } else {
      fold();
    }
    // A window narrowed below 1280 while the page is open folds it too.
    const media = window.matchMedia(NARROW_QUERY);
    const onChange = () => {
      if (media.matches) fold();
    };
    media.addEventListener("change", onChange);
    // Opened or closed by hand since: that is the person's choice, nothing comes back on leaving.
    const unsubscribe = useUIStore.subscribe((state, previous) => {
      if (state.rightPanelOpen !== previous.rightPanelOpen && state.rightPanelOpen) foldedByPage = false;
    });
    return () => {
      activePages -= 1;
      media.removeEventListener("change", onChange);
      unsubscribe();
      releaseFrame = window.requestAnimationFrame(() => {
        releaseFrame = 0;
        if (!foldedByPage) return;
        foldedByPage = false;
        // Left because the window turned into the touch layout (a tablet turned upright): there the sidebar is a
        // page over everything, so bringing it back would cover the chat with the Library (QC panel 5 re-check).
        if (!isOverhaulActive()) return;
        if (!useUIStore.getState().rightPanelOpen) useUIStore.setState({ rightPanelOpen: true });
      });
    };
  }, [active]);
}
