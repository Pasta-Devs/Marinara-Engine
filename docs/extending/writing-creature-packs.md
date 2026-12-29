# Writing Creature Packs

A **creature pack** is a set of art for the creatures you fight in Game mode. When you choose a pack, each enemy that has no picture of its own and that the pack has art for is drawn with that art on the battle board instead of a token. The art faces the way the enemy last moved and is drawn at the creature's own size. Enemies without art in the pack keep their tokens. See [Tactical battles and terrain](../game/combat.md#tactical-battles-and-terrain) for how it looks in play.

A pack is one JSON file (`.creatures.json`). The easiest way to make one is the **Creatures** tab in Pixelforge, an outside tool that builds the file from one picture per creature. This guide describes the file itself, for anyone who builds packs another way.

## Use a pack

Before you start, make or download a `.creatures.json` file. Pixelforge is a separate authoring app, not part of Marinara.

1. Open the **Creatures** tab in Pixelforge.
2. To load a file, choose **Import a creature pack file**. For a pack you made in Pixelforge, choose **Save to the library**.
3. Choose **Use for fights**.

The chosen pack is used for every fight. To go back to tokens, remove the chosen pack or choose **Use tokens instead**.

## The file

```json
{
  "creaturePackVersion": 1,
  "id": "my-monsters",
  "name": "My monsters",
  "version": 1,
  "author": "Robin",
  "tileSize": 48,
  "sheets": [{ "id": "s1", "png": "data:image/png;base64,iVBORw0KGgo...", "width": 2048, "height": 1536 }],
  "creatures": [
    {
      "id": "goblin",
      "match": ["5e-2014/creatures/goblin", "Goblin"],
      "size": "small",
      "w": 1,
      "h": 2,
      "frames": 1,
      "variants": [
        { "sheet": "s1", "x": 0, "y": 0 },
        { "sheet": "s1", "x": 1, "y": 0 }
      ]
    }
  ]
}
```

| Field | What it is |
| --- | --- |
| `creaturePackVersion` | `1`, or `2` for a pack with flying art (Capability API 1.352). |
| `id` | Lowercase letters, digits, `_` and `-`. The library files an imported pack under `local/<id>`. |
| `name`, `author` | Shown in the library. `author` is optional. |
| `version` | A whole number. A version is never rewritten: to change a pack, raise its version. Importing the same file again changes nothing. |
| `tileSize` | One cell in pixels, a multiple of 16 from 16 to 96. Game mode's grid is 48. |
| `sheets` | Up to 64 pictures, each at most 8192 pixels on a side. |
| `creatures` | Up to 2000 creatures. |
| File size | At most 32 MB. |

## Sheets

A sheet's `png` must be a PNG **data URL**: `data:image/png;base64,` followed by base64 and nothing else. A link to an image elsewhere is refused, and so is anything after the base64. This way a pack can only ever show its own pictures. The `width` and `height` must be the PNG's real size; the Engine reads the size from the picture's header and refuses a pack whose sheet sizes don't match.

## A creature

| Field | What it is |
| --- | --- |
| `id` | The creature's id in the pack, unique. |
| `match` | The creatures this art applies to, 1 to 16 entries. Each entry is a ruleset creature or a name, and one list can mix both kinds. |
| `size`     | `tiny`, `small`, `medium`, `large`, `huge` or `gargantuan`. A label for people reading the file. It changes neither the picture (`w` and `h` set its size) nor how many squares the creature fills, which is one unless its ruleset says more.                           |
| `w`, `h` | One frame's size in cells, 1 to 6 each. |
| `frames` | `1` for a still creature, `3` for a walking one (step, stand, step). |
| `variants` | 1 to 8 looks (alternative appearances). Each gives where its block starts on a sheet: `sheet` and the top-left cell `x`, `y`. |
| `fly` | Optional, needs `creaturePackVersion` 2: the blocks used for flying, laid out like a walking block (three frames across, the four facings down) and positioned the same way as `variants`. Give one block that all looks share, or one block per look in the same order. |

### Flying

While a creature with `fly` is shown in the air during a fight, it is drawn from its flying block, and the frames play in the order 0, 1, 2, 1. A creature is shown in the air when it has any of these:

- a fly speed and no walk speed
- hovering
- a position above the ground
- a flying move this turn (a move that is only possible by flying, such as over water)

Otherwise it is drawn from its normal look.

An Experience map pack whose creature packs have flying art needs Capability API 1.352.

### What `match` names

- **A ruleset creature:** `<catalog>/<entry>` (for example `creatures/goblin`) matches that bestiary entry in any ruleset. `<ruleset>/<catalog>/<entry>` (for example `5e-2014/creatures/goblin`) matches it only in that ruleset.
- **A name:** matches an enemy by its name. Case and punctuation are ignored, and so is a trailing number, so "Goblin 2" is a goblin.

A fighter from a ruleset's bestiary is matched by its entry first, then by its name. If two creatures match the same thing, the one listed first in the pack wins; the Engine notes this when the pack is imported.

### Sizes

Frames are counted in cells, and a creature is drawn standing on the bottom of its square, centred, so a large creature overlaps the squares around it. These sizes look right on the 48-pixel grid:

| Creature | Frame (`w` by `h`) |
| --- | --- |
| Tiny, or a small or medium four-legged creature | 1 by 1 |
| Small or medium, standing upright | 1 by 2 |
| Large | 2 by 2, or 2 by 3 if it stands upright (an ogre, a golem) |
| Huge | 3 by 3, or 3 by 4 standing upright (a giant) |
| Gargantuan | 4 by 4 |

### The block: rows and frames

Each look is a **block** on its sheet. A block is `frames` frames across and 4 rows down, and each frame is `w` by `h` cells. The rows are the facings, in this order:

1. down (towards the viewer)
2. left
3. right
4. up (seen from behind)

A still creature (`frames: 1`) is one column of the four facings. A walking one (`frames: 3`) has step, stand and step across each row, as in a typical walking sprite sheet. Every block must lie wholly inside its sheet; the Engine lists any block that goes past the edge.

### Looks

A creature with several looks (other clothes, colours or weapons) gives each of its fighters one of those looks. A fighter keeps the same look every time it is drawn, and two goblins in one fight can differ. All of a creature's looks are the same size.

In Pixelforge's **Creatures** tab, **Add looks** beside a creature adds more pictures of the same size as its first, up to eight in all.
