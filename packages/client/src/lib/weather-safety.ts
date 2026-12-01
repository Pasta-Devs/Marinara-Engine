// ──────────────────────────────────────────────
// Weather effects: automatic step-down on slow devices
//
// The ambient weather is a canvas drawn every frame. On a slow or software-rendered device (seen in
// WebKit on a phone: taps of 4-5 s and a page crash with snow over a Game scene) it steps itself down
// instead of taking the page with it: fewer particles and a smaller canvas first, then a still frame.
// The effect is never removed: Reduced ambient effects stays the player's own switch.
//
// The level is shared by every weather layer and kept on this device for a day. A tab that died
// while the weather was animating (its "running" mark is still there when it reloads) starts one
// level lower. A phone or tablet with no level kept starts one step down (owner decision, Dec 1):
// touch devices are where the full effect hurt, and the meter below still steps it further.
// ──────────────────────────────────────────────
import { isTouchDevice } from "./touch-device";
import type { WeatherRenderConfig } from "./weather-renderer";

/** 0 = full, 1 = half the particles, 2 = a quarter at half resolution and 20 fps, 3 = a still frame. */
export type WeatherDegradeLevel = 0 | 1 | 2 | 3;
export const WEATHER_DEGRADE_MAX: WeatherDegradeLevel = 3;

const LEVEL_KEY = "marinara-weather-degrade";
const RUNNING_KEY = "marinara-weather-running";
const LEVEL_HOLD_MS = 24 * 60 * 60 * 1000;

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * The "running" mark lives in this tab's session storage: another tab, or a second load while this one still runs,
 * never reads it as a crash, and one tab closing never clears another's. A tab that crashes and reloads keeps it.
 */
function tabStorage(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function clampLevel(value: unknown): WeatherDegradeLevel {
  const level = typeof value === "number" && Number.isFinite(value) ? Math.round(value) : 0;
  return Math.max(0, Math.min(WEATHER_DEGRADE_MAX, level)) as WeatherDegradeLevel;
}

function storeLevel(level: WeatherDegradeLevel) {
  try {
    const store = storage();
    if (!store) return;
    // A touch device starts one step down when nothing is kept, so its way back to full is kept too.
    if (level === 0 && !touchDevice()) store.removeItem(LEVEL_KEY);
    else store.setItem(LEVEL_KEY, JSON.stringify({ level, at: Date.now() }));
  } catch {
    /* private mode or full storage: the level lasts this page only */
  }
}

/** Phones and tablets: the flag main.tsx sets, or a coarse pointer when it isn't set (yet). */
function touchDevice(): boolean {
  try {
    return isTouchDevice() || (typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches);
  } catch {
    return false;
  }
}

/** The level a touch device starts at when this device has no level kept. */
export const WEATHER_TOUCH_START_LEVEL: WeatherDegradeLevel = 1;

function readStartLevel(): WeatherDegradeLevel {
  let level: WeatherDegradeLevel = touchDevice() ? WEATHER_TOUCH_START_LEVEL : 0;
  try {
    const store = storage();
    if (!store) return level;
    const saved = JSON.parse(store.getItem(LEVEL_KEY) ?? "null") as { level?: unknown; at?: unknown } | null;
    if (saved && typeof saved.at === "number" && Date.now() - saved.at < LEVEL_HOLD_MS) level = clampLevel(saved.level);
    // The page went away while the weather was animating and never said goodbye: likely a crash.
    const tab = tabStorage();
    if (tab?.getItem(RUNNING_KEY)) {
      tab.removeItem(RUNNING_KEY);
      level = clampLevel(level + 1);
      storeLevel(level);
    }
  } catch {
    return level;
  }
  return level;
}

// Read on first use, not at import: main.tsx marks a touch device after the modules load.
let startLevel: WeatherDegradeLevel | null = null;
const listeners = new Set<() => void>();

function level(): WeatherDegradeLevel {
  if (startLevel === null) startLevel = readStartLevel();
  return startLevel;
}

export function getWeatherDegradeLevel(): WeatherDegradeLevel {
  return level();
}

export function subscribeWeatherDegrade(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** One step down (frames ran long). Returns the new level. */
export function raiseWeatherDegrade(): WeatherDegradeLevel {
  const current = level();
  if (current >= WEATHER_DEGRADE_MAX) return current;
  startLevel = clampLevel(current + 1);
  storeLevel(startLevel);
  listeners.forEach((listener) => listener());
  return startLevel;
}

/** Test hook and the way back to full effects. */
export function resetWeatherDegrade() {
  startLevel = 0;
  storeLevel(0);
  listeners.forEach((listener) => listener());
}

/** Test hook: forget the level read at start, so the next use reads it again (device, storage). */
export function rereadWeatherDegradeForTest() {
  startLevel = null;
}

let runningLayers = 0;
function writeRunningMark() {
  try {
    const store = tabStorage();
    if (!store) return;
    if (runningLayers > 0) store.setItem(RUNNING_KEY, "1");
    else store.removeItem(RUNNING_KEY);
  } catch {
    /* ignore */
  }
}
if (typeof window !== "undefined") {
  // A normal close or reload is not a crash.
  window.addEventListener("pagehide", () => {
    try {
      tabStorage()?.removeItem(RUNNING_KEY);
    } catch {
      /* ignore */
    }
  });
}

/** Marks a weather layer as animating on screen (true) or stopped (false); see the crash note above. */
export function markWeatherAnimating(animating: boolean) {
  runningLayers = Math.max(0, runningLayers + (animating ? 1 : -1));
  writeRunningMark();
}

/** The render config at a step-down level: fewer particles and a lower canvas resolution. */
export function degradeWeatherConfig(config: WeatherRenderConfig, level: WeatherDegradeLevel): WeatherRenderConfig {
  if (level <= 0) return config;
  const share = level === 1 ? 0.5 : 0.25;
  const count = config.count > 0 ? Math.max(1, Math.round(config.count * share)) : 0;
  return {
    ...config,
    count,
    addFireflies: level === 1 ? config.addFireflies : false,
    scaleCap: Math.min(config.scaleCap ?? Infinity, level === 1 ? 0.75 : 0.5),
    ...(level >= 2 ? { frameMs: 1000 / 20 } : {}),
  };
}

// ── Long-frame meter ──
// Fed the gap between animation frames on the main thread. A handful of long frames in a row is
// normal (a chat loading, a panel opening); a whole window of them, or one hang, is not.

export const WEATHER_JANK_WINDOW_MS = 4000;
/** A frame this long counts as long (under ~20 fps). */
export const WEATHER_LONG_FRAME_MS = 50;
/** This many long frames in one window step the weather down. */
export const WEATHER_LONG_FRAMES_PER_WINDOW = 12;
/** One gap this long (the page froze) steps it down on its own. */
export const WEATHER_HANG_MS = 1500;
/** Frames right after the weather starts or resumes are not judged (mounting costs). */
export const WEATHER_JANK_GRACE_MS = 1500;

export interface WeatherJankMeter {
  /** Feeds one frame gap; true when the weather should step down. */
  frame(gapMs: number): boolean;
  reset(): void;
}

export function createWeatherJankMeter(): WeatherJankMeter {
  let graceLeft = WEATHER_JANK_GRACE_MS;
  let windowElapsed = 0;
  let longFrames = 0;
  const reset = () => {
    graceLeft = WEATHER_JANK_GRACE_MS;
    windowElapsed = 0;
    longFrames = 0;
  };
  return {
    reset,
    frame(gapMs) {
      if (!(gapMs > 0)) return false;
      if (graceLeft > 0) {
        graceLeft -= gapMs;
        return false;
      }
      if (gapMs >= WEATHER_HANG_MS) {
        reset();
        return true;
      }
      windowElapsed += gapMs;
      if (gapMs >= WEATHER_LONG_FRAME_MS) longFrames += 1;
      if (longFrames >= WEATHER_LONG_FRAMES_PER_WINDOW) {
        reset();
        return true;
      }
      if (windowElapsed >= WEATHER_JANK_WINDOW_MS) {
        windowElapsed = 0;
        longFrames = 0;
      }
      return false;
    },
  };
}
