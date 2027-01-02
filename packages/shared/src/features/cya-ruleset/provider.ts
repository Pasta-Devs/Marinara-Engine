// Choose Your Action by a tabletop ruleset's own rules: its `cya` block played on its own sheets.
// An action goes through the same steps whichever system it is: what is done and with what, how it is answered, the
// dice, what is spent on them, what comes of it, and how harm is taken. Between any two of them somebody may have to
// decide, so what is still to be done waits in the state (`data.flow` and `data.todo`).
import { GAME_SPENT_LINE } from "../../utils/game-inventory-tags.js";
import { cyaDid, cyaLikely, cyaMoveHinders, cyaReckons, cyaResolve, cyaTemper } from "./minds.js";
import type { RulesetDefinition } from "../../schemas/ruleset.schema.js";
import type {
  RulesetCya,
  RulesetCyaAction,
  RulesetCyaCheck,
  RulesetCyaEffect,
  RulesetCyaMark,
  RulesetCyaMove,
  RulesetCyaZero,
} from "../../schemas/ruleset-cya.schema.js";
import { cyaContext, cyaFoesOf, cyaIn, cyaTakeOut, cyaUseOpening } from "../cya-combat/engine.js";
import type {
  CyaAction,
  CyaContext,
  CyaOpening,
  CyaOption,
  CyaProvider,
  CyaState,
  CyaUnit,
  CyaRollWhy,
} from "../cya-combat/types.js";
import { rulesetCheckMarks, rulesetCheckMeets } from "../rulesets/check-rules.js";
import {
  CyaFighters,
  cyaDistance,
  cyaStepAway,
  cyaStepTo,
  fighterData,
  type CyaArm,
  type CyaLean,
  type CyaCheckOf,
  cyaThrowOf,
  type CyaSheet,
} from "./fighters.js";
import { reachDreadLimits } from "./dread.js";
import {
  contestCya,
  cyaAsCheck,
  cyaBand,
  cyaChance,
  cyaHopeless,
  cyaLeanWords,
  cyaRank,
  cyaRollCard,
  cyaRulesOf,
  readCyaThrow,
  throwCya,
  type CyaContest,
  type CyaThrow,
} from "./throws.js";

export const CYA_RULESET_PROVIDER = "ruleset";

type Built = "reload" | "clear" | "take" | "concede" | "run";

/** Something in a menu, with what it means. */
interface Offer {
  menu: CyaAction;
  def: RulesetCyaAction;
  arm?: CyaArm;
  move?: RulesetCyaMove;
  place?: string;
  /** The fallen friend whose weapon is picked up. */
  from?: string;
  built?: Built;
}

/** The action being played. */
interface Flow {
  actor: string;
  target?: string;
  def: RulesetCyaAction;
  arm?: CyaArm;
  move?: RulesetCyaMove;
  name: string;
  extras: string[];
  words?: string;
  opening?: string;
  zone?: string;
  choice?: CyaCheckOf;
  /** Added to the roll by the stunt that was picked. */
  stunt?: { label: string; bonus: number };
  answer?: string;
  with?: CyaCheckOf;
  /** Shots still to come after this one. */
  more: number;
  a?: CyaThrow;
  d?: CyaThrow;
  /** Bonus dice and numbers known only once it was answered. */
  dice: number;
  /** What was already paid for on this roll, and who has said no to more. */
  paid: string[];
  passed: string[];
}

type Job =
  | { do: "choose" | "answer" | "throw" | "spend" | "settle" | "next" }
  | {
      do: "effects";
      effects: RulesetCyaEffect[];
      self: string;
      other?: string;
      band?: string;
      margin: number;
      own: boolean;
    }
  | {
      do: "harm";
      unit: string;
      by: string;
      amount: number;
      kind?: string;
      pierces?: boolean;
      name: string;
      dice?: string;
    };

interface Notes {
  flow?: Flow | null;
  todo?: Job[];
  /** Points the foes may spend. */
  pool?: number;
  openings?: number;
  chase?: { side: "party" | "foe"; hazards: Record<string, string>; speed: Record<string, number> };
  asked?: number;
}
const notes = (state: CyaState): Notes => (state.data ??= {}) as Notes;

/** More of a kind than this are not told apart. */
const EVEN_MOST = 30;

const add = (one = 0, other = 0) => one + other;

/** The dice of a wound as they fell, and what was added to them: "5, 3, +2". */
const diceTold = ({ total, faces }: { total: number; faces: number[] }) => {
  const flat = total - faces.reduce((sum, face) => sum + face, 0);
  return [...faces, ...(flat ? [`${flat > 0 ? "+" : ""}${flat}`] : [])].join(", ");
};

/** Whether an action takes the opening it is aimed at away. */
const removes = (def: RulesetCyaAction) => [...(def.win ?? []), ...(def.tie ?? [])].some((effect) => effect.remove);

/** A walk to another part of the place and nothing else, which one line tells. */
const walksOnly = (def: RulesetCyaAction) =>
  def.at === "zone" &&
  !def.check &&
  !def.lose?.length &&
  !def.tie?.length &&
  (def.win ?? []).every(
    (one) => one.move === "picked" && Object.keys(one).every((key) => key === "move" || key === "to"),
  );

/** What the player wrote as a name: its first clause, and no more of it than a card has room for. The whole of it stands
 *  in the log. */
const briefly = (words: string): string => {
  const [clause = ""] = words.trim().split(/[.!?;,\n]|\s(?:so|and|while|because)\s/iu);
  const said = clause.trim() || words.trim();
  return said.length <= 48 ? said : `${said.slice(0, 48).replace(/\s+\S*$/u, "")}…`;
};

/** Shots a fight fired, out of the stack of the inventory they come off. */
export interface CyaRoundsTaken {
  stack: string;
  quantity: number;
}

export class RulesetCyaProvider implements CyaProvider {
  readonly id = CYA_RULESET_PROVIDER;
  readonly fighters: CyaFighters;
  constructor(
    readonly definition: RulesetDefinition,
    readonly cya: RulesetCya,
    sheets: Readonly<Record<string, CyaSheet>>,
  ) {
    this.fighters = new CyaFighters(definition, cya, sheets);
  }

  // ── The round ──

  order(ctx: CyaContext): string[] {
    const { state } = ctx;
    if (state.round === 1 && this.cya.pool)
      notes(state).pool = this.cya.pool * state.units.filter((unit) => unit.side === "party" && !unit.helper).length;
    for (const unit of state.units) {
      fighterData(unit).answered = 0;
      this.fighters.refresh(unit);
    }
    if (this.cya.dread) this.look(ctx);
    const { order } = this.cya;
    const units = state.units.filter((unit) => !unit.out || unit.side === "party");
    if (order === "party-first")
      return [...units.filter((one) => one.side === "party"), ...units.filter((one) => one.side === "foe")].map(
        (one) => one.id,
      );
    const by = new Map(
      units.map((unit) => [
        unit.id,
        this.fighters.value(unit, order.by) + (order.ready && this.ranged(unit) ? order.ready : 0),
      ]),
    );
    return units
      .map((unit, at) => ({ unit, at }))
      .sort(
        (a, b) =>
          by.get(b.unit.id)! - by.get(a.unit.id)! ||
          Number(b.unit.side === "party") - Number(a.unit.side === "party") ||
          a.at - b.at,
      )
      .map(({ unit }) => unit.id);
  }

  private ranged(unit: CyaUnit): boolean {
    const { foe } = fighterData(unit);
    return foe
      ? foe.moves.some((move) => move.range !== undefined)
      : this.fighters.arms(unit).some((arm) => arm.range !== undefined);
  }

  begin(ctx: CyaContext, unit: CyaUnit) {
    const { state } = ctx;
    const data = fighterData(unit);
    if (data.leans?.some((lean) => lean.until === "turn")) {
      data.leans = data.leans.filter((lean) => lean.until !== "turn");
      this.fighters.refresh(unit);
    }
    const grasp = data.heldBy?.with ?? "";
    const holder = data.heldBy && state.units.find((one) => one.id === data.heldBy!.id);
    if (data.heldBy) {
      data.heldBy = undefined;
      if (holder?.out) {
        data.lost = 0;
        ctx.log({ actor: unit.id, target: holder.id, code: "freed", tone: unit.side === "party" ? "good" : "bad" });
      } else if (holder && data.lost && unit.side === "party" && state.turn?.unit === unit.id) {
        // One of the party who is held still has their turn, for whoever holds them and nothing else: a lost turn left
        // the player with nothing to decide. In a fight told in the story there is no turn to take, and it is lost.
        data.grip = holder.id;
        data.grasp = grasp;
        if (this.offers(ctx, unit).some((offer) => !offer.menu.off && offer.menu.targets?.ids.includes(holder.id))) {
          data.lost -= 1;
          data.spared = true;
          ctx.log({ actor: unit.id, target: holder.id, code: "held_turn", tone: "bad" });
          this.fighters.refresh(unit);
          return { main: 1, bonus: 0 };
        }
        data.grip = undefined;
      }
      this.fighters.refresh(unit);
    }
    if (data.lost) {
      data.lost -= 1;
      data.satOut = state.round;
      data.spared = true;
      ctx.log({ actor: unit.id, code: "loses_turn", tone: "plain" });
      return null;
    }
    data.spared = undefined;
    if (data.bout) {
      if (state.round > data.bout.until) {
        data.bout = undefined;
        ctx.log({ actor: unit.id, code: "comes_round", tone: "good" });
        this.fighters.refresh(unit);
      } else {
        ctx.log({ actor: unit.id, code: `bout_${data.bout.does}`, tone: "bad" });
        if (data.bout.does === "flees") {
          const foe = cyaFoesOf(state, unit)[0];
          const away = cyaStepAway(state, unit.at, foe?.at);
          if (away) this.moveTo(ctx, unit, away);
        }
        return null;
      }
    }
    const helpless = this.fighters.traits(unit).find((one) => one.helpless);
    if (helpless) {
      ctx.log({ actor: unit.id, code: "helpless", values: { condition: helpless.label }, tone: "bad" });
      return null;
    }
    if (unit.side === "foe" && this.breaks(ctx, unit)) return null;
    const phase = unit.side === "foe" && !data.phased ? data.foe?.phase : undefined;
    if (phase && this.fighters.part(unit) <= phase.at) {
      data.phased = true;
      ctx.log({ actor: unit.id, text: phase.text, tone: "bad" });
    }
    const { chase } = notes(state);
    if (chase) {
      const speeds = cyaIn(state).map((one) => this.speed(ctx, one));
      return { main: 1 + Math.min(4, this.speed(ctx, unit) - Math.min(...speeds)), bonus: 0 };
    }
    return { main: data.foe?.attacks ?? this.cya.turn?.main ?? 1, bonus: this.cya.turn?.bonus ?? 0 };
  }

  /** What somebody has left of a pool of health, and the most of it. */
  private healthOf(unit: CyaUnit): { left: number; most: number } {
    const { health } = this.cya;
    const { foe, left } = fighterData(unit);
    if (foe) return { left: left ?? (foe.health as number), most: foe.health as number };
    const pool =
      health.how === "pool" ? this.fighters.live(unit)?.pools.find((one) => one.key === health.pool) : undefined;
    return { left: pool?.value ?? 0, most: pool?.max ?? 1 };
  }

  /** Whether a foe has had enough: a beast or a person who is nearly done for, or left alone. */
  private breaks(ctx: CyaContext, unit: CyaUnit): boolean {
    const mind = fighterData(unit).foe?.mind ?? "mindless";
    if (mind === "mindless" || mind === "alien" || this.cya.health.how === "steps") return false;
    const part = this.fighters.part(unit);
    const alone =
      cyaIn(ctx.state, "foe").length === 1 && ctx.state.units.filter((one) => one.side === "foe").length > 2;
    const temper = cyaTemper(unit);
    if (temper === "fanatical") return false;
    // Boxes are few: a leader down to the last of four has as good as lost.
    const last = this.cya.health.how === "boxes" ? 0.25 : 0.15;
    const low = part <= (temper === "cowardly" ? 0.5 : temper === "reckless" ? 0.15 : mind === "leader" ? last : 0.3);
    if (!low && !(alone && part < 0.7)) return false;
    if (ctx.roll(100) > 35) return false;
    const near = cyaFoesOf(ctx.state, unit).some((one) => cyaDistance(ctx.state, unit.at, one.at) === 0);
    cyaTakeOut(ctx, unit, mind === "beast" || !near || ctx.roll(2) === 1 ? "fled" : "yielded");
    return true;
  }

  end(ctx: CyaContext, unit: CyaUnit): void {
    const data = fighterData(unit);
    data.grip = undefined;
    for (const [id, turns] of Object.entries(data.on ?? {})) {
      if (!turns) continue;
      if (turns > 1) data.on![id] = turns - 1;
      else {
        this.fighters.hold(unit, id, false);
        ctx.log({ actor: unit.id, code: "condition_off", values: { condition: this.fighters.conditionLabel(id) } });
      }
    }
    this.fighters.refresh(unit);
  }

  round(ctx: CyaContext): void {
    const { health } = this.cya;
    if (health.how !== "pool" || !health.dying) return;
    for (const unit of ctx.state.units) {
      const { steady, fell } = fighterData(unit);
      // Whoever fell this round has the next one before they are asked: time for somebody to reach them.
      if (unit.out !== "dying" || steady || fell === ctx.state.round) continue;
      if (this.plainCheck(ctx, unit, health.dying).success) continue;
      unit.out = "dead";
      this.died(unit);
      ctx.log({ actor: unit.id, code: "out_dead", tone: unit.side === "foe" ? "good" : "bad" });
      this.fighters.refresh(unit);
    }
  }

  // ── What may be done ──

  actions(ctx: CyaContext, unit: CyaUnit): CyaAction[] {
    return this.offers(ctx, unit).map((offer) => offer.menu);
  }

  private offers(ctx: CyaContext, unit: CyaUnit): Offer[] {
    const offers = this.offered(ctx, unit);
    const { grip } = fighterData(unit);
    if (!grip) return offers;
    // Held: what they do is done to whoever has hold of them, or with nobody but themselves.
    return offers.flatMap((offer) => {
      const { def, menu } = offer;
      // (neither running nor slipping away is a way out of somebody's grip: what is done to them is)
      if (def.at === "zone" || offer.place || offer.built === "run" || def.group === "leave") return [];
      if (!menu.targets) return menu.off === "reach" ? [] : [offer];
      const ids = menu.targets.ids.filter(
        (id) => id === grip || ctx.state.openings.some((one) => one.id === id && one.on === grip),
      );
      return ids.length ? [{ ...offer, menu: { ...menu, targets: { ...menu.targets, ids } } }] : [];
    });
  }

  private offered(ctx: CyaContext, unit: CyaUnit): Offer[] {
    const { state } = ctx;
    const { cya, fighters } = this;
    const { foe } = fighterData(unit);
    const { chase } = notes(state);
    const offers: Offer[] = [];
    const usable = (def: RulesetCyaAction, move = false) => {
      const done = fighterData(unit).done?.[def.id] ?? 0;
      if (def.by && def.by !== unit.side) return false;
      if (def.times && done >= def.times) return false;
      // (what a creature can do is said by its moves, not by a list)
      if (def.has && !move && !fighters.has(unit, def.has.list, def.has.names)) return false;
      if (def.stands && unit.side === "party") {
        const at = fighters.value(unit, { track: def.stands.track });
        if (at < (def.stands.atLeast ?? -Infinity) || at > (def.stands.atMost ?? Infinity)) return false;
      }
      if (def.needs?.on === "actor" && fighters.holds(unit, def.needs.condition) === !!def.needs.not) return false;
      // Behind cover already, nobody ducks behind it once more.
      const puts = def.at === "self" && !def.check ? (def.win ?? []) : [];
      if (
        puts.length &&
        puts.every(
          ({ to, condition }) => to === "actor" && condition && !condition.off && fighters.holds(unit, condition.id),
        )
      )
        return false;
      if (chase && (def.at === "zone" || def.win?.some((one) => one.chase || (one.out && one.to !== "target"))))
        return false;
      return true;
    };
    const offer = (def: RulesetCyaAction, over: Partial<Offer> & { key?: string; label?: string; off?: string }) => {
      const beside = this.targets(ctx, unit, def, over.arm);
      const walk = this.walkTo(ctx, unit, def, over.arm).filter((id) => !beside.includes(id));
      const targets = [...beside, ...walk];
      // Everybody out of arm's reach: the plain blow stays in the list and says so, for a party that sees only its guns
      // takes itself to have no fists.
      // So does help for somebody who lies elsewhere: a dying friend a few steps off looked past helping.
      const far =
        !targets.length &&
        unit.side === "party" &&
        (def.fallen && def.at === "ally"
          ? this.liesElsewhere(state, unit, def)
          : over.arm && def === this.blow && this.awaits(state, unit, def));
      if (def.at !== "nobody" && def.at !== "self" && !targets.length && !far) return;
      const off = def.cost?.find((cost) => !this.affords(unit, cost));
      const choices = def.check ? fighters.choices(unit, def.check, over.arm) : [];
      const best = choices[0];
      const hurt = targets.filter((id) => this.wounded(ctx.unit(id) ?? unit));
      const extras = this.extras(unit, def, choices, over.arm, hurt).map((extra) => {
        // What the roll comes to with it, for the player to weigh.
        const adds = extra.id.startsWith("volley~")
          ? { dice: -1, bonus: 0, dark: 0 }
          : def.extras?.find((one) => one.id === extra.id);
        return adds && best && unit.run === "player" && (adds.dice || adds.bonus || adds.dark)
          ? { ...extra, makes: `${best.label} ${this.chance(unit, def, best, over.arm, adds)}` }
          : extra;
      });
      // Only a player reads them.
      const chances =
        best && unit.run === "player" && def.at !== "zone" ? this.chances(ctx, unit, def, best, targets, over.arm) : {};
      const damage = unit.side === "party" ? this.damage(unit, def, over.arm) : undefined;
      offers.push({
        def,
        ...(over.arm ? { arm: over.arm } : {}),
        ...(over.move ? { move: over.move } : {}),
        ...(over.place ? { place: over.place } : {}),
        ...(over.built ? { built: over.built } : {}),
        ...(over.from ? { from: over.from } : {}),
        menu: {
          id: over.key ?? def.id,
          label:
            over.label ??
            // With only one way to go, it says where: it is gone there at once.
            (def.at === "zone" && targets.length === 1
              ? `${def.label}: ${state.zones.find((one) => one.id === targets[0])?.label ?? ""}`
              : def.label),
          group: def.group,
          uses: def.uses,
          ...(def.text ? { text: def.text } : {}),
          ...(def.cost ? { cost: def.cost.map((cost) => this.price(cost)).join(", ") } : {}),
          ...(best ? { chance: `${best.label} ${this.chance(unit, def, best, over.arm)}` } : {}),
          ...(over.off ? { off: over.off } : off ? { off: "cost" } : far ? { off: "reach" } : {}),
          ...(def.at === "nobody" || def.at === "self" || far
            ? {}
            : {
                targets: {
                  ids: targets,
                  min: 1,
                  max: 1,
                  ...(walk.length ? { walk } : {}),
                  ...(Object.keys(chances).length ? { chance: chances } : {}),
                },
              }),
          ...(extras.length ? { extras } : {}),
          // A foe's move has its words already. Asked for them, it was refused and the foe lost its turn without a line.
          ...(def.words && !over.move ? { words: def.words } : {}),
          ...(damage ? { damage } : {}),
        },
      });
    };

    if (foe && unit.helper && cya.health.how === "steps") {
      // Where nothing has health there is nothing they could strike: they lend a hand.
      for (const def of cya.actions) if (def.at === "ally" && !def.check && !def.cost && usable(def)) offer(def, {});
    } else if (foe) {
      foe.moves.forEach((move, at) => {
        if (move.inPhase !== undefined && move.inPhase !== !!fighterData(unit).phased) return;
        const def = cya.actions.find((one) => one.id === move.action);
        if (!def || !usable(def, true) || (move.times && (fighterData(unit).done?.[`move${at}`] ?? 0) >= move.times))
          return;
        // Nothing grows back while nothing is gone.
        const { left } = fighterData(unit);
        if (def.at === "self" && def.win?.every((one) => (one.step ?? 0) < 0) && (left ?? foe.health) === foe.health)
          return;
        const made: RulesetCyaAction = {
          ...def,
          ...(move.text ? { text: move.text } : {}),
          ...(move.also ? { win: [...(def.win ?? []), ...move.also] } : {}),
        };
        const arm: CyaArm = {
          id: `move${at}`,
          label: move.label,
          skill: move.skill ?? def.check?.skills?.[0] ?? cya.weapons?.bare.skill ?? "any",
          damage: move.damage ?? cya.weapons?.bare.damage ?? "margin",
          ...(move.range !== undefined ? { range: move.range } : {}),
          ...(move.impales ? { impales: true as const } : {}),
          ...(move.pierces ? { pierces: true as const } : {}),
          ...(move.kind ? { kind: move.kind } : {}),
        };
        if (move.skill && made.check)
          made.check = { skills: [move.skill], ...(made.check.bonus ? { bonus: made.check.bonus } : {}) };
        offer(made, { key: arm.id, label: move.label, arm, move });
      });
      for (const def of cya.actions)
        if (def.at === "zone" && !def.check && usable(def) && !this.held(unit)) offer(def, {});
    } else {
      const arms = fighters.arms(unit);
      for (const def of cya.actions) {
        if (!usable(def) || (def.at === "zone" && this.held(unit))) continue;
        if (!def.check?.weapon && !def.weapon) {
          offer(def, {});
          continue;
        }
        for (const arm of arms) {
          const far = arm.range !== undefined;
          if (def.weapon && def.weapon !== "any" && (def.weapon === "ranged") !== far) continue;
          // An empty or jammed weapon stays in the list and says so: gone from it, nothing told the player to reload.
          const stuck = this.stuck(unit, arm);
          if (stuck && !(def.check?.weapon && unit.side === "party")) continue;
          // The last of what is thrown is gone, not waiting to be loaded.
          if (stuck && fighters.thrown(arm) && !fighters.spare(state.units, unit, arm)) continue;
          // What is left in it stands beside its name: a revolver's four shots were spent unseen.
          const fires = far && !!arm.shots && !!def.win?.some((one) => one.harm === "weapon");
          const left = fires ? ` (${fighterData(unit).shots?.[arm.id] ?? arm.shots}/${arm.shots})` : "";
          // What is thrown is not shot, and needs no word about firing more than once.
          const thrown = fighters.thrown(arm);
          offer(thrown ? { ...def, text: undefined } : def, {
            key: `${def.id}~${arm.id}`,
            label: thrown ? arm.label : `${def.label}: ${arm.label}${left}`,
            arm,
            off: stuck,
          });
        }
      }
      for (const arm of arms) this.tend(state.units, unit, arm, offer);
      const { take } = cya.weapons ?? {};
      if (take && unit.side === "party")
        for (const { friend, arm } of this.leftLying(state, unit))
          offer(
            { id: "take", label: take.label, text: take.text, group: "act", uses: take.uses, at: "nobody" },
            {
              key: `take~${friend.id}~${arm.id}`,
              label: `${take.label}: ${arm.label} (${friend.name})`,
              arm,
              from: friend.id,
              built: "take",
            },
          );
      for (const kind of new Set(state.openings.filter((one) => !one.hidden && !one.on).map((one) => one.kind))) {
        const def = cya.places?.[kind];
        const here = state.openings.filter(
          (one) => one.kind === kind && !one.hidden && !one.on && this.near(unit, one),
        );
        if (!def || !here.length || !usable(def)) continue;
        for (const one of here)
          offer(
            { ...def, group: "opening" },
            { key: `place~${one.id}`, label: `${def.label}: ${one.label}`, place: one.id },
          );
      }
      if (cya.concede)
        offer(
          {
            id: "concede",
            label: cya.concede.label,
            text: cya.concede.text,
            group: "leave",
            uses: "free",
            at: "nobody",
            words: "optional",
          },
          { built: "concede" },
        );
    }
    if (chase && cya.chase)
      offer(
        { id: "run", label: cya.chase.run.label, text: cya.chase.run.text, group: "act", uses: "main", at: "nobody" },
        { built: "run" },
      );
    return offers;
  }

  private tend(
    units: readonly CyaUnit[],
    unit: CyaUnit,
    arm: CyaArm,
    offer: (def: RulesetCyaAction, over: Partial<Offer> & { key: string; label: string }) => void,
  ) {
    const { weapons } = this.cya;
    const data = fighterData(unit);
    const jammed = data.jammed?.includes(arm.id);
    const left = data.shots?.[arm.id] ?? arm.shots;
    const spare = this.fighters.spare(units, unit, arm);
    const plain = { group: "act" as const, uses: "main" as const, at: "nobody" as const };
    if (jammed && weapons?.clear)
      offer(
        { id: "clear", ...plain, ...weapons.clear },
        { key: `clear~${arm.id}`, label: `${weapons.clear.label}: ${arm.label}`, arm, built: "clear" },
      );
    else if (arm.shots && left! < arm.shots && weapons?.reload && spare !== 0)
      offer(
        {
          id: "reload",
          ...plain,
          label: weapons.reload.label,
          text: [weapons.reload.text, spare ? `${this.itemLabel(arm.ammo!)}: the party carries ${spare} more.` : ""]
            .filter(Boolean)
            .join(" "),
        },
        { key: `reload~${arm.id}`, label: `${weapons.reload.label}: ${arm.label}`, arm, built: "reload" },
      );
  }

  /** The weapons of friends who fell where somebody stands. */
  private leftLying(state: CyaState, unit: CyaUnit): Array<{ friend: CyaUnit; arm: CyaArm }> {
    const bare = this.cya.weapons?.bare.id;
    return state.units.flatMap((friend) =>
      friend.side === unit.side &&
      friend !== unit &&
      !friend.helper &&
      ["down", "dying", "dead"].includes(friend.out ?? "") &&
      friend.at === unit.at
        ? this.fighters
            .arms(friend)
            .filter((arm) => arm.id !== bare)
            .map((arm) => ({ friend, arm }))
        : [],
    );
  }

  private itemLabel(ref: string): string {
    const [catalog, entry] = ref.split("/");
    const kinds = this.definition.catalogs?.find((one) => one.id === catalog)?.entries;
    return kinds?.find((one) => one.id === entry)?.label ?? entry!;
  }

  /** What a hit takes, from the least to the most, where that is a number of its own. */
  private damage(unit: CyaUnit, def: RulesetCyaAction, arm?: CyaArm): [number, number] | undefined {
    if (this.cya.health.how !== "pool") return undefined;
    const said = def.win?.find((one) => one.harm !== undefined && !one.bands && one.to !== "actor")?.harm;
    const amount = said === "weapon" ? arm?.damage : said;
    if (!amount || amount.includes("margin") || !this.fighters.reads(amount)) return undefined;
    const least = this.fighters.amount(unit, amount, 0, () => 1, "least").total;
    const most = this.fighters.amount(unit, amount, 0, (sides) => sides, "most").total;
    return [Math.max(0, least), Math.max(0, most)];
  }

  /** Why a weapon cannot be used now. */
  private stuck(unit: CyaUnit, arm: CyaArm): "jammed" | "empty" | undefined {
    const data = fighterData(unit);
    if (data.jammed?.includes(arm.id)) return "jammed";
    return arm.shots && (data.shots?.[arm.id] ?? arm.shots) <= 0 ? "empty" : undefined;
  }

  /** The ruleset's plain blow with what is in hand: the first there is. */
  private get blow(): RulesetCyaAction | undefined {
    return this.cya.actions.find((one) => one.weapon === "melee" && one.group === "attack" && !one.needs);
  }

  /** Whether somebody is there to be struck, once the party has gone to them. */
  private awaits(state: CyaState, unit: CyaUnit, def: RulesetCyaAction): boolean {
    return (
      def.at !== "ally" &&
      this.cya.actions.some((one) => one.at === "zone") &&
      state.units.some((one) => one.side !== unit.side && !one.out && cyaDistance(state, unit.at, one.at) > 0)
    );
  }

  /** Whether a friend this would help lies out of reach. */
  private liesElsewhere(state: CyaState, unit: CyaUnit, def: RulesetCyaAction): boolean {
    return state.units.some(
      (one) =>
        one !== unit &&
        one.side === unit.side &&
        (one.out === "down" || one.out === "dying") &&
        cyaDistance(state, unit.at, one.at) > (def.reach ?? 0) &&
        !(def.needs && def.needs.on !== "actor" && this.fighters.holds(one, def.needs.condition) === !!def.needs.not),
    );
  }

  /** Whether what a move did to somebody's next roll is on them still. */
  private lies(by: CyaUnit, def: RulesetCyaAction, effect: RulesetCyaEffect, target: CyaUnit): boolean {
    const key = `${by.id}:${def.id}:${effect.next!.for}`;
    return !!fighterData(target).leans?.some((one) => one.key === key);
  }

  private held(unit: CyaUnit): boolean {
    return this.fighters.traits(unit).some((one) => one.held || one.helpless);
  }

  private near(unit: CyaUnit, opening: CyaOpening): boolean {
    return !opening.at || !unit.at || opening.at === unit.at;
  }

  /** How far a weapon has to reach: the ladder step it takes, or null when it cannot. */
  private step(state: CyaState, unit: CyaUnit, other: CyaUnit, reach: number): number | null {
    const away = cyaDistance(state, unit.at, other.at);
    if (away <= reach) return 0;
    const steps = this.cya.range?.steps ?? [];
    for (let at = 1; at <= steps.length; at++) if (away <= Math.max(1, reach) * 2 ** at) return at;
    return null;
  }

  /** The move that costs a bonus action and no roll, while they can still make it. */
  private stride(ctx: CyaContext, unit: CyaUnit): RulesetCyaAction | undefined {
    const { turn } = ctx.state;
    if (unit.side !== "party" || turn?.unit !== unit.id || turn.bonus < 1 || notes(ctx.state).chase) return undefined;
    if (fighterData(unit).grip || this.held(unit)) return undefined;
    return this.cya.actions.find(
      (one) =>
        one.at === "zone" &&
        one.uses === "bonus" &&
        walksOnly(one) &&
        !one.cost &&
        !one.needs &&
        !one.has &&
        !one.times &&
        !one.stands &&
        one.by !== "foe",
    );
  }

  /** Whom a blow or a helping hand reaches after a step to where they are: going there first was a choice of its own that
   *  nobody ever made otherwise. */
  private walkTo(ctx: CyaContext, unit: CyaUnit, def: RulesetCyaAction, arm?: CyaArm): string[] {
    const blow = def.group === "attack" && !!arm && arm.range === undefined && def.at !== "ally";
    if (def.uses !== "main" || !(blow || def.fallen) || !this.stride(ctx, unit)) return [];
    const { zones, units } = ctx.state;
    const next = zones.find((one) => one.id === unit.at)?.next ?? zones.map((one) => one.id);
    return next
      .filter((at) => at !== unit.at)
      .flatMap((at) =>
        this.targets(ctx, { ...unit, at }, def, arm).filter((id) => {
          const one = units.find((other) => other.id === id);
          return !!one && one.id !== unit.id && one.at === at && (!blow || one.side !== unit.side);
        }),
      );
  }

  private targets(ctx: CyaContext, unit: CyaUnit, def: RulesetCyaAction, arm?: CyaArm): string[] {
    const { state } = ctx;
    if (def.at === "zone") {
      const here = state.zones.find((one) => one.id === unit.at);
      return (here?.next ?? state.zones.map((one) => one.id)).filter((id) => id !== unit.at);
    }
    if (def.at === "opening")
      return (
        state.openings
          .filter((one) => !one.hidden && (one.at === undefined || this.near(unit, one)))
          // What a foe simply is cannot be cleared away, only what somebody made.
          .filter((one) => !(one.data?.own && removes(def)))
          .map((one) => one.id)
      );
    if (def.at === "nobody" || def.at === "self") return [];
    const side = state.units.filter((one) =>
      def.at === "anyone"
        ? one !== unit
        : def.at === "ally"
          ? // (nobody lends themselves a hand: help that rolls nothing and costs nothing is for somebody else)
            one.side === unit.side && (def.fallen || (!def.check && !def.cost) ? one !== unit : true)
          : one.side !== unit.side,
    );
    return side
      .filter((one) => (def.fallen ? one.out === "down" || one.out === "dying" : !one.out))
      .filter((one) => {
        const reach =
          arm && (def.check?.weapon || def.weapon || arm.range !== undefined) ? (arm.range ?? 0) : (def.reach ?? 0);
        if (this.step(state, unit, one, reach) === null) return false;
        if (arm?.range === undefined && cyaDistance(state, unit.at, one.at) > reach) return false;
        if (def.needs && def.needs.on !== "actor" && this.fighters.holds(one, def.needs.condition) === !!def.needs.not)
          return false;
        // Nobody unhurt is bandaged.
        if (!def.fallen && def.win?.length && def.win.every((win) => win.heal !== undefined && win.to !== "actor"))
          if (this.fighters.part(one) >= 1) return false;
        return !def.versus || this.bulk(unit, one, def) <= def.versus.most;
      })
      .map((one) => one.id);
  }

  private bulk(unit: CyaUnit, other: CyaUnit, def: RulesetCyaAction): number {
    if (!def.versus) return 0;
    return Math.max(0, this.fighters.value(other, def.versus.number) - this.fighters.value(unit, def.versus.number));
  }

  private stunts(unit: CyaUnit, on: "attack" | "defend" | "other") {
    const kinds = ["attack", "defend", "other"];
    return (this.cya.bonuses ?? []).flatMap((from, list) =>
      this.fighters.rows(unit, from.list).flatMap((row, at) => {
        const skill = this.fighters.skillNamed(row[from.skill]);
        const bonus = Number(row[from.bonus]);
        const label = String(row[from.name] ?? "").trim();
        if (!skill || !bonus || !label) return [];
        const helps = from.on ? String(row[from.on] ?? "") : "";
        if (kinds.includes(helps) && helps !== on) return [];
        return [
          {
            id: `stunt~${list}~${at}`,
            skill,
            bonus,
            label,
            text: from.text ? String(row[from.text] ?? "") : "",
            hurt: !!from.against && row[from.against] === "hurt",
          },
        ];
      }),
    );
  }

  /** Whether somebody bears a wound that lasts, or is at half of what they can take. */
  private wounded(unit: CyaUnit): boolean {
    const { health } = this.cya;
    if (health.how !== "boxes") return this.fighters.part(unit) <= 0.5;
    const live = this.fighters.live(unit);
    const { boxes } = fighterData(unit);
    return health.consequences.some(
      ({ track }) => !!boxes?.[track]?.some(Boolean) || (live?.tracks.find((one) => one.id === track)?.value ?? 0) > 0,
    );
  }

  private extras(
    unit: CyaUnit,
    def: RulesetCyaAction,
    choices: CyaCheckOf[],
    arm: CyaArm | undefined,
    hurt: string[],
  ): CyaOption[] {
    const extras: CyaOption[] = (def.extras ?? [])
      .filter((one) => one.when === undefined || this.fighters.value(unit, one.when) > 0)
      .map((one) => ({
        id: one.id,
        label: one.label,
        ...(one.text ? { text: one.text } : {}),
        ...(cyaLeanWords(this.definition, one) ? { chance: cyaLeanWords(this.definition, one) } : {}),
        ...(one.cost ? { cost: this.price(one.cost) } : {}),
        ...(one.cost && !this.affords(unit, one.cost) ? { off: "cost" } : {}),
      }));
    for (const stunt of def.check ? this.stunts(unit, def.group === "attack" ? "attack" : "other") : [])
      if (choices.some((one) => one.type === "skill" && one.id === stunt.skill))
        extras.push({
          id: stunt.id,
          label: stunt.label,
          ...(stunt.text ? { text: stunt.text } : {}),
          chance: `+${stunt.bonus} on ${this.fighters.label("skill", stunt.skill)}`,
          // One for those already hurt, with nobody like that in reach.
          ...(stunt.hurt ? (hurt.length ? { only: hurt } : { off: "unhurt" }) : {}),
        });
    const left = arm?.shots ? (fighterData(unit).shots?.[arm.id] ?? arm.shots) : (arm?.volley ?? 1);
    if (def.check?.weapon && arm?.volley && this.cya.weapons?.volley)
      for (let shots = 2; shots <= Math.min(arm.volley, left); shots++)
        extras.push({ id: `volley~${shots}`, label: `${this.cya.weapons.volley} ×${shots}`, chance: "−1d" });
    return extras;
  }

  private counter(cost: RulesetCyaMark): string {
    const { tracks, pools } = this.definition.sheet.live;
    const id = cost.track ?? cost.pool!;
    return (cost.track ? tracks : pools).find((one) => one.id === id)?.label ?? id;
  }
  private price(cost: RulesetCyaMark): string {
    return `${this.counter(cost)} ${cost.by < 0 ? "−" : "+"}${Math.abs(cost.by)}`;
  }
  /** Whether a counter has as much to give, or as much room left to take it. */
  private affords(unit: CyaUnit, cost: RulesetCyaMark): boolean {
    const live = this.fighters.live(unit);
    if (!live || !cost.by) return true;
    if (cost.pool) {
      const pool = live.pools.find((one) => one.key === cost.pool);
      const left = (pool?.value ?? 0) + cost.by;
      return cost.by < 0 ? left >= 0 : !!pool && left <= pool.max - pool.sealed;
    }
    const track = live.tracks.find((one) => one.id === cost.track);
    const at = (track?.value ?? 0) + cost.by;
    return !!track && at >= track.min && at <= track.max;
  }

  /** Whether what an action and the extras picked with it cost can be paid, one after the other as `act` pays them. */
  covers(ctx: CyaContext, unit: CyaUnit, action: CyaAction, pick: { extras?: string[] }): boolean {
    const def = this.offers(ctx, unit).find((one) => one.menu.id === action.id)?.def;
    const costs = [
      ...(def?.cost ?? []),
      ...(def?.extras ?? []).flatMap((one) => (one.cost && pick.extras?.includes(one.id) ? [one.cost] : [])),
    ];
    // Paid on a copy: a counter that comes to its end may start over, or move another.
    const trial = { ...unit, data: { ...unit.data } };
    return costs.every((cost) => {
      if (!this.affords(trial, cost)) return false;
      this.move(trial, cost);
      return true;
    });
  }

  private move(unit: CyaUnit, mark: RulesetCyaMark): void {
    if (mark.pool)
      this.fighters.sheet(unit, { op: mark.by < 0 ? "spend" : "restore", pool: mark.pool, amount: Math.abs(mark.by) });
    else this.fighters.sheet(unit, { op: "track", track: mark.track!, by: mark.by });
  }

  /** How often somebody could pay it. */
  private payments(unit: CyaUnit, cost: RulesetCyaMark): number {
    let times = 0;
    while (times < 3 && cost.by && this.affords(unit, { ...cost, by: cost.by * (times + 1) })) times++;
    return times;
  }

  /** Moves a counter on a sheet, and what comes of one at its end. */
  private mark(ctx: CyaContext, unit: CyaUnit, mark: RulesetCyaMark, quiet = false): void {
    if (!mark.by || !this.fighters.live(unit)) return;
    const { pools, tracks } = this.fighters.live(unit)!;
    const was = (mark.pool ? pools.find((one) => one.key === mark.pool) : tracks.find((one) => one.id === mark.track))
      ?.value;
    this.move(unit, mark);
    this.fighters.refresh(unit);
    if (!quiet)
      ctx.log({
        actor: unit.id,
        code: "marks",
        values: { counter: this.counter(mark), by: `${mark.by > 0 ? "+" : "−"}${Math.abs(mark.by)}`, was: was ?? 0 },
      });
    for (const end of this.cya.ends) {
      if (end.track !== mark.track || unit.out) continue;
      const at = this.fighters.live(unit)!.tracks.find((one) => one.id === end.track);
      if (!at || (end.at === "max" ? at.value < at.max : at.value > at.min)) continue;
      this.fall(ctx, unit, end);
    }
  }

  /** Takes somebody out with what the ruleset writes on them for it. */
  private fall(
    ctx: CyaContext,
    unit: CyaUnit,
    how: Omit<RulesetCyaZero, "out"> & { out: NonNullable<CyaUnit["out"]> },
  ): void {
    for (const id of how.conditions ?? []) this.fighters.hold(unit, id, true);
    for (const [state, value] of Object.entries(how.states ?? {}))
      this.fighters.sheet(unit, { op: "state", state, value });
    if (how.out === "dead") this.died(unit);
    if (how.out === "dying") {
      fighterData(unit).fell = ctx.state.round;
      delete fighterData(unit).steady;
    }
    this.fighters.refresh(unit);
    cyaTakeOut(ctx, unit, how.out);
  }

  /** Out of danger: no longer dying, only down, on the sheet as on the screen (he was "Dying" to the end of the fight and after it). */
  private steadied(unit: CyaUnit): void {
    const { health } = this.cya;
    fighterData(unit).steady = true;
    if (unit.out !== "dying") return;
    unit.out = "down";
    if (health.how !== "pool" || !health.zeroMajor) return;
    const { zero, zeroMajor } = health;
    for (const id of zeroMajor.conditions ?? [])
      if (!zero.conditions?.includes(id) && this.fighters.holds(unit, id)) this.fighters.hold(unit, id, false);
    for (const [state, value] of Object.entries(zero.states ?? {}))
      this.fighters.sheet(unit, { op: "state", state, value });
  }

  /** Up again: what falling wrote on them goes. The wound that felled them stays. */
  private risen(unit: CyaUnit): void {
    const { health } = this.cya;
    if (health.how === "steps") return;
    delete fighterData(unit).steady;
    const wound = health.how === "pool" ? (health.major?.conditions ?? []) : [];
    const ways = health.how === "pool" ? [health.zero, health.zeroMajor, health.major?.fails] : [health.zero];
    this.unwrite(unit, ways, wound);
  }

  /** Takes off somebody what a fall wrote on them. */
  private unwrite(
    unit: CyaUnit,
    ways: ReadonlyArray<{ conditions?: readonly string[]; states?: Readonly<Record<string, string>> } | undefined>,
    stays: readonly string[] = [],
  ): void {
    for (const way of ways) {
      for (const id of way?.conditions ?? [])
        if (!stays.includes(id) && this.fighters.holds(unit, id)) this.fighters.hold(unit, id, false);
      for (const id of Object.keys(way?.states ?? {})) {
        const usual = this.definition.sheet.live.states.find((one) => one.id === id);
        if (usual) this.fighters.sheet(unit, { op: "state", state: id, value: usual.default ?? usual.values[0]! });
      }
    }
  }

  /** The dead are only dead: "Dying. Unconscious. Dead" stood together on the sheet. */
  private died(unit: CyaUnit): void {
    const { health } = this.cya;
    if (health.how !== "pool") return;
    const dead = health.dead ?? [];
    for (const id of [...(health.zero.conditions ?? []), ...(health.zeroMajor?.conditions ?? [])])
      if (dead.length && !dead.includes(id) && this.fighters.holds(unit, id)) this.fighters.hold(unit, id, false);
    for (const id of dead) this.fighters.hold(unit, id, true);
  }

  /** What the party's guns fired and have left, for the story's own books. */
  rounds(state: CyaState): { lines: string[]; taken: CyaRoundsTaken[] } {
    const taken: CyaRoundsTaken[] = [];
    const gone = (stack: string) => taken.find((one) => one.stack === stack)?.quantity ?? 0;
    const lines = state.units.flatMap((unit) => {
      if (unit.side !== "party" || unit.helper) return [];
      const owed = new Map<string, number>();
      const { fired, shots } = fighterData(unit);
      const said = this.fighters.arms(unit, true).flatMap((arm) => {
        const spent = fired?.[arm.id];
        if (!spent || !arm.shots) return [];
        if (arm.ammo) owed.set(arm.ammo, (owed.get(arm.ammo) ?? 0) + spent);
        const said = this.fighters.thrown(arm)
          ? `${unit.name} threw the ${arm.label}${spent === 1 ? "" : ` ${spent} times`}.`
          : `${unit.name} fired ${spent} ${spent === 1 ? "shot" : "shots"} with the ${arm.label}.`;
        if (arm.ammo) return [said];
        return [`${said} It has ${shots?.[arm.id] ?? arm.shots} of ${arm.shots} left loaded.`];
      });
      // ponytail: the weapon is taken as loaded again after a fight, so one whose holder carries nothing more begins the
      // next one full. Keeping what is in it on its own stack (`loaded`) is the next step if that ever matters.
      for (const [ammo, spent] of owed) {
        const carried = this.fighters.rounds(unit, ammo);
        const before = carried.reduce((sum, one) => sum + one.quantity - gone(one.stack!.id), 0);
        let left = Math.min(spent, before);
        if (left)
          said.push(`${GAME_SPENT_LINE}${this.itemLabel(ammo)} x${left}, ${before - left} left in all their bags.`);
        for (const { stack, quantity } of carried) {
          const some = Math.min(left, quantity - gone(stack!.id));
          if (some <= 0) continue;
          const known = taken.find((one) => one.stack === stack!.id);
          if (known) known.quantity += some;
          else taken.push({ stack: stack!.id, quantity: some });
          left -= some;
        }
      }
      return said;
    });
    return { lines, taken };
  }

  /** After a lost fight nobody of the party is lost for good: what took them leaves them beaten, at the last of what they
   *  have. (the wood kept both for ever, and the next page had to go on with them.) */
  spare(state: CyaState): void {
    const { health, ends } = this.cya;
    const { fighters } = this;
    for (const unit of state.units) {
      if (unit.side !== "party" || !unit.out || unit.out === "fled" || unit.out === "conceded") continue;
      unit.spared = true;
      if (unit.helper) continue;
      const mortal = unit.out === "dead" || unit.out === "dying";
      // The log had them die, and the next page has them wake: it is said here.
      if (mortal) cyaContext(state).log({ actor: unit.id, code: "lives", tone: "good" });
      const ways: Array<{ conditions?: readonly string[]; states?: Readonly<Record<string, string>> }> = [];
      for (const end of ends) {
        const at = fighters.live(unit)?.tracks.find((one) => one.id === end.track);
        if (!at || (end.at === "max" ? at.value < at.max : at.value > at.min)) continue;
        fighters.sheet(unit, { op: "track", track: end.track, by: end.at === "max" ? -1 : 1 });
        ways.push(end);
      }
      if (health.how === "pool") {
        const { dead, whole, zeroMajor, zero } = health;
        ways.push(
          zero,
          ...(whole ? [whole] : []),
          ...(zeroMajor ? [zeroMajor] : []),
          ...(dead ? [{ conditions: dead }] : []),
        );
        const left = fighters.live(unit)?.pools.find((one) => one.key === health.pool)?.value;
        if (left !== undefined && left < 1)
          fighters.sheet(unit, { op: "restore", pool: health.pool, amount: 1 - left, magical: true });
      }
      this.unwrite(unit, ways);
      // Who was all but killed bears a wound that says so, where the ruleset has one.
      if (mortal && health.how === "pool")
        for (const id of health.major?.conditions ?? [])
          if (!this.cya.conditions.some((one) => one.id === id)) fighters.hold(unit, id, true);
      this.sorelyHurt(unit);
      fighters.refresh(unit);
    }
  }

  // ── Who does what by themselves ──

  choose(ctx: CyaContext, unit: CyaUnit, actions: CyaAction[]) {
    const { state } = ctx;
    const offers = new Map(this.offers(ctx, unit).map((offer) => [offer.menu.id, offer]));
    const open = actions.filter((one) => !one.off && offers.has(one.id));
    const enemies = cyaFoesOf(state, unit);
    if (!enemies.length) return null;
    const { foe } = fighterData(unit);
    if (unit.helper && this.cya.health.how === "steps") {
      const hand = open[0];
      const beside = hand?.targets?.ids.filter((id) => id !== unit.id && !ctx.unit(id)?.helper) ?? [];
      return hand && beside.length ? { action: hand.id, targets: [beside[ctx.roll(beside.length) - 1]!] } : null;
    }
    const { chase } = notes(state);
    const saves = chase ? null : this.saves(ctx, unit, open, offers);
    if (saves) return saves;
    const shot = this.shot(unit, offers);
    // Somebody whose gun does more than their fists loads it, or goes nearer to shoot, before they run up to anybody.
    const runsUp = (one: CyaAction) => !!one.targets?.walk && one.targets.walk.length === one.targets.ids.length;
    const hits = open.filter(
      (one) =>
        one.group === "attack" &&
        one.targets?.ids.length &&
        !(shot && runsUp(one) && this.worth(unit, offers.get(one.id)!) * 3 < shot.worth),
    );
    const run = open.find((one) => one.id === "run");
    if (chase && run && (chase.side === unit.side || !hits.length)) return { action: "run" };
    // Everything on a foe's list counts, not only its blows: a spell, a taunt, growing back, helping its own.
    const moves = foe || !hits.length ? open.filter((one) => /^move\d/u.test(one.id)) : hits;
    const walk = open.find((one) => offers.get(one.id)!.def.at === "zone");
    const near = [...enemies].sort((a, b) => cyaDistance(state, unit.at, a.at) - cyaDistance(state, unit.at, b.at))[0]!;
    const away = cyaDistance(state, unit.at, near.at);
    // Somebody who fights best from afar goes only as near as they shoot well from, before the shot and not after it.
    const to =
      walk && !(shot && this.step(state, unit, near, shot.reach) === 0)
        ? cyaStepTo(state, unit.at, near.at)
        : undefined;
    const nearer = walk && to && walk.targets?.ids.includes(to) ? { action: walk.id, targets: [to] } : null;
    // Up to them first, then the blow: somebody with an axe ducked and shouted from across the room instead.
    if (nearer && walk!.uses === "bonus" && (!hits.length || (shot && away > 1))) return nearer;
    if (nearer && walk!.uses === "main" && !hits.length && (!moves.length || ctx.roll(3) > 1)) return nearer;
    // An empty gun is loaded, or a jammed one cleared, while nobody is on them yet.
    const ready =
      !hits.length && away > 0 && open.find((one) => ["reload", "clear"].includes(offers.get(one.id)!.built!));
    if (ready) return { action: ready.id };
    if (moves.length) {
      if (foe) {
        const surely = cyaResolve(unit);
        const likely = this.likely(ctx, unit, moves, offers);
        // What still lies on somebody from this very move would only be said again.
        const fresh = likely.filter((one) => {
          const { def, move } = offers.get(one.action.id)!;
          const does = [...(def.win ?? []), ...(move?.also ?? [])];
          return (
            !does.length ||
            !one.target ||
            !does.every((effect) => effect.next && this.lies(unit, def, effect, one.target!))
          );
        });
        const picked = drawBy(ctx, fresh.length ? fresh : likely, (one) => Math.pow(one.score, surely));
        cyaDid(unit, picked.action.id);
        return { action: picked.action.id, ...(picked.target ? { targets: [picked.target.id] } : {}) };
      }
      const weight = (one: CyaAction) => Math.max(1, this.worth(unit, offers.get(one.id)!));
      const picked = [...moves].sort((a, b) => weight(b) - weight(a))[0]!;
      const { ids = [], walk = [] } = picked.targets ?? {};
      const target = [...ids].sort(
        (a, b) =>
          Number(walk.includes(a)) - Number(walk.includes(b)) ||
          this.fighters.part(ctx.unit(a)!) - this.fighters.part(ctx.unit(b)!),
      )[0];
      return { action: picked.id, ...(target ? { targets: [target] } : {}) };
    }
    return nearer;
  }

  /** The attack from afar somebody fights with, where it is worth as much to them as what they could do up close. */
  private shot(unit: CyaUnit, offers: ReadonlyMap<string, Offer>): { reach: number; worth: number } | null {
    const far: Array<{ reach: number; worth: number }> = [];
    let close = 0;
    const attacks = [...offers.values()].filter(({ def, menu }) => def.group === "attack" && menu.off !== "cost");
    for (const offer of attacks) {
      if (!offer.def.win?.some((one) => one.harm !== undefined && one.to !== "actor")) continue;
      const reach = offer.arm?.range ?? offer.def.reach ?? 0;
      const worth = this.worth(unit, offer) * (offer.move?.weight ?? 3);
      if (reach > 0) far.push({ reach, worth });
      else close = Math.max(close, worth);
    }
    // What they could do up close is not on offer while nobody is there.
    const { foe } = fighterData(unit);
    if (foe)
      for (const move of foe.moves) {
        const def = this.cya.actions.find((one) => one.id === move.action);
        const hurts = def?.group === "attack" && def.win?.some((one) => one.harm !== undefined);
        if (!hurts || (move.range ?? def.reach ?? 0) > 0) continue;
        const arm = { skill: move.skill ?? def.check?.skills?.[0] ?? "any", damage: move.damage ?? "margin" } as CyaArm;
        close = Math.max(close, this.worth(unit, { def, arm, move } as Offer) * move.weight);
      }
    else {
      const blow = this.blow;
      for (const arm of blow ? this.fighters.arms(unit) : [])
        if (arm.range === undefined) close = Math.max(close, this.worth(unit, { def: blow!, arm } as Offer) * 3);
    }
    const best = far.sort((a, b) => b.worth - a.worth)[0];
    return best && best.worth >= 0.7 * close ? best : null;
  }

  /** A friend who is dying is helped before anybody is struck, by whoever is best at it and can still get to them. */
  private saves(ctx: CyaContext, unit: CyaUnit, open: readonly CyaAction[], offers: ReadonlyMap<string, Offer>) {
    if (unit.side !== "party" || fighterData(unit).foe) return null;
    const { state } = ctx;
    const dying = state.units.filter((one) => one.side === "party" && one.out === "dying" && !fighterData(one).steady);
    if (!dying.length) return null;
    const def = this.cya.actions.find((one) => one.at === "ally" && one.fallen && one.win?.some((win) => win.steady));
    if (!def || !offers.has(def.id)) return null;
    const skill = (one: CyaUnit) => (def.check ? (this.fighters.choices(one, def.check)[0]?.value ?? 0) : 0);
    const comes = (one: CyaUnit) => state.order.indexOf(one.id) >= state.next;
    const steps = Number(this.cya.actions.some((one) => one.at === "zone" && one.uses !== "main"));
    const reaches = (one: CyaUnit, friend: CyaUnit) =>
      cyaDistance(state, one.at, friend.at) <= (def.reach ?? 0) + steps;
    const help = open.find((one) => one.id === def.id);
    const walk = open.find((one) => offers.get(one.id)!.def.at === "zone");
    for (const friend of dying) {
      const better = cyaIn(state, "party").some(
        (one) =>
          one !== unit &&
          !fighterData(one).foe &&
          one.run === "auto" &&
          reaches(one, friend) &&
          (skill(one) > skill(unit) || (skill(one) === skill(unit) && one.id < unit.id)) &&
          // There is time until the next round's end for somebody who has only just fallen.
          (comes(one) || fighterData(friend).fell === state.round),
      );
      if (better) continue;
      if (help?.targets?.ids.includes(friend.id)) return { action: help.id, targets: [friend.id] };
      const to = cyaStepTo(state, unit.at, friend.at);
      if (walk && to && walk.targets?.ids.includes(to) && cyaDistance(state, unit.at, friend.at) > (def.reach ?? 0))
        return { action: walk.id, targets: [to] };
    }
    return null;
  }

  /**
   * What a foe would do next in a fight told in the story, in words for the Game Master, the likeliest first. `left` is
   * how much of it the story has left, 0 to 1, and `page` what was told last: a move named there was just done.
   */
  foresee(
    state: CyaState,
    id: string,
    told: { left: number; page: string },
    count: number,
  ): Array<{ text: string; action: string; target?: string }> {
    const now = structuredClone(state);
    const ctx: CyaContext = {
      state: now,
      roll: () => 1,
      log: () => undefined,
      ask: () => undefined,
      unit: (one) => now.units.find((unit) => unit.id === one),
    };
    const unit = ctx.unit(id);
    if (!unit) return [];
    const offers = new Map(this.offers(ctx, unit).map((offer) => [offer.menu.id, offer]));
    const moves = [...offers.values()].filter((one) => one.move && !one.menu.off).map((one) => one.menu);
    const page = told.page.toLowerCase();
    const before = moves.find((one) => page.includes(one.label.toLowerCase()));
    if (before) cyaDid(unit, before.id);
    const seen = new Set<string>();
    return this.likely(ctx, unit, moves, offers, (one) => (one === unit ? told.left : this.fighters.part(one)))
      .filter((one) => !seen.has(one.action.id) && !!seen.add(one.action.id))
      .slice(0, count)
      .map(({ action, target, why }) => {
        const text = offers.get(action.id)!.move?.text;
        const who = target?.name ?? "";
        const said = {
          habit: "",
          itself: "",
          hurt: `${who} is hurt`,
          threat: `${who} is the most dangerous to it`,
          revenge: `${who} struck it last`,
          opening: `${who} is held or shaken`,
          finish: `${who} is nearly done for`,
          hinder: `to hold ${who} back`,
          helps: `to help ${who}`,
          worth: `${who} is where it does the most`,
        }[why];
        return {
          text: `${action.label}${who ? ` at ${who}` : ""}${said ? ` (${said})` : text ? ` (${text})` : ""}`,
          action: action.id,
          ...(target ? { target: target.id } : {}),
        };
      });
  }

  /** What a foe is about to do, the likeliest first. */
  private likely(
    ctx: CyaContext,
    unit: CyaUnit,
    moves: readonly CyaAction[],
    offers: ReadonlyMap<string, Offer>,
    part = (one: CyaUnit) => this.fighters.part(one),
  ) {
    const facts = moves.map((action) => {
      const { move, def, arm } = offers.get(action.id)!;
      const effects = [...(def.win ?? []), ...(move?.also ?? [])];
      const theirs = effects.filter((one) => one.to === "target" || one.to === "target-side");
      const amounts = theirs.flatMap(({ harm }) =>
        harm === undefined ? [] : [harm === "weapon" ? (move?.damage ?? arm?.damage ?? "1") : harm],
      );
      // Harm that is no number (a mark on the sheet) counts as one.
      const harm =
        theirs.filter((one) => one.mark).length +
        amounts.reduce(
          (sum, one) =>
            sum + (this.fighters.reads(one) ? this.fighters.amount(unit, one, 2, (sides) => (sides + 1) / 2).total : 1),
          0,
        );
      return { action, weight: move?.weight ?? 3, harm, ...cyaMoveHinders(effects) };
    });
    const worth = this.expects(ctx, unit, moves);
    const most = Math.max(1e-6, ...facts.map((one) => one.harm));
    return cyaLikely(
      ctx,
      unit,
      facts.map((one) => ({
        ...one,
        harm: one.harm / most,
        ...(worth ? { worth: worth.get(one.action.id) } : {}),
      })),
      part,
    );
  }

  /**
   * What each move is likely to achieve against each target: it is played a number of times on a copy of the fight, by
   * the same rules and against the same answers as the real thing, and what comes of it is averaged. So the chance to
   * hit, armor, what somebody resists, healing and a lift for its own side count in every system alike.
   */
  private expects(
    ctx: CyaContext,
    unit: CyaUnit,
    moves: readonly CyaAction[],
  ): Map<string, Record<string, number>> | null {
    if (!cyaReckons(unit)) return null;
    const pairs = moves.flatMap((action) =>
      (action.targets?.ids ?? [""]).map((target) => ({ action, target: target as string })),
    );
    if (pairs.length < 2) return null;
    return this.tried(ctx.state, unit, pairs, Math.max(8, Math.min(32, Math.floor(240 / pairs.length))));
  }

  private tried(
    state: CyaState,
    unit: CyaUnit,
    pairs: ReadonlyArray<{ action: CyaAction; target: string }>,
    tries: number,
  ): Map<string, Record<string, number>> {
    const before = state.units.map((one) => this.stands(one));
    const edges = this.edges(state, unit);
    const found = new Map<string, Record<string, number>>();
    for (const { action, target } of pairs) {
      let sum = 0;
      for (let at = 0; at < tries; at++) {
        const copy = this.once(state, unit, action, target, at);
        copy.units.forEach((one, index) => {
          const change = this.stands(one) - before[index]!;
          sum += one.side === unit.side ? change : -change;
        });
        sum += 0.12 * (this.edges(copy, unit) - edges);
      }
      found.set(action.id, { ...found.get(action.id), [target]: sum / tries });
    }
    return found;
  }

  /** One action played to its end on a copy of the fight. */
  private once(state: CyaState, unit: CyaUnit, action: CyaAction, target: string, at: number): CyaState {
    const copy = triedOut(state, at);
    const seen = cyaContext(copy);
    this.act(seen, seen.unit(unit.id)!, action, target ? { targets: [target] } : {});
    for (let step = 0; copy.asking && step < 20; step++) {
      const { asking } = copy;
      const options = asking.options.filter((one) => !one.off);
      const best = options.length > 1 ? this.decide(seen, asking, options) : "";
      const picked = options.find((one) => one.id === best) ?? options[0];
      copy.asking = null;
      if (picked) this.answer(seen, asking, picked);
    }
    return copy;
  }

  /**
   * How many of a kind would be an even fight for this party. A round of blows is tried out both ways on copies, with
   * what is struck back; numbers count twice, since more of them both strike more and last longer. The state has one foe.
   */
  even(state: CyaState): number {
    const ctx = cyaContext(structuredClone(state));
    const now = ctx.state;
    const [foe] = cyaIn(now, "foe");
    const party = cyaIn(now, "party").filter((one) => !one.helper);
    if (!foe || !party.length) return 0;
    const left = (one: CyaUnit) => (one.out ? 0 : this.fighters.part(one));
    const blows = (unit: CyaUnit) =>
      this.offers(ctx, unit).filter(({ menu, def }) => !menu.off && def.group === "attack" && menu.targets?.ids.length);
    /** Shares of somebody's health a round takes: of the foe's, and of the party's together. */
    const lost = { foe: 0, party: 0 };
    let dice = 0;
    const trade = (unit: CyaUnit, action: CyaAction, target: string, tries: number, share: number) => {
      for (let at = 0; at < tries; at++)
        this.once(now, unit, action, target, dice++).units.forEach((one, index) => {
          const before = now.units[index]!;
          if (!one.helper) lost[one.side] += (Math.max(0, left(before) - left(one)) * share) / tries;
        });
    };
    for (const unit of party) {
      const [best] = blows(unit).sort((a, b) => this.worth(unit, b) - this.worth(unit, a));
      if (best) trade(unit, best.menu, foe.id, 40, 1);
    }
    const moves = blows(foe)
      .sort((a, b) => (b.move?.weight ?? 3) - (a.move?.weight ?? 3))
      .slice(0, 4);
    const weights = moves.reduce((sum, one) => sum + (one.move?.weight ?? 3), 0);
    const often = fighterData(foe).foe?.attacks ?? this.cya.turn?.main ?? 1;
    // Enough of them that the rare heavy blow is in it: with a quarter of these, foes looked half as dangerous as they are.
    const tries = Math.max(8, Math.ceil(120 / Math.max(1, moves.length * party.length)));
    for (const { menu, move } of moves)
      for (const { id } of party) trade(foe, menu, id, tries, (often * (move?.weight ?? 3)) / weights / party.length);
    if (lost.party <= 0) return EVEN_MOST;
    return Math.min(EVEN_MOST, Math.sqrt((party.reduce((sum, one) => sum + left(one), 0) * lost.foe) / lost.party));
  }

  /** Uses of what is there to be made use of that a side has for nothing. */
  private edges(state: CyaState, unit: CyaUnit): number {
    return state.openings.reduce((sum, one) => sum + (one.free?.[unit.side] ?? 0), 0);
  }

  /** How well somebody stands, in shares of their health: what is left of them, and what helps or hampers them. */
  private stands(unit: CyaUnit): number {
    const data = fighterData(unit);
    const leaning = (one: { bonus?: number; dice?: number; dark?: number } | undefined) =>
      Math.sign((one?.dice ?? 0) + (one?.bonus ?? 0) - (one?.dark ?? 0));
    const marks =
      this.cya.health.how === "boxes"
        ? 0
        : unit.meters
            .filter((one) => one.tone === "bad" && one.max > 0)
            .reduce((sum, one) => sum + one.value / one.max, 0);
    return (
      this.fighters.part(unit) -
      marks -
      (unit.out ? 0.5 : 0) -
      0.3 * (data.lost ?? 0) +
      0.08 * (data.leans ?? []).reduce((sum, one) => sum + leaning(one), 0) +
      this.fighters
        .traits(unit)
        .reduce(
          (sum, one) =>
            sum + (one.helpless ? -0.5 : 0.15 * (leaning(one.own) + leaning(one.answers) - leaning(one.against))),
          0,
        )
    );
  }

  private worth(unit: CyaUnit, offer: Offer): number {
    const check = offer.def.check;
    const value = check ? (this.fighters.choices(unit, check, offer.arm)[0]?.value ?? 0) : 0;
    const hurts = offer.def.win?.find((one) => one.harm !== undefined)?.harm;
    const amount = hurts === "weapon" ? (offer.arm?.damage ?? "1") : (hurts ?? "0");
    const most = this.fighters.reads(amount)
      ? this.fighters.amount(unit, amount, 2, (sides) => (sides + 1) / 2).total
      : 1;
    // Giving up every defense for one blow is for somebody who can take the next one.
    const bare = offer.def.win?.some(
      ({ to, condition }) =>
        to === "actor" &&
        condition &&
        !condition.off &&
        (this.cya.conditions.find((one) => one.id === condition.id)?.answers?.bonus ?? 0) <= -5,
    );
    // Somebody who carries a weapon uses it, unless their fists are clearly better: a companion with a sword cane boxed.
    const armed = offer.arm && offer.arm.id !== this.cya.weapons?.bare.id ? 1.6 : 1;
    return Math.max(0, value) * Math.max(0.1, most) * armed * (bare && this.fighters.part(unit) < 0.7 ? 0.2 : 1);
  }

  decide(_ctx: CyaContext, asking: { kind: string; memo?: Record<string, unknown> }, options: CyaOption[]): string {
    const best = asking.memo?.best;
    if (typeof best === "string" && options.some((one) => one.id === best)) return best;
    return options[0]!.id;
  }

  // ── An action, step by step ──

  act(
    ctx: CyaContext,
    unit: CyaUnit,
    action: CyaAction,
    pick: { targets?: string[]; extras?: string[]; words?: string },
  ): void {
    const offer = this.offers(ctx, unit).find((one) => one.menu.id === action.id);
    if (!offer) return;
    const { state } = ctx;
    const data = fighterData(unit);
    const walked = pick.targets?.find((id) => offer.menu.targets?.walk?.includes(id));
    if (walked) {
      state.turn!.bonus -= 1;
      this.moveTo(ctx, unit, ctx.unit(walked)!.at!);
    }
    const key = offer.move ? offer.menu.id : offer.def.id;
    data.done = { ...data.done, [key]: add(data.done?.[key], 1) };
    // However many of a creature's moves are the same action, its own limit is on all of them.
    if (offer.move) data.done[offer.def.id] = add(data.done[offer.def.id], 1);
    if (offer.built) {
      for (const cost of offer.def.cost ?? []) this.mark(ctx, unit, cost);
      return this.built(ctx, unit, offer, pick.words);
    }
    if (offer.def.stakes && this.cya.dread)
      this.shaken(
        ctx,
        unit,
        this.plainCheck(ctx, unit, { saves: [this.cya.dread.save] }, offer.def.stakes, offer.menu.label).lost,
      );
    const aimed = pick.targets?.[0];
    const extras = pick.extras ?? [];
    const shots = Math.max(1, ...extras.filter((id) => id.startsWith("volley~")).map((id) => Number(id.slice(7))));
    const flow: Flow = {
      actor: unit.id,
      def: offer.def,
      name: offer.move?.label ?? (offer.arm && offer.def.check?.weapon ? offer.arm.label : offer.def.label),
      extras,
      more: shots - 1,
      dice: shots > 1 ? -1 : 0,
      paid: [],
      passed: [],
      ...(offer.arm ? { arm: offer.arm } : {}),
      ...(offer.move ? { move: offer.move } : {}),
      ...(offer.place ? { opening: offer.place } : {}),
      ...(pick.words ? { words: pick.words } : {}),
      ...(offer.def.at === "self" ? { target: unit.id } : {}),
      ...(aimed && offer.def.at === "zone" ? { zone: aimed } : {}),
      ...(aimed && offer.def.at === "opening" ? { opening: aimed } : {}),
      ...(aimed && offer.def.at !== "zone" && offer.def.at !== "opening" ? { target: aimed } : {}),
    };
    if (flow.opening && offer.def.at === "opening") {
      const on = state.openings.find((one) => one.id === flow.opening)?.on;
      if (on) flow.target = on;
    }
    if (offer.place) cyaUseOpening(state, offer.place, unit.side);
    const stunt = this.stunts(unit, offer.def.group === "attack" ? "attack" : "other").find((one) =>
      extras.includes(one.id),
    );
    const against = flow.target ? ctx.unit(flow.target) : undefined;
    if (stunt?.hurt && !(against && this.wounded(against)))
      ctx.log({
        actor: unit.id,
        ...(against ? { target: against.id } : {}),
        code: "no_use",
        values: { what: stunt.label },
      });
    else if (stunt) {
      flow.stunt = { label: stunt.label, bonus: stunt.bonus };
      const value = this.fighters.choices(unit, { skills: [stunt.skill], bonus: offer.def.check?.bonus })[0]!;
      flow.choice = value;
    } else {
      // What a told fight rolls it with where the player named one, learned or not.
      const [, type, id] = extras.find((one) => one.startsWith("with~"))?.split("~") ?? [];
      const check = offer.def.check;
      if (type === "skill" && id && check?.skills?.includes(id))
        flow.choice = this.fighters.choices(unit, { skills: [id], bonus: check.bonus })[0];
    }
    const pay = () => {
      for (const cost of offer.def.cost ?? []) this.mark(ctx, unit, cost);
      for (const one of offer.def.extras ?? []) if (one.cost && extras.includes(one.id)) this.mark(ctx, unit, one.cost);
    };
    if (walksOnly(offer.def)) {
      this.moveTo(ctx, unit, aimed!);
      return pay();
    }
    const taken = (offer.def.extras ?? []).filter((one) => extras.includes(one.id)).map((one) => one.label);
    ctx.log({
      actor: unit.id,
      ...(flow.target && flow.target !== unit.id ? { target: flow.target } : {}),
      code: flow.words ? "does_so" : "does",
      values: {
        action: offer.menu.label.replace(/ \(\d+\/\d+\)$/u, ""),
        ...(flow.words ? { words: flow.words } : {}),
        // (for the Game Master's account of the fight: the log shows them with the roll)
        ...(taken.length ? { with: taken.join(", ") } : {}),
      },
    });
    // What it costs comes after what it is: the Game Master's account gives each mark to the deed before it (a bargain's Burden was told as what the briars did).
    pay();
    const all = notes(state);
    all.flow = flow;
    all.todo = [{ do: "choose" }];
    this.go(ctx);
  }

  private built(ctx: CyaContext, unit: CyaUnit, offer: Offer, words?: string): void {
    const data = fighterData(unit);
    const { cya } = this;
    if (offer.built === "concede") return this.concede(ctx, unit, words);
    if (offer.built === "run") return this.run(ctx, unit);
    const arm = offer.arm!;
    if (offer.built === "take") {
      const friend = ctx.unit(offer.from!)!;
      const theirs = fighterData(friend);
      const own = this.fighters.arms(unit, true);
      let id = arm.id;
      while (own.some((one) => one.id === id)) id += "_";
      data.took = [...(data.took ?? []), { ...arm, id }];
      theirs.gave = [...(theirs.gave ?? []), arm.id];
      const left = theirs.shots?.[arm.id];
      if (left !== undefined) data.shots = { ...data.shots, [id]: left };
      if (theirs.jammed?.includes(arm.id)) data.jammed = [...(data.jammed ?? []), id];
      ctx.log({ actor: unit.id, target: friend.id, code: "takes_weapon", values: { weapon: arm.label } });
      return;
    }
    if (offer.built === "clear") {
      const check = cya.weapons?.clear?.check;
      if (check && !this.plainCheck(ctx, unit, check, undefined, undefined, arm).success) return;
      data.jammed = data.jammed?.filter((id) => id !== arm.id);
      ctx.log({ actor: unit.id, code: "clears", values: { weapon: arm.label }, tone: "good" });
      return;
    }
    const left = data.shots?.[arm.id] ?? arm.shots!;
    const spare = this.fighters.spare(ctx.state.units, unit, arm) ?? arm.shots!;
    const now = Math.min(arm.shots!, left + Math.min(spare, cya.weapons?.reload?.shots ?? arm.shots!));
    data.shots = { ...data.shots, [arm.id]: now };
    ctx.log({ actor: unit.id, code: "reloads", values: { weapon: arm.label, shots: now } });
  }

  private concede(ctx: CyaContext, unit: CyaUnit, words?: string): void {
    const { concede } = this.cya;
    if (!concede) return;
    if (words) ctx.log({ actor: unit.id, code: "does_so", values: { action: concede.label, words } });
    const times = 1 + (concede.perConsequence ? (fighterData(unit).consequences ?? 0) : 0);
    for (const one of concede.marks) this.mark(ctx, unit, { ...one, by: one.by * times });
    this.fall(ctx, unit, { out: "conceded", conditions: concede.conditions });
  }

  /** A check nobody answers and nothing is spent on: staying awake, holding on, getting over a wall. */
  private plainCheck(
    ctx: CyaContext,
    unit: CyaUnit,
    check: RulesetCyaCheck,
    stakes?: string,
    /** What asks for it, for the log. */ why?: string,
    /** The weapon it is about. */ arm?: CyaArm,
  ): CyaThrow & { lost: number } {
    const of = this.fighters.choices(unit, check, arm)[0]!;
    const own = this.lean(unit, "any", true, false, undefined, of.value);
    const thrown = throwCya(this.definition, { ...cyaThrowOf(of), ...own }, ctx.roll);
    const good = (unit.side === "party") === thrown.success;
    ctx.log({
      actor: unit.id,
      code: why ? "checks_for" : "checks",
      values: { check: of.label, ...(why ? { action: why } : {}) },
      rolls: [cyaRollCard(this.definition, unit.id, thrown, thrown.success)],
      tone: good ? "good" : "bad",
    });
    return { ...thrown, lost: this.marked(ctx, unit, of, thrown, stakes) };
  }

  /** What the ruleset marks for a roll by itself. Returns what was at stake and lost. */
  private marked(ctx: CyaContext, unit: CyaUnit, of: CyaCheckOf, thrown: CyaThrow, stakes?: string): number {
    if (!this.fighters.live(unit)) return 0;
    let lost = 0;
    for (const { mark, amount } of rulesetCheckMarks(
      cyaRulesOf(this.definition, of),
      of,
      cyaAsCheck(thrown),
      stakes,
      ctx.roll,
      (track) => this.fighters.value(unit, { track }),
    )) {
      lost = Math.max(lost, amount);
      this.mark(ctx, unit, {
        ...(mark.track ? { track: mark.track } : { pool: mark.pool }),
        by: mark.goes === "down" ? -amount : amount,
      });
    }
    return lost;
  }

  /** What somebody they go for makes of the roll: how they stand, how far off they are, who is in the way, and the weak
   *  spot found in them. */
  private against(
    state: CyaState,
    actor: CyaUnit,
    other: CyaUnit,
    def: RulesetCyaAction,
    arm: CyaArm | undefined,
    /** Answers of theirs that belong to this very blow. */
    answered = 0,
  ) {
    const { cya, definition, fighters } = this;
    const met = { dice: 0, bonus: 0, divide: 1, why: [] as CyaRollWhy[], said: [] as string[] } as {
      dice: number;
      bonus: number;
      divide: number;
      dc?: number;
      why: CyaRollWhy[];
      said: string[];
      weak?: string;
    };
    /** Dice for a reason, which the roll then says. */
    const because = (reason: Omit<CyaRollWhy, "dice">, by: number | undefined) => {
      if (!by) return;
      met.dice += by;
      met.why.push({ ...reason, dice: by });
    };
    for (const one of fighters.traits(other)) {
      if (one.against?.group && one.against.group !== def.group) continue;
      because({ label: one.label }, one.against?.dice);
      met.bonus += one.against?.bonus ?? 0;
    }
    if (def.versus) because({ code: "size" }, def.versus.dice * this.bulk(actor, other, def));
    if (arm?.range !== undefined) {
      const step = this.step(state, actor, other, arm.range) ?? 0;
      const label = step ? cya.range?.steps[step - 1] : undefined;
      const ladder = "difficultyLadder" in definition.resolution ? definition.resolution.difficultyLadder : undefined;
      const rung = ladder?.find((one) => one.label === label) as { dc?: number; divide?: number } | undefined;
      if (rung?.divide) met.divide = rung.divide;
      else if (rung?.dc !== undefined) met.dc = rung.dc;
      if (label) met.said.push(label);
      const near = cya.range?.near;
      if (near && cyaDistance(state, actor.at, other.at) <= near.zones && !step) because({ code: "near" }, near.dice);
      // Shot into a fight at close quarters, where a friend is as easily hit.
      if (def.group === "attack" && this.entangled(state, actor, other))
        because({ code: "crossfire" }, cya.weapons?.crossfire?.dice);
    } else if (cya.crowded && def.group === "attack") {
      const data = fighterData(other);
      if ((data.answered ?? 0) - answered >= Math.max(cya.crowded.after, data.foe?.attacks ?? 1))
        because({ code: "crowded" }, cya.crowded.dice);
    }
    // A weak spot somebody found is used by the first who goes for it.
    const weak =
      !cya.invoke && cya.weak && def.group === "attack"
        ? state.openings.find(
            (one) => one.on === other.id && !one.hidden && (one.free?.[actor.side] ?? one.uses ?? 1) > 0,
          )
        : undefined;
    if (weak) {
      because({ label: weak.label }, cya.weak!.dice);
      met.bonus += cya.weak!.bonus ?? 0;
      if (!cya.weak!.dice) met.said.push(weak.label);
      met.weak = weak.id;
    }
    return met;
  }

  /** The chance against each of those it may be aimed at, where it is another than the action's own: a long shot said
   *  50% and was thrown against half of that. */
  private chances(
    ctx: CyaContext,
    unit: CyaUnit,
    def: RulesetCyaAction,
    best: CyaCheckOf,
    ids: string[],
    arm?: CyaArm,
  ) {
    const own = this.lean(unit, "actions", false, arm?.range !== undefined, undefined, best.value);
    return Object.fromEntries(
      ids.flatMap((id) => {
        const other = ctx.unit(id);
        if (!other || other === unit) return [];
        const met = this.against(ctx.state, unit, other, def, arm);
        if (def.group !== "attack" && !met.dice && !met.bonus && met.divide === 1 && !met.said.length) return [];
        const chance = cyaChance(
          cyaRulesOf(this.definition, best),
          best.value + own.bonus + met.bonus,
          own.dice + met.dice,
          met.divide,
          own.dark + (def.dark ?? 0),
        );
        return [[id, `${best.label} ${chance}${met.said.length ? ` (${met.said.join(", ")})` : ""}`]];
      }),
    );
  }

  /** How an action's roll stands for somebody, with what is on them just now. */
  private chance(
    unit: CyaUnit,
    def: RulesetCyaAction,
    of: CyaCheckOf,
    arm?: CyaArm,
    more: { bonus?: number; dice?: number; dark?: number } = {},
  ): string {
    const { value } = of;
    const { bonus, dice, dark } = this.lean(unit, "actions", false, arm?.range !== undefined, undefined, value);
    return cyaChance(
      cyaRulesOf(this.definition, of),
      value + bonus + (more.bonus ?? 0),
      dice + (more.dice ?? 0),
      1,
      dark + (def.dark ?? 0) + (more.dark ?? 0),
    );
  }

  private lean(
    unit: CyaUnit,
    on: "any" | "actions" | "answers",
    take = true,
    /** Done from afar: what only helps a shot counts, and is used up. */
    far = false,
    /** Takes down where the dice come from. */
    why?: CyaRollWhy[],
    /** The dice it is thrown with before any of this. */
    base?: number,
  ): { bonus: number; dice: number; dark: number } {
    const data = fighterData(unit);
    const counts = (lean: CyaLean) => lean.for === "any" || lean.for === on || (lean.for === "shots" && far);
    const sum = { bonus: 0, dice: 0, dark: 0 };
    for (const lean of data.leans ?? []) {
      if (!counts(lean)) continue;
      sum.bonus += lean.bonus ?? 0;
      sum.dice += lean.dice ?? 0;
      sum.dark += lean.dark ?? 0;
      if (lean.dice) why?.push({ label: lean.from, dice: lean.dice });
    }
    if (take) data.leans = data.leans?.filter((lean) => lean.until === "turn" || !counts(lean));
    for (const one of this.fighters.traits(unit))
      for (const part of [
        one.unarmed && this.fighters.arms(unit).length ? undefined : one.own,
        on === "answers" ? one.answers : undefined,
      ]) {
        sum.bonus += part?.bonus ?? 0;
        sum.dice += part?.dice ?? 0;
        if (part?.dice) why?.push({ label: one.label, dice: part.dice });
      }
    // A dark die takes the place of a light one that is lost. Where there is none left to lose nothing takes its place, or
    // whoever failed twice would throw better for it.
    // What is lost goes no lower than none, so a die that is paid for is a die in hand.
    if (base !== undefined && this.definition.resolution.kind === "dice-highest") {
      sum.dark = Math.max(0, sum.dark + Math.min(0, base + sum.dice));
      sum.dice = Math.max(sum.dice, -base);
    }
    return sum;
  }

  /** Works off what is still to be done, until somebody has to decide. */
  private go(ctx: CyaContext): void {
    const all = notes(ctx.state);
    for (let step = 0; step < 200 && !ctx.state.asking; step++) {
      const job = all.todo?.shift();
      if (!job) {
        all.flow = null;
        for (const unit of ctx.state.units) this.fighters.refresh(unit);
        return;
      }
      if (job.do === "harm") this.harm(ctx, job);
      else if (job.do === "effects") this.effects(ctx, job);
      else if (all.flow) this.steps[job.do](ctx, all.flow);
    }
  }

  private readonly steps = {
    choose: (ctx: CyaContext, flow: Flow) => this.chooseJob(ctx, flow),
    answer: (ctx: CyaContext, flow: Flow) => this.answerJob(ctx, flow),
    throw: (ctx: CyaContext, flow: Flow) => this.throwJob(ctx, flow),
    spend: (ctx: CyaContext, flow: Flow) => this.spendJob(ctx, flow),
    settle: (ctx: CyaContext, flow: Flow) => this.settleJob(ctx, flow),
    next: (ctx: CyaContext, flow: Flow) => this.nextJob(ctx, flow),
  };

  private checksOf(ctx: CyaContext, flow: Flow): CyaCheckOf[] {
    return flow.def.check ? this.fighters.choices(ctx.unit(flow.actor)!, flow.def.check, flow.arm) : [];
  }

  private answerJob(ctx: CyaContext, flow: Flow): void {
    const target = flow.target ? ctx.unit(flow.target) : undefined;
    const todo = notes(ctx.state).todo!;
    todo.unshift({ do: "throw" });
    if (!target || target.id === flow.actor || target.out || !flow.def.answers?.length) return;
    const data = fighterData(target);
    if (data.bout || this.fighters.traits(target).some((one) => one.helpless)) return;
    const far = flow.arm?.range !== undefined;
    const options: Array<CyaOption & { value: number }> = [];
    const own = this.lean(target, "answers", false);
    for (const id of flow.def.answers) {
      const answer = this.cya.answers.find((one) => one.id === id)!;
      if (answer.against && (answer.against === "ranged") !== far) continue;
      if (answer.armed && !this.strikes(target)) continue;
      if (answer.when !== undefined && this.fighters.value(target, answer.when) <= 0) continue;
      const choices = answer.check ? this.fighters.choices(target, answer.check, this.strikes(target)) : [];
      if (!answer.check)
        options.push({ id, label: answer.label, value: -1, ...(answer.text ? { text: answer.text } : {}) });
      // Asked only what can work: "Dodge -11" for somebody who has given up every defense is no choice.
      for (const one of choices.slice(0, 4)) {
        const rules = cyaRulesOf(this.definition, one);
        if (cyaHopeless(rules, one.value + own.bonus)) continue;
        options.push({
          id: `${id}~${one.type}~${one.id}`,
          label: choices.length > 1 ? `${answer.label}: ${one.label}` : answer.label,
          value: one.value,
          chance: `${one.label} ${cyaChance(rules, one.value + own.bonus, own.dice, 1, own.dark)}`,
          ...(answer.text ? { text: answer.text } : {}),
        });
      }
      for (const stunt of answer.check ? this.stunts(target, "defend") : [])
        if (choices.some((one) => one.type === "skill" && one.id === stunt.skill))
          options.push({
            id: `${id}~skill~${stunt.skill}~${stunt.id}`,
            label: `${answer.label}: ${stunt.label}`,
            value: choices.find((one) => one.id === stunt.skill)!.value + stunt.bonus,
            chance: `+${stunt.bonus} on ${this.fighters.label("skill", stunt.skill)}`,
            ...(stunt.text ? { text: stunt.text } : {}),
          });
    }
    // Nothing left but to take it is nothing to ask either.
    if (!options.some((one) => one.value >= 0 || one.id.includes("~")) && !this.cya.concede) return;
    if (!options.length) return;
    // An answer that costs the next turn is for somebody badly hurt who has not just sat one out, or whose turn is gone
    // already (a ghoul dived for cover six rounds long and never struck).
    const costly = new Set(
      this.cya.answers.filter((one) => one.always?.some((effect) => effect.loses)).map((one) => one.id),
    );
    // Each time they did it makes the next one longer in coming.
    const dives =
      !!data.lost ||
      (this.fighters.part(target) < 0.5 &&
        ctx.state.round - (data.satOut ?? Number.NEGATIVE_INFINITY) > 1 + (data.dives ?? 0));
    const best = [...options].sort(
      (a, b) =>
        Number(!dives && costly.has(a.id.split("~")[0]!)) - Number(!dives && costly.has(b.id.split("~")[0]!)) ||
        b.value - a.value,
    )[0]!.id;
    if (this.cya.concede && target.side === "party")
      options.push({
        id: "concede",
        label: this.cya.concede.label,
        value: -9,
        words: "optional",
        ...(this.cya.concede.text ? { text: this.cya.concede.text } : {}),
      });
    ctx.ask({
      unit: target.id,
      kind: flow.move?.warns ? "telegraph" : "answer",
      code: flow.move?.warns ? "telegraph" : "answer",
      values: { actor: ctx.unit(flow.actor)!.name, action: flow.name },
      ...(flow.move?.text && flow.move.warns ? { text: flow.move.text } : {}),
      options: options.map(({ value: _value, ...option }) => option),
      memo: { best },
    });
  }

  /** What somebody strikes back with: their best weapon for close fighting. */
  private strikes(unit: CyaUnit): CyaArm | undefined {
    const { foe } = fighterData(unit);
    if (foe) {
      const move = foe.moves.find(
        (one) => one.range === undefined && this.cya.actions.find((each) => each.id === one.action)?.group === "attack",
      );
      if (!move) return undefined;
      return {
        id: "back",
        label: move.label,
        skill: move.skill ?? this.cya.weapons?.bare.skill ?? "any",
        damage: move.damage ?? this.cya.weapons?.bare.damage ?? "margin",
        ...(move.kind ? { kind: move.kind } : {}),
        ...(move.pierces ? { pierces: true as const } : {}),
      };
    }
    const arms = this.fighters.arms(unit).filter((arm) => arm.range === undefined);
    const worth = (arm: CyaArm) =>
      this.fighters.value(unit, { skill: arm.skill }) *
      Math.max(1, this.fighters.amount(unit, arm.damage, 2, (sides) => (sides + 1) / 2).total);
    return arms.sort((a, b) => worth(b) - worth(a))[0];
  }

  private chooseJob(ctx: CyaContext, flow: Flow): void {
    const unit = ctx.unit(flow.actor)!;
    const todo = notes(ctx.state).todo!;
    if (!flow.def.check) {
      const win: Job = {
        do: "effects",
        effects: flow.def.win ?? [],
        self: unit.id,
        other: flow.target,
        margin: 0,
        own: true,
      };
      this.fires(unit, flow);
      todo.unshift(win);
      return;
    }
    todo.unshift({ do: "answer" });
    const choices = this.checksOf(ctx, flow);
    // What they took with it (a bargain's die) counts for whichever skill they use.
    const more = (flow.def.extras ?? [])
      .filter((one) => flow.extras.includes(one.id))
      .reduce(
        (sum, one) => ({
          bonus: sum.bonus + (one.bonus ?? 0),
          dice: sum.dice + (one.dice ?? 0),
          dark: sum.dark + (one.dark ?? 0),
        }),
        { bonus: 0, dice: flow.dice, dark: 0 },
      );
    if (flow.choice || choices.length < 2) {
      flow.choice ??= choices[0];
      return;
    }
    ctx.ask({
      unit: unit.id,
      kind: "choice",
      code: "choice",
      values: { action: flow.name },
      options: choices.map((one) => ({
        id: `${one.type}~${one.id}`,
        label: one.label,
        chance: this.chance(unit, flow.def, one, flow.arm, more),
      })),
      memo: { best: `${choices[0]!.type}~${choices[0]!.id}` },
    });
  }

  private throwJob(ctx: CyaContext, flow: Flow): void {
    const { cya, definition } = this;
    const { state } = ctx;
    const actor = ctx.unit(flow.actor)!;
    const target = flow.target ? ctx.unit(flow.target) : undefined;
    const of = flow.choice!;
    const other = target && target !== actor ? target : undefined;
    const answer = cya.answers.find((one) => one.id === flow.answer);
    const far = flow.arm?.range !== undefined;
    let dice = flow.dice;
    let bonus = flow.stunt?.bonus ?? 0;
    let divide = 1;
    let dc = flow.def.dc;
    const said: string[] = flow.stunt ? [flow.stunt.label] : [];
    // Diving for cover comes before the shot, and settles nothing but how hard the shot is.
    if (answer?.first && other) {
      const thrown = this.answerThrow(ctx, other, flow);
      if (thrown.success) dice += answer.first.dice;
      ctx.log({
        actor: other.id,
        code: "answers",
        values: { answer: answer.label },
        rolls: [cyaRollCard(definition, other.id, thrown, thrown.success)],
        tone: thrown.success === (other.side === "party") ? "good" : "bad",
      });
      this.marked(ctx, other, flow.with!, thrown);
    } else if (answer?.check && other) flow.d = this.answerThrow(ctx, other, flow);
    const why: CyaRollWhy[] = [];
    if (flow.dice) why.push({ code: "volley", dice: flow.dice });
    if (dice !== flow.dice) why.push({ label: answer!.label, dice: dice - flow.dice });
    const own = this.lean(actor, "actions", true, far, why, of.value);
    dice += own.dice;
    bonus += own.bonus;
    let dark = own.dark + (flow.def.dark ?? 0);
    for (const extra of flow.def.extras ?? [])
      if (flow.extras.includes(extra.id)) {
        dice += extra.dice ?? 0;
        bonus += extra.bonus ?? 0;
        dark += extra.dark ?? 0;
        said.push(extra.label);
      }
    if (other) {
      const met = this.against(state, actor, other, flow.def, flow.arm, flow.answer ? 1 : 0);
      dice += met.dice;
      bonus += met.bonus;
      divide = met.divide;
      if (met.dc !== undefined && !flow.d) dc = met.dc;
      why.push(...met.why);
      said.push(...met.said);
      if (met.weak) this.useUp(state, met.weak, actor.side);
    }
    flow.a = throwCya(
      definition,
      {
        ...cyaThrowOf(of),
        dice,
        bonus,
        dark,
        divide,
        ...(dc !== undefined ? { dc } : {}),
      },
      ctx.roll,
    );
    flow.a.notes = said;
    if (why.length) flow.a.why = why;
    this.fires(actor, flow);
    notes(state).todo!.unshift({ do: "spend" });
  }

  /** A shot comes out of the weapon that is used, whatever the check for it reads. */
  private fires(unit: CyaUnit, { arm, def }: Flow): void {
    if (unit.side !== "party" || !arm?.shots) return;
    if (!def.check?.weapon && !def.win?.some((one) => one.harm === "weapon")) return;
    const data = fighterData(unit);
    data.shots = { ...data.shots, [arm.id]: (data.shots?.[arm.id] ?? arm.shots) - 1 };
    data.fired = { ...data.fired, [arm.id]: (data.fired?.[arm.id] ?? 0) + 1 };
  }

  /** Whether somebody of the shooter's own side fought the target hand to hand this round or the last. */
  private entangled(state: CyaState, shooter: CyaUnit, target: CyaUnit): boolean {
    const { close } = fighterData(target);
    if (!close || close.round < state.round - 1 || close.with === shooter.id) return false;
    const friend = state.units.find((one) => one.id === close.with);
    return !!friend && friend.side === shooter.side && !friend.out && friend.at === target.at;
  }

  private useUp(state: CyaState, id: string, side: CyaUnit["side"]): void {
    cyaUseOpening(state, id, side);
    const left = state.openings.find((one) => one.id === id);
    if (left?.data?.fleeting && !Object.values(left.free ?? {}).some((free) => free > 0))
      state.openings = state.openings.filter((one) => one !== left);
  }

  private answerThrow(ctx: CyaContext, unit: CyaUnit, flow: Flow): CyaThrow {
    const why: CyaRollWhy[] = [];
    const own = this.lean(unit, "answers", true, false, why, flow.with!.value);
    const of = flow.with!;
    const thrown = throwCya(this.definition, { ...cyaThrowOf(of), ...own }, ctx.roll);
    return why.length ? { ...thrown, why } : thrown;
  }

  private contest(flow: Flow, a = flow.a!, d = flow.d): CyaContest {
    const answer = this.cya.answers.find((one) => one.id === flow.answer);
    const compare = answer?.margins ? "margins" : this.cya.compare;
    return contestCya(this.definition, compare, a, d, answer?.ties ?? "actor", !!flow.def.tie);
  }

  /** Who may still change the roll, and how. The one it went against is asked first. */
  private spendJob(ctx: CyaContext, flow: Flow): void {
    const { state } = ctx;
    const todo = notes(state).todo!;
    const now = this.contest(flow);
    const actor = ctx.unit(flow.actor)!;
    const target = flow.d && flow.target ? ctx.unit(flow.target) : undefined;
    const rolls = [
      cyaRollCard(this.definition, actor.id, now.actor, now.stands === "actor"),
      ...(now.target && target ? [cyaRollCard(this.definition, target.id, now.target, now.stands === "target")] : []),
    ];
    const both = now.stands === "actor" ? [target, actor] : [actor, target];
    for (const unit of both) {
      if (!unit || unit.out || flow.passed.includes(unit.id)) continue;
      const options = this.spends(ctx, flow, unit, now);
      if (!options.length) continue;
      const free = options.find((one) => one.free);
      const pays = unit.side === "foe" && options.find((one) => one.id.startsWith("invoke~"));
      ctx.ask({
        unit: unit.id,
        kind: "spend",
        code:
          now.stands === "tie"
            ? "spend_tied"
            : (now.stands === "actor") === (unit === actor)
              ? "spend_won"
              : "spend_lost",
        values: { action: flow.name },
        rolls,
        // "keep" and "taken_out" are the app's own words: the screen says them in the player's language.
        options: [{ id: "keep", label: "keep" }, ...options.map(({ free: _free, ...option }) => option)],
        memo: { best: (free || pays || { id: "keep" }).id },
      });
      todo.unshift({ do: "spend" });
      return;
    }
    todo.unshift({ do: "settle" });
  }

  private spends(ctx: CyaContext, flow: Flow, unit: CyaUnit, now: CyaContest): Array<CyaOption & { free?: boolean }> {
    const { cya, definition } = this;
    const mine = unit.id === flow.actor ? "a" : "d";
    const of = mine === "a" ? flow.choice! : flow.with!;
    // Where neither did it, whoever was only defending has nothing to mend.
    const lost = mine === "a" ? now.stands !== "actor" : now.stands === "actor" || now.stands === "tie";
    const rank = (contest: CyaContest) => {
      const stands = contest.stands === (mine === "a" ? "actor" : "target") ? 0 : contest.stands === "tie" ? 1 : 2;
      // A better band that still loses is worth nothing: Luck was sold for one.
      return stands * 100 + (stands === 2 ? 0 : cyaRank(definition, (mine === "a" ? contest.actor : contest.target)!));
    };
    const before = rank(now);
    const better = (bonus: number) => {
      const read = readCyaThrow(definition, flow[mine]!, { add: bonus });
      return rank(mine === "a" ? this.contest(flow, read) : this.contest(flow, flow.a, read)) < before;
    };
    const options: Array<CyaOption & { free?: boolean }> = [];
    const { invoke } = cya;
    // Where harm goes by the margin, a roll that is won can still be won by more, and one that is lost by less.
    const harmed = this.hurts(ctx, flow, now);
    const worse = (bonus: number, of: "amount" | "cost") => {
      if (!harmed.byMargin) return false;
      const read = readCyaThrow(definition, flow[mine]!, { add: bonus });
      const then = this.hurts(ctx, flow, mine === "a" ? this.contest(flow, read) : this.contest(flow, flow.a, read));
      return mine === "a" ? then[of] > harmed[of] : then[of] < harmed[of];
    };
    if (invoke) {
      const buy = definition.resolution.buys?.find((one) => one.id === invoke.buy);
      const price: RulesetCyaMark | null = buy
        ? {
            ...(buy.track ? { track: buy.track } : { pool: buy.pool }),
            by: buy.goes === "down" ? -buy.cost : buy.cost,
          }
        : null;
      const pays = !!price && (unit.side === "foe" ? (notes(ctx.state).pool ?? 0) > 0 : this.affords(unit, price));
      // Where one is not enough, several may be: as many as there are free ones and points to pay for.
      const free = ctx.state.openings.filter((one) => !one.hidden && (one.free?.[unit.side] ?? 0) > 0).length;
      const points = pays && price ? this.payments(unit, price) : 0;
      const most = unit.side === "party" ? Math.min(3, free + points) : 1;
      const upTo = (most: number, is: (times: number) => boolean) =>
        Array.from({ length: Math.max(1, most) }, (_, at) => at + 1).some(is);
      const turns = upTo(most, (times) => (times === 1 || lost) && better(invoke.bonus * times));
      // More or less harm is worth a free use; a point is asked for only where it changes what the blow takes from them.
      const more = upTo(most, (times) => worse(invoke.bonus * times, "cost"));
      const uses = ctx.state.openings.reduce(
        (sum, one) =>
          sum +
          (one.hidden || (one.on && ![flow.actor, flow.target].includes(one.on)) ? 0 : (one.free?.[unit.side] ?? 0)),
        0,
      );
      const enough =
        better(invoke.bonus) ||
        upTo(
          Math.min(3, uses),
          (times) => worse(invoke.bonus * times, "cost") || (lost && better(invoke.bonus * times)),
        );
      const offer = (id: string, label: string, free: boolean) => {
        const helps = turns || more || (free && worse(invoke.bonus, "amount"));
        const cost = free || !price ? {} : { cost: this.price(price) };
        if (helps)
          options.push({
            id: `invoke~${id}`,
            label: `${invoke.label}: ${label}`,
            chance: `+${invoke.bonus}`,
            // Whoever plays by themselves spends one only where it is enough.
            free: free && enough,
            ...cost,
          });
        if (invoke.reroll && lost && !turns)
          options.push({ id: `again~${id}`, label: `${invoke.reroll}: ${label}`, free, ...cost });
      };
      // Two boosts are told apart by whom they are on.
      const labelOf = ({ label, on }: CyaOpening) =>
        on && ctx.state.openings.filter((one) => !one.hidden && one.label === label).length > 1
          ? `${label} (${ctx.unit(on)?.name ?? ""})`
          : label;
      for (const opening of ctx.state.openings) {
        if (opening.hidden) continue;
        // What is on somebody counts in what is done to them or by them, not in a quarrel of two others.
        if (opening.on && ctx.unit(opening.on) && opening.on !== flow.actor && opening.on !== flow.target) continue;
        // One's own wound helps whoever it is held against, and nobody else.
        const free = (opening.free?.[unit.side] ?? 0) > 0;
        if (free) offer(`free~${opening.id}`, labelOf(opening), true);
        else if (
          (lost || more) &&
          pays &&
          !opening.data?.fleeting &&
          opening.on !== unit.id &&
          !flow.paid.includes(opening.id)
        )
          offer(`paid~${opening.id}`, labelOf(opening), false);
      }
      if ((lost || more) && pays && unit.side === "party")
        for (const from of invoke.lists)
          for (const [at, row] of this.fighters.rows(unit, from.list).entries()) {
            const label = String(row[from.name] ?? "").trim();
            const id = `own-${from.list}-${at}`;
            if (label && !flow.paid.includes(id)) offer(`paid~${id}`, label, false);
          }
      if ((lost || more) && pays && unit.side === "party")
        for (const field of invoke.fields ?? []) {
          const label = this.fighters.words(unit, field);
          const id = `own-field-${field}`;
          if (label && !flow.paid.includes(id)) offer(`paid~${id}`, label, false);
        }
    }
    if (unit.side === "foe") return options.slice(0, 8);
    for (const spend of cya.spends) {
      if (spend.when === "lost" && !lost) continue;
      if (spend.when === "light") {
        const best = definition.resolution.outcomes?.tiers[0]?.label;
        if (flow[mine]!.darkHighest || (best && flow[mine]!.outcome === best)) continue;
      }
      if ("buy" in spend) {
        const buy = definition.resolution.buys?.find((one) => one.id === spend.buy);
        if (!buy || !rulesetCheckMeets(buy, of)) continue;
        const cost = (times: number): RulesetCyaMark => ({
          ...(buy.track ? { track: buy.track } : { pool: buy.pool }),
          by: (buy.goes === "down" ? -buy.cost : buy.cost) * times,
        });
        const had = flow.paid
          .filter((id) => id.startsWith(`${buy.id}:`))
          .reduce((sum, id) => sum + Number(id.split(":")[1]), 0);
        if (buy.bonus) {
          if (flow[mine]!.criticalFailure) continue;
          for (let times = 1; times <= buy.most - had && this.affords(unit, cost(times)); times++)
            if (better(buy.bonus * times)) {
              options.push({ id: `buy~${buy.id}~${times}`, label: buy.label, cost: this.price(cost(times)) });
              break;
            }
        } else if (buy.reroll && had < buy.most && lost && this.affords(unit, cost(1)))
          options.push({ id: `buy~${buy.id}~1`, label: buy.label, cost: this.price(cost(1)) });
      } else {
        const times = flow.paid.filter((id) => id === spend.id).length;
        if (times >= spend.times || (spend.cost && !this.affords(unit, spend.cost))) continue;
        options.push({
          id: `push~${spend.id}`,
          label: spend.label,
          ...(spend.text ? { text: spend.text } : {}),
          ...(spend.cost ? { cost: this.price(spend.cost) } : {}),
        });
      }
    }
    return options;
  }

  /** What the blow does as the roll stands: how much, on average dice, and what that costs whoever takes it, so that a
   *  greater one means a worse wound. An answer that strikes back counts against the one who acted. */
  private hurts(ctx: CyaContext, flow: Flow, now: CyaContest): { amount: number; cost: number; byMargin: boolean } {
    const none = { amount: 0, cost: 0, byMargin: false };
    const [actor, target] = [ctx.unit(flow.actor), flow.target ? ctx.unit(flow.target) : undefined];
    if (!actor || !target || actor === target || this.cya.health.how === "steps") return none;
    const answer = this.cya.answers.find((one) => one.id === flow.answer);
    const won = now.stands === "actor" || (now.stands === "tie" && !flow.def.tie);
    const back = now.stands === "target" && now.target?.success !== false && !answer?.first ? answer?.win : undefined;
    const effects = won ? flow.def.win : back;
    if (!effects) return none;
    const [by, unit, arm] = won ? [actor, target, flow.arm] : [target, actor, this.strikes(target)];
    const rolled = won ? now.actor : now.target;
    const band = rolled && cyaBand(this.definition, rolled);
    let [amount, byMargin] = [0, false];
    let kind: string | undefined;
    for (const effect of effects) {
      if (effect.harm === undefined || effect.to !== "target") continue;
      if (effect.bands && !(band && effect.bands.includes(band))) continue;
      const of = effect.harm === "weapon" ? (arm?.damage ?? "margin") : effect.harm;
      const used = won ? flow.choice : flow.with;
      kind = effect.kind ?? (effect.harm === "weapon" ? arm?.kind : undefined) ?? (used && flow.def.kinds?.[used.id]);
      byMargin ||= of.includes("margin");
      const thrown = this.fighters.amount(
        by,
        of,
        Math.max(0, won ? now.margin : -now.margin),
        (sides) => (sides + 1) / 2,
      );
      const through = effect.pierces || arm?.pierces ? 0 : this.stops(unit, kind);
      amount += Math.max(0, thrown.total - through);
    }
    const sign = won ? 1 : -1;
    return { amount: sign * amount, cost: sign * this.costs(unit, Math.floor(amount), kind), byMargin };
  }

  /** How bad a blow is for somebody: nothing that lasts, the wounds it takes, or the end of the fight for them. */
  private costs(unit: CyaUnit, amount: number, kind: string | undefined): number {
    const { health } = this.cya;
    if (amount <= 0) return 0;
    if (health.how === "boxes") {
      const [way] = this.ways(unit, amount, kind);
      if (!way) return 1000;
      return health.consequences.reduce((sum, one) => sum + (way.consequences.includes(one.track) ? one.takes : 0), 0);
    }
    const { left, most } = this.healthOf(unit);
    if (amount >= left) return 1000;
    return health.how === "pool" && health.major && amount >= most * health.major.part ? 1 : 0;
  }

  /** What armor takes off a blow of this kind. */
  private stops(unit: CyaUnit, kind: string | undefined): number {
    const { health } = this.cya;
    if (health.how === "steps") return 0;
    if (health.how === "boxes" && health.armorKinds && !health.armorKinds.includes(kind ?? health.kinds[0]!.id))
      return 0;
    return Math.max(0, fighterData(unit).foe?.armor ?? this.fighters.value(unit, health.armor));
  }

  /** What an answer to a throw costs whoever gives it. */
  private owed(option: CyaOption): RulesetCyaMark | undefined {
    const [what, how, id] = option.id.split("~");
    const paid = (what === "invoke" || what === "again") && how !== "free";
    if (paid || what === "buy") {
      const buy = this.definition.resolution.buys?.find((one) => one.id === (paid ? this.cya.invoke?.buy : how));
      return (
        buy && {
          ...(buy.track ? { track: buy.track } : { pool: buy.pool }),
          by: (buy.goes === "down" ? -buy.cost : buy.cost) * (paid ? 1 : Number(id)),
        }
      );
    }
    const spend = what === "push" ? this.cya.spends.find((one) => "id" in one && one.id === how) : undefined;
    return spend && "id" in spend ? spend.cost : undefined;
  }

  /** The sheet may have changed since the question was asked: an answer it no longer covers buys nothing. */
  payable(ctx: CyaContext, asking: { unit: string; kind: string }, option: CyaOption): boolean {
    const unit = ctx.unit(asking.unit);
    const cost = asking.kind === "spend" && unit?.side === "party" ? this.owed(option) : undefined;
    return !cost || this.affords(unit!, cost);
  }

  private spent(ctx: CyaContext, flow: Flow, unit: CyaUnit, option: CyaOption): void {
    if (option.id === "keep") {
      flow.passed.push(unit.id);
      return;
    }
    const { definition, cya } = this;
    const mine = unit.id === flow.actor ? "a" : "d";
    const thrown = flow[mine]!;
    const of = mine === "a" ? flow.choice! : flow.with!;
    const [what, how, id] = option.id.split("~") as [string, string, string];
    const throwAgain = (dark = 0, dice = 0) => {
      const next = throwCya(
        definition,
        {
          ...cyaThrowOf(of),
          value: thrown.modifier,
          dice: thrown.extra + dice,
          dark: thrown.dark + dark,
          divide: thrown.divide,
          ...(cyaRulesOf(definition, of).resolution.kind === "roll-against"
            ? { dc: thrown.dc - thrown.modifier }
            : { dc: thrown.dc }),
        },
        ctx.roll,
      );
      next.notes = [...new Set([...thrown.notes, option.label])];
      next.bought = true;
      flow[mine] = next;
    };
    const lift = (bonus: number) => {
      flow[mine] = readCyaThrow(definition, thrown, { add: bonus });
      flow[mine]!.notes = [...new Set([...thrown.notes, option.label])];
      flow[mine]!.bought = true;
    };
    let said = option.cost ?? "";
    /** What the foes' own points come down to, where one of them paid with one. */
    let left: { left: number; counter: string } | undefined;
    if (what === "invoke" || what === "again") {
      if (how === "free") this.useUp(ctx.state, id, unit.side);
      else {
        flow.paid.push(id);
        const buy = definition.resolution.buys!.find((one) => one.id === cya.invoke!.buy)!;
        if (unit.side === "foe") {
          notes(ctx.state).pool = (notes(ctx.state).pool ?? 1) - 1;
          left = {
            left: notes(ctx.state).pool!,
            counter: this.counter({ ...(buy.track ? { track: buy.track } : { pool: buy.pool }), by: -1 }),
          };
          said = "";
        } else this.mark(ctx, unit, this.owed(option)!, true);
      }
      if (what === "invoke") lift(cya.invoke!.bonus);
      else throwAgain();
    } else if (what === "buy") {
      const buy = definition.resolution.buys!.find((one) => one.id === how)!;
      const times = Number(id);
      flow.paid.push(`${buy.id}:${times}`);
      this.mark(ctx, unit, this.owed(option)!, true);
      if (buy.bonus) lift(buy.bonus * times);
      else throwAgain();
    } else {
      const spend = cya.spends.find((one) => "id" in one && one.id === how);
      if (!spend || !("id" in spend)) return;
      flow.paid.push(spend.id);
      if (spend.cost) this.mark(ctx, unit, spend.cost, true);
      throwAgain(spend.again.dark, spend.again.dice);
    }
    // Shown against what the other side has, as the question was.
    const now = this.contest(flow);
    // Whoever had said no may think again: it now stands differently.
    flow.passed = flow.passed.filter((each) => each === unit.id);
    ctx.log({
      actor: unit.id,
      code: said ? "spends" : left ? "foes_spend" : "invokes",
      values: { what: option.label, ...(said ? { cost: said } : {}), ...left },
      rolls: [
        cyaRollCard(
          definition,
          unit.id,
          (mine === "a" ? now.actor : now.target) ?? flow[mine]!,
          now.stands === (mine === "a" ? "actor" : "target"),
        ),
      ],
    });
  }

  private settleJob(ctx: CyaContext, flow: Flow): void {
    const { cya, definition } = this;
    const { state } = ctx;
    const todo = notes(state).todo!;
    const now = this.contest(flow);
    const actor = ctx.unit(flow.actor)!;
    const target = flow.target ? ctx.unit(flow.target) : undefined;
    const other = target && target !== actor ? target : undefined;
    const answer = flow.answer ? cya.answers.find((one) => one.id === flow.answer) : undefined;
    const won = now.stands === "actor" || (now.stands === "tie" && !flow.def.tie);
    // A blow that misses by itself was not dodged: the answer is told only where it could have done something of its own.
    const missed = !won && now.actor.success === false && !answer?.win && !answer?.always;
    ctx.log({
      actor: actor.id,
      ...(other ? { target: other.id } : {}),
      code:
        now.stands === "tie"
          ? "ties"
          : won
            ? "succeeds"
            : now.target && now.target.success !== false && !missed
              ? "answered"
              : missed && answer?.check && other
                ? "fails_alone"
                : "fails",
      values: { action: flow.name, ...(answer ? { answer: answer.label } : {}) },
      rolls: [
        cyaRollCard(definition, actor.id, now.actor, won),
        ...(now.target && other && !missed
          ? [cyaRollCard(definition, other.id, now.target, now.stands === "target")]
          : []),
      ],
      tone: now.stands === "tie" ? "plain" : won === (actor.side === "party") ? "good" : "bad",
    });
    const band = cyaBand(definition, now.actor);
    const jobs: Job[] = [];
    const effects = won ? flow.def.win : now.stands === "tie" ? flow.def.tie : flow.def.lose;
    if (effects?.length)
      jobs.push({
        do: "effects",
        effects,
        self: actor.id,
        other: flow.target,
        band,
        margin: Math.max(0, now.margin),
        own: true,
      });
    if (answer && other) {
      const back = {
        do: "effects" as const,
        self: other.id,
        other: actor.id,
        band: now.target && cyaBand(definition, now.target),
        own: false,
      };
      if (now.stands === "target" && now.target?.success !== false && answer.win && !answer.first)
        jobs.push({ ...back, effects: answer.win, margin: Math.max(0, -now.margin) });
      if (answer.always) jobs.push({ ...back, effects: answer.always, margin: 0 });
    }
    // Two who fight hand to hand are hard to tell apart for somebody with a gun.
    if (other && other.side !== actor.side && flow.def.group === "attack" && flow.arm?.range === undefined) {
      fighterData(actor).close = { with: other.id, round: state.round };
      fighterData(other).close = { with: actor.id, round: state.round };
    }
    // A foe remembers what worked on whom, and who struck it.
    if (other && won !== undefined) {
      const mine = fighterData(actor);
      if (mine.foe && mine.last)
        mine.tried = { ...mine.tried, [mine.last.action]: add(mine.tried?.[mine.last.action], won ? 1 : -1) };
      const theirs = fighterData(other);
      if (won && theirs.foe && other.side !== actor.side) {
        theirs.struck = { ...theirs.struck, [actor.id]: add(theirs.struck?.[actor.id], 1) };
        theirs.by = actor.id;
      }
    }
    // What the roll itself marks on a sheet, on the numbers as they were thrown.
    this.marked(ctx, actor, flow.choice!, flow.a!);
    // (an answer nobody saw, the blow having missed by itself, teaches nothing either)
    if (flow.d && other && !missed) this.marked(ctx, other, flow.with!, flow.d);
    if (flow.arm?.jams && actor.side === "party" && flow.a!.total >= flow.arm.jams && !won) {
      const data = fighterData(actor);
      data.jammed = [...(data.jammed ?? []), flow.arm.id];
      flow.more = 0;
      ctx.log({ actor: actor.id, code: "jams", values: { weapon: flow.arm.label }, tone: "bad" });
    }
    todo.unshift(...jobs, { do: "next" });
  }

  private nextJob(ctx: CyaContext, flow: Flow): void {
    const actor = ctx.unit(flow.actor)!;
    if (flow.more <= 0 || actor.out || !flow.target || ctx.unit(flow.target)?.out) return;
    if (flow.arm && this.stuck(actor, flow.arm)) return;
    flow.more -= 1;
    delete flow.a;
    flow.d = undefined;
    flow.paid = [];
    flow.passed = [];
    // The same answer holds for the rest of the volley.
    notes(ctx.state).todo!.unshift({ do: "throw" });
  }

  answer(
    ctx: CyaContext,
    asking: { unit: string; kind: string; memo?: Record<string, unknown> },
    option: CyaOption,
    words?: string,
  ): void {
    const all = notes(ctx.state);
    const { flow } = all;
    const unit = ctx.unit(asking.unit)!;
    if (asking.kind === "harm") this.takeHarm(ctx, unit, asking.memo!, option.id, words);
    else if (flow && asking.kind === "choice") {
      const [type, id] = option.id.split("~");
      flow.choice = this.checksOf(ctx, flow).find((one) => one.type === type && one.id === id);
    } else if (flow && asking.kind === "spend") this.spent(ctx, flow, unit, option);
    else if (flow) {
      if (option.id === "concede") {
        this.concede(ctx, unit, words);
        all.todo = [];
      } else {
        const [id, type, skill, ...stunt] = option.id.split("~");
        flow.answer = id;
        const answer = this.cya.answers.find((one) => one.id === id)!;
        if (type && skill) {
          const bonus = stunt.length
            ? (this.stunts(unit, "defend").find((one) => one.id === stunt.join("~"))?.bonus ?? 0)
            : 0;
          const of = this.fighters
            .choices(unit, answer.check!, this.strikes(unit))
            .find((one) => one.type === type && one.id === skill)!;
          flow.with = { ...of, value: of.value + bonus };
        }
        const data = fighterData(unit);
        if (answer.check) data.answered = add(data.answered, 1);
        if (!data.lost && answer.always?.some((one) => one.loses)) data.dives = add(data.dives, 1);
      }
    }
    this.go(ctx);
  }

  // ── What comes of it ──

  private effects(ctx: CyaContext, job: Extract<Job, { do: "effects" }>): void {
    const { state } = ctx;
    const { cya, fighters } = this;
    const all = notes(state);
    const flow = all.flow;
    const self = ctx.unit(job.self)!;
    const other = job.other ? ctx.unit(job.other) : undefined;
    const [effect, ...rest] = job.effects;
    if (!effect) return;
    // One at a time: harm may have to be asked about before the next is due.
    if (rest.length) all.todo!.unshift({ ...job, effects: rest });
    if (effect.bands && !(job.band && effect.bands.includes(job.band))) return;
    const befalls =
      effect.to === "actor"
        ? [self]
        : effect.to === "actor-side"
          ? cyaIn(state, self.side)
          : effect.to === "target-side"
            ? cyaIn(state, other?.side ?? (self.side === "party" ? "foe" : "party"))
            : other
              ? [other]
              : flow?.def.at === "nobody"
                ? [self]
                : [];
    const arm = job.own ? flow?.arm : this.strikes(self);
    const name = job.own ? (flow?.name ?? "") : (arm?.label ?? "");
    for (const unit of befalls) {
      if (effect.harm !== undefined && !unit.out) {
        const of = effect.harm === "weapon" ? (arm?.damage ?? "margin") : effect.harm;
        const best = job.own && !!job.band && !!cya.best?.includes(job.band);
        const thrown = fighters.amount(self, of, job.margin, ctx.roll, best ? "most" : undefined);
        if (best && arm?.impales && effect.harm === "weapon") {
          const deep = fighters.amount(self, of.replace(/[+-]\s*[a-z][a-z_]*/giu, ""), 0, ctx.roll);
          thrown.total += deep.total;
          thrown.faces.push(...deep.faces);
        }
        const used = job.own ? flow?.choice : flow?.with;
        const kind =
          effect.kind ?? (effect.harm === "weapon" ? arm?.kind : undefined) ?? (used && flow?.def.kinds?.[used.id]);
        all.todo!.unshift({
          do: "harm",
          unit: unit.id,
          by: self.id,
          amount: Math.max(0, thrown.total),
          name,
          ...(thrown.faces.length ? { dice: diceTold(thrown) } : {}),
          ...(kind ? { kind } : {}),
          ...(effect.pierces || arm?.pierces ? { pierces: true } : {}),
        });
      }
      if (effect.heal !== undefined)
        this.heal(ctx, unit, Math.max(0, fighters.amount(self, effect.heal, job.margin, ctx.roll).total));
      if (effect.mark) this.mark(ctx, unit, effect.mark);
      if (effect.condition && (!unit.out || (effect.condition.off && unit.out !== "dead"))) {
        const { id, off, turns } = effect.condition;
        // (what somebody simply does to themselves was said as they did it: "Ducks behind cover.")
        const plain = unit === self && !!flow && !flow.a && !off;
        if (fighters.hold(unit, id, !off, turns) && !plain)
          ctx.log({
            actor: unit.id,
            code: off ? "condition_off" : "condition",
            values: { condition: fighters.conditionLabel(id) },
            tone: off === (unit.side === "party") ? "good" : "plain",
          });
      }
      if (effect.next) {
        const data = fighterData(unit);
        // The same thing done again by the same hand holds them no deeper: a fight only gets so dark.
        const key = `${self.id}:${flow?.def.id ?? name}:${effect.next.for}`;
        const lean = { ...effect.next, from: name, key };
        data.leans = [...(data.leans ?? []).filter((one) => one.key !== key), lean];
        ctx.log({
          actor: unit.id,
          code: effect.next.until === "turn" ? "leans_turn" : "leans",
          values: { by: cyaLeanWords(this.definition, effect.next) },
          tone: "plain",
        });
      }
      // The next turn is lost once, however many shots were dived from before it.
      if (effect.loses && !unit.out) {
        const data = fighterData(unit);
        // Two foes who each take a turn would otherwise leave a whole party standing still to the end.
        if (data.spared && unit !== self)
          ctx.log({ actor: unit.id, code: "slips", tone: unit.side === "party" ? "good" : "bad" });
        else {
          if (effect.loses === "turn") data.heldBy = undefined;
          else if (!data.lost && unit !== self) {
            data.heldBy = { id: self.id, with: name };
            ctx.log({ actor: unit.id, target: self.id, code: "held", tone: unit.side === "party" ? "bad" : "good" });
          }
          data.lost = 1;
        }
      }
      if (effect.steady && (unit.out === "dying" || unit.out === "down")) {
        this.steadied(unit);
        ctx.log({ actor: unit.id, code: "steady", tone: "good" });
      }
      if (effect.back && (unit.out === "down" || unit.out === "dying")) {
        unit.out = undefined;
        this.risen(unit);
        this.sorelyHurt(unit);
        ctx.log({ actor: unit.id, code: "back", tone: unit.side === "party" ? "good" : "bad" });
      }
      if (effect.reveal) this.reveal(ctx, unit);
      if (effect.step && this.cya.health.how === "steps" && !unit.out) this.stepped(ctx, unit, effect.step);
      if (effect.move && !unit.out) {
        const to =
          effect.move === "picked"
            ? flow?.zone
            : (effect.move === "toward" ? cyaStepTo : cyaStepAway)(state, unit.at, (unit === self ? other : self)?.at);
        if (to) this.moveTo(ctx, unit, to);
      }
      if (effect.out && !unit.out) this.fall(ctx, unit, { out: effect.out });
      fighters.refresh(unit);
    }
    if (effect.opening) {
      const { label, kind, free, fleeting, on } = effect.opening;
      const count = (all.openings = (all.openings ?? 0) + 1);
      const placed = on === "target" && other && other !== self ? other.id : undefined;
      // The player's words name it, without the sentence's full stop.
      const named = flow?.words ? briefly(flow.words) : (label ?? name);
      state.openings.push({
        id: `made${count}`,
        kind,
        label: named,
        by: self.id,
        free: { [self.side]: free },
        ...(placed ? { on: placed } : self.at && state.zones.length ? { at: self.at } : {}),
        ...(fleeting ? { data: { fleeting: true } } : {}),
      });
      ctx.log({
        actor: self.id,
        // A try that went wrong is the other side's to use.
        code: flow && flow.actor !== self.id ? "opening_turned" : "opening",
        values: { opening: named },
        tone: self.side === "party" ? "good" : "bad",
      });
    }
    const picked = flow?.opening ? state.openings.find((one) => one.id === flow.opening) : undefined;
    if (effect.more && picked)
      picked.free = { ...picked.free, [self.side]: add(picked.free?.[self.side], effect.more) };
    if (effect.remove && picked) {
      state.openings = state.openings.filter((one) => one !== picked);
      ctx.log({ actor: self.id, code: "opening_gone", values: { opening: picked.label } });
    }
    if (effect.say) ctx.log({ actor: self.id, ...(other ? { target: other.id } : {}), text: effect.say });
    if (effect.chase) this.startChase(ctx, self.side);
  }

  private reveal(ctx: CyaContext, unit: CyaUnit): void {
    const hidden = ctx.state.openings.find((one) => one.on === unit.id && one.hidden);
    if (!hidden) {
      ctx.log({ actor: unit.id, code: "nothing_found" });
      return;
    }
    hidden.hidden = false;
    ctx.log({
      actor: unit.id,
      code: "found",
      values: { opening: hidden.label },
      ...(hidden.text ? { text: hidden.text } : {}),
      tone: "good",
    });
  }

  private stepped(ctx: CyaContext, unit: CyaUnit, by: number): void {
    const data = fighterData(unit);
    if (typeof data.foe?.health !== "number") return;
    data.left = Math.min(data.foe.health, (data.left ?? data.foe.health) - by);
    // Two steps from one roll are told once.
    const last = ctx.state.log.at(-1);
    const told = last?.code === "steps" && last.actor === unit.id;
    if (data.left <= 0) {
      if (told) ctx.state.log.pop();
      return cyaTakeOut(ctx, unit, "gone");
    }
    if (told) last.values = { left: data.left };
    else ctx.log({ actor: unit.id, code: "steps", values: { left: data.left }, tone: by > 0 ? "good" : "bad" });
  }

  private heal(ctx: CyaContext, unit: CyaUnit, amount: number): void {
    const { health } = this.cya;
    if (!amount || unit.out === "dead") return;
    const data = fighterData(unit);
    if (health.how === "pool") {
      if (data.foe) {
        data.left = Math.min(data.foe.health as number, (data.left ?? 0) + amount);
      } else this.fighters.sheet(unit, { op: "restore", pool: health.pool, amount });
    } else if (health.how === "boxes" && data.foe) {
      // The last ones marked come off, of every kind of harm, as on a sheet.
      for (const { boxes } of health.kinds) {
        const row = boxes ? data.boxes?.[boxes] : undefined;
        for (let gone = amount, at = row?.length ?? 0; row && at-- && gone > 0;)
          if (row[at]) [row[at], gone] = [false, gone - 1];
      }
    } else if (health.how === "boxes" && data.live !== undefined) {
      for (const { boxes } of health.kinds) {
        const track = this.definition.sheet.live.tracks.find((one) => one.id === boxes);
        if (track?.kinds?.[0])
          this.fighters.sheet(unit, { op: "damage", track: track.id, kind: track.kinds[0].id, amount: -amount });
      }
    }
    ctx.log({ actor: unit.id, code: "heals", values: { amount }, tone: unit.side === "party" ? "good" : "bad" });
    this.fighters.refresh(unit);
  }

  private harm(ctx: CyaContext, job: Extract<Job, { do: "harm" }>): void {
    const { health } = this.cya;
    const { fighters } = this;
    const unit = ctx.unit(job.unit)!;
    if (unit.out || health.how === "steps") return;
    const data = fighterData(unit);
    const tone = unit.side === "foe" ? ("good" as const) : ("bad" as const);
    const no = job.kind && data.foe?.immune?.includes(job.kind);
    const half = job.kind && data.foe?.resists?.includes(job.kind);
    let amount = no ? 0 : half ? Math.floor(job.amount / 2) : job.amount;
    const kept = Math.min(amount, job.pierces ? 0 : this.stops(unit, job.kind));
    amount -= kept;
    if (amount <= 0) {
      ctx.log({
        actor: unit.id,
        code: kept && !no && !half ? "armor_held" : kept || no || half ? "armored" : "unhurt",
        ...(kept ? { values: { armor: kept } } : {}),
      });
      return;
    }
    if (health.how === "boxes") return this.askHarm(ctx, unit, amount, job);
    // What gets through goes deeper by its kind.
    const deeper = job.kind ? health.deeper?.[job.kind] : undefined;
    if (deeper) amount = Math.max(1, Math.floor(amount * deeper));
    const { left: had, most } = this.healthOf(unit);
    if (data.foe) data.left = Math.max(0, had - amount);
    else fighters.sheet(unit, { op: "damage", pool: health.pool, amount });
    fighters.refresh(unit);
    ctx.log({
      actor: unit.id,
      target: job.by,
      code: job.dice ? "harm_rolled" : "harm",
      values: { amount, ...(kept ? { armor: kept } : {}), ...(job.dice ? { dice: job.dice } : {}) },
      tone,
    });
    const { left } = this.healthOf(unit);
    if (health.shock) {
      const held = data.leans?.find((one) => one.shock)?.bonus ?? 0;
      const worst = Math.min(held, -Math.min(health.shock, amount));
      data.leans = [
        ...(data.leans ?? []).filter((one) => !one.shock),
        { bonus: worst, until: "roll", for: "actions", shock: true, from: "Shock" },
      ];
    }
    if (health.whole && amount >= most) return this.fall(ctx, unit, health.whole);
    const major = !!health.major && amount >= most * health.major.part;
    if (major) {
      data.major = true;
      // Whoever falls with it has no need to be told they are knocked down as well.
      for (const id of (health.major!.conditions ?? []).filter((id) => left > 0 || this.lasts(id)))
        if (fighters.hold(unit, id, true, this.turnsOf(ctx, unit, id)))
          ctx.log({ actor: unit.id, code: "condition", values: { condition: fighters.conditionLabel(id) }, tone });
      this.sorelyHurt(unit);
    }
    if (left <= 0) {
      // One they brought from an earlier fight is on the sheet, and counts as much.
      const wounded =
        data.major || !!health.major?.conditions?.some((id) => this.lasts(id) && fighters.holds(unit, id));
      return this.fall(ctx, unit, wounded && health.zeroMajor ? health.zeroMajor : health.zero);
    }
    const { check, fails, reels } = health.major ?? {};
    if (major && check && (fails || reels) && !this.plainCheck(ctx, unit, check).success) {
      if (fails) this.fall(ctx, unit, fails);
      else {
        data.lost = Math.max(1, data.lost ?? 0);
        for (const id of reels!)
          if (fighters.hold(unit, id, true, 1))
            ctx.log({ actor: unit.id, code: "condition", values: { condition: fighters.conditionLabel(id) }, tone });
      }
    }
    fighters.refresh(unit);
  }

  /** Up, and with a major wound: the sheet says so, and does not call them healthy or unconscious. */
  private sorelyHurt(unit: CyaUnit): void {
    const { health } = this.cya;
    if (health.how !== "pool" || !health.major?.states) return;
    if (!health.major.conditions?.some((id) => this.lasts(id) && this.fighters.holds(unit, id))) return;
    for (const [state, value] of Object.entries(health.major.states))
      this.fighters.sheet(unit, { op: "state", state, value });
  }

  /** Whether a condition stays on the sheet when the fight is over. */
  private lasts(id: string): boolean {
    return this.definition.sheet.live.conditions.some((one) => one.id === id);
  }

  /** How long a condition put on by a heavy blow lasts: as long as where the ruleset's own actions put it on. Somebody
   *  knocked down by it gets up as they would after being thrown; what no action gives a length stays. */
  private turnsOf(ctx: CyaContext, unit: CyaUnit, id: string): number {
    const { actions, places, foes } = this.cya;
    const turns = [
      ...actions.flatMap((one) => one.win ?? []),
      ...Object.values(places ?? {}).flatMap((one) => one.win ?? []),
      ...[...foes.grades, ...foes.creatures].flatMap((foe) => foe.moves.flatMap((move) => move.also ?? [])),
    ].find((one) => one.condition?.id === id && !one.condition.off && one.condition.turns)?.condition?.turns;
    // Struck in their own turn, that turn's end is not yet one of them.
    return turns ? turns + Number(ctx.state.turn?.unit === unit.id) : 0;
  }

  /** The ways a blow of so many steps can be taken: one box that holds as much, consequences, or both. */
  private ways(unit: CyaUnit, amount: number, kind: string | undefined) {
    const { health } = this.cya;
    if (health.how !== "boxes") return [];
    const of = health.kinds.find((one) => one.id === kind) ?? health.kinds[0]!;
    const data = fighterData(unit);
    const live = this.fighters.live(unit);
    const row = !of.boxes
      ? []
      : data.foe
        ? (data.boxes?.[of.boxes] ?? [])
        : (live?.tracks.find((one) => one.id === of.boxes)?.wound?.marks ?? []);
    const count = data.foe ? row.length : (live?.tracks.find((one) => one.id === of.boxes)?.wound?.levels.length ?? 0);
    const boxes = Array.from({ length: count }, (_, at) => ({
      box: at + 1,
      worth: health.worth === "place" ? at + 1 : 1,
    })).filter(({ box }) => !row[box - 1]);
    const free = health.consequences.filter((one) =>
      data.foe
        ? data.boxes?.[one.track]?.some((full) => !full)
        : (live?.tracks.find((track) => track.id === one.track)?.value ?? 1) <
          (live?.tracks.find((track) => track.id === one.track)?.max ?? 0),
    );
    const ways: Array<{ box?: number; boxes?: string; consequences: string[] }> = [];
    for (let set = 0; set < 2 ** free.length; set++) {
      const taken = free.filter((_, at) => set & (1 << at));
      const left = amount - taken.reduce((sum, one) => sum + one.takes, 0);
      // Nobody takes a wound that was not needed.
      if (taken.some((one) => left + one.takes <= 0)) continue;
      const names = taken.map((one) => one.track);
      if (left <= 0) {
        ways.push({ consequences: names });
        continue;
      }
      const box = boxes.find((one) => one.worth >= left);
      if (box) ways.push({ box: box.box, boxes: of.boxes, consequences: names });
    }
    return ways.sort((a, b) => a.consequences.length - b.consequences.length).slice(0, 7);
  }

  private askHarm(ctx: CyaContext, unit: CyaUnit, amount: number, job: Extract<Job, { do: "harm" }>): void {
    const { health } = this.cya;
    if (health.how !== "boxes") return;
    const label = (id: string) => this.definition.sheet.live.tracks.find((one) => one.id === id)?.label ?? id;
    ctx.log({
      actor: unit.id,
      target: job.by,
      code: job.dice ? "harm_rolled" : "harm",
      values: { amount, ...(job.dice ? { dice: job.dice } : {}) },
      tone: unit.side === "foe" ? "good" : "bad",
    });
    const ways = this.ways(unit, amount, job.kind);
    if (!ways.length) return this.fall(ctx, unit, health.zero);
    ctx.ask({
      unit: unit.id,
      kind: "harm",
      code: "harm",
      values: { amount, action: job.name },
      options: [
        ...ways.map((way, at) => ({
          id: `way${at}`,
          label: [...(way.box ? [`${label(way.boxes!)} ${way.box}`] : []), ...way.consequences.map(label)].join(" + "),
          ...(way.consequences.length && unit.side === "party" ? { words: "optional" as const } : {}),
        })),
        { id: "out", label: "taken_out" },
      ],
      memo: { ways, name: job.name, by: job.by, best: "way0" },
    });
  }

  private takeHarm(ctx: CyaContext, unit: CyaUnit, memo: Record<string, unknown>, option: string, said?: string): void {
    const { health } = this.cya;
    if (health.how !== "boxes") return;
    const way = (memo.ways as Array<{ box?: number; boxes?: string; consequences: string[] }>)[Number(option.slice(3))];
    if (option === "out" || !way) return this.fall(ctx, unit, health.zero);
    const data = fighterData(unit);
    const live = this.definition.sheet.live;
    if (way.box && way.boxes) {
      if (data.foe) data.boxes![way.boxes]![way.box - 1] = true;
      else
        this.fighters.sheet(unit, {
          op: "damage",
          track: way.boxes,
          kind: live.tracks.find((one) => one.id === way.boxes)!.kinds![0]!.id,
          amount: 1,
          box: way.box,
        });
    }
    const by = ctx.unit(String(memo.by));
    // Whoever bears a wound may say what it is; the blow's own name stands otherwise.
    const wound = said || String(memo.name);
    for (const id of way.consequences) {
      const track = live.tracks.find((one) => one.id === id)!;
      const words = `${track.label}: ${wound}`;
      data.consequences = add(data.consequences, 1);
      if (data.foe) {
        const row = data.boxes![id]!;
        row[row.indexOf(false)] = true;
      } else {
        this.fighters.sheet(unit, { op: "track", track: id, by: 1 });
        const note = health.consequences.find((one) => one.track === id)?.note;
        if (note) this.fighters.sheet(unit, { op: "note", field: note, value: wound });
      }
      const all = notes(ctx.state);
      all.openings = (all.openings ?? 0) + 1;
      ctx.state.openings.push({
        id: `made${all.openings}`,
        kind: "consequence",
        label: words,
        on: unit.id,
        ...(by ? { by: by.id, free: { [by.side]: 1 } } : {}),
      });
      ctx.log({
        actor: unit.id,
        code: "consequence",
        values: { consequence: words },
        tone: unit.side === "foe" ? "good" : "bad",
      });
    }
    this.fighters.refresh(unit);
  }

  // ── Dread ──

  /** Everybody bears the sight of what they had not seen before. */
  private look(ctx: CyaContext): void {
    const { dread } = this.cya;
    if (!dread) return;
    for (const unit of cyaIn(ctx.state, "party"))
      for (const foe of cyaIn(ctx.state, "foe")) {
        const kind = fighterData(foe).foe;
        const data = fighterData(unit);
        if (!kind?.dread || data.seen?.includes(kind.id) || unit.out) continue;
        data.seen = [...(data.seen ?? []), kind.id];
        ctx.log({ actor: unit.id, target: foe.id, code: "dread" });
        this.shaken(ctx, unit, this.plainCheck(ctx, unit, { saves: [dread.save] }, kind.dread).lost);
      }
  }

  private shaken(ctx: CyaContext, unit: CyaUnit, lost: number): void {
    const breaks = this.cya.dread?.breaks;
    if (lost > 0)
      for (const one of reachDreadLimits(this.fighters, unit))
        ctx.log({
          actor: unit.id,
          code: "condition",
          values: { condition: one.label },
          ...(one.text ? { text: one.text } : {}),
          tone: "bad",
        });
    if (!breaks || lost < breaks.at || unit.out) return this.fighters.refresh(unit);
    if (breaks.check && this.plainCheck(ctx, unit, breaks.check).success !== (breaks.on === "success")) return;
    const bout = breaks.bouts[ctx.roll(breaks.bouts.length) - 1]!;
    const rounds = Math.max(1, this.fighters.amount(unit, breaks.rounds, 0, ctx.roll).total);
    for (const id of breaks.conditions ?? []) this.fighters.hold(unit, id, true);
    for (const [state, value] of Object.entries(breaks.states ?? {}))
      this.fighters.sheet(unit, { op: "state", state, value });
    fighterData(unit).bout = { does: bout.does, label: bout.label, until: ctx.state.round + rounds - 1 };
    ctx.log({ actor: unit.id, code: "bout", values: { bout: bout.label, rounds }, text: bout.text, tone: "bad" });
    this.fighters.refresh(unit);
  }

  // ── Places and chases ──

  private moveTo(ctx: CyaContext, unit: CyaUnit, zone: string): void {
    unit.at = zone;
    ctx.log({
      actor: unit.id,
      code: "moves",
      values: { place: ctx.state.zones.find((one) => one.id === zone)?.label ?? zone },
    });
  }

  private speed(ctx: CyaContext, unit: CyaUnit): number {
    const { chase } = notes(ctx.state);
    return chase?.speed[unit.id] ?? this.fighters.value(unit, this.cya.chase?.speed);
  }

  private startChase(ctx: CyaContext, side: CyaUnit["side"]): void {
    const rules = this.cya.chase;
    const { state } = ctx;
    if (!rules || notes(state).chase) return;
    const hazards: Record<string, string> = {};
    const id = (at: number) => `run${at}`;
    state.zones = Array.from({ length: rules.length }, (_, at) => {
      const hard = at > 2 && ctx.roll(2) === 1 ? rules.hazards[ctx.roll(rules.hazards.length) - 1] : undefined;
      if (hard) hazards[id(at)] = hard.id;
      return {
        id: id(at),
        label: hard?.label ?? rules.open[ctx.roll(rules.open.length) - 1]!,
        next: [...(at ? [id(at - 1)] : []), ...(at < rules.length - 1 ? [id(at + 1)] : [])],
      };
    });
    const speed: Record<string, number> = {};
    ctx.log({ code: "chase", tone: "plain" });
    notes(state).chase = { side, hazards, speed };
    for (const unit of cyaIn(state)) {
      unit.at = id(unit.side === side ? 2 : 0);
      let own = this.fighters.value(unit, rules.speed);
      if (rules.check) {
        const thrown = this.plainCheck(ctx, unit, rules.check);
        const band = cyaBand(this.definition, thrown);
        own += !thrown.success ? -1 : band && this.cya.best?.includes(band) ? 1 : 0;
      }
      speed[unit.id] = own;
    }
    // What lay about where they fought is behind them.
    state.openings = state.openings.filter((one) => one.on);
    if (state.turn) state.turn.main = 0;
  }

  private run(ctx: CyaContext, unit: CyaUnit): void {
    const { state } = ctx;
    const chase = notes(state).chase!;
    const rules = this.cya.chase!;
    const at = state.zones.findIndex((one) => one.id === unit.at);
    const next = state.zones[at + 1];
    if (next) {
      this.moveTo(ctx, unit, next.id);
      const hazard = rules.hazards.find((one) => one.id === chase.hazards[next.id]);
      if (hazard && !this.plainCheck(ctx, unit, hazard.check).success) {
        ctx.log({
          actor: unit.id,
          code: "stumbles",
          values: { hazard: hazard.label },
          ...(hazard.text ? { text: hazard.text } : {}),
          tone: unit.side === "party" ? "bad" : "good",
        });
        if (state.turn) state.turn.main = 0;
        if (hazard.lose?.length) {
          notes(state).todo = [
            { do: "effects", effects: hazard.lose, self: unit.id, other: unit.id, margin: 0, own: false },
          ];
          this.go(ctx);
        }
      }
    }
    if (unit.out) return;
    const place = (one: CyaUnit) => state.zones.findIndex((zone) => zone.id === one.at);
    const runs = unit.side === chase.side;
    const lead = Math.min(...cyaFoesOf(state, unit).map((one) => (place(unit) - place(one)) * (runs ? 1 : -1)));
    // How it stands, so running is a race with an end in sight.
    if (Number.isFinite(lead))
      ctx.log({
        actor: unit.id,
        code: runs ? "chase_lead" : lead > 0 ? "chase_behind" : "chase_caught",
        values: runs
          ? { lead, away: rules.away, left: Math.max(0, state.zones.length - 1 - place(unit)) }
          : { behind: lead },
        tone: "plain",
      });
    if (runs && (lead >= rules.away || place(unit) >= state.zones.length - 1)) cyaTakeOut(ctx, unit, "fled");
  }
}

/** A copy of a fight to try something out on, with dice of its own. Sheets and kinds are never written to in place. */
function triedOut(state: CyaState, at: number): CyaState {
  const units = state.units.map((unit) => {
    const { live, foe, ...rest } = fighterData(unit);
    return {
      ...unit,
      meters: unit.meters,
      data: { ...structuredClone(rest), ...(live === undefined ? {} : { live }), ...(foe ? { foe } : {}) },
    } as CyaUnit;
  });
  return {
    ...structuredClone({ ...state, units: [], log: [] }),
    units,
    seed: (state.seed + 7919 * (at + 1)) >>> 0,
    asking: null,
  };
}

function drawBy<T>(ctx: CyaContext, list: readonly T[], weight: (one: T) => number): T {
  const all = list.reduce((sum, one) => sum + weight(one), 0);
  let at = (ctx.roll(1000) / 1000) * all;
  for (const one of list) {
    at -= weight(one);
    if (at <= 0) return one;
  }
  return list.at(-1)!;
}
