import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

/**
 * An empty sidebar list: the list's icon on a floating tile, one muted line, and an optional action under it.
 * The tile's colours and the icon come from the list, so each panel keeps its own accent.
 */
export function EmptyState({
  icon,
  tileClassName,
  message,
  action,
  className,
}: {
  /** The icon, sized by the caller. */
  icon: ReactNode;
  /** The tile's colour classes. */
  tileClassName: string;
  message: string;
  action?: ReactNode;
  /** Extra classes for the block, such as more padding. */
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-2 py-8 text-center", className)}>
      <div
        className={cn(
          "animate-float flex h-12 w-12 items-center justify-center rounded-(--mp-radius-surface)",
          tileClassName,
        )}
      >
        {icon}
      </div>
      <p className="mari-chrome-text-muted text-xs">{message}</p>
      {action}
    </div>
  );
}
