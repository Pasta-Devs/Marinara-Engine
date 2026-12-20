import type { ComponentProps } from "react";
import { Trash2 } from "lucide-react";
import { IconButton } from "./Button";

/** The containing row is a relative group. Hidden buttons must not intercept clicks on the row. */
export function LibraryRowActions(props: ComponentProps<"div">) {
  return (
    <div
      className="pointer-events-none absolute right-2 top-1/2 z-10 flex w-auto -translate-y-1/2 items-center gap-0.5 rounded-lg bg-[var(--sidebar)] p-1 opacity-0 shadow-sm ring-1 ring-[var(--border)] transition-opacity group-hover:opacity-100 [@media(pointer:fine)]:group-focus-within:opacity-100 max-md:opacity-100 [@media(pointer:coarse)]:opacity-100 group-hover:[&_button]:pointer-events-auto [@media(pointer:fine)]:group-focus-within:[&_button]:pointer-events-auto max-md:[&_button]:pointer-events-auto [@media(pointer:coarse)]:[&_button]:pointer-events-auto"
      {...props}
    />
  );
}

export function LibraryDeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  return (
    <IconButton
      label={label}
      className="mari-library-row-action flex w-7 items-center justify-center max-md:w-6"
      onClick={(event) => {
        event.stopPropagation();
        onDelete();
      }}
    >
      <Trash2 className="h-4 w-4 shrink-0 max-md:h-3.5 max-md:w-3.5" />
    </IconButton>
  );
}
