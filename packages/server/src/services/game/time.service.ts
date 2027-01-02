// Game: Time Progression Service
//
// Deterministic time advancement based on player
// actions. No LLM needed — server ticks the clock.

export interface GameTime {
  /** In-game day number (starting from 1) */
  day: number;
  /** Hour (0–23) */
  hour: number;
  /** Minute (0–59) */
  minute: number;
}

export type TimeOfDay = "dawn" | "morning" | "afternoon" | "evening" | "night" | "midnight";

const TIME_OF_DAY_HOURS: Record<TimeOfDay, number> = {
  dawn: 6,
  morning: 8,
  afternoon: 14,
  evening: 18,
  night: 21,
  midnight: 0,
};

/** Minutes advanced per action type. */
const ACTION_DURATIONS: Record<string, number> = {
  dialogue: 15,
  explore: 30,
  combat_round: 5,
  combat_end: 15,
  rest_short: 60,
  rest_long: 480,
  travel: 120,
  craft: 45,
  shop: 20,
  investigate: 25,
  default: 15,
};

export function advanceTime(current: GameTime, action: string): GameTime {
  const minutes = ACTION_DURATIONS[action] ?? ACTION_DURATIONS.default!;
  return addMinutes(current, minutes);
}

/** How long a Game Master's turn takes in the story, by the kind it names in `[time: took="..."]`. The Engine moves
 *  the clock, never the model, so a long talk passes time even when the narration never says so. */
export const GAME_TURN_SPANS = Object.freeze({
  moment: 5,
  talk: 15,
  shop: 20,
  search: 25,
  explore: 30,
  craft: 45,
  rest: 60,
  travel: 120,
  sleep: 480,
} as const);
export type GameTurnSpan = keyof typeof GAME_TURN_SPANS;

const TURN_TIME_TAG = /\[time:([^[\]]*)\]/giu;
const TOOK = /\btook\s*=\s*["']?([a-z_ ]+)/iu;

/** The minutes one Game Master reply takes: the longest kind its `[time:]` tags name, or a talk's when it names none. */
export function gameTurnMinutes(reply: string): number {
  let minutes = 0;
  for (const [, body] of reply.matchAll(TURN_TIME_TAG)) {
    const kind = TOOK.exec(body ?? "")?.[1]
      ?.trim()
      .toLowerCase()
      .replace(/\s+/gu, "_");
    const span = kind && Object.hasOwn(GAME_TURN_SPANS, kind) ? GAME_TURN_SPANS[kind as GameTurnSpan] : 0;
    minutes = Math.max(minutes, span);
  }
  return minutes || GAME_TURN_SPANS.talk;
}

/** The clock as minutes since day 0, for how long passed between two times. */
export function gameTimeMinutes(time: GameTime): number {
  return time.day * 24 * 60 + time.hour * 60 + time.minute;
}

export function addMinutes(current: GameTime, minutes: number): GameTime {
  let totalMinutes = current.day * 24 * 60 + current.hour * 60 + current.minute + minutes;

  const day = Math.floor(totalMinutes / (24 * 60));
  totalMinutes -= day * 24 * 60;
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;

  return { day: Math.max(1, day), hour, minute };
}

export function getTimeOfDay(hour: number): TimeOfDay {
  if (hour >= 5 && hour < 7) return "dawn";
  if (hour >= 7 && hour < 12) return "morning";
  if (hour >= 12 && hour < 17) return "afternoon";
  if (hour >= 17 && hour < 20) return "evening";
  if (hour >= 20) return "night";
  return "midnight";
}

/** Apply a scene analyzer time-of-day label without inventing a day skip on repeated labels. */
export function setTimeOfDay(current: GameTime, label: TimeOfDay, opts: { turnMinutes?: number } = {}): GameTime {
  // A label read from a reply whose turn already put its minutes on the clock is read from the time before that
  // turn. The clock moves only to that label's next start within 12 hours, and only when the turn has not passed it
  // yet. A label for a time already behind the clock leaves it where it is.
  if (opts.turnMinutes && opts.turnMinutes > 0) {
    const from = addMinutes(current, -opts.turnMinutes);
    const next = setTimeOfDay(from, label);
    const ahead = gameTimeMinutes(next) - gameTimeMinutes(from);
    return gameTimeMinutes(next) > gameTimeMinutes(current) && ahead < 12 * 60 ? next : current;
  }
  const currentLabel = getTimeOfDay(current.hour);
  if (label === currentLabel) return current;

  const targetHour = TIME_OF_DAY_HOURS[label];
  const targetDay = targetHour <= current.hour ? current.day + 1 : current.day;
  return { ...current, day: targetDay, hour: targetHour, minute: 0 };
}

/** Format time as a human-readable string for narration injection. */
export function formatGameTime(time: GameTime): string {
  const tod = getTimeOfDay(time.hour);
  const hourStr = time.hour.toString().padStart(2, "0");
  const minStr = time.minute.toString().padStart(2, "0");
  return `Day ${time.day}, ${hourStr}:${minStr} (${tod})`;
}

/** Create the initial game time (Day 1, morning). */
export function createInitialTime(): GameTime {
  return { day: 1, hour: 8, minute: 0 };
}

/** The clock a tracker's time reads ("10:00", "2:30 PM", "Day 3, 21:40 (evening)"), or null when it names no hour. */
export function gameTimeFromLabel(label: string | null | undefined): GameTime | null {
  const match = /(?:\bday\s*(\d+)\D+?)?\b(\d{1,2}):(\d{2})\b(?:\s*([ap])\.?\s*m\b\.?)?/iu.exec(label ?? "");
  if (!match) return null;
  let hour = Number(match[2]);
  const minute = Number(match[3]);
  const meridiem = match[4]?.toLowerCase();
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    // 12 AM is midnight and 12 PM noon
    hour = (hour % 12) + (meridiem === "p" ? 12 : 0);
  }
  if (hour > 23 || minute > 59) return null;
  return { day: match[1] ? Math.max(1, Number(match[1])) : 1, hour, minute };
}

/** A game's clock as minutes from its start, as the story counts time in a place (Capability API 1.362);
 *  undefined when the game keeps no clock. */
export function gameClockMinutes(time: unknown): number | undefined {
  const { day, hour, minute } = (time ?? {}) as Partial<Record<keyof GameTime, unknown>>;
  if (typeof day !== "number" || !Number.isFinite(day)) return undefined;
  const at = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
  return Math.max(0, Math.round(day * 24 * 60 + at(hour) * 60 + at(minute)));
}

export function isTimeOfDayLabel(action: string): action is TimeOfDay {
  return ["dawn", "morning", "afternoon", "evening", "night", "midnight"].includes(action);
}
