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

/** Where the phone and upright-tablet sheet is (mobile-nav.ts): its Quick page, the All settings list, or one page. */
export type MobileSlotsView = "quick" | "all" | "page";

/**
 * Phones and tablets upright: the sections to render as Chat settings opens. Each section there is a row or a page,
 * not a block of estimated height, so the first screen is what the view shows: the Quick page's pinned sections (and
 * the persona, which the Quick page always shows), every row of the All settings list, or the one open page. Hidden
 * sections are passed over.
 */
export function pickMobileFirstScreenSections(
  ids: readonly string[],
  view: MobileSlotsView,
  page: string | null,
  pinned: (id: string) => boolean,
  skip: (id: string) => boolean,
): string[] {
  const shown = ids.filter((id) => !skip(id));
  if (view === "all") return shown;
  if (view === "page") return page && ids.includes(page) ? [page] : [];
  return shown.filter((id) => pinned(id) || id.endsWith("-persona"));
}

// The open Chat settings' slots, so a jump from Find a setting (or Ctrl+K) can render just the section it goes to.
let openSlots: SlotsApi | null = null;
// A jump made while Chat settings is still opening (Ctrl+K) waits here for the slots to register.
let pendingIds: string[] = [];

/** ChatSettingsSlots registers its api while it gates sections; the clean-up it returns unregisters it. */
export function registerOpenChatSettingsSlots(api: SlotsApi): () => void {
  openSlots = api;
  if (pendingIds.length) api.render(pendingIds, "now");
  pendingIds = [];
  return () => {
    if (openSlots === api) openSlots = null;
  };
}

/**
 * Renders these waiting sections now, with their bodies (a jump to one). The rest keep waiting. `whileOpen`: only in
 * the open Chat settings, never kept for the next one.
 */
export function renderChatSettingsSlotSections(ids: string[], whileOpen = false) {
  if (openSlots) openSlots.render(ids, "now");
  else if (!whileOpen) pendingIds = [...ids];
}

// Sections a jump (Find a setting, Ctrl+K) wants drawn in full now: the ones above where it lands, so their bodies do
// not render as the list scrolls past them and push the found section off screen (QC panel 6).
export const chatSettingsBodiesWanted = createStore<ReadonlySet<string>>(() => new Set());

/** Shows these sections' bodies now, while they are mounted; `null` forgets the request (the jump is over). */
export function showChatSettingsBodies(ids: readonly string[] | null) {
  chatSettingsBodiesWanted.setState(new Set(ids ?? []), true);
}
