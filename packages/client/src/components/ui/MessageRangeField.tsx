// A message range as two numbers, from – to, with the look of the chat summary's range row (ChatSummaryPanel).
// Either number may stay empty; the caller decides what an empty end means.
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

// The summary row's number inputs, grown to a 44px target on phones (soup).
const INPUT_CLASS =
  "mari-chrome-field mari-chrome-field--compact w-[5.5rem] max-w-full px-1 text-center tabular-nums pointer-coarse:min-h-11";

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
        className={INPUT_CLASS}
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
        className={INPUT_CLASS}
      />
    </div>
  );
}
