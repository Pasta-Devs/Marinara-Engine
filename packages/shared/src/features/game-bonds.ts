// Bonds between companions (the owner, 2026-12-25: "inter-company and inter-party relationships … are those tracked at
// all?"): how each two of the company get on, from -100 to 100. The days they spend together and the fights they win
// move it a little; the Game Master moves it with `[bond: ...]` when something happens between them. The player's own
// character has one with each companion too (game-friends.ts); how a companion feels about the company is their loyalty.
import { isJsonRecord } from "../utils/json-record.js";
import { readGmTagAttributes } from "../utils/skill-check-tag.js";

export interface GameBond {
  value: number;
  /** What they are to each other, in the story's own word ("sisters", "old rivals", "sweethearts"). */
  word?: string;
  /** What last changed between them. */
  why?: string;
}
/** Kept in the game's metadata as `gameBonds`, by both lower-case names in order, joined by "|". What the replies'
 *  own tags moved is not in it: that is read from the replies, so a retelling takes its own back. */
export type GameBondBook = Record<string, GameBond>;

export type GameBondBand = "feuding" | "odds" | "wary" | "new" | "friendly" | "close" | "devoted";
export function gameBondBand(value: number): GameBondBand {
  return value <= -50
    ? "feuding"
    : value <= -20
      ? "odds"
      : value <= -5
        ? "wary"
        : value < 10
          ? "new"
          : value < 35
            ? "friendly"
            : value < 65
              ? "close"
              : "devoted";
}
const BAND_WORDS: Record<GameBondBand, string> = {
  feuding: "can't stand each other",
  odds: "are at odds",
  wary: "are wary of each other",
  new: "are still getting to know each other",
  friendly: "get on well",
  close: "are close",
  devoted: "would do anything for each other",
};

/** The most one reply moves a bond by. */
const TAG_MOST = 20;
const BOND_TAG = /\[bond:([^[\]]*)\]/giu;
const clamp = (value: number) => Math.max(-100, Math.min(100, value));
export const gameBondKey = (a: string, b: string) => [a.trim().toLowerCase(), b.trim().toLowerCase()].sort().join("|");

export function gameBondBook(meta: Record<string, unknown> | null | undefined): GameBondBook {
  const out: GameBondBook = {};
  for (const [key, kept] of Object.entries(isJsonRecord(meta?.gameBonds) ? meta.gameBonds : {})) {
    if (!isJsonRecord(kept) || typeof kept.value !== "number" || !Number.isFinite(kept.value)) continue;
    out[key] = {
      value: clamp(kept.value),
      ...(typeof kept.word === "string" && kept.word ? { word: kept.word } : {}),
      ...(typeof kept.why === "string" && kept.why ? { why: kept.why } : {}),
    };
  }
  return out;
}

/** The companion a tag means: the whole name, or a first name only one of them has. */
export function gameBondNamed(names: readonly string[], said: string | undefined): string | undefined {
  const wanted = said?.trim().toLowerCase();
  if (!wanted) return undefined;
  const whole = names.find((name) => name.toLowerCase() === wanted);
  if (whole) return whole;
  const alike = names.filter(
    (name) => name.toLowerCase().split(/\s+/u).includes(wanted) || wanted.startsWith(`${name.toLowerCase()} `),
  );
  return alike.length === 1 ? alike[0] : undefined;
}

/** The bonds with what these replies tell. A tag naming anyone but two companions changes nothing. */
export function gameBondsAfterReplies(
  book: GameBondBook,
  replies: readonly string[],
  names: readonly string[],
): GameBondBook {
  const next = { ...book };
  for (const reply of replies)
    for (const [, body] of reply.matchAll(BOND_TAG)) {
      const values = new Map(
        readGmTagAttributes(body ?? "").map((attribute) => [
          attribute.key.trim().toLowerCase(),
          attribute.rawValue
            .trim()
            .replace(/^["']|["']$/gu, "")
            .trim(),
        ]),
      );
      const [a, b] = [gameBondNamed(names, values.get("a")), gameBondNamed(names, values.get("b"))];
      if (!a || !b || a === b) continue;
      const by = Number(values.get("by") ?? 0);
      const word = values.get("as")?.slice(0, 30);
      const why = values.get("why")?.slice(0, 120);
      if ((!Number.isFinite(by) || by === 0) && !word) continue;
      const key = gameBondKey(a, b);
      const was = next[key] ?? { value: 0 };
      next[key] = {
        ...was,
        value: clamp(was.value + (Number.isFinite(by) ? Math.max(-TAG_MOST, Math.min(TAG_MOST, Math.round(by))) : 0)),
        ...(word ? { word } : {}),
        ...(why ? { why } : {}),
      };
    }
  return next;
}

/** What life in the company does to a bond, and how far it takes it by itself. */
export const GAME_BOND_LIFE = Object.freeze({
  /** a day on the road together, or at the same work */
  together: { by: 1, until: 20 },
  /** a fight won side by side */
  fought: { by: 2, until: 40 },
  /** a day hungry together */
  hungry: { by: -1, until: -25 },
});

/** The bonds of everyone in a group after `times` of it. Two at odds are not mended by walking side by side. */
export function gameBondsLived(
  book: GameBondBook,
  group: readonly string[],
  what: keyof typeof GAME_BOND_LIFE,
  times = 1,
): GameBondBook {
  const { by, until } = GAME_BOND_LIFE[what];
  const next = { ...book };
  group.forEach((a, index) =>
    group.slice(index + 1).forEach((b) => {
      const key = gameBondKey(a, b);
      const was = next[key] ?? { value: 0 };
      if (key.split("|")[0] === key.split("|")[1] || (what === "together" && was.value <= -20)) return;
      const moved = was.value + by * times;
      const value = by > 0 ? Math.max(was.value, Math.min(until, moved)) : Math.min(was.value, Math.max(until, moved));
      if (value !== was.value) next[key] = { ...was, value };
    }),
  );
  return next;
}

export interface GameBondPair extends GameBond {
  a: string;
  b: string;
  band: GameBondBand;
}

/** Every pair of these with something between them, the strongest feelings first. */
export function gameBondPairs(book: GameBondBook, names: readonly string[]): GameBondPair[] {
  const pairs: GameBondPair[] = [];
  names.forEach((a, index) =>
    names.slice(index + 1).forEach((b) => {
      const bond = book[gameBondKey(a, b)];
      if (bond && (bond.word || gameBondBand(bond.value) !== "new"))
        pairs.push({ a, b, ...bond, band: gameBondBand(bond.value) });
    }),
  );
  return pairs.sort((x, y) => Math.abs(y.value) - Math.abs(x.value));
}

/** How close two of the party are when they can strike a foe together in a fight. */
export const GAME_BOND_JOINT = 35;
/** Those of a fight's party who are close enough for a joint attack, the closest pairs first. */
export const gameBondsJoint = (book: GameBondBook, names: readonly string[]) =>
  gameBondPairs(book, names).filter((pair) => pair.value >= GAME_BOND_JOINT);

/** The bonds for the Game Master, with how to move them. Empty with fewer than two companions. */
export function gameBondsText(book: GameBondBook, names: readonly string[], captives: readonly string[] = []): string {
  if (names.length < 2) return "";
  const pairs = gameBondPairs(book, names).slice(0, 14);
  const missed = captives.flatMap((captive) =>
    names
      .filter((name) => name !== captive && (book[gameBondKey(name, captive)]?.value ?? 0) >= 35)
      .map((name) => `${name} will not let the party forget that ${captive} is held captive`),
  );
  return [
    `Between the companions: ${
      pairs.length
        ? `${pairs
            .map(
              (pair) =>
                `${pair.a} and ${pair.b} ${BAND_WORDS[pair.band]}${pair.word ? ` (${pair.word})` : ""}${pair.why ? `, since ${pair.why}` : ""}`,
            )
            .join("; ")}. The rest are still getting to know each other.`
        : "they are still getting to know each other."
    }${missed.length ? ` ${missed.join("; ")}.` : ""}`,
    `Let it show in how they speak to and about each other, and let them speak to one another, not only to the player. When something changes between two of them (a rescue, an insult, a shared secret, taking sides), add [bond: a="Name" b="Name" by="-20 to 20" as="what they are to each other, only when that is new" why="a few words"]. Most scenes change nothing.`,
  ].join("\n");
}

/** The week of the game a day is in, counted from 0. */
export const gameBondWeek = (day: number) => Math.max(0, Math.floor((day - 1) / 7));

/** Which pairs of companions spent the past week together away from the player's scenes, for the Game Master to settle
 *  (the owner, 2027-01-02: people's relationships go on in the background, as in Modern Life Sim). The Engine picks the
 *  pairs, the same ones for the same week, so the Game Master only decides what happened between them. */
export function gameBondOffScreenPairs(names: readonly string[], week: number, most = 3): Array<[string, string]> {
  // (one name once, however the party lists it)
  const people = names
    .map((name) => name.trim())
    .filter((name, index, all) => name && all.findIndex((each) => each.toLowerCase() === name.toLowerCase()) === index);
  const pairs: Array<[string, string]> = [];
  people.forEach((a, index) => people.slice(index + 1).forEach((b) => pairs.push([a, b])));
  const score = (pair: [string, string]) => {
    let hash = 2166136261 ^ week;
    for (const char of `${gameBondKey(pair[0], pair[1])}#${week}`)
      hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return hash >>> 0;
  };
  return pairs.sort((left, right) => score(left) - score(right)).slice(0, most);
}

/** For the Game Master, once a new week has begun: the pairs to settle, and how. */
export function gameBondWeekText(pairs: ReadonlyArray<[string, string]>): string {
  if (!pairs.length) return "";
  return `A new week has begun. Between scenes, ${pairs.map(([a, b]) => `${a} and ${b}`).join("; ")} spent time together without the player. For each pair, decide what plausibly happened between them, true to who they are: nothing much, they grew closer, they cooled, or they argued. Write each change with a [bond:] tag (why="what happened, in a few words"), and let the player notice it only when they would, in how those two act now. Do not narrate the week itself.`;
}
