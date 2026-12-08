import { useMemo } from "react";

import { diffWords } from "../../lib/word-diff";

/**
 * One side of a version compare with the changed words lit: the current side shows what it added, the saved side what
 * the current one dropped (QC panel 6, p3-07: two plain columns left the reader hunting for the change).
 */
export function VersionDiffText({
  current,
  saved,
  side,
}: {
  current: string;
  saved: string;
  side: "current" | "saved";
}) {
  const segments = useMemo(() => diffWords(saved, current), [saved, current]);
  const shown = side === "current" ? "added" : "removed";
  return (
    <>
      {segments.map((segment, index) =>
        segment.type === "equal" ? (
          <span key={index}>{segment.value}</span>
        ) : segment.type === shown ? (
          <mark
            key={index}
            className={
              shown === "added"
                ? "rounded bg-emerald-500/35 text-inherit"
                : "rounded bg-[var(--destructive)]/35 text-inherit"
            }
          >
            {segment.value}
          </mark>
        ) : null,
      )}
    </>
  );
}
