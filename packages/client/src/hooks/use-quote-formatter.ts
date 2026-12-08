import { useCallback, useEffect, useRef } from "react";
import { formatTextQuotes } from "@marinara-engine/shared";
import { useUIStore } from "../stores/ui.store";
import {
  captureTextSelection,
  restoreTextSelectionAfterRender,
  type TextSelectionSnapshot,
} from "../lib/text-selection";

type TextInputElement = HTMLInputElement | HTMLTextAreaElement;

function getActiveTextInput(value: string): TextInputElement | null {
  if (typeof document === "undefined") return null;
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement) && !(active instanceof HTMLTextAreaElement)) return null;
  if (active.value !== value || typeof active.selectionStart !== "number") return null;
  return active;
}

export function useQuoteFormatter() {
  const quoteFormat = useUIStore((s) => s.quoteFormat);
  const cancelSelectionRestoreRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cancelSelectionRestoreRef.current?.();
    };
  }, []);

  return useCallback(
    (value: string) => {
      const formatted = formatTextQuotes(value, quoteFormat);
      // Nothing to rewrite: leave the caret alone. Setting it after every keystroke ended the browser's undo step, so
      // Ctrl+Z took back one character at a time (QC panel 6, p3-02).
      if (formatted === value) return value;

      const activeInput = getActiveTextInput(value);
      const selection: TextSelectionSnapshot | null = activeInput ? captureTextSelection(activeInput) : null;

      if (selection && activeInput && activeInput.value !== formatted) {
        activeInput.value = formatted;
      }

      if (selection) {
        cancelSelectionRestoreRef.current?.();
        cancelSelectionRestoreRef.current = restoreTextSelectionAfterRender(selection);
      }

      return formatted;
    },
    [quoteFormat],
  );
}
