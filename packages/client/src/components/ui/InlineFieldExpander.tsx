// The large editor for a text edited in place
//
// Tracker texts are edited in rows a few words wide. While one is being edited, a button beside it opens the same text
// in the editor the macro fields expand to. Closing that editor saves into the field.
import {
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { Maximize2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ExpandedMacroEditor } from "./MacroTextarea";
import { Popover } from "./Popover";

interface InlineFieldExpanderOptions {
  /** Names the field in the large editor. Without it the field gets no button: a name, an emoji, a number. */
  title: string | undefined;
  value: string;
  /** Only the text tells this row from the others, so an edit ends unsaved when a reply changes the text under it. */
  identifiedByText?: boolean;
  draft: string;
  editing: boolean;
  placeholder?: string;
  /** The input or textarea shown while editing. */
  fieldRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  /** The control shown otherwise. It gets focus when the large editor closes. */
  restingRef: RefObject<HTMLButtonElement | null>;
  /** Saves the text if it changed, and ends editing. */
  onCommit: (text: string) => void;
}

/**
 * The field stays in place under the large editor, so a phone's keyboard stays up from one to the other, and its blur
 * must not count as the end of the edit: ask `keepsEditing` first. Render `expander` next to the field and next to its
 * resting control, at the same place in both.
 */
export function useInlineFieldExpander({
  title,
  value,
  identifiedByText,
  draft,
  editing,
  placeholder,
  fieldRef,
  restingRef,
  onCommit,
}: InlineFieldExpanderOptions) {
  const { t: localizeUi } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const largeTextRef = useRef("");
  const startRef = useRef({ title, value });
  const [available, setAvailable] = useState(false);
  // null until first used: a tracker holds dozens of these fields.
  const [expanded, setExpanded] = useState<boolean | null>(null);

  useLayoutEffect(() => {
    if (!editing) {
      startRef.current = { title, value };
    } else if (identifiedByText && value !== startRef.current.value) {
      if (expanded) setExpanded(false);
      // The text the edit began with counts as unchanged, so nothing is saved.
      onCommit(startRef.current.value);
    }
  }, [editing, expanded, identifiedByText, onCommit, title, value]);

  useLayoutEffect(() => {
    const field = fieldRef.current;
    // ponytail: dialogs only open in the main window, so a popped-out tracker keeps to its inline fields. Offer it
    // there too once `Modal` can render into another document.
    const canExpand = editing && !!title && field?.ownerDocument === document;
    setAvailable(canExpand);
    // A one-line input drops line breaks as soon as you type in it.
    if (canExpand && field instanceof HTMLInputElement && startRef.current.value.includes("\n")) setExpanded(true);
  }, [editing, fieldRef, title]);

  const keepsEditing = (event: FocusEvent) =>
    !!expanded ||
    (!!event.relatedTarget && (event.relatedTarget === buttonRef.current || event.relatedTarget === fieldRef.current));

  /** Tab goes from the field to its button, which sits elsewhere in the page. */
  const handleFieldTab = (event: ReactKeyboardEvent) => {
    if (event.key !== "Tab" || event.shiftKey || !buttonRef.current) return;
    event.preventDefault();
    buttonRef.current.focus();
  };

  const handleButtonKeyDown = (event: ReactKeyboardEvent) => {
    if (event.key !== "Tab" && event.key !== "Escape") return;
    // A plain Tab then moves on from the field itself.
    if (event.key === "Escape" || event.shiftKey) event.preventDefault();
    fieldRef.current?.focus();
  };

  /**
   * Compared with the text the edit began with, so an untouched field doesn't undo an update that came meanwhile.
   * Under another title the row shows another field by now (a reply removed one above it), so nothing is saved there.
   */
  const isChanged = (text: string) => title === startRef.current.title && text.trim() !== startRef.current.value.trim();

  const expander = title ? (
    <>
      <Popover
        open={available && !expanded}
        onClose={() => {}}
        anchorRef={fieldRef}
        side="top"
        align="end"
        gap={4}
        dismiss={{ outsideClick: false, escape: false, back: false }}
      >
        <button
          ref={buttonRef}
          type="button"
          // Keeps focus, and a phone's keyboard, in the field.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setExpanded(true)}
          onKeyDown={handleButtonKeyDown}
          onBlur={(event) => {
            if (!keepsEditing(event)) onCommit(draft);
          }}
          title={localizeUi("ui.ui.macrotextarea.expandEditor")}
          aria-label={localizeUi("ui.ui.macrotextarea.expandEditor")}
          className="flex h-7 w-7 items-center justify-center text-[var(--muted-foreground)] transition-colors hover:bg-[var(--accent)] hover:text-[var(--foreground)] focus-visible:bg-[var(--accent)] focus-visible:text-[var(--foreground)] focus-visible:outline-none max-sm:h-11 max-sm:w-11 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
        >
          <Maximize2 size="0.8125rem" />
        </button>
      </Popover>
      {expanded !== null && (
        <ExpandedMacroEditor
          open={expanded}
          title={title}
          value={draft}
          onChange={(text) => {
            largeTextRef.current = text;
          }}
          onClose={() => {
            setExpanded(false);
            onCommit(largeTextRef.current);
          }}
          placeholder={placeholder}
          restoreFocusRef={restingRef}
          fontClassName=""
          macroCompletion={false}
        />
      )}
    </>
  ) : null;

  return { expander, keepsEditing, handleFieldTab, isChanged };
}
