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
/** The same with numbers or names in them, each by its group's name. */
const WITH: ReadonlyArray<[RegExp, string]> = [
  [/^\+(?<n>\d+) evasion until your next turn\.$/u, "game.cya.own.dodgeText"],
  [/^\+(?<n>\d+) evasion against this blow\.$/u, "game.cya.own.dodgeBlowText"],
  [/^Take (?<n>\d+)% less until your next turn, but every attack lands\.$/u, "game.cya.own.braceText"],
  [/^Take (?<n>\d+)% less against this blow, but every attack lands\.$/u, "game.cya.own.braceBlowText"],
  [
    /^Burns the foes' front row, and that side for (?<n>\d+) rounds\. The fire can spread to yours\.$/u,
    "game.cya.own.fireText",
  ],
  [/^Drives a foe in: soaked and weak to lightning for (?<n>\d+) turns\.$/u, "game.cya.own.waterText"],
  [/^Hold it: foes have to come through you for (?<n>\d+) turns\.$/u, "game.cya.own.chokeText"],
  [/^-(?<n>\d+) to ranged attacks on you until your next turn\.$/u, "game.cya.own.coverText"],
  [/^(?<n>\d+) stamina$/u, "game.cya.own.staminaCost"],
  [/^(?<n>\d+) MP$/u, "game.cya.own.mpCost"],
  [/^(?<n>\d+) left$/u, "game.cya.own.left"],
  [/^you have (?<n>\d+) coin$/u, "game.cya.own.coinCost"],
  [/^Heals (?<n>\d+)% of their HP\.$/u, "game.cya.own.healText"],
  [/^Heals everybody for (?<n>\d+)% of their HP\.$/u, "game.cya.own.healAllText"],
  [/^Gives back (?<n>\d+)% of their MP\.$/u, "game.cya.own.mpText"],
  [/^Gives back (?<n>\d+)% of their stamina\.$/u, "game.cya.own.staminaText"],
  [/^Brings somebody who is down back at (?<n>\d+)% of their HP\.$/u, "game.cya.own.reviveText"],
  [/^A shield worth (?<n>\d+)% of their HP\.$/u, "game.cya.own.shieldText"],
  [/^Takes off: (?<status>.+)\.$/u, "game.cya.own.cureText"],
  [/^Their weapon also strikes with (?<type>\S+) for 5 turns\.$/u, "game.cya.own.coatText"],
  [/^Throws (?<type>\S+) at every foe\.$/u, "game.cya.own.bombAllText"],
  [/^Throws (?<type>\S+) at one foe\.$/u, "game.cya.own.bombText"],
  [/^Deals (?<n>\d+)% more damage for (?<turns>\d+) turns\.$/u, "game.cya.own.mightText"],
  [/^Takes (?<n>\d+)% less damage for (?<turns>\d+) turns\.$/u, "game.cya.own.guardText"],
  [/^Hits (?<n>\d+)% more often for (?<turns>\d+) turns\.$/u, "game.cya.own.aimText"],
  [/^Aim at: (?<n>.+)$/u, "game.cya.own.aimAt"],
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
      const found = pattern.exec(english)?.groups;
      if (!found) continue;
      const { type, status } = found;
      return t(key, {
        ...found,
        ...(type ? { type: t(`game.combat.marinara.damageType.${type}`, { defaultValue: type }) } : {}),
        ...(status
          ? {
              status: status
                .split(", ")
                .map((one) => t(`game.combat.marinara.status.${one}`, { defaultValue: one }))
                .join(", "),
            }
          : {}),
      });
    }
    return english;
  };
}
