import { useEffect, useRef, useState, type ComponentProps } from "react";
import { Textarea } from "./Input";

interface DraftTextareaProps extends Omit<ComponentProps<typeof Textarea>, "value" | "onChange"> {
  value: string;
  onCommit: (value: string) => void;
}

/**
 * Textarea that buffers keystrokes in local state and only propagates the value on blur, so the
 * field stays responsive when committing is expensive (e.g. a per-chat metadata mutation that
 * re-renders a large settings tree).
 *
 * The draft re-seeds from `value` only while the field is unfocused, so an external write (a
 * background metadata refresh, a chat switch) cannot clobber what the user is typing. A pending
 * edit is also flushed on unmount, so closing the host does not drop typed text.
 */
export function DraftTextarea({ value, onCommit, onFocus, onBlur, ...props }: DraftTextareaProps) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const valueRef = useRef(value);
  valueRef.current = value;
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  useEffect(() => {
    if (!focused) setDraft(value);
  }, [focused, value]);

  const commit = () => {
    if (draftRef.current !== valueRef.current) onCommitRef.current(draftRef.current);
  };

  useEffect(
    () => () => {
      if (draftRef.current !== valueRef.current) onCommitRef.current(draftRef.current);
    },
    [],
  );

  return (
    <Textarea
      {...props}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        commit();
        setFocused(false);
        onBlur?.(event);
      }}
    />
  );
}
