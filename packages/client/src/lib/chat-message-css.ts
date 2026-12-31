// Shared-message HTML may include author-supplied inline styles and <style>
// blocks. Keep that CSS useful, but prevent it from escaping the message box.

import postcss, { CssSyntaxError, type AtRule, type ChildNode, type Node, type Root, type Rule } from "postcss";
import {
  canConfine,
  confineCss,
  confineDeclarations,
  losesValues,
  scopeAnchor,
  type CssPolicy,
} from "./css-browser-confine";
import { renameMessageAttr, renameMessageSelector } from "./message-names";
import { remoteImageHref } from "./remote-images";

function cssTokenPattern(urlStart: string, ...names: string[]): RegExp {
  const pieces = [
    // A line break ends a string that no quote has closed.
    String.raw`"([^"\\\n\r\f]*(?:\\(?:\r\n|[^])[^"\\\n\r\f]*)*)("?)`,
    String.raw`'([^'\\\n\r\f]*(?:\\(?:\r\n|[^])[^'\\\n\r\f]*)*)('?)`,
    String.raw`/\*[^]*?(?:\*/|$)`,
    "<!--",
    // Only the exact name url takes unquoted text: #url( and @url( do not, nor does a longer name.
    String.raw`${urlStart}(url\()(?![ \t\n\r\f]*["'])([^)\\]*(?:\\[^][^)\\]*)*)(\)?)`,
  ];
  return new RegExp([...pieces, ...names].join("|"), "gi");
}

/**
 * The CSS whose text is not structure, one match per piece, as browsers read it (CSS Syntax, section 4): strings,
 * comments, unquoted url()s, and names with their escapes. Every scanner here steps over these alike, so none takes
 * live CSS for quoted text: a quote inside an unquoted url(), or an escaped one, opens no string.
 */
const CSS_TOKEN = cssTokenPattern(
  "(?<![#@])",
  String.raw`(?:[-\w\0\u0080-\uffff]+|\\(?:[0-9a-f]{1,6}(?:\r\n|[ \t\n\r\f])?|[^]))+`,
);
/**
 * The same without the names, for CSS that has no escapes. Most CSS has none, and more than half of its pieces are
 * names. Here a url( has to stand where a name can start: not after a character of a name, except the end of a `<!--`.
 */
const CSS_TOKEN_WITHOUT_ESCAPES = cssTokenPattern(String.raw`(?:(?<=<!--)|(?<![-\w\0\u0080-\uffff#@]))`);

function cssTokenIn(css: string): RegExp {
  return css.includes("\\") ? CSS_TOKEN : CSS_TOKEN_WITHOUT_ESCAPES;
}

const MAX_SANITIZE_PASSES = 8;
/**
 * Where the CSS comes from: a chat message, the creator notes of a card or persona, or other HTML in the chat, such as an
 * [html] artifact.
 */
export type CssSurface = "chat" | "card" | "message";
/**
 * The values that `position` may keep, and whose CSS may use them. Everything else becomes static, because only the
 * browser knows, and only later, whether a var() or an env() stands for `fixed`.
 */
const SAFE_POSITION_VALUES: ReadonlyMap<string, readonly CssSurface[]> = new Map([
  ["absolute", ["chat", "card", "message"]],
  ["relative", ["chat", "card", "message"]],
  ["static", ["chat", "card", "message"]],
  // The box around a chat message clips and contains it, so what sticks cannot leave the box either.
  ["sticky", ["chat", "card"]],
  ["-webkit-sticky", ["chat", "card"]],
  // A card's CSS also styles elements of the app, where these could bring back a position that the app has fixed.
  ["inherit", ["chat", "message"]],
  ["initial", ["chat", "message"]],
  ["revert", ["chat", "message"]],
  ["revert-layer", ["chat", "message"]],
  ["unset", ["chat", "message"]],
]);
const GLOBAL_AT_RULES = new Set([
  "charset",
  "color-profile",
  "counter-style",
  "custom-media",
  "custom-selector",
  "font-feature-values",
  "font-palette-values",
  "function",
  "page",
  "position-try",
  "view-transition",
]);
const GLOBAL_AT_RULE = new RegExp(`@(?:${[...GLOBAL_AT_RULES].join("|")})(?![-a-z])`, "i");

/**
 * Turn each line break into a space before anything reads CSS someone else wrote. PostCSS reads a quoted string to its
 * closing quote, but a browser ends it at a line break and takes what follows for live CSS. Outside a string a line
 * break is white space already, and inside one it is an error. CRLF is one line break: as two spaces, the second would
 * split a name after a hex escape.
 */
export function flattenCssLineBreaks(css: string): string {
  return css.replace(/\r\n?|[\n\f]/g, " ");
}

/**
 * `trim()` for CSS. JavaScript's own, like its `\s`, also takes off characters that CSS counts as part of a name
 * (U+00A0, U+FEFF, U+2028): a check would pass on one name and the browser read another. The space of an escape (`.a\ `)
 * is part of the name too, and without it the backslash would escape what comes next.
 */
export function trimCss(text: string): string {
  const isSpace = (index: number) => " \t\n\r\f".includes(text[index]!);
  let start = 0;
  let end = text.length;
  while (start < end && isSpace(start)) start += 1;
  while (end > start && isSpace(end - 1)) end -= 1;
  let backslashes = 0;
  while (text[end - 1 - backslashes] === "\\") backslashes += 1;
  return text.slice(start, end + (backslashes % 2));
}

/**
 * Put the text of strings, unquoted url()s and escaped symbols aside, so that PostCSS or a plain search sees only CSS
 * structure, then put it back with `restore`. PostCSS alone opens a string at the quote in `URL(a"b)` or
 * `red,url(a"b)` and a comment at `\/*`, where a browser does not.
 */
function holdInertCss(css: string, reserved = ""): { text: string; restore: (text: string) => string } {
  const used = new Set([...`${css} ${reserved}`.matchAll(/held(\d+)x/g)].map((match) => match[1]));
  let free = 0;
  while (used.has(String(free))) free += 1;
  const mark = `held${free}x`; // Appears nowhere in the CSS, so restoring cannot touch the author's own text.
  const kept: string[] = [];
  const hold = (value: string) => (value ? `${mark}${kept.push(value) - 1}x` : "");
  const text = css.replace(
    cssTokenIn(css),
    (
      token: string,
      double?: string,
      doubleEnd?: string,
      single?: string,
      singleEnd?: string,
      url?: string,
      urlBody?: string,
      urlEnd?: string,
    ) => {
      if (double !== undefined) return `"${hold(double)}${doubleEnd}`;
      if (single !== undefined) return `'${hold(single)}${singleEnd}`;
      if (url !== undefined) return `${url}${hold(urlBody ?? "")}${urlEnd}`;
      // PostCSS would write this one as `\3c !--`, and `<!--url(` would then be a longer name than url.
      if (token === "<!--") return hold(token);
      if (!token.includes("\\")) return token;
      return token.replace(/\\(["'()[\]{};:,/])/g, (_escape, symbol: string) => `\\${hold(symbol)}`);
    },
  );
  const pattern = new RegExp(`${mark}(\\d+)x`, "g");
  return { text, restore: (value) => value.replace(pattern, (_match, index: string) => kept[Number(index)] ?? "") };
}

/**
 * Replace a pattern in the structure of the CSS only: it can neither match nor stop inside a string, an unquoted
 * url() or an escape. The replacer gets the author's own text.
 */
export function replaceInCss(css: string, pattern: RegExp, replacer: (...groups: string[]) => string): string {
  const { text, restore } = holdInertCss(css);
  // String.replace passes the match, its groups, then the offset and the whole text.
  return restore(
    text.replace(pattern, (...args) => replacer(...args.slice(0, -2).map((group) => restore(group ?? "")))),
  );
}

/**
 * Repeat the checks until they leave the CSS alone. Removing text can cut a string open or join two pieces of an
 * escape, which brings out CSS that an earlier check has already passed. CSS that never settles is dropped.
 */
export function sanitizeUntilStable(css: string, sanitize: (css: string) => string): string {
  let current = flattenCssLineBreaks(css);
  for (let pass = 0; pass < MAX_SANITIZE_PASSES; pass += 1) {
    const next = sanitize(current);
    if (next === current) return current;
    current = next;
  }
  return "";
}

/**
 * Remove CSS comments without treating comment-like text inside strings as syntax. A comment separates CSS tokens, so
 * a space takes its place: the browser and the sanitizer then agree where a token ends.
 */
export function stripCssComments(css: string): string {
  return css.includes("/*") ? css.replace(cssTokenIn(css), (token) => (token.startsWith("/*") ? " " : token)) : css;
}

/** Decode CSS escape sequences (`\XX` hex, `\c` literal) to browser-parsed characters. */
export function decodeCssEscapes(input: string): string {
  return input.replace(
    /\\(?:([0-9a-fA-F]{1,6})(?:\r\n|[ \t\n\r\f])?|([^]))/g,
    (_match, hex: string | undefined, char: string | undefined) => {
      if (hex) {
        const codePoint = parseInt(hex, 16);
        return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : "";
      }
      return char ?? "";
    },
  );
}

/**
 * Write out the escapes that spell a letter, `@` or `-`, so the text checks see the names a browser reads: `po\73ition`
 * is `position`, `\75rl(` is `url(`, `\40 import` is `@import` and `\2d-background` is `--background`.
 *
 * Other escapes stay as they are. They are common in selectors (`.\32 xl`, `.w-1\/2`), where writing them out would
 * change the meaning, and they can't spell a forbidden token: an escaped `:`, `!` or `/` is part of a name, never the
 * colon of a declaration, an `!important` or a `</style`. Text inside strings stays as written.
 */
export function canonicalizeKeywordEscapes(css: string): string {
  if (!css.includes("\\")) return css;
  return css.replace(CSS_TOKEN, (token) =>
    /^["']/.test(token)
      ? token
      : token.replace(/\\(?:[0-9a-fA-F]{1,6}(?:\r\n|[ \t\n\r\f])?|[^])/g, (escape) => {
          const decoded = decodeCssEscapes(escape);
          return /^[-A-Za-z@]$/.test(decoded) ? decoded : escape;
        }),
  );
}

function isCssNameCharacter(char: string | undefined): boolean {
  return char !== undefined && /[-_0-9A-Za-z\\\u0080-\uFFFF]/u.test(char);
}

function findAtRuleEnd(css: string, startIndex: number): number {
  let quote: '"' | "'" | null = null;
  let escaped = false;
  let parenthesisDepth = 0;
  let blockDepth = 0;

  for (let index = startIndex; index < css.length; index += 1) {
    const char = css[index]!;
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (char === "(") parenthesisDepth += 1;
    else if (char === ")" && parenthesisDepth > 0) parenthesisDepth -= 1;
    else if (parenthesisDepth === 0 && char === "{") blockDepth += 1;
    else if (parenthesisDepth === 0 && char === "}" && blockDepth > 0) {
      blockDepth -= 1;
      if (blockDepth === 0) return index + 1;
    } else if (parenthesisDepth === 0 && blockDepth === 0 && char === ";") {
      return index + 1;
    }
  }

  return css.length;
}

/** Remove document-global at-rules while retaining conditional and namespaced message-local rules. */
function stripGlobalAtRules(css: string): string {
  if (!GLOBAL_AT_RULE.test(css)) return css;
  let result = "";
  let cursor = 0;
  let index = 0;
  let quote: '"' | "'" | null = null;
  let escaped = false;

  while (index < css.length) {
    const char = css[index]!;
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      index += 1;
      continue;
    }
    if (char !== "@") {
      index += 1;
      continue;
    }

    const nameMatch = /^@([-A-Za-z]+)/u.exec(css.slice(index));
    const name = nameMatch?.[1]?.toLowerCase();
    if (!name || !GLOBAL_AT_RULES.has(name)) {
      index += 1;
      continue;
    }

    result += `${css.slice(cursor, index)} `;
    index = findAtRuleEnd(css, index + name.length + 1);
    cursor = index;
  }

  return result + css.slice(cursor);
}

function hashCssScope(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function replaceCssIdentifier(input: string, identifier: string, replacement: string): string {
  const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return input.replace(new RegExp(`(^|[^-_A-Za-z0-9])${escaped}(?=$|[^-_A-Za-z0-9])`, "g"), `$1${replacement}`);
}

/** A font name that CSS also accepts without quotes. Any other name could open or close something where it stands. */
const UNQUOTED_FAMILY = /^(?:[-\w \t\u0080-\uffff]|\\[^"'\\])+$/;

/** Where a font name without quotes may start: not after another word, which would be part of the name. */
const FAMILY_START = String.raw`^|[,()]|(?<![-\w.\\\u0080-\uffff])\.?\d[\w.%]*[ \t]`;
const FONT_SIZE_WORD = String.raw`(?:(?:xx?-)?small|medium|(?:x{1,3}-)?large|smaller|larger|math)`;
/** The same in the `font` shorthand, where the size and the line height before the names can be words too. */
const FAMILY_START_IN_SHORTHAND = [
  FAMILY_START,
  String.raw`/[ \t]*normal[ \t]`,
  // Only the first size is one. In `16px Medium Inter` the word belongs to the name. An angle belongs to `oblique`.
  String.raw`^[ \t]*(?:(?!(?:\w*\()*[+.\d]*\d(?!deg|g?rad|turn)[a-z%]|${FONT_SIZE_WORD}[ \t/])[^ \t,]+[ \t]+)*${FONT_SIZE_WORD}[ \t]`,
].join("|");

/**
 * Put the new names of renamed font families into a value. Only a whole string or, outside strings, a whole name that
 * needs no quotes counts as a family: a font can be called `'`, and renaming each `'` would open and close strings.
 * `shorthand` is for a value that may hold more than font names, as that of `font` does.
 */
export function renameFontFamilies(value: string, families: ReadonlyMap<string, string>, shorthand: boolean): string {
  let renamed = replaceInCss(value, /"([^"]*)"|'([^']*)'/g, (match, double, single) => {
    const family = families.get((double || single || "").toLowerCase());
    return family ? `"${family}"` : match;
  });
  const start = shorthand ? FAMILY_START_IN_SHORTHAND : FAMILY_START;
  for (const [name, family] of families) {
    if (!UNQUOTED_FAMILY.test(name)) continue;
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`((?:${start})[ \\t]*)${escapedName}(?=[ \\t]*(?:[,)]|$))`, "gi");
    renamed = replaceInCss(renamed, pattern, (_match, before) => `${before}"${family}"`);
  }
  return renamed;
}

/** How the names that a message shares with the document start. The salt keeps two messages apart. */
function messageCssNames(salt: string): CssPolicy["names"] & { property: string } {
  return {
    keyframes: `mari-msg-${salt}-`,
    font: `mari-msg-font-${salt}-`,
    property: `--mari-msg-${salt}-`,
    layer: `mari-msg-layer-${salt}-`,
  };
}

/** Namespace the global names that CSS requires for otherwise message-local animations and fonts. */
function namespaceMessageCssGlobals(css: string, salt: string): string {
  const names = messageCssNames(salt);
  const animationNames = new Map<string, string>();
  const fontNames = new Map<string, string>();
  const propertyNames = new Map<string, string>();
  try {
    const { text, restore } = holdInertCss(css);
    const root = parseCss(text);
    root.walkAtRules((atRule) => {
      const ruleName = atRule.name.toLowerCase();
      if (ruleName === "keyframes" || ruleName === "-webkit-keyframes") {
        const name = trimCss(atRule.params);
        if (!/^[-_A-Za-z][-_A-Za-z0-9]*$/u.test(name)) {
          atRule.remove();
          return;
        }
        const replacement = `${names.keyframes}${name}`;
        animationNames.set(name, replacement);
        atRule.params = replacement;
        return;
      }
      if (ruleName === "property") {
        const name = trimCss(atRule.params);
        if (!/^--[-_A-Za-z0-9]+$/u.test(name)) {
          atRule.remove();
          return;
        }
        const replacement = `${names.property}${name.slice(2)}`;
        propertyNames.set(name, replacement);
        atRule.params = replacement;
        return;
      }
      if (ruleName === "layer") {
        const name = trimCss(atRule.params);
        if (!atRule.nodes) {
          atRule.remove();
          return;
        }
        if (!name) return; // Anonymous layers do not create a document-global name.
        if (!/^[-_A-Za-z][-_A-Za-z0-9]*(?:\.[-_A-Za-z][-_A-Za-z0-9]*)*$/u.test(name)) {
          atRule.remove();
          return;
        }
        atRule.params = `${names.layer}${hashCssScope(name)}`;
        return;
      }
      if (ruleName !== "font-face") return;
      const families = atRule.nodes?.filter(
        (node): node is Extract<typeof node, { type: "decl" }> =>
          node.type === "decl" && node.prop.toLowerCase() === "font-family",
      );
      if (!families?.length) {
        atRule.remove();
        return;
      }
      for (const declaration of families) {
        const family = trimCss(restore(declaration.value));
        const quoted = /^(?:"([^"]+)"|'([^']+)')$/u.exec(family);
        const name = trimCss(quoted?.[1] ?? quoted?.[2] ?? family);
        if (!name) {
          atRule.remove();
          return;
        }
        const replacement = `${names.font}${hashCssScope(name.toLowerCase())}`;
        fontNames.set(name.toLowerCase(), replacement);
        declaration.value = `"${replacement}"`;
      }
    });
    root.walkDecls((declaration) => {
      let value = restore(declaration.value);
      const property = declaration.prop.toLowerCase();
      if (property === "animation" || property === "animation-name" || property.startsWith("--")) {
        for (const [name, replacement] of animationNames) value = replaceCssIdentifier(value, name, replacement);
      }
      if (property === "font" || property === "font-family" || property.startsWith("--")) {
        value = renameFontFamilies(value, fontNames, property !== "font-family");
      }
      for (const [name, replacement] of propertyNames) value = replaceCssIdentifier(value, name, replacement);
      declaration.value = value;
      for (const [name, replacement] of propertyNames) {
        declaration.prop = replaceCssIdentifier(declaration.prop, name, replacement);
      }
    });
    return restore(root.toString());
  } catch {
    return "";
  }
}

const CONDITIONAL_AT_RULES = new Set(["container", "layer", "media", "scope", "starting-style", "supports"]);
const PRESERVED_GLOBAL_AT_RULES: ReadonlySet<string> = new Set([
  "font-face",
  "keyframes",
  "property",
  "-webkit-keyframes",
]);

/** A custom property as browsers read one: a name of its own right before the colon. */
const CUSTOM_PROPERTY_NAME = /^--(?:[-\w\0\u0080-\uffff]|\\[^])+$/;

const AUTHOR_SCOPE: ReadonlySet<string> = new Set(["scope"]);

function isInsideAtRule(node: Node, names: ReadonlySet<string>): boolean {
  for (let parent: Node | undefined = node.parent; parent; parent = parent.parent) {
    if (parent.type === "atrule" && names.has((parent as AtRule).name.toLowerCase())) return true;
  }
  return false;
}

function isInsideStyleRule(node: Node): boolean {
  for (let parent: Node | undefined = node.parent; parent; parent = parent.parent) {
    if (parent.type === "rule") return true;
  }
  return false;
}

/**
 * True when the scoped selector's first compound (the scope element itself) is followed by a
 * sibling combinator, so it would match elements next to the scope instead of inside it.
 */
function selectsScopeSibling(selector: string, scopeSelector: string): boolean {
  if (!selector.startsWith(scopeSelector)) return false;
  let depth = 0;
  let quote: string | null = null;
  let index = scopeSelector.length;
  for (; index < selector.length; index += 1) {
    const char = selector[index]!;
    if (quote) {
      if (char === "\\") index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === "\\") index += 1;
    else if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth += 1;
    else if ((char === ")" || char === "]") && depth > 0) depth -= 1;
    else if (depth === 0 && /[ \t>~+|]/u.test(char)) break;
  }
  return /^[ \t]*(?:[~+]|\|\|)/u.test(selector.slice(index));
}

function scopeMessageSelector(selector: string, scopeSelector: string): string {
  if (selector === ":root" || selector === "html" || selector === "body") return scopeSelector;
  return `${scopeSelector} ${selector}`;
}

/** Browsers close blocks left open at the end of a stylesheet; mirror that instead of dropping it all. */
function parseCss(css: string, closeUnclosedBlocks = false): Root {
  // PostCSS takes a byte order mark off the start. In a <style> it is part of the first name.
  if (/^[\ufeff\ufffe]/.test(css)) css = ` ${css}`;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return postcss.parse(css, { from: undefined });
    } catch (error) {
      if (!closeUnclosedBlocks || attempt >= 32) throw error;
      if (!(error instanceof CssSyntaxError) || error.reason !== "Unclosed block") throw error;
      css += "}";
    }
  }
}

/**
 * The brackets without a partner in a browser, where only `]` closes `[`. PostCSS takes `([)` and `({)` for closed pairs.
 * `open` ones take in whatever comes after the CSS, and `stray` ones close nothing.
 */
function unpairedBrackets(css: string): { open: number; stray: number } {
  const structure = css.replace(cssTokenIn(css), (token) => (/^url\([^)]*$/i.test(token) ? "(" : " "));
  const closers: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const open: string[] = [];
  let stray = 0;
  for (const [bracket] of structure.matchAll(/[()[\]{}]/g)) {
    const closer = closers[bracket];
    if (closer) open.push(closer);
    else if (bracket === open.at(-1)) open.pop();
    else stray += 1;
  }
  return { open: open.length, stray };
}

/** True when PostCSS and a browser agree where this piece of CSS ends: at the bracket or `;` that follows it. */
export function pairsBrackets(css: string): boolean {
  if (!/[()[\]{}]/.test(css)) return true;
  const { open, stray } = unpairedBrackets(css);
  return open + stray === 0;
}

/** The steps of an animation are the only rules that a document-wide at-rule may hold. */
function isAnimationStep(rule: Rule): boolean {
  const { parent } = rule;
  return (
    parent?.type === "atrule" &&
    /keyframes$/i.test((parent as AtRule).name) &&
    splitSelectors(rule.selector).every((step) => /^(?:from|to|(?:[-a-z]+[ \t]+)?[-+.\de]+%)$/i.test(step))
  );
}

/** PostCSS's `rule.selectors`, except that it trims as CSS does. Strings, urls and escaped commas are held already. */
function splitSelectors(heldSelector: string): string[] {
  const selectors = [""];
  let depth = 0;
  for (const char of heldSelector) {
    if (char === "(") depth += 1;
    else if (char === ")" && depth > 0) depth -= 1;
    if (char === "," && depth === 0) selectors.push("");
    else selectors[selectors.length - 1] += char;
  }
  return selectors.map(trimCss);
}

/** A value that the browser only knows once it styles an element. */
const COMPUTED_LATER = /(?<![-\w\u0080-\uffff])(?:var|env|attr|if|--[-\w]+)\(/i;

/** Give a block that the browser could not write back whole (`losesValues`) a rule for each part that it can. */
function splitRule(rule: Rule | AtRule, restore: (text: string) => string): void {
  const endsPart = (node: ChildNode) =>
    node.type === "decl" && !node.prop.startsWith("--") && COMPUTED_LATER.test(node.value);
  if (!rule.nodes?.slice(0, -1).some(endsPart) || !losesValues(restore(rule.nodes.join(";")))) return;
  const nodes = [...rule.nodes];
  rule.removeAll();
  const empty = rule.clone();
  let part = rule;
  let isFull = false;
  for (const node of nodes) {
    if (isFull) {
      const next = empty.clone() as typeof rule;
      part.after(next);
      part = next;
    }
    part.append(node);
    isFull = endsPart(node);
  }
}

export type ScopeCssRulesOptions = {
  /** Rewrites the names in a selector before it goes into the scope. Its strings and escapes are held. */
  renameSelector?: (heldSelector: string) => string;
  /** Rewrites one trimmed selector to sit inside the scope. Defaults to message scoping. */
  mapSelector?: (selector: string, scopeSelector: string) => string;
  /** At-rules kept outside the scope because they hold no selectors (fonts, animations). */
  globalAtRules?: ReadonlySet<string>;
  closeUnclosedBlocks?: boolean;
  /** What each selector starts with, when that is not just the scope selector (`scopeAnchor`). */
  anchor?: string;
};

/**
 * Parse complete rules so browser error recovery can never expose an unscoped selector.
 * Selectors that would reach a sibling of the scope element are dropped.
 */
export function scopeCssRules(css: string, scopeSelector: string, options: ScopeCssRulesOptions = {}): string {
  const mapSelector = options.mapSelector ?? scopeMessageSelector;
  const renameSelector = options.renameSelector ?? ((selector: string) => selector);
  const globalAtRules = options.globalAtRules ?? PRESERVED_GLOBAL_AT_RULES;
  try {
    const { text, restore } = holdInertCss(flattenCssLineBreaks(css), scopeSelector);
    const root = parseCss(text, options.closeUnclosedBlocks === true);
    root.walkAtRules((atRule) => {
      const name = atRule.name.toLowerCase();
      const known = globalAtRules.has(name) || (CONDITIONAL_AT_RULES.has(name) && !/[[\]{};]/.test(atRule.params));
      const misplaced =
        isInsideAtRule(atRule, globalAtRules) ||
        // Inside a rule, `@scope (& ~ .x)` picks elements outside its parent, as a nested rule does.
        (name === "scope" && isInsideStyleRule(atRule));
      if (!known || misplaced || !atRule.nodes || !pairsBrackets(atRule.params)) atRule.remove();
      else if (name === "scope") atRule.params = renameSelector(atRule.params);
    });
    root.walkDecls((declaration) => {
      // Outside a style rule, `--x:{} .y{}` is one declaration to PostCSS, but browsers read `.y{}` as a rule. In
      // @scope, a declaration there styles the elements its prelude names, wherever they are.
      const placed = isInsideStyleRule(declaration) || isInsideAtRule(declaration, globalAtRules);
      // PostCSS takes any statement that starts with `--` for a custom property, and its blocks for the value. In
      // `--x.y:hover{} & ~ .z{}` browsers read two nested rules.
      const named =
        !declaration.prop.startsWith("--") ||
        (CUSTOM_PROPERTY_NAME.test(declaration.prop) && /^[ \t]*:/.test(declaration.raws.between ?? ":"));
      if (!placed || !named) declaration.remove();
    });
    root.walkRules((rule) => {
      if (isInsideAtRule(rule, globalAtRules)) {
        if (!isAnimationStep(rule)) rule.remove();
        return;
      }
      // In a browser `.a:is([){} .b])` is one selector, and PostCSS has made a rule of each half.
      if (!pairsBrackets(rule.selector)) {
        rule.remove();
        return;
      }
      if (isInsideStyleRule(rule)) {
        // Native nesting can select outside its parent through `&`, root
        // selectors, or relative combinators. Authors can express the same
        // styling as an ordinary selector, which this scoper contains safely.
        rule.remove();
        return;
      }
      // In an author's own @scope, `:scope` is that rule's element, not the message or card.
      const anchor = isInsideAtRule(rule, AUTHOR_SCOPE) ? scopeSelector : (options.anchor ?? scopeSelector);
      const selectors = splitSelectors(rule.selector)
        .map((selector) => mapSelector(renameSelector(selector), anchor))
        .filter((selector) => !selectsScopeSibling(selector, anchor));
      if (selectors.length === 0) rule.remove();
      else rule.selector = selectors.join(/,[ \t]*/.exec(rule.selector)?.[0]);
    });
    root.walk((node) => {
      if (node.type === "rule" || node.type === "atrule") splitRule(node, restore);
    });
    const scoped = root.toString();
    // The next card shares this <style>, and a bracket left open would take in its rules.
    return unpairedBrackets(scoped).open > 0 ? "" : restore(scoped);
  } catch {
    return ""; // Malformed author CSS is safer to omit than to let the browser recover globally.
  }
}

/** Strip statement at-rules through their terminating semicolon, respecting strings and functions. */
function stripForbiddenStatementAtRules(css: string): string {
  if (!/@(?:import|namespace)/i.test(css)) return css;
  let result = "";
  let cursor = 0;
  let index = 0;
  let quote: '"' | "'" | null = null;
  let escaped = false;
  let parenthesisDepth = 0;

  while (index < css.length) {
    const char = css[index]!;
    if (quote) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = null;
      index += 1;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      index += 1;
      continue;
    }
    if (char === "(") {
      parenthesisDepth += 1;
      index += 1;
      continue;
    }
    if (char === ")" && parenthesisDepth > 0) {
      parenthesisDepth -= 1;
      index += 1;
      continue;
    }

    const lower = parenthesisDepth === 0 ? css.slice(index, index + 10).toLowerCase() : "";
    const keyword = lower.startsWith("@import") ? "@import" : lower.startsWith("@namespace") ? "@namespace" : null;
    if (!keyword || isCssNameCharacter(css[index + keyword.length])) {
      index += 1;
      continue;
    }

    result += `${css.slice(cursor, index)} `;
    index += keyword.length;
    let depth = 0;
    let statementQuote: '"' | "'" | null = null;
    let statementEscaped = false;
    while (index < css.length) {
      const statementChar = css[index]!;
      if (statementQuote) {
        if (statementEscaped) statementEscaped = false;
        else if (statementChar === "\\") statementEscaped = true;
        else if (statementChar === statementQuote) statementQuote = null;
      } else if (statementChar === '"' || statementChar === "'") {
        statementQuote = statementChar;
      } else if (statementChar === "(") {
        depth += 1;
      } else if (statementChar === ")" && depth > 0) {
        depth -= 1;
      } else if (statementChar === ";" && depth === 0) {
        index += 1;
        break;
      }
      index += 1;
    }
    cursor = index;
  }

  return result + css.slice(cursor);
}

/** The position to use for the one that was asked for: nothing may leave the chat. */
export function safePosition(position: string, surface: CssSurface): string {
  const value = position.toLowerCase();
  if (SAFE_POSITION_VALUES.get(value)?.includes(surface)) return value;
  return value === "fixed" || value === "sticky" ? "absolute" : "static";
}

/** `keepSpacing` leaves a declaration alone when its value is safe already. Otherwise the space after its colon goes. */
export function sanitizePositionDeclarations(css: string, surface: CssSurface, keepSpacing = false): string {
  return css.replace(
    /(^|[;{}])([ \t]*)position[ \t]*:[ \t]*([^;}]*)/gi,
    (match, boundary: string, spacing: string, value: string) => {
      const position = safePosition(trimCss(value.replace(/![ \t]*important/gi, "")), surface);
      return keepSpacing && position === value ? match : `${boundary}${spacing}position:${position}`;
    },
  );
}

/** A `content` declaration, up to its end. Only for `replaceInCss`: a `;` or `}` in the quoted text is not that end. */
const CONTENT_DECLARATION = /(?<![-\w\u0080-\uffff])content[ \t]*:([^;}]*)([;}]?)/gi;
const MAX_CONTENT_TEXT = 200;
const QUOTED_TEXT = /(['"])((?:\\.|(?!\1)[^])*)\1/g;
const CONTENT_TOKEN_RE =
  /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?:counter|counters|attr)[ \t]*\([^)]*\)|open-quote|close-quote|no-open-quote|no-close-quote|none|normal)[ \t]*/gi;

function sanitizeContentText(text: string): string {
  let result = "";
  // An escape stays or goes as a whole. Half of one could escape the quote after it, and the text would not end there.
  for (const [character] of text.matchAll(/\\(?:[0-9a-f]{1,6}[ \t]?|[^])|[^\\]/gi)) {
    if (result.length + character.length > MAX_CONTENT_TEXT) break;
    // Without a `<`, no text can end a `<style>` element.
    if (!character.endsWith("<")) result += character;
  }
  return result;
}

function isAllowedContentExpression(value: string): boolean {
  return trimCss(value.replace(CONTENT_TOKEN_RE, "")).length === 0;
}

/** Text of a limited length, counters and attributes. No address, and nothing that a browser only knows later. */
export function isAllowedContent(value: string): boolean {
  return (
    isAllowedContentExpression(value) &&
    [...value.matchAll(QUOTED_TEXT)].every(([, , text]) => decodeCssEscapes(text!).length <= MAX_CONTENT_TEXT)
  );
}

function sanitizeContentValue(value: string): string {
  const normalized = trimCss(value);
  // Allow empty string content (pseudo-element clearing)
  if (/^(['"])[ \t]*\1$/.test(normalized)) return normalized;
  // Allow quoted text with sanitization
  const quoted = normalized.match(/^(['"])((?:\\.|(?!\1).)*)\1$/);
  if (quoted) {
    // Text that holds a double quote keeps its own quotes, or it would end early.
    const text = quoted[2]!;
    const quote = text.includes('"') ? quoted[1]! : '"';
    return `${quote}${sanitizeContentText(text)}${quote}`;
  }
  // Allow CSS functions like counter(), attr(), etc.
  if (!isAllowedContentExpression(normalized)) return "''";
  return normalized.replace(
    QUOTED_TEXT,
    (_match, quote: string, text: string) => `${quote}${sanitizeContentText(text)}${quote}`,
  );
}

/** Keep `content` as a decorative label: its text is cleaned and has a limited length. */
export function sanitizeContentDeclarations(css: string): string {
  return replaceInCss(
    css,
    CONTENT_DECLARATION,
    (_match, value, terminator) => `content: ${sanitizeContentValue(value!)}${terminator}`,
  );
}

const EMBEDDED_IMAGE = /^(?:url[ \t\n\r\f]*\([ \t\n\r\f]*)?["']?data:image\/[^")' \t\n\r\f]+["']?[ \t\n\r\f]*\)?$/iu;

/**
 * CSS Images also accepts a bare quoted URL inside image-set(). Keep an image-set only when every
 * source is an embedded data:image; anything else becomes an inert url(). Line breaks stay, because
 * theme CSS comes through here too.
 */
export function neutralizeUnsafeImageSets(css: string): string {
  if (!/image-set/i.test(css)) return css;
  const { text, restore } = holdInertCss(css);
  const startPattern = /(?:-webkit-)?image-set[ \t\n\r\f]*\(/giu;
  let result = "";
  let cursor = 0;
  for (let match = startPattern.exec(text); match; match = startPattern.exec(text)) {
    let depth = 1;
    let index = startPattern.lastIndex;
    for (; index < text.length && depth > 0; index++) {
      if (text[index] === "(") depth++;
      else if (text[index] === ")") depth--;
    }
    let sources = 0;
    // The text of strings is still set aside, so a `type(` in one hides no source behind it.
    const remainder = text
      .slice(startPattern.lastIndex, index)
      .replace(/\)$/u, "")
      .replace(/(?<![-\w\u0080-\uffff])type[ \t\n\r\f]*\([^)]*\)/giu, "")
      .replace(/url[ \t\n\r\f]*\([^)]*\)|"[^"]*"|'[^']*'/giu, (source) => {
        if (!EMBEDDED_IMAGE.test(restore(source))) return source;
        sources += 1;
        return "";
      })
      .replace(/(?:\d+(?:\.\d+)?x|\d+dpi|\d+dpcm|\d+dppx)/giu, "")
      .replace(/[ \t\n\r\f,]/gu, "");
    result += text.slice(cursor, match.index);
    if (sources > 0 && remainder.length === 0) result += text.slice(match.index, index);
    // A style attribute may end inside the parentheses. What was left open stays open, so it is never repaired.
    else result += depth === 0 ? "url(about:invalid)" : "url(about:invalid";
    cursor = index;
    startPattern.lastIndex = index;
  }
  return restore(result + text.slice(cursor));
}

const EMBEDDED_IMAGE_URL = /^data:image\//iu;

/** Keep a url() only for embedded images and the app's own files (absolute, same origin). */
function isLocalCssUrl(body: string): boolean {
  let value = trimCss(body);
  const quote = value[0];
  if (quote === '"' || quote === "'") value = trimCss(value.slice(1, value.endsWith(quote) ? -1 : undefined));
  if (EMBEDDED_IMAGE_URL.test(value)) return true;
  // Escapes are decoded by the browser, so a URL that needs them is not checked here.
  return /^https?:\/\//iu.test(value) && !value.includes("\\") && remoteImageHref(value) === null;
}

/** The url()s a message may use when other sites are allowed. An empty one loads nothing. */
function isAllowedCssUrl(body: string): boolean {
  return /^[ \t]*(?:$|["']?(?:data:image\/|https?:\/\/))/iu.test(body);
}

/** Drop each url() that `isAllowed` refuses, also one the text leaves open, which a browser closes and loads. */
function dropCssUrls(css: string, isAllowed: (body: string) => boolean): string {
  if (!/url/i.test(css)) return css;
  return replaceInCss(css, /url[ \t]*\(([^)]*)(\)|$)/giu, (match, body, end) =>
    isAllowed(body) ? match : end ? "none" : "none(",
  );
}

/** Drop every CSS source that would make the browser contact another site. */
function dropRemoteCssUrls(css: string): string {
  const local = neutralizeUnsafeImageSets(css.replace(/(?<![-\w\u0080-\uffff])src[ \t]*\(/giu, "url(")).replace(
    /url[ \t]*\(([^)]*)\)/giu,
    (match: string, body: string) => (isLocalCssUrl(body) ? match : "none"),
  );
  return dropCssUrls(local, isLocalCssUrl);
}

/** One image-set() of embedded images, written without escapes. */
const EMBEDDED_IMAGE_SET = (() => {
  const space = "[ \\t\\n\\r\\f]*";
  const data = String.raw`data:image/[^"'()\\ \t\n\r\f]+`;
  const source = `(?:url\\(${space}(?:"${data}"|'${data}'|${data})${space}\\)|"${data}"|'${data}')`;
  const type = String.raw`type\(${space}(?:"[^"\\]*"|'[^'\\]*')${space}\)`;
  const image = `${source}(?:${space}(?:\\d*\\.?\\d+(?:x|dppx|dpcm|dpi)|${type}))*${space}`;
  return new RegExp(`image-set\\(${space}${image}(?:,${space}${image})*\\)`, "gi");
})();

/**
 * Whether nothing in this text loads what `isAllowedUrl` refuses. It judges the text a browser returns for a rule, where
 * custom properties and values with var() are still as the author wrote them. So it takes a string or a comment that
 * looks like a url for one, and refuses whatever it cannot place.
 */
export function loadsOnlyAllowedUrls(
  css: string,
  isAllowedUrl: (urlStart: string) => boolean,
  otherSitesAllowed: boolean,
): boolean {
  if (!/\\|url\(|src\(|image\(|image-set\(/i.test(css)) return true;
  // An empty url() loads nothing. Escapes come after, or the escaped quote in `url("\"x")` would look like the last one.
  const decoded = decodeCssEscapes(css.replace(/url\([ \t\n\r\f]*(?:""|'')?[ \t\n\r\f]*\)/gi, "none"));
  for (const match of decoded.matchAll(/url\([ \t\n\r\f]*["']?[ \t\n\r\f]*/gi)) {
    const start = match.index + match[0].length;
    // Only the start of a url says where it goes, and an embedded image can be megabytes long.
    if (!isAllowedUrl(decoded.slice(start, start + 300))) return false;
  }
  if (otherSitesAllowed) return true;
  // src() and image() take an address from a string or a var(). No browser has them yet.
  if (/(?<![-\w\u0080-\uffff])(?:src\(|image\([^)]*["'(])/i.test(decoded)) return false;
  // image-set() takes a bare string. Each one must be readable as it stands, or the counts differ.
  return (decoded.match(/image-set\(/gi)?.length ?? 0) === (css.match(EMBEDDED_IMAGE_SET)?.length ?? 0);
}

/** An embedded image, or an address on the app's own origin that ends before the path begins. */
function isLocalUrlStart(url: string): boolean {
  if (EMBEDDED_IMAGE_URL.test(url)) return true;
  const origin = /^https?:\/\/[^/\\?#@"'() \t\n\r\f]+\//iu.exec(url)?.[0];
  return origin !== undefined && remoteImageHref(origin) === null;
}

/** The longest text to keep a result for: anything longer mostly holds embedded images. */
const MAX_CACHED_TEXT = 64 * 1024;
const MAX_CACHE_SIZE = 2_000_000;
const cachedResults = new Map<string, string>();
let cacheSize = 0;

/**
 * Return the result from last time for the same text. A message that is streamed in goes through these functions on every
 * frame, with the same style attributes and `<style>` blocks. `key` names everything else the result depends on.
 */
export function cachedCss(css: string, key: string, compute: () => string): string {
  if (css.length > MAX_CACHED_TEXT) return compute();
  const id = `${key}\0${css}`;
  const result = cachedResults.get(id) ?? compute();
  // About its size in characters, so the limit holds for a few long texts as well as for many short ones.
  const sizeOf = (name: string, value: string) => name.length + value.length + 100;
  if (!cachedResults.delete(id)) cacheSize += sizeOf(id, result);
  cachedResults.set(id, result); // The oldest entry comes first, so one that is used again moves to the end.
  if (cacheSize <= MAX_CACHE_SIZE) return result;
  // Make room for many at once. A Map steps over every entry it has deleted to find the oldest one that is left.
  for (const [oldest, value] of cachedResults) {
    if (cacheSize <= MAX_CACHE_SIZE * 0.75) break;
    cachedResults.delete(oldest);
    cacheSize -= sizeOf(oldest, value);
  }
  return result;
}

export type ChatMessageCssOptions = {
  /** False drops url() and image-set() sources on other sites. Defaults to true. */
  remoteUrls?: boolean;
  /**
   * For the HTML that `sanitizeChatHtml` has cleaned with a `controlIdPrefix`: selectors find the names it has rewritten,
   * and the CSS may use `content` and `position: sticky`.
   */
  controls?: boolean;
};

const surfaceOf = (options: ChatMessageCssOptions): CssSurface => (options.controls ? "chat" : "message");

/** What `sanitizeChatMessageText` enforces, for the browser's reading of the result. */
export function messageCssPolicy(options: ChatMessageCssOptions, salt = ""): CssPolicy {
  const otherSitesAllowed = options.remoteUrls !== false;
  const isWebUrlStart = (url: string) => /^(?:data:image\/|https?:\/\/)/iu.test(url);
  return {
    loadsOnlyAllowed: (css) =>
      loadsOnlyAllowedUrls(css, otherSitesAllowed ? isWebUrlStart : isLocalUrlStart, otherSitesAllowed),
    allowsDeclaration: (property, value) =>
      property !== "content" || (options.controls === true && isAllowedContent(value)),
    refusesCustomProperties: false,
    safePosition: (value) => safePosition(value, surfaceOf(options)),
    allowsFontFace: () => true,
    names: messageCssNames(salt),
  };
}

/** All that `removeUnsafeText` looks for. Most style attributes hold none of it. */
const MAYBE_UNSAFE_TEXT = /[\\@<!]|\/\*|expression|script|behavior|-moz-binding|content|url|src|image-set/i;

function removeUnsafeText(css: string, options: ChatMessageCssOptions): string {
  if (!MAYBE_UNSAFE_TEXT.test(css)) return css;
  const sanitized = stripGlobalAtRules(
    stripForbiddenStatementAtRules(canonicalizeKeywordEscapes(stripCssComments(css))),
  )
    .replace(/expression[ \t]*\([^)]*\)/gi, " ")
    .replace(/javascript[ \t]*:/gi, " ")
    .replace(/vbscript[ \t]*:/gi, " ")
    .replace(/(?<!x-)behavior[ \t]*:/gi, "x-behavior:")
    .replace(/(?<!x)-moz-binding[ \t]*:/gi, "x-moz-binding:")
    .replace(/url[ \t]*\([ \t]*(?!['"]?(?:data:image\/|https?:\/\/))(['"]?)[^)]+\)/gi, "none")
    .replace(/![ \t]*important/gi, " ")
    // In `@media (width<600px)` it compares. With a space behind it, that one cannot start a tag either.
    .replace(/@(?:media|container)(?![-\w])[^{};]*|</gi, (part) =>
      part === "<" ? "\\3c " : part.replace(/<(?![= ])/g, "< "),
    );
  const labelled = options.controls
    ? sanitizeContentDeclarations(sanitized)
    : replaceInCss(sanitized, CONTENT_DECLARATION, (_match, _value, terminator) => ` ${terminator}`);
  return options.remoteUrls === false ? dropRemoteCssUrls(labelled) : dropCssUrls(labelled, isAllowedCssUrl);
}

function sanitizeChatMessageText(css: string, options: ChatMessageCssOptions, keepSpacing = false): string {
  return sanitizeUntilStable(css, (current) =>
    trimCss(sanitizePositionDeclarations(removeUnsafeText(current, options), surfaceOf(options), keepSpacing)),
  );
}

/** Text that a url(), src(), image() or image-set() could come from. The checks add none of it to a text without it. */
const MAYBE_ADDRESS = /\\|url|src|image(?!:)/i;
/** The same for what a chat message may use and other HTML may not. */
const MAYBE_CHAT_ONLY = /\\|content|sticky|attr/i;

/** Let `attr(data-x)` read the attribute that has taken the place of `data-x`. */
function renameAttrs(css: string, options: ChatMessageCssOptions): string {
  if (!options.controls || !/attr\(/i.test(css)) return css;
  const { text, restore } = holdInertCss(css);
  return restore(renameMessageAttr(text));
}

/** Clean the text of a style attribute. */
export function sanitizeChatMessageCss(css: string, options: ChatMessageCssOptions = {}): string {
  // Whether other sites are allowed only matters to CSS with an address in it.
  const keyOf = (text: string) =>
    "attribute" +
    (MAYBE_ADDRESS.test(text) ? `\0${options.remoteUrls !== false}` : "") +
    (options.controls && MAYBE_CHAT_ONLY.test(text) ? "\0chat" : "");
  return cachedCss(css, keyOf(css), () => {
    // Where the browser writes the result, the spacing of the text it reads does not show.
    const clean = (text: string) => renameAttrs(sanitizeChatMessageText(text, options, canConfine()), options);
    const result = confineDeclarations(clean(css), messageCssPolicy(options));
    // ChatMessage cleans its HTML twice, so these results come here again. The browser has read this one already, and if
    // the checks leave it alone as well, it is its own result.
    if (clean(result) === result) cachedCss(result, keyOf(result), () => result);
    return result;
  });
}

/** Clean the text of a message's `<style>` blocks and keep it inside the element that `scopeSelector` names. */
export function scopeChatMessageCss(css: string, scopeSelector: string, options: ChatMessageCssOptions = {}): string {
  return cachedCss(css, `${surfaceOf(options)}\0${options.remoteUrls !== false}\0${scopeSelector}`, () => {
    const sanitized = renameAttrs(sanitizeChatMessageText(css, options), options);
    const salt = hashCssScope(`${scopeSelector}\\0${sanitized}`);
    // Only at-rules bring names that the whole document shares.
    const namespaced = sanitized.includes("@") ? namespaceMessageCssGlobals(sanitized, salt) : sanitized;
    // The checks read text, so they see the CSS that is really used: the renamed one.
    const checked = namespaced === sanitized ? sanitized : sanitizeChatMessageText(namespaced, options);
    const scoped = scopeCssRules(checked, scopeSelector, {
      anchor: scopeAnchor(scopeSelector),
      renameSelector: options.controls ? renameMessageSelector : undefined,
    });
    return confineCss(trimCss(scoped), scopeSelector, messageCssPolicy(options, salt));
  });
}
