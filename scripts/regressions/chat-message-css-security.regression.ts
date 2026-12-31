import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";
import { filterCssByMode, scopeChatCss } from "../../packages/client/src/lib/card-css.js";
import {
  neutralizeUnsafeImageSets,
  sanitizeChatMessageCss,
  scopeChatMessageCss,
  scopeCssRules,
} from "../../packages/client/src/lib/chat-message-css.js";
import { messageStyleSheet } from "../../packages/client/src/lib/message-style-sheets.js";
import { formatTextQuotes } from "../../packages/shared/src/utils/quote-format.js";
import {
  BRACKET_AND_SPACE_INPUTS,
  LINE_BREAK_INPUTS,
  MISREAD_INPUTS,
  POSITION_INPUTS,
  SECOND_CHECK_INPUTS,
  type MessageCssInput,
} from "./fixtures/message-css-inputs.js";

const clientRequire = createRequire(new URL("../../packages/client/package.json", import.meta.url));
const postcss = clientRequire("postcss") as typeof import("postcss").default;

const importedCss = sanitizeChatMessageCss(`
  @import/* separator */url("https://example.invalid/theme.css");
  @import url("data:text/css;charset=utf-8,a;b");
  .safe { background-image: url("https://example.invalid/image.png"); }
`);
assert.doesNotMatch(importedCss, /@import/iu, "shared-message CSS cannot retain imported stylesheets");
assert.match(
  importedCss,
  /background-image:\s*url\("https:\/\/example\.invalid\/image\.png"\)/u,
  "ordinary HTTPS image styling remains available",
);

const positionedCss = sanitizeChatMessageCss(`
  .indirect { --message-position: fixed; position: var(--message-position); }
  .fixed { position: sticky !important; }
  .safe { position: relative; background-position: fixed; }
`);
assert.match(positionedCss, /\.indirect\s*\{[^}]*position:static/u, "indirect position values are neutralized");
assert.match(
  positionedCss,
  /\.fixed\s*\{[^}]*position:absolute/u,
  "viewport positions remain usable inside the message box",
);
assert.match(positionedCss, /\.safe\s*\{[^}]*position:relative/u, "safe positioning remains available");
assert.match(positionedCss, /background-position:\s*fixed/u, "unrelated position properties are not rewritten");

const contentCss = sanitizeChatMessageCss(`
  .layout { align-content: center; justify-content: space-between; place-content: stretch; }
  .label::before { content: "Untrusted label"; }
`);
assert.match(contentCss, /align-content:\s*center/u, "align-content remains available");
assert.match(contentCss, /justify-content:\s*space-between/u, "justify-content remains available");
assert.match(contentCss, /place-content:\s*stretch/u, "place-content remains available");
assert.doesNotMatch(contentCss, /(?<![-\w])content\s*:/iu, "standalone content declarations remain blocked");

const quotedComment = sanitizeChatMessageCss('[data-label="/* literal */"] { color: red; }');
assert.match(quotedComment, /"\/\* literal \*\/"/u, "comment-like text inside strings remains intact");

const reconstructedStyleTag = sanitizeChatMessageCss("<sty<style>le>.safe { color: red; }</sty</style>le>");
assert.doesNotMatch(reconstructedStyleTag, /</u, "tag-like text cannot reconstruct an HTML style element");
assert.match(reconstructedStyleTag, /\\3c /u, "literal angle brackets retain their CSS meaning through escaping");

for (const reconstructingImport of [
  '@imexpression(x)port url("https://example.invalid/expression.css"); .safe { color: red; }',
  '@im@import url("https://example.invalid/nested.css");port url("https://example.invalid/outer.css"); .safe { color: red; }',
]) {
  const reconstructedCss = sanitizeChatMessageCss(reconstructingImport);
  assert.doesNotMatch(reconstructedCss, /@import\b/iu, "removed syntax cannot concatenate into an import rule");
  assert.match(reconstructedCss, /\.safe\s*\{/u, "safe CSS after a rejected import remains available");
}

const scopedCss = scopeChatMessageCss(
  '@namespace svg url("https://example.invalid/ns"); .safe { color: red; }',
  ".message-scope",
);
assert.doesNotMatch(scopedCss, /@namespace/iu, "shared-message CSS cannot retain external namespaces");
assert.match(scopedCss, /\.message-scope \.safe\s*\{/u, "ordinary message selectors remain scoped");

const globalCss = scopeChatMessageCss(
  `
    @keyframes pulse { from { opacity: 0; } to { opacity: 1; } }
    @font-face { font-family: "Story Font"; src: url("https://example.invalid/story.woff2"); }
    @property --glow { syntax: "<color>"; inherits: false; initial-value: red; }
    @page { margin: 0; }
    @counter-style app-counter { system: numeric; symbols: "X"; }
    .animated { animation: 1s pulse; font-family: "Story Font"; color: var(--glow); }
  `,
  ".message-scope",
);
assert.doesNotMatch(globalCss, /@(?:page|counter-style)\b/iu, "document-global rules cannot affect the app");
assert.doesNotMatch(globalCss, /@keyframes\s+pulse\b/iu, "message keyframe names cannot collide with app animations");
assert.match(globalCss, /@keyframes\s+mari-msg-[\w-]+-pulse\b/iu, "message animations remain available by namespace");
assert.match(globalCss, /animation:\s*1s\s+mari-msg-[\w-]+-pulse/iu, "animation references use the namespace");
assert.doesNotMatch(globalCss, /font-family:\s*"Story Font"/iu, "message fonts cannot override an app family");
assert.match(globalCss, /font-family:\s*"mari-msg-font-[^"]+"/iu, "message fonts remain available by namespace");
assert.doesNotMatch(globalCss, /@property\s+--glow\b/iu, "registered properties cannot collide with app properties");
assert.match(
  globalCss,
  /var\(--mari-msg-[\w-]+-glow\)/iu,
  "registered custom properties remain available by namespace",
);

const conditionalCss = scopeChatMessageCss(
  `
    @media (min-width: 1px) { .inside:is(.wide, .narrow), [data-label="a,b"] { color: red; } }
    @layer attacker, base;
    @layer cards { .outer { & + .outside { color: green; } :is(&, body) .outside { color: blue; } } }
    .after { color: rgb(4, 5, 6); }
  `,
  ".message-scope",
);
assert.match(
  conditionalCss,
  /@media[^{}]*\{\s*\.message-scope \.inside:is\(\.wide, \.narrow\), \.message-scope \[data-label="a,b"\]\s*\{/u,
  "conditional rules and selector-list commas remain available inside the message scope",
);
assert.match(
  conditionalCss,
  /\}\s*\.message-scope \.after\s*\{/u,
  "a selector following a retained at-rule cannot escape the message scope",
);
assert.doesNotMatch(conditionalCss, /\}\s*\.after\s*\{/u, "an at-rule closing brace cannot expose a global selector");
assert.doesNotMatch(conditionalCss, /@layer\s+attacker/u, "statement layers cannot reorder the app's cascade");
assert.match(conditionalCss, /@layer\s+mari-msg-layer-[\w-]+\s*\{/u, "named message layers remain usable by namespace");
assert.match(conditionalCss, /\.message-scope \.outer\s*\{\s*\}/u, "the safely scoped parent rule remains available");
assert.doesNotMatch(conditionalCss, /&|:is\([^)]*body|\.outside/u, "nested rules cannot select outside the message");

const malformedBraceCss = scopeChatMessageCss(
  ".inside { color: red; }} .after-malformed { color: blue; }",
  ".message-scope",
);
assert.equal(malformedBraceCss, "", "malformed CSS fails closed instead of relying on browser error recovery");
assert.doesNotMatch(malformedBraceCss, /\}\s*\.after-malformed\s*\{/u);

const indirectGlobalCss = scopeChatMessageCss(
  `
    @keyframes pulse { from { opacity: 0; } }
    @font-face { font-family: "Story Font"; src: url("https://example.invalid/story.woff2"); }
    .indirect { --animation-name: pulse; --font-name: "Story Font"; animation-name: var(--animation-name); font-family: var(--font-name); }
  `,
  ".message-scope",
);
assert.match(indirectGlobalCss, /--animation-name:\s*mari-msg-[\w-]+-pulse/u, "indirect animations remain usable");
assert.match(indirectGlobalCss, /--font-name:\s*"mari-msg-font-[^"]+"/u, "indirect custom fonts remain usable");

const rejectedGlobalIdentifiers = scopeChatMessageCss(
  `
    @keyframes "app-spin" { from { opacity: 0; } }
    @keyframes évil { from { opacity: 0; } }
    @keyframes \\31 app { from { opacity: 0; } }
    @property --évil { syntax: "<color>"; inherits: false; initial-value: red; }
    @property --app\\5f color { syntax: "<color>"; inherits: false; initial-value: red; }
    @font-face { font-family: "Harmless"; font-family: "Inter"; src: local("}"); }
  `,
  ".message-scope",
);
assert.doesNotMatch(rejectedGlobalIdentifiers, /@keyframes\s+(?:"app-spin"|évil|\\31 app)/u);
assert.doesNotMatch(rejectedGlobalIdentifiers, /@property\s+(?:--évil|--app\\5f color)/u);
assert.doesNotMatch(rejectedGlobalIdentifiers, /font-family:\s*"(?:Harmless|Inter)"/u);
assert.match(
  rejectedGlobalIdentifiers,
  /font-family:\s*"mari-msg-font-[^"]+"/u,
  "every effective font-face family is namespaced even with duplicate declarations and brace-like strings",
);

// A top-level selector that starts with a sibling combinator would match elements next to the
// message box (`.scope ~ x`) instead of inside it.
const leadingCombinatorCss = scopeChatMessageCss(
  "~ .after { color: red; } + .next { color: red; } || td { color: red; } > .child { color: green; } .kept, ~ .dropped { color: blue; }",
  ".message-scope",
);
assert.doesNotMatch(leadingCombinatorCss, /\.message-scope\s*(?:~|\+|\|\|)/u, "selectors cannot reach siblings");
assert.doesNotMatch(leadingCombinatorCss, /\.after|\.next|\btd\b|\.dropped/u, "sibling selectors are dropped");
assert.match(leadingCombinatorCss, /\.message-scope > \.child\s*\{/u, "a child selector stays inside the message");
assert.match(leadingCombinatorCss, /\.message-scope \.kept\s*\{/u, "the safe part of a selector list remains");

const spacedImportant = sanitizeChatMessageCss(".a { color: red ! important; } .b { color: blue !/**/important; }");
assert.doesNotMatch(spacedImportant, /!\s*important/iu, "spaced !important cannot force styles past the app's own");

// Card creator-notes CSS goes into a document-wide <style>, so every rule must keep the card scope.
function assertEveryRuleScoped(css: string, scope: string, message: string) {
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    if (rule.parent?.type === "atrule" && /keyframes$/iu.test((rule.parent as import("postcss").AtRule).name)) return;
    for (const selector of rule.selectors) {
      const rest = selector.slice(scope.length);
      // The scope must end at a selector boundary: `.mari-card-css-other` is a different element.
      assert.ok(selector.startsWith(scope) && /^(?:$|[\s>:[.#])/u.test(rest), `${message}: ${selector}`);
      assert.doesNotMatch(rest, /^(?:[^\s~+>]*)\s*(?:~|\+|\|\|)/u, `${message}: ${selector}`);
    }
  });
}
assert.throws(
  () => assertEveryRuleScoped(".mari-card-css-other .a { color: red }", ".mari-card-css", "prefix"),
  assert.AssertionError,
  "a class that only starts with the scope name is not inside the scope",
);

const escapedQuoteCardCss = scopeChatCss(
  '.a { --x: \\"; } .probe { color: red } .b { color: blue; content: "\\"" } .after { color: green }',
  ".mari-card-css",
);
assertEveryRuleScoped(escapedQuoteCardCss, ".mari-card-css", "an escaped quote cannot end a card rule early");
assert.match(escapedQuoteCardCss, /\.mari-card-css \.probe\s*\{/u, "rules after an escaped quote stay scoped");

for (const scope of [".mari-card-css", '.mari-card-css [data-card-css="card-1"]']) {
  const siblingCardCss = scopeChatCss(
    `~ .a { color: red } + .b { color: red } :root ~ .c { color: red } body:not(.x) + .d { color: red }
     [data-card-css] ~ .e { color: red } [data-card-css]:hover + .f { color: red } > .child { color: green }
     .g ~ .h { color: green } html .i { color: green }`,
    scope,
  );
  assertEveryRuleScoped(siblingCardCss, scope, "card selectors cannot reach siblings of the scope");
  assert.doesNotMatch(siblingCardCss, /\.[a-e]\s*\{/u, "sibling selectors are dropped");
  // In Exclusive mode [data-card-css] is the scope element itself; in Chat mode it is a descendant.
  if (scope.includes("[data-card-css=")) assert.doesNotMatch(siblingCardCss, /\.f\s*\{/u);
  else assert.match(siblingCardCss, /\.mari-card-css \[data-card-css\]:hover \+ \.f\s*\{/u);
  assert.match(siblingCardCss, /> \.child\s*\{/u, "child selectors remain");
  assert.match(siblingCardCss, /\.g ~ \.h\s*\{/u, "siblings inside the scope remain");
}

const cardAtRules = scopeChatCss(
  `@media (min-width: 1px) { .wide { color: red } }
   @keyframes spin { from { opacity: 0 } }
   @property --primary { syntax: "<color>"; inherits: false; initial-value: red; }
   .spin { animation: spin 1s; }
   .unclosed { color: red`,
  ".mari-card-css",
);
assertEveryRuleScoped(cardAtRules, ".mari-card-css", "card at-rules keep their rules scoped");
assert.match(cardAtRules, /@media[^{]*\{\s*\.mari-card-css \.wide/u, "card media queries remain");
assert.match(cardAtRules, /@keyframes mc-spin/u, "card animations remain namespaced");
assert.doesNotMatch(cardAtRules, /@property/u, "card CSS cannot register app-wide custom properties");
assert.match(cardAtRules, /\.mari-card-css \.unclosed\s*\{\s*color: red\s*\}/u, "a block left open is closed");

// Browsers end a string at a line break and read what follows as live CSS, so no line break may stay in the output.
// e2e/message-css-browser-rules.e2e.ts loads the same outputs into real browsers.
const SCOPE = ".message-scope";
function everyOutput({ sheet, style }: MessageCssInput): Array<{ path: string; css: string; attribute?: true }> {
  const outputs: Array<{ path: string; css: string; attribute?: true }> = [];
  for (const remoteUrls of [true, false]) {
    const images = remoteUrls ? "on" : "off";
    if (sheet !== undefined)
      outputs.push({ path: `<style>, remote ${images}`, css: scopeChatMessageCss(sheet, SCOPE, { remoteUrls }) });
    if (style !== undefined)
      outputs.push({
        path: `style attribute, remote ${images}`,
        css: sanitizeChatMessageCss(style, { remoteUrls }),
        attribute: true,
      });
  }
  if (sheet !== undefined) outputs.push({ path: "card", css: scopeChatCss(filterCssByMode(sheet, "roleplay"), SCOPE) });
  return outputs;
}
for (const input of LINE_BREAK_INPUTS) {
  for (const { path, css, attribute } of everyOutput(input)) {
    const label = `${input.name} (${path})`;
    assert.doesNotMatch(css, /[\n\r\f]/u, `${label}: no line break is left to end a string`);
    const read = attribute ? `${SCOPE} { ${css} }` : css;
    assertEveryRuleScoped(read, SCOPE, label);
    const root = postcss.parse(read);
    root.walkAtRules(/^(?:import|namespace)$/iu, () => assert.fail(`${label}: a stylesheet of another site stays`));
    root.walkDecls((declaration) => {
      assert.ok(
        declaration.prop.toLowerCase() !== "position" || !/fixed|sticky/iu.test(declaration.value),
        `${label}: ${declaration.toString()}`,
      );
    });
  }
}

// Other constructs that PostCSS and a browser read differently, one input for each. Reading these outputs with PostCSS
// again would repeat its mistake, so the whole text is compared; the browser spec judges every input of the fixture.
const block = "<style>, remote off";
const attribute = "style attribute, remote off";
for (const [name, path, expected] of [
  // A string that is open at the end drops the sheet, as other malformed CSS does.
  ["quote in an upper-case URL()", "<style>, remote on", ""],
  ["quote in a url() after a comma", "<style>, remote on", ""],
  ["quote in a spaced data url()", "card", ""],
  [
    "parenthesis in a data URL()",
    block,
    ".message-scope .a{b:URL(data:image/x(b) } .message-scope .leak{color:blue} .message-scope .z{--y:) }",
  ],
  ["escape after a quote in a data url()", attribute, 'background:url(data:image/x"); position:absolute; --y:""'],
  ["space between url and (", block, ""],
  ["url some words before (", "card", ""],
  ["comment after an escaped quote", attribute, '--x:\\" ; position:absolute; --y:""'],
  ["escaped slash before a star", "card", ""],
  ["U+2028 after a backslash in a string", attribute, '--x:"\\\u2028"; position:absolute; --y:""'],
  ["escape made of two escapes", attribute, "position:absolute"],
  ["url( made of two escapes", attribute, "background:none"],
  ["content made of two escapes", block, ".message-scope .a::before{ }"],
  // The string is the whole value, so the declaration goes with all of its text.
  ["content that ends inside a string, in an attribute", attribute, ""],
  ["remote url in a string cut open", attribute, ""],
  [
    "double quote in single-quoted content",
    "card",
    `.message-scope .a{content: '" ; background:\\75rl(https://e.example/x); --y:"'}`,
  ],
  ["url() left open", attribute, "background:none("],
  ["image-set() left open", attribute, "background:none("],
  ["escaped parenthesis in image-set()", attribute, "background:none"],
  ["image-set( in a string before a real one", attribute, '--x:"image-set("; background:none'],
  ["url( in a string before a real one", attribute, '--x:"url("data:image/x;background:none'],
  ["custom property block in @media", block, "@media all{}"],
  ["comment close in @media", "card", "@media all{}"],
  ["class after a custom property name", block, ".message-scope .a{}"],
  ["bare -- before a colon", "card", ".message-scope .a{}"],
  ["position after a nested rule", block, ".message-scope .a{ position:absolute; }"],
  ["position after a nested at-rule", attribute, "@media all{} position:absolute"],
  ["declarations in @scope", block, "@scope (.leak) { }"],
  ["@scope inside a rule", "card", ".message-scope{ }"],
  ["quoted keyframes name", "card", '@keyframes mc-"spin"{from{color:red}}'],
] as const) {
  const input = MISREAD_INPUTS.find((candidate) => candidate.name === name);
  assert.ok(input, `the fixture has "${name}"`);
  assert.equal(everyOutput(input).find((output) => output.path === path)?.css, expected, `${name} (${path})`);
}

// The browser spec judges the outputs of these inputs. Here only what the scoper does with their two constructs counts.
for (const input of BRACKET_AND_SPACE_INPUTS) {
  for (const { path, css } of everyOutput(input)) {
    const label = `${input.name} (${path})`;
    // PostCSS ends the prelude inside the brackets and takes the rest for a selector. Neither part may stay.
    if (input.name.includes("brackets")) assert.equal(css, "", label);
    // The character is still in front of `url(`, which makes it a function that holds a string.
    else assert.match(css, /\.message-scope [\u00a0\ufeff\u2028\u3000]url\(data:image\/x"\)/u, label);
  }
}
for (const [prelude, kept] of [
  ["@media (width > 1px) and (height > 1px), print", true],
  ["@supports (display: grid) or (not (color: red))", true],
  ['@container style(--x: "[{;")', true],
  ["@supports selector(.a[b])", false],
  ["@supports (color: red]) or (color: red)", false],
  ["@media (width > 1px))", false],
  ["@container style(--x: {})", false],
] as const) {
  for (const css of [scopeChatMessageCss(`${prelude}{.a{b:c}}`, SCOPE), scopeChatCss(`${prelude}{.a{b:c}}`, SCOPE)]) {
    if (kept) assert.equal(css, `${prelude}{${SCOPE} .a{b:c}}`, prelude);
    else assert.doesNotMatch(css, /@(?:media|supports|container)/u, prelude);
  }
}
for (const input of SECOND_CHECK_INPUTS) {
  for (const { path, css } of everyOutput(input)) {
    // A source on another site is fine while remote images are on.
    const live = path.endsWith("remote on") ? /&|~|Inter\b/u : /&|~|Inter\b|e\.example/u;
    assert.doesNotMatch(css, live, `${input.name} (${path})`);
  }
}
// `position` keeps a plain value. A browser would only know later what anything else stands for, so it becomes static.
for (const input of POSITION_INPUTS) {
  for (const { path, css } of everyOutput(input)) {
    const label = `${input.name} (${path}): ${css}`;
    // The scoper ends a value at a `;` in a string, and the sheet that leaves is malformed.
    const dropped = input.name.includes("string") && !path.startsWith("style attribute");
    if (dropped) assert.equal(css, "", label);
    else assert.match(css, /(?<![-\w])position:static(?![-\w])/u, label);
    assert.doesNotMatch(css, /(?<![-\w])position[ \t]*:(?!static(?![-\w]))/iu, label);
  }
}
for (const [position, card, message] of [
  ["static", "static", "static"],
  ["relative", "relative", "relative"],
  ["absolute", "absolute", "absolute"],
  ["sticky", "sticky", "absolute"],
  ["-webkit-sticky", "-webkit-sticky", "static"],
  ["fixed", "absolute", "absolute"],
  ["FIXED", "absolute", "absolute"],
  ["f\\69 xed", "absolute", "absolute"],
  ["/**/fixed/**/", "absolute", "absolute"],
  ["fixed!important", "absolute", "absolute"],
  ["sticky ! important", "sticky", "absolute"],
  ["Relative", "relative", "relative"],
  ["fi/**/xed", "static", "static"],
  ["f\\ixed", "absolute", "absolute"],
  ["anything", "static", "static"],
  // A card's CSS reaches the app's own elements, and there these could bring back a position that the app has fixed.
  ["inherit", "static", "inherit"],
  ["initial", "static", "initial"],
  ["revert", "static", "revert"],
  ["revert-layer", "static", "revert-layer"],
  ["unset", "static", "unset"],
] as const) {
  assert.equal(scopeChatCss(`.a{position:${position}}`, SCOPE), `${SCOPE} .a{position:${card}}`, `${position}, card`);
  assert.equal(sanitizeChatMessageCss(`position: ${position}`), `position:${message}`, `${position}, message`);
}
assert.equal(
  scopeChatCss(".a{background-position:var(--p);--position:fixed;position-area:top}", SCOPE),
  `${SCOPE} .a{background-position:var(--p);--position:fixed;position-area:top}`,
  "only position itself is checked",
);
assert.equal(
  scopeCssRules("@font-face{font-family:x;.leak{b:c}@media all{.leak{b:c}}} .a{b:c}", SCOPE),
  `@font-face{font-family:x} ${SCOPE} .a{b:c}`,
  "a font holds no rules",
);
const steps = "@keyframes k{from,to{b:c}12.5%{b:c}entry 10%{b:c}}";
assert.equal(
  scopeCssRules(steps.replace("}}", "}.leak{b:c}50%{.leak{b:c}}}"), SCOPE),
  steps.replace("}}", "}50%{}}"),
  "an animation holds its steps and nothing else",
);
assert.equal(
  scopeChatCss(`.a:is(.b,[c="["]),.d[e]:not([f],(g)){h:i} .j]{k:l} .m:is([n){o:p}`, SCOPE),
  `${SCOPE} .a:is(.b,[c="["]),${SCOPE} .d[e]:not([f],(g)){h:i}`,
  "a rule goes when the brackets of its selector do not pair",
);
for (const [images, kept] of [
  [`image-set("data:image/png;base64,AA" type("image/png") 1x, url( 'data:image/x,b' ) 2dppx)`, true],
  ["-webkit-image-set(url(data:image/x,a) 1x)", true],
  [`image-set("data:image/x" 1x, "https://e.example/x" type("a") 2x)`, false],
  [`image-set("data:image/x" 1x, url(https://e.example/x) 2x)`, false],
  [`image-set("data:image/x" 1x type(")" "https://e.example/x"))`, true],
] as const) {
  assert.equal(neutralizeUnsafeImageSets(`a{b:${images}}`), kept ? `a{b:${images}}` : "a{b:url(about:invalid)}");
}
assert.equal(
  scopeChatMessageCss(".a\\ ,~ .b{c:d} .e\\\\ ,~ .f{g:h} .i\\\n,.j\\ {k:l}", SCOPE),
  `${SCOPE} .a\\ {c:d} ${SCOPE} .e\\\\{g:h} ${SCOPE} .i\\ ,${SCOPE} .j\\ {k:l}`,
  "a trimmed selector keeps an escaped space",
);
// ChatMessage cleans its HTML twice: first with every address left in, then as the reader has set it. Results are kept, so
// the one from the first time must not answer for the second.
for (const [style, loads] of [
  [`color:red; background:url(https://e.example/x)`, true],
  [`background:URL("https://e.example/x")`, true],
  [`background:\\75rl(https://e.example/x)`, true],
  [`background:image-set("https://e.example/x" 1x)`, true],
  [`border-image:src("https://e.example/x")`, true],
  [`background-image:linear-gradient(red, blue); position:relative`, false],
] as const) {
  const first = sanitizeChatMessageCss(style);
  assert.equal(first.includes("e.example"), loads, style);
  for (const text of [first, style]) {
    const second = sanitizeChatMessageCss(text, { remoteUrls: false });
    if (loads) assert.doesNotMatch(second, /e\.example/u, text);
    else assert.equal(second, first, text);
  }
}
// A `;` or a `}` in quoted text is part of the text. Ending the declaration there left a loose quote, and the whole sheet
// went as malformed.
for (const text of ["a; b", "a } b", "a{;}b", `\\"; b`]) {
  for (const quote of [`"`, `'`]) {
    const css = `.a::after { content: ${quote}${text}${quote}; color: red } .b { color: blue }`;
    assert.equal(
      scopeChatMessageCss(css, SCOPE),
      `${SCOPE} .a::after {  ; color: red } ${SCOPE} .b { color: blue }`,
      `content with ${text}`,
    );
    assert.match(scopeChatCss(css, SCOPE), /content: ["'][^]*b["']; color: red \} [^]*color: blue/u, `card, ${text}`);
  }
}
// CSS white space is the space, the tab and the line breaks. JavaScript's `trim()` and `\s` take more.
for (const space of ["\u00a0", "\ufeff", "\u2028", "\u3000", "\v"]) {
  const label = `U+${space.charCodeAt(0).toString(16)}`;
  assert.equal(
    scopeChatMessageCss(`${space}.a,${space}.b{c:d}`, SCOPE),
    `${SCOPE} ${space}.a,${SCOPE} ${space}.b{c:d}`,
  );
  assert.equal(sanitizeChatMessageCss(`position:${space}relative`), "position:static", `${label} in a position`);
  assert.equal(sanitizeChatMessageCss(`a:\\62${space}c`), `a:b${space}c`, `${label} after a hex escape`);
  assert.equal(
    sanitizeChatMessageCss(`background:url("${space}https://e.example/x")`),
    "background:none",
    `${label} in front of an address`,
  );
  assert.doesNotMatch(
    scopeChatMessageCss(`@keyframes ${space}spin{from{b:c}} @layer ${space}q{.a{b:c}}`, SCOPE),
    /@/u,
    `${label} in a name that the whole document shares`,
  );
  assert.match(
    scopeChatCss(`@keyframes ${space}spin{from{b:c}} :root${space}.a{b:c}`, SCOPE),
    new RegExp(`@keyframes mc-${space}spin\\{.*\\} \\${SCOPE} :root${space}\\.a\\{`, "u"),
    `${label} in a card's names`,
  );
}

// PostCSS writes `<!--` out as an escape, which would turn the url() after it into a function that holds a string.
assert.equal(
  scopeChatCss('.a{--x:<!--url(data:image/x" ) } .b{color:blue}', SCOPE),
  '.message-scope .a{--x:<!--url(data:image/x" ) } .message-scope .b{color:blue}',
  "a url() after a comment opener stays a url()",
);

assert.equal(
  scopeCssRules('.a { --x: "a\nb\r\nc\fd" }\r.b { color: red }', SCOPE),
  '.message-scope .a { --x: "a b c d" } .message-scope .b { color: red }',
  "each line break is one space, CRLF too",
);
assert.equal(
  scopeChatMessageCss(".\\32\r\nxl { color: red }", SCOPE),
  ".message-scope .\\32 xl { color: red }",
  "the one white space after a hex escape stays part of the escape",
);
assert.equal(neutralizeUnsafeImageSets(`a{b:image-set("https://e.example/x" 1x`), "a{b:url(about:invalid");

assert.equal(
  scopeChatCss(".a { --x: ({) } .b { color: red }", SCOPE),
  "",
  "CSS that leaves a bracket open cannot take in the next card's rules",
);

// What looks like structure inside a string, a url() or an escape stays the author's own. SCOPE marks where it goes.
for (const css of [
  'SCOPE .a { grid-template-areas: "a } b" "/* c */"; background: url(https://e.example/a\'b.png) }',
  'SCOPE .\\32 xl\\:p-1, SCOPE .w-1\\/2 { quotes: "\\"" "\\\\" }',
  'SCOPE .a { background: url("https://e.example/a;b.png?c=(1)"), URL(data:image/png;base64,AA==) }',
  'SCOPE .a { --x: "({" [a] (b) {c: (d)}; content-visibility: auto }',
  'SCOPE .a[title="}"]:is(.b, .c)::after { mask: image-set(url(data:image/png;base64,AA==) 1x) }',
]) {
  assert.equal(scopeChatMessageCss(css.replaceAll("SCOPE ", ""), SCOPE), css.replaceAll("SCOPE", SCOPE), "valid CSS");
}
// An embedded font gets a new name, and so does every place that names it. Without quotes, the words of a name run on to
// the next comma, so `Inter Tight` and `Slab Inter` are other fonts than `Inter`. FIRST and SECOND are the new names.
const FACES = ["Inter", "Inter Mono"]
  .map((family) => `@font-face { font-family: ${family}; src: url(data:font/woff2,x) }`)
  .join(" ");
for (const [declaration, expected] of [
  [`font-family: "Inter Tight", inter, 'Inter', serif`, `font-family: "Inter Tight", FIRST, FIRST, serif`],
  ["font-family: Inter Tight, Slab Inter, Inter , Inter Mono", "font-family: Inter Tight, Slab Inter, FIRST , SECOND"],
  ["font-family: Medium Inter, Inter", "font-family: Medium Inter, FIRST"],
  ["font-family: var(--f, Inter), var(--g, Inter Tight)", "font-family: var(--f, FIRST), var(--g, Inter Tight)"],
  // In the shorthand the names come after the size and the line height.
  ["font: 16px Inter Tight, Inter", "font: 16px Inter Tight, FIRST"],
  ["font: 16px Slab Inter, Inter Mono", "font: 16px Slab Inter, SECOND"],
  ["font: 16px Medium Inter, serif", "font: 16px Medium Inter, serif"],
  ["font: italic 700 1.2em/1.5 Inter, serif", "font: italic 700 1.2em/1.5 FIRST, serif"],
  ["font: 16px / normal Inter", "font: 16px / normal FIRST"],
  ["font: bold large Inter", "font: bold large FIRST"],
  ["font: oblique 20deg large Inter", "font: oblique 20deg large FIRST"],
  ["font: x-large/normal Inter Mono", "font: x-large/normal SECOND"],
  ["font: 700 .9em Inter", "font: 700 .9em FIRST"],
  ["font: clamp(12px, 2vw, 16px) Inter", "font: clamp(12px, 2vw, 16px) FIRST"],
  ["--my-font: 16px Inter, Inter Tight", "--my-font: 16px FIRST, Inter Tight"],
] as const) {
  for (const scopeCss of [scopeChatMessageCss, scopeChatCss]) {
    const css = scopeCss(`${FACES} .a { ${declaration} }`, SCOPE);
    const [first, second] = [...css.matchAll(/@font-face \{ ?font-family: ("m(?:ari-msg|c)-font-[-\w]+")/gu)];
    assert.ok(first && second && first[1] !== second[1], `both fonts are renamed: ${css}`);
    assert.equal(
      css
        .slice(css.indexOf(`${SCOPE} .a`))
        .replaceAll(first[1]!, "FIRST")
        .replaceAll(second[1]!, "SECOND"),
      `${SCOPE} .a { ${expected} }`,
      "a renamed font is renamed only where the whole name stands",
    );
  }
}

// The CSS of a chat message, which may hold controls: `sanitizeChatHtml` gives its names a prefix and renames its
// `data-*` attributes, and the selectors have to find them where they are now.
const idSelector = (name: string) => `:is([data-msgid="${name}"], #mari-none)`;
const chatCss = (css: string) => scopeChatMessageCss(css, SCOPE, { controls: true });
for (const [selector, expected] of [
  ["#tab", idSelector("tab")],
  ["div#tab.on::before", `div${idSelector("tab")}.on::before`],
  ["#tab-1\\:a > b", `${idSelector("tab-1\\:a")} > b`],
  [".a:is(#x, .b)", `.a:is(${idSelector("x")}, .b)`],
  [".a:not(#x)", `.a:not(${idSelector("x")})`],
  [".a:has(> #x:checked) ~ .b", `.a:has(> ${idSelector("x")}:checked) ~ .b`],
  ["[data-tab]", "[data-msg-tab]"],
  ["[ data-tab = world ]", "[ data-msg-tab = world ]"],
  ['[data-tab="world" i]', '[data-msg-tab="world" i]'],
  ["[*|data-tab='a'][DATA-Kind$=b s]", "[*|data-msg-tab='a'][data-msg-kind$=b s]"],
  ['.a:is([data-x="1"], .b):not([data-y])', '.a:is([data-msg-x="1"], .b):not([data-msg-y])'],
  ['.a:has(input[data-tab="w"]:checked) .p', '.a:has(input[data-msg-tab="w"]:checked) .p'],
  ['[id="x"] [id^=x i]', '[data-msgid="x"] [data-msgid^=x i]'],
  ['input[name="n"]:checked', 'input[data-msgname="n"]:checked'],
  ['label[for="x"]', 'label[data-msgfor="x"]'],
  ["[popovertarget=x]", "[data-msgpopovertarget=x]"],
  ["[aria-controls~=x]", "[data-msgaria-controls~=x]"],
  ['a[href="#x"]', 'a:is([href="#x"], [data-msghref="#x"])'],
  // Text is no name, and neither is a color or an attribute that stays.
  ['[title="#x [data-y]"]', '[title="#x [data-y]"]'],
  ["[title=a\\#x]", "[title=a\\#x]"],
  [".a\\#x", ".a\\#x"],
  ['[aria-label="x"][value="y"][checked]', '[aria-label="x"][value="y"][checked]'],
  // The names our own pipeline writes and reads.
  ["[data-spk] [data-chat-picture]", "[data-spk] [data-chat-picture]"],
] as const) {
  assert.equal(chatCss(`${selector} { color: #abc }`), `${SCOPE} ${expected} { color: #abc }`, selector);
  assert.equal(
    scopeChatMessageCss(`${selector} { color: #abc }`, SCOPE),
    `${SCOPE} ${selector} { color: #abc }`,
    `${selector} outside a chat message`,
  );
}
assert.equal(
  chatCss("@scope (#a) to (.b) { :scope { color: red } }"),
  `@scope (${idSelector("a")}) to (.b) { ${SCOPE} :scope { color: red } }`,
  "the elements an author's own @scope names",
);
assert.equal(
  chatCss('.a::after { content: attr(data-label) " attr(data-x)"; }'),
  `${SCOPE} .a::after { content: attr(data-msg-label) " attr(data-x)"; }`,
  "attr() reads the renamed attribute, and its name in a string is text",
);

// `content` is a decorative text here, and stays out of all other HTML.
for (const [value, expected] of [
  ['"Open"', '"Open"'],
  ['"a; b } c"', '"a; b } c"'],
  ["'say \"x\"; }'", "'say \"x\"; }'"],
  ['">"', '">"'],
  ['"<3"', '"\\3c 3"'],
  ['counter(step) ". "', 'counter(step) ". "'],
  ["url(https://e.example/x)", "''"],
  ["var(--x)", "''"],
] as const) {
  assert.equal(
    chatCss(`.a::before { content: ${value}; color: red } .b { color: blue }`),
    `${SCOPE} .a::before { content: ${expected}; color: red } ${SCOPE} .b { color: blue }`,
    `content: ${value}`,
  );
}
assert.ok(chatCss(`.a::before { content: "${"x".repeat(500)}" }`).length < 300, "a long content is cut");
// Half an escape at the cut would escape the closing quote, and the rest of the sheet would be text.
for (const [text, expected] of [
  [`${"x".repeat(199)}\\41 b`, "x".repeat(199)],
  [`${"x".repeat(195)}\\1f600 b`, "x".repeat(195)],
  [`${"x".repeat(198)}\\\\b`, `${"x".repeat(198)}\\\\`],
  ["a\\<", null],
  ["a\\\\<", null],
] as const) {
  const css = `.a::before { content: "${text}"; color: red } .b { color: blue }`;
  for (const clean of [chatCss, (sheet: string) => scopeChatCss(sheet, SCOPE)]) {
    const once = clean(css);
    if (expected !== null) assert.ok(once.includes(`content: "${expected}";`), `${once} holds ${expected}`);
    assert.match(once, /"; color: red \} [^"]*\.b \{ color: blue \}$/u, `the text ${text.slice(-6)} ends where it did`);
  }
}
for (const [position, elsewhere] of [
  ["sticky", "absolute"],
  ["-webkit-sticky", "static"],
] as const) {
  assert.equal(chatCss(`.a { position: ${position} }`), `${SCOPE} .a { position:${position}}`);
  assert.equal(scopeChatMessageCss(`.a { position: ${position} }`, SCOPE), `${SCOPE} .a { position:${elsewhere}}`);
}
for (const position of ["fixed", "FIXED", "var(--p)", "\\66ixed"]) {
  assert.doesNotMatch(chatCss(`.a { position: ${position} }`), /fixed|var/iu, `position ${position} in a chat message`);
}
const chatStyle = (css: string) => sanitizeChatMessageCss(css, { controls: true });
assert.equal(chatStyle("position: sticky; top: 0"), "position:sticky; top: 0");
for (const css of ['content: "a; b"; position: sticky', "--x: attr(data-x)", "position: fixed", "color: #abc"]) {
  assert.equal(chatStyle(chatStyle(css)), chatStyle(css), `a second pass leaves ${css} alone`);
}

// A `<` between two sizes compares them. Written as an escape, it made browsers drop the rule.
for (const [query, expected] of [
  ["@media (width<600px)", "@media (width< 600px)"],
  ["@media (100px<=width<=600px)", "@media (100px<=width<=600px)"],
  ["@container card (width <= 440px)", "@container card (width <= 440px)"],
  ["@media (width</style>600px)", "@media (width< /style>600px)"],
] as const) {
  for (const options of [{}, { controls: true }]) {
    assert.equal(
      scopeChatMessageCss(`${query} { .a { color: red } }`, SCOPE, options),
      `${expected} { ${SCOPE} .a { color: red } }`,
      query,
    );
  }
}
assert.doesNotMatch(chatCss('.a { --x: "@media </style>" }'), /<\//u, "no text can end the style element");

// Curly quotes in a style sheet are the author's text, and a straight one there would end the string.
const quotedSheet = '<style>.a::before{content:"“"}</style>';
assert.equal(formatTextQuotes(`${quotedSheet} “hi”`, "straight"), `${quotedSheet} "hi"`);
assert.equal(formatTextQuotes(`"hi" <STYLE>.a{--x:"b"}`, "typographic"), '“hi” <STYLE>.a{--x:"b"}');

// Messages with the same sheet share it: it is cleaned once and has one class.
const sheetText = ".a { color: red }";
const chatSheet = { remoteUrls: false, controls: true };
const sharedSheet = messageStyleSheet(sheetText, chatSheet)!;
assert.equal(messageStyleSheet(sheetText, chatSheet), sharedSheet, "the same text gives the same sheet");
assert.notEqual(messageStyleSheet(sheetText, { ...chatSheet, remoteUrls: true })!.scopeClass, sharedSheet.scopeClass);
assert.notEqual(messageStyleSheet(`${sheetText} `, chatSheet)!.scopeClass, sharedSheet.scopeClass);
assert.notEqual(messageStyleSheet(sheetText, { ...chatSheet, controls: false })!.scopeClass, sharedSheet.scopeClass);
assert.match(sharedSheet.css, new RegExp(`^\\.${sharedSheet.scopeClass} \\.a`, "u"));
// A sheet that streams in is a longer text each time, and only the last ones are kept.
for (let size = 0; size < 60; size += 1) {
  messageStyleSheet(`.a { --x: "${"y".repeat(100_000 + size)}" }`, chatSheet);
}
assert.notEqual(messageStyleSheet(sheetText, chatSheet), sharedSheet, "an old sheet is dropped");

const messageBoxSource = readFileSync(
  new URL("../../packages/client/src/components/chat/MessageHtml.tsx", import.meta.url),
  "utf8",
);
assert.match(
  messageBoxSource,
  /relative !overflow-hidden !contain-paint/u,
  "the rendered message box enforces clipping and a fixed-position containing block",
);

// #11902: Firefox drops a style sheet that only its rules still hold, and each new `cssText` of such a rule then throws
// an exception that is no Error. This stand-in for its CSSOM does the same, so reading CSS must go on after a
// garbage collection.
class StandInRules {
  cssRules: StandInRule[] = [];
  insertRule(_text: string, index: number) {
    this.cssRules.splice(index, 0, new StandInRule(this instanceof StandInRule ? this.sheet : new WeakRef(this)));
  }
}
class StandInRule extends StandInRules {
  style;
  constructor(readonly sheet: WeakRef<StandInRules>) {
    super();
    let text = "";
    this.style = {
      length: 1,
      get cssText() {
        return text;
      },
      set cssText(value: string) {
        if (!sheet.deref()) throw { name: "NS_ERROR_NOT_AVAILABLE" };
        text = value;
      },
    };
  }
}
const standIns = {
  CSSStyleSheet: StandInRules,
  CSSScopeRule: StandInRule,
  document: {
    adoptedStyleSheets: [],
    documentElement: { append() {} },
    createElement: () => ({ style: {}, querySelector: () => ({}), remove() {} }),
  },
  // The answer that the probe for @scope expects of a browser that has it.
  getComputedStyle: () => ({ getPropertyValue: (name: string) => (name.endsWith("-out") ? "" : "1") }),
};
Object.assign(globalThis, standIns);
try {
  // A fresh copy, because this one asks the stand-in whether the browser has @scope.
  const freshCopy = "../../packages/client/src/lib/css-browser-confine.js?stand-in";
  const { canConfine, losesValues }: typeof import("../../packages/client/src/lib/css-browser-confine.js") =
    await import(freshCopy);
  assert.ok(canConfine());
  assert.equal(losesValues("color: red"), false);
  setFlagsFromString("--expose-gc");
  const collectGarbage = runInNewContext("gc") as () => void;
  await new Promise((resolve) => setTimeout(resolve)); // A WeakRef holds what it has shown until the task is over.
  collectGarbage();
  assert.doesNotThrow(() => losesValues("color: red"), "the spare block keeps its style sheet");
} finally {
  for (const name of Object.keys(standIns)) Reflect.deleteProperty(globalThis, name);
}

console.info("Chat message CSS security regressions passed.");
