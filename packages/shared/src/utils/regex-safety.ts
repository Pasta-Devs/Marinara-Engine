// Static safety heuristic for user-supplied regex patterns.
//
// Catches the most common ReDoS shapes — nested quantifiers like (a+)+, (a*)*,
// (a+|b)+, and ambiguous quantified alternatives like (a|ab)* — plus oversized
// sources, before the pattern is ever handed to RegExp.
//
// Not a full safe-regex replacement: false negatives are possible against
// expert-crafted patterns that pass star-height inspection but still backtrack
// catastrophically. The server-side timeout executor in
// packages/server/src/services/lorebook/regex-timeout.ts is the second line of
// defense for those cases.

export interface PatternSafetyOptions {
  /** Reject any source string longer than this. Default 1000. */
  maxLength?: number;
  /** Reject star height greater than this. 1 allows `a+`, `(a+)`, `(a)+`; rejects `(a+)+`. Default 1. */
  maxStarHeight?: number;
  /** Reject `{n,m}` (or `{n,}`) where m (or the unbounded upper) exceeds this. Default Infinity. */
  maxRepetition?: number;
}

const DEFAULTS: Required<PatternSafetyOptions> = {
  maxLength: 1000,
  maxStarHeight: 1,
  maxRepetition: Infinity,
};

const INVALID_QUANTIFIER = Symbol("invalid-quantifier");

interface ConsumedQuantifier {
  end: number;
  addsStarHeight: boolean;
  unbounded: boolean;
  required: boolean;
}

/**
 * Decide whether a regex source string is safe to compile and run against
 * untrusted input. Returns false for patterns likely to cause catastrophic
 * backtracking; the caller should fall back to literal substring matching.
 */
export function isPatternSafe(source: string, options: PatternSafetyOptions = {}): boolean {
  const { maxLength, maxStarHeight, maxRepetition } = { ...DEFAULTS, ...options };

  if (typeof source !== "string") return false;
  if (source.length === 0) return true;
  if (source.length > maxLength) return false;
  if (hasPolynomialBacktrackingRisk(source, maxRepetition)) return false;

  // Walk the source once, tracking:
  //   - whether we are inside a character class (where quantifier semantics differ)
  //   - whether the previous character is escaped
  //   - the stack of group "has-repetition-quantifier-after-close" markers, to compute star height
  //
  // Star height here is the maximum number of nested groups whose closing `)`
  // is followed by a repeating quantifier (`*`, `+`, `{n,m}`), counted along with
  // immediate repeating-quantifier atoms. A bare `a+` has star height 1; `(a+)+` has 2.
  //
  // The walker is deliberately conservative — it does not need to be a full
  // regex parser to catch the common ReDoS shapes.

  let i = 0;
  let groupDepth = 0;
  // For each open group, the running max star height of atoms inside it.
  const groupInnerHeight: number[] = [];
  const groupBodyStart: number[] = [];
  let topLevelHeight = 0;

  const recordAtomHeight = (h: number) => {
    if (groupDepth > 0) {
      const idx = groupInnerHeight.length - 1;
      if (h > groupInnerHeight[idx]!) groupInnerHeight[idx] = h;
    } else if (h > topLevelHeight) {
      topLevelHeight = h;
    }
  };

  while (i < source.length) {
    const c = source[i]!;

    if (c === "\\") {
      const atomEnd = consumeEscapedAtom(source, i);
      if (atomEnd === null) return false;
      const consumed = consumeQuantifier(source, atomEnd, maxRepetition);
      if (consumed === INVALID_QUANTIFIER) return false;
      recordAtomHeight(consumed?.addsStarHeight ? 1 : 0);
      i = consumed?.end ?? atomEnd;
      continue;
    }

    if (c === "[") {
      // Character class is one atom; consume the whole class via lookahead and
      // pick up any quantifier sitting after the closing `]`.
      const closeIdx = findCharClassClose(source, i);
      if (closeIdx === -1) return false;
      const atomEnd = closeIdx + 1;
      const consumed = consumeQuantifier(source, atomEnd, maxRepetition);
      if (consumed === INVALID_QUANTIFIER) return false;
      recordAtomHeight(consumed?.addsStarHeight ? 1 : 0);
      i = consumed?.end ?? atomEnd;
      continue;
    }

    if (c === "(") {
      groupDepth += 1;
      groupInnerHeight.push(0);
      const bodyStart = getGroupBodyStart(source, i);
      if (bodyStart === null) return false;
      groupBodyStart.push(bodyStart);
      i = bodyStart;
      continue;
    }

    if (c === ")") {
      if (groupDepth === 0) return false;
      const innerHeight = groupInnerHeight.pop() ?? 0;
      const bodyStart = groupBodyStart.pop() ?? i;
      groupDepth -= 1;
      const consumed = consumeQuantifier(source, i + 1, maxRepetition);
      if (consumed === INVALID_QUANTIFIER) return false;
      const quantified = consumed?.addsStarHeight === true;
      if (quantified && hasUnsafeQuantifiedAlternation(source.slice(bodyStart, i))) return false;
      const groupHeight = innerHeight + (quantified ? 1 : 0);
      if (groupHeight > maxStarHeight) return false;
      recordAtomHeight(groupHeight);
      i = consumed?.end ?? i + 1;
      continue;
    }

    // Plain literal character: atom of height 0 unless quantified, then 1.
    const atomEnd = i + 1;
    const consumed = consumeQuantifier(source, atomEnd, maxRepetition);
    if (consumed === INVALID_QUANTIFIER) return false;
    recordAtomHeight(consumed?.addsStarHeight ? 1 : 0);
    i = consumed?.end ?? atomEnd;
  }

  if (groupDepth !== 0) return false; // Unbalanced
  if (topLevelHeight > maxStarHeight) return false;
  return true;
}

/** Advance past a quantifier starting at `i`. Invalid `{...}` bodies are literals in JS regex syntax. */
function consumeQuantifier(
  source: string,
  i: number,
  maxRepetition: number,
): ConsumedQuantifier | null | typeof INVALID_QUANTIFIER {
  const c = source[i];
  if (c === "*" || c === "+" || c === "?") {
    // JS has lazy quantifiers, not possessive quantifiers.
    const next = source[i + 1];
    if (next === "+") return INVALID_QUANTIFIER;
    return {
      end: next === "?" ? i + 2 : i + 1,
      addsStarHeight: c !== "?",
      unbounded: c !== "?",
      required: c === "+",
    };
  }
  if (c === "{") {
    const close = source.indexOf("}", i + 1);
    if (close === -1) return null;
    const body = source.slice(i + 1, close);
    const m = /^(\d+)(,(\d*))?$/.exec(body);
    if (!m) return null;
    const lo = Number(m[1]);
    const upperRaw = m[3];
    const hi = m[2] === undefined ? lo : upperRaw === "" || upperRaw === undefined ? Infinity : Number(upperRaw);
    if (!Number.isFinite(lo) || lo > maxRepetition) return INVALID_QUANTIFIER;
    if (Number.isFinite(hi) && hi > maxRepetition) return INVALID_QUANTIFIER;
    if (!Number.isFinite(hi) && Number.isFinite(maxRepetition)) return INVALID_QUANTIFIER;
    let next = close + 1;
    if (source[next] === "+") return INVALID_QUANTIFIER;
    if (source[next] === "?") next += 1;
    return { end: next, addsStarHeight: true, unbounded: !Number.isFinite(hi), required: lo > 0 };
  }
  return null;
}

function consumeEscapedAtom(source: string, i: number): number | null {
  const next = source[i + 1];
  if (next === undefined) return null;
  if ((next === "p" || next === "P" || next === "u") && source[i + 2] === "{") {
    const close = source.indexOf("}", i + 3);
    return close === -1 ? null : close + 1;
  }
  if (next === "x" && /^[0-9a-f]{2}$/i.test(source.slice(i + 2, i + 4))) return i + 4;
  if (next === "u" && /^[0-9a-f]{4}$/i.test(source.slice(i + 2, i + 6))) return i + 6;
  return i + 2;
}

function getGroupBodyStart(source: string, openIdx: number): number | null {
  if (source[openIdx + 1] !== "?") return openIdx + 1;
  const kind = source[openIdx + 2];
  if (kind === ":" || kind === "=" || kind === "!") return openIdx + 3;
  if (kind === "<") {
    const lookbehindKind = source[openIdx + 3];
    if (lookbehindKind === "=" || lookbehindKind === "!") return openIdx + 4;
    const close = source.indexOf(">", openIdx + 3);
    return close === -1 ? null : close + 1;
  }
  return null;
}

function findCharClassClose(source: string, openIdx: number): number {
  // JavaScript closes even an empty [] or [^] class at the first unescaped ].
  let j = openIdx + 1;
  if (source[j] === "^") j += 1;
  while (j < source.length) {
    const c = source[j]!;
    if (c === "\\") {
      j += 2;
      continue;
    }
    if (c === "]") return j;
    j += 1;
  }
  return -1;
}

function hasUnsafeQuantifiedAlternation(body: string): boolean {
  const alternatives = splitTopLevelAlternatives(body);
  if (alternatives.length < 2) return false;
  const characters = new Map<string, TokenCharacterSet | null>();
  const tokenized = alternatives.map((alternative) => {
    const tokens = tokenizeAlternative(alternative);
    // ponytail: unsupported atoms may change token positions or consume no
    // character. Only preceding known atoms prove disjointness until parsing is flag-aware.
    const uncertain = tokens.findIndex((token) => readTokenCharacterSet(token.source, characters) === null);
    return uncertain === -1 ? tokens : tokens.slice(0, uncertain);
  });
  if (tokenized.some((tokens) => tokens.length === 0)) return true;

  for (let i = 0; i < tokenized.length; i += 1) {
    for (let j = i + 1; j < tokenized.length; j += 1) {
      if (haveOverlappingPrefixes(tokenized[i]!, tokenized[j]!, characters)) return true;
    }
  }
  return false;
}

function splitTopLevelAlternatives(body: string): string[] {
  const alternatives: string[] = [];
  let start = 0;
  let depth = 0;
  let inClass = false;
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i]!;
    if (c === "\\") {
      i += 1;
      continue;
    }
    if (inClass) {
      if (c === "]") inClass = false;
      continue;
    }
    if (c === "[") {
      inClass = true;
      continue;
    }
    if (c === "(") {
      depth += 1;
      continue;
    }
    if (c === ")") {
      depth = Math.max(0, depth - 1);
      continue;
    }
    if (c === "|" && depth === 0) {
      alternatives.push(body.slice(start, i));
      start = i + 1;
    }
  }
  alternatives.push(body.slice(start));
  return alternatives;
}

interface AlternativeToken {
  source: string;
  optional: boolean;
}

function tokenizeAlternative(alternative: string): AlternativeToken[] {
  const tokens: AlternativeToken[] = [];
  for (let i = 0; i < alternative.length; i += 1) {
    const c = alternative[i]!;
    if (c === "\\") {
      const end = consumeEscapedAtom(alternative, i);
      if (end === null) return tokens;
      tokens.push({ source: alternative.slice(i, end), optional: false });
      i = end - 1;
      continue;
    }
    if (c === "[") {
      const close = findCharClassClose(alternative, i);
      if (close === -1) return tokens;
      tokens.push({ source: alternative.slice(i, close + 1), optional: false });
      i = close;
      continue;
    }
    if (c === "?") {
      const previous = tokens.at(-1);
      if (previous) previous.optional = true;
      if (alternative[i + 1] === "?") i += 1;
      continue;
    }
    if ("(){}*+|^$.".includes(c)) {
      return tokens;
    }
    tokens.push({ source: c, optional: false });
  }
  return tokens;
}

interface TokenCharacterSet {
  exact: Set<string>;
  folded: Set<string>;
  negated: boolean;
}

function haveOverlappingPrefixes(
  left: AlternativeToken[],
  right: AlternativeToken[],
  characters: Map<string, TokenCharacterSet | null>,
): boolean {
  const width = right.length + 1;
  const pending = [0];
  const visited = new Set<number>();
  // Optional atoms can be consumed or skipped. Visit each pair of positions
  // once instead of expanding every combination of optional branches.
  while (pending.length > 0) {
    const state = pending.pop()!;
    if (visited.has(state)) continue;
    visited.add(state);
    const i = Math.floor(state / width);
    const j = state % width;
    if (i === left.length || j === right.length) return true;
    const a = left[i]!;
    const b = right[j]!;
    if (a.optional) pending.push((i + 1) * width + j);
    if (b.optional) pending.push(i * width + j + 1);
    if (tokensMayOverlap(a.source, b.source, characters)) pending.push((i + 1) * width + j + 1);
  }
  return false;
}

function tokensMayOverlap(token: string, other: string, characters: Map<string, TokenCharacterSet | null>): boolean {
  if (token === other) return true;
  const left = readTokenCharacterSet(token, characters);
  const right = readTokenCharacterSet(other, characters);
  // Unsupported atoms may overlap. The guard must prove disjointness before
  // allowing repeated alternatives, rather than trusting different spelling.
  if (left === null || right === null) return true;
  if (left.negated && right.negated) return true;
  if (left.negated || right.negated) {
    const included = left.negated ? right.exact : left.exact;
    const excluded = left.negated ? left.exact : right.exact;
    // A subset stays excluded with or without case-insensitive matching.
    for (const c of included) if (!excluded.has(c)) return true;
    return false;
  }
  for (const c of left.folded) if (right.folded.has(c)) return true;
  return false;
}

function readTokenCharacterSet(token: string, cache: Map<string, TokenCharacterSet | null>): TokenCharacterSet | null {
  const cached = cache.get(token);
  if (cached !== undefined) return cached;
  const negatedClass = token.startsWith("[^");
  const negatedEscape = /^\\[DSW]$/.test(token);
  const positiveToken = negatedClass ? removeClassNegation(token) : negatedEscape ? token.toLowerCase() : token;
  const characters = readTokenCharacters(positiveToken);
  // The checker has no flags argument, so include case-insensitive overlap.
  const result =
    characters === null
      ? null
      : {
          exact: new Set(characters.split("")),
          folded: new Set((characters + characters.toUpperCase() + characters.toLowerCase()).split("")),
          negated: negatedClass || negatedEscape,
        };
  cache.set(token, result);
  return result;
}

function removeClassNegation(token: string): string {
  // A second caret is a literal member, not another negation marker.
  return `[${token[2] === "^" ? "\\" : ""}${token.slice(2)}`;
}

/** Statically enumerate simple atoms; unknown syntax stays conservative. */
function readTokenCharacters(token: string): string | null {
  if (token === "\\d") return "0123456789";
  if (token === "\\w") return "0123456789_abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
  if (token === "\\s")
    return "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
  if (!token.startsWith("[") || !token.endsWith("]") || token.startsWith("[^")) {
    return readRequiredLiteral(token);
  }
  const body = token.slice(1, -1);
  let characters = "";
  for (let i = 0; i < body.length;) {
    // Unicode-set operators and nested classes need a full v-mode parser.
    if (body[i] === "[" || body.startsWith("&&", i) || body.startsWith("--", i)) return null;
    const end = body[i] === "\\" ? consumeEscapedAtom(body, i) : i + 1;
    if (end === null) return null;
    const atom = body.slice(i, end);
    const start = atom === "\\b" ? "\b" : readTokenCharacters(atom);
    if (start === null) return null;
    if (body[end] === "-" && end + 1 < body.length) {
      const rangeEnd = body[end + 1] === "\\" ? consumeEscapedAtom(body, end + 1) : end + 2;
      if (rangeEnd === null) return null;
      const last = readRequiredLiteral(body.slice(end + 1, rangeEnd));
      if (start.length !== 1 || last === null || last.length !== 1) return null;
      const lo = start.charCodeAt(0);
      const hi = last.charCodeAt(0);
      // ponytail: enumerate small ranges only; larger/unsupported sets are
      // treated as possibly overlapping until a full static parser is needed.
      if (hi < lo || hi - lo > 255) return null;
      for (let code = lo; code <= hi; code += 1) characters += String.fromCharCode(code);
      i = rangeEnd;
    } else {
      characters += start;
      i = end;
    }
  }
  return characters;
}

function hasPolynomialBacktrackingRisk(source: string, maxRepetition: number): boolean {
  let broadUnboundedCount = 0;
  let adjacentBroadUnboundedCount = 0;
  let pendingNegatedClassBoundary: string | null = null;
  let countBeforePendingNegatedClass = 0;

  const consumeRequiredLiteralBoundary = (literal: string | null) => {
    adjacentBroadUnboundedCount = 0;
    if (
      literal !== null &&
      pendingNegatedClassBoundary !== null &&
      !characterClassMatchesLiteral(pendingNegatedClassBoundary, literal)
    ) {
      // A required delimiter excluded by the preceding negated class fixes the
      // field boundary. Earlier broad fields cannot overlap this one, so they
      // do not form the polynomial chain this global counter guards against.
      broadUnboundedCount = countBeforePendingNegatedClass;
      pendingNegatedClassBoundary = null;
    }
  };

  for (let i = 0; i < source.length;) {
    const c = source[i]!;

    if (c === "\\") {
      const atomEnd = consumeEscapedAtom(source, i);
      if (atomEnd === null) return true;
      const consumed = consumeQuantifier(source, atomEnd, maxRepetition);
      if (consumed === INVALID_QUANTIFIER) return true;
      const broadUnbounded = consumed?.unbounded === true && isBroadEscapedAtom(source[i + 1]);
      if (broadUnbounded) {
        pendingNegatedClassBoundary = null;
        countBeforePendingNegatedClass = broadUnboundedCount;
        broadUnboundedCount += 1;
        adjacentBroadUnboundedCount += 1;
        if (adjacentBroadUnboundedCount >= 2 || broadUnboundedCount >= 3) return true;
      } else if (isRequiredLiteralAtom(consumed)) {
        consumeRequiredLiteralBoundary(readRequiredLiteral(source.slice(i, atomEnd)));
      }
      i = consumed?.end ?? atomEnd;
      continue;
    }

    if (c === "[") {
      const closeIdx = findCharClassClose(source, i);
      if (closeIdx === -1) return true;
      const atomEnd = closeIdx + 1;
      const consumed = consumeQuantifier(source, atomEnd, maxRepetition);
      if (consumed === INVALID_QUANTIFIER) return true;
      const broadUnbounded = consumed?.unbounded === true && isBroadCharacterClass(source.slice(i, atomEnd));
      if (broadUnbounded) {
        const characterClass = source.slice(i, atomEnd);
        countBeforePendingNegatedClass = broadUnboundedCount;
        pendingNegatedClassBoundary = characterClass.startsWith("[^") ? characterClass : null;
        broadUnboundedCount += 1;
        adjacentBroadUnboundedCount += 1;
        if (adjacentBroadUnboundedCount >= 2 || broadUnboundedCount >= 3) return true;
      } else if (isRequiredLiteralAtom(consumed)) {
        consumeRequiredLiteralBoundary(null);
      }
      i = consumed?.end ?? atomEnd;
      continue;
    }

    if (c === ".") {
      const atomEnd = i + 1;
      const consumed = consumeQuantifier(source, atomEnd, maxRepetition);
      if (consumed === INVALID_QUANTIFIER) return true;
      if (consumed?.unbounded) {
        pendingNegatedClassBoundary = null;
        countBeforePendingNegatedClass = broadUnboundedCount;
        broadUnboundedCount += 1;
        adjacentBroadUnboundedCount += 1;
        if (adjacentBroadUnboundedCount >= 2 || broadUnboundedCount >= 3) return true;
      } else if (isRequiredLiteralAtom(consumed)) {
        consumeRequiredLiteralBoundary(".");
      }
      i = consumed?.end ?? atomEnd;
      continue;
    }

    if (c === "(" || c === ")" || c === "|" || c === "^" || c === "$") {
      i += 1;
      continue;
    }

    const atomEnd = i + 1;
    const consumed = consumeQuantifier(source, atomEnd, maxRepetition);
    if (consumed === INVALID_QUANTIFIER) return true;
    if (isRequiredLiteralAtom(consumed)) consumeRequiredLiteralBoundary(c);
    i = consumed?.end ?? atomEnd;
  }

  return false;
}

function readRequiredLiteral(atom: string): string | null {
  if (atom.length === 1) {
    const code = atom.charCodeAt(0);
    return code >= 0xd800 && code <= 0xdfff ? null : atom;
  }
  if (/^\\[\\^$.*+?()[\]{}|/-]$/.test(atom)) return atom[1] ?? null;
  const escapedControls: Record<string, string> = { "\\n": "\n", "\\r": "\r", "\\t": "\t", "\\v": "\v", "\\f": "\f" };
  if (escapedControls[atom] !== undefined) return escapedControls[atom]!;
  if (/^\\x[0-9a-f]{2}$/i.test(atom) || /^\\u[0-9a-f]{4}$/i.test(atom)) {
    const code = Number.parseInt(atom.slice(2), 16);
    // A surrogate can pair with the next code unit in Unicode mode, so it
    // cannot prove that a following delimiter is excluded by a class.
    return code >= 0xd800 && code <= 0xdfff ? null : String.fromCharCode(code);
  }
  return null;
}

function characterClassMatchesLiteral(characterClass: string, literal: string): boolean {
  // This is only called for negated classes. Never compile a fragment of the
  // unvalidated source inside the safety checker itself.
  if (!characterClass.startsWith("[^")) return true;
  const excluded = readTokenCharacters(removeClassNegation(characterClass));
  return excluded === null || !excluded.includes(literal);
}

function isRequiredLiteralAtom(consumed: ConsumedQuantifier | null): boolean {
  return consumed === null || consumed.required;
}

function isBroadEscapedAtom(atom: string | undefined): boolean {
  return atom === "s" || atom === "S" || atom === "w" || atom === "W" || atom === "d" || atom === "D";
}

function isBroadCharacterClass(source: string): boolean {
  const body = source.slice(1, -1);
  if (!body) return false;
  if (body.startsWith("^")) return true;
  return (
    body.includes("\\s") ||
    body.includes("\\S") ||
    body.includes("\\w") ||
    body.includes("\\W") ||
    body.includes("\\d") ||
    body.includes("\\D")
  );
}

/** The editor's message for a pattern the safety check turns down. */
export const UNSAFE_REGEX_PATTERN_MESSAGE =
  "Regex pattern is unsafe: avoid nested quantifiers, ambiguous quantified alternatives, and oversized patterns.";

/**
 * What is wrong with a find pattern, for the regex script editor: a syntax error first (an unclosed "(" or "[" is
 * also turned down by the safety check, which would hide the real mistake), then the safety check. Null when fine.
 */
export function describeRegexPatternProblem(source: string, flags: string): string | null {
  if (!source) return null;
  try {
    new RegExp(source, flags);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return isPatternSafe(source) ? null : UNSAFE_REGEX_PATTERN_MESSAGE;
}
