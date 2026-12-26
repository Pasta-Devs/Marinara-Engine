// Regular expressions run in a V8 vm context under a hard timeout (#10605). The engine checks for interrupts while a
// pattern runs, so one that backtracks without end throws "Script execution timed out." instead of stalling the event
// loop. services/lorebook/regex-timeout.ts decides what a timeout means for its callers.
import * as vm from "node:vm";

const SCRIPTS = {
  test: new vm.Script("new RegExp(__pattern, __flags).test(__text)"),
  replace: new vm.Script("__text.replace(new RegExp(__pattern, __flags), '')"),
  // The texts are read through a parameter: each lookup of a context global costs as much as a short test.
  matchingIndexes: new vm.Script(
    "((texts, re) => { const hits = []; for (let i = 0; i < texts.length; i += 1) if (re.test(texts[i])) hits.push(i); return hits; })(__text, new RegExp(__pattern, __flags))",
  ),
};
// Each text starts from lastIndex 0, where a sticky pattern would otherwise start from its last match.
const REPLACE_EACH = new vm.Script(
  "((texts, re, progress) => { for (const text of texts) { re.lastIndex = 0; text.replace(re, ''); progress.done += 1; } })(__text, new RegExp(__pattern, __flags), __progress)",
);
let regexContext: vm.Context | undefined;

/**
 * Runs one regex call in a reused vm context under a hard timeout. Building a fresh
 * context costs about 0.7 ms; reusing one costs about 0.14 ms, which lets every prompt
 * message go through the guard. The regex is compiled again inside the vm, so the interrupt
 * check is wired through the vm context's regex execution.
 */
export function runRegexWithTimeout(
  call: keyof typeof SCRIPTS,
  regex: RegExp,
  text: string | readonly string[],
  timeoutMs: number,
): unknown {
  return runInRegexContext(SCRIPTS[call], regex, text, timeoutMs);
}

/**
 * Runs `text.replace(regex, "")` on each text in order, all in one vm call under one timeout, and answers how many
 * finished: all of them, or the ones before the text it stopped at, whether time ran out there or the call failed.
 */
export function countReplacedWithTimeout(regex: RegExp, texts: readonly string[], timeoutMs: number): number {
  const progress = { done: 0 };
  try {
    runInRegexContext(REPLACE_EACH, regex, texts, timeoutMs, progress);
  } catch {
    // The caller runs the text it stopped at on its own, which says what is wrong with it.
  }
  return progress.done;
}

function runInRegexContext(
  script: vm.Script,
  regex: RegExp,
  text: string | readonly string[],
  timeoutMs: number,
  progress?: { done: number },
): unknown {
  regexContext ??= vm.createContext({});
  const inputs = regexContext as Record<string, unknown>;
  inputs.__pattern = regex.source;
  inputs.__flags = regex.flags;
  inputs.__text = text;
  inputs.__progress = progress;
  try {
    return script.runInContext(regexContext, { timeout: timeoutMs, displayErrors: false });
  } finally {
    inputs.__text = "";
  }
}
