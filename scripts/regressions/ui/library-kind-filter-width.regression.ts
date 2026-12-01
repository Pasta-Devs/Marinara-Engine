// Library > Assets on a 744 px tablet: the kind filter read "All sources (1" because the toolbar's sort cap
// (max-width 8.25rem on every toolbar select) also capped it. The kind filter is as wide as its label, up to the
// toolbar line (which wraps first), on tablets and phones (QC fix round 3).
// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../../../packages/client/src/styles/overhaul-mobile.css", import.meta.url), "utf8");

// Every rule that names the toolbar's kind filter, with its declarations.
const rules = [...css.matchAll(/([^{}]*\.ovm-lp-filter--tools[^{}]*)\{([^{}]*)\}/gu)].map(([, selector, body]) => ({
  selector: selector!.trim(),
  body: body!,
}));
const base = rules.find((rule) =>
  /^:root\[data-overhaul="mobile"\] \.ov-libbar > \.ovm-lp-filter--tools:not\(#ovm-x\):not\(#ovm-y\)$/u.test(
    rule.selector.split("\n").pop()!.trim(),
  ),
);
assert.ok(base, "the kind filter has its toolbar rule");
assert.match(base.body, /max-width:\s*100%;/u, "the kind filter is not held to the sort's 8.25rem");

// The sort's cap is still there, and nothing caps the kind filter below its label again.
assert.match(css, /\.ov-gallery__tools > \.ov-select \{[^}]*max-width: 8\.25rem;/u, "the sort keeps its cap");
for (const rule of rules) {
  const cap = /max-width:\s*([^;]+);/u.exec(rule.body)?.[1]?.trim();
  if (cap) assert.equal(cap, "100%", `${rule.selector} does not cap the kind filter`);
}
// The line wraps before the filter would be squeezed (tablets and phones).
assert.match(css, /\.ov-libbar:has\(> \.ovm-lp-filter--tools\):not\(#ovm-x\):not\(#ovm-y\) \{\s*flex-wrap: wrap;/u);

console.log("library-kind-filter-width regression passed");
