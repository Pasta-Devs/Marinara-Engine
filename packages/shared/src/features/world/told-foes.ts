// ──────────────────────────────────────────────
// The foes the story named. The Game Master ends a reply that starts a fight with `[foes: 3 raiders; Vance the
// Red]` before `[state: combat]`: who comes at the party, as told. The fight is set up from that, so that it is with
// those and nobody else. (with nobody named, three raiders of the story were
// fought as a necromancer, a wight as a skeleton, hooded men as town guards.)
// ──────────────────────────────────────────────

/** One name of the tag, and how many of it: undefined where the story gives no number. */
export interface ToldFoe {
  name: string;
  count?: number;
}

/** Most foes one fight is told with. */
export const TOLD_FOES_MAX = 8;

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight"];

/** Words of a name that say nothing of who it is. */
const EMPTY_WORDS =
  /^(?:the|and|with|from|his|her|their|its|old|young|big|small|large|other|another|more|first|second|third|last|armed|wounded|hungry|angry|lone|leader|of)$/u;

/** One word without its plural. */
function singular(word: string): string {
  if (/(?:ss|us|is)$/iu.test(word) || word.length < 4) return word;
  if (/ves$/iu.test(word)) return word.replace(/ves$/iu, "f");
  if (/men$/iu.test(word)) return word.replace(/men$/iu, "man");
  if (/ies$/iu.test(word)) return word.replace(/ies$/iu, "y");
  if (/(?:ch|sh|x|ss)es$/iu.test(word)) return word.slice(0, -2);
  return word.replace(/s$/iu, "");
}

/** One of those a name speaks of: "salt raiders" is "salt raider". */
export const toldFoeOne = (name: string): string => name.replace(/\p{L}+$/u, singular);

/** Whether a name with no number may speak of several: "raiders with torches", "the salted dead". */
function toldFoeMany(name: string): boolean {
  const head = name.split(/\s+(?:with|of|in|from|who|carrying|wearing)\s+/iu)[0]!.trim();
  return (
    toldFoeOne(head) !== head ||
    /(?:dead|undead|drowned|risen|people|pack|gang|crew|patrol|band|mob|swarm|police|watch|horde|squad)$/iu.test(head)
  );
}

/** What a name says of who it is: "the salted dead" is `salted`, `dead`. */
function toldFoeWords(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 2 && !EMPTY_WORDS.test(word))
    .map(singular);
}

/** The names of the last `[foes: ...]` tag of a reply. A tag left open, or one naming nobody, names none. */
export function readToldFoes(text: string): ToldFoe[] {
  const open = text.toLowerCase().lastIndexOf("[foes:");
  const close = open < 0 ? -1 : text.indexOf("]", open);
  if (close < 0) return [];
  return readToldFoeList(text.slice(open + 6, close));
}

/** How much of a foe is left, by the words the Game Master sets behind its name. */
export function toldFoeLeft(name: string): number {
  const said = /\(([^()]*)\)/u.exec(name)?.[1] ?? "";
  const counted = /(?<!\d)(\d{1,6}) {0,3}(?:of|\/) {0,3}(\d{1,6})/u.exec(said);
  const part = counted && Number(counted[2]) > 0 ? Number(counted[1]) / Number(counted[2]) : 1;
  // ("7 of 7 health left, badly hurt" is badly hurt)
  if (part < 1) return part > 0 ? part : 0.05;
  if (/bad|near|dying|barely|grave/iu.test(said)) return 0.25;
  return /hurt|wound|bleed|injur/iu.test(said) ? 0.6 : 1;
}

/** The foes a fight told in the story still has, as its last page named them, with how much is left of each. */
export function toldFoesLeft(replies: readonly string[]): Array<{ name: string; count?: number; left: number }> {
  for (const reply of [...replies].reverse()) {
    const state = [...reply.matchAll(/\[state:\s*(\w+)\]/giu)].at(-1)?.[1]?.toLowerCase();
    if (state && state !== "combat") return [];
    if (/\[foes:/iu.test(reply))
      return readToldFoes(reply).map(({ name, count }) => ({
        name: name.replace(/\s*\([^)]*\)/gu, "").trim() || name,
        ...(count ? { count } : {}),
        left: toldFoeLeft(name),
      }));
  }
  return [];
}

/**
 * Whether the story's page says a companion cannot be in the fight it begins (`[absent: Marcus; Rosa]`): locked in a
 * trunk, at the doctor's, gone ahead. (both of them fought.)
 */
export function toldAbsent(page: string | undefined): (name: string) => boolean {
  const said = /\[absent:([^\]]{1,300})\]/iu.exec(page ?? "")?.[1] ?? "";
  const named = said
    .split(/[;,]/u)
    .map((one) =>
      one
        .replace(/["\s]+/gu, " ")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);
  return (name) => {
    const full = name.trim().toLowerCase();
    return named.some((one) => one === full || full.split(/\s+/u)[0] === one || one.split(/\s+/u)[0] === full);
  };
}

/** The parts of a list, leaving whole what stands in brackets. */
function splitOutside(list: string, by: string): string[] {
  const parts = [""];
  let depth = 0;
  for (const letter of list) {
    if (letter === "(") depth += 1;
    else if (letter === ")") depth = Math.max(0, depth - 1);
    if (letter === by && depth === 0) parts.push("");
    else parts[parts.length - 1] += letter;
  }
  return parts;
}

const HEALTH_LEFT = /^\d+\s*(?:of|\/)\s*\d+\b/u;

/** How many of a foe its bracket says are out of the fight: "(dead)" is all of them, "(one down)" is one. */
function toldOut(said: string): number {
  const bracket = /\(([^()]*)\)\s*$/u.exec(said)?.[1]?.trim() ?? "";
  if (/^0\s*(?:of|\/)\s*\d+\b/u.test(bracket)) return Infinity;
  const read =
    /^(?:(\d{1,3}|one|two|three|four|five|six|seven)\s+(?:(?:is|are)\s+)?)?(?:(?:already|now)\s+)?(?:dead|down|slain|killed|dying|unconscious|out cold|out|defeated|destroyed|fled|gone|surrendered)$/iu.exec(
      bracket,
    );
  if (!read) return 0;
  return read[1] ? Number(read[1]) || NUMBERS.indexOf(read[1].toLowerCase()) + 1 : Infinity;
}

/**
 * Those a bracket after a number tells apart: "2 van ghouls (Big ghoul with the plastic; Ghoul with the pin)" are those
 * two. (they were fought as three.) Any other bracket after several says nothing of how
 * many they are.
 */
function toldApart(part: string): string[] {
  const read = /^\s*(\d{1,3}|two|three|four|five|six|seven|eight)\s+([^()]+)\(([^()]*)\)?\s*$/iu.exec(part);
  if (!read) return [part];
  const count = Number(read[1]) || NUMBERS.indexOf(read[1]!.toLowerCase()) + 1;
  const names = [";", ","]
    .map((by) =>
      read[3]!
        .split(by)
        .map((one) => one.replace(/^\s*and\s+/iu, "").trim())
        .filter(Boolean),
    )
    .find((each) => each.length === count);
  // ("2 raiders (hurt)" says how they are)
  if (count < 2 || (!names && !/[;,]/u.test(read[3]!))) return [part];
  // ("2 raiders (3 of 7, 7 of 7 health left)" gives each of them its own)
  if (names?.every((one) => HEALTH_LEFT.test(one)))
    return names.map((one) => `${toldFoeOne(read[2]!.trim())} (${one})`);
  return names?.every((one) => !/^(?:one|another|the other|both|all)\b/iu.test(one))
    ? names
    : [`${read[1]} ${read[2]}`];
}

/** Somebody's own name, and nothing that says what they are: "Old Teeth", "Vance the Red". */
function isOwnName(part: string): boolean {
  const words = part.trim().split(/\s+/u);
  return (
    words.length > 1 &&
    words.every(
      (word, at) => /^\p{Lu}[\p{L}'’.-]*$/u.test(word) || (at > 0 && /^(?:the|of|von|van|de)$/u.test(word)),
    ) &&
    !toldFoeWords(part).some((word) => LIKE.some(([told]) => told.test(word)))
  );
}

/**
 * A name and what its bearer is, parted by a comma, are one foe: "Old Teeth, Lupine in war form". (they were fought as two.) A number, several, or a second name is somebody else.
 */
function toldByComma(list: string): string[] {
  const out: string[] = [];
  for (const part of splitOutside(list, ",")) {
    const before = out.at(-1);
    const said = part.trim();
    const describes =
      /(?:^|\s)(?!(?:the|of|von|van|de)\s)\p{Ll}/u.test(said) &&
      !/^(?:\d|(?:one|two|three|four|five|six|seven|eight|and|another|his|her|their)\b)/iu.test(said) &&
      !toldFoeMany(said);
    if (before !== undefined && describes && isOwnName(before)) out[out.length - 1] = `${before.trim()}, ${said}`;
    else out.push(part);
  }
  return out;
}

/** "3 raiders; Vance the Red", split by semicolons, else by commas. */
export function readToldFoeList(list: string): ToldFoe[] {
  // (eight long names, each with its health behind it)
  const body = list.slice(0, 1600);
  const out: ToldFoe[] = [];
  let left = TOLD_FOES_MAX;
  const split = splitOutside(body, ";");
  for (const part of (split.length > 1 ? split : toldByComma(body)).flatMap(toldApart)) {
    const said = part
      .replace(/["\p{Cc}\s]+/gu, " ")
      .trim()
      // (a long name is cut, and never the health the Engine wrote behind it)
      .replace(/^([^(]{80})[^(]*/u, "$1")
      .slice(0, 180)
      // ("2-3 goblins" and "whatever goblins still stand" say how many in the story's words)
      .replace(/^\d{1,3}\s*(?:-|–|to|or)\s*(?=\d{1,3}\s)/iu, "")
      .replace(/^(?:whatever|whichever|any|all|the remaining|remaining|the rest of the)\s+(?=\p{L})/iu, "")
      .replace(/\s+(?:that are |who are )?(?:still (?:standing|stand|up|fighting)|left standing)$/iu, "");
    const read = /^(?:(\d{1,3})\s*(?:x|×)?\s+|(one|two|three|four|five|six|seven|eight|an?)\s+)?(.+)$/iu.exec(said);
    if (!read || left <= 0) continue;
    const word = read[2]?.toLowerCase();
    const told = read[1] ? Number(read[1]) : word ? Math.max(1, NUMBERS.indexOf(word) + 1) : undefined;
    // Whoever the bracket says is dead or gone fights no more.
    const fallen = toldOut(said);
    const count = fallen ? Math.max(0, (told ?? 1) - fallen) : told;
    const name = read[3]!.replace(/^the\s+/iu, "").trim();
    if (!/\p{L}/u.test(name) || count === 0 || /^(?:none|nobody|no one|no foes)\b/iu.test(name)) continue;
    const many = count === undefined ? undefined : Math.min(count, left);
    out.push({ name, ...(many ? { count: many } : {}) });
    left -= many ?? 1;
  }
  // The same foe named and then described is one of it ("Bear" and "black bear raiding
  // the bait carcasses" were fought as two bears).
  return out.filter((foe) => {
    const words = toldFoeWords(foe.name);
    return (
      (foe.count ?? 1) > 1 ||
      words.length < 4 ||
      !out.some((other) => {
        const short = toldFoeWords(other.name);
        return other !== foe && short.length > 0 && short.length <= 2 && short.every((word) => words.includes(word));
      })
    );
  });
}

/** "3 × raiders, Vance the Red". */
export const toldFoeLine = (foes: readonly ToldFoe[]): string =>
  foes.map(({ name, count }) => (count && count > 1 ? `${count} × ${name}` : name)).join(", ");

/** Whether those the story named are the ones the place holds anyway, by the words they are listed in. */
export function toldFoesAre(foes: readonly ToldFoe[], held: string): boolean {
  const known = new Set(toldFoeWords(held));
  return foes.length > 0 && foes.every((foe) => toldFoeWords(foe.name).some((word) => known.has(word)));
}

/**
 * The enemies a fight was written with, as the story named them: each name as often as it says, nobody added and
 * nobody left out. One the setup wrote under that name is kept as written, one it forgot is made after its like.
 */
export function toldFoeEnemies(
  foes: readonly ToldFoe[],
  written: readonly Record<string, unknown>[],
): Array<Record<string, unknown>> {
  if (!written.length || !foes.length) return [...written];
  const left = new Set(written);
  const match = (foe: ToldFoe, one: Record<string, unknown>) => {
    const words = toldFoeWords(foe.name);
    const own = toldFoeWords(`${String(one.name ?? "")} ${String(one.creature ?? "")}`);
    return words.filter((word) => own.includes(word)).length;
  };
  // The closest pair first, so two ghouls told apart are each the one written for them, and a name for one foe takes
  // one. ("Thick-necked ghoul" took both ghouls and the second name got a copy.)
  const named = foes.map((foe) => ({ foe, mine: [] as Array<Record<string, unknown>> }));
  const pairs = named
    .flatMap((each) => written.map((one) => ({ each, one, like: match(each.foe, one) })))
    .filter((pair) => pair.like > 0)
    .sort((a, b) => b.like - a.like);
  for (const { each, one } of pairs) {
    if (!left.has(one) || each.mine.length >= (each.foe.count ?? (toldFoeMany(each.foe.name) ? Infinity : 1))) continue;
    left.delete(one);
    each.mine.push(one);
  }
  return named
    .flatMap(({ foe, mine }) => {
      const count = foe.count ?? Math.max(1, mine.length);
      const single = count > 1 ? toldFoeOne(foe.name) : foe.name;
      const taken = new Set(mine.map((one) => String(one.name ?? "").toLowerCase()));
      const all = [...mine];
      while (all.length < count) {
        const spare = [...left][0];
        if (!mine.length && spare) left.delete(spare);
        const from = mine[0] ?? spare ?? written[0]!;
        const letter = [..."ABCDEFGH"].find((one) => !taken.has(`${single} ${one}`.toLowerCase())) ?? "";
        const name = count > 1 ? `${single} ${letter}`.trim() : single;
        taken.add(name.toLowerCase());
        const { id: _id, ...rest } = from;
        all.push({ ...rest, name });
      }
      return all;
    })
    .slice(0, TOLD_FOES_MAX);
}

/** What the story may call a creature, and the words bestiaries have for it. */
const LIKE: ReadonlyArray<readonly [RegExp, RegExp]> = [
  [
    /^(?:dead|corpse|drowned|risen|undead|body|bone|revenant|cadaver)$/u,
    /undead|zombie|skeleton|ghoul|wight|corpse|\bdead\b/iu,
  ],
  [
    /^(?:raider|bandit|brigand|robber|outlaw|pirate|smuggler|thug|marauder|highwayman|reaver|gang|ganger|gunman)$/u,
    /bandit|raider|brigand|thug|outlaw|pirate|robber|gang|marauder/iu,
  ],
  [/^(?:cultist|priest|zealot|acolyte|fanatic|worshipper)$/u, /cult|priest|acolyte|zealot|fanatic/iu],
  [
    /^(?:guard|soldier|watchman|sentry|mercenary|warrior|knight)$/u,
    /\bguards?\b|soldier|mercenary|warrior|veteran|knight/iu,
  ],
  [/^(?:werewolf|lycan|lycanthrope|garou|lupine|wolfman)$/u, /werewol[fv]|lycan|garou|lupine|wolfm[ae]n/iu],
  [/^(?:wolf|hound|dog|jackal)$/u, /wolf|hound|\bdog\b|jackal/iu],
  [/^(?:rat|vermin)$/u, /\brats?\b|vermin/iu],
  [/^(?:spider|crawler)$/u, /spider/iu],
  [/^(?:ghost|spirit|shade|phantom|spectre|specter|haunt)$/u, /ghost|spirit|shade|shadow|spect|wraith|phantom/iu],
  [/^(?:wizard|witch|sorcerer|necromancer|mage|warlock)$/u, /mage|wizard|witch|sorcer|necromancer|warlock/iu],
];

/** The kinds of the story that are people, and what a bestiary calls ordinary ones. */
const PEOPLE = /bandit|raider|priest|guard|mage/u;
const ORDINARY =
  /\b(?:thug|guard|bandit|raider|gangster|soldier|watchm[ae]n|cultist|robber|outlaw|hunter|enforcer|scout|human)s?\b/iu;
/** What a bestiary files under people's words and is none: a Guardian Naga stood in for every bandit of a D&D game. */
const NO_PERSON =
  /beast|animal|undead|construct|robot|monstro|dragon|fiend|demon|devil|giant|plant|ooze|aberration|elemental|fey|celestial|swarm|spirit/iu;
/** Words of a story for a person by what they do or carry ("the knife-man", "two pickets"), with no name at all. */
const TOLD_PERSON =
  /^(?:\p{L}*(?:man|woman|keeper|bow)|people|watch|picket|sergeant|captain|lieutenant|chief|leader|boss|rider|archer|gunner|shooter|sniper|scout|lookout|enforcer|agent|officer|cop|driver|worker|servant|hunter|boy|girl|kid)$/u;

/** The people of a bestiary who can stand in for a person the story names ("Vance the Red"), whom it has no entry for. None for a beast or a ghost. */
export function toldFoeStandIns<T extends { label: string; type?: string }>(
  name: string,
  creatures: readonly T[],
): T[] {
  const kinds = toldFoeWords(name).flatMap((word) => LIKE.filter(([said]) => said.test(word)));
  const person = kinds.length
    ? kinds.some(([, like]) => PEOPLE.test(like.source))
    : /^\p{Lu}/u.test(name) || toldFoeWords(name).some((word) => TOLD_PERSON.test(word));
  if (!person) return [];
  const plain = creatures.filter((one) => ORDINARY.test(one.label) && !NO_PERSON.test(one.type ?? ""));
  return plain.length ? plain : creatures.filter((one) => /^(?:human|humanoid|person)$/iu.test(one.type ?? ""));
}

const LOOKS =
  /^(?:red|black|white|gray|grey|green|blue|brown|golden|gold|silver|old|young|big|little|tall|large|small|great|giant)$/u;

/**
 * The creature of a list that a name of the story's means: the one called that, else the one sharing its words (its
 * last word first: a "salt wight" is a wight), else one of the like. Undefined where none is.
 */
export function toldFoeCreature<T extends { label: string; type?: string }>(
  name: string,
  creatures: readonly T[],
): T | undefined {
  const words = toldFoeWords(name);
  if (!words.length) return undefined;
  // "Lupine in war form" is the grown one, not the "Young Lupine", which shares its one telling word: of two alike, the one whose name says nothing the story didn't comes first.
  const plain = (text: string) =>
    text
      .toLowerCase()
      .split(/[^\p{L}]+/u)
      .filter(Boolean)
      .map(singular);
  const said = new Set(plain(name));
  const unsaid = (label: string) => plain(label).filter((word) => !said.has(word)).length;
  const own = creatures
    .map((one) => ({ one, words: toldFoeWords(one.label), unsaid: unsaid(one.label) }))
    .sort((a, b) => a.unsaid - b.unsaid);
  const whole = own.find((each) => each.words.join(" ") === words.join(" "));
  if (whole) return whole.one;
  // What only says how one looks is no kind: Vance the Red is no red dragon.
  for (const word of [...words].reverse().filter((one) => !LOOKS.test(one))) {
    const called = own.filter((each) => each.words.includes(word)).sort((a, b) => a.words.length - b.words.length)[0];
    if (called) return called.one;
    const like = LIKE.find(([said]) => said.test(word))?.[1];
    const near =
      like && (creatures.find((one) => like.test(one.label)) ?? creatures.find((one) => like.test(one.type ?? "")));
    if (near) return near;
  }
  return undefined;
}

/** Of those words, the ones a story also has for people and things that are nobody's foe. */
const NO_FOE =
  /^(?:body|bone|priest|acolyte|guard|soldier|watchman|sentry|mercenary|warrior|knight|dog|spirit|witch|mage|wizard)$/u;

/** How often a story must speak of them beside a place for them to be in it. */
const TOLD_TWICE = 2;

/** Who a story keeps speaking of ("the raiders in the crypt"), where it names nobody in a tag: the word it uses most. */
export function toldFoeSpokenOf(text: string): string | undefined {
  const counts = new Map<string, number>();
  for (const said of text.toLowerCase().split(/[^\p{L}]+/u)) {
    const word = singular(said);
    if (NO_FOE.test(word) || !LIKE.some(([one]) => one.test(word))) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  const [most] = [...counts].sort(([, a], [, b]) => b - a);
  return most && most[1] >= TOLD_TWICE ? most[0] : undefined;
}

/** The sentences of a story that speak of a place, each with the one before and after it. */
export function toldBeside(text: string, place: RegExp): string {
  const sentences = text.split(/(?<=[.!?\]])\s+|\n+/u);
  return sentences
    .filter((_, at) => [sentences[at - 1], sentences[at], sentences[at + 1]].some((one) => one && place.test(one)))
    .join("\n");
}
