// Shared-message HTML may include author-supplied inline styles and <style>
// blocks. Keep that CSS useful, but prevent it from escaping the message box.

import postcss, { CssSyntaxError, type AtRule, type Node, type Root } from "postcss";
import { remoteImageHref } from "./remote-images";

/**
 * The CSS whose text is not structure, one match per piece, as browsers read it (CSS Syntax, section 4): strings,
 * comments, unquoted url()s, and names with their escapes. Every scanner here steps over these alike, so none takes
 * live CSS for quoted text: a quote inside an unquoted url(), or an escaped one, opens no string.
 */
const CSS_TOKEN = new RegExp(
  [
    // A line break ends a string that no quote has closed.
    String.raw`"([^"\\\n\r\f]*(?:\\(?:\r\n|[^])[^"\\\n\r\f]*)*)("?)`,
    String.raw`'([^'\\\n\r\f]*(?:\\(?:\r\n|[^])[^'\\\n\r\f]*)*)('?)`,
    String.raw`/\*[^]*?(?:\*/|$)`,
    "<!--",
    // Only the exact name url takes unquoted text: #url( and @url( do not, nor does a longer name (the last line).
    String.raw`(?<![#@])(url\()(?![ \t\n\r\f]*["'])([^)\\]*(?:\\[^][^)\\]*)*)(\)?)`,
    String.raw`(?:[-\w\0\u0080-\uffff]+|\\(?:[0-9a-f]{1,6}(?:\r\n|[ \t\n\r\f])?|[^]))+`,
  ].join("|"),
  "gi",
);
const MAX_SANITIZE_PASSES = 8;
const SAFE_POSITION_VALUES = new Set([
  "absolute",
  "inherit",
  "initial",
  "relative",
  "revert",
  "revert-layer",
  "static",
  "unset",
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
    CSS_TOKEN,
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
  return css.replace(CSS_TOKEN, (token) => (token.startsWith("/*") ? " " : token));
}

/** Decode CSS escape sequences (`\XX` hex, `\c` literal) to browser-parsed characters. */
function decodeCssEscapes(input: string): string {
  return input.replace(
    /\\(?:([0-9a-fA-F]{1,6})\s?|([\s\S]))/g,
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
  return css.replace(CSS_TOKEN, (token) =>
    /^["']/.test(token)
      ? token
      : token.replace(/\\(?:[0-9a-fA-F]{1,6}\s?|[\s\S])/g, (escape) => {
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
const UNQUOTED_FAMILY = /^(?:[-\w\s\u0080-\uffff]|\\[^"'\\])+$/;

/**
 * Put the new names of renamed font families into a value. Only a whole string or, outside strings, a name that needs
 * no quotes counts as a family: a font can be called `'`, and renaming each `'` would open and close strings.
 * `unquoted` builds the pattern for a name without quotes from its escaped text, with the text before it as group 1.
 */
export function renameFontFamilies(
  value: string,
  families: ReadonlyMap<string, string>,
  unquoted: (escapedName: string) => RegExp,
): string {
  let renamed = replaceInCss(value, /"([^"]*)"|'([^']*)'/g, (match, double, single) => {
    const family = families.get((double || single || "").toLowerCase());
    return family ? `"${family}"` : match;
  });
  for (const [name, family] of [...families].sort(([left], [right]) => right.length - left.length)) {
    if (!UNQUOTED_FAMILY.test(name)) continue;
    const pattern = unquoted(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    renamed = replaceInCss(renamed, pattern, (_match, before) => `${before}"${family}"`);
  }
  return renamed;
}

/** Namespace the global names that CSS requires for otherwise message-local animations and fonts. */
function namespaceMessageCssGlobals(css: string, scopeSelector: string): string {
  const salt = hashCssScope(`${scopeSelector}\\0${css}`);
  const animationNames = new Map<string, string>();
  const fontNames = new Map<string, string>();
  const propertyNames = new Map<string, string>();
  try {
    const { text, restore } = holdInertCss(css);
    const root = postcss.parse(text, { from: undefined });
    root.walkAtRules((atRule) => {
      const ruleName = atRule.name.toLowerCase();
      if (ruleName === "keyframes" || ruleName === "-webkit-keyframes") {
        const name = atRule.params.trim();
        if (!/^[-_A-Za-z][-_A-Za-z0-9]*$/u.test(name)) {
          atRule.remove();
          return;
        }
        const replacement = `mari-msg-${salt}-${name}`;
        animationNames.set(name, replacement);
        atRule.params = replacement;
        return;
      }
      if (ruleName === "property") {
        const name = atRule.params.trim();
        if (!/^--[-_A-Za-z0-9]+$/u.test(name)) {
          atRule.remove();
          return;
        }
        const replacement = `--mari-msg-${salt}-${name.slice(2)}`;
        propertyNames.set(name, replacement);
        atRule.params = replacement;
        return;
      }
      if (ruleName === "layer") {
        const name = atRule.params.trim();
        if (!atRule.nodes) {
          atRule.remove();
          return;
        }
        if (!name) return; // Anonymous layers do not create a document-global name.
        if (!/^[-_A-Za-z][-_A-Za-z0-9]*(?:\.[-_A-Za-z][-_A-Za-z0-9]*)*$/u.test(name)) {
          atRule.remove();
          return;
        }
        atRule.params = `mari-msg-layer-${salt}-${hashCssScope(name)}`;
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
        const family = restore(declaration.value).trim();
        const quoted = /^(?:"([^"]+)"|'([^']+)')$/u.exec(family);
        const name = (quoted?.[1] ?? quoted?.[2] ?? family).trim();
        if (!name) {
          atRule.remove();
          return;
        }
        const replacement = `mari-msg-font-${salt}-${hashCssScope(name.toLowerCase())}`;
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
        value = renameFontFamilies(
          value,
          fontNames,
          (name) => new RegExp(`(^|[^-_A-Za-z0-9\\\\])${name}(?=$|[^-_A-Za-z0-9])`, "gi"),
        );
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

function isInsideGlobalRule(node: Node, globalAtRules: ReadonlySet<string>): boolean {
  for (let parent: Node | undefined = node.parent; parent; parent = parent.parent) {
    if (parent.type === "atrule" && globalAtRules.has((parent as AtRule).name.toLowerCase())) return true;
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
    else if (depth === 0 && /[\s>~+|]/u.test(char)) break;
  }
  return /^\s*(?:[~+]|\|\|)/u.test(selector.slice(index));
}

function scopeMessageSelector(selector: string, scopeSelector: string): string {
  if (selector === ":root" || selector === "html" || selector === "body") return scopeSelector;
  return `${scopeSelector} ${selector}`;
}

/** Browsers close blocks left open at the end of a stylesheet; mirror that instead of dropping it all. */
function parseCss(css: string, closeUnclosedBlocks: boolean): Root {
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
 * True when a browser is still inside a bracket at the end of the CSS, and so reads what comes after it as part of it:
 * the next card's rules share one <style>. PostCSS takes `({)` for a closed pair.
 */
function leavesBracketOpen(heldCss: string): boolean {
  const structure = heldCss.replace(CSS_TOKEN, (token) => (/^url\([^)]*$/i.test(token) ? "(" : " "));
  const closers: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
  const open: string[] = [];
  for (const [bracket] of structure.matchAll(/[()[\]{}]/g)) {
    const closer = closers[bracket];
    if (closer) open.push(closer);
    else if (bracket === open.at(-1)) open.pop();
  }
  return open.length > 0;
}

export type ScopeCssRulesOptions = {
  /** Rewrites one trimmed selector to sit inside the scope. Defaults to message scoping. */
  mapSelector?: (selector: string, scopeSelector: string) => string;
  /** At-rules kept outside the scope because they hold no selectors (fonts, animations). */
  globalAtRules?: ReadonlySet<string>;
  closeUnclosedBlocks?: boolean;
};

/**
 * Parse complete rules so browser error recovery can never expose an unscoped selector.
 * Selectors that would reach a sibling of the scope element are dropped.
 */
export function scopeCssRules(css: string, scopeSelector: string, options: ScopeCssRulesOptions = {}): string {
  const mapSelector = options.mapSelector ?? scopeMessageSelector;
  const globalAtRules = options.globalAtRules ?? PRESERVED_GLOBAL_AT_RULES;
  try {
    const { text, restore } = holdInertCss(flattenCssLineBreaks(css), scopeSelector);
    const root = parseCss(text, options.closeUnclosedBlocks === true);
    root.walkAtRules((atRule) => {
      const name = atRule.name.toLowerCase();
      const known = globalAtRules.has(name) || CONDITIONAL_AT_RULES.has(name);
      // Inside a rule, `@scope (& ~ .x)` picks elements outside its parent, as a nested rule does.
      if (!known || !atRule.nodes || (name === "scope" && isInsideStyleRule(atRule))) atRule.remove();
    });
    root.walkDecls((declaration) => {
      // Outside a style rule, `--x:{} .y{}` is one declaration to PostCSS, but browsers read `.y{}` as a rule. In
      // @scope, a declaration there styles the elements its prelude names, wherever they are.
      const placed = isInsideStyleRule(declaration) || isInsideGlobalRule(declaration, globalAtRules);
      // PostCSS takes any statement that starts with `--` for a custom property, and its blocks for the value. In
      // `--x.y:hover{} & ~ .z{}` browsers read two nested rules.
      const named =
        !declaration.prop.startsWith("--") ||
        (CUSTOM_PROPERTY_NAME.test(declaration.prop) && /^[ \t]*:/.test(declaration.raws.between ?? ":"));
      if (!placed || !named) declaration.remove();
    });
    root.walkRules((rule) => {
      if (isInsideGlobalRule(rule, globalAtRules)) return;
      if (isInsideStyleRule(rule)) {
        // Native nesting can select outside its parent through `&`, root
        // selectors, or relative combinators. Authors can express the same
        // styling as an ordinary selector, which this scoper contains safely.
        rule.remove();
        return;
      }
      const selectors = rule.selectors
        .map((selector) => mapSelector(selector.trim(), scopeSelector))
        .filter((selector) => !selectsScopeSibling(selector, scopeSelector));
      if (selectors.length === 0) rule.remove();
      else rule.selectors = selectors;
    });
    const scoped = root.toString();
    return leavesBracketOpen(scoped) ? "" : restore(scoped);
  } catch {
    return ""; // Malformed author CSS is safer to omit than to let the browser recover globally.
  }
}

/** Strip statement at-rules through their terminating semicolon, respecting strings and functions. */
function stripForbiddenStatementAtRules(css: string): string {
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

function sanitizePositionDeclarations(css: string): string {
  return css.replace(
    /(^|[;{}])(\s*)position\s*:\s*([^;}]*)/gim,
    (_match, boundary: string, spacing: string, rawValue: string) => {
      const value = rawValue
        .replace(/!important/gi, "")
        .trim()
        .toLowerCase();
      const safeValue =
        value === "fixed" || value === "sticky" ? "absolute" : SAFE_POSITION_VALUES.has(value) ? value : "static";
      return `${boundary}${spacing}position:${safeValue}`;
    },
  );
}

/**
 * CSS Images also accepts a bare quoted URL inside image-set(). Keep an image-set only when every
 * source is an embedded data:image; anything else becomes an inert url(). Line breaks stay, because
 * theme CSS comes through here too.
 */
export function neutralizeUnsafeImageSets(css: string): string {
  const { text, restore } = holdInertCss(css);
  const startPattern = /(?:-webkit-)?image-set\s*\(/giu;
  let result = "";
  let cursor = 0;
  for (let match = startPattern.exec(text); match; match = startPattern.exec(text)) {
    let depth = 1;
    let index = startPattern.lastIndex;
    for (; index < text.length && depth > 0; index++) {
      if (text[index] === "(") depth++;
      else if (text[index] === ")") depth--;
    }
    const expression = restore(text.slice(match.index, index));
    const sources = expression.match(/(?:url\s*\(\s*)?["']?data:image\/[^")'\s]+["']?\s*\)?/giu) ?? [];
    const remainder = expression
      .replace(/^(?:-webkit-)?image-set\s*\(/iu, "")
      .replace(/\)$/u, "")
      .replace(/(?:url\s*\(\s*)?["']?data:image\/[^")'\s]+["']?\s*\)?/giu, "")
      .replace(/\btype\s*\([^)]*\)/giu, "")
      .replace(/(?:\d+(?:\.\d+)?x|\d+dpi|\d+dpcm|\d+dppx)/giu, "")
      .replace(/[\s,]/gu, "");
    result += text.slice(cursor, match.index);
    if (sources.length > 0 && remainder.length === 0) result += expression;
    // A style attribute may end inside the parentheses. What was left open stays open, so it is never repaired.
    else result += depth === 0 ? "url(about:invalid)" : "url(about:invalid";
    cursor = index;
    startPattern.lastIndex = index;
  }
  return restore(result + text.slice(cursor));
}

/** Keep a url() only for embedded images and the app's own files (absolute, same origin). */
function isLocalCssUrl(body: string): boolean {
  let value = body.trim();
  const quote = value[0];
  if (quote === '"' || quote === "'") value = value.slice(1, value.endsWith(quote) ? -1 : undefined).trim();
  if (/^data:image\//iu.test(value)) return true;
  // Escapes are decoded by the browser, so a URL that needs them is not checked here.
  return /^https?:\/\//iu.test(value) && !value.includes("\\") && remoteImageHref(value) === null;
}

/** The url()s a message may use when other sites are allowed. An empty one loads nothing. */
function isAllowedCssUrl(body: string): boolean {
  return /^\s*(?:$|["']?(?:data:image\/|https?:\/\/))/iu.test(body);
}

/** Drop each url() that `isAllowed` refuses, also one the text leaves open, which a browser closes and loads. */
function dropCssUrls(css: string, isAllowed: (body: string) => boolean): string {
  return replaceInCss(css, /url\s*\(([^)]*)(\)|$)/giu, (match, body, end) =>
    isAllowed(body) ? match : end ? "none" : "none(",
  );
}

/** Drop every CSS source that would make the browser contact another site. */
function dropRemoteCssUrls(css: string): string {
  const local = neutralizeUnsafeImageSets(css.replace(/(?<![-\w])src\s*\(/giu, "url(")).replace(
    /url\s*\(([^)]*)\)/giu,
    (match: string, body: string) => (isLocalCssUrl(body) ? match : "none"),
  );
  return dropCssUrls(local, isLocalCssUrl);
}

export type ChatMessageCssOptions = {
  /** False drops url() and image-set() sources on other sites. Defaults to true. */
  remoteUrls?: boolean;
};

function sanitizeChatMessageCssOnce(css: string, options: ChatMessageCssOptions): string {
  let sanitized = canonicalizeKeywordEscapes(stripCssComments(css));
  sanitized = stripGlobalAtRules(stripForbiddenStatementAtRules(sanitized))
    .replace(/expression\s*\([^)]*\)/gi, " ")
    .replace(/javascript\s*:/gi, " ")
    .replace(/vbscript\s*:/gi, " ")
    .replace(/(?<!x-)behavior\s*:/gi, "x-behavior:")
    .replace(/(?<!x)-moz-binding\s*:/gi, "x-moz-binding:")
    .replace(/url\s*\(\s*(?!['"]?(?:data:image\/|https?:\/\/))(['"]?)[^)]+\)/gi, "none")
    .replace(/!\s*important/gi, " ")
    .replace(/(?<![-\w])content\s*:[^;}]*/gi, " ")
    .replace(/</g, "\\3c ");
  sanitized = options.remoteUrls === false ? dropRemoteCssUrls(sanitized) : dropCssUrls(sanitized, isAllowedCssUrl);
  return sanitizePositionDeclarations(sanitized).trim();
}

export function sanitizeChatMessageCss(css: string, options: ChatMessageCssOptions = {}): string {
  return sanitizeUntilStable(css, (current) => sanitizeChatMessageCssOnce(current, options));
}

export function scopeChatMessageCss(css: string, scopeSelector: string, options: ChatMessageCssOptions = {}): string {
  const namespaced = namespaceMessageCssGlobals(sanitizeChatMessageCss(css, options), scopeSelector);
  // The checks read text, so they see the CSS that is really used: the renamed one.
  return scopeCssRules(sanitizeChatMessageCss(namespaced, options), scopeSelector).trim();
}
