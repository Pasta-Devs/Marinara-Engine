import { create } from "zustand";

export interface RollingBackfillState {
  chatId: string | null;
  status: "idle" | "running";
  totalBatches: number;
  completedBatches: number;
  currentRangeStart: number | null;
  currentRangeEnd: number | null;
  abortController: AbortController | null;
  /** Counts started runs, so a run that was stopped while it loaded can tell a newer run from its own. */
  runId: number;
  startBackfill: (chatId: string) => void;
  updateProgress: (completed: number, rangeStart?: number, rangeEnd?: number) => void;
  setTotalBatches: (total: number) => void;
  stopBackfill: () => void;
  resetBackfill: () => void;
}

export const useRollingBackfillStore = create<RollingBackfillState>((set, get) => ({
  chatId: null,
  status: "idle",
  totalBatches: 0,
  completedBatches: 0,
  currentRangeStart: null,
  currentRangeEnd: null,
  abortController: null,
  runId: 0,
  startBackfill: (chatId) =>
    set((state) => ({ chatId, status: "running", completedBatches: 0, runId: state.runId + 1 })),
  updateProgress: (completed, rangeStart, rangeEnd) =>
    set({
      completedBatches: completed,
      currentRangeStart: rangeStart ?? null,
      currentRangeEnd: rangeEnd ?? null,
    }),
  setTotalBatches: (total) => set({ totalBatches: total }),
  stopBackfill: () => {
    const { abortController } = get();
    if (abortController) {
      abortController.abort();
    }
    set({ chatId: null, status: "idle", abortController: null });
  },
  resetBackfill: () =>
    set({
      chatId: null,
      status: "idle",
      totalBatches: 0,
      completedBatches: 0,
      currentRangeStart: null,
      currentRangeEnd: null,
      abortController: null,
    }),
}));

/** The step a tracker backfill is reading (#11942), as the server reports it. */
export interface TrackerBackfillStep {
  step: number;
  steps: number;
  /** The numbers of the first and last message of the step. */
  from: number;
  to: number;
  /** Every step is read and the end is being saved, which Stop no longer holds back. */
  saving?: boolean;
}

interface TrackerBackfillState {
  /** The chats with a running tracker backfill; null until its first step starts. */
  runs: Record<string, TrackerBackfillStep | null>;
  setRun: (chatId: string, step: TrackerBackfillStep | null) => void;
  endRun: (chatId: string) => void;
}

export const useTrackerBackfillStore = create<TrackerBackfillState>((set) => ({
  runs: {},
  setRun: (chatId, step) => set((state) => ({ runs: { ...state.runs, [chatId]: step } })),
  endRun: (chatId) =>
    set((state) => {
      const { [chatId]: _ended, ...runs } = state.runs;
      return { runs };
    }),
}));
