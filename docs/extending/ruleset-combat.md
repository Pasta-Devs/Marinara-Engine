# Ruleset Combat

Use this page to decide how your ruleset takes part in a fight: the `battle` block lets Marinara's combat use values from the character sheet, and the `combat` block resolves the whole fight by the ruleset's own rules, with its bestiary, board, reactions and contests. It is for ruleset authors. Before you start, read [Writing Game Mode Rulesets](writing-rulesets.md).

If your ruleset needs something the Engine can't do yet, [open an issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) on the Marinara Engine repository and say what your rules need.

Sections on this page:

- [Battles: lending the sheet to Marinara's combat](#battles-lending-the-sheet-to-marinaras-combat)
  - [What a battle reads from the sheet and writes back](#what-a-battle-reads-from-the-sheet-and-writes-back)
  - [How an entry becomes a skill](#how-an-entry-becomes-a-skill)
- [Combat: a fight your own rules resolve](#combat-a-fight-your-own-rules-resolve)
  - [What a fight does with your block on the server](#what-a-fight-does-with-your-block-on-the-server)
  - [On screen](#on-screen)
- [Every key](#every-key)
  - [Actions and conditions](#actions-and-conditions)
  - [Damage and numbers a condition changes](#damage-and-numbers-a-condition-changes)
  - [Levels that count as conditions](#levels-that-count-as-conditions)
  - [Contests, dying, damage and threat](#contests-dying-damage-and-threat)
  - [Keys explained elsewhere](#keys-explained-elsewhere)
- [Attacks and damage](#attacks-and-damage)
  - [What a fight reads from `mechanics`](#what-a-fight-reads-from-mechanics)
- [How rolls are resolved](#how-rolls-are-resolved)
  - [Four degrees of success](#four-degrees-of-success)
  - [A fight thrown in pools: `dice-pool`](#a-fight-thrown-in-pools-dice-pool)
  - [A fight thrown in symbol dice: `symbol-pool`](#a-fight-thrown-in-symbol-dice-symbol-pool)
- [Saves, conditions and dying](#saves-conditions-and-dying)
  - [Saves against conditions, damage or magic](#saves-against-conditions-damage-or-magic)
  - [Conditions with a value](#conditions-with-a-value)
  - [Dying as one counter](#dying-as-one-counter)
- [Turns, actions and contests](#turns-actions-and-contests)
  - [Later attacks and actions that cost more](#later-attacks-and-actions-that-cost-more)
  - [Contests: grabbing, shoving, breaking free](#contests-grabbing-shoving-breaking-free)
- [Creatures and opponents](#creatures-and-opponents)
  - [Creatures: a bestiary a fight reads](#creatures-a-bestiary-a-fight-reads)
- [Positions: a fight on a board](#positions-a-fight-on-a-board)
  - [Movement and walking that costs an action](#movement-and-walking-that-costs-an-action)
  - [Other ways of moving, and flying](#other-ways-of-moving-and-flying)
  - [Reach, range and areas](#reach-range-and-areas)
  - [Line of sight, cover and height](#line-of-sight-cover-and-height)
  - [Strikes at somebody walking away](#strikes-at-somebody-walking-away)
  - [What an opponent does with a board](#what-an-opponent-does-with-a-board)
- [Windows: holding the fight open](#windows-holding-the-fight-open)
  - [Saying which moment an entry waits for](#saying-which-moment-an-entry-waits-for)
  - [Answering one spell, or only some blows](#answering-one-spell-or-only-some-blows)
  - [Falls, allies, targets and turn starts](#falls-allies-targets-and-turn-starts)
- [Not yet](#not-yet)

## Battles: lending the sheet to Marinara's combat

By default, a battle does not read the character sheet. It creates its fighters the same way it always has, and a fight does not change the hit points on a character's sheet.

An optional `battle` block changes that. The fight reads numbers from the sheet and writes the outcome back to the sheet. **It does not make combat follow your rules.** Marinara still does the dice math and decides who hits whom and for how much damage. For this reason, the fight copies health as a share of the maximum and not as your own number: a character at half health on the sheet starts the fight with half of the health bar that Marinara created for them. A 9-point health pool from your sheet is never used directly in a fight where one hit does 12 damage.

```json
"battle": {
  "health": { "pool": "grit" },
  "energy": { "pool": "luck" },
  "skills": [{ "list": "knacks" }]
}
```

- `health`: required. The live pool that is the character's hit points in a fight. It must be one of the pools in `sheet.live.pools`, not a list whose rows are pools. A health track is written `{ "track": "harm" }`, as in the `combat` block.
- `energy`: optional. A live pool the fight may spend, which becomes the MP bar. It has to be a different pool from `health`, because a fight cannot spend hit points to pay for skills.
- `slots`: optional. Live pools that a fight spends one at a time, each with a `level` from 1 to 9: `[{ "pool": "slots_1", "level": 1 }]`. Levels and pools are each used once.
- `skills`: optional, up to eight. The sheet lists whose rows become the character's combat skills. Only rows that came from one of your catalogs count, and only when the catalog entry for the row has a `mechanics` block, because a row that someone typed by hand has no numbers for a fight to use. `onlyWhen` names a boolean column that must be set on the row, such as a prepared spell. `alwaysWhen` names a column and a value that include a row anyway, such as spells that are cast without being prepared. `alwaysWhen` is an exception to `onlyWhen`, so it is refused if `onlyWhen` is missing.

### What a battle reads from the sheet and writes back

**In**, for each party member whose sheet the game has: the health pool's share of its maximum sets how full the fighter's health bar is at the start, the energy pool becomes MP, each slot pool becomes the slots for its level, and the marked rows become skills. Maximum hit points, attack, defense, speed and level stay Marinara's own numbers. A character with 0 in the health pool starts the fight down, and a character above 0 always starts with at least 1 hit point, so rounding a small share cannot knock anyone out.

**Out**, once the fight is over: the Engine converts the share of the health bar that the fighter has left into points of the health pool, and applies the difference from the start of the fight as damage or healing. Energy and slots are counts, not shares, so they are written back unchanged. Every change follows the same rules as the sheet's own buttons, and a change that the sheet refuses is skipped and reported rather than forced. If a fighter's hit points did not change during the fight, the Engine writes no health change, so converting between the two scales can never change a sheet on its own.

**Neither**: attack rolls, saving throws, concentration, and the extra effect of paying a higher cost. The `mechanics` block can declare these for a combat system that reads them. A `battle` block does not apply them, and your ruleset should not claim that it does.

An abandoned battle writes nothing back. If you delete the message that started the fight, or the fight never ends, the sheet does not change.

### How an entry becomes a skill

A catalog entry's `mechanics` block is read like this:

- `kind` becomes the skill's type. `utility` and `rider` entries and anything marked `reaction` are left out, because Marinara's combat does not support them.
- `amount` sets the skill's strength as a multiplier of the fighter's own attack, not as a damage number. Bigger dice never give a weaker skill, and the multiplier stays within the range that generated skills use.
- `range` and `area.size` are divided by the catalog's `units.distance.perCell` to get grid cells, and never round down to 0. A burst becomes its radius, a cone or a box half its size, and a line or a wall one cell. An `attack` or a `debuff` with an area targets every enemy it covers, a `heal` or a `buff` with one still has a single target, and `friendlyFire` is honoured.
- `damageType` becomes the skill's element. `targets` is not copied: Marinara's combat uses the skill's type to decide who a heal, a buff or an attack can target.
- `cost` on the energy pool becomes the MP cost, and several energy costs are added up. A `cost` of exactly one slot spends one slot of that level. Marinara's combat charges one number of energy or one slot, never both, so an entry that costs two slots, slots of two levels, or a slot plus energy is left out of the fight. An entry with a cost on any other pool, such as hit points or a class resource, is also left out, because the Engine would otherwise let the character use it for free.
- A `buff` or a `debuff` becomes Marinara's own buff or debuff. The fight does not apply any other effect that the entry's text describes, such as clearing a condition on the sheet. Leave `mechanics` off an entry whose effect only makes sense outside a battle.

`coverage.combat` is a separate setting, and its meaning has not changed: set it only when battles follow your system's rules.

## Combat: a fight your own rules resolve

With the `battle` block above, a fight uses numbers from the sheet but Marinara still does the math. The optional `combat` block works differently: it sets how your rules RESOLVE a fight. It sets the parameters of a combat kind that the Engine provides, in the same way that `resolution` sets the parameters of a check kind, and you choose every name in it. There are three kinds: `attack-vs-defense`, where dice are added up and compared with a number, `dice-pool`, where a fight throws your `dice-pool` ruleset's own pools and counts successes (see A fight thrown in pools, below), and `symbol-pool`, where a fight throws your `symbol-pool` ruleset's narrative dice and spends what is left over (see A fight thrown in symbol dice, below).

**A game whose ruleset declares `combat` resolves fights by your block.** The party's numbers are read from their own sheets, the opponents come from your bestiary or your threat scale, every turn is resolved with your dice, and everything a character spends or loses is written to their sheet immediately, so closing the tab in the middle of a fight loses nothing. The battle screen uses your names: the menu lists your attacks and abilities, and the screen shows your budgets, your conditions, and a log with the actual math. The features that are not supported yet are listed under Not yet.

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "grit" },
  "defense": { "derived": "guard" },
  "initiative": { "dice": { "count": 2, "sides": 6 }, "modifier": { "abilityMod": "wits" } },
  "attackRoll": { "dice": { "count": 2, "sides": 6 } },
  "economy": { "budgets": [{ "id": "act", "label": "Action", "per": "turn", "count": 1 }] },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act" }],
  "standard": ["dodge", "help"],
  "conditions": [
    { "condition": "shaken", "effects": ["own-attacks-disadvantage", "ends-on-damage"] },
    { "condition": "pinned", "effects": ["cannot-act", "speed-zero"] }
  ]
}
```

That is a trimmed copy of the Ember Roads block: the full one in [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) also has `distance`, movement, reach, a `wounded` condition, levels, checks, contests and a threat scale. The Engine's 5e test copy uses the same keys for a d20 system:

```json
"combat": {
  "kind": "attack-vs-defense",
  "health": { "pool": "hp" },
  "defense": { "field": "ac" },
  "initiative": { "dice": { "count": 1, "sides": 20 }, "modifier": { "derived": "initiative" } },
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "advantage": true,
    "naturals": { "max": "critical", "min": "miss" },
    "critical": "double-dice"
  },
  "economy": {
    "budgets": [
      { "id": "action", "label": "Action", "per": "turn", "count": 1 },
      { "id": "bonus", "label": "Bonus action", "per": "turn", "count": 1 },
      { "id": "reaction", "label": "Reaction", "per": "turn", "count": 1 }
    ],
    "movement": { "field": "speed" }
  },
  "abilities": [
    {
      "list": "spells",
      "onlyWhen": "prepared",
      "alwaysWhen": { "column": "level", "equals": 0 },
      "budget": "action",
      "toHit": { "derived": "spell_attack" },
      "saveDifficulty": { "derived": "spell_save_dc" }
    }
  ],
  "concentration": { "text": "concentration", "save": "con_save", "floor": 10, "fromDamage": 0.5 }
}
```

### What a fight does with your block on the server

A game whose ruleset declares `combat` gets a fight resolved by it, on the same saved battle the Engine has always used:

- **Who is in the fight.** The Game Master says who is fighting, and the Engine reads each party member's numbers from their own sheet. If a member has no sheet for your ruleset, the Engine refuses them by name rather than giving them numbers you did not write.
- **Where an opponent's numbers come from**, in this order: the creature in your bestiary that the Game Master named, then a creature whose label matches the opponent's name, then a stat block that the Game Master proposed for this fight, adjusted to fit your threat scale, and last a plain creature built from the numbers of the threat tier. Every fallback and every adjustment is recorded in plain words, so the fight can report what it did. If there is no bestiary entry, no proposal and no threat scale, the Engine refuses the fight instead of inventing an opponent.
- **Your sheets are the record.** After every accepted action, the Engine writes health, pools, conditions, concentration and the counts of your dying rule to the sheet, following the sheet's own rules. A reload in the middle of a fight therefore shows exactly the current state, and there is no separate end-of-battle total that could disagree with the sheet.
- **The menu defines what is allowed.** Every combatant, whether a player or an opponent, picks an id from the menu that your block produces. An opponent that the Engine plays chooses with the Engine's own tactics. For an opponent that the Game Master plays, the Game Master is shown your numbers and asked to pick one id from the same menu, and is never told what the dice will roll.
- **Your dice.** Each fight stores its own random seed and position, so a fight loaded from disk continues with the same dice rolls it would have had.

### On screen

The fight is shown on the battle screen with your names. The menu lists your attacks, your abilities, your contests and the standard actions you listed, and each option says what it spends from your budgets and your pools. The screen shows the turn order, the round, every condition you named with its rounds left, temporary points, concentration, and the two counts of your dying rule. A dying rule of `kind: "value"` shows as one counter drawn as pips, with wounded and doomed beside it when above 0. The log says each check: "Mira's recovery check: 15 against 12, success. Dying 2 to 1." The Game Master's recap of the fight gives dying, wounded and doomed by number. The log shows the actual math with your names: "Juno attacks Rust jackal with Road axe: 8 (5 + 3) + 3 = 11 against Guard 6, a hit." Every accepted action is written to the sheet immediately, so a reload in the middle of a fight shows the correct numbers. After the fight, the Game Master is told not to change those numbers again.

A fight with positions is shown on a board instead of the portrait view. See Positions for how the player uses the board. The board, the menu and the log show every distance in YOUR unit: "Juno moves to 4, 6 for 6 paces and has 2 paces left."

## Every key

This section lists every key of the `combat` block, with the values it accepts and what it does.

- `kind`: `"attack-vs-defense"` (one side rolls dice against the other's defense; a hit does damage), `"dice-pool"` (see A fight thrown in pools) or `"symbol-pool"` (see A fight thrown in symbol dice). Every key below means the same thing for all three kinds, and each kind reads the numbers in its own way.
- `health`: required. What damage in a fight reduces. It is either `{ "pool": "grit" }`, a live pool that damage reduces (damage takes the pool's temporary points first, if it has any), or `{ "track": "harm" }`, a wound track that damage MARKS. A wound track needs `damageKinds` beside it. Or `{ "track": "wounds" }` naming a plain track (no `levels` or `boxes`) that FILLS UP from its `min` to its `max` (Capability API 1.383): damage adds points, a heal removes them, and a character whose track is at its `max` is out of the fight, like a character whose pool is at 0. Genesys's Wounds is one, with the Wound Threshold as its `max`; a system where you go down only PAST the threshold makes the `max` one more than it. A plain health track starts at its `default` (not a `startFrom`), may not start at its `max`, and takes no `damageKinds`. A `max` the sheet works out is each character's own, as a pool's maximum is. No track grants temporary points.
- `defense`: required, a value reference. A field the player enters, or a derived value you compute.
- `initiative`: required. The dice rolled once at the start, and an optional modifier reference. A tie goes to the higher modifier, and then to the order in which the fight was set up. `"each": "round"` rolls everyone's initiative again at the start of each new round, using the current modifier (so a modifier that reads a wound track is lower once the character is wounded), and the round starts with whoever is first in the new order. Capability API 1.47. A `dice-pool` fight may throw it as a pool instead: `pool` (a value reference) is how many dice, and their successes plus `plus` are the number, with no `dice` or `modifier` beside it. `resource`, which needs `pool`, keeps that number and lets attacks move it (see "Initiative that attacks move", below). Capability API 1.48.
- `attackRoll`: required under `attack-vs-defense`, and refused under `dice-pool` and `symbol-pool`, which roll the pools from your `resolution`. The dice, whether the system rolls twice and keeps one (`advantage`), what the extreme faces of a single die do (`naturals.max`: `critical`, `hit` or `none`; `naturals.min`: `miss` or `none`), and what a critical hit does to the damage (`critical`: `double-dice` rolls the damage dice again, `max-dice` adds their highest faces once, `double-total` deals twice the rolled total, `none` makes it a normal hit; see [Four degrees of success](#four-degrees-of-success)). Lucky faces need a single die, exactly as they do for checks. Saving throws inside a fight roll these same dice. `criticalFrom` widens the critical face: a value read off the attacker's sheet that is the lowest natural face counting as a critical, such as `{ "field": "critical_from" }` for a 5e Champion whose sheet says 19. It cannot exceed the die's highest face, a value under 2 means there is no range (only the highest face is a critical, as for a character whose field is left at 0), and it needs a single die with `naturals.max` set to `critical`. Capability API 1.81. `outcomes: "resolution"` makes attacks and saves read your outcome bands (see [Four degrees of success](#four-degrees-of-success)). `multipleAttack` (Capability API 1.856) takes a penalty off each attack after the first of a turn: `steps` lists the penalties, from -100 to 0, up to six of them, and the last one repeats. `[-5, -10]` is no penalty on the first attack, -5 on the second and -10 on the third and every one after it. `lighter` has the steps for attacks marked `lighter`, and its optional `column` names a yes-or-no column that marks the rows of your `attacks` lists. A dice-pool or symbol-pool fight refuses `multipleAttack`, because the penalty only works on a summed roll. See [Later attacks and actions that cost more](#later-attacks-and-actions-that-cost-more).
- `economy`: required. `budgets` lists what a turn has available to spend. Each budget has an id, a label, `per` (`turn` refills at the start of the holder's own turn, `round` when a new round begins) and a `count`. The FIRST budget you declare is the main one, and standard actions spend it. `movement` is an optional value reference: how far a combatant may walk in one turn, in your own distance unit. Only a fight on a board uses it (see Positions). `movementCosts` (Capability API 1.864) makes walking cost a budget, see **Walking that costs an action** under [Positions](#positions-a-fight-on-a-board).
- `attacks`: optional. Sheet lists whose rows are weapons. `name` is the text column the row is named by, `damage.dice` the dice column, and each of `toHit.ability`, `toHit.proficiency`, `toHit.bonus`, `damage.ability`, `damage.bonus` and `damage.type` names a column of the same list. An `ability` column is an `enum` holding one of your ability ids; a value that is not one adds nothing. A `proficiency` column is a `boolean`, and where it is set your proficiency bonus is added. A row with no readable dice is not offered as an attack, so a rope in the same list is just a rope. `toHit.skill` names an `enum` column holding one of your skill ids: the row adds the same bonus as a check of that skill. If the row names its own `ability`, that ability replaces the skill's ability, as `with=` does for a check (Capability API 1.47). `abilityChoices` maps a value of the row's ability column to two or more of your ability ids (Capability API 1.793): a row with that value attacks with whichever of those abilities adds the most to hit, and uses the same ability for damage. This key exists for rules such as SRD 5.1's Finesse, written `{ "finesse": ["str", "dex"] }` with `finesse` among the column's values. The value is refused where it is itself an ability, names one your sheet lacks, or is not offered by an ability column. `toHit.sheetBonus` (Capability API 1.800) adds a number off the sheet to hit: `value` is any value reference, and `when: { "column": ..., "equals": ... }` applies it only to rows whose column has that value. SRD 5.1's Archery, "+2 bonus to attack rolls you make with ranged weapons", reads a features column's `listSum` on rows whose `reach` is 0, so a thrown dagger gets none. `strikes` is an optional value reference for how many strikes you get each time you spend this list's budget. Using a row when you have no strikes left spends the budget and gives you the remaining strikes. While you have strikes left, every row that declares `strikes` costs no budget, so you can use a different weapon or choose a different target, and walk between strikes. `strikesCappedBy` names a boolean column that limits its own row to a single strike, however many strikes the list gives. Use it for weapons that fire once a turn whatever the wielder's number of attacks, such as weapons with SRD 5.1's Loading property. It is refused on a list that gives only one strike per spend, because it would have no effect. The remaining strikes belong to the COMBATANT, not to one list: a character with two weapon lists that both declare `strikes` spends from the same total, whichever row they use. Unused strikes are cleared at the end of the turn. A list without `strikes` gives one strike per spend, as every fight did before this key existed.

  ```json
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "strikes": { "field": "attacks_per_action" },
    "damage": { "dice": { "column": "damage" } }
  }
  ```

### Actions and conditions

- `abilities`: optional. Sheet lists whose catalog-marked rows are abilities, filtered exactly as `battle.skills` are with `onlyWhen` and `alwaysWhen`. Each ability does what its entry's own `mechanics` say. The block sets which `budget` they spend by default, the `toHit` an entry that rolls to hit adds, and the `saveDifficulty` an entry's save is rolled against. An entry that asks for a save, its own or one that ends a condition it applies, is refused when its list has no `saveDifficulty`, because a save with no difficulty would always succeed. With Capability API 1.108, `byColumn: { "column": "class", "values": { "cleric": { "toHit": { "derived": "spell_attack_cleric" }, "saveDifficulty": { "derived": "spell_dc_cleric" } }, "wizard": { "toHit": { "derived": "spell_attack_wizard" }, "saveDifficulty": { "derived": "spell_dc_wizard" } } }` selects references by a row's class. A cleric 3 / wizard 2 can derive the cleric's attack from proficiency plus Wisdom and DC from 8 plus that attack, and the wizard's from Intelligence instead. The column must exist in the source's list, and `values` holds 1 to 20 entries. Each entry may replace either reference; an omitted reference, an absent column value or an unlisted value keeps the source's own reference. Combat, the sheet's row summary and the Game Master's summary read the same per-row numbers. Both `stamp` and `byColumn` require schemaVersion 2 and capabilityApi 1.108 or newer. `actions` (Capability API 1.856) is `{ "column": "beats" }`, which sets how much of its budget one use of a row spends, read from a number column of the same list. A whole number from 1 to 10 counts. A blank, a 0 or anything else reads as 1. An entry's own `mechanics.actions` comes first. See [Later attacks and actions that cost more](#later-attacks-and-actions-that-cost-more). `invented: false` (Capability API 1.874): an opponent the Game Master invents gets none of this list, boss or not: a 2e package's spells. A bestiary creature's sheet still does, and so does the party's. Only `false` is accepted. Leave the key out to let invented opponents use the list.
- `standard`: optional, from the closed list `dash`, `disengage`, `disarm`, `dodge`, `help`, `hide`, `ready`, `search`. `dodge` (attacks against the dodger are rolled twice and the worse kept) and `help` (the helped ally's next attack is rolled twice and the better kept) are always resolved. `dash` (the same movement allowance again) and `disengage` (nobody strikes at you for walking away this turn) take effect on a board and are only recorded without one. `hide` only marks its user as hidden unless `combat.hiding` adds a roll (Capability API 1.287). `ready` only marks its user as having readied, and saves no action, unless `combat.readying` is set (Capability API 1.288); [Ready](ruleset-mechanics.md) describes both. `search` looks for whoever is hidden and needs `combat.hiding`, and `disarm` disarms a trap whose zone allows it (see [Ruleset Entry Mechanics](ruleset-mechanics.md#zones-in-stages-glyphs-and-traps)).
- `standardCosts`: optional (Capability API 1.856). Sets how much of the first budget a standard action costs when it costs more than one: `{ "ready": 2 }` makes Ready cost two. Each price is a whole number from 1 to 10, and each action named has to be in your `standard` list. A standard action an entry grants on another budget still costs one of that budget.
- `standardEffects`: optional. Adds extra effects to a standard action. Only `dodge` and `help` support it today. `{ "dodge": { "saves": ["dex_save"] } }` says which of your saves a dodger rolls twice, keeping the better, for as long as the dodge lasts. Name only saves your sheet declares, and only when your `standard` list has `dodge`. If you leave it out, dodging only makes the dodger harder to hit. `{ "help": { "beside": true } }` (Capability API 1.771) offers Help only beside an opponent, and the help counts only against an opponent who was beside the helper; it needs `help` in your `standard` list.
- `conditions`: optional. Sets what each of YOUR condition ids does in a fight. The fight uses the sheet's conditions, so a poisoned character is still poisoned after the fight. The effects are a closed list: `own-attacks-advantage`, `own-attacks-disadvantage`, `attacks-against-advantage`, `attacks-against-disadvantage`, `attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `cannot-act`, `cannot-react`, `speed-zero`, `half-move-to-stand`, `ends-on-damage`, `own-saves-advantage`, `own-saves-disadvantage`, `own-checks-advantage`, `own-checks-disadvantage`, `resist-all`, `cannot-target-source`, `cannot-target-source-side` (1.278), `cannot-approach-source`, `cannot-heal` (1.191), `cannot-heal-nonmagical` (1.261), `attacks-against-no-advantage` (1.417), `cannot-harm` (1.457) and `criticals-against-normal` (1.510). [Ruleset Entry Mechanics](ruleset-mechanics.md) explains the last five. `failsSaves` names saves the condition fails without rolling. The six that need distance or movement (`attacks-against-adjacent-advantage`, `attacks-against-far-disadvantage`, `attacks-from-adjacent-critical`, `speed-zero`, `half-move-to-stand`, `cannot-approach-source`) only work in a fight on a board and do nothing without one (see Positions). A combatant with `cannot-react` is never asked whether to strike when someone walks away. A condition can also have the following keys:
  - `modifiers`: the numbers it changes while it holds. See Numbers a condition changes, below.
  - `saves`: which of your saves the two save effects and any save modifiers apply to. If you leave it out, they apply to all saves. `saves` is refused if the condition has neither a save effect nor a save modifier.
  - `skills`: which of your skills the two check effects and any check modifiers without their own `skills` apply to. If you leave it out, they apply to all skills. `skills` is refused if the condition has neither a check effect nor a check modifier. A fight's contests use the fight's own checks, not skills, so an effect limited to skills never applies to a contest. A check outside a fight on one of those skills does use it (see [Checks outside a fight](ruleset-items.md#checks-outside-a-fight)). Capability API 1.53.
  - `whileSourceInSight`: which parts apply only while the holder can see whoever applied the condition. `true` covers the whole condition. A list of the condition's own effects covers only those effects, and the rest always apply. Use a list for something like a fear that stops you from moving closer whether or not you can see its source. Naming an effect that the condition does not have is refused. Without a board, there is no line of sight to block, so everything always applies.
  - `endsWhenSourceDown`: the condition ends as soon as whoever applied it goes down.
  - Senses (Capability API 1.127): a condition's `lacks` names senses its holder does not have, and a catalog entry's `mechanics.needs` or a creature action's `needs` names senses a target must have for it to work on them. For 5e Deafened, write `"lacks": ["hearing"]`; for Command, write `"needs": ["hearing"]` in its mechanics. A deafened target is left off Command's target menu. An area or multi-target effect needing hearing skips that target entirely: no save, damage or conditions. Once Deafened ends, the target is legal again. Each list has one to four unique sense ids, in the ruleset's own words; the Engine knows no sense names.
  - Usable only while the sheet allows (Capability API 1.166): a catalog entry's `mechanics.usableWhen` is `{ "value": <value reference>, "atLeast": n, "atMost": n }` (one bound or both). In a fight the entry is offered, on its holder's turn or in a reaction window, only while the value read off its holder's sheet, live state and items stands within the bounds; it is read each time the menu is drawn. 5e's Protection needs a shield in hand: `"usableWhen": { "value": { "itemStat": { "from": "worn", "pick": "count", "category": "shield" } }, "atLeast": 1 }`. Rage's "no heavy armor" is the same with `"atMost": 0` on the heavy armor count. A creature written as a stat block has no sheet, so this limit does not apply to it.
  - Conditions applied only while the applier's sheet allows (Capability API 1.167): an `applies` entry on a catalog entry's mechanics or an item's use may carry `"when"`, the same shape as `usableWhen`. The value is read from the sheet, live state and items of whoever applies the condition, at the moment of applying it. An entry outside its bounds is skipped, and the other entries still apply. 5e's Rage applies `raging` and one of three damage conditions within the four-entry limit: `{ "condition": "raging_damage_2", "duration": { "rounds": 10 }, "when": { "value": { "derived": "barbarian_level" }, "atMost": 8 } }`, then `raging_damage_3` with `"atLeast": 9, "atMost": 15` and `raging_damage_4` with `"atLeast": 16`. An applier without a sheet applies every entry. A creature's stat block and a condition's `onEnd` have no applier's sheet to read, so `when` is refused there. Requires schemaVersion 2 and capabilityApi 1.167 or newer.
  - Creature types and target tests (Capability API 1.168): `combat.creatureTypes` lists what a combatant can be, `{ "types": [{ "id": "dragon", "label": "Dragon" }, ...], "tags": [{ "id": "devil", "label": "devil" }], "field": "race", "default": "humanoid" }`. A creature names its own `type` and `tags`; a character's type is the value of the text or choice field `field` when that is one of the types, otherwise `default` (5e characters are humanoids). A target test is `{ "types": [...], "tags": [...] }` and passes for any one match; a combatant with no type and no tags never matches. You can use a target test in three places: a damage clause's `targetIs` deals that clause only to a target that matches (a dragon slayer: `"plus": [{ "dice": "3d6", "type": "slashing", "targetIs": { "types": ["dragon"] } }]`, holy water: `{ "dice": "2d6", "type": "radiant", "targetIs": { "types": ["fiend", "undead"] } }`); an `applies` entry's `targetIs` puts that condition only on a target that matches; and `mechanics.targetTypes: { "is": test, "not": test }` says who may be picked or caught at all (Animal Friendship: `{ "is": { "types": ["beast"] } }`; Sleep: `{ "not": { "types": ["undead"] } }`). An area does not affect anyone that `targetTypes` excludes. A damage forecast counts a `targetIs` clause only against a target it applies to, and the average shown on the sheet leaves it out. The battle panel and the Game Master see each combatant's type and tags. Requires schemaVersion 2 and capabilityApi 1.168 or newer.
  - Condition endings (Capability API 1.125): Charm Person uses `"endsWhen": ["harmed-by-source-side"]`. Damage above zero from whoever applied it or anyone on their side, or their targeting its holder with an attack, save or harmful condition, ends it after the harmful action has fully resolved, even if the attack misses or the save succeeds. `"saveWhenDamaged": true` repeats a turn save on damage: each amount of damage above zero repeats the applying action's `saveEnds` at its stored DC; success ends it. Without a stored save or DC, nothing is rolled. Hypnotic Pattern uses `"endsWhen": ["damaged"]` and `"shakeOff": { "budget": "action" }`: any damage above zero ends it immediately, or another combatant on the holder's side can spend that budget on their own turn to end it. `shakeOff.reach` is in the ruleset's distance unit and defaults to one cell; without a board no distance is measured. The economy must declare its budget. `endsWhen` has one to six unique entries; the others are `attacked` and `ally-harmed-in-sight` (Capability API 1.278), and `healed` and `healed-by-magic` (Capability API 1.684). These keys leave source-down and concentration endings unchanged. For a save only on damage above zero, never at turn start or end, use `saveEnds.at: "damaged"` (Capability API 1.129): Dominate Person's applies is `{"condition":"dominated","duration":"until-save","saveEnds":{"save":"wis_save","at":"damaged"}}`, which rolls once per blow at the applying action's stored DC without needing `saveWhenDamaged`.
  - `value` (Capability API 1.860): the number that a condition has, such as frightened 2. It is `{ "max": 4, "decreases": { "at": "turn-end", "by": 1 } }`, and `decreases` is optional. See [Conditions with a value](#conditions-with-a-value).
  - Action economy changes (Capability API 1.76), for effects such as Haste and Slow:
    - `budgets`: `[{ "budget": "haste", "flat": 1 }]` gives its holder that many more (or fewer) of a turn budget each turn, never below none. Only a budget that refills `per` turn can be changed this way. A budget may be declared with `"count": 0` for a budget that only a condition adds to, and the screen shows that budget only while someone has some of it. An invented opponent never spends one.
    - `grants`: `{ "budget": "haste", "standard": ["dash", "disengage", "hide"], "attacks": true, "items": true }` says what that budget may be spent on: the standard actions named (from the ruleset's own `standard` list, never on the first budget, where every standard action already is), one weapon attack with a single strike (even if an action would normally give more strikes; for a creature, an attack of its stat block at one target, never a multiattack), and an item's use: `true` for any item, or `{ "tags": ["mundane"] }` for only an item with one of those item tags (5e's Use an Object is a mundane item's, never a magic item's activation). These options are offered once the budget they usually spend is used up, and only on the holder's own turn. A grant never pays for a reaction.
    - `exclusive`: `["action", "bonus"]`, two budgets of which a turn spends only one: spending either empties the other.
    - `attacksPerTurn`: how many attacks (actions that roll to hit, each attacking part of a sequence, and a contest that takes the place of a strike, such as a grapple) that limit what its holder can do on its own turn, however many attacks an action would give. A reaction on someone else's turn is neither limited nor counted.
    - `onEnd`: `{ "applies": [{ "condition": "lethargic", "duration": { "rounds": 1 } }] }`, the conditions it applies when it ends for good (it runs out, a save or damage ends it, or concentration breaks), but never when the condition is applied again. Each applied condition lasts a number of `rounds` (never `"until-save"` or `"instant"`). If it is applied in the middle of its holder's own turn, its rounds start with the next turn, so one round covers the whole next turn.
  - When a fight ends, for any reason, every condition that the fight applied with a duration in rounds, an `endsAfter` or concentration is removed from the sheet without triggering `onEnd`, and concentration ends. A condition with no duration (such as prone from a fall) stays.

### Damage and numbers a condition changes

`own-saves-advantage` and its opposite roll the save twice and keep one, in the same way as an attack roll, and the two cancel each other out. `own-checks-advantage` and its opposite do the same to the holder's side of a contest (contests are how a fight makes ability checks) and to the holder's checks outside a fight. `resist-all` halves every kind of damage in addition to the target's own resistances, and cancels out a vulnerability in the same way. `cannot-target-source` stops the holder from targeting whoever applied the condition (`cannot-target-source-side`, 1.278, also stops them from targeting anyone on that side, unless it is the holder's own side). `cannot-approach-source` stops them from walking closer to that creature than their current cell, including along the route. The menu still offers a path to a cell that is just as far away, but not a path that passes closer to that creature and comes out on the other side.

```json
{ "condition": "restrained", "effects": ["own-saves-disadvantage"], "saves": ["dex_save"] }
```

**Damage a condition changes (Capability API 1.133).** `damage` changes what its holder deals; `damage-taken` changes what its holder takes. Both accept `flat`, `dice` (and `minus`), or `times: 0.5 | 2`. Additions happen once per attack hit, even when the hit has several damage clauses; criticals double the added dice as the ruleset doubles its other dice. Saves and automatic hits get none, unless the change sets `alsoUnrolled` (Capability API 1.471 or newer). `times` multiplies the whole hit after additions and before resistance, and rounds the total down once across all its clauses. Resistance checks each added amount against its own `damageType`, or against the hit's type when `damageType` is omitted. Same-type additions join that amount before resistance.

`attacks` is `weapon`, `spell` or `any` (the default). Attack-list rows and equipped item attacks are weapons, as are single-target stat-block attack rolls; catalog abilities (including creature spellcasting) and item uses are spell/other attacks. `blow: "melee" | "ranged"` follows 1.118, so a thrown weapon in reach is melee. `ability` names the ability chosen for the attack roll: a row's ability, or the first best ability offered by an item (including finesse). A stat-block action has no ability unless it names its own `ability`, so a stat-block action without one never matches an ability restriction. `attacks`, `blow` and `ability` also narrow a change to `attacks`, and `blow` one to `defense` (see [Changes to attack rolls](ruleset-mechanics.md#changes-to-attack-rolls)). Other modifier targets refuse them, and only the two damage targets take `damageType`. `fromSource: true` is for `damage-taken`: the hit must come from whoever applied the tracked condition. It also goes on an `attacks-taken` change with a `mode` (Capability API 1.502). An untracked condition, level or item has no applying source and cannot match it.

In 5e, declare these condition ids on the sheet, then put these entries in `combat.conditions`:

```json
[
  {
    "condition": "divine_favor",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "dice": "1d4", "damageType": "radiant" }]
  },
  {
    "condition": "rage",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "blow": "melee", "ability": "str", "flat": 2 }]
  },
  {
    "condition": "enfeebled",
    "modifiers": [{ "to": "damage", "attacks": "weapon", "ability": "str", "times": 0.5 }]
  },
  {
    "condition": "hunters_mark",
    "modifiers": [{ "to": "damage-taken", "attacks": "weapon", "fromSource": true, "dice": "1d6" }]
  }
]
```

Divine Favor and Rage go on their caster; Ray of Enfeeblement and Hunter's Mark go on their target. Hex uses the mark's `damage-taken` entry with `attacks: "any"` and `damageType: "necrotic"`. Levels and items' `worn`, `carried` and requirement `otherwise` effects share these modifiers. The attack menu counts only the holder's own additions and multipliers. It never includes damage that depends on a mark on the target. Sheet and prompt summaries describe the holder's own damage modifiers, and the battle view also describes incoming ones. Packages using either target require schemaVersion 2 and capabilityApi 1.133 or newer, including when the item lives in a separate catalog file.

**Numbers a condition changes.** Each entry in `modifiers` names what it changes, `to`, and by how much:

- `defense`: the number an attack against the holder has to reach. A flat number, or `atLeast` for a floor (see [Changes to checks, defense and cover](ruleset-mechanics.md#changes-to-checks-defense-and-cover)).
- `attacks`, `saves`, `checks`: the holder's own attack rolls, saves and contest checks. A flat number, or `dice` rolled every time the roll is made (`"1d4"`); `minus: true` takes the dice away instead of adding them.
- `speed`: how far the holder walks, in your own distance unit (`flat`), or `times` 0.5 or 2 for half or double, applied after every flat change. Read only on a board, as `speed-zero` is.
- `health-max`: `times` 0.5 and nothing else halves the holder's health maximum, rounded down and never below 1 (Capability API 1.115). A health track of boxes has no maximum to halve. Health above the halved maximum is lost as the fight begins, and healing never goes past it.
- `damage`, `damage-taken`: described above.
- `attacks-taken`, `checks-taken`, `save-difficulty`: attacks made against the holder and checks to find the holder, both with a `mode` only, and the difficulty of the saves the holder calls for, by a flat number. See [Ruleset Entry Mechanics](ruleset-mechanics.md).

A flat modifier may also carry `kind`, and a condition that holds a `value` may write `perValue` in place of `flat` (and in a `budgets` entry). Both are Capability API 1.860: see [Conditions with a value](#conditions-with-a-value).

A modifier to `checks` may name its own `skills`, and one to `saves` its own `saves`, which narrow it in place of the condition's. Either may roll twice with `mode: "advantage"` or `"disadvantage"`, counted with the effects of the same name and cancelling as they do, with or without a number beside it; so one condition can make Sneak harder and Climb easier at the same time. These three keys need Capability API 1.53. A change to `attacks` takes `mode` too (Capability API 1.247).

```json
{ "condition": "muddy", "modifiers": [{ "to": "checks", "skills": ["sneak"], "mode": "disadvantage" }] }
```

A flat number includes its sign (positive or negative), and 0 is refused. Every modifier shows in the log beside the roll it changed, with the condition's name ("12 + 5 + 3 (Blessed) = 20"), and the menu's chance to hit and chance to win count it. Conditions stack with each other; the same condition twice is still one condition.

```json
"conditions": [
  { "condition": "blessed", "modifiers": [{ "to": "attacks", "dice": "1d4" }, { "to": "saves", "dice": "1d4" }] },
  { "condition": "shielded", "modifiers": [{ "to": "defense", "flat": 5 }] },
  { "condition": "slowed", "modifiers": [{ "to": "speed", "times": 0.5 }, { "to": "defense", "flat": -2 }] }
]
```

### Levels that count as conditions

- `levels`: optional. Levels of a live track that count as conditions while the track is high enough, which is how you write a condition that gets worse in steps, such as exhaustion. Each entry names a plain `track` (not a wound track), the level `at` which it starts, and what it does, with the same `effects`, `modifiers`, `failsSaves`, `saves` and `skills` a condition has. Every level the track has reached counts, so they add up as it climbs. A level has no source and ends only when the track value it reads goes down, so `half-move-to-stand`, `ends-on-damage`, `cannot-target-source`, `cannot-target-source-side` and `cannot-approach-source` are refused on one. Only a combatant with a sheet has tracks. The log names a level by its track and number ("- 1 (Heat 3)").

  In place of `track`, a level may read a `derived` value (Capability API 1.54), worked out with the character's live state and items, so nobody has to tick anything: Ember Roads slows anybody carrying 10 bulk or more.

  ```json
  {
    "derived": "bulk_carried",
    "at": 10,
    "modifiers": [
      { "to": "speed", "flat": -2 },
      { "to": "checks", "skills": ["sneak"], "flat": -1 }
    ]
  }
  ```

  A threshold that differs from one character to the next ("more than five times Strength") is a derived value that subtracts it: `scale` by -1 gives the part to take away, and a `sum` of the two is what the level reads.

  ```json
  "levels": [
    { "track": "exhaustion", "at": 1, "effects": ["own-checks-disadvantage"] },
    { "track": "exhaustion", "at": 2, "modifiers": [{ "to": "speed", "times": 0.5 }] },
    { "track": "exhaustion", "at": 3, "effects": ["own-attacks-disadvantage", "own-saves-disadvantage"] },
    { "track": "exhaustion", "at": 4, "modifiers": [{ "to": "health-max", "times": 0.5 }] },
    { "track": "exhaustion", "at": 5, "effects": ["speed-zero"] },
    { "track": "exhaustion", "at": 6, "defeats": true }
  ]
  ```

  `"defeats": true` removes the holder from the fight permanently as the fight begins, before anyone moves (Capability API 1.115). The Engine applies `defeats` and the health lost to a halved maximum only once, as the fight begins. Every other level is checked each time the number it changes is read.

  Opponents carry tracks too (Capability API 1.115). One without a sheet starts at the `tracks` it is given, by your track ids: a creature the Game Master proposes may name them (`"tracks": { "exhaustion": 2 }`), and so may a bestiary opponent put into a fight. A creature's `conditionImmunities` may name a track a level reads, and then none of that track's levels affect the creature, whether or not it has a sheet: 5e's undead and constructs, immune to exhaustion.

  Modifiers, levels and the check effects need Capability API 1.45.

### Contests, dying, damage and threat

- `checks` and `contests`: optional. What a contest reads, and the contests anybody in a fight may start: grabbing, shoving, breaking free. See Contests, below. Capability API 1.43.
- `concentration`: optional. The live `text` field that records what is being held, the `save` that damage forces, the minimum difficulty (`floor`), and `fromDamage`, the share of the damage taken that sets the difficulty when that is higher than `floor`. Starting a second concentration ability ends the first one. Failing the save ends the concentration and removes the conditions it was maintaining.
- `dying`: optional, of `kind: "saves"` or `kind: "value"`. With `"saves"`, the two tracks that count the rolls (how many it takes is each track's own maximum), the `dice`, `succeedAt`, what the extreme faces do (`naturals.max`: `revive-1` or `success`; `naturals.min`: `one-failure` or `two-failures`), what damage while down costs (`damageWhileDown`, `criticalWhileDown`) and the `condition` a downed character is in. Without this block a character at zero is down, and healing brings them back. With `kind: "value"` the rule is one counter that rises and falls instead; see Dying as one counter, below. Capability API 1.875.
- `damageTypes`: optional. The types your system has, matched without case.
- `damageKinds`: required when `health` names a wound track, and refused when it names a pool or a plain track, because only the marks on a wound track record a damage kind (see [Wound tracks](ruleset-sheets.md#wound-tracks-health-that-is-a-track-not-a-number)). It says which of the track's `kinds` a blow marks and how many boxes it ticks. `default` is the kind used for any damage type that is not mapped, including damage with no type, and `byType` maps your own `damageTypes` onto kinds, with its keys matched without case as the types themselves are, so `"Fire"` and `"fire"` are one key and using both is refused. `marks` has no default because the two options work in opposite ways. Use `"per-point"` if your damage roll counts health levels, so a hit for 3 marks three boxes and reducing the damage is worth it. Use `"per-blow"` if a blow either hits or misses, so a hit marks one box however much damage it does. In that mode, a blow with several damage clauses still marks one box, using the most severe kind that hit. Always declare which one your system uses. `{ "default": "bashing", "byType": { "fire": "aggravated" }, "marks": "per-point" }`.
- `pool`: required under `dice-pool`, refused under the other two kinds. See A fight thrown in pools.
- `spendLimits`: optional. How much of a live pool one combatant may spend per `turn` or per `round` in a fight, whichever kind it is: `[{ "pool": "blood", "max": { "derived": "blood_per_turn" }, "per": "turn" }]`. `max` is read once as the fight begins. A cost past what is left of the limit is not affordable, so it is off the menu, however much is in the pool. A limit per turn starts again at the start of its holder's own turn, one per round when a round begins. An opponent written in plain numbers pays for nothing off a sheet, so a limit never binds one; an opponent written as a sheet pays from its own pools and is held to the limit like anybody else. Capability API 1.47.
- `threat`: optional, and needed by a bestiary. `tiers`, the scale an opponent is picked from: an id, a label, a `health` band, a `defense`, a `toHit`, a `damagePerRound` band and a `saveDifficulty`. Every creature you ship names one of these tiers, and an invented opponent is adjusted to the tier that the Game Master asked for, so every opponent fits your scale. The `damagePerRound` band is read as what a creature does to ONE target in a round, its whole sequence included. A tier may carry `worth`, what a creature of it counts for against an encounter budget (5e's experience points by challenge rating), and `threat` may carry `budget`, what a fight may hold for the party that meets it (Capability API 1.803):
  - `level`: the number fields whose sum is a member's level (5e: one per class).
  - `steps`: the difficulty steps, lowest first, each `{ "id", "label" }`.
  - `byLevel`: `[{ "level": 5, "worth": [500, 750, 1100] }]`, one worth a step for one member at that level and up, levels rising.
  - `crowd`: optional, `[{ "from": 2, "times": 1.5 }]`, what the opponents' worth is multiplied by once there are that many; `smallParty` and `largeParty` read a row up for a party smaller than one and a row down for one larger than the other (5e 2014's multipliers). Leave it out for SRD 5.2's budget, which adds worths as they are.
  - `forGame`: optional, the step each game difficulty (`casual`, `normal`, `hard`, `brutal`) plays at. If you leave it out, the difficulties use the steps in order, and any difficulty beyond the last step uses the last step.
  - `floor`: optional, from 0.1 to 1 (Capability API 1.879), the share of the budget a fight should be worth at least. If an invented fight is worth less, the Engine raises its invented opponents one tier at a time, lowest first, until the fight reaches that share or no raise fits within the budget. Bestiary creatures are never raised.

  The Game Master is told each tier's worth and the party's budget before writing a fight. If a fight that the Game Master invents is worth more than the budget, the Engine lowers the most expensive invented opponent by one tier, and repeats until the fight fits. A fight with a boss may use the budget of the next step up. Bestiary creatures and creatures that return from an earlier fight are counted as they are, and the Engine does not change a fight that a story's author wrote. The fight's adjustments list what was lowered.

### Keys explained elsewhere

Keys explained further down this page: `symbols` (A fight thrown in symbol dice), `damage` (Minimum damage dice), `daze` (A hit that dazes), `creatureTypes` and `sizes` (Creatures), `styles`, `distance`, `ranged`, `cover`, `elevation` and `opportunity` (Positions), and `signatureAtTurnStart` (Windows). `hiding` and `readying` are described under `standard` above.

Keys explained on other pages:

- `roundSeconds`: how many seconds of game time one round lasts, from 1 to 3,600 (5e: 6). See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `display`: how the fight screen shows your system: a short name for the defense column, hiding that column, and which sheet pools are shown under a turn. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `offHand`: the budget a second attack with a weapon in the other hand is paid from, and whether its damage keeps a positive ability. Without it there are no off-hand attacks. See [Ruleset Items](ruleset-items.md).
- `sheetHides`: sheet list columns whose words add resistances, vulnerabilities, immunities or condition immunities. See [Ruleset Items](ruleset-items.md).
- `poses`: which live conditions draw their holder sneaking, and which abilities are cast by praying. Read only by the art and the fight's marks. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `mounts`: riding a willing creature of the same side. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `underwater`: fighting under water and holding breath. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `jumping`: long and high jumps. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `languages`: which sheet list rows name a character's languages. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `senses`: senses that work where eyes cannot, such as darkvision, blindsight and truesight, up to 12. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `sight`: what not being seen does to attacks, which sense is sight, and how darkness and light work in a fight. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `components`: what using something may need, such as 5e's verbal, somatic and material, up to 8. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `casting`: how many spells a turn may hold, such as 5e's bonus-action spell rule. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `behavior`: how every combatant the Engine plays behaves in a fight (temperament, role, targets and more), unless its creature type or stat block says otherwise. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `minds`: how smart the Engine's tactics are for a combatant it plays, read off one of its ability scores in up to five tiers. See [Ruleset Entry Mechanics](ruleset-mechanics.md).
- `morale`: when a combatant the Engine plays loses morale, and whether it flees or surrenders. See [Ruleset Entry Mechanics](ruleset-mechanics.md).

## Attacks and damage

This is how an attack, a spell or a use taken from the menu becomes a roll and an amount.

### What a fight reads from `mechanics`

`kind` decides whether the `amount` is damage or healing; anything marked `reaction` is left off the menu, and so is a `utility` entry unless it changes what the turn itself may hold (see below). `attackRoll` makes it roll against the target's defense with the list's `toHit`; `autoHit` skips that entirely. `save` rolls the target's own save against the list's `saveDifficulty`, and `onSuccess` decides whether a success takes half or nothing. `targetCount` is how many targets it may have. An ability without an attack roll (an area everyone saves against, or something that hits automatically) rolls its dice ONCE for all targets. An ability that rolls to hit each target rolls its dice again for each hit. `applies` puts conditions on what it affects, each with a `duration` of `instant` or `until-dispelled` (no duration of its own: it stays until something removes it), `until-save` (which needs `saveEnds` beside it), `this-action` (gone once the action it answers is finished) or `{ "rounds": n }`, and an optional `saveEnds` naming the save and whether it is repeated at `turn-end` or `turn-start` (or `damaged`, `action`, `source-turn-start` or `days`; see [Ruleset Entry Mechanics](ruleset-mechanics.md#what-ends-them)). Rounds count down at the end of each of the holder's turns. `{ "rounds": 1, "at": "turn-start" }` counts down at the start of each turn instead, which is how you write "until the start of your next turn". `"of": "source"` (Capability API 1.119) counts the turns of whoever applied the condition, starting with their next turn, which is how you write "until the end of your next turn" when the condition is on someone else. Guiding Bolt's `{ "duration": { "rounds": 1, "of": "source" }, "endsAfter": "attacked" }` gives advantage to the next attack roll against its target before the end of the caster's next turn. If the source leaves the fight, the rounds count on the holder's own turns. A combat condition's `delays` (Capability API 1.120) can delay what its holder uses. When the holder uses an action from one of its `catalogs`, paid with its `budget`, the Engine rolls a die with `chance.sides` sides. On `chance.atLeast` or higher, the action is delayed. At the start of the holder's next turn, the action is completed using that turn's budget and resolves normally, including reactions to it. If the holder cannot act or has none of that budget, the action is lost. The original cost stays spent either way. 5e's Slow is `"delays": { "catalogs": ["spells"], "budget": "action", "chance": { "sides": 20, "atLeast": 11 } }`. `endsAfter` removes the condition after the first `own-attack` (the holder's next attack roll), `own-hit` (the holder's next weapon attack that hits, Capability API 1.503), `attacked` (the next attack roll made against the holder), `attacked-by-source` (the next one by whoever applied it, Capability API 1.502) or `own-save` (the holder's next save), even if rounds remain, so `{ "duration": { "rounds": 1 }, "endsAfter": "own-attack" }` is "on its next attack before the end of its next turn". A condition that lasts for one attack covers the whole attack, including its damage. If the same hit applies a new copy of the condition, the new copy stays. Both need Capability API 1.45. `temporary` grants temporary points on the health pool. They never stack, and only the larger amount is kept. `scales` adds extra DICE to the amount, based on its table and the value it reads. `cost` is paid through the sheet's own `use` command, and `budget` changes which budget the entry spends.

`plus` adds up to three MORE amounts to the same hit, in addition to `amount`. Each one is rolled separately and has its own damage type ("and 2d6 fire"). A clause is `{ "dice": "2d6", "flat": 1, "type": "fire" }` and may carry a `save` of its own, `{ "save": "con_save", "difficulty": 13, "onSuccess": "none" | "half" }`, which the TARGET rolls even if the action already asked for another save. On a success, `none` removes all of that clause's damage and `half` halves it. The rest of the hit is not affected. Without a `difficulty` it falls back to the number the action's own save uses, and then to the list's `saveDifficulty`. A critical doubles every clause's dice by the same rule it doubles the first amount's, and a clause with no `type` deals the same damage type as the hit. The whole hit still causes only ONE concentration check, using the total damage, and one check for going down. A clause needs an `amount` to add to, and a `heal` cannot have clauses.

```json
{
  "kind": "attack",
  "attackRoll": true,
  "amount": { "dice": "1d8" },
  "damageType": "piercing",
  "plus": [{ "dice": "2d6", "type": "fire" }]
}
```

Three keys set how an entry affects the turn's action economy. A `utility` entry that declares any of them appears on the menu instead of being left off:

- `free`: it costs no budget at all. It still pays whatever `cost` it names, and it may not also name a `budget`.
- `gives`: `[{ "budget": "action", "count": 1 }]`, up to four. Using the entry adds to those budgets immediately. Each budget is capped at its normal turn amount plus the added amount, so nothing can be saved up for a later turn.
- `standard`: `{ "actions": ["dash", "disengage", "hide"], "budget": "bonus" }`. Its holder may take those standard actions by spending THAT budget. They are offered beside the ordinary ones as `standard:<id>@<budget>`, and if the entry only grants this permission, the entry itself does not appear on the menu, because there is nothing to use.

Two more keys say what an attack or a use costs (Capability API 1.856). They go on any entry that is taken from the menu, and on the `use` of an item:

- `actions`: a whole number from 1 to 10, how much of its budget one use spends. One when left out. The whole price comes out of one budget: the entry's own (its `budget`, or its list's), or one budget a condition's `grants` offers for it. Extra actions a condition adds to the entry's own budget count toward the price. A granted budget is separate and is never added to the entry's own, so two left on one and one on the other do not pay for a use that costs three. A use is offered only while a budget holds the whole price. It cannot be written beside `free`, on an entry that only gives a `standard` or `hiding` permission, because nobody uses such an entry, or beside a `rescue` that names no `budget`, because no budget would pay for it. The entry's own number comes before the list's `actions` column.
- `lighter: true`: an attack made with this entry takes the `lighter` steps of `combat.attackRoll.multipleAttack` in place of the usual ones. It is refused unless those steps are written. An item's `attack` takes the same key.

See [Later attacks and actions that cost more](#later-attacks-and-actions-that-cost-more).

An entry of `kind: "rider"` is PASSIVE. Nobody uses it and it never appears on the menu. It automatically adds one more damage clause to the first qualifying hit in each period. The entry has a `rider` key and nothing else that a player would use:

```json
{
  "kind": "rider",
  "rider": {
    "on": "hit",
    "sources": ["attacks"],
    "requires": { "column": "finesse" },
    "when": ["advantage", "ally-adjacent-no-disadvantage"],
    "oncePer": "turn",
    "amount": { "dice": "1d6" }
  },
  "scales": {
    "from": { "field": "level" },
    "table": [
      [1, 0],
      [3, 1]
    ]
  }
}
```

`sources` names the attack lists the rider applies to, and `requires` names one column of their rows that must be truthy. This lets a rider apply only to certain weapons without the Engine knowing what a weapon is. If you name neither, the rider applies to any hit its holder makes. A weapon held from the bag is not a row, so `weapons` (Capability API 1.70) names the item tags it fires on as well: `"weapons": { "tags": ["finesse", "ranged"] }` fires on a hit with a held weapon carrying either tag, its off-hand strike included. If you name only `weapons`, the rider does not apply to any row, and if you name only rows, it does not apply to held weapons. `when` matches if ANY of its values applies: `advantage` means the final attack roll had advantage, and `ally-adjacent` is a standing ally of the attacker who can act, within one cell of the target on a board and anywhere at all without one. `ally-adjacent-no-disadvantage` (Capability API 1.126) also requires the final roll not to be at disadvantage after advantage and disadvantage cancel; the example above uses it for Sneak Attack. `target-hurt` (Capability API 1.393) is a target below its full health, and `target-surprised` and `target-not-yet-acted` (Capability API 1.544) are a target that is surprised or has not taken a turn yet. `oncePer` is `turn` (resets at the start of every turn, so a strike made during someone else's turn can still use it), `round` or `own-turn` (only on its holder's own turn, Capability API 1.393). `amount` grows with the entry's own `scales`, and `type` is the damage type, which defaults to the hit's own type.

## How rolls are resolved

These sections cover reading a roll by degrees of success, by counted successes, or by symbols.

### Four degrees of success

Some systems read an attack or a save as one of four results: a critical success, a success, a failure or a critical failure. Set `attackRoll.outcomes` to `"resolution"` and the fight reads the bands you declared in `resolution.outcomes` instead of a plain hit or miss. Declaring the bands is not enough on its own. Without this setting, a fight rolls and compares as before. It needs Capability API 1.855.

The setting has five requirements, and the ruleset is refused without them:

- `resolution.kind` is `"dice-sum"`, because only a summed roll has a margin over a defense or a difficulty.
- `resolution.outcomes` is declared and read `by: "margin"`, which is how far the roll is past the defense or the difficulty.
- `attackRoll.dice` is a single die.
- `attackRoll.naturals` is `none` for both `max` and `min`. Let the bands move on a natural instead, with `resolution.outcomes.naturals: "shift"`.
- There is no `criticalFrom`.

Each band is read by its flags, not its name:

| Band                 | An attack is   | A basic save takes |
| -------------------- | -------------- | ------------------ |
| Critical and success | a critical hit | no damage          |
| Success              | a hit          | half, rounded down |
| Failure              | a miss         | all of it          |
| Critical and failure | a miss         | double             |

A fight with a saving throw uses the same die as the attack (`attackRoll.dice`), so the same bands read the saves too. A save's result follows its band, so every rule that checks whether a save succeeded uses the band's result. A Legendary Resistance turns a failure into a plain success, so a basic save takes half. Evasion takes nothing on any success and half on any failure. A save's `failedBy` still reads the numeric margin, not the band, so a natural 20 that lifts a failure into a success band does not change how far the roll fell short. Damage modifiers from conditions apply after the basic result, as they do after `half`.

`onSuccess: "basic"` is one more value for a save. It goes beside `none`, `half` and `negates` on an action's or an entry's `save`, and beside `none` and `half` on a `plus` clause's own save. It is refused unless `attackRoll.outcomes` is `"resolution"`.

`critical: "double-total"` deals twice the rolled total, including both dice and flat damage, for the first amount and every `plus` clause. It doubles the scaled total, where `double-dice` rolls only the dice again and leaves the flat part alone. The attacker's own damage modifiers double with it, plus and minus alike, but the target's damage reductions do not. A clause that exists only on a critical is not doubled again. It works with or without the `outcomes` setting.

An attack event names the band of the final result, and the combat log prints that band instead of "hit", "miss" or "critical". When an effect changes the result after the roll, such as Adamantine turning a critical hit into a hit, the event names the ruleset's band for the new result, or no band if none matches it. The event's `outcome` is still `hit`, `miss` or `critical`.

A save event names the band its roll falls in. When a Legendary Resistance turns a failed save into a success, the save event keeps its rolled band, and a Legendary Resistance line follows it in the log.

Contests read the same bands. A contest with `defenderDc`, `onCriticalWin` or `onCriticalLoss` reads its margin over that number with these bands: a critical success can do more than a success, and a critical failure can put a condition on the one acting. See [Rolled against the target's own DC](#rolled-against-the-targets-own-dc).

This is the 2e Remaster rules' degrees of success, with a natural 20 or a natural 1 moving the result one band:

```json
"resolution": {
  "kind": "dice-sum",
  "dice": { "count": 1, "sides": 20 },
  "outcomes": {
    "by": "margin",
    "naturals": "shift",
    "tiers": [
      { "id": "critical_success", "label": "Critical success", "atLeast": 10, "success": true, "critical": true },
      { "id": "success", "label": "Success", "atLeast": 0, "success": true },
      { "id": "failure", "label": "Failure", "atLeast": -9 },
      { "id": "critical_failure", "label": "Critical failure", "critical": true }
    ]
  }
},
"combat": {
  "kind": "attack-vs-defense",
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "naturals": { "max": "none", "min": "none" },
    "critical": "double-total",
    "outcomes": "resolution"
  }
}
```

A save written `{ "save": "reflex", "difficulty": 20, "onSuccess": "basic" }` then takes nothing on a critical success, half on a success, all of it on a failure and double on a critical failure. What a band puts on the target, such as a condition at one value on a failure and a higher one on a critical failure, is written with `on` (see [Conditions with a value](#conditions-with-a-value)).

### A fight thrown in pools: `dice-pool`

A `dice-pool` ruleset counts successes rather than adding dice up, and its fights can too. `"kind": "dice-pool"` needs `resolution.kind` to be `"dice-pool"`, and it reads the sheet the way your pool checks already do: **every number that a roll adds is a number of dice, and every number that a roll has to reach is a number of successes.** You use the same keys as in other fights:

- A to-hit number (an attack row's, an ability list's `toHit`, a creature action's) is the pool an attack throws. The die, the target a die has to reach, and what the faces double, explode, cancel and botch on are your `resolution`'s. The wound track your `resolution.penaltyFrom` names takes its penalty off the pool, as it does off a check.
- `defense` is how many successes an attack needs, and never fewer than one. A condition's modifier to `defense`, and cover (`cover.bonus`, or `cover.threeQuarters`), add to it.
- Each success beyond the number needed adds one damage die. A botch always misses. There are no critical hits. A strong hit gets its extra damage dice instead.
- A save's number is its pool and its difficulty the successes it needs. A contest throws each side's check as a pool, and the side with more successes wins.
- A condition's modifier to attacks, saves or checks is dice added or taken away, so it is a `flat` number: a rolled modifier (`dice`) is refused.
- Damage is rolled with your ruleset's die. An amount's `dice` (a creature's or an entry's) sets the number of dice and must use your die, and its `flat` part counts as automatic successes and is not rolled. Only the number of dice is read from an attack row's damage dice column, `damage.ability` adds that ability's rating as dice, and `damage.bonus` adds automatic successes. `perCostStep` and `scales` add dice, as they always have. Healing and temporary points are fixed amounts and are added up as before.
- Initiative is a sum (`initiative.dice` and `modifier`), or a pool when you ask for one (`initiative.pool`, below), and a dying rule keeps its own dice.

The `pool` block sets the other rolls in a pool fight:

```json
"pool": {
  "advantage": true,
  "damageTarget": 6,
  "soak": { "roll": true, "byKind": { "knock": { "abilityMod": "sinew" } } }
}
```

- `advantage`: whether a roll with advantage or disadvantage is rolled twice. With advantage, the roll with more successes is kept (a botch counts as fewer successes than any roll without a botch). Without this key, a fight rolls once even if a condition gives advantage.
- `damageTarget`: the per-die target damage and soak dice are thrown against. Your resolution's default target when you leave it out. Those dice count each face at or above it once and nothing else: nothing doubles, explodes, cancels or botches on them.
- `soak`: what a target takes off the harm a hit does, by kind of harm. `all` is a value reference for any kind, and `byKind` one per kind of your health track, which wins over `all` for its kind; damage of a kind that neither key names is not soaked. With `"roll": true` the target rolls that many dice against the damage target, and each success removes one point of damage. With `"roll": false` the number is subtracted from the damage dice before they are rolled, so it never reduces automatic successes (rolled soak does reduce them). Damage never goes below 0, and the target makes no soak roll against a hit that did no damage. A creature gives its own numbers as `soak: { "all": 1, "byKind": { "knock": 3 } }`, which needs the block's `soak` to say how soak is taken. Resistance, vulnerability, immunity and `resist-all` apply after soak, to what is left.
- `hardness`: a value reference for a fighter's hardness, where initiative is a number attacks move. See [Armor and worn effects in a fight](ruleset-items.md#armor-and-worn-effects-in-a-fight).

The Engine rolls damage separately for each target, because each target has its own extra successes and its own soak. A hit's second clause and a rider each have their own damage pool and damage kind, without extra dice from the hit. The menu forecasts a pool exactly: the chance to get the needed successes, and the expected damage after the first target's soak.

Gravewatch is written this way. Its wardens roll a rating and a trade, soak knocks with Sinew but cannot soak tears, may spend one point of Resolve a turn, and roll initiative again every round.

**Declaring in reverse order is not built.** Some systems have everybody declare their action before anybody acts, slowest first. In a fight where each combatant picks one action when their turn comes, declaring first would not change anything that a rule reads, so there is no key for it.

#### Minimum damage dice

A pool fight can guarantee a minimum number of damage dice even against heavy soak, as Exalted's **Overwhelming** does:

```json
"damage": { "minimum": { "derived": "overwhelming" } }
```

This is `combat.damage.minimum`, a value reference read from the **attacker's** current sheet. After static soak takes dice off the first damage pool of a hit, the pool is raised to at least this number. The minimum is a number of dice, not automatic successes, so every one of those dice can still fail. It is rounded down and kept between 0 and `resolution.pool.max`. Rolled soak still removes successes after the damage roll. It does not reduce the dice pool, so the minimum does not protect successes from it. Resistance and immunity still apply. Initiative-spending blows ignore the minimum, as they ignore weapon damage and soak; initiative-taking blows use it.

A weapon may override the common minimum with `item.attack.damage.minimum`. It accepts the same value references on its holder, or `{ "stat": "overwhelming" }` for one of the item's own numeric stats. A declared zero overrides the common minimum too. This differs from the existing weapon `floor`, which guarantees an amount of damage after soak. Extra damage clauses and riders do not receive another minimum. The fight record and log show the resolved minimum beside the dice. Both the combat key and the weapon key require **Capability API 1.146** in a package, including weapons in external catalog files.

#### A hit that dazes

```json
"daze": {
  "over": { "abilityScore": "stamina" },
  "measure": "damage",
  "condition": "dazed",
  "text": "The blow leaves them reeling until their next turn passes."
}
```

`combat.daze` is for pool fights. The value in `over` is read from the **target's** current sheet, immediately before the hit. One hit must deal **strictly more** damage than that number, after soak, saves and resistance. The damage clauses of one hit count together, but separate hits are never added up. On a track that marks per blow, a damaging hit counts as one level. A blow that takes initiative instead of health cannot daze. `measure` is currently only `"damage"`.

The target skips exactly their next turn. Further dazing hits before that turn do not stack extra skips. The skipped turn still counts down condition durations and does other end-of-turn updates, including round changes and new initiative rolls. A save/reload of the fight preserves the pending skip. `condition`, when present, names a declared sheet condition. The fight marks it until the skipped turn passes, or the fight ends. A condition already present is left in place; condition immunity prevents the mark but does not prevent the skip. `text` is optional narration, not another effect. The log and the Game Master's fight context record the hit and the skip. The key requires **Capability API 1.147**.

#### The target chooses the wound kind

Add `remap` to the existing `combat.damageKinds` mapping; keep its `default`, `byType` and `marks`:

```json
"damageKinds": {
  "default": "bashing",
  "byType": { "bullet": "lethal", "fire": "aggravated" },
  "marks": "per-point",
  "remap": [
    { "when": { "field": "vampire" }, "from": "lethal", "to": "bashing", "tags": ["firearm"] }
  ]
}
```

A pool fight first chooses the attack's kind using its normal mapping, then checks each remap's `when` value on the **target**. A nonzero number enables the rule. Both `from` and `to` must be kinds on the health wound track. The first matching rule wins; remaps do not chain. At most 12 may be given. With `tags`, at least one must match the attack: a weapon already carries `item.tags`, and catalog mechanics and creature damage already carry `qualities`. The names come from `items.tags`. Without `tags`, any attack of that kind may match. No new attack-tag field is needed.

The resulting kind decides both **soak** and the wound marks. Thus a firearm's lethal hit can become bashing against a vampire and use bashing soak; the same firearm against someone else, or a blade against that vampire, keeps its ordinary kind. The attack's original damage _type_ is unchanged for resistance and immunity. Each damage clause uses its own kind and the attack's tags. The fight record and log show the original and remapped kinds, and the damage forecast reads the same rule. A creature without a sheet can match a constant value, but has no sheet values for these rules to read. Give it a creature sheet if a remap needs sheet values. Only the new `remap` key requires **Capability API 1.148**; older damage-kind mappings keep their existing compatibility.

#### Initiative that attacks move

Some pool systems keep initiative as a number for the whole fight and let attacks change it. One kind of attack takes initiative from the target, another spends the attacker's own initiative as damage, and a combatant whose initiative falls to a set value crashes. A `dice-pool` fight can use these rules (Capability API 1.48):

```json
"initiative": {
  "pool": { "abilityMod": "nerve" },
  "plus": 3,
  "resource": {
    "base": 3,
    "styles": [
      { "id": "press", "label": "Press", "takes": { "gain": 1 } },
      { "id": "telling", "label": "Telling blow", "spends": { "onMiss": [[0, 1], [6, 2], [11, 3]] } }
    ],
    "crash": { "at": 0, "condition": "reeling", "bonus": 5, "recoverAfter": 3 }
  }
}
```

- **The opening.** Everyone rolls `pool` dice as the fight begins, and the successes plus `plus` become their initiative number. For that reason, `resource` needs `pool`: a summed initiative roll only sets the turn order. A creature's `initiativeModifier` is the size of its pool, because every number a pool fight adds is a number of dice. The number is kept and never rolled again (`each` is refused beside `resource`), and at the start of each round the turn order is sorted by the current numbers.
- **Styles.** Every attack (an attack row, an ability or catalog entry that rolls to hit and does harm, a creature's action that does, and an action made of other actions) is offered once per style, and a player picks the style before the target. You may declare up to four styles. Each style either takes or spends, and at least one must take. A choice that names no style uses the first one, and a choice with a style the attack does not offer is refused. An attack keeps its style until it is over, even if a reaction changes the attacker's number before the hit.
- **A style that takes.** On a hit, the damage is thrown as usual (the extra dice from the hit, the weapon's dice, soak by kind, automatic successes), and the damage is subtracted from the target's initiative number instead of their health. The attacker gains that amount plus `gain`.
- **A style that spends.** Offered only while the attacker's number is above the crash line (0 when you give no `crash`), and never for an action made of other actions, because the number is spent on a single blow. On a hit, the damage dice are the attacker's number at the time of the attack, rolled against the damage target. Nothing else counts: no weapon dice, no extra dice from the hit, no automatic successes and no soak. The hit marks health with the attack's own damage kind. When the attack is over, the attacker's number goes back to `base` if it hit anyone. If it missed every target, the attacker loses the amount that `onMiss` gives for the number at the time of the attack. `onMiss` is a step table of `[at least, lose]` pairs in ascending order, and nothing is lost below the first step.
- **Crashing.** A combatant whose number falls to `crash.at` or below has crashed. They get the `condition` (one of your own conditions, optional), and whoever caused the crash gains `bonus`. If a miss crashes the attacker, nobody gets the bonus. A crashed combatant cannot use a spending style. The crash ends, and the condition is removed, when their number rises above `crash.at` again, after `recoverAfter` of their own turns (their number goes back to `base` at the start of that turn), or when the fight ends. A combatant whose opening roll is `crash.at` or lower starts the fight crashed. `base` must be higher than `crash.at`, or going back to `base` would crash them again.

The menu shows a separate forecast for each style: the chance to hit, and either the initiative a taking style would take or the damage a spending style would do. The status panel shows everyone's number, and the log lists every change and its reason: "Ada gains 5 initiative for crashing Rats, now at 14." When the Engine chooses, it looks one turn ahead for a taking blow: it compares taking now and spending later with spending now and again from `base`.

### A fight thrown in symbol dice: `symbol-pool`

A `symbol-pool` ruleset reads symbols instead of numbers, and its fights can too, so the Engine runs the whole fight without asking the Game Master what an advantage did. `"kind": "symbol-pool"` needs `resolution.kind` to be `"symbol-pool"`, and it reads the sheet the way your symbol checks already do:

- A to-hit number is the attacker's dice. Off a sheet, an attack row's number is its ability and its skill's ranks together: the larger number is how many dice are rolled and the smaller number is how many of those dice are upgraded, as `pool.build: "larger-upgraded"` builds a check. A creature action writes this as `toHit` (its dice) and `upgrades` (how many of them are upgraded), which needs a pool with an `upgrade` die that isn't built by `sum`.
- `defense` is how many difficulty dice are thrown against the attacker's. A creature's `defense` is its own number of them. Cover and a condition's modifier to `defense` add difficulty dice.
- A condition's modifier to attacks, saves or checks, and the wound penalty your `penaltyFrom` names, are boost dice when they help and setback dice when they hinder, so they are `flat` numbers: a rolled modifier (`dice`) is refused. A roll with disadvantage (from long range or a condition) adds one setback die, and a roll with advantage adds one boost die.
- A blow hits with enough net successes (your `success.needed`). A save's number is its dice, and its difficulty is the number of dice against them. In a contest, each side rolls its dice and the side with more net successes wins. Initiative may be thrown as a pool (`initiative.pool`): its net successes are the number.
- Damage is added up as in an `attack-vs-defense` fight. Each net success adds `damage.perSuccess` (one) to a hit, every success (`"counts": "all"`) or only those past the ones a hit needs (`"beyond"`), and the target's soak is subtracted from the whole hit, never below 0.
- There are no botches, and damage rolls are never doubled. A critical only happens when a spend buys one.

The `symbols` block sets what the symbols do:

```json
"symbols": {
  "damage": { "perSuccess": 1, "counts": "all" },
  "soak": { "all": { "derived": "soak" } },
  "spends": [
    { "id": "boost", "label": "Boost an ally", "by": "attacker", "symbol": "a", "cost": 1, "boost": { "dice": 1, "on": "attacker-ally" } },
    { "id": "crit", "label": "Critical", "by": "attacker", "symbol": "a", "cost": 2, "when": "hit", "critical": true, "condition": { "id": "injured", "on": "target", "rounds": 3 } },
    { "id": "triumph", "label": "Triumphant blow", "by": "attacker", "symbol": "t", "cost": 1, "when": "hit", "critical": true, "damage": 2 },
    { "id": "strain", "label": "Overextend", "by": "target", "symbol": "h", "cost": 2, "track": { "id": "strain", "by": 1, "on": "attacker" } },
    { "id": "setback", "label": "Opening", "by": "target", "symbol": "h", "cost": 1, "setback": { "dice": 1, "on": "attacker" } },
    { "id": "despair", "label": "Weapon slips", "by": "target", "symbol": "d", "cost": 1, "condition": { "id": "disarmed", "on": "attacker" } }
  ]
}
```

- `soak`: what a target takes off each hit, read off their sheet. `all` is a value reference for any kind of harm and `byKind` one per kind of your health track, which wins over `all` for its kind. A creature gives its own as `soak: { "all": 2 }`, which needs this `soak` to be declared.
- `spends`: up to 16 things that leftover symbols on an attack roll can buy. `cost` is how many of `symbol` it takes to buy the spend once, and `max` (default 1) is how many times one roll may buy it. A spend that gives a `condition` or a `critical` applies only once, so its `max` stays 1, and two spends cannot put the same condition (or two conditions of one `oneAtATime` kind) on the same combatant from one roll. A spend is not bought if it would do nothing: its condition cannot be applied (the target is immune or already has one of that kind), or its track has no room for a whole step (an earlier spend on the same roll may have used the room). `by` says which side chooses the spend: the attacker spends the symbols that favor them (advantage, triumph), and the target spends the symbols that favor the target (threat, despair). Only one side can spend a given symbol, and successes can never buy a spend, because successes already decide the hit and add to its damage.
- `when`: bought only on a `hit`, only on a `miss`, or on either (`any`, the default). `damage` (harm added to the hit, before soak) and `critical` (the hit is a critical hit, so a clause with `onCritical` applies and the log says so) need `"when": "hit"` and `"by": "attacker"`.
- What a spend does, any of: `condition` puts one of your conditions on somebody, for `rounds` or until something ends it; `track` moves a plain live track by `by` (strain, stress), never the health track; `boost` and `setback` add that many dice to the next roll that the affected combatant makes in this fight, and that roll uses them up. `on` is `attacker`, `target`, `attacker-ally` or `target-ally`. An ally is the next combatant on that side to take a turn, and a spend for an ally is not bought if there is no ally.
- `worth`: optional, what the AI weighs the spend at in points of harm. Without it the Engine works it out from the effects: harm is its points, a condition is worth two, a die on the next roll is worth a little over half a point, and a track step is worth half a point. These count when the effect hurts the other side, or, for the chooser's own side, when it lowers a track or adds a boost die. A spend that is worth nothing to the side choosing it is never bought.

For each side, players and opponents alike, the Engine buys the most valuable spends that the available symbols allow, and lists each one in the log. A player may choose their own spends instead. If "Choose my own symbol spends" is checked on the fight screen, a roll that gives one of the player's party members something to buy pauses the fight. The player can then pick spends one at a time, let the Engine pick the rest, or spend nothing more. Their choice is held to the same rules as the Engine's (cost, `max`, `when` and what would land), and the Engine still picks for everybody else. A ruleset needs nothing for this. Unspent symbols stay on the roll for the Game Master to narrate. The menu's forecast accounts for every possible roll result: the chance to hit, and the damage of a hit from its successes and spends, after soak. The AI uses this forecast to judge each attack, minus what the other side's spends would cost it.

**What stays with the Game Master.** A spend's cost is set by the ruleset, not by each weapon, so a weapon cannot have its own critical rating: you write the critical as a spend that all weapons share. The Game Master rolls on any critical hit table. Advantage on a save, a check or a contest buys nothing: only an attack's roll is spent. Upgrading the difficulty dice in a fight is not built.

## Saves, conditions and dying

These sections cover what a save protects against, conditions that have a number value, and dying.

### Saves against conditions, damage or magic

A modifier with `to: "saves"` may carry `against`. It needs at least one of `conditions` (sheet condition ids), `damage` (damage types), or `magic: true`. Any one match is enough. If you also set `saves`, the save must match `saves` as well. To limit advantage this way, use the modifier's `mode: "advantage"`, not `effects`. These modifiers work on conditions, reached track or derived levels, and item effects. For race features, derive a value from the sheet's race pick and attach the modifier to a level reached when that value is 1. Example modifiers:

```json
[
  {
    "$comment": "Dwarven Resilience",
    "to": "saves",
    "mode": "advantage",
    "against": { "conditions": ["poisoned"], "damage": ["poison"] }
  },
  { "$comment": "Fey Ancestry", "to": "saves", "mode": "advantage", "against": { "conditions": ["charmed"] } },
  {
    "$comment": "Gnome Cunning",
    "to": "saves",
    "saves": ["int_save", "wis_save", "cha_save"],
    "mode": "advantage",
    "against": { "magic": true }
  }
]
```

Brave uses `conditions: ["frightened"]`. Magic Resistance uses `magic: true` without `saves`, on a creature's sheet-derived level or track level. An action's `applies` counts even if the save prevents the condition; its damage includes every `plus` clause. Damage names match without case. Magic means the 1.101 `"magical"` quality: catalog `mechanics.qualities` (even without damage), a creature action's `damage.qualities`, or a weapon item's tags. A spell must carry that quality; its name or catalog alone does not make it magical. A save to end a condition, including `saveWhenDamaged` and `saveEnds.at: "damaged"`, is against that condition only. Concentration and death saves are against nothing. Outside combat, Game Master save requests carry no structured source or condition; `against` never matches those requests. The sheet, item details, battle details and Game Master sheet summary show these restrictions. Requires schemaVersion 2 and capabilityApi 1.134 or newer.

### Conditions with a value

Some conditions have a number: frightened 2 gives -2 on rolls, and slowed 1 takes one action from a turn. Give the condition a `value`, and the fight stores the number, counts it down and shows it. The keys below are optional. They need Capability API 1.860, and a package that ships any of them declares it.

This example is for a made-up system. Dread has a number up to 4 and drops by 1 at the end of its holder's turn. Mire takes away one action for each point. Both are conditions the sheet lists, and `action` is the first budget in `combat.economy`.

```json
{
  "conditions": [
    {
      "condition": "dread",
      "value": { "max": 4, "decreases": { "at": "turn-end", "by": 1 } },
      "modifiers": [
        { "to": "attacks", "perValue": -1, "kind": "status" },
        { "to": "saves", "perValue": -1, "kind": "status" },
        { "to": "checks", "perValue": -1, "kind": "status" },
        { "to": "defense", "perValue": -1, "kind": "status" }
      ]
    },
    {
      "condition": "mire",
      "value": { "max": 3 },
      "budgets": [{ "budget": "action", "perValue": -1 }]
    }
  ]
}
```

#### The number

- **`value`** is a whole number from 1 to `max`, and `max` is 1 to 100. `decreases` lowers it by `by` (1 to `max`) as its holder's turn starts or ends, and at 0 the condition ends. Any `rounds` or save that the condition was applied with work as usual. A condition with a `value` takes no `stacks` and no `oneAtATime`, because it is already one number.
- **`perValue`** is a flat change multiplied by the number, so `-1` under dread 2 is -2. It goes on a modifier in place of `flat`, from -100 to 100, and on a `budgets` entry in place of `flat`, from -10 to 10. It is refused on a modifier that also has `flat`, `dice`, `times`, `mode` or `atLeast`, and on a condition without a `value`. A level or an item has no number of its own, so they use `flat`.
- **A budget is reduced at the start of a turn.** Mire 1 takes its action when the holder's next turn starts, never in the middle of a turn, so it does not remove an action that a condition or an ally gave mid-turn.
- **Putting it on.** `applies` takes `"value": 2`, a plain whole number from 1 to 100 and not above the condition's `max`. The same key also accepts a number read from the caster's sheet, and both forms work. With no number given, the condition is applied at 1.
- **Putting it on again.** The higher number counts, and numbers are never added together. Applying dread 1 to someone with dread 3 leaves dread 3. At the same number, the longer-lasting application stays. If two equal numbers end in different ways, such as one by a save and one after its rounds, both stay until both have ended.
- **Two durations.** A lower number that lasts longer stays in the background. Mire 2 for 1 round on top of mire 1 for 6 rounds counts as mire 2, and after that 1 round it is mire 1 for the other 5. The background number's rounds and countdown run at the same time as the higher number's, and it takes effect as soon as the higher number ends.
- **What ends.** When an effect ends on its own (through its rounds, its save, its source going down or its concentration ending), only its own number is removed, and the background number takes effect. A cure removes the whole condition, including background numbers.

#### Numbers of one kind

On a single roll, two penalties of the same kind do not add up. Give each modifier a `kind`, a name your ruleset chooses, and for each kind only the best bonus and the worst penalty count. A bonus and a penalty of the same kind both count. Kinds are compared by name only, so modifiers of kind `"status"` and `"item"` add up, and a modifier with no `kind` always adds.

```json
{
  "conditions": [
    { "condition": "cowed", "modifiers": [{ "to": "attacks", "flat": -2, "kind": "status" }] },
    { "condition": "bolstered", "modifiers": [{ "to": "attacks", "flat": 1, "kind": "status" }] },
    { "condition": "cursed", "modifiers": [{ "to": "attacks", "flat": -1 }] }
  ]
}
```

A fighter who is cowed, bolstered and cursed takes -2 and +1 for status, which is -1, and the -1 from the curse, which has no kind: -2 in all. Cowed and dread together take the worse of the two.

- Restrictions apply first. A penalty that applies only to ranged attacks is compared with other penalties only on a ranged attack.
- On damage, modifiers of one kind are compared within one damage type. A modifier without a `damageType` adds to the hit's own type, so on a fire hit it is compared with a modifier that names fire.
- `kind` goes on a flat or `perValue` modifier of a condition, a level or an item, and on the modifiers of an entry's own `contextual`. It is refused beside `dice`, `times`, `diceTimes`, `criticalDice`, `mode`, `add`, `atLeast` and `rescue`, and it needs a `flat` or a `perValue`.
- The penalty of `multipleAttack` has no kind, so it always adds.
- A roll shows only the penalty that counted: "14 + 9 - 2 (Dread 2) = 21".

#### Results that put a condition on

An `applies` entry may have `on`, a list of ids of result bands (`resolution.outcomes.tiers`). The condition is applied when the action's save ends in one of those bands, which can include successful saves. Without `on`, the condition is applied when the save fails. It needs `attackRoll.outcomes` set to `"resolution"` (see [Four degrees of success](#four-degrees-of-success)), and it goes only on an action that rolls a save.

Here is a made-up creature action, Wail, that applies a different amount of dread for each result. A critical failure also makes the target flee for a round:

```json
{
  "id": "wail",
  "name": "Wail",
  "budget": "action",
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "none" },
  "applies": [
    { "condition": "dread", "value": 1, "on": ["success"], "duration": "instant" },
    { "condition": "dread", "value": 2, "on": ["failure"], "duration": "instant" },
    { "condition": "dread", "value": 3, "on": ["critical_failure"], "duration": "instant" },
    { "condition": "fleeing", "on": ["critical_failure"], "duration": { "rounds": 1 } }
  ]
}
```

A critical success applies nothing. The same condition may be listed more than once if every entry has its own `on`, and no band may be named twice for the same condition.

#### Outside a fight

- **On the sheet.** The number is saved with the condition, and a fight starts from the number the sheet holds. A condition that counts down each turn, as dread does, ends with the fight, like any condition with a duration in rounds. A condition with neither `decreases` nor a round duration keeps its number after the fight.
- **The Game Master** sets the number with `[sheet: who="Name" op="condition" condition="Dread" state="on" value="2"]`. Unlike a spell, this command sets the exact number, so it can also lower the number. On a condition without a `value`, the command's `value` is ignored and it works as it did.
- **The sheet screen** gives a condition with a value a number to raise or lower.
- **Checks outside a fight** read the same penalties and the same rule for kinds.

#### Limits

- `kind` only applies to modifiers. A bonus that is already part of a sheet number, such as armor in the defense value, has no kind.
- During a fight, a background number makes no saves until it takes effect. When the fight ends, saves that count successes or failures are rolled for background numbers too.
- A dispel removes every number that its spells applied, including background numbers, and keeps the numbers that other sources applied.
- Outside a fight, the sheet keeps one number and one duration for each condition. A higher number applied for some days replaces a lower one, and the condition ends when those days are over, even if the lower number had no duration. Of two durations at the same number, the sheet keeps the one that lasts more whole days when every day is spent resting, and on a tie the one that lasts longer when no day is.
- A dispel cannot tell apart two spells that the same caster cast at the same level, so dispelling one can remove both numbers.
- `raisesMax` is refused on a condition with a value. Raise the health maximum with a condition of its own.
- With `appliesOneOf`, list each condition once, with every result in its `on`. The same condition cannot name the same result twice, even with different `paidSteps`. With `sustains`, one condition cannot have different durations for different results.
- During a fight, the fight's own values overwrite a Game Master command at the next step, as for every sheet value.

### Dying as one counter

Some systems track dying as one number that rises and falls, not as two counts of rolls. `combat.dying` with `kind: "value"` (Capability API 1.875) applies that rule in a fight, and the sheet keeps the result. The block names three live tracks of your sheet and the numbers the rule uses:

```json
"dying": {
  "kind": "value",
  "track": "dying",
  "wounded": "wounded",
  "doomed": "doomed",
  "diesAt": { "derived": "dies_at" },
  "down": { "normal": 1, "critical": 2 },
  "recovery": { "dice": { "count": 1, "sides": 20 }, "dc": 10 },
  "damageWhileDown": { "normal": 1, "critical": 2 },
  "condition": "unconscious",
  "movesInitiative": true,
  "rescue": { "pool": "hero_points" }
}
```

| Key               | What it does                                                                                                                                                                                                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `track`           | The counter a downed character carries. Required.                                                                                                                                                                                                                                       |
| `wounded`         | Optional. A second counter: each time dying ends, it goes up by 1, except by a `rescue` or a heal that says `sparesWounded`. A character who drops again starts dying that much higher.                                                                                                 |
| `doomed`          | Optional. A third counter that lowers the number that kills. It clears when the character dies.                                                                                                                                                                                         |
| `diesAt`          | Where the counter kills: a whole number from 1 to 20, or a value your sheet works out, so a feat can raise it.                                                                                                                                                                          |
| `down`            | The value the counter is set to when a blow drops the character, and the value for a critical hit. From 1 to 10 each.                                                                                                                                                                           |
| `recovery`        | The flat check made at the start of each of the character's turns: one die (`count` is always 1) with `sides` from 2 to 1000, against `dc` plus the current counter. `dc` is a whole number from 1 to 100, or from Capability API 1.876 a value your sheet works out, so a feat can lower it. |
| `damageWhileDown` | How much a blow raises the counter while the character is down, and how much a critical hit raises it.                                                                                                                                                                                         |
| `condition`       | Optional. The condition the downed character is in.                                                                                                                                                                                                                                     |
| `movesInitiative` | Optional, only `true`. A character who drops takes their turn just before the turn they dropped in.                                                                                                                                                                                     |
| `rescue`          | Optional (Capability API 1.876). `pool` names a live pool, such as hero points, that is spent whole to keep the character alive when the counter would kill them. It cannot be the pool health is kept in.                                                                              |

`track`, `wounded` and `doomed` must be three different plain live tracks. A wound track is refused, and so is a track that can be hidden or the track health is kept on. Each counts from 0, so a `min` or `default` other than 0 is refused, and so is a `startFrom`. A fixed `diesAt`, written as a number or as a `const`, must be a whole number from 1 to 20 and must not pass the maximum of `track`. A `diesAt` that your sheet calculates is capped at that maximum, so give the dying track a maximum at least as high as the highest limit `diesAt` can give. Otherwise the counter cannot read the limit, and a character at the limit would look the same as one just short of it.

A `recovery.dc` your sheet works out is read off the dying character's own sheet at each check. A fraction is rounded down to a whole number, and the result is kept between 1 and 100. If the sheet gives no number at all, `dc` is 1.

#### What happens to somebody dying

For a party member with a sheet, a fight handles dying as follows:

| Moment                                                        | Result                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dropped to 0                                                  | The counter goes to `down.normal`, or `down.critical` after a critical hit or the character's own critical failure on a save against damage that got through, plus wounded. The `condition` is put on them, unless the drop kills them.                                 |
| Dropped, with `movesInitiative`                               | Their turn moves to just before the turn they dropped in, so the first check is a round away. Nobody loses or repeats a turn. Where initiative is a `resource` or is thrown `each` round, the next round follows those numbers instead, so the check may come sooner.   |
| Start of their turn                                           | The character makes the recovery check. Meeting the difficulty is a success and falling short is a failure. Ten or more beyond it either way is a critical one. The die's highest face moves the result up a step and its lowest face down a step. The counter changes by -2, -1, +1 or +2. |
| Hurt while down                                               | The counter goes up by `damageWhileDown.normal`, or `.critical` after a critical hit or such a critical failure. Wounded is not added again.                                                                                                                            |
| The counter reaches 0 by a check, or somebody stabilizes them | Wounded goes up by 1. They are still at 0 health and keep the `condition`, and they make no more checks.                                                                                                                                                                |
| Hurt while stable at 0                                        | Dying starts again as if they had dropped, wounded included.                                                                                                                                                                                                            |
| Healed above 0                                                | The `condition` comes off, and they act on their next turn. A character who is still dying has dying set to 0 and wounded raised by 1, unless the heal says `sparesWounded`. A character who is already stable gained wounded when the counter reached 0, so healing does not change it.        |
| The counter reaches `diesAt` less doomed                      | The character is dead. Doomed clears first, and then dying is written as `diesAt`, so the sheet still reads dead.                                                                                                                                                       |
| The counter would reach that limit, with `rescue`             | If the pool holds at least 1, all of it is spent and they live: the counter goes to 0, wounded stays as it is, and they lie stable at 0 health with the `condition` on. With the pool empty, they die.                                                                  |
| Doomed brings the limit to 0                                  | Dead at once.                                                                                                                                                                                                                                                           |

A few details:

- **The condition stays on.** While somebody is at 0 under this rule, nothing takes the `condition` off them: not damage, not a clock running out, not the end of the fight. It comes off when they are healed above 0. Another condition that ends on damage still does.
- **Dying starts first.** Any damage that dropping then causes counts as damage while down, such as a flier's fall or damage from an effect that their concentration was preventing.
- **What a rescue covers.** A rescue triggers whenever the counter would reach the limit: from a drop, a blow while down, a failed recovery check or a botched first aid. It happens automatically, and the log says what was spent. If doomed lowers the limit to the character's current count, the character dies and nothing is spent. An effect that kills outright also spends nothing, and neither does a blow that would kill regardless. After a rescue, another blow starts dying again, as for any stable character.
- **The check is flat.** Effects that change saves do not affect it.
- **Starting a fight at 0.** For a character who starts the fight at 0 health, the Engine reads the sheet: a dying counter above 0 is kept, and a counter of 0 is stable only where the sheet carries the stable mark. Otherwise they start dying at `down.normal` plus wounded, as if just dropped. A dying counter left on a character with health above 0 is cleared as the fight starts, with no wounded added. A party member who is a bestiary creature with a sheet follows the same rule.
- **Opponents and allies without a sheet.** An opponent at 0 is out, as in any fight, and so is an ally that fights from a stat block with no sheet.
- **Nobody left standing.** The fight is lost as soon as nobody in the party is standing, even with a member still dying. It goes on only while a dying member has a `regenerates` that works at 0, which may bring them back up as their turn starts.
- **Instant death.** How hard a blow is never kills by itself under this rule. A blow kills only by bringing the counter to its limit. `instantDeath` belongs to `kind: "saves"` and is not read here.
- **Held Ground.** While Held Ground is active, the characters it takes down stay stable. When it ends during a fight and its release puts them down, they start dying at once, and nothing is rolled for what they owe (a release that does not put them down kills them). Outside a fight, a Held Ground debt is paid in death saves, which this rule does not roll, so the Game Master is told so and settles it, as for a ruleset with no dying rule.

Outside a fight the same rule runs for the Game Master's sheet commands, the **Rest** button, items used and items that hurt on touch. Damaging a character at 0 raises dying, and so does each time a condition damages them as days pass. Three days of damage raise dying three times, whether the days pass together or one at a time, and the damage that brings a character to 0 starts dying. Healing them ends it and raises wounded if they were still dying, and a dead character is not healed or rested back by a plain command. Within one Game Master reply a fall counts once, however it is written: dying rises by the larger of the Game Master's number and the rule's number, never by their sum. A player's own edits on the sheet do not trigger the rule, though a sheet at its limit still reads dead. Health kept on a track and not in a pool is not settled outside a fight, as with the saves kind.

`rescue` and `sparesWounded` work there too. Damage is applied in the order it is written, so after a rescue spends the pool, later damage finds it empty. While a character is dying, the Game Master's sheet summary gives the counter with its limit and the number their next recovery check must meet: "Dying 2 of 4 (recovery DC 12)". A character who is past saving for another reason, such as a level that `defeats`, gets no such number.

What stays with the Game Master:

- Spending a pool to leave dying before it would kill. `rescue` acts only at the limit.
- Instant death from one huge blow. The rule does not read `instantDeath`.
- Wounded ending after treatment or a rest. That happens outside a fight.
- Nonlethal attacks, and regeneration that holds dying below death.
- Recovery checks for opponents.
- Recovery checks in the story, which the Game Master may run by writing dying up or down by hand.

A ruleset that uses the key declares Capability API 1.875, and an older Engine refuses it. A `recovery.dc` read off the sheet, `rescue`, `sparesWounded`, and a contest's `recoveryDc` and `raisesDying` need 1.876.

#### First aid and healing that spares wounded

First aid is a contest against the dying character's own recovery number (Capability API 1.876). `recoveryDc` is added to what they would have to meet on a recovery check right now:

```json
{
  "id": "first_aid",
  "label": "Administer First Aid",
  "budget": "actions",
  "actions": 2,
  "attacker": { "checks": ["medicine"] },
  "targets": "ally",
  "targetDying": true,
  "recoveryDc": 5,
  "onWin": { "stabilizes": true },
  "onCriticalLoss": { "raisesDying": 1 }
}
```

For a character at dying 2 with a `dc` of 10, this is a check against 17. A success leaves them stable, and wounded goes up by 1 as usual. A critical failure raises their dying by 1, which can kill them or set off a `rescue`.

- **`recoveryDc`** is a number from 0 to 100. It needs `"targetDying": true` and a dying rule with `kind: "value"`, and it takes the place of `defender`, `difficulty` and `defenderDc`. The fight offers the contest only against somebody dying who is not yet stable.
- **`onCriticalLoss.raisesDying`** is a whole number from 1 to 10. It needs the same two things, and a fight with four results (`attackRoll.outcomes` set to `"resolution"`), as everything in `onCriticalLoss` does. It may stand alone or beside `appliesToActor`.
- **Required tools.** A worn item can keep a condition on its wearer (`worn.keepsOn`), and the contest's `actorHolds` can ask for that condition, so first aid is offered only to somebody with the tools at hand.

A heal that ends dying without raising wounded says `"sparesWounded": true`, on a catalog entry or an item's use. It is refused on anything but a `heal`, and in a ruleset whose dying rule has no `wounded`.

## Turns, actions and contests

These sections cover what a turn may spend, and moves that are contests rather than attacks.

### Later attacks and actions that cost more

Some systems give a turn three actions, make some actions cost two of them, and apply a penalty to every attack after the first. Two groups of keys set up these rules, and both need Capability API 1.856. These rules on costs apply to every ruleset, whether or not it writes any of these keys:

- A teleport paired with a free strike costs what the teleport costs when the strike goes first.
- A free spell cast through one that duplicates others costs what that one costs.
- A variant of a spell with no list row of its own (cast by a creature, allowed by a condition, or stored in an item or a creature) spends the budget of its spell's list.
- The expected damage of a `sequence` leaves out a follow-up whose first attack can't reach that target, and an attack made only in the air (`whileFlying`) by a creature on the ground. An opponent choosing an action reads this number.
- A `sequence` made only of `whileFlying` attacks is not offered to a creature on the ground.

#### A penalty on later attacks

Write `multipleAttack` inside `attackRoll`. The first attack of a turn takes no penalty, the second takes the first step, the third takes the second step, and the last step repeats for every attack after that.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  }
}
```

- **What counts as an attack.** Anything that rolls to hit: a weapon, a spell attack, a creature's action, each attack inside a `sequence`, and a contest marked `strike`. A contest's penalty is on the attacker's roll only, never the defender's.
- **One attack, however many targets.** A single use aimed at several targets, or over an area, is one attack. Every roll in it takes the same penalty.
- **Only on the attacker's own turn.** An attack made as a reaction during its own turn counts like any other. An attack made off its turn takes no penalty and is not counted, unless it was readied (see the next point). Lair actions and legendary actions take no penalty and are not counted either.
- **A readied attack** takes the place it had when its user readied it, and that place's penalty, even when it goes off on somebody else's turn. Readied after one attack, it is the second attack. An attack made after readying does not change that.
- **An attack held over to a later turn** counts once, when it lands, and not on the turn it was begun.
- **Lighter attacks.** The attack being made decides which steps it takes. Mark a weapon with a yes-or-no column and name that column in `lighter.column`, or write `lighter: true` on a catalog entry's `mechanics`, a creature's action or an item's `attack`. Writing `lighter` anywhere without `lighter.steps` is refused.
- **Summed dice only.** A `dice-pool` or `symbol-pool` fight refuses `multipleAttack`.
- **What a player sees.** The odds on the menu, the odds in a window and the odds an opponent weighs all include the penalty. The log names it by its place in the turn: "12 + 9 - 5 (second attack) = 16", then "third attack", then "attack 4" and so on.

#### An action that costs more than one

Give an action a price with `actions`, a whole number from 1 to 10. Where a price comes from, first match wins:

1. The entry's own `actions`: a catalog entry's `mechanics`, an item's `use`, a creature's action, or a contest.
2. The ability list's `actions` column: `{ "list": "knacks", "budget": "beats", "actions": { "column": "beats" } }` in `combat.abilities` reads each row's price from its `beats` column. A column counts only as a whole number from 1 to 10. A blank, a 0 or anything else reads as 1.
3. One.

How a price is paid:

- **All from one budget.** An action is offered only while one budget holds the whole price. Extra actions a condition adds to the action's own budget count, because they are in that budget. A budget a condition grants is separate: it is never added to the actor's own, so it pays for the action only when it holds the whole price on its own.
- **Several strikes from one spend.** Where an attack list buys several strikes with one spend (`strikes`), the price is for the spend, and the strikes left in hand stay free.
- **Standard actions.** `standardCosts` prices them by name: `"standardCosts": { "ready": 2 }`. A standard action that an entry grants on another budget still costs one of that budget, whatever the `actions` column of that entry's row says.
- **Ready.** Only an action that costs one can be readied, and readying costs `standardCosts.ready`. The reaction that sets the readied action off costs one.
- **Held and drawn-out casts.** A cast held over to the next turn, or one that takes several turns, pays its own price each time it pays.
- **Actions that always cost one.** Upkeep (`sustains`), moving a zone, shaking something off and picking something up cost one.
- **What a player sees.** An option that costs more than one says so, "Spends 2 × Beat", and its budget mark shows the number. The Game Master's menu says the same. An opponent compares the worth of a two-action option per action, so it does not give up two good attacks for a spell that is worth only slightly more than one attack. A refusal says that the budget did not have enough for the price, not only that it was empty.

#### A three-action turn

This example turns the Ember Roads `act` budget into three beats a turn (its id stays `act`, because the contests and Second Breath spend and give it by that id). It has a spell that costs two of them, a light knife and a Ready that costs two. It shows only the keys these two rules touch; the rest of the block is as in the Ember Roads one above. It is written for a sheet whose `gear` list has the columns named in `attacks` and a yes-or-no `nimble` column, and whose `knacks` list has a number column `beats`.

```json
"combat": {
  "attackRoll": {
    "dice": { "count": 1, "sides": 20 },
    "multipleAttack": {
      "steps": [-5, -10],
      "lighter": { "column": "nimble", "steps": [-4, -8] }
    }
  },
  "economy": {
    "budgets": [
      { "id": "act", "label": "Beat", "per": "turn", "count": 3 },
      { "id": "answer", "label": "Answer", "per": "round", "count": 1 }
    ]
  },
  "standard": ["dodge", "ready"],
  "standardCosts": { "ready": 2 },
  "readying": { "budget": "answer" },
  "attacks": [
    {
      "list": "gear",
      "budget": "act",
      "name": "name",
      "toHit": { "ability": { "column": "swing" } },
      "damage": { "dice": { "column": "damage" }, "ability": { "column": "swing" }, "type": { "column": "harm" } }
    }
  ],
  "abilities": [{ "list": "knacks", "budget": "act", "actions": { "column": "beats" } }]
}
```

An entry in the `knacks` list that rolls to hit and writes its own price, which comes before the `beats` column:

```json
{
  "id": "ember-lance",
  "label": "Ember Lance",
  "rows": [{ "list": "knacks", "values": { "name": "Ember Lance" } }],
  "mechanics": {
    "kind": "attack",
    "attackRoll": true,
    "amount": { "dice": "3d6" },
    "damageType": "fire",
    "actions": 2
  }
}
```

Two turns on these rules:

| Beats left | Attack                                 | Penalty on the roll |
| ---------- | -------------------------------------- | ------------------- |
| 3          | Ember Lance, 2 beats, the first attack | none                |
| 1          | A sword strike, the second attack      | -5                  |

| Beats left | Attack                            | Penalty on the roll |
| ---------- | --------------------------------- | ------------------- |
| 3          | A knife strike, the first attack  | none                |
| 2          | A knife strike, the second attack | -4                  |
| 1          | A sword strike, the third attack  | -10                 |

The sword is not marked `nimble`, so it takes the ordinary step for the third attack, whatever the knife took before it. With a beat taken away by a condition, the turn holds two: Ember Lance is still offered, and nothing after it. Ready costs two beats, so it is offered with two or three left, and it can hold a one-beat attack but not Ember Lance. A sword strike readied after one attack on the character's turn goes off at -5, on somebody else's turn. Readied first, with the strike made after it, it goes off at no penalty. A lair action, or a legendary cast, is made on a borrowed turn: it is lent enough beats to pay its price, whatever the creature's own turn left, and it takes no penalty, even after three attacks of its own.

### Contests: grabbing, shoving, breaking free

Some moves are not an attack against a defense but a contest: both sides roll, and the higher result wins. Grabbing someone, shoving them over or away, and breaking free all work this way, so a ruleset defines each of them as data:

```json
"checks": [
  { "id": "brawn", "label": "Brawn", "value": { "abilityMod": "brawn" } },
  { "id": "wits", "label": "Wits", "value": { "abilityMod": "wits" } }
],
"contests": [
  {
    "id": "grab",
    "label": "Grab",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn", "wits"] },
    "onWin": { "applies": [{ "condition": "held" }] }
  },
  {
    "id": "break_free",
    "label": "Break free",
    "budget": "act",
    "attacker": { "checks": ["brawn", "wits"] },
    "defender": { "checks": ["brawn"] },
    "from": { "holding": "held" },
    "onWin": { "ends": [{ "condition": "held", "on": "actor" }] }
  },
  {
    "id": "shove",
    "label": "Shove back",
    "budget": "act",
    "attacker": { "checks": ["brawn"] },
    "defender": { "checks": ["brawn"] },
    "ties": "attacker",
    "onWin": { "push": 4 }
  }
]
```

- **`checks`** are the numbers a contest reads, each a value off the sheet, read once when the fight begins the way a defense or a save is. A creature written in plain numbers gives its own (`"checks": { "brawn": 2 }`); one with a sheet reads them off it. Up to 16 (more than twelve needs Capability API 1.686).
- **The roll.** Both sides throw your `attackRoll.dice` and add the best of the checks they may use here (`attacker.checks`, `defender.checks`). The higher total wins; a tie goes to the defender unless `ties` says `"attacker"`. The log says both sides: "Juno tries Grab on Ash-hound: 12 (6 + 6) + 3 = 15 with Brawn against 2 (1 + 1) + 2 = 4 with Brawn, and wins."
- **Winning** applies `onWin`, which must do at least one of these:
  - `applies` puts conditions on the loser with the winner as their source, so a condition you mark `endsWhenSourceDown` ends when the one holding on goes down. `rounds` sets how many rounds a condition lasts. Without it, the condition lasts until something ends it. `endsAway: { "beyond": 5 }` (Capability API 1.879) ends it once the loser is farther than that from the winner, in your distance unit, as when a shove pushes a grappled creature out of reach.
  - `ends` takes conditions off the actor or the target.
  - `stabilizes`, `both` and `damage`: see [Contests](ruleset-mechanics.md#contests) and `damage` below.
  - `push` moves the loser straight away from the winner, that far in your distance unit, stopping short of anything solid, anybody standing, the board's edge and a corner too tight to squeeze through. This is forced movement: it spends none of their movement and provokes no attacks. In a fight without a board, nobody moves. Losing a contest, such as a failed grab, does nothing. A critical failure can have an effect in a fight with four results: see Rolled against the target's own DC, below.
- **`from: { "holding": "held" }`** makes a contest aim only at whoever put that condition on the actor, and shows it on the menu only while the actor has the condition. This is how you write breaking free.
- **`freeSlot: { "slot": "hands" }`** (Capability API 1.879) offers the contest only while the actor has one of that item slot free, as 5e's grapple needs a free hand. The slot is one of your `items.slots`. A creature without a sheet always counts as having one free.
- **`reach`**, in your distance unit, is how far it reaches; the next cell when you leave it out. `reach` and `push` need `combat.distance`.
- **`strike: true`** lets the contest replace one strike when an action gives several, as an attack does. If it is used first, it spends the budget and you keep the other strikes. If you already have strikes left, it uses one of them. The 5e reference grapples and shoves this way. A `strike` contest also counts as an attack for `combat.attackRoll.multipleAttack`, and its attacker's roll takes the penalty. The defender's roll never does.
- **`actions`** (Capability API 1.856) is how much of its budget one use of the contest spends: a whole number from 1 to 10, one when left out.
- **On the menu** a contest has its own group, and says its chance to win. An opponent the Engine plays considers contests like other options, but gives them a low value: a grab or a shove sets up later actions, and breaking free is worth the most, but only while the opponent is held. A Game Master playing an opponent picks one off the same menu.
- An opponent a Game Master invents has its checks held to its tier, as its chance to hit is.

Contests are Capability API 1.43 for a packaged ruleset.

#### Rolled against the target's own DC

In some systems the target of a trip or a threat rolls nothing. The actor makes a check against a number calculated from the target's own save or check, and the check has four possible results. Write `defenderDc` in place of `defender` or `difficulty`. In a fight that reads four results, say what a critical success does with `onCriticalWin` and what a critical failure does with `onCriticalLoss`. Every key in this part needs Capability API 1.862, `value` and `damage` included.

This example is a trip and a threat in the 2e style. The sheet has the saves `reflex` and `will`, `combat.checks` has `athletics` and `intimidation`, `frightened` is a condition with a `value`, the fight reads four results as in [Four degrees of success](#four-degrees-of-success), and `combat.distance` is set, since Demoralize's `reach` needs it:

```json
"contests": [
  {
    "id": "trip",
    "label": "Trip",
    "budget": "action",
    "strike": true,
    "attacker": { "checks": ["athletics"] },
    "defenderDc": { "save": "reflex" },
    "onWin": { "applies": [{ "condition": "prone" }] },
    "onCriticalWin": {
      "applies": [{ "condition": "prone" }],
      "damage": { "dice": "1d6", "type": "bludgeoning" }
    },
    "onCriticalLoss": { "appliesToActor": [{ "condition": "prone" }] }
  },
  {
    "id": "demoralize",
    "label": "Demoralize",
    "budget": "action",
    "reach": 30,
    "attacker": { "checks": ["intimidation"] },
    "defenderDc": { "save": "will" },
    "onWin": { "applies": [{ "condition": "frightened", "value": 1 }] },
    "onCriticalWin": { "applies": [{ "condition": "frightened", "value": 2 }] }
  }
]
```

The DC is 10 plus the target's bonus on that save. A fighter with Athletics +7 trips a target with Reflex +5, so the DC is 15:

| Die | Total | Result           | What happens                                     |
| --- | ----- | ---------------- | ------------------------------------------------ |
| 18  | 25    | Critical success | The target falls prone and takes 1d6 bludgeoning |
| 8   | 15    | Success          | The target falls prone                           |
| 7   | 14    | Failure          | Nothing                                          |
| 1   | 8     | Critical failure | The fighter falls prone                          |

The total of 8 misses by 7, which is a failure, and the natural 1 moves it down one band. Trip is a `strike` contest, so a second attack in the same turn takes the -5 of `multipleAttack`: a die of 8 on the second attack totals 10, a failure. The log prints the roll and the band: "Juno tries Trip on Ash-hound: 18 + 7 = 25 with Athletics against Reflex DC 15, Critical success: succeeds."

- **`defenderDc`** is `{ "save": <save id> }` or `{ "check": <id in combat.checks> }`, with an optional `base` from 0 to 100 (10 when left out). The DC is `base` plus the target's number for that save or check at the moment of the contest. If the target has no number for that save or check, it counts as 0.
- **What the DC counts.** The target's condition modifiers to that save or check count, flat numbers and values read off its sheet with `add`, and modifiers of one kind count as in [Numbers of one kind](#numbers-of-one-kind). Nothing that belongs to a roll counts, because the target makes none: dice added to a roll, advantage or disadvantage, a bonus held back for after a roll, cover, and failing a save without rolling.
- **One of four.** A contest names one of `defender`, `difficulty`, `defenderDc` and `recoveryDc` (see [First aid and healing that spares wounded](#first-aid-and-healing-that-spares-wounded)). `defenderDc` and `recoveryDc` are refused in a `dice-pool` or `symbol-pool` fight, which has no total to meet them with, and on a contest with `pulls` or `from`, which is rolled against its hold's escape DC.
- **In a fight with two results**, the actor wins on a total that meets the DC, as with `difficulty`. `ties` does not apply.
- **In a fight with four results** (`attackRoll.outcomes` set to `"resolution"`), a contest with `defenderDc`, `onCriticalWin` or `onCriticalLoss` reads the bands of `resolution.outcomes` by its margin over the DC, a natural 20 or 1 included. Both success bands win, and both failure bands lose. A `difficulty` contest with none of these keys is won or lost as before, with no band.
- **`onCriticalWin`** takes the same keys as `onWin` and does them in place of `onWin` on a critical success. Without it, a critical success does what `onWin` says.
- **`onCriticalLoss`** is `{ "appliesToActor": [...] }`: one to eight conditions, each `{ "condition", "rounds", "value" }` with only `condition` required, put on the one acting on a critical failure, with them as the source. A plain failure does nothing. Against somebody dying it may also say `raisesDying`.
- **Where the critical keys work.** `onCriticalWin` and `onCriticalLoss` need a fight with four results and a contest rolled against `defenderDc`, `difficulty` or `recoveryDc`. They are refused in a fight with two results, on a contest with `defender`, where the target rolls, and on a contest with `pulls` or `from`.
- **After the roll.** The band is read once every change after the roll is in, such as a held-back bonus added or a die taken off. A rescue that sets a failed result to a success gives a plain success, never a critical one. A held-back bonus and a die counted as a 20 move the total like any other change, so either can reach a critical success.
- **`value`** on an `applies` entry of `onWin`, `onCriticalWin` or `appliesToActor` puts the condition on at that number, as an action's `applies` does (see [Conditions with a value](#conditions-with-a-value)). The condition must declare a `value`, and the number must not be above its `max`. A `both.applies` entry may be written `{ "condition": "frightened", "value": 2 }` as well, with no `rounds`. A bare id still works there.
- **`damage`** on `onWin` or `onCriticalWin` is `{ "dice", "flat", "type" }`, with dice, a flat amount or both. When the block lists `combat.damageTypes`, `type` must be one of them. The target takes it as one plain amount, after the result's conditions and push. What the target resists, is weak to or is immune to counts. It is not a hit: it opens no `hit` moment, sets off no rider and is never doubled on a critical.
- **On the menu** the contest shows one chance to win: a success and a critical success together. An opponent the Engine plays weighs all four results: the damage, what each success puts on, and what a critical failure would put on the opponent itself.
- **The log** names the save or check the contest was rolled against and its DC. In a fight with four results it also names the band, with the label your ruleset gives it.

## Creatures and opponents

These sections cover the opponents a fight is fought against, written or invented.

### Creatures: a bestiary a fight reads

A catalog that declares `"holds": "creatures"` contains opponents instead of sheet rows. It feeds no list, the sheet editor's picker never offers it, and every number in it is written in the keys your `combat` block already declares. It needs a `combat` block and a `threat` scale, because a creature is filed under one of your own tiers.

```json
{
  "id": "road_trouble",
  "label": "Road trouble",
  "holds": "creatures",
  "filters": [{ "id": "tier", "label": "How bad", "type": "text" }],
  "entries": [
    {
      "id": "rust-jackal",
      "label": "Rust Jackal",
      "summary": "A lean thing that lives on the metal roads.",
      "filters": { "tier": "Pack trouble" },
      "creature": {
        "health": { "dice": "3d6" },
        "defense": 6,
        "initiativeModifier": 1,
        "speed": 16,
        "abilities": { "brawn": 1, "wits": 0, "heart": -1 },
        "tier": "pack",
        "actions": [
          {
            "id": "bite",
            "name": "Bite",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d6", "flat": 1, "type": "cut" },
            "reach": 2
          },
          {
            "id": "worry",
            "name": "Worry",
            "budget": "act",
            "toHit": 2,
            "damage": { "dice": "1d4", "type": "cut" },
            "applies": [{ "condition": "shaken", "duration": { "rounds": 2 } }]
          },
          {
            "id": "snap_and_worry",
            "name": "Snap and worry",
            "budget": "act",
            "sequence": [
              { "action": "bite", "times": 1 },
              { "action": "worry", "times": 1 }
            ]
          }
        ]
      }
    }
  ]
}
```

The keys below are for writing a creature as plain numbers. One written in your ruleset's own terms, as a `sheet`, takes `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` and `hardness` from that sheet instead (see "A creature written in your ruleset's own terms", below).

- `health`: a number, or `{ "dice": "3d6", "flat": 2 }` thrown once when the fight is created. A forecast reads the average, so a menu never promises a die nobody has thrown.
- `defense`, `initiativeModifier`, `speed`: what an attack is rolled against, what it adds to initiative (or, where initiative is thrown as a pool, how many dice it throws), and how far it walks in one turn, in your own distance unit.
- `abilities` and `saves`: keyed by the ability ids and save ids your sheet declares. A save it does not name reads as zero.
- `checks`: what it adds in a contest, keyed by the ids of `combat.checks`. One it does not name reads as zero. Capability API 1.43.
- `soak`: in a `dice-pool` fight only, what it soaks: `all` for any harm, `byKind` for a kind of your health track. Capability API 1.47.
- `hardness`: where initiative is a number attacks move, a spending blow whose dice are below it does nothing. Capability API 1.56.
- `speeds` and `hover`: how it moves besides walking (see Other ways of moving, under Positions). Capability API 1.113.
- `shield: true`: its hands are full, so an action's `twoHanded` alternative does not hold. Capability API 1.102.
- `size`: one of `combat.sizes`, by id, which a contest's `maxSizeAbove` reads (see Sizes and escape DCs). Capability API 1.103.
- `type` and `tags`: one of `combat.creatureTypes.types` and up to eight of its `tags`, by id, which target tests read (see Creature types and target tests). Capability API 1.168.
- `resist`, `vulnerable`, `immune`: damage types, matched without case, and checked against `combat.damageTypes` when you declare any. A `resist` or `immune` entry may also say what gets through it, `{ "type": "tearing", "except": ["silver"] }`: a blow from a weapon item carrying one of those item tags is taken as it comes (Capability API 1.55, see [Weapons in a fight](ruleset-items.md#weapons-in-a-fight)), and so is an action whose `damage.qualities` or a catalog entry whose `mechanics.qualities` names one (Capability API 1.101). `conditionImmunities` names your own conditions, or a track your `combat.levels` read (Capability API 1.115).
- `tier`: which tier of `combat.threat` it belongs to.
- `loot` (Capability API 1.63): the id of the loot table a won fight rolls for it (see [Loot](ruleset-items.md#loot)).
- `inventory` (Capability API 1.795): what it may have on it as a fight begins, up to 16 lines. Each line names one of your items (`item`, as `<catalog>/<entry>`) or one of your loot tables (`table`), with `chance` (in a hundred, default 100) and `count` (a number or dice, default 1; a table is rolled that many times). An `item` that is not one of your items, such as a spell, is refused. It uses what it can in the fight: a creature with a `sheet` uses its items as a party member does, and a plain stat block uses an item whose `use` is used up in the using and reads nothing of its user (a potion, an oil). What it has left drops when it is beaten, beside its `loot`; one that runs off takes it along. The Game Master may give an opponent its own instead (`carrying` in the encounter), which takes the place of these lines.
- `traits`: short name and text pairs the Game Master is shown. They are never resolved, so anything with numbers in it belongs in an action.
- `signaturePoints`: points given back at the start of its own turn, spent on `signature` actions.
- `riders`: up to four, the same thing a catalog entry's `rider` is, written on the block. Each one is `{ "id": "pack", "name": "Pack", "on": "hit", "oncePer": "turn" | "round" | "own-turn", "amount": { "dice": "1d6" } }`, with an optional `type`, an optional `when` and an optional `actions` naming which of this block's own actions it fires on. A block's rider reads no sheet list, so `sources` and `requires` are the two keys it does not have. A creature written as a sheet gets the riders its lists carry, exactly as a character does.
- `actions`: up to sixteen (twelve before Capability API 1.754), each with an `id` of its own. An action carries what a hand-written stat block carries (`toHit`, `autoHit`, `damage`, `save`, `applies`, `targetCount`, `reach`, `range`, `area`) plus the keys below. `reach` is how far it strikes, `range` how far it is thrown or shot and `area` the shape it lands in, all in your own distance unit; `range` may be a plain number, or `{ "normal": 30, "long": 120 }` when it still carries further at a penalty, and `area` is `{ "shape": "burst" | "cone" | "line" | "box" | "wall", "size": n, "friendlyFire": false }` (see Positions; a wall needs a `zone`):
  - `uses`: `{ "per": "encounter" | "day", "count": n }`. When they run out the action leaves the menu.
  - `recharge`: `{ "dice": { "count": 1, "sides": 6 }, "from": 5 }`. It starts the fight available, is spent when used, and at the start of the creature's own turn it rolls: a result of `from` or higher recharges it. The log shows the dice either way.
  - `damage.alternatives` (Capability API 1.102): up to four amounts it deals in place of its first, each `{ "when": ..., "dice": "1d10", "flat": 3 }`, the first that holds winning. The type, the clauses and the qualities stay the action's own. `"when": "twoHanded"` holds unless the creature has `"shield": true`, which is 5e's "or 8 (1d10 + 3) slashing damage if used with two hands"; `"when": { "selfHealthAtMost": 0.5 }` holds while its health is at most that share of its most, which is a swarm's "or 5 (2d4) piercing damage if the swarm has half of its hit points or fewer". The menu's forecast and the blow both read it as it stands.
  - `sequence`: other actions of the same block, in order, each with its own target. **This is how a creature that strikes twice in one action is written.** One budget pays for the whole sequence. A sequence has no attack or damage of its own, and it cannot name another sequence.
  - `actions` and `lighter` (Capability API 1.856): `actions` is how much of its budget one use spends, a whole number from 1 to 10 (one when left out), and `lighter: true` makes its attacks take the `lighter` steps of `combat.attackRoll.multipleAttack`. A sequence is paid for once, by its own `actions`, and the actions it names are not priced again. A `free`, `signature` or `lair` action spends no budget, so it takes no `actions`. See [Later attacks and actions that cost more](#later-attacks-and-actions-that-cost-more).
  - `signature`: `{ "cost": n }`, bought with the creature's own points instead of a budget, and only while somebody else is acting: the fight offers it in the window between one turn and the next (see Windows).
  - `reaction`: the same object a catalog entry's `mechanics.reaction` is (see Windows): the action is on no turn's menu and is offered at the moment it names instead. A reaction is not also a signature action, and no sequence may make one.
  - `self: true`: it lands on the creature itself rather than on somebody else, and so takes no `targetCount` or `area`. Both need Capability API 1.46. A Parry is both, with a `parrying` condition that adds 2 to defense:

    ```json
    {
      "id": "parry",
      "name": "Parry",
      "budget": "reaction",
      "self": true,
      "reaction": { "on": "hit" },
      "applies": [{ "condition": "parrying", "duration": { "rounds": 1 }, "endsAfter": "attacked" }]
    }
    ```
- A save needs a difficulty on the action itself: `save.difficulty` for a save the action forces, or `saveDifficulty` for a condition that ends on a save when the action has no save of its own. A block action is written in plain numbers even on a creature with a sheet, so that number lives on the action. A clause's own save may leave its `difficulty` out and fall back to that same number.
- `damage.plus` is the same list of clauses a catalog entry's `plus` is, and reads exactly the same way: `"damage": { "dice": "1d6", "flat": 2, "type": "piercing", "plus": [{ "dice": "1d4", "type": "fire" }] }` is a bite whose fire damage is a separate amount, which is resisted and doubled separately.

A creature action can restore hit points with `heal` (dice, a flat amount, or both), capped at its target's maximum. `targets: "ally"` reaches its own side, including itself; `targets: "any"` reaches either side. Without `targets`, it reaches the other side. These keys need Capability API 1.121. A heal cannot have `damage`, `toHit`, `save` or `area`. An action with `targets` cannot also have `self` or `sequence`, and a sequence can have neither `heal` nor `targets`. A deva's Healing Touch is:

```json
{
  "id": "healing_touch",
  "name": "Healing Touch",
  "budget": "action",
  "heal": { "dice": "4d8", "flat": 2 },
  "targets": "ally",
  "uses": { "per": "day", "count": 3 }
}
```

A creature's `spellcasting` (Capability API 1.123) casts catalog spells without spending slots or points, unless it names `slots` (Capability API 1.642, see [Ruleset Entry Mechanics](ruleset-mechanics.md#creature-actions)). Its `saveDifficulty` and `toHit` supply the spell's numbers; a creature with a `sheet` may omit them to use its sheet's spellcasting numbers. A plain creature must supply any number its spells need. Each `entry` names an existing catalog entry with `mechanics`. Omitted `uses` means at will (with `slots`, only for spells of level 0); `level` is the casting level for `perCostStep` scaling, or the entry's base when omitted. The entry still supplies its budget, targets, concentration, reactions, areas and summons. A dryad's list could be written as follows; these spell ids are illustrative and must be supplied in a `spells` catalog:

```json
"spellcasting": {
  "saveDifficulty": 14,
  "spells": [
    { "entry": "spells/druidcraft" },
    { "entry": "spells/entangle", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/goodberry", "uses": { "per": "day", "count": 3 } },
    { "entry": "spells/barkskin", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/pass-without-trace", "uses": { "per": "day", "count": 1 } },
    { "entry": "spells/shillelagh", "uses": { "per": "day", "count": 1 } }
  ]
}
```

For a hag coven, add `"coven": { "id": "marsh_hags", "size": 3, "within": 30 }` beside `spells` and `"coven": true` on each shared spell. Those spells are offered only while at least three standing combatants on the caster's side carry that coven id, each within 30 ruleset distance units of the caster by plain cell distance. Without a board, all standing members count. Each spell's uses are one pool shared across that coven, keyed by coven id and entry. A coven block needs a coven spell and a coven spell needs the block; duplicate entries are refused. A Game Master's proposed creature loses `spellcasting` when clamped, because a threat scale cannot bound a spell list.

The Engine's 5e test copy, `docs/development/ruleset-5e-2014.example.json`, has a bestiary of five hand-written creatures, covering a sequence, a recharge, a save with a condition, resistances and immunities, limited uses, signature points, and one written as a sheet. The full SRD bestiary is the official [5e (SRD 5.1) package](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014)'s `catalogs/creatures.json`.

#### A creature written in your ruleset's own terms

A creature does not have to be written in plain numbers. Give it a `sheet` instead, in exactly the shape a character's sheet has, and a fight builds it the way it builds a party member: its health, defense, saves, initiative, speed and every attack and ability on its lists are whatever your own sheet formulas make of it. Use this for a ruleset whose opponents have the same abilities, skills and lists as its characters. Ember Roads' Toll Warden:

```json
{
  "id": "toll-warden",
  "label": "Toll Warden",
  "creature": {
    "tier": "pack",
    "traits": [{ "name": "Knows the road", "text": "It will not follow anyone past the last milestone." }],
    "sheet": {
      "abilities": { "brawn": 2, "wits": 1, "heart": 1 },
      "skills": { "sway": "trained" },
      "fields": { "calling": "Hauler", "toughness": 3 },
      "lists": {
        "gear": [{ "name": "Toll hook", "swing": "brawn", "damage": "1d6", "harm": "cut" }],
        "knacks": [{ "name": "Hold the Line", "_catalog": "knacks/hold-the-line" }]
      }
    }
  }
}
```

- **Every part is optional**: `abilities`, `skills`, `saves`, `bonuses`, `fields` and `lists`, keyed by the ids your sheet declares. Anything left out reads as your sheet's own default, exactly as it would on a blank character. The warden's Grit is 9 because your `grit_max` adds 4, its Toughness and its Brawn, and its Guard is 7 for the same kind of reason.
- **Each number has one place it comes from.** A creature with a sheet does not also give `health`, `defense`, `initiativeModifier`, `speed`, `abilities`, `saves`, `checks`, `soak` or `hardness`, and the Engine refuses the file if it does. It may have no `actions` of its own, because its lists are what it does. A creature without a sheet still gives the first three and at least one action.
- **It is checked as the authored data it is.** Every id has to be one your sheet declares, a skill or save is set to one of the proficiency tiers you offer for it, a field, score, bonus or column holds what it is declared to hold (a whole number inside its range, one of its values, and so on), and a list holds no more rows than it allows. There is no `live` part, because the fight tracks what a creature has spent.
- **A row can come out of a catalog.** `_catalog: "<catalog>/<entry>"` names the entry a row was picked from, as it does on a character's sheet, and a fight reads what the row costs and does from that entry. The catalog has to be one that feeds that list. When the catalog is written inline, the entry has to be in it; when it lives in its own file, a row naming an entry the file does not have gives the creature nothing. The catalogs a bestiary's sheets name are loaded for the fight along with the bestiary.
- **What the entry says beside the sheet still counts**: `tier`, `traits`, `actions`, `signaturePoints`, `riders`, `resist`, `vulnerable`, `immune`, `conditionImmunities` and every other key the sheet does not replace.
- **It pays out of its own pools.** They start full, it spends them on what its lists give it, and it is offered the bigger ways of paying (a spell out of a higher slot) exactly as a party member is, whether the Engine or the Game Master decides for it. The warden's Hold the Line costs it Luck.
- **On a wound track, its health is the track.** A blow marks the creature's own track by your `damageKinds`, after its `resist`, `vulnerable` and `immune` have had their say, so a creature that is immune to a damage kind marks nothing from it.
- **It is still an opponent.** At zero it is out rather than dying, it never rolls against death, a screen shows what an opponent always showed and none of its sheet, and nothing it spent is written back anywhere, even when a character shares its name.
- **A sheet that adds up to no health at all** is left out of the fight, and the opening log says why. It does not join the fight as a creature that nobody can hurt.
- A layer that takes a value out of one of your enum fields never costs a creature that uses it: while the layer is on, that field reads as its default for the creature, exactly as it does on a character, and the creature is not refused for it.
- A Game Master can also invent a creature with a sheet, and it is limited to its tier (see Opponents nobody wrote).
- A package that ships one declares Capability API 1.34.

The 5e test copy's Toll Sergeant is the same thing on a d20 sheet: its Armor Class, hit points, saves and two swings an action all come from its own fields and its attacks list.

#### Opponents nobody wrote

When a Game Master invents an opponent, the Engine adjusts the proposal to fit your `threat` scale before any dice are rolled: health into the tier's band, defense, to-hit and save difficulties to at most two above the tier's own, and the damage scaled down until the creature's best round (its heaviest sequence, or its heaviest single action, measured against one target) is inside the tier's `damagePerRound`. To reduce damage, the Engine lowers the number of dice first, then the flat bonus, then removes a strike from a sequence, and only then lowers the die size. It never reduces damage to nothing. Names your ruleset does not have are dropped: unknown damage types, conditions and saves, and anything past the first six actions. A tier you never declared falls back to the bottom of your scale. Every change comes back as a plain sentence, so a log can say what it did.

An invention may also be written as a `sheet`, the same way a bestiary creature can, and this is how an invented mage gets slots and spells. The Game Master is shown your sheet's ids and what each may hold, the lists a fight reads, and the names your catalogs offer for them, so a spell is named rather than described: a row that names a catalog entry, in any case, becomes that entry, and the Game Master's own values (such as a spell being prepared) go on top. The sheet is read leniently, because a model wrote it: a name your ruleset does not have is dropped, a value is fitted to its field or column, and numbers written beside the sheet are not used.

An invented creature that is not a boss can only use what your ruleset makes available to it. A catalog filter with `startFrom` names the sheet field its entries are organised by (the 5e package's spell list by `class`), and an invented creature keeps only the entries whose filter matches its own value of that field, matched in the same way that the picker filters on it. So a Sorcerer never has the whole spell list, and one that names no class has nothing from a catalog organised by class. The Engine then fills in any remaining choices without asking the Game Master again: for every list whose rows count only once chosen (`onlyWhen` on a combat ability source), out of the entries open to it that it can pay for from its own pools, each pool it has is topped up to a small number of entries (more for a more competent creature) and so is what it can use at will. What it gets depends on the temperament and competence that it fights with. A protective or supportive creature favors support for its side, a reckless one favors damage, and a methodical or patient one favors effects that hinder foes. A more competent creature is more likely to get a reaction, a counter or another option that changes the flow of a turn. The choice uses the fight's random seed, so the same fight always makes the same choices. A row the Game Master named from such a list counts as chosen.

A list whose combat ability source says `invented: false` is left out of what the Game Master is shown for an invented sheet, and any rows they write to it are dropped, boss or not, with a sentence that names them.

The Game Master may write a boss completely, including exceptions to your rules. At this step, the Engine removes nothing from a boss except a list with `invented: false`, and fills nothing in.

Then either kind of invented creature is limited to its tier:

- Health is adjusted into the tier's range through the single field that your health is calculated from: the pool's maximum is that field, or is a `sum` with exactly one field in it (5e's hit point maximum, Ember Roads' Toughness). A health formula with no single field in it is left as written, and the log says so. The Engine never changes the length of a wound track.
- Once the creature is built, defense, to-hit and save difficulties are held to two above the tier's own, and the damage is scaled down until its best round is inside the tier's `damagePerRound`, counting the biggest payment it can afford. The Engine first reduces the extra effect from bigger payments, then the number of dice, then the flat bonus, then a strike, and only then the die size.

Your own bestiary is never clamped. It is data you wrote, so the Engine takes it as written.

#### Creatures met in the wild

Capability API 1.863 adds three keys for wild encounters on a game's world map, where the party meets the land's creatures at random on the roads and in the wild. The Engine checks these keys when it imports your ruleset. The wild encounters that read them are not in this version yet, so for now the keys only make your bestiary ready for them. A ruleset that uses any of them declares 1.863.

The world map gives every stretch of land a danger level from 1 to 30: low where a game starts, higher towards its harsh, far reaches. `combat.threat.wildLevels` says which of your party levels that span covers, as `[lowest, highest]`. A 5e ruleset would write `[1, 20]`. Without it, the Engine will use the lowest and highest `byLevel` of your encounter budget, or 1 to 20 if you have no budget.

Each creature may say where it lives:

```json
"creature": { "tier": "pack", "habitats": ["forest", "swamp"], "…": "…" }
```

The lands are `grassland`, `forest`, `desert`, `snow`, `swamp`, `mountain`, `coast`, `ruins`, `underground` and `urban`. A creature with `habitats` will be met only on that land. A creature without them will be met wherever nothing that names the land lives.

Write `"wild": false` on a creature that should never be met at random, such as a set-piece villain or a shape a spell turns someone into. A creature with `legendaryResistance`, `lairInitiative` or `signaturePoints` counts as a boss and is never met at random either.

## Positions: a fight on a board

A fight has no board (theatre of the mind) until your block sets the size of one board cell. Declare `distance` and it can be fought on a grid, and then movement, reach, ranges, areas, line of sight, cover and strikes at somebody walking away all take effect. All of them use numbers that you wrote. The Engine only supplies the board.

```json
"distance": { "label": "ft", "perCell": 5 },
"ranged": { "long": "disadvantage", "adjacentFoe": "disadvantage" },
"cover": { "bonus": 2, "threeQuarters": 5, "saves": ["dex_save"], "creatures": true },
"opportunity": { "budget": "reaction" }
```

Ember Roads declares one line of it and nothing else, which is the point: none of the rest is required.

```json
"distance": { "label": "paces", "perCell": 2 }
```

**The cell.** `distance.perCell` is the length of one cell in YOUR unit, and `label` is what you call that unit. Every distance in the `combat` block uses that unit: `economy.movement`, a creature's `speed`, a weapon's `reach` and `range`, and a creature action's `reach` and `range`. A catalog that declares its own `units.distance` converts its own `mechanics.range` and `area.size` with its own `perCell`; one that does not uses this. A distance above zero is rounded to the nearest cell but never to 0, so any distance you set is at least one cell. Zero is not a short distance and has its own meaning: a `mechanics.range` of 0 is self or touch (and a touch on somebody else reaches the next cell), and a weapon `reach` or `range` column reading 0 on a row means that row has no such distance.

**Whether a fight is on a board.** Two things have to agree: your block declares `distance`, and the player's game is set to the Tactical combat style. With the Turn-based style, or on a ruleset without `distance`, the fight is theatre of the mind: anyone can target anyone, and the Engine ignores the rules in this section. With the Narrated style, the Engine does not start a ruleset fight: the Game Master narrates the fight in the story. Marinara still uses your `combat` block to roll the party's attacks, choose what each enemy does and write damage on the sheets.

**Which styles a game may play.** To decide which ones suit your rules, see [Choose the combat types for your ruleset](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). `combat.styles` names the combat styles a game on your ruleset may play, by id: `classic`, `tactical`, `cya` (**Choose Your Action**), `narrated`, or a style a client registered (up to 8, each once, and at least one of the four built-in ones). Left out, every style your rules can play is offered. `cya` counts only on a ruleset that has a `cya` block (see [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights)). A ruleset with that block always offers it, whether or not `styles` lists it, and a ruleset with that block and no `combat` block offers `cya` and `narrated`. The style `classic` is the one the app calls **Turn-based**. A ruleset whose rules need a board (areas, reach, cover, flanking) says `"styles": ["tactical"]`: the new game wizard and the game's settings then offer only Tactical, and so its fights always have positions. A game already saved on a style you do not list plays the first one you do that the client can draw (the first built-in one you list, on a client without a registered style you list), and a game cannot be made, or switched in its settings, to a style you leave out. A fight already under way keeps the style it began on. The list holds whether or not the combat director is on, so it also narrows Marinara's own Turn-based and Tactical battles on your ruleset. A ruleset using `styles` needs Capability API 1.379, or 1.878 when `narrated` is the only built-in one it lists, or 1.882 when it lists `cya`. List `narrated` when your ruleset should leave players that choice.

```json
"combat": {
  "kind": "attack-vs-defense",
  "styles": ["tactical"],
  "distance": { "label": "feet", "perCell": 5 }
}
```

**What the player sees.** The board is drawn, with the tactical style's own terrain. Every square is a button that you can reach with the pointer or the arrow keys. Each square tells you what it is, who is on it and how your current choice would affect it. When you walk, the screen highlights the squares that the menu offers, shows each square's cost IN YOUR UNIT and draws the path there. Squares whose path would provoke a strike are marked in amber, and the board lists who would strike. An option that takes a target highlights the possible targets, on the board and in the list. An option with an `area` is aimed at a square, and the square under the pointer lists who it would hit, including allies. Your remaining movement is shown beside your budgets, in your unit. The screen does not calculate any of this. The server sends every square, cost, path, target and aim.

### Movement and walking that costs an action

**Movement.** A turn's allowance is `economy.movement` for a party member, or the creature's own `speed`, divided by `perCell` and rounded DOWN, and never less than one cell while it can move at all. It refills at the start of its holder's own turn and may be spent before, between and after actions: walk, strike, walk again. Under `economy.movementCosts` a turn starts with no movement, and you buy movement instead (see **Walking that costs an action** below). Entering a cell costs one, or more for rough ground. Movement in all eight directions costs the same, as on the tabletop grids that this is designed for. You may walk through an ally but cannot stop on any occupied cell. You cannot pass an opponent, enter a solid cell or cut a corner between two solid cells.

**Walking that costs an action** (Capability API 1.864). By default, every turn starts with the full walking distance, and `dash` adds another. A system where moving spends one of the turn's actions writes `movementCosts` in `combat.economy`:

```json
"economy": {
  "budgets": [{ "id": "action", "label": "Action", "per": "turn", "count": 3 }],
  "movement": { "field": "speed" },
  "movementCosts": { "budget": "action" }
}
```

`budget` is the budget a walk is paid from. It must be one of `budgets` and must be `per: "turn"`, so that what a walk bought cannot carry into the next turn. The key also needs `economy.movement` and `combat.distance.perCell`, because without them there is no Speed to buy and no board.

- A turn, and a fight, starts with no movement to walk.
- Picking a walk farther than what is left buys a full Speed for 1 of that budget, as many times as the walk needs, in one pick. There is no separate button. The price is paid when the walk starts, and a walk that a reaction pauses is not charged again when it carries on.
- When the holder picks anything else that spends that budget (a strike, a spell, standing up), what is left of the walk is lost. Free options, reactions and anything paid from another budget do not end it. What the option itself grants, such as a `dash`, is kept.
- Standing up, mounting and dismounting cost 1 of that budget and no movement.
- Jumping, a careful walk, climbing out and flying up or down are moves too. Each is offered when what is left covers its cost, or when buying Speed would, and buys what it needs the same way.
- Buying Speed adds movement for every way of moving at once, including fly and swim. A walk that mixes them is priced on the fastest Speed.

Take a Speed of 25 on a five-foot grid, in a turn of three actions on open ground:

| The turn | Actions spent |
| --- | --- |
| Walk 20 ft | 1 |
| Walk 40 ft | 2 |
| Walk 75 ft | 3 |
| Walk 80 ft | Not offered |
| Walk 10 ft, strike, walk 10 ft | 3. The 15 ft left after the first walk is lost at the strike, so the second walk buys a Speed again. |
| Strike three times | No walk is offered |
| Walk 25 ft, then an option that costs 2 | 3 |

`dash` grants a full Speed for what it costs. A ruleset with walking costs usually leaves `dash` out of `standard`. A condition that grants `dash` on its own budget is how an extra action that may only be spent moving is written.

On the board, every cell the remaining budget can reach is lit with its distance. A cell that costs actions adds "1 action" or "2 actions" and is drawn in a dimmer tint. The fight log adds "(spends 2 actions)" to a walk that bought movement.

### Other ways of moving, and flying

**Other ways of moving** (Capability API 1.113). A creature's `speeds` gives what it moves besides walking, `{ "fly": 60, "swim": 30, "climb": 30, "burrow": 20 }` in your unit, and `"hover": true` means that a flier does not need to move to stay in the air (it needs a `fly` speed). A party member's speeds are read from the sheet through `economy.movementModes`, which holds value references with the same keys, for example a race's swim speed or a spell's fly speed. A value of 0 means the character cannot move that way. `speed` and `economy.movement` remain the walking speed. On a board:

- the movement allowance is the combatant's fastest speed, and every cell moved counts against every speed at once, so a creature that walks 30 and flies 60 can walk 10 and then fly 40, but never walk more than 30;
- a flier enters any non-solid cell at a cost of one, including water and steps of any height;
- a swimmer crosses a water cell at a cost of one, and walks on land;
- a climber takes a step of any height at the cost of the ground it steps onto;
- a burrowing speed is shown to the Game Master and works as walking, because a board has no ground to tunnel through.

Each step uses the cheapest way of moving that has enough distance left. A fight without a board ignores these speeds, and combatants who only walk are not affected.

**Flying height** (Capability API 1.114). On a board whose ruleset gives `combat.elevation.levelHeight` and `combat.distance.perCell`, a flier gets Fly up and Fly down options where it stands, and each costs one level of its flying distance (a 5 foot level on 5 foot cells is one cell). Up to 20 levels above the ground it is over. While it is up:

- it can only fly, at one cell per step over anything that is not solid;
- the distance between it and anybody else is the larger of the flat distance and the height between them, so a sword with 5 feet of reach cannot touch a dragon 30 feet up, and its own bite cannot touch the knight either;
- it has the high ground over anybody lower, as a hill would give it;
- leaving the reach of a combatant that it is too high for provokes no strike;
- if it is knocked down, knocked prone or has a speed of 0, it falls to the ground below as `falling` describes, unless it has `hover`.

A flier that flies onto ground at its own height or higher lands there, just as a flier on the ground can fly up onto a cliff. There is no new key: an Engine before 1.114 keeps fliers on the ground, so a package that relies on height declares 1.114.

**In the air** (Capability API 1.354). On any board, the Engine tracks whether each flier is in the air. A flier with no walking speed, or with `hover`, starts in the air; one on the ground takes off with the free Take off move, by flying up, or by a step only its flight takes (over water, or where flying is cheaper than walking), and comes down with the free Land move (only if it has a walking speed) or when it is knocked prone, knocked down or has a speed of 0, unless it hovers. Using Fly down to reach the ground keeps it in the air at ground height until it lands. While it is in the air, the board shows its flying art. A creature action with `whileFlying` is used only in this state (Capability API 1.787).

### Reach, range and areas

**Reach and range.** A weapon row gets them from `combat.attacks[].reach` and `.range`, each a column of that same list or the same number on every row:

```json
"attacks": [
  {
    "list": "attacks",
    "budget": "action",
    "name": "name",
    "toHit": { "ability": { "column": "ability" } },
    "damage": { "dice": { "column": "damage" } },
    "reach": { "column": "reach" },
    "range": { "normal": { "column": "range" }, "long": { "column": "long_range" } }
  }
]
```

A value of 0 in a column means that the row has no such distance, so an ordinary sword can be in the same list as a thrown axe. A row with no reach at all reaches one cell. A creature action uses its own `reach` or `range`, and a catalog ability uses `mechanics.range` (0 is self or touch, which is one cell when it is aimed at somebody else).

A row with BOTH is a thrown weapon: within its reach, an attack is a melee swing, and beyond its reach it is a shot. The shot rules below do not apply to a swing, and a thrown weapon can strike someone who walks past, but a bow cannot.

A creature action may also carry the `area` it lands in, in your own unit: `{ "shape": "cone", "size": 15 }`, with `"friendlyFire": false` to spare its own side. This makes a breath weapon a real cone on a board instead of a number of targets. A sequence has no shape of its own, but the actions it names have their own shapes. A fight without a board ignores the shape and uses `targetCount`, so set both keys on a creature action to cover both cases.

**How far a shape may be sent.** `range` sets this: a ball thrown a hundred feet has a range of 100 feet. With no range, a burst goes off where it is set down, on the actor's own cell, and a cone or a line may be aimed anywhere within the length it draws, because the chosen cell only sets the direction. That holds for a catalog entry's `mechanics.area` as much as for a creature's.

`ranged` sets the penalty for a shot taken beyond its ordinary `normal` distance, or with somebody on the other side in the next cell. Each is `"disadvantage"` or `"normal"`; leave the block out and neither costs anything. A swing is never a shot, so neither rule touches it, and neither does a thrown weapon used within its own reach.

**Areas.** An entry's `mechanics.area` becomes a real shape on the board, aimed at a cell rather than at a creature, and `targetCount` does not apply: the shape decides how many it affects. Everyone standing in the cells is affected, friend and foe, unless the entry says `"friendlyFire": false`.

```
burst, size 1, aimed at X        cone, size 3, aimed right      line, size 3, aimed right
. . . . .                        . . . .                        . . . .
. # # # .                        . . # .                        A # # #
. # X # .                        A # # #                        . . . .
. # # # .                        . . # .
. . . . .                        . . . .
```

A burst is every cell within its size of the cell it was aimed at. A cone runs from the actor toward that cell, as wide at each step as it is far. A line runs the same way, one cell wide. All three stop at anything solid, unless a burst around its user says `throughWalls`. For `box` and `wall`, see [Range and area shapes](ruleset-mechanics.md#range-and-area-shapes).

A line on an entry's `mechanics.area` or a creature action's `area` may carry `width` in the same unit as `size`, rounded to cells with a minimum of one (Capability API 1.128), for example `{ "shape": "line", "size": 60, "width": 10 }` for a 60-foot line that is 10 feet wide; omit it for one cell, and an even cell width puts its extra column on the caster's left.

### Line of sight, cover and height

**Line of sight and cover.** The Engine checks a straight line of cells between the attacker and the target. A wall or a mountain on the line blocks a shot and stops an area from spreading past it, and the target is not on the menu. Water does not block sight: a shot crosses a river, and a line area carries on over it. The Engine's own fights use the same sight test.

Cover is read from where the attacker stands, by the corner lines of the DMG's optional grid rule: from the attacker's best corner, one line to each corner of the target's cell. Three or four lines through a wall or a mountain are three-quarters cover; any line through one, or through ground worth something as cover (woods, ruins), is half; low ground alone is never more than half. A target the attacker cannot see at all has total cover and is not on the menu. Against an attack, a target standing on ground worth something as cover has at least half cover, unless `cover.groundUnderTarget` is `false` (Capability API 1.770). For a save, only what lies between the target and the effect counts.

- `cover.bonus` is what half cover adds to the defense an attack is rolled against, and the log says so.
- `cover.threeQuarters` (Capability API 1.74) is what three-quarters adds; without it, `bonus` serves for both.
- `cover.saves` (1.74) names the saves that cover also helps. It applies against an action's own save, never a save that ends a condition or keeps concentration. Cover is measured from where a burst lands, and from the creature that used the action for anything else. The log mentions this bonus too.
- `cover.creatures` (1.74) makes anybody standing in the way half cover, friend or foe.
- A save whose text says the target gains nothing from cover (5e's Sacred Flame) says `"ignoresCover": true` (1.74), on an entry's `mechanics.save`, a creature action's `save` or an item use's `save`.

**Height.** A board can have height, up to three levels, and every positioned fight walks and sees by it whatever the ruleset says: climbing a level costs one more cell and coming down costs nothing. A step of two or more levels is a cliff that nobody can walk up or down, and nobody can be shoved up it. Ground higher than both the attacker and the target blocks sight. When shooting down from higher ground, low cover in between has no effect. A ruleset adds its own elevation rules with `elevation` (Capability API 1.75, and it needs `distance`):

```json
"elevation": {
  "levelHeight": 5,
  "highGround": "advantage",
  "rangeBonus": 1,
  "falling": { "per": 10, "dice": { "count": 1, "sides": 6 }, "max": 20, "type": "bludgeoning", "prone": "prone" }
}
```

- `levelHeight` is how high one level is in the ruleset's own distance.
- `highGround` is what striking down from higher ground gives an attack roll: `"advantage"`, or `{ "bonus": n }`, taken off the defense the attack is rolled against. Left out, it gives nothing.
- `rangeBonus` is how many cells further a shot carries from higher ground.
- `falling` is what a fall does: somebody shoved off a step of two levels or more lands below and takes `dice` for every `per` of the drop (levels times `levelHeight`), at most `max` dice, of damage type `type`, and then gets the `prone` condition if one is set. The dice are rolled like other damage: added up, or under `dice-pool` counted as successes with soak taken off. A fall is a blow like any other, so it can take someone down or break their concentration. The log says how far they fell. Without `falling`, the log records the fall but it has no effect.

### Strikes at somebody walking away

**Strikes at somebody walking away.** Declare `opportunity.budget` and, when a combatant walks out of the reach of a standing enemy who can act, has that budget and has something melee to strike with, the walk STOPS at that point, and the Engine asks the enemy whether to strike. A strike spends the budget and resolves exactly like the same attack on the enemy's own turn. Declining costs nothing. In both cases the walk then continues from where it stopped and costs movement for every cell crossed, and a strike that takes down the mover ends the walk where they fall. Each enemy gets one chance per walk, however many times the path leaves their reach. `disengage` prevents these strikes for the rest of the turn, and a ruleset without `opportunity` has no such strikes.

This question is a WINDOW, which pauses the whole fight: nothing else happens until everyone asked has answered. The player answers for their party member, choosing the strike or Pass. Whoever plays each other combatant answers for it, and the Game Master answers for a boss it plays. See Windows below.

### What an opponent does with a board

**What an opponent does with a board.** An opponent that the Engine plays compares every cell it can reach with every option it could use from that cell. It counts each strike the walk would provoke against that cell, and prefers not to move when it can already do its best from where it stands. With nothing in reach, it moves closer, using `dash` first if your `standard` list has it. Under `movementCosts`, it compares a walk that costs an action with a strike, and moves closer even when it starts with no movement. It does not spend its last action on a Disengage if it could not then walk away, does not teleport where an affordable walk would work, and does not sprint with a `dash` paid from the walking budget.

**Refusals you may see.** `out-of-reach` (further off than this reaches), `no-line-of-sight` (something solid in the way), `unreachable` (a cell the walk cannot pay for or cannot end on) and `bad-cell` (a shape aimed somewhere it may not be aimed).

## Windows: holding the fight open

Some moments let someone other than the acting combatant respond. The Engine pauses the fight and asks them instead of deciding for them, and that pause is called a window.

These events open a window, and the first two come from things you already declared:

- **Somebody breaks away.** A walk that leaves the reach of an enemy who could strike stops at that step and asks the enemy. See Strikes at somebody walking away, above.
- **Between one turn and the next.** When a turn ends, every opponent holding `signaturePoints` who can afford one of its own `signature` actions is asked whether to buy one, before the next turn begins. Unless `combat.signatureAtTurnStart` is set, this is the only time signature actions can be bought. A signature action is never on a turn menu, including its owner's.
- **A foe's turn starts** (Capability API 1.805). With `"combat": {"signatureAtTurnStart": true}`, everybody holding `signaturePoints` is also asked as an opponent's turn starts, after everything triggered by the start of the turn (conditions, saves, reactions) has resolved and before the opponent acts. A boss can use this to act before a hero's turn, as anticipation does in a generic fight. A lair's actions follow their own schedule and are not offered at this point. Without this key, signature actions are bought only between turns, like 5e's legendary actions. A ruleset using it needs Capability API 1.805.
- **Somebody uses something.** Before it resolves, everybody on the OTHER side holding an entry waiting for that moment is asked, whoever it is aimed at, as long as that entry can reach the user. A standard action or a contest does not open this window.
- **Something is aimed at somebody.** Before it resolves, everybody on the OTHER side it is pointed at who holds an entry waiting for that moment is asked. A friend healing you is not a threat to answer, so a friend's action opens no window.
- **An attack roll hits somebody.** Before its damage, the one it hit is asked, when they hold an entry waiting for that moment. What they take counts for this attack: see The moment after a hit, below.
- **Something has hurt somebody.** After it resolves, everybody it damaged who holds an entry waiting for THAT moment is asked, whoever did it. Being hurt is a fact about you; an entry pointed back at whoever caused it still cannot be pointed at a friend.
- **Somebody falls.** Before the damage and prone, for whoever holds a reaction that reaches the faller and permits its side (Capability API 1.124).

- **Somebody starts their turn.** Before they act, for an entry that reaches them on its target side (Capability API 1.131).
- **A missile is caught.** After the attack, for whoever reduced its damage to nothing (Capability API 1.416).
- **An attack is over.** Hit or miss, for whoever it was made at (Capability API 1.422). [Reactions](ruleset-mechanics.md#reactions) explains these two moments.

The last eight are what a catalog entry, or a creature's own action, asks for by naming the moment it waits for. When one action opens both a `used` and an `aimed` window, the `used` window comes first. If nobody cancels the action, the targets are asked next, and the action resolves after both windows. The `hit` window opens after each roll that hits, and the `harmed` window opens after the whole action is over. Something readied (Capability API 1.288) and, under `symbol-pool`, a player's choice of symbol spends also pause the fight.

Every window works the same way:

- **Nothing else moves while it is open.** The acting combatant waits, the turn does not end and no other window opens, apart from the exceptions under [Not yet](#not-yet). A fall does not land until the action step that caused it has finished, and the Engine asks about further falls afterwards.
- **It asks one at a time**, in turn order, and each combatant is asked once. Passing is always allowed and costs nothing. A combatant with nothing they can use is skipped.
- **The fight continues exactly where it paused.** A walk continues through its remaining cells and costs movement for every cell crossed.
- **The player of each combatant answers.** You answer for your own party member, with the option and Pass on the menu. Whoever plays an opponent answers for it, and a boss played by the Game Master is asked through the Game Master, who may also pass.
- **It is saved with the fight.** A game closed in the middle of a walk reopens with the same combatants still to ask and the same cells still to walk.

You declare nothing extra for the first two events: a ruleset with `opportunity.budget` gets the first, a bestiary with `signaturePoints` gets the second, and a ruleset with neither never has them.

### Saying which moment an entry waits for

**Saying which moment an entry waits for.** Write `mechanics.reaction` as an object instead of `true`:

```json
"reaction": { "on": "aimed", "at": "source", "cancels": true }
```

- `on` is `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` or `attacked`, and it is what puts the entry on that window's menu. The Engine only checks for these eight moments. An entry with `"reaction": true` only says that it is not used on a turn. That does not say when to offer it, so it never appears on a menu.
- `at` is `source` (the default), `target` or `chosen`. `source` targets whoever caused the moment, so nobody is asked to pick a target. `chosen` keeps the entry's own targeting and asks for a target. `target` targets the creature that the moment is about. A `falls` reaction applies to the fallers that were chosen.
- `cancels` prevents the paused action from happening. Only a `used` or `aimed` entry may use it, because a moment that has already happened cannot be cancelled, and a hit has already been rolled.
- `against` limits the entry to reacting to things used from certain catalogs: `"against": { "catalogs": ["spells"] }` answers a spell and nothing else. An action with no entry behind it (a weapon on a list, a creature's own action) comes from no catalog, so it never triggers an entry that names catalogs. It can also name `entries` or `actions` (both below) or `qualities` (see [Reactions](ruleset-mechanics.md#reactions)). Without `against`, the entry reacts to anything.

Also give the entry a `budget`, or it spends the list's default. A reaction usually has its own budget, which stops a combatant from using several reactions in one turn.

**The action's cost is spent before anybody is asked.** Cancelling stops the action from happening but does not refund its cost: the budget and pool points are already spent. A ruleset cannot declare a refund yet.

Write a counter like this. On a board, it only works against a combatant within its `range`:

```json
"mechanics": {
  "kind": "utility",
  "range": 8,
  "free": true,
  "cost": [{ "pool": "luck", "amount": 1 }],
  "reaction": { "on": "used", "cancels": true, "against": { "catalogs": ["knacks"] } }
}
```

**A counter that reaches only so high** (Capability API 1.116). With `"upTo": "paid"`, a cancelling `used` reaction only stops things paid for at the same level as the reaction or lower. `"above": { "check": <value>, "dc": 10 }` adds a check that can still stop something of a higher level, against `dc` plus that level. For example, 5e's Counterspell stops a spell of its slot level or lower, and needs a spellcasting ability check against 10 + the spell's level for higher spells. It upcasts like any spell:

```json
"reaction": {
  "on": "used",
  "cancels": true,
  "against": { "catalogs": ["spells"] },
  "upTo": "paid",
  "above": { "check": { "abilityModFromField": "spellcasting_ability" }, "dc": 10 }
}
```

The level of anything paid for is the level of the pool it was paid from: a pool's own `level`, a value read off its holder's sheet, when it says one (5e's pact slots, cast at the warlock's slot level), and otherwise the pool's position in its group, the first pool being 1. A spell from a creature's `spellcasting`, or from an item whose `use` sets a `level`, counts at that level. Anything else that cost nothing, or came out of a pool in no group, is level 0, so every such counter stops it. The check uses the fight's dice and the reacting combatant's condition modifiers on checks. A `dice-pool` fight has no DC to meet, so it refuses `above`. A creature without a sheet writes its check as `{ "const": n }`. When a reaction tries to stop something of a higher level, the log shows the level and the roll, followed by the usual line if it succeeds. Without `above`, a higher-level action is not stopped, and the reaction's cost is still spent.

**The moment after a hit.** Write Shield, a Parry or Uncanny Dodge as a `hit` entry. The attack pauses after its roll, and the target is asked before any damage is dealt. The reaction counts against that attack. The attack is not rolled again, but the same roll is compared with the target's new defense, so a condition that adds to defense can turn the hit into a miss, and a natural face that always hits still hits. A reaction can apply a condition that lasts for one attack (`endsAfter: "attacked"`). It covers this attack, including its damage, and then ends. To write "halve that attack's damage", apply `resist-all` for one attack.

```json
"mechanics": {
  "kind": "buff",
  "targets": "self",
  "budget": "reaction",
  "reaction": { "on": "hit" },
  "applies": [{ "condition": "shielded", "duration": { "rounds": 1, "at": "turn-start" } }]
}
```

The attack then continues where it paused: the rest of its targets, and, for a creature's action made of other actions, the rest of its parts. Each roll that hits a combatant with such a reaction pauses in the same way, and a fight saved while the window is open reopens in the same state. An attack made inside a window (a signature action or a reaction) does not pause, but a strike at somebody walking away does (Capability API 1.243). When the window opens, the log shows the roll and the defense it was compared with. If the reaction changed the defense, the log also says whether the attack now misses. Opponents that the Engine plays use a reaction that raises defense only when it turns the hit into a miss.

A package that names a moment needs Capability API 1.33, and one that uses `used` or `against` needs 1.44. One that waits for `hit` needs 1.46.

### Answering one spell, or only some blows

**Answering one spell by name** (Capability API 1.117). `against` may name `entries` as `<catalog>/<entry>` beside `catalogs`, and a match with either one triggers the reaction. `also` offers the same reaction at up to three more moments, each with its own `against`. A condition's `noDamageFrom` prevents all damage from the listed entries to its holder while the condition lasts, whatever the damage type. 5e's Shield is taken when an attack hits and when Magic Missile is aimed at its caster, and under it Magic Missile does nothing:

```json
"reaction": {
  "on": "hit",
  "also": [{ "on": "aimed", "against": { "entries": ["spells/magic-missile"] } }]
}
```

```json
{
  "condition": "shielded",
  "modifiers": [{ "to": "defense", "flat": 5 }],
  "noDamageFrom": ["spells/magic-missile"]
}
```

Only the first moment may cancel, so a reaction that cancels has no `also`. The catalog an entry names has to be one the ruleset has. A name that is not in that catalog never triggers the reaction. The log shows damage prevented this way as immunity.

**Answering only some blows** (Capability API 1.118). A `hit` moment may say `"blow": "melee"` or `"blow": "ranged"`. A blow is melee when its target is within the weapon's reach, so a dagger thrown from afar is ranged and the same dagger used next to its target is melee. A weapon with a reach and no range is always melee, and one with a range and no reach is always ranged. In a fight with no board, a weapon that has a reach counts as a melee weapon. `"seesSource": true`, on any moment except `falls`, offers the reaction only while its holder can see whoever caused the moment. This needs a line of sight between them on the board (without a board, everyone sees everyone). A combatant who has used the Hide standard action cannot be seen until the start of their next turn or, with `combat.hiding`, for as long as [Hiding and searching](ruleset-mechanics.md#hiding-and-searching) says. 5e's Parry is both:

```json
"reaction": { "on": "hit", "blow": "melee", "seesSource": true }
```

Both keys may also be written on a moment in `also`, and `blow` only on a `hit`, `aimed` or `attacked` one.

### Falls, allies, targets and turn starts

**Catching a fall** (Capability API 1.124). A reaction on `falls`, including one in `also`, reacts to a creature falling off a ledge or a flier being forced to the ground, before the fall deals damage or knocks it prone. Its range and target side are checked against the faller, and its effect applies to that creature. For Feather Fall, give the entry these mechanics and declare `feather_falling` in the sheet's live conditions:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 60,
  "budget": "reaction",
  "cost": [{ "pool": "slots_1", "amount": 1 }],
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

Its `combat.conditions` entry is `{ "condition": "feather_falling", "fallsSafely": true }`. While held, this condition prevents falling damage and the prone condition a fall would apply; it does not remove a condition that caused the fall. Use `targets: "self"` for a reaction that only covers the caster's own fall. A fall has no source entry, so its reaction cannot carry `cancels`, `blow`, `seesSource` or `against`. A single-target entry asks about each fall separately. The condition only affects the landing. The Engine does not track a slowed descent.

**Answering for another creature** (Capability API 1.131). `for` is `self` by default. `ally` excludes the holder, while `any` includes them. Both ask holders on the target's side who are within `within` (required), in the catalog's distance unit, and only on `aimed` or `hit`. These keys also work on each `also` moment. `seesSource` still requires sight of the attacker. In this example, Protection puts `own-attacks-disadvantage` on the source before the attack dice are rolled. Its `this-action` duration ends when the action resolves or is cancelled. Without an explicit range to the source, a bystander's reaction can reach that source, and `within` measures the distance to the protected creature. Declare `protected_attack` on the sheet and give its combat condition that effect:

```json
{
  "kind": "debuff",
  "targets": "enemy",
  "budget": "reaction",
  "reaction": { "on": "aimed", "for": "ally", "within": 5, "at": "source", "seesSource": true },
  "applies": [{ "condition": "protected_attack", "duration": "this-action" }]
}
```

**Putting the answer on the target.** `at: "target"` applies the reaction to the attacked creature, while `source` is still the attacker. In this Shield Guardian example, the amulet wearer is an ally within 5, and `parrying` grants `+2` defense. After the reaction, the paused hit is checked against that ally's new defense:

```json
{
  "kind": "buff",
  "targets": "ally",
  "range": 5,
  "budget": "reaction",
  "reaction": { "on": "hit", "for": "ally", "within": 5, "at": "target" },
  "applies": [{ "condition": "parrying", "duration": "this-action" }]
}
```

**At the start of a turn.** `on: "turn-start"` asks when a creature on the entry's target side starts its turn within range, before that creature acts. That creature is the `source`. A harmful entry reacts to the other side, and a helpful entry reacts to its own side. It cannot carry `cancels`, `blow`, `against` or `upTo`. The Unnerving Mask creature action asks for a Wisdom save; a one-round duration counted on the affected creature's turns lasts through this turn and expires at its end (leave `of: "source"` out):

```json
{
  "id": "unnerving_mask",
  "name": "Unnerving Mask",
  "range": 30,
  "budget": "reaction",
  "reaction": { "on": "turn-start", "at": "source", "seesSource": true },
  "save": { "save": "wis_save", "difficulty": 14, "onSuccess": "negates" },
  "applies": [{ "condition": "frightened", "duration": { "rounds": 1 } }]
}
```

**Cancelling on a save.** `cancelSave: { save, dc }` requires `cancels`; the holder rolls with its usual save modifiers. Success cancels, failure lets the original action resolve, and both outcomes spend the reaction. `against.actions` names one to twelve stat-block actions, matching the whole name case-insensitively (at most 80 characters each). Rock Catching models catching the rock by cancelling the whole attack, including all its damage, rather than only its bludgeoning damage. Save ids are those of your ruleset (`dex` here; `dex_save` in the bundled 5e example):

```json
{
  "on": "aimed",
  "cancels": true,
  "cancelSave": { "save": "dex", "dc": 10 },
  "against": { "actions": ["Rock"] }
}
```

**Catching several fallers.** A `falls` entry with `targetCount` greater than one can target all eligible creatures falling from one blow or effect, within range and on its target side. The menu and director select all eligible creatures up to the count by default, nearest first, and the player can change the selection. A later fall is a separate event. Feather Fall uses the same `fallsSafely` condition as above:

```json
{
  "kind": "buff",
  "targets": "ally",
  "targetCount": 5,
  "range": 60,
  "budget": "reaction",
  "reaction": { "on": "falls" },
  "applies": [{ "condition": "feather_falling", "duration": { "rounds": 10 } }]
}
```

## Not yet

The Engine does not do the following, so your ruleset should not claim that it does. If your rules need one of these, or anything else the Engine can't do yet, [open an issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) on the Marinara Engine repository and say what your rules need.

- **The board is limited.** A flier cannot pass a solid cell at any height, unless a condition's `passesObjects` lets it. A creature only moves by its own walk, a mount's walk, a teleport, a push (from a contest, an entry, a creature's action, a zone or a board event), or by being dragged or carried.
- **A contest's roll opens no window.** The roll cannot be reacted to, but a fall or damage it causes can.
- **An entry may wait for eight moments only**, `used`, `aimed`, `hit`, `harmed`, `falls`, `turn-start`, `caught` and `attacked` (see Windows, above). An entry can only ask for these moments. The other windows, such as somebody breaking away and the pause between two turns, are opened by the fight itself. There is no moment for a save being rolled or for a death.
- **Windows rarely chain.** The fight has one window at a time, so most things done inside a window open no other: damage from a reaction opens no further window, and an attack made as a reaction or a signature action does not pause when it hits. The exceptions are a catalog entry used as a reaction, which the other side can respond to (so a counter can be countered), a strike at somebody walking away, which pauses when it hits, and a legendary cast, a lair action or something readied, which open windows as they would on a turn. A fall caused during a window that can be reacted to waits until the window closes, and is then asked about.
- **Only an attack roll is a hit.** Something that does damage without an attack roll (darts that hit automatically, an area everyone saves against) opens no `hit` moment.
- **Damage modifiers only apply to attack hits.** A reaction can put a damage modifier on its holder or halve incoming damage with `resist-all`, but damage modifiers never change a save-only effect unless they set `alsoUnrolled`.
- **Nothing is refunded.** A cancelled action's cost stays spent.
- **The `modifiers` of a condition can only change these values:** defense, attack rolls, attacks against its holder, saves, the difficulty of the saves its holder calls for, checks, checks to find its holder, speed, health maximum, damage dealt and damage taken. The same list applies to levels and item effects. A condition's other keys (see [Ruleset Entry Mechanics](ruleset-mechanics.md)) change more, such as ability scores and size. Damage modifiers change attack hits only; they add to save-based damage or automatic hits only when they set `alsoUnrolled`.
- **A creature written in plain numbers has no wound track.** On a ruleset whose health is a track, such a creature still loses points. Give it a `sheet` so that hits mark boxes, after its own `resist`, `vulnerable` and `immune` apply.
- **A rider applies automatically.** `on` has one value, `hit`, so the first qualifying hit in the period gets the rider, and you are never asked whether to use it.
- **Initiative that attacks move has limits.** A spending blow rolls only the initiative number, so no weapon changes it, including the weapon's `floor`. Only a target's soak reduces a taking blow, and only its hardness stops a spending one. A crash ends after a fixed number of turns, however far below the line the number fell. An attack made in a window (a strike at somebody breaking away, a reaction or a signature move) uses the first style.
- **An invented opponent soaks nothing and has no hardness.** A creature that the Game Master invents for one fight in plain numbers is limited by your threat scale, which does not define soak or hardness, so the creature has neither. One written as a `sheet` reads both off its sheet.
