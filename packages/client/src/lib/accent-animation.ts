// RGB mode, Pulse and a theme's accent pulse: the colour a tick shows, and when the ticks run. App.tsx draws it.

const SOLID_CYCLE_MS = 7_200;
const GRADIENT_STOP_MS = 6_000;

/** A solid accent `time` ms into its pulse: it breathes towards the text colour, then towards the background. */
export function solidAccentAt(accent: string, time: number) {
  const wave = Math.sin((time / SOLID_CYCLE_MS) * Math.PI * 2);
  const mixAmount = Math.abs(wave) * 36;
  const target = wave >= 0 ? "var(--foreground)" : "var(--background)";
  return `color-mix(in srgb, ${accent} ${(100 - mixAmount).toFixed(2)}%, ${target} ${mixAmount.toFixed(2)}%)`;
}

/** A gradient accent `time` ms into its cycle: it eases from one colour stop to the next. */
export function gradientAccentAt(stops: string[], time: number) {
  if (stops.length <= 1) return stops[0] ?? "var(--primary)";

  const cycleMs = Math.max(GRADIENT_STOP_MS * stops.length, 9_000);
  const position = ((time % cycleMs) / cycleMs) * stops.length;
  const fromIndex = Math.floor(position) % stops.length;
  const toIndex = (fromIndex + 1) % stops.length;
  const rawProgress = position - Math.floor(position);
  const easedProgress = (1 - Math.cos(rawProgress * Math.PI)) / 2;
  const fromPercent = (100 - easedProgress * 100).toFixed(2);
  const toPercent = (easedProgress * 100).toFixed(2);

  return `color-mix(in srgb, ${stops[fromIndex]} ${fromPercent}%, ${stops[toIndex]} ${toPercent}%)`;
}

/**
 * What the accent does now. "run": it ticks. "hold": the ticks stop and the colour on screen stays, while someone types
 * or the app rests (data-marinara-idle-rest). "steady": it goes back to the chosen colour.
 */
export function accentMotion(state: { canRun: boolean; typing: boolean; resting: boolean }) {
  if (!state.canRun) return "steady";
  return state.typing || state.resting ? "hold" : "run";
}

/**
 * The time the accent's colour is worked out from. `rest` stops it at the last tick and `wake` lets it go on from there,
 * so the first tick after a rest is one step from the colour that was held, however long the rest was.
 */
export function createAccentClock(now: () => number = () => performance.now()) {
  let lastTick = now();
  let rested = 0;
  let resting = false;
  return {
    tick() {
      lastTick = now();
      return lastTick - rested;
    },
    rest() {
      resting = true;
    },
    wake() {
      if (!resting) return;
      resting = false;
      // Counted from here on, so a second rest before the next tick (someone is typing) does not count this one again.
      const awake = now();
      rested += awake - lastTick;
      lastTick = awake;
    },
  };
}
