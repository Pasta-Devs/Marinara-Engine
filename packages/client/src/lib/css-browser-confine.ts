// The last barrier for CSS someone else wrote: the browser reads the scoper's output with its own parser, and the app
// rebuilds it from the browser's rule objects. chat-message-css.ts reads CSS with PostCSS, and every difference between
// that reading and the browser's would be a way out of the element. Here such a difference cannot matter. A style rule
// inside `@scope` only matches elements inside the scope root, whatever its selector says. And CSS only leaves here once
// the browser has read it as exactly the rules written down: a text it reads in another way is rebuilt and read again.
//
// ponytail: an engine without `@scope` (before Chrome 118 and Safari 17.4; Firefox got it later) fails the probe below, so
// the PostCSS scoper is the only barrier there. Drop that fallback once the app no longer supports such engines.

/** What a message or a card may do. The lists behind it are the scoper's own. */
export type CssPolicy = {
  /** False when the text of a declaration block or a rule could load something the surface does not allow. */
  loadsOnlyAllowed: (cssText: string) => boolean;
  /** Asked about `content` and custom properties. Everything else is allowed. */
  allowsDeclaration: (property: string, value: string) => boolean;
  /** False when `allowsDeclaration` allows every custom property. */
  refusesCustomProperties: boolean;
  /** The position to use for the one the author asked for. */
  safePosition: (value: string) => string;
  allowsFontFace: (cssText: string) => boolean;
  /** How names that the whole document shares must start. Null when the surface has no such rule. */
  names: { keyframes: string; font: string; property: string | null; layer: string };
};

type RuleOwner = CSSStyleSheet | CSSGroupingRule;

type Confinement = {
  /** The root and the first line of our own `@scope` rules as the browser writes them. */
  scopeStart: string | null;
  scopeHead: string;
  policy: CssPolicy;
};

/** Conditional rules that may hold other rules. The interface name says what a rule is; its text could be anything. */
const GROUP_RULES = new Set([
  "CSSContainerRule",
  "CSSLayerBlockRule",
  "CSSMediaRule",
  "CSSStartingStyleRule",
  "CSSSupportsRule",
]);
const MAX_READS = 4;
const PROBE = "mari-css-probe";

function kindOf(rule: CSSRule): string {
  return Object.prototype.toString.call(rule).slice("[object ".length, -1);
}

function insertScope(owner: RuleOwner, scopeSelector: string, index: number): CSSScopeRule {
  owner.insertRule(`@scope (${scopeSelector}) {}`, index);
  return owner.cssRules[index] as CSSScopeRule;
}

/** Whether this browser keeps a rule inside `@scope` in its element. Asked once, of elements nobody sees. */
function probeScope(): boolean {
  if (typeof document === "undefined" || typeof CSSStyleSheet === "undefined" || typeof CSSScopeRule === "undefined") {
    return false;
  }
  const host = document.createElement("div");
  host.style.display = "none";
  host.innerHTML = `<div class="${PROBE}"><i></i></div><b></b>`;
  const before = [...document.adoptedStyleSheets]; // A copy: the property itself is a live list.
  try {
    const sheet = new CSSStyleSheet();
    const inside = `${scopeAnchor(`.${PROBE}`, true)} i`;
    const scope = insertScope(sheet, `.${PROBE}`, 0);
    for (const rule of [
      `${inside} { --${PROBE}-in: 1 }`,
      // Each of these reaches the outside unless the browser holds the rule to the scope.
      `:scope ~ b, b:where(:scope, *), :root:where(:scope, *), :not(&) { --${PROBE}-out: 1 }`,
      `:scope { & ~ b, :not(&) { --${PROBE}-out: 1 } }`,
      `@scope (:root) { :scope, * { --${PROBE}-out: 1 } }`,
      `@scope (& ~ b) { :scope { --${PROBE}-out: 1 } }`,
    ]) {
      scope.insertRule(rule, scope.cssRules.length);
    }
    sheet.insertRule("@media all {}", 1);
    const group = insertScope(sheet.cssRules[1] as CSSMediaRule, `.${PROBE}`, 0);
    group.insertRule(`${inside} { --${PROBE}-group: 1 }`, 0);
    group.insertRule(`b:where(:scope, *) { --${PROBE}-out: 1 }`, 1);

    document.documentElement.append(host);
    document.adoptedStyleSheets = [...before, sheet];
    const has = (element: Element, name: string) =>
      getComputedStyle(element).getPropertyValue(`--${PROBE}-${name}`).trim() === "1";
    const element = host.querySelector("i")!;
    return (
      has(element, "in") &&
      has(element, "group") &&
      ![host.querySelector("b")!, host, document.documentElement].some((outside) => has(outside, "out"))
    );
  } catch {
    return false;
  } finally {
    document.adoptedStyleSheets = before;
    host.remove();
  }
}

let scopeHolds: boolean | undefined;
/** Whether the functions below rebuild CSS. Otherwise they return it as it is. */
export function canConfine(): boolean {
  return (scopeHolds ??= probeScope());
}

/**
 * What a scoped selector starts with. Inside `@scope`, a selector without `:scope` is read as if `:scope ` stood in front
 * of it, so `.message .a` would look for a message inside the message. `:where()` adds no weight to the selector.
 */
export function scopeAnchor(scopeSelector: string, confined = canConfine()): string {
  return confined ? `${scopeSelector}:where(:scope)` : scopeSelector;
}

/** Take out of a declaration block what the policy refuses. Returns its text, or null when it has to go as a whole. */
function holdToPolicy(style: CSSStyleDeclaration, policy: CssPolicy): string | null {
  let text = style.cssText;
  // The browser writes a priority and the name of a property in one way only.
  const hasPriority = text.includes("!important");
  if (hasPriority || /content|--/.test(text)) {
    const { length } = style;
    // Most blocks that come here have a custom property, and going through all properties of each block takes long.
    const asked = hasPriority || policy.refusesCustomProperties ? [...style] : ["content"];
    for (const property of asked) {
      const isAsked = property === "content" || property.startsWith("--");
      if (
        (hasPriority && style.getPropertyPriority(property)) ||
        (isAsked && !policy.allowsDeclaration(property, style.getPropertyValue(property)))
      ) {
        style.removeProperty(property);
      }
    }
    if (style.length < length) text = "";
  }
  // `all` sets the position too. While it waits for a var(), WebKit reports no position of its own.
  const position = style.getPropertyValue("position") || style.getPropertyValue("all");
  const safePosition = position && policy.safePosition(position);
  // A position that is reset is static already, and saying so after `all: unset` would write out every other property.
  if (safePosition !== position && !(safePosition === "static" && /^(?:initial|unset)$/.test(position))) {
    style.setProperty("position", safePosition);
    text = "";
  }
  text ||= style.cssText; // It has changed.
  // The longhands of a shorthand with var() have no value of their own, so this has to look at the text of the block.
  return policy.loadsOnlyAllowed(text) ? text : null;
}

function isGroupRule(rule: CSSRule, kind: string, { policy }: Confinement): rule is CSSGroupingRule {
  if (kind === "CSSLayerBlockRule") {
    const { name } = rule as CSSLayerBlockRule;
    if (name && !name.startsWith(policy.names.layer)) return false;
  }
  return GROUP_RULES.has(kind);
}

/**
 * Hold what a style rule has nested in it to the policy. The scoper only leaves conditional rules there, with nothing but
 * declarations in them. Older browsers show those declarations as a rule for `&`.
 */
function confineNested(owner: CSSStyleRule | CSSGroupingRule, confinement: Confinement): void {
  for (let index = owner.cssRules.length - 1; index >= 0; index -= 1) {
    const rule = owner.cssRules[index]!;
    const kind = kindOf(rule);
    if (isGroupRule(rule, kind, confinement)) {
      confineNested(rule, confinement);
      continue;
    }
    const isPlain = kind === "CSSStyleRule" && (rule as CSSStyleRule).selectorText === "&";
    if (isPlain) confineNested(rule as CSSStyleRule, confinement);
    const { style } = rule as CSSStyleRule; // CSSNestedDeclarations has a style too.
    if ((!isPlain && kind !== "CSSNestedDeclarations") || holdToPolicy(style, confinement.policy) === null) {
      owner.deleteRule(index);
    }
  }
}

/** The text of a rule that holds others, as browsers write it. `head` ends after the opening brace and its line break. */
function blockText(head: string, rules: string[]): string {
  return `${head}${rules.map((rule) => `  ${rule}\n`).join("")}}`;
}

/** The text of one rule, held to the policy. Null when it has to go, as does every kind of rule that is not named here. */
function writeRule(rule: CSSRule, kind: string, confinement: Confinement, inScope: boolean): string | null {
  const { policy } = confinement;
  const { names } = policy;
  if (kind === "CSSStyleRule") {
    const { cssRules, selectorText, style } = rule as CSSStyleRule;
    const hasNested = cssRules.length > 0;
    if (hasNested) confineNested(rule as CSSStyleRule, confinement);
    const text = holdToPolicy(style, policy);
    if (text === null) return null;
    // Without nested rules this is `cssText`, which would take as long as `holdToPolicy` to write the declarations again.
    return hasNested ? rule.cssText : `${selectorText} { ${text && `${text} `}}`;
  }
  if (kind === "CSSScopeRule" || isGroupRule(rule, kind, confinement)) {
    const group = rule as CSSGroupingRule;
    const rules = writeRules(group, confinement, inScope || kind === "CSSScopeRule");
    if (isOwnScope(rule, kind, confinement)) return blockText(confinement.scopeHead, rules);
    while (group.cssRules.length > 0) group.deleteRule(group.cssRules.length - 1);
    return blockText(group.cssText.slice(0, -1), rules);
  }
  if (kind === "CSSKeyframesRule") {
    const { name, cssRules } = rule as CSSKeyframesRule;
    const isAllowed =
      name.startsWith(names.keyframes) &&
      [...cssRules].every((frame) => holdToPolicy((frame as CSSKeyframeRule).style, policy) !== null);
    return isAllowed ? rule.cssText : null;
  }
  const text = rule.cssText;
  if (kind === "CSSFontFaceRule") {
    const family = (rule as CSSFontFaceRule).style.getPropertyValue("font-family").replace(/^["']/, "");
    return family.startsWith(names.font) && policy.allowsFontFace(text) && policy.loadsOnlyAllowed(text) ? text : null;
  }
  if (kind === "CSSPropertyRule") {
    const { name } = rule as CSSPropertyRule;
    return names.property !== null && name.startsWith(names.property) && policy.loadsOnlyAllowed(text) ? text : null;
  }
  return null;
}

/**
 * The text of the rules that may stay, each held to the policy and each style rule in an `@scope` of ours. Neighbouring
 * style rules share an `@scope`, so the rules keep their order. Conditional rules stay where they are and get the same
 * treatment inside, as Chromium and WebKit take an `@scope` in each kind of them. An author's own `@scope` goes inside
 * ours: neither browser lets it reach outside from there, whatever its selectors say.
 */
function writeRules(owner: RuleOwner, confinement: Confinement, inScope: boolean): string[] {
  const texts: string[] = [];
  let scoped: string[] = [];
  const closeScope = () => {
    if (scoped.length > 0) texts.push(blockText(confinement.scopeHead, scoped));
    scoped = [];
  };
  for (const rule of owner.cssRules) {
    const kind = kindOf(rule);
    const text = writeRule(rule, kind, confinement, inScope);
    if (text === null) continue;
    const needsScope = kind === "CSSStyleRule" || (kind === "CSSScopeRule" && !isOwnScope(rule, kind, confinement));
    if (needsScope && !inScope) {
      scoped.push(text);
    } else {
      closeScope();
      texts.push(text);
    }
  }
  closeScope();
  return texts;
}

/** Our own `@scope`, on the next reading. An author's with the same root holds its rules just as well. */
function isOwnScope(rule: CSSRule, kind: string, { scopeStart }: Confinement): boolean {
  if (kind !== "CSSScopeRule") return false;
  const { start, end } = rule as CSSScopeRule;
  return start === scopeStart && end === null;
}

/**
 * The same CSS however it gets into the page. HTML and CSS both read NUL as U+FFFD, and CR as a line feed. Messages are
 * written as HTML, where `</style` would end the element, and the escape means the same `/` to CSS.
 */
function asPageText(css: string): string {
  return css.replaceAll("\0", "\ufffd").replace(/\r\n?/g, "\n").replaceAll("</", "<\\/");
}

/** Repeat until the browser reads the text as exactly the text it would write, so nothing is left to read differently. */
function readUntilStable(css: string, read: (css: string) => string): string {
  let current = asPageText(css);
  for (let pass = 0; pass < MAX_READS; pass += 1) {
    const next = asPageText(read(current));
    if (next === current) return current;
    current = next;
  }
  return "";
}

/**
 * Rebuild a scoped style sheet from the browser's own reading of it, inside `@scope (scopeSelector)`. Returns it as it is
 * in a browser that has not proved that `@scope` holds, and in Node.
 */
export function confineCss(css: string, scopeSelector: string, policy: CssPolicy): string {
  if (!css || !canConfine()) return css;
  try {
    const sheet = new CSSStyleSheet();
    const { start, cssText } = insertScope(sheet, scopeSelector, 0);
    const confinement = { policy, scopeStart: start, scopeHead: cssText.slice(0, -1) };
    return readUntilStable(css, (current) => {
      sheet.replaceSync(current);
      return writeRules(sheet, confinement, false).join("\n");
    });
  } catch {
    return ""; // The scope selector itself is not one this browser reads.
  }
}

// The sheet, not its rule: a rule does not keep its sheet, and without one Firefox throws at the next `cssText`.
let spareSheet: CSSStyleSheet | undefined;

/** A declaration block that styles nothing. It parses declarations and nothing else. */
function spareBlock(): CSSStyleDeclaration {
  if (!spareSheet) {
    spareSheet = new CSSStyleSheet();
    spareSheet.insertRule("x {}", 0);
  }
  return (spareSheet.cssRules[0] as CSSStyleRule).style;
}

/**
 * Whether the browser leaves something out when it writes these declarations back. After `background: var(--a);
 * background-size: 9px` the rest of the background has no text of its own, so it comes back empty.
 */
export function losesValues(declarations: string): boolean {
  if (!canConfine()) return false;
  const style = spareBlock();
  style.cssText = declarations;
  const { length, cssText } = style;
  style.cssText = cssText;
  return style.length < length;
}

/** The same for the text of a style attribute. */
export function confineDeclarations(css: string, policy: CssPolicy): string {
  if (!css || !canConfine()) return css;
  const style = spareBlock();
  let length = -1;
  const result = readUntilStable(css, (current) => {
    style.cssText = current;
    const text = holdToPolicy(style, policy) ?? "";
    if (length < 0) length = style.length;
    return text;
  });
  if (style.length >= length) return result;
  // The browser has read the result last, and it holds less than the attribute did (see `losesValues`). An attribute
  // cannot be split as a rule can, but it cannot reach another element either: use it as it is if the policy finds
  // nothing to change in it.
  const source = asPageText(css);
  style.cssText = source;
  const { cssText } = style;
  return holdToPolicy(style, policy) === cssText && policy.loadsOnlyAllowed(source) ? source : result;
}
