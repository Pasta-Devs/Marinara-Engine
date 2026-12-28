import { useId } from "react";

interface BackfillProgressProps {
  completed: number;
  total: number;
  label: string;
}

/** The bar and the line under it that a running backfill shows (Chat Summary, trackers). */
export function BackfillProgress({ completed, total, label }: BackfillProgressProps) {
  const labelId = useId();
  return (
    <div className="space-y-1.5">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--border)]">
        <div
          role="progressbar"
          aria-valuenow={completed}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-labelledby={labelId}
          className="h-full rounded-full bg-[var(--primary)] transition-all duration-300"
          style={{ width: `${total > 0 ? (completed / total) * 100 : 0}%` }}
        />
      </div>
      <p id={labelId} className="text-[0.625rem] leading-snug text-[var(--muted-foreground)]">
        {label}
      </p>
    </div>
  );
}
