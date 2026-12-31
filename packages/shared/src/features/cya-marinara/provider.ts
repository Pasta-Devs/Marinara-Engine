// Choose Your Action on Marinara's own rules (MRPG). A fighter fights with the same numbers as in Turn-Based and
// Tactical: every strike, skill, status, cost and cooldown is Classic's own (marinara-combat.ts), played on Classic's
// timeline. CYA adds stances, openings (weak spots, things a kind of foe offers, the place) and talk on top.
// Everything lives in the CYA state as JSON: the fighters in `state.data.marinara`, each unit's notes in `unit.data`.

import type { CombatAiHints, CombatTactics } from "../combat-ai.js";
import type { GameDifficulty } from "../combat-conditions.js";
import { chooseMarinaraAction } from "../marinara-ai.js";
import { marinaraEnemyFamily } from "../marinara-bestiary.js";
import type { MarinaraDamageType, MarinaraStat } from "../marinara-classes.js";
import {
  MARINARA_STATUSES,
  marinaraBombMagic,
  type MarinaraConsumableEffect,
  type MarinaraTier,
} from "../marinara-items.js";
import {
  MARINARA_SKILL_EFFECTS,
  beginMarinaraTurn,
  marinaraBasicAttack,
  marinaraHitNumbers,
  marinaraBlowTypes,
  marinaraCanChannel,
  marinaraChannelChoices,
  marinaraChannelElement,
  marinaraChargeIsArea,
  marinaraCoat,
  marinaraGrantBonus,
  marinaraHealFactor,
  marinaraPassiveHooks,
  marinaraDefend,
  marinaraEffectiveStat,
  marinaraFoeKindKey,
  marinaraRowOf,
  marinaraTargetsFor,
  marinaraUsable,
  performMarinaraOption,
  releaseMarinaraCharge,
  startMarinaraClock,
  type MarinaraEffect,
  type MarinaraEvent,
  type MarinaraFightContext,
  type MarinaraFighter,
  type MarinaraStatusId,
  type MarinaraOption,
} from "../marinara-combat.js";
import { createCyaState, cyaExtraTurn, cyaIn, cyaTakeOut, cyaUseOpening } from "../cya-combat/engine.js";
import type {
  CyaAction,
  CyaAsking,
  CyaContext,
  CyaOpening,
  CyaOption,
  CyaOutcome,
  CyaPick,
  CyaProvider,
  CyaRoll,
  CyaState,
  CyaUnit,
} from "../cya-combat/types.js";
import {
  CYA_MRPG_CHECK_STAT,
  CYA_MRPG_CORNER,
  CYA_MRPG_FAMILIES,
  CYA_MRPG_KIND_OPENINGS,
  CYA_MRPG_PLACE,
  CYA_MRPG_STANCE,
  CYA_MRPG_TALK,
  cyaMrpgCheckModifier,
  cyaMrpgDc,
  type CyaMrpgEffect,
  type CyaMrpgKindOpening,
} from "./numbers.js";

export const CYA_MARINARA_PROVIDER = "marinara";

type Ranking = Parameters<NonNullable<NonNullable<Parameters<typeof chooseMarinaraAction>[5]>["explain"]>>[0];
/** Told how the Engine weighed each pick it makes (the Debug reasons log). ponytail: one listener for the process, set
 *  by whoever runs fights (the server's session or the lab); a listener per fight if two ever need different ones. */
let explainPicks: ((state: CyaState, unitId: string, ranking: Ranking) => void) | null = null;
export function setCyaMarinaraExplain(listener: typeof explainPicks): void {
  explainPicks = listener;
}

/** The profile the Engine's combat AI reads for a fighter it plays. */
export interface CyaMarinaraProfile {
  id: string;
  name?: string;
  hp: number;
  maxHp: number;
  attack: number;
  defense: number;
  speed: number;
  level: number;
  tactics: CombatTactics;
  aiHints?: CombatAiHints;
  boss?: boolean;
}

interface Morale {
  score: number;
  checked: string[];
  leader?: boolean;
  runsOnly?: boolean;
}

interface UnitNotes {
  profile?: CyaMarinaraProfile;
  morale?: Morale;
  /** Listens to a parley or a bribe before half health (the GM marked it, or its family does). */
  listens?: boolean;
  /** What it is worth now, as a share of its XP, and whether it pays loot. */
  reward?: { xp: number; loot: boolean };
  skip?: boolean;
  /** The round it last had a turn in. */
  acted?: number;
  /** The round a hard-control opening last stopped it. */
  stopped?: number;
}

interface Temp {
  unit: string;
  until: number;
  affinity?: { type: MarinaraDamageType; was: string | null };
  row?: "front" | "back";
}

/** Something out of the bags that one use of spends. */
export interface CyaMarinaraItem {
  id: string;
  name: string;
  /** How many there were as the fight began, the ones used since included. */
  count: number;
  /** A bomb's strength follows its tier. */
  tier?: MarinaraTier;
  effect: MarinaraConsumableEffect;
}

export interface CyaMarinaraSpent {
  coin: number;
  rations: number;
  /** How many of each item were used, by its id. */
  items?: Record<string, number>;
}

interface MarinaraNotes {
  fighters: MarinaraFighter[];
  difficulty: GameDifficulty;
  coin: number;
  rations: number;
  /** Absent in a fight begun before items could be used in one. */
  items?: CyaMarinaraItem[];
  spent: CyaMarinaraSpent;
  /** Foe kinds whose weak spot the party knows, carried between fights. */
  known: string[];
  spilled: Record<string, number>;
  temp: Temp[];
  ended?: { kind: CyaOutcome["kind"]; text: string };
  /** The party's word on foes who yielded. */
  spare?: "asked" | "spared" | "finished";
  /** The burning ground of a fire opening. */
  burning?: { side: "party" | "enemy"; until: number };
  /** The end of the stretch of Classic's timeline the round covers. */
  roundEnd: number;
  /** Place openings a foe has used, by foe. */
  foeUsed: string[];
}

export interface CyaMarinaraFightInput {
  id: string;
  seed: number;
  scene?: string;
  fighters: MarinaraFighter[];
  /** Who of the party the player runs (the rest the Engine plays by their orders). */
  playerRuns: string[];
  /** The AI profile of each fighter the Engine may play: every foe, and companions that can be handed to it. */
  profiles: Record<string, CyaMarinaraProfile>;
  difficulty?: GameDifficulty;
  /** Openings of the place (`CYA_PLACE_OPENINGS` kinds), made from the map. */
  place?: CyaOpening[];
  coin?: number;
  rations?: number;
  /** What of the bags can be used in a fight. */
  items?: CyaMarinaraItem[];
  /** Foe kinds whose weak spot the party learned in earlier fights (`marinaraFoeKindKey`). */
  known?: string[];
  /** Foes the Game Master marked as willing to talk sooner. */
  listens?: string[];
}

const mr = (state: CyaState) => state.data!.marinara as MarinaraNotes;
const notes = (unit: CyaUnit) => (unit.data ??= {}) as UnitNotes;
const fighterOf = (state: CyaState, id: string) => mr(state).fighters.find((one) => one.id === id);
/** Those still in it: whoever threw down their arms or was tamed is out of the fight, whatever health they have left. */
const living = (all: readonly MarinaraFighter[]) => all.filter((one) => one.hp > 0 && !one.yielded && !one.tamedBy);
/** Everybody a move may touch: Turn-Based lets a foe who gave up be struck down, and here that is asked at the end. */
const within = (actor: MarinaraFighter, all: MarinaraFighter[]) =>
  all.filter((one) => one.side === actor.side || (!one.yielded && !one.tamedBy));
const familyOf = (fighter: MarinaraFighter) => (fighter.familyId ? marinaraEnemyFamily(fighter.familyId) : undefined);
const nameOf = (state: CyaState, id: string | undefined) =>
  (id && state.units.find((unit) => unit.id === id)?.name) || "someone";

function fightContext(ctx: CyaContext): MarinaraFightContext {
  return { random: () => (ctx.roll(1_000_000) - 1) / 1_000_000, events: [] };
}

// Building a fight

/** A CYA fight on Marinara's rules, from Classic fighters the server made as it makes them for Turn-Based. */
export function createCyaMarinaraFight(input: CyaMarinaraFightInput): CyaState {
  const fighters = structuredClone(input.fighters);
  const listens = new Set(input.listens ?? []);
  const known = [...new Set(input.known ?? [])];
  const units: CyaUnit[] = fighters.map((fighter) => {
    const family = familyOf(fighter);
    const profile = input.profiles[fighter.id];
    const data: UnitNotes = {
      ...(profile ? { profile: structuredClone(profile) } : {}),
      ...(listens.has(fighter.id) || (family && CYA_MRPG_FAMILIES[family.id]?.listens) ? { listens: true } : {}),
      ...(fighter.side === "enemy" ? { reward: { xp: 1, loot: true } } : {}),
    };
    const morale = profile && fighter.side === "enemy" ? moraleOf(fighter, profile) : undefined;
    if (morale) data.morale = morale;
    return {
      id: fighter.id,
      name: fighter.name,
      side: fighter.side === "party" ? "party" : "foe",
      run: fighter.side === "party" && input.playerRuns.includes(fighter.id) ? "player" : "auto",
      ...(fighter.side === "enemy" && fighter.familyId ? { creature: fighter.familyId } : {}),
      meters: [],
      marks: [],
      at: fighter.row,
      data: data as Record<string, unknown>,
    };
  });
  const openings: CyaOpening[] = [...(input.place ?? []).map((one) => structuredClone(one))];
  for (const fighter of fighters) if (fighter.side === "enemy") openings.push(...foeOpenings(fighter, known));
  const state = createCyaState({
    id: input.id,
    provider: CYA_MARINARA_PROVIDER,
    seed: input.seed,
    ...(input.scene ? { scene: input.scene } : {}),
    units,
    zones: [
      { id: "front", label: "Front row" },
      { id: "back", label: "Back row" },
    ],
    openings,
    data: {
      marinara: {
        fighters,
        difficulty: input.difficulty ?? "normal",
        coin: Math.max(0, Math.floor(input.coin ?? 0)),
        rations: Math.max(0, Math.floor(input.rations ?? 0)),
        items: structuredClone(input.items ?? []),
        spent: { coin: 0, rations: 0, items: {} },
        known,
        spilled: {},
        temp: [],
        roundEnd: 0,
        foeUsed: [],
      } satisfies MarinaraNotes,
    },
  });
  // Classic's own first turns: faster fighters sooner, a Vanguard first.
  let n = 0;
  startMarinaraClock(fighters, () => {
    const t = Math.sin(input.seed * 9301 + ++n * 49297) * 233280;
    return t - Math.floor(t);
  });
  // Somebody alone is not struck down before they could do anything: they act first, once.
  const alone = fighters.filter((one) => one.side === "party");
  if (alone.length === 1) alone[0]!.next = Math.min(...fighters.map((one) => one.next)) - 1e-3;
  for (const unit of state.units) sync(state, unit);
  return state;
}

/** A foe's nerve, as Classic reads it (combat-director moraleScore). */
function moraleOf(fighter: MarinaraFighter, profile: CyaMarinaraProfile): Morale | undefined {
  const tactics = profile.tactics;
  if (profile.boss || fighter.windfall || tactics.mind === "mindless" || tactics.adjective === "fanatical")
    return undefined;
  const kind = familyOf(fighter)?.kind ?? "humanoid";
  const leader = !!profile.aiHints?.leader || familyOf(fighter)?.role === "leader";
  const score =
    profile.aiHints?.morale ??
    Math.max(
      2,
      Math.min(
        12,
        (tactics.mind === "instinct" || tactics.mind === "cunning" ? 7 : tactics.mind === "genius" ? 9 : 8) +
          (tactics.adjective === "cowardly"
            ? -3
            : tactics.adjective === "cautious"
              ? -1
              : tactics.adjective === "reckless" || tactics.adjective === "disciplined"
                ? 2
                : tactics.adjective === "protective"
                  ? 1
                  : 0) +
          (leader ? 1 : 0),
      ),
    );
  return {
    score,
    checked: [],
    ...(leader ? { leader } : {}),
    ...(kind === "dragon" || kind === "fiend" || tactics.mind === "instinct" ? { runsOnly: true } : {}),
  };
}

/** The openings on one foe: its weak spot (hidden until read, unless the party knows its kind) and its kind's. */
function foeOpenings(fighter: MarinaraFighter, known: readonly string[]): CyaOpening[] {
  const family = familyOf(fighter);
  if (!family) return [];
  const out: CyaOpening[] = [];
  const weak = CYA_MRPG_FAMILIES[family.id]?.weak;
  if (weak)
    out.push({
      id: `weak:${fighter.id}`,
      kind: "weak-spot",
      label: weak.label,
      text: weak.text,
      on: fighter.id,
      ...(known.includes(marinaraFoeKindKey(fighter)) ? {} : { hidden: true }),
      data: { family: family.id },
    });
  const kinds = [...(CYA_MRPG_KIND_OPENINGS[family.kind] ?? []), ...(fighter.windfall ? [CYA_MRPG_CORNER] : [])];
  for (const opening of kinds) {
    if (opening.temperament && !family.temperaments.includes(opening.temperament as never)) continue;
    if (opening.role && family.role !== opening.role) continue;
    if (opening.hardControl && !(fighter.tier === "elite" || fighter.tier === "boss")) continue;
    if (opening.hardControl && fighter.level < 8) continue;
    out.push({
      id: `${opening.id}:${fighter.id}`,
      kind: opening.id,
      label: opening.label,
      text: opening.text,
      on: fighter.id,
      uses: 1,
      data: { kind: family.kind },
    });
  }
  return out;
}

// Mirroring the fighters on the units

function sync(state: CyaState, unit: CyaUnit): void {
  const fighter = fighterOf(state, unit.id);
  if (!fighter) return;
  unit.meters = [
    {
      id: "hp",
      label: "HP",
      value: Math.max(0, Math.round(fighter.hp)),
      max: fighter.maxHp,
      shape: "bar",
      tone: "good",
    },
    ...(fighter.maxMp > 0
      ? [
          {
            id: "mp",
            label: "MP",
            value: Math.round(fighter.mp),
            max: fighter.maxMp,
            shape: "bar" as const,
            tone: "plain" as const,
          },
        ]
      : []),
    ...(fighter.maxStamina > 0
      ? [
          {
            id: "stamina",
            label: "Stamina",
            value: Math.round(fighter.stamina),
            max: fighter.maxStamina,
            shape: "bar" as const,
            tone: "plain" as const,
          },
        ]
      : []),
  ];
  if (fighter.hp <= 0) unit.marks = [];
  else
    unit.marks = [
      ...fighter.statuses.map((status) => `${status.status} (${status.turns})`),
      ...fighter.mods.filter((mod) => mod.turns < 50).map(modText),
      ...(fighter.cyaStance
        ? [
            fighter.cyaStance.stance === "dodge"
              ? "Dodging"
              : fighter.cyaStance.stance === "brace"
                ? "Bracing"
                : "Covered",
          ]
        : []),
      ...(fighter.charging ? ["Readying a blow"] : []),
      ...(fighter.defending ? ["Defending"] : []),
    ];
  if (unit.out) unit.marks = [];
  unit.at = marinaraRowOf(fighter, mr(state).fighters);
  if (unit.out === "down" && fighter.hp > 0) delete unit.out;
}

function syncAll(ctx: CyaContext): void {
  const { state } = ctx;
  for (const unit of state.units) {
    const fighter = fighterOf(state, unit.id);
    // A stance held against a readied blow ends with the blow: lost to a stun, or its striker out of the fight.
    const held = fighter?.cyaStance?.held;
    if (fighter && held && (!fighterOf(state, held)?.charging || !living([fighterOf(state, held)!]).length)) {
      const { rangedEvade } = fighter.cyaStance!;
      if (rangedEvade) fighter.cyaStance = { stance: "cover", rangedEvade };
      else delete fighter.cyaStance;
    }
    sync(state, unit);
    if (fighter && fighter.hp <= 0 && !unit.out) cyaTakeOut(ctx, unit, "down");
    else if (fighter?.tamedBy && !unit.out) cyaTakeOut(ctx, unit, "tamed");
  }
}

// The log

/** What somebody a status took hold of is; the ids name the status itself. */
const STATUS_TOLD: Record<MarinaraStatusId, string> = {
  sleep: "asleep",
  stun: "stunned",
  poison: "poisoned",
  wither: "withering",
  bleed: "bleeding",
  burn: "burning",
  freeze: "frozen",
  shock: "shocked",
  entangle: "entangled",
  crumble: "crumbling",
  soak: "soaked",
  rend: "torn open",
  windswept: "windswept",
  sear: "seared",
  wound: "wounded",
  confuse: "confused",
  doom: "doomed",
  slow: "slowed",
  regen: "regenerating",
};

/** Changes that say something as a percentage; the others are a skill's own business. */
const TOLD_MODS = new Set(["strength", "skill", "magic", "defense", "resistance", "speed", "luck", "damage"]);

function modText(mod: { stat: string; pct: number }): string {
  return `${mod.stat.replace(/-/g, " ")} ${mod.pct > 0 ? "+" : ""}${Math.round(mod.pct * 100)}%`;
}

/** What a skill just changed on somebody, for its line in the log. */
function changed(fighter: MarinaraFighter | undefined, skillId: string | undefined): string {
  const mods = (fighter?.mods ?? []).filter(
    (mod) => mod.source === skillId && (TOLD_MODS.has(mod.stat) || mod.stat === "damage-taken"),
  );
  return mods.length ? `: ${mods.map(modText).join(", ")}` : "";
}

function rollOf(state: CyaState, event: MarinaraEvent, label: string): CyaRoll | undefined {
  if (event.chance === undefined || event.roll === undefined) return undefined;
  const face = event.roll + 1;
  return {
    who: nameOf(state, event.actorId),
    label,
    dice: "1d100",
    faces: [face],
    total: face,
    against: event.chance,
    good: face <= event.chance,
    note: `hits at ${event.chance} or less`,
  };
}

function logEvents(ctx: CyaContext, events: MarinaraEvent[]): void {
  const { state } = ctx;
  for (const [index, event] of events.entries()) {
    // One skill on several people is one line.
    const same = (other: MarinaraEvent | undefined) =>
      (event.kind === "buff" || event.kind === "debuff") &&
      other?.kind === event.kind &&
      other.actorId === event.actorId &&
      other.skillId === event.skillId;
    if (same(events[index - 1])) continue;
    const onto = [event.targetId];
    while (same(events[index + onto.length])) onto.push(events[index + onto.length]!.targetId);
    const a = nameOf(state, event.actorId);
    const t = nameOf(state, event.targetId);
    const what = event.skillId ? skillLabel(event.skillId) : "";
    const values = { actor: a, target: t, skill: what, amount: event.amount ?? 0, status: event.status ?? "" };
    const line = (code: string, text: string, tone?: "good" | "bad" | "plain", label?: string) => {
      const roll = label ? rollOf(state, event, label) : undefined;
      ctx.log({
        actor: event.actorId,
        ...(event.targetId ? { target: event.targetId } : {}),
        code: `marinara.${code}`,
        values,
        text,
        ...(roll ? { rolls: [roll] } : {}),
        ...(tone ? { tone } : {}),
      });
    };
    const by = what ? ` with ${what}` : "";
    switch (event.kind) {
      case "hit":
        line(
          "hit",
          `${a} hits ${t}${by} for ${event.amount ?? 0}${event.crit ? ", a critical hit" : ""}${event.affinity ? ` (${event.affinity})` : ""}.`,
          undefined,
          "Attack",
        );
        break;
      case "miss":
      case "evade":
        line("miss", `${a} misses ${t}${by}.`, undefined, "Attack");
        break;
      case "heal":
        line(
          "heal",
          event.actorId === event.targetId
            ? `${a} recovers ${event.amount ?? 0} HP.`
            : `${a} heals ${t} for ${event.amount ?? 0}.`,
        );
        break;
      case "status":
        line("status", `${t} is ${STATUS_TOLD[event.status as MarinaraStatusId] ?? event.status}.`);
        break;
      case "resist":
        line("resist", `${t} shrugs off ${event.status ?? what}.`);
        break;
      case "tick":
        // The one it eats at (or mends) is the actor here.
        line(
          "tick",
          (event.amount ?? 0) < 0
            ? `${a} recovers ${-event.amount!} HP.`
            : `${a} takes ${event.amount ?? 0} from ${event.status}.`,
        );
        break;
      case "down":
        // (said as they are taken out of the fight)
        break;
      case "revive":
        line("revive", `${a} brings ${t} back.`, "good");
        break;
      case "charge":
        line("charge", `${a} readies ${what || "a blow"} at ${t}.`, "bad");
        break;
      case "defend":
        line("defend", `${a} defends.`);
        break;
      case "skip":
        line("skip", `${a} can't act.`);
        break;
      case "counter":
        line("counter", `${a} strikes back at ${t}.`);
        break;
      case "cover":
        line("cover", `${a} covers ${t}.`);
        break;
      case "tame":
        line("tame", `${a} tames ${t}.`, "good");
        break;
      case "steal":
        line("steal", `${a} steals ${event.item ?? `${event.amount ?? 0} coin`} from ${t}.`);
        break;
      case "buff":
      case "debuff":
      case "shield":
      case "cleanse":
      case "taunt":
      case "provoke":
      case "extra-turn":
      case "command":
      case "boss-turn":
        line(
          event.kind,
          `${a} uses ${what || event.kind}${
            onto.some((id) => id && id !== event.actorId)
              ? ` on ${[...new Set(onto)].flatMap((id) => (id ? [nameOf(state, id)] : [])).join(", ")}`
              : ""
          }${changed(event.targetId ? fighterOf(state, event.targetId) : undefined, event.skillId)}.`,
        );
        break;
      default:
        break;
    }
  }
}

function skillLabel(id: string): string {
  const bare = id.replace(/^enemy:/, "");
  return bare
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

// A check

function checkMod(state: CyaState, actor: MarinaraFighter, skill: string, bonus = 0) {
  const stat: MarinaraStat = CYA_MRPG_CHECK_STAT[skill] ?? "skill";
  return { stat, mod: cyaMrpgCheckModifier(marinaraEffectiveStat(actor, stat, mr(state).fighters)) + bonus };
}

/** How often such a check comes off: a 20 always does, a 1 never. `share` is how often it then takes hold. */
function checkOdds(state: CyaState, actor: MarinaraFighter, skill: string, dc: number, bonus = 0, share = 1): string {
  const { mod } = checkMod(state, actor, skill, bonus);
  return `${Math.round(Math.min(95, Math.max(5, (21 + mod - dc) * 5)) * share)}%`;
}

function check(
  ctx: CyaContext,
  actor: MarinaraFighter,
  skill: string,
  dc: number,
  bonus = 0,
): { ok: boolean; roll: CyaRoll } {
  const { stat, mod } = checkMod(ctx.state, actor, skill, bonus);
  const face = ctx.roll(20);
  const total = face + mod;
  const ok = face === 20 || (face !== 1 && total >= dc);
  return {
    ok,
    roll: {
      who: actor.name,
      label: skill.charAt(0).toUpperCase() + skill.slice(1).replace(/-/g, " "),
      dice: "1d20",
      faces: [face],
      total,
      against: dc,
      good: ok,
      note: `${mod >= 0 ? "+" : ""}${mod} ${stat}`,
    },
  };
}

// Stances

export function cyaMrpgDodge(fighter: MarinaraFighter, all: readonly MarinaraFighter[], footing = false): number {
  const { base, share, most, footingShare } = CYA_MRPG_STANCE.dodge;
  const raw = Math.min(
    most,
    Math.round(
      base + (marinaraEffectiveStat(fighter, "speed", all) + marinaraEffectiveStat(fighter, "luck", all)) * share,
    ),
  );
  return footing ? Math.round(raw * footingShare) : raw;
}

export function cyaMrpgBrace(
  fighter: MarinaraFighter,
  all: readonly MarinaraFighter[],
  stat: "defense" | "resistance",
) {
  const { base, per, step, most } = CYA_MRPG_STANCE.brace;
  return Math.min(most, base + Math.floor(marinaraEffectiveStat(fighter, stat, all) / per) * step);
}

function setStance(state: CyaState, fighter: MarinaraFighter, stance: string, held?: string): void {
  const all = mr(state).fighters;
  const footing = state.openings.some((one) => one.kind === "footing");
  if (stance === "dodge")
    fighter.cyaStance = { stance: "dodge", evade: cyaMrpgDodge(fighter, all, footing), ...(held ? { held } : {}) };
  else if (stance === "brace")
    fighter.cyaStance = {
      stance: "brace",
      sure: true,
      taken: -cyaMrpgBrace(fighter, all, "defense"),
      takenMagic: -cyaMrpgBrace(fighter, all, "resistance"),
      ...(held ? { held } : {}),
    };
  else if (!held) delete fighter.cyaStance;
}

/** `spending` is the stamina the action itself takes. */
function stanceExtras(state: CyaState, fighter: MarinaraFighter, spending = 0): CyaOption[] {
  const all = mr(state).fighters;
  const brace = Math.round(cyaMrpgBrace(fighter, all, "defense") * 100);
  return [
    {
      id: "dodge",
      label: "Dodge",
      text: `+${cyaMrpgDodge(
        fighter,
        all,
        state.openings.some((one) => one.kind === "footing"),
      )} evasion until your next turn.`,
      cost: `${CYA_MRPG_STANCE.dodge.stamina} stamina`,
      ...(fighter.stamina < CYA_MRPG_STANCE.dodge.stamina + spending ? { off: "Not enough stamina." } : {}),
    },
    { id: "brace", label: "Brace", text: `Take ${brace}% less until your next turn, but every attack lands.` },
  ];
}

// The turn order: Classic's timeline, a round at a time

function order(ctx: CyaContext): string[] {
  const notesOf = mr(ctx.state);
  const all = notesOf.fighters;
  const alive = living(all).filter((one) => !ctx.unit(one.id)?.out);
  if (!alive.length) return [];
  // A round lasts until everybody has had a turn. Cut at even stretches of the timeline, some had none in it and one
  // round was a single fighter's.
  notesOf.roundEnd = Math.max(...alive.map((one) => one.next)) + 1e-6;
  const due = alive
    .filter((one) => one.next < notesOf.roundEnd)
    .sort((a, b) => a.next - b.next || a.id.localeCompare(b.id));
  return due.map((one) => one.id);
}

/** After a turn: who owes extra actions goes at once, then the rest of the round in timeline order (a fast fighter
 *  can come round twice in one round, as on Classic's timeline). */
function reorder(ctx: CyaContext): void {
  const { state } = ctx;
  const all = mr(state).fighters;
  const owed = living(all)
    .filter((one) => (one.bonusTurns ?? 0) > 0 && !ctx.unit(one.id)?.out)
    .sort((a, b) => (a.bonusAt ?? 0) - (b.bonusAt ?? 0));
  for (const one of owed) if (!state.extra.includes(one.id)) cyaExtraTurn(state, one.id);
  const end = mr(state).roundEnd;
  const rest = living(all)
    .filter((one) => !ctx.unit(one.id)?.out && one.next < end)
    .sort((a, b) => a.next - b.next || a.id.localeCompare(b.id))
    .map((one) => one.id);
  state.order = [...state.order.slice(0, state.next), ...rest];
}

// A turn

function begin(ctx: CyaContext, unit: CyaUnit) {
  const { state } = ctx;
  const all = mr(state).fighters;
  const actor = fighterOf(state, unit.id);
  // Nothing starts while the fight waits on a question (the spare-or-finish one is asked when the fight would end).
  if (!actor || actor.hp <= 0 || state.asking) return null;
  const commanded = (actor.bonusTurns ?? 0) > 0;
  const mineBefore = notes(unit);
  if (!commanded && mineBefore.acted === state.round)
    ctx.log({ actor: unit.id, code: "marinara.again", text: `${unit.name} is fast enough to act again.` });
  mineBefore.acted = state.round;
  // Its own stance ends when its turn comes, unless it is held against a readied blow still to come.
  if (actor.cyaStance && !actor.cyaStance.held) delete actor.cyaStance;
  footing(state);
  const mctx = fightContext(ctx);
  const start = beginMarinaraTurn(actor, all, mctx);
  logEvents(ctx, mctx.events);
  if (start.release) {
    const release = fightContext(ctx);
    releaseMarinaraCharge(actor, start.release, all, release);
    logEvents(ctx, release.events);
    for (const one of all) if (one.cyaStance?.held === actor.id) delete one.cyaStance;
    afterStep(ctx);
    return null;
  }
  syncAll(ctx);
  if (!start.acts || actor.hp <= 0) return null;
  const mine = notes(unit);
  if (mine.skip) {
    delete mine.skip;
    ctx.log({ actor: unit.id, code: "marinara.lost", text: `${unit.name} loses the turn.` });
    return null;
  }
  if (unit.side === "foe" && nerve(ctx, unit, actor)) {
    afterStep(ctx);
    return null;
  }
  return { main: 1, bonus: commanded ? 0 : 1 };
}

function end(ctx: CyaContext, unit: CyaUnit): void {
  const actor = fighterOf(ctx.state, unit.id);
  if (actor) delete actor.commanded;
  reorder(ctx);
}

function round(ctx: CyaContext): void {
  const { state } = ctx;
  const notesOf = mr(state);
  // Effects of openings that last some rounds.
  for (const temp of notesOf.temp.filter((one) => one.until <= state.round)) {
    const fighter = fighterOf(state, temp.unit);
    if (!fighter) continue;
    if (temp.affinity) {
      fighter.affinities = { ...(fighter.affinities ?? {}) };
      if (temp.affinity.was) fighter.affinities[temp.affinity.type] = temp.affinity.was as never;
      else delete fighter.affinities[temp.affinity.type];
    }
    if (temp.row) fighter.row = temp.row;
  }
  notesOf.temp = notesOf.temp.filter((one) => one.until > state.round);
  // Burning ground hurts whoever stands at the front of the side it was set on, and may spread.
  const burning = notesOf.burning;
  if (burning && burning.until > state.round) {
    const { burnPct, spreadOn } = CYA_MRPG_PLACE.fire;
    for (const fighter of living(notesOf.fighters)) {
      if (fighter.side !== burning.side || marinaraRowOf(fighter, notesOf.fighters) !== "front") continue;
      const amount = Math.max(1, Math.round(fighter.maxHp * burnPct));
      fighter.hp = Math.max(0, fighter.hp - amount);
      ctx.log({
        target: fighter.id,
        code: "marinara.burning",
        values: { target: fighter.name, amount },
        text: `${fighter.name} burns for ${amount}.`,
      });
    }
    if (ctx.roll(spreadOn) === 1) {
      burning.side = burning.side === "enemy" ? "party" : "enemy";
      ctx.log({ code: "marinara.spreads", text: "The fire spreads to the other side." });
    }
  } else delete notesOf.burning;
  // A treasure foe bolts with everything once its rounds are up.
  for (const fighter of living(notesOf.fighters)) {
    const unit = ctx.unit(fighter.id);
    if (!fighter.windfall || !unit || unit.out) continue;
    if (state.round >= fighter.windfall.fleeAfterRounds) {
      fighter.hp = 0;
      cyaTakeOut(ctx, unit, "fled");
    }
  }
  afterStep(ctx);
}

function footing(state: CyaState): void {
  if (!state.openings.some((one) => one.kind === "footing")) return;
  for (const fighter of living(mr(state).fighters))
    if (!fighter.mods.some((mod) => mod.source === "cya-footing"))
      fighter.mods.push({ stat: "speed", pct: CYA_MRPG_PLACE.footing.speedPct, turns: 99, source: "cya-footing" });
}

// Morale (Classic's rule: 2d6 against its score when something shakes it; it yields only below half health)

const MORALE_TRIGGERS = ["leader-down", "half-down", "first-fall", "hurt"] as const;

function nerve(ctx: CyaContext, unit: CyaUnit, fighter: MarinaraFighter, forced?: number): boolean {
  const morale = notes(unit).morale;
  if (!morale) return false;
  const { state } = ctx;
  const foes = state.units.filter((one) => one.side === "foe");
  const fallen = foes.filter((one) => one.out && one.id !== unit.id);
  const happened = (trigger: (typeof MORALE_TRIGGERS)[number]) =>
    trigger === "leader-down"
      ? fallen.some((one) => notes(one).morale?.leader || familyOf(fighterOf(state, one.id)!)?.role === "leader")
      : trigger === "half-down"
        ? foes.length > 1 && fallen.length * 2 >= foes.length
        : trigger === "first-fall"
          ? fallen.length > 0
          : fighter.hp < fighter.maxHp / 2;
  const tests =
    forced !== undefined ? ["demand"] : MORALE_TRIGGERS.filter((one) => !morale.checked.includes(one) && happened(one));
  // Cut off from its leader, every foe's nerve is a point weaker.
  const leaderless = fallen.some((one) => notes(one).morale?.leader) ? 1 : 0;
  for (const trigger of tests) {
    const a = ctx.roll(6);
    const b = ctx.roll(6);
    const score = morale.score + (forced ?? 0) - leaderless;
    const holds = a + b <= score;
    const roll: CyaRoll = {
      who: unit.name,
      label: "Nerve",
      dice: "2d6",
      faces: [a, b],
      total: a + b,
      against: score,
      good: holds,
      note: `holds at ${score} or less`,
    };
    const whole = fighter.hp >= fighter.maxHp * CYA_MRPG_TALK.yieldBelow && !notes(unit).listens;
    if (holds || (whole && forced === undefined)) {
      // A broken nerve while still mostly whole waits: the same test comes again once it is hurt.
      if (!holds) continue;
      morale.checked.push(trigger);
      ctx.log({ actor: unit.id, code: "marinara.nerve-holds", text: `${unit.name} keeps their nerve.`, rolls: [roll] });
      continue;
    }
    if (whole) {
      ctx.log({
        actor: unit.id,
        code: "marinara.nerve-wavers",
        text: `${unit.name} wavers but fights on, still mostly unhurt.`,
        rolls: [roll],
      });
      return false;
    }
    morale.checked.push(trigger);
    if (morale.runsOnly) {
      ctx.log({ actor: unit.id, code: "marinara.runs", text: `${unit.name} loses heart.`, rolls: [roll] });
      leave(ctx, unit, fighter, "fled");
    } else {
      ctx.log({
        actor: unit.id,
        code: "marinara.yields",
        text: `${unit.name} loses their nerve.`,
        rolls: [roll],
      });
      fighter.yielded = true;
      cyaTakeOut(ctx, unit, "yielded");
    }
    return true;
  }
  return false;
}

function leave(
  ctx: CyaContext,
  unit: CyaUnit,
  fighter: MarinaraFighter,
  why: "fled" | "left" | "bribed" | "tamed",
): void {
  fighter.hp = 0;
  const mine = notes(unit);
  if (why === "left" || why === "fled") mine.reward = { xp: 0, loot: false };
  if (why === "bribed") mine.reward = { xp: CYA_MRPG_TALK.bribedXp, loot: false };
  cyaTakeOut(ctx, unit, why);
}

/** After anything happens: units mirror the fighters, and the party is asked about foes who yielded once no other foe
 *  fights on. */
function afterStep(ctx: CyaContext): void {
  syncAll(ctx);
  const { state } = ctx;
  const notesOf = mr(state);
  if (notesOf.spare || state.asking) return;
  const yielded = state.units.filter((one) => one.side === "foe" && one.out === "yielded");
  if (!yielded.length || cyaIn(state, "foe").length || !cyaIn(state, "party").length) return;
  const asker = cyaIn(state, "party").find((one) => one.run === "player") ?? cyaIn(state, "party")[0]!;
  notesOf.spare = "asked";
  ctx.ask({
    unit: asker.id,
    kind: "choice",
    code: "marinara.spare",
    text: `${yielded.map((one) => one.name).join(", ")} ${yielded.length > 1 ? "have" : "has"} given up. Spare or finish?`,
    options: [
      { id: "spare", label: "Spare them", text: "They hand over what they carry and go. Full XP and loot." },
      { id: "finish", label: "Finish them", text: "They die where they stand. The same XP and loot." },
    ],
    memo: { spare: true },
  });
}

// What a fighter may do

/** What a blow of this kind does to each of them, shown before it is chosen. */
const oddsOn = (actor: MarinaraFighter, effect: MarinaraEffect, ids: string[], all: readonly MarinaraFighter[]) =>
  Object.fromEntries(
    ids.map((id) => {
      const { hitChance, damage } = marinaraHitNumbers(
        actor,
        all.find((one) => one.id === id)!,
        effect,
        all,
      );
      return [id, { hit: Math.round(hitChance), damage: Math.round(damage) }];
    }),
  );

function optionAction(state: CyaState, actor: MarinaraFighter, option: MarinaraOption): CyaAction {
  const all = mr(state).fighters;
  const effect = option.effect;
  const pool = marinaraTargetsFor(actor, effect, within(actor, all)).map((one) => one.id);
  const single =
    effect.target === "enemy" ||
    effect.target === "ally" ||
    effect.target === "downed-ally" ||
    effect.target === "front-row";
  const crowd = state.openings.some((one) => one.kind === "crowd");
  const area = effect.kind === "damage" && (effect.target === "all-enemies" || effect.target === "front-row");
  const skillText = option.skill?.summary;
  return {
    id: option.id === null ? "strike" : `skill:${option.id}`,
    label: option.id === null ? "Strike" : option.label,
    ...(skillText ? { text: skillText } : {}),
    group: option.id === null || effect.kind === "damage" ? "attack" : "act",
    uses: "main",
    ...(option.cost ? { cost: `${option.cost} ${option.resource === "mp" ? "MP" : "stamina"}` } : {}),
    ...(single
      ? {
          targets: {
            ids: pool,
            min: 1,
            max: 1,
            ...(effect.kind === "damage" && actor.side === "party" ? { odds: oddsOn(actor, effect, pool, all) } : {}),
          },
        }
      : {}),
    extras: stanceExtras(state, actor, option.resource === "mp" ? 0 : option.cost),
    ...(crowd && area ? { off: "Too many bystanders for that here." } : {}),
    ...(single && !pool.length ? { off: "Nobody to aim it at." } : {}),
  };
}

function hasFire(state: CyaState, actor: MarinaraFighter): boolean {
  return (
    state.openings.some((one) => one.kind === "fire") ||
    actor.coating === "fire" ||
    channels(actor, "fire") ||
    marinaraUsable(actor, mr(state).fighters).some((one) => one.effect.type === "fire")
  );
}

function openingAction(state: CyaState, actor: MarinaraFighter, opening: CyaOpening): CyaAction | null {
  const all = mr(state).fighters;
  const target = opening.on ? fighterOf(state, opening.on) : undefined;
  if (opening.on && (!target || target.hp <= 0)) return null;
  const base = {
    id: `open:${opening.id}`,
    label: opening.label,
    ...(opening.text ? { text: opening.text } : {}),
    group: "opening" as const,
  };
  const foes = living(all.filter((one) => one.side !== actor.side)).map((one) => one.id);
  if (opening.kind === "weak-spot") {
    const family = CYA_MRPG_FAMILIES[String(opening.data?.family)]!;
    const weak = family.weak!;
    const basic = marinaraBasicAttack(actor);
    const aimed = { ...basic, hitBonus: (basic.hitBonus ?? 0) - 15 };
    const off =
      weak.whileCharging && !target!.charging
        ? "Only while it readies a blow."
        : weak.needs && !answersNeed(actor, basic, weak.needs)
          ? `Needs a ${weak.needs.join(" or ")} blow.`
          : undefined;
    return {
      ...base,
      label: `Aim at: ${weak.label}`,
      uses: "main",
      chance: "-15 to hit",
      targets: { ids: [target!.id], min: 1, max: 1, odds: oddsOn(actor, aimed, [target!.id], all) },
      extras: stanceExtras(state, actor),
      ...(off ? { off } : {}),
    };
  }
  const kind = kindOpening(opening);
  if (kind) {
    const off =
      kind.ration && mr(state).rations - mr(state).spent.rations <= 0
        ? "No rations to throw."
        : kind.needsFire && !hasFire(state, actor)
          ? "Needs fire to hand."
          : undefined;
    return {
      ...base,
      uses: "main",
      ...(kind.check
        ? {
            chance: `${kind.check.replace(/-/g, " ")} ${checkOdds(state, actor, kind.check, cyaMrpgDc(target!.level), 0, kind.hardControl ? 0.5 : 1)}`,
          }
        : {}),
      targets: { ids: [target!.id], min: 1, max: 1 },
      ...(off ? { off } : {}),
    };
  }
  const says = (text: string) => ({ ...base, text: opening.text ?? text });
  switch (opening.kind) {
    case "drop":
      return {
        ...says("Bring it down on a foe."),
        uses: "main",
        chance: `athletics ${checkOdds(state, actor, "athletics", placeDc(state))}`,
        targets: { ids: foes, min: 1, max: 1 },
      };
    case "fire":
      return {
        ...says(
          `Burns the foes' front row, and that side for ${CYA_MRPG_PLACE.fire.burnRounds} rounds. The fire can spread to yours.`,
        ),
        uses: "main",
        chance: `survival ${checkOdds(state, actor, "survival", placeDc(state))}`,
        ...(hasFire(state, actor) ? {} : { off: "Needs fire to hand." }),
      };
    case "water":
      return {
        ...says(`Drives a foe in: soaked and weak to lightning for ${CYA_MRPG_PLACE.water.turns} turns.`),
        uses: "main",
        chance: `athletics ${checkOdds(state, actor, "athletics", placeDc(state))}`,
        targets: { ids: foes, min: 1, max: 1 },
      };
    case "choke":
      return {
        ...says(`Hold it: foes have to come through you for ${CYA_MRPG_PLACE.choke.provoking} turns.`),
        uses: "main",
        ...(marinaraRowOf(actor, all) !== "front" ? { off: "Only from the front row." } : {}),
      };
    case "cover":
      return {
        ...base,
        uses: "bonus",
        text: `-${CYA_MRPG_PLACE.cover.rangedEvade} to ranged attacks on you until your next turn.`,
      };
    case "height":
      return {
        ...says(`Get up there: +${CYA_MRPG_PLACE.height.pct * 100}% Skill for ${CYA_MRPG_PLACE.height.turns} turns.`),
        uses: "main",
        chance: `acrobatics ${checkOdds(state, actor, "acrobatics", placeDc(state))}`,
      };
    case "dark":
      return {
        ...says("Hide: much harder to hit until you act."),
        uses: "main",
        chance: `stealth ${checkOdds(state, actor, "stealth", placeDc(state))}`,
      };
    default:
      // Footing and crowds work by themselves.
      return null;
  }
}

const channels = (actor: MarinaraFighter, type: MarinaraDamageType) =>
  marinaraCanChannel(actor) && marinaraChannelChoices(actor).includes(type);

/** The type a plain blow of theirs can be struck with that a weak spot asks for, if there is one. */
const answersNeed = (actor: MarinaraFighter, effect: MarinaraEffect, needs: readonly MarinaraDamageType[]) =>
  needs.find((one) => marinaraBlowTypes(actor, effect).includes(one) || actor.coating === one);

function kindOpening(opening: CyaOpening): CyaMrpgKindOpening | undefined {
  if (opening.kind === CYA_MRPG_CORNER.id) return CYA_MRPG_CORNER;
  return CYA_MRPG_KIND_OPENINGS[String(opening.data?.kind)]?.find((one) => one.id === opening.kind);
}

function placeDc(state: CyaState): number {
  const foes = living(mr(state).fighters.filter((one) => one.side === "enemy"));
  return cyaMrpgDc(Math.max(1, ...foes.map((one) => one.level)));
}

function talkActions(state: CyaState, actor: MarinaraFighter): CyaAction[] {
  const foes = cyaIn(state, "foe")
    .map((unit) => ({ unit, fighter: fighterOf(state, unit.id)! }))
    .filter(({ fighter }) => fighter && fighter.hp > 0);
  const thinking = foes.filter(({ unit }) => {
    const mind = notes(unit).profile?.tactics.mind;
    return mind === "cunning" || mind === "tactical" || mind === "genius";
  });
  const unbroken = thinking.filter(({ unit }) => notes(unit).profile?.tactics.adjective !== "fanatical");
  // Nobody mostly unhurt gives up or takes coin, unless the story made them ready to listen.
  const hears = ({ unit, fighter }: (typeof foes)[number]) =>
    fighter.hp < fighter.maxHp * CYA_MRPG_TALK.yieldBelow || !!notes(unit).listens;
  const demandable = unbroken.filter(({ unit }) => notes(unit).morale && !notes(unit).morale!.runsOnly);
  const bribable = unbroken.filter(({ unit, fighter }) => !notes(unit).profile?.boss && fighter.tier !== "boss");
  const out: CyaAction[] = [];
  const odds = (
    of: typeof foes,
    skill: string,
    bonus: (family: (typeof CYA_MRPG_FAMILIES)[string] | undefined) => number | undefined,
  ) =>
    Object.fromEntries(
      of.map(({ unit, fighter }) => [
        unit.id,
        checkOdds(state, actor, skill, cyaMrpgDc(fighter.level), bonus(CYA_MRPG_FAMILIES[fighter.familyId ?? ""]) ?? 0),
      ]),
    );
  if (demandable.length)
    out.push({
      id: "talk:demand",
      label: "Demand surrender",
      text: "An intimidation check: on a success they test their nerve at once, at -2.",
      group: "talk",
      uses: "main",
      targets: {
        ids: demandable.filter(hears).map(({ unit }) => unit.id),
        min: 1,
        max: 1,
        chance: odds(demandable, "intimidation", (family) => family?.demandBonus),
      },
      ...(demandable.some(hears) ? {} : { off: "Not while they are mostly unhurt." }),
      extras: stanceExtras(state, actor),
    });
  const left = mr(state).coin - mr(state).spent.coin;
  if (bribable.length)
    out.push({
      id: "talk:bribe",
      label: "Bribe",
      text: "A persuasion check: they take the coin and go, for half XP and no loot.",
      group: "talk",
      uses: "main",
      targets: {
        ids: bribable.filter((one) => hears(one) && bribePrice(one.fighter) <= left).map(({ unit }) => unit.id),
        min: 1,
        max: 1,
        chance: Object.fromEntries(
          Object.entries(odds(bribable, "persuasion", (family) => family?.bribeBonus)).map(([id, chance]) => {
            const { fighter } = bribable.find((one) => one.unit.id === id)!;
            return [id, `${chance}, ${bribePrice(fighter)} coin`];
          }),
        ),
      },
      cost: `you have ${left} coin`,
      ...(bribable.every(({ fighter }) => bribePrice(fighter) > left)
        ? { off: "Not enough coin." }
        : bribable.some((one) => hears(one) && bribePrice(one.fighter) <= left)
          ? {}
          : { off: bribable.some(hears) ? "Not enough coin." : "Not while they are mostly unhurt." }),
    });
  if (thinking.length)
    out.push({
      id: "talk:parley",
      label: "Parley",
      text: "Persuasion or insight: both sides lower their weapons and the Game Master tells the talk.",
      group: "talk",
      uses: "main",
      targets: { ids: unbroken.map(({ unit }) => unit.id), min: 1, max: 1 },
      ...(unbroken.length ? {} : { off: "Nobody here will talk." }),
    });
  const territorial = foes.filter(({ fighter }) => {
    const family = familyOf(fighter);
    return (
      family && (family.kind === "beast" || family.kind === "vermin") && family.temperaments.includes("territorial")
    );
  });
  if (territorial.length && territorial.length === foes.length)
    out.push({
      id: "talk:back-away",
      label: "Back away",
      text: "An animal handling check: the party leaves it its ground.",
      group: "talk",
      uses: "main",
    });
  return out;
}

// Items out of the bags

const itemLeft = (state: CyaState, item: CyaMarinaraItem) => item.count - (mr(state).spent.items?.[item.id] ?? 0);

/** Item Savant makes what an item does half again as strong. */
const itemShare = (actor: MarinaraFighter, share: number) =>
  Math.min(1, share * (1 + (marinaraPassiveHooks(actor.skills).itemPowerPct ?? 0)));

const itemBuff = (actor: MarinaraFighter, pct: number) => Math.sign(pct) * itemShare(actor, Math.abs(pct));

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** What it does, as its button says it. Null: nothing a fight has a use for. */
function itemText(actor: MarinaraFighter, item: CyaMarinaraItem): string | null {
  const { effect } = item;
  switch (effect.kind) {
    case "heal":
      return effect.target === "party"
        ? `Heals everybody for ${percent(itemShare(actor, effect.pct))} of their HP.`
        : `Heals ${percent(itemShare(actor, effect.pct))} of their HP.`;
    case "mp":
      return `Gives back ${percent(itemShare(actor, effect.pct))} of their MP.`;
    case "stamina":
      return `Gives back ${percent(itemShare(actor, effect.pct))} of their stamina.`;
    case "revive":
      return `Brings somebody who is down back at ${percent(itemShare(actor, effect.pct))} of their HP.`;
    case "cleanse":
      return effect.statuses === "all" ? "Cures every status." : `Takes off: ${effect.statuses.join(", ")}.`;
    case "coat":
      return `Their weapon also strikes with ${effect.rider} for 5 turns.`;
    case "bomb":
      return `Throws ${effect.type} at ${effect.area ? "every foe" : "one foe"}.`;
    case "buff": {
      const by = percent(Math.abs(itemBuff(actor, effect.pct)));
      const does =
        effect.stat === "damage-taken"
          ? `Takes ${by} ${effect.pct > 0 ? "more" : "less"} damage`
          : effect.stat === "hit"
            ? `Hits ${by} ${effect.pct > 0 ? "more" : "less"} often`
            : `Deals ${by} ${effect.pct > 0 ? "more" : "less"} damage`;
      return `${does} for ${effect.turns} turns.`;
    }
    case "shield":
      return `A shield worth ${percent(itemShare(actor, effect.pctOfMax))} of their HP.`;
    default:
      return null;
  }
}

function itemActions(state: CyaState, actor: MarinaraFighter): CyaAction[] {
  const all = mr(state).fighters;
  const mates = living(all.filter((one) => one.side === actor.side));
  const crowd = state.openings.some((one) => one.kind === "crowd");
  return (mr(state).items ?? []).flatMap((item): CyaAction[] => {
    const left = itemLeft(state, item);
    const text = itemText(actor, item);
    if (left <= 0 || !text) return [];
    const { effect } = item;
    const whole = "target" in effect && effect.target === "party";
    // Whom it would do something for.
    const ids =
      effect.kind === "bomb"
        ? living(all.filter((one) => one.side !== actor.side)).map((one) => one.id)
        : effect.kind === "revive"
          ? state.units
              .filter((one) => one.side === "party" && one.out === "down" && fighterOf(state, one.id)!.hp <= 0)
              .map((one) => one.id)
          : mates
              .filter((one) =>
                effect.kind === "heal"
                  ? one.hp < one.maxHp
                  : effect.kind === "mp"
                    ? one.mp < one.maxMp
                    : effect.kind === "stamina"
                      ? one.stamina < one.maxStamina
                      : effect.kind === "cleanse"
                        ? one.statuses.some((each) =>
                            (
                              (effect.statuses === "all" ? MARINARA_STATUSES : effect.statuses) as readonly string[]
                            ).includes(each.status),
                          )
                        : true,
              )
              .map((one) => one.id);
    const everybody = whole || (effect.kind === "bomb" && effect.area);
    return [
      {
        id: `item:${item.id}`,
        label: item.name,
        text,
        cost: `${left} left`,
        group: "item",
        uses: "main",
        ...(everybody ? {} : { targets: { ids, min: 1, max: 1 } }),
        extras: stanceExtras(state, actor),
        ...(!ids.length
          ? { off: effect.kind === "revive" ? "Nobody is down." : "Nobody needs it now." }
          : crowd && everybody && effect.kind === "bomb"
            ? { off: "Too many bystanders for that here." }
            : {}),
      },
    ];
  });
}

function useItem(ctx: CyaContext, actor: MarinaraFighter, id: string, target: MarinaraFighter | undefined): void {
  const { state } = ctx;
  const notesOf = mr(state);
  const item = notesOf.items?.find((one) => one.id === id);
  if (!item || itemLeft(state, item) <= 0) return;
  const { effect } = item;
  const all = notesOf.fighters;
  const spent = (notesOf.spent.items ??= {});
  spent[item.id] = (spent[item.id] ?? 0) + 1;
  const onto =
    "target" in effect && effect.target === "party"
      ? living(all.filter((one) => one.side === actor.side))
      : target
        ? [target]
        : [];
  const did: string[] = [];
  const says = (one: MarinaraFighter, what: string) => did.push(`${one.name} ${what}`);
  for (const one of onto)
    switch (effect.kind) {
      case "heal": {
        const before = one.hp;
        const amount = one.maxHp * itemShare(actor, effect.pct) * marinaraHealFactor(one);
        one.hp = Math.min(one.maxHp, Math.round(before + amount));
        says(one, `recovers ${Math.round(one.hp - before)} HP`);
        break;
      }
      case "mp":
      case "stamina": {
        const most = effect.kind === "mp" ? one.maxMp : one.maxStamina;
        const before = one[effect.kind];
        one[effect.kind] = Math.min(most, before + Math.round(most * itemShare(actor, effect.pct)));
        says(one, `gets ${Math.round(one[effect.kind] - before)} ${effect.kind === "mp" ? "MP" : "stamina"} back`);
        break;
      }
      case "revive":
        if (one.hp > 0) break;
        one.hp = Math.max(1, Math.round(one.maxHp * itemShare(actor, effect.pct)));
        one.statuses = [];
        // They take up their turns from now on, not the ones they lay through.
        one.next = Math.max(one.next, actor.next);
        says(one, `is back up with ${one.hp} HP`);
        break;
      case "cleanse": {
        const cures = (effect.statuses === "all" ? MARINARA_STATUSES : effect.statuses) as readonly string[];
        const cured = one.statuses.map((each) => each.status as string).filter((each) => cures.includes(each));
        one.statuses = one.statuses.filter((each) => !cures.includes(each.status));
        says(one, cured.length ? `is rid of ${cured.join(", ")}` : "has nothing it cures");
        break;
      }
      case "coat":
        marinaraCoat(one, effect.rider, 5);
        says(one, `strikes with ${effect.rider} too`);
        break;
      case "buff":
        one.mods = one.mods.filter((mod) => mod.source !== `item:${effect.stat}`);
        one.mods.push({
          stat: effect.stat,
          pct: itemBuff(actor, effect.pct),
          turns: effect.turns,
          source: `item:${effect.stat}`,
        });
        says(
          one,
          itemText(actor, item)!
            .replace(/^./u, (first) => first.toLowerCase())
            .replace(/\.$/u, ""),
        );
        break;
      case "shield": {
        const amount = Math.round(one.maxHp * itemShare(actor, effect.pctOfMax));
        one.shield = Math.max(one.shield, amount);
        says(one, `has a shield of ${amount}`);
        break;
      }
      default:
        break;
    }
  ctx.log({
    actor: actor.id,
    ...(target ? { target: target.id } : {}),
    code: "marinara.item",
    values: { item: item.name },
    text: `${actor.name} uses ${item.name}${did.length ? `: ${did.join(", ")}` : target ? ` on ${target.name}` : ""}.`,
  });
  if (effect.kind === "bomb") {
    // It runs on nobody's stats: a hand of its own throws it, and nothing the user carries changes it.
    const power = 1 + (marinaraPassiveHooks(actor.skills).itemPowerPct ?? 0);
    const magic = Math.round(marinaraBombMagic(item.tier ?? 1) * power);
    const {
      classId: _class,
      gear: _gear,
      coating: _coat,
      companion: _beast,
      critNext: _crit,
      exposeNext: _expose,
      ...rest
    } = structuredClone(actor);
    const hand: MarinaraFighter = { ...rest, stats: { ...rest.stats, magic }, skills: [], mods: [], statuses: [] };
    const mctx = fightContext(ctx);
    const blow: MarinaraEffect = {
      kind: "damage",
      target: effect.area ? "all-enemies" : "enemy",
      damage: "magic",
      scales: "magic",
      type: effect.type,
      power: Math.round(effect.power * power),
      ranged: true,
      sureHit: true,
    };
    const struck = effect.area ? living(all.filter((one) => one.side !== actor.side)) : target ? [target] : [];
    performMarinaraOption(
      hand,
      { id: null, label: item.name, skill: null, effect: blow, cost: 0 },
      struck,
      within(actor, all),
      mctx,
    );
    logEvents(ctx, mctx.events);
  }
  // Double Dose: the first item of a turn gives another action.
  if (marinaraPassiveHooks(actor.skills).freeItem && !actor.freeItemUsed && !actor.commanded) {
    actor.freeItemUsed = true;
    marinaraGrantBonus(actor, all);
    ctx.log({ actor: actor.id, code: "marinara.again", text: `${actor.name} can act again (Double Dose).` });
  }
}

export function bribePrice(fighter: MarinaraFighter): number {
  return Math.max(1, Math.round(fighter.level * (CYA_MRPG_TALK.bribePerLevel[fighter.tier ?? "standard"] ?? 10)));
}

function actions(ctx: CyaContext, unit: CyaUnit): CyaAction[] {
  const { state } = ctx;
  const actor = fighterOf(state, unit.id);
  if (!actor || actor.hp <= 0) return [];
  const all = mr(state).fighters;
  const out: CyaAction[] = marinaraUsable(actor, all).map((option) => optionAction(state, actor, option));
  out.push({
    id: "defend",
    label: "Defend",
    text: "Half damage until your next turn, some stamina back.",
    group: "act",
    uses: "main",
  });
  // With nobody else at the front, the back row is the front: a step either way changes nothing.
  if (living(all).some((one) => one !== actor && one.side === actor.side && one.row === "front"))
    out.push({
      id: actor.row === "front" ? "move:back" : "move:front",
      label: actor.row === "front" ? "Fall back" : "Step up",
      text: actor.row === "front" ? "To the back row." : "To the front row.",
      group: "act",
      uses: "bonus",
    });
  const hidden = state.openings.filter((one) => one.hidden && one.on && fighterOf(state, one.on)?.hp);
  if (actor.side === "party" && hidden.length)
    out.push({
      id: "read",
      label: "Read the foe",
      text: "A perception check to find a weak spot.",
      group: "opening",
      uses: "bonus",
      targets: {
        ids: [...new Set(hidden.map((one) => one.on!))],
        min: 1,
        max: 1,
        ...(actor.skills.some((one) => one.id === "read-the-signs")
          ? {}
          : {
              chance: Object.fromEntries(
                hidden.map((one) => [
                  one.on!,
                  checkOdds(state, actor, "perception", cyaMrpgDc(fighterOf(state, one.on!)!.level)),
                ]),
              ),
            }),
      },
    });
  if (actor.side === "party") {
    for (const opening of state.openings.filter((one) => !one.hidden)) {
      const action = openingAction(state, actor, opening);
      if (action) out.push(action);
    }
    out.push(...itemActions(state, actor), ...talkActions(state, actor));
    out.push({
      id: "flee",
      label: "Flee",
      text: "The whole party leaves the fight. No rewards.",
      group: "leave",
      uses: "main",
    });
  } else {
    // A foe that thinks may use what the place gives, once a fight.
    for (const opening of state.openings.filter(
      (one) => !one.hidden && !one.on && (one.kind === "drop" || one.kind === "fire"),
    )) {
      const action = openingAction(state, actor, opening);
      if (action && !mr(state).foeUsed.includes(actor.id)) out.push(action);
    }
  }
  return out;
}

// Playing an action

function act(ctx: CyaContext, unit: CyaUnit, action: CyaAction, pick: CyaPick): void {
  const { state } = ctx;
  const actor = fighterOf(state, unit.id)!;
  const all = mr(state).fighters;
  const stance = pick.extras?.find((one) => one === "dodge" || one === "brace");
  if (stance) {
    if (stance === "dodge") actor.stamina = Math.max(0, actor.stamina - CYA_MRPG_STANCE.dodge.stamina);
    // (said by its mark on the card, not by a line before every blow)
    setStance(state, actor, stance);
  }
  const target = pick.targets?.[0] ? fighterOf(state, pick.targets[0]) : undefined;
  const id = action.id;
  if (id === "strike" || id.startsWith("skill:")) {
    const optionId = id === "strike" ? null : id.slice("skill:".length);
    const option = marinaraUsable(actor, all).find((one) => one.id === optionId);
    if (!option) return;
    const mctx = fightContext(ctx);
    const there = within(actor, all);
    const aimed = target ? [target] : marinaraTargetsFor(actor, option.effect, there).slice(0, 1);
    performMarinaraOption(actor, option, aimed, there, mctx);
    logEvents(ctx, mctx.events);
    telegraph(ctx, actor);
  } else if (id === "defend") {
    const mctx = fightContext(ctx);
    marinaraDefend(actor, mctx);
    logEvents(ctx, mctx.events);
  } else if (id === "move:back" || id === "move:front") {
    actor.row = id === "move:back" ? "back" : "front";
    ctx.log({
      actor: unit.id,
      code: "marinara.move",
      text: `${unit.name} ${actor.row === "back" ? "falls back" : "steps up"}.`,
    });
  } else if (id === "read" && target) {
    readFoe(ctx, actor, target);
  } else if (id === "flee") {
    ctx.log({ actor: unit.id, code: "marinara.flee", text: "The party flees." });
    for (const one of cyaIn(state, "party")) cyaTakeOut(ctx, one, "fled");
  } else if (id.startsWith("talk:")) {
    talk(ctx, actor, id.slice(5), target);
  } else if (id.startsWith("open:")) {
    useOpening(ctx, actor, id.slice(5), target);
  } else if (id.startsWith("item:")) {
    useItem(ctx, actor, id.slice(5), target);
  }
  afterStep(ctx);
}

/** A foe that starts readying a blow at somebody the player runs: they may answer it before it lands. */
function telegraph(ctx: CyaContext, actor: MarinaraFighter): void {
  const charge = actor.charging;
  if (!charge || actor.side !== "enemy") return;
  const { state } = ctx;
  const aimed = marinaraChargeIsArea(actor, charge.skillId)
    ? cyaIn(state, "party").map((one) => one.id)
    : [charge.targetId];
  askTelegraph(ctx, actor.id, aimed);
}

function askTelegraph(ctx: CyaContext, foe: string, queue: string[]): void {
  const { state } = ctx;
  const [first, ...rest] = queue;
  if (!first) return;
  const unit = ctx.unit(first);
  const fighter = fighterOf(state, first);
  if (!unit || unit.out || !fighter) return askTelegraph(ctx, foe, rest);
  ctx.ask({
    unit: first,
    kind: "telegraph",
    code: "marinara.telegraph",
    text: `${nameOf(state, foe)} readies a blow at ${unit.name}. How do they meet it?`,
    options: [
      { id: "keep", label: "Keep my stance" },
      ...stanceExtras(state, fighter).map((one) => ({
        ...one,
        text: `${one.text?.replace("until your next turn", "against this blow")}`,
      })),
    ],
    memo: { foe, rest },
  });
}

function readFoe(ctx: CyaContext, actor: MarinaraFighter, target: MarinaraFighter): void {
  const { state } = ctx;
  const sure = actor.skills.some((one) => one.id === "read-the-signs");
  const result = sure ? null : check(ctx, actor, "perception", cyaMrpgDc(target.level));
  const opening = state.openings.find((one) => one.on === target.id && one.hidden);
  if (!opening) return;
  if (!result || result.ok) {
    delete opening.hidden;
    const key = marinaraFoeKindKey(target);
    if (!mr(state).known.includes(key)) mr(state).known.push(key);
    for (const other of state.openings.filter((one) => one.hidden && one.kind === "weak-spot")) {
      const on = other.on ? fighterOf(state, other.on) : undefined;
      if (on && marinaraFoeKindKey(on) === key) delete other.hidden;
    }
    ctx.log({
      actor: actor.id,
      target: target.id,
      code: "marinara.read",
      text: `${actor.name} finds ${target.name}'s weak spot: ${opening.label}.`,
      ...(result ? { rolls: [result.roll] } : {}),
      tone: "good",
    });
  } else
    ctx.log({
      actor: actor.id,
      target: target.id,
      code: "marinara.read-failed",
      text: `${actor.name} finds no weak spot on ${target.name}.`,
      rolls: [result.roll],
    });
}

function talk(ctx: CyaContext, actor: MarinaraFighter, what: string, target: MarinaraFighter | undefined): void {
  const { state } = ctx;
  const unit = target ? ctx.unit(target.id) : undefined;
  const family = target ? CYA_MRPG_FAMILIES[target.familyId ?? ""] : undefined;
  if (what === "back-away") {
    const result = check(ctx, actor, "animal-handling", placeDc(state));
    if (result.ok) {
      mr(state).ended = { kind: "ended", text: "The party backed away and left the beasts their ground." };
      ctx.log({
        actor: actor.id,
        code: "marinara.backed-away",
        text: "The party backs away slowly.",
        rolls: [result.roll],
        tone: "good",
      });
    } else
      ctx.log({
        actor: actor.id,
        code: "marinara.back-away-failed",
        text: "The beasts won't let them go.",
        rolls: [result.roll],
      });
    return;
  }
  if (!target || !unit) return;
  const mine = notes(unit);
  const dc = cyaMrpgDc(target.level);
  const hurt = target.hp < target.maxHp * CYA_MRPG_TALK.yieldBelow;
  if (what === "demand") {
    const result = check(ctx, actor, "intimidation", dc, family?.demandBonus ?? 0);
    ctx.log({
      actor: actor.id,
      target: target.id,
      code: result.ok ? "marinara.demand" : "marinara.demand-failed",
      text: result.ok
        ? `${actor.name} demands ${target.name} give up.`
        : `${target.name} laughs off ${actor.name}'s demand.`,
      rolls: [result.roll],
    });
    if (result.ok) nerve(ctx, unit, target, CYA_MRPG_TALK.demandMorale);
    return;
  }
  if (what === "bribe") {
    const price = bribePrice(target);
    if (!hurt && !mine.listens) {
      ctx.log({
        actor: actor.id,
        target: target.id,
        code: "marinara.not-yet",
        text: `${target.name} won't hear of it while mostly unhurt.`,
      });
      return;
    }
    const result = check(ctx, actor, "persuasion", dc, family?.bribeBonus ?? 0);
    ctx.log({
      actor: actor.id,
      target: target.id,
      code: result.ok ? "marinara.bribed" : "marinara.bribe-failed",
      values: { price },
      text: result.ok ? `${target.name} takes ${price} coin and goes.` : `${target.name} won't take the coin.`,
      rolls: [result.roll],
    });
    if (result.ok) {
      mr(state).spent.coin += price;
      leave(ctx, unit, target, "bribed");
    }
    return;
  }
  if (what === "parley") {
    const leads = target.tier === "boss" || familyOf(target)?.role === "leader" || !!mine.profile?.boss;
    if (leads && !hurt && !mine.listens) {
      ctx.log({
        actor: actor.id,
        target: target.id,
        code: "marinara.not-yet",
        text: `${target.name} won't talk while mostly unhurt.`,
      });
      return;
    }
    const insight =
      marinaraEffectiveStat(actor, "resistance", mr(state).fighters) >
      marinaraEffectiveStat(actor, "luck", mr(state).fighters);
    const result = check(ctx, actor, insight ? "insight" : "persuasion", dc + (hurt || mine.listens ? 0 : 3));
    ctx.log({
      actor: actor.id,
      target: target.id,
      code: result.ok ? "marinara.parley" : "marinara.parley-failed",
      text: result.ok ? `${target.name} lowers their weapon to talk.` : `${target.name} won't talk.`,
      rolls: [result.roll],
    });
    if (result.ok) mr(state).ended = { kind: "talked", text: `${actor.name} talked ${target.name} down.` };
  }
}

function useOpening(
  ctx: CyaContext,
  actor: MarinaraFighter,
  openingId: string,
  target: MarinaraFighter | undefined,
): void {
  const { state } = ctx;
  const opening = state.openings.find((one) => one.id === openingId);
  if (!opening) return;
  const all = mr(state).fighters;
  if (actor.side === "enemy") mr(state).foeUsed.push(actor.id);
  if (opening.kind === "weak-spot" && target) {
    const weak = CYA_MRPG_FAMILIES[String(opening.data?.family)]!.weak!;
    const basic = marinaraBasicAttack(actor);
    // The spot may want one type of blow: they strike with it where they can, and only such a blow finds it.
    const need = weak.needs && answersNeed(actor, basic, weak.needs);
    const strikes = need && need !== actor.coating ? need : undefined;
    if (strikes && channels(actor, strikes)) marinaraChannelElement(actor, strikes);
    const option: MarinaraOption = {
      id: null,
      label: `Aim at: ${weak.label}`,
      skill: null,
      effect: { ...basic, hitBonus: (basic.hitBonus ?? 0) - 15, ...(strikes ? { type: strikes } : {}) },
      cost: 0,
    };
    const mctx = fightContext(ctx);
    performMarinaraOption(actor, option, [target], all, mctx);
    logEvents(ctx, mctx.events);
    const hit = mctx.events.find((one) => one.kind === "hit" && one.actorId === actor.id && one.targetId === target.id);
    const found = !weak.needs || weak.needs.some((one) => one === hit?.type || one === actor.coating);
    if (hit && found) {
      ctx.log({
        actor: actor.id,
        target: target.id,
        code: "marinara.weak-spot",
        text: `${actor.name} finds ${target.name}'s ${weak.label.toLowerCase()}.`,
        tone: "good",
      });
      apply(ctx, actor, [target], weak.effects, hit.amount ?? 0);
    }
    return;
  }
  const kind = kindOpening(opening);
  if (kind && target) {
    const unit = ctx.unit(target.id)!;
    if (kind.hardControl && notes(unit).stopped === state.round - 1) {
      ctx.log({
        actor: actor.id,
        target: target.id,
        code: "marinara.not-twice",
        text: `${target.name} won't fall for that twice in a row.`,
      });
      return;
    }
    if (kind.ration) mr(state).spent.rations += 1;
    const result = kind.check ? check(ctx, actor, kind.check, cyaMrpgDc(target.level)) : null;
    // Hard control is a coin flip at best, like the skills that stop a foe.
    const lands = (!result || result.ok) && (!kind.hardControl || ctx.roll(2) === 1);
    ctx.log({
      actor: actor.id,
      target: target.id,
      code: lands ? "marinara.opening" : "marinara.opening-failed",
      values: { opening: kind.label },
      text: lands
        ? `${actor.name}: ${kind.label.toLowerCase()}, on ${target.name}. ${kind.text}`
        : `${actor.name} tries "${kind.label.toLowerCase()}", but it doesn't work.`,
      ...(result ? { rolls: [result.roll] } : {}),
    });
    cyaUseOpening(state, opening.id, "party");
    if (!lands) return;
    if (kind.hardControl) notes(unit).stopped = state.round;
    const instinctHurt = notes(unit).profile?.tactics.mind === "instinct" && target.hp < target.maxHp / 2;
    apply(ctx, actor, [target], instinctHurt && kind.hurtEffects ? kind.hurtEffects : kind.effects, 0);
    return;
  }
  const dc = placeDc(state);
  const foeSide = all.filter((one) => one.side !== actor.side && one.hp > 0);
  switch (opening.kind) {
    case "drop": {
      const result = check(ctx, actor, CYA_MRPG_PLACE.drop.check, dc);
      cyaUseOpening(state, opening.id, actor.side === "party" ? "party" : "foe");
      ctx.log({
        actor: actor.id,
        code: result.ok ? "marinara.drop" : "marinara.drop-failed",
        text: result.ok
          ? `${actor.name} brings ${opening.label.toLowerCase()} down.`
          : `${opening.label} doesn't fall.`,
        rolls: [result.roll],
      });
      if (!result.ok) return;
      const hit =
        target && target.side !== actor.side ? [target] : foeSide.filter((one) => marinaraRowOf(one, all) === "front");
      const share = hit.length > 1 ? CYA_MRPG_PLACE.drop.frontShare : 1;
      apply(
        ctx,
        actor,
        hit,
        [
          {
            do: "damage",
            type: "blunt",
            power: Math.round((CYA_MRPG_PLACE.drop.power + actor.level * CYA_MRPG_PLACE.drop.perLevel) * share),
          },
        ],
        0,
      );
      return;
    }
    case "fire": {
      const result = check(ctx, actor, CYA_MRPG_PLACE.fire.check, dc);
      cyaUseOpening(state, opening.id, actor.side === "party" ? "party" : "foe");
      ctx.log({
        actor: actor.id,
        code: result.ok ? "marinara.fire" : "marinara.fire-failed",
        text: result.ok ? `${actor.name} sets ${opening.label.toLowerCase()} alight.` : `${opening.label} won't catch.`,
        rolls: [result.roll],
      });
      if (!result.ok) return;
      const front = foeSide.filter((one) => marinaraRowOf(one, all) === "front");
      apply(
        ctx,
        actor,
        front,
        [
          {
            do: "damage",
            type: "fire",
            power: Math.round(
              (CYA_MRPG_PLACE.fire.power + actor.level * CYA_MRPG_PLACE.fire.perLevel) * (front.length > 1 ? 0.6 : 1),
            ),
          },
        ],
        0,
      );
      mr(state).burning = {
        side: actor.side === "party" ? "enemy" : "party",
        until: state.round + CYA_MRPG_PLACE.fire.burnRounds,
      };
      return;
    }
    case "water": {
      if (!target) return;
      const result = check(ctx, actor, CYA_MRPG_PLACE.water.check, dc);
      ctx.log({
        actor: actor.id,
        target: target.id,
        code: result.ok ? "marinara.water" : "marinara.water-failed",
        text: result.ok
          ? `${actor.name} drives ${target.name} into the water.`
          : `${target.name} keeps out of the water.`,
        rolls: [result.roll],
      });
      if (result.ok)
        apply(
          ctx,
          actor,
          [target],
          [
            { do: "status", status: "soak", turns: CYA_MRPG_PLACE.water.turns },
            { do: "affinity", types: ["lightning"], to: "weak", turns: CYA_MRPG_PLACE.water.turns },
          ],
          0,
        );
      return;
    }
    case "choke":
      actor.provoking = Math.max(actor.provoking, CYA_MRPG_PLACE.choke.provoking);
      ctx.log({
        actor: actor.id,
        code: "marinara.choke",
        text: `${actor.name} holds ${opening.label.toLowerCase()}: the foes have to come through them.`,
      });
      return;
    case "cover":
      actor.cyaStance = { ...(actor.cyaStance ?? { stance: "cover" }), rangedEvade: CYA_MRPG_PLACE.cover.rangedEvade };
      ctx.log({
        actor: actor.id,
        code: "marinara.cover",
        text: `${actor.name} takes cover behind ${opening.label.toLowerCase()}.`,
      });
      return;
    case "height": {
      const result = check(ctx, actor, CYA_MRPG_PLACE.height.check, dc);
      ctx.log({
        actor: actor.id,
        code: result.ok ? "marinara.height" : "marinara.height-failed",
        text: result.ok
          ? `${actor.name} gets up on ${opening.label.toLowerCase()}.`
          : `${actor.name} can't get up there.`,
        rolls: [result.roll],
      });
      if (result.ok)
        apply(
          ctx,
          actor,
          [actor],
          [{ do: "mod", stat: "skill", pct: CYA_MRPG_PLACE.height.pct, turns: CYA_MRPG_PLACE.height.turns }],
          0,
        );
      return;
    }
    case "dark": {
      const result = check(ctx, actor, CYA_MRPG_PLACE.dark.check, dc);
      ctx.log({
        actor: actor.id,
        code: result.ok ? "marinara.hide" : "marinara.hide-failed",
        text: result.ok ? `${actor.name} slips into the dark.` : `${actor.name} is seen.`,
        rolls: [result.roll],
      });
      if (result.ok) actor.hidden = true;
      return;
    }
    default:
      return;
  }
}

/** Puts an opening's effects on its targets, in Classic's own terms. `landed` is the damage of the blow that found it. */
function apply(
  ctx: CyaContext,
  actor: MarinaraFighter,
  targets: MarinaraFighter[],
  effects: CyaMrpgEffect[],
  landed: number,
): void {
  const { state } = ctx;
  const notesOf = mr(state);
  for (const target of targets) {
    const unit = ctx.unit(target.id);
    if (!unit) continue;
    for (const effect of effects) {
      // What strikes more than the one it was used on: the front of that side, or all of it.
      if (effect.do === "damage" && (effect.area === "front" || effect.area === "all")) {
        const side = living(notesOf.fighters.filter((one) => one.side === target.side)).filter(
          (one) => effect.area === "all" || marinaraRowOf(one, notesOf.fighters) === "front",
        );
        apply(ctx, actor, side, [{ ...effect, area: "one" }], landed);
        continue;
      }
      switch (effect.do) {
        case "status":
          target.statuses.push({
            status: effect.status,
            turns: effect.turns,
            ...(effect.power !== undefined ? { power: effect.power } : {}),
            by: actor.id,
          });
          break;
        case "mod":
          target.mods.push({
            stat: effect.stat,
            pct: effect.pct,
            turns: effect.turns,
            source: `cya:${effect.stat}`,
            by: actor.id,
          });
          break;
        case "damage": {
          const raw = effect.pctMaxHp ? target.maxHp * effect.pctMaxHp : (effect.power ?? 0);
          const affinity = target.affinities?.[effect.type];
          const mult =
            affinity === "weak"
              ? 1.5
              : affinity === "resist"
                ? 0.5
                : affinity === "immune"
                  ? 0
                  : affinity === "absorb"
                    ? -1
                    : 1;
          const amount = Math.round(raw * mult);
          target.hp = Math.max(0, Math.min(target.maxHp, target.hp - amount));
          ctx.log({
            actor: actor.id,
            target: target.id,
            code: "marinara.opening-damage",
            values: { target: target.name, amount },
            text: amount >= 0 ? `${target.name} takes ${amount}.` : `${target.name} drinks it in.`,
          });
          break;
        }
        case "echo":
          target.hp = Math.max(0, target.hp - landed);
          ctx.log({
            actor: actor.id,
            target: target.id,
            code: "marinara.echo",
            values: { amount: landed },
            text: `The blow lands twice: ${landed} more.`,
          });
          break;
        case "skip":
          notes(unit).skip = true;
          break;
        case "leave":
          leave(ctx, unit, target, "left");
          break;
        case "block": {
          const ids =
            effect.kind === "heal"
              ? target.skills
                  .filter((one) => ["heal", "revive", "restore"].includes(MARINARA_SKILL_EFFECTS[one.id]?.kind ?? ""))
                  .map((one) => one.id)
              : (effect.ids ?? []);
          // A turn counts its waits down before it acts, so one more than the turns it is kept from.
          const turns = effect.turns + 1;
          for (const id of ids) {
            if (target.enemySkills?.includes(id))
              target.cooldowns[`enemy:${id}`] = Math.max(target.cooldowns[`enemy:${id}`] ?? 0, turns);
            if (target.skills.some((one) => one.id === id))
              target.cooldowns[id] = Math.max(target.cooldowns[id] ?? 0, turns);
          }
          break;
        }
        case "affinity":
          for (const type of effect.types) {
            const was = target.affinities?.[type] ?? null;
            target.affinities = { ...(target.affinities ?? {}) };
            if (effect.to === "none") delete target.affinities[type];
            else target.affinities[type] = effect.to;
            const until = state.round + effect.turns;
            // Soaked again while still soaked: what it was before is what it goes back to.
            const lasting = notesOf.temp.find((one) => one.unit === target.id && one.affinity?.type === type);
            if (lasting) lasting.until = Math.max(lasting.until, until);
            else notesOf.temp.push({ unit: target.id, until, affinity: { type, was } });
          }
          break;
        case "row":
          {
            const until = state.round + effect.turns;
            const lasting = notesOf.temp.find((one) => one.unit === target.id && one.row);
            if (lasting) lasting.until = Math.max(lasting.until, until);
            else notesOf.temp.push({ unit: target.id, until, row: target.row });
          }
          target.row = effect.row;
          break;
        case "taunt":
          target.tauntedBy = actor.id;
          target.tauntTurns = Math.max(target.tauntTurns, effect.turns);
          break;
        case "strip":
          target.mods = target.mods.filter((mod) => !mod.source.includes(effect.source));
          break;
        case "morale":
          for (const foe of cyaIn(state, "foe")) {
            const fighter = fighterOf(state, foe.id);
            if (fighter && fighter.hp > 0) nerve(ctx, foe, fighter, 0);
          }
          break;
        case "spill": {
          notesOf.spilled[target.id] = Math.min(1, (notesOf.spilled[target.id] ?? 0) + effect.share);
          ctx.log({
            actor: actor.id,
            target: target.id,
            code: "marinara.spill",
            text: `Coin spills from ${target.name}'s sack.`,
            tone: "good",
          });
          break;
        }
        case "linger":
          if (target.windfall)
            target.windfall = { ...target.windfall, fleeAfterRounds: target.windfall.fleeAfterRounds + 1 };
          break;
      }
    }
  }
}

// Answers

function answer(ctx: CyaContext, asking: CyaAsking, option: CyaOption): void {
  const { state } = ctx;
  const memo = asking.memo ?? {};
  if (memo.spare) {
    const notesOf = mr(state);
    notesOf.spare = option.id === "finish" ? "finished" : "spared";
    for (const unit of state.units.filter((one) => one.side === "foe" && one.out === "yielded")) {
      if (option.id === "finish") {
        unit.out = "down";
        ctx.log({
          actor: asking.unit,
          target: unit.id,
          code: "marinara.finished",
          text: `${unit.name} is finished off.`,
        });
      } else ctx.log({ target: unit.id, code: "marinara.spared", text: `${unit.name} is spared.` });
    }
    return;
  }
  if (asking.kind === "telegraph") {
    const fighter = fighterOf(state, asking.unit);
    if (fighter && option.id !== "keep") {
      if (option.id === "dodge") fighter.stamina = Math.max(0, fighter.stamina - CYA_MRPG_STANCE.dodge.stamina);
      setStance(state, fighter, option.id, String(memo.foe));
      ctx.log({
        actor: asking.unit,
        code: `marinara.${option.id}`,
        text: `${nameOf(state, asking.unit)} ${option.id === "dodge" ? "gets ready to dodge" : "braces for it"}.`,
      });
    }
    askTelegraph(ctx, String(memo.foe), (memo.rest as string[] | undefined) ?? []);
    syncAll(ctx);
  }
}

/** What the Engine answers for somebody it plays: brace when a blow could drop them, dodge when quick, else keep. */
function decide(ctx: CyaContext, asking: CyaAsking, options: CyaOption[]): string {
  if (asking.memo?.spare) return "spare";
  const fighter = fighterOf(ctx.state, asking.unit);
  if (!fighter) return options[0]!.id;
  const can = (id: string) => options.some((one) => one.id === id && !one.off);
  if (fighter.hp < fighter.maxHp / 2 && can("brace")) return "brace";
  if (can("dodge") && cyaMrpgDodge(fighter, mr(ctx.state).fighters) >= 20) return "dodge";
  return "keep";
}

// What somebody the Engine plays does

/** The share of somebody's health below which a blow is hardly worth striking. */
const SCRATCH = 0.08;

function choose(ctx: CyaContext, unit: CyaUnit, offered: CyaAction[]): CyaPick | null {
  const { state } = ctx;
  const actor = fighterOf(state, unit.id);
  const profile = notes(unit).profile;
  if (!actor || !profile) {
    const strike = offered.find((one) => one.id === "strike" && !one.off);
    return strike ? { action: "strike", targets: strike.targets?.ids.slice(0, 1) ?? [] } : null;
  }
  // With the main action spent, only a bonus one is left: the Engine lets it go.
  if (state.turn && state.turn.main <= 0) return null;
  // A companion looks for a weak spot now and then, which leaves some for the player to find.
  const read = offered.find((one) => one.id === "read" && !one.off);
  if (unit.side === "party" && read && ctx.roll(3) === 1)
    return { action: read.id, targets: read.targets?.ids.slice(0, 1) ?? [] };
  const all = mr(state).fighters;
  // A foe that thinks may use what the place gives, once a fight, now and then.
  const place = offered.find((one) => one.id.startsWith("open:") && !one.off);
  const mind = profile.tactics.mind;
  if (
    unit.side === "foe" &&
    place &&
    (mind === "cunning" || mind === "tactical" || mind === "genius") &&
    ctx.roll(3) === 1
  )
    return { action: place.id, targets: place.targets?.ids.slice(0, 1) ?? [] };
  if (actor.channelManual) actor.channelManual = false;
  if (actor.ammoOwned && !actor.ammoAuto) actor.ammoAuto = true;
  const choice = chooseMarinaraAction(
    actor,
    within(actor, all),
    profile as never,
    state.round,
    unit.side === "foe" ? mr(state).difficulty : "normal",
    {
      ...(explainPicks ? { explain: (ranking: Ranking) => explainPicks?.(state, unit.id, ranking) } : {}),
    },
  );
  const id = choice.optionId === "defend" ? "defend" : choice.optionId === null ? "strike" : `skill:${choice.optionId}`;
  let action = offered.find((one) => one.id === id && !one.off);
  // Where a crowd rules out what it picked, a plain strike.
  if (!action) action = offered.find((one) => one.id === "strike" && !one.off);
  if (!action) return null;
  // A companion whose blow would barely scratch what it is aimed at does something else about it.
  if (unit.side === "party" && action.id === "strike") {
    const at = all.find((one) => one.id === (choice.targetIds[0] ?? action!.targets?.ids[0]));
    const scratch = !!at && marinaraHitNumbers(actor, at, marinaraBasicAttack(actor), all).damage < at.maxHp * SCRATCH;
    const other =
      scratch &&
      offered.find((one) => {
        const opening = state.openings.find((each) => `open:${each.id}` === one.id);
        return !!opening && !one.off && opening.on === at.id && !kindOpening(opening)?.ration;
      });
    if (other) return { action: other.id, targets: [at.id] };
  }
  const answer = unit.side === "foe" ? (CYA_MRPG_FAMILIES[actor.familyId ?? ""]?.answer ?? "steady") : "steady";
  const extras = answer !== "steady" && action.extras?.some((one) => one.id === answer && !one.off) ? [answer] : [];
  const targets = action.targets
    ? choice.targetIds.filter((one) => action!.targets!.ids.includes(one)).slice(0, action.targets.max)
    : [];
  return {
    action: action.id,
    targets: action.targets && !targets.length ? action.targets.ids.slice(0, 1) : targets,
    extras,
  };
}

function over(ctx: CyaContext): CyaOutcome | null {
  const { state } = ctx;
  const notesOf = mr(state);
  if (notesOf.ended) return { kind: notesOf.ended.kind, text: notesOf.ended.text };
  if (notesOf.spare === "asked") return null;
  // Foes who yielded wait on the party's word before the fight is won.
  if (
    !notesOf.spare &&
    cyaIn(state, "party").length &&
    !cyaIn(state, "foe").length &&
    state.units.some((one) => one.out === "yielded")
  ) {
    afterStep(ctx);
    if (state.asking) return null;
  }
  const party = state.units.filter((one) => one.side === "party");
  if (!cyaIn(state, "party").length) return { kind: party.some((one) => one.out === "fled") ? "fled" : "lost" };
  if (!cyaIn(state, "foe").length) return { kind: "won" };
  return null;
}

export const cyaMarinaraProvider: CyaProvider = {
  id: CYA_MARINARA_PROVIDER,
  order,
  begin,
  end,
  round,
  actions,
  choose,
  act,
  answer,
  decide,
  over,
};

/** What the fight left: each fighter as it stands (to write HP, MP and statuses back), what each foe is worth, coin and
 *  rations spent, coin spilled, and the foe kinds the party now knows the weak spots of. */
export function cyaMarinaraResult(state: CyaState) {
  const notesOf = mr(state);
  return {
    fighters: notesOf.fighters,
    foes: state.units
      .filter((one) => one.side === "foe")
      .map((one) => ({
        id: one.id,
        out: one.out ?? null,
        reward: one.out === "fled" ? { xp: 0, loot: false } : (notes(one).reward ?? { xp: 1, loot: true }),
        spilled: notesOf.spilled[one.id] ?? 0,
      })),
    spent: notesOf.spent,
    items: notesOf.items ?? [],
    known: notesOf.known,
    spare: notesOf.spare ?? null,
  };
}

/** Brings what the party can hand over up to what its bags hold now, `spent` having left them already. */
export function cyaMarinaraCarries(
  state: CyaState,
  has: { coin: number; rations: number; items: Record<string, number> },
) {
  const notesOf = mr(state);
  notesOf.coin = has.coin + notesOf.spent.coin;
  notesOf.rations = has.rations + notesOf.spent.rations;
  for (const item of notesOf.items ?? [])
    item.count = (has.items[item.id] ?? 0) + (notesOf.spent.items?.[item.id] ?? 0);
}
