# Ruleset Design Guide

<a id="ruleset-creators-guide"></a>

Use this page to plan a Game mode ruleset for your own tabletop system before you open the reference pages. It explains how the parts of a ruleset fit together, which choices matter most, and what we learned converting 16 very different systems. To start, try and share a ruleset file, and for the reference pages in reading order, see [Writing Game Mode Rulesets](writing-rulesets.md). Every section below links the page it summarises.

The Engine rolls every check, applies every sheet change and can run whole fights by your rules. You design by filling in mechanics the Engine already knows. If your system needs something the Engine is missing, [open an issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) on the Engine repository and say what your rules need.

A number in brackets after a key, such as (1.135), is the Capability API minor that added it. A package that uses the key declares that minor or newer. Where no number is shown, the linked reference page gives it (see [Versioning, testing and publishing](#versioning-testing-and-publishing)).

Two terms are easy to mix up:

- **Turn-based**, **Tactical**, **Choose Your Action** and **Narrated** are _combat types_ (`combat.styles` in a ruleset file, where Turn-based has the id `classic`). A combat type decides how a fight is played: from a menu, on a board, as a few big choices, or in the story. Choose Your Action needs a ruleset with a `cya` block, or Marinara's own MRPG classes. [Choose the combat types for your ruleset](#choose-the-combat-types-for-your-ruleset) explains all four.
- **Marinara's own rules** are what a game uses when it has no ruleset. A ruleset replaces them.

## Anatomy of a ruleset

A ruleset is one JSON file, validated whole on import. Bigger rulesets split their catalogs and translations into a package file. [Writing Game Mode Rulesets](writing-rulesets.md) has what you need to begin:

- the [example files](writing-rulesets.md#start-a-ruleset) to copy, and the `$schema` line that gives your editor autocomplete and typo checks
- [Parts of the file](writing-rulesets.md#parts-of-the-file): every top-level key, the size limit and the id rules
- the [package file](writing-rulesets.md#as-a-package-file), and where each kind of shared ruleset is filed

Two rules shape a design from the start. Keep ids stable once you publish, because saved characters, other rulesets that borrow your catalogs, and experience overlays all point at them. And anything that reaches the model (names, labels, Game Master text) is one line, with no square brackets and no `{{` or `}}`.

## Checks, dice and the sheet

Your first and biggest decision is `resolution.kind`, because everything else is read through it. The Game Master only names a skill and a difficulty. The Engine rolls, does the arithmetic using the sheet, and tells the model the result, so never write Game Master text that asks the model to do math.

| Kind           | How it rolls                                                                                                                             | Systems it fits                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `dice-sum`     | Roll dice, add sheet numbers, meet or beat a difficulty. Custom faces, open-ended chains and exploding dice are supported                | d20 games, 2d6 plus stat, Fate (4dF as faces −1/0/+1), Rolemaster  |
| `dice-pool`    | Throw a number of dice from the sheet and count those that reach a target. The target can come from the sheet, per check, above or below | World of Darkness, Exalted, Shadowrun-likes, Lasers & Feelings     |
| `dice-highest` | Throw a pool and read the highest die, or add the top few. A zero-dice rule and a second "dark" set are supported                        | Blades in the Dark and other Forged in the Dark games, Trophy Dark |
| `roll-against` | Roll at or under (or over) the sheet's number                                                                                            | Call of Cthulhu, GURPS, BRP, old-school X-in-6                     |
| `symbol-pool`  | Build and upgrade narrative dice, cancel opposing symbols                                                                                | Genesys and similar                                                |

Then add what your system needs. All of it is in [Ruleset Checks](ruleset-checks.md):

- **Outcome bands** (`resolution.outcomes`, 1.135): two to eight labelled results by margin, by total, or (on an at-most `roll-against` check) by a fraction of the target, such as degrees of success, "success at a cost" or hard and extreme successes. Each band can carry a line telling the Game Master what it means at the table. This was the most widely needed feature across the systems we converted.
- **Checks that roll their own way** (`resolution.overrides`, 1.140): a few skills on different dice, such as thief skills on d100 and Open Doors on d6 in a d20 game.
- **Spending to change a roll** (`resolution.spend`) and free rerolls (`resolution.reroll`): willpower for a success, Luck, hero points. `perCheck` caps what one roll can buy, so a full pool cannot buy a sure thing.
- **A charm that changes a roll**: put `mechanics.check` on the catalog entry a character picked, bought with that entry's own cost.

**What a check cannot do yet.** Opposed pools (two rollers compared) and sum pools with a wild die, as in OpenD6. See [What a ruleset can and cannot do](writing-rulesets.md#what-a-ruleset-can-and-cannot-do) for how to ask for a new resolution kind.

**The sheet** ([Ruleset Sheets](ruleset-sheets.md)) holds abilities, skills, fields, lists and derived values, plus live state the Engine changes in play:

- **Pools** such as hit points, willpower, motes or spell slots, spent and restored by sheet commands and rests.
- **Tracks** such as stress, Ruin or XP, with triggers when they fill.
- **Wound tracks**, for health that is named levels or numbered boxes instead of a number, with penalties on rolls.
- **Live states** such as a form, a stance or anima, which can change rolls while they are active.
- **Party sheet and clocks**: a crew, ship or shared story points, and progress clocks (4, 6 or 8 segments by default, any size from 2 to 12).

The Game Master changes the sheet through sheet commands the Engine teaches it automatically, using your own ids, so you do not explain them in `gm.sheetGuidance`. Permanent advancement (XP, new dots, level-ups) uses catalog sheet commands; see [Ruleset Catalogs](ruleset-catalogs.md).

**Making characters.** The [character builder](ruleset-character-builder.md) walks a player through steps you define: origin and class, scores (rolled, bought or assigned), proficiencies, spells, gear and starting coin, with legality checks and shared party creation. Catalogs can borrow another installed ruleset's catalog with `from` (1.220), so a 5e variant can reuse the SRD's creatures and spells instead of copying them.

**Game Master text.** `gm.checkGuidance` and `gm.sheetGuidance` (1,500 characters each) are sent every turn, so keep them tight. `gm.worldGuidance` is read once, when the world is made ("no gunpowder", "magic is rare"). `gmReference` holds up to 16,000 characters of fuller rules in the stable system prompt. `gm.sheetSummary` picks what the model sees per character, and everything there costs tokens every turn. Write all of it in your own words, never copied rulebook text.

## Combat

Two decisions come first: which combat types your ruleset offers, and how deep its rules go into a fight.

### Choose the combat types for your ruleset

A game on your ruleset is played in one of four combat types. The player chooses one when they create the game, and you decide which ones they can choose from. Read this section before you write `combat.styles`, or give it to the agent that writes the ruleset for you.

| Combat type | What the player does | Who applies your rules | Block it needs | Id |
| --- | --- | --- | --- | --- |
| **Turn-based** | Chooses actions from a menu, in turn order, with no board | The Engine, from your `combat` block | `combat` | `classic` |
| **Tactical** | Moves fighters on a board of squares or hexes and chooses actions | The Engine, from your `combat` block | `combat` with `distance`, and movement on the sheet or creatures | `tactical` |
| **Choose Your Action** | Chooses one action with real consequences, and the target may answer it | The Engine, from your `cya` block | `cya` | `cya` |
| **Narrated** | Writes what their character does in the normal chat | The Game Master, helped by the sheet, your checks and the Engine's dice | None | `narrated` |

**Turn-based** resolves every attack, save, cost and condition with your numbers but does not track where anyone stands.

- **Choose it when** fights have turns or rounds, attacks and defenses are rolled, characters spend resources to do more, and distance is a rough idea such as "close" or "far". It also suits rules where everybody declares an action before anybody acts, and rules with named ranges instead of measured ones.
- **Leave it out when** important abilities depend on exact positions. Areas, reach, flanking and movement have no effect without a board.

**Tactical** adds a board to the same rules. The Engine measures movement, range, cover, areas and who is next to whom.

- **Choose it when** your rules measure distances in feet, meters, squares or hexes, and many abilities push, surround, block, take cover or hit an area.
- **Leave it out when** your rules never say how far somebody can move, or a fight should be over in a few rolls. A board makes a short fight long, and an ability with no use for position gives the player nothing to do on it.

**Choose Your Action** treats a fight as a short series of important decisions. The player chooses an action and a target, sees the odds and the cost, and the target may dodge, fight back or take cover. One roll can settle a lot, and it can cost the winner something too.

- **Choose it when** one roll covers a whole exchange, being hurt means marks, consequences or conditions more than a long health bar, players can concede, push their luck or pay to change a result, or enemies are dangers to overcome and may have no health at all. It suits horror, investigation and drama.
- **Leave it out when** your fights are built on long lists of attacks, spells and per-turn resources. Turn-based shows those better.

**Narrated** has no battle screen. The player writes, and the Game Master tells the fight in the story. If your ruleset has a `combat` block and a bestiary, the Engine still rolls the party's attacks from their sheets, chooses what each enemy does, writes the wounds and costs on the sheets, and counts the health of the enemies.

- **Choose it when** fights are rare, quick or part of the scene, and a character does one or two clear things in a round. It also suits a ruleset that has no combat rules of its own. Offer it beside another type too, because some players want the story without a battle screen.
- **Leave it out when** a turn is made of several small actions, characters often react outside their turn, a roll often buys a small bonus or penalty for somebody else's next roll, or distance decides what is possible. The Game Master tells one scene in each reply, so small steps, reactions and short-lived bonuses get lost, and there is no board to measure on.

**Quick test.** Go through these questions in order. The first "yes" is your main combat type:

1. Do most abilities stop making sense without a map? Use Tactical.
2. Does a turn have several parts to spend, such as actions, points or spells? Use Turn-based, and add Tactical if your rules also measure distance.
3. Does one roll decide a whole exchange, with a cost or consequence? Use Choose Your Action.
4. Does your ruleset have no combat rules? Use Narrated.

Then add every other type that your rules can play honestly. Limit your ruleset to one type only when the others would break or hide its rules, because each type you leave out is one fewer way for players to use your ruleset.

**Write the limit.** Add the ids as `styles` to the `combat` block you already have. The block still needs its other keys, such as `kind`, `health` and `defense`. For example, a ruleset for fights without a board adds:

```json
"styles": ["classic", "narrated"]
```

- Without `styles`, a ruleset with a `combat` block offers Turn-based, Tactical and Narrated, and Choose Your Action if it also has a `cya` block. A Tactical game has no board if `combat` has no `distance`.
- A ruleset with a `cya` block and no `combat` block offers Choose Your Action and Narrated. It needs no list.
- A ruleset with both blocks always offers Choose Your Action, even if `styles` leaves it out. To leave it out, remove the `cya` block.

[Which styles a game may play](ruleset-combat.md#positions-a-fight-on-a-board) has the exact rules, such as what happens to games saved on a type you leave out. The keys of a `cya` block are listed under [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights). To check your choice, play the same fight in each type you list. If the player often has nothing useful to choose, or the Game Master has to correct the result, leave that type out.

### Choose how deep your rules go

A ruleset takes part in fights at one of four depths. You can start shallow and go deeper later. Pick by how much your system's identity lives in its fights.

| Depth          | What you write                                                                        | What happens in a fight                                                                                                                                   | Good for                                                          |
| -------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| None           | No `battle`, `combat` or `cya` block                                                  | Marinara's own Turn-based or Tactical combat builds the fighters itself. The sheet is untouched                                                              | Narrative systems where fights are fiction                        |
| Lend the sheet | A `battle` block: health pool, optional energy pool, spell slots, up to 8 skill lists | Marinara's math and dice, but each health bar starts as full as the health on the sheet, and the result is written back                                  | Light systems that want consequences to stick                     |
| Your own rules | A `combat` block                                                                      | Your dice resolve every attack, save and contest. Opponents come from your bestiary or threat scale, and every cost is written to the sheet as it happens | Crunchy tactical systems (5e, Pathfinder, Storyteller, Genesys)   |
| Few, big rolls | A `cya` block                                                                         | One action at a time, an answer from its target, and your dice decide. Harm can be health, boxes, consequences or steps of a danger                       | Horror, investigation and drama                                   |

**The `combat` block** configures one of three kinds built into the Engine: `attack-vs-defense` (dice against a defense number), `dice-pool` (your pools, counting successes) or `symbol-pool` (narrative dice with spends, 1.382). The essentials are `health` (a pool counted down, a wound track marked, or a plain track that fills up, 1.383), `defense`, `initiative`, `attackRoll` (for `attack-vs-defense` only; the other two refuse it), an action `economy`, and the lists that become `attacks` and `abilities`. A small block can be about 25 lines; the trimmed Ember Roads block in [Ruleset Combat](ruleset-combat.md#combat-a-fight-your-own-rules-resolve) is a good template.

Beyond the essentials, add what your system needs:

- **Conditions**, with effects from a closed list, such as changes to defense, attack rolls, saves, contests, speed, maximum health, and damage dealt and taken.
- **Saves**, concentration, dying rules, and reactions that trigger in **windows** (an entry can wait for `used`, `aimed`, `attacked`, `hit`, `harmed`, `caught`, `falls` or `turn-start`).
- **Contests** for grabbing, shoving and breaking free.
- **Creatures**: a bestiary catalog the fight reads, with stat blocks, actions, senses and spellcasting. A **threat scale** lets the Game Master invent an opponent for one fight, and `combat.threat.budget` (1.803) builds encounters to an experience budget per difficulty.
- **Entry mechanics** on catalog entries: area shapes, lasting zones, walls, summons, cures and senses. See [Ruleset Entry Mechanics](ruleset-mechanics.md).

**Turn-based or Tactical.** Your own fights get a board only if `combat` declares `distance` (`label`, `perCell`) and the sheet or creatures give movement. Without them, a Tactical game still plays your rules without a board (theatre of the mind). If your rules depend on position (areas, reach, flanking), set `"styles": ["tactical"]` (1.379) so every game on your ruleset has a board.

**Creature art** is separate from rules: a [creature pack](writing-creature-packs.md) (`.creatures.json`, easiest made in Pixelforge) draws your bestiary on the Tactical board by matching creature ids. Anything without art keeps a token.

**Known limits** are listed under [Not yet](ruleset-combat.md#not-yet). The limits that conversions ran into most often were opposed defence rolls (Dodge and Fight Back, Parry and Block), hit locations, side initiative, and reactions to reactions. The Game Master narrates those alongside the Engine's fight.

## The fight AI: minds, temperaments and who plays opponents

The Engine plays every opponent and AI companion nobody else controls, with no model call per turn. It is ruleset-neutral: we tested it on Storyteller, Exalted, old-school, Call of Cthulhu, GURPS and Genesys conversions as well as 5e. It works without any of the keys below; those keys make each creature fight in its own way. All are in [Ruleset Entry Mechanics](ruleset-mechanics.md), and the design is in [Game Mode combat AI](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-combat-ai.md).

| Key                                                               | What it controls                                                                                                                                                                                                          | API            |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `mind` on a creature, or `combat.minds` tiers keyed on an ability | How smartly it fights: `mindless`, `instinct`, `cunning`, `tactical`, `genius`. Beasts default to instinct, constructs and oozes to mindless                                                                        | 1.761          |
| `behavior.temperament`                                            | How it fights: reckless, cautious, opportunistic, protective, supportive, disciplined, cowardly, patient, methodical, coordinated                                                                                         | 1.763          |
| Story-only temperaments                                           | `fanatical` (never breaks), `arrogant` (holds back, takes to the air when legendary and losing), `territorial`, `cruel`, `honourable` (offers the party Surrender), `hungry` (drags a victim away). Never assigned at random | 1.778 to 1.784 |
| `behavior.role`                                                   | bruiser, bulwark, skirmisher, marksman, spellcaster, supporter, controller, `solo` (1.776). If omitted, assigned from its abilities                                                                                            | 1.763          |
| `behavior.targets`, `opens`, `pack`, `ambush`                     | Target priorities, an opening move, pack tactics, waiting in hiding                                                                                                                                                       | 1.763          |
| `behavior.shifts`                                                 | A temperament that changes when bloodied, an ally falls, the leader falls or it is cornered                                                                                                                                 | 1.779          |
| `combat.morale`                                                   | When and how foes make morale checks (2d6 under a score, or a save), and who surrenders                                                                                                                                    | 1.762, 1.775   |
| `gm.opposition: "game-master"`                                    | The Game Master plays every opponent, picking from the Engine's legal options, with the Engine as fallback                                                                                                                | 1.774          |

`behavior` can go on the whole `combat` block, on a creature type, or on one stat block, each overriding the one before. Examples from the SRD: a wolf `{"targets": ["wounded"], "pack": true}`, a goblin `{"temperament": "cowardly", "targets": ["weakest"]}`, a ghoul `{"ambush": true}`.

**For board fights the AI needs** `combat.distance`, movement (`combat.economy.movement` or a creature `speed`), a `range` on ranged attacks and weapon rows, and an `area` on anything that hits an area. Without a range, a pistol only works at arm's length. Without areas, the AI never spreads out.

**Narrative systems.** By default the Engine plays ordinary foes and the Game Master plays bosses. For a system whose opposition is fiction rather than damage (Fate, Blades, Trophy, Lasers & Feelings), `gm.opposition: "game-master"` lets the model play every opponent in character. It only takes effect in a game set up with **GM directs bosses** on (the default), because that is the player's consent to model calls during fights.

**Without a combat block**, your games still get morale in Turn-based and Tactical fights: each non-boss, non-mindless foe gets a 2 to 12 score from its mind and temperament, and intelligent foes may surrender. The encounter writer can mark a side's `leader`.

**Party temperament.** Each party member gets a temperament from their Description when a game starts, and it changes only for story reasons at the end-of-session review. AI companions fight by it. A ruleset does not set it, but your Game Master text can refer to it.

## Layers, overlays and migrations

Three mechanisms change a ruleset without forking it. Use a layer for a variant the player picks, an overlay for content that belongs to one adventure, and a migration when you reshape the sheet.

**Layers** (`layers`, up to 12) are toggles in the new game wizard, fixed for that game's life. A layer can only narrow or replace what your ruleset has, or add text, never add rules:

- append Game Master guidance (`gm.guidance`, `gm.worldGuidance`; 4,000 characters per layer);
- remove values from an enum field, replace the difficulty ladder, or hide catalog entries by a declared filter;
- remove coins (1.64), remove market sellers, mark items unsold, or swap loot tables (1.813);
- declare `conflicts` with other layers.

A layer cannot add a field, value, skill, pool, rest, seller or loot table, change the resolution kind, or touch combat numbers. Characters keep anything a layer removes. The SRD's **Low magic** layer is a good model: spells capped at 5th level, magic items seldom found and never sold in shops, high-magic creatures kept out of random encounters, and world guidance asking the Game Master to explain why magic is rare. Other authors may copy it. Layers written for somebody else's ruleset are not supported yet.

**Overlays** (1.355) let an experience's map pack add creatures, conditions, sheet conditions, items and tracks (1.367) to your ruleset while that experience is on. Keep adventure-specific monsters and loot in an overlay, not in your base ruleset. An overlay that reuses one of your ids, or does not fit, is ignored entirely, which is another reason to keep ids stable. Reference: [ruleset overlays](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/optional-agent-packages.md#capability-api-1355-ruleset-overlays).

**Migrations** (`sheet.migrations`, 1.77) say how saved characters move when you rename a field, split one level into per-class levels, or split a pool. Adding things needs no migration; raise `sheet.version` when the sheet's shape changes. Reference: [Layers, Translations and Migrations](ruleset-layers-and-translations.md).

## Translations

Write the ruleset in English and ship each other language as its own translation file (1.811). Translations are display only: rules, sheet commands and everything the Game Master is told stay in English, so a translation can never break a game.

A translation is keyed by the English string, word for word:

```json
{
  "_meta": { "locale": "ru", "direction": "ltr" },
  "package": { "name": "5e (SRD 5.1)" },
  "ruleset": { "Prone": "Лежащий", "Fire Bolt": "Огненный снаряд", "Goblin": "Гоблин" }
}
```

- Language codes match the Engine's own (`ru`, `pt-BR`, `zh-Hans`). A missing or empty string shows in English, and `pt-BR` falls back to `pt` first.
- **In a shared package file**, put them at `locales/<language>.json`, up to 40 of 8 MB each. Importing keeps only the Engine's current language; to switch, change the language and import again.
- **In the official catalog**, each language is a separate pack, `<id>-<version>.<language>.json`, listed under `locales` in the catalog entry with its URL, sha256, size, and a translated store name and description. The Engine downloads only the pack for its current language and swaps it when the language changes. Shipping all 11 SRD languages inside one file grew the download from 7 MB to 34 MB, which is why packs are separate.
- A corrected translation does not need a new `version`.

The SRD package ships 11 languages this way and is the model to copy. Reference: [Translations](ruleset-layers-and-translations.md#translations).

## The 5e (SRD 5.1) package: a full-size example

The [ruleset-5e-2014 package](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014) in Marinara-Agents uses nearly every feature on this page, so look there when you want to see a key in real use. Things worth copying:

- **Layout**: `ruleset.json` plus one file per catalog under `catalogs/` (creatures, spells, magic items and more), built into a `.ruleset.json` package. Its README and MODELING.md explain how each rule was modelled.
- **Licensing**: CC BY 4.0 attribution under `license`, a "not affiliated" line, and no trademarked product names anywhere.
- **Full combat**: a d20 `attack-vs-defense` block with action, bonus action and reaction budgets, concentration, reactions such as Shield and Counterspell, a board, a full bestiary with minds and temperaments, and an encounter budget.
- **Builder**: race, class, rolled or bought scores, proficiencies, spells and starting gear.
- **A layer** (Low magic) and **11 translations** as on-demand packs.
- **Stable ids**: other rulesets borrow its creatures and spells, so its ids never change.
- **Regression tests** run as their own CI job on every change.

If your system is a d20 variant, consider borrowing its catalogs with `from` (1.220) rather than copying them.

## Designing similar systems: what the conversions taught us

We converted 16 systems from a community collection to this format, from rules-light story games to Rolemaster. The biggest lesson: a ruleset here is enforced, not suggested. The Engine rolls every check and applies every sheet change, so anything you leave to "the GM will handle it" is genuinely unhandled. Decide early what the Engine owns and what the Game Master narrates.

| System family      | Examples                            | Resolution     | Keys that made it work                                                                                                       | Left to the Game Master                                                      |
| ------------------ | ----------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| d20 and d% crunch  | 5e, Pathfinder 2e, Rolemaster       | `dice-sum`     | Outcome bands for degrees of success; `openEnded` and `unmodified` for Rolemaster; `gmReference` for big tables              | Pathfinder's non-stacking bonus types; Rolemaster's crit tables beyond bands |
| Old-school         | OSE                                 | `dice-sum`     | `resolution.overrides` for thief skills (d100) and X-in-6 (d6); 2d6 morale                                                   | Side initiative (played as individual)                                       |
| Roll-under         | Call of Cthulhu 7e, GURPS Lite      | `roll-against` | `against`, bonus and penalty `tens` dice, critical faces, hard and extreme bands                                             | Opposed Dodge, Fight Back, Parry; GURPS hit locations                        |
| Storyteller pools  | V20, W20, Exalted 3e, Exalted WoD   | `dice-pool`    | Wound tracks with penalties, live states (forms, anima), overrides for 1s that do not cancel, a pool-based `combat` block    | Area Disciplines and Gifts unless written as entries                         |
| Forged in the Dark | Blades in the Dark, Trophy Dark     | `dice-highest` | `keep`, `zeroDice`, a `dark` dice set, bands (6 / 4 to 5 / 1 to 3), tracks with `onFull`, clocks, a party sheet for the crew | Fights, through `gm.opposition: "game-master"`                               |
| Stance pools       | Lasers & Feelings, an original game | `dice-pool`    | `target` read off the sheet, `stances` (under or over), `exact` for an exact match, a party sheet for the ship               | Fights, as fiction                                                           |
| Fate               | Fate Core                           | `dice-sum`     | Custom faces for 4dF, bands for a tie and success with style                                                                 | Invokes and compels as story; fights as fiction                              |
| Narrative dice     | Genesys                             | `symbol-pool`  | `combat.kind: "symbol-pool"` with `symbols.spends`, soak, and health on a filling Wounds track                               | Spends on checks outside fights                                              |

**Practical advice from those conversions:**

1. **Start from the dice, then the sheet, then the Game Master text.** Get one check rolling correctly before adding catalogs or combat.
2. **Use outcome bands everywhere your system has them.** Each band's `text` tells the model what happens at the table, which matters most for narrative systems.
3. **Prefer no combat block over a half-right one.** A narrative system plays better with Marinara's own fights (or Game Master opposition) than with a combat block that half-models its rules.
4. **If you do write combat, give it the board basics**: `distance`, movement, ranges on ranged weapons, and at least one area attack. Every conversion we AI-tested lacked some of these, and its fights stalled or never used positioning.
5. **Check movement against your scale.** At 2 metres a cell, a creature speed of 2 could not climb hills and fights stalled.
6. **Write your sources down.** Keep a notes file per ruleset listing each source rule and how it was converted, especially where you chose between conflicting readings. It is the first thing reviewers ask for.
7. **When the Engine truly lacks a mechanic**, leave it to the Game Master in `gmReference` and file a feature request with worked examples. Many features on this page (outcome bands, `dice-highest`, `roll-against`, symbol fights, clocks, party sheets) exist because a conversion asked for them.

## Versioning, testing and publishing

**Two version numbers matter.** Your ruleset's `version` is a whole number you raise on every published change. An installed version is never rewritten. A game on an imported ruleset stays on its version until the player chooses **Update this game** in the Journal, so an import never changes a running campaign's math. A game on a ruleset from the official catalog always plays the newest installed version. The **Capability API** version says which Engine features your file needs. A package's manifest declares `schemaVersion: 2` and `capabilityApi: { "major": 1, "minor": N }`, where N is the highest minor of any key you use, so an older Engine is never offered your ruleset. Official catalog rulesets need at least 1.374. A plain file you import needs nothing, because the Engine reading it validates it.

**The draft loop** (edit, raise `version`, import, start a new game) is in [Change a ruleset you already imported](writing-rulesets.md#change-a-ruleset-you-already-imported). Raise `sheet.version` when the sheet's shape changes, and write a migration when values move.

**Testing.**

- Use the `$schema` line so your editor catches typos and wrong types as you write.
- Import it (see [Try your ruleset](writing-rulesets.md#try-your-ruleset)). Before anything is saved, the import names the first three problems with their paths, including names that don't match anything.
- Play a few checks of every kind you declared, including overrides, spends and each outcome band. The log shows the real arithmetic.
- If you have a `combat` block, fight in each style it allows (see `combat.styles`), with AI companions, against creatures of each mind. Watch for stalls (nobody can reach anyone), friendly fire from areas, and foes that never use their best actions.
- Turn each layer on and off, and switch the Engine's language if you ship translations.
- If an experience overlays your ruleset, `POST /api/game/experience/check` reports what does not fit.
- Ask a playtester who does not know your system to make a character with the builder.

**Publishing.** You can send the file, send a `.ruleset.json` package file, publish from a public GitHub repository, or propose the ruleset for the official catalog. [Sharing your ruleset](writing-rulesets.md#sharing-your-ruleset) has the steps and limits for each, and [Licensing](writing-rulesets.md#licensing) says what rules text you may publish. To add adventure content to a ruleset without changing it, ship an experience whose map pack overlays it (see [Layers, overlays and migrations](#layers-overlays-and-migrations)).

### Before you share

- [ ] Ids are final and follow the id rules.
- [ ] `license` has the SPDX id and attribution, and no trademarked names are used without permission.
- [ ] Every check kind, override, spend and band was rolled at least once in a game.
- [ ] `gm.checkGuidance` and `gm.sheetGuidance` are short, never ask the model to do math, and are in your own words.
- [ ] Fights were played in each style your ruleset allows, or `combat.styles` limits them.
- [ ] The package manifest declares the right Capability API minor.
- [ ] `version` is raised since the last file anyone else has.
- [ ] A notes file explains how each source rule was converted.

## Related guides

- [Writing Game Mode Rulesets](writing-rulesets.md)
- [Game Mode architecture](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-mode-architecture.md), for changing the Engine's rules code
- [Game Mode combat AI](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/development/game-combat-ai.md)
- [Playing with a Ruleset](../game/rulesets.md)
