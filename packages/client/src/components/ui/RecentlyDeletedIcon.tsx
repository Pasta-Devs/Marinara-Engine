import { forwardRef } from "react";
import { Trash, Undo2, type LucideIcon, type LucideProps } from "lucide-react";
import { cn } from "../../lib/utils";

/**
 * Recently deleted: lucide's bin with lucide's restore arrow inside it, so the button reads as "get it back" and not
 * as Delete (QC panel 8, V-89). Archive restore already stands for backups, and Archive sits beside it in the chat
 * list. Sized and coloured like any lucide icon.
 */
export const RecentlyDeletedIcon = forwardRef<HTMLSpanElement, LucideProps>(function RecentlyDeletedIcon(
  { size = 24, strokeWidth = 2, className, style },
  ref,
) {
  const box = typeof size === "number" ? `${size}px` : size;
  return (
    <span
      ref={ref}
      aria-hidden="true"
      data-icon="recently-deleted"
      className={cn("inline-grid shrink-0 place-items-center", className)}
      style={{ width: box, height: box, ...style }}
    >
      <Trash size={size} strokeWidth={strokeWidth} className="col-start-1 row-start-1 h-full w-full" />
      <Undo2
        strokeWidth={Number(strokeWidth) * 1.4}
        className="col-start-1 row-start-1"
        style={{ width: "52%", height: "52%", transform: "translateY(14%)" }}
      />
    </span>
  );
}) as unknown as LucideIcon;
