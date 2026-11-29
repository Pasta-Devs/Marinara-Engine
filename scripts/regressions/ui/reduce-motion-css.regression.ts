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

console.log("reduce-motion-css regression passed");
