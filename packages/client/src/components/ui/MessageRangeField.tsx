// ──────────────────────────────────────────────
// A message range as two numbers, from – to, with the look of the chat summary's range row (ChatSummaryPanel).
// Either number may stay empty; the caller decides what an empty end means.
// ──────────────────────────────────────────────
import { cn } from "../../lib/utils";
import { DraftNumberInput } from "./DraftNumberInput";

export interface MessageRange {
  from: number | null;
  to: number | null;
}

interface MessageRangeFieldProps {
  value: MessageRange;
  onChange: (value: MessageRange) => void;
  fromLabel: string;
  toLabel: string;
  /** The first input's id, for a `<label htmlFor>`. */
  id?: string;
  invalid?: boolean;
  /** The id of the text that explains the field or its error. */
  describedBy?: string;
  placeholderFrom?: string;
  placeholderTo?: string;
}

// The summary row's number inputs, grown to a 44px target with 16px text on phones (soup).
const INPUT_CLASS =
  "h-7 w-[5.5rem] max-w-full rounded-md bg-[var(--card)] px-1 text-center text-xs tabular-nums text-[var(--foreground)] ring-1 focus:outline-none focus:ring-2 focus:ring-[var(--ring)] max-sm:h-11 max-sm:text-base";

export function MessageRangeField({
  value,
  onChange,
  fromLabel,
  toLabel,
  id,
  invalid = false,
  describedBy,
  placeholderFrom,
  placeholderTo,
}: MessageRangeFieldProps) {
  // An invalid range takes the theme's accent held steady, never a colour that pulses with Accent Pulse.
  const ring = invalid ? "ring-[var(--marinara-app-accent-static)]" : "ring-[var(--border)]";
  return (
    <div className="flex min-w-0 items-center gap-2" data-component="MessageRangeField">
      <DraftNumberInput
        id={id}
        allowEmpty
        commitOnValidChange
        min={1}
        value={value.from}
        onCommit={(from) => onChange({ ...value, from })}
        ariaLabel={fromLabel}
        ariaDescribedBy={describedBy}
        ariaInvalid={invalid}
        placeholder={placeholderFrom}
        className={cn(INPUT_CLASS, ring)}
      />
      <span className="text-base font-bold leading-none text-[var(--foreground)]" aria-hidden="true">
        -
      </span>
      <DraftNumberInput
        allowEmpty
        commitOnValidChange
        min={1}
        value={value.to}
        onCommit={(to) => onChange({ ...value, to })}
        ariaLabel={toLabel}
        ariaDescribedBy={describedBy}
        ariaInvalid={invalid}
        placeholder={placeholderTo}
        className={cn(INPUT_CLASS, ring)}
      />
    </div>
  );
}
