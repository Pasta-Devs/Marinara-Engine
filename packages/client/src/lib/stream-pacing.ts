import { rafThrottle } from "./raf-throttle";

/** Time between two store writes of streamed reasoning: each one draws the whole live message again. */
const TEXT_BATCH_INTERVAL_MS = 100;
/** Time between two commits of a live reply that shows HTML: each one cleans and rebuilds the whole reply. */
const HTML_COMMIT_INTERVAL_MS = 200;

/**
 * A `rafThrottle` that leaves at least `intervalMs` between two calls. It is paced by a timer, so it also runs in a
 * hidden window, where animation frames stop.
 */
function timerThrottle<T>(apply: (value: T) => void, intervalMs: number) {
  let last = -Infinity;
  return rafThrottle<T>(
    (value) => {
      last = performance.now();
      apply(value);
    },
    (run) => Number(setTimeout(run, Math.max(0, last + intervalMs - performance.now()))),
    clearTimeout,
  );
}

/** Collects streamed text and hands it on ten times a second. Call `flush` before anything that must come after it. */
export function createTextBatch(write: (text: string) => void) {
  let waiting = "";
  const batch = timerThrottle<void>(() => {
    const text = waiting;
    waiting = "";
    write(text);
  }, TEXT_BATCH_INTERVAL_MS);
  return {
    push(text: string) {
      waiting += text;
      batch.call();
    },
    flush: batch.flush,
  };
}

/**
 * Hands on the growing text of a live reply. Plain text goes on as it comes. While the reply shows HTML its text goes
 * on about five times a second, the last piece included; text that was shortened or replaced still goes on at once.
 */
export function createLiveTextPacer(show: (text: string) => void, showsHtml: () => boolean, shown = "") {
  const commits = timerThrottle<string>((text) => {
    shown = text;
    show(text);
  }, HTML_COMMIT_INTERVAL_MS);
  return {
    next(text: string) {
      if (text === shown) {
        commits.cancel();
        return;
      }
      commits.call(text);
      if (!showsHtml() || !text.startsWith(shown)) commits.flush();
    },
    stop: commits.cancel,
  };
}
