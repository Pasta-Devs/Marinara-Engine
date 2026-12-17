// The rules a ruleset fight's menu is drawn and driven by, with no React in them.
//
// The server sends the only legal menu there is: every option on it can be taken right now, and
// each one lists exactly who it may be pointed at. Nothing here decides legality or does any
// arithmetic; it groups what arrived, spells what an option spends out of the words the option
// carries, and keeps a player's picking inside the option's own list and count.
import type { DirectedCombatView, DirectedRulesetOption, DirectedRulesetView } from "@marinara-engine/shared";
import {
  RULESET_DISMOUNT_OPTION,
  RULESET_MOUNT_OPTION_PREFIX,
  RULESET_FLY_DOWN_OPTION,
  RULESET_FLY_UP_OPTION,
  RULESET_LAND_OPTION,
  RULESET_TAKE_OFF_OPTION,
  RULESET_MOVE_OPTION,
  RULESET_CAREFUL_OPTION,
  RULESET_ZONE_CHECK_OPTION_PREFIX,
  RULESET_ZONE_OPTION_PREFIX,
  RULESET_SUMMON_OPTION_PREFIX,
  RULESET_ZONE_TURN_OPTION_PREFIX,
  RULESET_STAND_OPTION,
  RULESET_CLIMB_OUT_OPTION,
} from "@marinara-engine/shared";
import type { TFunction } from "i18next";
import {
  rulesetCarryCells,
  rulesetDistanceText,
  type RulesetBoardDistance,
  type RulesetCellChoice,
} from "./ruleset-combat-board";

/** The order a menu reads in: what a symbol throw's leftovers buy (1.382), then where you go, what
 *  you swing, what you cast, what a stat block can do, the contests it may start, the moves the kind
 *  implements, and finally ending the turn. Spends are only ever asked in a window of their own, so
 *  on a turn walking comes first: a turn on a board usually starts with it, and it may be taken
 *  again after an action. */
export const RULESET_MENU_KINDS = [
  "spend",
  "move",
  "attack",
  "reload",
  "ability",
  "item",
  "switch",
  "block",
  "contest",
  "standard",
  "end-turn",
] as const;

export type RulesetMenuKind = (typeof RULESET_MENU_KINDS)[number];

/** The Engine's own word for each move a board adds (walking, standing, flying up or down, taking off
 *  and landing), keyed by the resolver's own id.
 *  A key segment is built from the WORD and never from the id, which may carry punctuation a
 *  localization key may not. */
const MOVE_OPTION_WORDS: Record<
  string,
  "walk" | "walkCarefully" | "stand" | "climbOut" | "flyUp" | "flyDown" | "takeOff" | "land"
> = {
  [RULESET_MOVE_OPTION]: "walk",
  // A careful walk over caltrops (1.689).
  [RULESET_CAREFUL_OPTION]: "walkCarefully",
  [RULESET_STAND_OPTION]: "stand",
  [RULESET_CLIMB_OUT_OPTION]: "climbOut",
  [RULESET_FLY_UP_OPTION]: "flyUp",
  [RULESET_FLY_DOWN_OPTION]: "flyDown",
  [RULESET_TAKE_OFF_OPTION]: "takeOff",
  [RULESET_LAND_OPTION]: "land",
};

/** A half-made choice: deciding what pays for it, where it walks, who it is pointed at, or where
 *  the shape lands. The board holds this while it draws it, so the menu and the board are never
 *  two steps apart. */
export interface RulesetMenuStep {
  stage:
    | "variant"
    | "store"
    | "kinds"
    | "style"
    | "mode"
    | "alter"
    | "pay"
    | "amount"
    | "move"
    | "target"
    | "aim"
    | "spare"
    | "heighten"
    | "carry";
  option: DirectedRulesetOption;
  /** The initiative style an attack is made in, where initiative is a number attacks move. */
  style?: string;
  /** The weapon's mode it is made in. */
  mode?: string;
  payWith?: string;
  /** How many uses it spends, where its user chooses (1.251): Lay on Hands' points. */
  amount?: number;
  /** The alterations it is used with (1.253): Metamagic. */
  alters?: string[];
  targets: string[];
  /** How a shape is being laid while it is aimed (1.177, 1.178). */
  lay?: RulesetAimLay;
  /** Where it was aimed, held while who it spares is picked (1.254). */
  cell?: RulesetCellChoice;
  /** Who of its user's side it could spare and how many at most, while that is picked (1.254). */
  spare?: { ids: string[]; most: number };
  /** Who it spares, once that was picked (1.254). */
  spared?: string[];
  /** Who it could heighten, while that is picked (1.255). */
  heighten?: { ids: string[] };
  /** Where it is being stored instead of done (1.524), while what pays for it is picked. */
  storesIn?: { holderId: string; item?: number };
  /** How many levels up its target is lifted, while where it is moved to is picked (1.565). */
  rises?: number;
  /** Where a walk on a touch screen would end, tapped once and waiting for a second tap to go. */
  to?: { x: number; y: number };
}

/** A shape half laid on the board: the cell it was first set down on, further copies of it, and for
 *  a wall whether it is a ring and which side faces out. */
export interface RulesetAimLay {
  at?: { x: number; y: number };
  also?: Array<{ x: number; y: number }>;
  ring?: boolean;
  side?: "near" | "far";
}

export interface RulesetMenuGroup {
  kind: RulesetMenuKind;
  /** Which group it is among those of one kind: the kind itself, or a heading a ruleset named. */
  key: string;
  /** The heading key for this group, so a caller never builds one by hand. */
  labelKey: string;
  /** What a ruleset-named heading fills in (1.378): its list's tab, and the row's place in it. */
  labelValues?: { tab: string; sub?: string };
  options: DirectedRulesetOption[];
}

/** The menu in groups, in a fixed order, with empty groups left out. An option whose kind is not
 *  one this Engine knows is dropped rather than shown without a heading. */
export function rulesetMenuGroups(options: DirectedRulesetOption[] | undefined): RulesetMenuGroup[] {
  const groups: RulesetMenuGroup[] = [];
  const offered = new Set((options ?? []).map((option) => option.id));
  // The first of a spell's variants stands for the rest when the spell itself is not offered.
  const standsFor = new Set<string>();
  for (const kind of RULESET_MENU_KINDS) {
    // A spell's variants (1.769) sit under one button: its own while it is offered, else the first
    // of them (Command, whose plain cast is one of its ways). One Magic Circle, not twelve.
    const found = (options ?? []).filter((option) => {
      if (option.kind !== kind) return false;
      if (!option.variantOf) return true;
      if (offered.has(option.variantOf) || standsFor.has(option.variantOf)) return false;
      standsFor.add(option.variantOf);
      return true;
    });
    if (found.length === 0) continue;
    const own = found.filter((option) => !option.menuGroup);
    if (own.length)
      groups.push({
        kind,
        key: kind,
        labelKey: `game.combat.ruleset.group.${kind === "end-turn" ? "endTurn" : kind}`,
        options: own,
      });
    // What a ruleset's list gives sits under the list's own heading (1.378), "Spells", split by
    // the row's place in it, "Spells: 1st level", in its order.
    const named = new Map<string, { order: number; group: RulesetMenuGroup }>();
    for (const option of found) {
      const menuGroup = option.menuGroup;
      if (!menuGroup) continue;
      const key = `${kind}:${menuGroup.label}:${menuGroup.sub?.label ?? ""}`;
      const entry = named.get(key);
      if (entry) entry.group.options.push(option);
      else
        named.set(key, {
          order: menuGroup.sub?.order ?? -1,
          group: {
            kind,
            key,
            labelKey: menuGroup.sub ? "game.combat.ruleset.group.listedSplit" : "game.combat.ruleset.group.listed",
            labelValues: { tab: menuGroup.label, ...(menuGroup.sub ? { sub: menuGroup.sub.label } : {}) },
            options: [option],
          },
        });
    }
    groups.push(
      ...[...named.values()]
        .sort(
          (left, right) =>
            left.group.labelValues!.tab.localeCompare(right.group.labelValues!.tab) || left.order - right.order,
        )
        .map((entry) => entry.group),
    );
  }
  return groups;
}

/** The variants offered with an option (1.769), itself first; just itself when it has none. For the
 *  variant that stands for a spell that is not offered itself, every way of that spell. */
export function rulesetMenuVariants(
  options: DirectedRulesetOption[] | undefined,
  option: DirectedRulesetOption,
): DirectedRulesetOption[] {
  const all = options ?? [];
  const base = option.variantOf;
  if (base && !all.some((one) => one.id === base)) {
    const ways = all.filter((one) => one.variantOf === base);
    return ways.some((one) => one.id === option.id) ? ways : [option, ...ways];
  }
  return [option, ...all.filter((one) => one.variantOf === option.id)];
}

/** What the one button for a spell's ways is called when the spell itself is not offered: its own
 *  name (Command, not Command (Approach)), or readying it. Undefined for any other option. */
export function rulesetMenuVariantName(
  options: DirectedRulesetOption[] | undefined,
  option: DirectedRulesetOption,
  t: TFunction,
): string | undefined {
  if (!option.variantOf || !option.variantName || rulesetMenuVariants(options, option).length < 2) return undefined;
  return option.ready
    ? rulesetOptionLabel({ ...option, ready: { ...option.ready, label: option.variantName } }, t)
    : option.variantName;
}

/**
 * What an option is called on screen. An attack, an ability and a stat block's action are named by
 * the ruleset, so the label it sent is the label: nothing here touches them. The moves the KIND
 * implements are the Engine's own closed vocabulary and are named here, as is ending a turn.
 */
export function rulesetOptionLabel(option: DirectedRulesetOption, t: TFunction): string {
  if (option.shakeOff)
    return t("game.combat.ruleset.menu.shakeOff", {
      name: option.shakeOff.name,
      condition: option.shakeOff.label,
    });
  // A sphere rolled, picked up or put down (1.314).
  if (option.rollsSealed) return t("game.combat.ruleset.menu.rollSphere", { condition: option.rollsSealed.label });
  if (option.lifts)
    return t(option.lifts.down ? "game.combat.ruleset.menu.putDownSphere" : "game.combat.ruleset.menu.liftSphere", {
      name: option.lifts.name,
    });
  if (option.kind === "end-turn") return t("game.combat.ruleset.menu.endTurn", { defaultValue: option.label });
  // A strike with what a spell called up, told apart from casting the spell again (Spiritual Weapon).
  if (option.id.startsWith(RULESET_SUMMON_OPTION_PREFIX))
    return t("game.combat.ruleset.menu.summonStrike", { name: option.label });
  // The Engine's own pick for what is left of a symbol throw (1.382), named by what it buys.
  if (option.symbolSpend?.engine) return t("game.combat.ruleset.menu.engineSpends", { spends: option.label });
  // Walking and getting back up are the board's own two moves, named by this Engine for the same
  // reason the standard actions are: the closed list is the Engine's vocabulary, not the file's.
  // Which is which comes off the two exported ids, never off the spelling of one: the ids belong to
  // the resolver and have already changed once.
  if (option.kind === "move") {
    // Moving a lasting area (1.173), or turning one (1.182), is named by the area the ruleset named.
    if (option.id.startsWith(RULESET_ZONE_TURN_OPTION_PREFIX))
      return t("game.combat.ruleset.menu.turnZone", { zone: option.label });
    if (option.id.startsWith(RULESET_ZONE_OPTION_PREFIX))
      return t("game.combat.ruleset.menu.moveZone", { zone: option.label });
    // Moving one anybody near may move on a check (1.694).
    if (option.id.startsWith(RULESET_ZONE_CHECK_OPTION_PREFIX))
      return t("game.combat.ruleset.menu.controlZone", { zone: option.label });
    // Mounting a creature, named by it, and getting down (1.496).
    if (option.id.startsWith(RULESET_MOUNT_OPTION_PREFIX) && option.mounts)
      return t("game.combat.ruleset.board.mount", { name: option.mounts });
    if (option.id === RULESET_DISMOUNT_OPTION) return t("game.combat.ruleset.board.dismount");
    const word = MOVE_OPTION_WORDS[option.id];
    return word ? t(`game.combat.ruleset.board.${word}`, { defaultValue: option.label }) : option.label;
  }
  // A reload is the Engine's own move made with the weapon the ruleset named, and so is a second
  // blow with a weapon in the off hand.
  if (option.kind === "reload") return t("game.combat.ruleset.menu.reload", { weapon: option.label });
  if (option.offHand) return t("game.combat.ruleset.menu.offHand", { weapon: option.label });
  // Putting away a weapon put in hand (1.308).
  if (option.dismiss) return t("game.combat.ruleset.menu.dismiss", { item: option.label });
  // A concentration entry made again (1.310): Vampiric Touch's later touches.
  if (option.again) return t("game.combat.ruleset.menu.again", { label: option.label });
  if (option.sustain) return t("game.combat.ruleset.menu.sustain", { label: option.label });
  // Pulling one's blows (1.720) says what the next blow does, not which way a switch is flipped.
  if (option.knocksOut)
    return t(option.on ? "game.combat.ruleset.menu.strikeToKill" : "game.combat.ruleset.menu.knockOut");
  // A switch says which way it turns the item, which is the Engine's own word too.
  if (option.kind === "switch") {
    // In the ruleset's own words for the two, where it gives them (1.378): "Lower the hood".
    const named = option.on ? option.switchLabels?.off : option.switchLabels?.on;
    if (named) return named;
    return t(option.on ? "game.combat.ruleset.menu.switchOff" : "game.combat.ruleset.menu.switchOn", {
      item: option.label,
    });
  }
  // Picking up what was dropped (1.266) is the Engine's own move too.
  if (option.pickUp) return t("game.combat.ruleset.menu.pickUp", { item: option.label });
  // Slipping free of what holds them (1.486).
  if (option.slip) return t("game.combat.ruleset.menu.slip", { condition: option.label });
  // Averting the eyes from a gaze (1.268), and looking again.
  if (option.avert)
    return t(option.avert.back ? "game.combat.ruleset.menu.lookBack" : "game.combat.ruleset.menu.avert", {
      target: option.label,
    });
  // Readying one of the others (1.288), and taking what was readied.
  if (option.ready)
    return t(
      option.ready.on === "comes" ? "game.combat.ruleset.menu.readyComes" : "game.combat.ruleset.menu.readyActs",
      {
        option: rulesetMenuReadyName(option.ready.label, option.ready.optionId, t),
      },
    );
  if (option.readied) return t("game.combat.ruleset.menu.readied", { option: option.label });
  // A trap disarmed (1.669), by name.
  if (option.disarms) return t("game.combat.ruleset.menu.disarm", { zone: option.label });
  if (option.kind !== "standard") return option.label;
  const standard = t(`game.combat.ruleset.standard.${option.label}`, { defaultValue: option.label });
  // Bought with another budget by an entry of theirs: named after it, "Patient Defense (Dodge)".
  return option.grantedBy
    ? t("game.combat.ruleset.menu.granted", { source: option.grantedBy, action: standard })
    : standard;
}

/** The name a readied option goes by (1.288): a walk is the Engine's own word. */
export function rulesetMenuReadyName(label: string, optionId: string, t: TFunction): string {
  return optionId === RULESET_MOVE_OPTION ? t("game.combat.ruleset.board.walk", { defaultValue: label }) : label;
}

/** What taking an option spends from its budget where that is more than one (1.856): "Spends 2 × Action".
 *  Nothing for an option with no price, which the plain "Spends Action" already covers. */
export function rulesetOptionSpendsText(
  option: Pick<DirectedRulesetOption, "budget" | "price">,
  budgetLabel: (id: string) => string,
  t: TFunction,
): string | undefined {
  return option.budget && option.price !== undefined && option.price > 1
    ? (t("game.combat.ruleset.option.spendsMany", {
        count: option.price,
        budget: budgetLabel(option.budget),
      }) as string)
    : undefined;
}

/** What a budget pip beside an option is told: the price and the name that says it (1.856). Both are
 *  absent for an option with no price, so its pip reads as it always did. */
export function rulesetOptionPipProps(
  option: Pick<DirectedRulesetOption, "budget" | "price">,
  budgetLabel: (id: string) => string,
  t: TFunction,
): { price?: number; title?: string } {
  const title = rulesetOptionSpendsText(option, budgetLabel, t);
  return title ? { price: option.price, title } : {};
}

/** What one option spends, in the ruleset's own words: its budget, the pools it draws on, and how
 *  many times it is left. Every name comes off the option the server built. */
export function rulesetOptionCostText(
  option: DirectedRulesetOption,
  budgetLabel: (id: string) => string,
  t: TFunction,
  /** What one cell is worth here, for the one option that is priced in movement. */
  distance?: RulesetBoardDistance,
): string {
  const parts: string[] = [];
  if (option.budget) {
    parts.push(
      rulesetOptionSpendsText(option, budgetLabel, t) ??
        t("game.combat.ruleset.option.spends", { budget: budgetLabel(option.budget) }),
    );
  }
  // A strike out of what a spend already bought costs no budget, and says how many are in hand.
  else if (typeof option.strikes === "number") {
    parts.push(t("game.combat.ruleset.option.freeStrike", { count: option.strikes }));
  }
  // The other half of an action already made this turn (1.280): a blink dog's bite after its teleport.
  else if (option.followUp) parts.push(t("game.combat.ruleset.option.followUp"));
  // A walk is priced in the ruleset's own distance rather than in a budget, so it is said beside
  // whichever of the two above applied.
  if (typeof option.movementCost === "number") {
    parts.push(
      t("game.combat.ruleset.board.movementCost", {
        amount: rulesetDistanceText(option.movementCost, distance, t),
      }),
    );
  }
  // Walking priced in actions: a move with no square (flying up a level) says what it buys.
  if (option.actions) parts.push(t("game.combat.ruleset.board.costsActions", { count: option.actions }));
  for (const cost of option.cost ?? []) {
    // Paid out of a pool of its own name (Action Surge on Action Surge's card) says nothing the
    // button does not.
    if (cost.amount === 1 && cost.label.trim().toLowerCase() === option.label.trim().toLowerCase()) continue;
    // In the pool's own words for one and for more than one (1.378), "1 3rd-level slot".
    const pool = (cost.amount === 1 ? cost.unit : cost.units) ?? cost.label;
    parts.push(t("game.combat.ruleset.option.cost", { amount: cost.amount, pool }));
  }
  if (option.signature) {
    parts.push(
      t("game.combat.ruleset.option.signature", { cost: option.signature.cost, points: option.signature.points }),
    );
  }
  if (typeof option.left === "number") parts.push(t("game.combat.ruleset.option.left", { left: option.left }));
  // What a weapon has loaded, and what its holder carries of what it shoots.
  if (option.loaded) {
    parts.push(t("game.combat.ruleset.option.loaded", { now: option.loaded.now, max: option.loaded.max }));
  }
  if (typeof option.ammo === "number") {
    const key = option.kind === "reload" ? "game.combat.ruleset.option.ammoToLoad" : "game.combat.ruleset.option.ammo";
    parts.push(t(key, { count: option.ammo }));
  }
  return parts.join(" · ");
}

/** What one of a weapon's modes is expected to do, in words, and how many it may be aimed at. */
export function rulesetModeText(
  option: DirectedRulesetOption,
  mode: NonNullable<DirectedRulesetOption["modes"]>[number],
  t: TFunction,
): string {
  const expected = rulesetOptionForecastText({ ...option, forecast: mode.forecast }, t);
  const aimed = mode.targets > 1 ? t("game.combat.ruleset.mode.targets", { count: mode.targets }) : "";
  return [expected, aimed].filter(Boolean).join(" · ");
}

/** Paying for it as it is, in a player's words: what it spends, and how many it is aimed at where
 *  paying more aims it at more (a Magic Missile's 3 darts at 1st level, 4 at 2nd). */
export function rulesetUpcastOwnText(
  option: DirectedRulesetOption,
  budgetLabel: (id: string) => string,
  t: TFunction,
  distance?: RulesetBoardDistance,
): string {
  const spent = (option.cost ?? []).map((cost) =>
    t("game.combat.ruleset.option.cost", {
      amount: cost.amount,
      pool: (cost.amount === 1 ? cost.unit : cost.units) ?? cost.label,
    }),
  );
  const text = spent.length
    ? t("game.combat.ruleset.upcast.use", { cost: spent.join(", ") })
    : t("game.combat.ruleset.upcast.own", { cost: rulesetOptionCostText(option, budgetLabel, t, distance) });
  return option.targetsWith && Object.keys(option.targetsWith).length
    ? t("game.combat.ruleset.upcast.withTargets", { text, count: option.targets.count })
    : text;
}

/** Paying for it out of another pool of its family: one of what that pool holds, where the ruleset
 *  names one ("Use 1 2nd-level slot"), and how many it is then aimed at. */
export function rulesetUpcastPoolText(
  option: DirectedRulesetOption,
  pool: string,
  name: string,
  isUnit: boolean,
  t: TFunction,
): string {
  const text = isUnit
    ? t("game.combat.ruleset.upcast.use", { cost: t("game.combat.ruleset.option.cost", { amount: 1, pool: name }) })
    : t("game.combat.ruleset.upcast.pool", { pool: name });
  const count = option.targetsWith?.[pool];
  return count ? t("game.combat.ruleset.upcast.withTargets", { text, count }) : text;
}

/** What the option is expected to do, in words. The server computed both numbers; a screen that
 *  worked out its own chance to hit could disagree with the fight it is describing. */
export function rulesetOptionForecastText(option: DirectedRulesetOption, t: TFunction): string {
  const parts: string[] = [];
  const forecast = option.forecast;
  if (typeof forecast?.hitChance === "number") {
    // A contest is not rolled against a defense: its chance is the share it would win.
    parts.push(
      t(
        option.kind === "contest" ? "game.combat.ruleset.option.forecastWin" : "game.combat.ruleset.option.forecastHit",
        {
          percent: Math.round(forecast.hitChance * 100),
        },
      ),
    );
  }
  // An attack made in a style does what its style does, which the style step says: the weapon's
  // own damage is neither what a taking style takes nor what a spending one throws.
  // "About 0 damage" (an Unarmed Strike with no Strength to speak of) says nothing worth reading.
  // A save is said before what it would do, and what a made one leaves after it: "DEX save DC 15,
  // about 28 (14 on a save)".
  const save = option.saveAgainst;
  if (save) parts.push(t("game.combat.ruleset.option.forecastSave", { save: save.label, dc: save.dc }));
  if (typeof forecast?.averageDamage === "number" && Math.round(forecast.averageDamage) > 0 && !option.styles?.length) {
    const amount = Math.round(forecast.averageDamage);
    const damage = t(
      option.heals ? "game.combat.ruleset.option.forecastHeal" : "game.combat.ruleset.option.forecastDamage",
      { amount },
    );
    parts.push(
      save?.onSuccess === "half"
        ? t("game.combat.ruleset.option.forecastSavedHalf", { damage, amount: Math.floor(amount / 2) })
        : save?.onSuccess === "negates"
          ? t("game.combat.ruleset.option.forecastSavedNone", { damage })
          : save?.onSuccess === "basic"
            ? t("game.combat.ruleset.option.forecastSavedBasic", {
                damage,
                half: Math.floor(amount / 2),
                amount,
                double: amount * 2,
              })
            : damage,
    );
  }
  return parts.join(", ");
}

/** What one initiative style of an attack is expected to do, in words: its chance to hit, and what
 *  it would take off the target's initiative or the harm it would do. The server computed each. */
export function rulesetStyleForecastText(
  style: NonNullable<DirectedRulesetOption["styles"]>[number],
  t: TFunction,
): string {
  const parts: string[] = [];
  const forecast = style.forecast;
  if (typeof forecast?.hitChance === "number") {
    parts.push(t("game.combat.ruleset.option.forecastHit", { percent: Math.round(forecast.hitChance * 100) }));
  }
  if (typeof forecast?.shift === "number") {
    parts.push(t("game.combat.ruleset.option.forecastShift", { amount: Math.round(forecast.shift) }));
  } else if (typeof forecast?.averageDamage === "number" && Math.round(forecast.averageDamage) > 0) {
    parts.push(t("game.combat.ruleset.option.forecastDamage", { amount: Math.round(forecast.averageDamage) }));
  }
  return parts.join(", ");
}

/** Whether this option must be pointed at somebody and has nobody it may be pointed at now (all of
 *  them out of sight or reach): offered greyed out, never opening a pay step that leads nowhere. */
/** Why an option is greyed for want of somebody to aim it at, as a translation key. */
export function rulesetUnaimableKey(option: DirectedRulesetOption): string {
  return option.besideOnly ? "game.combat.ruleset.menu.noFoeBeside" : "game.combat.ruleset.menu.nobodyToAim";
}

export function rulesetOptionUnaimable(option: DirectedRulesetOption): boolean {
  // A standard action given to somebody (Help) with nobody it may be given to.
  if (option.kind === "standard" && option.targets.side !== "self")
    return option.targets.count > 0 && option.targetIds.length === 0;
  return (
    (option.kind === "attack" ||
      option.kind === "ability" ||
      option.kind === "item" ||
      option.kind === "block" ||
      option.kind === "contest") &&
    (option.targets.side === "enemy" || option.targets.side === "any") &&
    option.targets.count > 0 &&
    !option.area &&
    !option.teleport &&
    option.targetIds.length === 0 &&
    (option.aim?.length ?? 0) === 0 &&
    (option.walls?.length ?? 0) === 0 &&
    (option.dispels?.length ?? 0) === 0 &&
    (option.cuts?.length ?? 0) === 0
  );
}

/** Whether taking this option asks the player to point it at anybody at all. An option with
 *  nothing legal to hit is still on the menu, and taking it simply sends no targets. */
export function rulesetOptionNeedsTargets(option: DirectedRulesetOption): boolean {
  // Something aimed at the actor themselves is not a choice, so it is never a picking step.
  if (option.targets.side === "self") return false;
  // A wall's section it may strike instead counts (1.200).
  return (
    option.targets.count > 0 &&
    (option.targetIds.length > 0 ||
      (option.walls?.length ?? 0) > 0 ||
      (option.dispels?.length ?? 0) > 0 ||
      (option.cuts?.length ?? 0) > 0)
  );
}

/** Whether an option is pointed at somebody and has nobody to point it at right now (a sword with
 *  every foe out of reach): the menu folds these into one muted line rather than a row each. */
export function rulesetOptionOutOfReach(option: DirectedRulesetOption): boolean {
  if (option.targets.side === "self" || option.targets.count === 0) return false;
  return (
    option.targetIds.length === 0 &&
    !(option.walls?.length ?? 0) &&
    !(option.aim?.length ?? 0) &&
    !(option.dispels?.length ?? 0) &&
    !(option.cuts?.length ?? 0)
  );
}

/** The targets a player has picked after clicking one more. Only ids the option itself lists can
 *  be picked, clicking a picked one takes it off again, and the option's own count is the ceiling. */
export function rulesetPickTarget(option: DirectedRulesetOption, picked: string[], id: string): string[] {
  if (!option.targetIds.includes(id)) return picked;
  // One that may be pointed at the same one again (1.305) adds another while there is room, and
  // once full a click on one already picked takes one of theirs off.
  if (option.targets.repeat) {
    if (picked.length < option.targets.count) return [...picked, id];
    const at = picked.lastIndexOf(id);
    return at < 0 ? picked : [...picked.slice(0, at), ...picked.slice(at + 1)];
  }
  if (picked.includes(id)) return picked.filter((entry) => entry !== id);
  if (picked.length >= option.targets.count) return picked;
  return [...picked, id];
}

/**
 * Who of its user's side an alteration it is used with could spare (1.254): Careful Spell. Null when
 * there is nothing to pick, because no alteration spares anybody or it catches no more of them than
 * it spares. An aimed shape catches who its aim says; a wall, whose aim the board does not hold,
 * could catch any of them.
 */
export function rulesetSparePick(
  view: DirectedRulesetView,
  step: Pick<RulesetMenuStep, "option" | "alters" | "payWith">,
  targets: string[],
  cell?: RulesetCellChoice,
): { ids: string[]; most: number } | null {
  const above = rulesetLevelsAbove(step.option, step.payWith);
  const most = Math.max(
    0,
    ...(step.alters ?? []).map((id) => {
      const offer = step.option.alters?.find((one) => one.id === id);
      return (offer?.spares ?? 0) + (offer?.sparesByLevel ? above : 0);
    }),
  );
  if (most === 0) return null;
  const user = rulesetMenuUser(view);
  if (!user) return null;
  const caught = rulesetCaught(view, step.option, targets, cell);
  const ids = view.combatants
    .filter((combatant) => combatant.side === user.side && caught.has(combatant.id))
    .map((combatant) => combatant.id);
  return ids.length > most ? { ids, most } : null;
}

/** Who is answering the menu: the actor, or whoever a window is asking. */
function rulesetMenuUser(view: DirectedRulesetView) {
  return view.combatants.find((combatant) => combatant.id === (view.window?.actorId ?? view.actorId));
}

/** Who a use catches: those it is pointed at, or for a shape who its aim says. A wall, whose aim
 *  the board does not hold, could catch anybody. */
function rulesetCaught(
  view: DirectedRulesetView,
  option: DirectedRulesetOption,
  targets: string[],
  cell?: RulesetCellChoice,
): Set<string> {
  const aims = cell?.at ? [cell.at, ...(cell.also ?? [])] : [];
  const aimed = aims.map((at) => option.aim?.find((one) => one.x === at.x && one.y === at.y));
  return new Set(
    aims.length === 0
      ? targets
      : aimed.every((one) => one)
        ? aimed.flatMap((one) => one!.targetIds)
        : view.combatants.map((combatant) => combatant.id),
  );
}

/**
 * Who an alteration it is used with could give disadvantage on their first save (1.255): Heightened
 * Spell. Null when there is nothing to pick: none heightens, or it catches one at most besides its
 * user.
 */
export function rulesetHeightenPick(
  view: DirectedRulesetView,
  step: Pick<RulesetMenuStep, "option" | "alters">,
  targets: string[],
  cell?: RulesetCellChoice,
): { ids: string[] } | null {
  const heightens = (step.alters ?? []).some((id) => step.option.alters?.find((offer) => offer.id === id)?.heightens);
  const user = rulesetMenuUser(view);
  if (!heightens || !user) return null;
  const caught = rulesetCaught(view, step.option, targets, cell);
  const ids = view.combatants
    .filter((combatant) => combatant.id !== user.id && caught.has(combatant.id))
    .map((combatant) => combatant.id);
  return ids.length > 1 ? { ids } : null;
}

/**
 * The step a use goes to once it is aimed or pointed, before it is sent (1.254, 1.255): who it
 * spares, then who it heightens. Null when there is nothing left to pick and it is sent.
 */
export function rulesetPicksStep(
  view: DirectedRulesetView,
  step: RulesetMenuStep,
  targets: string[],
  cell?: RulesetCellChoice,
): RulesetMenuStep | null {
  const held = { ...step, targets, ...(cell ? { cell } : {}) };
  if (step.spared === undefined) {
    const spare = rulesetSparePick(view, step, targets, cell);
    if (spare) return { ...held, stage: "spare", spare };
  }
  const heighten = rulesetHeightenPick(view, step, targets, cell);
  if (heighten) return { ...held, stage: "heighten", heighten };
  // Where its target is moved to, picked on the board (1.565): Telekinesis.
  if (rulesetCarryCells(step.option, targets).length > 0) return { ...held, stage: "carry" };
  return null;
}

/** What is sent for an option that takes no picking: whoever it is already pointed at. */
export function rulesetDefaultTargets(option: DirectedRulesetOption): string[] {
  if (rulesetOptionNeedsTargets(option)) return [];
  return option.targetIds.slice(0, Math.max(0, option.targets.count));
}

/** Whether one more pick sends the choice on its own. One target and one allowed is a single tap;
 *  anything that may take several is confirmed, so a second target is still reachable. */
export function rulesetSendsOnPick(option: DirectedRulesetOption): boolean {
  return option.targets.count === 1;
}

/** What paying for an option with a higher pool gets, in a few words for its button: more dice, more
 *  targets, a bigger shape. Empty where the server sent nothing it adds. */
/** How many levels above its own a payment pays it at, for an option whose alterations count them:
 *  Sculpt Spells spares one more for each. */
export function rulesetLevelsAbove(option: DirectedRulesetOption, payWith: string | undefined): number {
  const levels = option.levels;
  return levels && payWith ? Math.max(0, (levels.pay[payWith] ?? levels.base) - levels.base) : 0;
}

export function rulesetPayGainText(
  option: DirectedRulesetOption,
  pool: string,
  t: TFunction,
  distance: RulesetBoardDistance | undefined,
  /** The alterations it is used with: Sculpt Spells spares more at a higher level. */
  alters?: readonly string[],
): string {
  const said: string[] = [];
  const gain = option.payGains?.[pool];
  if (gain?.amount && (gain.amount.count > 0 || gain.amount.flat !== 0)) {
    const dice = [
      gain.amount.count > 0 && gain.amount.sides > 0 ? `${gain.amount.count}d${gain.amount.sides}` : "",
      gain.amount.flat ? String(gain.amount.flat) : "",
    ]
      .filter(Boolean)
      .join("+");
    said.push(
      t(gain.heals ? "game.combat.ruleset.upcast.gainHeal" : "game.combat.ruleset.upcast.gainDamage", { dice }),
    );
  }
  const targets = option.targetsWith?.[pool];
  if (targets !== undefined && targets > option.targets.count) {
    // Aimed more than once at whoever it likes (Magic Missile's darts): more shots, not more people.
    said.push(
      t(option.targets.repeat ? "game.combat.ruleset.upcast.gainShots" : "game.combat.ruleset.upcast.gainTargets", {
        count: targets,
      }),
    );
  }
  if (gain?.size)
    said.push(t("game.combat.ruleset.upcast.gainSize", { amount: rulesetDistanceText(gain.size, distance, t) }));
  const above = rulesetLevelsAbove(option, pool);
  if (above > 0 && option.alters?.some((offer) => offer.sparesByLevel && alters?.includes(offer.id)))
    said.push(t("game.combat.ruleset.upcast.gainSpared", { count: above }));
  // Grows only every so many levels (Spiritual Weapon, every two): a level between says it adds nothing.
  if (said.length === 0 && gain) said.push(t("game.combat.ruleset.upcast.gainNothing"));
  return said.join(", ");
}

/** The fight a spend carry was sent into, how many times it was lost on the way, and, while it has
 *  not landed, how it failed: refused by the rules at a revision, or lost while one view stood. */
export interface RulesetSpendCarried {
  key: string;
  lost: number;
  failed?: { refused: true; at: number } | { refused: false; view: number };
}

/** A carry lost on the way is sent this many times in all, so a server that is down is not asked
 *  for ever. A refusal is not counted: the rules answered it, and it waits for the fight to move. */
export const RULESET_SPEND_CARRY_TRIES = 3;

/** Whether this browser's choice of picking its own symbol spends (1.382) is carried into the fight
 *  on screen now. Null while it waits: no fight in symbol dice, a fight already over, a step in
 *  flight, a decision standing open (which would refuse the command), or this fight already carried.
 *  One the rules refused is tried again once the fight has moved past that revision; one lost on
 *  the way, once a fresh view has come in (`view` is when the one on screen arrived), up to its
 *  tries. Otherwise the fight's key, whether the command needs sending at all, and the revision and
 *  view it goes at. A fight is its id and its instance, since a restored checkpoint is another. */
export function rulesetSpendCarry(
  session:
    | (Pick<DirectedCombatView, "id" | "instanceId" | "revision" | "window" | "outcome"> & {
        ruleset?: Pick<DirectedRulesetView, "spends">;
      })
    | undefined,
  view: number,
  busy: boolean,
  carried: RulesetSpendCarried | null,
  preferred: boolean,
): { key: string; send: boolean; revision: number; view: number } | null {
  const spends = session?.ruleset?.spends;
  if (!session || !spends || session.outcome || busy || session.window) return null;
  const key = `${session.id}|${session.instanceId ?? ""}`;
  if (carried?.key === key) {
    const failed = carried.failed;
    if (!failed) return null;
    if (failed.refused && failed.at === session.revision) return null;
    if (!failed.refused && (failed.view === view || carried.lost >= RULESET_SPEND_CARRY_TRIES)) return null;
  }
  return { key, send: preferred && !spends.choose, revision: session.revision, view };
}

/** The carry itself: at most one command per fight while it is in flight or landed, however often
 *  this runs, and one that does not come back accepted is marked with how it failed. */
export function runRulesetSpendCarry(
  carry: ReturnType<typeof rulesetSpendCarry>,
  carried: { current: RulesetSpendCarried | null },
  send: (command: { type: "spends"; choose: true }, options: { onError: (error: unknown) => void }) => void,
  /** Whether an error is the rules saying no, rather than the command being lost. */
  refused: (error: unknown) => boolean,
): void {
  if (!carry) return;
  const at = carried.current?.key === carry.key ? carried.current : null;
  if (at && !at.failed) return;
  const lost = at?.lost ?? 0;
  carried.current = { key: carry.key, lost };
  if (!carry.send) return;
  send(
    { type: "spends", choose: true },
    {
      onError: (error) => {
        if (carried.current?.key !== carry.key) return;
        carried.current = refused(error)
          ? { key: carry.key, lost, failed: { refused: true, at: carry.revision } }
          : { key: carry.key, lost: lost + 1, failed: { refused: false, view: carry.view } };
      },
    },
  );
}
