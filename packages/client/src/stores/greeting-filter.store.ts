import { create } from "zustand";

/** The tag filter on a greeting that is still being chosen, shared by its panel, pager and arrow keys. */
interface GreetingFilter {
  /** Ticked tags, one list per tag position. */
  picked: string[][];
  /** Swipe indexes that match, in order. */
  indices: number[];
}

interface GreetingFilterState {
  filters: Record<string, GreetingFilter | undefined>;
  setFilter: (messageId: string, filter: GreetingFilter | undefined) => void;
}

export const useGreetingFilterStore = create<GreetingFilterState>((set) => ({
  filters: {},
  setFilter: (messageId, filter) => set((state) => ({ filters: { ...state.filters, [messageId]: filter } })),
}));
