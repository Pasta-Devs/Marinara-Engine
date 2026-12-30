// Choose Your Action's own words on screen
//
// A fight arrives in plain English: its rules' words, which a ruleset's own translation swaps, and the Engine's own for
// what every MRPG fight has (Dodge, Bribe, "Not enough coin."). Those are swapped here, by their English. Names, and what
// the story or the model wrote, stay as they are.
import { useTranslation } from "react-i18next";
import { useRulesetText, type RulesetText } from "./ruleset-text";

const WORDS: Readonly<Record<string, string>> = {
  Strike: "game.cya.own.strike",
  Defend: "game.cya.own.defend",
  "Half damage until your next turn, some stamina back.": "game.cya.own.defendText",
  "Fall back": "game.cya.own.fallBack",
  "To the back row.": "game.cya.own.fallBackText",
  "Step up": "game.cya.own.stepUp",
  "To the front row.": "game.cya.own.stepUpText",
  "Read the foe": "game.cya.own.read",
  "A perception check to find a weak spot.": "game.cya.own.readText",
  Flee: "game.cya.own.flee",
  "The whole party leaves the fight. No rewards.": "game.cya.own.fleeText",
  "Demand surrender": "game.cya.own.demand",
  "An intimidation check: on a success they test their nerve at once, at -2.": "game.cya.own.demandText",
  Bribe: "game.cya.own.bribe",
  "A persuasion check: they take the coin and go, for half XP and no loot.": "game.cya.own.bribeText",
  Parley: "game.cya.own.parley",
  "Persuasion or insight: both sides lower their weapons and the Game Master tells the talk.":
    "game.cya.own.parleyText",
  "Back away": "game.cya.own.backAway",
  "An animal handling check: the party leaves it its ground.": "game.cya.own.backAwayText",
  Dodge: "game.cya.own.dodge",
  Brace: "game.cya.own.brace",
  "Keep my stance": "game.cya.own.keepStance",
  "Spare them": "game.cya.own.spare",
  "They hand over what they carry and go. Full XP and loot.": "game.cya.own.spareText",
  "Finish them": "game.cya.own.finish",
  "They die where they stand. The same XP and loot.": "game.cya.own.finishText",
  "Bring it down on a foe.": "game.cya.own.dropText",
  "Hide: much harder to hit until you act.": "game.cya.own.darkText",
  "Too many bystanders for that here.": "game.cya.own.offCrowd",
  "Nobody to aim it at.": "game.cya.own.offNobody",
  "Only while it readies a blow.": "game.cya.own.offCharging",
  "No rations to throw.": "game.cya.own.offRations",
  "Needs fire to hand.": "game.cya.own.offFire",
  "Only from the front row.": "game.cya.own.offFront",
  "Not while they are mostly unhurt.": "game.cya.own.offUnhurt",
  "Not enough coin.": "game.cya.own.offCoin",
  "Nobody here will talk.": "game.cya.own.offTalk",
  "Not enough stamina.": "game.cya.own.offStamina",
  "Nobody is down.": "game.cya.own.offDown",
  "Nobody needs it now.": "game.cya.own.offNeed",
  "Front row": "game.cya.own.frontRow",
  "Back row": "game.cya.own.backRow",
  Dodging: "game.cya.own.markDodging",
  Bracing: "game.cya.own.markBracing",
  Covered: "game.cya.own.markCovered",
  "Readying a blow": "game.cya.own.markReadying",
  Defending: "game.cya.own.markDefending",
  "-15 to hit": "game.cya.own.aim",
  "Cures every status.": "game.cya.own.cureAllText",
  HP: "game.cya.own.hp",
  MP: "game.cya.own.mp",
  Stamina: "game.cya.own.stamina",
};
/** The same with one number, or one name, in them. */
const WITH: ReadonlyArray<[RegExp, string]> = [
  [/^\+(\d+) evasion (?:until your next turn|against this blow)\.$/u, "game.cya.own.dodgeText"],
  [
    /^Take (\d+)% less (?:until your next turn|against this blow), but every attack lands\.$/u,
    "game.cya.own.braceText",
  ],
  [
    /^Burns the foes' front row, and that side for (\d+) rounds\. The fire can spread to yours\.$/u,
    "game.cya.own.fireText",
  ],
  [/^Drives a foe in: soaked and weak to lightning for (\d+) turns\.$/u, "game.cya.own.waterText"],
  [/^Hold it: foes have to come through you for (\d+) turns\.$/u, "game.cya.own.chokeText"],
  [/^-(\d+) to ranged attacks on you until your next turn\.$/u, "game.cya.own.coverText"],
  [/^(\d+) stamina$/u, "game.cya.own.staminaCost"],
  [/^(\d+) MP$/u, "game.cya.own.mpCost"],
  [/^(\d+) left$/u, "game.cya.own.left"],
  [/^you have (\d+) coin$/u, "game.cya.own.coinCost"],
  [/^Heals (\d+)% of their HP\.$/u, "game.cya.own.healText"],
  [/^Heals everybody for (\d+)% of their HP\.$/u, "game.cya.own.healAllText"],
  [/^Gives back (\d+)% of their MP\.$/u, "game.cya.own.mpText"],
  [/^Gives back (\d+)% of their stamina\.$/u, "game.cya.own.staminaText"],
  [/^Brings somebody who is down back at (\d+)% of their HP\.$/u, "game.cya.own.reviveText"],
  [/^A shield worth (\d+)% of their HP\.$/u, "game.cya.own.shieldText"],
  [/^Aim at: (.+)$/u, "game.cya.own.aimAt"],
];

/** A fight's words in the player's language: the ruleset's translation first, then the Engine's own. */
export function useCyaText(): RulesetText {
  const ruleset = useRulesetText();
  const { t } = useTranslation();
  return (english) => {
    const theirs = ruleset(english);
    if (theirs !== english) return theirs;
    if (Object.hasOwn(WORDS, english)) return t(WORDS[english]!);
    for (const [pattern, key] of WITH) {
      const n = pattern.exec(english)?.[1];
      if (n !== undefined) return t(key, { n });
    }
    return english;
  };
}
