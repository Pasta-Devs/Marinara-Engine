// Choose Your Action on Marinara's own rules (MRPG): the numbers and lists. Stances are for everyone, with stats improving
// the odds; talk is offered on any turn, with the half-health rule deciding; a bribed foe pays half its XP and no loot.

import type { MarinaraStatusId } from "../marinara-combat.js";
import type { MarinaraDamageType, MarinaraStat } from "../marinara-classes.js";

/** Everybody can dodge and brace, and stats improve the odds (Scouts dodge best, Guards brace best). */
export const CYA_MRPG_STANCE = {
  /** Evasion added: a base, plus a share of Speed and Luck together, up to a most. Paid in stamina when picked. */
  dodge: { base: 10, share: 1 / 3, most: 25, stamina: 2, footingShare: 0.5 },
  /** Damage taken off: a base, plus one point for every `per` of Defense (Resistance against spells), up to a most.
   *  Every attack lands on one who braces. */
  brace: { base: 0.15, per: 2, step: 0.01, most: 0.35 },
} as const;

/** A check: d20 plus the stat's modifier against a DC from the foe's level (8 + level / 3). */
export const CYA_MRPG_CHECK = { dcBase: 8, dcPerLevels: 3, modMin: -1, modMax: 5 } as const;

/** The modifier an MRPG stat adds to a check (the same table skill checks use: -1 for 0-2, then a fifth past 3, up to +5). */
export function cyaMrpgCheckModifier(stat: number): number {
  return Math.max(CYA_MRPG_CHECK.modMin, Math.min(CYA_MRPG_CHECK.modMax, Math.floor((Math.max(0, stat) - 3) / 5)));
}

export const cyaMrpgDc = (level: number) =>
  CYA_MRPG_CHECK.dcBase + Math.floor(Math.max(1, level) / CYA_MRPG_CHECK.dcPerLevels);

/** Which stat a check of the design reads, by the skill-check table's names. */
export const CYA_MRPG_CHECK_STAT: Record<string, MarinaraStat> = {
  intimidation: "strength",
  athletics: "strength",
  persuasion: "luck",
  insight: "resistance",
  religion: "resistance",
  perception: "skill",
  investigation: "skill",
  survival: "skill",
  "sleight-of-hand": "skill",
  "animal-handling": "skill",
  acrobatics: "speed",
  stealth: "speed",
  arcana: "magic",
};

/** Talk on any turn; most foes only give in below half health, some listen sooner. */
export const CYA_MRPG_TALK = {
  /** A demand for surrender makes the foe test its nerve at once, this much harder. */
  demandMorale: -2,
  /** Below this share of its health a foe may yield (Classic's rule). */
  yieldBelow: 0.5,
  /** A bribe: coin per foe level, by tier. Bosses and fanatics never take one. */
  bribePerLevel: { minion: 5, standard: 10, elite: 20 } as Record<string, number>,
  /** What a bribed foe is worth (half XP, no loot). */
  bribedXp: 0.5,
} as const;

/** How each family answers what is aimed at it, when the Engine plays it. */
export type CyaMrpgAnswer = "steady" | "dodge" | "brace";

/** What an opening does, in Classic's own effects. */
export type CyaMrpgEffect =
  | { do: "status"; status: MarinaraStatusId; turns: number; power?: number }
  | { do: "mod"; stat: MarinaraStat | "damage" | "damage-taken"; pct: number; turns: number }
  /** Damage of a type: a share of the target's most HP, or power that grows with the user's level. */
  | { do: "damage"; type: MarinaraDamageType; pctMaxHp?: number; power?: number; area?: "one" | "front" | "all" }
  /** The blow that found the spot lands again. */
  | { do: "echo" }
  /** Its next action is lost. */
  | { do: "skip" }
  /** Out of the fight without loot or XP (fed and gone). */
  | { do: "leave" }
  /** It can't use these abilities or skills for some turns (99: the fight). `kind` blocks every skill of that kind. */
  | { do: "block"; ids?: string[]; kind?: "heal"; turns: number }
  /** Its affinities to these types become this for some turns (`none` takes them away). */
  | { do: "affinity"; types: MarinaraDamageType[]; to: "weak" | "none"; turns: number }
  /** Moves to a row for some turns (a grounded flier). */
  | { do: "row"; row: "front" | "back"; turns: number }
  /** It must fight the one who did this (a fair duel). */
  | { do: "taunt"; turns: number }
  /** Takes off the buffs one of its abilities gave it (Harden). */
  | { do: "strip"; source: string }
  /** Every foe tests its nerve now. */
  | { do: "morale" }
  /** A share of its coin spills where it stood, kept even if it flees. */
  | { do: "spill"; share: number }
  /** A treasure foe stays a turn longer. */
  | { do: "linger" };

export interface CyaMrpgWeakSpot {
  label: string;
  text: string;
  /** The hit has to be of one of these types. */
  needs?: MarinaraDamageType[];
  /** Only while it readies a blow. */
  whileCharging?: boolean;
  effects: CyaMrpgEffect[];
}

/** A family's answer, weak spot and talk. */
export interface CyaMrpgFamily {
  answer: CyaMrpgAnswer;
  weak?: CyaMrpgWeakSpot;
  /** Listens before half health, for a parley or a bribe. */
  listens?: boolean;
  /** Takes a bribe more readily: added to the check. */
  bribeBonus?: number;
  demandBonus?: number;
}

const block = (turns: number, ...ids: string[]): CyaMrpgEffect => ({ do: "block", ids, turns });
const FIGHT = 99;

export const CYA_MRPG_FAMILIES: Record<string, CyaMrpgFamily> = {
  gnawer: { answer: "dodge" },
  hound: {
    answer: "dodge",
    weak: {
      label: "Hamstring",
      text: "Slower for 2 turns and can't pounce.",
      effects: [{ do: "mod", stat: "speed", pct: -0.3, turns: 2 }, block(2, "pounce")],
    },
  },
  tusker: {
    answer: "brace",
    weak: {
      label: "Flank",
      text: "While it lowers its head to charge, a blow at its flank lands twice.",
      whileCharging: true,
      effects: [{ do: "echo" }],
    },
  },
  "great-beast": {
    answer: "brace",
    weak: { label: "Old wound", text: "It can't regenerate for 2 turns.", effects: [block(2, "regenerate")] },
  },
  raptor: {
    answer: "dodge",
    weak: {
      label: "Wing",
      text: "Grounded in the front row for 2 turns, no dives.",
      effects: [{ do: "row", row: "front", turns: 2 }, block(2, "dive", "gust")],
    },
  },
  stinger: {
    answer: "dodge",
    weak: {
      label: "Venom sac",
      text: "No more venom this fight, and the sac bursts for 15% of its health.",
      effects: [block(FIGHT, "venom-fang", "web", "spore-cloud"), { do: "damage", type: "pierce", pctMaxHp: 0.15 }],
    },
  },
  serpent: {
    answer: "steady",
    weak: { label: "Under the jaw", text: "It can't coil anyone for 2 turns.", effects: [block(2, "constrict")] },
  },
  stalker: {
    answer: "dodge",
    weak: {
      label: "Eyes",
      text: "It hits far less often for 2 turns.",
      effects: [{ do: "mod", stat: "skill", pct: -0.3, turns: 2 }],
    },
  },
  gel: {
    answer: "brace",
    weak: {
      label: "Core",
      text: "Fire and ice hurt it twice over for 2 turns.",
      effects: [{ do: "affinity", types: ["fire", "ice"], to: "weak", turns: 2 }],
    },
  },
  thornling: {
    answer: "steady",
    weak: { label: "Root crown", text: "No more Life Sap this fight.", effects: [block(FIGHT, "life-sap")] },
  },
  bones: {
    answer: "brace",
    weak: {
      label: "Spine",
      text: "A blunt blow there cracks it: Defense down for the fight.",
      needs: ["blunt"],
      effects: [{ do: "mod", stat: "defense", pct: -0.25, turns: FIGHT }],
    },
  },
  gorger: {
    answer: "steady",
    demandBonus: 1,
    weak: { label: "Gut", text: "It can't devour for 2 turns.", effects: [block(2, "devour")] },
  },
  shade: { answer: "steady", listens: true },
  "grave-duelist": {
    answer: "brace",
    listens: true,
    weak: {
      label: "Broken oath",
      text: "Called out fairly, it fights only the challenger for 2 turns.",
      effects: [{ do: "taunt", turns: 2 }],
    },
  },
  "cinder-spirit": {
    answer: "steady",
    weak: {
      label: "Heart flame",
      text: "Water or ice there stops its breath for 2 turns.",
      needs: ["water", "ice"],
      effects: [block(2, "fire-breath", "ember")],
    },
  },
  "rime-spirit": {
    answer: "brace",
    weak: {
      label: "Cracks",
      text: "Blunt blows hurt it more for 2 turns.",
      effects: [{ do: "affinity", types: ["blunt"], to: "weak", turns: 2 }],
    },
  },
  "storm-spirit": {
    answer: "dodge",
    weak: {
      label: "Ground it",
      text: "An earth blow stops its breath for 2 turns.",
      needs: ["earth"],
      effects: [block(2, "storm-breath", "spark")],
    },
  },
  "grove-spirit": {
    answer: "steady",
    weak: {
      label: "Heartwood",
      text: "Fire there stops it regrowing for 2 turns.",
      needs: ["fire"],
      effects: [block(2, "regenerate")],
    },
  },
  "clay-spirit": {
    answer: "brace",
    weak: {
      label: "Seams",
      text: "Wood or metal splits it: its Harden is gone.",
      needs: ["wood", "metal"],
      effects: [{ do: "strip", source: "harden" }],
    },
  },
  "tide-spirit": {
    answer: "steady",
    weak: {
      label: "Its pool",
      text: "An earth blow stops its undertow for 2 turns.",
      needs: ["earth"],
      effects: [block(2, "undertow", "tidal-wave")],
    },
  },
  "edge-spirit": {
    answer: "dodge",
    weak: {
      label: "Rust",
      text: "Water there: blades and arrows bite it normally for 2 turns.",
      needs: ["water"],
      effects: [{ do: "affinity", types: ["slash", "pierce"], to: "none", turns: 2 }],
    },
  },
  "gale-spirit": {
    answer: "dodge",
    weak: {
      label: "Eye of the wind",
      text: "Metal there stills it for 2 turns.",
      needs: ["metal"],
      effects: [block(2, "fair-wind", "cyclone")],
    },
  },
  fiend: { answer: "steady", listens: true, bribeBonus: 2 },
  drake: {
    answer: "brace",
    weak: {
      label: "Soft belly",
      text: "Its Defense is down for 2 turns.",
      effects: [{ do: "mod", stat: "defense", pct: -0.3, turns: 2 }],
    },
  },
  lout: {
    answer: "brace",
    demandBonus: 1,
    weak: {
      label: "Knees",
      text: "Slower for 2 turns.",
      effects: [{ do: "mod", stat: "speed", pct: -0.3, turns: 2 }],
    },
  },
  "night-courtier": {
    answer: "dodge",
    listens: true,
    weak: {
      label: "Sunlight",
      text: "Light there stops its Siphon for 2 turns.",
      needs: ["light", "fire"],
      effects: [block(2, "siphon")],
    },
  },
  cutpurse: { answer: "dodge", demandBonus: 2, bribeBonus: 1 },
  sellsword: { answer: "steady", bribeBonus: 2 },
  shieldbearer: {
    answer: "brace",
    weak: {
      label: "Shield arm",
      text: "It can't cover anyone for 2 turns.",
      effects: [block(2, "cover", "draw-fire")],
    },
  },
  shooter: {
    answer: "dodge",
    weak: { label: "Bowstring", text: "No volleys for 2 turns.", effects: [block(2, "volley", "wither")] },
  },
  adept: {
    answer: "steady",
    weak: {
      label: "Focus",
      text: "Its Magic is down for 2 turns.",
      effects: [{ do: "mod", stat: "magic", pct: -0.25, turns: 2 }],
    },
  },
  cultist: {
    answer: "steady",
    weak: {
      label: "Its idol",
      text: "Broken, the cultist loses Siphon for the fight.",
      effects: [block(FIGHT, "siphon")],
    },
  },
  "field-medic": {
    answer: "dodge",
    demandBonus: 2,
    weak: { label: "Kit", text: "No healing for 2 turns.", effects: [{ do: "block", kind: "heal", turns: 2 }] },
  },
  captain: {
    answer: "steady",
    listens: true,
    weak: { label: "Standard", text: "Every foe tests its nerve now.", effects: [{ do: "morale" }] },
  },
  brawler: {
    answer: "dodge",
    listens: true,
    weak: {
      label: "Guard down",
      text: "Called out fairly, it fights only the challenger for 2 turns.",
      effects: [{ do: "taunt", turns: 2 }],
    },
  },
  warder: { answer: "brace" },
  drone: {
    answer: "dodge",
    weak: {
      label: "Rotor",
      text: "No suppressing fire or target marks for 2 turns.",
      effects: [block(2, "suppressing-fire", "mark-target")],
    },
  },
  turret: {
    answer: "brace",
    weak: { label: "Its arc", text: "No lock-on for 2 turns.", effects: [block(2, "lock-on")] },
  },
  glimmerling: { answer: "dodge" },
  hoardling: {
    answer: "dodge",
    weak: {
      label: "Its sack",
      text: "A quarter of its coin spills, even if it runs.",
      effects: [{ do: "spill", share: 0.25 }],
    },
  },
};

/** An opening every foe of a kind offers. `check` names a check of CYA_MRPG_CHECK_STAT. */
export interface CyaMrpgKindOpening {
  id: string;
  label: string;
  text: string;
  check?: string;
  /** Only elite foes and up from level 8 (hard control's gate). */
  hardControl?: boolean;
  /** Needs fire to hand: a place opening of fire, or a user who can deal it. */
  needsFire?: boolean;
  /** Spends a ration of the party's. */
  ration?: boolean;
  /** Only on foes of these temperaments or roles. */
  temperament?: string;
  role?: string;
  effects: CyaMrpgEffect[];
  /** What it does instead on an instinct foe below half health. */
  hurtEffects?: CyaMrpgEffect[];
}

export const CYA_MRPG_KIND_OPENINGS: Record<string, CyaMrpgKindOpening[]> = {
  beast: [
    {
      id: "scare",
      label: "Fire or noise",
      text: "Scare it: a hurt beast runs, any other loses its next action.",
      check: "intimidation",
      effects: [{ do: "skip" }],
      hurtEffects: [{ do: "leave" }],
    },
    {
      id: "food",
      label: "Throw food",
      text: "A hungry beast leaves the fight to eat. No loot, no XP.",
      ration: true,
      temperament: "hungry",
      effects: [{ do: "leave" }],
    },
  ],
  vermin: [
    {
      id: "smoke",
      label: "Smoke or flame",
      text: "Fire over the whole swarm.",
      needsFire: true,
      role: "swarm",
      effects: [{ do: "damage", type: "fire", power: 6, area: "all" }],
    },
    {
      id: "food",
      label: "Throw food",
      text: "A hungry one leaves the fight to eat. No loot, no XP.",
      ration: true,
      temperament: "hungry",
      effects: [{ do: "leave" }],
    },
  ],
  plant: [
    {
      id: "roots",
      label: "Cut the roots",
      text: "No snares or spores for 2 turns.",
      check: "athletics",
      effects: [{ do: "block", ids: ["web", "root-snare", "spore-cloud", "bramble"], turns: 2 }],
    },
  ],
  spirit: [
    {
      id: "anchor",
      label: "Find its anchor",
      text: "Broken, it stops regrowing and steel bites it.",
      check: "investigation",
      effects: [
        { do: "block", ids: ["regenerate"], turns: FIGHT },
        { do: "affinity", types: ["slash", "pierce", "blunt"], to: "none", turns: FIGHT },
      ],
    },
  ],
  giant: [
    {
      id: "trip",
      label: "Trip it",
      text: "Down for a turn.",
      check: "acrobatics",
      hardControl: true,
      effects: [{ do: "skip" }],
    },
  ],
  humanoid: [
    {
      id: "disarm",
      label: "Disarm",
      text: "Its weapon is gone for 2 turns.",
      check: "sleight-of-hand",
      effects: [{ do: "mod", stat: "strength", pct: -0.35, turns: 2 }],
    },
  ],
  construct: [
    {
      id: "rune",
      label: "The command rune",
      text: "It stops for a turn.",
      check: "arcana",
      hardControl: true,
      effects: [{ do: "skip" }],
    },
  ],
  machine: [
    {
      id: "power",
      label: "Power line",
      text: "Lightning and water hurt it more for the fight.",
      check: "investigation",
      effects: [{ do: "affinity", types: ["lightning", "water"], to: "weak", turns: FIGHT }],
    },
  ],
};

/** A treasure foe's opening, on whatever kind it is. */
export const CYA_MRPG_CORNER: CyaMrpgKindOpening = {
  id: "corner",
  label: "Corner it",
  text: "It can't bolt for another turn.",
  check: "athletics",
  effects: [{ do: "linger" }],
};

/** What the nine kinds of place opening do on Marinara's rules. */
export const CYA_MRPG_PLACE = {
  drop: { check: "athletics", power: 10, perLevel: 3, frontShare: 0.6 },
  fire: { check: "survival", power: 6, perLevel: 2, burnPct: 0.04, burnRounds: 3, spreadOn: 4 },
  water: { check: "athletics", turns: 2 },
  choke: { provoking: 2 },
  cover: { rangedEvade: 15 },
  height: { check: "acrobatics", pct: 0.3, turns: 2 },
  dark: { check: "stealth" },
  footing: { speedPct: -0.2 },
  crowd: {},
} as const;
