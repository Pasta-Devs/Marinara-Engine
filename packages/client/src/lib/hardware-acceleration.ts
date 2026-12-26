// The desktop app's Hardware acceleration switch and Reduce motion and effects (#11698). Without acceleration Chromium
// draws every frame on the processor, and what the setting stops (ambient loops, glows, backdrop blur) costs the most
// there. So the app turns the setting on once when acceleration goes off, and the person can change it in Settings.

declare global {
  /** Whether this run of the desktop app draws with the graphics card (desktop/preload.cjs). Not there anywhere else. */
  var marinaraHardwareAcceleration: boolean | undefined;
}

export const HARDWARE_ACCELERATION = globalThis.marinaraHardwareAcceleration;

/**
 * Who set Reduce motion and effects while Hardware acceleration is off: "app" when the app turned it on, "person" when
 * it was on already or was changed by hand since. Null while acceleration is on. Saved and synced with the setting.
 */
export type ReducedEffectsSetBy = "app" | "person" | null;

type ReducedEffects = { reduceAmbientEffects: boolean; reduceAmbientEffectsSetBy: ReducedEffectsSetBy };

/** The setting changed by a person: from then on it is theirs, also when the app has not looked at it yet this start. */
export const reducedEffectsByHand = (
  state: ReducedEffects,
  enabled: boolean,
  accelerated = HARDWARE_ACCELERATION,
): ReducedEffects => ({
  reduceAmbientEffects: enabled,
  reduceAmbientEffectsSetBy: state.reduceAmbientEffectsSetBy || accelerated === false ? "person" : null,
});

/**
 * Who set it in the server's copy. A page still open from an older version saves the setting without saying so: when
 * this page knew who it was, the setting counts as the person's from then on.
 */
export const savedReducedEffectsSetBy = (
  saved: Partial<ReducedEffects>,
  known: ReducedEffectsSetBy,
): ReducedEffectsSetBy =>
  saved.reduceAmbientEffectsSetBy === undefined ? known && "person" : saved.reduceAmbientEffectsSetBy;

/** What a change of Hardware acceleration since the last start does to the setting. Nothing outside the desktop app. */
export function followHardwareAcceleration(
  state: ReducedEffects,
  accelerated = HARDWARE_ACCELERATION,
): Partial<ReducedEffects> {
  const setBy = state.reduceAmbientEffectsSetBy;
  if (accelerated === undefined || accelerated === (setBy === null)) return {};
  if (accelerated) {
    return { reduceAmbientEffectsSetBy: null, ...(setBy === "app" ? { reduceAmbientEffects: false } : {}) };
  }
  return { reduceAmbientEffects: true, reduceAmbientEffectsSetBy: state.reduceAmbientEffects ? "person" : "app" };
}
