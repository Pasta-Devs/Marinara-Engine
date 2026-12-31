/**
 * Who runs a Game: the AI Game Master alone (as every game before), a human Co-DM beside it, or a
 * human Dungeon Master who writes the story while the AI Game Master works behind the scenes.
 *
 * - `ai` (absent): the AI Game Master runs everything.
 * - `co`: the player still plays, and also co-directs. A DM direction ("[DM direction] ...") tells
 *   the Game Master what happens next, who appears, what NPCs want, and when a fight starts. With
 *   `dmAiStartsFights` off (the default) the Game Master never starts a fight on its own.
 * - `player`: the human is the Dungeon Master. They write the scene ("[DM narration] ..."), and the
 *   Game Master stages it: it keeps the DM's words, sets them in the game's scene format, runs the
 *   rules, dice, sheets, fights and scene changes the scene implies, and (with `dmAiPlaysParty`,
 *   on by default) plays the party members nobody else plays. It invents no events of its own.
 *
 * `dmStory` is the story the human wrote for the campaign. It reaches the Game Master in every mode
 * and the AI never rewrites it (the AI's own story arc is kept apart and may change).
 *
 * In a shared room the host is the Dungeon Master. A guest's text can never carry a DM tag: the room
 * rewrites one (`neutralizeGameDmTags`), so only the host's turns direct the Game Master.
 */

export const GAME_DM_MODES = ["ai", "co", "player"] as const;
export type GameDmMode = (typeof GAME_DM_MODES)[number];

/** The most characters of the story a DM writes for the campaign. */
export const GAME_DM_STORY_MAX_CHARS = 12_000;

/** The longest opening scene a DM may write for the game's start. */
export const GAME_DM_OPENING_MAX_CHARS = 4_000;

export const GAME_DM_DIRECTION_TAG = "[DM direction]";
export const GAME_DM_NARRATION_TAG = "[DM narration]";

/** A DM tag at the start of a line, either kind. */
const DM_TAG_LINE = /^[ \t]*\[DM (direction|narration)\][ \t]*/gimu;

type DmConfig =
  | {
      dmMode?: unknown;
      dmAiStartsFights?: unknown;
      dmAiPlaysParty?: unknown;
      dmStory?: unknown;
      dmOpening?: unknown;
    }
  | null
  | undefined;

export interface GameDmSettings {
  mode: GameDmMode;
  /** The Game Master may start a fight on its own. Always true for the AI Game Master; off by default with a human DM. */
  aiStartsFights: boolean;
  /** With a human DM, the Game Master still plays the party members no human plays. */
  aiPlaysParty: boolean;
  /** The story the human wrote, trimmed. Empty when none. */
  story: string;
  /** With a human DM, the opening scene they wrote for the game's start, trimmed. Empty when none. */
  opening: string;
  /** The step of that story the DM marked as happening now (metadata `gameDmBeat`), when one is. */
  now?: string;
  /** The DM's tracker of a fight told in the story (metadata `gameDmFight`), while one is kept. */
  fight?: GameDmFightTracker;
}

/** One foe on the DM's fight tracker. */
export interface GameDmFoe {
  id: string;
  name: string;
  /** Health left and its most, when the DM tracks them. */
  hp?: number;
  max?: number;
  /** A word or two the DM notes: "bloodied", "prone", "fleeing". */
  status?: string;
  /** No longer fighting. */
  out?: boolean;
}

/** The DM's tracker of a narrated fight: the round and the foes. */
export interface GameDmFightTracker {
  round: number;
  foes: GameDmFoe[];
}

/** The fight tracker kept in a chat's metadata, cleaned; null when there is none. */
export function readGameDmFight(value: unknown): GameDmFightTracker | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as { round?: unknown; foes?: unknown };
  const number = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.round(n) : undefined);
  const seen = new Set<string>();
  const foes = (Array.isArray(raw.foes) ? raw.foes : []).slice(0, 24).flatMap((foe, index): GameDmFoe[] => {
    if (!foe || typeof foe !== "object") return [];
    const f = foe as Record<string, unknown>;
    const name = typeof f.name === "string" ? f.name.replace(/\s+/gu, " ").trim().slice(0, 80) : "";
    if (!name) return [];
    const hp = number(f.hp);
    const max = number(f.max);
    const status = typeof f.status === "string" ? f.status.replace(/\s+/gu, " ").trim().slice(0, 60) : "";
    // Every row keeps an id of its own, or one change would hit two foes.
    let id = typeof f.id === "string" && f.id ? f.id.slice(0, 60) : name.slice(0, 60);
    if (seen.has(id)) id = `${id.slice(0, 54)}-${index + 1}`;
    seen.add(id);
    return [
      {
        id,
        name,
        ...(hp !== undefined ? { hp: Math.max(0, hp) } : {}),
        ...(max !== undefined && max > 0 ? { max } : {}),
        ...(status ? { status } : {}),
        ...(f.out === true ? { out: true } : {}),
      },
    ];
  });
  return { round: Math.max(1, number(raw.round) ?? 1), foes };
}

/** Foes named as "3 bandits, 1 bandit captain" or "2 × Wolf" (a Fight tool or prepared fight's line), one row each. */
export function gameDmFoesFromText(text: string): GameDmFoe[] {
  // Plain string steps, no backtracking patterns: the text is whatever the DM or a model wrote.
  const lines = text.split("\n").map((entry) => entry.trim());
  const labelled = lines.map((entry) => /^foes\s*:/iu.exec(entry)?.[0].length ?? -1);
  const at = labelled.findIndex((length) => length >= 0);
  // "Foes:" alone on its line names them on the next line that has text.
  const sameLine = at >= 0 ? lines[at]!.slice(labelled[at]).trim() : "";
  const line =
    at < 0
      ? (lines[0] ?? "")
      : sameLine || (lines.slice(at + 1).find((entry) => entry && !/^\p{L}[\p{L} ]*:/u.test(entry)) ?? "");
  const foes: GameDmFoe[] = [];
  // "2 × Wolf, Ogre. They wait at the ford." names the foes before the first full stop.
  for (const part of (line.split(/\.\s/u)[0] ?? "").split(/[,;]|\band\b/u)) {
    let rest = part.trim();
    const digits = /^\d{1,2}/u.exec(rest)?.[0];
    if (digits) rest = rest.slice(digits.length).trimStart();
    // "2 x Wolf", "2x Wolf", "× Wolf": the sign only when a space follows, so "Xenomorph" keeps its X.
    rest = rest.replace(/^[x×]\s+/iu, "").replace(/^×/u, "");
    while (/[.:\s]$/u.test(rest)) rest = rest.slice(0, -1);
    const name = rest.replace(/^(?:an?|the)\s+/iu, "").trim();
    if (!name || name.length > 60) continue;
    const count = Math.min(8, Math.max(1, Number(digits ?? 1)));
    const single = count > 1 ? name.replace(/(?<=[a-z])s$/iu, "") : name;
    for (let i = 1; i <= count; i++)
      foes.push({ id: `${single.slice(0, 40)}-${foes.length + 1}`, name: count > 1 ? `${single} ${i}` : single });
    if (foes.length >= 16) break;
  }
  return foes;
}

const GAME_DM_STORY_STEP = /^(?:[-*•]|\d+[.)]|#{1,6})\s+(\S.*)$/u;

/** The steps of the DM's story: its list items and headings, in order (at most 30). */
export function gameDmStorySteps(story: string | null | undefined): string[] {
  return (story ?? "")
    .split("\n")
    .map((line) => GAME_DM_STORY_STEP.exec(line.trim())?.[1]?.trim() ?? "")
    .filter(Boolean)
    .slice(0, 30);
}

export function resolveGameDmMode(config: DmConfig): GameDmMode {
  const value = config?.dmMode;
  return value === "co" || value === "player" ? value : "ai";
}

export function resolveGameDmSettings(config: DmConfig): GameDmSettings {
  const mode = resolveGameDmMode(config);
  const story = typeof config?.dmStory === "string" ? config.dmStory.trim().slice(0, GAME_DM_STORY_MAX_CHARS) : "";
  return {
    mode,
    aiStartsFights: mode === "ai" || config?.dmAiStartsFights === true,
    aiPlaysParty: mode !== "player" || config?.dmAiPlaysParty !== false,
    story,
    opening:
      mode === "player" && typeof config?.dmOpening === "string"
        ? config.dmOpening.trim().slice(0, GAME_DM_OPENING_MAX_CHARS)
        : "",
  };
}

/** The human DM settings of a chat's metadata (its `gameSetupConfig`). */
export function gameDmSettingsFromMetadata(metadata: Record<string, unknown> | null | undefined): GameDmSettings {
  const config = metadata?.gameSetupConfig;
  const settings = resolveGameDmSettings(
    config && typeof config === "object" && !Array.isArray(config) ? (config as DmConfig) : null,
  );
  if (settings.mode === "ai") return settings;
  const beat = metadata?.gameDmBeat;
  const now = typeof beat === "number" ? gameDmStorySteps(settings.story)[beat] : undefined;
  const fight = readGameDmFight(metadata?.gameDmFight);
  return { ...settings, ...(now ? { now } : {}), ...(fight?.foes.length ? { fight } : {}) };
}

export interface GameDmTurnParts {
  /** What the player's own character does, before any DM tag. */
  action: string;
  /** The scene the DM wrote, when the message carries one. */
  narration: string | null;
  /** The DM's directions, in order. */
  directions: string[];
}

/** A player message read for its DM parts. A tag starts a part that runs to the next tag or the end. */
export function readGameDmTurn(content: string | null | undefined): GameDmTurnParts {
  const text = content ?? "";
  const parts: GameDmTurnParts = { action: "", narration: null, directions: [] };
  const matches = [...text.matchAll(DM_TAG_LINE)];
  if (!matches.length) {
    parts.action = text.trim();
    return parts;
  }
  parts.action = text.slice(0, matches[0]!.index).trim();
  matches.forEach((match, index) => {
    const start = match.index! + match[0].length;
    const end = index + 1 < matches.length ? matches[index + 1]!.index! : text.length;
    const body = text.slice(start, end).trim();
    if (!body) return;
    if (match[1]!.toLowerCase() === "narration")
      parts.narration = parts.narration ? `${parts.narration}\n\n${body}` : body;
    else parts.directions.push(body);
  });
  return parts;
}

/** Whether a player message carries any DM part. */
export function hasGameDmTag(content: string | null | undefined): boolean {
  DM_TAG_LINE.lastIndex = 0;
  const found = DM_TAG_LINE.test(content ?? "");
  DM_TAG_LINE.lastIndex = 0;
  return found;
}

/** The message a DM turn is sent as: the player's action (if any), the scene, then the directions. */
export function writeGameDmTurn(parts: Partial<GameDmTurnParts>): string {
  const out: string[] = [];
  if (parts.action?.trim()) out.push(parts.action.trim());
  if (parts.narration?.trim()) out.push(`${GAME_DM_NARRATION_TAG} ${parts.narration.trim()}`);
  for (const direction of parts.directions ?? [])
    // A tag inside a direction would split it on reading, and the words after it would turn into public narration.
    if (direction.trim()) out.push(`${GAME_DM_DIRECTION_TAG} ${neutralizeGameDmTags(direction.trim())}`);
  return out.join("\n\n");
}

/**
 * Asides in double parentheses, `((like this))`, are notes to the Game Master inside a DM's text. Read
 * out of `text`, they come back as directions and the text without them.
 */
/**
 * The ((notes)) in a text, in order, each with where it starts and ends. Counted with depth: a "((" inside a note
 * opens a deeper one, so "((outer ((inner)) tail))" is one note. A "((" never closed runs to the end of the
 * message: a forgotten "))" must not put a secret into the story.
 */
export function findGameDmAsides(text: string): Array<{ start: number; end: number; inner: string }> {
  const found: Array<{ start: number; end: number; inner: string }> = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length - 1; i++) {
    const pair = text.slice(i, i + 2);
    if (pair === "((") {
      if (depth === 0) start = i;
      depth++;
      i++;
    } else if (pair === "))" && depth > 0) {
      depth--;
      i++;
      if (depth === 0) found.push({ start, end: i + 1, inner: text.slice(start + 2, i - 1) });
    }
  }
  if (depth > 0) found.push({ start, end: text.length, inner: text.slice(start + 2) });
  return found;
}

export function splitGameDmAsides(text: string): { text: string; asides: string[] } {
  const asides: string[] = [];
  let rest = "";
  let at = 0;
  for (const note of findGameDmAsides(text)) {
    rest += text.slice(at, note.start);
    at = note.end;
    if (note.inner.trim()) asides.push(note.inner.trim());
  }
  rest += text.slice(at);
  return {
    // Trailing spaces go line by line: a regex over the whole text runs slow on long runs of spaces.
    text: rest
      .split("\n")
      .map((line) => line.trimEnd())
      .join("\n")
      .replace(/\n{3,}/gu, "\n\n")
      .trim(),
    asides,
  };
}

/** Text from someone who is not the DM, with any DM tag made plain words, so it can never direct the Game Master. */
export function neutralizeGameDmTags(text: string): string {
  // Anywhere in the text, however it is spaced, and with invisible characters taken out first: a model may read a
  // tag a line-start check would miss.
  return text
    .replace(/[\u200B-\u200D\u2060\uFEFF]/gu, "")
    .replace(/\[\s*DM\s+(direction|narration)\s*\]\s*/giu, (_match, kind: string) => `(DM ${kind.toLowerCase()}) `);
}

/** A player message as the other players see it: only the action. The DM's scene reaches them as the Game Master's
 *  staged reply, and DM directions are the DM's secret. */
export function gameDmPublicText(content: string): string {
  const { action } = readGameDmTurn(content);
  // In a DM's message any ((note)) is the DM's too, even one left in the action.
  return hasGameDmTag(content) ? splitGameDmAsides(action).text : action;
}

/**
 * What the DM said since the Game Master last replied, from a chat's messages in order. Only messages `fromDm`
 * accepts count (in a room, the host's); in a solo game every player message is the DM's.
 */
export function collectGameDmTurn<M extends { role: string; content: string }>(
  messages: readonly M[],
  fromDm: (message: M) => boolean = () => true,
): { narration: string | null; directions: string[] } {
  const directions: string[] = [];
  const scenes: string[] = [];
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]!;
    if (message.role === "assistant") break;
    if (message.role !== "user" || !fromDm(message)) continue;
    const parts = readGameDmTurn(message.content);
    if (parts.narration) scenes.unshift(parts.narration);
    directions.unshift(...parts.directions);
  }
  return { narration: scenes.length ? scenes.join("\n\n") : null, directions };
}

/**
 * A DM move: one thing the DM tells the Game Master to make happen, picked from the DM tools instead of
 * written out. It becomes a secret direction ((like this)) in the DM's message, so the Game Master runs it
 * with the commands it already has (checks, fights, items, sheets, scenes) and the DM can still edit it.
 */
export const GAME_DM_MOVE_KINDS = [
  "check",
  "fight",
  "give",
  "take",
  "heal",
  "hurt",
  "reward",
  "scene",
  "npc",
  "end",
] as const;
export type GameDmMoveKind = (typeof GAME_DM_MOVE_KINDS)[number];

/** A move's fields, all plain text the DM typed or picked. Unused fields stay empty. */
export interface GameDmMove {
  kind: GameDmMoveKind;
  /** Who it is for: a party member's name, "party", or empty for the player or the whole party. */
  who?: string;
  /** The skill of a check, the item given or taken, the person brought in, the foes of a fight, a reward. */
  what?: string;
  /** A check's DC, an item count, an amount of healing or harm. */
  amount?: string;
  /** A place for a scene change, a note on a person brought in, a reason to end the session. */
  detail?: string;
  /** A check the players don't see rolled: only what it leads to shows. */
  hidden?: boolean;
}

const clean = (value: string | undefined) =>
  (value ?? "")
    .replace(/[()\n\r]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The direction a move gives the Game Master, or "" when it lacks what it needs. */
export function writeGameDmMove(move: GameDmMove): string {
  const what = clean(move.what);
  const amount = clean(move.amount);
  const detail = clean(move.detail);
  const rawWho = clean(move.who);
  const party = !rawWho || rawWho.toLowerCase() === "party";
  const who = party ? "the party" : rawWho;
  const Who = party ? "The party" : rawWho;
  const count = amount && amount !== "1" ? `${amount} × ` : "";
  switch (move.kind) {
    case "check":
      if (!what) return "";
      if (move.hidden)
        return `Make a hidden ${what} check${amount ? ` (DC ${amount})` : ""} for ${who} now, as a passive check: weigh their ${what} against it without rolling, and write no check tag. Never mention it; only let the result shape what happens or what they notice.`;
      return `Call for a ${what} check${amount ? ` (DC ${amount})` : ""} from ${who} now, and let the Engine roll it. Tell what follows from the result.`;
    case "fight":
      return `Start a fight now${what ? ` against: ${what}` : ""}. Set it up from this scene.`;
    case "give":
      if (!what) return "";
      return `${Who} ${party ? "get" : "gets"} ${count}${what}. Add it to ${party ? "the party's bags" : "their bag"}.`;
    case "take":
      if (!what) return "";
      return `${Who} ${party ? "lose" : "loses"} ${count}${what}. Remove it from ${party ? "the party's bags" : "their bag"}.`;
    case "heal":
      return `${Who} ${party ? "are" : "is"} healed${amount ? ` by ${amount}` : ""}. Write it on the sheet.`;
    case "hurt":
      return `${Who} ${party ? "take" : "takes"} ${amount ? `${amount} ` : ""}harm${what ? ` from ${what}` : ""}. Write it on the sheet.`;
    case "reward":
      if (!what) return "";
      return `Reward ${who}: ${what}. Write it on the sheet or into the bags.`;
    case "scene":
      if (!what && !detail) return "";
      return `Move the scene${what ? ` to ${what}` : ""}${detail ? ` (${detail})` : ""}. Change the background, music and weather to fit.`;
    case "npc":
      if (!what) return "";
      return `Bring ${what} into the scene now${detail ? `: ${detail}` : ""}.`;
    case "end":
      return `End the session here${detail ? ` (${detail})` : ""}, at a good place to pause.`;
  }
}

/** The DM's message with a move's direction added as a secret note ((like this)) on its own line. */
export function appendGameDmMove(text: string, move: GameDmMove): string {
  const direction = writeGameDmMove(move);
  if (!direction) return text;
  const head = text.trimEnd();
  return head ? `${head}\n((${direction}))` : `((${direction}))`;
}
