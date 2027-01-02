// Server-side execution timeout for compiled regex tests against chat context.
//
// The shared static check (isPatternSafe) catches the common ReDoS shapes before
// compilation, but expert-crafted patterns can still pass that check and explode
// on specific input. This wrapper runs the regex.test call inside a V8 vm
// context with a hard timeout — the engine inserts interrupt checks during
// regex execution, so catastrophic backtracking aborts instead of stalling the
// event loop indefinitely.
//
// On timeout: log a warning with the pattern source so the lorebook author can
// see why an entry stopped activating, and return false. We deliberately do NOT
// fall back to literal substring on timeout — the pattern compiled and may have
// matched on simpler input; substituting literal-substring semantics here would
// cause silent surprise matches.

import { logger } from "../../lib/logger.js";
import { countReplacedWithTimeout, runRegexWithTimeout } from "../../platform/regex-vm.js";

/** Default per-call timeout for a single regex.test against chat context, in ms. */
export const DEFAULT_REGEX_TIMEOUT_MS = 50;

/** Build a regex executor that runs `regex.test(text)` under a vm timeout. */
export function createTimeoutRegexExecutor(timeoutMs: number = DEFAULT_REGEX_TIMEOUT_MS) {
  return function vmRegexExecutor(regex: RegExp, text: string): boolean {
    try {
      return Boolean(runRegexWithTimeout("test", regex, text, timeoutMs));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // V8 surfaces timeouts as "Script execution timed out." — log warn and skip the entry.
      if (message.includes("timed out")) {
        logger.warn(
          "Lorebook regex /%s/%s exceeded %dms timeout against chat context (length=%d) — entry will not match this scan",
          regex.source,
          regex.flags,
          timeoutMs,
          text.length,
        );
        return false;
      }
      // Contract: non-timeout errors (rare — invalid regex would have thrown at compile time
      // upstream, before we got here) are re-thrown so testKeyword's outer try/catch can swap
      // in its literal-substring fallback. Do NOT swallow here — that catch in
      // packages/shared/src/utils/lorebook-keyword-matching.ts is the intended landing pad,
      // and silently returning false would mask a real executor-side bug.
      throw err;
    }
  };
}

/** Default executor used by keyword-scanner.ts. */
export const vmRegexExecutor = createTimeoutRegexExecutor();

/** Whether `text.replace(regex, "")` returns within the vm timeout. Anything else that goes wrong is thrown. */
function replaceFinishes(regex: RegExp, text: string, timeoutMs: number): boolean {
  try {
    runRegexWithTimeout("replace", regex, text, timeoutMs);
    return true;
  } catch (err) {
    if ((err instanceof Error ? err.message : String(err)).includes("timed out")) return false;
    throw err;
  }
}

/** Build a guard that proves `text.replace(regex, "")` returns within a vm timeout. */
export function createTimeoutRegexReplaceGuard(timeoutMs: number = DEFAULT_REGEX_TIMEOUT_MS) {
  return function vmRegexReplaceGuard(regex: RegExp, text: string): boolean {
    if (replaceFinishes(regex, text, timeoutMs)) return true;
    logger.warn(
      "Regex script /%s/%s exceeded %dms replace timeout against prompt text (length=%d) — script will be skipped",
      regex.source,
      regex.flags,
      timeoutMs,
      text.length,
    );
    return false;
  };
}

/** Default replacement guard used by regex-application.ts. */
export const vmRegexReplaceGuard = createTimeoutRegexReplaceGuard();

/** A pattern that isPatternSafe refuses is left out of a prompt once it ran out of time on this many of its messages. */
export const SLOW_PATTERN_STOPS = 3;

/** A call that got through fewer texts than this was held up by the pattern, not by the length of the chat. */
const FEW_TEXTS = 100;

/**
 * vmRegexReplaceGuard for many texts: whether `text.replace(regex, "")` returns within the timeout for each of them.
 * One vm call proves as many texts as it has time for. The text it stopped at then gets the guard, and the whole
 * timeout, to itself, so a slow text is the only one that fails, and the next call goes on with the texts after it.
 * Once the pattern has held up two calls, every text left gets a guard of its own: a pattern that is slow on every
 * text costs two timeouts more than a guard per text, however long the chat is.
 *
 * `slow` is given for a pattern that isPatternSafe refuses, and counts the texts it ran out of time on: after
 * SLOW_PATTERN_STOPS of them the texts left fail untried, and only the first one is logged.
 */
export function regexReplaceFinishes(regex: RegExp, texts: readonly string[], slow?: { stops: number }): boolean[] {
  const finishes: boolean[] = [];
  let heldUp = 0;
  while (finishes.length < texts.length) {
    if (slow && slow.stops >= SLOW_PATTERN_STOPS) {
      finishes.push(false);
      continue;
    }
    let proven = 0;
    if (heldUp < 2 && texts.length - finishes.length > 1) {
      proven = countReplacedWithTimeout(regex, texts.slice(finishes.length), DEFAULT_REGEX_TIMEOUT_MS);
      for (let index = 0; index < proven; index += 1) finishes.push(true);
      if (finishes.length === texts.length) break;
    }
    const text = texts[finishes.length]!;
    let finished = false;
    try {
      if (!slow || slow.stops === 0) finished = vmRegexReplaceGuard(regex, text);
      else finished = replaceFinishes(regex, text, DEFAULT_REGEX_TIMEOUT_MS);
      if (slow && !finished) slow.stops += 1;
    } catch {
      // Not a timeout: the pattern fails on this text, so the script is skipped for it.
    }
    finishes.push(finished);
    if (!finished || proven < FEW_TEXTS) heldUp += 1;
  }
  return finishes;
}

/**
 * The indexes of the texts `regex` matches, all tested in one vm call under a hard timeout, so a pattern that
 * backtracks without end stops instead of stalling the event loop. Throws "Script execution timed out" when it runs out.
 */
export function matchingIndexesWithTimeout(regex: RegExp, texts: readonly string[], timeoutMs: number): number[] {
  return [...(runRegexWithTimeout("matchingIndexes", regex, texts, timeoutMs) as number[])];
}
