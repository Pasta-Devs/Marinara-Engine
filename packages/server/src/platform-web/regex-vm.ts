// platform/regex-vm.ts for the phone build (#11270). A web view has no vm module and cannot stop its own RegExp engine
// mid-match, and every caller needs its answer at once, so the pattern runs in platform-web/bounded-regex.ts: a
// matcher that follows the specification's rules, reads the clock as it goes and throws Node's vm timeout error once
// `timeoutMs` has passed. The answers are Node's: the same matches, lastIndex steps and replacements.
//
// "test" and "matchingIndexes" answer from the matcher itself, so it may take V8's shortcuts (it skips places no
// match can start at, and paths too long for the input). "replace" is a guard: regex-application.ts runs the web
// view's own RegExp after it passes, so it runs with no shortcuts and tries every path a plain backtracking engine
// tries. A pattern that passes in time then takes no more steps in the web view's engine, each of them faster.
//
// ponytail: the matcher is slower than the web view's own engine. A pattern that reads its way through the text
// (/\w+ing\b/g over 23,000 characters) takes about 3 ms here against 0.15 ms in Node's vm, so on a very long text an
// ordinary pattern can run out of time where Node finishes, and then fails as a timeout does. Upgrade path: once the
// core runs in a worker of a cross-origin isolated page, run the native RegExp in a second worker, wait for it with
// Atomics.wait and terminate it on the deadline.
import type * as Platform from "../platform/regex-vm.js";
import { BoundedRegExp, type Budget } from "./bounded-regex.js";
import { outOfRange } from "./out-of-range.js";
import type { WebVersionOf } from "./shape.js";
import type * as Web from "./regex-vm.js";

export type Shape = WebVersionOf<typeof Web, typeof Platform>;

/** AdvanceStringIndex: past one character, a whole surrogate pair in Unicode mode. */
function advance(input: string, index: number, unicode: boolean): number {
  if (!unicode || index + 1 >= input.length) return index + 1;
  return input.codePointAt(index)! > 0xffff ? index + 2 : index + 1;
}

/** `text.replace(regex, "")`: every match removed when the pattern is global, else the first. */
function replaceWithNothing(regex: BoundedRegExp, text: string): string {
  const matches: Array<[number, number]> = [];
  if (regex.global) {
    regex.lastIndex = 0;
    for (let match = regex.exec(text); match; match = regex.exec(text)) {
      matches.push(match);
      if (match[0] === match[1]) regex.lastIndex = advance(text, regex.lastIndex, regex.unicode);
    }
  } else {
    const match = regex.exec(text);
    if (match) matches.push(match);
  }
  let result = "";
  let next = 0;
  for (const [start, end] of matches) {
    if (start < next) continue;
    result += text.slice(next, start);
    next = end;
  }
  return result + text.slice(next);
}

/** The matcher for one call, whose time starts now. */
function boundedFor(regex: RegExp, timeoutMs: number, shortcuts: boolean): BoundedRegExp {
  // Node's vm takes a whole number of milliseconds from 1 up, and says so in these words.
  if (!Number.isInteger(timeoutMs)) throw outOfRange("options.timeout", "an integer", timeoutMs);
  if (timeoutMs < 1 || timeoutMs > 4_294_967_295) {
    throw outOfRange("options.timeout", ">= 1 && <= 4294967295", timeoutMs);
  }
  const budget: Budget = { timeoutMs, deadline: performance.now() + timeoutMs };
  return new BoundedRegExp(regex.source, regex.flags, budget, shortcuts);
}

export const runRegexWithTimeout: typeof Platform.runRegexWithTimeout = (call, regex, text, timeoutMs) => {
  const bounded = boundedFor(regex, timeoutMs, call !== "replace");
  if (call === "test") return bounded.test(String(text));
  if (call === "replace") {
    if (typeof text !== "string") throw new TypeError("__text.replace is not a function");
    return replaceWithNothing(bounded, text);
  }
  const hits: number[] = [];
  for (let index = 0; index < text.length; index += 1) if (bounded.test(String(text[index]))) hits.push(index);
  return hits;
};

export const countReplacedWithTimeout: typeof Platform.countReplacedWithTimeout = (regex, texts, timeoutMs) => {
  let done = 0;
  try {
    // As for "replace" above: no shortcuts, since the web view's own RegExp runs once this has passed.
    const bounded = boundedFor(regex, timeoutMs, false);
    for (const text of texts) {
      if (typeof text !== "string") break;
      bounded.lastIndex = 0;
      replaceWithNothing(bounded, text);
      done += 1;
    }
  } catch {
    // As on a computer: the caller runs the text it stopped at on its own, which says what is wrong with it.
  }
  return done;
};
