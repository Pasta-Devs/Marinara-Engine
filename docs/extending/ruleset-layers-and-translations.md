# Ruleset Layers, Translations and Migrations

Use this page to offer variants a player turns on for one game, to translate a ruleset's text, and to move saved values to new ids when a sheet changes. It is for ruleset authors. Before you start, read [Writing Game Mode Rulesets](writing-rulesets.md).

## Layers: variants of your own ruleset

A layer is a named variant of your ruleset that the player turns on when they create a game: Low magic, Hard winter, a grittier difficulty. Layers live in the ruleset file, in an optional `layers` array, so they are shared with it and can never go missing from a game that used them. The wizard shows them as toggles under your ruleset, and the choice is fixed for that game's lifetime, exactly like the ruleset itself.

```json
"layers": [
  {
    "id": "hard_winter",
    "label": "Hard winter",
    "summary": "Cold, hunger and short days. Everything is harder.",
    "conflicts": ["mud_season"],
    "gm": {
      "guidance": "Hard winter is on. Let a failed check cost warmth, food or daylight as well as progress.",
      "worldGuidance": "Hard winter is on. Build a world of closed roads, thin stores and rationed settlements."
    },
    "fields": [{ "id": "calling", "removeValues": ["Sailor"], "default": "Hauler" }],
    "difficultyLadder": [{ "label": "Easy", "dc": 7 }],
    "catalogs": [{ "id": "knacks", "hide": { "filter": "grit", "above": 0 } }]
  },
  {
    "id": "mud_season",
    "label": "Mud season",
    "summary": "Thaw, flooded roads and slow going."
  }
]
```

**What a layer can do.** The list is closed, and every effect narrows or replaces something, or adds text:

- `gm.guidance` is appended to your `gm.checkGuidance`, after your own text and after any earlier layer's. `gm.worldGuidance` is appended to `gm.worldGuidance` the same way.
- `fields` removes values from an **enum** field. `removeValues` names values the field already has, at least one value has to remain, and if the field's `default` is one of the removed values, the layer must name a new `default` from the remaining ones.
- `difficultyLadder` replaces your ladder with another one, in the shape of your own resolution kind: `{label, dc}` for `dice-sum`, `dice-highest` and `symbol-pool`, `{label, dc, divide?}` for `roll-against`, and `{label, successes, target?}` for `dice-pool`. It is validated the same way as your own ladder. When several active layers declare one, the last of them wins.
- `catalogs` hides entries from the sheet editor's picker. Each rule names one of that catalog's declared `filters` and exactly one comparison: `above` or `below` for a `number` filter, `equals` or `notIn` for a `text` or `tags` one. An entry that does not set that filter at all is never hidden.
- `currencies` removes coins: `removeUnits` names single coins and `removeFamilies` whole families. A family's smallest coin can only be removed together with the whole family, so every remaining family can still pay and give change. While the layer is on, nobody earns, pays with, picks or drops a removed coin, and the purse line leaves it out. A price listed in a removed coin is shown in the largest remaining coin that can pay it exactly, with the same value: Gravewatch's long night removes the crown, so a watch pistol at 3 crowns costs 15 shillings. An item priced in a removed family has no price.
- `items` changes where things are sold and what drops, never what exists. `market.removeSellers` removes sellers from your market. At least one seller always remains, because a market with no sellers lets anybody sell everything, so a removal that would empty the market, even by two layers together, is not applied. `market.unsold` stops every seller from offering the matching wares, with filters like the market's own (it is added to the market's `unsold`). `lootTables` replaces loot tables you already have, by id, with tables of the same shape, so every creature, threat tier and seller's `stock` that names one rolls the replacement; when several active layers replace one table, the last of them wins. An unsold item is still an item: it can be carried, used, found in loot and handed out by the Game Master, and a seller's `stock` table may still roll it.

```json
"items": {
  "market": { "removeSellers": ["magic_dealer", "scribe"], "unsold": [{ "tag": "magical" }] },
  "lootTables": [{ "id": "treasure_low", "label": "Pocket treasure", "entries": [{ "coins": "sp", "weight": 1, "count": "4d6" }] }]
}
```

**What a layer cannot do.** It cannot add an enum value, add a field, a skill, a pool or a rest, add a seller or a loot table, change the resolution kind, touch live state or combat numbers, or add a model call. A value a layer _added_ would be unknown to every other reader of the sheet, so layers can only remove values. Anything beyond this list is a change to the ruleset itself, or a second ruleset.

**Conflicts.** `conflicts` names layers that cannot be on together. Naming one side of the pair is enough. The wizard disables the other toggle, and if a saved choice somehow has both, the one declared **later** is dropped, so the same two choices always give the same rules.

**A sheet that already has a removed value keeps it.** Nothing rewrites a character. The editor stops offering the value, and a character who already had it still shows it. Turn the layer off in a new game and the value is offered again. The same is true of a hidden catalog entry: it is left out of the picker, and a row a player already picked stays on the sheet. Coins that a layer removes stay in the bag of anyone who already carries them.

**Limits.** 12 layers per ruleset, and 4000 characters of guidance per layer counting both strings together. A packaged ruleset that declares `layers`, or a base `gm.worldGuidance`, needs Capability API 1.25, one whose layers take coins out needs 1.64, and one whose layers change its `items` needs 1.813. A ruleset you import is validated by the Engine that reads it, so it needs nothing.

**Layers written by somebody else** (a Low Magic layer for a ruleset you did not write, shipped in its own file) are not supported. A layer ships inside the ruleset it belongs to.

## Translations

**Translations** (Capability API 1.811). A ruleset's display strings in another language are one translation per language, named by the language's code as the Engine's own language packs are (`ru`, `pt-BR`, `zh-Hans`). In the official agents catalog each is a language pack beside the ruleset's file (below). A ruleset package file you share may carry them inside instead, one file per language beside `ruleset.json`: `locales/<language>.json`, listed in the manifest like the other files. Either way, each is a package localization catalog with a `ruleset` section: every key is a display string of the ruleset or its catalogs, word for word in English, and its value is that string in the file's language.

```json
{
  "_meta": { "locale": "ru", "direction": "ltr" },
  "package": { "name": "5e (SRD 5.1)" },
  "ruleset": { "Prone": "Лежащий", "Fire Bolt": "Огненный снаряд", "Goblin": "Гоблин" }
}
```

`_meta.locale` must be the language the file is named for, and the file contains `$schema`, `_meta`, `package` and `ruleset` and nothing else, and every value must be text. A string left empty is not translated yet and shows in English; a file with no `ruleset` section (a package's own English listing, `locales/en.json`) translates nothing. Translations are display only: the rules, the sheet commands and everything the Game Master is told still use the English. A fight's screen (names, conditions, actions, spells, the log and the turn order) shows each string in the player's language where the ruleset's translation has it, first from the language's own file and then from its base language (`pt` for `pt-BR`), and in English otherwise; "Goblin 2" uses the translation of "Goblin" with its number. A package file with translations needs Capability API 1.811. Importing it keeps only the translation in the language the Engine is set to (or its base language) and drops the rest; to read the ruleset in another language, switch the Engine's language and import the file again, which replaces the saved translation. Translations are not part of the version, so importing the same version again with a corrected translation replaces it too, and importing a file of that version with no translations keeps the saved one.

A catalog ruleset never carries `locales/<language>.json` inside its file (one that does is refused before it is downloaded). Its translations are language packs (Capability API 1.811): one JSON file per language, `<id>-<version>.<language>.json`, published beside `<id>-<version>.ruleset.json` and containing exactly what a `locales/<language>.json` contains (`_meta.locale` the language it is named for, and a `ruleset` section). The catalog entry lists them beside its `artifact`:

```json
"locales": {
  "ru": {
    "url": "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Agents/main/artifacts/ember-roads-1.0.0.ru.json",
    "sha256": "<64 hex>",
    "bytes": 812345,
    "name": "Угольные дороги",
    "description": "<the store card's description in Russian>"
  }
}
```

Each pack is an https URL of the same form as the artifact's, named for its version and language, with its sha256 and its size (at most 8 MB); a ruleset lists at most 40, never `en` (English is the ruleset itself), and its manifest declares Capability API 1.811. `name` and `description` are the store card's in that language, so the card reads in the Engine's language without fetching the pack. An install fetches the ruleset's file and then only the pack in the language the Engine is set to (or its base language), checks its size, checksum and language, and keeps it with the installed version. When the Engine's language changes (and each time a page opens in it), each installed catalog ruleset that lists a pack in the new language fetches it and the old language's pack is removed. If a pack cannot be downloaded (offline, none listed, or not the file the catalog lists), the ruleset stays in English; the next install or change of language tries again. An update keeps the previous version for rollback, without its pack: after a rollback the next change of language fetches that version's pack again, if the catalog still lists it.

## Moving values to new ids: `sheet.migrations`

Adding things needs no migration. When a new layout moves a value somewhere else (a renamed field, one level that becomes a level per class, one pool of hit dice that becomes one per die), say how in `sheet.migrations` (Capability API 1.77), so every character made on the old layout keeps its numbers: in the library, in games, in old saves, branches and checkpoints, and in imported cards.

```json
"migrations": [
  {
    "from": 3,
    "steps": [
      { "rename": "field", "from": "xp", "to": "experience" },
      {
        "route": "level",
        "by": "class",
        "cases": [
          { "words": ["fighter"], "to": "level_fighter" },
          { "words": ["wizard"], "to": "level_wizard" }
        ],
        "else": "level_other",
        "default": 1
      },
      {
        "routeLive": "pool",
        "from": "hit_dice",
        "cases": ["hit_dice_d6", "hit_dice_d8", "hit_dice_d10", "hit_dice_d12"],
        "else": "hit_dice_d8"
      }
    ]
  }
]
```

- Each entry moves a stored sheet from version `from` to `from + 1`, and runs for every sheet stored at that version or older, in order. Never remove one once it has shipped: a sheet stored long ago still needs it. A version that only adds things needs no entry.
- `rename` (an `ability`, `skill`, `save` or `field`): the value is copied to its new id. A renamed skill or save keeps its bonus. A rename may continue one from an earlier entry, or copy into a field that a later `route` moves again; the import follows the chain to where it ends.
- `route`: one field's value is copied to a field chosen by the text of another field. A case wins when its words appear in `by`'s text as whole words (only letters join a word, so "Fighter3" names a fighter), ignoring case, and exactly one case does. If no case matches, or several match ("Fighter 3 / Wizard 2", where one number cannot be split without asking), the value goes to `else`. `default` stands in for a sheet that never stored the value. `by` is a field the sheet has, or one an earlier layout renamed away. The targets are number or text fields with no default, or a default of 0 or empty: the value lands in one of them and every other keeps its default, so any other default would look like a level that was never given. If a later rename moves a target, the value follows it.
- `routeLive` (a `pool` or `track` of the live state): the stored value goes to the one of `cases` the migrated sheet shows (a pool with a maximum above 0, a track the sheet does not hide), else to `else`. The tracks a value goes to are all wound tracks (the marks move) or all plain ones (the number moves).
- `setColumn` (Capability API 1.794): `{ "setColumn": { "list": "attacks", "where": { "name": ["Dagger", "Rapier"], "ability": ["str", "dex"] }, "column": "ability", "to": "finesse" } }` sets one column on every row of a list whose `where` columns each hold one of the values listed (text matches ignoring case and spaces at its ends; a number matches exactly). Use it to fix rows made before your ruleset had the right value, such as attack rows made before a weapon's ability choice existed. The list and every column it names must be on the sheet.
- Every other build step copies: the old value stays where it was, so an older version of your ruleset still reads the sheet as it did, and the step never overwrites a value already in its target. `setColumn` is the one step that overwrites.
- The import refuses an entry at or above `sheet.version`, two entries from the same version, a step that writes to an id the sheet does not have, a case listed twice, and a `rename` or `routeLive` that reads from an id the sheet still has (an id moved away is never used again, which is what makes those steps safe to run again).
- Sheets are migrated whenever they are read, and the new layout is stored at the next edit. Live state has no version of its own, so `routeLive` runs on every read: the old key is dropped and its value moves only while the new key is not there yet, so a value spent or rested since is never overwritten. The first write after the update makes the move permanent: a sheet corrected later (a class level moved by hand) does not move it again. A fight already in progress when the new version arrives still ends, as before.
