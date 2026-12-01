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
// through lib/reduced-motion.ts (the client's ESLint config refuses a bare "smooth"), which reads the app's Reduce
// motion as well as the system's.
{
  const { scrollBehavior } = await import("../../../packages/client/src/lib/reduced-motion.js");
  const dataset: Record<string, string> = {};
  let systemReduce = false;
  Object.defineProperty(globalThis, "document", { configurable: true, value: { documentElement: { dataset } } });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { matchMedia: (query: string) => ({ matches: systemReduce && query.includes("reduce") }) },
  });
  assert.equal(scrollBehavior(), "smooth", "scrolls glide while motion is on");
  dataset.marinaraReducedEffects = "true";
  assert.equal(scrollBehavior(), "auto", "the app's own Reduce motion makes them jump");
  assert.equal(scrollBehavior("smooth"), "auto");
  delete dataset.marinaraReducedEffects;
  systemReduce = true;
  assert.equal(scrollBehavior(), "auto", "so does the system's setting");
  assert.equal(scrollBehavior("instant"), "instant", "a jump asked for stays a jump");
}

console.log("reduce-motion-css regression passed");
