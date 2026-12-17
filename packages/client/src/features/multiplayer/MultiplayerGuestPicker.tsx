import { ChevronDown } from "lucide-react";
import { useId, useRef, useState } from "react";

// The app Select opens PickerWindow, which reads the persisted UI store. This opaque frame
// has no storage or app providers. Keep its choices inline and inside the disabled fieldset.
export function MultiplayerGuestPicker<T extends string | number>({
  label,
  value,
  options,
  onChange,
  placeholder = label,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  placeholder?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  return (
    <div
      className="min-w-0 flex-1"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={[label, selected?.label].filter(Boolean).join(" · ")}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className="flex min-h-10 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2 text-start disabled:opacity-60"
      >
        <span className="min-w-0 break-words">{selected?.label ?? placeholder}</span>
        <ChevronDown aria-hidden="true" size={16} className="shrink-0" />
      </button>
      {open && (
        <div
          id={id}
          role="group"
          aria-label={label}
          className="mt-1 max-h-56 overflow-y-auto rounded-lg border border-[var(--border)]"
        >
          {options.map((option) => (
            <button
              type="button"
              className="block min-h-10 w-full break-words px-2 text-start hover:bg-[var(--accent)] aria-pressed:bg-[var(--accent)]"
              key={option.value}
              aria-pressed={option.value === value}
              onClick={() => {
                onChange(option.value);
                close();
              }}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
