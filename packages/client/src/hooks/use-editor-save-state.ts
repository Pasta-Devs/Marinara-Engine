import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { showConfirmDialog } from "../lib/app-dialogs";

export type EditorSaveStatus = "clean" | "dirty" | "saving" | "saved" | "failed";

/** How long the Save button itself says "Saved". */
const SAVE_CONFIRMATION_MS = 1500;

interface EditorSaveStateOptions {
  /** The open item. "Saved" belongs to the item that was saved, so it goes when another one opens. */
  itemId: string | null;
  /** The editor's own dirty flag. */
  dirty: boolean;
  /** True while the editor's save (or any operation that blocks saving) runs. */
  saving: boolean;
  /** Resolves `false` on failure, `true` on success, or the created item's id when a new item was saved. */
  save: () => Promise<boolean | void | string>;
  /** Puts the form back to the last saved state. Without it there is no Revert. */
  revert?: () => void;
  /** Turns off Ctrl+S / Cmd+S, such as while another surface covers the editor. Default true. */
  enabled?: boolean;
  /**
   * Lets Save run with no edits, such as for a new item that was never stored. It does not make the form unsaved:
   * Revert and the leave warning still follow `dirty`. Default false.
   */
  saveWhenClean?: boolean;
}

/**
 * One save-state behaviour for the editors on `EditorShell` (its doc comment lists them): the status shown in the
 * header, Ctrl+S / Cmd+S, a failure that stays visible until it is retried or dismissed, and a confirmed Revert. The
 * editor keeps its own save and its own error toasts; leaving an editor is still handled by `useEditorLeaveSave`.
 */
export function useEditorSaveState({
  itemId,
  dirty,
  saving,
  save,
  revert,
  enabled = true,
  saveWhenClean = false,
}: EditorSaveStateOptions) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const [savedItem, setSavedItem] = useState<string | null>(null);
  // A new object per successful save, so saving again starts the time over.
  const [confirmation, setConfirmation] = useState<object | null>(null);
  useEffect(() => {
    if (!confirmation) return;
    const timer = window.setTimeout(() => setConfirmation(null), SAVE_CONFIRMATION_MS);
    return () => window.clearTimeout(timer);
  }, [confirmation]);
  const [seen, setSeen] = useState({ itemId, dirty });
  const latest = useRef({ itemId, dirty, saving, save, revert, enabled, saveWhenClean, t });
  useLayoutEffect(() => {
    latest.current = { itemId, dirty, saving, save, revert, enabled, saveWhenClean, t };
  });
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const inFlight = useRef(false);

  // A failure belongs to the unsaved edits it came from: once nothing is unsaved (a switch to another item, a
  // refetch that took the server's copy), it is gone. An item that can save while clean keeps it until it saves.
  if (failed && !dirty && !saveWhenClean) setFailed(false);

  // "Saved" lasts until the next edit or the next item. Only the change to dirty counts: the form can still be dirty
  // for a moment when its save resolves.
  if (seen.itemId !== itemId || seen.dirty !== dirty) {
    setSeen({ itemId, dirty });
    if ((seen.itemId !== itemId && savedItem !== itemId) || dirty) setSavedItem(null);
    // Another item opened: an earlier item's failure is not this one's, even for an item that can save while clean.
    if (seen.itemId !== itemId) setFailed(false);
  }

  /** Resolves `true` when it saved, `false` when the save failed and `undefined` when there was nothing to do. */
  const requestSave = useCallback(async (): Promise<boolean | undefined> => {
    const current = latest.current;
    if (!(current.dirty || current.saveWhenClean) || current.saving || inFlight.current) return undefined;
    inFlight.current = true;
    try {
      const result = await current.save();
      const saved = typeof result === "string" ? true : (result ?? undefined);
      const savedId = typeof result === "string" ? result : current.itemId;
      if (mounted.current) {
        // A result belongs to the item that started the save; another item may be open by now.
        if (latest.current.itemId === current.itemId || latest.current.itemId === savedId) setFailed(saved === false);
        if (saved === true) {
          setSavedItem(savedId);
          setConfirmation({});
        }
      }
      return saved;
    } catch {
      // The editor reports its own error; the hook only keeps the failure visible.
      if (mounted.current && latest.current.itemId === current.itemId) setFailed(true);
      return false;
    } finally {
      inFlight.current = false;
    }
  }, []);

  const requestRevert = useCallback(async () => {
    const current = latest.current;
    if (!current.revert || !current.dirty || current.saving) return;
    const confirmed = await showConfirmDialog({
      title: current.t("editor.saveState.revertConfirm.title"),
      message: current.t("editor.saveState.revertConfirm.message"),
      confirmLabel: current.t("editor.saveState.revertConfirm.confirm"),
      tone: "destructive",
    });
    // The editor may have saved, or been replaced, while the dialog was open.
    const after = latest.current;
    if (!confirmed || !mounted.current || !after.revert || !after.dirty || after.saving) return;
    after.revert();
    setFailed(false);
    setSavedItem(null);
  }, []);

  const dismissFailure = useCallback(() => setFailed(false), []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.shiftKey ||
        !(event.ctrlKey || event.metaKey) ||
        (event.code !== "KeyS" && event.key.toLowerCase() !== "s")
      ) {
        return;
      }
      if (!latest.current.enabled) return;
      // Always keep the browser's "Save page" away from an open editor, a dialog over it included.
      event.preventDefault();
      // A dialog over the editor owns the keyboard, the Revert confirmation included.
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (!event.repeat) void requestSave();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestSave]);

  let status: EditorSaveStatus = "clean";
  if (saving) status = "saving";
  else if (dirty || failed) status = failed ? "failed" : "dirty";
  else if (savedItem !== null && savedItem === itemId) status = "saved";
  return {
    status,
    /** True for a moment after a save that worked, for the Save button. An edit, a failure or another item ends it. */
    justSaved: status === "saved" && confirmation !== null,
    canSave: (dirty || saveWhenClean) && !saving,
    canRevert: !!revert && dirty && !saving,
    requestSave,
    requestRevert,
    dismissFailure,
  };
}

export type EditorSaveState = ReturnType<typeof useEditorSaveState>;
