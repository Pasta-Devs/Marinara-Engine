# Writing Game Mode Rulesets

A ruleset tells Game mode how a tabletop system works: which dice a check rolls, what is on the character sheet, which resources get spent, and what a rest restores. Write one to bring your own system into Game mode and share it. To play on a ruleset somebody else made, see [Playing with a Ruleset](../game/rulesets.md).

A ruleset is one JSON file. It is data, not code, so nothing in it runs and importing one cannot harm your computer. Read the Game Master text before you import somebody else's file, because that text is sent to the model in every game that uses the ruleset.

This page covers starting, trying and sharing a ruleset. To plan one first (how the parts fit together, how deep to go in combat, and what worked for other systems), read the [Ruleset Design Guide](ruleset-design-guide.md). To make a small ruleset from a form instead of a JSON file, use **Chat settings → Ruleset → New ruleset…** (see [Make your own ruleset](../game/rulesets.md#make-your-own-ruleset)).

## Start a ruleset

1. Copy the example file that matches how your system rolls:
   - [`ember-roads.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/ember-roads.json) is a small 2d6 system with three stats. It shows that nothing in the format assumes a d20 or six abilities.
   - [`gravewatch.json`](https://github.com/Pasta-Devs/Marinara-Engine/blob/staging/docs/examples/rulesets/gravewatch.json) is a small ten-sided dice pool with three ratings and six trades.
   - The official [5e (SRD 5.1) package](https://github.com/Pasta-Devs/Marinara-Agents/tree/staging/packages/ruleset-5e-2014), a full-size example. Its `ruleset.json` and `catalogs/` are what the Agents page installs.
2. Change `id` to your own. An id is lowercase letters, digits, and single hyphens, such as `ember-roads`.
3. Open your copy in a text editor such as Notepad or VS Code, and save it with the `.json` ending. Change `name` first, then the ability names in `sheet`, then `rests` and the `gm` text. [Parts of the file](#parts-of-the-file) lists each key, and [Reference pages](#reference-pages) links the pages that explain them.
4. Import it (see [Try your ruleset](#try-your-ruleset)). The import checks the whole file before it saves anything, and names the first three problems with their place in the file.
5. Create a new game (see [Game Mode: Getting Started](../game/getting-started.md)), pick your ruleset under **Rules**, and play a few checks.

If it did not work, see [Troubleshooting](#troubleshooting).

To get help in your editor while you type, add this as the first line inside the file's outer braces. It points the editor at the JSON Schema:

```json
"$schema": "https://raw.githubusercontent.com/Pasta-Devs/Marinara-Engine/staging/docs/extending/ruleset.schema.json",
```

The schema catches misspelled keys and wrong types. It cannot check that names point at things that exist, such as a skill naming an ability. The import does that. You can add a `"$comment": "..."` line to any object to leave yourself a note. The Engine ignores it.

## What a ruleset can and cannot do

A ruleset fills in the blanks of a mechanic the Engine already knows. The Engine knows five ways to resolve a check, and your file picks one with `resolution.kind`:

- **`dice-sum`**: roll some dice, add numbers from the sheet, and meet or beat a difficulty. That covers d20 systems, 2d6 plus stat systems, and many others.
- **`dice-pool`**: throw the character's own number of dice and count the ones that reach a target. That covers systems where a rating is a handful of dice rather than a bonus.
- **`dice-highest`**: throw a pool and read its highest die, or add its highest few. That covers Blades in the Dark and Trophy Dark.
- **`roll-against`**: roll at or under (or over) the sheet's number. That covers percentile skills and GURPS checks.
- **`symbol-pool`**: build and upgrade narrative dice, then cancel opposing symbols. That covers Genesys checks and fights.

All five are described in full under [Resolution kinds](ruleset-checks.md#resolution-kinds). The [Ruleset Design Guide](ruleset-design-guide.md#checks-dice-and-the-sheet) lists more systems each kind fits.

A mechanic that does not fit these shapes, such as opposed pools or sum pools with a wild die (as in OpenD6), cannot be written in a ruleset file. It needs a new resolution kind inside the Engine, which is a code contribution with tests. If your system needs one, [open a feature request](https://github.com/Pasta-Devs/Marinara-Engine/issues/new/choose) on the Engine repository and describe the mechanic with a few worked rolls. Those rolls become the tests.

The same goes for anything else the Engine is missing for your ruleset to work, in checks, sheets, items or fights: [open an issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) on the Engine repository and say what your rules need, rather than bending the rules to fit.

Game mode resolves a fight with either Marinara's own combat or your ruleset's rules. An optional `battle` block lets Marinara's combat use the numbers on your character sheets: see [Battles](ruleset-combat.md#battles-lending-the-sheet-to-marinaras-combat). An optional `combat` block defines how the ruleset resolves the fight itself: see [Combat](ruleset-combat.md#combat-a-fight-your-own-rules-resolve). An optional `cya` block defines fights as a few big choices: see [Capability API 1.882](../development/optional-agent-packages.md#capability-api-1882-a-rulesets-choose-your-action-fights). The game's **Combat preference** selects the **Turn-based** presentation, a **Tactical** battlefield when the ruleset defines distance, **Choose Your Action** when it has a `cya` block, or **Narrated**, where the Game Master tells the fight in the story and Marinara rolls the attacks from the character sheets. A ruleset can limit which of these its games use with `combat.styles`, where `classic` is the id of **Turn-based** (see [Positions: a fight on a board](ruleset-combat.md#positions-a-fight-on-a-board)). To find out which types suit your rules, see [Choose the combat types for your ruleset](ruleset-design-guide.md#choose-the-combat-types-for-your-ruleset). How deep a ruleset should go in fights is in [Combat](ruleset-design-guide.md#combat) in the Ruleset Design Guide.

## Parts of the file

| Key             | What it contains                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------- |
| `schemaVersion` | Always `1`.                                                                                       |
| `id`, `version` | Your ruleset's name for the Engine, and a whole number you raise every time you publish a change. |
| `name`          | What players see in the setup wizard.                                                             |
| `edition`       | Optional. One line about which edition or draft this is.                                          |
| `license`       | Optional. An SPDX id and the attribution text your source requires.                               |
| `coverage`      | What the ruleset handles, plus the one-line summary shown in the setup wizard.                    |
| `resolution`    | How a check or a save is rolled.                                                                  |
| `sheet`         | Everything on the character sheet.                                                                |
| `party`         | Optional. A shared party sheet, such as a crew, a ship or shared story points.                    |
| `clocks`        | Optional. Progress clocks the Game Master creates and ticks, and the sizes it may use.            |
| `rests`         | What each kind of rest restores and clears.                                                       |
| `gm`            | The text the Game Master model is given, and which sheet values it sees for each character.       |
| `gmReference`   | Optional. Fuller rules for the Game Master, up to 16,000 characters.                              |
| `catalogs`      | Optional. Ready-made entries the sheet editor offers, so players do not type long lists by hand.  |
| `items`         | Optional. The terms your items use: categories, rarities, stats, slots, money.                    |
| `battle`        | Optional. What a battle may read from the sheet, and what it writes back afterwards.              |
| `combat`        | Optional. How your own rules resolve a fight, and what the battle screen then shows.              |
| `cya`           | Optional. How a fight goes in Choose Your Action.                                                 |
| `layers`        | Optional. Variants of your ruleset a player turns on when a game is created.                      |

[Ruleset Sheets](ruleset-sheets.md) explains `sheet`, `party`, `clocks`, `rests`, `gm` and `gmReference`. The other keys each have their own page (see [Reference pages](#reference-pages)).

The file may be up to 512 KB (256 KB before Capability API 1.340). Text that ends up in a prompt (names, labels, Game Master text) cannot contain line breaks, square brackets or double curly braces.

Ids inside the sheet (abilities, skills, fields, pools, and so on) are lowercase letters, digits, and underscores, starting with a letter, such as `grit_max`. Keep ids stable once you publish, because saved characters, other rulesets that borrow your catalogs, and experience overlays all point at them.

## Reference pages

Read the ruleset pages in this order:

1. Writing Game mode Rulesets (this page): start, try and share a ruleset.
2. [Ruleset Design Guide](ruleset-design-guide.md): plan a ruleset, choose how deep it goes in fights, and learn from systems already converted.
3. The reference pages below, one subject each, in the order you are likely to need them.
4. [Writing Creature Packs](writing-creature-packs.md): art for your bestiary on the battle board.

The reference pages:

- [Ruleset Checks](ruleset-checks.md): the five resolution kinds, outcome bands, checks that roll their own way, and spending or charms that change a roll.
- [Ruleset Sheets](ruleset-sheets.md): abilities, skills, fields and lists, live states, wound tracks, penalties, rests, the Game Master text, the party sheet and progress clocks.
- [Ruleset Catalogs](ruleset-catalogs.md): ready-made entries the sheet editor offers in a picker.
- [Ruleset Entry Mechanics](ruleset-mechanics.md): the `mechanics` block of a catalog entry, read by checks, rests and fights.
- [Ruleset Character Builder](ruleset-character-builder.md): making a character in steps, from race and class to scores, proficiencies, spells and gear.
- [Ruleset Items](ruleset-items.md): categories, weapons, armor, ammunition, loot, money, starting gear and markets.
- [Ruleset Combat](ruleset-combat.md): the `battle` block and the `combat` block, with the bestiary, board, reactions and contests.
- [Ruleset Layers, Translations and Migrations](ruleset-layers-and-translations.md): variants a player turns on for one game, translations, and moving values to new ids when a sheet changes.

## Try your ruleset

Before you start, turn on **Allow custom agent imports** under **Settings → Advanced → Security**. Imported rulesets use the same safety switch as imported agents, so it is off until you turn it on. Importing also needs localhost access or the admin secret (**Settings → Advanced → Security**).

1. Open **Library → Agents** and click **Import agents** (the download icon next to **Starter kits**). In the classic layout, it is the download icon at the top of the **Agents** panel.
2. Pick **Game mode ruleset** and choose your JSON file, or a ruleset package file ending in `.ruleset.json` (see [Sharing your ruleset](#sharing-your-ruleset)).
3. Read the review. It shows the name, version, license, what the ruleset covers and the Game Master text. Choose **Import**.

Your ruleset appears in the setup wizard's **Rules** choice for new games, and in the classic **Agents** panel's **Rules** section. A ruleset imported from a file is filed as `local/<your id>`, so it is never confused with an official ruleset or somebody else's.

### Change a ruleset you already imported

An imported version is never rewritten. If you import a changed file with the same `version`, the import is refused and asks you to raise the number. A game stays on the version it was created on until the player chooses **Update this game** in its Journal, so an import never changes the math of a running campaign.

While you draft, the loop is: edit, raise `version`, import, then start a new game or update the one you test in. Old versions stay installed beside the new one until you remove the ruleset from the **Rules** section. Removing a ruleset that a game still uses makes that game say its ruleset is missing until you import it again.

If you change the shape of the sheet (add, remove, or rename things), raise `sheet.version` too. Existing sheets are read tolerantly: values the new sheet does not know are kept, and missing ones take their defaults.

## Sharing your ruleset

There are four ways to share. An experience can also add adventure content to your ruleset with an overlay (see [Layers, overlays and migrations](ruleset-design-guide.md#layers-overlays-and-migrations)).

### As a file

Send the JSON file to a friend. They import it the same way you did.

### As a package file

A ruleset too big for one file, with catalogs in their own files, is shared as one plain JSON file named `<name>.ruleset.json`. It contains the package manifest and the ruleset's documents, each stored as base64 (a way to write a file as plain text):

```json
{
  "format": "marinara-ruleset",
  "version": 1,
  "manifest": { "kind": ["ruleset"], "…": "the package manifest" },
  "files": {
    "ruleset.json": "<base64>",
    "catalogs/spells.json": "<base64>",
    "locales/ru.json": "<base64>"
  }
}
```

The manifest lists `ruleset.json`, each `catalogs/<id>.json` and each translation in `locales/<language>.json` in `contributions.assets.paths` and in `files`, with each one's size and sha256 (a fingerprint of the file). A ruleset editor such as Pixelforge makes one. **Import agents** → **Game mode ruleset** accepts the file and shows the same review as for a ruleset file, with each catalog and its number of entries. A language pack (one translation in its own file) is picked together with its `.ruleset.json` file in the same import. Only the pack in Marinara's current language is used, or the pack for its base language (`pt` for `pt-BR`).

The file is read as data and never installed as a package. Nothing in it is compressed, so its contents are never larger than the file itself. Limits:

- It is filed as `local/<its id>`, like a ruleset file.
- It is at most 132 MB, with at most 12 catalog files of 2 MB each and 40 translations of 8 MB each (see [Translations](ruleset-layers-and-translations.md#translations)).
- A version covers the ruleset and its catalogs together, so a changed catalog needs a higher `version` too.
- Ruleset packages are not accepted as zips.

It is refused, with the reason, if:

- it contains another key or any other file, or a document that is not strict base64 or not UTF-8 text
- its manifest asks for more than a ruleset needs (any code, permissions or other contributions)
- a file is not the one the manifest lists
- a `$comment` is longer than 2,000 characters, or `$schema` names anything but the Engine's own schema
- the ruleset or a catalog fails validation

### From a GitHub repository

If you keep your work in a public GitHub repository, put each ruleset in a `rulesets` folder at the top of the repository, one file per ruleset:

```text
your-repository/
  agents.json        (optional, only if you also share agents)
  rulesets/
    ember-roads.json
    another-system.json
```

A user adds your repository once, reviews what it contains, and syncs later to receive new versions. The custom repository list is an advanced feature. The person running the server turns it on with `ENABLE_CUSTOM_AGENT_REPOS=true`, then opens **Library → Agents → Custom sources**. Rulesets from a repository are filed under the repository owner's name, such as `alice/ember-roads`, so two authors can both publish a ruleset called `v20` without clashing.

Two limits apply. A repository can have at most 32 JSON files directly inside `rulesets`, and one with more is refused. An account named `local` cannot publish rulesets, because `local/` is reserved for rulesets imported from a file.

### In the official catalog

A widely played system with clean licensing can be offered to everyone through **Library → Agents**. To propose one, open a pull request to the [Marinara-Agents](https://github.com/Pasta-Devs/Marinara-Agents) repository. Look at the `ruleset-5e-2014` package there for the layout.

<a id="through-the-official-agents-catalog"></a>

A ruleset published in the catalog is a ruleset package file of exactly this shape, `<id>.ruleset.json`, never a package zip. Its manifest declares Capability API 1.374 or newer, so an older Engine is never offered it. The Engine reads it with the same reader and checks as a package file you import, checks it against the manifest the catalog lists, and installs it like any catalog package. A catalog ruleset whose artifact is a zip is refused before anything is downloaded; rulesets already installed keep working. An official ruleset keeps its bare id, with no `local/` or owner name in front.

## Licensing

Only publish rules text you have the right to share. Many systems publish a reference document under an open license, and that document is what you may copy from. Put the license id (an SPDX id, a short standard name such as `CC-BY-4.0`) and the attribution text the license asks for under `license`. Do not copy text from rulebooks that are not openly licensed. A ruleset mostly needs names and numbers. Write the Game Master text in your own words.

## Troubleshooting

- **The import says a name does not exist.** Something in the file points at an id that is not declared, such as a skill naming an ability you removed. The message gives the path to the line.
- **The import says a version is already installed with different contents.** Raise `version` and import again.
- **My ruleset is missing from the setup wizard.** Check that **Allow custom agent imports** is on. While it is off, imported rulesets are left out of new games, and games that already use one keep working.
- **A game says its ruleset is missing.** The exact version the game uses is not installed. Import that version of the file again.
- **My rules need something the Engine cannot do.** If no key or value on the reference pages covers a rule your system needs, [open an issue](https://github.com/Pasta-Devs/Marinara-Engine/issues/new?template=feature_request.md) on the Engine repository. Say what the rule does and give a worked example from play.
