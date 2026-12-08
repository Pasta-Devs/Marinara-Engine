// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
/**
 * While a rule like `x:not(:has(> *))` or `x:not(:has(> div))` is in the page, WebKit restyles everything under an
 * element whenever an element its argument could match is added to it, even when the rule itself can't apply (its
 * :root attribute is off). Every menu, tooltip or toast added to <body> then restyled the whole page: 100-120 ms each
 * on an iPad sideways with Chat settings open (Dec 8). The stylesheets the app always loads must not have one; the
 * Chat widget text-color leaves live in chat-widget-text-leaves.css, which is added only while a text color is set.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const stylesDir = new URL("../../../packages/client/src/styles/", import.meta.url);
const sheets = [
  ...readdirSync(stylesDir).filter((name) => name.endsWith(".css")),
  ...readdirSync(new URL("themes/", stylesDir))
    .filter((name) => name.endsWith(".css") && name !== "chat-widget-text-leaves.css")
    .map((name) => `themes/${name}`),
];
assert.ok(sheets.includes("globals.css") && sheets.includes("overhaul.css"), "found the stylesheets");

// A negated :has() whose argument is `*` or a bare container element (what a menu, tooltip or toast is added as).
// ponytail: `:not(:has(button))` rules cost the same when a bare <button> is added to <body>, which the app does not do
// today; three remain (composer chips, Chat settings notes, lorebook stats). Upgrade: mark those elements instead.
const broadNegatedHas = /:not\(\s*:has\(\s*>?\s*(\*|(?:div|span|p|section|li|ul|ol|a|label)(?![\w.#[:-]))/giu;
const offenders: string[] = [];
for (const sheet of sheets) {
  const css = readFileSync(new URL(sheet, stylesDir), "utf8").replace(/\/\*[\s\S]*?\*\//gu, "");
  for (const match of css.matchAll(broadNegatedHas)) {
    const line = css.slice(0, match.index).split("\n").length;
    offenders.push(`${sheet}:${line} ${match[0].replace(/\s+/gu, " ")}`);
  }
}
assert.deepEqual(offenders, [], "no always-loaded rule negates a :has() that any added element can match");

// The pattern does catch the shapes that cost a whole-page restyle, and leaves narrow ones alone.
const caught = (selector: string) => new RegExp(broadNegatedHas.source, "iu").test(selector);
assert.ok(caught("section:not(:has(> div))"));
assert.ok(caught(".x :is(p, span):not(\n  :has(> *),\n  [class*='bg-'])"));
assert.ok(caught("a:not(:has(*))"));
assert.ok(!caught("section:has(> div)"), "a plain :has() is cheap");
assert.ok(!caught(".x:not(:has(> .mari-editor-shell))"), "a class argument is cheap");
assert.ok(!caught(".x:not(:has(> div.zz))"));

// The leaves sheet keeps the rules it took over.
const leaves = readFileSync(new URL("themes/chat-widget-text-leaves.css", stylesDir), "utf8");
assert.match(leaves, /@layer components \{\s*:root\[data-chat-widget-colors~="text"\]/u);
assert.match(leaves, /:root\[data-chat-widget-apply-colors="true"\]\[data-chat-widget-colors~="text"\]/u);

console.log("No always-loaded :not(:has(> …)) rule that restyles the page on each added element: ok");
