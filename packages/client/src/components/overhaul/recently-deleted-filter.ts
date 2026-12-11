// Which items the Recently deleted page shows (QC panel 7 p2-01): everything when opened from the chat list, Settings
// or search, or one Library section's items when opened from that section.
import { create } from "zustand";
import type { LibraryTrashKind } from "../../lib/library-trash";

export type RecentlyDeletedFilter = "all" | "chat" | LibraryTrashKind;

export const useRecentlyDeletedFilter = create<{
  filter: RecentlyDeletedFilter;
  setFilter: (filter: RecentlyDeletedFilter) => void;
}>((set) => ({ filter: "all", setFilter: (filter) => set({ filter }) }));
