# Game Mode: Combat

Combat in Game mode comes in four kinds: **Turn-based** menu battles, **Tactical** grid battles, **Choose Your Action** battles, where each turn is one important choice, and **Narrated** battles, which the Game Master narrates in the story with no battle screen. In every kind but Narrated, the Game Master (GM, the AI that runs the game) sets up the fight and narrates the result, but Marinara resolves every action with fixed dice math, so the AI never decides who hits.

## Which combat is this?

Marinara has three kinds of combat, each with its own guide:

| Where you fight | Who decides the outcome | Guide |
| --- | --- | --- |
| A Roleplay chat with the **Combat** agent | The agent's battle screen | [Combat Encounters (Roleplay)](../roleplay/combat-encounters.md) |
| A Game mode game on Marinara's own rules (MRPG or Legacy) | Marinara's dice math | This page |
| A Game mode game on a ruleset that resolves its own fights, such as 5e (SRD 5.1) | The ruleset's rules | [Fights on a Ruleset](fighting-on-a-ruleset.md) |

A ruleset that uses its character sheet in Marinara's own battles keeps the combat on this page. See [What happens in battles](rulesets.md#what-happens-in-battles).

## Choose a battle system

You choose between Turn-based, Tactical, Choose Your Action and Narrated with **Combat** under **World** on the **New game** setup page. To change it later, open **Chat settings**, expand **Combat style** and pick a **Battle system**. A ruleset that runs its own fights can limit the choices. Choose Your Action is offered in a game on MRPG classes without a ruleset, and in a game whose ruleset has rules for it. In a Narrated battle, you write what your character does and the GM tells the fight. See [Choose Your Action battles](#choose-your-action-battles) and [Narrated battles](#narrated-battles).

## Starting an encounter

You do not start combat yourself. The GM starts a fight when the story calls for one, such as when you provoke an enemy or walk into an ambush. In a Turn-based or Tactical game, a full battle screen then opens over the narration, built from what is happening in the story: your party, the enemies, their stats and any special rules.

The screen shows your party on one side and the enemies on the other. Each fighter has a health bar (HP, hit points) and, if they use skills, a magic bar (MP, magic points). The screen also shows who acts next and the **Round** number.

How a fight is decided depends on the game's character system. Every new game plays on **MRPG** classes: each fighter fights with their class's stats, skills and gear (see [Battles in an MRPG game](#battles-in-an-mrpg-game)). A **Legacy** game, made before MRPG classes, uses the older Attack and Defense rules in [Reference: Legacy games](#reference-legacy-games). The screens and buttons below are the same for both.

<a id="interrupt-the-gm"></a>

To cut in while the GM is writing, see [Interrupt the GM](getting-started.md#interrupt-the-gm).

## Play a Turn-based battle

A Turn-based battle has no board. All party members take part. You choose the action for one character, the first living party member. The other companions act on their own, unless you turned off **Companions fight on their own** when you set up the game, or set them to **Player** under **Party control and combat styles**.

On your turn, pick one action:

| Action | What it does |
| --- | --- |
| **Attack** | Strikes one enemy with a basic attack. |
| **Skills** | Uses a special ability. Skills can cost MP. Some heal an ally, some hit an enemy, some apply a buff or debuff. |
| **Special** | Only in games made before version 2.5.0. Type a free-form action in your own words, then press **Ask GM**, for example "I kick sand into the Ruin Guard's cracked lens." The GM decides what happens. |
| **Defend** | Raises your Defense for the rest of the round, so you take less damage. |
| **Items** | Uses an item from your bag. |
| **Flee** | Leaves the fight at once. It always works and ends combat immediately. |

After you choose, the round plays out. Results appear as floating damage numbers, changing health bars and lines in **Combat log**. A **Victory!** banner appears when you win and a **Defeat...** banner if your party falls.

In a game with a ruleset, **Items** does what the ruleset says for the ruleset's own items: how much they heal or harm and which conditions they add. You can use an item with charges while it has uses left. If an item requires a check, Marinara rolls the check first, and if the check fails, the item is used up with no effect. Items that the ruleset gives no use for are not offered. Other items do what the GM decided when the fight began, unless the ruleset turns off Game mode's own items.

## Battle narration

In a Turn-based battle, **Combat log** describes each attack as a short line of prose, such as "Xerneas' antlers glow a brilliant silver before a blast of energy slams into Houndoom's side." The damage, healing and hit or miss always come from the game and appear in bold after the line. The model only describes how the attack looks.

The plain line shows first and the prose replaces it a moment later. Marinara asks for the whole round in one request, not one request per attack. The lines come from the first of these that is available:

1. Sidecar, the built-in model that runs on the computer Marinara runs on, at no cost. See [Sidecar Setup](../connections/local-model.md).
2. The game's **Scene effects model**.
3. Lines Marinara writes itself, at no cost.

The model that runs the GM is never used for battle narration.

To change how many attacks are narrated, open **Chat settings**, expand **Combat style** and pick a **Battle narration** option:

| Option | What it does |
| --- | --- |
| **Every blow** | Narrates every attack in prose. This is the default. |
| **Key moments: crits, knockouts, reactions** | Asks the model only for critical hits, knockouts, elemental reactions and super-effective hits. Other attacks get Marinara's own lines. |
| **Off: plain battle log** | Shows the plain battle log. |

Tactical battles on Marinara's own rules do not use battle narration. Fights on a ruleset do, with or without a battlefield.

## Play a Tactical battle

Tactical combat places your party and the enemies on a grid battlefield. Each square is a tile, such as **Plains** or **Forest**.

1. When it is your turn (**Player phase**, or a unit's name shows "'s turn"), click your unit on the grid. Its movement range shows on the board. In the party-first turn order, first pick who acts below the board, for example **Begin Mira’s turn**.
2. Click a destination tile, then click **Confirm move**. Click **Reset move** to pick again.
3. After moving, the board says "Already moved — choose an action." Choose **Attack**, **Skills**, **Item**, **Defend** or **Wait**. **Attack** shows only with a target in range. **Flee** is at the top, beside **End turn**, and asks you to confirm.
4. For **Attack**, the board says **Select a target**. Click an enemy. The attack forecast shows the expected result. Click **Attack** there to commit. **← Back** goes back one step.
5. Click **End turn** when you are done. In the party-first turn order, the **Enemy phase** then plays.

If the board shows **Resolving…**, wait a moment. In games made before version 2.5.0, **Restart** restarts the battle from the beginning on the same battlefield, after you confirm.

Who acts when depends on **Turn order**. See [Turn order](#turn-order). Boards and terrain rules are in [Tactical battles and terrain](#tactical-battles-and-terrain).

## Choose Your Action battles

A Choose Your Action battle has a battle screen but no board. On a character's turn you choose one action and who it is aimed at, and you see the odds before you decide. The game rolls the dice and says what happens. It suits stories where a fight is a few big decisions and where talking is as good a way out as winning.

- **In a new game**, pick **Choose Your Action** under **World** → **Combat** on the **New game** setup page.
- **In a game you already play**, open **Chat settings**, expand **Combat style** and set **Battle system** to **Choose Your Action: pick each action, and the rules roll the dice**. The change applies from the next battle.

In a game without a ruleset, your party fights with the same classes, skills, stats and gear as in any other [MRPG battle](#battles-in-an-mrpg-game). These parts are different:

- **Dodge and brace.** Everybody can take a stance along with an attack. A dodge makes you harder to hit and costs stamina. Bracing lets every attack land but takes damage off it. Speed and Luck improve a dodge, and Defense and Resistance improve a brace.
- **Openings.** The place can offer something to use, such as a lamp to knock over or cover to take. An enemy can have a weak spot, which **Read the foe** finds. After you have learned a kind of enemy's weak spot, you see it from the start the next time.
- **Talk.** You can try to talk on any turn. Most enemies only give in below half of their health, but some listen sooner. An enemy that you pay to leave gives half the experience and drops nothing.
- **Mercy.** When the only enemies left have given up, you decide whether to spare or finish them.
- **Items.** Potions, cures, bombs and other things in your bags that a fight has a use for are in the list too. Using one takes your action and leaves your bags at once.

The fight is saved after every step, so you can reload the page or come back later. When you win, experience and loot go to your party's sheets and bags. However it ends, the GM continues the story from the result. As in every MRPG battle, everybody in your party who is still alive starts the next one with full health.

### Choose Your Action with a ruleset

With a ruleset, the ruleset decides which actions there are, what a target can answer with, and which dice are rolled. Your party fights with the numbers, weapons and powers on their character sheets. These parts depend on the ruleset:

- **Answers.** When an enemy attacks you, you can be asked how you respond, such as a dodge or a counterattack.
- **Paying for a result.** After a roll, you can be offered a way to change it, such as spending luck or accepting a cost.
- **Harm.** Being hurt can mean lost health, marked boxes, lasting consequences or a condition. An enemy can also be a danger that you overcome in steps, with no health at all.
- **Giving in.** Some rulesets let your party concede a fight on their own terms.

Everything a character loses, spends or gains is written on their sheet at once. Ammunition is the exception: a fight counts it as it is fired, and it leaves your bags when the fight ends. What comes back, and when, is decided by the ruleset's own rests and healing.

### Choose Your Action in a multiplayer room

In a multiplayer room, a game set to Choose Your Action plays its fights as Narrated battles.

## Narrated battles

Choose **Narrated** to write your way through a fight instead of playing it on a battle screen. The GM starts and ends the fight in the story. You keep writing in the same input box: say what your character does, and the GM narrates what happens and decides the outcome. If your game has music, battle music plays during the fight.

- **In a new game**, pick **Narrated** under **Combat** under **World** on the **New game** setup page.
- **In a game you already play**, open **Chat settings**, expand **Combat style** and set **Battle system** to **Narrated: no battle screen, the Game Master narrates fights**. The change applies from the next battle.

A Narrated battle leaves out everything that belongs to the battle screen:

- **The screen.** There are no health bars, action menu, board or combat log.
- **Battle narration** and **Turn order**. Both settings are hidden while Narrated is chosen, and so are the boss and companion options on the **New game** page.
- **Rewards.** Marinara drops no loot and pays no experience, so characters on MRPG classes do not gain levels from these fights. The GM can still give items in the story.

If the battle music keeps playing after a fight, the GM has not ended the fight yet. Write what ends the fight, for example "The last bandit runs, and we catch our breath."

### Narrated battles with a ruleset

If the game uses a ruleset with combat rules, the GM still tells the fight, and Marinara does the counting that the GM is likely to get wrong:

- **The first message.** The message that starts the fight names the enemies. Marinara matches each one to a creature from the ruleset's bestiary. An enemy that the ruleset has no creature for fights with numbers that suit your party's level.
- **Each round.** From the second message on, Marinara chooses what each enemy does and rolls every attack, spell and save before the GM writes. The GM then tells the story with those results.
- **Attacks.** The message shows a dice card for each attack or spell of your party, with the roll, the number to beat and the damage. When an enemy wounds a character, the message names what the enemy rolled.
- **Health, resources and conditions.** Marinara writes wounds, spent resources, used ammunition and conditions on the character sheets. It also counts the health of each enemy.
- **Dying.** If the ruleset has death saves, Marinara rolls them for a character with no hit points left, one in each reply.

The GM decides which of your characters' actions the story uses, so a character can do something you did not expect. If a number on a sheet looks wrong, correct it on the sheet. If you want to choose every action yourself, play **Turn-based** or **Tactical** battles.

## Battles in an MRPG game

In a game on MRPG classes, each party member fights with their active class: its stats, its skills and the gear on their sheet (see [MRPG Classes](mrpg-classes.md)). Each opponent has a tier: minion, standard, elite or boss. A panel beside the fight shows who acts next, each fighter's class, level, row and resources, and at the end what the party gained.

### Turns, skills and resources

- **Turn order.** There are no initiative rolls. Fighters act on a timeline, and each action delays a fighter's next turn. The higher the fighter's Speed, the shorter the delay, so fast fighters act more often.
- **Skills.** **Skills** lists the active class's skills and any carried skills, each with its cost and an estimate of what it would do. Magic skills cost **MP**, which does not regenerate during the fight. Other skills cost **Stamina**, which regenerates a little every turn.
- **Defend.** Raises Defense by half until the fighter's next turn, and restores more Stamina.
- **Ammunition and elements.** A Marksman loads a type of ammunition, and a Channeler channels an element, from the panel beside the fight. Changing the ammunition or element is free. If you don't choose, the AI picks the best one for the target.

### Hitting and damage

- **Chance to hit** grows with the attacker's Skill and Luck and shrinks with the target's Speed and Luck. It never drops below 25%.
- **Critical hits** come from the attacker's Skill against the target's Luck, and deal double damage.
- **Damage.** A weapon attack deals damage equal to Strength plus the attack's power, minus the target's Defense. A spell, or a hit with a staff, wand or focus, uses Magic against Resistance instead of Strength against Defense. Power grows a little with level, as better gear would.
- **Damage types.** Every hit has a type: slash, pierce or blunt for weapons, an element (fire, ice, lightning, wind, wood, earth, water or metal), light, dark, poison, or raw magic (the damage a Channeler deals after unchanneling). A foe can be weak to a damage type (50% more damage), resist it (half damage), be immune to it or absorb it. Once a hit reveals a weakness or resistance, the game shows it on the foe, and the party remembers it for every foe of that kind. Foes' elemental weaknesses follow the five-phase cycle, where each element overcomes the next: wood splits earth, earth dams water, water quenches fire, fire melts metal and metal cuts wood.

### Rows

A Turn-based battle has a front row and a back row on each side. A melee hit deals half damage when the attacker or the target is in the back row, while ranged attacks and spells deal full damage to either row. When nobody is left in a side's front row, that side's back row becomes its front row. Each class has a default row, and you can change a character's row on the **Status** tab of their sheet. Tactical battles have no rows: positions on the board decide who can reach whom.

### Taunts, yielding and taming

- **Provoke.** A Sentinel's Provoke makes every foe target the Sentinel for 2 turns. On a board, a foe that cannot reach the Sentinel moves as close as it can and prepares instead.
- **Yielding.** An intelligent foe that is losing may surrender or flee. When the only foes left have yielded, the fight asks **Spare them** or **Finish them**. With either choice, the party gets the foes' loot and experience. A foe carrying treasure that flees takes the treasure with it.
- **Taming.** A Tracker can tame a wild beast that is below 30% HP. The tamed beast leaves the fight and becomes a companion. You keep the companion even if you then lose the fight.

### After the fight

When you win a fight, everyone who fought gets experience (see [Levels and experience](mrpg-classes.md#levels-and-experience)). The victory screen lists the loot and experience you got from the fight, and the end panel shows each level gained on its own row, with how much max HP and MP grew, the other stats that rose and any promotion now open. If you lose or flee, you get no experience. With **Permadeath** on, a party member who is down when the fight ends is permanently dead.

In an MRPG game, **Difficulty** decides how many and how tough the foes are, rather than multiplying their damage. On **Brutal**, foes can stand several levels above the party.

## Boss mechanics and loot

Strong enemies can have boss mechanics, special rules the GM writes for that fight. A mechanic triggers on a schedule, such as every few rounds, or when the boss drops below a set health. A mechanic can hit your whole party, buff the boss or apply a status effect. When one triggers, **Combat log** shows it so you can react.

In an MRPG game, every boss also changes partway, once. When it drops below half its HP, it shakes off its ailments and fights another way. A quick boss gets faster but guards less, and an armoured one sheds its armour for speed. One that fights from afar or with spells readies a blow at the whole party for a turn, so you can guard or finish it first. A healer raises a shield.

When you win, the enemies drop loot, which goes straight into the party's bags. Items have a rarity, from common to uncommon, rare, epic and legendary. Higher difficulty tilts drops toward rarer items and gives slightly more of them. A notification says what dropped, and the GM is told it is already in your bags.

When you win, the enemies drop loot, which goes straight into the party's bags. Items have a rarity, from common to uncommon, rare, epic and legendary. Higher difficulty tilts drops toward rarer items and gives slightly more of them. A notification says what dropped, and the GM is told the loot is already in your bags.

The items that drop depend on your game. In a game whose ruleset has its own loot tables, enemies drop the ruleset's items instead, and a ruleset that turns Game mode's own items off drops only the ruleset's items.

## Quick-time events

The GM can trigger a quick-time event (QTE) for fast beats such as dodging or chasing. A panel appears over the screen with a shrinking countdown bar, a **React quickly!** prompt and one numbered button per choice. Click the action you want before the timer runs out to earn a bonus. The faster you react, the bigger the bonus. If time runs out, you take a penalty instead. A QTE uses no dice.

To turn QTEs off, for screen-reader or untimed play, turn off **Quick time events** on the setup page, under **More options → Features**.

## Combat on a phone

On a phone, the action buttons stick to the bottom of the screen. Panels that do not fit move into a slide-up drawer with up to four tabs: **Party** (members and health), **Mech** (the fight's special rules, when it has any), **Cues** (battle lines spoken by fighters, when there are any) and **Log** (the round-by-round record). Tap a tab to open its drawer. Tap outside the drawer or its close button to close it.

## Reference: Legacy games

The rules in this section are for **Legacy** games, and for games whose ruleset uses its character sheet in Marinara's own battles. A game on **MRPG** classes, which is every new game, fights by the rules in [Battles in an MRPG game](#battles-in-an-mrpg-game) instead.

### How combat math works

Each round is decided by fixed dice math, not by the AI. This keeps combat fair and consistent. A d20 is a twenty-sided die (1 to 20). For Tactical battles, see also [Turn order](#turn-order) and [Sight, cover and height](#sight-cover-and-height).

**Initiative.** At the start of each round, every fighter rolls a d20 and adds a bonus from their Speed (Speed divided by 5, rounded down). Higher totals act first. A fighter skips the round if frozen, stunned or imprisoned, or if their Speed has dropped to 0.

**Attack and defense.** When one fighter attacks another:

1. The attacker rolls a d20 and adds a bonus from their Attack stat.
2. The defender rolls a d20 and adds a bonus from their Defense stat.
3. If the attacker's total is lower, the attack misses.
4. A critical hit lands on a natural 20, or when the attacker beats the defender by 10 or more.

**Damage.** On a hit, base damage comes from the attacker's Attack stat and grows with level. Extra d6 dice are added, and higher-level fighters roll more of them. A critical hit multiplies the total by 1.5. The defender's Defense then blocks up to 40 percent of its own value from that damage.

#### Difficulty scaling

In a Legacy game, damage is next scaled by the **Difficulty** you set on the setup page. Weather and status-effect modifiers then apply after it. The multiplier applies only to attacks by enemies, so a harder game makes enemies hit harder while your party's damage stays the same.

| Difficulty | Enemy damage multiplier |
| --- | --- |
| Casual | 0.6 |
| Normal | 1.0 |
| Hard | 1.3 |
| Brutal | 1.6 |

These multipliers belong to Marinara's own rules. A ruleset supplies its own difficulty policy.

### Status effects and elemental reactions

An MRPG game has its own damage types (see [Hitting and damage](#hitting-and-damage)), and its skills' effects, such as Poisoned, Asleep or Slowed, are described on each skill.

A status effect is a temporary change to a fighter's Attack, Defense, Speed or HP. Buffs help and debuffs hurt. A status lasts a set number of rounds, then wears off. Poison-style effects drain HP each round and regeneration-style effects restore it. Frozen, stunned and imprisoned make the fighter skip their turn.

Some attacks and skills carry an element. The first element to hit a target leaves an aura, a lingering trace. A different element hitting the same target triggers an elemental reaction, which adds bonus damage and often a status effect. Reactions include Melt, Shatter, Overload, Superconduct, Toxic Blaze, Purification, Eclipse and Electrotoxin. They happen automatically, and you do not turn them on.

#### Elements

A Legacy game uses the classic six elements: fire, ice, lightning, poison, holy and shadow.

Rain and storms on open ground damp fire and feed lightning. In a tactical fight, an element hits harder against one it beats and softer against one that beats it.

## Reference: tactical battles

### Tactical battles and terrain

<a id="battlefield-scenes"></a>

There are no battlefield settings to fill in when you create a game. Each fight gets its own board, generated from a new seed and the GM's brief for the scene. The GM supplies the environment, formation and a short terrain brief, which can ask for terrain patches and barriers near the center or an edge. Marinara creates the exact tiles and spawn positions, laid out like the kind of place the fight happens in: a forest has trees to hide among, a dungeon has walls and corridors, a city has streets. The accepted battlefield is saved, so a refresh restores that board.

Marinara checks the brief and the layout. It keeps the requested terrain while keeping the encounter reachable.

If the constraints cannot fit together, the battle reports the problem. **Use generated terrain** then starts without the rejected terrain features. Marinara never removes requested terrain features without telling you.

| Terrain | Walking | Defense and evasion |
| --- | --- | --- |
| Plains | Costs 1 movement point | No bonus |
| Forest | Costs 2 movement points | +1 defense, +15 percentage points evasion |
| Ruins | Costs 1 movement point | +1 defense, +10 percentage points evasion |
| Mountain, water, wall | Blocks walking | No bonus |

Units with an established flying or teleportation ability move differently:

- **Walking** follows reachable ground tiles. Enemy units block the path, and units cannot finish on an occupied tile.
- **Flying** crosses terrain and units at one movement point per tile, including forests. A flier can hover over an otherwise blocked tile but cannot finish on another unit.
- **Teleportation** ignores terrain and units in between. The destination must be within movement range, unoccupied and walkable. It cannot end inside a wall, on a mountain or over unsupported water.

Both special modes use the current movement allowance and straight (not diagonal) tile distance. They keep the destination terrain's defense and evasion bonuses and ignore height. A flier's altitude, ceilings, spell-specific costs and spell-specific sight requirements are not modeled. Summoning is not part of Marinara's own combat yet.

### Turn order

A Tactical battle takes turns in one of two ways:

- **One at a time, by initiative**: every unit gets a place in a rolled order and only the unit whose turn it is can act. The board shows the order.
- **Your whole party, then the enemies**: each party unit can act, then the enemy phase plays. VN games use this.

To change it, open **Chat settings**, expand **Combat style** and pick a **Turn order**. It appears while the **Battle system** is Tactical, unless the game's ruleset runs its own fights. The change applies from the next battle. A battle in progress keeps its order.

### Sight, cover and height

- **Sight.** Walls and mountains block sight. A unit can attack, use a skill or use an item only on a target it can see.
- **Cover.** Something between attacker and target protects the target. A forest or ruins tile in the way, or a wall or mountain blocking part of the view, gives half cover. A wall or mountain blocking most of the view gives three-quarter cover. Half cover takes 15 percentage points off the hit chance, and three-quarter cover takes 30 off. A target's own tile bonus and its cover do not add up. Only the larger of the two applies.
- **Height.** On a board with mountains, a mountain is two levels high and the ground around it is one level high. Walking up one level costs one more movement point, and walking down costs nothing. A step of two levels or more is a cliff that nobody can walk up or down. Higher ground also blocks sight between two lower tiles. Attacking down from higher ground adds 10 to the hit chance, a ranged attack from higher ground reaches one tile farther, and low cover such as a forest does not hide a target from above.

## Related guides

- [Game Mode: Fights on a Ruleset](fighting-on-a-ruleset.md)
- [Game Mode: Dice and Skill Checks](dice-and-skill-checks.md)
- [Game Mode: Party and NPCs](party-and-npcs.md)
- [Game Mode: Getting Started](getting-started.md)
- [Combat Encounters (Roleplay)](../roleplay/combat-encounters.md)
