import { useLayoutEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { registerEditorLeaveHandler } from "../lib/editor-leave";

/** Flush the existing save before an editor is replaced, keeping failed drafts mounted. */
export function useEditorLeaveSave(key: string, dirty: boolean, save: () => Promise<boolean | void>, busy = false) {
  const { t } = useTranslation();
  const latest = useRef({ dirty, save, busy, t });
  useLayoutEffect(() => {
    latest.current = { dirty, save, busy, t };
  });
  useLayoutEffect(() => {
    let pending = false;
    let active = true;
    let latestNavigation: (() => void) | null = null;
    const blurFocusedField = () => {
      const focused = document.activeElement;
      if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) {
        flushSync(() => focused.blur());
      }
    };
    const unregister = registerEditorLeaveHandler({
      key,
      flush: async () => {
        blurFocusedField();
        const current = latest.current;
        if (current.busy || pending) {
          toast.info(current.t("editor.autosave.busy"));
          return false;
        }
        if (!current.dirty) return true;
        pending = true;
        latestNavigation = null;
        try {
          const saved = (await current.save()) !== false;
          // Let React commit the clean state first, so a swap right after isn't held for a second save.
          if (saved) await new Promise((resolve) => setTimeout(resolve, 0));
          // A Back or another editor asked for while this save ran: it goes ahead now, as after a leave save.
          const navigate = latestNavigation as (() => void) | null;
          if (saved && active && navigate) {
            latestNavigation = null;
            navigate();
          }
          return saved;
        } catch {
          toast.error(current.t("editor.autosave.failed"));
          return false;
        } finally {
          pending = false;
        }
      },
      request: (proceed) => {
        latestNavigation = proceed;
        if (pending) return true;
        // Keyboard/back navigation does not necessarily blur first. Let the
        // existing field-level autosavers commit before their editor unmounts.
        blurFocusedField();
        const current = latest.current;
        if (current.busy) {
          toast.info(current.t("editor.autosave.busy"));
          return true;
        }
        if (!current.dirty) return false;
        pending = true;
        void current
          .save()
          .then((saved) => {
            if (active && saved !== false) latestNavigation?.();
          })
          .catch(() => toast.error(current.t("editor.autosave.failed")))
          .finally(() => {
            pending = false;
          });
        return true;
      },
    });
    return () => {
      active = false;
      unregister();
    };
  }, [key]);
}
