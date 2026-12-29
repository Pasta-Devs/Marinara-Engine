import { useEffect, useLayoutEffect, useRef, useState } from "react";

interface DraftNumberInputOptions {
  className?: string;
  min?: number;
  max?: number;
  integer?: boolean;
  selectOnFocus?: boolean;
  commitOnValidChange?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  ariaDescribedBy?: string;
  /** Marks the field invalid for assistive tech, alongside the error that `ariaDescribedBy` names. */
  ariaInvalid?: boolean;
  placeholder?: string;
  title?: string;
  id?: string;
}

type DraftNumberInputProps = DraftNumberInputOptions &
  // `typed` is true when the user changed the draft since the last commit, false when a focus only passed through.
  (
    | { allowEmpty: true; value: number | null; onCommit: (value: number | null, typed: boolean) => void }
    | { allowEmpty?: false; value: number; onCommit: (value: number, typed: boolean) => void }
  );

export function DraftNumberInput({
  value,
  onCommit,
  allowEmpty,
  className,
  min,
  max,
  integer = true,
  selectOnFocus = false,
  commitOnValidChange = false,
  disabled = false,
  ariaLabel,
  ariaDescribedBy,
  ariaInvalid = false,
  placeholder,
  title,
  id,
}: DraftNumberInputProps) {
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  const focusedRef = useRef(false);
  // Whether the user changed the draft since the last commit or abandoned draft.
  const typedRef = useRef(false);

  useLayoutEffect(() => {
    // While the user is editing, the draft belongs to them: a value-prop update arriving mid-edit
    // is usually the ASYNC ECHO of the previous commit (mutate → invalidate → refetch), and syncing
    // it here would wipe the in-progress draft, so blur would re-commit the OLD value, a silently
    // dropped edit (#5636). External updates still sync any time the field is not focused. Settle
    // those echoes before focus/selection can start a new edit.
    if (focusedRef.current) return;
    setDraft(value === null ? "" : String(value));
  }, [value]);

  const parseDraft = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return null;

    const numericPattern = integer ? /^-?\d+$/ : /^-?(?:\d+(?:\.\d*)?|\.\d+)$/;
    if (!numericPattern.test(trimmed)) return null;

    const parsed = Number(trimmed);
    const validNumber = Number.isFinite(parsed) && (!integer || Number.isInteger(parsed));

    return validNumber ? parsed : null;
  };

  const clampValue = (raw: number) => {
    let next = raw;
    if (min !== undefined && next < min) next = min;
    if (max !== undefined && next > max) next = max;
    return next;
  };

  const commit = () => {
    const typed = typedRef.current;
    typedRef.current = false;
    // A focus that passed through commits nothing: the parent must not hear about a value the user never chose, and a
    // change that arrived while the field was focused (a batch edit, a refetch) wins over the untouched draft.
    if (!typed) {
      setDraft(value === null ? "" : String(value));
      return;
    }
    if (allowEmpty && !draft.trim()) {
      onCommit(null, typed);
      // Show what the parent stores, which may be a fallback number rather than nothing.
      setDraft(value === null ? "" : String(value));
      return;
    }
    const parsed = parseDraft(draft);

    if (parsed !== null) {
      const next = clampValue(parsed);
      onCommit(next, typed);
      setDraft(String(next));
      return;
    }

    setDraft(value === null ? "" : String(value));
  };

  const commitRef = useRef(commit);
  useLayoutEffect(() => {
    // Assigned post-commit rather than during render so an abandoned
    // concurrent render can never leave the ref pointing at a closure whose
    // state was never current.
    commitRef.current = commit;
  });

  useEffect(() => {
    // The browser fires no blur when a focused input becomes disabled, which
    // would leave the editing latch stuck and suppress prop syncs for the
    // rest of the mount. Drop the latch without committing — disabling
    // mid-edit means the pending draft was not confirmed — and resync the
    // abandoned draft, since the value-sync effect already ran (and skipped)
    // for a value that arrived in this same render. The resync is gated on
    // the latch: after a blur-commit flips `disabled` via isPending, the
    // latch is already clear and the just-committed draft must stay visible
    // rather than flashing back to the not-yet-echoed prop.
    if (!disabled || !focusedRef.current) return;
    focusedRef.current = false;
    typedRef.current = false;
    setDraft(value === null ? "" : String(value));
  }, [disabled, value]);

  useEffect(() => {
    return () => {
      // React fires no blur for a node that unmounts, so an edit in progress
      // when the surrounding tree is torn down (a parent re-keys or a
      // condition flips, the drawer closes) was silently dropped (#5636).
      // Flush it the same way blur would have.
      if (focusedRef.current) {
        focusedRef.current = false;
        commitRef.current();
      }
    };
  }, []);

  return (
    <input
      type="text"
      data-number-field=""
      // A phone's number pads have no minus sign.
      inputMode={min === undefined || min < 0 ? "text" : integer ? "numeric" : "decimal"}
      id={id}
      value={draft}
      aria-label={ariaLabel}
      aria-describedby={ariaDescribedBy}
      aria-invalid={ariaInvalid || undefined}
      placeholder={placeholder}
      title={title}
      disabled={disabled}
      onFocus={(e) => {
        focusedRef.current = true;
        if (selectOnFocus) e.target.select();
      }}
      onChange={(e) => {
        const nextDraft = e.target.value;
        setDraft(nextDraft);
        typedRef.current = true;
        if (commitOnValidChange) {
          const parsed = parseDraft(nextDraft);
          if (parsed !== null) onCommit(clampValue(parsed), true);
          // A cleared field reaches the parent now, so a save shortcut that never blurs the field stores the empty value.
          else if (allowEmpty && !nextDraft.trim()) onCommit(null, true);
        }
      }}
      onBlur={() => {
        focusedRef.current = false;
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
        }
      }}
      className={className}
    />
  );
}
