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

import * as vm from "node:vm";
import { logger } from "../../lib/logger.js";

/** Default per-call timeout for a single regex.test against chat context, in ms. */
export const DEFAULT_REGEX_TIMEOUT_MS = 50;

const TEST_SCRIPT = new vm.Script("new RegExp(__pattern, __flags).test(__text)");
const REPLACE_SCRIPT = new vm.Script("__text.replace(new RegExp(__pattern, __flags), '')");
// The texts are read through a parameter: each lookup of a context global costs as much as a short test.
const MATCHING_INDEXES_SCRIPT = new vm.Script(
  "((texts, re) => { const hits = []; for (let i = 0; i < texts.length; i += 1) if (re.test(texts[i])) hits.push(i); return hits; })(__text, new RegExp(__pattern, __flags))",
);
let regexContext: vm.Context | undefined;

/**
 * Runs one regex call in a reused vm context under a hard timeout. Building a fresh
 * context costs about 0.7 ms; reusing one costs about 0.14 ms, which lets every prompt
 * message go through the guard.
 */
function runRegexWithTimeout(
  script: vm.Script,
  regex: RegExp,
  text: string | readonly string[],
  timeoutMs: number,
): unknown {
  regexContext ??= vm.createContext({});
  const inputs = regexContext as Record<string, unknown>;
  inputs.__pattern = regex.source;
  inputs.__flags = regex.flags;
  inputs.__text = text;
  try {
    return script.runInContext(regexContext, { timeout: timeoutMs, displayErrors: false });
  } finally {
    inputs.__text = "";
  }
}

/** Build a regex executor that runs `regex.test(text)` under a vm timeout. */
export function createTimeoutRegexExecutor(timeoutMs: number = DEFAULT_REGEX_TIMEOUT_MS) {
  return function vmRegexExecutor(regex: RegExp, text: string): boolean {
    // We recompile inside the vm so the interrupt check is wired through the
    // vm context's regex execution.
    try {
      return Boolean(runRegexWithTimeout(TEST_SCRIPT, regex, text, timeoutMs));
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

/** Build a guard that proves `text.replace(regex, "")` returns within a vm timeout. */
export function createTimeoutRegexReplaceGuard(timeoutMs: number = DEFAULT_REGEX_TIMEOUT_MS) {
  return function vmRegexReplaceGuard(regex: RegExp, text: string): boolean {
    try {
      runRegexWithTimeout(REPLACE_SCRIPT, regex, text, timeoutMs);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("timed out")) {
        logger.warn(
          "Regex script /%s/%s exceeded %dms replace timeout against prompt text (length=%d) — script will be skipped",
          regex.source,
          regex.flags,
          timeoutMs,
          text.length,
        );
        return false;
      }
      throw err;
    }
  };
}

/** Default replacement guard used by regex-application.ts. */
export const vmRegexReplaceGuard = createTimeoutRegexReplaceGuard();

/**
 * The indexes of the texts `regex` matches, all tested in one vm call under a hard timeout, so a pattern that
 * backtracks without end stops instead of stalling the event loop. Throws "Script execution timed out" when it runs out.
 */
export function matchingIndexesWithTimeout(regex: RegExp, texts: readonly string[], timeoutMs: number): number[] {
  return [...(runRegexWithTimeout(MATCHING_INDEXES_SCRIPT, regex, texts, timeoutMs) as number[])];
}
