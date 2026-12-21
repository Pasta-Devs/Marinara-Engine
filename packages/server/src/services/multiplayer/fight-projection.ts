import {
  MULTIPLAYER_LIMITS,
  RULESET_MOVE_OPTION,
  multiplayerFightSchema,
  rulesetConditionSaid,
  type DirectedCombatView,
  type DirectedRulesetOption,
  type DirectedRulesetView,
  type MultiplayerFight,
  utf8ByteLength,
} from "@marinara-engine/shared";
import { MARINARA_REASONING_KIND } from "../game/combat-director.service.js";
import { legacyFightOptions } from "./legacy-snapshot.js";

/** The most a fight may take of a guest's snapshot, so the room's messages still fit beside it. */
export const MULTIPLAYER_FIGHT_BYTES = Math.floor(MULTIPLAYER_LIMITS.snapshotBytes / 2);

type Cell = { x: number; y: number };
const cellOf = (cell: Cell): Cell => ({ x: cell.x, y: cell.y });
const onBoard = (cell: Cell) =>
  Number.isInteger(cell.x) && Number.isInteger(cell.y) && cell.x >= 0 && cell.y >= 0 && cell.x < 256 && cell.y < 256;
const shortName = (value: string) => value.trim().slice(0, 80) || "?";

/** An option's name on a guest's buttons. A ready entry's own label is the bare word "ready", so it
 *  names what is readied and for when (ten buttons all read
 *  "ready"); the standard actions' ids-as-labels ("dash") read as words. */
function optionText(option: DirectedRulesetOption): string {
  if (option.ready) {
    const name = option.ready.optionId === RULESET_MOVE_OPTION ? "Move" : option.ready.label;
    return `Ready ${name}: when an enemy ${option.ready.on === "comes" ? "comes in reach" : "acts"}`;
  }
  if (option.kind === "standard" && /^[a-z]/u.test(option.label))
    return option.label.charAt(0).toUpperCase() + option.label.slice(1);
  return option.label;
}

const squares = (cells: readonly Cell[] | undefined) => (cells ?? []).filter(onBoard).slice(0, 400).map(cellOf);
const pickName = (item: { id: string; label: string }) => ({ id: item.id, label: shortName(item.label) });
type RoomOption = MultiplayerFight["options"][number];

// The engine already checks visibility and range for each zone. Its caster may be hidden
// or gone, so guests name a zone by its place on this revision's menu, never by its caster.
const zoneRef = (index: number) => ({ casterId: "zone", actionId: String(index) });
const ZONE_LIMIT = 40;

export function resolveRoomDispel(option: DirectedRulesetOption | undefined, pick: ReturnType<typeof zoneRef>) {
  const zone = option?.dispels?.slice(0, ZONE_LIMIT).find((_, index) => {
    const ref = zoneRef(index);
    return ref.casterId === pick.casterId && ref.actionId === pick.actionId;
  });
  return zone && { casterId: zone.casterId, actionId: zone.actionId };
}

/** Project the menu's legal choices, never the action definition, dice or catalog. */
function optionPick(option: DirectedRulesetOption, visible: (id: string) => boolean): RoomOption | null {
  const label = optionText(option).trim().slice(0, 120) || option.id.slice(0, 120);
  const base: RoomOption = { id: option.id, label, count: 0, targetIds: [], cells: [], moves: false, pick: "none" };
  // Some choices (including a layered wall's exemptions) are calculated for the whole fight.
  const targetIds = option.targetIds.filter(visible).slice(0, 60);
  const area = option.area;
  if (area?.shape === "wall")
    base.wall = { ring: area.ring !== undefined, ringOnly: !!area.ringOnly, sided: !!area.sided };
  if (area?.copies && area.copies > 1) base.copies = Math.min(10, area.copies);
  if (option.walls?.length) base.sections = squares(option.walls);
  if (option.teleport?.leaves) base.leaves = true;
  if (option.teleport?.carries)
    base.carries = {
      count: Math.min(8, option.teleport.carries.count),
      ids: option.teleport.carries.ids.filter(visible).slice(0, 60),
    };
  if (option.designates)
    base.designates = {
      count: Math.min(20, option.designates.count),
      ids: option.designates.ids.filter(visible).slice(0, 60),
    };
  if (option.movesTarget) {
    base.destinations = targetIds.map((id) => ({ id, cells: squares(option.movesTarget!.cells[id]) }));
    if (option.movesTarget.levels) base.rises = Math.min(option.movesTarget.levels, 100);
  }
  // An alternate pool can keep this option on the engine menu after the base pool runs
  // out. The view supplies only the base maximum. Don't invalidate every other choice.
  if (option.amount) {
    if (!Number.isInteger(option.amount.max) || option.amount.max < 1) return null;
    base.amount = Math.min(option.amount.max, 1000);
  }
  if (option.payWith?.length)
    base.payWith = option.payWith.slice(0, 32).map((id) => ({
      id,
      label: shortName(option.payLabels?.[id] ?? id),
      ...(option.targetsWith?.[id] ? { count: Math.min(20, option.targetsWith[id]) } : {}),
    }));
  if (option.upcastOnly) base.upcastOnly = true;
  if (option.styles?.length) base.styles = option.styles.slice(0, 32).map(pickName);
  if (option.modes?.length)
    base.modes = option.modes.slice(0, 32).map((mode) => ({ ...pickName(mode), count: Math.min(20, mode.targets) }));
  if (option.alters?.length)
    base.alters = option.alters.slice(0, 32).map((alter) => ({
      ...pickName(alter),
      twins: !!alter.twins,
      spares: Math.min(20, alter.spares ?? 0),
      heightens: !!alter.heightens,
    }));
  if (option.alterNeeded) base.alterNeeded = option.alterNeeded;
  if (option.kindsOf?.length) base.kinds = option.kindsOf.slice(0, 40).map(pickName);
  if (option.kindsOne) base.kindsOne = true;
  if (option.dispels?.length)
    base.dispels = option.dispels
      .slice(0, ZONE_LIMIT)
      .map(({ label }, index) => ({ ...zoneRef(index), label: shortName(label) }));
  if (option.cuts?.length)
    base.cuts = option.cuts
      .filter(({ holderId }) => visible(holderId))
      .slice(0, 40)
      .map(({ holderId, condition, label }) => ({ holderId, condition, label: shortName(label) }));
  if (option.storesIn?.length)
    base.storage = option.storesIn
      .filter(({ holderId }) => visible(holderId))
      .slice(0, 40)
      .map(({ holderId, item, label }) => ({
        holderId,
        ...(item !== undefined ? { item } : {}),
        label: shortName(label),
      }));
  if (option.endsChoices)
    base.ends = targetIds
      .flatMap((targetId) =>
        (option.endsChoices?.[targetId] ?? []).map(({ condition, label }) => ({
          targetId,
          id: condition,
          label: shortName(label),
        })),
      )
      .slice(0, 60);
  if (option.kind === "move") {
    const cells = squares(option.cells);
    return cells.length ? { ...base, pick: "cell", cells, moves: true } : null;
  }
  if (area || option.teleport) {
    const cells = squares(option.teleport?.cells ?? option.aim);
    return cells.length || base.leaves ? { ...base, pick: "cell", cells } : null;
  }
  if (option.targets.side === "self" || option.targets.count === 0) return base;
  if (
    !targetIds.length &&
    !base.sections?.length &&
    !base.dispels?.length &&
    !base.cuts?.length &&
    !base.storage?.length
  )
    return null;
  return {
    ...base,
    pick: "targets",
    count: Math.min(20, option.targets.count),
    targetIds,
  };
}

/** One plain line for the steps a player most needs to follow; the rest stay on the host's log. */
function logLine(event: DirectedRulesetView["events"][number]["event"], nameOf: (id?: string) => string) {
  switch (event.type) {
    case "round":
      return `Round ${event.round}`;
    case "turn":
      return `${nameOf(event.actorId)}'s turn`;
    case "attack":
      return `${nameOf(event.actorId)} ${event.label ? `uses ${event.label} on` : "attacks"} ${nameOf(event.targetId)}: ${event.total} against ${event.defense}, ${event.outcome}`;
    case "save":
      return `${nameOf(event.actorId)} ${event.success ? "makes" : "fails"} a ${event.save} save (${event.total} against ${event.difficulty})`;
    case "contest":
      // Only one rolled against the target's own number, or against a fixed number that reads four
      // results: the others stay on the host's log.
      if ((event.against === undefined && event.band === undefined) || event.difficulty === undefined) return null;
      return `${nameOf(event.actorId)} tries ${event.label} on ${nameOf(event.targetId)}: ${event.attacker.total} against ${event.against ? `${event.against.kind === "recovery" ? "recovery" : event.against.id} ` : ""}DC ${event.difficulty}, ${event.band ?? (event.winner === "actor" ? "success" : "failure")}`;
    case "damage":
      return `${nameOf(event.targetId)} takes ${event.dealt}${event.damageType ? ` ${event.damageType}` : ""} damage (${event.health}/${event.maxHealth})`;
    case "heal":
      return `${nameOf(event.targetId)} heals ${event.amount} (${event.health}/${event.maxHealth})`;
    case "condition":
      // One that holds a number (1.860): the one that counts now, whatever the event did to it.
      if (event.points !== undefined)
        return `${nameOf(event.targetId)} is now ${event.condition} ${event.under ?? event.points}`;
      return `${nameOf(event.targetId)} ${event.active ? "is now" : "is no longer"} ${event.condition}`;
    default:
      return null;
  }
}

function classicFight(anchor: string, view: DirectedCombatView): MultiplayerFight | null {
  const room = view.roomControls;
  if (!room || !view.instanceId) return null;
  const over = !!view.outcome;
  const actorId = view.window?.actorId ?? view.actorId;
  const player = actorId ? room.players[actorId] : undefined;
  const grid = view.tactical?.grid;
  return boundedFight({
    anchor,
    id: view.id,
    instanceId: view.instanceId,
    revision: view.revision,
    style: view.style,
    round: view.round,
    over,
    actorId: over ? null : (actorId ?? null),
    waitingOn: !over && player && actorId && !room.yours.includes(actorId) ? shortName(player.name) : null,
    combatants: [...view.party, ...view.enemies].slice(0, 60).map((unit) => {
      const placed = view.tactical?.units.find((one) => one.id === unit.id);
      const seat = room.players[unit.id];
      return {
        id: unit.id,
        name: shortName(unit.name),
        side: unit.side === "enemy" ? "enemy" : "party",
        health: { value: unit.hp, max: Math.max(0, unit.maxHp) },
        down: unit.hp <= 0,
        defeated: unit.hp <= 0,
        conditions: (unit.statusEffects ?? [])
          .filter((effect) => effect.turnsLeft > 0)
          .slice(0, 8)
          .map((effect) => shortName(effect.name)),
        player: seat ? shortName(seat.name) : null,
        mine: room.yours.includes(unit.id),
        controller: null,
        ...(placed && onBoard(placed) ? cellOf(placed) : {}),
      };
    }),
    grid: grid
      ? {
          width: grid.width,
          height: grid.height,
          tiles: grid.tiles.map((row) => row.map((tile) => String(tile).slice(0, 24))),
        }
      : null,
    options: over ? [] : room.options,
    prompt: null,
    deploy: null,
    log: view.log
      .filter(
        ({ kind }) =>
          ["action", "attack", "damage", "heal", "skill", "defend", "reaction", "interrupted", "move"].includes(kind) ||
          (kind.startsWith("marinara:") && kind !== MARINARA_REASONING_KIND),
      )
      .slice(-16)
      .map((entry) => entry.text.trim().slice(0, 300))
      .filter(Boolean),
  });
}

/**
 * The fight as one room player is shown it, from the host's view of it for that player:
 * every field copied by name and bounded, never the view itself, so a guest's snapshot carries no
 * art, no reasoning, no sheet and nothing the host's own screen keeps to itself.
 */
export function projectMultiplayerFight(
  anchor: string,
  view: DirectedCombatView,
  legacy = false,
): MultiplayerFight | null {
  const fight = view.ruleset;
  if (view.style !== "ruleset") return legacy ? null : classicFight(anchor, view);
  if (!fight || !view.instanceId) return null;
  const visible = fight.combatants
    .filter((one) => !one.left && !one.away && (one.side === "party" || !one.hidden))
    .slice(0, 60);
  const names = new Map(visible.map((one) => [one.id, shortName(one.name)]));
  const isVisible = (id: string) => names.has(id);
  const nameOf = (id?: string) => (id ? (names.get(id) ?? "Someone") : "Someone");
  const yours = new Set(fight.yours ?? []);
  const party = view.party as Array<{ id: string; controller?: unknown }>;
  const controllerOf = (id: string) => {
    const controller = party.find((member) => member.id === id)?.controller;
    return controller === "manual" || controller === "ai" ? controller : null;
  };
  const over = !!view.outcome || !!fight.summary;
  const window = fight.window;
  const asked = window?.actorId ?? fight.actorId;
  const askedPlayer = asked ? fight.players?.[asked] : undefined;
  const waiting =
    !over &&
    asked &&
    !yours.has(asked) &&
    (window ? window.controller === "manual" : fight.controller === "manual") &&
    askedPlayer
      ? askedPlayer.name
      : null;
  const picks = (fight.options ?? []).flatMap((option) => {
    const pick = optionPick(option, isVisible);
    return pick ? [pick] : [];
  });
  // Keep the menu and byte limits for choices this guest can actually see.
  const options = legacy ? legacyFightOptions(picks) : picks;
  const grid = fight.grid
    ? {
        width: Math.min(64, fight.grid.width),
        height: Math.min(64, fight.grid.height),
        tiles: fight.grid.tiles.slice(0, 64).map((row) => row.slice(0, 64).map((tile) => String(tile).slice(0, 24))),
      }
    : null;
  const lines = fight.events.flatMap(({ event }) => {
    const line = logLine(event, nameOf);
    return line ? [line.slice(0, 300)] : [];
  });
  // Only the acting player sees what they could draw or load. A weapon blocked by
  // a held item would reveal that item's name without offering an action.
  const hands: NonNullable<MultiplayerFight["hands"]> = [];
  if (
    !legacy &&
    !over &&
    !window &&
    !fight.deploy &&
    fight.controller === "manual" &&
    fight.actorId &&
    yours.has(fight.actorId)
  ) {
    const unitId = fight.actorId;
    const held = visible.find((one) => one.id === unitId && one.side === "party")?.hands;
    if (held?.free)
      for (const { item, name, blockedBy } of held.carried) {
        if (!blockedBy) hands.push({ type: "draw", unitId, item, label: shortName(name) });
      }
    for (const { weapon, first, name, stacks } of held?.ammo ?? []) {
      for (const stack of stacks)
        if (stack.item !== first && stack.left > 0)
          hands.push({ type: "ammo", unitId, weapon, stack: stack.item, label: shortName(stack.name + " · " + name) });
    }
  }
  const projected: MultiplayerFight = {
    anchor,
    id: view.id,
    instanceId: view.instanceId,
    revision: view.revision,
    round: fight.round,
    over,
    actorId: !over && fight.actorId && isVisible(fight.actorId) ? fight.actorId : null,
    waitingOn: waiting ? shortName(waiting) : null,
    combatants: visible.map((one) => {
      const player = one.side === "party" ? fight.players?.[one.id] : undefined;
      return {
        id: one.id,
        name: shortName(one.name),
        side: one.side,
        health: { value: one.health.value, max: Math.max(0, one.health.max) },
        down: one.down,
        defeated: one.defeated,
        conditions: one.conditions
          .slice(0, 8)
          .map((condition) => {
            // The name is cut, never the number after it, nor a character of two units before it.
            if (condition.points === undefined) return condition.label.trim().slice(0, 80);
            const label = condition.label.trim().slice(0, 80 - ` ${condition.points}`.length);
            return rulesetConditionSaid({ ...condition, label: label.replace(/[\uD800-\uDBFF]$/, "") }).trim();
          })
          .filter(Boolean),
        player: player ? shortName(player.name) : null,
        mine: yours.has(one.id),
        controller: one.side === "party" ? controllerOf(one.id) : null,
        ...(grid && one.x !== undefined && one.y !== undefined && onBoard({ x: one.x, y: one.y })
          ? { x: one.x, y: one.y }
          : {}),
      };
    }),
    grid,
    options: over ? [] : options,
    ...(hands.length ? { hands: hands.slice(0, 60) } : {}),
    prompt: !over && window && options.length ? (window.label ?? "").slice(0, 300) || "Your answer" : null,
    deploy:
      !over && fight.deploy && fight.deploy.ids.length
        ? {
            unitIds: fight.deploy.ids.filter(isVisible).slice(0, 20),
            cells: fight.deploy.cells.filter(onBoard).slice(0, 400).map(cellOf),
          }
        : null,
    log: lines.slice(-16),
  };
  return boundedFight(projected);
}

function boundedFight(projected: MultiplayerFight): MultiplayerFight | null {
  const parsed = multiplayerFightSchema.safeParse({ ...projected, options: projected.options.slice(0, 60) });
  if (!parsed.success) return null;
  if (utf8ByteLength(JSON.stringify(parsed.data)) <= MULTIPLAYER_FIGHT_BYTES) return parsed.data;
  // A forced move can carry hundreds of cells per target. Retry the full menu
  // without those moves so ordinary choices beyond the first 60 still fit.
  if (parsed.data.options.some((option) => option.destinations))
    return boundedFight({ ...projected, options: projected.options.filter((option) => !option.destinations) });
  // A board too big to send leaves its cells out; the fight still reads as a list.
  const listed = {
    ...parsed.data,
    grid: null,
    options: parsed.data.options.filter((option) => option.pick !== "cell"),
  };
  return utf8ByteLength(JSON.stringify(listed)) <= MULTIPLAYER_FIGHT_BYTES ? listed : null;
}
