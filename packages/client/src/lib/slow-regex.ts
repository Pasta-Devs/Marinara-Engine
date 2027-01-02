// A display script with a pattern isPatternSafe refuses may take a millisecond or minutes, depending on the text. Such a
// pattern never runs on the page's own thread: a worker finds its matches, and is replaced when it takes too long.
// The script loop (hooks/use-apply-regex.ts) is a generator that hands each such pattern out and takes the matches back.
// A text without such a pattern runs through it at once. The others are drawn one after another, and then shown.
import { useCallback, useSyncExternalStore } from "react";
import { toast } from "sonner";
import type { RegexMatch } from "@marinara-engine/shared";
import { translate } from "../localization/i18n";
import { readStoredText, writeStoredText } from "./stored-settings";

/** Null leaves the script out of this text. */
type Matches = readonly RegexMatch[] | null;
type ResolveMacros = (value: string) => string;
type SlowScript = { name: string; findRegex: string; flags: string };
/** One pattern to run on one text. `source` is the script's pattern with its macros resolved. */
type SlowRegex = { script: SlowScript; source: string; text: string };
export type RegexSteps = Generator<SlowRegex, string, Matches>;

/** How long one pattern may take on one text. */
const LIMIT_MS = 1_000;
/** A pattern stopped on this many finished texts stays off until the page is loaded again. */
const MAX_STOPS = 3;
/**
 * When one text takes longer than this, those still held back show without the scripts that are not ready. Longer than
 * one stop, or a text would show raw for a moment and then be drawn.
 */
const HOLD_MS = 1_500;
/** Runs one after another for a text whose macros give something else every time. */
const MAX_ROUNDS = 3;
/** A component that draws many texts (Game mode's log) is redrawn at most this often while more of them are coming. */
const REDRAW_MS = 250;
/** Characters of finished drawings that are remembered. A reply made of large panels takes up to 400,000. */
const DRAWN_CHARACTERS = 20_000_000;

// WebKit (Safari, every iOS browser) lets a regex run to its end after terminate(), so a stopped worker is only ended
// once its regex is done. Until then that script does not run, and no slow one does while this many are still busy.
// The other browsers end it within a few seconds.
const KEEPS_RUNNING = typeof navigator !== "undefined" && /AppleWebKit\/(?!537\.36)/u.test(navigator.userAgent);
const MAX_LEFT_RUNNING = 3;

// ── Scripts that were stopped ──

const scriptKey = ({ findRegex, flags }: Pick<SlowScript, "findRegex" | "flags">) => `${flags}\u0000${findRegex}`;
/**
 * The finished texts each script was stopped on. A script stopped only while a reply was written, or in the editor's
 * Live test, is here with none.
 */
const stops = new Map<string, Set<string>>();
const stopListeners = new Set<() => void>();
const subscribeToStops = (listener: () => void) => {
  stopListeners.add(listener);
  return () => void stopListeners.delete(listener);
};

function noteStop({ script, text }: SlowRegex, counts: boolean) {
  const first = stops.size === 0;
  const key = scriptKey(script);
  const texts = stops.get(key) ?? new Set();
  stops.set(key, counts ? texts.add(text) : texts);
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

// ── The worker ──

let worker: Promise<Worker | null> | null = null;
let workerUnusable = typeof Worker === "undefined";
/** Stopped workers that are still busy, each with the script it is at. */
const leftRunning = new Map<Worker, string>();
/** How many of them have ended since. A drawing that went without a script they were at is made again after that. */
let ended = 0;
/** The components with such a drawing. */
const waitingForEnd = new Set<() => void>();

/** The worker, started by the first call. Null where the page may not have one. */
function startWorker(): Promise<Worker | null> {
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

/** Whether this browser's last look at the scripts found slow ones. Their texts wait for the scripts after a reload. */
const EXPECTED_KEY = "marinara-slow-regexes";
let expected = readStoredText(EXPECTED_KEY) === "true";

/** Says whether the scripts hold slow patterns, and starts the worker ahead of the first message that needs it. */
export function expectSlowRegexes(slow: boolean) {
  if (slow) void startWorker();
  if (slow === expected) return;
  expected = slow;
  writeStoredText(EXPECTED_KEY, String(slow));
}

function replaceWorker(stopped: Worker, script: SlowScript) {
  worker = null;
  void startWorker();
  if (!KEEPS_RUNNING) return stopped.terminate();
  leftRunning.set(stopped, scriptKey(script));
  stopped.onmessage = stopped.onerror = () => {
    leftRunning.delete(stopped);
    stopped.terminate();
    ended += 1;
    const redraws = [...waitingForEnd];
    waitingForEnd.clear();
    for (const redraw of redraws) redraw();
  };
}

/** One at a time: the queue below waits for each answer. */
async function askWorker({ script, source, text }: SlowRegex): Promise<Matches | "stopped"> {
  const asked = await startWorker();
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
      replaceWorker(asked, script);
      finish("stopped");
    }, 100);
    asked.onmessage = ({ data }: MessageEvent<Matches>) => finish(data);
    asked.onerror = () => finish(null);
    asked.postMessage({ source, flags: script.flags, text });
  });
}

// ── Drawing ──

/** Runs the scripts here, without the slow ones `leaveOut` names. Undefined when it meets another one. */
function runHere(steps: RegexSteps, leaveOut: (asked: SlowRegex) => boolean): string | undefined {
  let step = steps.next();
  while (!step.done) {
    if (!leaveOut(step.value)) return undefined;
    step = steps.next(null);
  }
  return step.value;
}

/** The scripts' result without the slow ones. */
export const runWithoutSlowRegexes = (steps: RegexSteps): string => runHere(steps, () => true)!;

/** Whether a slow pattern is not to run on this text any more. */
function isOff({ script, text }: SlowRegex): boolean {
  const stoppedOn = stops.get(scriptKey(script));
  return workerUnusable || (!!stoppedOn && (stoppedOn.size >= MAX_STOPS || stoppedOn.has(text)));
}

/** Whether it has to wait until a stopped worker has ended. */
const isBusy = ({ script }: SlowRegex): boolean =>
  leftRunning.size >= MAX_LEFT_RUNNING || [...leftRunning.values()].includes(scriptKey(script));

type Run = { place: Place; draw: () => Promise<void> };
const queue = new Set<Run>();
let working = false;
/** When the queue last started or finished a text. */
let workedAt = 0;
const orderOf = ({ place: { wanted } }: Run) => (wanted!.drawing.live ? -1 : wanted!.drawing.order);

async function work() {
  if (working) return;
  working = true;
  // The messages that are drawn together are all in the queue before the first one is picked.
  await null;
  while (queue.size > 0) {
    let next: Run | undefined;
    for (const run of queue) if (!next || orderOf(run) < orderOf(next)) next = run;
    queue.delete(next!);
    workedAt = performance.now();
    await next!.draw();
    workedAt = performance.now();
  }
  working = false;
}

type Drawn = {
  text: string;
  result: string;
  live?: boolean;
  at: number;
  /** What a finished text's drawing depended on besides the text. With the same again it is the same drawing. */
  inputs?: readonly unknown[];
  macros?: readonly (readonly [macro: string, value: string])[];
  /** What `ended` was when a script had to be left out because it was busy. */
  leftOutAt?: number;
};
type Place = {
  drawn?: Drawn;
  /** The last one asked for. The worker starts with it when its turn comes. */
  wanted?: { drawing: RegexDrawing; steps: (resolveMacros?: ResolveMacros) => RegexSteps };
  /** Waiting for the worker, or in it. */
  run?: Run;
  rounds: number;
  /** When the text began to wait for the worker, 0 when it is drawn. */
  waitingSince: number;
  held?: boolean;
  timer?: ReturnType<typeof setTimeout>;
  /** Scripts stopped while this reply was written. They are tried again on the finished text. */
  leftOut: Set<string>;
};

/** Finished drawings by text, so a chat that is opened again does not wait. */
const remembered = new Map<string, Drawn>();
let rememberedCharacters = 0;

function remember(drawn: Drawn) {
  rememberedCharacters += drawn.result.length - (remembered.get(drawn.text)?.result.length ?? 0);
  remembered.delete(drawn.text);
  remembered.set(drawn.text, drawn);
  for (const [text, { result }] of remembered) {
    if (rememberedCharacters <= DRAWN_CHARACTERS) break;
    remembered.delete(text);
    rememberedCharacters -= result.length;
  }
}

/** The last drawing of a reply that was being written. The saved message starts with it, in another component. */
let lastLive: { chatId: string; drawn: Drawn } | undefined;

export type RegexDrawing = {
  /** Which of the component's texts this is. A new text in the same place keeps the old drawing until it is ready. */
  place: string;
  text: string;
  /** The lowest goes first. */
  order: number;
  /** The reply is still being written. */
  live?: boolean;
  /** A try in the editor, which does not turn the script off in the chats. */
  trial?: boolean;
  /** The chat this message is in. */
  chatId?: string | null;
  /** Answer with the text without the missing scripts, rather than with nothing, while it is held back. */
  raw?: boolean;
  /** Everything the result depends on besides the text and its macros. */
  inputs: readonly unknown[];
  resolveMacros?: ResolveMacros;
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
      waitingForEnd.delete(this.redraw);
      for (const place of this.places.values()) {
        this.settle(place);
        if (place.run && queue.delete(place.run)) this.finish(place);
      }
    };
  };

  /** The text in this place is not drawn with every script yet. */
  isWaiting = (place: string) => (this.places.get(place)?.waitingSince ?? 0) > 0;
  /** It was never drawn either, and is still held back. */
  isHeld = (place: string) => this.places.get(place)?.held === true;

  show = (drawing: RegexDrawing, steps: (resolveMacros?: ResolveMacros) => RegexSteps): string => {
    const { text, order, live = false, raw = false, chatId, resolveMacros } = drawing;
    const place = this.place(drawing.place);
    if (!live) place.leftOut.clear();
    const drawn = this.current(place, drawing);
    if (drawn) {
      place.drawn = drawn;
      this.settle(place);
      return drawn.result;
    }
    const result = runHere(
      steps(resolveMacros),
      (asked) => place.leftOut.has(scriptKey(asked.script)) || isOff(asked) || this.waitsForEnd(asked),
    );
    if (result !== undefined) {
      place.drawn = { text, result, at: 0 };
      this.settle(place);
      return result;
    }

    place.wanted = { drawing, steps };
    if (!place.run) {
      place.run = { place, draw: () => this.draw(place) };
      queue.add(place.run);
      this.running += 1;
      void work();
    }
    place.waitingSince ||= performance.now();
    if (!live && !place.drawn && order === 0 && chatId && lastLive?.chatId === chatId) {
      if (startsLike(text, lastLive.drawn.text)) place.drawn = lastLive.drawn;
    }
    if (place.drawn && (live || this.holdBack(place))) return place.drawn.result;
    if (this.holdBack(place) && !raw) return "";
    return runWithoutSlowRegexes(steps(resolveMacros));
  };

  /** The text while the scripts are still on their way from the server. */
  showBeforeScripts = ({ place: name, text, live, raw }: RegexDrawing): string => {
    const place = this.place(name);
    if (expected && !live) {
      void startWorker();
      place.waitingSince ||= performance.now();
      if (this.holdBack(place)) return raw ? text : "";
    }
    // From here on the text is on the page, and stays there until it is drawn with every script.
    place.drawn = { text, result: text, at: 0 };
    return text;
  };

  private place(name: string): Place {
    let place = this.places.get(name);
    if (!place) this.places.set(name, (place = { rounds: 0, waitingSince: 0, leftOut: new Set() }));
    return place;
  }

  /** The worker's drawing, when running the scripts again would only repeat it. */
  private current(place: Place, { text, live, inputs, resolveMacros }: RegexDrawing): Drawn | undefined {
    const drawn = place.drawn?.text === text ? place.drawn : live ? undefined : remembered.get(text);
    if (drawn?.leftOutAt !== undefined) {
      if (drawn.leftOutAt !== ended) return undefined;
      waitingForEnd.add(this.redraw);
    }
    if (live) return drawn?.live ? drawn : undefined;
    if (!drawn?.macros || !drawn.inputs?.every((input, index) => input === inputs[index])) return undefined;
    if (drawn.macros.every(([macro, value]) => resolveMacros?.(macro) === value)) return drawn;
    if (performance.now() - drawn.at > HOLD_MS) place.rounds = 0;
    place.rounds += 1;
    return place.rounds < MAX_ROUNDS ? undefined : drawn;
  }

  /** Whether the text is still held back, or keeps its earlier drawing. It is asked for again when that is over. */
  private holdBack(place: Place): boolean {
    const waited = performance.now() - Math.max(place.waitingSince, workedAt);
    place.held = waited < HOLD_MS && !place.drawn;
    if (waited >= HOLD_MS) return false;
    place.timer ??= setTimeout(() => {
      place.timer = undefined;
      this.redraw();
    }, HOLD_MS - waited);
    return true;
  }

  /** Whether the script is busy. If so, the component is redrawn once it no longer is. */
  private waitsForEnd(asked: SlowRegex): boolean {
    if (!isBusy(asked)) return false;
    waitingForEnd.add(this.redraw);
    return true;
  }

  private finish(place: Place) {
    place.run = undefined;
    this.running -= 1;
  }

  private settle(place: Place) {
    place.waitingSince = 0;
    place.held = false;
    clearTimeout(place.timer);
    place.timer = undefined;
  }

  private async draw(place: Place) {
    const { drawing, steps: makeSteps } = place.wanted!;
    const { text, live = false, trial = false, chatId, inputs, resolveMacros } = drawing;
    const macros: [string, string][] = [];
    const steps = makeSteps(
      resolveMacros &&
        ((macro) => {
          const value = resolveMacros(macro);
          macros.push([macro, value]);
          return value;
        }),
    );
    let leftOutAt: number | undefined;
    let step = steps.next();
    while (!step.done && !this.closed) {
      const asked = step.value;
      let matches: Matches = null;
      if (place.leftOut.has(scriptKey(asked.script)) || isOff(asked)) {
        // It stays out of this text.
      } else if (this.waitsForEnd(asked)) leftOutAt ??= ended;
      else {
        const answer = await askWorker(asked);
        if (answer === "stopped") {
          noteStop(asked, !live && !trial);
          if (live) place.leftOut.add(scriptKey(asked.script));
        } else matches = answer;
      }
      step = steps.next(matches);
    }
    this.finish(place);
    if (!step.done || this.closed) return;
    const made = { text, result: step.value, at: performance.now(), leftOutAt };
    place.drawn = { ...made, ...(live ? { live } : { inputs, macros }) };
    if (live) {
      if (chatId) lastLive = { chatId, drawn: place.drawn };
      this.settle(place);
    } else if (!workerUnusable) remember(place.drawn);
    if (this.running > 0 && performance.now() - this.redrawnAt < REDRAW_MS) return;
    this.redrawnAt = performance.now();
    this.redraw();
  }
}

function startsLike(text: string, live: string): boolean {
  const start = live.trimStart().slice(0, 200);
  return start !== "" && text.trimStart().startsWith(start);
}
