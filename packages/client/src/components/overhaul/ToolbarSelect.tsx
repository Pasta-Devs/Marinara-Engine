// ──────────────────────────────────────────────
// ToolbarSelect: a Library toolbar's Sort / Filter / Group dropdown. The app's own dropdown (ui/Select) in the
// toolbar's pill look (.ov-select), so every page opens the same picker instead of the browser's native list
// (QC panel 7, p9-06: native and custom menus side by side on one page).
// ──────────────────────────────────────────────
import { Select } from "../ui/Select";
import { cn } from "../../lib/utils";

export type ToolbarSelectOption<T extends string> = { value: T; label: string; description?: string };

export function ToolbarSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
  title,
}: {
  value: T;
  options: readonly ToolbarSelectOption<T>[];
  onChange: (value: T) => void;
  /** Names the field and titles its picker ("Sort", "Filter by source"). */
  label: string;
  className?: string;
  title?: string;
}) {
  return (
    <Select
      value={value}
      options={options}
      onChange={onChange}
      label={label}
      title={title}
      searchable={false}
      className={cn("ov-select", className)}
    />
  );
}
