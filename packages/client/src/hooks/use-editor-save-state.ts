import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { showConfirmDialog } from "../lib/app-dialogs";

export type EditorSaveStatus = "clean" | "dirty" | "saving" | "failed";

interface EditorSaveStateOptions {
  /** The editor's own dirty flag. */
  dirty: boolean;
  /** True while the editor's save (or any operation that blocks saving) runs. */
  saving: boolean;
  /** The editor's existing save. Resolves `false` or rejects when it did not save. */
  save: () => Promise<boolean | void>;
  /** Puts the form back to the last saved state. Without it there is no Revert. */
  revert?: () => void;
  /** Turns off Ctrl+S / Cmd+S, such as while another surface covers the editor. Default true. */
  enabled?: boolean;
}

/**
 * One save-state behaviour for every editor: the status shown in the header, Ctrl+S / Cmd+S, a failure that stays
 * visible until it is retried or dismissed, and a confirmed Revert. The editor keeps its own save and its own error
 * toasts; leaving an editor is still handled by `useEditorLeaveSave`.
 */
export function useEditorSaveState({ dirty, saving, save, revert, enabled = true }: EditorSaveStateOptions) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const latest = useRef({ dirty, saving, save, revert, enabled, t });
  useLayoutEffect(() => {
    latest.current = { dirty, saving, save, revert, enabled, t };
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
  // refetch that took the server's copy), it is gone.
  if (failed && !dirty) setFailed(false);

  const requestSave = useCallback(async () => {
    const current = latest.current;
    if (!current.dirty || current.saving || inFlight.current) return;
    inFlight.current = true;
    try {
      const saved = await current.save();
      if (mounted.current) setFailed(saved === false);
    } catch {
      // The editor reports its own error; the hook only keeps the failure visible.
      if (mounted.current) setFailed(true);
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
      // A dialog over the editor owns the keyboard, the Revert confirmation included.
      if (!latest.current.enabled || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      // Always keep the browser's "Save page" away from an open editor.
      event.preventDefault();
      if (!event.repeat) void requestSave();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [requestSave]);

  const status: EditorSaveStatus = saving ? "saving" : failed && dirty ? "failed" : dirty ? "dirty" : "clean";
  return {
    status,
    canSave: dirty && !saving,
    canRevert: !!revert && dirty && !saving,
    requestSave,
    requestRevert,
    dismissFailure,
  };
}

export type EditorSaveState = ReturnType<typeof useEditorSaveState>;
