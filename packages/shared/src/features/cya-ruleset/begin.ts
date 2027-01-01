// A fight under a tabletop ruleset, put together: the party from their sheets, the foes from the ruleset's own kinds.
import type { RulesetDefinition } from "../../schemas/ruleset.schema.js";
import type { RulesetCya, RulesetCyaFoe } from "../../schemas/ruleset-cya.schema.js";
import type { CombatTemperament } from "../combat-ai.js";
import type { GameDifficulty } from "../combat-conditions.js";
import { createCyaState } from "../cya-combat/engine.js";
import type { CyaOpening, CyaRunBy, CyaState, CyaUnit, CyaZone } from "../cya-combat/types.js";
import { rulesetArmNamed } from "../ruleset-combat/told-arms.js";
import { fighterData, type CyaFighters, type CyaSheet } from "./fighters.js";
import { CYA_RULESET_PROVIDER, RulesetCyaProvider } from "./provider.js";

export interface CyaRulesetMember extends CyaSheet {
  id: string;
  name: string;
  card?: string;
  run?: CyaRunBy;
  /** The live half of their sheet as it stands. */
  live: unknown;
  /** Not in it from the start: they were already down. */
  out?: CyaUnit["out"];
  /** Kinds whose sight they have already borne in the story. */
  faced?: readonly string[];
}

export interface CyaRulesetFoe {
  /** The ruleset's kind: a grade or a creature, by id. */
  kind: string;
  /** What the story calls it. */
  name?: string;
  /** Where it stands, by zone. */
  at?: string;
  /** What the story has in its hands, by name: fought with where the ruleset has such a weapon. */
  arms?: readonly string[];
  /** What the story says they look like, for their figure. */
  looks?: string;
  /** How they fight, where the story says what they are like. */
  temper?: CombatTemperament;
  /** Steps above (or below) what its kind usually is: how the game's difficulty makes a foe tougher or weaker while it
   *  stays what the story says. */
  step?: number;
}

/** What a name says they hold, else the name itself. */
const carried = (name: string) => /\s(?:with|carrying|holding|swinging|wielding)\s+(\S.*)/iu.exec(name)?.[1] ?? name;

/** How many things somebody with the story's weapon knows to do, at least where the ruleset has as many. */
const ARMED_MOVES = 5;
/** A person of the ruleset with the weapons the story gives them, in place of the ones their kind usually has: a "guard" in
 *  a Chicago of 1998 stood behind a sword and a shield. What they do without a weapon
 *  stays. */
export function cyaArmedFoe(
  cya: RulesetCya,
  fighters: CyaFighters,
  foe: RulesetCyaFoe,
  arms: readonly string[] | undefined,
  name = "",
): RulesetCyaFoe {
  if (!cya.weapons) return cyaFoeAsTold(cya, foe, arms, name);
  if (!["person", "leader"].includes(foe.mind)) return foe;
  const own = foe.moves.filter((move) => move.damage !== undefined);
  // A weapon in what the story calls them is theirs too: "Bodyguard with revolver".
  // Their own name goes before a list told of the whole group: the cultist with the club struck with the other one's
  // knife.
  const called = carried(name) === name ? undefined : fighters.known(carried(name));
  const lists = !arms?.length || (called && !arms.some((words) => fighters.known(words)?.id === called.id));
  const named = (lists ? [carried(name)] : arms)
    .flatMap((words) => {
      const arm = fighters.known(words);
      // It keeps the name the story has for it: a rapier fights as a sword.
      return arm ? [{ ...arm, label: rulesetArmNamed(words)?.name ?? arm.label }] : [];
    })
    .filter((arm) => arm.id !== cya.weapons!.bare.id);
  if (!named.length || !own.length) return foe;
  const played = (far: boolean) =>
    cya.actions.find(
      (one) => one.group === "attack" && one.check?.weapon && (one.weapon ?? "any") === (far ? "ranged" : "melee"),
    ) ?? cya.actions.find((one) => one.group === "attack" && one.check?.weapon);
  const best = Math.max(...own.map((move) => (move.skill ? (foe.numbers[move.skill] ?? foe.numbers.any ?? 0) : 0)));
  const unit = { id: "foe", name: "", side: "foe", run: "auto", meters: [], marks: [] } as CyaUnit;
  fighterData(unit).foe = foe;
  const worth = (amount: string | undefined) =>
    amount && !amount.includes("margin") && fighters.reads(amount)
      ? fighters.amount(unit, amount, 2, (sides) => (sides + 1) / 2).total
      : 0;
  const usual = [...own].sort((a, b) => worth(b.damage) - worth(a.damage))[0]!;
  const moves = [...new Map(named.map((arm) => [arm.id, arm])).values()].slice(0, 3).flatMap((arm) => {
    const far = arm.range !== undefined;
    const action = played(far);
    if (!action) return [];
    // An amount that leans on a number this foe does not have comes to nothing: then they hit as hard as they usually do.
    const own = arm.damage.includes("margin") || worth(arm.damage) >= 2 ? arm.damage : (usual.damage ?? arm.damage);
    return [
      {
        action: action.id,
        label: arm.label,
        skill: arm.skill,
        damage: own,
        weight: far ? 5 : 3,
        ...(far ? { range: arm.range } : {}),
        ...(arm.impales ? { impales: true as const } : {}),
        ...(arm.pierces ? { pierces: true as const } : {}),
        ...(arm.kind ? { kind: arm.kind } : {}),
      },
    ];
  });
  if (!moves.length) return foe;
  // Somebody with only a gun still has their hands up close.
  const { bare } = cya.weapons;
  const near = moves.every((move) => move.range !== undefined) && played(false);
  if (near)
    moves.push({
      action: near.id,
      label: bare.label,
      skill: bare.skill,
      damage: worth(bare.damage) >= 1 || bare.damage.includes("margin") ? bare.damage : "1",
      weight: 1,
      ...(bare.kind ? { kind: bare.kind } : {}),
    });
  // With one weapon in place of its own three, a "hatchet man" did the same two things all fight: what other people of the ruleset do without a weapon, anybody can do.
  const kept = foe.moves.filter((move) => move.damage === undefined);
  for (const move of cya.foes.grades.flatMap((one) => (one.mind === "person" ? one.moves : []))) {
    if (moves.length + kept.length >= ARMED_MOVES) break;
    const def = cya.actions.find((one) => one.id === move.action);
    if (!def || def.has || def.cost || move.damage !== undefined || move.inPhase !== undefined) continue;
    if (kept.some((one) => one.action === move.action)) continue;
    kept.push({ ...move, weight: 1 });
  }
  return {
    ...foe,
    numbers: {
      ...foe.numbers,
      ...Object.fromEntries(moves.map((move) => [move.skill, foe.numbers[move.skill] ?? best])),
    },
    moves: [...moves, ...kept],
  };
}

/**
 * The same where a ruleset keeps no list of weapons (Fate): a person fights with what the story put in their hands, and
 * their move takes its name. (the duellist with a rapier fired a quick shot, and the
 * bodyguard with the revolver never did.)
 */
function cyaFoeAsTold(
  cya: RulesetCya,
  foe: RulesetCyaFoe,
  arms: readonly string[] | undefined,
  name: string,
): RulesetCyaFoe {
  if (!["person", "leader"].includes(foe.mind)) return foe;
  const told = [carried(name), ...(arms ?? [])].flatMap((words) => rulesetArmNamed(words) ?? []);
  if (!told.length) return foe;
  const attack = (move: RulesetCyaFoe["moves"][number]) =>
    cya.actions.some(
      (one) =>
        one.id === move.action &&
        one.group === "attack" &&
        (move.kind ?? (move.skill ? one.kinds?.[move.skill] : undefined)) !== "mental",
    );
  const far = (move: RulesetCyaFoe["moves"][number]) => move.range !== undefined;
  const gun = told.find((one) => one.shoots);
  const blade = told.find((one) => !one.shoots);
  const own = foe.moves.filter((move) => attack(move) && !far(move));
  let shots = foe.moves.filter((move) => attack(move) && far(move));
  // Somebody who usually has none shoots as others of the ruleset do, and as well as they fight.
  if (gun && !shots.length && own.length) {
    const lent = cyaFoeKinds(cya)
      .filter((one) => ["person", "leader"].includes(one.mind))
      .flatMap((one) => one.moves)
      .find((move) => attack(move) && far(move));
    if (lent) shots = [{ ...lent, damage: own[0]!.damage }];
  }
  // Without the weapon for either kind, nothing is known to be wrong.
  if ((gun && !shots.length) || (!gun && !own.length)) return foe;
  const skill = Math.max(...[...own, ...shots].map((move) => (move.skill ? (foe.numbers[move.skill] ?? 0) : 0)));
  const named = (moves: RulesetCyaFoe["moves"], arm: { name: string } | undefined, weight: number) =>
    // (a hired knife's blow is not called "Hired knife" as well)
    moves.map((move, at) => ({
      ...move,
      ...(arm && at === 0 && !(carried(name) === name && name.toLowerCase().includes(arm.name.toLowerCase()))
        ? { label: arm.name }
        : {}),
      weight,
    }));
  return {
    ...foe,
    numbers: {
      ...foe.numbers,
      ...(gun && shots[0]!.skill && foe.numbers[shots[0]!.skill] === undefined ? { [shots[0]!.skill]: skill } : {}),
    },
    moves: [
      ...(gun ? named(shots, gun, 5) : []),
      // With only a gun, hands or its butt are for when somebody is on them.
      ...(gun && !blade ? named(own, undefined, 1) : named(own, blade, 3)),
      ...foe.moves.filter((move) => !attack(move)),
    ],
  };
}

/** What a ruleset has to fight against, by id. */
export const cyaFoeKinds = (cya: RulesetCya): RulesetCyaFoe[] => [...cya.foes.grades, ...cya.foes.creatures];

export const cyaRulesetProvider = (
  definition: RulesetDefinition,
  sheets: Readonly<Record<string, CyaSheet>>,
): RulesetCyaProvider | null => (definition.cya ? new RulesetCyaProvider(definition, definition.cya, sheets) : null);

export function createRulesetCya(input: {
  id: string;
  seed: number;
  definition: RulesetDefinition;
  party: readonly CyaRulesetMember[];
  foes: readonly CyaRulesetFoe[];
  /** Whoever of the story fights at the party's side without a sheet, as one of the ruleset's own kinds. */
  allies?: readonly CyaRulesetFoe[];
  scene?: string;
  /** Places the story names; the ruleset's usual ones without them. */
  zones?: readonly string[];
  openings?: readonly CyaOpening[];
}): CyaState | null {
  const { cya } = input.definition;
  if (!cya) return null;
  const labels = cya.zones ? (input.zones?.length ? input.zones.slice(0, 8) : cya.zones.usual) : [];
  // Places in a row: from the first to the last one goes through what is between.
  const zones: CyaZone[] = labels.map((label, at) => ({
    id: `zone${at + 1}`,
    label,
    next: [at ? `zone${at}` : "", at < labels.length - 1 ? `zone${at + 2}` : ""].filter(Boolean),
  }));
  const farthest = Math.min(cya.zones?.foes ?? 0, Math.max(0, zones.length - 1));
  const kinds = cyaFoeKinds(cya);
  const units: CyaUnit[] = input.party.map((one) => {
    const unit: CyaUnit = {
      id: one.id,
      name: one.name,
      side: "party",
      run: one.run ?? "player",
      ...(one.card ? { card: one.card } : {}),
      ...(one.out ? { out: one.out } : {}),
      ...(zones[0] ? { at: zones[0].id } : {}),
      meters: [],
      marks: [],
    };
    fighterData(unit).live = one.live;
    if (one.faced?.length) fighterData(unit).seen = [...one.faced];
    return unit;
  });
  const openings: CyaOpening[] = [...(input.openings ?? [])];
  const provider = cyaRulesetProvider(input.definition, Object.fromEntries(input.party.map((one) => [one.id, one])))!;
  provider.fighters.load(units);
  const names = new Map<string, number>();
  // ("He fights anyway", and he was not in the fight.)
  input.allies?.forEach((one, at) => {
    const kind = kinds.find((each) => each.id === one.kind);
    if (!kind) return;
    const as = cyaArmedFoe(cya, provider.fighters, kind, one.arms, one.name);
    const unit: CyaUnit = {
      id: `ally${at + 1}`,
      name: one.name?.trim() || as.label,
      side: "party",
      run: "auto",
      helper: true,
      creature: as.id,
      ...(one.looks ? { looks: one.looks } : {}),
      ...(zones[0] ? { at: zones[0].id } : {}),
      meters: [],
      marks: [],
    };
    asKind(unit, as);
    units.push(unit);
  });
  input.foes.forEach((one, at) => {
    const kind = kinds.find((each) => each.id === one.kind);
    if (!kind) return;
    const foe = cyaArmedFoe(
      cya,
      provider.fighters,
      cyaSteppedFoe(input.definition, kind, one.step),
      one.arms,
      one.name,
    );
    const called = one.name?.trim() || foe.label;
    const same =
      input.foes.filter(
        (other) => (other.name?.trim() || kinds.find((kind) => kind.id === other.kind)?.label) === called,
      ).length > 1;
    names.set(called, (names.get(called) ?? 0) + 1);
    const id = `foe${at + 1}`;
    const stands = one.at && zones.some((zone) => zone.id === one.at) ? one.at : zones[farthest]?.id;
    const unit: CyaUnit = {
      id,
      name: same ? `${called} ${names.get(called)}` : called,
      side: "foe",
      run: "auto",
      creature: foe.id,
      ...(one.looks ? { looks: one.looks } : {}),
      ...(stands ? { at: stands } : {}),
      meters: [],
      marks: [],
    };
    asKind(unit, foe);
    if (one.temper) fighterData(unit).temper = one.temper;
    units.push(unit);
    foe.openings?.forEach((opening, index) =>
      openings.push({
        id: `${id}-${index + 1}`,
        kind: opening.kind,
        label: opening.label,
        on: id,
        free: { party: opening.free },
        data: { own: true },
        ...(opening.text ? { text: opening.text } : {}),
        ...(opening.seen ? {} : { hidden: true }),
      }),
    );
  });
  const state = createCyaState({
    id: input.id,
    provider: CYA_RULESET_PROVIDER,
    seed: input.seed,
    scene: input.scene,
    units,
    openings,
    zones,
  });
  for (const unit of state.units) {
    provider.fighters.refresh(unit);
    if (unit.side === "party" && !unit.out) {
      const out = fallenBefore(cya, provider.fighters.live(unit));
      if (out) unit.out = out;
    }
  }
  return state;
}

/** One of the ruleset's kinds some steps better (or worse) at what it does and harder (or easier) to bring down. */
export function cyaSteppedFoe(definition: RulesetDefinition, kind: RulesetCyaFoe, step = 0): RulesetCyaFoe {
  const { cya, resolution, sheet } = definition;
  if (!step || !cya) return kind;
  // Of a hundred, a step is a part of the way. On small numbers one is much, so there every other step is one, and the
  // steps between are only harder to bring down.
  const hundred = resolution.kind === "roll-against" && resolution.dice.sides >= 100;
  const skills = new Set(["any", ...sheet.skills.map((one) => one.id)]);
  const better = (value: number) =>
    hundred
      ? Math.max(Math.min(value, 5), Math.min(Math.max(value, 95), value + 7 * step))
      : value + Math.trunc(step / 2);
  const numbers = Object.fromEntries(
    Object.entries(kind.numbers).map(([id, value]) => [id, skills.has(id) ? better(value) : value]),
  );
  const boxes = step - Math.trunc(step / 2);
  const stress = new Set(cya.health.how === "boxes" ? cya.health.kinds.map((one) => one.boxes) : []);
  const health =
    typeof kind.health !== "number"
      ? Object.fromEntries(
          Object.entries(kind.health).map(([id, count]) => [
            id,
            stress.has(id) && count > 0 ? Math.max(1, count + boxes) : count,
          ]),
        )
      : cya.health.how === "steps"
        ? Math.max(1, kind.health + step)
        : // Made weaker they hit less often more than they fall sooner: at the full rate a fight was over in two rounds.
          Math.max(1, Math.round(kind.health * (1 + (step < 0 ? 0.07 : 0.15) * step)));
  return { ...kind, numbers, health };
}

/** How much of an even fight the foes come to, by the game's difficulty. An even one is lost about as often as won. */
const FIGHT_SIZE: Readonly<Record<GameDifficulty, readonly [number, number]>> = {
  casual: [0.25, 0.4],
  normal: [0.4, 0.6],
  hard: [0.6, 0.8],
  brutal: [0.85, 1.1],
};
const STEPS = 6;
/** How far up they go: one cultist against four is an easy fight, and stays one unless the game is meant to be hard. */
const STEPS_UP: Readonly<Record<GameDifficulty, number>> = { casual: 0, normal: 2, hard: 4, brutal: STEPS };
/** How far down: a hard game leaves the story's foes what they are. Three on Hard made weaker by four steps never laid a
 *  hand on anybody. */
const STEPS_DOWN: Readonly<Record<GameDifficulty, number>> = { casual: 4, normal: 3, hard: 2, brutal: 1 };
/** So many times an even fight is no fight, whatever the difficulty: they go down as far as it takes. */
const HOPELESS = 1.8;
/** Where nobody has health a danger is measured beside one member of the party, and wears them down more than it beats
 *  them: half as many again as they are is what they can hardly take. */
const DANGER = 1.5;
/** Where aspects are invoked, a party that sets them up and pays for them is worth more than its plain blows, which is
 *  all that is tried out: fights on Hard were won with one graze. */
const INVOKES = 1.4;

/**
 * The foes of a story made as strong as the game's difficulty asks for: all by the same steps, so whoever leads stays the
 * strongest. Who they are is never touched (no cultist turns into a frightened passer-by to make a
 * fight easier), and what is out of reach either way stays as the story has it.
 */
export async function cyaSizedFoes(
  definition: RulesetDefinition,
  party: readonly CyaRulesetMember[],
  foes: readonly CyaRulesetFoe[],
  difficulty: GameDifficulty,
  /** Lets others have their turn between two counts, which take some work. */
  rest: () => Promise<unknown> = async () => undefined,
): Promise<CyaRulesetFoe[]> {
  const { cya } = definition;
  const kinds = cya ? cyaFoeKinds(cya) : [];
  const standing = party.filter((one) => !one.out).length;
  const known = foes.flatMap((foe) => {
    const kind = kinds.find((one) => one.id === foe.kind);
    return kind ? [{ foe, kind }] : [];
  });
  if (!cya || !standing || !known.length) return [...foes];
  const even = cyaEvenNumber(definition, party);
  const share = async (step: number) => {
    const counted = new Map<string, number>();
    let sum = 0;
    for (const { foe, kind } of known) {
      const stepped = cyaSteppedFoe(definition, kind, step);
      if (!even) {
        const usual = typeof kind.health === "number" ? kind.health : 1;
        const now = typeof stepped.health === "number" ? stepped.health : 1;
        // A grade has no threat of its own: it is as dangerous as it is long.
        const threat = "threat" in kind ? Number(kind.threat) : usual / 3;
        sum += (threat * now) / usual / (DANGER * standing);
        continue;
      }
      const key = [foe.kind, ...(foe.arms ?? [])].join("|");
      if (!counted.has(key)) {
        counted.set(key, even(stepped, foe.arms, foe.name));
        await rest();
      }
      sum += 1 / Math.max(0.05, counted.get(key)!) / (cya.invoke ? INVOKES : 1);
    }
    return sum;
  };
  const [low, high] = FIGHT_SIZE[difficulty];
  const middle = (low + high) / 2;
  const off = (one: number) => Math.abs(Math.log(one / middle));
  let step = 0;
  let now = await share(0);
  const way = now < low ? 1 : now > high ? -1 : 0;
  const most = way > 0 ? STEPS_UP[difficulty] : STEPS_DOWN[difficulty];
  while (way && Math.abs(step) < (way < 0 && now > HOPELESS ? STEPS : most) && (way > 0 ? now < low : now > high)) {
    const next = await share(step + way);
    // Past what was asked for, and further off than before.
    if ((way > 0 ? next > high : next < low) && off(next) >= off(now)) break;
    step += way;
    now = next;
  }
  if (!step) return [...foes];
  // Whoever is too great to be met by chance is not made less than that.
  return foes.map((foe) => {
    const kind = kinds.find((one) => one.id === foe.kind);
    return step < 0 && kind && "rare" in kind && kind.rare ? { ...foe } : { ...foe, step };
  });
}

/** How many of one of the ruleset's kinds would be an even fight for this party, for whoever picks the foes of a fight
 *  before it is made: a kind at a time, since each takes some work. Null where nobody has health: there a danger says
 *  itself how long it is. */
export function cyaEvenNumber(
  definition: RulesetDefinition,
  party: readonly CyaRulesetMember[],
): ((kind: RulesetCyaFoe, arms?: readonly string[], name?: string) => number) | null {
  const { cya } = definition;
  const standing = party.filter((one) => !one.out);
  if (!cya || cya.health.how === "steps" || !standing.length) return null;
  // Face to face: what everybody can do is on offer.
  const state = createRulesetCya({
    id: "even",
    seed: 1,
    definition,
    party: standing.map((one) => ({ ...one, run: "auto" as const })),
    foes: [{ kind: cyaFoeKinds(cya)[0]!.id }],
    ...(cya.zones ? { zones: [cya.zones.usual[0]!] } : {}),
  });
  const provider = cyaRulesetProvider(definition, Object.fromEntries(standing.map((one) => [one.id, one])));
  const foe = state?.units.find((one) => one.side === "foe");
  if (!state || !provider || !foe) return null;
  return (kind, arms, name) => {
    foe.data = {};
    asKind(foe, arms?.length ? cyaArmedFoe(cya, provider.fighters, kind, arms, name) : kind);
    provider.fighters.refresh(foe);
    return provider.even(state);
  };
}

/** Gives somebody without a sheet the numbers and the health of one of the ruleset's kinds. */
function asKind(unit: CyaUnit, kind: RulesetCyaFoe): void {
  const data = fighterData(unit);
  data.foe = kind;
  if (typeof kind.health === "number") data.left = kind.health;
  else
    data.boxes = Object.fromEntries(
      Object.entries(kind.health).map(([track, count]) => [track, Array.from({ length: count }, () => false)]),
    );
}

/** Whoever was down or dead when the fight began takes no part in it. */
function fallenBefore({ health, ends }: RulesetCya, live: ReturnType<CyaFighters["live"]>): CyaUnit["out"] {
  if (!live) return undefined;
  const has = (ids?: readonly string[]) => !!ids?.some((id) => live.conditions.find((one) => one.id === id)?.active);
  // Lost for good before this fight: the wood has them, or their mind is gone.
  const at = (id: string, end: "max" | "min") => {
    const track = live.tracks.find((one) => one.id === id);
    return !!track && (end === "max" ? track.value >= track.max : track.value <= track.min);
  };
  const lost = ends?.find((one) => has(one.conditions) || at(one.track, one.at));
  if (lost) return lost.out;
  if (health.how !== "pool") return undefined;
  if (has(health.dead)) return "dead";
  if (has(health.whole?.conditions)) return health.whole!.out;
  // Out cold is not dying, though the dying are out cold as well.
  if (has(health.zeroMajor?.conditions?.filter((id) => !health.zero.conditions?.includes(id))))
    return health.zeroMajor!.out;
  if (has(health.zero.conditions)) return health.zero.out;
  const pool = live.pools.find((one) => one.key === health.pool);
  return pool && pool.max > 0 && pool.value <= 0 ? health.zero.out : undefined;
}

/** Takes over a sheet that may have changed since the last step: somebody whose health was written to nothing is down,
 *  and somebody who was brought round stands. How else they left the fight stays. */
export function refreshCyaUnit(cya: RulesetCya, fighters: CyaFighters, unit: CyaUnit, live: unknown): void {
  const data = fighterData(unit);
  const before = fallenBefore(cya, fighters.live(unit));
  const held = fighters.live(unit)?.conditions.filter((one) => one.active) ?? [];
  data.live = live as typeof data.live;
  // What was taken off the sheet is off them in the fight too.
  const on = new Set(fighters.live(unit)?.conditions.flatMap((one) => (one.active ? [one.id] : [])));
  for (const { id } of held) if (!on.has(id)) delete data.on?.[id];
  const now = fallenBefore(cya, fighters.live(unit));
  const felled = (out: CyaUnit["out"]) => out === "down" || out === "dying" || out === "dead";
  if (before !== now && (unit.out === before || (felled(unit.out) && felled(before)))) {
    if (now) unit.out = now;
    else {
      delete unit.out;
      delete data.steady;
    }
  }
  fighters.refresh(unit);
}

/** The live half of everybody's sheet, as the fight has left it. */
export const cyaRulesetLives = (state: CyaState): Record<string, unknown> =>
  Object.fromEntries(
    state.units.filter((unit) => unit.side === "party").map((unit) => [unit.id, fighterData(unit).live]),
  );
