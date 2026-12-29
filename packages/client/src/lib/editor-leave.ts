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
  request: (proceed: () => void) => boolean;
  /** Saves now and stays open; resolves false when the save failed or the editor is busy. */
  flush?: () => Promise<boolean>;
};
let handler: LeaveHandler | null = null;
/** How many moves the gate has held, and what runs once the last one goes ahead (afterHeldEditorLeave). */
let heldCount = 0;
let lastHeld: { after: (() => void) | null } | null = null;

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
  if (!handler || editorLeaveKey(state) !== handler.key) return false;
  if (editorLeaveKey({ ...state, ...patch }) === handler.key) return false;
  const slot: { after: (() => void) | null } = { after: null };
  const held = handler.request(() => {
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
 * (Keep editing) or replaced by another held move (#10147: a window steps aside only once its editor opens).
 */
export function afterHeldEditorLeave(next: () => void) {
  if (lastHeld) lastHeld.after = next;
}
