# Writing Game Mode Story Scripts

> **Note:** Story scripts belong to Overworld games, which are not released yet. This is a developer page, kept out of the in-app Docs and Professor Mari. See [Overworld games (unreleased)](overworld-games.md).

A story script steers how a Game mode game unfolds: scenes that play when the party arrives somewhere, things the Game Master is asked to do once a condition is met, objectives the player follows in the journal, and story moments the Game Master can trigger itself. Write one if you build worlds for others. To play a world that has a story, see [Making a world](overworld-games.md#making-a-world).

A story script is data, not code. The Engine never executes it. The Engine checks it against the world it is for, plays it turn by turn, and refuses anything that does not fit.

Before you start, you need a world to attach the story to, and its place and person ids. Saving a story uses the game's API, so you need to be comfortable sending a JSON request; see [Try a story](#try-a-story).

## Where a story lives

A story belongs to one world. It names that world's places and people, so it only makes sense with the world it was written for (its seed, its brief and its hand edits).

- In a **world file** (`.world.json`), as a top-level `story` beside `world`. An Engine that does not know stories still reads the world.
- In an experience's **map pack**: each world file can carry its story, and a new game takes it with the map. See [optional agent packages](optional-agent-packages.md).
- In a world kept in the library, outside any game: `GET`, `PUT` and `DELETE /api/game-worlds/:id/story`, the same as a game's. A new game started from that world takes the story with it.
- In a game, once it starts: `GET`, `PUT` and `DELETE /api/game/:chatId/story` read, save and remove it. A save is checked against the game's world, hand edits included, and hand edits that would take away something the story names are refused.

In a new game's setup, a story read from a file or a map pack is kept while the world's seed and brief stay as they were.

## The shape

```json
{
  "storyVersion": 1,
  "flags": [],
  "directions": [],
  "events": [],
  "cutscenes": [],
  "fights": [],
  "endings": [],
  "knowledge": []
}
```

A smallest working story has one flag and one event. This one tells the Game Master something on its first reply:

```json
{
  "storyVersion": 1,
  "flags": [{ "id": "met_guide", "kind": "bool", "initial": false }],
  "events": [
    {
      "id": "welcome",
      "when": { "on": "start" },
      "do": [{ "tell": "Open with a guide waiting at the gate." }, { "set": "met_guide", "value": true }]
    }
  ]
}
```

Ids are 1 to 40 lowercase letters, digits, `_` or `-`, unique within their list. A story holds at most 256 flags, 64 directions, 256 events, 64 cutscenes, 32 fights, 16 endings and 600 knowledge entries. No text in it may hold a line break, square brackets or `{{`, and names written into a tag (a group, a background) may not hold a double quote: so no story text can be mistaken for one of the Game Master's tags.

### Flags

A flag is a value the story stores: `"bool"` (true or false) or `"number"`.

```json
{ "id": "trust", "kind": "number", "initial": 0, "gm": true, "note": "How far the town trusts the party" }
```

- `gm: true` lets the Game Master set it (see [The Game Master's tags](#the-game-masters-tags)); `note` tells it what the flag means.
- Flags are hidden from the player. A flag becomes a **quest objective** in the journal with `quest`:

```json
{
  "id": "favours",
  "kind": "number",
  "initial": 0,
  "quest": { "title": "Favours", "text": "Do the town three favours", "goal": 3 }
}
```

A number flag may have a `min` and a `max`: every `set` and `add` keeps it within them, the Game Master's own tags too, so an approval score stays between -10 and 10 however many events add to it. Its `initial` must be within them.

```json
{ "id": "approval", "kind": "number", "initial": 0, "min": -10, "max": 10, "gm": true }
```

A yes-or-no objective is done when its flag is true; a number objective when it reaches its `goal` (1 when not given), and with a `goal` written the journal shows how far along it is. An objective with `"hidden": true` stays hidden in the journal until an event shows it.

#### Clocks

A number flag can be a **clock** the player watches fill: a circle of 2 to 12 segments, one filled per point, shown in the game's HUD and the World tab, with its title and what happens when it is full.

```json
{
  "id": "reeve",
  "kind": "number",
  "initial": 0,
  "gm": true,
  "clock": { "title": "The Reeve's patience", "segments": 6, "full": "The Reeve sends his men." }
}
```

Set it, add to it and test it in conditions like any number flag. The Game Master is told the state of the clocks each turn. When a clock fills, the Game Master is told once what to make happen: on that turn if an event filled it, or on the next turn if the Game Master's own tag filled it. A clock with `"hidden": true` stays out of sight until an event `show`s it.

### Directions

A direction is a standing instruction to the Game Master, in force while its conditions hold:

```json
{ "id": "wary", "text": "The town is wary of strangers.", "if": [{ "flag": "trust", "is": "<", "value": 2 }] }
```

### Conditions

`{ "flag": "<id>", "is": "=" | "!=" | ">" | ">=" | "<" | "<=", "value": <value> }`. All of an `if` list must hold. A yes-or-no flag is only compared with `=` or `!=`.

`{ "party": "<person id>", "is": "in" | "out" }` asks whether a person of the world travels with the party now, such as a companion the story recruited.

`{ "partySize": { "is": "=" | "!=" | ">" | ">=" | "<" | "<=", "value": <1 to 32> } }` checks the party's size: the player's character and every companion travelling with them, except companions who never fight. It holds only when the Engine knows the party's size.

`{ "any": [<condition>, <condition>, ...] }` holds when any one of its 2 to 8 conditions holds. Use it for either-or logic in one event instead of writing two events.

```json
"if": [{ "any": [{ "flag": "won_granary", "is": "=", "value": true }, { "party": "p11-3", "is": "in" }] }]
```

### Knowledge

Knowledge is what people know and say about themselves, each other and the setting, and it can change as the story moves on. Each entry is told to the Game Master, as something that person may say if it comes up, on a turn when:

- its conditions hold,
- its `person` is in the scene: named in the latest reply or the player's message, or travelling with the party,
- and, when it has `keys`, one of them is said there too. An entry with no person needs keys, and only its keys bring it in.

At most 12 entries are told to the Game Master each turn. Entries for people the scene names come first, then entries with no person that were matched by their keys, then entries for companions who are only travelling along. Within each group, the places are divided evenly between people, so one companion with many entries never crowds out the others. Two of the 12 places are always kept for the travelling companions, however crowded the scene, and divided the same way.

```json
"knowledge": [
  { "id": "hob-self", "person": "p3-4", "text": "Hob was a miller's boy before the year stopped." },
  { "id": "hob-mill", "person": "p3-4", "if": [{ "flag": "act", "is": ">=", "value": 2 }],
    "text": "Since the second act, Hob is afraid of the mill." },
  { "id": "hob-bells", "person": "p3-4", "keys": ["bells"], "text": "Hob thinks the bells are a lie." },
  { "id": "wheel", "keys": ["mill", "millwheel"], "text": "The mill's wheel has not turned in a hundred autumns." }
]
```

A script holds up to 600 entries. Each person's entries are picked in the script's order, so put the ones that matter most first.

### Events

An event is something that happens: when its trigger fires and its conditions hold, it does its actions.

```json
{
  "id": "gates",
  "when": { "on": "arrive", "place": "p11" },
  "if": [{ "flag": "banished", "is": "=", "value": false }],
  "do": [{ "cutscene": "gates" }, { "set": "arrived", "value": true }, { "show": "key" }]
}
```

An event happens once, unless it has `"repeat": true` (which `start`, `turn` and `day` ignore). At most 32 events happen in one turn, each at most once, in the order the script lists them.

**Triggers** (`when.on`), all read from what the game has recorded:

| Trigger | Fires |
| --- | --- |
| `start` | On the game's first reply. |
| `turn` | On or after the Game Master's reply number `turn` in the whole game, across sessions. |
| `day` | Once the world's day (moved by the Game Master's time passing and by walks) is `day` or later. |
| `arrive` | While the party is in `place` (a place id) or a place inside it, having come there by starting there, a walk on the overworld, a visit in town, or a place the Game Master names. With `repeat`, again each time it comes back from elsewhere. |
| `meet` | Once a reply has named `person` (a person id such as `p11-3`, or `p11-e1` for one added by hand) in full. With `repeat`, again for each reply that names them. Only this session's replies are read for names. |
| `deed` | Once the world has recorded a deed of the party, of kind `deed` and at `place` when given. With `repeat`, again for each reply that records one. |
| `fight`  | When a fight ends in `outcome`: `victory`, `defeat` or `flee`. With `fight` (one of the script's fights), only when that particular fight ended that way. It must be the fight the Game Master's latest reply started, through the story's `fight` action or by the Game Master triggering a `gm` event. A Narrated battle reports no outcome, so it fires none.                                                                                                                   |
| `leave` | When the party leaves `place` (a place id) and every place inside it: by a walk, a visit, a place the Game Master names or the story's `move`, in the latest reply or this turn. With `repeat`, again each time it leaves. |
| `broke` | When a fight broke the prop named `prop` (the name is matched ignoring case). Only a prop painted on one of the world's battlefields can be named. |
| `flags` | When its conditions hold. With `repeat`, again each time they come true after being false. |
| `gm` | Only when the Game Master triggers it (the event needs `"gm": true`). |
| `rest` | After a reply in which the party rested: a `[sheet: op="rest"]` the Game Master's reply took, of the ruleset rest `rest` names (its id or label, such as `long`) or any. |
| `travel` | On a turn the party sets out from one place for another, from inside `from` and to inside `to` when they are given. |
| `idle` | After `turns` replies in a row with nothing happening: no story event, no walk and no fight. |
| `step` | When a walk goes over the cell `x`, `y` (0-based from the top-left) of `place`: a settlement's town (a visit's path, door to door), or a place's map made by hand (a walk on it). The cell must be one the party can walk onto: in a town, ground connected to the square that is not a free lot (the story may build there); on a map, floor that can be reached from its entry. A generated map has no cells to name. With `repeat`, again on each turn whose walk goes over it. |

Hand edits that take a step event's cell away (a building put on it, a map's floor walled) are refused when saved, naming the event.

A repeating `meet` event whose own scene names that person, or a repeating `deed` event that does the deed it waits for, would trigger itself every turn, so the Engine refuses it.

**Actions** (`do`):

| Action | Does |
| --- | --- |
| `{ "set": "<flag>", "value": <value> }` | Sets a flag. |
| `{ "add": "<flag>", "amount": <number> }` | Adds to a number flag. |
| `{ "tell": "<text>" }` | Asks something of the Game Master, once, this turn. |
| `{ "cutscene": "<id>" }` | Plays a cutscene. |
| `{ "show": "<flag>" }` | Shows a hidden quest objective in the journal. |
| `{ "world": { "deed": "<kind>", "group": "...", "with": "...", "place": "<place id>", "who": "..." } }` | Records a deed in the world. It is handled the same way as a deed the Game Master records. |
| `{ "give": { "item": "<catalog/entry or a name>", "count": 1, "who": "...", "summary": "..." } }` | Gives an item: one of the game's ruleset items by its id, or any other by its name (with `summary` saying what it is), into the player's bag or the party member `who` names. It is added the same way as an item the Game Master gives, so the inventory's rules apply. An id the game's ruleset does not offer is refused, with the reason in the reply. |
| `{ "fight": "<fight id>" }`                                                                                   | Starts one of the script's fights. The Game Master is told to lead into it, and the fight that follows has the story's opponents. In a game with Narrated battles, the Game Master tells the fight with those opponents in the story.                                                                                                                                                                                 |
| `{ "move": "<place id>" }` | Puts the party at a place of the world, as a walk would; an `arrive` event it triggers happens on the same turn. |
| `{ "ending": "<ending id>" }` | Ends the game with one of the script's endings: its scene plays, the Game Master closes on its epilogue, and the player is shown the ending and offered to end the session. Nothing in the story happens after it. |
| `{ "music": "<track id>" }` or `{ "music": null }` | Cues one of its experience's tracks over the place's music, until another cue. `null` returns to the place's music. The track must be one of the map pack's `music`. |
| `{ "recruit": "<person id>" }` | Takes one of its experience's companions into the party, with their sheet for the game's ruleset. The Game Master is told to show them joining. |
| `{ "dismiss": "<person id>" }` | Removes a companion from the party. |
| `{ "season": { "place": "<place id>", "to": "winter" } }` | Sets a place, and every place inside it, to a season regardless of the date; without `place`, the whole world. `"to": null` returns it to the script's own `seasons`, or to the season of the date. |
| `{ "sheet": { "condition": "<id>", "state": "on" }` or `{ "sheet": { "track": "<id>", "by": 1, "upTo": 3 } }` | Puts a sheet condition on each of the party or takes it off (`"off"`), or moves a track of each one's sheet, stopping at `upTo`: Rime Edge's cold that no rest heals, through a condition whose combat condition has `cannot-heal-nonmagical`. When the Engine triggers the event, the change is applied with the reply the Engine writes. When the Game Master triggers it, the change is applied on the turn after. |

Any action may carry its own `if`: it is done only when its conditions hold as the event reaches it, with the event's earlier actions done, so one event can branch.

```json
"do": [
  { "add": "approval", "amount": 2 },
  { "tell": "Hob warms to the party.", "if": [{ "flag": "approval", "is": ">=", "value": 5 }] },
  { "tell": "Hob keeps his distance.", "if": [{ "flag": "approval", "is": "<", "value": 5 }] }
]
```

The Engine records which actions ran when the event was triggered. A `gm` event's scenes and requests therefore arrive on the next turn matching the actions that ran when the Game Master marked it.

A companion is a person of the pack's people file marked as one (see the map pack's people in [optional agent packages](optional-agent-packages.md)).

Of the `rest`, `travel` and `idle` events that could happen on one turn, only one does: the one with the highest `priority` (a whole number from -100 to 100, 0 when left out; the first in the script on a tie). A companion's campfire talk, a pair of companions bickering on the road, or a companion coming to the player in a quiet hour then never pile up. With a `party` condition, such a scene happens only while those companions travel with the party.

### Exposures

An exposure is what being in a place does to the party over time. For example, a field of noon light can tire travellers outside a fight, as a board's light rule does inside one:

```json
"exposures": [
  { "id": "noonfield", "place": "e9", "label": "Noonfield's light", "hours": 1,
    "tracks": [{ "track": "exhaustion", "by": 1 }], "applies": ["sunstruck"],
    "if": [{ "flag": "darkness_carried", "is": "=", "value": false }],
    "tell": "The light presses on them; darkness would be a mercy." }
]
```

On the game's clock: the first turn the party is in `place` (or inside it) while `if` holds starts it, and each later turn counts how many `hours` have passed there since. Each time they do, the Engine moves the `tracks` by `by` and puts the `applies` conditions on for each of the party, with its own sheet commands applied with the reply's, and tells the Game Master (with `tell`). Leaving the place, or `if` no longer holding, ends it; it starts afresh next time. It is recorded in the reply (`[story: exposure="<id>" ...]`), once.

A track change can have a maximum: `{ "track": "exhaustion", "by": 1, "upTo": 3 }` never raises the track past 3, and never changes a track that is already above 3. An exposure may ask for a save instead of affecting everyone, the same shape as a fight board's light rule `save`:

```json
"save": { "save": "con_save", "difficulty": 12, "against": { "conditions": ["noon_light"] } }
```

Each time it takes effect, the Engine rolls that save for each of the party off their own sheet, and only those who fail take its tracks and conditions, each with their own sheet command. `against` is what the save is made against, so a save modifier narrowed to it counts outside a fight as it does inside one: an overlay's straw hat with `{ "to": "saves", "mode": "advantage", "against": { "conditions": ["noon_light"] } }` gives its wearer advantage. The Game Master is told who saved and who failed, with the totals.

With `"sparedByShade": true`, a shade carried lit by any of the party keeps an exposure off, as `if` not holding does: an item whose worn or carried `light` has `"shade": true` (the showcase's Lantern of Dusk), one with a switch only while it is on. Lighting it ends the exposure; putting it out starts it afresh.

### Held ground

Held ground is a place where death is held off, such as the valley in the showcase experience:

```json
"heldGround": [
  { "id": "valley", "place": "p0", "label": "The Held Autumn", "condition": "felled",
    "marks": [{ "track": "owing", "by": 1 }],
    "if": [{ "flag": "year_turned", "is": "=", "value": false }],
    "tell": "Nobody here has died in forty years." }
]
```

While the party is in `place` (or inside it; the whole world without one) and `if` holds, a ruleset fight started there is fought on Held Ground: anyone who reaches zero health is felled instead. A felled character is out of the fight, stable and never dying, and gets up again later, unless something that reaps the felled was what felled them. `condition` is applied to felled characters, and each felled character's `marks` tracks move (a mark of Owing). If several entries hold, the first one applies. The story records the party coming onto it and leaving it (`[story: held="<id>" ...]`; leaving it records an empty id) and tells the Game Master each time (with `tell`); every turn it holds, the Game Master is reminded what it means.

Held ground can end, as when the year turns in the showcase. Its `release` sets what happens then:

```json
"release": { "felled": "die", "owing": { "track": "owing", "bonus": { "flag": "hymn_bonus" } } }
```

`felled` is what becomes of whoever lies felled: they die (`"die"`, the default) or go down and start dying by the ruleset's own rule (`"down"`). `owing` makes each of the party roll one of the ruleset's dying saves for each mark on `track` (the held ground's first marked track when not said), `bonus` added to each (a number, or a number flag read as it lets go), until the marks run out or the result is decided. The marks are used up, and three failures mean death. If a ruleset fight is still going on there, the ground is released during the fight step that causes the change: an item use that spends the story number its `if` reads, or breaking a prop that a `broke` event responds to, including any `flags` events those set off. The felled and the Owing are resolved in that round, using the fight's own release. Outside a fight, the story turn that records the release rolls each member's Owing from their own sheet and tells the Game Master who lived and who died. A fight left unfinished there is released on its next step. Marks that a fight has resolved are never rolled again.

### Seasons

A world's seasons follow its calendar, 90 days each. A story can keep places in one season regardless of the date: a valley stuck in autumn, a hill held at winter.

```json
"seasons": [{ "place": "p3", "season": "autumn" }, { "season": "summer" }]
```

Each entry sets the season of a place and every place inside it; an entry without a `place` covers the whole world. The closest enclosing entry wins: a village set to winter inside a region set to autumn is in winter. The `season` action changes such a hold during play, or removes it. The exception is a hold made `over` everything inside it: it overrides every season there, including the script's own and every other hold (if there are several `over` holds, the outermost one wins), so `{ "season": { "to": "spring", "over": true } }` turns the whole world at once. Where the party is held, the Game Master is told the season and that it is held; weather is generated to match it; the overworld draws each cell in the season of the place it lies nearest (a tile pack's `<id>@<season>` tiles), and a town in its own.

A world's hand-painted battlefield may be painted with seasons too: a `seasons` row per tile row, a letter or `.` per tile, with `seasonKeys` naming the letters (`{ "a": "autumn", "w": "winter" }`). A tile left `.` is in the season of the place the fight is at. A fight's tiles start in them, and its round's map events may change them, as a ring of frost spreading or a line of spring sweeping across.

### Fights

A story fight sets who the party fights, and where, if the world has a board painted for it.

```json
{
  "id": "granary",
  "name": "The Granary",
  "creatures": [
    { "creature": "creatures/scarecrow", "count": 3 },
    { "creature": "The Owed", "name": "The Owed" }
  ],
  "battlefield": "b2",
  "note": "The jars break when hit."
}
```

Each creature is a bestiary creature of the game's ruleset, by its id (`catalog/entry`) or its name, and `count` of them (numbered when there are several), called `name` in the fight when given. `battlefield` is a board painted by hand in the world (`b<n>`), fought on wherever the fight starts; without one the fight is fought where it starts, as any other. `note` tells the Game Master how it comes about. An id the game's ruleset does not have is refused: those creatures are left out of the fight and the refusal is logged. A fight with no creatures left still starts as the story set it, on its battlefield, but the Game Master picks its enemies.

A fight can have variants for different party sizes. The party is the player's character and every companion travelling with it, but for a companion marked `noncombatant`.

```json
"variants": [
  { "party": { "min": 3, "max": 4 }, "creatures": [{ "creature": "creatures/scarecrow", "count": 4 }] },
  { "party": 5, "creatures": [{ "creature": "creatures/scarecrow", "count": 5 }], "battlefield": "b3",
    "note": "The Owed wakes in the loft." }
]
```

The variant whose `party` holds the party's size is fought, with its own creatures, and its own `battlefield` and `note` when it gives them (the fight's otherwise). If no variant covers the party's size, the fight is used as written. Two variants cannot cover the same size.

A creature entry of a fight or a variant may `adjust` it for that fight, so a boss scales with the party without a creature of its own: `"adjust": { "legendaryResistance": 2, "maxHp": 40 }` gives it that Legendary Resistance (0 takes it away) and that health (a fixed number that replaces the stat block's health, including any dice). The Game Master is told it beside the creature. An adjust's `calls` changes whom the creature's actions call: `[{ "action": "shelves_lean", "creature": "creatures/wraith" }]`, by the action's id or name, for an action that calls. Its `levels` change any of these from a party level up, each over the last: `"levels": [{ "from": 8, "calls": [{ "action": "shelves_lean", "creature": "creatures/wraith" }] }]`. The party's level is the highest any of the party's own has reached, read off the level fields the experience's companion sheets name for the game's ruleset; without one, `levels` are not read. A `party` names sizes up to 32; a range without a `max` (`{ "min": 7 }`, Capability API 1.360) holds every party from its `min` up, however large. The Game Master is told which party size the fight was set for when it starts, and again after its recap.

### Endings

```json
{ "id": "kept", "title": "The Year Kept", "cutscene": "bells", "epilogue": "The valley stays held." }
```

`cutscene` is one of the script's scenes, played as the ending begins; `epilogue` is the text the Game Master ends the game with, and what the player reads when the ending is shown.

### Cutscenes

A cutscene is either shown to the player exactly as written, or told to the Game Master to narrate.

```json
{
  "id": "gates",
  "kind": "pages",
  "background": "backgrounds:generated:town-gates",
  "pages": [
    { "text": "The gates creak open." },
    { "speaker": "p11-3", "expression": "happy", "text": "Welcome, travellers." },
    { "speaker": "player", "text": "We come in peace." }
  ]
}
```

A `pages` cutscene plays before the Game Master's reply, in the narration, one page at a time: a page without a speaker is narration, a page with one is that person's line, by their name in the world (or the player's, for `player`), with an `expression` from the Game Master's own list. A `background` is a background the game has, or `backgrounds:generated:<words>` to have one made when image generation is on. The Game Master is told the scene was shown and carries on from it.

A page may carry an `if`: it is shown only while its conditions hold as the scene plays, so a camp scene can give each companion a line only while they travel with the party.

```json
{ "speaker": "p11-3", "text": "Another night.", "if": [{ "party": "p11-3", "is": "in" }] }
```

A scene all of whose pages are held back shows nothing.

```json
{ "id": "dusk", "kind": "beats", "beats": ["Lamps are lit.", "A bell tolls."] }
```

A `beats` cutscene is narrated by the Game Master in its own words, beat by beat, on that turn. A `gm` event's beats are told to the Game Master with the event, and it narrates them in the reply that marks the moment. So a beats scene a `gm` event uses is known to the Game Master from the start, even when an Engine event plays it too. Since it is told them on every turn, the beats of all `gm` events together are kept to 16,000 characters.

### The intro message

`intro` sets how the game opens, the same choice the GM setup offers any game:

```json
"intro": { "mode": "defined", "text": "The leaves have not fallen in Hollowmere for nine years.", "locked": true }
```

`"defined"` makes the game's first message exactly `text`; the Game Master writes nothing for it, and regenerating it gives the same text. `"guided"` only shapes the opening the Game Master writes, as guidance it reads for that first reply alone. `text` is 1 to 8000 characters and may hold line breaks (the one text in a story that may), but never `{{`; guided text may not hold square brackets either. With `locked`, the player sees the intro in the GM setup and cannot change it; without it, the intro only fills the setup's field, and the player may change or clear it. A game whose first reply was already written, or that carries its party over, has no intro. An experience can also set its intro beside its other GM setup values (`contributions.gameSurface.setup.defaults.intro`); that one is read first.

## How a story plays

Once each turn, before the Game Master replies, the Engine reads what the story has done so far and what this turn brings (a walk, a visit, a fight's end) and runs the events. What happens is written into the start of that reply: a tag recording each event and what it set, and any scene shown as written. Because the story is read back from the replies, a swipe or a regeneration undoes what its reply did, and a story changed mid-game never rewrites what already happened. It carries into the game's next session.

### The Game Master's tags

Each turn the Game Master is told the story's values (hidden from the player) and the directions in force. Of the rest of the script, it is told only the parts meant for it: the `gm` events (with their `note` and any `beats` to narrate with them) and the `gm` flags, and which of those events it cannot mark now (done, or held back by their conditions). It marks them in its reply:

- `[story: event="<id>"]` triggers a `gm` event whose conditions hold (once, unless it repeats).
- `[story: flag="<id>" value="<value>"]`, or `add="<number>"` for a number flag, sets a `gm` flag.

A `gm` event's gifts, fight and move go into the reply with its tag; its ending scene and epilogue come at the start of the next reply.

The Engine answers each tag in place, an event at most once a turn, and refuses anything else with the reason. In a game with no story, every story tag is refused. When the Game Master triggers an event, its flag changes and deeds take effect at once. Its scenes and requests come at the start of the next reply, except its `beats`, which the Game Master was asked to narrate with the moment. Write a `gm` event's `pages` as what happens after the moment, because the Game Master has already narrated the moment itself.

## Try a story

1. Start a game on the world the story is for.
2. Send the story with `PUT /api/game/:chatId/story` and a body of `{ "story": { ... } }`. A story that does not fit is refused with every reason.
3. Play a turn. The game's World tab lists the objectives and clocks the story has shown, and the Game Master's prompt carries the story's values and directions each turn.

Use `GET` on the same address to read the saved story and `DELETE` to remove it.

## Features by Capability API version

Each story feature needs a minimum Capability API version.

- a `broke` event needs 1.316;
- `intro` needs 1.339, and an experience's `contributions.gameSurface.setup.defaults.intro` needs 1.372;
- clocks need 1.342;
- fights, endings, and the `give`, `fight`, `move` and `ending` actions need 1.343;
- music cues need 1.345;
- recruiting or dismissing companions needs 1.347;
- knowledge needs 1.348;
- `rest`, `travel` and `idle` events, a `priority`, a `party` condition, or more than 128 events need 1.349 (the limit is 256);
- `seasons` and the `season` action need 1.351;
- more than 64 flags need 1.353 (the limit is 256);
- fight `variants` need 1.356;
- `any` conditions, a `fight` event naming its fight, a `leave` event, a flag's `min` or `max`, and an `if` on an action or a page need 1.358;
- a map pack whose ruleset overlay has a `storyUses` entry (an item use that spends a story number, which a held ground `if` can read) needs 1.359; see [items that cost a story number](optional-agent-packages.md#capability-api-1359-items-that-cost-a-story-number);
- a `partySize` condition, a variant for a party above 6 or open-ended, or more than 6 variants need 1.360;
- a `noncombatant` companion, left out of the party size, needs 1.360;
- a `season` action `over` everything inside it needs 1.361;
- ranking of which knowledge entries are told each turn (people the scene names first) needs 1.361;
- `exposures` need 1.362;
- fight creatures that `adjust` need 1.363;
- an exposure `save` or a track's `upTo` needs 1.364;
- an exposure `sparedByShade` needs 1.365;
- `heldGround` needs 1.366;
- a `sheet` action needs 1.368;
- a held ground `release` needs 1.369;
- giving a list of alternatives needs 1.370. From 1.370 a lone bare entry id is looked up in whichever catalog has it, and an older Engine reads it as a name;
- fight creatures that `adjust` `calls` or `levels` need 1.371.
