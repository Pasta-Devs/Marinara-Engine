export const WEATHER_TARGET_FRAME_MS = 1000 / 30;

export type WeatherFrameStep = {
  accumulatedMs: number;
  frameElapsedMs: number;
  shouldDraw: boolean;
};

/** `targetFrameMs`: a slower pace for a stepped-down weather (`frameMs` in its render config). */
export function advanceWeatherFrameClock(
  accumulatedMs: number,
  elapsedMs: number,
  targetFrameMs: number = WEATHER_TARGET_FRAME_MS,
): WeatherFrameStep {
  const target = Math.max(WEATHER_TARGET_FRAME_MS, targetFrameMs);
  const nextAccumulated = accumulatedMs + Math.min(100, Math.max(0, elapsedMs));
  if (nextAccumulated < target) {
    return { accumulatedMs: nextAccumulated, frameElapsedMs: 0, shouldDraw: false };
  }

  return {
    accumulatedMs: nextAccumulated % target,
    frameElapsedMs: nextAccumulated,
    shouldDraw: true,
  };
}
