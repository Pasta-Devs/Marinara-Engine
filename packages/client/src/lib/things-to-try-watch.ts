/**
 * "Things to try" tasks this app can see for itself (a font picked, a Home widget added, a split): each is
 * recorded the moment it becomes true, wherever it happens, and stays done after that.
 */
import {
  DEFAULT_VISIBLE_HOME_WIDGETS,
  NEW_DEFAULT_HOME_WIDGET_IDS,
  useHomeWidgetsStore,
  type HomeWidgetId,
} from "../stores/home-widgets.store";
import { useOverhaulStore } from "../stores/overhaul.store";
import { useUIStore } from "../stores/ui.store";
import { readThingsToTry, recordThingsDone, THINGS_TO_TRY_CHANGED_EVENT } from "./things-to-try-progress";

const DEFAULT_GROUP_NAME = /^Group \d+$/u;
// Older layouts were given the clock as a default too, so it doesn't count as one the person added.
const DEFAULT_WIDGETS = new Set<HomeWidgetId>([...DEFAULT_VISIBLE_HOME_WIDGETS, ...NEW_DEFAULT_HOME_WIDGET_IDS]);

/** Task ids the app's own state shows as done right now. Reads stores only, so it is cheap. */
function storeDoneThings(): string[] {
  const ui = useUIStore.getState();
  const overhaul = useOverhaulStore.getState();
  const done: string[] = [];
  const mark = (id: string, when: unknown) => {
    if (when) done.push(id);
  };
  mark("C11", Object.keys(overhaul.chatSettingsLayouts ?? {}).length > 0);
  mark("T2", !!ui.fontFamily?.trim());
  mark("T3", ui.chatBackgroundBlur > 0);
  mark("KT2", Object.keys(ui.characterThemeDefaults ?? {}).length > 0);
  mark(
    "KW2",
    Object.values(overhaul.tabGroups ?? {}).some((group) => !!group.name && !DEFAULT_GROUP_NAME.test(group.name)),
  );
  mark("KW4", !!overhaul.split);
  mark("KW5", overhaul.split?.page.kind === "library" && overhaul.split.page.id === "settings");
  mark("KW7", overhaul.allTabsOpen && !overhaul.desktop);
  // A widget shown on Home that isn't there at first (Character of the day, Agents to try, a personal one…).
  mark(
    "C10",
    useHomeWidgetsStore.getState().visible.some((id) => !DEFAULT_WIDGETS.has(id)),
  );
  return done;
}

/** Everything the app can see right now. */
export function appDoneThings(): string[] {
  return storeDoneThings();
}

let started = false;

/** Starts watching once per page. Waits for the first list load to set the baseline. */
export function watchThingsToTry() {
  if (started || typeof window === "undefined") return;
  started = true;
  // Store changes are frequent (streaming, typing), so the done list is kept in memory and storage is
  // only touched when something new turns true.
  let known: { started: boolean; done: Set<string> } | null = null;
  const refresh = () => {
    const state = readThingsToTry();
    known = { started: state.started, done: new Set(Object.keys(state.done)) };
  };
  const check = () => {
    if (!known) refresh();
    if (!known?.started) return;
    const fresh = storeDoneThings().filter((id) => !known?.done.has(id));
    if (fresh.length) recordThingsDone(fresh);
  };
  window.addEventListener(THINGS_TO_TRY_CHANGED_EVENT, refresh);
  window.addEventListener("storage", refresh);
  useOverhaulStore.subscribe(check);
  useUIStore.subscribe(check);
  useHomeWidgetsStore.subscribe(check);
}
