import { createStore, type StoreApi } from "zustand";

export interface SlotEntry {
  estimate: number;
}

export interface SlotsState {
  /** Sections to render, and how they came to (see SlotRenderedContext). */
  rendered: Record<string, "now" | "later">;
}

export interface SlotsApi {
  store: StoreApi<SlotsState>;
  /** The sections waiting to render, and their estimated height. */
  entries: Map<string, SlotEntry>;
  firstScreenPicked: boolean;
  render: (ids: string[], how: "now" | "later") => void;
}

export function createSlotsApi(): SlotsApi {
  const store = createStore<SlotsState>(() => ({ rendered: {} }));
  return {
    store,
    entries: new Map(),
    firstScreenPicked: false,
    render(ids, how) {
      const { rendered } = store.getState();
      const add = ids.filter((id) => !rendered[id]);
      if (!add.length) return;
      store.setState({ rendered: { ...rendered, ...Object.fromEntries(add.map((id) => [id, how])) } });
    },
  };
}

/** A Chat settings section waiting to render (ChatSettingsSlots), as the first-screen pick sees it. */
export interface FirstScreenCandidate {
  id: string;
  /** Estimated height in px: an expanded section's header and the top of its body, or a collapsed header. */
  estimate: number;
  /** The CSS order its stand-in carries in the list (used when the saved layout does not place it). */
  domOrder: number;
}

/**
 * The sections that fill the first screen of Chat settings, in the order the page shows them: the saved arrangement
 * first (`savedOrder`), then the default order. Sections `skip` says are off the page (hidden, or not pinned in the
 * Quick view) are passed over. Sections are taken until their estimated heights reach `budget`.
 */
export function pickFirstScreenSections(
  candidates: readonly FirstScreenCandidate[],
  savedOrder: readonly string[],
  skip: (id: string) => boolean,
  budget: number,
): string[] {
  const saved = new Map(savedOrder.map((id, index) => [id, index - 5000]));
  const ordered = candidates
    .filter((candidate) => !skip(candidate.id))
    .map((candidate) => ({ ...candidate, order: saved.get(candidate.id) ?? candidate.domOrder }))
    .sort((a, b) => a.order - b.order);
  const picked: string[] = [];
  let top = 0;
  for (const candidate of ordered) {
    if (top >= budget) break;
    picked.push(candidate.id);
    top += candidate.estimate;
  }
  return picked;
}
