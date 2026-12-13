import type { ReactNode } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../../lib/utils";
import { HelpTooltip } from "./HelpTooltip";

/**
 * A titled editor panel: icon, heading and help, then the fields. Used by the Agent and Tool editors.
 * `collapsible` makes the heading a button that shows or hides the fields. `clip` (on by default) keeps wide content
 * inside the panel and ends a long heading with an ellipsis. The Tool editor turns it off: on a phone its parameter
 * rows are wider than the panel, and clipping them would hide each row's remove button.
 */
export function FieldGroup({
  label,
  icon,
  help,
  collapsible = false,
  expanded = true,
  onExpandedChange,
  summary,
  clip = true,
  children,
}: {
  label: string;
  icon?: ReactNode;
  help?: string;
  collapsible?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  summary?: ReactNode;
  clip?: boolean;
  children: ReactNode;
}) {
  const contentVisible = !collapsible || expanded;
  const heading = (
    <h3 className={cn("text-xs font-semibold text-[var(--foreground)]", clip && "min-w-0 truncate")}>{label}</h3>
  );
  return (
    <div className={cn("mari-editor-panel space-y-2 p-3", clip && "min-w-0 max-w-full overflow-hidden")}>
      <div className="flex items-center gap-1.5">
        {collapsible ? (
          <button
            type="button"
            onClick={() => onExpandedChange?.(!expanded)}
            className="flex min-w-0 flex-1 items-center gap-1.5 rounded-lg py-1 text-left transition-colors hover:text-[var(--foreground)]"
            aria-expanded={expanded}
          >
            {icon}
            {heading}
            {summary && (
              <span className="ml-auto rounded-full bg-[var(--secondary)] px-2 py-0.5 text-[0.625rem] text-[var(--muted-foreground)] ring-1 ring-[var(--border)]">
                {summary}
              </span>
            )}
            {expanded ? (
              <ChevronUp size="0.8125rem" className="shrink-0 text-[var(--muted-foreground)]" />
            ) : (
              <ChevronDown size="0.8125rem" className="shrink-0 text-[var(--muted-foreground)]" />
            )}
          </button>
        ) : (
          <>
            {icon}
            {heading}
          </>
        )}
        {help && <HelpTooltip text={help} />}
      </div>
      {contentVisible && children}
    </div>
  );
}
