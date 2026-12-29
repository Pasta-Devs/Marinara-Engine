# Game Mode: Fights on a Ruleset

Some rulesets, such as 5e (SRD 5.1), resolve a whole battle by their own rules instead of only supplying numbers to Marinara's own combat. This guide shows what such a fight looks like and how to take your turn. For games on Marinara's own rules, see [Game Mode: Combat](combat.md). To choose a ruleset, see [Playing with a Ruleset](rulesets.md).

You do not start these fights. The Game Master (GM) starts one when the story calls for it, as in any game. Marinara builds it from the party's sheets and the ruleset's creatures, or from opponents the GM describes in the ruleset's terms.

> **Note:** With **Combat Preference** on **Narrated**, no ruleset fight starts. The GM narrates the fight in the story instead, and Marinara rolls the attacks from the character sheets. See [Narrated battles](combat.md#narrated-battles).

## The battle screen

The screen is the ruleset's own:

- **The menu** lists your character's attacks and abilities. Each entry shows what it spends from the ruleset's action economy (what you can do each turn) and pools (stores such as spell slots).
- **The panel below** (beside the board on a battlefield, or the **Actions** and **Turn order** tabs on a phone there) shows the turn order, the round, everyone's conditions by the ruleset's names and what is left of each budget.
- **The log** prints the real arithmetic, for example "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit."

Marinara saves every action to the character sheet as soon as it happens. You lose nothing if you close the tab mid-fight, and after the fight the GM is told that the numbers are final.

To check an action without using it, hover over it or press <kbd>Tab</kbd> to focus it. On a phone, tap **Inspect action** beside it. The details show the description and possible effects that the ruleset provides. Press <kbd>Esc</kbd> or tap outside to close the details.

## Take your turn

1. Read the log and the panel for the round, the order and your budgets.
2. Choose an attack or ability from the menu.
3. If it needs a target, pick one in the list. On a battlefield you can also click one on the board.
4. Read the log line to see what happened.
5. When you have nothing left to do, or you want to skip your turn, choose **End turn**.

If you cannot act, an action may be missing from the menu on purpose. Check these:

- The action costs more than you have left. Look at the budgets (what is left of each pool and action) in the panel.
- The action goes past a per-turn limit on a resource. The menu offers it again on your next turn.
- The action is a way to break free, which the menu shows only while something holds you.
- The action needs a target and nobody is in reach. The menu says **Nobody is in reach. Move closer.** See [On a battlefield](#on-a-battlefield).

The menu groups its choices under these headings, when the ruleset has them:

| Group                                 | What it contains                                                      |
| ------------------------------------- | --------------------------------------------------------------------- |
| **Attacks**, **Abilities**, **Items** | Your attacks, abilities and items.                                    |
| **Standard actions**                  | The ruleset's common actions.                                         |
| **Stat block actions**                | Actions a creature's stat block lists.                                |
| **Contests**                          | Grabs, shoves and breaking free (see [Contests](#contests)).          |
| **Movement**                          | Walking on a battlefield (see [On a battlefield](#on-a-battlefield)). |
| **Spend symbols**                     | What leftover symbols buy, in a symbol-dice ruleset.                  |
| **Reload**, **Switches**              | Reloading, and switches the ruleset defines.                          |
| **End of turn**                       | Ending your turn.                                                     |

## What a turn can hold

The ruleset decides what you can do in one turn.

- One attack can deal more than one damage type. Each type is rolled, resisted and saved against separately, but it still counts as one attack.
- Spending one action can give you several strikes. While you have strikes left, the menu offers them at no cost and shows how many remain. Between strikes you can use something else or walk.
- An ability can cost nothing, give a second action for this turn only, or let you dash, disengage or hide with a smaller part of your turn.
- Something your character always does, such as extra damage on your first successful hit of a turn, applies automatically, and the log says so.

## Conditions

A condition is a lasting effect on a fighter. Depending on the ruleset, it can make your saving throws (rolls to resist an effect) harder or easier, halve all damage, or stop you from attacking or moving closer to whoever applied the condition. Some conditions end when that fighter goes down. A condition can also change a number: add to your defense, add or remove dice on your attacks, saving throws and contests, or slow you down. The log shows each condition beside the roll it changed, and the success chances in the menu include it. Some conditions last until the start of your next turn, or only until the next attack or save they apply to. A ruleset can also count something such as exhaustion on a track on your sheet. Each level adds a further penalty for as long as it lasts.

## When a character goes down

Some rulesets count dying as one number that rises and falls, instead of counting separate successes and failures. The status card shows the counter's label and a row of pips, one for each step to death, filled up to the character's current value. In the turn order, the character's row shows the value too, and the pips appear when you open the row. A screen reader says "Dying 2 of 4", and the log uses the same wording. The names are the ruleset's own, and so are the labels for a character who has been hurt before (wounded) and one who is doomed. Each of these values shows only while it is above 0.

- **Going down.** At 0 hit points a character starts dying at the number the ruleset sets, for example 1, or a higher one such as 2 after a critical hit. The wounded value is added to that number, so a character who was dying before starts closer to death the next time. Most rulesets also make the character unconscious and move their turn to just before the turn they dropped in. Under this rule, the size of a hit never kills by itself: a character dies when the counter reaches its limit.
- **The recovery check.** At the start of the dying character's turn, Marinara rolls a flat check against a number that rises with the counter. You do not roll it and you cannot skip it. Success lowers the counter and a critical success lowers it by 2. Failure raises it and a critical failure raises it by 2. A result is critical when it is 10 or more above or below the number. In addition, rolling the die's highest face makes the result one step better, and rolling its lowest face makes it one step worse. The log shows the roll, the number it had to meet and the change: "Mira's recovery check: 15 against 12, success. Dying 2 to 1."
- **Getting hurt while down.** Every hit raises the counter by what the ruleset says, and a critical hit may raise it more.
- **Reaching 0.** If the counter falls to 0 the character stops dying and wounded goes up by 1, but they stay down at 0 hit points and make no more checks. An ally can still heal them, and another hit makes them start dying again.
- **Being healed.** Healing above 0 hit points wakes the character, and they act on their next turn. If they were still dying, they stop dying and wounded goes up by 1, unless the ruleset says that kind of healing doesn't raise it. A character who was already stable keeps the wounded value they got when the counter reached 0.
- **Dying.** When the counter reaches the ruleset's limit, the character is dead. Doomed lowers that limit.
- **Cheating death.** A ruleset may let points such as hero points save a character. Marinara then spends all of the points automatically at the moment the character would die, without asking you first. The character stops dying and stays stable at 0 hit points, and wounded does not go up. The log says what was spent. With no points left, the character dies. Points do not help when doomed lowers the limit to the character's current value, or against an effect that kills instantly.
- **First aid.** A ruleset may offer a first aid action to someone next to a dying character. The number to beat is higher the closer the dying character is to death. On a success, the dying character becomes stable. A critical failure can bring them a step closer to death.
- **Nobody left standing.** The fight is lost when nobody in your party is standing, even if somebody is still dying. The fight continues only if a dying character regenerates health and that can bring them back up.

As in the rest of the fight, Marinara saves health, damage and the counters to the sheet as they change. The Game Master still handles whatever your ruleset leaves to them, such as removing wounded after treatment or a rest.

## Rulesets that throw a pool of dice

Some rulesets resolve checks by rolling a pool of dice and counting the ones that reach a target number. Their fights use dice pools in the same way.

- **Attacks.** An attack rolls your pool and needs a certain number of successes to hit, at least one. Every extra success adds a die to the damage. Damage is also rolled as dice.
- **Soak.** The target may soak some of the damage by the kind of harm. Soak is a defense that works in one of two ways: it rolls dice that each remove one point of damage, or it removes damage dice before the damage is rolled. The remaining damage is marked as wounds.
- **Penalties and conditions.** Your wound penalty removes dice from your pools, just as it does from your checks, and a condition adds or takes away dice. Saving throws and contests are pools too.
- **The log** says how many dice were rolled, what number they had to reach, how many successes they got and how much soak removed.
- **Initiative and limits.** Such a ruleset may roll initiative again each round, and may limit how much of a resource you spend in one turn.

Some pool rulesets keep one initiative number for the whole fight, and attacks change it. You choose how to make each attack: take some of your target's number for yourself instead of damaging them, or spend your own number as damage dice. A spending attack that hits resets your number. One that misses costs you as much as the ruleset says. A fighter whose number falls to the ruleset's crash line (a low limit the ruleset sets) has crashed and cannot spend until they recover. The order follows the numbers each round, and everyone's number is shown beside their health.

A ruleset that throws narrative symbol dice, such as a Genesys-style system, fights with them too. An attack throws your dice against the target's difficulty dice, symbols cancel as they do on a check, and the remaining symbols decide whether the attack hits. The ruleset says what leftover symbols buy, so the GM is never asked.

## Contests

A ruleset may let anyone in a fight start a contest: a roll against an opponent. You can grab someone, shove them over or push them back, or break free of a hold. In most contests both sides roll and add their own number, and the higher total wins. In others only you roll, against a fixed number or one taken from your opponent's own save or skill. The menu shows your chance to win before you choose.

- Winning a grab holds your opponent in place until they break free or you go down. Losing usually does nothing.
- In a ruleset with critical successes and failures, a contest can do more on a critical success. A critical failure can also cost you, for example by knocking you down.
- Breaking free is on the menu only while something holds you, and only against whoever holds you.
- A push moves the target only on a battlefield, and the target stops at walls and at anyone in the way.

## Answer someone else's move

Some abilities are reactions: you use them in response to another fighter's move instead of on your own turn. The fight pauses and the menu offers your reaction beside **Don't react** when:

- an opponent is about to use something,
- something is aimed at you,
- an attack has just hit you, or
- something has just hurt you,

and you have a reaction for that moment. After a hit, the log shows the attack roll and the defense it was rolled against, so you can see whether a reaction such as Shield would turn the hit into a miss. If you use the reaction, Marinara checks the same roll again and the log says whether the attack still hits.

Opponents can react too, for example with a parry. A counter can stop an opponent's ability before it happens, whoever it was aimed at, while the opponent is within the counter's reach. A ruleset may say that a counter works only against some kinds of ability, such as spells. The cost of the stopped ability is still spent, and nobody can react to a counter.

## On a battlefield

A ruleset may set the distance that one battlefield square covers, in feet, paces or its own unit. When it does, and your game's **Combat Preference** is **Tactical**, the fight is fought on a battlefield: the same generated boards, terrain and deployment as Marinara's own [Tactical battles](combat.md#tactical-battles-and-terrain). A ruleset with no distance, or a game set to **Turn-Based**, fights without positions, and anyone can target anyone.

On the battlefield, the ruleset's own numbers decide everything:

- How far you can walk in a turn comes from the ruleset's movement rule or the creature's speed.
- A weapon's melee reach and ranged distance come from its own rows.
- An ability's area becomes a real burst, cone or line, and a wall blocks a shot.
- Standing behind something adds what the ruleset says cover adds.
- Walking out of someone's reach lets them strike at you, if the ruleset has a cost for such a strike.
- Movement runs in eight directions at one square each, as tabletop grids do. It is not the four-direction model of Marinara's own Tactical battles.

Using the board:

1. Every square is its own button. Use the pointer or the arrow keys. Each square says what it is, who stands on it and what it costs to walk there.
2. Choose **Move**. The squares you can reach light up with their cost in the ruleset's unit. When you hover or focus a square, the route to it is drawn. An amber square means someone would strike at you on the way there, and their names appear under the board.
3. Choose something that needs a target. The legal targets light up, and you can click them on the board or in the list.
4. For an area ability, aim at a square. The squares you can aim at are highlighted, and the square under your pointer shows who the ability would hit, including allies.
5. Press <kbd>Esc</kbd> to cancel an unfinished choice and return keyboard focus to the menu.

You can spend movement before and after an action. The menu comes back with what is left, and the panel shows it as **Movement** in the ruleset's unit.

Some rulesets charge an action for walking. Your turn then starts with no movement, and each square says what it costs, such as "1 action". One **Move** can buy your full speed several times over, and the log says how many actions it spent. Distance you bought and did not use is lost when you do something else that costs one of those actions, so use the distance you bought before you strike, or walk last.

A ruleset can use more of the battlefield: cover in degrees up to three-quarter cover, higher ground that changes attacks and falls, creatures that fly, swim, climb or burrow, **Hide** and **Search** on the menu, and a pause that asks an opponent whether to strike when someone breaks away from them. Which of these a fight uses depends on the ruleset. A ruleset may also let a creature squeeze through a smaller space, ride a mount, or drag someone it holds. A flier crosses water and steps of any height, but not a wall.

## Related guides

- [Game Mode: Playing with a Ruleset](rulesets.md)
- [Game Mode: Combat](combat.md)
- [Game Mode: Dice and Skill Checks](dice-and-skill-checks.md)
- [Writing Game Mode Rulesets](../extending/writing-rulesets.md)
