import { WEATHER_TARGET_FRAME_MS, weatherFrameSteps } from "../lib/weather-frame-clock";
import {
  createWeatherParticle,
  drawWeatherCelestial,
  createWeatherBolt,
  drawWeatherBolt,
  drawWeatherLightning,
  drawWeatherParticle,
  drawWeatherTint,
  populateWeatherParticles,
  STOCK_WEATHER_LOOK,
  weatherPopulation,
  weatherPictureMoves,
  type WeatherBolt,
  type WeatherLook,
  type WeatherParticle,
  type WeatherRenderConfig,
} from "../lib/weather-renderer";

type InitMessage = {
  type: "init";
  canvas: OffscreenCanvas;
  config: WeatherRenderConfig;
  /** The theme's weather look (lib/theme-weather.ts); stock when left out. */
  look?: WeatherLook;
  showCelestial: boolean;
  width: number;
  height: number;
  scale: number;
};

type ResizeMessage = Pick<InitMessage, "width" | "height" | "scale"> & { type: "resize" };
type VisibilityMessage = { type: "visibility"; hidden: boolean };
/**
 * New weather, time of day or theme look for the same canvas. The canvas and this worker live as long
 * as the weather layer: a canvas handed to a worker can't be handed over again, and making a new canvas
 * and worker for each change of the game clock is what took WebKit down on a phone (p8-01).
 */
type UpdateMessage = Pick<InitMessage, "config" | "look" | "showCelestial" | "scale"> & { type: "update" };
/** The pace while a model on this device writes and needs the graphics chip more. */
type RateMessage = { type: "rate"; frameMs: number };
type WeatherWorkerMessage = InitMessage | ResizeMessage | VisibilityMessage | UpdateMessage | RateMessage;

let canvas: OffscreenCanvas | null = null;
let context: OffscreenCanvasRenderingContext2D | null = null;
let config: WeatherRenderConfig | null = null;
let look: WeatherLook = STOCK_WEATHER_LOOK;
let showCelestial = true;
let width = 1;
let height = 1;
let scale = 1;
let particles: WeatherParticle[] = [];
let hidden = false;
let rateMs = WEATHER_TARGET_FRAME_MS;
let timer: ReturnType<typeof setTimeout> | null = null;
let previousTime = 0;
let frameCount = 0;
let lightningAlpha = 0;
let bolt: WeatherBolt | null = null;
let nextLightning = Infinity;
let populationKey = "";
/** Draw time of recent frames, to tell the page when this device can't keep up. */
let slowDrawMs = 0;
let measuredFrames = 0;
const SLOW_SAMPLE_FRAMES = 30;
/** Average draw time that counts as too slow for a 30 fps layer. */
const SLOW_DRAW_MS = 12;

/** The slower of the two: a stepped-down weather has its own pace too. */
function frameMsNow() {
  return Math.max(rateMs, config?.frameMs ?? 0);
}

function populationKeyOf(nextConfig: WeatherRenderConfig, nextLook: WeatherLook) {
  return JSON.stringify(weatherPopulation(nextConfig, nextLook));
}

function populateParticles() {
  if (!config) return;
  particles = populateWeatherParticles(config, look, width, height);
  populationKey = populationKeyOf(config, look);
}

function resizeSurface(nextWidth: number, nextHeight: number, nextScale: number) {
  if (!canvas || !context) return;
  width = Math.max(1, nextWidth);
  height = Math.max(1, nextHeight);
  scale = Math.max(0.1, nextScale);
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  context.setTransform(scale, 0, 0, scale, 0, 0);
  // Pixel style: the canvas is smaller than the screen and scaled up crisp by CSS.
  context.imageSmoothingEnabled = look.pixel <= 1;
}

function drawFrame(now: number, advanceSimulation = true) {
  // The scheduler guards suspension. Explicit init/resize draws must still
  // restore the bitmap after a canvas-size change clears it (#5814).
  if (!context || !config) {
    previousTime = now;
    return;
  }

  const elapsed = previousTime === 0 ? frameMsNow() : Math.min(100, now - previousTime);
  previousTime = now;
  const frameScale = advanceSimulation ? weatherFrameSteps(elapsed, frameMsNow()) : 0;
  frameCount += frameScale;
  context.clearRect(0, 0, width, height);

  drawWeatherTint(context, config, look, width, height);

  if (config.lightning) {
    if (frameCount >= nextLightning) {
      lightningAlpha = 0.45 + Math.random() * 0.15;
      bolt = look.bolt > 0 ? createWeatherBolt(width, height) : null;
      nextLightning = frameCount + 400 + Math.random() * 800;
    }
    if (lightningAlpha > 0) {
      drawWeatherLightning(context, look, lightningAlpha, width, height);
      drawWeatherBolt(context, bolt, look, lightningAlpha);
      lightningAlpha *= Math.pow(0.88, frameScale);
      if (lightningAlpha < 0.01) lightningAlpha = 0;
    }
  }

  if (showCelestial) drawWeatherCelestial(context, config, look, width, height, frameCount);

  for (let index = particles.length - 1; index >= 0; index -= 1) {
    const particle = particles[index]!;
    particle.life += frameScale;
    particle.x += particle.vx * frameScale;
    particle.y += particle.vy * frameScale;
    if (["snow", "leaf", "petal", "ash"].includes(particle.type)) {
      particle.wobble += 0.02 * frameScale;
      particle.x += Math.sin(particle.wobble) * 0.5 * frameScale;
    } else if (particle.type === "ember") {
      particle.wobble += 0.04 * frameScale;
      particle.x += Math.sin(particle.wobble) * 0.6 * frameScale;
    } else if (particle.type === "firefly") {
      particle.wobble += 0.03 * frameScale;
      particle.x += Math.sin(particle.wobble) * 0.8 * frameScale;
      particle.y += Math.cos(particle.wobble * 0.7) * 0.4 * frameScale;
    }
    drawWeatherParticle(context, particle, look);
    const outside = particle.y > height + 20 || particle.y < -20 || particle.x > width + 20 || particle.x < -20;
    if (outside || particle.life > particle.maxLife) {
      particles[index] = createWeatherParticle(particle.type, width, height, true, look);
    }
  }
}

function scheduleFrame() {
  if (hidden || timer !== null) return;
  timer = setTimeout(() => {
    timer = null;
    if (hidden) return;
    try {
      const started = performance.now();
      drawFrame(started);
      slowDrawMs += performance.now() - started;
      measuredFrames += 1;
      if (measuredFrames >= SLOW_SAMPLE_FRAMES) {
        if (slowDrawMs / measuredFrames > SLOW_DRAW_MS) self.postMessage({ type: "slow" });
        slowDrawMs = 0;
        measuredFrames = 0;
      }
      scheduleNextFrame();
    } catch {
      timer = null;
      self.postMessage({ type: "render-error" });
    }
  }, frameMsNow());
}

/** A picture that does not move is not drawn again until it is resized, changes or comes back from a pause. */
function scheduleNextFrame() {
  if (config && weatherPictureMoves(config, showCelestial)) scheduleFrame();
}

/** Weather that stands still keeps its last drawing, which must not be the white of a flash. */
function endFlash() {
  if (lightningAlpha === 0) return;
  lightningAlpha = 0;
  drawFrame(performance.now(), false);
}

function setSuspended(suspended: boolean) {
  if (suspended === hidden) return;
  hidden = suspended;
  previousTime = performance.now();
  if (hidden) {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    endFlash();
    return;
  }
  scheduleFrame();
}

self.onmessage = (event: MessageEvent<WeatherWorkerMessage>) => {
  const message = event.data;
  if (message.type === "init") {
    canvas = message.canvas;
    context = canvas.getContext("2d");
    // A restart of the browser's graphics process empties the canvas, and weather that stands still has no next frame.
    canvas.oncontextrestored = () => {
      resizeSurface(width, height, scale);
      drawFrame(performance.now(), false);
    };
    config = message.config;
    look = message.look ?? STOCK_WEATHER_LOOK;
    showCelestial = message.showCelestial;
    nextLightning = config.lightning ? 200 + Math.random() * 400 : Infinity;
    resizeSurface(message.width, message.height, message.scale);
    populateParticles();
    drawFrame(performance.now());
    scheduleNextFrame();
  } else if (message.type === "update") {
    const nextLook = message.look ?? STOCK_WEATHER_LOOK;
    const repopulate = look !== nextLook || populationKeyOf(message.config, nextLook) !== populationKey;
    const hadLightning = config?.lightning === true;
    config = message.config;
    look = nextLook;
    showCelestial = message.showCelestial;
    if (!config.lightning) {
      lightningAlpha = 0;
      nextLightning = Infinity;
    } else if (!hadLightning) nextLightning = frameCount + 200 + Math.random() * 400;
    // Same size: setting it again would only clear the bitmap. A new look may change smoothing.
    if (canvas && message.scale !== scale) resizeSurface(width, height, message.scale);
    else if (context) context.imageSmoothingEnabled = look.pixel <= 1;
    if (repopulate) populateParticles();
    slowDrawMs = 0;
    measuredFrames = 0;
    drawFrame(performance.now(), false);
    // The weather before may have been a still picture, which has no next frame.
    scheduleNextFrame();
  } else if (message.type === "resize") {
    resizeSurface(message.width, message.height, message.scale);
    // Resizing a canvas clears it. Repaint in the same worker task so the
    // browser never presents a blank weather layer between sidebar layouts.
    drawFrame(performance.now(), false);
  } else if (message.type === "rate") {
    rateMs = message.frameMs;
  } else {
    setSuspended(message.hidden);
  }
};

self.postMessage({ type: "ready" });
