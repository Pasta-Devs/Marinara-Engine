// How a fight's opponents and party were built, said in words (the fight's
// English-only lines are translated). Each line the Engine writes into a fight's adjustments is one
// of these templates, filled in. The server keeps writing the English, which the Game Master reads;
// a screen reads a line back into its template and values and shows the template's translation
// (`game.combat.ruleset.note.<key>`), the values as they were. A line that matches none is shown as
// written.
//
// A template here and the sentence its code writes are the same words: change one, change the other
// (game-ruleset-fight-notes.regression.ts holds each to en.json's copy).

export const RULESET_FIGHT_NOTES = {
  // The party
  standsIn: "{{name}} fights as {{standIn}}, the player's character.",
  noSheet: "{{name}} has no ruleset sheet and sits out the fight.",
  deadOut: "{{name}} is dead and sits out the fight.",
  deadLead: "{{name}} is dead, so the player controls {{standIn}} until {{name}} is revived.",
  leadAway: "{{name}} is not in this fight, so the player controls {{standIn}}.",
  partyJoined: "{{name}} was missing from the fight's party and has been added.",
  partyLeft: "{{name}} has left the party and sits out the fight.",
  partySitsOut: "{{name}} doesn't take part in fights and sits this one out.",
  noRoom: "There's no room to place the party away from the opponents, so the fight starts where everyone stands.",
  // The encounter budget
  budgetDown:
    "{{name}} was brought down from {{from}} to {{to}}: the fight was worth more than this party's {{step}} budget.",
  budgetUp:
    "{{name}} was raised from {{from}} to {{to}}: the fight was worth too little for this party's {{step}} budget.",
  budgetOver:
    "This fight is worth {{worth}}, more than this party's {{step}} budget of {{budget}}, and nothing more can be scaled down.",
  budgetWithin: "This fight is worth {{worth}}, within this party's {{step}} budget of {{budget}}.",
  budgetUntiered: "{{name}} had no tier, so it was built at {{tier}}, the tier this party's {{step}} budget allows.",
  beginsHurt: "{{name}} starts the fight hurt, with {{value}} of {{max}} health, as in the story.",
  standIns:
    "{{creature}} is far too strong for this party (worth {{worth}}, against its {{step}} budget of {{budget}}), so weaker creatures of its kind appear instead: {{foes}}. {{name}} stays out of this fight so the story can use it later.",
  // An opponent
  byName: 'No bestiary contains "{{creature}}", so {{name}} was looked up by name.',
  noBestiary: 'No bestiary in this ruleset contains "{{creature}}".',
  givenSheet: "{{name}} was given a sheet for {{entries}}.",
  givenSheetAt: "{{name}} was given a sheet for {{entries}}, at {{tier}}.",
  points: "{{name}} may spend {{points}} points between turns on {{actions}}.",
  pointsUnpriced: "{{name}} was given {{points}} points but nothing to spend them on, so it has no legendary actions.",
  unpricedBorrowed: "{{name}} had nothing to spend its points on, so it uses the {{creature}}'s legendary actions.",
  unpricedOwn: "{{name}} had nothing to spend its points on, so it uses them to buy its own actions.",
  pointsCapped:
    "{{name}} can have at most {{points}} legendary points at {{tier}}, like this ruleset's other creatures of that tier, so it got {{points}} instead of {{asked}}.",
  pointsNone: "{{name}} has no legendary actions at {{tier}}, because no creature this low in this ruleset has any.",
  notBuyable: 'this ruleset has nothing called "{{action}}" to buy with its points.',
  unreadable: "The proposed stat block for {{name}} could not be read, so its tier was used.",
  tierUnknown: 'The tier "{{tier}}" is not on this ruleset\'s scale, so {{used}} was used.',
  builtFrom: "{{name}} was built from the numbers of {{tier}}.",
  metBefore: "{{name}} is the same creature the party met before.",
  writtenWeapons:
    "{{name}} was described with {{weapons}}, which the bestiary's {{creature}} doesn't have, so it was built at {{tier}} instead.",
  statedType: "{{name}} was described as {{type}}, so it fights as one, using the {{creature}}'s stats.",
  // Said of one opponent, after its name
  noEntry: 'this ruleset has no entry called "{{entry}}", so it was not given.',
  ownSpell: '"{{action}}" is this ruleset\'s own, so it may be cast once this fight.',
  noReaction: 'this ruleset has no reaction called "{{action}}".',
  noItem: 'the ruleset has no item called "{{item}}", so it was not given.',
  sheetSays: "its sheet already sets its {{keys}}, so the extra numbers given were not used.",
  writtenArea:
    '"{{action}}" was described as a breath or area attack, so it hits an area, allows a save, and recharges.',
  // An invented stat block held to its tier
  spellListDropped: "Spellcasting had a spell list the threat scale can't account for, so it was dropped.",
  healingDropped: '"{{action}}" had healing or targets the threat scale can\'t account for, so they were dropped.',
  noScale: "This ruleset declares no threat scale, so the opponent was used as proposed.",
  tierUnknownInstead: 'The tier "{{tier}}" is not on this ruleset\'s scale, so {{used}} was used instead.',
  damageTypesDropped: "{{count}} damage type this ruleset does not have was dropped from {{key}}.",
  immunityDropped: "A condition this ruleset does not have was dropped from the immunities.",
  auraDropped: "Conditions that last the whole fight were dropped because the threat scale can't account for an aura.",
  heldDropped: "A held item without a tag this ruleset knows was dropped.",
  senseDropped: "A sense this ruleset does not have was dropped.",
  trackDropped: "A track this ruleset does not have was dropped.",
  saveDropped: "A save this ruleset does not have was dropped.",
  contestDropped: 'The contest check "{{check}}" is not one this ruleset has, so it was dropped.',
  capped: "Its {{stat}} is now {{to}} instead of {{from}}.",
  soakDropped: "An opponent created for a single fight can't have soak, so its soak was dropped.",
  hardnessDropped: "An opponent created for a single fight can't have hardness, so its hardness was dropped.",
  untyped: 'The damage type "{{type}}" is not one this ruleset has, so "{{action}}" deals untyped damage.',
  abilityDropped: "An ability this ruleset does not have was dropped.",
  healthPulled: "Health {{from}} was adjusted to fit {{tier}}'s range of {{low}} to {{high}}, and is now {{to}}.",
  defenseLowered: "Defense {{from}} was lowered to {{to}}.",
  actionsKept: "Only the first {{kept}} of {{count}} actions were kept.",
  budgetOnlyCondition: '"{{action}}" used a resource that only a condition provides, so it uses {{budget}} instead.',
  budgetUnknown: '"{{action}}" used a resource this ruleset doesn\'t have, so it uses {{budget}} instead.',
  toHitLowered: '"{{action}}" now hits at {{to}} instead of {{from}}.',
  clausesDropped: '"{{action}}" carried more than {{count}} damage clauses, so the rest were dropped.',
  clauseUntyped:
    'The damage type "{{type}}" is not one this ruleset has, so a clause of "{{action}}" deals untyped damage.',
  clauseSaveUnknown: 'A part of "{{action}}" asked for a save this ruleset doesn\'t have, so it always takes effect.',
  clauseSaveLowered: 'The save against a clause of "{{action}}" was lowered to {{to}}.',
  saveUnknown: '"{{action}}" asked for a save this ruleset doesn\'t have, so it always takes effect.',
  saveLowered: 'The save against "{{action}}" was lowered to {{to}}.',
  conditionUnknown: '"{{action}}" applied a condition this ruleset does not have, so it was dropped.',
  conditionNoSave: '"{{action}}" applied {{condition}} until a save that nobody could roll, so it was dropped.',
  conditionClock: "The save that ends {{condition}} was dropped, so it lasts for a set time instead.",
  namesNothing: '"{{action}}" refers to nothing left in this stat block, so it was dropped.',
  partLost: '"{{action}}" lost a part that isn\'t in this stat block.',
  sequenceStrike: "Creatures of this tier don't attack that often, so one attack was removed from the sequence.",
  damageScaled:
    "The damage was scaled down until its best round averages {{average}}, within {{tier}}'s range of {{low}} to {{high}}.",
  damageScaledBlock:
    "The damage was scaled down as far as this stat block allows, but its best round still averages {{average}}, above {{tier}}'s maximum of {{high}}.",
  damageScaledFar:
    "The damage was scaled down as far as possible, but its best round still averages {{average}}, above {{tier}}'s maximum of {{high}}.",
  paymentScaled: "The extra effect from paying more was scaled down to fit the tier.",
  // An invented sheet held to its tier
  valueSet: "{{field}} {{from}} was set to {{to}}.",
  tierNotOffered: '"{{choice}}" is not offered for {{field}}, so it was left at the ruleset\'s default.',
  bonusSet: "The bonus on {{field}} was set to {{to}}.",
  fieldDefault: "{{field}} can't be set to {{value}}, so it was left at the ruleset's default.",
  setAsOne: "{{names}} set as {{entry}} sets it.",
  setAsMany: "{{names}} set as {{entry}} sets them.",
  listsFull: 'The lists for "{{entry}}" were full, so it was left off the sheet.',
  rowsKept: "Only the first {{count}} rows of {{list}} were kept.",
  notOnSheetOne: "{{names}} isn't on this ruleset's sheet, so it was dropped.",
  notOnSheetMany: "{{names}} aren't on this ruleset's sheet, so they were dropped.",
  noCatalogOne: "{{names}} isn't in any catalog of this ruleset, so it has no effect in a fight.",
  noCatalogMany: "{{names}} aren't in any catalog of this ruleset, so they have no effect in a fight.",
  notInventedMany: "{{names}} aren't available to made-up opponents in this ruleset, so they were dropped.",
  notInventedOne: "{{names}} isn't available to made-up opponents in this ruleset, so it was dropped.",
  notOpenOne: "{{names}} isn't available to a sheet with {{reason}} in this ruleset, so it was dropped.",
  notOpenMany: "{{names}} aren't available to a sheet with {{reason}} in this ruleset, so they were dropped.",
  poolsMade: "Added {{field}} {{value}} so its spells have pools to pay from.",
  poolsSet: "{{field}} was set to {{value}} so its spells have pools to pay from.",
  unpayableOne: "{{names}} costs more than this sheet can pay for, so it was dropped.",
  unpayableMany: "{{names}} cost more than this sheet can pay for, so they were dropped.",
  casterKeeps: "Removed {{names}}: a made-up caster keeps only {{count}} of the abilities it pays for from its pools.",
  casterSpellDamage:
    "Removed {{names}}: it deals more damage alone than a {{tier}} creature deals in a round ({{high}} at most).",
  legendaryDropped:
    "Removed {{names}} from its legendary actions: together with its own turn, it would deal more damage in a round than {{tier}}'s maximum of {{high}}.",
  legendaryScaled:
    "{{names}}, a legendary action, was scaled down so its turn and its legendary actions together stay within {{tier}}'s maximum of {{high}}.",
  scoreSet: "{{ability}} was set to {{to}} because no scores were given.",
  healthAsWritten:
    "Health {{from}} is outside {{tier}}'s range of {{low}} to {{high}}, and it doesn't come from a single sheet field, so it was left as written.",
  healthGiven: "Health {{from}} was set to the Game Master's {{to}} through its {{field}}.",
  healthGivenReset:
    "Health {{from}} was set to the Game Master's {{to}} through its {{field}} with its {{reset}} set back to the ruleset's default.",
  healthInto:
    "Health {{from}} was adjusted to fit {{tier}}'s range of {{low}} to {{high}} through its {{field}}, and is now {{to}}.",
  healthIntoReset:
    "Health {{from}} was adjusted to fit {{tier}}'s range of {{low}} to {{high}} through its {{field}} with its {{reset}} set back to the ruleset's default, and is now {{to}}.",
  healthToward:
    "Health {{from}} was moved toward {{tier}}'s range of {{low}} to {{high}} as far as its {{field}} allows, and is now {{to}}.",
  // What stands before a fight (a spell cast ahead of it)
  standsNoEntry: '{{name}} has no entry called "{{entry}}", so nothing stands for it.',
  standsNoMode: '{{name}}\'s {{action}} has no "{{mode}}", so it is skipped.',
  standsNotStored: '{{name}}\'s {{action}} cannot be stored in "{{into}}", so nothing is stored.',
  standsUnpaidStored: "{{name}} has nothing left to pay for {{action}} with, so it is not stored.",
  standsCannotName: '{{name}}\'s {{action}} cannot name "{{kind}}", so it is not done.',
  standsNoWay: "{{name}}'s {{action}} can be done several ways ({{ways}}) and none was chosen, so it is skipped.",
  standsNobody: "{{name}}'s {{action}} has no valid target, so it is skipped.",
  standsUnpaid: "{{name}} has nothing left to pay for {{action}}, so it is skipped.",
  standsEverybody: "{{name}}'s {{action}} can't be limited to \"{{kind}}\", so it affects everyone.",
  standsOwnEffect: '{{name}}\'s {{action}} cannot hold "{{stores}}", so it stands with its own effect.',
  standsOwnShape: "{{name}}'s {{action}} changes their own shape, which only their sheet can track, so it is skipped.",
  standsCannotHold: '{{name}}\'s {{action}} cannot hold "{{stores}}", so nothing stands for it.',
  standsUnpaidStand: "{{name}} has nothing left to pay for {{action}} with, so it does not stand.",
  standsNotAgainst: "{{name}}'s {{action}} can't be used against \"{{against}}\", so that part is skipped.",
  standsNoType: "{{name}}'s {{action}} was given no damage type, so it deals {{type}}.",
  standsKeepsIn: '{{name}}\'s {{action}} does not keep "{{kept}}" out, so it cannot leave it out.',
  standsInsideNothing: '{{name}}\'s {{action}} does nothing inside it, so "{{tag}}" changes nothing.',
} as const;

export type RulesetFightNoteKey = keyof typeof RULESET_FIGHT_NOTES;

/** A line read back into its template: the template's key and the values it was filled with. A line
 *  said of one opponent ("Goblin: ...") carries whom it is said of in `of`. */
export interface RulesetFightNote {
  key: RulesetFightNoteKey;
  params: Record<string, string>;
  of?: string;
}

/** A template filled in: the line the server writes. */
export function rulesetFightNote(key: RulesetFightNoteKey, params: Record<string, string | number> = {}): string {
  return RULESET_FIGHT_NOTES[key].replace(/\{\{(\w+)\}\}/g, (whole, name: string) =>
    params[name] === undefined ? whole : String(params[name]),
  );
}

let matchers: Array<{ key: RulesetFightNoteKey; pattern: RegExp; names: string[] }> | null = null;

function noteMatchers() {
  if (matchers) return matchers;
  matchers = (Object.keys(RULESET_FIGHT_NOTES) as RulesetFightNoteKey[]).map((key) => {
    const names: string[] = [];
    const source = RULESET_FIGHT_NOTES[key]
      .split(/(\{\{\w+\}\})/)
      .map((part) => {
        const named = /^\{\{(\w+)\}\}$/.exec(part);
        if (!named) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        // A value named twice is the same value both times.
        const at = names.indexOf(named[1]!);
        if (at >= 0) return `\\${at + 1}`;
        names.push(named[1]!);
        // As much as it can take: "Hit points 28 was set to 30" is the field "Hit points" from 28.
        return "(.+)";
      })
      .join("");
    return { key, pattern: new RegExp(`^${source}$`, "s"), names };
  });
  // The one with the most words of its own first: "given a sheet for X, at Y" before "given a sheet
  // for X", which would read the tier as part of the entries.
  const fixed = (key: RulesetFightNoteKey) => RULESET_FIGHT_NOTES[key].replace(/\{\{\w+\}\}/g, "").length;
  matchers.sort((left, right) => fixed(right.key) - fixed(left.key));
  return matchers;
}

function readWhole(line: string): RulesetFightNote | null {
  for (const { key, pattern, names } of noteMatchers()) {
    const found = pattern.exec(line);
    if (found) return { key, params: Object.fromEntries(names.map((name, index) => [name, found[index + 1]!])) };
  }
  return null;
}

/** A fight's adjustment line read back into its template, or null for one that is none of them. */
export function readRulesetFightNote(line: string): RulesetFightNote | null {
  const whole = readWhole(line);
  if (whole) return whole;
  // Said of one opponent: its name, then the line.
  const at = line.indexOf(": ");
  if (at <= 0) return null;
  const said = readWhole(line.slice(at + 2));
  return said ? { ...said, of: line.slice(0, at) } : null;
}
