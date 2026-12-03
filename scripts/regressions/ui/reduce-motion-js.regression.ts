import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// QC panel 4 #39: code that animates by itself honours the app's Reduce motion, not only the system's. A raw
// matchMedia("(prefers-reduced-motion…") check misses the in-app switch: use prefersReducedMotion() from
// lib/reduced-motion.ts, or useReducedAmbientEffects() for a live value.
// regression-layout: source-path a raw matchMedia call anywhere in the client is the bug, so every source file's text is scanned, and the !important transitions are stylesheet rules.

const { prefersReducedMotion, scrollBehavior } = await import("../../../packages/client/src/lib/reduced-motion.js");
const page = globalThis as { document?: unknown; window?: unknown };
const pageMarked = (marked: boolean, system: boolean) => {
  page.document = { documentElement: { dataset: marked ? { marinaraReducedEffects: "true" } : {} } };
  page.window = { matchMedia: () => ({ matches: system }) };
};
pageMarked(true, false);
assert.equal(prefersReducedMotion(), true, "the app's Reduce motion is enough");
assert.equal(scrollBehavior("smooth"), "auto", "and a smooth scroll jumps");
pageMarked(false, true);
assert.equal(prefersReducedMotion(), true, "so is the system's");
pageMarked(false, false);
assert.equal(prefersReducedMotion(), false);
assert.equal(scrollBehavior("smooth"), "smooth");
delete page.document;
delete page.window;

const root = fileURLToPath(new URL("../../../packages/client/src/", import.meta.url));
// These read the query on purpose: the helpers themselves, App.tsx (it also passes the in-app switch on) and
// use-generate.ts (it also reads reduceAmbientEffects).
const allowed = new Set([
  "lib/reduced-motion.ts",
  "hooks/use-reduced-ambient-effects.ts",
  "App.tsx",
  "hooks/use-generate.ts",
]);

function* sources(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* sources(path);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\./.test(name)) yield path;
  }
}

const offenders: string[] = [];
for (const path of sources(root)) {
  const file = relative(root, path).replace(/\\/g, "/");
  if (allowed.has(file)) continue;
  if (/matchMedia\??\.?\(\s*["'`]\(prefers-reduced-motion/.test(readFileSync(path, "utf8"))) offenders.push(file);
}
assert.deepEqual(offenders, [], "these read only the system's reduced motion; use lib/reduced-motion.ts");

// The CSS transitions marked !important beat the in-app kill rule, so each has its own off switch.
const css = (name: string) => readFileSync(join(root, "styles", name), "utf8");
assert.match(
  css("omnibar.css"),
  /\[data-marinara-reduced-effects="true"\] \.mari-pull-fadeout \{\s*transition: none !important;/,
);
assert.match(
  css("overhaul.css"),
  /\[data-marinara-reduced-effects="true"\] \.ov-flash\.ov-flash--out \{\s*transition: none !important;/,
);
// A reduced-motion rule that swaps in a still look applies with the in-app switch too.
assert.match(css("mari.css"), /\[data-marinara-reduced-effects="true"\] \.mari-status-shimmer\[data-active="true"\]/);

console.log("reduce motion in code: ok");
