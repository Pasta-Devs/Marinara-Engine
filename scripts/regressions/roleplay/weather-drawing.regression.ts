// The weather over a Roleplay or Game scene is drawn only as often as somebody can see it change (#11698): a picture
// that does not move once, moving weather 30 times a second, 15 while a model on this device writes, and never while it
// is suspended. The rain falls as fast at either rate. The worker runs here with a stand-in page, canvas and clock.
import assert from "node:assert/strict";
import { runNamedCases } from "../fixtures/named-cases.ts";
import {
  advanceWeatherFrameClock,
  WEATHER_SLOW_FRAME_MS,
  WEATHER_TARGET_FRAME_MS,
  weatherFrameSteps,
} from "../../../packages/client/src/lib/weather-frame-clock.js";
import {
  paintedWeatherRenderConfig,
  resolveWeatherRenderConfig as resolve,
  shelterWeatherRenderConfig,
  stillPaintedSky,
  weatherPictureMoves,
  type WeatherRenderConfig,
} from "../../../packages/client/src/lib/weather-renderer.js";

const indoorRain = shelterWeatherRenderConfig(resolve("rain", "night"), "indoors");

/** A worker of its own, on a clock that stands still between two calls of `run`. */
async function startWorker(name: string) {
  let now = 1_000;
  let nextId = 1;
  let draws = 0;
  let flash = false;
  let rain: { x: number; y: number }[] = [];
  const timers = new Map<number, { at: number; run: () => void }>();
  const page = {
    postMessage() {},
    onmessage: null as ((event: { data: unknown }) => void) | null,
  };
  const context = new Proxy({} as Record<string, unknown>, {
    get: (target, key: string) => {
      if (key in target) return target[key];
      if (key === "clearRect") {
        return () => {
          draws += 1;
          flash = false;
        };
      }
      if (key === "fillRect") return () => void (flash ||= String(target.fillStyle).startsWith("rgba(220,230,255,"));
      // A drop of rain is one line, and it starts where the drop is.
      if (key === "moveTo") return (x: number, y: number) => void rain.push({ x, y });
      if (key.startsWith("create")) return () => ({ addColorStop() {} });
      return () => {};
    },
  });
  // Everything the worker does is synchronous, so the stand-ins are only there while it runs.
  const inWorker = (work: () => void) => {
    const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, random: Math.random };
    const realNow = Object.getOwnPropertyDescriptor(performance, "now");
    Object.assign(globalThis, {
      setTimeout: (run: () => void, ms: number) => {
        timers.set(nextId, { at: now + ms, run });
        return nextId++;
      },
      clearTimeout: (id: number) => timers.delete(id),
    });
    Object.defineProperty(performance, "now", { configurable: true, value: () => now });
    // Every drop starts at the same place with the same speed.
    Math.random = () => 0.5;
    try {
      work();
    } finally {
      Object.assign(globalThis, { setTimeout: real.setTimeout, clearTimeout: real.clearTimeout });
      Math.random = real.random;
      if (realNow) Object.defineProperty(performance, "now", realNow);
      else Reflect.deleteProperty(performance, "now");
    }
  };
  Object.assign(globalThis, { self: page });
  await import(`../../../packages/client/src/workers/weather-effects.worker.js?${name}`);

  const canvas = { width: 0, height: 0, getContext: () => context, oncontextrestored: null as (() => void) | null };
  const send = (data: unknown) => inWorker(() => page.onmessage?.({ data }));
  /** Lets the clock run, and counts the drawings of that time. */
  const run = (ms: number) => {
    const before = draws;
    const end = now + ms;
    for (;;) {
      const [id, timer] = [...timers].sort(([, a], [, b]) => a.at - b.at)[0] ?? [];
      if (id === undefined || !timer || timer.at > end) break;
      timers.delete(id);
      now = timer.at;
      inWorker(timer.run);
    }
    now = end;
    return draws - before;
  };
  return {
    send,
    /** Starts as WeatherEffects.tsx does: the canvas, and then whether it may draw. */
    show: (config: WeatherRenderConfig, showCelestial = true) => {
      // Tall enough that no drop reaches the ground and starts again while a case watches it.
      send({ type: "init", canvas, config, showCelestial, width: 1280, height: 20_000, scale: 1 });
      send({ type: "visibility", hidden: false });
    },
    run,
    draws: () => draws,
    /** Whether the last drawing, the one on screen, is lit by lightning. */
    flashes: () => flash,
    restartGraphics: () => inWorker(() => canvas.oncontextrestored?.()),
    /** How fast a drop falls during this time, in pixels a second. */
    fallSpeed: (ms: number) => {
      const seen: { at: number; y: number }[] = [];
      for (const end = now + ms; now < end;) {
        rain = [];
        if (run(1) > 0) seen.push({ at: now, y: rain[0]!.y });
      }
      const [first, last] = [seen[0]!, seen.at(-1)!];
      return ((last.y - first.y) / (last.at - first.at)) * 1_000;
    },
  };
}

await runNamedCases([
  {
    name: "a picture moves when something in it changes from one drawing to the next",
    run: () => {
      const still: [string, WeatherRenderConfig, boolean][] = [
        ["indoors in the rain, at night", indoorRain, true],
        ["indoors at dusk", shelterWeatherRenderConfig(resolve(null, "dusk"), "indoors"), true],
        ["a painted clear day", paintedWeatherRenderConfig(resolve("clear", "14:00"), "outdoors"), true],
        ["a painted fog at noon", paintedWeatherRenderConfig(resolve("fog", "noon"), "outdoors"), true],
        ["a painted room whose windows show an aurora", stillPaintedSky(resolve("aurora", "night")), true],
        ["a sun that is not drawn, as in Game", resolve(null, "noon"), false],
        ["a sun without rays", { ...resolve(null, "noon"), sunRays: false }, true],
        ["the moon alone", { ...resolve(null, "night"), addStars: false, addFireflies: false }, true],
      ];
      const moving: [string, WeatherRenderConfig, boolean][] = [
        ["rain", resolve("rain", "noon"), true],
        ["painted rain outdoors", paintedWeatherRenderConfig(resolve("rain", "noon"), "outdoors"), true],
        ["fireflies at dusk", resolve(null, "dusk"), false],
        ["stars", { ...resolve(null, "night"), addFireflies: false }, false],
        [
          "a thunderstorm seen from indoors",
          shelterWeatherRenderConfig(resolve("thunderstorm", "noon"), "indoors"),
          true,
        ],
        ["a sun with rays", resolve(null, "noon"), true],
      ];
      for (const [what, config, celestial] of still) assert.equal(weatherPictureMoves(config, celestial), false, what);
      for (const [what, config, celestial] of moving) assert.equal(weatherPictureMoves(config, celestial), true, what);
    },
  },
  {
    name: "a still picture is drawn once, and again only when the canvas may have lost it",
    run: async () => {
      const worker = await startWorker("still");
      worker.show(indoorRain);
      worker.run(5_000);
      assert.equal(worker.draws(), 1, "once in five seconds");
      worker.send({ type: "resize", width: 390, height: 844, scale: 1 });
      worker.run(5_000);
      assert.equal(worker.draws(), 2, "once more for the new size, which cleared the canvas");
      worker.send({ type: "visibility", hidden: true });
      assert.equal(worker.run(5_000), 0, "not while it is suspended");
      worker.send({ type: "resize", width: 844, height: 390, scale: 1 });
      worker.run(5_000);
      assert.equal(worker.draws(), 3, "a new size is drawn while it is suspended too");
      worker.send({ type: "visibility", hidden: false });
      assert.equal(worker.run(5_000), 1, "once when it comes back");
      worker.restartGraphics();
      worker.run(5_000);
      assert.equal(worker.draws(), 5, "once more when the browser's graphics process restarted and emptied the canvas");
    },
  },
  {
    name: "rain is drawn half as often while a model on this device writes, and falls as fast",
    run: async () => {
      const worker = await startWorker("rain");
      worker.show(resolve("rain", "noon"));
      const usual = worker.run(1_000);
      assert.ok(Math.abs(usual - 30) <= 1, `about 30 drawings a second, not ${usual}`);
      worker.send({ type: "rate", frameMs: WEATHER_SLOW_FRAME_MS });
      worker.run(100);
      const slow = worker.run(1_000);
      assert.ok(Math.abs(slow - 15) <= 1, `about 15 drawings a second, not ${slow}`);
      worker.send({ type: "visibility", hidden: true });
      assert.equal(worker.run(1_000), 0, "none while it is suspended");
      worker.send({ type: "visibility", hidden: false });
      worker.send({ type: "rate", frameMs: WEATHER_TARGET_FRAME_MS });
      worker.run(100);
      assert.ok(Math.abs(worker.run(1_000) - 30) <= 1, "back at 30 once the model is done");

      const speeds = [];
      for (const frameMs of [WEATHER_TARGET_FRAME_MS, WEATHER_SLOW_FRAME_MS]) {
        const watched = await startWorker(`fall-${Math.round(frameMs)}`);
        watched.send({ type: "rate", frameMs });
        watched.show(resolve("rain", "noon"));
        speeds.push(watched.fallSpeed(2_000));
      }
      assert.ok(speeds[0]! > 100, "the drops fall");
      assert.ok(Math.abs(speeds[1]! / speeds[0]! - 1) < 0.02, `as far in the same time: ${speeds.join(" and ")} px/s`);
    },
  },
  {
    name: "a thunderstorm that stops in the middle of a flash does not leave the scene white",
    run: async () => {
      const worker = await startWorker("flash");
      worker.show(resolve("thunderstorm", "noon"));
      for (let waited = 0; !worker.flashes() && waited < 60_000; waited += 40) worker.run(40);
      assert.ok(worker.flashes(), "lightning strikes within a minute");
      worker.send({ type: "visibility", hidden: true });
      assert.equal(worker.flashes(), false, "the drawing that stays has no flash");
      assert.equal(worker.run(5_000), 0, "and nothing is drawn after it");
    },
  },
  {
    // Chromium's 60 Hz callbacks come 16.6 or 16.7 ms apart, so a drawing is due now after two of them, now after three.
    name: "the clock for browsers without the worker counts every millisecond once, at either rate",
    run: () => {
      for (const [frameMs, perSecond] of [
        [WEATHER_TARGET_FRAME_MS, 30],
        [WEATHER_SLOW_FRAME_MS, 15],
      ] as const) {
        let accumulatedMs = 0;
        let elapsedMs = 0;
        let steps = 0;
        let draws = 0;
        for (let callback = 0; elapsedMs < 10_000; callback += 1) {
          const sinceLast = callback % 3 === 0 ? 16.6 : 16.7;
          elapsedMs += sinceLast;
          const step = advanceWeatherFrameClock(accumulatedMs, sinceLast, frameMs);
          accumulatedMs = step.accumulatedMs;
          if (!step.shouldDraw) continue;
          draws += 1;
          steps += weatherFrameSteps(step.frameElapsedMs, frameMs);
        }
        assert.ok(Math.abs(draws / 10 - perSecond) <= 1, `${draws / 10} drawings a second, not ${perSecond}`);
        assert.ok(Math.abs(steps / 600 - 1) < 0.02, `ten seconds of 60 steps, not ${steps} at ${perSecond} a second`);
      }
      assert.equal(
        weatherFrameSteps(5_000, WEATHER_TARGET_FRAME_MS),
        3,
        "a stall at 30 a second is the old three steps",
      );
    },
  },
]);
