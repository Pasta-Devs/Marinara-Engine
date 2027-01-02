// Choose Your Action (CYA): a fight the Engine runs without a board. A fighter picks an action, whoever it is aimed at
// may answer, the dice are thrown and the rules say what came of it. This folder knows no rules: a provider brings
// them (Marinara's own, or a tabletop ruleset's), and everything here is JSON, so a fight is saved as it stands.

export type CyaSide = "party" | "foe";
/** Who decides for a fighter. */
export type CyaRunBy = "player" | "auto";
/** Why somebody is no longer in the fight. */
export type CyaOut = "down" | "dying" | "dead" | "fled" | "yielded" | "conceded" | "tamed" | "bribed" | "left" | "gone";
export type CyaOutcomeKind = "won" | "lost" | "fled" | "conceded" | "talked" | "ended";

/** One number of a fighter the screen shows: health, stress boxes, a resource. */
export interface CyaMeter {
  id: string;
  label: string;
  value: number;
  max: number;
  shape: "bar" | "boxes" | "number";
  /** Which boxes are marked, where that is not simply the first ones. */
  filled?: boolean[];
  /** `good` counts what is left (health); `bad` counts what was suffered (stress, Ruin). */
  tone: "good" | "bad" | "plain";
}

export interface CyaUnit {
  id: string;
  name: string;
  side: CyaSide;
  run: CyaRunBy;
  /** The party card it plays, or the bestiary creature it is. */
  card?: string;
  creature?: string;
  /** What somebody without a card looks like, in a few words. */
  looks?: string;
  /** Somebody of the story who fights at the party's side without a sheet: they act by themselves, and with everybody
   *  of the party out of it the fight is over, whether they still stand or not. */
  helper?: true;
  /** Taken out in a fight that was lost, and alive: nobody of the party is lost for good by it. */
  spared?: true;
  /** Out of the fight, and why. */
  out?: CyaOut;
  meters: CyaMeter[];
  /** Conditions, wounds and what else is on them, in the rules' words. */
  marks: string[];
  /** What waits on their next roll, and what it comes from: "−1d + 1 Dark", "Closes in". */
  leans?: { by: string; from: string; /** On every roll until their next turn. */ turn?: true }[];
  /** Somebody has hold of them: a foe loses its next turn, one of the party can only act against who holds them. */
  held?: { id: string; with: string };
  /** Where they stand: a zone's id, "front" or "back". Absent where the rules ask nothing of it. */
  at?: string;
  /** The provider's own notes on them. Never sent to the screen. */
  data?: Record<string, unknown>;
}

/** Kinds of openings a place gives, the same for every provider; each says what one does in its own numbers. */
export const CYA_PLACE_OPENINGS = [
  "drop",
  "fire",
  "water",
  "choke",
  "cover",
  "height",
  "dark",
  "footing",
  "crowd",
] as const;
export type CyaPlaceOpeningKind = (typeof CYA_PLACE_OPENINGS)[number];

/** Something that can be acted on beyond the sheets: a foe's weak spot, the chandelier, oil on the floor. */
export interface CyaOpening {
  id: string;
  /** One of the place's kinds, or the provider's own. */
  kind: string;
  label: string;
  text?: string;
  /** The fighter it is on. Absent for one of the place, which anybody may use. */
  on?: string;
  /** Not seen yet: the screen leaves it out. */
  hidden?: boolean;
  /** Times it can still be used. Absent while it lasts. */
  uses?: number;
  /** Uses that cost nothing, by who holds them (Fate's free invokes). */
  free?: Partial<Record<CyaSide, number>>;
  /** Whoever made it. */
  by?: string;
  /** Gone at the end of this round. */
  until?: number;
  at?: string;
  data?: Record<string, unknown>;
}

export interface CyaZone {
  id: string;
  label: string;
  /** Zones one move away. Absent: every other one. */
  next?: string[];
}

/** Dice as they fell, for the card on the screen and the Game Master's recap. */
export interface CyaRoll {
  who: string;
  label: string;
  /** "1d100", "4dF". */
  dice: string;
  faces: number[];
  total: number;
  /** What it was read against, where that is one number. */
  against?: number;
  /** The rules' name for the result ("Hard success"). */
  result?: string;
  /** The roll made it, but a better result was needed (a shot from far away). */
  short?: boolean;
  good?: boolean;
  /** How many of the faces, at the end, are dark dice. */
  dark?: number;
  /** What was bought or added, in words. */
  note?: string;
  /** Where its extra or missing dice come from: the Engine's own reason (`game.cya.why.<code>`) or the rules' name. */
  why?: CyaRollWhy[];
}

export interface CyaRollWhy {
  code?: "near" | "crowded" | "crossfire" | "volley" | "size";
  label?: string;
  dice: number;
}

export interface CyaLogEntry {
  id: number;
  round: number;
  actor?: string;
  target?: string;
  /** A line of the app's own (`game.cya.log.<code>`) filled with `values`; `text` instead says it in the rules' or
   *  the player's words. */
  code?: string;
  values?: Record<string, string | number>;
  text?: string;
  rolls?: CyaRoll[];
  tone?: "good" | "bad" | "plain";
}

/** A question the fight waits on: how the target answers, what is spent after a roll, how harm is taken. */
export interface CyaAsking {
  id: number;
  unit: string;
  kind: "answer" | "spend" | "harm" | "telegraph" | "choice";
  /** As a log line: a code of the app's own with values, or words. */
  code?: string;
  values?: Record<string, string | number>;
  text?: string;
  rolls?: CyaRoll[];
  options: CyaOption[];
  /** What the provider needs to go on from here. Never sent to the screen. */
  memo?: Record<string, unknown>;
}

export interface CyaOption {
  id: string;
  label: string;
  text?: string;
  /** What it costs and how likely it is, in words the rules use. "worst:2d6" is two dice, of which the lower counts. */
  cost?: string;
  chance?: string;
  /** What it makes of the chance of what it is added to. */
  makes?: string;
  /** Why it cannot be picked now. */
  off?: string;
  /** What is added to an action counts only against these of its targets. */
  only?: string[];
  /** Whoever picks it may say it in their own words: how they leave, what the wound is. */
  words?: "optional";
}

/** Something a fighter may do on their turn. */
export interface CyaAction extends Omit<CyaOption, "words"> {
  /** What the menu puts it under. */
  group: "attack" | "act" | "opening" | "talk" | "item" | "leave";
  uses: "main" | "bonus" | "free";
  /** Whom it may be aimed at, and how many of them. Absent: nobody is picked. */
  targets?: {
    ids: string[];
    min: number;
    max: number;
    /** Those of them it reaches only after a step to where they are, which is made with it. */
    walk?: string[];
    /** How likely it is against one of them, where that is not the action's own `chance`: in the same words. */
    chance?: Record<string, string>;
    /** The chance to hit each of them, in percent, and what a hit does, where the rules know both beforehand. */
    odds?: Record<string, { hit: number; damage: number }>;
  };
  /** Things to add to it: a risked die, a stance, a push. */
  extras?: CyaOption[];
  /** The player says it in their own words: an aspect's name, a stunt. */
  words?: "optional" | "required";
  /** The least and the most health it takes where it hits. */
  damage?: [number, number];
}

export interface CyaTurn {
  unit: string;
  main: number;
  bonus: number;
  data?: Record<string, unknown>;
}

export interface CyaOutcome {
  kind: CyaOutcomeKind;
  text?: string;
}

export interface CyaState {
  v: 1;
  id: string;
  provider: string;
  seed: number;
  /** Numbers drawn from the seed so far. */
  drawn: number;
  revision: number;
  round: number;
  /** Who acts in which order this round, and how far it has come. */
  order: string[];
  next: number;
  /** Turns out of order, taken before the round goes on. */
  extra: string[];
  turn: CyaTurn | null;
  asking: CyaAsking | null;
  units: CyaUnit[];
  openings: CyaOpening[];
  zones: CyaZone[];
  /** Where it happens and what it is about, in the story's words. */
  scene: string;
  log: CyaLogEntry[];
  outcome: CyaOutcome | null;
  data?: Record<string, unknown>;
}

export type CyaCommand =
  | {
      type: "act";
      unit: string;
      action: string;
      targets?: string[];
      extras?: string[];
      words?: string;
    }
  | { type: "answer"; asking: number; option: string; words?: string }
  /** The turn ends with what is left of it. */
  | { type: "pass"; unit: string }
  /** Hands a member of the party to the player or to themselves. */
  | { type: "run"; unit: string; run: CyaRunBy };

export type CyaPick = Omit<Extract<CyaCommand, { type: "act" }>, "type" | "unit">;

/** What a provider works with: the fight, its dice, and a log to write in. */
export interface CyaContext {
  state: CyaState;
  /** One die, 1 to its sides, from the fight's own seed. */
  roll(sides: number): number;
  log(entry: Omit<CyaLogEntry, "id" | "round">): void;
  /** Stops for an answer. `answer` is then called with the option that was picked. */
  ask(asking: Omit<CyaAsking, "id">): void;
  unit(id: string): CyaUnit | undefined;
}

/**
 * The rules of one fight. Everything it needs to remember goes in the state (`unit.data`, `asking.memo`, `state.data`),
 * since the fight is saved between any two calls and a provider is made anew for each.
 */
export interface CyaProvider {
  id: string;
  /** Who acts in which order, at the start of every round. Those who are out may be named; they are passed over. */
  order(ctx: CyaContext): string[];
  /** At the start of somebody's turn: what goes off, and how much they may do. Null passes the turn. */
  begin?(ctx: CyaContext, unit: CyaUnit): { main?: number; bonus?: number; data?: Record<string, unknown> } | null;
  end?(ctx: CyaContext, unit: CyaUnit): void;
  /** At the end of a round, once everybody has acted. */
  round?(ctx: CyaContext): void;
  /** What a fighter may do now. The turn's own budget is applied by the caller. */
  actions(ctx: CyaContext, unit: CyaUnit): CyaAction[];
  /** Whether everything that was picked can be paid for together. Without it, it can. */
  covers?(ctx: CyaContext, unit: CyaUnit, action: CyaAction, pick: CyaPick): boolean;
  /** What somebody not run by the player does, or null to end the turn. */
  choose(ctx: CyaContext, unit: CyaUnit, actions: CyaAction[]): CyaPick | null;
  /** Plays an action that `actions` offered. May ask. */
  act(ctx: CyaContext, unit: CyaUnit, action: CyaAction, pick: CyaPick): void;
  /** Goes on with the option picked. May ask again. */
  answer(ctx: CyaContext, asking: CyaAsking, option: CyaOption, words?: string): void;
  /** Whether an option that was offered can still be paid for. Without it, it can. */
  payable?(ctx: CyaContext, asking: CyaAsking, option: CyaOption): boolean;
  /** What somebody not run by the player answers. */
  decide(ctx: CyaContext, asking: CyaAsking, options: CyaOption[]): string;
  /** Whether the fight is over. Asked after every step; without it, a side with nobody left ends it. */
  over?(ctx: CyaContext): CyaOutcome | null;
}
