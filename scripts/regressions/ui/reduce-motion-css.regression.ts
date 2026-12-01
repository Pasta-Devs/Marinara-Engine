import assert from "node:assert/strict";

// Reduce motion stops transitions with `transition: none` on every element. A transition longhand there (even
// `transition-duration: 0s`, let alone a tiny duration) made WebKit restyle each element about twice as slowly, which
// added about 140 ms to every tab switch on a tablet held sideways (perf pass, Nov 29). Spinners keep turning.

const { accessibilityCss } = await import("../../../packages/client/src/lib/accessibility-css.js");

const base = { lineHeight: 1, letterSpacing: 0, strongFocus: false, highContrast: false, colorBlindSafe: false };
const css = accessibilityCss({ ...base, reduceMotion: true, scheme: "dark" });
const everyElement = css.split("}").find((rule) => rule.includes("*:not(.animate-spin, .animate-spin *)"));
assert.ok(everyElement, "Reduce motion has a rule for every element except spinners");
assert.match(everyElement, /transition: none !important/u);
assert.doesNotMatch(everyElement, /transition-(duration|delay|property|timing-function)/u);
assert.match(everyElement, /animation-duration: 0\.01ms !important/u, "animations still end, so animationend fires");

assert.equal(accessibilityCss({ ...base, reduceMotion: false, scheme: "dark" }), "", "nothing is added when it is off");

// QC panel 3 p7-10: the minimum message text size leaves the name and time line alone (`1em` there is body size).
{
  const floor = accessibilityCss({ ...base, reduceMotion: true, scheme: "dark" })
    .split("}")
    .find((rule) => rule.includes("font-size: max("));
  assert.ok(floor, "message text has a minimum size");
  assert.match(floor, /:not\(\[data-mari-part="header"\] \*/u, "the message header keeps its own size");
  assert.match(floor, /\[data-mari-part="time"\]/u, "the time keeps its own size");
}

// QC panel 3 p7-02: a scroll asked for in code glides only while motion is not reduced. Every smooth scroll goes
// through lib/reduced-motion.ts, which reads the app's Reduce motion as well as the system's.
{
  const { readdirSync, readFileSync, statSync } = await import("node:fs");
  const { join } = await import("node:path");
  const root = new URL("../../../packages/client/src/", import.meta.url).pathname;
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/u.test(name) && !path.endsWith("lib/reduced-motion.ts")) {
        const text = readFileSync(path, "utf8");
        if (/behavior:\s*"smooth"|\?\s*"auto"\s*:\s*"smooth"|"smooth"\s*:\s*"auto"/u.test(text))
          offenders.push(path.slice(root.length));
      }
    }
  };
  walk(root);
  assert.deepEqual(offenders, [], "smooth scrolls ask scrollBehavior() (lib/reduced-motion.ts)");
  const helper = readFileSync(join(root, "lib/reduced-motion.ts"), "utf8");
  assert.ok(helper.includes("marinaraReducedEffects"), "the helper reads the app's own Reduce motion");
}

console.log("reduce-motion-css regression passed");
