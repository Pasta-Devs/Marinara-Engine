// A display script with a pattern isPatternSafe refuses may take a millisecond or minutes, depending on the text. Such a
// pattern never runs on the page's own thread: a worker finds its matches, and is replaced when it takes too long.
// The script loop (hooks/use-apply-regex.ts) is a generator that hands each such pattern out and takes the matches back,
// so a text is drawn in one synchronous pass once the worker's answers for it are here.
import { useCallback, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { RegexMatch } from "@marinara-engine/shared";
import { translate } from "../localization/i18n";

/** The matches, or null when the script is left out of this text. */
type Matches = readonly RegexMatch[] | null;
type SlowScript = { name: string; findRegex: string; flags: string };
/** One pattern to run on one text. `source` is the script's pattern with its macros resolved. */
type SlowRegex = { script: SlowScript; source: string; text: string };
export type RegexSteps = Generator<SlowRegex, string, Matches>;

/** How long one pattern may take on one text. */
const LIMIT_MS = 1_000;
/** A pattern stopped on this many finished texts stays off until the page is loaded again. */
const MAX_STOPS = 3;
/** How long a text is held back, or keeps its earlier drawing, before it shows without the scripts that are not ready. */
const HOLD_MS = 800;
/** Runs for a text whose macros give another text every time. */
const MAX_ROUNDS = 3;
/** A component that draws many texts (Game mode's log) is redrawn at most this often while more of them are coming. */
const REDRAW_MS = 250;
/** Characters of matches that are remembered. Thirty large panels take about two million. */
const ANSWER_CHARACTERS = 20_000_000;

// WebKit (Safari, every iOS browser) lets a regex run to its end after terminate(), so a stopped worker is only ended
// once its regex is done, and no slow pattern runs while this many are still busy. The others end it within two seconds.
const KEEPS_RUNNING = typeof navigator !== "undefined" && /AppleWebKit\/(?!537\.36)/u.test(navigator.userAgent);
const MAX_LEFT_RUNNING = 3;

// ── Scripts that were stopped ──

const scriptKey = ({ findRegex, flags }: Pick<SlowScript, "findRegex" | "flags">) => `${flags}\u0000${findRegex}`;
/** Stops on finished texts, by script. A script stopped only while a reply was written is here with 0. */
const stops = new Map<string, number>();
const stopListeners = new Set<() => void>();
const subscribeToStops = (listener: () => void) => {
  stopListeners.add(listener);
  return () => void stopListeners.delete(listener);
};

function noteStop(script: SlowScript, finishedText: boolean) {
  const first = stops.size === 0;
  const key = scriptKey(script);
  stops.set(key, (stops.get(key) ?? 0) + (finishedText ? 1 : 0));
  for (const listener of stopListeners) listener();
  if (first) toast(translate("ui.regex.tookTooLongToast", { name: script.name }));
}

/** Whether a script was stopped since the page was loaded. Editing its pattern or flags makes it a new one. */
export function useRegexTookTooLong(findRegex: string, flags: string): boolean {
  return useSyncExternalStore(
    subscribeToStops,
    useCallback(() => stops.has(scriptKey({ findRegex, flags })), [findRegex, flags]),
  );
}

// ── Answers ──

const answers = new Map<string, Matches>();
let answerCharacters = 0;
const sizeOf = (answer: Matches) =>
  (answer ?? []).reduce((sum, { match, captures }) => sum + 100 + match.length + captures.join("").length, 500);

/** Two hashes and the length stand for the text: dozens of patterns ask about texts of hundreds of kilobytes. */
function answerKey({ script, source, text }: SlowRegex): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index);
    a = Math.imul(a ^ unit, 2654435761);
    b = Math.imul(b ^ unit, 1597334677);
  }
  return `${script.flags}\u0000${source}\u0000${text.length}:${a}:${b}`;
}

function remember(key: string, answer: Matches) {
  answers.set(key, answer);
  answerCharacters += sizeOf(answer);
  for (const [oldest, old] of answers) {
    if (answerCharacters <= ANSWER_CHARACTERS) break;
    answers.delete(oldest);
    answerCharacters -= sizeOf(old);
  }
}

function recall(key: string): Matches | undefined {
  const answer = answers.get(key);
  if (answer !== undefined) {
    answers.delete(key);
    answers.set(key, answer);
  }
  return answer;
}

// ── The worker ──

let worker: Promise<Worker | null> | null = null;
let workerUnusable = typeof Worker === "undefined";
const leftRunning = new Set<Worker>();

/** Starts the worker ahead of the first message that needs it. Null where the page may not have one. */
export function warmUpRegexWorker(): Promise<Worker | null> {
  worker ??= new Promise((resolve) => {
    const fail = () => {
      workerUnusable = true;
      resolve(null);
    };
    if (workerUnusable) return fail();
    try {
      const started = new Worker(new URL("../workers/regex-matches.worker.ts", import.meta.url), { type: "module" });
      started.onmessage = () => resolve(started);
      started.onerror = fail;
    } catch {
      fail();
    }
  });
  return worker;
}

function replaceWorker(stopped: Worker) {
  worker = null;
  void warmUpRegexWorker();
  if (!KEEPS_RUNNING) return stopped.terminate();
  leftRunning.add(stopped);
  stopped.onmessage = stopped.onerror = () => {
    leftRunning.delete(stopped);
    stopped.terminate();
  };
}

/** One at a time: the queue below waits for each answer. */
async function askWorker({ script, source, text }: SlowRegex): Promise<Matches | "stopped"> {
  const asked = await warmUpRegexWorker();
  if (!asked) return null;
  return new Promise((resolve) => {
    const started = performance.now();
    let late = false;
    const finish = (answer: Matches | "stopped") => {
      clearInterval(timer);
      resolve(answer);
    };
    const timer = setInterval(() => {
      if (performance.now() - started < LIMIT_MS) return;
      // After a long task of the page the answer may be here but not read yet, so the stop waits for one more turn.
      if (!late) {
        late = true;
        return;
      }
      replaceWorker(asked);
      finish("stopped");
    }, 100);
    asked.onmessage = ({ data }: MessageEvent<Matches>) => finish(data);
    asked.onerror = () => finish(null);
    asked.postMessage({ source, flags: script.flags, text });
  });
}

// ── Drawing ──

/** Runs the scripts with what `answer` knows. Undefined when it does not know one of them. */
function runNow(steps: RegexSteps, answer: (asked: SlowRegex) => Matches | undefined): string | undefined {
  let step = steps.next();
  while (!step.done) {
    const matches = answer(step.value);
    if (matches === undefined) return undefined;
    step = steps.next(matches);
  }
  return step.value;
}

/** What is known without the worker: the earlier answer under `key`, or null for a pattern that is not to run. */
function knownMatches({ script }: SlowRegex, key?: string, leftOut?: ReadonlySet<string>): Matches | undefined {
  const scriptId = scriptKey(script);
  if (leftOut?.has(scriptId)) return null;
  const answer = key === undefined ? undefined : recall(key);
  if (answer !== undefined) return answer;
  const off = workerUnusable || leftRunning.size >= MAX_LEFT_RUNNING || (stops.get(scriptId) ?? 0) >= MAX_STOPS;
  return off ? null : undefined;
}

/** The scripts' result with the slow patterns that have an answer, and without the others. */
export const runWithKnownMatches = (steps: RegexSteps): string =>
  runNow(steps, (asked) => knownMatches(asked, answerKey(asked)) ?? null)!;

type Run = { order: number; owner: RegexDrawings; place: Place; draw: () => Promise<void> };
const queue = new Set<Run>();
let working = false;

async function work() {
  if (working) return;
  working = true;
  // The messages that are drawn together are all in the queue before the first one is picked.
  await null;
  while (queue.size > 0) {
    let next: Run | undefined;
    for (const run of queue) if (!next || run.order < next.order) next = run;
    queue.delete(next!);
    await next!.draw();
  }
  working = false;
}

type Drawn = { text: string; result: string; byWorker?: boolean };
type Place = {
  drawn?: Drawn;
  running: boolean;
  rounds: number;
  /** When the text began to wait for the worker, 0 when it is drawn. */
  waitingSince: number;
  held?: boolean;
  timer?: ReturnType<typeof setTimeout>;
  /** Scripts stopped while this reply was written. They are tried again on the finished text. */
  leftOut: Set<string>;
};

/** The last drawing of a reply that was being written. The saved message starts with it, in another component. */
let lastLive: Drawn | undefined;

export type RegexDrawing = {
  /** Which of the component's texts this is. A new text in the same place keeps the old drawing until it is ready. */
  place: string;
  text: string;
  /** The lowest goes first. */
  order: number;
  /** The reply is still being written. */
  live?: boolean;
  /** Answer with the text without the missing scripts, rather than with nothing, while it is held back. */
  raw?: boolean;
};

/** One component's texts. `redraw` has to make it ask for them again. */
export class RegexDrawings {
  private closed = false;
  private places = new Map<string, Place>();
  private running = 0;
  private redrawnAt = 0;

  constructor(private redraw: () => void) {}

  /** An effect: what the component still waits for is dropped when it goes, and asked for again if it comes back. */
  open = () => {
    if (this.closed) this.redraw();
    this.closed = false;
    return () => {
      this.closed = true;
      for (const place of this.places.values()) this.settle(place);
      for (const run of queue) {
        if (run.owner !== this) continue;
        queue.delete(run);
        this.finish(run.place);
      }
    };
  };

  /** The text in this place is not drawn with every script yet. */
  isWaiting = (place: string) => (this.places.get(place)?.waitingSince ?? 0) > 0;
  /** It was never drawn either, and is still held back. */
  isHeld = (place: string) => this.places.get(place)?.held === true;

  show({ place: name, text, order, live = false, raw = false }: RegexDrawing, steps: () => RegexSteps): string {
    const place = this.places.get(name) ?? { running: false, rounds: 0, waitingSince: 0, leftOut: new Set() };
    this.places.set(name, place);
    if (!live) place.leftOut.clear();
    else if (place.drawn?.byWorker && place.drawn.text === text) return place.drawn.result;

    // A reply that is being written is another text a moment later, so its answers are not kept.
    const known = (asked: SlowRegex) => knownMatches(asked, live ? undefined : answerKey(asked), place.leftOut);
    const result = runNow(steps(), known);
    if (result !== undefined) {
      place.drawn = { text, result };
      place.rounds = 0;
      this.settle(place);
      return result;
    }

    if (!place.running) {
      if (!live && ++place.rounds > MAX_ROUNDS) {
        this.settle(place);
        return place.drawn?.text === text ? place.drawn.result : runWithKnownMatches(steps());
      }
      place.running = true;
      this.running += 1;
      queue.add({
        order: live ? -1 : order,
        owner: this,
        place,
        draw: () => this.draw(place, text, live, steps()),
      });
      void work();
    }

    const now = performance.now();
    place.waitingSince ||= now;
    if (!live && !place.drawn && order === 0 && lastLive && startsLike(text, lastLive.text)) place.drawn = lastLive;
    if (live && place.drawn) return place.drawn.result;
    const waited = now - place.waitingSince;
    place.held = waited < HOLD_MS && !place.drawn;
    if (waited < HOLD_MS) {
      place.timer ??= setTimeout(() => {
        place.timer = undefined;
        this.redraw();
      }, HOLD_MS - waited);
      if (place.drawn) return place.drawn.result;
      if (!raw) return "";
    }
    return runNow(steps(), (asked) => known(asked) ?? null)!;
  }

  private finish(place: Place) {
    place.running = false;
    this.running -= 1;
  }

  private settle(place: Place) {
    place.waitingSince = 0;
    place.held = false;
    clearTimeout(place.timer);
    place.timer = undefined;
  }

  private async draw(place: Place, text: string, live: boolean, steps: RegexSteps) {
    let step = steps.next();
    while (!step.done && !this.closed) {
      const asked = step.value;
      const key = live ? undefined : answerKey(asked);
      let matches = knownMatches(asked, key, place.leftOut);
      if (matches === undefined) {
        const answer = await askWorker(asked);
        matches = answer === "stopped" ? null : answer;
        if (answer === "stopped") {
          noteStop(asked.script, !live);
          if (live) place.leftOut.add(scriptKey(asked.script));
        }
        if (key !== undefined && !workerUnusable) remember(key, matches);
      }
      step = steps.next(matches);
    }
    this.finish(place);
    if (!step.done || this.closed) return;
    place.drawn = { text, result: step.value, byWorker: true };
    if (live) {
      lastLive = place.drawn;
      this.settle(place);
    }
    if (this.running > 0 && performance.now() - this.redrawnAt < REDRAW_MS) return;
    this.redrawnAt = performance.now();
    this.redraw();
  }
}

function startsLike(text: string, live: string): boolean {
  const start = live.trimStart().slice(0, 200);
  return start !== "" && text.trimStart().startsWith(start);
}
