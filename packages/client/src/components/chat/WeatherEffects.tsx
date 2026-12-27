// Chat: Dynamic Weather Effects — ambient particles
// that change based on roleplay weather + time of day
import { useEffect, useRef, useMemo, useState, type CSSProperties } from "react";
import type { SceneShelter } from "@marinara-engine/shared";
import {
  advanceWeatherFrameClock,
  WEATHER_SLOW_FRAME_MS,
  WEATHER_TARGET_FRAME_MS,
  weatherFrameSteps,
} from "../../lib/weather-frame-clock";
import { usePageActivity } from "../../hooks/use-page-activity";
import { useReducedAmbientEffects } from "../../hooks/use-reduced-ambient-effects";
import { useChatCovered, useWindowInUse } from "../../hooks/use-scene-pause";
import { isOnDeviceModelWriting, useChatStore } from "../../stores/chat.store";
import {
  createWeatherParticle,
  drawWeatherMoon,
  drawWeatherParticle,
  drawWeatherSun,
  paintedSkyStill,
  paintedWeatherRenderConfig,
  resolveWeatherRenderConfig,
  shelterWeatherRenderConfig,
  stillPaintedSky,
  weatherCelestialX,
  weatherCelestialY,
  weatherPictureMoves,
  type WeatherParticle,
  type WeatherRenderConfig,
} from "../../lib/weather-renderer";

const MAX_CANVAS_DPR = 1;
const MAX_CANVAS_PIXELS = 1920 * 1080;
const FIREFLY_COUNT = 10;
const STAR_COUNT = 18;
/** Until new weather shows: the worker starts, and then its particles fade in for a second. */
const FADE_IN_MS = 2_000;

interface WeatherEffectsProps {
  weather?: string | null;
  timeOfDay?: string | null;
  showCelestial?: boolean;
  /** Stands still for a reason of the chat's own, such as a Game's generation or typing on a phone. */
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
  paused: pausedByChat = false,
  shelter = "",
  paintedWeather = false,
  paintedTime = false,
  windowMask = null,
}: WeatherEffectsProps) {
  const reduceAmbientEffects = useReducedAmbientEffects();
  // A painted weather version counts as indoors unless the scene is known to be outdoors.
  const indoors = shelter === "indoors" || (paintedWeather && shelter !== "outdoors");
  // Behind the glass: the painted room has a window stencil, so the full weather falls only there.
  const maskUrl = useLoadedMask(paintedWeather && shelter !== "outdoors" ? (windowMask?.url ?? null) : null);
  const masked = !!maskUrl;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<WeatherParticle[]>([]);
  const frameRef = useRef<number>(0);
  const workerRef = useRef<Worker | null>(null);
  const resumeFallbackRef = useRef<(() => void) | null>(null);
  const [workerFailed, setWorkerFailed] = useState(false);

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
    return paintedTime
      ? { ...shown, tint: "", celestial: "none" as const, addStars: false, sunRays: false, sunsetGlow: false }
      : shown;
  }, [weather, timeOfDay, shelter, paintedWeather, paintedTime, masked]);

  // Render when we have particles, celestial bodies, or time-based ambient effects
  const shouldDrawCelestial = showCelestial && config.celestial !== "none";
  const shouldRender =
    !reduceAmbientEffects &&
    (config.count > 0 ||
      config.addFireflies ||
      config.addStars ||
      shouldDrawCelestial ||
      config.sunsetGlow ||
      // Indoors nothing falls, but the weather's colour and lightning still reach the room.
      (indoors && (!!config.overlay || !!config.tint || config.lightning)));

  // In a window that is not in use, and in a chat under a panel or an editor, the weather stands still and its last
  // frame stays. New weather fades in first, or it would stand there with nothing to see.
  const windowInUse = useWindowInUse();
  const covered = useChatCovered(canvasRef, shouldRender);
  const pageVisible = usePageActivity();
  const [fadedInConfig, setFadedInConfig] = useState<WeatherRenderConfig | null>(null);
  useEffect(() => {
    if (!pageVisible) return;
    const timer = window.setTimeout(() => setFadedInConfig(config), FADE_IN_MS);
    return () => window.clearTimeout(timer);
  }, [config, pageVisible]);
  const paused = pausedByChat || (fadedInConfig === config && (covered || !windowInUse));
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

  useEffect(() => {
    if (!shouldRender) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    if (!workerFailed && typeof Worker !== "undefined" && "transferControlToOffscreen" in canvas) {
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
          if (event.data.type !== "ready") return;
          if (readinessTimer !== null) window.clearTimeout(readinessTimer);

          const getScale = (width: number, height: number) => {
            const pixelBudgetScale = Math.sqrt(MAX_CANVAS_PIXELS / (width * height));
            return Math.min(window.devicePixelRatio || 1, MAX_CANVAS_DPR, pixelBudgetScale);
          };
          try {
            const offscreen = canvas.transferControlToOffscreen();
            worker?.postMessage(
              {
                type: "init",
                canvas: offscreen,
                config,
                showCelestial,
                width: rect.width,
                height: rect.height,
                scale: getScale(rect.width, rect.height),
              },
              [offscreen],
            );
          } catch {
            failWorker();
            return;
          }

          resizeObserver = new ResizeObserver((entries) => {
            const size = entries[0]?.contentRect;
            if (!size || size.width <= 0 || size.height <= 0) return;
            worker?.postMessage({
              type: "resize",
              width: size.width,
              height: size.height,
              scale: getScale(size.width, size.height),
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
        if (workerRef.current === worker) workerRef.current = null;
        worker?.terminate();
      };
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let running = true;
    let lightningAlpha = 0; // for lightning flash
    let nextLightning = config.lightning ? 200 + Math.random() * 400 : Infinity;
    let frameCount = 0;
    let previousFrameTime = 0;
    let accumulatedFrameTime = 0;

    let canvasScale = 1;
    let resizePending = false;
    // A resize clears the bitmap: the next callback draws, whatever the clock says, so the page never shows it empty.
    let repaint = true;
    const resize = () => {
      // Resizing clears the bitmap, but a paused animation cannot repaint it.
      // Keep its frozen frame until rendering resumes (community fix #5814).
      if (document.hidden || pausedRef.current) {
        resizePending = true;
        return;
      }
      resizePending = false;
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const pixelBudgetScale = Math.sqrt(MAX_CANVAS_PIXELS / (rect.width * rect.height));
      canvasScale = Math.min(window.devicePixelRatio || 1, MAX_CANVAS_DPR, pixelBudgetScale);
      canvas.width = Math.max(1, Math.round(rect.width * canvasScale));
      canvas.height = Math.max(1, Math.round(rect.height * canvasScale));
      repaint = true;
      ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
    };
    resize();
    const onResize = () => {
      resize();
      ensureFallbackRunning();
    };
    window.addEventListener("resize", onResize);
    // A restart of the browser's graphics process empties the canvas too.
    canvas.oncontextrestored = onResize;

    // Initialize particles — use CSS pixel dimensions (not canvas resolution)
    particlesRef.current = [];
    const w = canvas.width / canvasScale;
    const h = canvas.height / canvasScale;

    for (let i = 0; i < config.count; i++) {
      particlesRef.current.push(createWeatherParticle(config.type, w, h));
    }
    if (config.addFireflies) {
      for (let i = 0; i < FIREFLY_COUNT; i++) {
        particlesRef.current.push(createWeatherParticle("firefly", w, h));
      }
    }
    if (config.addStars) {
      for (let i = 0; i < STAR_COUNT; i++) {
        particlesRef.current.push(createWeatherParticle("star", w, h));
      }
    }

    const tick = (timestamp: number) => {
      if (!running) return;
      if (lightningAlpha > 0 && (document.hidden || pausedRef.current)) {
        // The last drawing stays on screen, and it must not be the white of a flash: draw once more without it.
        lightningAlpha = 0;
        repaint = true;
      } else if (document.hidden || pausedRef.current) {
        previousFrameTime = timestamp;
        accumulatedFrameTime = 0;
        frameRef.current = 0;
        return;
      }

      if (previousFrameTime === 0) previousFrameTime = timestamp;
      const elapsed = Math.min(100, timestamp - previousFrameTime);
      previousFrameTime = timestamp;
      const targetMs = frameMsRef.current;
      const frameStep = advanceWeatherFrameClock(accumulatedFrameTime, elapsed, targetMs);
      accumulatedFrameTime = frameStep.accumulatedMs;
      if (!frameStep.shouldDraw && !repaint) {
        frameRef.current = requestAnimationFrame(tick);
        return;
      }
      repaint = false;
      const frameScale = frameStep.shouldDraw ? weatherFrameSteps(frameStep.frameElapsedMs, targetMs) : 0;

      ctx.clearRect(0, 0, canvas.width / canvasScale, canvas.height / canvasScale);

      // Draw ambient overlay tint
      if (config.tint) {
        ctx.fillStyle = config.tint;
        ctx.fillRect(0, 0, canvas.width / canvasScale, canvas.height / canvasScale);
      }
      if (config.overlay) {
        ctx.fillStyle = config.overlay;
        ctx.fillRect(0, 0, canvas.width / canvasScale, canvas.height / canvasScale);
      }

      // Lightning flash (epilepsy-safe: capped alpha, gentle decay, long gap between flashes)
      frameCount += frameScale;
      if (config.lightning) {
        if (frameCount >= nextLightning) {
          lightningAlpha = 0.45 + Math.random() * 0.15; // soft flash, max 0.6
          nextLightning = frameCount + 400 + Math.random() * 800; // next in ~7-20s at 60fps
        }
        if (lightningAlpha > 0) {
          ctx.fillStyle = `rgba(220,230,255,${lightningAlpha})`;
          ctx.fillRect(0, 0, canvas.width / canvasScale, canvas.height / canvasScale);
          lightningAlpha *= Math.pow(0.88, frameScale); // gentle decay
          if (lightningAlpha < 0.01) lightningAlpha = 0;
        }
      }

      // Celestial bodies (sun / moon)
      const cw = canvas.width / canvasScale;
      const ch = canvas.height / canvasScale;
      if (shouldDrawCelestial && config.isClearSky) {
        const bodyRadius = Math.min(cw, ch) * 0.035; // ~3.5% of smallest dimension
        const hour = config.hour >= 0 ? config.hour : 12;

        if (config.celestial === "sun") {
          const sx = weatherCelestialX(hour, cw);
          const sy = weatherCelestialY(hour, ch, false);
          drawWeatherSun(ctx, sx, sy, bodyRadius, cw, ch, config.sunRays, config.sunsetGlow, frameCount);
        } else if (config.celestial === "moon") {
          // Moon position: map 21h→left, 0h→center, 5h→right
          const moonNorm = hour >= 12 ? ((hour - 21 + 24) % 24) / 10 : (hour + 3) / 10;
          const mx = cw * 0.1 + Math.min(1, Math.max(0, moonNorm)) * cw * 0.8;
          const my = weatherCelestialY(hour, ch, true);
          drawWeatherMoon(ctx, mx, my, bodyRadius * 1.1, frameCount);
        }
      }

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

        drawWeatherParticle(ctx, p);

        // Respawn if off-screen or expired
        const offScreen = p.y > ch + 20 || p.y < -20 || p.x > cw + 20 || p.x < -20;
        if (offScreen || p.life > p.maxLife) {
          particles[i] = createWeatherParticle(p.type, cw, ch, true);
        }
      }

      // A picture that does not move is not drawn again until it is resized or comes back from a pause.
      frameRef.current = weatherPictureMoves(config, showCelestial) ? requestAnimationFrame(tick) : 0;
    };

    const ensureFallbackRunning = () => {
      if (!running || document.hidden || pausedRef.current || frameRef.current !== 0) return;
      if (resizePending) {
        resize();
        particlesRef.current = particlesRef.current.map((particle) =>
          createWeatherParticle(particle.type, canvas.width / canvasScale, canvas.height / canvasScale),
        );
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    resumeFallbackRef.current = ensureFallbackRunning;
    const onVisibilityChange = ensureFallbackRunning;
    document.addEventListener("visibilitychange", onVisibilityChange);

    ensureFallbackRunning();

    return () => {
      running = false;
      if (frameRef.current !== 0) cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      if (resumeFallbackRef.current === ensureFallbackRunning) resumeFallbackRef.current = null;
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [config, shouldDrawCelestial, shouldRender, showCelestial, workerFailed]);

  const maskScale = windowMask?.scale ?? 1;
  const canvasStyle = useMemo<CSSProperties | undefined>(() => {
    if (!maskUrl) return undefined;
    // Lined up with the background picture: cover, centred, and the same zoom its blur adds.
    const image = `url("${maskUrl}")`;
    return {
      maskImage: image,
      WebkitMaskImage: image,
      maskSize: "cover",
      WebkitMaskSize: "cover",
      maskPosition: "center",
      WebkitMaskPosition: "center",
      maskRepeat: "no-repeat",
      WebkitMaskRepeat: "no-repeat",
      maskMode: "alpha",
      ...(maskScale !== 1 ? { transform: `scale(${maskScale})` } : {}),
    };
  }, [maskUrl, maskScale]);

  if (!shouldRender) return null;

  return (
    <canvas
      key={`${weather ?? ""}:${timeOfDay ?? ""}:${shelter}:${paintedWeather ? "pw:" : ""}${paintedTime ? "pt:" : ""}${masked ? "masked:" : ""}${showCelestial ? "celestial" : "particles"}:${workerFailed ? "fallback" : "worker"}`}
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-0 h-full w-full [contain:strict]"
      style={canvasStyle}
    />
  );
}
