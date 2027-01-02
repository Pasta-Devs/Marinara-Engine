/** Between two drawings of moving weather. */
export const WEATHER_TARGET_FRAME_MS = 1000 / 30;
/** The same while a model on this device writes a reply and needs the graphics chip more. */
export const WEATHER_SLOW_FRAME_MS = 1000 / 15;
/** One step of movement: the particles' speeds are per frame of a 60 Hz screen. */
const STEP_MS = 1000 / 60;

export type WeatherFrameStep = {
  accumulatedMs: number;
  frameElapsedMs: number;
  shouldDraw: boolean;
};

export function advanceWeatherFrameClock(
  accumulatedMs: number,
  elapsedMs: number,
  frameMs = WEATHER_TARGET_FRAME_MS,
): WeatherFrameStep {
  const nextAccumulated = accumulatedMs + Math.min(100, Math.max(0, elapsedMs));
  if (nextAccumulated < frameMs) {
    return { accumulatedMs: nextAccumulated, frameElapsedMs: 0, shouldDraw: false };
  }

  // The time carried over belongs to the next drawing. Counting it in both would speed the weather up, and by a
  // different amount at each rate.
  const carriedMs = nextAccumulated % frameMs;
  return { accumulatedMs: carriedMs, frameElapsedMs: nextAccumulated - carriedMs, shouldDraw: true };
}

/**
 * How many steps the weather moves for one drawing, so that it falls as fast at either rate. After a stall it moves by
 * one and a half drawings at most, or everything would jump.
 */
export function weatherFrameSteps(elapsedMs: number, frameMs: number): number {
  return Math.min((1.5 * frameMs) / STEP_MS, Math.max(0.5, elapsedMs / STEP_MS));
}
