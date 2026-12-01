// The weather layer keeps one canvas and one worker while it shows, and steps itself down on a slow
// device instead of taking the page with it (phone panel p8-01: WebKit died with snow over a Game scene).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  resolveWeatherRenderConfig,
  STOCK_WEATHER_LOOK,
  weatherCanvasScaleCap,
  weatherPopulation,
} from "../../packages/client/src/lib/weather-renderer.js";
import {
  createWeatherJankMeter,
  degradeWeatherConfig,
  getWeatherDegradeLevel,
  raiseWeatherDegrade,
  rereadWeatherDegradeForTest,
  resetWeatherDegrade,
  WEATHER_HANG_MS,
  WEATHER_JANK_GRACE_MS,
  WEATHER_LONG_FRAMES_PER_WINDOW,
} from "../../packages/client/src/lib/weather-safety.js";

// ── Step-down levels ──
const snow = resolveWeatherRenderConfig("heavy snow", "Day 1, 21:00");
assert.equal(degradeWeatherConfig(snow, 0), snow, "level 0 is the full weather");
const half = degradeWeatherConfig(snow, 1);
assert.equal(half.count, Math.round(snow.count / 2), "level 1 halves the particles");
assert.ok(weatherCanvasScaleCap(half, STOCK_WEATHER_LOOK) <= 0.75, "level 1 lowers the canvas resolution");
const quarter = degradeWeatherConfig(snow, 2);
assert.equal(quarter.count, Math.round(snow.count / 4), "level 2 keeps a quarter");
assert.equal(quarter.addFireflies, false);
assert.ok(quarter.frameMs && quarter.frameMs > 1000 / 30, "level 2 draws fewer frames");
assert.ok(
  degradeWeatherConfig(snow, 3).count > 0,
  "the last level keeps the weather (a still frame), never removes it",
);
const fog = resolveWeatherRenderConfig("fog", "noon");
assert.equal(weatherCanvasScaleCap(degradeWeatherConfig(fog, 1), STOCK_WEATHER_LOOK), 0.35, "a lower own cap wins");

resetWeatherDegrade();
assert.equal(getWeatherDegradeLevel(), 0);
assert.equal(raiseWeatherDegrade(), 1);
assert.equal(raiseWeatherDegrade(), 2);
assert.equal(raiseWeatherDegrade(), 3);
assert.equal(raiseWeatherDegrade(), 3, "stops at a still frame");
resetWeatherDegrade();

// ── Touch devices start one step down (owner decision, Dec 1) ──
{
  const kept = new Map<string, string>();
  const stub = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
  Object.assign(globalThis, {
    localStorage: stub,
    matchMedia: (query: string) => ({ matches: query === "(pointer: coarse)" }),
  });
  rereadWeatherDegradeForTest();
  assert.equal(getWeatherDegradeLevel(), 1, "a phone or tablet with no level kept starts at half the particles");
  assert.equal(raiseWeatherDegrade(), 2, "the automatic step-down still works from there");
  resetWeatherDegrade();
  rereadWeatherDegradeForTest();
  assert.equal(getWeatherDegradeLevel(), 0, "a level put back to full is kept on a touch device too");
  kept.clear();
  Object.assign(globalThis, { matchMedia: () => ({ matches: false }) });
  rereadWeatherDegradeForTest();
  assert.equal(getWeatherDegradeLevel(), 0, "a desktop starts at full weather");
  Reflect.deleteProperty(globalThis, "localStorage");
  Reflect.deleteProperty(globalThis, "matchMedia");
  rereadWeatherDegradeForTest();
  resetWeatherDegrade();
}

// ── Long-frame meter ──
{
  const meter = createWeatherJankMeter();
  // Mounting costs are not judged.
  assert.equal(meter.frame(WEATHER_JANK_GRACE_MS - 1), false);
  for (let i = 0; i < 600; i += 1) assert.equal(meter.frame(16.7), false, "a smooth page never steps down");
  for (let i = 0; i < WEATHER_LONG_FRAMES_PER_WINDOW / 2; i += 1) meter.frame(80);
  for (let i = 0; i < 300; i += 1) meter.frame(16.7);
  for (let i = 0; i < WEATHER_LONG_FRAMES_PER_WINDOW / 2; i += 1)
    assert.equal(meter.frame(80), false, "a few long frames in separate windows are not counted together");
  let stepped = false;
  for (let i = 0; i < WEATHER_LONG_FRAMES_PER_WINDOW * 2 && !stepped; i += 1) stepped = meter.frame(80);
  assert.ok(stepped, "a window of long frames steps down");
  meter.reset();
  meter.frame(WEATHER_JANK_GRACE_MS + 1);
  assert.equal(meter.frame(WEATHER_HANG_MS), true, "one hang steps down on its own");
}

// ── Worker: an update keeps the canvas and its particles ──
let drawCalls = 0;
const context = new Proxy({} as Record<string, unknown>, {
  get(target, key: string) {
    if (key in target) return target[key];
    return () => {
      drawCalls += 1;
      if (key.startsWith("create")) return { addColorStop() {} };
    };
  },
});
let sizeWrites = 0;
const canvas = {
  _w: 0,
  _h: 0,
  get width() {
    return this._w;
  },
  set width(value: number) {
    sizeWrites += 1;
    this._w = value;
  },
  get height() {
    return this._h;
  },
  set height(value: number) {
    this._h = value;
  },
  getContext: () => context,
};
const posted: Array<{ type?: string }> = [];
const worker = {
  postMessage: (message: { type?: string }) => posted.push(message),
  onmessage: null as ((event: { data: unknown }) => void) | null,
};
Object.assign(globalThis, { self: worker });
await import("../../packages/client/src/workers/weather-effects.worker.js");
const send = (data: unknown) => worker.onmessage?.({ data });
try {
  send({ type: "init", canvas, config: snow, showCelestial: false, width: 390, height: 844, scale: 1 });
  send({ type: "visibility", hidden: true });
  const writesAfterInit = sizeWrites;
  drawCalls = 0;
  // The game clock moved on: same weather, new hour.
  send({
    type: "update",
    config: resolveWeatherRenderConfig("heavy snow", "Day 1, 22:30"),
    showCelestial: false,
    scale: 1,
  });
  assert.equal(sizeWrites, writesAfterInit, "a new hour does not resize (and so clear) the canvas");
  assert.ok(drawCalls > 0, "the update is drawn at once, even while paused");
  // A step down: fewer particles at a lower resolution, on the same canvas.
  send({ type: "update", config: degradeWeatherConfig(snow, 2), showCelestial: false, scale: 0.5 });
  assert.equal(canvas.width, Math.round(390 * 0.5), "the step-down scale reaches the same canvas");
  assert.equal(
    weatherPopulation(degradeWeatherConfig(snow, 2), STOCK_WEATHER_LOOK)[0]?.[1],
    Math.round(snow.count / 4),
  );
  assert.ok(!posted.some((message) => message.type === "render-error"), "updates never fail the worker");
} finally {
  send({ type: "visibility", hidden: true });
}

// ── Component: the canvas key no longer carries the weather, the clock or the look ──
const component = readFileSync(
  new URL("../../packages/client/src/components/chat/WeatherEffects.tsx", import.meta.url),
  "utf8",
);
const key = component.match(/key=\{([^}]*)\}/)?.[1] ?? "";
assert.ok(key, "the canvas has a key");
for (const word of ["timeOfDay", "weather", "shelter", "lookVersion"])
  assert.ok(!key.includes(word), `the canvas key leaves out ${word}`);
assert.match(component, /\}, \[shouldRender, useWorker\]\);/, "the worker lives as long as the weather shows");
assert.match(component, /type: "update"/, "changes go to the running worker");

console.log("weather effects one canvas regression passed");
