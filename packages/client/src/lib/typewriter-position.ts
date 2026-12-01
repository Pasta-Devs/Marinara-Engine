// ──────────────────────────────────────────────
// Typewriter position: the Game narration's reveal position, outside React state
//
// The typewriter ticks about 30 times a second. Kept in the narration's own state, every tick
// re-rendered the whole narration (thousands of lines: the log, the party, the tools row) to show
// a few more letters. Kept here, a tick reaches only the text that subscribes to it; the narration
// re-renders when typing starts, is skipped, or finishes.
// ──────────────────────────────────────────────

export interface TypewriterPosition {
  get(): number;
  /** Moves the position and tells the subscribed text; a same value is no change. */
  set(position: number): void;
  subscribe(listener: () => void): () => void;
}

export function createTypewriterPosition(initial = 0): TypewriterPosition {
  let position = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => position,
    set(next) {
      if (next === position) return;
      position = next;
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
