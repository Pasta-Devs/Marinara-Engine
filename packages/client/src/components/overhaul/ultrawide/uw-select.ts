// ──────────────────────────────────────────────
// Ultrawide: what a click, a pointer or a key does to a Library item
//
// A click opens the item on every screen, as at 1440 and on tablets and phones (owner, Dec 8: QC panel 5, X1). With
// the side panel showing, the panel follows the item the mouse rests on, or the one the keyboard moves to (Tab, the
// arrow keys); Enter opens it. A pointer only passing over items on its way somewhere (to the panel) changes nothing:
// the panel moves once the pointer has rested on one item for a moment.
// ──────────────────────────────────────────────
import { useEffect, useRef, useState } from "react";

/** How long the mouse rests on an item before the panel shows it. */
export const UW_HOVER_PICK_MS = 180;

type Timers = {
  set: (run: () => void, ms: number) => unknown;
  clear: (handle: unknown) => void;
};

/**
 * The hover rule on its own (tests drive it with fake timers): `enter(id)` when the mouse comes onto an item,
 * `leave()` when it goes; `pick` runs only for an item the mouse stayed on for `delay` ms.
 */
export function createHoverPick(pick: (id: string) => void, timers: Timers, delay = UW_HOVER_PICK_MS) {
  let handle: unknown = null;
  const cancel = () => {
    if (handle !== null) timers.clear(handle);
    handle = null;
  };
  return {
    enter(id: string) {
      cancel();
      handle = timers.set(() => {
        handle = null;
        pick(id);
      }, delay);
    },
    leave: cancel,
    cancel,
  };
}

const windowTimers: Timers = {
  set: (run, ms) => window.setTimeout(run, ms),
  clear: (handle) => window.clearTimeout(handle as number),
};

/**
 * Mouse handlers for an item while the side panel shows: resting on it picks it. Nothing (an empty object) without the
 * panel, so below wide and on touch screens an item has no hover behaviour at all.
 */
export function useUwHoverPick(on: boolean, pick: (id: string) => void) {
  const pickRef = useRef(pick);
  useEffect(() => {
    pickRef.current = pick;
  });
  const [hover] = useState(() => createHoverPick((id) => pickRef.current(id), windowTimers));
  useEffect(() => {
    if (!on) hover.cancel();
    return hover.cancel;
  }, [on, hover]);
  return (id: string) =>
    on
      ? {
          onMouseEnter: () => hover.enter(id),
          onMouseLeave: hover.leave,
        }
      : {};
}

/** The next item for an arrow key in a one-column list (rows), or null to leave the key alone. */
export function uwStep<T>(items: readonly T[], current: T | null, key: string): T | null {
  if (!items.length) return null;
  const at = current === null ? -1 : items.indexOf(current);
  if (key === "ArrowDown") return items[Math.min(items.length - 1, at + 1)] ?? null;
  if (key === "ArrowUp") return at <= 0 ? (items[0] ?? null) : (items[at - 1] ?? null);
  if (key === "Home") return items[0] ?? null;
  if (key === "End") return items[items.length - 1] ?? null;
  return null;
}
