# Lorebooks Overview

A lorebook is a set of world facts the AI reads when their keywords come up in the chat. Use one for places, factions, backstories and rules, so you do not repeat them in every message.

Each lorebook holds entries. An entry has trigger keywords and a block of text. When a keyword appears in the recent chat, Marinara adds the entry's text to the prompt, the text sent to the model for one reply. Lorebooks are also called World Info in other tools.

For example, an entry with the keyword `Eldoria` and the text below makes the AI know the city whenever someone mentions it.

```text
Eldoria is a rainy port city ruled by a council of nine merchants.
```

Keyword matching works with any model and needs no setup. To match by meaning instead of exact words, see [Semantic Search for Lorebooks](semantic-search.md).

## Create a lorebook and add an entry

1. Open the **Lorebooks** panel from the top bar.
2. Click **Add** (the plus icon). The **Create lorebook** window opens.
3. Type a **Name**. This field is required.
4. Add a **Description** if you want.
5. Pick a **Category**. The default is **Other**. If you will link this lorebook to a character, pick **Character**, because the character's picker lists only that category.
6. Optional: turn on **Vectors** to let entries also match by meaning once you vectorize them. It starts the way **Settings → Advanced → Features → Vectors on for new lorebooks** says, which is off unless you change it. See [Semantic Search for Lorebooks](semantic-search.md).
7. Click **Create lorebook**. The new lorebook appears in the list.
8. Click the lorebook's row. The full-page editor opens.
9. Click the **Entries** tab.
10. Click **Add entry**. A new, empty entry row appears.
11. Type a name in the row, such as `Eldoria`, then click the row to open it.
12. In **Primary keys**, type `Eldoria` and press <kbd>Enter</kbd>.
13. In **Content**, write the text for the AI.

The entry saves automatically a moment after you stop typing, and you see **Saved automatically**. Now the entry joins the prompt whenever its keyword matches. For keywords, position and timing, see [Lorebook Entries: Keys, Position, and Timing](entries.md).

If it did not work: check that the lorebook is active in the chat (see below), that its **Enabled** switch is on, and that the keyword appears in the last few messages. Marinara scans only as many messages as the **Scan depth** setting says.

## Make a lorebook active in a chat

The AI receives a lorebook's entries only when the lorebook is active in the open chat. There are three ways.

| Way | Where you set it | Active in |
| --- | --- | --- |
| Global | **Global** switch on the lorebook's **Overview** tab | Every chat |
| Linked | Lorebook's **Overview** tab, or the character or persona editor | Chats with that character or persona |
| Added to one chat | **Chat settings → Lorebooks**, or the chat button on a row in the **Lorebooks** panel | That chat only |

A lorebook cannot be both global and linked. Turning on **Global** clears its character and persona links when you save.

To give another lorebook the same links, click **Copy links** on the **Overview** tab, open the other lorebook, click **Paste links** and save. Pasting adds to the links that lorebook already has.

An active lorebook still needs its **Enabled** switch on. For linking, see [Linking Lorebooks to Characters and Personas](linking-to-characters.md).

## The Overview tab settings

Open a lorebook and click **Overview** to set how the whole lorebook behaves.

| Setting | What it does | Default |
| --- | --- | --- |
| **Scan depth** | How many recent messages Marinara checks for keywords. 0 scans the whole chat. | 2 |
| **Token budget** | The most tokens this lorebook can add to one reply. 0 means no limit. | 2048 |
| **Entry limit** | The most entries this lorebook can add to one reply. Range 1 to 1000. | 100 |
| **Max depth** | Extra passes for recursion. Shown only when **Recursive** is on. Range 1 to 10. | 3 |

Tokens are small pieces of text that models count; about three-quarters of a word in English. For what each limit does, and what recursion means, see [Lorebook Token Budgets and Recursion](token-budgets.md).

The tab also has these switches.

- **Enabled** turns the whole lorebook on or off. It is on by default.
- **Global** makes the lorebook active in every chat.
- **Recursive** lets an activated entry's text trigger more entries. It is off by default.
- **Vectors** lets entries also match by meaning. A new lorebook starts with the value of **Vectors on for new lorebooks** in **Settings → Advanced → Features** (off by default), or with the choice you made in the **Create lorebook** window. Keywords still work either way.

**New entries** sets the position every new entry starts with. See [Where new entries go](entries.md#where-new-entries-go).

The **Semantic search (embeddings)** panel below the switches is covered in [Semantic Search for Lorebooks](semantic-search.md).

## Give a lorebook a picture

The picture appears in the **Lorebooks** panel and the lorebook pickers.

1. Open the lorebook and stay on the **Overview** tab. **Image** is the first section.
2. Click **Upload image** and pick a file, or click **Generate with AI** to create a cover with your image generation connection. **Generate with AI** is greyed out until you set one up.
3. Drag the square on the picture to choose the part that shows, and drag its corners to resize it. The round preview shows the result.
4. Click **Save**.

A new picture starts uncropped. To remove the picture, click **Remove**.

## The Lorebooks panel

At the top of the panel, **Download** opens the card browser on downloadable lorebooks (see [Importing and Exporting Lorebooks](import-export.md#download-a-lorebook-from-chub)).

Below them are two buttons.

- **Add** opens the **Create lorebook** window.
- **Import / Export** imports lorebook files or exports lorebooks. See [Importing and Exporting Lorebooks](import-export.md).

Below the buttons:

- **Search lorebooks** filters by name, description, linked character or persona names, and tags.
- **Sort order** offers **Manual order**, **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** and **Fewest tokens**. The size sorts use the estimated size of all of a lorebook's entries, disabled ones included, which each row also shows. With **Manual order**, drag lorebooks into place, or use <kbd>Alt</kbd>+<kbd>Up</kbd> and <kbd>Alt</kbd>+<kbd>Down</kbd>.
- **More actions** (the three dots) has **Select lorebooks**, which turns on multi-select, so you can **Enable**, **Disable**, **Move**, **Export** or **Delete** several lorebooks at once.
- **New folder** makes a library folder. Drag a lorebook onto it. On a phone, hold the lorebook, then drag. These folders are separate from the entry folders inside a lorebook. Folders can hold folders: see [Folders inside folders](../characters/library-organization.md#folders-inside-folders).

Each row has a button that adds the lorebook to the open chat, **Copy** (duplicates the lorebook) and **Delete**. They appear when you hover over the row, and are always visible on mobile. A lorebook that is turned off shows an **OFF** badge. Click the picture to upload or replace it.

### Grid view

The **List view** and **Grid view** buttons sit at the end of the **Lorebooks** heading, above the list. The grid shows a picture for each lorebook, with more columns as the panel gets wider. Drag the **Picture size** slider beside the **List view** and **Grid view** buttons to make the pictures smaller or larger, from 10% to 300%. On a computer or tablet, the **Full screen** button in the panel's header opens the grid over the whole window. Press **Escape** or click the close button to go back. Opening an editor closes it too.

Click a picture to see the lorebook larger. **Edit lorebook** opens the editor. **Active** turns the lorebook on or off for every chat, the same as its **Enabled** switch.

### Float the Lorebooks panel (computer)

Click **Float Lorebooks** in the panel's header (the picture-in-picture button), or drag the header firmly, to open the panel in its own window beside your work. Stretched wide, the list shows its rows in two columns, and three in a very wide window. Moving, docking and closing work as for Settings: see [Float a panel beside your work](../chats/windows-and-layouts.md#float-a-panel-beside-your-work-computer).

### Categories

A category is a label for your library. It does not change when the lorebook activates. The tabs are **All**, **Active** (lorebooks relevant to the open chat), **World**, **Character**, **NPC**, **Spellbook** and **Other**. You can change a lorebook's category on its **Overview** tab, where **Other** is called **Uncategorized**.

## Save a lorebook set

A lorebook set is a named group of lorebooks that you use together, such as the lorebooks for one setting. You pick the whole group at once instead of each lorebook. A set refers to your lorebooks and does not copy them.

1. In the **Lorebooks** panel, click **New set**. The new set opens under **Lorebook sets**.
2. Type a name in **Set name**.
3. Click **Choose lorebooks** and tick the lorebooks for the set. Each change saves automatically.

To edit a set later, click it under **Lorebook sets**. Its **Delete set** button removes the set, and its lorebooks stay in your library. A lorebook you delete leaves every set.

Pick a set in **Use a saved set**, above **Choose lorebooks**. The field appears once you have a set, in these places:

- The **Attach lorebooks** step of a new roleplay.
- An agent's fixed source lorebooks, such as Knowledge Router's. See [Knowledge Sources: Retrieval and Router Agents](../agents/knowledge-sources.md#choose-the-sources).

Picking a set replaces the lorebooks picked there. You can then add or remove lorebooks for that chat or agent, and the saved set does not change.

## Related guides

- [Lorebook Entries: Keys, Position, and Timing](entries.md)
- [Lorebook Token Budgets and Recursion](token-budgets.md)
- [Semantic Search for Lorebooks](semantic-search.md)
- [Linking Lorebooks to Characters and Personas](linking-to-characters.md)
- [Importing and Exporting Lorebooks](import-export.md)
- [Knowledge Sources: Retrieval and Router Agents](../agents/knowledge-sources.md)
