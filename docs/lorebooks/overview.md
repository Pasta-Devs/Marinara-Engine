# Lorebooks Overview

A lorebook is a set of world facts the AI reads when their keywords come up in the chat. Use one for places, factions, backstories and rules, so you do not repeat them in every message.

Each lorebook holds entries. An entry has trigger keywords and a block of text. When a keyword appears in the recent chat, Marinara adds the entry's text to the prompt, the text sent to the model for one reply. Lorebooks are also called World Info in other tools.

For example, an entry with the keyword `Eldoria` and the text below makes the AI know the city whenever someone mentions it.

```text
Eldoria is a rainy port city ruled by a council of nine merchants.
```

Keyword matching works with any model and needs no setup. To match by meaning instead of exact words, see [Semantic Search for Lorebooks](semantic-search.md).

## Create a lorebook and add an entry

1. Open **Library**, then **Lorebooks**. On a computer the Library is the sidebar on the right; on a phone, or a tablet held upright, it is a full page that opens from **Library** at the top right.
2. Click **New lorebook** at the top. A new, unsaved lorebook opens as a page.
3. Type a **Name**. This field is required.
4. Add a **Description** if you want.
5. Pick a **Category**. The default is **Other**. If you will link this lorebook to a character, pick **Character**, because the character's picker lists only that category.
6. Click **Save** at the top. Nothing is saved before this. The lorebook is saved and opens as a page, with its entries listed on the left. There are no tabs: **Book settings** at the top holds the settings for the whole lorebook.
8. Click **New entry** above the entry list. The new entry, named **New entry**, opens in the entry editor. On a computer it fills the right side of the page; on a phone or tablet held upright it opens as a full page.
9. Type a name in **Name**, such as `Eldoria`.
10. In **Primary keys**, type `Eldoria` and press <kbd>Enter</kbd>.
11. In **Content**, write the text for the AI.
12. Click **Save** at the top. The top reads **Unsaved changes** until you do, and **Saved** after.

The entry now joins the prompt whenever its keyword matches. For keywords, position and timing, see [Lorebook Entries: Keys, Position, and Timing](entries.md).

If it did not work: check that the lorebook is active in the chat (see below), that its **Enabled** switch is on, and that the keyword appears in the last few messages. Marinara scans only as many messages as the **Scan depth** setting says.

## Make a lorebook active in a chat

The AI receives a lorebook's entries only when the lorebook is active in the open chat. There are three ways.

| Way | Where you set it | Active in |
| --- | --- | --- |
| Global | The **Active in every chat (global)** switch in **Book settings**, turned on | Every chat |
| Linked | **Linked characters** and **Linked personas** in **Book settings**, or the character or persona editor | Chats with that character or persona |
| Added to one chat | **Chat settings → Lorebooks**, or the chat button on a row in the **Lorebooks** panel | That chat only |

A lorebook cannot be both global and linked. With the switch off (**Off: only where it is linked below**), the text beside the switch says where it is active, for example **Not active anywhere yet**. Turning it on clears its character and persona links when you save.

To give another lorebook the same links, click **Copy links** on the **Overview** tab, open the other lorebook, click **Paste links** and save. Pasting adds to the links that lorebook already has.

An active lorebook still needs its **Enabled** switch on. For linking, see [Linking Lorebooks to Characters and Personas](linking-to-characters.md).

## The Book settings

Open a lorebook and click **Book settings** at the top to set how the whole lorebook behaves. Click **Save** after you change them.

| Setting | What it does | Default |
| --- | --- | --- |
| **Scan depth** | How many recent messages Marinara checks for keywords. 0 scans the whole chat. | 2 |
| **Token budget** | The most tokens this lorebook can add to one reply. 0 means no limit. | 2048 |
| **Entry limit** | The most entries this lorebook can add to one reply. Range 1 to 1000. | 100 |
| **Max depth** | Extra passes for recursion. Shown only when **Recursive** is on. Range 1 to 10. | 3 |

Tokens are small pieces of text that models count; about three-quarters of a word in English. For what each limit does, and what recursion means, see [Lorebook Token Budgets and Recursion](token-budgets.md).

**Book settings** also has these switches. **Enabled** and **Active in every chat (global)** are full-width rows under **Tags**, with the switch on the right, as in Settings.

- **Enabled** (**Entries can activate**) turns the whole lorebook on or off. It is on by default.
- **Active in every chat (global)** makes the lorebook active in every chat.
- **Recursive** lets an activated entry's text trigger more entries. It is off by default.
- **Vectors** lets entries also match by meaning. A new lorebook starts with the value of **Vectors on for new lorebooks** in **Settings → Advanced → Features** (off by default), or with the choice you made in the **Create lorebook** window. Keywords still work either way.

**New entries** sets the position every new entry starts with. See [Where new entries go](entries.md#where-new-entries-go).

The **Semantic search (embeddings)** panel below the switches is covered in [Semantic Search for Lorebooks](semantic-search.md).

## Give a lorebook a picture

The picture appears on the **Lorebooks** page (the table and the gallery tiles) and in the lorebook pickers.

1. Open the lorebook and click **Book settings**. **Picture** sits beside **Name** and **Category** (under them in a narrow window).
2. Click **Upload** (or **Replace**) and pick a file, or click **Generate with AI** to create a cover with your image generation connection. **Generate with AI** shows once you set one up.
3. Click **Adjust crop** (or the small picture). Drag the square on the picture to choose the part that shows, and drag its corners to resize it.
4. Click **Save**.

A new picture starts uncropped. To remove the picture, open **Adjust crop** and click **Remove**.

In the classic layout, the picture is the **Image** section at the top of the lorebook's **Overview** tab, with the same buttons.

## The Lorebooks page

Open **Library → Lorebooks**. Along the top are **Browse online** (lorebooks you can download from Chub, see [Importing and Exporting Lorebooks](import-export.md#download-a-lorebook-from-chub)), **Import** (see [Importing and Exporting Lorebooks](import-export.md)) and **New lorebook**. Below them:

- **All kinds** narrows the list to **Global**, **World**, **Character**, **NPC** or **Spellbook** lorebooks.
- **List** and **Gallery** switch between a table and picture tiles.
- The sort menu offers **Recently edited**, **A to Z**, **Z to A** and **My order**.

Click a lorebook to open it.

On a very wide window (about 2560 pixels and up) a side panel beside the list shows the lorebook your mouse pointer rests on (or the one you move to with the keyboard): its entries as a table with their keywords, tokens and when each fires, and the text of the entry you click. A click on a lorebook, or <kbd>Enter</kbd>, opens it, as on every other screen. Its editor is then centred at the same width as the other Library pages. The panel has **Open editor**, **Open beside** (split view) and **Hide panel**. See [the side panel](../characters/library-organization.md#very-wide-windows-the-side-panel).

### Organize your lorebooks

- **⋯** at the end of a row (or right-click the row) has **Tags**, **Duplicate**, **Move to folder**, **Export**, **Select** and **Delete**. On a touch screen, press and hold the row. **Duplicate** copies the lorebook with all its entries and opens the copy. **Tags** puts one of the page's tags on the lorebook or takes it off, and **New tag…** makes a new one.
- Drag a row above or below another to set your own order. The sort menu switches to **My order**.
- **New folder** (the folder icon next to the title) adds a library folder. Drag a lorebook onto it, or use **Move to folder**. These folders are separate from the entry folders inside a lorebook. Click a folder to fold it, and use its **⋯** to rename or delete it. Deleting a folder keeps its lorebooks.
- **Delete** moves the lorebook to **Recently deleted**, with **Undo** in the message that confirms it. Restore it there within 30 days and it comes back with its entries and its links to characters and chats. See [Recently deleted](../chats/managing-chats.md#recently-deleted).
- **Select** (the check icon next to the title) puts a check box on each row. Pick lorebooks, then use the bar at the bottom: **Move to folder**, **On or off**, **Export** (one `marinara-lorebooks.zip`) or **Delete**.

## In the classic layout: the Lorebooks panel

The classic panel shows the same folders and order as a list. At the top of the panel, **Download** opens the card browser on downloadable lorebooks, and **Open Library** opens the Lorebook Library, a full-page view of your lorebooks with their pictures, descriptions and entry counts. Click a lorebook there to see it larger; **Edit lorebook** opens the editor, and **Active** turns the lorebook on or off for every chat.

Below them are two buttons.

- **Add** opens the **Create lorebook** window.
- **Import** opens the **Import lorebook** strip at the top of the page, with the import options and a **Browse…** button. See [Importing and Exporting Lorebooks](import-export.md).

Below the buttons:

- **Search lorebooks** filters by name, description, linked character or persona names, and tags. `tag:name` works here too.
- **Tags**, beside the search box, shows only lorebooks with all the tags you pick, or **Untagged**. See [Tags](../characters/library-organization.md#tags).
- **Sort order** offers **Manual order**, **A-Z**, **Z-A**, **Newest**, **Oldest**, **Most tokens** and **Fewest tokens**. The size sorts use the estimated size of all of a lorebook's entries, disabled ones included, which each row also shows. With **Manual order**, drag lorebooks into place, or use <kbd>Alt</kbd>+<kbd>Up</kbd> and <kbd>Alt</kbd>+<kbd>Down</kbd>.
- **More actions** (the three dots) has **Select lorebooks**, which turns on multi-select, so you can **Enable**, **Disable**, **Move**, **Export** or **Delete** several lorebooks at once.
- **New folder** makes a library folder. Drag a lorebook onto it. On a phone, hold the lorebook, then drag. These folders are separate from the entry folders inside a lorebook. Folders can hold folders: see [Folders inside folders](../characters/library-organization.md#folders-inside-folders).

Each row has a button that adds the lorebook to the open chat, **Copy** (duplicates the lorebook) and **Delete**. They appear when you hover over the row, and are always visible on mobile. A lorebook that is turned off shows an **OFF** badge. Click the picture to upload or replace it.

### Categories

A category is a label for your library. It does not change when the lorebook activates. The tabs are **All**, **Active** (lorebooks relevant to the open chat), **World**, **Character**, **NPC**, **Spellbook** and **Other**. You can change a lorebook's category in **Book settings**, where **Other** is called **Uncategorized**.

## Save a lorebook set

A lorebook set is a named group of lorebooks that you use together, such as the lorebooks for one setting. You pick the whole group at once instead of each lorebook. A set refers to your lorebooks and does not copy them.

1. On the **Lorebooks** page, click **Sets** (beside **Books**), then **New set**. In the classic **Lorebooks** panel, click **New set**; the new set opens under **Lorebook sets**.
2. Type a name in **Set name**.
3. Click **Choose lorebooks** and tick the lorebooks for the set. Each change saves automatically.

To edit a set later, click it under **Lorebook sets**. Its **Delete set** button removes the set, and its lorebooks stay in your library. A lorebook you delete leaves every set.

Pick a set in **Use a saved set**, above **Choose lorebooks**. The field appears once you have a set, in these places:

- **More options → lorebooks** on a new roleplay's setup page.
- An agent's fixed source lorebooks, such as Knowledge Router's. See [Knowledge Sources: Retrieval and Router Agents](../agents/knowledge-sources.md#choose-the-sources).

Picking a set replaces the lorebooks picked there. You can then add or remove lorebooks for that chat or agent, and the saved set does not change.

## Related guides

- [Lorebook Entries: Keys, Position, and Timing](entries.md)
- [Lorebook Token Budgets and Recursion](token-budgets.md)
- [Semantic Search for Lorebooks](semantic-search.md)
- [Linking Lorebooks to Characters and Personas](linking-to-characters.md)
- [Importing and Exporting Lorebooks](import-export.md)
- [Knowledge Sources: Retrieval and Router Agents](../agents/knowledge-sources.md)
