// Tap timings (Settings > Advanced > Troubleshooting)
//
// A small box over the app that shows, for each tap or click, how long it took
// until the screen showed something and until it was smooth again, and how much
// of that was waiting on the server. For finding what feels slow on a phone or
// tablet where browser dev tools aren't at hand (iPad, Nov 14). This device only.
//
// Loads are split by kind (api, code, media), and code the background preload
// queue fetched during the tap shows apart as "pre": a first tap used to read
// 150+ loads that were not the tap's at all (QC panel 3, speed H2).
// ──────────────────────────────────────────────
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslation as useUiTranslation } from "react-i18next";
import { activeBackgroundPreloads } from "../../lib/background-preload";
import { intentionalAnimationToken } from "../../lib/intentional-animation";

const STORAGE_KEY = "marinara-tap-timings";
const CHANGE_EVENT = "marinara:tap-timings-change";
/** A frame longer than this counts as a stutter. */
const SLOW_FRAME_MS = 50;
/** The tap's work is over once this long passes without a slow frame or a request still loading. */
const QUIET_MS = 700;
const MAX_WINDOW_MS = 8000;
/**
 * How often an open row redraws its running numbers. Longer than QUIET_MS on purpose: a redraw of the box can itself
 * be a slow frame (over the omnibar's full-screen blur WebKit took 130-300 ms to repaint it), and redrawn every 250 ms
 * the box kept its own row from ever going quiet. Search read "smooth >= 8000 · 9 loads in 5.3 s" when it was smooth
 * in about 1 s; the 5.3 s was Professor Mari's status check five seconds later (QC panel 2, p7-11).
 */
const PROGRESS_EVERY_MS = 1000;
const ROWS = 6;

const RETIRED = Symbol("tapTimingsRetired");
const UNDERLYING = Symbol("tapTimingsUnderlying");
type CountedFetch = typeof window.fetch & {
  [RETIRED]?: () => boolean;
  [UNDERLYING]?: typeof window.fetch;
};

function readEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setTapTimingsEnabled(enabled: boolean) {
  try {
    if (enabled) localStorage.setItem(STORAGE_KEY, "1");
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* private mode: the box just won't remember */
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useTapTimingsEnabled() {
  return useSyncExternalStore(subscribe, readEnabled, () => false);
}

interface TapRow {
  id: number;
  label: string;
  /** Tap to the first frame drawn after it. */
  first: number;
  /** Tap to the end of the last slow frame (or the first frame when none were slow). */
  done: number;
  longest: number;
  slowFrames: number;
  requests: number;
  /** Of `requests`: server calls, code (scripts + stylesheets), pictures and fonts, background preload code. */
  api: number;
  code: number;
  media: number;
  preload: number;
  /** Tap to the moment the last request it started finished. */
  serverDone: number;
  finished: boolean;
  /** The 8 s window ended the row, so "smooth" is a cap, not a real time. */
  capped: boolean;
}

function firstText(root: Node) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = (node.nodeValue || "").replace(/\s+/g, " ").trim();
    if (text) return text;
  }
  return "";
}

function labelFor(target: EventTarget | null) {
  const el = target instanceof Element ? target : null;
  const control = el?.closest<HTMLElement>(
    "button, a, [role='button'], [role='tab'], [role='menuitem'], summary, label",
  );
  const source = control ?? (el as HTMLElement | null);
  if (!source) return "tap";
  const text =
    source.getAttribute("aria-label") ||
    source.getAttribute("title") ||
    // Its first piece of text, which is the control's name: the whole textContent glued a row's subtitle or count onto
    // it ("Chat setups3"; QC panel 5, p10-18). Text nodes, not innerText, which forces a layout mid-measurement.
    firstText(source) ||
    source.tagName.toLowerCase();
  return text.length > 26 ? `${text.slice(0, 25)}…` : text;
}

/**
 * The settings sync's save (hooks/use-settings-sync.ts): sent a second after a synced preference changed, in the
 * background, and the background-work long poll. Nothing waits on it, but counted it held a tap's row open and added a load a second later: opening
 * Message actions read "1× 1187" (QC panel 5).
 */
function isBackgroundSync(url: string) {
  try {
    const path = new URL(url, location.href).pathname;
    // Also the top bar's background-work long poll (BackgroundWorkButton): always open, answered up to 25 s later.
    return path.endsWith("/api/app-settings/ui") || path.endsWith("/api/background-work");
  } catch {
    return false;
  }
}

function requestsSince(start: number) {
  if (typeof performance.getEntriesByType !== "function") return [];
  return (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).filter(
    (entry) => entry.startTime >= start - 5 && !isBackgroundSync(entry.name),
  );
}

type LoadKind = "api" | "code" | "media" | "other";

function loadKind(entry: PerformanceResourceTiming): LoadKind {
  let path = entry.name;
  try {
    path = new URL(entry.name, location.href).pathname;
  } catch {
    /* keep the raw name */
  }
  if (path.includes("/api/")) return "api";
  if (/\.(m?js|css)$/i.test(path) || entry.initiatorType === "script") return "code";
  if (
    /\.(png|jpe?g|gif|webp|avif|svg|ico|bmp|woff2?|ttf|otf)$/i.test(path) ||
    entry.initiatorType === "img" ||
    entry.initiatorType === "image"
  )
    return "media";
  return "other";
}

/** Times when a background preload task was running, from its performance marks (lib/background-preload.ts). */
function preloadWindows(since: number): Array<[number, number]> {
  if (typeof performance.getEntriesByType !== "function") return [];
  const starts = new Map<string, number>();
  const windows: Array<[number, number]> = [];
  for (const entry of performance.getEntriesByType("mark")) {
    if (entry.name.startsWith("bg-preload:start:")) starts.set(entry.name.slice(17), entry.startTime);
    else if (entry.name.startsWith("bg-preload:end:")) {
      const name = entry.name.slice(15);
      const begun = starts.get(name);
      starts.delete(name);
      if (begun !== undefined && entry.startTime >= since - 5) windows.push([begun, entry.startTime]);
    }
  }
  // Still running: open until now.
  for (const begun of starts.values()) windows.push([begun, Number.POSITIVE_INFINITY]);
  return windows;
}

/**
 * Splits the tap's loads by kind. Approximate on purpose: code the tap itself needed that starts while a
 * preload task runs counts as "pre" too, and a preload's own chunks can start a moment after its task's
 * import() resolves (then they count as code).
 */
function classify(entries: PerformanceResourceTiming[], start: number) {
  const windows = preloadWindows(start);
  const preloading = activeBackgroundPreloads() > 0 || windows.length > 0;
  let api = 0;
  let code = 0;
  let media = 0;
  let preload = 0;
  for (const entry of entries) {
    const kind = loadKind(entry);
    if (kind === "api") api += 1;
    else if (kind === "code") {
      code += 1;
      if (preloading && windows.some(([from, to]) => entry.startTime >= from - 5 && entry.startTime <= to + 5))
        preload += 1;
    } else if (kind === "media") media += 1;
  }
  return { api, code, media, preload };
}

type KeyboardGeometry = { visible: string; app: string; window: string; page: string };

/** While the on-screen keyboard is up: what the browser reports and where the app put itself, so a phone
 *  screenshot of a keyboard layout problem carries the numbers (Nov 25, iPhone keyboard gap). Heights @ tops. */
function useKeyboardGeometry(enabled: boolean): KeyboardGeometry | null {
  const [geometry, setGeometry] = useState<KeyboardGeometry | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const root = document.documentElement;
    let frame = 0;
    const read = () => {
      frame = 0;
      if (!root.hasAttribute("data-mari-software-keyboard-open")) {
        setGeometry(null);
        return;
      }
      const viewport = window.visualViewport;
      const shell = document.querySelector('[data-component="AppShell"]')?.getBoundingClientRect();
      const round = (value: number | undefined) => Math.round(value ?? 0);
      setGeometry({
        visible: `${round(viewport?.height)}@${round(viewport?.offsetTop)}/${round(viewport?.pageTop)} ×${(viewport?.scale ?? 1).toFixed(2)}`,
        app: `${round(shell?.height)}@${round(shell?.top)}`,
        window: `${round(window.innerHeight)}/${round(root.clientHeight)}`,
        page: `${round(window.scrollY)}/${round(root.scrollHeight)}`,
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    const observer = new MutationObserver(schedule);
    observer.observe(root, { attributes: true, attributeFilter: ["data-mari-software-keyboard-open", "style"] });
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
      window.removeEventListener("scroll", schedule);
      setGeometry(null);
    };
  }, [enabled]);
  return geometry;
}

export function TapTimings() {
  const { t: localizeUi } = useUiTranslation();
  const enabled = useTapTimingsEnabled();
  const [rows, setRows] = useState<TapRow[]>([]);
  const keyboard = useKeyboardGeometry(enabled);

  useEffect(() => {
    if (!enabled) return;
    let nextId = 1;
    let stopCurrent: (() => void) | null = null;
    // Counts the app's own requests in flight, so a slow server keeps the tap's timing open.
    let pendingFetches = 0;
    // A wrapper from an earlier toggle can come back onto window.fetch when another module (the mesh avatar
    // loader) restores what it saved, so start from the fetch underneath it instead of stacking layers.
    const current = window.fetch as CountedFetch;
    const originalFetch: typeof window.fetch = current[RETIRED]?.() ? (current[UNDERLYING] ?? current) : current;
    let retired = false;
    const countedFetch = ((...args: Parameters<typeof window.fetch>) => {
      // After the toggle is off, a copy left on window.fetch is a plain pass-through.
      if (retired) return originalFetch(...args);
      const [input] = args;
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (isBackgroundSync(url)) return originalFetch(...args);
      pendingFetches += 1;
      return originalFetch(...args).finally(() => {
        pendingFetches -= 1;
      });
    }) as CountedFetch;
    countedFetch[RETIRED] = () => retired;
    countedFetch[UNDERLYING] = originalFetch;
    window.fetch = countedFetch;
    try {
      performance.setResourceTimingBufferSize?.(2000);
    } catch {
      /* not supported */
    }

    const onTap = (event: PointerEvent | MouseEvent) => {
      if (event instanceof PointerEvent && !event.isPrimary) return;
      stopCurrent?.();
      const start = event.timeStamp || performance.now();
      const row: TapRow = {
        id: nextId++,
        label: labelFor(event.target),
        first: 0,
        done: 0,
        longest: 0,
        slowFrames: 0,
        requests: 0,
        api: 0,
        code: 0,
        media: 0,
        preload: 0,
        serverDone: 0,
        finished: false,
        capped: false,
      };
      setRows((current) => [row, ...current].slice(0, ROWS));
      let last = performance.now();
      let lastActivity = last;
      let animation = intentionalAnimationToken();
      let frame = 0;
      let stopped = false;
      let lastPublish = last;
      const publish = (finished: boolean) => {
        const requests = requestsSince(start);
        row.requests = requests.length;
        Object.assign(row, classify(requests, start));
        row.serverDone = requests.reduce((max, entry) => Math.max(max, entry.responseEnd - start), 0);
        row.finished = finished;
        setRows((current) => current.map((item) => (item.id === row.id ? { ...row } : item)));
      };
      const tick = (now: number) => {
        if (stopped) return;
        const gap = now - last;
        last = now;
        const animationBefore = animation;
        animation = intentionalAnimationToken();
        if (!row.first) {
          row.first = Math.max(1, now - start);
          row.done = row.first;
          lastActivity = now;
        } else {
          row.longest = Math.max(row.longest, gap);
          // The frames of an intentional animation that ran through the whole frame (a game's narration typing
          // itself out) are not the tap's work; the frame that started or stopped one is.
          const animating = animation !== null && animation === animationBefore;
          if (gap > SLOW_FRAME_MS && !animating) {
            row.slowFrames += 1;
            row.done = now - start;
            lastActivity = now;
          }
        }
        // A request still loading keeps the tap open.
        if (pendingFetches > 0) lastActivity = now;
        const capped = now - start > MAX_WINDOW_MS;
        const over = now - lastActivity > QUIET_MS || capped;
        if (over) {
          stopped = true;
          row.capped = capped && now - lastActivity <= QUIET_MS;
          publish(true);
          return;
        }
        if (now - lastPublish > PROGRESS_EVERY_MS) {
          lastPublish = now;
          publish(false);
        }
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      stopCurrent = () => {
        if (stopped) return;
        stopped = true;
        cancelAnimationFrame(frame);
        publish(true);
      };
    };

    // A click counts too: after a WebDriver pointer action WebKit sent clicks with no pointerup, so the readings
    // froze in QC. A click right after a pointerup on the same spot is that tap, not a second one.
    let lastUp: { target: EventTarget | null; at: number } | null = null;
    const listener = (event: Event) => {
      lastUp = { target: event.target, at: performance.now() };
      onTap(event as PointerEvent);
    };
    const clickListener = (event: Event) => {
      // The app's own .click() calls are not taps.
      if (!event.isTrusted) return;
      const target = event.target as Node | null;
      const up = lastUp;
      if (
        up &&
        performance.now() - up.at < 500 &&
        (up.target === target || (up.target instanceof Node && target && up.target.contains(target)))
      )
        return;
      onTap(event as MouseEvent);
    };
    window.addEventListener("pointerup", listener, { capture: true, passive: true });
    window.addEventListener("click", clickListener, { capture: true, passive: true });
    return () => {
      window.removeEventListener("pointerup", listener, { capture: true });
      window.removeEventListener("click", clickListener, { capture: true });
      retired = true;
      if (window.fetch === countedFetch) window.fetch = originalFetch;
      stopCurrent?.();
    };
  }, [enabled]);

  if (!enabled) return null;
  return (
    <div
      aria-hidden="true"
      data-component="TapTimings"
      data-keyboard-open={keyboard ? "true" : undefined}
      style={{
        // With the keyboard up the box sits under the top bar of the part of the page still visible: fixed to
        // the bottom it was behind the keyboard, and iPhone Safari moves the visible part over the page.
        ...(keyboard
          ? {
              position: "absolute",
              top: "calc(var(--mari-visual-viewport-offset-top, 0px) + 4rem)",
            }
          : {
              position: "fixed",
              bottom: "calc(var(--mari-safe-area-inset-bottom, env(safe-area-inset-bottom)) + 4.5rem)",
            }),
        left: "max(0.5rem, var(--mari-safe-area-inset-left))",
        // Over every app overlay, but not over the omnibar or Mari (it never takes taps either way).
        zIndex: "calc(var(--mari-layer-omnibar) - 1)",
        pointerEvents: "none",
        maxWidth: "min(30rem, calc(100vw - 1rem))",
        padding: "0.375rem 0.5rem",
        borderRadius: "0.5rem",
        background: "rgb(0 0 0 / 0.78)",
        color: "#e8edf3",
        font: "500 11px/1.35 ui-monospace, SFMono-Regular, Menlo, monospace",
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap",
      }}
    >
      <div style={{ opacity: 0.7 }}>{localizeUi("ui.layout.taptimings.tapShownSmoothLongestFrameLoads")}</div>
      {rows.length === 0 ? <div style={{ opacity: 0.7 }}>{localizeUi("ui.layout.taptimings.tapSomething")}</div> : null}
      {keyboard ? (
        <div data-tap-timings-keyboard style={{ color: "#ffe08a", whiteSpace: "normal" }}>
          {localizeUi("ui.layout.taptimings.keyboard", keyboard)}
        </div>
      ) : null}
      {rows.map((row) => (
        <div
          key={row.id}
          data-loads={row.requests}
          data-api={row.api}
          data-code={row.code}
          data-media={row.media}
          data-preload={row.preload}
          data-capped={row.capped ? "true" : "false"}
          style={{ overflow: "hidden", textOverflow: "clip", opacity: row.finished ? 1 : 0.7 }}
        >
          <span style={{ color: "#9fd8ff" }}>{row.label}</span> {Math.round(row.first)} ·{" "}
          <b style={{ color: row.done > 400 ? "#ffb4a2" : "#b8f2c4" }}>
            {row.capped ? localizeUi("ui.layout.taptimings.capped", { value: MAX_WINDOW_MS }) : Math.round(row.done)}
          </b>{" "}
          · {Math.round(row.longest)} ·{" "}
          {row.requests
            ? localizeUi("ui.layout.taptimings.value1Value2", {
                value1: row.requests,
                value2: Math.round(row.serverDone),
              })
            : "–"}
          {row.requests ? " " : null}
          {row.requests
            ? row.media
              ? localizeUi("ui.layout.taptimings.apiCodeMedia", { api: row.api, code: row.code, media: row.media })
              : localizeUi("ui.layout.taptimings.apiCode", { api: row.api, code: row.code })
            : null}
          {row.preload ? " " : null}
          {row.preload ? localizeUi("ui.layout.taptimings.preload", { count: row.preload }) : null}
          {row.finished ? "" : " …"}
        </div>
      ))}
    </div>
  );
}
