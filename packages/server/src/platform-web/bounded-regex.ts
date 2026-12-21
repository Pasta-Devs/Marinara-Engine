// A regular expression matcher that stops on time, for platform-web/regex-vm.ts (#11270). A web view cannot interrupt
// its own RegExp engine, so a user's pattern is parsed with regexpp and run here instead: a backtracking matcher that
// follows the ECMAScript specification's pattern semantics (22.2.2) and checks the clock every few thousand steps,
// with its own stack in place of JavaScript's. What one character matches is still asked of the web view's RegExp, one
// character at a time (a class, a set escape or a case-folded letter), so Unicode properties and case folding are the
// engine's own.
import { RegExpParser, type AST } from "@eslint-community/regexpp";

// Instructions. `dir` is 1 when matching forward and -1 inside a lookbehind, which the specification matches backward.
const CHAR = 0;
const SET = 1;
const STRINGS = 2;
const SPLIT = 3;
const JUMP = 4;
const OPEN = 5;
const CLOSE = 6;
const ASSERT = 7;
const BACKREF = 8;
const LOOK = 9;
const LOOP_INIT = 10;
const LOOP = 11;
const LOOP_BODY = 12;
const LOOP_END = 13;
const STAR = 14;
const MATCH = 15;

const INPUT_START = 0;
const INPUT_END = 1;
const LINE_START = 2;
const LINE_END = 3;
const WORD_BOUNDARY = 4;
const NOT_WORD_BOUNDARY = 5;

type Dir = 1 | -1;
type Inst =
  | { op: typeof CHAR; value: number; dir: Dir }
  | { op: typeof SET; set: CharSet; dir: Dir }
  | { op: typeof STRINGS; set: StringSet; dir: Dir }
  | { op: typeof SPLIT; first: number; second: number }
  | { op: typeof JUMP; to: number }
  | { op: typeof OPEN; temp: number }
  | { op: typeof CLOSE; group: number; temp: number; dir: Dir }
  | { op: typeof ASSERT; kind: number; word: CharSet | null }
  | { op: typeof BACKREF; groups: number[]; fold: CaseFold | null; dir: Dir }
  | { op: typeof LOOK; negate: boolean; body: number; next: number }
  | { op: typeof LOOP_INIT; counter: number }
  | { op: typeof LOOP; counter: number; min: number; max: number; greedy: boolean; body: number; exit: number }
  | { op: typeof LOOP_BODY; start: number; clearFrom: number; clearTo: number }
  | { op: typeof LOOP_END; counter: number; start: number; min: number; loop: number }
  | { op: typeof STAR; value: number; set: CharSet | null; min: number; max: number; greedy: boolean; dir: Dir }
  | { op: typeof MATCH };

// Entries on the backtracking stack, each pushed as its values followed by its tag.
const UNDO = -1; // register, old value: put a register back
const BRANCH = -2; // pc, position: try another way from there
const GREEDY = -3; // pc, smallest end, end: give back one character of a greedy single-character loop
const LAZY = -4; // pc, count, end: take one more character into a lazy single-character loop

/** How often, in steps, the clock is read. A step is a few hundred nanoseconds at most. */
const STEPS_PER_CLOCK_READ = 2048;
/** The most numbers the backtracking stack may hold, about 32 MiB, before the match fails as V8's does. */
const MAX_STACK = 4_000_000;
/** The longest string a v-mode string property (\p{RGI_Emoji} and the like) is tried at, in UTF-16 units. */
const PROPERTY_STRING_UNITS = 64;

const isLeadSurrogate = (unit: number) => unit >= 0xd800 && unit <= 0xdbff;
const isTrailSurrogate = (unit: number) => unit >= 0xdc00 && unit <= 0xdfff;
const isLineTerminator = (unit: number) => unit === 10 || unit === 13 || unit === 0x2028 || unit === 0x2029;

/** Whether `pos` falls between the two halves of a surrogate pair. */
const isInsidePair = (input: string, pos: number) =>
  isLeadSurrogate(input.charCodeAt(pos - 1)) && isTrailSurrogate(input.charCodeAt(pos));

// In Unicode mode a character is a code point, and, as in V8, no character starts or ends inside a surrogate pair:
// only the search's start position is ever there (V8 searches one code unit at a time), and it can read nothing.

/** The width in UTF-16 units of the character that starts at `pos`, 0 at the end. */
function widthAt(input: string, pos: number, unicode: boolean): number {
  if (pos >= input.length) return 0;
  if (!unicode) return 1;
  if (isInsidePair(input, pos)) return 0;
  return isLeadSurrogate(input.charCodeAt(pos)) && isTrailSurrogate(input.charCodeAt(pos + 1)) ? 2 : 1;
}

/** The width of the character that ends at `pos`, 0 at the start. */
function widthBefore(input: string, pos: number, unicode: boolean): number {
  if (pos <= 0) return 0;
  if (!unicode) return 1;
  if (isInsidePair(input, pos)) return 0;
  return isTrailSurrogate(input.charCodeAt(pos - 1)) && isLeadSurrogate(input.charCodeAt(pos - 2)) ? 2 : 1;
}

const characterAt = (input: string, pos: number, width: number) =>
  width === 2 ? input.codePointAt(pos)! : input.charCodeAt(pos);

/** A character as pattern source: \u{...} in Unicode mode, \uXXXX (one UTF-16 unit) otherwise. */
const characterSource = (value: number, unicode: boolean) =>
  unicode ? `\\u{${value.toString(16)}}` : `\\u${value.toString(16).padStart(4, "0")}`;

/** One atom that matches one character, asked of the web view's RegExp and remembered per character. */
class CharSet {
  private readonly re: RegExp;
  private readonly ascii = new Int8Array(128);
  private readonly other = new Map<number, boolean>();

  constructor(
    readonly source: string,
    readonly flags: string,
  ) {
    this.re = new RegExp(`^(?:${source})$`, flags);
  }

  has(character: number): boolean {
    if (character < 128) {
      let known = this.ascii[character]!;
      if (known === 0) this.ascii[character] = known = this.re.test(String.fromCharCode(character)) ? 1 : 2;
      return known === 1;
    }
    let known = this.other.get(character);
    if (known === undefined) {
      known = this.re.test(String.fromCodePoint(character));
      if (this.other.size < 4096) this.other.set(character, known);
    }
    return known;
  }
}

/** A v-mode class that may hold strings (\q{...}, \p{RGI_Emoji}): it is tried at each length, the longest first. */
class StringSet {
  private readonly re: RegExp;

  constructor(
    source: string,
    flags: string,
    readonly maxUnits: number,
  ) {
    this.re = new RegExp(`^(?:${source})$`, flags);
  }

  has(text: string): boolean {
    return this.re.test(text);
  }
}

/** Case-insensitive equality of two characters, as the pattern's flags fold them. */
class CaseFold {
  private readonly known = new Map<number, boolean>();

  constructor(private readonly flags: string) {}

  same(a: number, b: number): boolean {
    if (a === b) return true;
    const key = a * 0x110000 + b;
    let same = this.known.get(key);
    if (same === undefined) {
      const unicode = /[uv]/u.test(this.flags);
      same = new RegExp(`^${characterSource(a, unicode)}$`, this.flags).test(String.fromCodePoint(b));
      if (this.known.size < 4096) this.known.set(key, same);
    }
    return same;
  }
}

interface ModeFlags {
  ignoreCase: boolean;
  multiline: boolean;
  dotAll: boolean;
}

interface Program {
  code: Inst[];
  /** The fewest UTF-16 units the rest of a forward match must still read from each instruction, as V8 checks. */
  rest: number[];
  /** A native search for the characters a match can start with, or null when a match may start with anything. */
  first: RegExp | null;
  registers: number;
  unicode: boolean;
  global: boolean;
  sticky: boolean;
}

/** The longest string a v-mode class may hold, in UTF-16 units (0 for only the empty one), or -1 when it holds none. */
function longestString(node: AST.Node): number {
  switch (node.type) {
    case "ClassStringDisjunction":
      return Math.max(
        0,
        ...node.alternatives.map((alt) => alt.elements.reduce((sum, c) => sum + (c.value > 0xffff ? 2 : 1), 0)),
      );
    case "CharacterSet":
      return node.kind === "property" && node.strings ? PROPERTY_STRING_UNITS : -1;
    case "CharacterClass":
      return Math.max(-1, ...node.elements.map(longestString));
    case "ExpressionCharacterClass":
      return longestString(node.expression);
    case "ClassIntersection":
    case "ClassSubtraction":
      return Math.max(longestString(node.left), longestString(node.right));
    default:
      return -1;
  }
}

class Compiler {
  readonly code: Inst[] = [];
  registers: number;
  private readonly groups: AST.CapturingGroup[] = [];
  private readonly numbers = new Map<AST.CapturingGroup, number>();
  private readonly charSets = new Map<string, CharSet>();

  constructor(
    pattern: AST.Pattern,
    private readonly unicode: boolean,
    private readonly unicodeSets: boolean,
    flags: ModeFlags,
  ) {
    this.collectGroups(pattern);
    // Group k's capture is registers 2k and 2k + 1; -1 is undefined. 0 and 1 are not used.
    this.registers = 2 * (this.groups.length + 1);
    this.alternatives(pattern.alternatives, 1, flags);
    this.emit({ op: MATCH });
  }

  /** The capturing groups in the order of their opening parentheses, which numbers them. */
  private collectGroups(node: AST.Pattern | AST.Element) {
    if (node.type === "CapturingGroup") this.numbers.set(node, this.groups.push(node));
    if (node.type === "Quantifier") this.collectGroups(node.element);
    const holdsAlternatives =
      node.type === "Pattern" ||
      node.type === "Group" ||
      node.type === "CapturingGroup" ||
      (node.type === "Assertion" && (node.kind === "lookahead" || node.kind === "lookbehind"));
    if (holdsAlternatives) {
      for (const alternative of node.alternatives)
        for (const element of alternative.elements) this.collectGroups(element);
    }
  }

  /** How many capturing groups open before `offset` in the source. */
  private groupsOpenedBefore(offset: number) {
    let low = 0;
    let high = this.groups.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (this.groups[middle]!.start < offset) low = middle + 1;
      else high = middle;
    }
    return low;
  }

  private emit<T extends Inst>(inst: T): T {
    this.code.push(inst);
    return inst;
  }

  private newRegister() {
    return this.registers++;
  }

  private nativeFlags(flags: ModeFlags) {
    return (
      (flags.ignoreCase ? "i" : "") + (flags.dotAll ? "s" : "") + (this.unicodeSets ? "v" : this.unicode ? "u" : "")
    );
  }

  private charSet(source: string, flags: ModeFlags) {
    const nativeFlags = this.nativeFlags(flags);
    const key = `${nativeFlags}/${source}`;
    let set = this.charSets.get(key);
    if (!set) this.charSets.set(key, (set = new CharSet(source, nativeFlags)));
    return set;
  }

  private alternatives(alternatives: AST.Alternative[], dir: Dir, flags: ModeFlags) {
    const jumps: Array<{ to: number }> = [];
    alternatives.forEach((alternative, index) => {
      if (index === alternatives.length - 1) return this.alternative(alternative, dir, flags);
      const split = this.emit({ op: SPLIT, first: this.code.length + 1, second: 0 });
      this.alternative(alternative, dir, flags);
      jumps.push(this.emit({ op: JUMP, to: 0 }));
      split.second = this.code.length;
    });
    for (const jump of jumps) jump.to = this.code.length;
  }

  private alternative(alternative: AST.Alternative, dir: Dir, flags: ModeFlags) {
    const elements = dir === 1 ? alternative.elements : [...alternative.elements].reverse();
    for (const element of elements) this.element(element, dir, flags);
  }

  /** An atom that always matches exactly one character, as a literal or a set, or null for any other atom. */
  private single(node: AST.Element, flags: ModeFlags): { value: number; set: CharSet | null } | null {
    switch (node.type) {
      case "Character":
        return flags.ignoreCase
          ? { value: -1, set: this.charSet(characterSource(node.value, this.unicode), flags) }
          : { value: node.value, set: null };
      case "CharacterSet":
        if (node.kind === "property" && node.strings) return null;
        return { value: -1, set: this.charSet(node.kind === "any" ? "." : node.raw, flags) };
      case "CharacterClass":
      case "ExpressionCharacterClass":
        if (this.unicodeSets && longestString(node) >= 0) return null;
        return { value: -1, set: this.charSet(node.raw, flags) };
      default:
        return null;
    }
  }

  private element(node: AST.Element, dir: Dir, flags: ModeFlags): void {
    const one = this.single(node, flags);
    if (one) {
      this.emit(one.set ? { op: SET, set: one.set, dir } : { op: CHAR, value: one.value, dir });
      return;
    }
    switch (node.type) {
      case "CharacterSet":
      case "CharacterClass":
      case "ExpressionCharacterClass": {
        const source = node.raw;
        const set = new StringSet(source, this.nativeFlags(flags), Math.max(2, longestString(node)));
        this.emit({ op: STRINGS, set, dir });
        return;
      }
      case "Group": {
        const modifiers = node.modifiers;
        const pick = (flag: keyof ModeFlags) =>
          modifiers?.add[flag] ? true : modifiers?.remove?.[flag] ? false : flags[flag];
        const inner = { ignoreCase: pick("ignoreCase"), multiline: pick("multiline"), dotAll: pick("dotAll") };
        this.alternatives(node.alternatives, dir, inner);
        return;
      }
      case "CapturingGroup": {
        const temp = this.newRegister();
        this.emit({ op: OPEN, temp });
        this.alternatives(node.alternatives, dir, flags);
        this.emit({ op: CLOSE, group: this.numbers.get(node)!, temp, dir });
        return;
      }
      case "Assertion": {
        if (node.kind === "lookahead" || node.kind === "lookbehind") {
          const look = this.emit({ op: LOOK, negate: node.negate, body: this.code.length + 1, next: 0 });
          this.alternatives(node.alternatives, node.kind === "lookahead" ? 1 : -1, flags);
          this.emit({ op: MATCH });
          look.next = this.code.length;
          return;
        }
        if (node.kind === "word") {
          const word = this.charSet("\\w", flags);
          this.emit({ op: ASSERT, kind: node.negate ? NOT_WORD_BOUNDARY : WORD_BOUNDARY, word });
          return;
        }
        const kind = node.kind === "start" ? INPUT_START : INPUT_END;
        this.emit({ op: ASSERT, kind: flags.multiline ? kind + 2 : kind, word: null });
        return;
      }
      case "Backreference": {
        const resolved = Array.isArray(node.resolved) ? node.resolved : [node.resolved];
        const groups = resolved.map((group) => this.numbers.get(group)!);
        const fold = flags.ignoreCase ? new CaseFold(this.nativeFlags(flags)) : null;
        this.emit({ op: BACKREF, groups, fold, dir });
        return;
      }
      case "Quantifier":
        this.quantifier(node, dir, flags);
        return;
      default:
        throw new Error(`Unsupported regular expression syntax: ${(node as AST.Node).raw}`);
    }
  }

  private quantifier(node: AST.Quantifier, dir: Dir, flags: ModeFlags) {
    const { min, max, greedy, element } = node;
    // RepeatMatcher with max 0 continues at once.
    if (max === 0) return;
    // An atom of one character cannot match empty and holds no group, so its loop needs neither check.
    const one = this.single(element, flags);
    if (one) {
      this.emit({ op: STAR, ...one, min, max, greedy, dir });
      return;
    }
    // Groups are numbered in the order they open, so the ones inside the element are numbers before + 1 to through.
    const before = this.groupsOpenedBefore(element.start);
    const through = this.groupsOpenedBefore(element.end);
    const counter = this.newRegister();
    const start = this.newRegister();
    this.emit({ op: LOOP_INIT, counter });
    const loop = this.code.length;
    const head = this.emit({ op: LOOP, counter, min, max, greedy, body: loop + 1, exit: 0 });
    this.emit({
      op: LOOP_BODY,
      start,
      clearFrom: 2 * (before + 1),
      clearTo: 2 * (through + 1),
    });
    this.element(element, dir, flags);
    this.emit({ op: LOOP_END, counter, start, min, loop });
    head.exit = this.code.length;
  }
}

/**
 * The fewest UTF-16 units a forward match must still read from each instruction to reach its end. Loop counts are left
 * out, so it is a lower bound, and a path that cannot fit in what is left of the input is cut off where V8 cuts it.
 */
function restLengths(code: Inst[]): number[] {
  const rest = code.map(() => Infinity);
  const from = (pc: number) => rest[pc] ?? Infinity;
  for (let changed = true; changed;) {
    changed = false;
    for (let pc = code.length - 1; pc >= 0; pc -= 1) {
      const inst = code[pc]!;
      let value: number;
      switch (inst.op) {
        case CHAR:
        case SET:
          value = (inst.dir === 1 ? 1 : 0) + from(pc + 1);
          break;
        case STAR:
          value = (inst.dir === 1 ? inst.min : 0) + from(pc + 1);
          break;
        case SPLIT:
          value = Math.min(from(inst.first), from(inst.second));
          break;
        case JUMP:
          value = from(inst.to);
          break;
        case LOOK:
          value = from(inst.next);
          break;
        case LOOP:
          value = Math.min(from(inst.body), from(inst.exit));
          break;
        case LOOP_END:
          value = from(inst.loop);
          break;
        case MATCH:
          value = 0;
          break;
        default:
          // The rest may read nothing: a string set may hold the empty string, a backreference may be empty.
          value = from(pc + 1);
      }
      if (value < rest[pc]!) {
        rest[pc] = value;
        changed = true;
      }
    }
  }
  return rest;
}

/**
 * A native search for the places a match can start: every atom that can read a match's first character, joined. It
 * reads one character at each place and cannot backtrack. Null when a match may be empty or may start with something
 * else (a backreference or a string set), and when the atoms do not share their flags.
 */
function firstSearch(code: Inst[], unicode: boolean, unicodeSets: boolean): RegExp | null {
  const sources = new Set<string>();
  let flags: string | null = null;
  const add = (value: number, set: CharSet | null) => {
    if (!set) {
      sources.add(characterSource(value, unicode));
      return true;
    }
    // A literal matches the same or more under another atom's flags, but two sets must share theirs.
    if (flags !== null && flags !== set.flags) return false;
    flags = set.flags;
    sources.add(set.source);
    return true;
  };
  const seen = new Set<number>();
  const pending = [0];
  while (pending.length > 0) {
    const pc = pending.pop()!;
    if (seen.has(pc)) continue;
    seen.add(pc);
    const inst = code[pc]!;
    switch (inst.op) {
      case CHAR:
        add(inst.value, null);
        break;
      case SET:
        if (!add(-1, inst.set)) return null;
        break;
      case STAR:
        if (!add(inst.value, inst.set)) return null;
        if (inst.min === 0) pending.push(pc + 1);
        break;
      case SPLIT:
        pending.push(inst.first, inst.second);
        break;
      case JUMP:
        pending.push(inst.to);
        break;
      case LOOK:
        // A lookaround only narrows where a match starts, so the atoms after it are a wider answer.
        pending.push(inst.next);
        break;
      case LOOP:
        pending.push(inst.body);
        if (inst.min === 0) pending.push(inst.exit);
        break;
      case LOOP_END:
        // The body read nothing, so more empty passes may reach the minimum and leave.
        pending.push(inst.loop, (code[inst.loop] as Extract<Inst, { op: typeof LOOP }>).exit);
        break;
      case OPEN:
      case CLOSE:
      case ASSERT:
      case LOOP_INIT:
      case LOOP_BODY:
        pending.push(pc + 1);
        break;
      default:
        return null;
    }
  }
  if (sources.size === 0 || sources.size > 256) return null;
  return new RegExp(`(?:${[...sources].join("|")})`, `${flags ?? (unicodeSets ? "v" : unicode ? "u" : "")}g`);
}

const parser = new RegExpParser({ ecmaVersion: 2025 });
const programs = new Map<string, Program>();

/** The pattern compiled once and kept, since the same lorebook keys and scripts run on every message. */
function compile(source: string, flags: string): Program {
  const key = `${flags}/${source}`;
  let program = programs.get(key);
  if (program) return program;
  const unicodeSets = flags.includes("v");
  const unicode = unicodeSets || flags.includes("u");
  let pattern: AST.Pattern;
  try {
    pattern = parser.parsePattern(source, 0, source.length, { unicode: unicode && !unicodeSets, unicodeSets });
  } catch (error) {
    throw new Error(`The phone build cannot run /${source}/${flags}: ${(error as Error).message}`);
  }
  const modes = { ignoreCase: flags.includes("i"), multiline: flags.includes("m"), dotAll: flags.includes("s") };
  const compiler = new Compiler(pattern, unicode, unicodeSets, modes);
  program = {
    code: compiler.code,
    rest: restLengths(compiler.code),
    first: flags.includes("y") ? null : firstSearch(compiler.code, unicode, unicodeSets),
    registers: compiler.registers,
    unicode,
    global: flags.includes("g"),
    sticky: flags.includes("y"),
  };
  if (programs.size >= 256) programs.delete(programs.keys().next().value!);
  programs.set(key, program);
  return program;
}

/** The error Node's vm gives when a script runs out of time, so callers treat both the same. */
export function timedOut(timeoutMs: number): Error {
  return Object.assign(new Error(`Script execution timed out after ${timeoutMs}ms`), {
    code: "ERR_SCRIPT_EXECUTION_TIMEOUT",
  });
}

/** When a run of calls must stop. Every regex sharing one budget shares its deadline, as one vm script does. */
export interface Budget {
  readonly timeoutMs: number;
  readonly deadline: number;
}

/** A RegExp's matching under a time budget: exec's search with its lastIndex rules, and the matches themselves. */
export class BoundedRegExp {
  lastIndex = 0;
  private readonly program: Program;
  private readonly budget: Budget;
  private readonly rest: number[] | null;
  private readonly first: RegExp | null;
  private input = "";
  private regs = new Float64Array(0);
  private readonly stack: number[] = [];
  private ticks = STEPS_PER_CLOCK_READ;

  /**
   * With `shortcuts` off the search tries every place and every path the specification's search tries, the way a
   * plain backtracking engine does, so a pattern that finishes here in time takes no more steps in such an engine.
   */
  constructor(source: string, flags: string, budget: Budget, shortcuts = true) {
    this.program = compile(source, flags);
    this.budget = budget;
    this.rest = shortcuts ? this.program.rest : null;
    this.first = shortcuts ? this.program.first : null;
  }

  get global() {
    return this.program.global;
  }

  get unicode() {
    return this.program.unicode;
  }

  /** RegExpBuiltinExec: the next match as [start, end], or null, moving lastIndex as a global or sticky RegExp does. */
  exec(input: string): [number, number] | null {
    const { global, sticky, unicode } = this.program;
    const usesLastIndex = global || sticky;
    const at = usesLastIndex ? Math.max(0, Math.min(Math.trunc(this.lastIndex) || 0, Number.MAX_SAFE_INTEGER)) : 0;
    this.input = input;
    this.regs = new Float64Array(this.program.registers);
    const { first, rest } = this;
    // V8 steps back to a surrogate pair's start when asked to start inside it, then searches one code unit at a
    // time even in Unicode mode: inside a pair nothing can be read, but an empty match can still be found there.
    let start = unicode && isInsidePair(input, at) ? at - 1 : at;
    while (start <= input.length - (rest?.[0] ?? 0)) {
      if (first) {
        // Skip ahead natively to the next character a match can start with. A match that must read a character
        // never starts inside a pair, so the search moves on by whole characters.
        first.lastIndex = start;
        if (!first.test(input)) break;
        start = first.lastIndex - widthBefore(input, first.lastIndex, unicode);
      }
      const found = this.attempt(start);
      if (found) return found;
      if (sticky && start >= at) break;
      start += first ? widthAt(input, start, unicode) || 1 : 1;
      this.step();
    }
    if (usesLastIndex) this.lastIndex = 0;
    return null;
  }

  /** One try at a match that starts at `at`, moving lastIndex to its end when the RegExp uses lastIndex. */
  private attempt(at: number): [number, number] | null {
    this.regs.fill(-1);
    this.stack.length = 0;
    const end = this.run(0, at);
    if (end < 0) return null;
    if (this.program.global || this.program.sticky) this.lastIndex = end;
    return [at, end];
  }

  test(input: string): boolean {
    return this.exec(input) !== null;
  }

  private step() {
    if (--this.ticks > 0) return;
    this.ticks = STEPS_PER_CLOCK_READ;
    if (performance.now() > this.budget.deadline) throw timedOut(this.budget.timeoutMs);
    if (this.stack.length > MAX_STACK) throw new RangeError("Maximum call stack size exceeded");
  }

  /** Sets a register, keeping its old value on the stack for backtracking. */
  private save(register: number, value: number) {
    this.stack.push(register, this.regs[register]!, UNDO);
    this.regs[register] = value;
  }

  /** Runs the program from `pc` at `pos`: the end of the first match it finds, or -1. */
  private run(startPc: number, startPos: number): number {
    const { code, unicode } = this.program;
    const rest = this.rest;
    const input = this.input;
    const regs = this.regs;
    const stack = this.stack;
    const base = stack.length;
    let pc = startPc;
    let pos = startPos;

    for (;;) {
      this.step();
      const inst = code[pc]!;
      // Too little input left for the rest of the pattern: fail here rather than on the way.
      let matched = rest === null || input.length - pos >= rest[pc]!;
      if (matched)
        switch (inst.op) {
          case CHAR:
          case SET: {
            const width = inst.dir === 1 ? widthAt(input, pos, unicode) : widthBefore(input, pos, unicode);
            const character = width === 0 ? -1 : characterAt(input, inst.dir === 1 ? pos : pos - width, width);
            if (width === 0 || (inst.op === CHAR ? character !== inst.value : !inst.set.has(character))) {
              matched = false;
            } else {
              pos += inst.dir * width;
              pc += 1;
            }
            break;
          }
          case STRINGS: {
            const lengths: number[] = [];
            for (let units = inst.set.maxUnits; units >= 0; units -= 1) {
              const from = inst.dir === 1 ? pos : pos - units;
              const to = from + units;
              if (from < 0 || to > input.length) continue;
              // A string starts and ends between characters, never inside a surrogate pair.
              if (isInsidePair(input, from) || isInsidePair(input, to)) continue;
              this.ticks -= 1;
              if (inst.set.has(input.slice(from, to))) lengths.push(units);
            }
            if (lengths.length === 0) {
              matched = false;
              break;
            }
            for (let index = lengths.length - 1; index > 0; index -= 1) {
              stack.push(pc + 1, pos + inst.dir * lengths[index]!, BRANCH);
            }
            pos += inst.dir * lengths[0]!;
            pc += 1;
            break;
          }
          case SPLIT:
            stack.push(inst.second, pos, BRANCH);
            pc = inst.first;
            break;
          case JUMP:
            pc = inst.to;
            break;
          case OPEN:
            this.save(inst.temp, pos);
            pc += 1;
            break;
          case CLOSE: {
            // The specification sets a group's capture when the group ends, so inside it the old capture still holds.
            const from = inst.dir === 1 ? regs[inst.temp]! : pos;
            const to = inst.dir === 1 ? pos : regs[inst.temp]!;
            this.save(2 * inst.group, from);
            this.save(2 * inst.group + 1, to);
            pc += 1;
            break;
          }
          case ASSERT: {
            switch (inst.kind) {
              case INPUT_START:
                matched = pos === 0;
                break;
              case INPUT_END:
                matched = pos === input.length;
                break;
              case LINE_START:
                matched = pos === 0 || isLineTerminator(input.charCodeAt(pos - 1));
                break;
              case LINE_END:
                matched = pos === input.length || isLineTerminator(input.charCodeAt(pos));
                break;
              default: {
                const before = pos > 0 && inst.word!.has(input.charCodeAt(pos - 1));
                const after = pos < input.length && inst.word!.has(input.charCodeAt(pos));
                matched = (before !== after) === (inst.kind === WORD_BOUNDARY);
              }
            }
            if (matched) pc += 1;
            break;
          }
          case BACKREF: {
            const group = inst.groups.find((number) => regs[2 * number] !== -1);
            if (group === undefined) {
              pc += 1;
              break;
            }
            const from = regs[2 * group]!;
            const length = regs[2 * group + 1]! - from;
            const at = inst.dir === 1 ? pos : pos - length;
            this.ticks -= length;
            if (at < 0 || at + length > input.length) {
              matched = false;
              break;
            }
            for (let offset = 0; offset < length && matched;) {
              const width = widthAt(input, from + offset, unicode);
              const expected = characterAt(input, from + offset, width);
              const actual = characterAt(input, at + offset, widthAt(input, at + offset, unicode));
              matched = expected === actual || (inst.fold !== null && inst.fold.same(expected, actual));
              offset += width;
            }
            if (matched) {
              pos += inst.dir * length;
              pc += 1;
            }
            break;
          }
          case LOOK: {
            // A lookaround is atomic: once its body matches, nothing backtracks into it. A positive one keeps the
            // captures its body set, undone if the match later backtracks past it; a negative one keeps none.
            const before = regs.slice();
            this.ticks -= regs.length;
            const height = stack.length;
            const end = this.run(inst.body, pos);
            stack.length = height;
            if (inst.negate ? end >= 0 : end < 0) {
              for (let register = 0; register < regs.length; register += 1) regs[register] = before[register]!;
              matched = false;
              break;
            }
            if (!inst.negate) {
              for (let register = 0; register < regs.length; register += 1) {
                if (regs[register] !== before[register]) stack.push(register, before[register]!, UNDO);
              }
            }
            pc = inst.next;
            break;
          }
          case LOOP_INIT:
            this.save(inst.counter, 0);
            pc += 1;
            break;
          case LOOP: {
            const count = regs[inst.counter]!;
            if (count >= inst.max) {
              pc = inst.exit;
            } else if (count < inst.min) {
              pc = inst.body;
            } else if (inst.greedy) {
              stack.push(inst.exit, pos, BRANCH);
              pc = inst.body;
            } else {
              stack.push(inst.body, pos, BRANCH);
              pc = inst.exit;
            }
            break;
          }
          case LOOP_BODY:
            // Each pass starts with the groups inside it undefined, and remembers where it started.
            this.save(inst.start, pos);
            this.ticks -= inst.clearTo - inst.clearFrom;
            for (let register = inst.clearFrom; register < inst.clearTo; register += 1) {
              if (regs[register] !== -1) this.save(register, -1);
            }
            pc += 1;
            break;
          case LOOP_END: {
            const count = regs[inst.counter]!;
            // Once the minimum is met, a pass that matched nothing fails, so an empty loop cannot run forever.
            if (count >= inst.min && pos === regs[inst.start]) {
              matched = false;
            } else {
              this.save(inst.counter, count + 1);
              pc = inst.loop;
            }
            break;
          }
          case STAR: {
            let count = 0;
            let smallest = pos;
            const limit = inst.greedy ? inst.max : inst.min;
            while (count < limit) {
              const next = this.oneMore(inst, pos);
              if (next < 0 || (rest !== null && inst.dir === 1 && input.length - next < rest[pc + 1]!)) break;
              pos = next;
              count += 1;
              if (count === inst.min) smallest = pos;
              this.ticks -= 1;
            }
            if (count < inst.min) {
              matched = false;
              break;
            }
            if (inst.greedy ? count > inst.min : count < inst.max) {
              stack.push(pc, inst.greedy ? smallest : count, pos, inst.greedy ? GREEDY : LAZY);
            }
            pc += 1;
            break;
          }
          case MATCH:
            return pos;
        }
      if (matched) continue;

      // Backtrack to the newest choice left, putting registers back on the way.
      for (;;) {
        if (stack.length === base) return -1;
        const tag = stack.pop()!;
        if (tag === UNDO) {
          const old = stack.pop()!;
          regs[stack.pop()!] = old;
          continue;
        }
        if (tag === BRANCH) {
          pos = stack.pop()!;
          pc = stack.pop()!;
          break;
        }
        const end = stack.pop()!;
        const second = stack.pop()!;
        const starPc = stack.pop()!;
        const star = code[starPc] as Extract<Inst, { op: typeof STAR }>;
        this.step();
        if (tag === GREEDY) {
          // Give back the last character, never past the minimum.
          const back = star.dir === 1 ? end - widthBefore(input, end, unicode) : end + widthAt(input, end, unicode);
          if (back !== second) stack.push(starPc, second, back, GREEDY);
          pos = back;
          pc = starPc + 1;
          break;
        }
        // LAZY: take one more character, if the loop may and the character matches.
        const next = this.oneMore(star, end);
        if (next < 0 || (rest !== null && star.dir === 1 && input.length - next < rest[starPc + 1]!)) continue;
        if (second + 1 < star.max) stack.push(starPc, second + 1, next, LAZY);
        pos = next;
        pc = starPc + 1;
        break;
      }
    }
  }

  /** Where a single-character loop's atom ends after one more character from `pos`, or -1. */
  private oneMore(star: Extract<Inst, { op: typeof STAR }>, pos: number): number {
    const { unicode } = this.program;
    const width = star.dir === 1 ? widthAt(this.input, pos, unicode) : widthBefore(this.input, pos, unicode);
    if (width === 0) return -1;
    const character = characterAt(this.input, star.dir === 1 ? pos : pos - width, width);
    if (star.set ? !star.set.has(character) : character !== star.value) return -1;
    return pos + star.dir * width;
  }
}
