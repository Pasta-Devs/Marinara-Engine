// Card CSS — sanitize + scope creator-notes CSS
//
// Locks down untrusted card CSS (no network/script, no scope escape, no
// theme-token override) and scopes every rule under a per-card selector.
// Consumed by CreatorNotesCssInjector. This is distinct from the inline
// message-CSS helpers in ChatMessage.tsx, which sanitize the author's own
// inline <style> blocks rather than CSS imported from a character card.
//
// SECURITY: this is the shared card-CSS sanitizer — keep it in sync with
// upstream hardening of the same logic.

import {
  cachedCss,
  canonicalizeKeywordEscapes,
  decodeCssEscapes,
  flattenCssLineBreaks,
  loadsOnlyAllowedUrls,
  neutralizeUnsafeImageSets,
  pairsBrackets,
  renameFontFamilies,
  replaceInCss,
  safePosition,
  sanitizePositionDeclarations,
  sanitizeUntilStable,
  scopeCssRules,
  stripCssComments,
  trimCss,
} from "./chat-message-css";
import { confineCss, scopeAnchor, type CssPolicy } from "./css-browser-confine";

export type ChatModeFilter = "roleplay" | "conversation" | "game";

const CHAT_MODE_RE = /@chat-mode[ \t]+(roleplay|conversation|game)[ \t]*\{/gi;

function findCssBlockEnd(css: string, bodyStart: number): { end: number; closed: boolean } {
  let depth = 1;
  let i = bodyStart;
  let quote: string | null = null;
  let escaped = false;
  let inComment = false;

  while (i < css.length && depth > 0) {
    const ch = css[i]!;
    const next = css[i + 1];
    if (inComment) {
      if (ch === "*" && next === "/") {
        inComment = false;
        i += 2;
      } else {
        i++;
      }
      continue;
    }
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      inComment = true;
      i += 2;
      continue;
    }
    if (ch === "\\") {
      // An escaped character is part of an identifier, never a quote or brace.
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      i++;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") depth--;
    i++;
  }

  return { end: i, closed: depth === 0 };
}

/**
 * Filter CSS by `@chat-mode <mode> { ... }` blocks.
 *
 * - `@chat-mode conversation { ... }` → included only in conversation mode
 * - `@chat-mode roleplay { ... }` → included only in roleplay mode
 * - `@chat-mode game { ... }` → included only in game mode
 * - CSS outside any `@chat-mode` block → included in ALL modes
 *
 * Card creators use this to target styles to specific surfaces while
 * keeping a shared base that applies everywhere.
 */
export function filterCssByMode(rawCss: string, chatMode: ChatModeFilter): string {
  const css = flattenCssLineBreaks(rawCss);
  const chunks: string[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;
  CHAT_MODE_RE.lastIndex = 0;

  while ((match = CHAT_MODE_RE.exec(css)) !== null) {
    // Emit any CSS between the last block and this one (unscoped = all modes)
    if (match.index > cursor) {
      chunks.push(css.slice(cursor, match.index));
    }

    const targetMode = match[1]!.toLowerCase();
    const bodyStart = match.index + match[0].length;

    const block = findCssBlockEnd(css, bodyStart);
    const body = css.slice(bodyStart, block.closed ? block.end - 1 : block.end);
    cursor = block.end;
    CHAT_MODE_RE.lastIndex = block.end;

    if (targetMode === chatMode) {
      chunks.push(body);
    }
  }

  // Trailing CSS after the last @chat-mode block (unscoped = all modes)
  if (cursor < css.length) {
    chunks.push(css.slice(cursor));
  }

  return chunks.join(" ");
}

/** Theme tokens that card CSS must never override. */
const THEME_TOKEN_BLOCKLIST: readonly string[] = [
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--popover",
  "--popover-foreground",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--secondary-foreground",
  "--muted",
  "--muted-foreground",
  "--accent",
  "--accent-foreground",
  "--destructive",
  "--destructive-foreground",
  "--border",
  "--input",
  "--ring",
  "--radius",
  "--sidebar",
  "--sidebar-background",
  "--sidebar-foreground",
  "--sidebar-primary",
  "--sidebar-primary-foreground",
  "--sidebar-accent",
  "--sidebar-accent-foreground",
  "--sidebar-border",
  "--sidebar-ring",
  "--color-background",
  "--color-foreground",
  "--color-card",
  "--color-card-foreground",
  "--color-popover",
  "--color-popover-foreground",
  "--color-primary",
  "--color-primary-foreground",
  "--color-secondary",
  "--color-secondary-foreground",
  "--color-muted",
  "--color-muted-foreground",
  "--color-accent",
  "--color-accent-foreground",
  "--color-destructive",
  "--color-destructive-foreground",
  "--color-border",
  "--color-input",
  "--color-ring",
  "--color-sidebar",
  "--color-sidebar-foreground",
  "--color-sidebar-border",
  "--color-sidebar-accent",
  "--color-sidebar-accent-foreground",
];

const MAX_CONTENT_TEXT = 200;
const QUOTED_TEXT = /(['"])((?:\\.|(?!\1)[^])*)\1/g;

function sanitizeContentText(text: string): string {
  return text.replace(/[<>]/g, "").slice(0, MAX_CONTENT_TEXT);
}

function sanitizeContentQuotedSegments(value: string): string {
  return value.replace(QUOTED_TEXT, (_match, quote: string, text: string) => {
    return `${quote}${sanitizeContentText(text)}${quote}`;
  });
}

const CONTENT_TOKEN_RE =
  /("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|(?:counter|counters|attr)[ \t]*\([^)]*\)|open-quote|close-quote|no-open-quote|no-close-quote|none|normal)[ \t]*/gi;

function isAllowedContentExpression(value: string): boolean {
  return trimCss(value.replace(CONTENT_TOKEN_RE, "")).length === 0;
}

function sanitizeContentDeclarationValue(value: string, terminator: string): string {
  const normalized = trimCss(value);
  // Allow empty string content (pseudo-element clearing)
  if (/^(['"])[ \t]*\1$/.test(normalized)) {
    return `content: ${normalized}${terminator}`;
  }
  // Allow quoted text with sanitization
  const quoted = normalized.match(/^(['"])(.*)\1$/);
  if (quoted) {
    // Text that holds a double quote keeps its own quotes, or it would end early.
    const text = quoted[2]!;
    const quote = text.includes('"') ? quoted[1]! : '"';
    return `content: ${quote}${sanitizeContentText(text)}${quote}${terminator}`;
  }
  // Allow CSS functions like counter(), attr(), etc.
  if (isAllowedContentExpression(normalized)) {
    return `content: ${sanitizeContentQuotedSegments(normalized)}${terminator}`;
  }
  return `content: ''${terminator}`;
}

function sanitizeContentDeclarations(css: string): string {
  return replaceInCss(css, /(?<![-\w\u0080-\uffff])content[ \t]*:([^;}]*)([;}]?)/gi, (_match, value, terminator) =>
    sanitizeContentDeclarationValue(value, terminator),
  );
}

/**
 * The only addresses a card may use: embedded images and fonts, no generic application/octet-stream. OTHER_URL also
 * leaves the page's own parts (url(#grad)) and a theme's bundled pictures (theme:<name>), which reach no network.
 */
const EMBEDDED_DATA = String.raw`data:(?:image\/|font\/|application\/(?:font|x-font))`;
const EMBEDDED_URL_START = new RegExp(`^(?:${EMBEDDED_DATA}|about:invalid)`, "i");
const LOCAL_REFERENCE = String.raw`(?:#[\w-]+|theme:[a-z0-9][a-z0-9._-]*)[ \t\n\r\f]*['"]?[ \t\n\r\f]*\)`;
const OTHER_URL = new RegExp(
  String.raw`url[ \t\n\r\f]*\([ \t\n\r\f]*(['"]?)[ \t\n\r\f]*(?!['"]?[ \t\n\r\f]*(?:${EMBEDDED_DATA}|${LOCAL_REFERENCE}))[^)]*\)`,
  "gi",
);

/** An @font-face needs at least one source, every url() in it must be a font data: URI, and none may be local(). */
function hasOnlyEmbeddedFontSources(fontFace: string): boolean {
  const urls = fontFace.match(/url[ \t\n\r\f]*\([^)]*\)/gi) ?? [];
  return (
    urls.length > 0 &&
    urls.every((url) =>
      /url[ \t\n\r\f]*\([ \t\n\r\f]*(['"]?)[ \t\n\r\f]*data:(?:font\/|application\/(?:font|x-font))/i.test(url),
    ) &&
    !/(?<![-\w\u0080-\uffff])local[ \t\n\r\f]*\(/i.test(fontFace)
  );
}

/**
 * Strip the CSS constructs that are dangerous no matter where the CSS is injected:
 * network exfiltration (url()/@import/@namespace/@font-face), script execution
 * (expression()/javascript:/vbscript:/behavior/-moz-binding), and browsing-history
 * probing (:visited).
 *
 * Unlike scoped card CSS, app-level theme and extension CSS is allowed to override
 * theme tokens, use !important, and position elements — so it must be run through
 * THIS function rather than sanitizeChatCss, which additionally applies card-only
 * scope/theme-protection passes that would neuter a legitimate theme.
 */
export function stripDangerousCss(css: string): string {
  let out = stripCssComments(css);

  // Escape normalization
  // Canonicalize escaped keyword characters up front so every literal-text guard below sees the
  // tokens a browser would actually parse (e.g. `\75rl(` → `url(`, `po\73ition` → `position`).
  // Benign escapes in selectors (digits/punctuation) and string contents are preserved (#1989).
  out = canonicalizeKeywordEscapes(out);
  // CSS Values 5's src("…") is url() with a string; browsers don't run it yet, but when they do it
  // must meet the same allowlist (security audit, 2026-11-09).
  out = out.replace(/(?<![-\w])src\s*\(/gi, "url(");

  // ── Network exfiltration prevention ──
  // Strip ALL url() except data: URIs for images and fonts (no external network requests), and
  // same-document fragment references like url(#grad) that SVG paints and filters use, and
  // `theme:<name>` references to a theme's own bundled pictures (lib/theme-images.ts turns those
  // into blob: URLs after sanitising; on their own they never reach the network).
  out = out.replace(OTHER_URL, "url(about:invalid)");
  // CSS Images also accepts a bare quoted URL inside image-set(). Normalize
  // those sources to url() so the same allowlist above governs them. Embedded
  // data:image choices remain usable; external/relative sources become inert.
  out = neutralizeUnsafeImageSets(out);
  // Strip @import (network request + CSS injection)
  out = out.replace(/@import(?![-\w\\\u0080-\uffff])[^;]*(?:;|$)/gi, " ");
  // Strip @namespace
  out = out.replace(/@namespace(?![-\w\\\u0080-\uffff])[^;]*(?:;|$)/gi, " ");
  // Keep an @font-face block only if every source is a FONT data: URI. The block must carry
  // at least one url() (an empty url() set would otherwise pass vacuously), every url() must
  // be a font data: URI, and local() sources are rejected — they reference installed fonts
  // (non-data, usable for fingerprinting) and fall outside the documented "embedded data:
  // fonts only" contract. External URLs were already neutralized to url(about:invalid) above,
  // and image/* data URIs (allowed for general url() use) are not valid font sources.
  // A block left open at the end counts too: browsers close it, and so does scopeChatCss.
  out = replaceInCss(out, /@font-face[ \t\n\r\f]*\{[^}]*(?:\}|$)/gi, (block) =>
    hasOnlyEmbeddedFontSources(block) ? block : " ",
  );

  // Script/expression injection
  // Preserve a space whenever syntax is removed so surrounding fragments can
  // never concatenate into a new forbidden token after this pass.
  out = out.replace(/expression[ \t\n\r\f]*\([^)]*\)/gi, " ");
  out = out.replace(/javascript[ \t\n\r\f]*:/gi, " ");
  out = out.replace(/vbscript[ \t\n\r\f]*:/gi, " ");
  out = out.replace(/behavior[ \t\n\r\f]*:[^;]*/gi, " ");
  out = out.replace(/-moz-binding[ \t\n\r\f]*:[^;]*/gi, " ");

  // History probing
  // Strip :visited — can detect browsing history via style differences
  out = out.replace(/:visited/gi, ":link");

  return out;
}

/**
 * Remove dangerous constructs from CSS and additionally lock it down for use as
 * scoped card CSS.
 *
 * Security model: card CSS is untrusted user content shared between users.
 * A malicious card creator must not be able to:
 * - Make network requests (data exfiltration, IP tracking)
 * - Escape the scoped container to style/probe app UI
 * - Override application theme tokens
 * - Inject phishing content via `content` property
 * - Cause denial-of-service via resource-heavy rules
 */
function sanitizeChatCss(css: string): string {
  let out = stripDangerousCss(css);

  // Scope escape prevention
  // Strip :has() — can probe elements outside the scoped container
  out = out.replace(/:has[ \t]*\([^)]*\)/gi, " ");
  // Keep plain positions, except that fixed becomes absolute (prevent viewport overlays)
  out = sanitizePositionDeclarations(out, "card", true);

  // Content injection prevention
  // Allow content property with sanitized text (for decorative labels in card CSS).
  // Strip HTML-like characters and cap length to prevent phishing/UI spoofing.
  out = sanitizeContentDeclarations(out);
  // Strip </style (prevent injection breakout)
  out = out.replace(/<\/style/gi, " ");

  // Theme protection
  // Strip theme token declarations
  out = out.replace(
    new RegExp(
      `(${THEME_TOKEN_BLOCKLIST.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})[ \\t]*:[^;]*;?`,
      "gi",
    ),
    " ",
  );
  // Strip !important (prevent overriding app styles)
  out = out.replace(/![ \t]*important/gi, " ");

  return out;
}

/**
 * Stable, short, non-cryptographic hash (FNV-1a, base36). Used only to salt
 * generated identifiers so they can't collide between independent card CSS
 * specimens — it does not need to be secure, just deterministic.
 */
function hashCss(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

// Card CSS keeps fonts and animations (namespaced above) but never registers global @property names.
const CARD_GLOBAL_AT_RULES: ReadonlySet<string> = new Set(["font-face", "keyframes"]);

/** What `sanitizeChatCss` enforces on declarations and names, for the browser's reading of the result. */
export const CARD_CSS_POLICY: CssPolicy = {
  loadsOnlyAllowed: (css) => loadsOnlyAllowedUrls(css, (url) => EMBEDDED_URL_START.test(url), false),
  allowsDeclaration: (property, value) =>
    property === "content"
      ? isAllowedContentExpression(value) &&
        [...value.matchAll(QUOTED_TEXT)].every(([, , text]) => decodeCssEscapes(text!).length <= MAX_CONTENT_TEXT)
      : !THEME_TOKEN_BLOCKLIST.includes(property),
  refusesCustomProperties: true,
  safePosition: (value) => safePosition(value, "card"),
  allowsFontFace: hasOnlyEmbeddedFontSources,
  // Cards share layer names, so any name will do.
  names: { keyframes: "mc-", font: "mc-font-", property: null, layer: "" },
};

function scopeCardSelector(selector: string, scopeSelector: string): string {
  const withScope = () => scopeSelector;
  // :root, html, body -> scopeSelector (targets the scope element itself)
  if (/^(:root|html|body)$/i.test(selector)) return scopeSelector;
  // Starts with :root, html, body (descendant or chained) -> replace prefix with scope
  if (/^(:root|html|body)[ \t:.[]/i.test(selector)) return selector.replace(/^(:root|html|body)/i, withScope);
  // [data-card-css] alone -> scopeSelector (self-reference in exclusive mode)
  if (/^\[data-card-css\]$/i.test(selector)) return scopeSelector;
  // [data-card-css] with descendant -> replace with scope
  if (/^\[data-card-css\][ \t]/i.test(selector)) return selector.replace(/^\[data-card-css\]/i, withScope);
  // [data-card-css] with chained pseudo-classes or attribute selectors
  // e.g. [data-card-css]:not([data-grouped]), [data-card-css][data-grouped]
  // In exclusive mode the scope IS the element, so chain on it.
  // In chat mode the scope is a container, so keep as descendant (default).
  if (/^\[data-card-css\][:[.]/.test(selector) && scopeSelector.includes("[data-card-css=")) {
    return selector.replace(/^\[data-card-css\]/i, withScope);
  }
  // Otherwise prefix
  return `${scopeSelector} ${selector}`;
}

/**
 * Scope CSS rules under a given selector.
 * - Sanitizes input
 * - Namespaces @keyframes with "mc-" prefix
 * - Rewrites :root, html, body to the scope selector
 * - Prefixes all other selectors with the scope selector
 */
export function scopeChatCss(css: string, scopeSelector: string): string {
  return cachedCss(css, `card\0${scopeSelector}`, () =>
    confineCss(scopeCardCss(css, scopeSelector), scopeSelector, CARD_CSS_POLICY),
  );
}

function scopeCardCss(css: string, scopeSelector: string): string {
  let sanitized = sanitizeUntilStable(css, sanitizeChatCss);

  // Namespace @keyframes: @keyframes foo -> @keyframes mc-foo. A quoted name needs no space before it.
  sanitized = sanitized.replace(/@keyframes(?![-\w\u0080-\uffff])[ \t]*([^ \t{]+)/gi, (_match, name: string) => {
    return `@keyframes mc-${name}`;
  });

  // Rewrite animation-name references too
  sanitized = sanitized.replace(/animation(?:-name)?[ \t]*:[^;{}]*/gi, (match) => {
    // For each animation name token that isn't a keyword, prefix with mc-
    return match.replace(/:[ \t]*([^;{}]*)/, (_, value: string) => {
      const prefixed = value.replace(/(?:^|,[ \t]*)([a-zA-Z_][\w-]*)/g, (full, name: string) => {
        const keywords = new Set([
          "none",
          "initial",
          "inherit",
          "unset",
          "infinite",
          "alternate",
          "reverse",
          "alternate-reverse",
          "normal",
          "forwards",
          "backwards",
          "both",
          "running",
          "paused",
          "ease",
          "ease-in",
          "ease-out",
          "ease-in-out",
          "linear",
          "step-start",
          "step-end",
        ]);
        if (keywords.has(name) || /^\d/.test(name)) return full;
        return full.replace(name, `mc-${name}`);
      });
      return `: ${prefixed}`;
    });
  });

  // Namespace @font-face families so an embedded font can't override an app-wide
  // family (e.g. "Inter") outside the card. We rewrite the declared family in each
  // kept @font-face block to a unique "mc-font-*" name, then rewrite the
  // font-family / font references that point at it — mirroring @keyframes handling.
  //
  // @font-face rules are global (they can't be scoped under a selector), so the
  // namespaced name is salted with a per-card hash (scope + source). Without the
  // salt, two different cards that both embed `font-family: Inter` would both map to
  // `mc-font-Inter` and silently clobber each other in the global cascade. The salt
  // is stable per card, so multiple faces of the same family within one card
  // (regular/bold/italic) still share a name and remain a single family.
  const fontSalt = hashCss(`${scopeSelector}\\0${css}`);
  const fontFamilyMap = new Map<string, string>();
  sanitized = replaceInCss(sanitized, /@font-face[ \t]*\{([^}]*)(\}|$)/gi, (block, body, end) => {
    // The first `}` can belong to a value, as in `--a:{}` or `a:(})`, and a family after it would keep its name. No font
    // needs a brace, so make this an at-rule that nothing knows, and it goes with the rest of those.
    if (!pairsBrackets(body)) return block.replace("@", "@x-");
    // Every family in the block, because a browser takes the last one.
    const newBody = replaceInCss(
      body,
      /(font-family[ \t]*:[ \t]*)("[^"]*"|'[^']*'|[^;]+)/gi,
      (_decl, prefix, rawValue) => {
        const name = trimCss(trimCss(rawValue).replace(/^['"]|['"]$/g, ""));
        if (!name) return `${prefix}${rawValue}`;
        const namespaced = `mc-font-${name.replace(/[^a-zA-Z0-9_-]+/g, "-")}-${fontSalt}`;
        fontFamilyMap.set(name.toLowerCase(), namespaced);
        return `${prefix}"${namespaced}"`;
      },
    );
    return `@font-face {${newBody}${end}`;
  });
  if (fontFamilyMap.size > 0) {
    sanitized = sanitized.replace(
      /(?<![\w\u0080-\uffff])font(-family)?[ \t]*:[ \t]*([^;{}]+)/gi,
      (decl: string, familyOnly: string | undefined, value: string) =>
        decl.slice(0, decl.length - value.length) + renameFontFamilies(value, fontFamilyMap, !familyOnly),
    );
  }

  // Parse with the browser's tokenization (escapes included) so a rule body can never end
  // earlier than the sanitizer thinks and expose unscoped rules.
  // The checks run once more on the renamed text, which is the CSS that is really used.
  return scopeCssRules(sanitizeUntilStable(sanitized, sanitizeChatCss), scopeSelector, {
    mapSelector: scopeCardSelector,
    globalAtRules: CARD_GLOBAL_AT_RULES,
    closeUnclosedBlocks: true,
    anchor: scopeAnchor(scopeSelector),
  });
}
