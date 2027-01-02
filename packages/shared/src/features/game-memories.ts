// What each person of a game remembers (the owner, 2027-01-02, after players missed how Modern Life Sim's people kept
// their own memories): the Game Master writes `[remember: who="Name" what="..."]` when something happens that a person
// would remember, from their side. The memories are read again from the replies each time, in turn order, so a swipe,
// a regenerated reply or a deleted turn takes its own memories back. A new session starts from the last session's
// memories with its turns folded in, and what the player edited or deleted in the Journal is kept with them.
import { escapeRegExp } from "../utils/escape-regexp.js";
import { isJsonRecord } from "../utils/json-record.js";
import { readGmTagAttributes } from "../utils/skill-check-tag.js";

export interface GameMemory {
  /** The reply's id, its swipe and the tag's place in it (gameMemoryId), or the id it was carried with. */
  id: string;
  text: string;
  /** The game day the reply was told on, when the game keeps a clock. */
  day?: number;
}
export interface GameMemoryPerson {
  /** The name as the Game Master first wrote it. */
  name: string;
  /** Oldest first. */
  memories: GameMemory[];
}
/** Kept in the game's metadata as `gameMemories`, by lower-case name. */
export type GameMemoryBook = Record<string, GameMemoryPerson>;
/** What the player changed in the Journal, by memory id: new words, or null for a deleted memory. Kept in the game's
 *  metadata as `gameMemoryEdits`. */
export type GameMemoryEdits = Record<string, string | null>;
/** One Game Master reply as the memories read it. */
export interface GameMemoryTelling {
  id: string;
  /** The reply's swipe the content is from. */
  swipe?: number;
  content: string;
  day?: number;
}

/** The most memories kept for one person; older ones are dropped. */
export const GAME_MEMORIES_KEPT = 30;
/** The most memories of one person the Game Master reads each turn, the latest. */
export const GAME_MEMORIES_SHOWN = 6;
/** The most memories one reply can add. */
const PER_REPLY = 4;
const TEXT_MOST = 240;
const NAME_MOST = 60;
const REMEMBER_TAG = /\[remember:([^[\]]*)\]/giu;

export const gameMemoryKey = (name: string) => name.trim().toLowerCase();

/** A record without inherited keys, so a person called "constructor" is a person like any other. */
const freshRecord = <T>(): Record<string, T> => Object.create(null) as Record<string, T>;

/** A memory's id: the reply, its swipe and the tag's place in it, so an edit never follows a memory onto another
 *  swipe of the same reply. */
export const gameMemoryId = (messageId: string, swipe: number, index: number) => `${messageId}~${swipe}:${index}`;

/** The reply a memory id names, or null for a memory carried from an earlier session. */
export function gameMemoryMessageId(id: string): string | null {
  const at = id.lastIndexOf("~");
  return at > 0 ? id.slice(0, at) : null;
}

/** Name parts too common to name one person on their own ("Old Man", "the Smith"). */
const GENERIC_NAME_PARTS = new Set(["the", "old", "man", "woman", "young", "lady", "lord", "sir", "miss", "mister"]);

/** Whether a text names a person: their whole name, or a part of it that stands as a word ("Old Man" is not named by
 *  "told"). A name in a script written without spaces (Chinese, Japanese, Thai...) is looked for as it is. */
export function gameMemoryNameMentioned(name: string, text: string): boolean {
  const whole = name.toLowerCase().trim();
  const lower = text.toLowerCase();
  if (!whole) return false;
  if (
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u.test(
      whole,
    )
  )
    return lower.includes(whole);
  const word = (part: string, flags: string) =>
    new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(part)}(?![\\p{L}\\p{N}])`, flags);
  const parts = whole.split(/\s+/u).filter((part) => part.length > 2 && !GENERIC_NAME_PARTS.has(part));
  if ([whole, ...parts].some((part) => word(part, "u").test(lower))) return true;
  // A two-letter part ("Bo" of "Bo Li") counts only written as a name, capitalized, so "do" or "an" never do.
  return name
    .trim()
    .split(/\s+/u)
    .some(
      (part) =>
        [...part].length === 2 && [...text.matchAll(word(part, "giu"))].some((match) => /^\p{Lu}/u.test(match[0])),
    );
}

/** The player's edits once swipe `removed` of a reply is deleted: that swipe's edits go, and the later swipes' edits
 *  move down with their swipes. Null when no edit names the reply. */
export function gameMemoryEditsAfterSwipeRemoval(
  edits: Record<string, unknown>,
  messageId: string,
  removed: number,
): Record<string, unknown> | null {
  let changed = false;
  const next: Record<string, unknown> = freshRecord();
  for (const [id, edit] of Object.entries(edits)) {
    const place = gameMemoryMessageId(id) === messageId ? /^(\d+):(\d+)$/u.exec(id.slice(messageId.length + 1)) : null;
    if (!place) {
      next[id] = edit;
      continue;
    }
    changed = true;
    const swipe = Number(place[1]);
    if (swipe === removed) continue;
    next[swipe > removed ? gameMemoryId(messageId, swipe - 1, Number(place[2])) : id] = edit;
  }
  return changed ? next : null;
}

const keepText = (value: unknown, most: number) =>
  typeof value === "string" ? value.replace(/\s+/gu, " ").trim().slice(0, most) : "";

export function gameMemoryBook(meta: Record<string, unknown> | null | undefined): GameMemoryBook {
  const out: GameMemoryBook = freshRecord();
  for (const [key, kept] of Object.entries(isJsonRecord(meta?.gameMemories) ? meta.gameMemories : {})) {
    if (!isJsonRecord(kept) || !Array.isArray(kept.memories)) continue;
    const name = keepText(kept.name, NAME_MOST) || key;
    const memories: GameMemory[] = [];
    for (const memory of kept.memories) {
      if (!isJsonRecord(memory) || typeof memory.id !== "string") continue;
      const text = keepText(memory.text, TEXT_MOST);
      if (!text) continue;
      const day = typeof memory.day === "number" && Number.isFinite(memory.day) ? memory.day : undefined;
      memories.push({ id: memory.id, text, ...(day !== undefined ? { day } : {}) });
    }
    if (memories.length) out[gameMemoryKey(key)] = { name, memories };
  }
  return out;
}

export function gameMemoryEdits(meta: Record<string, unknown> | null | undefined): GameMemoryEdits {
  const out: GameMemoryEdits = freshRecord();
  for (const [id, edit] of Object.entries(isJsonRecord(meta?.gameMemoryEdits) ? meta.gameMemoryEdits : {})) {
    if (edit === null) out[id] = null;
    else if (typeof edit === "string" && keepText(edit, TEXT_MOST)) out[id] = keepText(edit, TEXT_MOST);
  }
  return out;
}

/** The `[remember:]` tags of one reply: who remembers, and what. */
export function readGameMemoryTags(reply: string): Array<{ who: string; what: string }> {
  const out: Array<{ who: string; what: string }> = [];
  for (const [, body] of reply.matchAll(REMEMBER_TAG)) {
    const values = new Map(
      readGmTagAttributes(body ?? "").map((attribute) => [
        attribute.key.trim().toLowerCase(),
        attribute.rawValue
          .trim()
          .replace(/^["']|["']$/gu, "")
          .trim(),
      ]),
    );
    const who = keepText(values.get("who") ?? values.get("name"), NAME_MOST);
    const what = keepText(values.get("what") ?? values.get("text"), TEXT_MOST);
    if (who && what) out.push({ who, what });
    if (out.length >= PER_REPLY) break;
  }
  return out;
}

/** The memories with what these replies tell, then the player's edits. */
export function gameMemoriesAfterReplies(
  book: GameMemoryBook,
  tellings: readonly GameMemoryTelling[],
  edits: GameMemoryEdits = {},
): GameMemoryBook {
  const next: GameMemoryBook = freshRecord();
  for (const [key, person] of Object.entries(book)) next[key] = { ...person, memories: [...person.memories] };
  for (const telling of tellings)
    readGameMemoryTags(telling.content).forEach(({ who, what }, index) => {
      const key = gameMemoryKey(who);
      const person = (next[key] ??= { name: who, memories: [] });
      person.memories.push({
        id: gameMemoryId(telling.id, telling.swipe ?? 0, index),
        text: what,
        ...(telling.day !== undefined ? { day: telling.day } : {}),
      });
    });
  for (const [key, person] of Object.entries(next)) {
    const memories = person.memories
      .flatMap((memory) => {
        if (!Object.hasOwn(edits, memory.id)) return [memory];
        const edit = edits[memory.id];
        return edit ? [{ ...memory, text: edit }] : [];
      })
      .slice(-GAME_MEMORIES_KEPT);
    if (memories.length) next[key] = { ...person, memories };
    else delete next[key];
  }
  return next;
}

/** The memory book's people a scene's names mean: the whole name, or a first name only one of them has. */
export function gameMemoryPeopleNamed(book: GameMemoryBook, names: readonly string[]): GameMemoryPerson[] {
  const people = Object.values(book);
  const found: GameMemoryPerson[] = [];
  for (const said of names) {
    const wanted = said.trim().toLowerCase();
    if (!wanted) continue;
    const whole = people.find((person) => person.name.toLowerCase() === wanted);
    const alike = people.filter((person) => person.name.toLowerCase().split(/\s+/u).includes(wanted));
    const person = whole ?? (alike.length === 1 ? alike[0] : undefined);
    if (person && !found.includes(person)) found.push(person);
  }
  return found;
}

/** For the Game Master: what the people in the scene remember, and how to add to it. */
export function gameMemoriesText(people: readonly GameMemoryPerson[], player = "the player"): string {
  const lines = people
    .filter((person) => person.memories.length)
    .map(
      (person) =>
        `${person.name}:\n${person.memories
          .slice(-GAME_MEMORIES_SHOWN)
          .map((memory) => `- ${memory.day !== undefined ? `(Day ${memory.day}) ` : ""}${memory.text}`)
          .join("\n")}`,
    );
  return lines.length
    ? [
        `What the people in this scene remember, oldest first. It is theirs: they act on it, bring it up when it fits and keep to themselves what they would keep. Of ${player} they know only what they saw, were told or remember here.`,
        ...lines,
      ].join("\n")
    : "";
}
