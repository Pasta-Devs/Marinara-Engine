// ──────────────────────────────────────────────
// The "Edit as" Fields / JSON switch, shared by the State Editor and the
// persona's Status Bars (#10514).
// ──────────────────────────────────────────────
import { Braces, ListTree } from "lucide-react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { cn } from "../../../lib/utils";

export type StateEditMode = "fields" | "json";

export function StateEditModeSwitch({
  mode,
  onChange,
  className,
}: {
  mode: StateEditMode;
  onChange: (mode: StateEditMode) => void;
  className?: string;
}) {
  const { t: localizeUi } = useUiTranslation();
  return (
    <div
      role="group"
      aria-label={localizeUi("ui.stateEditor.editor.viewLabel")}
      className={cn("inline-flex rounded-lg bg-[var(--secondary)]/60 p-0.5 ring-1 ring-[var(--border)]/60", className)}
    >
      {(["fields", "json"] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          aria-pressed={mode === option}
          className={cn(
            "inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-[0.6875rem] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
            mode === option
              ? "bg-[var(--background)] text-[var(--foreground)] shadow-sm ring-1 ring-[var(--border)]/60"
              : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
          )}
        >
          {option === "fields" ? <ListTree size="0.75rem" /> : <Braces size="0.75rem" />}
          {localizeUi(option === "fields" ? "ui.stateEditor.editor.viewFields" : "ui.stateEditor.editor.viewJson")}
        </button>
      ))}
    </div>
  );
}
