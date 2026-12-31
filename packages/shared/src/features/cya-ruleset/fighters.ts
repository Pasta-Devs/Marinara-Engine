// Who fights in a Choose Your Action fight under a tabletop ruleset: a member of the party by their own sheet, a foe
// by the numbers the ruleset gives its kind. Everything the rules ask of either goes through here, so an action never
// needs to know which of the two it is about.
import type { CombatTemperament } from "../combat-ai.js";
import { cyaLeanWords, cyaRulesOf, rollsOver } from "./throws.js";
import type { RulesetDefinition } from "../../schemas/ruleset.schema.js";
import type {
  RulesetCya,
  RulesetCyaCheck,
  RulesetCyaFoe,
  RulesetCyaNumber,
  RulesetCyaWeapon,
} from "../../schemas/ruleset-cya.schema.js";
import type { CyaMeter, CyaState, CyaUnit } from "../cya-combat/types.js";
import {
  applyRulesetSheetOp,
  evaluateRulesetSheetLive,
  readRulesetLive,
  type ResolvedRulesetLive,
  type RulesetSheetOp,
} from "../rulesets/live-state.js";
import {
  resolveRulesetValueRef,
  rulesetCheckOverride,
  rulesetTierRank,
  type EvaluatedRulesetSheet,
  type RulesetCheckTarget,
  type RulesetSheetItem,
} from "../rulesets/sheet-math.js";

type Build = Parameters<typeof readRulesetLive>[1];

/** The sheet of somebody in the party, as the server read it. The live half moves with the fight and is in the state. */
export interface CyaSheet {
  build: Build;
  items?: RulesetSheetItem[];
}

/** A change to somebody's next rolls. */
export interface CyaLean {
  bonus?: number;
  dice?: number;
  dark?: number;
  until: "roll" | "turn";
  for: "any" | "actions" | "answers" | "shots";
  /** From being hurt, which never adds up past its most. */
  shock?: true;
  /** What it comes from, by name, and what one such thing never adds to twice. */
  from?: string;
  key?: string;
}

/** What the fight remembers of a fighter: `unit.data`. */
export interface CyaFighterData {
  /** The party's live state, which is written back to the sheet. */
  live?: unknown;
  /** The foe's kind with its numbers, and what is left of it. */
  foe?: RulesetCyaFoe;
  left?: number;
  boxes?: Record<string, boolean[]>;
  /** Conditions held, each with the turns it still lasts (0: until it is taken off). */
  on?: Record<string, number>;
  leans?: CyaLean[];
  /** Answers given this round. */
  answered?: number;
  /** How it fights, where the story says so (`minds.ts`), what it did last and how often in a row, how its moves have
   *  done (above nothing: well), who has landed how many blows on it, and who the last. */
  temper?: CombatTemperament;
  last?: { action: string; times: number };
  /** Its last few moves, the latest last. */
  recent?: string[];
  tried?: Record<string, number>;
  struck?: Record<string, number>;
  by?: string;
  /** Its phase has begun. */
  phased?: true;
  /** Turns that are lost. */
  lost?: number;
  /** They lost their latest turn, so nobody can take the next one from them as well. */
  spared?: true;
  /** Who holds them, and with what, while the lost turn is a hold. */
  heldBy?: { id: string; with: string };
  /** Who holds them while they take their turn: they can do nothing to anybody else. */
  grip?: string;
  /** What holds them there, in words. */
  grasp?: string;
  /** The round it last sat out a turn it had lost. */
  satOut?: number;
  /** Times they gave up a turn for a better answer. */
  dives?: number;
  /** Times each action or move was done. */
  done?: Record<string, number>;
  /** Shots left and weapons that jammed. */
  shots?: Record<string, number>;
  /** Shots fired so far with each weapon. */
  fired?: Record<string, number>;
  /** Who they last fought hand to hand with, and in which round. */
  close?: { with: string; round: number };
  jammed?: string[];
  /** Weapons picked up from somebody who fell, and those of theirs that somebody took. */
  took?: CyaArm[];
  gave?: string[];
  /** Kinds of creature whose sight they have already borne. */
  seen?: string[];
  /** Out of their own hands: what they do, and until which round. */
  bout?: { does: string; label: string; until: number };
  /** Harm a foe has taken past nothing. */
  below?: number;
  major?: boolean;
  steady?: boolean;
  /** The round they fell in, dying. */
  fell?: number;
  consequences?: number;
}

export const fighterData = (unit: CyaUnit): CyaFighterData => (unit.data ??= {}) as CyaFighterData;

const slug = (words: unknown) =>
  String(words ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The weapon in hand, as a fight reads it. */
export interface CyaArm extends RulesetCyaWeapon {
  own?: true;
}

export class CyaFighters {
  private kinds?: Set<string>;
  /** The last few states of each sheet as they were read: a foe that weighs its moves goes back and forth in them. */
  private read = new Map<string, Array<{ of: unknown; live: ResolvedRulesetLive; sheet: EvaluatedRulesetSheet }>>();
  constructor(
    readonly definition: RulesetDefinition,
    readonly cya: RulesetCya,
    readonly sheets: Readonly<Record<string, CyaSheet>>,
  ) {}

  private party(unit: CyaUnit) {
    const own = this.sheets[unit.id];
    if (!own) return null;
    const stored = fighterData(unit).live;
    const kept = this.read.get(unit.id) ?? [];
    const known = kept.find((one) => one.of === stored);
    if (known) return known;
    const read = {
      of: stored,
      live: readRulesetLive(this.definition, own.build, stored, own.items),
      sheet: evaluateRulesetSheetLive(this.definition, own.build, stored, own.items),
    };
    // The oldest stays: it is what the others are tried out from.
    this.read.set(unit.id, kept.length < 6 ? [...kept, read] : [...kept.slice(3), read]);
    return read;
  }

  /** One command on the sheet of somebody in the party. */
  sheet(unit: CyaUnit, op: RulesetSheetOp, roll?: (sides: number) => number): boolean {
    const own = this.sheets[unit.id];
    if (!own) return false;
    const done = applyRulesetSheetOp(this.definition, own.build, fighterData(unit).live, op, roll, own.items);
    if (done.ok) fighterData(unit).live = done.live;
    return done.ok;
  }

  value(unit: CyaUnit, ref: RulesetCyaNumber | undefined): number {
    if (ref === undefined) return 0;
    if (typeof ref === "number") return ref;
    const [of, id] = Object.entries(ref)[0] as [string, string];
    const party = this.party(unit);
    if (!party) {
      const { foe } = fighterData(unit);
      return foe?.numbers[id] ?? (of === "skill" || of === "save" ? foe?.numbers.any : undefined) ?? 0;
    }
    const { live, sheet } = party;
    if (of === "skill") return sheet.skillMods[id] ?? 0;
    if (of === "save") return sheet.saveMods[id] ?? 0;
    if (of === "ability") return (sheet.abilityMods[id] ?? 0) + (sheet.abilityCheckAdds?.[id] ?? 0);
    if (of === "derived") return sheet.derived[id] ?? 0;
    if (of === "field") return sheet.numbers[id] ?? 0;
    if (of === "pool") return live.pools.find((pool) => pool.key === id)?.value ?? 0;
    return live.tracks.find((track) => track.id === id)?.value ?? 0;
  }

  /** What a text field of the sheet says. */
  words(unit: CyaUnit, field: string): string {
    const value = this.sheets[unit.id]?.build.fields?.[field];
    return typeof value === "string" ? value.trim() : "";
  }

  live(unit: CyaUnit): ResolvedRulesetLive | null {
    return this.party(unit)?.live ?? null;
  }

  rows(unit: CyaUnit, list: string): Array<Record<string, unknown>> {
    const rows = this.sheets[unit.id]?.build.lists[list];
    return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : [];
  }

  /** Whether a list of theirs has a row by one of these names. */
  has(unit: CyaUnit, list: string, names: readonly string[]): boolean {
    const wanted = names.map(slug);
    return this.rows(unit, list).some((row) =>
      Object.values(row).some((cell) => typeof cell === "string" && wanted.includes(slug(cell))),
    );
  }

  /** The skill a cell of the sheet means, by id or label. */
  skillNamed(words: unknown): string | undefined {
    const wanted = slug(words);
    if (!wanted) return undefined;
    const { skills } = this.definition.sheet;
    return (
      skills.find((one) => slug(one.id) === wanted || slug(one.label) === wanted) ??
      skills.find((one) => slug(one.label).startsWith(wanted) || wanted.startsWith(slug(one.label)))
    )?.id;
  }

  /** What they can hit with: the weapons of the sheet, then bare hands. A foe has its moves instead. */
  arms(
    unit: CyaUnit,
    /** Those somebody took off them as well, for the count of what was fired. */ all = false,
  ): CyaArm[] {
    const { weapons } = this.cya;
    if (!weapons || !this.sheets[unit.id]) return [];
    if (!all && this.traits(unit).some((one) => one.unarmed)) return [weapons.bare];
    const arms: CyaArm[] = [];
    const listed = this.rows(unit, weapons.list);
    const written = new Set(listed.map((row) => slug(row[weapons.name])));
    // A weapon in the bags is one in hand's reach, whether or not anybody wrote it on the sheet; one the ruleset has no
    // numbers for is only a thing.
    const carried = (this.sheets[unit.id]?.items ?? []).flatMap((one) => {
      const name = one.name?.trim() ?? "";
      return name &&
        one.quantity > 0 &&
        !written.has(slug(name)) &&
        !this.beside(name, one.item?.category) &&
        this.known(name)
        ? [{ [weapons.name]: name } as Record<string, unknown>]
        : [];
    });
    for (const row of [...listed, ...carried]) {
      const name = String(row[weapons.name] ?? "").trim();
      if (!name) continue;
      const called = slug(name);
      const near = this.known(name);
      const skill = (weapons.skill && this.skillNamed(row[weapons.skill])) || near?.skill || weapons.bare.skill;
      const harm = weapons.damage
        ? String(row[weapons.damage] ?? "")
            .trim()
            .toLowerCase()
        : "";
      const damage = /^[0-9a-z+\-() _]+$/u.test(harm) && this.reads(harm) ? harm : near?.damage;
      if (!damage) continue;
      let id = near?.id ?? (called.replace(/ /gu, "_").replace(/[^a-z0-9_]/gu, "") || "weapon");
      while (arms.some((one) => one.id === id)) id += "_";
      arms.push({ ...(near ?? {}), id, label: name, skill, damage, own: true });
    }
    const { took = [], gave = [] } = fighterData(unit);
    const left = all ? arms : arms.filter((one) => !gave.includes(one.id));
    left.push(...took.filter((one) => all || !gave.includes(one.id)));
    if (!left.some((one) => one.id === weapons.bare.id)) left.push(weapons.bare);
    return left;
  }

  /** The stacks of what a weapon is loaded with: their own first, then the others', who hand it over. Most games keep
   *  everything in the player's bag. */
  rounds(unit: CyaUnit, ammo: string): RulesetSheetItem[] {
    const others = Object.keys(this.sheets).filter((id) => id !== unit.id);
    return [unit.id, ...others]
      .flatMap((id) => this.sheets[id]?.items ?? [])
      .filter((one) => one.stack?.ref === ammo && one.quantity > 0);
  }

  /** Whether it is its own ammunition: a stick of dynamite, a stone. */
  thrown(arm: RulesetCyaWeapon): boolean {
    const [catalog, entry] = arm.ammo?.split("/") ?? [];
    const item = this.definition.catalogs?.find((one) => one.id === catalog)?.entries?.find((one) => one.id === entry);
    return !!item && this.known(item.label)?.id === arm.id;
  }

  /** At the start: a weapon that takes ammunition holds what the party carries for it, up to what it takes. */
  load(units: readonly CyaUnit[]): void {
    const taken = new Map<string, number>();
    for (const unit of units)
      for (const arm of this.arms(unit)) {
        if (!arm.ammo || !arm.shots) continue;
        const carried = this.rounds(unit, arm.ammo).reduce((sum, one) => sum + one.quantity, 0);
        const used = taken.get(arm.ammo) ?? 0;
        const loaded = Math.min(arm.shots, Math.max(0, carried - used));
        taken.set(arm.ammo, used + loaded);
        const data = fighterData(unit);
        data.shots = { ...data.shots, [arm.id]: loaded };
      }
  }

  /** How many shots they can still load it with, or undefined where nobody counts them. */
  spare(units: readonly CyaUnit[], unit: CyaUnit, arm: RulesetCyaWeapon): number | undefined {
    if (!arm.ammo) return undefined;
    const stacks = this.rounds(unit, arm.ammo);
    const carried = stacks.reduce((sum, one) => sum + one.quantity, 0);
    // What was fired is gone, and what lies in their weapons now is carried in them.
    let used = 0;
    for (const one of units) {
      if (one.side !== "party" || one.helper) continue;
      const { fired, shots } = fighterData(one);
      const alike = (each: CyaArm) => each.ammo === arm.ammo;
      for (const each of this.arms(one, true).filter(alike)) used += fired?.[each.id] ?? 0;
      for (const each of this.arms(one).filter(alike)) used += shots?.[each.id] ?? each.shots ?? 0;
    }
    return Math.max(0, carried - used);
  }

  /** What goes with a weapon and is none: "Box of pistol cartridges" was shot with. By the kind of thing it is, where the ruleset sells its weapons as another; else by its name. */
  private beside(name: string, category: string | undefined): boolean {
    this.kinds ??= new Set(
      (this.definition.catalogs ?? []).flatMap((catalog) =>
        (catalog.entries ?? []).flatMap((entry) =>
          entry.item?.category && this.cya.weapons!.known.some((one) => slug(one.label) === slug(entry.label))
            ? [entry.item.category]
            : [],
        ),
      ),
    );
    if (category && this.kinds.size && !this.kinds.has(category)) return true;
    return /\b(?:cartridges?|rounds|shells|bullets|ammo|ammunition|magazines?|holster|sheath|scabbard|quiver|case|manual|cleaning)\b/u.test(
      slug(name.replace(/[,(]| with | and /iu, "|").split("|")[0]!),
    );
  }

  /** The weapon the ruleset has by this name. */
  known(name: string): RulesetCyaWeapon | undefined {
    const { bare, known } = this.cya.weapons!;
    const called = slug(name);
    return (
      [bare, ...known].find((one) => [one.id, one.label, ...(one.names ?? [])].some((each) => slug(each) === called)) ??
      // Named closely enough: "Webley .38 revolver" is the .38 revolver, by the longest name that fits.
      known
        .flatMap((one) => [one.label, ...(one.names ?? [])].map((each) => ({ one, words: slug(each) })))
        .filter(({ words }) => words.length > 1 && ` ${called} `.includes(` ${words} `))
        .sort((a, b) => b.words.length - a.words.length)[0]?.one
    );
  }

  /** Whether an amount is one: dice, numbers and words the ruleset has. */
  reads(amount: string): boolean {
    return amountTerms(amount).every(
      ({ term }) =>
        /^\d+$/u.test(term) ||
        /^\d*d\d+$/u.test(term) ||
        term === "margin" ||
        !!this.cya.amounts?.[term.replace(/^half\((.*)\)$/u, "$1")],
    );
  }

  /** Rolls an amount. `edge` counts every die at what makes the whole least or most; the words name what was thrown. */
  amount(
    unit: CyaUnit,
    amount: string,
    margin: number,
    roll: (sides: number) => number,
    edge?: "least" | "most",
  ): { total: number; faces: number[] } {
    const faces: number[] = [];
    const dice = (count: number, sides: number, sign: number) => {
      let sum = 0;
      // A die that is taken off makes the whole greatest where it shows least.
      const high = (edge === "most") === count * sign >= 0;
      for (let at = 0; at < Math.min(40, Math.abs(count)); at++) {
        const face = sides < 1 ? 0 : edge ? (high ? sides : 1) : roll(sides);
        faces.push(face);
        sum += face;
      }
      return count < 0 ? -sum : sum;
    };
    const one = (term: string, sign: number): number => {
      const half = /^half\((.+)\)$/u.exec(term);
      if (half) return Math.floor(one(half[1]!, sign) / 2);
      if (/^\d+$/u.test(term)) return Number(term);
      const thrown = /^(\d*)d(\d+)$/u.exec(term);
      if (thrown) return dice(Number(thrown[1] || 1), Number(thrown[2]), sign);
      if (term === "margin") return margin;
      const word = this.cya.amounts?.[term];
      if (!word) return 0;
      return (
        (word.sides === undefined
          ? 0
          : dice(Math.round(this.value(unit, word.count ?? 1)), Math.round(this.value(unit, word.sides)), sign)) +
        Math.round(this.value(unit, word.flat ?? 0))
      );
    };
    const total = amountTerms(amount).reduce((sum, { term, sign }) => sum + sign * one(term, sign), 0);
    return { total, faces };
  }

  /** The choices a check leaves open, best first. */
  choices(unit: CyaUnit, check: RulesetCyaCheck, arm?: { skill: string }): CyaCheckOf[] {
    const own = check.bonus ?? 0;
    const of = (type: CyaCheckOf["type"], ids: readonly string[] | undefined) =>
      (ids ?? []).map((id) => ({
        type,
        id,
        label: this.label(type, id),
        value: this.value(unit, { [type]: id } as RulesetCyaNumber) + own,
        ...this.over(unit, type, id),
      }));
    // Where a throw must reach the number, the lower one is the better.
    const good = (one: CyaCheckOf) => (rollsOver(cyaRulesOf(this.definition, one)) ? -one.value : one.value);
    const all = [
      ...(check.weapon && arm ? of("skill", [arm.skill]) : []),
      ...of("skill", check.skills),
      ...of("save", check.saves),
      ...of("ability", check.abilities),
      ...of("derived", check.derived),
    ]
      .filter((one, at, all) => all.findIndex((other) => other.type === one.type && other.id === one.id) === at)
      .sort((a, b) => good(b) - good(a));
    // What somebody never learned is no choice beside what serves as well: a burglar was asked whether to face it as a
    // fighter, a soldier or a brute, each for the same die.
    const skill = (one: CyaCheckOf) => one.type === "skill";
    return all.filter(
      (one) =>
        !skill(one) ||
        !all.some(
          (other) => skill(other) && good(other) >= good(one) && this.taken(unit, other.id) > this.taken(unit, one.id),
        ),
    );
  }

  /** The ruleset's own way to roll this check, where it has one and their sheet meets it. A foe has no sheet, so only one
   *  without a condition is theirs. */
  private over(unit: CyaUnit, type: CyaCheckOf["type"], id: string): { over?: number } {
    const { overrides } = this.definition.resolution;
    if (!overrides?.length || type === "derived") return {};
    const own = this.sheets[unit.id];
    const found = rulesetCheckOverride(
      this.definition,
      { type, id } as RulesetCheckTarget,
      (ref) => !!own && resolveRulesetValueRef(this.definition, own.build, ref, this.party(unit)!.sheet) !== 0,
    );
    return found ? { over: overrides.indexOf(found) } : {};
  }

  /** How much a skill is somebody's own: 2 with ranks in it, 1 for one nobody takes ranks in, 0 when never learned. */
  private taken(unit: CyaUnit, id: string): number {
    const sheet = this.party(unit)?.sheet;
    if (!sheet) return 0;
    if (rulesetTierRank(this.definition, sheet.skillTiers[id]) > 0) return 2;
    const cap = this.definition.sheet.skills.find((one) => one.id === id)?.cap;
    return cap && typeof cap === "object" && "const" in cap && cap.const === 0 ? 1 : 0;
  }

  label(type: CyaCheckOf["type"], id: string): string {
    const { sheet } = this.definition;
    const from = { skill: sheet.skills, save: sheet.saves, ability: sheet.abilities, derived: sheet.derived }[type];
    return from.find((one) => one.id === id)?.label ?? id;
  }

  /** Conditions somebody holds, by the sheet and by the fight. */
  holds(unit: CyaUnit, condition: string): boolean {
    const data = fighterData(unit);
    if (data.on && condition in data.on) return true;
    return !!this.live(unit)?.conditions.find((one) => one.id === condition)?.active;
  }

  hold(unit: CyaUnit, condition: string, active: boolean, turns = 0): boolean {
    const had = this.holds(unit, condition);
    const data = fighterData(unit);
    data.on = { ...data.on };
    // What has no end keeps none, whatever comes on top of it for a turn or two.
    const lasting = data.on[condition] ?? (had ? 0 : undefined);
    if (active) data.on[condition] = !turns || lasting === 0 ? 0 : Math.max(turns, lasting ?? 0);
    else delete data.on[condition];
    if (this.definition.sheet.live.conditions.some((one) => one.id === condition))
      this.sheet(unit, { op: "condition", condition, active });
    return had !== active;
  }

  /** What is on them, as a fight reads it. */
  traits(unit: CyaUnit) {
    return this.cya.conditions.filter((one) => this.holds(unit, one.id));
  }

  conditionLabel(id: string): string {
    return (
      this.cya.conditions.find((one) => one.id === id)?.label ??
      this.definition.sheet.live.conditions.find((one) => one.id === id)?.label ??
      id
    );
  }

  /** What is written beside a fighter: health first, then the counters the ruleset names. */
  refresh(unit: CyaUnit): void {
    const { health, shows } = this.cya;
    const data = fighterData(unit);
    const live = this.live(unit);
    const meters: CyaMeter[] = [];
    const { tracks, pools } = this.definition.sheet.live;
    const trackLabel = (id: string) => tracks.find((one) => one.id === id)?.label ?? id;
    if (live) {
      const pool = (id: string, tone: CyaMeter["tone"]) => {
        const at = live.pools.find((one) => one.key === id);
        if (at) meters.push({ id, label: at.label, value: at.value, max: at.max, shape: "bar", tone });
      };
      const track = (id: string) => {
        const at = live.tracks.find((one) => one.id === id);
        if (!at) return;
        const boxed = !!at.wound || (at.max - at.min <= 10 && at.min === 0);
        meters.push({
          id,
          label: at.label,
          value: at.wound ? at.wound.filled : at.value,
          max: at.max,
          shape: boxed ? "boxes" : "number",
          // Boxes marked one by one (Fate's stress): which ones, as a hit may fill the third and leave the first.
          ...(at.wound && at.wound.marks.includes("") ? { filled: at.wound.marks.map((mark) => mark !== "") } : {}),
          tone: at.wound || this.cya.ends.some((end) => end.track === id && end.at === "max") ? "bad" : "plain",
        });
      };
      if (health.how === "pool") pool(health.pool, "good");
      if (health.how === "boxes") {
        for (const kind of health.kinds) if (kind.boxes) track(kind.boxes);
        for (const one of health.consequences) track(one.track);
        for (const meter of meters) meter.tone = "bad";
      }
      for (const id of shows)
        if (!meters.some((one) => one.id === id)) {
          if (pools.some((one) => one.id === id)) pool(id, "plain");
          else track(id);
        }
    } else if (data.foe && !(unit.helper && health.how === "steps")) {
      if (typeof data.foe.health === "number")
        meters.push({
          id: "health",
          label:
            health.how === "pool"
              ? (pools.find((one) => one.id === health.pool)?.label ?? "")
              : health.how === "steps"
                ? health.label
                : "",
          value: data.left ?? data.foe.health,
          max: data.foe.health,
          shape: health.how === "steps" ? "boxes" : "bar",
          tone: "good",
        });
      for (const [id, boxes] of Object.entries(data.boxes ?? {}))
        meters.push({
          id,
          label: trackLabel(id),
          value: boxes.filter(Boolean).length,
          filled: boxes,
          max: boxes.length,
          shape: "boxes",
          tone: "bad",
        });
    }
    unit.meters = meters;
    const held = new Set([
      ...Object.keys(data.on ?? {}),
      ...(live?.conditions.filter((one) => one.active).map((one) => one.id) ?? []),
    ]);
    // Whoever is out of the fight is in nobody's hold any more.
    const gripped = (id: string) => !!unit.out && !!this.cya.conditions.find((one) => one.id === id)?.held;
    // A foe who is out of it is neither behind cover nor on the floor for the fight any more.
    if (unit.out && unit.side === "foe") unit.marks = [];
    else
      unit.marks = [
        ...[...held].filter((id) => !gripped(id)).map((id) => this.conditionLabel(id)),
        ...(data.bout ? [data.bout.label] : []),
      ];
    if (data.lost && data.heldBy) unit.held = data.heldBy;
    else if (data.grip) unit.held = { id: data.grip, with: data.grasp ?? "" };
    else delete unit.held;
    const leans = (data.leans ?? []).flatMap((lean) =>
      lean.from
        ? [
            {
              by: cyaLeanWords(this.definition, lean),
              from: lean.from,
              ...(lean.until === "turn" ? { turn: true as const } : {}),
            },
          ]
        : [],
    );
    if (leans.length) unit.leans = leans;
    else delete unit.leans;
  }

  /** How much is left of somebody, 0 to 1. */
  part(unit: CyaUnit): number {
    const { health } = this.cya;
    const good = unit.meters.find((one) => one.tone === "good");
    if (good) return good.max > 0 ? good.value / good.max : 1;
    if (health.how !== "boxes") return 1;
    // Each kind of harm by itself, with the wounds that take any kind: somebody beaten bloody is nearly done for, however
    // calm they are. The kind they are struck with is the one that has left them the least.
    const row = (ids: readonly string[]) => unit.meters.filter((one) => ids.includes(one.id));
    const wounds = row(health.consequences.map((one) => one.track));
    const kinds = health.kinds.flatMap((one) => (one.boxes ? [row([one.boxes])] : [])).filter((one) => one.length);
    const struck = kinds.filter((one) => one.some(({ value }) => value > 0));
    const left = (struck.length ? struck : kinds.length ? kinds : [[]]).map((boxes) => {
      const all = [...boxes, ...wounds];
      const most = all.reduce((sum, one) => sum + one.max, 0);
      return most ? 1 - all.reduce((sum, one) => sum + one.value, 0) / most : 1;
    });
    return Math.min(...left);
  }
}

/** A check as somebody makes it. */
export interface CyaCheckOf {
  type: "skill" | "save" | "ability" | "derived";
  id: string;
  label: string;
  value: number;
  /** The override it rolls with, by its place in `resolution.overrides`. */
  over?: number;
}

/** What a check gives its throw. */
export const cyaThrowOf = (of: CyaCheckOf) => ({
  label: of.label,
  value: of.value,
  isSave: of.type === "save",
  ...(of.over === undefined ? {} : { over: of.over }),
});

function amountTerms(amount: string): Array<{ term: string; sign: 1 | -1 }> {
  const words = amount.toLowerCase().replace(/\s+/gu, "");
  return [...words.matchAll(/([+-]?)(half\([^()]*\)|[^+-]+)/gu)].map((found) => ({
    term: found[2]!,
    sign: found[1] === "-" ? -1 : 1,
  }));
}

/** Zones one can get to, by how many moves it takes. */
export function cyaDistance(state: CyaState, from: string | undefined, to: string | undefined): number {
  if (!state.zones.length || !from || !to || from === to) return 0;
  const near = (id: string) => {
    const zone = state.zones.find((one) => one.id === id);
    return zone?.next ?? state.zones.filter((one) => one.id !== id).map((one) => one.id);
  };
  const seen = new Set([from]);
  let edge = [from];
  for (let steps = 1; edge.length; steps++) {
    edge = edge.flatMap(near).filter((id) => !seen.has(id) && seen.add(id));
    if (edge.includes(to)) return steps;
  }
  return Infinity;
}

/** The next zone on the way to another. */
export function cyaStepTo(state: CyaState, from: string | undefined, to: string | undefined): string | undefined {
  if (!from || !to || from === to) return undefined;
  const zone = state.zones.find((one) => one.id === from);
  const next = zone?.next ?? state.zones.filter((one) => one.id !== from).map((one) => one.id);
  return [...next].sort((a, b) => cyaDistance(state, a, to) - cyaDistance(state, b, to))[0];
}

export function cyaStepAway(state: CyaState, from: string | undefined, to: string | undefined): string | undefined {
  if (!from || !to) return undefined;
  const zone = state.zones.find((one) => one.id === from);
  const next = zone?.next ?? state.zones.filter((one) => one.id !== from).map((one) => one.id);
  const best = [...next].sort((a, b) => cyaDistance(state, b, to) - cyaDistance(state, a, to))[0];
  return best && cyaDistance(state, best, to) > cyaDistance(state, from, to) ? best : undefined;
}
