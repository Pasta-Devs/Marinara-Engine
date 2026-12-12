import type { NoodlerSourceSnapshot, NoodlerSourceStatus } from "@marinara-engine/shared";

export function compareNoodlerSourceSnapshots(
  baseline: NoodlerSourceSnapshot,
  current: NoodlerSourceSnapshot,
): NoodlerSourceStatus {
  const changes = (Object.keys(baseline) as Array<keyof NoodlerSourceSnapshot>).flatMap((field) =>
    baseline[field] === current[field] ? [] : [{ field, previous: baseline[field], current: current[field] }],
  );
  return changes.length > 0 ? { state: "changed", changes } : { state: "current" };
}
