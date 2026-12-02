// Layouts that broke only in some starter themes or on a touch device (full UI check, Dec 2):
// - a phone's setup page scrolled sideways in wide theme fonts: a field's one grid column grew to its longest
//   unwrapped line ("Choose a character") instead of the field's width;
// - Settings on an iPad scrolled 6px sideways: a help icon's 44px touch hit area reached past the right column;
// - a theme that keeps its title ribbon whole (flex-shrink: 0 !important) pushed a phone Chat settings page's help
//   over its pin;
// - on Connections, the help beside a short "Jobs ›" took the link's taps with its touch hit area.
// regression-layout: source-path these are stylesheet rules, so the stylesheet's text is what is checked.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name: string) =>
  readFileSync(new URL(`../../../packages/client/src/styles/${name}`, import.meta.url), "utf8");
const overhaul = read("overhaul.css");
const mobile = read("overhaul-mobile.css");

/** The declarations of the rule whose selector is exactly `selector`. */
function ruleBody(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const match = new RegExp(`(?:^|[}\\n])\\s*${escaped}\\s*\\{([^{}]*)\\}`, "u").exec(css);
  assert.ok(match, `${selector} has a rule`);
  return match[1]!;
}

assert.match(
  ruleBody(overhaul, ".ov-grow"),
  /grid-template-columns:\s*minmax\(0,\s*1fr\);/u,
  "a field's column is as wide as the field, not its longest line",
);
assert.match(ruleBody(overhaul, ".ov-settings__scroll"), /overflow-x:\s*hidden;/u, "Settings never scrolls sideways");
assert.match(ruleBody(overhaul, ".ov-conn-main__jobs-help"), /margin-left:\s*0\.375rem;/u);
assert.match(ruleBody(overhaul, '[dir="rtl"] .ov-conn-main__jobs-help'), /margin-right:\s*0\.375rem;/u);

// Only the protected layer beats a theme's !important (lib/theme-css.ts).
const protectedTitle =
  /@layer mari-protected \{\s*:root\[data-overhaul="mobile"\] \.ov-cs > \.mari-window__header:has\(\.ovm-cs-head__back\) \.mari-window__title \{([^{}]*)\}/u.exec(
    mobile,
  );
assert.ok(protectedTitle, "the Chat settings page name's shrink rule is in mari-protected");
assert.match(protectedTitle[1]!, /flex-shrink:\s*1 !important;/u);
assert.match(protectedTitle[1]!, /min-width:\s*0 !important;/u);

console.log("theme-fonts-touch-layout-stylesheet regression passed");
