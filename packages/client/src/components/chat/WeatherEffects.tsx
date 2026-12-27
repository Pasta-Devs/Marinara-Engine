// Chat: Dynamic Weather Effects — ambient particles
// that change based on roleplay weather + time of day
// ──────────────────────────────────────────────
import { useEffect, useRef, useMemo, useState, useSyncExternalStore, type CSSProperties } from "react";
import {
  advanceWeatherFrameClock,
  WEATHER_SLOW_FRAME_MS,
  WEATHER_TARGET_FRAME_MS,
  weatherFrameSteps,
} from "../../lib/weather-frame-clock";
import { usePageActivity } from "../../hooks/use-page-activity";
import { useWindowInUse } from "../../hooks/use-scene-pause";
import { isOnDeviceModelWriting, useChatStore } from "../../stores/chat.store";
import { useReducedAmbientEffects } from "../../hooks/use-reduced-ambient-effects";
import { useSurfaceCovered } from "../../hooks/use-covered-surface-flag";
import { useThemeWeatherLook } from "../../hooks/use-theme-weather";
import { useUIStore } from "../../stores/ui.store";
import {
  createWeatherJankMeter,
  degradeWeatherConfig,
  getWeatherDegradeLevel,
  markWeatherAnimating,
  raiseWeatherDegrade,
  subscribeWeatherDegrade,
  WEATHER_DEGRADE_MAX,
} from "../../lib/weather-safety";
import type { SceneShelter } from "@marinara-engine/shared";
import {
  createWeatherParticle,
  drawWeatherCelestial,
  createWeatherBolt,
  drawWeatherBolt,
  drawWeatherLightning,
  drawWeatherParticle,
  drawWeatherTint,
  populateWeatherParticles,
  resolveWeatherRenderConfig,
  paintedSkyStill,
  paintedWeatherRenderConfig,
  stillPaintedSky,
  shelterWeatherRenderConfig,
  weatherCanvasScaleCap,
  weatherPictureMoves,
  type WeatherBolt,
  type WeatherLook,
  type WeatherParticle,
  type WeatherRenderConfig,
} from "../../lib/weather-renderer";

const MAX_CANVAS_DPR = 1;
const MAX_CANVAS_PIXELS = 1920 * 1080;
/** Until new weather shows: the worker starts, and then its particles fade in for a second. */
const FADE_IN_MS = 2_000;

function weatherCanvasScale(width: number, height: number, config: WeatherRenderConfig, look: WeatherLook) {
  const pixelBudgetScale = Math.sqrt(MAX_CANVAS_PIXELS / (width * height));
  return Math.min(window.devicePixelRatio || 1, MAX_CANVAS_DPR, pixelBudgetScale, weatherCanvasScaleCap(config, look));
}

/**
 * Steps the weather down while it animates and the page can't keep up: a main-thread frame meter
 * (lib/weather-safety.ts) watches the gaps between frames, which is where a slow or software-rendered
 * device shows the cost of compositing the canvas.
 */
function useWeatherJankGuard(active: boolean) {
  useEffect(() => {
    if (!active || typeof requestAnimationFrame === "undefined") return;
    const meter = createWeatherJankMeter();
    let frame = 0;
    let previous = 0;
    const onFrame = (now: number) => {
      if (document.hidden) {
        previous = 0;
        meter.reset();
      } else {
        if (previous !== 0 && meter.frame(now - previous)) raiseWeatherDegrade();
        previous = now;
      }
      frame = requestAnimationFrame(onFrame);
    };
    frame = requestAnimationFrame(onFrame);
    return () => cancelAnimationFrame(frame);
  }, [active]);
}

interface WeatherEffectsProps {
  weather?: string | null;
  timeOfDay?: string | null;
  showCelestial?: boolean;
  /** Freeze ambient rendering while local text generation needs the GPU. */
  paused?: boolean;
  /** "indoors": the weather stays outside (only its colour and lightning light come in). */
  shelter?: SceneShelter;
  /** The chat background is a weather version of this weather, so the picture already shows it. */
  paintedWeather?: boolean;
  /**
   * The chat background is a time of day version of this time (the night picture at night), so the
   * picture already has its sky and light: no tint, sun, moon or stars are drawn over it.
   */
  paintedTime?: boolean;
  /**
   * The window stencil of the painted background (an alpha PNG address on this server) and the
   * background's own zoom. With it, the weather is drawn in full but shows only through the glass.
   */
  windowMask?: { url: string; scale?: number } | null;
}

/** The stencil address once the picture has loaded, so a missing stencil never hides the weather. */
function useLoadedMask(url: string | null): string | null {
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    const img = new Image();
    img.onload = () => {
      if (alive) setLoaded(url);
    };
    img.onerror = () => {
      if (alive) setLoaded(null);
    };
    img.src = url;
    return () => {
      alive = false;
    };
  }, [url]);
  return url && loaded === url ? loaded : null;
}

// Main component

export function WeatherEffects({
  weather,
  timeOfDay,
  showCelestial = true,
  paused: pausedByCaller = false,
  shelter = "",
  paintedWeather = false,
  paintedTime = false,
  windowMask = null,
}: WeatherEffectsProps) {
  const reduceAmbientEffects = useReducedAmbientEffects();
  const degradeLevel = useSyncExternalStore(subscribeWeatherDegrade, getWeatherDegradeLevel, () => 0 as const);
  // The last step down keeps one still frame of the weather instead of animating it.
  const stillFrame = degradeLevel >= WEATHER_DEGRADE_MAX;
  const reducedPaintEffects = useUIStore((state) => state.roleplayReducedPaintEffects);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Phone battery: no frames while a panel, an editor or Mari covers the chat (not only when the tab is hidden).
  const covered = useSurfaceCovered(canvasRef, !reduceAmbientEffects);
  const themeLook = useThemeWeatherLook(!reduceAmbientEffects);
  // A painted weather version counts as indoors unless the scene is known to be outdoors.
  const indoors = shelter === "indoors" || (paintedWeather && shelter !== "outdoors");
  // Behind the glass: the painted room has a window stencil, so the full weather falls only there.
  const maskUrl = useLoadedMask(paintedWeather && shelter !== "outdoors" ? (windowMask?.url ?? null) : null);
  const masked = !!maskUrl;
  const look = useMemo<WeatherLook>(() => {
    const painted = reducedPaintEffects ? { ...themeLook, flat: true } : themeLook;
    // A drawn bolt would cross the room; indoors only the flash comes through the windows.
    // Behind the glass the drops are far away and few: longer streaks read as rain at that size.
    if (masked) return { ...painted, glass: true, rainLength: Math.min(3, painted.rainLength * 1.6) };
    // Over a painted outdoor sky the faint kinds (aurora, stars) need the same lift to show at all.
    return indoors && painted.bolt > 0 ? { ...painted, bolt: 0 } : painted;
  }, [themeLook, reducedPaintEffects, indoors, masked]);
  const particlesRef = useRef<WeatherParticle[]>([]);
  const frameRef = useRef<number>(0);
  const workerRef = useRef<Worker | null>(null);
  /** The worker has its canvas: later changes go to it as updates. */
  const workerLiveRef = useRef(false);
  const resumeFallbackRef = useRef<(() => void) | null>(null);
  const [workerFailed, setWorkerFailed] = useState(false);
  const stillFrameRef = useRef(stillFrame);
  stillFrameRef.current = stillFrame;

  const config = useMemo(() => {
    const resolved = resolveWeatherRenderConfig(weather, timeOfDay);
    // Only the windows show (often a sixth of the screen), so three times the falling weather keeps
    // the glass as busy as the open screen would be.
    const shown = masked
      ? paintedSkyStill(resolved)
        ? stillPaintedSky(resolved)
        : { ...resolved, count: Math.min(400, resolved.count * 3) }
      : paintedWeather
        ? paintedWeatherRenderConfig(resolved, shelter)
        : shelterWeatherRenderConfig(resolved, shelter);
    // A time of day version already has its own sky, masked or not.
    const sky = paintedTime
      ? { ...shown, tint: "", celestial: "none" as const, addStars: false, sunRays: false, sunsetGlow: false }
      : shown;
    return degradeWeatherConfig(sky, degradeLevel);
  }, [weather, timeOfDay, shelter, paintedWeather, paintedTime, masked, degradeLevel]);

  // Under a panel or an editor the weather stops at once. In a window that is not in use it stands still with its last
  // frame, but new weather fades in first, or it would stand there with nothing to see.
  const windowInUse = useWindowInUse();
  const pageVisible = usePageActivity();
  const [fadedInConfig, setFadedInConfig] = useState<WeatherRenderConfig | null>(null);
  useEffect(() => {
    if (!pageVisible) return;
    const timer = window.setTimeout(() => setFadedInConfig(config), FADE_IN_MS);
    return () => window.clearTimeout(timer);
  }, [config, pageVisible]);
  const paused = pausedByCaller || covered || stillFrame || (fadedInConfig === config && !windowInUse);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    workerRef.current?.postMessage({ type: "visibility", hidden: document.hidden || paused });
    resumeFallbackRef.current?.();
  }, [paused]);

  // A model on this device needs the same processor and graphics chip: half the drawings while it writes.
  const frameMs = useChatStore(isOnDeviceModelWriting) ? WEATHER_SLOW_FRAME_MS : WEATHER_TARGET_FRAME_MS;
  const frameMsRef = useRef(frameMs);
  frameMsRef.current = frameMs;

  useEffect(() => {
    workerRef.current?.postMessage({ type: "rate", frameMs });
  }, [frameMs]);

  // Weather-aware theme art: `<html data-mari-weather="rain" data-mari-sky="night">` while this chat's weather
  // shows. Both are words from a fixed list (never the story's own text), so a theme can match its backdrop.
  useEffect(() => {
    const root = document.documentElement;
    if (config.category) root.dataset.mariWeather = config.category;
    else delete root.dataset.mariWeather;
    if (config.period) root.dataset.mariSky = config.period;
    else delete root.dataset.mariSky;
    if (shelter) root.dataset.mariShelter = shelter;
    else delete root.dataset.mariShelter;
    return () => {
      if (root.dataset.mariWeather === config.category) delete root.dataset.mariWeather;
      if (root.dataset.mariSky === config.period) delete root.dataset.mariSky;
      if (shelter && root.dataset.mariShelter === shelter) delete root.dataset.mariShelter;
    };
  }, [config.category, config.period, shelter]);

  // Render when we have particles, celestial bodies, or time-based ambient effects
  const shouldDrawCelestial =
    showCelestial && config.celestial !== "none" && (config.celestial === "sun" ? look.sun : look.moon);
  const shouldRender =
    !reduceAmbientEffects &&
    (config.count > 0 ||
      config.addFireflies ||
      config.addStars ||
      shouldDrawCelestial ||
      config.sunsetGlow ||
      // Indoors nothing falls, but the weather's colour and lightning still reach the room.
      (indoors && (!!config.overlay || !!config.tint || config.lightning)));

  // The worker draws on its own thread when the browser can hand it the canvas.
  const useWorker =
    !workerFailed &&
    typeof Worker !== "undefined" &&
    typeof HTMLCanvasElement !== "undefined" &&
    "transferControlToOffscreen" in HTMLCanvasElement.prototype;
  // The latest scene for the worker's first frame; later changes reach it as "update" messages.
  const sceneRef = useRef({ config, look, showCelestial });
  sceneRef.current = { config, look, showCelestial };

  // One canvas and one worker for as long as the weather shows. A canvas handed to a worker can't be
  // handed over again, so this used to make a new canvas and worker whenever the weather, the game clock
  // (every turn that moves time on), the shelter or the theme look changed; those now go to the
  // running worker instead (phone panel p8-01).
  useEffect(() => {
    if (!shouldRender || !useWorker) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let worker: Worker | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let visibilityHandler: (() => void) | null = null;
    let readinessTimer: ReturnType<typeof window.setTimeout> | null = null;

    // Deferring the irreversible transfer also makes this safe under React's
    // development StrictMode effect probe: its first mount is cleaned up
    // before the canvas ownership changes.
    const initializeTimer = window.setTimeout(() => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;

      worker = new Worker(new URL("../../workers/weather-effects.worker.ts", import.meta.url), { type: "module" });
      workerRef.current = worker;
      const failWorker = () => setWorkerFailed(true);
      worker.onerror = failWorker;
      worker.onmessage = (event: MessageEvent<{ type?: string }>) => {
        if (event.data.type === "render-error") {
          failWorker();
          return;
        }
        // The worker's own frames take too long to draw: one step down.
        if (event.data.type === "slow") {
          if (!pausedRef.current && !document.hidden) raiseWeatherDegrade();
          return;
        }
        if (event.data.type !== "ready") return;
        if (readinessTimer !== null) window.clearTimeout(readinessTimer);

        const scene = sceneRef.current;
        try {
          const offscreen = canvas.transferControlToOffscreen();
          worker?.postMessage(
            {
              type: "init",
              canvas: offscreen,
              config: scene.config,
              look: scene.look,
              showCelestial: scene.showCelestial,
              width: rect.width,
              height: rect.height,
              scale: weatherCanvasScale(rect.width, rect.height, scene.config, scene.look),
            },
            [offscreen],
          );
          workerLiveRef.current = true;
        } catch {
          failWorker();
          return;
        }

        resizeObserver = new ResizeObserver((entries) => {
          const size = entries[0]?.contentRect;
          if (!size || size.width <= 0 || size.height <= 0) return;
          const { config: current, look: currentLook } = sceneRef.current;
          worker?.postMessage({
            type: "resize",
            width: size.width,
            height: size.height,
            scale: weatherCanvasScale(size.width, size.height, current, currentLook),
          });
        });
        if (canvas.parentElement) resizeObserver.observe(canvas.parentElement);

        visibilityHandler = () =>
          worker?.postMessage({ type: "visibility", hidden: document.hidden || pausedRef.current });
        document.addEventListener("visibilitychange", visibilityHandler);
        visibilityHandler();
        worker?.postMessage({ type: "rate", frameMs: frameMsRef.current });
      };
      readinessTimer = window.setTimeout(failWorker, 3_000);
    }, 0);

    return () => {
      window.clearTimeout(initializeTimer);
      if (readinessTimer !== null) window.clearTimeout(readinessTimer);
      resizeObserver?.disconnect();
      if (visibilityHandler) document.removeEventListener("visibilitychange", visibilityHandler);
      if (workerRef.current === worker) {
        workerRef.current = null;
        workerLiveRef.current = false;
      }
      worker?.terminate();
    };
  }, [shouldRender, useWorker]);

  // New weather, time of day, look or step-down level: the running worker redraws with it.
  useEffect(() => {
    const worker = workerRef.current;
    const canvas = canvasRef.current;
    if (!worker || !workerLiveRef.current || !canvas) return;
    const rect = canvas.parentElement?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    worker.postMessage({
      type: "update",
      config,
      look,
      showCelestial,
      scale: weatherCanvasScale(rect.width, rect.height, config, look),
    });
  }, [config, look, showCelestial]);

  // Steps down on a device that can't keep up while the weather animates, and leaves a mark while it
  // does, so a page that crashes with it on starts lower next time (lib/weather-safety.ts).
  const animating = shouldRender && !paused;
  useWeatherJankGuard(animating);
  useEffect(() => {
    if (!animating) return;
    let marked = !document.hidden;
    if (marked) markWeatherAnimating(true);
    const onVisibility = () => {
      if (document.hidden === !marked) return;
      marked = !document.hidden;
      markWeatherAnimating(marked);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (marked) markWeatherAnimating(false);
    };
  }, [animating]);

  // Fallback: drawn on the main thread where a worker can't take the canvas.
  useEffect(() => {
    if (!shouldRender || useWorker) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let running = true;
    let lightningAlpha = 0; // for lightning flash
    let bolt: WeatherBolt | null = null;
    let nextLightning = config.lightning ? 200 + Math.random() * 400 : Infinity;
    let frameCount = 0;
    let previousFrameTime = 0;
    let accumulatedFrameTime = 0;

    let canvasScale = 1;
    let resizePending = false;
    // A weather stepped down to a still frame draws that one frame even though it is paused, so it never stays blank.
    const drawStill = stillFrameRef.current && !document.hidden;
    let drawOnce = false;
    // A resize clears the bitmap: the next callback draws, whatever the clock says, so the page never shows it empty.
    let repaint = true;
    const resize = (force = false) => {
      // Resizing clears the bitmap, but a paused animation cannot repaint it.
      // Keep its frozen frame until rendering resumes (community fix #5814).
      if (!force && (document.hidden || pausedRef.current)) {
        resizePending = true;
        return;
      }
      resizePending = false;
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const pixelBudgetScale = Math.sqrt(MAX_CANVAS_PIXELS / (rect.width * rect.height));
      canvasScale = Math.min(
        window.devicePixelRatio || 1,
        MAX_CANVAS_DPR,
        pixelBudgetScale,
        weatherCanvasScaleCap(config, look),
      );
      canvas.width = Math.max(1, Math.round(rect.width * canvasScale));
      canvas.height = Math.max(1, Math.round(rect.height * canvasScale));
      repaint = true;
      ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
      ctx.imageSmoothingEnabled = look.pixel <= 1;
    };
    resize(drawStill);
    const onResize = () => {
      resize();
      ensureFallbackRunning();
    };
    window.addEventListener("resize", onResize);
    // A restart of the browser's graphics process empties the canvas too.
    canvas.oncontextrestored = onResize;

    // Initialize particles — use CSS pixel dimensions (not canvas resolution)
    particlesRef.current = populateWeatherParticles(
      config,
      look,
      canvas.width / canvasScale,
      canvas.height / canvasScale,
    );

    const tick = (timestamp: number) => {
      if (!running) return;
      if (!drawOnce && lightningAlpha > 0 && (document.hidden || pausedRef.current)) {
        // The last drawing stays on screen, and it must not be the white of a flash: draw once more without it.
        lightningAlpha = 0;
        repaint = true;
      } else if (!drawOnce && (document.hidden || pausedRef.current)) {
        previousFrameTime = timestamp;
        accumulatedFrameTime = 0;
        frameRef.current = 0;
        return;
      }

      if (previousFrameTime === 0) previousFrameTime = timestamp;
      const elapsed = Math.min(100, timestamp - previousFrameTime);
      previousFrameTime = timestamp;
      const targetMs = Math.max(frameMsRef.current, config.frameMs ?? 0);
      const frameStep = drawOnce
        ? { accumulatedMs: 0, frameElapsedMs: targetMs, shouldDraw: true }
        : advanceWeatherFrameClock(accumulatedFrameTime, elapsed, targetMs);
      accumulatedFrameTime = frameStep.accumulatedMs;
      if (!frameStep.shouldDraw && !repaint) {
        frameRef.current = requestAnimationFrame(tick);
        return;
      }
      repaint = false;
      const frameScale = frameStep.shouldDraw ? weatherFrameSteps(frameStep.frameElapsedMs, targetMs) : 0;

      ctx.clearRect(0, 0, canvas.width / canvasScale, canvas.height / canvasScale);

      const cw = canvas.width / canvasScale;
      const ch = canvas.height / canvasScale;
      drawWeatherTint(ctx, config, look, cw, ch);

      // Lightning flash (epilepsy-safe: capped alpha, gentle decay, long gap between flashes)
      frameCount += frameScale;
      if (config.lightning) {
        if (frameCount >= nextLightning) {
          lightningAlpha = 0.45 + Math.random() * 0.15; // soft flash, max 0.6
          bolt = look.bolt > 0 ? createWeatherBolt(cw, ch) : null; // theme opt-in: a drawn bolt on this flash
          nextLightning = frameCount + 400 + Math.random() * 800; // next in ~7-20s at 60fps
        }
        if (lightningAlpha > 0) {
          drawWeatherLightning(ctx, look, lightningAlpha, cw, ch);
          drawWeatherBolt(ctx, bolt, look, lightningAlpha);
          lightningAlpha *= Math.pow(0.88, frameScale); // gentle decay
          if (lightningAlpha < 0.01) lightningAlpha = 0;
        }
      }

      // ── Celestial bodies (sun / moon) ──
      if (shouldDrawCelestial) drawWeatherCelestial(ctx, config, look, cw, ch, frameCount);

      const particles = particlesRef.current;

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += frameScale;

        // Update position
        p.x += p.vx * frameScale;
        p.y += p.vy * frameScale;

        // Wobble for organic movement
        if (p.type === "snow" || p.type === "leaf" || p.type === "petal" || p.type === "ash") {
          p.wobble += 0.02 * frameScale;
          p.x += Math.sin(p.wobble) * 0.5 * frameScale;
        }
        if (p.type === "ember") {
          p.wobble += 0.04 * frameScale;
          p.x += Math.sin(p.wobble) * 0.6 * frameScale;
        }
        if (p.type === "firefly") {
          p.wobble += 0.03 * frameScale;
          p.x += Math.sin(p.wobble) * 0.8 * frameScale;
          p.y += Math.cos(p.wobble * 0.7) * 0.4 * frameScale;
        }

        drawWeatherParticle(ctx, p, look);

        // Respawn if off-screen or expired
        const offScreen = p.y > ch + 20 || p.y < -20 || p.x > cw + 20 || p.x < -20;
        if (offScreen || p.life > p.maxLife) {
          particles[i] = createWeatherParticle(p.type, cw, ch, true, look);
        }
      }

      if (drawOnce) {
        drawOnce = false;
        frameRef.current = 0;
        // Resumed while that frame waited: carry on animating.
        if (!document.hidden && !pausedRef.current) frameRef.current = requestAnimationFrame(tick);
        return;
      }
      // A picture that does not move is not drawn again until it is resized or comes back from a pause.
      frameRef.current = weatherPictureMoves(config, shouldDrawCelestial) ? requestAnimationFrame(tick) : 0;
    };

    const ensureFallbackRunning = () => {
      if (!running || document.hidden || pausedRef.current || frameRef.current !== 0) return;
      if (resizePending) {
        resize();
        particlesRef.current = particlesRef.current.map((particle) =>
          createWeatherParticle(particle.type, canvas.width / canvasScale, canvas.height / canvasScale, false, look),
        );
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    resumeFallbackRef.current = ensureFallbackRunning;
    const onVisibilityChange = ensureFallbackRunning;
    document.addEventListener("visibilitychange", onVisibilityChange);

    ensureFallbackRunning();
    if (drawStill && frameRef.current === 0) {
      drawOnce = true;
      frameRef.current = requestAnimationFrame(tick);
    }

    return () => {
      running = false;
      if (frameRef.current !== 0) cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      if (resumeFallbackRef.current === ensureFallbackRunning) resumeFallbackRef.current = null;
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [config, look, shouldDrawCelestial, shouldRender, useWorker]);

  const maskScale = windowMask?.scale ?? 1;
  const canvasStyle = useMemo<CSSProperties | undefined>(() => {
    const style: CSSProperties = {};
    if (look.pixel > 1) style.imageRendering = "pixelated";
    if (maskUrl) {
      // Lined up with the background picture: cover, centred, and the same zoom its blur adds.
      const image = `url("${maskUrl}")`;
      Object.assign(style, {
        maskImage: image,
        WebkitMaskImage: image,
        maskSize: "cover",
        WebkitMaskSize: "cover",
        maskPosition: "center",
        WebkitMaskPosition: "center",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskMode: "alpha",
      });
      if (maskScale !== 1) style.transform = `scale(${maskScale})`;
    }
    return Object.keys(style).length > 0 ? style : undefined;
  }, [look.pixel, maskUrl, maskScale]);

  if (!shouldRender) return null;

  return (
    <canvas
      // Only a switch to drawing on the main thread needs a fresh canvas (the old one belongs to the worker).
      key={useWorker ? "worker" : "fallback"}
      ref={canvasRef}
      data-mari-part="weather"
      data-paused={paused ? "true" : undefined}
      className="pointer-events-none absolute inset-0 z-0 h-full w-full [contain:strict]"
      style={canvasStyle}
    />
  );
}
