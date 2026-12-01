// ──────────────────────────────────────────────
// Store: the guide card showing in the docs viewer (AI basics and Deep dives).
//
// One quest at a time. Starting one opens its guide; the docs viewer (Docs tab or Docs modal) shows the
// card at the quest's passage while that guide is open. Runtime only: a reload ends the tour, and the
// quests stay where they are in Home's lists.
// ──────────────────────────────────────────────
import { create } from "zustand";
import { openAddConnection } from "../lib/add-connection";
import { GUIDE_QUEST_BY_ID } from "../lib/guide-quests";
import { useUIStore } from "./ui.store";

interface GuideCardState {
  /** The quest whose card is showing, if any. */
  questId: string | null;
  /** Bumped on each start, so the viewer scrolls to the passage again even for the same quest. */
  startedAt: number;
  /** The card is on screen (its guide is open in the docs viewer); achievement toasts wait while it is. */
  cardShowing: boolean;
  close: () => void;
}

export const useGuideCardStore = create<GuideCardState>()((set) => ({
  questId: null,
  startedAt: 0,
  cardShowing: false,
  close: () => set({ questId: null }),
}));

/** Opens a quest's guide with its card. */
export function startGuideQuest(id: string) {
  const quest = GUIDE_QUEST_BY_ID.get(id);
  if (!quest) return;
  useGuideCardStore.setState({ questId: id, startedAt: Date.now() });
  useUIStore.getState().openModal("docs-viewer", { initialDoc: quest.guide });
}

/** The quest whose card comes back when the Add connection window it opened closes. */
let resumeQuestId: string | null = null;

/**
 * AI basics' setup stop: opens the Add connection window over the guide. When the window closes (Done, Skip or ×),
 * the tour's card comes back at the same stop, which by then says whether a Main model is set.
 */
export function addConnectionFromQuest(id: string) {
  resumeQuestId = id;
  openAddConnection();
}

useUIStore.subscribe((state, previous) => {
  if (!resumeQuestId || previous.modal?.type !== "create-connection" || state.modal?.type === "create-connection")
    return;
  const id = resumeQuestId;
  resumeQuestId = null;
  // A moment later, so a step that closes the window to open a page (Sidecar's page) has done so. Another window or
  // a page in its place keeps the person there; the Home row still resumes the tour.
  window.setTimeout(() => {
    const ui = useUIStore.getState();
    if (!ui.modal && !ui.hasAnyDetailOpen()) startGuideQuest(id);
  }, 0);
});
