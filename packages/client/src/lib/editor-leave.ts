import { translate } from "../localization/i18n";
import { showConfirmDialog } from "./app-dialogs";

const EDITOR_IDS = [
  "characterDetailId",
  "personaDetailId",
  "lorebookDetailId",
  "presetDetailId",
  "profileDetailId",
  "connectionDetailId",
  "agentDetailId",
  "toolDetailId",
  "regexDetailId",
] as const;
type EditorIds = Partial<Record<(typeof EDITOR_IDS)[number], string | null>>;
type LeaveHandler = {
  key: string;
  /** `closesTab`: the leave closes the editor's own tab, so the save choice reads "Save and close". */
  request: (proceed: () => void, closesTab?: boolean) => boolean;
  /** Saves now and stays open; resolves false when the save failed or the editor is busy. */
  flush?: () => Promise<boolean>;
  /**
   * New layout: an editor that has its own tab keeps its unsaved edits as a draft in that tab instead of
   * asking, so switching tabs (or opening anything else) just switches. True when it parked them.
   */
  park?: () => boolean;
  /**
   * An editor that belongs to a Library page instead of an open item (no detail id, e.g. a Game assets file):
   * true when a store change (`next`, the changed store's state after it) would take that page off screen, so the
   * change asks first, like leaving any other editor. Only a change that hides it now counts.
   */
  hiddenBy?: (next: PageLeaveStates) => boolean;
};
/** The state a change leaves behind: the UI store's or the layout store's (the other one is read as it is). */
export type PageLeaveStates = { ui?: Record<string, unknown>; overhaul?: Record<string, unknown> };
let handler: LeaveHandler | null = null;
/** How many moves the gate has held, and what runs once the last one goes ahead (afterHeldEditorLeave). */
let heldCount = 0;
let lastHeld: { after: (() => void) | null } | null = null;

/** Asks the handler about a move, counting it when held so the caller can wait for it to go ahead. */
function holdLeave(request: LeaveHandler["request"], proceed: () => void): boolean {
  const slot: { after: (() => void) | null } = { after: null };
  const held = request(() => {
    proceed();
    slot.after?.();
  });
  if (held) {
    heldCount += 1;
    lastHeld = slot;
  }
  return held;
}

/** How many moves the gate has held so far: compared around a call, it tells whether that call's move was held. */
export function heldEditorLeaves(): number {
  return heldCount;
}

/**
 * Runs `next` right after the move the gate held last goes ahead (Discard, Save & close), never if it is dropped
 * (Keep editing) or replaced by another held move.
 */
export function afterHeldEditorLeave(next: () => void) {
  if (lastHeld) lastHeld.after = next;
}

export function editorLeaveKey(state: EditorIds): string | null {
  const field = EDITOR_IDS.find((id) => state[id]);
  return field ? `${field}:${state[field]}` : null;
}

export function registerEditorLeaveHandler(next: LeaveHandler) {
  handler = next;
  return () => {
    if (handler === next) handler = null;
  };
}

export function hasEditorLeaveHandler(state: EditorIds): boolean {
  return handler !== null && editorLeaveKey(state) === handler.key;
}

/**
 * Guards every path that leaves an open editor, so no route skips the prompt. An editor with a leave
 * handler saves itself on the way out (the store routes the leave through it), so only editors without
 * one need the prompt.
 */
export async function confirmEditorLeave(
  state: EditorIds & { editorDirty?: boolean },
  message: string,
): Promise<boolean> {
  if (!state.editorDirty || hasEditorLeaveHandler(state)) return true;
  return showConfirmDialog({
    title: translate("ui.layout.chatsidebar.unsavedChanges"),
    message,
    confirmLabel: translate("editor.saveState.revertConfirm.confirm"),
    cancelLabel: translate("ui.stateEditor.discard.cancel"),
    tone: "destructive",
  });
}

/**
 * Saves the open editor `key` without leaving it (#10015: a card moves to the other library only once its
 * edits are saved). True when nothing is unsaved or that editor isn't the open one; false when the save failed or
 * the editor is busy, which the editor reports itself.
 */
export async function flushEditorSave(key: string): Promise<boolean> {
  if (!handler || handler.key !== key || !handler.flush) return true;
  return handler.flush();
}

/** Explicit deletion/discard has already been confirmed by the editor. */
export function leaveWithoutSaving(proceed: () => void) {
  const previous = handler;
  handler = null;
  try {
    proceed();
  } finally {
    handler ??= previous;
  }
}

/** Synchronous routing gate; the mounted editor owns the asynchronous save. */
export function deferEditorLeave(state: EditorIds, patch: EditorIds, proceed: () => void): boolean {
  if (handler?.hiddenBy)
    return handler.hiddenBy({ ui: { ...state, ...patch } }) ? holdLeave(handler.request, proceed) : false;
  if (!handler || editorLeaveKey(state) !== handler.key) return false;
  if (editorLeaveKey({ ...state, ...patch }) === handler.key) return false;
  if (handler.park?.()) return false;
  return holdLeave(handler.request, proceed);
}

/**
 * The layout store's gate: a change that takes a page editor's page off screen (another Library section, Home, Docs,
 * Mari, back on a phone) waits for its answer. `next` is the layout state after the change.
 */
export function deferPageEditorLeave(next: Record<string, unknown>, proceed: () => void): boolean {
  if (!handler?.hiddenBy || !handler.hiddenBy({ overhaul: next })) return false;
  return handler.request(proceed);
}

/**
 * Closing the open editor's own tab: that is leaving for real, so it asks (Save / Don't save / Keep
 * editing) and only then runs `proceed`. False when nothing needs asking and the caller goes on.
 * `closesTab`: the editor's tab closes, so the save choice says "Save and close" instead of "Save and continue".
 */
export function requestEditorClose(key: string, proceed: () => void, closesTab = false): boolean {
  if (!handler || handler.key !== key) return false;
  return handler.request(proceed, closesTab);
}

/** The leave key an editor tab's editor registers (`characterDetailId:<id>`), or null for other tabs. */
export function editorLeaveKeyForTab(tab: { kind: string; id: string }): string | null {
  const field = TAB_EDITOR_FIELDS[tab.kind];
  return field ? `${field}:${tab.id}` : null;
}

const TAB_EDITOR_FIELDS: Record<string, (typeof EDITOR_IDS)[number]> = {
  character: "characterDetailId",
  persona: "personaDetailId",
  lorebook: "lorebookDetailId",
  preset: "presetDetailId",
  connection: "connectionDetailId",
  agent: "agentDetailId",
  regex: "regexDetailId",
};

/**
 * Library sections whose editors open inside the section's own page and share its tab (Regex scripts, Connections,
 * Agents). Their unsaved edits wait in that section tab, as an item editor's wait in its own tab (owner's call on
 * QC panel 7 p2-06): the tab shows the dot, the item's edits come back when you open it again, and closing the tab
 * asks. Custom tools and Chat setups keep no draft copy, so they still ask when you leave.
 */
const SECTION_EDITOR_FIELDS: Record<string, (typeof EDITOR_IDS)[number]> = {
  regex: "regexDetailId",
  connections: "connectionDetailId",
  agents: "agentDetailId",
};

/** The section tab (`{ kind: "library", id }`) whose page holds editor `key`, or null for editors with their own tab. */
export function sectionTabForEditorKey(key: string): { kind: "library"; id: string } | null {
  const [field, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
  // A new item has no saved copy to put its edits back on, so it asks instead.
  if (!id || id === "__new__") return null;
  const section = Object.keys(SECTION_EDITOR_FIELDS).find((each) => SECTION_EDITOR_FIELDS[each] === field);
  return section ? { kind: "library", id: section } : null;
}

/**
 * The waiting drafts a tab holds, out of `parked` (the parked editor keys): its own editor's, or for a section tab
 * every item of that section with edits waiting.
 */
export function parkedKeysForTab(tab: { kind: string; id: string }, parked: readonly string[]): string[] {
  const own = editorLeaveKeyForTab(tab);
  if (own) return parked.includes(own) ? [own] : [];
  const field = tab.kind === "library" ? SECTION_EDITOR_FIELDS[tab.id] : undefined;
  return field ? parked.filter((key) => key.startsWith(`${field}:`)) : [];
}

/** True for a tab that can hold unsaved edits: an item editor's tab or a section tab with editors inside. */
export function tabHoldsEditors(tab: { kind: string; id: string }): boolean {
  return !!editorLeaveKeyForTab(tab) || (tab.kind === "library" && !!SECTION_EDITOR_FIELDS[tab.id]);
}

/** The leave key of the item open in a section tab's page right now (`regexDetailId:<id>`), if any. */
export function openSectionEditorKey(tab: { kind: string; id: string }, state: EditorIds): string | null {
  const field = tab.kind === "library" ? SECTION_EDITOR_FIELDS[tab.id] : undefined;
  const id = field ? state[field] : null;
  return field && id ? `${field}:${id}` : null;
}
