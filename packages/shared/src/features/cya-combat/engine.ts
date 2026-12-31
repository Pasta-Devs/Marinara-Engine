// The loop of a CYA fight: whose turn it is, what is waited on, who decides by themselves, when it is over.
import type {
  CyaAction,
  CyaCommand,
  CyaContext,
  CyaOpening,
  CyaOption,
  CyaOutcome,
  CyaPick,
  CyaProvider,
  CyaSide,
  CyaState,
  CyaUnit,
  CyaZone,
} from "./types.js";

const LOG_MAX = 600;
/** Steps in one go before a fight that nobody moves is handed back as it is. */
const STEPS_MAX = 2000;

/** The nth number of a seed, 0 to 1: the same fight falls the same way when it is loaded again. */
function drawn(seed: number, n: number): number {
  let t = (seed + Math.imul(n + 1, 0x6d2b79f5)) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function createCyaState(input: {
  id: string;
  provider: string;
  seed: number;
  scene?: string;
  units: CyaUnit[];
  openings?: CyaOpening[];
  zones?: CyaZone[];
  data?: Record<string, unknown>;
}): CyaState {
  return {
    v: 1,
    id: input.id,
    provider: input.provider,
    seed: input.seed | 0,
    drawn: 0,
    revision: 0,
    round: 0,
    order: [],
    next: 0,
    extra: [],
    turn: null,
    asking: null,
    units: input.units,
    openings: input.openings ?? [],
    zones: input.zones ?? [],
    scene: input.scene ?? "",
    log: [],
    outcome: null,
    ...(input.data ? { data: input.data } : {}),
  };
}

export function cyaContext(state: CyaState): CyaContext {
  return {
    state,
    roll: (sides) => 1 + Math.floor(drawn(state.seed, state.drawn++) * Math.max(1, sides)),
    log: (entry) => {
      const last = state.log.at(-1)?.id ?? 0;
      state.log.push({ id: last + 1, round: state.round, ...entry });
      if (state.log.length > LOG_MAX) state.log.splice(0, state.log.length - LOG_MAX);
    },
    ask: (asking) => {
      const data = (state.data ??= {});
      const id = Number(data.asked ?? 0) + 1;
      data.asked = id;
      state.asking = { id, ...asking };
    },
    unit: (id) => state.units.find((unit) => unit.id === id),
  };
}

export const cyaIn = (state: CyaState, side?: CyaSide): CyaUnit[] =>
  state.units.filter((unit) => !unit.out && (!side || unit.side === side));

export const cyaFoesOf = (state: CyaState, unit: CyaUnit): CyaUnit[] =>
  cyaIn(state, unit.side === "party" ? "foe" : "party");

/** Another turn for somebody, as soon as this one is done. */
export function cyaExtraTurn(state: CyaState, unit: string): void {
  state.extra.push(unit);
}

/** Takes somebody out of the fight. What is only on them goes with them. */
export function cyaTakeOut(ctx: CyaContext, unit: CyaUnit, why: NonNullable<CyaUnit["out"]>): void {
  if (unit.out) return;
  unit.out = why;
  ctx.state.openings = ctx.state.openings.filter((opening) => opening.on !== unit.id);
  ctx.log({ actor: unit.id, code: `out_${why}`, tone: unit.side === "foe" ? "good" : "bad" });
}

/** One use of an opening: whether it had one. A side's free uses go first. */
export function cyaUseOpening(state: CyaState, id: string, side: CyaSide): { used: boolean; free: boolean } {
  const opening = state.openings.find((entry) => entry.id === id);
  if (!opening) return { used: false, free: false };
  const free = opening.free?.[side] ?? 0;
  if (free > 0) {
    opening.free = { ...opening.free, [side]: free - 1 };
    return { used: true, free: true };
  }
  if (opening.uses !== undefined) {
    opening.uses -= 1;
    if (opening.uses <= 0) state.openings = state.openings.filter((entry) => entry !== opening);
  }
  return { used: true, free: false };
}

/** What an action still offers with what is left of the turn. */
function affordable(state: CyaState, actions: CyaAction[]): CyaAction[] {
  const turn = state.turn;
  if (!turn) return [];
  return actions.filter((action) =>
    action.uses === "main" ? turn.main > 0 : action.uses === "bonus" ? turn.bonus > 0 : true,
  );
}

export function cyaMenu(provider: CyaProvider, state: CyaState, unitId?: string): CyaAction[] {
  if (state.asking || state.outcome || !state.turn) return [];
  const unit = state.units.find((entry) => entry.id === (unitId ?? state.turn!.unit));
  if (!unit || unit.out || unit.id !== state.turn.unit) return [];
  // A menu is only looked at: whatever a provider throws or writes for it stays out of the fight.
  const look = structuredClone(state);
  const seen = cyaContext(look);
  return affordable(state, provider.actions(seen, seen.unit(unit.id)!));
}

/** Why a pick cannot be played, or the action it means. */
function readPick(actions: CyaAction[], pick: CyaPick): { action: CyaAction; pick: CyaPick } | string {
  const action = actions.find((entry) => entry.id === pick.action);
  if (!action) return "not-offered";
  if (action.off) return "off";
  const targets = [...new Set(pick.targets ?? [])];
  const { ids, min, max } = action.targets ?? { ids: [], min: 0, max: 0 };
  // Everybody it can reach is what an action aimed at all of them means.
  const aimed = !targets.length && min >= ids.length ? [...ids] : targets;
  if (aimed.some((id) => !ids.includes(id)) || aimed.length < min || aimed.length > max) return "wrong-target";
  const extras = [...new Set(pick.extras ?? [])];
  if (
    extras.some(
      (id) =>
        !action.extras?.some(
          (extra) => extra.id === id && !extra.off && (!extra.only || aimed.some((one) => extra.only!.includes(one))),
        ),
    )
  )
    return "wrong-extra";
  const words = pick.words?.trim().slice(0, 200) || undefined;
  if (action.words === "required" && !words) return "no-words";
  return { action, pick: { action: action.id, targets: aimed, extras, ...(words ? { words } : {}) } };
}

function play(provider: CyaProvider, ctx: CyaContext, unit: CyaUnit, action: CyaAction, pick: CyaPick): void {
  const turn = ctx.state.turn!;
  if (action.uses === "main") turn.main -= 1;
  else if (action.uses === "bonus") turn.bonus -= 1;
  provider.act(ctx, unit, action, pick);
}

function sideEnd(state: CyaState): CyaOutcome | null {
  if (!cyaIn(state, "foe").length) return { kind: "won" };
  const party = state.units.filter((unit) => unit.side === "party" && !unit.helper);
  if (party.some((unit) => !unit.out)) return null;
  const all = (why: CyaUnit["out"]) => party.every((unit) => unit.out === why);
  return {
    kind: all("fled")
      ? "fled"
      : all("conceded")
        ? "conceded"
        : party.some((unit) => unit.out === "fled")
          ? "fled"
          : "lost",
  };
}

/** With everybody the player spoke for out of it, whoever is left of the party is theirs to decide for: nobody watches a
 *  fight to its end. Once a fight; they may be let go on by themselves again. */
function handOver(ctx: CyaContext): void {
  const { state } = ctx;
  const party = state.units.filter((unit) => unit.side === "party" && !unit.helper);
  if (state.data?.handed || !party.some((unit) => unit.out && unit.run === "player")) return;
  const left = party.filter((unit) => !unit.out);
  if (!left.length || left.some((unit) => unit.run === "player")) return;
  (state.data ??= {}).handed = true;
  for (const unit of left) {
    unit.run = "player";
    ctx.log({ actor: unit.id, code: "hand_over", tone: "plain" });
  }
}

/** Goes on until the player has something to say or the fight is over. */
function settle(provider: CyaProvider, ctx: CyaContext): void {
  const { state } = ctx;
  for (let step = 0; step < STEPS_MAX; step++) {
    if (state.outcome) return;
    if (state.asking) {
      const asking = state.asking;
      const unit = ctx.unit(asking.unit);
      const options = asking.options.filter(
        (option) => !option.off && provider.payable?.(ctx, asking, option) !== false,
      );
      if (unit?.run === "player" && options.length > 1) return;
      const picked: CyaOption | undefined =
        options.find((option) => option.id === (options.length > 1 ? provider.decide(ctx, asking, options) : "")) ??
        options[0];
      state.asking = null;
      if (picked) provider.answer(ctx, asking, picked);
      continue;
    }
    const over = provider.over ? provider.over(ctx) : sideEnd(state);
    // The end itself may hang on an answer: a foe that has given up, spared or not.
    if (!over && state.asking) continue;
    if (over) {
      state.outcome = over;
      state.turn = null;
      state.extra = [];
      ctx.log({ code: `end_${over.kind}`, ...(over.text ? { text: over.text } : {}) });
      return;
    }
    handOver(ctx);
    if (!state.turn) {
      const extra = state.extra.shift();
      if (!extra && state.next >= state.order.length) {
        if (state.round > 0) {
          provider.round?.(ctx);
          state.openings = state.openings.filter((opening) => !opening.until || opening.until > state.round);
          if (state.asking) continue;
        }
        state.round += 1;
        state.order = provider.order(ctx).filter((id, at, all) => ctx.unit(id) && all.indexOf(id) === at);
        state.next = 0;
        ctx.log({ code: "round", values: { round: state.round } });
        if (!state.order.some((id) => !ctx.unit(id)?.out)) {
          state.outcome = { kind: "ended" };
          return;
        }
        continue;
      }
      const unit = ctx.unit(extra ?? state.order[state.next++]!);
      if (!unit || unit.out) continue;
      state.turn = { unit: unit.id, main: 1, bonus: 0 };
      const budget = provider.begin ? provider.begin(ctx, unit) : {};
      if (!budget) state.turn = { unit: unit.id, main: 0, bonus: 0, data: { passed: true } };
      else
        state.turn = {
          unit: unit.id,
          main: budget.main ?? 1,
          bonus: budget.bonus ?? 0,
          ...(budget.data ? { data: budget.data } : {}),
        };
      continue;
    }
    const unit = ctx.unit(state.turn.unit);
    const passed = !unit || !!unit.out || state.turn.data?.passed === true;
    const actions = passed ? [] : affordable(state, provider.actions(ctx, unit));
    // With the main action spent, only a bonus one is worth waiting for.
    const open = actions.filter((action) => !action.off && (state.turn!.main > 0 || action.uses === "bonus"));
    if (!passed && open.length) {
      if (unit.run === "player") return;
      const read = readPickOf(provider, ctx, unit, actions);
      if (read) {
        play(provider, ctx, unit, read.action, read.pick);
        continue;
      }
    }
    if (unit) provider.end?.(ctx, unit);
    state.turn = null;
  }
}

function readPickOf(provider: CyaProvider, ctx: CyaContext, unit: CyaUnit, actions: CyaAction[]) {
  const pick = provider.choose(ctx, unit, actions);
  if (!pick) return null;
  const read = readPick(actions, pick);
  return typeof read === "string" ? null : read;
}

/** Starts a fight that was just made, or goes on with one: up to the first thing the player decides. */
export function startCya(provider: CyaProvider, state: CyaState): CyaState {
  const next = structuredClone(state);
  settle(provider, cyaContext(next));
  next.revision += 1;
  return next;
}

/** What comes of one action with its dice thrown, and nothing after it: for a fight told in the story, where the Game
 *  Master is handed the result. The state given is left as it was. */
export function cyaMoveThrown(
  provider: CyaProvider,
  state: CyaState,
  unitId: string,
  actionId: string,
  targetId?: string,
): CyaState["log"] {
  const next = structuredClone(state);
  Object.assign(next, { asking: null, outcome: null, order: [], next: 0, extra: [], log: [] });
  for (const unit of next.units) unit.run = "auto";
  next.turn = { unit: unitId, main: 1, bonus: 0 };
  const ctx = cyaContext(next);
  const unit = ctx.unit(unitId);
  const read = unit
    ? readPick(affordable(next, provider.actions(ctx, unit)), {
        action: actionId,
        ...(targetId ? { targets: [targetId] } : {}),
      })
    : "gone";
  if (!unit || typeof read === "string") return [];
  // Nobody has a turn after this one.
  const alone: CyaProvider = Object.create(provider, { order: { value: () => [] }, round: { value: undefined } });
  play(alone, ctx, unit, read.action, read.pick);
  settle(alone, ctx);
  return next.log;
}

export type CyaRefusal =
  | "over"
  | "waiting"
  | "not-asked"
  | "not-their-turn"
  | "unknown-unit"
  | "not-offered"
  | "off"
  | "wrong-target"
  | "wrong-extra"
  | "no-words";

/** Plays one command. The state that was handed in is never changed. */
export function commandCya(
  provider: CyaProvider,
  state: CyaState,
  command: CyaCommand,
): { ok: true; state: CyaState } | { ok: false; reason: CyaRefusal } {
  const no = (reason: CyaRefusal) => ({ ok: false as const, reason });
  if (state.outcome) return no("over");
  const next = structuredClone(state);
  const ctx = cyaContext(next);
  if (command.type === "answer") {
    const asking = next.asking;
    if (!asking || asking.id !== command.asking) return no("not-asked");
    const option = asking.options.find((entry) => entry.id === command.option);
    if (!option) return no("not-offered");
    if (option.off || provider.payable?.(ctx, asking, option) === false) return no("off");
    next.asking = null;
    provider.answer(ctx, asking, option, option.words && command.words?.trim() ? command.words.trim() : undefined);
  } else {
    const unit = ctx.unit(command.unit);
    if (!unit) return no("unknown-unit");
    if (command.type === "run") {
      if (unit.side !== "party") return no("unknown-unit");
      unit.run = command.run;
    } else {
      if (next.asking) return no("waiting");
      if (next.turn?.unit !== unit.id || unit.run !== "player") return no("not-their-turn");
      // (somebody whose sheet has taken them out of it since has no turn any more)
      if (command.type === "pass" || unit.out) {
        next.turn.data = { ...next.turn.data, passed: true };
      } else {
        const read = readPick(affordable(next, provider.actions(ctx, unit)), command);
        if (typeof read === "string") return no(read as CyaRefusal);
        if (provider.covers?.(ctx, unit, read.action, read.pick) === false) return no("wrong-extra");
        play(provider, ctx, unit, read.action, read.pick);
      }
    }
  }
  settle(provider, ctx);
  next.revision += 1;
  return { ok: true, state: next };
}

/** What the screen is given: no hidden openings, and none of the provider's notes. */
export interface CyaView {
  id: string;
  revision: number;
  round: number;
  scene: string;
  turn: { unit: string; main: number; bonus: number } | null;
  /** Who still acts this round, in order. */
  coming: string[];
  units: Array<Omit<CyaUnit, "data">>;
  openings: Array<Omit<CyaOpening, "data" | "hidden">>;
  zones: CyaZone[];
  actions: CyaAction[];
  asking: Omit<NonNullable<CyaState["asking"]>, "memo"> | null;
  log: CyaState["log"];
  outcome: CyaOutcome | null;
}

export function cyaView(provider: CyaProvider, state: CyaState): CyaView {
  const bare = <T extends object, K extends keyof T>(from: T, ...without: K[]): Omit<T, K> => {
    const copy = { ...from };
    for (const key of without) delete copy[key];
    return copy;
  };
  return {
    id: state.id,
    revision: state.revision,
    round: state.round,
    scene: state.scene,
    turn: state.turn && bare(state.turn, "data"),
    coming: [...state.extra, ...state.order.slice(state.next)].filter(
      (id) => !state.units.find((unit) => unit.id === id)?.out,
    ),
    units: state.units.map((unit) => bare(unit, "data")),
    openings: state.openings.filter((opening) => !opening.hidden).map((opening) => bare(opening, "data", "hidden")),
    zones: state.zones,
    actions: cyaMenu(provider, state),
    asking: state.asking && bare(state.asking, "memo"),
    log: state.log,
    outcome: state.outcome,
  };
}
