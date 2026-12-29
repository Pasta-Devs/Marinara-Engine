# Character Colors and Roleplay Stats

The **Colors** and **Stats** tabs appear in both the Character Editor and the Persona Editor. Colors change how a character or persona looks in chat. Stats set up values you can track, such as health or hunger.

## The Colors tab

The **Colors** tab sets three colors: the name color, the dialogue color and the message box color. Leave a field empty to use the app theme's color for that part.

1. Open a character or persona in its editor.
2. Click the **Colors** tab.
3. A live **Preview** card shows a sample name and message bubble, with the color fields below it. The preview updates as you change each color, before you save.

### Extract Colors from Avatar

**Extract Colors from Avatar** picks all three colors from the avatar image. Before an avatar exists, the button is off and reads **Upload an avatar first**. You can still change any color by hand afterward.

### The three colors

Set each with the color field, or type a value:

| Field | What it colors | Example value |
| --- | --- | --- |
| **Name display color** | The name. It also accepts a gradient, see below. | `#f59e0b` |
| **Dialogue highlight color** | Text inside dialogue quotation marks. | `#ffd700` |
| **Message box color** | The background of the Roleplay message bubble. | `#123456` |

**Name display color** also accepts a CSS gradient, a smooth blend between colors:

```text
linear-gradient(90deg, #f59e0b, #ef4444)
```

**Other names** (nicknames, full names or titles, such as `Clark Kent, Kal-El, Mr. Kent`) are in the **Details** section, under **Name**. In Roleplay chats they get the name color in messages, like the main name. Turn it on per chat: **Color character names in text** in **Chat settings → Characters**, and **Color persona name in text** in **Chat settings → Persona**.

To change transparency, use **Settings → Roleplay → Roleplay messages → Roleplay messages Background Opacity**.

The slider scales the transparency saved in your character's and persona's Message Box Color: if a color has its own alpha (transparency) value, such as `rgba(255, 255, 255, 0.25)` or `#FFFFFF40`, the bubble uses that value multiplied by the slider value. Your saved color values stay as they are. Name and dialogue colors are not affected.

With **Use widget colors in chat** on, a background color you pick for the chat widget is used as the bubble color, and the slider alone sets its transparency.

Custom theme background settings and card CSS can still override the app's bubble styling.

### Where your colors show

- The name color colors the display name in chat messages. For a character it also colors the name in the chat list. For a persona it also colors the name in the persona pickers.
- A persona without a picture shows its initial on one color everywhere: its name color when it has one, otherwise a color picked for that persona that never changes. Its chat messages, its row in **Chat settings → Persona**, the persona button beside the message box, the **Colors** preview and its card in **Library → Personas** all use the same one. Set a **Name display color** to choose it yourself.
- The dialogue color colors text inside dialogue quotation marks, in straight quotes and other quote styles. You can also make this text bold in **Settings**. Conversation chats do not use it.
- The message box color sets the background of that character's or persona's message bubbles in Roleplay chats. Conversation and Game chats do not use it.

## The Stats tab

The **Stats** tab sets numbers such as HP (health points), STR (strength) or a hunger bar. When you turn stats on, Marinara adds the values to the prompt so the AI knows the current state. The values you set are the starting defaults for new chats. Agents can then change some of them during play (see [How agents update your stats](#how-agents-update-your-stats)).

The character and persona **Stats** tabs are laid out differently.

### Character stats

A character has one switch, **Enable Roleplay stats**. Off, nothing below is shown or sent. On, two sections appear:

- **Pools** are named bars with a current value, a maximum and a color. New characters start with HP and MP, each at 100 of 100.
- **Attributes** are named numbers. New characters start with STR, DEX, CON, INT, WIS and CHA, each at 10.

Click **Add** to create a pool or attribute, and the X on a row to remove it.

Roleplay chats and Legacy games use these stats. A new Roleplay chat starts the character's tracker bars from the pools, and a roleplay encounter takes their maximum HP from an HP pool. A roleplay dice roll adds a bonus from the attribute it names, so a custom attribute such as Sanity counts too. MRPG games never build a sheet from them.

In the new layout, the pools, attributes and tracker fields have their own **Roleplay Stats** section, apart from **Game Mode**. On a card that has none yet, add it with **+ Roleplay Stats** in the editor's left rail. A persona's status bars sit in its **Roleplay Stats** section too.

### Persona stats

A persona **Stats** tab has two separate blocks, each with its own switch.

- **Persona status bars**, turned on with **Enable Persona stats**, track physical and mental needs. The starter bars are Satiety, Energy, Hygiene and Mood, each at 100 of 100. Under **Status bars**, each bar has a color, an icon, a name and a maximum. Click **Add** to create one and the X to remove one.
- **Enable Roleplay stats** works like a character card. It gives your persona **Pools** (starting with HP and MP at 100 of 100) and **Attributes** (starting with STR, DEX, CON, INT, WIS and CHA at 10).

#### Say what a status bar means

Click the arrow at the end of a status bar (**More options**) to set how it works. Every option is optional. A bar you leave alone runs from 0 to its maximum, and a low value is the bad one.

| Option | What it does |
| --- | --- |
| **Minimum** | The lowest value of the bar. It can be below 0. Leave it empty for 0. |
| **Bad end** | **Low is bad** suits a bar such as Energy. **High is bad** suits a bar such as Fatigue. **Neither** suits a bar with a good middle, such as body temperature. It decides when a gauge shows its warning color, and the **Persona Stats** agent reads it. |
| **Tracking note** | Tells the **Persona Stats** agent what the ends of the bar mean and how fast the bar changes. It holds up to 2,000 characters. Only that agent reads it, not the model that writes the story. |
| **Ranges** | Names for parts of the bar, such as Rested, Tired and Exhausted. A bar holds up to 20. |

To add a range:

1. Under **Ranges**, click **Add range**.
2. Set **From** and **To**. Both values belong to the range.
3. Type a **Label**. It shows next to the bar while the value is in this range.
4. Optional: in **Effect in the story (macros work)**, write what this state does to your persona, for example `Sluggish; yawns and tires more easily.`
5. Optional: click **Add a color**. The bar has this color while the value is in the range.
6. Save the persona.

The label and the effect of the current range go into the story's prompt, next to the bar's value. Ranges without an effect, and ranges the value is not in, add nothing to the prompt. [Macros](../prompts/macros.md) in the effect are filled in again for each reply, so `{{random::stumbles::yawns}}` can pick another word each time.

- When two ranges overlap, the first one in the list counts.
- When a value falls between two ranges, such as 49.5 between 0–49 and 50–79, the lower range counts.

These options stay on the persona's card. A change counts at once in every chat that uses the persona.

If the range's label does not show, check that the bar in the chat has the same name as the bar on the card.

#### Copy or paste status bars as JSON

JSON is a plain-text format for data. It lets you copy a whole set of status bars to another persona, or paste a set from a guide.

1. On the persona's **Stats** tab, turn on **Enable Persona stats**.
2. Next to **Status bars**, click **JSON**. The bars show as a list, each with a `name`, `value`, `max` and `color`. The `value` is where the bar starts in a new chat.
   A bar with [more options](#say-what-a-status-bar-means) also has `min`, `direction` (`low_bad`, `high_bad` or `neutral`), `trackingNote` or `ranges`. A range has a `min`, a `max` and a `label`, and can have a `color` and an `effect`.
3. Copy the text, or replace it with the list you want.
4. Click **Save** in the header.

If the text is not valid JSON, a bar is missing its `name`, `value`, `max` or `color`, or one of its other values cannot be used, an error above the box says what to fix. The bars stay as they were until you fix it. To see the bars as rows again, click **Fields**.

### Tracker custom fields

**Tracker custom fields** are text fields that the trackers keep up to date, such as injuries or a reputation. Each one has a name and a starting value. Characters and personas both have them, and they work with the stat switches off.

- A character's fields are copied into each new Roleplay chat with that character. The **Character Tracker** agent updates them.
- A persona's fields need **Custom fields** switched on under **Persona fields** in the **Persona Stats** agent. A chat that has no persona fields yet starts with the names from the agent's settings and the ones on the persona. When both have the same name, the persona's starting value is used.

To add a field to a persona:

1. In the persona's **Roleplay stats** section, find **Tracker custom fields** and click **Add**.
2. Type a **Field name** and an **Initial value**.
3. Optional: in the box below them, write how the agent should track the field, for example when to change it. Only the Persona Stats agent reads this note.
4. Click **Save** in the header.

A chat that already has persona fields keeps its own list when you change the card or switch to another persona. To add the new fields to it, use [Sync from card](../roleplay/hud-and-trackers.md#bring-card-changes-into-a-chat).

### MRPG picks on a card

Both **Stats** tabs have a **Game Mode** section with an **MRPG** block, for games that use MRPG classes (every new game). Each game rolls a character's MRPG stats anew, so the card stores no numbers, only three choices. A guided builder asks for them one step at a time:

1. **Tree**: the tree the character starts in. **Auto** reads it from the card's description and personality, and shows which tree that gives.
2. **Strong in**: up to two stats that grow faster for this character. The builder shows what each stat does.
3. **Weak in**: one stat that grows more slowly, or none.
4. **Review**: the class the character has at level 1 in a new game, with its battle row, every stat, MP and Stamina.

Each choice is kept as soon as you make it. Use **Back**, **Next** and the step names to move between steps. Click **Finish** on the last step. The block then shows the review: the starting class and its stats, with the strong and weak ones marked. Click **Edit** to run the builder again. Save the card as usual to keep the changes.

The **Strong in** and **Weak in** choices make some stats more or less likely to grow in each game. The character's sister tree depends on their temperament in the game, not on the card. See [Game Mode: MRPG Classes](../game/mrpg-classes.md#choose-a-characters-trees).

The **Roleplay Stats** below the block are the pools and attributes described above. Roleplay chats and Legacy games use them. An MRPG game uses the MRPG block instead and never builds a sheet from them.

### Game Mode Icon

Both **Stats** tabs have a **Game Mode icon** block. It sets the picture on this character's or persona's round token on the board in a Game Mode fight. A small token beside the choices previews how it will look on the board.

- **Avatar** is the default. It uses the avatar, or the initials when there is no avatar.
- **Custom image** uses a picture from the card's own gallery. Pick one shown there, or upload a new one, which is added to the gallery. Save the card once before you use this.
- **Initials** always shows the initials, even with an avatar.

The same picture shows for this character in the other fight styles. If you delete the chosen picture from the gallery, the block says so. Pick another or switch back to **Avatar**.

### Ruleset sheets

When a Game Mode ruleset is installed, such as 5e (SRD 5.1), both **Stats** tabs gain a **Ruleset sheets** block below the sections above. It has one collapsible entry per installed ruleset. It also appears when a card still holds a sheet for a ruleset you no longer have.

A sheet is that character's starting build for that ruleset. A new game on the ruleset takes a copy. Changes made inside a game stay in that game and never come back to the card.

1. Open the entry and click **Add a sheet**. You get a blank sheet with every value set to the ruleset's default.
2. Fill it in. The layout comes from the ruleset: ability scores with their modifiers, fields grouped by section, lists such as attacks and spells, and skills and saves with a training level and an extra bonus. Calculated values, such as a proficiency bonus or passive Perception, update as you type and cannot be edited.
3. Save the character or persona as usual.

You can also ask Professor Mari to fill in or change a sheet, for example "give Rook a Brawn of 2 and add a crowbar to Rook's gear". She writes only that ruleset's sheet, keeps every value within the ruleset's limits and shows the change on a change card.

Some rulesets ship ready-made spells, attacks and features. Lists they fill have an **Add from catalog** button that opens a searchable picker. The rows it adds are copies that you can edit like any other row.

- Some cells are filled in by the ruleset, such as a number of uses based on an ability score or a class resource that grows with level. You can see these cells but cannot type in them. They show the note "Set by the ruleset" and are recalculated every time you edit the sheet.
- When the ruleset changes the text of a row after you added it, a line under the list says how many rows have newer text, with a **Review** button. The review shows each row with your text beside the ruleset's, and a tick per row. **Update selected** writes only the ticked rows. Only text is compared. Numbers, switches and anything you typed in another column are left alone.

A sheet for a ruleset you do not have installed is kept. It appears as one line with a **Remove** button and is never sent to the AI. You can edit it again after you install that ruleset. It is included when you export the card. A sheet for an installed ruleset that this version cannot read, such as one saved by a newer version, is also kept as it is. Its entry offers **Remove this sheet** only, so a new sheet can never overwrite it by accident. Each sheet is limited to 64 KB.

Ruleset sheets are separate from **Enable Roleplay stats**. A game on Marinara's own rules ignores them. A game on a ruleset uses the sheet instead of the Attributes above for its checks.

## How agents update your stats

The **Stats** tab sets the chat's starting state. Agents update only tracker-owned values.

| Value | Who changes it |
| --- | --- |
| Character **Pools** such as HP | The **Character Tracker** agent, from combat, healing and story events. It does not track the player's persona. |
| **Persona status bars** | The **Persona Stats** agent, after each message. |
| Persona **Pools** such as HP | The **Persona Stats** agent, when **RPG pools** is on under its **Persona fields**. Each chat starts from the values here. |
| **Tracker custom fields** | The **Character Tracker** agent for characters. The **Persona Stats** agent for your persona, when **Custom fields** is on under its **Persona fields**. |
| **Roleplay Stats** such as STR and DEX | No agent. They are sent with the card for use in combat and Game Mode, and for optional rolls in Roleplay or Game Mode. |

If you do not turn on the matching agent, tracker-owned values stay at the defaults you set. The **Stats** tab alone updates nothing during play. To turn these agents on, see [Downloadable Agents Reference](../agents/built-in-agents.md).

## How stats show in the HUD

Enabled stats appear in the HUD during a chat. The HUD is the small panel that shows your live values. Bars show as color-coded gradients. A status bar also shows the label of its current [range](#say-what-a-status-bar-means), and both ends when its minimum is not 0. See [HUD and Trackers](../roleplay/hud-and-trackers.md) for how to move or hide the HUD.

## Related guides

- [Creating and Editing Characters](creating-and-editing-characters.md)
- [Personas](personas.md)
- [HUD and Trackers](../roleplay/hud-and-trackers.md)
- [Downloadable Agents Reference](../agents/built-in-agents.md)
