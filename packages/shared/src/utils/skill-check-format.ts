import type { SkillCheckResult } from "../types/game.js";

export function getSkillCheckOutcomeLabel(
  result: Pick<SkillCheckResult, "success" | "criticalSuccess" | "criticalFailure" | "outcome" | "symbols">,
): string {
  // A ruleset's own band says it in the ruleset's words, and says whether it succeeded beside it.
  if (result.outcome) return `${result.outcome} (${result.success ? "success" : "failure"})`;
  if (result.symbols) return result.success ? "Success" : "Failure";
  if (result.criticalSuccess) return "Critical success";
  if (result.criticalFailure) return "Critical failure";
  return result.success ? "Success" : "Failure";
}

export function getSkillCheckOutcomeKey(
  result: Pick<SkillCheckResult, "success" | "criticalSuccess" | "criticalFailure" | "symbols">,
): string {
  if (result.symbols) return result.success ? "success" : "failure";
  if (result.criticalSuccess) return "critical_success";
  if (result.criticalFailure) return "critical_failure";
  return result.success ? "success" : "failure";
}

/**
 * Whether the dice literally sum to the total, so a "a + b + c = total" breakdown is a true
 * statement; a caller must not render an addition unless this holds.
 *
 * False for advantage/disadvantage (only one die counts) and for pool systems that count successes
 * rather than add pips. It checks the numbers instead of asking which rules system is in play, so
 * systems the engine has never heard of still display honestly.
 */
export function skillCheckDiceSumToTotal(
  result: Pick<SkillCheckResult, "rolls" | "modifier" | "total" | "resolution" | "symbols">,
): boolean {
  return (
    !result.symbols &&
    result.resolution === "sum" &&
    result.rolls.reduce((sum, roll) => sum + roll, 0) + result.modifier === result.total
  );
}

/** A face's worth as a card shows it: the die's own number, or its value where the ruleset gives its
 *  faces values (1.136), signed so Fate's dice read -1, 0, +1. */
export function skillCheckFaceText(result: Pick<SkillCheckResult, "faces">, face: number): string {
  if (!result.faces) return String(face);
  const worth = result.faces[face - 1];
  if (worth === undefined) return String(face);
  return worth > 0 ? `+${worth}` : String(worth);
}

/** The net narrative symbols, in the ruleset's own words. Empty is left to each caller's locale. */
export function skillCheckSymbolText(result: Pick<SkillCheckResult, "symbols" | "symbolLabels">): string {
  return Object.entries(result.symbols ?? {})
    .map(([id, count]) => `${count} ${result.symbolLabels?.[id] ?? id}`)
    .join(", ");
}

/** The dice kept for a light-only outcome. Indices keep tied dark dice out of the highlight. */
export function skillCheckLightKeptIndices(
  result: Pick<SkillCheckResult, "rolls" | "dark" | "darkOutcome" | "highest" | "zeroDice">,
): number[] | undefined {
  if (result.darkOutcome !== "light" || !result.highest) return undefined;
  return result.rolls
    .slice(0, Math.max(0, result.rolls.length - (result.dark ?? 0)))
    .map((face, index) => ({ face, index }))
    .sort((a, b) => (result.zeroDice ? a.face - b.face : b.face - a.face))
    .slice(0, result.zeroDice ? 1 : result.highest)
    .map(({ index }) => index);
}

export function formatSkillCheckResultSummary(result: SkillCheckResult): string {
  if (result.symbols) {
    return `${result.skill} check (${result.dc} difficulty dice): ${skillCheckSymbolText(result) || "no net symbols"}. ${getSkillCheckOutcomeLabel(result)}.`;
  }
  const modifier = result.modifier === 0 ? "" : ` ${result.modifier > 0 ? "+" : ""}${result.modifier}`;
  const rollMode = result.rollMode !== "normal" ? ` (${result.rollMode})` : "";
  // Only claim the dice add up to the total when they actually do; otherwise
  // report the total on its own so the GM reads back what the player saw.
  // A check with no dice (1.825) compares the sheet's own number: there is no roll to show.
  const arithmetic =
    result.resolution === "sum" && result.rolls.length === 0
      ? `${result.skill} ${result.modifier} vs ${result.dc}`
      : skillCheckDiceSumToTotal(result)
        ? `[${result.rolls.join(", ")}]${modifier}${rollMode} = ${result.total}`
        : `[${result.rolls.map((face) => skillCheckFaceText(result, face)).join(", ")}]${result.resolution === "successes" ? "" : modifier}${rollMode} → ${result.total}${result.resolution === "successes" ? ` ${result.total === 1 ? "success" : "successes"}` : ""}`;
  // A complication is alongside the outcome, never instead of it, so the outcome is still said first.
  const complication = result.complication ? " Something went wrong on the side." : "";
  const unmodified = result.unmodified !== undefined ? ` Unmodified ${result.unmodified}.` : "";
  const exact = result.exact
    ? ` ${result.exact} ${result.exact === 1 ? "die" : "dice"} showed exactly ${result.threshold}${result.exactLabel ? `: ${result.exactLabel}` : ""}.`
    : "";
  // A keep-the-highest check (1.138) says which dice it read; the dark dice are the last ones thrown.
  const highest = result.highest
    ? result.darkOutcome === "light" && result.rolls.length === (result.dark ?? 0)
      ? " No light dice: the check failed."
      : result.zeroDice
        ? " No dice: the lower of two was kept."
        : ` Highest ${result.highest === 1 ? "die" : `${result.highest} dice`} kept.`
    : "";
  const dark = result.dark
    ? ` ${result.dark} ${result.darkLabel ?? "dark"} ${result.dark === 1 ? "die" : "dice"} (the last ${result.dark === 1 ? "one" : result.dark})${result.darkHighest ? `; a ${result.darkLabel ?? "dark"} die rolled highest` : ""}.`
    : "";
  // A roll at most a target (1.139) says so, because "DC 45" would read as needing 45 or more.
  const needed = result.against === "at-most" ? `at most ${result.dc}` : `${result.dcLabel ?? "DC"} ${result.dc}`;
  // Two named dice (1.821), said only where the record carries them.
  const duality = result.duality
    ? result.duality === "tie"
      ? " The two named dice tied."
      : ` With ${result.duality}.`
    : "";
  // Special dice (1.824): how many, and what they made of the result.
  const hunger = result.hunger
    ? ` ${result.hunger} ${result.hungerLabel ?? "special"} ${result.hunger === 1 ? "die" : "dice"} (the first ${result.hunger === 1 ? "one" : result.hunger})${
        result.messy ? "; a messy critical" : result.bestial ? "; a bestial failure" : ""
      }.`
    : "";
  // Dice groups and a push (1.826): each group's dice and counted 1s, and what the push threw again.
  const groups = result.groups?.length
    ? ` ${result.groups.map((group) => `${group.label} ${group.dice}${group.banes !== undefined ? ` (${group.banes} showing 1)` : ""}`).join(", ")}.`
    : "";
  const pushed =
    result.pushed !== undefined
      ? ` Pushed: ${result.pushed} ${result.pushed === 1 ? "die" : "dice"} thrown again.`
      : "";
  // The plot die (1.822): its face and what the face carried.
  // "blank" only for a face that carried neither a symbol nor a bonus; one that gave a bonus is what it gave.
  const plotFace = result.plotFace
    ? result.plotSymbol
      ? `: ${result.plotSymbol}`
      : result.plotBonus
        ? ""
        : ": blank"
    : "";
  const plot = result.plotFace
    ? ` ${result.plotLabel ?? "Plot die"} ${result.plotFace}${plotFace}${
        result.plotBonus ? ` (${result.plotBonus > 0 ? "+" : ""}${result.plotBonus})` : ""
      }.`
    : "";
  // A band the Game Master moved (1.823).
  const shift = result.shift
    ? ` Moved ${Math.abs(result.shift)} ${Math.abs(result.shift) === 1 ? "band" : "bands"} ${result.shift > 0 ? "better" : "worse"}.`
    : "";
  return `${result.skill} check (${needed}): ${arithmetic}. ${getSkillCheckOutcomeLabel(result)}.${complication}${unmodified}${exact}${highest}${dark}${result.darkOutcome === "light" ? " Only light dice decide the outcome." : ""}${duality}${hunger}${groups}${pushed}${plot}${shift}${result.damage ? ` Damage: ${result.damage}.` : ""}`;
}

function serializeSkillCheckAttribute(value: string): string {
  return value.replace(/["\r\n]/g, "'").trim();
}

/** The same without the brackets that would end the tag: a sheet's own words may hold them. */
const serializeSheetWords = (value: string, most: number) =>
  serializeSkillCheckAttribute(value.replace(/[[\]]/g, "")).slice(0, most);

/**
 * The request half of a check tag, with no numbers claimed for it.
 *
 * For a check whose roll cannot happen (the chat's modifiers will not load, say): the turn still
 * has to be saved, but the model's own `rolls=`/`total=`/`result=` must never be, because an
 * invented result is read back as fact next turn. So the numbers are dropped and the ask is kept.
 *
 * Only what the GM declared and this reader vouched for is written back: the skill, the DC, the
 * mode, the player's own die when they rolled it, the dice label. Reading it again yields the same
 * request and the same `isEngineRollableSkillCheckTag` verdict, so the check is still owed a roll.
 */
/**
 * Attributes appended after everything a check tag has always carried.
 *
 * Both are optional and render nothing when absent, so already-saved transcripts keep the bytes
 * they have. `threshold=` is written here too, so its two spellings cannot drift.
 */
export interface SkillCheckTagExtras {
  /** Per-die threshold for a success pool, when the GM declared a usable one. */
  threshold?: number;
  /** `pool="d20:1"` — the slot the engine actually spent, never the one the model claimed. */
  pool?: string;
  /** `who="Name"` — the party member a ruleset game rolled for. Written only by that path. */
  who?: string;
  /** `with="Ability"` — the ability a ruleset check rolled with instead of the skill's own. */
  with?: string;
  /** `bonus="+2"` — dice a pool ruleset added or took for this check. Written only by that path. */
  bonus?: number;
  /** `spend="willpower:1"` — what the check actually paid, never what the model asked to pay. */
  spend?: string;
  /** `auto="2"` — successes a spend added that nobody rolled, so a reader can tell them apart. */
  auto?: number;
  /** `use="Potence"` — the catalog entry the check actually applied, never one it could not. */
  use?: string;
  /** `rerolled="3"` — how many dice a bought re-throw replaced. */
  rerolled?: number;
  /** The wound penalty already applied by the Engine. */
  penalty?: number;
  /** `difficulty="Grim"` — the ladder step a sparse ask named. Only ever the ask: a rolled record
   *  says the numbers the step stood for instead. */
  difficulty?: string;
  /** `explode="9"` / `double="9"` — the face a pool check moved the rule to, or the ask for it. */
  explode?: number;
  double?: number;
  /** `complication="true"` — the roll went wrong on the side without botching outright. */
  complication?: boolean;
  /** `adjust="-2"` — what the sheet itself added to or took off the check. */
  adjust?: number;
  /** `reroll="rote"` — the standing re-throw the check applied, or the ask for one. */
  reroll?: string;
  /** `reason="untrained"` — the Engine did not roll the check, because the character cannot attempt
   *  it untrained; `reason="unknown-roller"`, because it picks out no one party member;
   *  `reason="not-pushable"` (1.826), because a push found no roll of it to push. Only ever on an ask. */
  reason?: "untrained" | "unknown-roller" | "not-pushable";
  /** `effects="-1"` — what the character's conditions and worn or carried items added or took. */
  effects?: number;
  /** `from="Poisoned; Leather coat"` — the conditions and items that changed the check. */
  from?: string[];
  /** `automatic="true"` — the save failed without a roll. */
  automatic?: boolean;
  /** `outcome="Barely"` — the ruleset's outcome band the check landed in (1.135). */
  outcome?: string; /** `faces="-1|0|1"` — what each face of the die is worth (1.136). */
  faces?: number[];
  /** `unmodified="66"` — the single die's face, rolled unmodified (1.136). */
  unmodified?: number;
  /** `compare="below"` — a stance made the pool's dice count below or above the target (1.137). */
  compare?: "below" | "above";
  /** `exact="1" exactLabel="LASER FEELINGS"` — dice that showed exactly the target (1.137). */
  exact?: number;
  exactLabel?: string;
  /** `highest="1"` — a keep-the-highest check and how many dice it kept; `zeroDice="true"` — no
   *  dice, the lower of two kept (1.138). */
  highest?: number;
  zeroDice?: boolean;
  /** `dark="2" darkLabel="Dark" darkHighest="true"` — the dark dice at the end of `rolls` (1.138). */
  dark?: number;
  darkLabel?: string;
  darkHighest?: boolean;
  darkOutcome?: "light";
  /** `against="at-most"` and `tens="+1"` — a roll read against the sheet's number (1.139). */
  against?: "at-most" | "at-least";
  tens?: number;
  /** `dcLabel="Armor Class"`, on the record of an attack: what its number is. */
  dcLabel?: string;
  /** `damage="8 slashing (1d8+3)"`, on the record of an attack that hit. */
  damage?: string;
  upgrade?: number;
  setback?: number;
  upgradeOwn?: number;
  symbols?: Record<string, number>;
  thrown?: string[];
  symbolLabels?: Record<string, string>;
  symbolFaces?: string[][];
  criticalSuccess?: boolean;
  criticalFailure?: boolean;
  /** `for="climb"` (1.752): what the check was made for, which a change narrowed to it read. */
  for?: string;
  /** `buy="push"` and `stakes="1/1d6"` (1.880), only ever on an ask; `bought="…"` and `marked="…"`, the record. */
  buy?: string;
  stakes?: string;
  bought?: string;
  marked?: string;
  /** `duality="Hope"` (1.821): the named die that showed more, or "tie". */
  duality?: string;
  /** `plot="true"`, the ask; `plotFace="2" plotSymbol="complication" plotBonus="4" plotLabel="Plot die"`,
   *  the record (1.822). */
  plot?: boolean;
  plotFace?: number;
  plotSymbol?: "complication" | "opportunity";
  plotBonus?: number;
  plotLabel?: string;
  /** `shift="+1"` (1.823): bands the outcome moved, or the ask to move it. */
  shift?: number;
  /** `hunger="2" hungerLabel="Hunger" messy="true" bestial="true"` (1.824), on an ask the count alone. */
  hunger?: number;
  hungerLabel?: string;
  messy?: boolean;
  bestial?: boolean;
  /** `gear="1"` and `push="true"`, the ask (1.826); `groups="Base:3:1|Skill:2"` and `pushed="2"`, the record. */
  gear?: number;
  push?: boolean;
  groups?: { label: string; dice: number; banes?: number }[];
  pushed?: number;
}

/** A name in `from=`: no brackets, which would end the tag, and no semicolons, which part the names. */
function fromName(name: string): string {
  return serializeSkillCheckAttribute(name.replace(/[[\];]/g, " ").replace(/\s+/g, " "));
}

/** Words of the ruleset on a tag: no brackets, which would end it. */
function fromSaid(words: string): string {
  return serializeSkillCheckAttribute(words.replace(/[[\]]/g, " ").replace(/\s+/g, " ")).slice(0, 300);
}

function serializeSkillCheckExtras(extras: SkillCheckTagExtras | undefined): string {
  if (!extras) return "";
  const parts: string[] = [];
  if (extras.threshold != null && Number.isFinite(extras.threshold)) parts.push(`threshold="${extras.threshold}"`);
  if (extras.pool) parts.push(`pool="${serializeSkillCheckAttribute(extras.pool)}"`);
  if (extras.who) parts.push(`who="${serializeSkillCheckAttribute(extras.who)}"`);
  // Appended after everything a tag has always carried, so no shipped call site changes its bytes.
  if (extras.with) parts.push(`with="${serializeSkillCheckAttribute(extras.with)}"`);
  if (extras.bonus != null && Number.isFinite(extras.bonus)) {
    parts.push(`bonus="${extras.bonus > 0 ? "+" : ""}${extras.bonus}"`);
  }
  if (extras.spend) parts.push(`spend="${serializeSkillCheckAttribute(extras.spend)}"`);
  if (extras.auto != null && Number.isFinite(extras.auto) && extras.auto > 0) parts.push(`auto="${extras.auto}"`);
  if (extras.use) parts.push(`use="${serializeSkillCheckAttribute(extras.use)}"`);
  if (extras.rerolled != null && Number.isFinite(extras.rerolled) && extras.rerolled > 0) {
    parts.push(`rerolled="${extras.rerolled}"`);
  }
  if (extras.penalty != null && Number.isFinite(extras.penalty) && extras.penalty < 0) {
    parts.push(`penalty="${extras.penalty}"`);
  }
  if (extras.difficulty) parts.push(`difficulty="${serializeSkillCheckAttribute(extras.difficulty)}"`);
  if (extras.explode != null && Number.isFinite(extras.explode)) parts.push(`explode="${extras.explode}"`);
  if (extras.double != null && Number.isFinite(extras.double)) parts.push(`double="${extras.double}"`);
  if (extras.complication) parts.push(`complication="true"`);
  if (extras.adjust != null && Number.isFinite(extras.adjust) && extras.adjust !== 0) {
    parts.push(`adjust="${extras.adjust > 0 ? "+" : ""}${extras.adjust}"`);
  }
  if (extras.reroll) parts.push(`reroll="${serializeSkillCheckAttribute(extras.reroll)}"`);
  if (extras.reason) parts.push(`reason="${extras.reason}"`);
  if (extras.effects != null && Number.isFinite(extras.effects) && extras.effects !== 0) {
    parts.push(`effects="${extras.effects > 0 ? "+" : ""}${extras.effects}"`);
  }
  const from = (extras.from ?? []).map(fromName).filter(Boolean);
  if (from.length > 0) parts.push(`from="${from.join("; ")}"`);
  if (extras.automatic) parts.push(`automatic="true"`);
  if (extras.outcome) parts.push(`outcome="${serializeSkillCheckAttribute(extras.outcome)}"`);
  if (extras.faces?.length) parts.push(`faces="${extras.faces.join("|")}"`);
  if (extras.unmodified != null && Number.isInteger(extras.unmodified)) parts.push(`unmodified="${extras.unmodified}"`);
  if (extras.compare) parts.push(`compare="${extras.compare}"`);
  if (extras.exact != null && Number.isInteger(extras.exact) && extras.exact > 0) {
    parts.push(`exact="${extras.exact}"`);
    if (extras.exactLabel) parts.push(`exactLabel="${serializeSkillCheckAttribute(extras.exactLabel)}"`);
  }
  if (extras.highest != null && Number.isInteger(extras.highest) && extras.highest > 0) {
    parts.push(`highest="${extras.highest}"`);
    if (extras.zeroDice) parts.push(`zeroDice="true"`);
  }
  if (extras.upgrade != null && Number.isInteger(extras.upgrade) && extras.upgrade >= 0)
    parts.push(`upgrade="${extras.upgrade}"`);
  for (const key of ["setback", "upgradeOwn"] as const) {
    const value = extras[key];
    if (value != null && Number.isInteger(value) && value >= 0) parts.push(`${key}="${value}"`);
  }
  if (extras.darkOutcome === "light") parts.push('darkOutcome="light"');
  if (extras.symbols) {
    parts.push(
      `symbols="${Object.entries(extras.symbols)
        .map(([id, count]) => `${count}${id}`)
        .join(" ")}"`,
    );
    parts.push(`thrown="${(extras.thrown ?? []).join("|")}"`);
    // URI encoding keeps arbitrary labels, including quotes and tag brackets, inside one attribute.
    parts.push(
      `symbolDetails="${encodeURIComponent(
        JSON.stringify({
          labels: extras.symbolLabels ?? {},
          faces: extras.symbolFaces ?? [],
          criticalSuccess: !!extras.criticalSuccess,
          criticalFailure: !!extras.criticalFailure,
        }),
      ).replace(/'/g, "%27")}"`,
    );
  }
  if (extras.damage) parts.push(`damage="${serializeSheetWords(extras.damage, 80)}"`);
  if (extras.dcLabel) parts.push(`dcLabel="${serializeSheetWords(extras.dcLabel, 40)}"`);
  if (extras.against) parts.push(`against="${extras.against}"`);
  if (extras.tens != null && Number.isInteger(extras.tens) && extras.tens !== 0) {
    parts.push(`tens="${extras.tens > 0 ? "+" : ""}${extras.tens}"`);
  }
  if (extras.dark != null && Number.isInteger(extras.dark) && extras.dark > 0) {
    parts.push(`dark="${extras.dark}"`);
    if (extras.darkLabel) parts.push(`darkLabel="${serializeSkillCheckAttribute(extras.darkLabel)}"`);
    if (extras.darkHighest) parts.push(`darkHighest="true"`);
  }
  if (extras.for) parts.push(`for="${serializeSkillCheckAttribute(extras.for)}"`);
  for (const key of ["buy", "stakes", "bought", "marked"] as const) {
    const said = extras[key] && fromSaid(extras[key]);
    if (said) parts.push(`${key}="${said}"`);
  }
  if (extras.duality) parts.push(`duality="${serializeSkillCheckAttribute(extras.duality)}"`);
  if (extras.hunger != null && Number.isInteger(extras.hunger) && extras.hunger > 0) {
    parts.push(`hunger="${extras.hunger}"`);
    if (extras.hungerLabel) parts.push(`hungerLabel="${serializeSkillCheckAttribute(extras.hungerLabel)}"`);
    if (extras.messy) parts.push(`messy="true"`);
    if (extras.bestial) parts.push(`bestial="true"`);
  }
  if (extras.gear != null && Number.isInteger(extras.gear) && extras.gear > 0) parts.push(`gear="${extras.gear}"`);
  if (extras.push) parts.push(`push="true"`);
  if (extras.groups?.length) {
    // A label may not hold the separators the reader splits on.
    const groupLabel = (text: string) => serializeSkillCheckAttribute(text.replace(/[:|[\]]/g, " "));
    parts.push(
      `groups="${extras.groups
        .map((group) => `${groupLabel(group.label)}:${group.dice}${group.banes !== undefined ? `:${group.banes}` : ""}`)
        .join("|")}"`,
    );
  }
  if (extras.pushed != null && Number.isInteger(extras.pushed) && extras.pushed >= 0)
    parts.push(`pushed="${extras.pushed}"`);
  if (extras.plot) parts.push(`plot="true"`);
  if (extras.plotFace != null && Number.isInteger(extras.plotFace) && extras.plotFace > 0) {
    parts.push(`plotFace="${extras.plotFace}"`);
    if (extras.plotSymbol) parts.push(`plotSymbol="${extras.plotSymbol}"`);
    if (extras.plotBonus) parts.push(`plotBonus="${extras.plotBonus}"`);
    if (extras.plotLabel) parts.push(`plotLabel="${serializeSkillCheckAttribute(extras.plotLabel)}"`);
  }
  if (extras.shift != null && Number.isInteger(extras.shift) && extras.shift !== 0) {
    parts.push(`shift="${extras.shift > 0 ? "+" : ""}${extras.shift}"`);
  }
  return parts.length > 0 ? ` ${parts.join(" ")}` : "";
}

export function serializeSparseSkillCheckTag(
  request: {
    skill: string;
    /** Absent on an ask that named its difficulty with `difficulty=` instead; see the extras. */
    dc?: number;
    advantage?: boolean;
    disadvantage?: boolean;
    preRolledD20?: number;
    declaredDice?: string;
    declaredResolution?: string;
  },
  extras?: SkillCheckTagExtras,
): string {
  const parts = [`[skill_check: skill="${serializeSkillCheckAttribute(request.skill)}"`];
  if (request.dc != null && Number.isFinite(request.dc)) parts.push(`dc="${request.dc}"`);
  if (request.preRolledD20 != null) parts.push(`rolls="${request.preRolledD20}"`);
  if (request.advantage && !request.disadvantage) parts.push(`mode="advantage"`);
  else if (request.disadvantage && !request.advantage) parts.push(`mode="disadvantage"`);
  if (request.declaredDice) parts.push(`dice="${serializeSkillCheckAttribute(request.declaredDice)}"`);
  if (request.declaredResolution)
    parts.push(`resolution="${serializeSkillCheckAttribute(request.declaredResolution)}"`);
  return `${parts.join(" ")}${serializeSkillCheckExtras(extras)}]`;
}

export function serializeResolvedSkillCheckTag(result: SkillCheckResult, extras?: SkillCheckTagExtras): string {
  // A result that carries its own `who` or per-die threshold writes them without the caller
  // repeating itself. An explicit extra still wins: a caller that passes one is the path that
  // measured it, and the legacy pool path has always passed its own.
  const merged: SkillCheckTagExtras = {
    ...(result.threshold != null ? { threshold: result.threshold } : {}),
    ...(result.who ? { who: result.who } : {}),
    ...(result.withAbility ? { with: result.withAbility } : {}),
    ...(result.purpose ? { for: result.purpose } : {}),
    ...(result.bonusDice ? { bonus: result.bonusDice } : {}),
    ...(result.spent ? { spend: `${result.spent.pool}:${result.spent.amount}` } : {}),
    ...(result.autoSuccesses ? { auto: result.autoSuccesses } : {}),
    ...(result.used ? { use: result.used } : {}),
    ...(result.bought ? { bought: result.bought } : {}),
    ...(result.marked ? { marked: result.marked } : {}),
    ...(result.rerolled ? { rerolled: result.rerolled } : {}),
    ...(result.penalty != null ? { penalty: result.penalty } : {}),
    ...(result.explodeFrom != null ? { explode: result.explodeFrom } : {}),
    ...(result.doubleFrom != null ? { double: result.doubleFrom } : {}),
    ...(result.complication ? { complication: true } : {}),
    ...(result.adjust ? { adjust: result.adjust } : {}),
    ...(result.reroll ? { reroll: result.reroll } : {}),
    ...(result.effects ? { effects: result.effects } : {}),
    ...(result.from?.length ? { from: result.from } : {}),
    ...(result.automatic ? { automatic: true } : {}),
    ...(result.outcome ? { outcome: result.outcome } : {}),
    ...(result.faces?.length ? { faces: result.faces } : {}),
    ...(result.unmodified !== undefined ? { unmodified: result.unmodified } : {}),
    ...(result.compare ? { compare: result.compare } : {}),
    ...(result.exact ? { exact: result.exact, ...(result.exactLabel ? { exactLabel: result.exactLabel } : {}) } : {}),
    ...(result.symbols
      ? {
          symbols: result.symbols,
          setback: result.setback,
          upgradeOwn: result.upgradeOwn,
          thrown: result.thrown,
          symbolLabels: result.symbolLabels,
          symbolFaces: result.symbolFaces,
          criticalSuccess: result.criticalSuccess,
          criticalFailure: result.criticalFailure,
        }
      : {}),
    ...(result.against ? { against: result.against } : {}),
    ...(result.tens ? { tens: result.tens } : {}),
    ...(result.damage ? { damage: result.damage } : {}),
    ...(result.dcLabel ? { dcLabel: result.dcLabel } : {}),
    ...(result.highest ? { highest: result.highest, ...(result.zeroDice ? { zeroDice: true } : {}) } : {}),
    ...(result.darkOutcome ? { darkOutcome: result.darkOutcome } : {}),
    ...(result.duality ? { duality: result.duality } : {}),
    ...(result.plotFace
      ? {
          plotFace: result.plotFace,
          ...(result.plotSymbol ? { plotSymbol: result.plotSymbol } : {}),
          ...(result.plotBonus ? { plotBonus: result.plotBonus } : {}),
          ...(result.plotLabel ? { plotLabel: result.plotLabel } : {}),
        }
      : {}),
    ...(result.shift ? { shift: result.shift } : {}),
    ...(result.hunger
      ? {
          hunger: result.hunger,
          ...(result.hungerLabel ? { hungerLabel: result.hungerLabel } : {}),
          ...(result.messy ? { messy: true } : {}),
          ...(result.bestial ? { bestial: true } : {}),
        }
      : {}),
    ...(result.groups?.length ? { groups: result.groups } : {}),
    ...(result.pushed !== undefined ? { pushed: result.pushed } : {}),
    ...(result.dark
      ? {
          dark: result.dark,
          ...(result.darkLabel ? { darkLabel: result.darkLabel } : {}),
          ...(result.darkHighest ? { darkHighest: true } : {}),
        }
      : {}),
    // An extra a caller left undefined is absent, not an instruction to erase what the result says.
    ...Object.fromEntries(Object.entries(extras ?? {}).filter(([, value]) => value !== undefined)),
  };
  return `${[
    `[skill_check: skill="${serializeSkillCheckAttribute(result.skill)}"`,
    `dc="${result.dc}"`,
    `rolls="${result.rolls.join("|")}"`,
    `used="${result.usedRoll}"`,
    `modifier="${result.modifier}"`,
    `total="${result.total}"`,
    `result="${getSkillCheckOutcomeKey(result)}"`,
    `mode="${result.rollMode}"`,
    `resolution="${result.resolution}"`,
    `dice="${serializeSkillCheckAttribute(result.dice ?? "1d20")}"`,
  ].join(" ")}${serializeSkillCheckExtras(merged)}]`;
}
